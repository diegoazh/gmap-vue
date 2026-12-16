import { flushPromises, mount } from '@vue/test-utils';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import type { ComponentInstance } from 'vue';
import { h } from 'vue';
import { Circle, KmlLayer, MapLayer, Marker } from '../src/components';
import * as composables from '../src/composables';
import { useMapPromise } from '../src/composables';
import { $mapPromise } from '../src/keys';
import { googleMock, mapValues, valueMocks } from './mocks/global.mock';
import {
  captureUnhandledRejections,
  describeSetupFailure,
  outcomeOf,
  rejectedPromise,
  settle,
} from './mocks/setup-failure';

describe('MapLayer component', () => {
  beforeAll(() => {
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be mounted successfully', async () => {
    // given
    const wrapper = mount(MapLayer, { props: { center: { lat: 1, lng: 1 } } });

    // when
    await flushPromises();

    // then
    expect(wrapper).not.toBeNull();
  });

  it('should render a correct DOM and export a mapPromise', async () => {
    // given
    const props = { center: { lat: 1, lng: 1 }, mapKey: 'myMap' };
    vi.stubGlobal('window', { __gmc__: undefined });
    const wrapper = mount(MapLayer, {
      props,
      slots: { visible: h('div') },
    });
    const { mapKey, ...propsInOptions } = props;

    // when
    await flushPromises();
    const component = wrapper.getCurrentComponent();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.find('gmv-map-container')).toBeDefined();
    expect(wrapper.find('gmv-map')).toBeDefined();
    expect(wrapper.find('gmv-map-hidden')).toBeDefined();
    expect(Object.keys(component.slots).length).toEqual(1);
    expect(mapValues.options).toEqual({
      ...propsInOptions,
      clickableIcons: true,
      disableDefaultUI: false,
      fullscreenControl: true,
      gestureHandling: 'auto',
      keyboardShortcuts: true,
      mapTypeControl: true,
      mapTypeId: 'roadmap',
      rotateControl: true,
      scaleControl: true,
      streetViewControl: true,
      zoomControl: true,
    });
    expect(component.exposed?.mapPromise).instanceOf(Promise);
    wrapper.unmount();
  });

  it('should emit the correct events', async () => {
    // given
    vi.stubGlobal('window', { __gmc__: undefined });
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 } },
      slots: { visible: h('div') },
    });

    // when
    await flushPromises();
    mapValues.centerChanged?.();
    mapValues.centerChanged?.();
    mapValues.zoomChanged?.();
    mapValues.boundsChanged?.();
    const centerChangedEmitted = wrapper.emitted('center_changed');
    const zoomChangedEmitted = wrapper.emitted('zoom_changed');
    const boundsChangedEmitted = wrapper.emitted('bounds_changed');

    // then
    expect(centerChangedEmitted).toHaveLength(2);
    expect(centerChangedEmitted?.[0]).toEqual([valueMocks.center]);
    expect(centerChangedEmitted?.[1]).toEqual([valueMocks.center]);
    expect(zoomChangedEmitted).toHaveLength(1);
    expect(zoomChangedEmitted?.[0]).toEqual([valueMocks.zoom]);
    expect(boundsChangedEmitted).toHaveLength(1);
    expect(boundsChangedEmitted?.[0]).toEqual([valueMocks.bounds]);
  });

  it('should release the default key when the component is unmounted', async () => {
    // given
    const props = { center: { lat: 1, lng: 1 } };
    vi.stubGlobal('window', { __gmc__: undefined });
    const wrapper = mount(MapLayer, {
      props,
      slots: { visible: h('div') },
    });

    // when
    await flushPromises();
    const promise = (
      wrapper.getCurrentComponent().exposed as Record<string, Promise<unknown>>
    ).mapPromise;
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useMapPromise()).not.toBe(promise);
  });

  it('should release the custom key when the component is unmounted', async () => {
    // given
    const props = { center: { lat: 1, lng: 1 }, mapKey: 'myMap' };
    vi.stubGlobal('window', { __gmc__: undefined });
    const wrapper = mount(MapLayer, {
      props,
      slots: { visible: h('div') },
    });

    // when
    await flushPromises();
    const promise = (
      wrapper.getCurrentComponent().exposed as Record<string, Promise<unknown>>
    ).mapPromise;
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useMapPromise(props.mapKey)).not.toBe(promise);
  });

  it('should call setCenter on the map instance when the center prop changes', async () => {
    // given
    vi.stubGlobal('window', { __gmc__: undefined });
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 } },
    });
    await flushPromises();

    // when
    await wrapper.setProps({ center: { lat: 5, lng: 10 } });
    await flushPromises();

    // then
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    expect(mapValues.mapInstance?.setCenter).toHaveBeenCalledWith({
      lat: 5,
      lng: 10,
    });
  });

  describe('map key resolution', () => {
    const unmountAndGetPromise = async (props: Record<string, unknown>) => {
      vi.stubGlobal('window', { __gmc__: undefined });
      const wrapper = mount(MapLayer, {
        props: { center: { lat: 1, lng: 1 }, ...props },
        slots: { visible: h('div') },
      });
      await flushPromises();
      const promise = (
        wrapper.getCurrentComponent().exposed as Record<
          string,
          Promise<unknown>
        >
      ).mapPromise;
      wrapper.unmount();
      await flushPromises();

      return promise;
    };

    it.each([
      ['the mapKey prop', { mapKey: 'myMap' }, 'myMap'],
      [
        'the mapKey prop over the recycle option',
        { mapKey: 'myMap', options: { recycle: 'recycled' } },
        'myMap',
      ],
      [
        'the recycle option when the mapKey prop is empty',
        { mapKey: '', options: { recycle: 'recycled' } },
        'recycled',
      ],
      [
        'the recycle option when there is no mapKey prop',
        { options: { recycle: 'recycled' } },
        'recycled',
      ],
      [
        'the default promise key when there is neither a mapKey nor a recycle option',
        {},
        $mapPromise,
      ],
      [
        'the default promise key when the mapKey prop is empty',
        { mapKey: '' },
        $mapPromise,
      ],
    ])(
      'should release %s when it is unmounted',
      async (_name, props, expected) => {
        // when
        const promise = await unmountAndGetPromise(props);

        // then
        expect(
          composables.useComponentPromiseFactory(expected).promise,
        ).not.toBe(promise);
        composables.useDestroyPromisesOnUnmounted(expected);
      },
    );
  });
});

