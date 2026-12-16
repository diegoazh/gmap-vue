/* eslint-disable @typescript-eslint/no-non-null-assertion, vue/one-component-per-file, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  onBeforeUnmount,
  onUnmounted,
  reactive,
} from 'vue';
import {
  Autocomplete,
  Circle,
  Cluster,
  DrawingManager,
  HeatmapLayer,
  InfoWindow,
  KmlLayer,
  MapLayer,
  Marker,
  PlaceAutocomplete,
  Polygon,
  Polyline,
  Rectangle,
  StreetViewPanorama,
} from '../src/components';
import * as composables from '../src/composables';
import {
  pluginComponentBuilder,
  useAutocompletePromise,
  useComponentPromiseFactory,
  useDestroyPromisesOnUnmounted,
  useCirclePromise,
  useClusterPromise,
  useDrawingPromise,
  useHeatmapLayerPromise,
  useInfoWindowPromise,
  useKmlPromise,
  useMapPromise,
  useMarkerPromise,
  usePlaceAutocompletePromise,
  usePolygonPromise,
  usePolylinePromise,
  useRectanglePromise,
  useStreetViewPanoramaPromise,
} from '../src/composables';
import {
  $autocompletePromise,
  $circleShapePromise,
  $clusterPromise,
  $drawingManagerPromise,
  $heatmapLayerPromise,
  $infoWindowPromise,
  $kmlLayerPromise,
  $mapPromise,
  $markerPromise,
  $placeAutocompletePromise,
  $polygonShapePromise,
  $polylineShapePromise,
  $rectangleShapePromise,
  $streetViewPanoramaPromise,
} from '../src/keys';

import { PlaceAutocompleteMockElement } from './mocks/global.mock';
import {
  captureUnhandledRejections,
  outcomeOf,
  settle,
} from './mocks/setup-failure';

const defaultKeys = [
  $autocompletePromise,
  $circleShapePromise,
  $clusterPromise,
  $drawingManagerPromise,
  $heatmapLayerPromise,
  $infoWindowPromise,
  $kmlLayerPromise,
  $mapPromise,
  $markerPromise,
  $placeAutocompletePromise,
  $polygonShapePromise,
  $polylineShapePromise,
  $rectangleShapePromise,
  $streetViewPanoramaPromise,
];

/**
 * Regression tests: two or more components of the same type that are mounted
 * without their key prop must act each on its OWN Google Maps object.
 */

vi.mock('@googlemaps/markerclusterer', async (originalImport) => {
  const original: Record<string, unknown> = await originalImport();

  return {
    ...original,
    MarkerClusterer: function (options: Record<string, unknown>) {
      return fakeObject('MarkerClusterer', [options]);
    },
  };
});

/*******************************************************************************
 * A Google Maps mock that creates a different object for every `new`
 ******************************************************************************/
const created: Record<string, any[]> = {};

function fakeObject(name: string, args: unknown[]): any {
  const target: Record<string | symbol, any> = {
    __name: name,
    __args: args,
    getPaths: () => ({
      getLength: () => 0,
      getAt: () => undefined,
      addListener: () => ({ remove: vi.fn() }),
    }),
    getPath: () => ({
      getLength: () => 0,
      getAt: () => undefined,
      addListener: () => ({ remove: vi.fn() }),
    }),
    getDiv: () => document.createElement('div'),
    addListener: () => ({ remove: vi.fn() }),
  };
  const proxy = new Proxy(target, {
    get(t, prop) {
      if (typeof prop === 'symbol' || prop === 'then' || prop in t) {
        return t[prop];
      }

      t[prop] = vi.fn();
      return t[prop];
    },
    set(t, prop, value) {
      t[prop] = value;
      return true;
    },
  });
  (created[name] ??= []).push(proxy);

  return proxy;
}

const klass = (name: string) =>
  function (...args: unknown[]) {
    return fakeObject(name, args);
  };

const googleFake = {
  maps: {
    importLibrary: (): Promise<Record<string, unknown>> =>
      Promise.resolve({
        Map: klass('Map'),
        Circle: klass('Circle'),
        Polygon: klass('Polygon'),
        Polyline: klass('Polyline'),
        Rectangle: klass('Rectangle'),
        InfoWindow: klass('InfoWindow'),
        KmlLayer: klass('KmlLayer'),
        HeatmapLayer: klass('HeatmapLayer'),
        DrawingManager: klass('DrawingManager'),
        StreetViewPanorama: klass('StreetViewPanorama'),
        AdvancedMarkerElement: klass('AdvancedMarkerElement'),
        Autocomplete: klass('Autocomplete'),
        PlaceAutocompleteElement: PlaceAutocompleteMockElement,
        OverlayType: {
          MARKER: 'marker',
          CIRCLE: 'circle',
          POLYGON: 'polygon',
          POLYLINE: 'polyline',
          RECTANGLE: 'rectangle',
        },
      }),
    event: { trigger: vi.fn() },
    ControlPosition: { TOP_CENTER: 'TOP_CENTER', TOP_LEFT: 'TOP_LEFT' },
    MapTypeId: { ROADMAP: 'roadmap' },
  },
};

const objectsOf = (name: string): any[] => created[name] ?? [];

const mountedWrappers: VueWrapper[] = [];

/** Mounts a component and unmounts it after the test, even when it fails. */
function mountTracked(component: any, options: object = {}): VueWrapper {
  const wrapper = mount(component, { attachTo: document.body, ...options });
  mountedWrappers.push(wrapper);

  return wrapper;
}

/*******************************************************************************
 * Host: one map (when `inMap`) with the first and the second instance
 ******************************************************************************/
interface Host {
  wrapper: VueWrapper;
  state: { showA: boolean; showB: boolean; propsA: any; propsB: any };
  a: () => any;
  b: () => any;
}

function mountPair(
  component: any,
  exposedName: string,
  propsA: Record<string, unknown>,
  propsB: Record<string, unknown>,
  { inMap = true } = {},
): Host {
  const state = reactive({ showA: true, showB: true, propsA, propsB });
  let a: any;
  let b: any;
  const children = () => [
    state.showA
      ? h(component, {
          ...state.propsA,
          ref: (el: any) => {
            a = el;
          },
        })
      : null,
    state.showB
      ? h(component, {
          ...state.propsB,
          ref: (el: any) => {
            b = el;
          },
        })
      : null,
  ];
  const HostComponent = defineComponent({
    setup: () => () =>
      inMap
        ? h(MapLayer, { center: { lat: 1, lng: 1 } }, { default: children })
        : h('div', children()),
  });
  const wrapper = mountTracked(HostComponent);

  return {
    wrapper,
    state,
    a: () => a?.[exposedName],
    b: () => b?.[exposedName],
  };
}

const settleAll = async () => {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 5));
  await flushPromises();
};

