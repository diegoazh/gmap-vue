/* eslint-disable vue/one-component-per-file, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import mitt, { type Emitter, type EventType } from 'mitt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createApp,
  defineComponent,
  effectScope,
  h,
  reactive,
  toRaw,
} from 'vue';
import { MapLayer, StreetViewPanorama } from '../src/components';
import * as composables from '../src/composables';
import {
  onMountedResizeBusHook,
  onUnmountedResizeBusHook,
  useDefaultResizeBus,
  useResizeBus,
} from '../src/composables';
import { $mapPromise } from '../src/keys';
import * as main from '../src/main';
import {
  createListenerGoogle,
  FakeEmitter,
  FakeMap,
} from './mocks/listener-map';
import { captureUnhandledRejections } from './mocks/setup-failure';

type Bus = Emitter<Record<EventType, unknown>>;

/**
 * Each GmvMap listens to `resize` on its own bus (the `resizeBus` prop or the
 * default bus of the plugin) and answers once per event, after `nextTick`,
 * with its own `resizePreserveCenter`.
 */

const wrappers: VueWrapper[] = [];

const settle = async () => {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await flushPromises();
};

interface IHost {
  wrapper: VueWrapper;
  state: { show: boolean; bus: Bus | undefined; key: string | undefined };
  layer: () => any;
}

function mountMap(
  bus?: Bus,
  center: { lat: number; lng: number } = { lat: 1, lng: 1 },
  key?: string,
): IHost {
  const state = reactive<IHost['state']>({ show: true, bus, key });
  let layer: any;
  const Host = defineComponent({
    setup: () => () =>
      state.show
        ? h(MapLayer, {
            center,
            zoom: 4,
            resizeBus: state.bus,
            mapKey: state.key,
            ref: (el: any) => {
              layer = el;
            },
          })
        : null,
  });
  const wrapper = mount(Host, { attachTo: document.body });
  wrappers.push(wrapper);

  return { wrapper, state, layer: () => layer };
}

/** Counts the `resize` events that Google Maps receives by the map. */
function watchResize(map: FakeMap) {
  const fn = vi.fn();
  map.addListener('resize', fn);

  return fn;
}

const lastMap = () => FakeMap.instances[FakeMap.instances.length - 1];
const handlersOn = (bus: Bus) => bus.all.get('resize')?.length ?? 0;