describe('MapLayer component setup failure', () => {
  describeSetupFailure({
    component: MapLayer,
    props: { center: { lat: 1, lng: 1 } },
    exposedPromise: 'mapPromise',
    keyProp: 'mapKey',
    source: 'loader',
    watchedProps: { zoom: 9 },
    methods: [
      'resize',
      'resizePreserveCenter',
      'panBy',
      'panTo',
      'panToBounds',
      'fitBounds',
    ],
  });
});

describe('MapLayer with a failed map', () => {
  it('should make the children reject with the error of the map', async () => {
    // given
    const unhandled: unknown[] = [];
    const stopCapture = captureUnhandledRejections(unhandled);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const loaderError = new Error('the Google Maps API failed to load');
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
      rejectedPromise(loaderError),
    );
    const template = '<div></div>';
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'failed-map' },
      slots: {
        default: () => [
          h(
            { ...Circle, template },
            { circleKey: 'child-circle', mapKey: 'failed-map' },
          ),
          h(
            { ...Marker, template },
            { markerKey: 'child-marker', mapKey: 'failed-map' },
          ),
        ],
      },
      global: { provide: {} },
    });

    // when
    const [map, circle, marker] = await Promise.all([
      outcomeOf(composables.useMapPromise('failed-map')),
      outcomeOf(composables.useCirclePromise('child-circle')),
      outcomeOf(composables.useMarkerPromise('child-marker')),
    ]);
    wrapper.unmount();
    await settle();
    stopCapture();

    // then
    for (const outcome of [map, circle, marker]) {
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error).toBe(loaderError);
    }
    expect(unhandled).toHaveLength(1);
  });
});

