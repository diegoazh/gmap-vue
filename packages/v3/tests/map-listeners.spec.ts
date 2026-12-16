/* eslint-disable vue/one-component-per-file, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';
import { defineComponent, h, provide, reactive, type Component } from 'vue';
import { DrawingManager, MapLayer, Polygon, Polyline } from '../src/components';
import * as composables from '../src/composables';
import { $drawingManagerPromise, $mapPromise } from '../src/keys';
import { captureUnhandledRejections } from './mocks/setup-failure';
import {
  createListenerGoogle,
  FakeDrawingManager,
  FakeMap,
  FakeMVCArray,
  FakeOverlay,
  FakePolygon,
  FakePolyline,
} from './mocks/listener-map';

/**
 * A map that is reused by a new GmvMap keeps the listeners of every GmvMap that
 * used it before. Each component removes, by its own handle, what it added.
 */

/** 12 events + 3 two-way props (heading, mapTypeId, tilt) + 3 manual ones. */
const LISTENERS_OF_A_MAP_LAYER = 18;

const wrappers: VueWrapper[] = [];

const settle = async () => {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await flushPromises();
};

interface IHost {
  wrapper: VueWrapper;
  state: { show: boolean; center: any; zoom: number };
  handlers: Record<string, Mock>;
  layer: () => any;
}

function mountMapLayer(
  center: any = { lat: 1, lng: 1 },
  extraProps: Record<string, unknown> = {},
): IHost {
  const state = reactive({ show: true, center, zoom: 4 });
  const handlers = {
    onClick: vi.fn(),
    onHeading_changed: vi.fn(),
    onZoom_changed: vi.fn(),
    onCenter_changed: vi.fn(),
    onBounds_changed: vi.fn(),
  };
  let layer: any;
  const Host = defineComponent({
    setup: () => () =>
      state.show
        ? h(MapLayer, {
            center: state.center,
            zoom: state.zoom,
            ...handlers,
            ...extraProps,
            ref: (el: any) => {
              layer = el;
            },
          })
        : null,
  });
  const wrapper = mount(Host, { attachTo: document.body });
  wrappers.push(wrapper);

  return { wrapper, state, handlers, layer: () => layer };
}

const lastMap = () => FakeMap.instances[FakeMap.instances.length - 1];