describe('GmvMap and the resize bus', () => {
  beforeEach(() => {
    FakeMap.instances = [];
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
    useDefaultResizeBus().all.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('answers to the resize event of the `resizeBus` prop, once, and keeps the center', async () => {
    const bus: Bus = mitt();
    mountMap(bus, { lat: 7, lng: 8 });
    await settle();
    const map = lastMap();
    const resized = watchResize(map);

    bus.emit('resize');
    // after nextTick, not synchronously
    expect(resized).not.toHaveBeenCalled();
    await settle();

    expect(resized).toHaveBeenCalledTimes(1);
    expect(map.setCenterCalls).toEqual([{ lat: 7, lng: 8 }]);
  });

  it('answers to the default bus of the plugin when there is no prop', async () => {
    mountMap();
    await settle();
    const resized = watchResize(lastMap());

    useDefaultResizeBus().emit('resize');
    await settle();

    expect(resized).toHaveBeenCalledTimes(1);
    expect(lastMap().setCenterCalls).toHaveLength(1);
  });

  it('does not answer to other events nor to another bus', async () => {
    const bus: Bus = mitt();
    mountMap(bus);
    await settle();
    const resized = watchResize(lastMap());

    bus.emit('other');
    useDefaultResizeBus().emit('resize');
    await settle();

    expect(resized).not.toHaveBeenCalled();
  });

  it('two maps with the same bus both answer, each one once', async () => {
    const bus: Bus = mitt();
    mountMap(bus, { lat: 1, lng: 1 });
    mountMap(bus, { lat: 2, lng: 2 });
    await settle();
    const [first, second] = FakeMap.instances;
    const firstResized = watchResize(first);
    const secondResized = watchResize(second);

    bus.emit('resize');
    await settle();

    expect(firstResized).toHaveBeenCalledTimes(1);
    expect(secondResized).toHaveBeenCalledTimes(1);
    expect(first.setCenterCalls).toEqual([{ lat: 1, lng: 1 }]);
    expect(second.setCenterCalls).toEqual([{ lat: 2, lng: 2 }]);
  });

  it('two maps with different buses answer only to their own', async () => {
    const busA: Bus = mitt();
    const busB: Bus = mitt();
    mountMap(busA);
    mountMap(busB);
    await settle();
    const [first, second] = FakeMap.instances;
    const firstResized = watchResize(first);
    const secondResized = watchResize(second);

    busA.emit('resize');
    await settle();
    expect(firstResized).toHaveBeenCalledTimes(1);
    expect(secondResized).not.toHaveBeenCalled();

    busB.emit('resize');
    await settle();
    expect(firstResized).toHaveBeenCalledTimes(1);
    expect(secondResized).toHaveBeenCalledTimes(1);
  });

  it('a map with a bus and a map with the default one do not mix', async () => {
    const bus: Bus = mitt();
    mountMap(bus);
    mountMap();
    await settle();
    const [withBus, withDefault] = FakeMap.instances;
    const busResized = watchResize(withBus);
    const defaultResized = watchResize(withDefault);

    useDefaultResizeBus().emit('resize');
    await settle();

    expect(busResized).not.toHaveBeenCalled();
    expect(defaultResized).toHaveBeenCalledTimes(1);
  });

  it('leaves the old bus and joins the new one when the prop changes, and the default one when it is undefined', async () => {
    const busA: Bus = mitt();
    const busB: Bus = mitt();
    const host = mountMap(busA);
    await settle();
    const resized = watchResize(lastMap());

    host.state.bus = busB;
    await settle();
    expect(handlersOn(busA)).toBe(0);
    expect(handlersOn(busB)).toBe(1);

    busA.emit('resize');
    await settle();
    expect(resized).not.toHaveBeenCalled();
    busB.emit('resize');
    await settle();
    expect(resized).toHaveBeenCalledTimes(1);

    host.state.bus = undefined;
    await settle();
    expect(handlersOn(busB)).toBe(0);
    expect(handlersOn(useDefaultResizeBus())).toBe(1);

    busB.emit('resize');
    await settle();
    expect(resized).toHaveBeenCalledTimes(1);
    useDefaultResizeBus().emit('resize');
    await settle();
    expect(resized).toHaveBeenCalledTimes(2);

    // and back to a custom bus
    host.state.bus = busA;
    await settle();
    expect(handlersOn(useDefaultResizeBus())).toBe(0);
    expect(handlersOn(busA)).toBe(1);
  });

  it('leaves its bus at unmount and keeps the handlers of the user', async () => {
    const bus: Bus = mitt();
    const userHandler = vi.fn();
    bus.on('resize', userHandler);
    bus.on('other', userHandler);
    const host = mountMap(bus);
    await settle();
    expect(handlersOn(bus)).toBe(2);
    const resized = watchResize(lastMap());

    host.state.show = false;
    await settle();

    expect(handlersOn(bus)).toBe(1);
    expect(bus.all.get('other')).toHaveLength(1);
    bus.emit('resize');
    await settle();
    expect(userHandler).toHaveBeenCalledTimes(1);
    expect(resized).not.toHaveBeenCalled();
  });

  it('leaves the default bus at unmount and keeps the handlers of the user', async () => {
    const userHandler = vi.fn();
    useDefaultResizeBus().on('resize', userHandler);
    const host = mountMap();
    await settle();
    expect(handlersOn(useDefaultResizeBus())).toBe(2);

    host.state.show = false;
    await settle();

    expect(handlersOn(useDefaultResizeBus())).toBe(1);
    useDefaultResizeBus().emit('resize');
    expect(userHandler).toHaveBeenCalledTimes(1);
  });

  it('an unmount before the setup ends leaves no handler on the bus', async () => {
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
    const bus: Bus = mitt();
    const host = mountMap(bus);
    await flushPromises();
    // the setup waits for the library
    expect(FakeMap.instances).toHaveLength(0);

    host.state.show = false;
    await flushPromises();
    release();
    await settle();

    expect(handlersOn(bus)).toBe(0);
    expect(FakeMap.instances.every((map) => map.count() === 0)).toBe(true);
  });

  it('a setup that fails leaves no handler on the bus', async () => {
    const unhandled: unknown[] = [];
    const restore = captureUnhandledRejections(unhandled);
    const bus: Bus = mitt();
    // the last listener of the setup (bounds_changed) fails
    FakeMap.failNextOn = 'bounds_changed';

    mountMap(bus);
    await settle();

    expect(unhandled).toHaveLength(1);
    expect(handlersOn(bus)).toBe(0);
    restore();
  });

  it('an event that waits for nextTick does nothing on a map that is unmounted', async () => {
    const bus: Bus = mitt();
    const host = mountMap(bus);
    await settle();
    const resized = watchResize(lastMap());

    // the unmount is queued, the event waits for the same flush
    host.state.show = false;
    bus.emit('resize');
    await settle();

    expect(resized).not.toHaveBeenCalled();
    expect(lastMap().setCenterCalls).toHaveLength(0);
  });

  it('an event that waits for nextTick does nothing on a map that another component reuses now', async () => {
    const bus: Bus = mitt();
    const first = mountMap(bus, { lat: 1, lng: 1 }, 'shared');
    await settle();
    const map = lastMap();
    const resized = watchResize(map);

    first.state.show = false;
    bus.emit('resize');
    // the next component takes the Google map of the removed one
    const second = mountMap(undefined, { lat: 1, lng: 1 }, 'shared');
    await settle();

    expect(second.layer()).toBeDefined();
    expect(FakeMap.instances).toHaveLength(1);
    expect(resized).not.toHaveBeenCalled();
    expect(map.setCenterCalls).toHaveLength(0);
  });

  it('a map that is reused answers on its own bus, once', async () => {
    const first = mountMap(undefined, { lat: 1, lng: 1 }, 'shared');
    await settle();
    first.state.show = false;
    await settle();
    const busB: Bus = mitt();
    mountMap(busB, { lat: 1, lng: 1 }, 'shared');
    await settle();
    const resized = watchResize(lastMap());

    useDefaultResizeBus().emit('resize');
    busB.emit('resize');
    await settle();

    expect(resized).toHaveBeenCalledTimes(1);
  });

  it('exposes the callbacks of its own map, not the ones of another map', async () => {
    const first = mountMap(mitt(), { lat: 1, lng: 1 });
    const second = mountMap(mitt(), { lat: 2, lng: 2 });
    await settle();
    const [firstMap, secondMap] = FakeMap.instances;
    const firstResized = watchResize(firstMap);
    const secondResized = watchResize(secondMap);

    expect(first.layer()._resizeCallback).toBeTypeOf('function');
    expect(first.layer()._delayedResizeCallback).toBeTypeOf('function');
    expect(first.layer()._resizeCallback).not.toBe(
      second.layer()._resizeCallback,
    );

    first.layer()._resizeCallback();
    await settle();
    expect(firstResized).toHaveBeenCalledTimes(1);
    expect(secondResized).not.toHaveBeenCalled();

    const pending = second.layer()._delayedResizeCallback();
    await expect(pending).resolves.toBeUndefined();
    await settle();
    expect(firstResized).toHaveBeenCalledTimes(1);
    expect(secondResized).toHaveBeenCalledTimes(1);
    expect(secondMap.setCenterCalls).toEqual([{ lat: 2, lng: 2 }]);
  });

  it('exposes `currentResizeBus` as the bus of the last map that was set up', async () => {
    const busA: Bus = mitt();
    const busB: Bus = mitt();
    const first = mountMap(busA);
    await settle();
    expect(toRaw(useResizeBus().currentResizeBus.value)).toBe(busA);
    const second = mountMap(busB);
    await settle();

    expect(toRaw(useResizeBus().currentResizeBus.value)).toBe(busB);
    // a template ref unwraps the exposed ref, and a ref makes its value reactive
    expect(toRaw(first.layer().currentResizeBus)).toBe(busB);
    expect(toRaw(second.layer().currentResizeBus)).toBe(busB);

    second.state.bus = undefined;
    await settle();
    expect(toRaw(useResizeBus().currentResizeBus.value)).toBe(
      useDefaultResizeBus(),
    );
  });
});

describe('useResizeBus and the hooks of the composables', () => {
  afterEach(() => {
    useDefaultResizeBus().all.clear();
  });

  it('returns the same names and the default bus is a real mitt emitter', () => {
    const resizeBus = useResizeBus();

    expect(Object.keys(resizeBus).sort()).toEqual([
      '_delayedResizeCallback',
      '_resizeCallback',
      'currentResizeBus',
    ]);
    expect(resizeBus._resizeCallback).toBeTypeOf('function');
    expect(resizeBus._delayedResizeCallback).toBeTypeOf('function');
    expect(useDefaultResizeBus()).toBe(useDefaultResizeBus());
    expect(useDefaultResizeBus().all).toBeInstanceOf(Map);
    expect(onMountedResizeBusHook).toBeTypeOf('function');
    expect(onUnmountedResizeBusHook).toBeTypeOf('function');
  });

  it('its callbacks are safe to call when no map was set up', async () => {
    const { _resizeCallback, _delayedResizeCallback } = useResizeBus();

    expect(() => {
      _resizeCallback();
      _delayedResizeCallback();
    }).not.toThrow();
    await flushPromises();
  });

  it('its callbacks run the resize of the last map that was set up, and none after it is gone', async () => {
    const resizeFn = vi.fn();
    const scope = effectScope();
    scope.run(() => {
      onMountedResizeBusHook({}, resizeFn);
    });

    useResizeBus()._resizeCallback();
    expect(resizeFn).toHaveBeenCalledTimes(1);
    useResizeBus()._delayedResizeCallback();
    await flushPromises();
    expect(resizeFn).toHaveBeenCalledTimes(2);

    scope.stop();
    useResizeBus()._resizeCallback();
    expect(resizeFn).toHaveBeenCalledTimes(2);
  });

  it('a map that is gone does not take away the callbacks of a newer one', () => {
    const oldFn = vi.fn();
    const newFn = vi.fn();
    const oldScope = effectScope();
    const newScope = effectScope();
    oldScope.run(() => {
      onMountedResizeBusHook({}, oldFn);
    });
    newScope.run(() => {
      onMountedResizeBusHook({}, newFn);
    });

    oldScope.stop();
    useResizeBus()._resizeCallback();

    expect(oldFn).not.toHaveBeenCalled();
    expect(newFn).toHaveBeenCalledTimes(1);
    newScope.stop();
  });

  it('logs and goes on when the resize function of a map throws', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const error = new Error('resize failed');
    const bus: Bus = mitt();
    const scope = effectScope();
    scope.run(() => {
      onMountedResizeBusHook({ resizeBus: bus }, () => {
        throw error;
      });
    });

    bus.emit('resize');
    await flushPromises();

    expect(consoleError).toHaveBeenCalledWith(error);
    scope.stop();
    consoleError.mockRestore();
  });

  it('its delayed callback logs and goes on when the resize of the last map throws', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const error = new Error('resize failed');
    const scope = effectScope();
    scope.run(() => {
      onMountedResizeBusHook({}, () => {
        throw error;
      });
    });

    useResizeBus()._delayedResizeCallback();
    await flushPromises();

    expect(consoleError).toHaveBeenCalledWith(error);
    scope.stop();
    consoleError.mockRestore();
  });

  it('the old unmount hook is still there and takes nothing away from the others', () => {
    const bus: Bus = mitt();
    const handler = vi.fn();
    bus.on('resize', handler);

    expect(() => {
      onUnmountedResizeBusHook();
    }).not.toThrow();
    expect(handlersOn(bus)).toBe(1);
  });
});