describe('MapLayer with a failed map and many children', () => {
  const MARKERS = 20;
  const template = '<div></div>';
  const unhandled: unknown[] = [];
  let stopCapture: () => void;
  let consoleError: MockInstance;

  beforeEach(() => {
    unhandled.length = 0;
    stopCapture = captureUnhandledRejections(unhandled);
    consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    consoleError.mockClear();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    stopCapture();
  });

  const mountFailedMap = (reason: unknown) => {
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
      rejectedPromise(reason),
    );
    return mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'many-failed-map' },
      slots: {
        default: () => [
          ...Array.from({ length: MARKERS }, (_, index) =>
            h(
              { ...Marker, template },
              { markerKey: `many-marker-${String(index)}` },
            ),
          ),
          h({ ...KmlLayer, template }, { kmlKey: 'many-kml' }),
        ],
      },
    });
  };

  it('should report the failure once and reject every child with the error of the map', async () => {
    // given
    const loaderError = new Error('the Google Maps API failed to load');
    const wrapper = mountFailedMap(loaderError);

    // when
    const outcomes = await Promise.all([
      ...Array.from({ length: MARKERS }, (_, index) =>
        outcomeOf(composables.useMarkerPromise(`many-marker-${String(index)}`)),
      ),
      outcomeOf(composables.useKmlPromise('many-kml')),
    ]);
    await settle();
    wrapper.unmount();
    await settle();

    // then
    expect(outcomes).toHaveLength(MARKERS + 1);
    for (const outcome of outcomes) {
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error).toBe(loaderError);
    }
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(loaderError.message);
    expect(unhandled).toHaveLength(1);
  });

  it('should report a failed map once, globally, even when its children handle the promise', async () => {
    // given
    const loaderError = new Error('the Google Maps API failed to load');
    const wrapper = mountFailedMap(loaderError);

    // when
    await settle();
    wrapper.unmount();
    await settle();

    // then
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(unhandled).toHaveLength(1);
  });

  it('should report a failed map without children once, globally', async () => {
    // given
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
      rejectedPromise(new Error('childless failure')),
    );
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'childless-failed-map' },
    });

    // when
    await settle();
    wrapper.unmount();
    await settle();

    // then
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(unhandled).toHaveLength(1);
  });

  it('should report an error that no component reported before once, in the first child', async () => {
    // given
    const appError = new Error('the application map failed');
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () =>
        ({
          exposed: { mapPromise: rejectedPromise(appError) },
        }) as unknown as ComponentInstance<unknown>,
    );
    const wrappers = [0, 1, 2].map((index) =>
      mount(
        { ...Circle, template },
        { props: { circleKey: `app-map-circle-${String(index)}` } },
      ),
    );

    // when
    const outcomes = await Promise.all(
      [0, 1, 2].map((index) =>
        outcomeOf(
          composables.useCirclePromise(`app-map-circle-${String(index)}`),
        ),
      ),
    );
    await settle();

    // then
    for (const outcome of outcomes) {
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error).toBe(appError);
    }
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(appError.message);
    for (const wrapper of wrappers) {
      wrapper.unmount();
    }
  });
});

describe('MapLayer resizePreserveCenter', () => {
  it('should still log a genuine error of the resize itself', async () => {
    // given
    vi.stubGlobal('google', {
      ...googleMock,
      maps: {
        ...googleMock.maps,
        event: { trigger: vi.fn() },
      },
    });
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const resizeError = new Error('getCenter failed');
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'resize-error-map' },
    });
    const exposed = wrapper.getCurrentComponent().exposed as {
      mapPromise: Promise<{ getCenter: ReturnType<typeof vi.fn> }>;
      resizePreserveCenter: () => void;
    };
    const map = await exposed.mapPromise;
    map.getCenter.mockImplementation(() => {
      throw resizeError;
    });

    // when
    exposed.resizePreserveCenter();
    await settle();

    // then
    expect(consoleError).toHaveBeenCalledWith(resizeError);
    wrapper.unmount();
  });

  const setup = () => {
    const trigger = vi.fn();
    vi.stubGlobal('google', {
      ...googleMock,
      maps: { ...googleMock.maps, event: { trigger } },
    });
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    return trigger;
  };

  it('should resize the map and keep its center when it was resolved', async () => {
    // given
    const trigger = setup();
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'resize-ok-map' },
    });
    const exposed = wrapper.getCurrentComponent().exposed as {
      mapPromise: Promise<{ setCenter: ReturnType<typeof vi.fn> }>;
      resizePreserveCenter: () => void;
    };
    const map = await exposed.mapPromise;
    map.setCenter.mockClear();

    // when
    exposed.resizePreserveCenter();
    await settle();

    // then
    expect(trigger).toHaveBeenCalledWith(map, 'resize');
    expect(map.setCenter).toHaveBeenCalledWith(valueMocks.center);
    wrapper.unmount();
  });

  it('should do nothing when the map was resolved without an instance', async () => {
    // given
    const trigger = setup();
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
      new Promise(() => undefined),
    );
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'resize-empty-map' },
    });
    composables
      .useComponentPromiseFactory('resize-empty-map')
      .promiseDeferred.resolve?.(undefined);
    const exposed = wrapper.getCurrentComponent().exposed as {
      resizePreserveCenter: () => void;
    };
    consoleError.mockClear();

    // when
    exposed.resizePreserveCenter();
    await settle();

    // then
    expect(trigger).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});
