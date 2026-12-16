import { mount } from '@vue/test-utils';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { h } from 'vue';
import { Cluster, InfoWindow, MapLayer, Marker } from '../src/components';
import * as composables from '../src/composables';
import { clusterValues, googleMock } from './mocks/global.mock';
import {
  captureUnhandledRejections,
  outcomeOf,
  rejectedPromise,
  settle,
} from './mocks/setup-failure';

vi.mock('@googlemaps/markerclusterer', async (originalImport) => {
  const original: Record<string, unknown> = await originalImport();

  return {
    ...original,
    MarkerClusterer: function (options: Record<string, unknown>) {
      if (clusterValues.failWith) {
        throw clusterValues.failWith;
      }
      clusterValues.options = options;
      this.clearMarkers = vi.fn();
      this.setMap = vi.fn();
      this.addListener = () => {
        return undefined;
      };
    },
  };
});

describe('Failures that parents report once, globally', () => {
  const template = '<div></div>';
  const unhandled: unknown[] = [];
  let stopCapture: () => void;
  let consoleError: MockInstance;

  const stubGoogle = (markerFails?: Error) => {
    const library = googleMock.maps.importLibrary();
    vi.stubGlobal('google', {
      ...googleMock,
      maps: {
        ...googleMock.maps,
        importLibrary: vi.fn((name: string) =>
          name === 'marker' && markerFails
            ? {
                AdvancedMarkerElement: function () {
                  throw markerFails;
                },
              }
            : library,
        ),
      },
    });
  };

  beforeEach(() => {
    unhandled.length = 0;
    clusterValues.failWith = undefined;
    stopCapture = captureUnhandledRejections(unhandled);
    consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
  });

  afterEach(() => {
    stopCapture();
    clusterValues.failWith = undefined;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const markers = (prefix: string, count: number, extra = {}) =>
    Array.from({ length: count }, (_, index) =>
      h(
        { ...Marker, template },
        { markerKey: `${prefix}-${String(index)}`, ...extra },
      ),
    );

  it('should report a failed cluster once, globally, with markers inside', async () => {
    // given
    stubGoogle();
    const clusterError = new Error('cluster failed');
    clusterValues.failWith = clusterError;
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'gr-cluster-map' },
      slots: {
        default: () => [
          h({ ...Cluster }, { clusterKey: 'gr-cluster' }, () =>
            markers('gr-cluster-marker', 5),
          ),
        ],
      },
    });

    // when
    const outcome = await outcomeOf(
      composables.useClusterPromise('gr-cluster'),
    );
    await settle();
    wrapper.unmount();
    await settle();

    // then
    expect(outcome.status).toBe('rejected');
    expect((outcome as { error: Error }).error).toBe(clusterError);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith('cluster failed');
    expect(unhandled).toHaveLength(1);
  });

  it('should report a failed marker once, globally, with an info window', async () => {
    // given
    const markerError = new Error('marker failed');
    stubGoogle(markerError);
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'gr-marker-map' },
      slots: {
        default: () => [
          ...markers('gr-marker', 1),
          h(InfoWindow, {
            infoWindowKey: 'gr-info-window',
            markerKey: 'gr-marker-0',
          }),
        ],
      },
    });

    // when
    const outcome = await outcomeOf(
      composables.useMarkerPromise('gr-marker-0'),
    );
    await settle();
    wrapper.unmount();
    await settle();

    // then
    expect(outcome.status).toBe('rejected');
    expect((outcome as { error: Error }).error).toBe(markerError);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith('marker failed');
    expect(unhandled).toHaveLength(1);
  });

  it('should report a failed map with a cluster and an info window inside once, globally', async () => {
    // given
    stubGoogle();
    const mapError = new Error('the map failed');
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
      rejectedPromise(mapError),
    );
    const wrapper = mount(MapLayer, {
      props: { center: { lat: 1, lng: 1 }, mapKey: 'gr-failed-map' },
      slots: {
        default: () => [
          h({ ...Cluster }, { clusterKey: 'gr-failed-cluster' }, () =>
            markers('gr-failed-marker', 3),
          ),
          h(InfoWindow, {
            infoWindowKey: 'gr-failed-info-window',
            markerKey: 'gr-failed-marker-0',
          }),
        ],
      },
    });

    // when
    const outcomes = await Promise.all([
      outcomeOf(composables.useClusterPromise('gr-failed-cluster')),
      outcomeOf(composables.useMarkerPromise('gr-failed-marker-0')),
      outcomeOf(composables.useInfoWindowPromise('gr-failed-info-window')),
    ]);
    await settle();
    wrapper.unmount();
    await settle();

    // then
    for (const outcome of outcomes) {
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error).toBe(mapError);
    }
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(unhandled).toHaveLength(1);
  });

  describe('when the map cannot get the Google Maps API loader', () => {
    const mountMap = (mapKey: string) =>
      mount(MapLayer, { props: { center: { lat: 1, lng: 1 }, mapKey } });

    it('should report a missing loader once, globally', async () => {
      // given
      vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockReturnValue(
        undefined,
      );
      const wrapper = mountMap('gr-missing-loader-map');

      // when
      const outcome = await outcomeOf(
        composables.useMapPromise('gr-missing-loader-map'),
      );
      await settle();
      wrapper.unmount();
      await settle();

      // then
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error.message).toContain('GmapVue');
      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(unhandled).toHaveLength(1);
    });

    it('should report a loader that throws synchronously once, globally', async () => {
      // given
      const loaderError = new Error('the loader threw');
      vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockImplementation(
        () => {
          throw loaderError;
        },
      );
      const wrapper = mountMap('gr-throwing-loader-map');

      // when
      const outcome = await outcomeOf(
        composables.useMapPromise('gr-throwing-loader-map'),
      );
      await settle();
      wrapper.unmount();
      await settle();

      // then
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error).toBe(loaderError);
      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(consoleError).toHaveBeenCalledWith('the loader threw');
      expect(unhandled).toHaveLength(1);
    });
  });
});