describe('$gmapDefaultResizeBus', () => {
  it('is the default bus that the maps listen to', () => {
    const app = createApp({});

    app.use(main.createGmapVuePlugin({ load: { key: 'abc' } }));

    expect(app.config.globalProperties.$gmapDefaultResizeBus).toBe(
      useDefaultResizeBus(),
    );
  });
});

describe('GmvStreetViewPanorama exposes the callbacks of its own panorama', () => {
  class FakePanorama extends FakeEmitter {
    static instances: FakePanorama[] = [];
    position: unknown;
    readonly setPositionCalls: unknown[] = [];

    constructor(_div?: unknown, options: Record<string, any> = {}) {
      super();
      this.position = options.position;
      FakePanorama.instances.push(this);
    }

    getPosition() {
      return this.position;
    }

    setPosition(position: unknown) {
      this.setPositionCalls.push(position);
    }
  }

  beforeEach(() => {
    FakePanorama.instances = [];
    const google = createListenerGoogle();
    vi.stubGlobal('google', {
      maps: {
        ...google.maps,
        importLibrary: vi.fn(() =>
          Promise.resolve({ StreetViewPanorama: FakePanorama }),
        ),
      },
    });
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'findParentInstanceByName').mockReturnValue(
      undefined,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('each panorama resizes only itself, and keeps its position', async () => {
    const mountPanorama = (position: { lat: number; lng: number }) =>
      mount(StreetViewPanorama, {
        props: { position },
        attachTo: document.body,
      });
    const first = mountPanorama({ lat: 1, lng: 1 });
    const second = mountPanorama({ lat: 2, lng: 2 });
    await settle();
    const [firstPano, secondPano] = FakePanorama.instances;
    const firstResized = watchResize(firstPano as unknown as FakeMap);
    const secondResized = watchResize(secondPano as unknown as FakeMap);
    const firstVm = first.vm as any;
    const secondVm = second.vm as any;

    expect(firstVm._resizeCallback).toBeTypeOf('function');
    expect(firstVm._resizeCallback).not.toBe(secondVm._resizeCallback);

    firstVm._resizeCallback();
    await settle();
    expect(firstResized).toHaveBeenCalledTimes(1);
    expect(secondResized).not.toHaveBeenCalled();

    await expect(secondVm._delayedResizeCallback()).resolves.toBeUndefined();
    await settle();
    expect(firstResized).toHaveBeenCalledTimes(1);
    expect(secondResized).toHaveBeenCalledTimes(1);
    expect(secondPano.setPositionCalls).toContainEqual({ lat: 2, lng: 2 });
    first.unmount();
    second.unmount();
  });
});