describe('GmvMap removes the listeners that it added to a reused map', () => {
  beforeEach(() => {
    FakeMap.instances = [];
    FakeDrawingManager.instances = [];
    vi.stubGlobal('google', createListenerGoogle());
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    for (const key of Object.keys(window)) {
      if (key.startsWith('__gmc')) {
        Reflect.deleteProperty(window, key);
      }
    }
  });

  afterEach(async () => {
    for (const wrapper of wrappers.splice(0)) {
      try {
        wrapper.unmount();
      } catch {
        // already unmounted by the test
      }
    }
    await settle();
    composables.useDestroyPromisesOnUnmounted($mapPromise);
    composables.useDestroyPromisesOnUnmounted($drawingManagerPromise);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('adds the listeners once and removes all of them at unmount', async () => {
    const host = mountMapLayer();
    await settle();
    const map = lastMap();

    expect(map.count()).toBe(LISTENERS_OF_A_MAP_LAYER);

    host.state.show = false;
    await settle();

    expect(map.count()).toBe(0);
    // every handle is removed exactly once
    expect(map.added).toHaveLength(LISTENERS_OF_A_MAP_LAYER);
    map.added.forEach((listener) => {
      expect(listener.remove).toHaveBeenCalledTimes(1);
    });
  });

  it('three mount and unmount rounds end with the same count as one', async () => {
    const host = mountMapLayer();
    await settle();
    const map = lastMap();

    for (let round = 0; round < 3; round += 1) {
      expect(map.count()).toBe(LISTENERS_OF_A_MAP_LAYER);
      host.state.show = false;
      await settle();
      expect(map.count()).toBe(0);
      host.state.show = true;
      await settle();
    }

    // the same map was used by every round
    expect(FakeMap.instances).toHaveLength(1);
    expect(map.count()).toBe(LISTENERS_OF_A_MAP_LAYER);
  });

  it('keeps the listeners of the user and of other code on the map', async () => {
    const host = mountMapLayer();
    await settle();
    const map = lastMap();
    const googleOwn = vi.fn();
    const userClick = vi.fn();
    // a listener of Google or of another component, added before and after
    map.addListener('click', googleOwn);
    const mapFromPromise = await host.layer().mapPromise;
    mapFromPromise.addListener('click', userClick);

    host.state.show = false;
    await settle();

    expect(map.count()).toBe(2);
    map.emit('click', {});
    expect(googleOwn).toHaveBeenCalledTimes(1);
    expect(userClick).toHaveBeenCalledTimes(1);
    expect(host.handlers.onClick).not.toHaveBeenCalled();

    // and they stay after the map is used again
    host.state.show = true;
    await settle();
    map.emit('click', {});
    expect(userClick).toHaveBeenCalledTimes(2);
    expect(host.handlers.onClick).toHaveBeenCalledTimes(1);
  });

  it('a component that is still mounted keeps its listener on the map of another GmvMap that is unmounted', async () => {
    const mapKey = 'shared';
    const state = reactive({ showMap: true });
    let resolveMap: (map: unknown) => void = () => undefined;
    let layer: any;
    const Host = defineComponent({
      setup() {
        provide(
          mapKey,
          new Promise((resolve) => {
            resolveMap = resolve;
          }),
        );

        return () => [
          state.showMap
            ? h(MapLayer, {
                center: { lat: 1, lng: 1 },
                ref: (el: any) => {
                  layer = el;
                },
              })
            : null,
          // outside of the map, so it outlives it
          h(DrawingManager, { mapKey }),
        ];
      },
    });
    const wrapper = mount(Host, { attachTo: document.body });
    wrappers.push(wrapper);
    await settle();
    resolveMap(await layer.mapPromise);
    await settle();
    const map = lastMap();

    // 18 of the map layer + the click of the drawing manager
    expect(map.count()).toBe(LISTENERS_OF_A_MAP_LAYER + 1);

    state.showMap = false;
    await settle();

    expect(map.count()).toBe(1);
    expect(map.count('click')).toBe(1);
  });

  it('events and two-way props work when the map is used again', async () => {
    const host = mountMapLayer();
    await settle();
    const map = lastMap();

    for (let round = 0; round < 2; round += 1) {
      host.state.show = false;
      await settle();
      host.state.show = true;
      await settle();
    }
    host.handlers.onClick.mockClear();

    // an event of the map
    map.emit('click', { latLng: 1 });
    expect(host.handlers.onClick).toHaveBeenCalledTimes(1);

    // two-way prop: the map changes and the component emits once
    map.setHeading(30);
    expect(host.handlers.onHeading_changed).toHaveBeenCalledTimes(1);
    expect(host.handlers.onHeading_changed).toHaveBeenCalledWith(30);

    // zoom, center and bounds
    map.setZoom(9);
    expect(host.handlers.onZoom_changed).toHaveBeenCalledTimes(1);
    map.emit('bounds_changed');
    expect(host.handlers.onBounds_changed).toHaveBeenCalledTimes(1);
    map.center = { lat: 9, lng: 9 };
    map.emit('center_changed');
    expect(host.handlers.onCenter_changed).toHaveBeenCalledTimes(1);

    // the props still move the map, once for each change
    map.setCenterCalls.length = 0;
    map.setZoomCalls.length = 0;
    host.state.zoom = 7;
    host.state.center = { lat: 5, lng: 5 };
    await settle();
    expect(map.setZoomCalls).toEqual([7]);
    expect(map.setCenterCalls).toEqual([{ lat: 5, lng: 5 }]);
  });

  it('unmounted before its setup ends, leaves no listener on the free map', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const importLibrary = vi.fn(async () => {
      await gate;

      return { Map: FakeMap };
    });
    vi.stubGlobal('google', {
      ...createListenerGoogle(),
      maps: { ...createListenerGoogle().maps, importLibrary },
    });

    const host = mountMapLayer();
    await flushPromises();
    // the setup waits for the library
    expect(FakeMap.instances).toHaveLength(0);

    host.state.show = false;
    await flushPromises();
    release();
    await settle();

    // the map of the setup that ended after the unmount
    expect(FakeMap.instances.every((map) => map.count() === 0)).toBe(true);
  });

  it('a failure half way leaves no listener on the map, and the map is reusable', async () => {
    const unhandled: unknown[] = [];
    const restore = captureUnhandledRejections(unhandled);
    // the last listener of the setup (bounds_changed) fails
    FakeMap.failNextOn = 'bounds_changed';

    const host = mountMapLayer();
    await settle();
    const map = lastMap();

    // the setup failed and it was reported
    expect(unhandled).toHaveLength(1);
    expect(map.count()).toBe(0);
    await expect(host.layer().mapPromise).rejects.toThrow('addListener failed');

    host.state.show = false;
    await settle();
    expect(map.count()).toBe(0);

    // the map is free and the next component uses it as usual
    host.state.show = true;
    await settle();
    expect(FakeMap.instances).toHaveLength(1);
    expect(map.count()).toBe(LISTENERS_OF_A_MAP_LAYER);
    restore();
  });

  it('a prop object that changes after the unmount does not move the reused map', async () => {
    // `center` is an object of the user that the old component watched
    const oldCenter = reactive({ lat: 1, lng: 1 });
    const host = mountMapLayer(oldCenter);
    await settle();
    const map = lastMap();

    host.state.show = false;
    await settle();
    host.state.center = { lat: 50, lng: 50 };
    host.state.show = true;
    await settle();
    map.setCenterCalls.length = 0;

    oldCenter.lat = 2;
    await settle();

    expect(map.setCenterCalls).toEqual([]);
  });
});

describe('a listener that cannot be removed does not stop the rest of the clean up', () => {
  beforeEach(() => {
    FakeMap.instances = [];
    FakeDrawingManager.instances = [];
    FakePolygon.instances = [];
    FakePolyline.instances = [];
    vi.stubGlobal('google', createListenerGoogle());
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const key of Object.keys(window)) {
      if (key.startsWith('__gmc')) {
        Reflect.deleteProperty(window, key);
      }
    }
  });

  afterEach(async () => {
    for (const wrapper of wrappers.splice(0)) {
      try {
        wrapper.unmount();
      } catch {
        // already unmounted by the test
      }
    }
    await settle();
    composables.useDestroyPromisesOnUnmounted($mapPromise);
    composables.useDestroyPromisesOnUnmounted($drawingManagerPromise);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  const throwing = (listener: { remove: Mock }) => {
    listener.remove.mockImplementation(() => {
      throw new Error('remove failed');
    });
  };

  it('GmvMap removes the other listeners, reports the failure and leaves the map free', async () => {
    const host = mountMapLayer();
    await settle();
    const map = lastMap();
    throwing(map.added[2]);

    host.state.show = false;
    await settle();

    // only the handle that throws stays
    expect(map.count()).toBe(1);
    map.added.forEach((listener) => {
      expect(listener.remove).toHaveBeenCalledTimes(1);
    });
    expect(console.error).toHaveBeenCalledTimes(1);

    // the map was left free: the next component uses it
    host.state.show = true;
    await settle();
    expect(FakeMap.instances).toHaveLength(1);
  });

  it('GmvDrawingManager removes the other listeners and removes the manager from the map', async () => {
    const map = new FakeMap(document.createElement('div'));
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () => ({ exposed: { mapPromise: Promise.resolve(map) } }) as any,
    );
    const overlay = new FakeOverlay();
    const state = reactive({ show: true });
    const Host = defineComponent({
      setup: () => () =>
        state.show
          ? h(DrawingManager, { shapes: [{ type: 'circle', overlay }] })
          : null,
    });
    wrappers.push(mount(Host, { attachTo: document.body }));
    await settle();
    // the first listener of the manager fails, the other two are removed
    throwing(map.added[0]);

    state.show = false;
    await settle();

    expect(overlay.count()).toBe(0);
    expect(FakeDrawingManager.instances[0].setMap).toHaveBeenCalledWith(null);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Polygon', Polygon as Component, 'paths', FakePolygon],
    ['Polyline', Polyline as Component, 'path', FakePolyline],
  ])(
    '%s removes the other path listeners and leaves the map',
    async (_name, component, prop, Fake) => {
      const array = new FakeMVCArray();
      const state = reactive({ show: true });
      const Host = defineComponent({
        setup: () => () =>
          h(
            MapLayer,
            { center: { lat: 1, lng: 1 } },
            {
              default: () =>
                state.show ? h(component, { [prop]: array }) : null,
            },
          ),
      });
      wrappers.push(mount(Host, { attachTo: document.body }));
      await settle();
      throwing(array.added[1]);

      state.show = false;
      await settle();

      expect(array.count()).toBe(1);
      expect(array.added[0].remove).toHaveBeenCalledTimes(1);
      expect(array.added[2].remove).toHaveBeenCalledTimes(1);
      expect(Fake.instances[0].setMap).toHaveBeenCalledWith(null);
      expect(console.error).toHaveBeenCalled();
    },
  );

  it('a handle that is undefined is skipped', () => {
    const { clearEvents } = composables.useShapesHelpers();
    const list = [[new FakeMVCArray(), undefined]] as unknown as Parameters<
      typeof clearEvents
    >[0];

    expect(() => {
      clearEvents(list);
    }).not.toThrow();
    expect(list).toHaveLength(0);
  });
});

describe('GmvDrawingManager removes the listeners that it added', () => {
  const buildMapPromise = (map: FakeMap) =>
    vi
      .spyOn(composables, 'findParentInstanceByName')
      .mockImplementation(
        () => ({ exposed: { mapPromise: Promise.resolve(map) } }) as any,
      );

  beforeEach(() => {
    FakeMap.instances = [];
    FakeDrawingManager.instances = [];
    vi.stubGlobal('google', createListenerGoogle());
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    for (const wrapper of wrappers.splice(0)) {
      try {
        wrapper.unmount();
      } catch {
        // already unmounted by the test
      }
    }
    await settle();
    composables.useDestroyPromisesOnUnmounted($drawingManagerPromise);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const mountDrawing = (props: Record<string, unknown> = {}) => {
    const state = reactive({ show: true });
    const Host = defineComponent({
      setup: () => () => (state.show ? h(DrawingManager, props) : null),
    });
    const wrapper = mount(Host, { attachTo: document.body });
    wrappers.push(wrapper);

    return { wrapper, state };
  };

  it('removes its click listener from the map and keeps the ones of others', async () => {
    const map = new FakeMap(document.createElement('div'));
    const userClick = vi.fn();
    map.addListener('click', userClick);
    buildMapPromise(map);

    const host = mountDrawing();
    await settle();
    expect(map.count('click')).toBe(2);

    host.state.show = false;
    await settle();

    expect(map.count('click')).toBe(1);
    map.emit('click');
    expect(userClick).toHaveBeenCalledTimes(1);
  });

  it('three rounds end with the same count as one', async () => {
    const map = new FakeMap(document.createElement('div'));
    buildMapPromise(map);

    const host = mountDrawing();
    await settle();
    const withOne = map.count();

    for (let round = 0; round < 3; round += 1) {
      host.state.show = false;
      await settle();
      expect(map.count()).toBe(0);
      host.state.show = true;
      await settle();
    }

    expect(map.count()).toBe(withOne);
    expect(withOne).toBe(1);
  });

  it('removes the click listeners that it added to the shapes of the user', async () => {
    const map = new FakeMap(document.createElement('div'));
    buildMapPromise(map);
    const overlay = new FakeOverlay();
    const userOverlayListener = vi.fn();
    overlay.addListener('click', userOverlayListener);
    const shapes = [{ type: 'circle', overlay }];

    const host = mountDrawing({ shapes });
    await settle();
    expect(overlay.count('click')).toBe(2);

    host.state.show = false;
    await settle();

    expect(overlay.count('click')).toBe(1);
    overlay.emit('click');
    expect(userOverlayListener).toHaveBeenCalledTimes(1);
  });

  it('keeps selecting and deleting shapes while it is mounted', async () => {
    const map = new FakeMap(document.createElement('div'));
    buildMapPromise(map);
    const overlay = new FakeOverlay();

    mountDrawing({ shapes: [{ type: 'circle', overlay }] });
    await settle();
    FakeDrawingManager.instances[0].emit('overlaycomplete', {
      type: 'circle',
      overlay,
    });
    await settle();

    // the click of the shape selects it, the right click deletes it
    overlay.emit('click');
    expect(overlay.setOptions).toHaveBeenCalledWith({ editable: true });
    overlay.emit('rightclick');
    expect(overlay.setMap).toHaveBeenCalledWith(null);
  });

  it('removes the listeners of a shape that is drawn, at unmount', async () => {
    const map = new FakeMap(document.createElement('div'));
    buildMapPromise(map);
    const host = mountDrawing();
    await settle();
    const overlay = new FakeOverlay();

    FakeDrawingManager.instances[0].emit('overlaycomplete', {
      type: 'circle',
      overlay,
    });
    await settle();
    expect(overlay.count()).toBe(2);

    host.state.show = false;
    await settle();

    expect(overlay.count()).toBe(0);
  });

  it('a shape that is drawn after the unmount keeps no listener', async () => {
    const map = new FakeMap(document.createElement('div'));
    buildMapPromise(map);
    const host = mountDrawing();
    await settle();
    const manager = FakeDrawingManager.instances[0];
    const overlay = new FakeOverlay();
    // the unmount is queued first: `addShape` awaits, so it adds its listeners
    // after the component is gone
    host.state.show = false;
    manager.emit('overlaycomplete', { type: 'circle', overlay });
    await settle();

    expect(overlay.count()).toBe(0);
  });

  it('unmounted before its setup ends, leaves no listener on the map', async () => {
    const map = new FakeMap(document.createElement('div'));
    let release: (value: unknown) => void = () => undefined;
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () =>
        ({
          exposed: {
            mapPromise: new Promise((resolve) => {
              release = resolve;
            }),
          },
        }) as any,
    );

    const host = mountDrawing();
    await settle();
    host.state.show = false;
    await settle();
    release(map);
    await settle();

    expect(map.count()).toBe(0);
  });

  it('a failure half way leaves no listener on the map', async () => {
    const map = new FakeMap(document.createElement('div'));
    buildMapPromise(map);
    const overlay = new FakeOverlay();
    overlay.setMap.mockImplementation(() => {
      throw new Error('setMap failed');
    });

    const unhandled: unknown[] = [];
    const restore = captureUnhandledRejections(unhandled);
    mountDrawing({ shapes: [{ type: 'circle', overlay }] });
    await settle();
    restore();

    // the click listener was added before `drawAll` failed
    expect(map.count()).toBe(0);
  });
});

describe.each([
  {
    name: 'Polygon',
    component: Polygon,
    prop: 'paths',
    event: 'paths_changed',
    handler: 'onPaths_changed',
    // an array of arrays, the outer one has 3 listeners and each inner one 3
    build: (inner: FakeMVCArray) => new FakeMVCArray([inner]),
    listenersOn: (outer: FakeMVCArray, inner: FakeMVCArray) => [outer, inner],
  },
  {
    name: 'Polyline',
    component: Polyline,
    prop: 'path',
    event: 'path_changed',
    handler: 'onPath_changed',
    build: (inner: FakeMVCArray) => inner,
    listenersOn: (_outer: FakeMVCArray, inner: FakeMVCArray) => [inner],
  },
])(
  '$name removes the listeners that it added to the path of the user',
  ({ component, prop, event, handler, build, listenersOn }) => {
    beforeEach(() => {
      FakeMap.instances = [];
      vi.stubGlobal('google', createListenerGoogle());
      vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue(
        {},
      );
      vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
        load: { key: 'abc', mapId: 'test' },
      });
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      for (const key of Object.keys(window)) {
        if (key.startsWith('__gmc')) {
          Reflect.deleteProperty(window, key);
        }
      }
    });

    afterEach(async () => {
      for (const wrapper of wrappers.splice(0)) {
        try {
          wrapper.unmount();
        } catch {
          // already unmounted by the test
        }
      }
      await settle();
      composables.useDestroyPromisesOnUnmounted($mapPromise);
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      document.body.innerHTML = '';
    });

    const total = (arrays: FakeMVCArray[]) =>
      arrays.reduce((sum, array) => sum + array.count(), 0);

    /** A map with one or two shapes that use the arrays of the user. */
    const mountShapes = (
      arrays: Record<string, unknown>,
      handlers: Record<string, Mock> = {},
    ) => {
      const state = reactive({
        showA: true,
        showB: false,
        arrays,
      });
      const Host = defineComponent({
        setup: () => () =>
          h(
            MapLayer,
            { center: { lat: 1, lng: 1 } },
            {
              default: () => [
                state.showA
                  ? h(component, {
                      [prop]: state.arrays.a,
                      ...handlers,
                    })
                  : null,
                state.showB
                  ? h(component, {
                      [prop]: state.arrays.b,
                      polygonKey: 'second',
                      polylineKey: 'second',
                    })
                  : null,
              ],
            },
          ),
      });
      const wrapper = mount(Host, { attachTo: document.body });
      wrappers.push(wrapper);

      return { wrapper, state };
    };

    const makeArrays = () => {
      const inner = new FakeMVCArray();
      const outer = build(inner);

      return { inner, outer, all: listenersOn(outer, inner) };
    };

    it('removes every path listener once at unmount and keeps the ones of the user', async () => {
      const { outer, all } = makeArrays();
      const userListener = vi.fn();
      all.forEach((array) => array.addListener('insert_at', userListener));
      const host = mountShapes({ a: outer });
      await settle();
      // 3 own listeners on each array + the one of the user
      expect(total(all)).toBe(all.length * 4);

      host.state.showA = false;
      await settle();

      expect(total(all)).toBe(all.length);
      all.forEach((array) => {
        const own = array.added.filter((l) => l.fn !== userListener);
        expect(own).toHaveLength(3);
        own.forEach((l) => {
          expect(l.remove).toHaveBeenCalledTimes(1);
        });
        array.emit('insert_at');
      });
      expect(userListener).toHaveBeenCalledTimes(all.length);
    });

    it('a watcher that waits for the promise when the shape is unmounted adds nothing', async () => {
      const { outer, all } = makeArrays();
      const host = mountShapes({ a: outer });
      host.state.showA = false;
      await settle();

      expect(total(all)).toBe(0);
      all.forEach((array) => {
        expect(array.added).toHaveLength(0);
      });
    });

    it('removes the listeners of the old array once when the path changes', async () => {
      const first = makeArrays();
      const second = makeArrays();
      const third = makeArrays();
      const host = mountShapes({ a: first.outer });
      await settle();

      host.state.arrays = { a: second.outer };
      await settle();
      host.state.arrays = { a: third.outer };
      await settle();

      expect(total(first.all)).toBe(0);
      expect(total(second.all)).toBe(0);
      expect(total(third.all)).toBe(third.all.length * 3);
      [...first.all, ...second.all].forEach((array) => {
        array.added.forEach((l) => {
          expect(l.remove).toHaveBeenCalledTimes(1);
        });
      });
    });

    it('two shapes that share one array do not affect each other', async () => {
      const { outer, all } = makeArrays();
      const emitted = vi.fn();
      const host = mountShapes({ a: outer, b: outer }, { [handler]: emitted });
      host.state.showB = true;
      await settle();
      expect(total(all)).toBe(all.length * 6);

      host.state.showB = false;
      await settle();

      // the first shape keeps its listeners and still emits
      expect(total(all)).toBe(all.length * 3);
      emitted.mockClear();
      all[0].emit('insert_at');
      expect(emitted).toHaveBeenCalledTimes(1);
    });

    it('edits of the path of a mounted shape emit the changed event', async () => {
      const { outer, all } = makeArrays();
      const emitted = vi.fn();
      mountShapes({ a: outer }, { [handler]: emitted });
      await settle();

      all[all.length - 1].emit('set_at');

      expect(event).toMatch(/_changed$/);
      expect(emitted).toHaveBeenCalledTimes(1);
    });
  },
);