/*******************************************************************************
 * Tests
 ******************************************************************************/
describe('components without key prop act on their own Google Maps object', () => {
  let errorSpy: MockInstance;
  let warnSpy: MockInstance;

  beforeEach(() => {
    for (const name of Object.keys(created)) {
      Reflect.deleteProperty(created, name);
    }
    vi.stubGlobal('google', googleFake);
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    // the map recycle objects live in `window`
    for (const key of Object.keys(window)) {
      if (key.startsWith('__gmc')) {
        Reflect.deleteProperty(window, key);
      }
    }
  });

  afterEach(async () => {
    for (const wrapper of mountedWrappers.splice(0)) {
      try {
        wrapper.unmount();
      } catch {
        // already unmounted by the test
      }
    }
    await settleAll();
    // the module keeps a promise per key: leave it clean for the next test
    for (const key of defaultKeys) {
      composables.useDestroyPromisesOnUnmounted(key);
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    expect(errorSpy).toBeDefined();
    expect(warnSpy).toBeDefined();
  });

  /** Components whose only promise-based behaviour is the clean up on unmount. */
  describe.each([
    ['Circle', Circle, 'circleShapePromise', 'Circle', useCirclePromise],
    [
      'Rectangle',
      Rectangle,
      'rectangleShapePromise',
      'Rectangle',
      useRectanglePromise,
    ],
    ['KmlLayer', KmlLayer, 'kmlLayerPromise', 'KmlLayer', useKmlPromise],
    [
      'HeatmapLayer',
      HeatmapLayer,
      'heatmapLayerPromise',
      'HeatmapLayer',
      useHeatmapLayerPromise,
    ],
    [
      'DrawingManager',
      DrawingManager,
      'drawingManagerPromise',
      'DrawingManager',
      useDrawingPromise,
    ],
    ['Polygon', Polygon, 'polygonShapePromise', 'Polygon', usePolygonPromise],
    [
      'Polyline',
      Polyline,
      'polylineShapePromise',
      'Polyline',
      usePolylinePromise,
    ],
  ] as const)(
    '%s',
    (_label, component, exposedName, className, composablePromise) => {
      it('exposes its own object', async () => {
        const host = mountPair(component, exposedName, {}, {});
        await settleAll();
        const [first, second] = objectsOf(className);

        expect(objectsOf(className)).toHaveLength(2);
        await expect(host.a()).resolves.toBe(first);
        await expect(host.b()).resolves.toBe(second);
      });

      it('removes only the second object when the second instance is unmounted', async () => {
        const host = mountPair(component, exposedName, {}, {});
        await settleAll();
        const [first, second] = objectsOf(className);

        host.state.showB = false;
        await nextTick();
        await settleAll();

        expect(second.setMap).toHaveBeenCalledWith(null);
        expect(first.setMap).not.toHaveBeenCalledWith(null);
      });

      it('removes only the first object when the first instance is unmounted', async () => {
        const host = mountPair(component, exposedName, {}, {});
        await settleAll();
        const [first, second] = objectsOf(className);

        host.state.showA = false;
        await nextTick();
        await settleAll();

        expect(first.setMap).toHaveBeenCalledWith(null);
        expect(second.setMap).not.toHaveBeenCalledWith(null);
      });

      it('keeps the composable without key pointing to the first instance after the second is unmounted', async () => {
        const host = mountPair(component, exposedName, {}, {});
        await settleAll();
        const [first] = objectsOf(className);

        host.state.showB = false;
        await nextTick();
        await settleAll();

        await expect(composablePromise()).resolves.toBe(first);
      });
    },
  );

  describe('Polygon', () => {
    it('applies a new paths value only to the polygon that changed', async () => {
      const host = mountPair(Polygon, 'polygonShapePromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('Polygon');
      const paths = [[{ lat: 1, lng: 1 }]];

      host.state.propsB = { paths };
      await nextTick();
      await settleAll();

      expect(second.setPaths).toHaveBeenCalledWith(paths);
      expect(first.setPaths).not.toHaveBeenCalled();
    });
  });

  describe('Polyline', () => {
    it('applies a new path value only to the polyline that changed', async () => {
      const host = mountPair(Polyline, 'polylineShapePromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('Polyline');
      const path = [{ lat: 1, lng: 1 }];

      host.state.propsB = { path };
      await nextTick();
      await settleAll();

      expect(second.setPath).toHaveBeenCalledWith(path);
      expect(first.setPath).not.toHaveBeenCalled();
    });
  });

  describe('HeatmapLayer', () => {
    it('applies new data only to the heatmap that changed', async () => {
      const host = mountPair(HeatmapLayer, 'heatmapLayerPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('HeatmapLayer');
      const data = [{ lat: 1, lng: 1 }];

      host.state.propsB = { data };
      await nextTick();
      await settleAll();

      expect(second.setData).toHaveBeenCalledWith(data);
      expect(first.setData).not.toHaveBeenCalled();
    });
  });

  describe('DrawingManager', () => {
    it('applies new drawingControlOptions only to the manager that changed', async () => {
      const host = mountPair(DrawingManager, 'drawingManagerPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('DrawingManager');

      host.state.propsB = { drawingControlOptions: { position: 'TOP_LEFT' } };
      await nextTick();
      await settleAll();

      expect(second.setOptions).toHaveBeenCalled();
      expect(first.setOptions).not.toHaveBeenCalled();
    });

    it('sets the drawing mode only on the manager whose method was called', async () => {
      const host = mountPair(DrawingManager, 'drawingManagerPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('DrawingManager');

      await (
        host.wrapper.findAllComponents(DrawingManager)[1]!.vm as any
      ).setDrawingMode('circle');
      await settleAll();

      expect(second.setDrawingMode).toHaveBeenCalledWith('circle');
      expect(first.setDrawingMode).not.toHaveBeenCalled();
    });
  });

  describe('StreetViewPanorama', () => {
    const mountPanoramas = () =>
      mountPair(
        StreetViewPanorama,
        'streetViewPanoramaPromise',
        {},
        {},
        { inMap: false },
      );

    it('exposes its own panorama', async () => {
      const host = mountPanoramas();
      await settleAll();
      const [first, second] = objectsOf('StreetViewPanorama');

      expect(objectsOf('StreetViewPanorama')).toHaveLength(2);
      await expect(host.a()).resolves.toBe(first);
      await expect(host.b()).resolves.toBe(second);
      await expect(useStreetViewPanoramaPromise()).resolves.toBe(first);
    });

    it('applies zoom, pov and pano only to the panorama that changed', async () => {
      const host = mountPanoramas();
      await settleAll();
      const [first, second] = objectsOf('StreetViewPanorama');

      host.state.propsB = { zoom: 5, pov: { heading: 1, pitch: 2 }, pano: 'p' };
      await nextTick();
      await settleAll();

      expect(second.setZoom).toHaveBeenCalledWith(5);
      expect(second.setPov).toHaveBeenCalled();
      expect(second.setPano).toHaveBeenCalledWith('p');
      expect(first.setZoom).not.toHaveBeenCalled();
      expect(first.setPov).not.toHaveBeenCalled();
      expect(first.setPano).not.toHaveBeenCalled();

      // and the other way round, so the result does not depend on which
      // instance finished its setup first
      host.state.propsA = { zoom: 7, pov: { heading: 3, pitch: 4 }, pano: 'q' };
      await nextTick();
      await settleAll();

      expect(first.setZoom).toHaveBeenCalledWith(7);
      expect(first.setPov).toHaveBeenCalled();
      expect(first.setPano).toHaveBeenCalledWith('q');
      expect(second.setZoom).not.toHaveBeenCalledWith(7);
      expect(second.setPano).not.toHaveBeenCalledWith('q');
    });

    it('resizes only its own panorama', async () => {
      const host = mountPanoramas();
      await settleAll();
      const [first, second] = objectsOf('StreetViewPanorama');

      await (
        host.wrapper.findAllComponents(StreetViewPanorama)[1]!.vm as any
      ).resize();

      const calls = (googleFake.maps.event.trigger as any).mock.calls;
      expect(calls.some(([o]: any[]) => o === second)).toBe(true);
      expect(calls.some(([o]: any[]) => o === first)).toBe(false);
    });
  });

  describe('InfoWindow', () => {
    it('exposes its own info window', async () => {
      const host = mountPair(InfoWindow, 'infoWindowPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('InfoWindow');

      await expect(host.a()).resolves.toBe(first);
      await expect(host.b()).resolves.toBe(second);
      await expect(useInfoWindowPromise()).resolves.toBe(first);
    });

    it('applies content and position only to the info window that changed', async () => {
      const host = mountPair(InfoWindow, 'infoWindowPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('InfoWindow');

      host.state.propsB = { content: 'hi', position: { lat: 1, lng: 1 } };
      await nextTick();
      await settleAll();

      expect(second.setContent).toHaveBeenCalledWith('hi');
      expect(second.setPosition).toHaveBeenCalled();
      expect(first.setContent).not.toHaveBeenCalled();
      expect(first.setPosition).not.toHaveBeenCalled();

      // and the other way round, so the result does not depend on which
      // instance finished its setup first
      host.state.propsA = { content: 'bye', position: { lat: 2, lng: 2 } };
      await nextTick();
      await settleAll();

      expect(first.setContent).toHaveBeenCalledWith('bye');
      expect(first.setPosition).toHaveBeenCalled();
      expect(second.setContent).not.toHaveBeenCalledWith('bye');
      expect(second.setPosition).not.toHaveBeenCalledWith({ lat: 2, lng: 2 });
    });

    it('opens and closes only the info window whose opened prop changed', async () => {
      const host = mountPair(InfoWindow, 'infoWindowPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('InfoWindow');
      first.open.mockClear();
      first.close.mockClear();

      host.state.propsB = { opened: true };
      await nextTick();
      await settleAll();

      expect(second.open).toHaveBeenCalled();
      expect(first.open).not.toHaveBeenCalled();

      host.state.propsB = { opened: false };
      await nextTick();
      await settleAll();

      expect(second.close).toHaveBeenCalled();
      expect(first.close).not.toHaveBeenCalled();
    });

    it('closes only its own info window on unmount', async () => {
      const host = mountPair(InfoWindow, 'infoWindowPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('InfoWindow');
      first.close.mockClear();
      second.close.mockClear();

      host.state.showB = false;
      await nextTick();
      await settleAll();

      expect(second.close).toHaveBeenCalled();
      expect(first.close).not.toHaveBeenCalled();
    });
  });

  describe('Marker', () => {
    it('exposes its own marker', async () => {
      const host = mountPair(Marker, 'markerPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('AdvancedMarkerElement');

      await expect(host.a()).resolves.toBe(first);
      await expect(host.b()).resolves.toBe(second);
      await expect(useMarkerPromise()).resolves.toBe(first);
    });

    it('removes only the second marker from the map when the second is unmounted', async () => {
      const host = mountPair(Marker, 'markerPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('AdvancedMarkerElement');
      first.map = 'on-map';
      second.map = 'on-map';

      host.state.showB = false;
      await nextTick();
      await settleAll();

      expect(second.map).toBeNull();
      expect(first.map).toBe('on-map');
    });

    it('removes only the first marker from the map when the first is unmounted', async () => {
      const host = mountPair(Marker, 'markerPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('AdvancedMarkerElement');
      first.map = 'on-map';
      second.map = 'on-map';

      host.state.showA = false;
      await nextTick();
      await settleAll();

      expect(first.map).toBeNull();
      expect(second.map).toBe('on-map');
    });
  });

  describe('InfoWindow and markers', () => {
    const mountMarkersWithInfoWindow = (infoWindowProps: object) => {
      const Root = defineComponent({
        setup: () => () =>
          h(
            MapLayer,
            { center: { lat: 1, lng: 1 } },
            {
              default: () => [
                h(Marker, { markerKey: 'one' }),
                h(Marker, { markerKey: 'two' }),
                h(InfoWindow, { opened: true, ...infoWindowProps }),
              ],
            },
          ),
      });

      return mountTracked(Root);
    };

    it('anchors an info window to the marker of its marker-key', async () => {
      mountMarkersWithInfoWindow({ markerKey: 'two' });
      await settleAll();
      const [, secondMarker] = objectsOf('AdvancedMarkerElement');
      const [infoWindow] = objectsOf('InfoWindow');

      expect(infoWindow.open.mock.calls.at(-1)?.[0].anchor).toBe(secondMarker);
    });
  });

  describe('Cluster', () => {
    const mountClusters = () => {
      const state = reactive({ showB: true });
      const Root = defineComponent({
        setup: () => () =>
          h(
            MapLayer,
            { center: { lat: 1, lng: 1 } },
            {
              default: () => [
                h(Cluster, null, {
                  default: () => h(Marker, { title: 'a' }),
                }),
                state.showB
                  ? h(Cluster, null, {
                      default: () => h(Marker, { title: 'b' }),
                    })
                  : null,
              ],
            },
          ),
      });

      return { state, wrapper: mountTracked(Root) };
    };

    it('adds the markers to the cluster that contains them', async () => {
      mountClusters();
      await settleAll();
      const [firstCluster, secondCluster] = objectsOf('MarkerClusterer');
      const [firstMarker, secondMarker] = objectsOf('AdvancedMarkerElement');

      expect(firstCluster.addMarker).toHaveBeenCalledWith(firstMarker);
      expect(secondCluster.addMarker).toHaveBeenCalledWith(secondMarker);
      expect(firstCluster.addMarker).not.toHaveBeenCalledWith(secondMarker);
    });

    it('cleans only its own cluster when the second is unmounted', async () => {
      const { state } = mountClusters();
      await settleAll();
      const [firstCluster, secondCluster] = objectsOf('MarkerClusterer');

      state.showB = false;
      await nextTick();
      await settleAll();

      expect(secondCluster.setMap).toHaveBeenCalledWith(null);
      expect(firstCluster.clearMarkers).not.toHaveBeenCalled();
      expect(firstCluster.setMap).not.toHaveBeenCalledWith(null);
      await expect(useClusterPromise()).resolves.toBe(firstCluster);
    });

    it('exposes its own cluster', async () => {
      const host = mountPair(Cluster, 'clusterPromise', {}, {});
      await settleAll();
      const [first, second] = objectsOf('MarkerClusterer');

      await expect(host.a()).resolves.toBe(first);
      await expect(host.b()).resolves.toBe(second);
    });
  });

  describe('MapLayer', () => {
    const mountMaps = () => {
      const state = reactive({ zoomB: 3 });
      const refs: { a?: any; b?: any } = {};
      const Root = defineComponent({
        setup: () => () =>
          h('div', [
            h(
              MapLayer,
              {
                center: { lat: 1, lng: 1 },
                zoom: 2,
                ref: (el: any) => {
                  refs.a = el;
                },
              },
              { default: () => h(Marker, { title: 'a' }) },
            ),
            h(
              MapLayer,
              {
                center: { lat: 2, lng: 2 },
                zoom: state.zoomB,
                ref: (el: any) => {
                  refs.b = el;
                },
              },
              { default: () => h(Marker, { title: 'b' }) },
            ),
          ]),
      });

      return { state, refs, wrapper: mountTracked(Root) };
    };

    it('exposes its own map', async () => {
      const { refs } = mountMaps();
      await settleAll();
      const [first, second] = objectsOf('Map');

      expect(objectsOf('Map')).toHaveLength(2);
      await expect(refs.a.mapPromise).resolves.toBe(first);
      await expect(refs.b.mapPromise).resolves.toBe(second);
      await expect(useMapPromise()).resolves.toBe(first);
    });

    it('applies a new zoom only to the map that changed', async () => {
      const { state } = mountMaps();
      await settleAll();
      const [first, second] = objectsOf('Map');

      state.zoomB = 9;
      await nextTick();
      await settleAll();

      expect(second.setZoom).toHaveBeenCalledWith(9);
      expect(first.setZoom).not.toHaveBeenCalled();
    });

    it('runs the exposed methods only on its own map', async () => {
      const { refs } = mountMaps();
      await settleAll();
      const [first, second] = objectsOf('Map');

      await refs.b.panTo({ lat: 5, lng: 5 });
      await refs.b.panBy(1, 2);

      expect(second.panTo).toHaveBeenCalled();
      expect(second.panBy).toHaveBeenCalled();
      expect(first.panTo).not.toHaveBeenCalled();
      expect(first.panBy).not.toHaveBeenCalled();
    });

    it('creates its own map for a keyless map that is mounted after another one', async () => {
      const state = reactive({ showB: false });
      const refs: { a?: any; b?: any } = {};
      const Root = defineComponent({
        setup: () => () =>
          h('div', [
            h(MapLayer, {
              center: { lat: 1, lng: 1 },
              ref: (el: any) => {
                refs.a = el;
              },
            }),
            state.showB
              ? h(MapLayer, {
                  center: { lat: 2, lng: 2 },
                  ref: (el: any) => {
                    refs.b = el;
                  },
                })
              : null,
          ]),
      });
      mountTracked(Root);
      await settleAll();

      state.showB = true;
      await nextTick();
      await settleAll();
      const [first, second] = objectsOf('Map');

      expect(objectsOf('Map')).toHaveLength(2);
      await expect(refs.a.mapPromise).resolves.toBe(first);
      await expect(refs.b.mapPromise).resolves.toBe(second);
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('keeps recycling the map of a keyless map that is mounted again', async () => {
      const state = reactive({ show: true });
      const refs: { a?: any } = {};
      const Root = defineComponent({
        setup: () => () =>
          state.show
            ? h(MapLayer, {
                center: { lat: 1, lng: 1 },
                ref: (el: any) => {
                  refs.a = el;
                },
              })
            : null,
      });
      mountTracked(Root);
      await settleAll();
      const [first] = objectsOf('Map');

      state.show = false;
      await nextTick();
      await settleAll();
      state.show = true;
      await nextTick();
      await settleAll();

      expect(objectsOf('Map')).toHaveLength(1);
      await expect(refs.a.mapPromise).resolves.toBe(first);
    });

    /** Two maps (without key, or with the same one) that can be added and removed */
    const mountMapPair = (mapKey?: string) => {
      const state = reactive({ showA: true, showB: true });
      const refs: { a?: any; b?: any } = {};
      const props = (name: 'a' | 'b') => ({
        center: { lat: 1, lng: 1 },
        ...(mapKey ? { mapKey } : {}),
        ref: (el: any) => {
          refs[name] = el;
        },
      });
      const Root = defineComponent({
        setup: () => () =>
          h('div', [
            state.showA ? h(MapLayer, props('a')) : null,
            state.showB ? h(MapLayer, props('b')) : null,
          ]),
      });
      mountTracked(Root);

      return { state, refs };
    };

    const toggle = async (state: object, patch: object) => {
      Object.assign(state, patch);
      await nextTick();
      await settleAll();
    };

    it.each([
      ['without key', undefined],
      ['with the same key', 'repeated-map-key'],
    ])(
      'reuses the maps of two maps %s over several rounds',
      async (_label, mapKey) => {
        const { state, refs } = mountMapPair(mapKey);
        await settleAll();
        const created = new Set(objectsOf('Map'));
        expect(created.size).toBe(2);

        for (let round = 0; round < 3; round += 1) {
          await toggle(state, { showA: false, showB: false });
          await toggle(state, { showA: true, showB: true });
          const a = await refs.a.mapPromise;
          const b = await refs.b.mapPromise;

          expect(a).not.toBe(b);
          expect(created.has(a)).toBe(true);
          expect(created.has(b)).toBe(true);
          expect(objectsOf('Map')).toHaveLength(2);
        }
      },
    );

    it('never gives a map that is in use to a map that is added', async () => {
      const { state, refs } = mountMapPair();
      await settleAll();
      const [first, second] = objectsOf('Map');

      // the second map is not the owner of the record: it is still reusable
      await toggle(state, { showB: false });
      await toggle(state, { showB: true });

      expect(objectsOf('Map')).toHaveLength(2);
      await expect(refs.a.mapPromise).resolves.toBe(first);
      await expect(refs.b.mapPromise).resolves.toBe(second);
    });

    it('gives a free map to only one of the maps that are added in the same tick', async () => {
      const { state, refs } = mountMapPair();
      await settleAll();
      await toggle(state, { showA: false, showB: false });
      expect(objectsOf('Map')).toHaveLength(2);

      // one free map and the other one is created
      await toggle(state, { showA: true });
      await toggle(state, { showB: true });
      const a = await refs.a.mapPromise;
      const b = await refs.b.mapPromise;

      expect(a).not.toBe(b);
      expect(objectsOf('Map')).toHaveLength(2);
    });

    it('does not reuse the same map twice when two maps are added in the same tick', async () => {
      const { state, refs } = mountMapPair();
      await settleAll();
      await toggle(state, { showA: false, showB: false });
      // only the record is left free: drop the other one
      const [first] = objectsOf('Map');
      const record = (window as any).__gmc__;
      expect(record.map).toBe(first);
      expect(record.div).toBeDefined();
      Reflect.deleteProperty(window, '__gmcfree__');

      await toggle(state, { showA: true, showB: true });
      const a = await refs.a.mapPromise;
      const b = await refs.b.mapPromise;

      expect(a).not.toBe(b);
    });

    it('does not leave the div of a map that is in use as free', async () => {
      const { state, refs } = mountMapPair();
      await settleAll();
      const [first] = objectsOf('Map');

      await toggle(state, { showB: false });
      // the first map is still mounted: its record has no free div
      expect((window as any).__gmc__.map).toBe(first);
      expect((window as any).__gmc__.div).toBeUndefined();

      await toggle(state, { showB: true });
      await expect(refs.a.mapPromise).resolves.toBe(first);
      await expect(refs.b.mapPromise).resolves.not.toBe(first);
    });

    it('keeps the record for the first map when other maps are added later', async () => {
      const { state } = mountMapPair();
      await settleAll();
      const [first] = objectsOf('Map');
      const record = (window as any).__gmc__;

      expect(record.map).toBe(first);
      await toggle(state, { showA: false });
      expect((window as any).__gmc__.map).toBe(first);
      expect((window as any).__gmc__.div).toBeDefined();
    });

    /** A list of maps, to add and remove several of them at once */
    const mountMapList = (count: number) => {
      const state = reactive({ shown: count, zoom: 2 });
      const refs: any[] = [];
      const Root = defineComponent({
        setup: () => () =>
          h(
            'div',
            Array.from({ length: state.shown }, (_unused, index) =>
              h(MapLayer, {
                center: { lat: 1, lng: 1 },
                zoom: state.zoom,
                key: `map-${String(index)}`,
                ref: (el: any) => {
                  refs[index] = el;
                },
              }),
            ),
          ),
      });
      mountTracked(Root);

      return { state, refs };
    };

    it('takes a free map out of the list when it is used, so one map is never in two places', async () => {
      const { state, refs } = mountMapList(3);
      await settleAll();
      const created3 = new Set(objectsOf('Map'));
      expect(created3.size).toBe(3);

      await toggle(state, { shown: 0 });
      await toggle(state, { shown: 3 });
      const maps = await Promise.all(refs.map((ref) => ref.mapPromise));

      expect(new Set(maps).size).toBe(3);
      expect(maps.every((map) => created3.has(map))).toBe(true);
      expect(objectsOf('Map')).toHaveLength(3);
      expect(((window as any).__gmcfree__ ?? []).length).toBe(0);
    });

    it('reuses the map of a map that is removed and added in the same tick', async () => {
      const state = reactive({ id: 'one' });
      const refs: { a?: any } = {};
      const Root = defineComponent({
        setup: () => () =>
          h(MapLayer, {
            center: { lat: 1, lng: 1 },
            key: state.id,
            ref: (el: any) => {
              refs.a = el;
            },
          }),
      });
      mountTracked(Root);
      await settleAll();
      const [first] = objectsOf('Map');

      await toggle(state, { id: 'two' });

      expect(objectsOf('Map')).toHaveLength(1);
      await expect(refs.a.mapPromise).resolves.toBe(first);
    });

    it('gives the new options to a map that is reused', async () => {
      const { state, refs } = mountMapList(1);
      await settleAll();
      const [first] = objectsOf('Map');
      first.setOptions.mockClear();

      await toggle(state, { shown: 0 });
      await toggle(state, { zoom: 9, shown: 1 });

      await expect(refs[0].mapPromise).resolves.toBe(first);
      expect(first.setOptions).toHaveBeenCalledWith(
        expect.objectContaining({ zoom: 9 }),
      );
    });

    it('gives the children of each map their own map', async () => {
      mountMaps();
      await settleAll();
      const [firstMap, secondMap] = objectsOf('Map');
      const [firstMarker, secondMarker] = objectsOf('AdvancedMarkerElement');

      expect(firstMarker.__args[0].map).toBe(firstMap);
      expect(secondMarker.__args[0].map).toBe(secondMap);
    });
  });

  describe('Autocomplete', () => {
    const mountWidgets = () =>
      mountPair(Autocomplete, 'autocompletePromise', {}, {}, { inMap: false });

    it('exposes its own widget', async () => {
      const host = mountWidgets();
      await settleAll();
      const [first, second] = objectsOf('Autocomplete');

      expect(objectsOf('Autocomplete')).toHaveLength(2);
      await expect(host.a()).resolves.toBe(first);
      await expect(host.b()).resolves.toBe(second);
      await expect(useAutocompletePromise()).resolves.toBe(first);
    });

    it('applies new bounds only to the widget that changed', async () => {
      const host = mountWidgets();
      await settleAll();
      const [first, second] = objectsOf('Autocomplete');
      const bounds = { north: 1, south: 0, east: 1, west: 0 };

      host.state.propsB = { bounds };
      await nextTick();
      await settleAll();

      expect(second.setBounds).toHaveBeenCalledWith(bounds);
      expect(first.setBounds).not.toHaveBeenCalled();

      // and the other way round, so the result does not depend on which
      // instance finished its setup first
      const otherBounds = { north: 5, south: 4, east: 5, west: 4 };
      host.state.propsA = { bounds: otherBounds };
      await nextTick();
      await settleAll();

      expect(first.setBounds).toHaveBeenCalledWith(otherBounds);
      expect(second.setBounds).toHaveBeenCalledTimes(1);
    });

    it('applies new componentRestrictions only to the widget that changed', async () => {
      const host = mountWidgets();
      await settleAll();
      const [first, second] = objectsOf('Autocomplete');

      host.state.propsB = { componentRestrictions: { country: 'ar' } };
      await nextTick();
      await settleAll();

      expect(second.setComponentRestrictions).toHaveBeenCalledWith({
        country: 'ar',
      });
      expect(first.setComponentRestrictions).not.toHaveBeenCalled();
    });

    it('applies a new strictBounds only to the widget that changed', async () => {
      const host = mountWidgets();
      await settleAll();
      const [first, second] = objectsOf('Autocomplete');

      host.state.propsB = { strictBounds: true };
      await nextTick();
      await settleAll();

      expect(second.setOptions).toHaveBeenCalledWith({ strictBounds: true });
      expect(first.setOptions).not.toHaveBeenCalled();
    });
  });

  describe('PlaceAutocomplete', () => {
    const mountElements = () =>
      mountPair(
        PlaceAutocomplete,
        'placeAutocompletePromise',
        {},
        {},
        { inMap: false },
      );
    const elementsOnPage = () =>
      Array.from(
        document.querySelectorAll<HTMLElement & Record<string, unknown>>(
          'gmp-place-autocomplete',
        ),
      );

    it('exposes its own element', async () => {
      const host = mountElements();
      await settleAll();
      const [first, second] = elementsOnPage();

      expect(elementsOnPage()).toHaveLength(2);
      await expect(host.a()).resolves.toBe(first);
      await expect(host.b()).resolves.toBe(second);
      await expect(usePlaceAutocompletePromise()).resolves.toBe(first);
    });

    it('applies a new prop only to the element that changed', async () => {
      const host = mountElements();
      await settleAll();
      const [first, second] = elementsOnPage();

      host.state.propsB = { placeholder: 'second' };
      await nextTick();
      await settleAll();

      expect(second!.placeholder).toBe('second');
      expect(first!.placeholder).toBeNull();

      // and the other way round, so the result does not depend on which
      // instance finished its setup first
      host.state.propsA = {
        locationRestriction: { north: 1, south: 0, east: 1, west: 0 },
      };
      await nextTick();
      await settleAll();

      expect(first!.locationRestriction).toEqual({
        north: 1,
        south: 0,
        east: 1,
        west: 0,
      });
      expect(second!.locationRestriction).toBeNull();
      expect(second!.placeholder).toBe('second');
    });

    it('removes only the element of the instance that is unmounted, and hands the key to the next one', async () => {
      const host = mountElements();
      await settleAll();
      const [first, second] = elementsOnPage();

      host.state.showA = false;
      await nextTick();
      await settleAll();

      expect(first!.isConnected).toBe(false);
      expect(second!.isConnected).toBe(true);
      await expect(usePlaceAutocompletePromise()).resolves.toBe(second);

      host.state.showB = false;
      await nextTick();
      await settleAll();

      expect(second!.isConnected).toBe(false);
    });

    it('keeps the composable pointing to the first instance after the second is unmounted', async () => {
      const host = mountElements();
      await settleAll();
      const [first] = elementsOnPage();

      host.state.showB = false;
      await nextTick();
      await settleAll();

      await expect(usePlaceAutocompletePromise()).resolves.toBe(first);
    });
  });

  describe('setup failures', () => {
    const unhandled: unknown[] = [];
    let stopCapture: () => void;

    beforeEach(() => {
      unhandled.length = 0;
      stopCapture = captureUnhandledRejections(unhandled);
    });

    afterEach(async () => {
      await settle();
      stopCapture();
    });

    it('reports once the failure of the second instance and leaves the first one working', async () => {
      let constructed = 0;
      const original = googleFake.maps.importLibrary;
      googleFake.maps.importLibrary = () =>
        original().then((library) => ({
          ...library,
          Circle: function (...args: unknown[]) {
            constructed += 1;

            if (constructed === 2) {
              throw new Error('the second circle failed');
            }

            return fakeObject('Circle', args);
          },
        }));

      try {
        const host = mountPair(Circle, 'circleShapePromise', {}, {});
        await settleAll();
        const [first] = objectsOf('Circle');

        await expect(host.a()).resolves.toBe(first);
        const outcome = await outcomeOf(host.b());
        expect(outcome.status).toBe('rejected');
        expect(
          errorSpy.mock.calls.filter(
            ([message]) => message === 'the second circle failed',
          ),
        ).toHaveLength(1);
        // the new promise is not an extra unhandled rejection
        expect(unhandled).toHaveLength(0);
      } finally {
        googleFake.maps.importLibrary = original;
      }
    });

    it('reports once the failure of a map and does not repeat it in the children that have no key', async () => {
      const failure = new Error('the map failed');
      vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
        Promise.reject(failure),
      );
      const Root = defineComponent({
        setup: () => () =>
          h(
            MapLayer,
            { center: { lat: 1, lng: 1 } },
            {
              default: () => [
                h(Circle, { center: { lat: 1, lng: 1 }, radius: 1 }),
                h(Circle, { center: { lat: 2, lng: 2 }, radius: 2 }),
                h(Marker, { title: 'a' }),
                h(Marker, { title: 'b' }),
              ],
            },
          ),
      });

      mountTracked(Root);
      await settle();

      expect(
        errorSpy.mock.calls.filter(([message]) => message === failure.message),
      ).toHaveLength(1);
      // the failure of the map is still reported globally, only once
      expect(unhandled).toEqual([failure]);
    });
  });

  describe('promise of a key', () => {
    let keyId = 0;
    const uniqueKey = () => {
      keyId += 1;

      return `own-instance-spec-key-${String(keyId)}`;
    };

    /** A component that does what the GmapVue components do with their key */
    const probes: Record<
      string,
      { promise: Promise<unknown>; promiseDeferred: any }[]
    > = {};
    const Probe = defineComponent({
      props: { probeKey: { type: String, required: true } },
      setup(props) {
        const result = useComponentPromiseFactory<string>(props.probeKey);
        (probes[props.probeKey] ??= []).push(result);

        return () => h('div');
      },
    });

    const mountProbes = (key: string, count: number) => {
      const state = reactive({
        shown: Array.from({ length: count }, () => true),
      });
      const Root = defineComponent({
        setup: () => () =>
          h(
            'div',
            state.shown.map((shown, index) =>
              shown ? h(Probe, { probeKey: key, key: index }) : null,
            ),
          ),
      });

      return { state, wrapper: mountTracked(Root) };
    };

    const sharedPromiseOf = (key: string) => {
      return useComponentPromiseFactory<string>(key).promise;
    };

    it('gives the first component the promise of the key and the next ones their own', () => {
      const key = uniqueKey();
      mountProbes(key, 3);
      const [first, second, third] = probes[key]!;

      expect(second!.promise).not.toBe(first!.promise);
      expect(third!.promise).not.toBe(first!.promise);
      expect(third!.promise).not.toBe(second!.promise);
      expect(second!.promiseDeferred).not.toBe(first!.promiseDeferred);
      // outside of a component the promise of the key is the one of the first
      expect(sharedPromiseOf(key)).toBe(first!.promise);
    });

    it('settles the promise of the key only with the first component', async () => {
      const key = uniqueKey();
      mountProbes(key, 2);
      const [first, second] = probes[key]!;

      second!.promiseDeferred.resolve('second');
      first!.promiseDeferred.resolve('first');

      await expect(first!.promise).resolves.toBe('first');
      await expect(second!.promise).resolves.toBe('second');
      await expect(sharedPromiseOf(key)).resolves.toBe('first');
    });

    it('gives the first component the promise that was asked for before the mount', () => {
      const key = uniqueKey();
      const before = sharedPromiseOf(key);
      mountProbes(key, 2);

      expect(probes[key]![0]!.promise).toBe(before);
      expect(probes[key]![1]!.promise).not.toBe(before);
    });

    it('keeps the promise of the key when a component that is not the owner is unmounted', () => {
      const key = uniqueKey();
      const { state } = mountProbes(key, 2);
      const first = probes[key]![0]!;

      state.shown = [true, false];

      return nextTick().then(() => {
        expect(sharedPromiseOf(key)).toBe(first.promise);
      });
    });

    it('drops the promise of the key when its owner is unmounted and gives a new one to the next component', async () => {
      const key = uniqueKey();
      const { state } = mountProbes(key, 1);
      const old = probes[key]![0]!;

      state.shown = [false];
      await nextTick();
      expect(sharedPromiseOf(key)).not.toBe(old.promise);

      const again = mountProbes(key, 1);
      const newer = probes[key]!.at(-1)!;

      expect(newer.promise).not.toBe(old.promise);
      expect(again.wrapper).toBeDefined();
    });

    it('gives a new promise to a component that is mounted before the previous owner cleaned up', async () => {
      const key = uniqueKey();
      // the owner is replaced in the same tick, as `v-if` with a changed key does
      const state = reactive({ id: 0 });
      const Root = defineComponent({
        setup: () => () => h(Probe, { probeKey: key, key: state.id }),
      });
      mountTracked(Root);
      const old = probes[key]![0]!;

      state.id = 1;
      await nextTick();
      await settleAll();
      const replacement = probes[key]![1]!;

      expect(replacement.promise).not.toBe(old.promise);
      // the clean up of the old owner did not remove the promise of the new one
      expect(sharedPromiseOf(key)).toBe(replacement.promise);
    });

    const mountMixed = (key: string, kinds: ('ok' | 'fail')[]) => {
      const state = reactive({ shown: kinds.map(() => true) });
      const Root = defineComponent({
        setup: () => () =>
          h(
            'div',
            kinds.map((kind, index) =>
              state.shown[index]
                ? h(kind === 'ok' ? Probe : FailingProbe, {
                    probeKey: key,
                    key: index,
                  })
                : null,
            ),
          ),
      });

      // a setup that throws is reported to the app error handler
      const app = createApp(Root);
      app.config.errorHandler = () => undefined;
      app.mount(document.body.appendChild(document.createElement('div')));
      mountedWrappers.push({
        unmount: () => {
          app.unmount();
        },
      } as unknown as VueWrapper);

      return { state };
    };

    const FailingProbe = defineComponent({
      props: { probeKey: { type: String, required: true } },
      setup(props) {
        const result = useComponentPromiseFactory<string>(props.probeKey);
        (probes[props.probeKey] ??= []).push(result);

        throw new Error('the setup failed after the factory');
      },
    });

    it('hands the key to the next mounted component when the owner leaves', async () => {
      const key = uniqueKey();
      const { state } = mountProbes(key, 3);
      const [, second, third] = probes[key]!;

      state.shown = [false, true, true];
      await nextTick();
      expect(sharedPromiseOf(key)).toBe(second!.promise);
      second!.promiseDeferred.resolve('second');
      await expect(sharedPromiseOf(key)).resolves.toBe('second');

      state.shown = [false, false, true];
      await nextTick();
      expect(sharedPromiseOf(key)).toBe(third!.promise);
    });

    it('hands the key over when the owner failed in its setup and is removed', async () => {
      const key = uniqueKey();
      const { state } = mountMixed(key, ['fail', 'ok']);
      const [, second] = probes[key]!;

      state.shown = [false, true];
      await nextTick();
      // the failed setup never cleans up: the key is released by the registry
      await settleAll();

      expect(sharedPromiseOf(key)).toBe(second!.promise);
    });

    it('gives a new promise to the next component when the only owner failed in its setup', async () => {
      const key = uniqueKey();
      const { state } = mountMixed(key, ['fail']);
      const [old] = probes[key]!;

      state.shown = [false];
      await nextTick();
      await settleAll();

      expect(sharedPromiseOf(key)).not.toBe(old!.promise);
    });

    it('keeps a live promise when the owner is replaced in the same tick', async () => {
      const key = uniqueKey();
      const state = reactive({ ids: [0, 1] });
      const Root = defineComponent({
        setup: () => () =>
          h(
            'div',
            state.ids.map((id) => h(Probe, { probeKey: key, key: id })),
          ),
      });
      mountTracked(Root);
      const [owner] = probes[key]!;

      state.ids = [2, 1];
      await nextTick();
      await settleAll();
      const live = probes[key]!.filter((probe) => probe !== owner);

      expect(live.map((probe) => probe.promise)).toContain(
        sharedPromiseOf(key),
      );
      expect(sharedPromiseOf(key)).not.toBe(owner!.promise);
    });

    /** Records the promise of the key that its own hooks get while it unmounts */
    const seenByHooks: Record<string, Promise<unknown>[]> = {};
    const ObservingProbe = defineComponent({
      props: { probeKey: { type: String, required: true } },
      setup(props) {
        const result = useComponentPromiseFactory<string>(props.probeKey);
        (probes[props.probeKey] ??= []).push(result);
        onBeforeUnmount(() => {
          (seenByHooks[props.probeKey] ??= []).push(
            useMapPromise(props.probeKey),
          );
        });
        onUnmounted(() => {
          (seenByHooks[props.probeKey] ??= []).push(
            useMapPromise(props.probeKey),
          );
        });

        return () => h('div');
      },
    });

    it('keeps the promise of the owner for the hooks of its unmount, and then hands the key over', async () => {
      const key = uniqueKey();
      const state = reactive({ shown: [true, true] });
      const Root = defineComponent({
        setup: () => () =>
          h(
            'div',
            state.shown.map((shown, index) =>
              shown ? h(ObservingProbe, { probeKey: key, key: index }) : null,
            ),
          ),
      });
      mountTracked(Root);
      const [first, second] = probes[key]!;

      state.shown = [false, true];
      await nextTick();
      await settleAll();

      expect(seenByHooks[key]).toEqual([first!.promise, first!.promise]);
      expect(sharedPromiseOf(key)).toBe(second!.promise);
    });

    it('does nothing for a key that a mounted component holds, and removes the promise of a key that nobody holds', () => {
      const key = uniqueKey();
      mountProbes(key, 1);
      const [first] = probes[key]!;

      useDestroyPromisesOnUnmounted(key);
      expect(sharedPromiseOf(key)).toBe(first!.promise);

      const free = uniqueKey();
      const before = sharedPromiseOf(free);
      useDestroyPromisesOnUnmounted(free);
      expect(sharedPromiseOf(free)).not.toBe(before);
    });

    it('does not warn when a component is replaced by another one with the same string key in one tick', async () => {
      const key = uniqueKey();
      const state = reactive({ id: 1 });
      const Root = defineComponent({
        setup: () => () => h(ObservingProbe, { probeKey: key, key: state.id }),
      });
      mountTracked(Root);
      expect(warnSpy).not.toHaveBeenCalled();

      for (const id of [2, 3]) {
        state.id = id;
        await nextTick();
        await settleAll();
      }

      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('warns while other components with the same string key are mounted and stops when they are unmounted', async () => {
      const key = uniqueKey();
      const { state } = mountProbes(key, 3);
      expect(warnSpy).toHaveBeenCalledTimes(2);

      state.shown = [false, true, true];
      await nextTick();
      await settleAll();
      const extra = mountProbes(key, 1);
      expect(warnSpy).toHaveBeenCalledTimes(3);

      state.shown = [false, false, false];
      extra.state.shown = [false];
      await nextTick();
      await settleAll();
      warnSpy.mockClear();
      const again = mountProbes(key, 1);

      expect(warnSpy).not.toHaveBeenCalled();
      expect(again.wrapper).toBeDefined();
    });

    it.each([
      ['Marker', Marker, 'AdvancedMarkerElement', useMarkerPromise],
      ['Circle', Circle, 'Circle', useCirclePromise],
    ] as const)(
      'gives the %s to a hook of its parent while it is unmounted',
      async (_label, component, className, composablePromise) => {
        const state = reactive({ show: true });
        const seen: Record<string, Promise<unknown>> = {};
        const Parent = defineComponent({
          setup() {
            onBeforeUnmount(() => {
              seen.before = composablePromise();
            });
            onUnmounted(() => {
              seen.after = composablePromise();
            });

            return () =>
              h(
                MapLayer,
                { center: { lat: 1, lng: 1 } },
                { default: () => h(component) },
              );
          },
        });
        const Root = defineComponent({
          setup: () => () => (state.show ? h(Parent) : null),
        });
        mountTracked(Root);
        await settleAll();
        const [object] = objectsOf(className);

        state.show = false;
        await nextTick();
        await settleAll();

        await expect(
          Promise.race([
            seen.before,
            new Promise((resolve) =>
              setTimeout(() => {
                resolve('pending');
              }, 30),
            ),
          ]),
        ).resolves.toBe(object);
        await expect(
          Promise.race([
            seen.after,
            new Promise((resolve) =>
              setTimeout(() => {
                resolve('pending');
              }, 30),
            ),
          ]),
        ).resolves.toBe(object);
      },
    );

    it('gives the map to the children and the page that ask for it while a single map is unmounted', async () => {
      const state = reactive({ show: true });
      const seen: Record<string, Promise<unknown>> = {};
      const Child = defineComponent({
        setup() {
          onBeforeUnmount(() => {
            seen.childBefore = useMapPromise();
          });
          onUnmounted(() => {
            seen.childAfter = useMapPromise();
          });

          return () => h('div');
        },
      });
      const Parent = defineComponent({
        setup() {
          onBeforeUnmount(() => {
            seen.pageBefore = useMapPromise();
          });
          onUnmounted(() => {
            seen.pageAfter = useMapPromise();
          });

          return () =>
            h(
              MapLayer,
              { center: { lat: 1, lng: 1 } },
              { default: () => h(Child) },
            );
        },
      });
      const Root = defineComponent({
        setup: () => () => (state.show ? h(Parent) : null),
      });
      mountTracked(Root);
      await settleAll();
      const [map] = objectsOf('Map');

      state.show = false;
      await nextTick();
      await settleAll();

      for (const name of [
        'childBefore',
        'childAfter',
        'pageBefore',
        'pageAfter',
      ]) {
        await expect(
          Promise.race([
            seen[name],
            new Promise((resolve) =>
              setTimeout(() => {
                resolve('pending');
              }, 30),
            ),
          ]),
        ).resolves.toBe(map);
      }
    });

    it('gives each marker its own object when the first one is replaced in the same tick', async () => {
      const state = reactive({ id: 0 });
      const Root = defineComponent({
        setup: () => () =>
          h(
            MapLayer,
            { center: { lat: 1, lng: 1 } },
            { default: () => h(Marker, { key: state.id }) },
          ),
      });
      mountTracked(Root);
      await settleAll();

      state.id = 1;
      await nextTick();
      await settleAll();
      const [, replacement] = objectsOf('AdvancedMarkerElement');

      await expect(useMarkerPromise()).resolves.toBe(replacement);
    });

    it('keeps the duplicate key warning and gives each component its own promise', () => {
      const key = uniqueKey();
      mountProbes(key, 2);

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]?.[0]).toContain(key);
      expect(warnSpy.mock.calls[0]?.[0]).toContain(
        'its own Google Maps object',
      );
      expect(warnSpy.mock.calls[0]?.[0]).not.toContain('same Google Maps');
    });
  });

  describe('pluginComponentBuilder', () => {
    const buildCustom = (seen: unknown[]) =>
      pluginComponentBuilder({
        name: 'custom',
        mappedProps: {},
        props: {},
        events: [],
        ctr: () => klass('Custom') as any,
        afterCreate(instance: any) {
          seen.push(instance.__args[0].map);
        },
      } as any);

    it('attaches a custom component to the map of its parent', async () => {
      const seen: unknown[] = [];
      const Custom = buildCustom(seen);
      const Root = defineComponent({
        setup: () => () =>
          h('div', [
            h(
              MapLayer,
              { center: { lat: 1, lng: 1 } },
              { default: () => h(Custom) },
            ),
            h(
              MapLayer,
              { center: { lat: 2, lng: 2 } },
              { default: () => h(Custom) },
            ),
          ]),
      });
      mountTracked(Root);
      await settleAll();
      const [firstMap, secondMap] = objectsOf('Map');

      expect(seen).toEqual([firstMap, secondMap]);
    });

    it('keeps using the map promise of the key when there is no parent map', async () => {
      const seen: unknown[] = [];
      const Custom = buildCustom(seen);
      const Root = defineComponent({
        setup: () => () =>
          h('div', [h(MapLayer, { center: { lat: 1, lng: 1 } }), h(Custom)]),
      });
      mountTracked(Root);
      await settleAll();

      expect(seen).toEqual([objectsOf('Map')[0]]);
    });
  });
});
