import { flushPromises, mount } from '@vue/test-utils';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';
import type { ComponentInstance } from 'vue';
import { KmlLayer } from '../src/components';
import * as composables from '../src/composables';
import { useDestroyPromisesOnUnmounted } from '../src/composables';
import { $kmlLayerPromise } from '../src/keys';
import {
  googleMock,
  kmlLayerValues,
  type MockComponentConstructorWithHTML,
} from './mocks/global.mock';

type KmlWrapper = ReturnType<typeof mount>;

const kmlPromiseOf = (wrapper: KmlWrapper) =>
  (
    wrapper.getCurrentComponent().exposed as {
      kmlLayerPromise: Promise<google.maps.KmlLayer | undefined>;
    }
  ).kmlLayerPromise;

const captureRejection = (wrapper: KmlWrapper): Promise<Error> =>
  kmlPromiseOf(wrapper).then(
    () => {
      throw new Error('the KML promise resolved unexpectedly');
    },
    (error: unknown) => error as Error,
  );

describe('KmlLayer component', () => {
  let Map: MockComponentConstructorWithHTML;
  let template: string;

  beforeEach(() => {
    template = '<div class="myKmlLayer"></div>';
    ({ Map } = googleMock.maps.importLibrary());
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () =>
        ({
          exposed: {
            mapPromise: Promise.resolve(new Map()),
          },
        }) as unknown as ComponentInstance<unknown>,
    );
    vi.spyOn(composables, 'useDestroyPromisesOnUnmounted');
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be mounted successfully', async () => {
    // given
    const wrapper = mount({ ...KmlLayer, template });

    // when
    await flushPromises();

    // then
    expect(wrapper).toBeDefined();
  });

  it('should render the correct DOM and return a kmlLayerPromise', async () => {
    // given
    const props = { kmlKey: 'myKmlKey', clickable: false };
    const wrapper = mount({ ...KmlLayer, template }, { props });
    const { kmlKey, ...propsInOptions } = props;

    // when
    await flushPromises();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.html()).toBe(template);
    expect(JSON.stringify(kmlLayerValues.options)).toEqual(
      JSON.stringify({
        map: new Map() as MockComponentConstructorWithHTML,
        ...propsInOptions,
        preserveViewport: false,
        screenOverlays: true,
        suppressInfoWindows: false,
      }),
    );
    expect(
      wrapper.getCurrentComponent().exposed.kmlLayerPromise,
    ).toBeInstanceOf(Promise);
    wrapper.unmount();
  });

  it('should call useDestroyPromisesOnUnmounted with the default key when the component is unmounted', async () => {
    // given
    const wrapper = mount({ ...KmlLayer, template });

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      $kmlLayerPromise,
    );
  });

  it('should call useDestroyPromisesOnUnmounted with the custom key when the component is unmounted', async () => {
    // given
    const props = { kmlKey: 'myKmlKey' };
    const wrapper = mount({ ...KmlLayer, template }, { props });

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(props.kmlKey);
  });
  describe('when the KmlLayer is unavailable or fails', () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    let consoleError: ReturnType<typeof vi.spyOn>;

    const stubGoogleLibrary = (library: Record<string, unknown>) => {
      vi.stubGlobal('google', {
        ...googleMock,
        maps: {
          ...googleMock.maps,
          importLibrary: vi.fn(() => library),
        },
      });
    };

    const mockMapPromise = (mapPromise: Promise<unknown>) => {
      vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
        () =>
          ({
            exposed: { mapPromise },
          }) as unknown as ComponentInstance<unknown>,
      );
    };

    beforeEach(() => {
      unhandled.length = 0;
      process.on('unhandledRejection', onUnhandled);
      consoleError = vi.spyOn(console, 'error').mockImplementation(() => {
        return undefined;
      });
    });

    afterEach(() => {
      process.off('unhandledRejection', onUnhandled);
    });

    it('should reject with a named error keeping the Google error as cause when the constructor throws', async () => {
      // given
      const googleError = new Error(
        'The KmlLayer functionality in the Maps JavaScript API is no longer available',
      );
      stubGoogleLibrary({
        ...googleMock.maps.importLibrary(),
        KmlLayer: function () {
          throw googleError;
        },
      });
      const wrapper = mount(
        { ...KmlLayer, template },
        { props: { kmlKey: 'kml-failure-1' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('GmapVueKmlLayerUnavailableError');
      expect(error.message).toContain('3.65');
      expect(error.message).toContain('GeoJSON');
      expect(error.message).toContain('Data layer');
      expect((error as Error & { cause?: unknown }).cause).toBe(googleError);
      expect(consoleError).toHaveBeenCalledWith(error.message);
    });

    it('should reject with the named error when the KmlLayer constructor is missing', async () => {
      // given
      stubGoogleLibrary({});
      const wrapper = mount(
        { ...KmlLayer, template },
        { props: { kmlKey: 'kml-failure-2' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('GmapVueKmlLayerUnavailableError');
      expect((error as Error & { cause?: unknown }).cause).toBeUndefined();
      expect(consoleError).toHaveBeenCalledWith(error.message);
    });

    it('should settle the promise keeping its own error when the failure is unrelated to the KmlLayer', async () => {
      // given
      mockMapPromise(Promise.resolve(undefined));
      const wrapper = mount(
        { ...KmlLayer, template },
        { props: { kmlKey: 'kml-failure-3' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('Error');
      expect(error.message).toBe('the map instance is not defined');
      expect(consoleError).toHaveBeenCalledWith(error.message);
    });

    it('should wrap a non-Error failure into the named error', async () => {
      // given
      stubGoogleLibrary({
        ...googleMock.maps.importLibrary(),
        KmlLayer: function () {
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw 'plain string failure';
        },
      });
      const wrapper = mount(
        { ...KmlLayer, template },
        { props: { kmlKey: 'kml-failure-4' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('GmapVueKmlLayerUnavailableError');
      expect((error as Error & { cause?: unknown }).cause).toBe(
        'plain string failure',
      );
    });

    it('should wrap a non-Error rejection of the map promise into a plain Error keeping the value as cause', async () => {
      // given
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      mockMapPromise(Promise.reject('map promise rejected'));
      const wrapper = mount(
        { ...KmlLayer, template },
        { props: { kmlKey: 'kml-failure-map-rejected' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('Error');
      expect(error.message).toBe('map promise rejected');
      expect((error as Error & { cause?: unknown }).cause).toBe(
        'map promise rejected',
      );
      wrapper.unmount();
    });

    it('should use the map promise provided under the mapKey prop', async () => {
      // given
      const wrapper = mount(
        { ...KmlLayer, template },
        {
          props: { kmlKey: 'kml-mapkey', mapKey: 'myMapKey' },
          global: { provide: { myMapKey: Promise.resolve(new Map()) } },
        },
      );

      // when
      await flushPromises();
      const kmlLayer = await kmlPromiseOf(wrapper);

      // then
      expect(kmlLayer).toBeDefined();
      wrapper.unmount();
    });

    it('should throw when the map promise was not built', () => {
      // given
      vi.spyOn(composables, 'findParentInstanceByName').mockReturnValue(
        undefined,
      );
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      // when / then
      expect(() =>
        mount(
          { ...KmlLayer, template },
          { props: { kmlKey: 'kml-no-map-promise' } },
        ),
      ).toThrow('The map promise was not built');
    });

    it('should complete the cleanup on unmount after a failure without throwing or extra unhandled rejections', async () => {
      // given
      stubGoogleLibrary({});
      const wrapper = mount(
        { ...KmlLayer, template },
        { props: { kmlKey: 'kml-failure-5' } },
      );
      const rejection = captureRejection(wrapper);
      await flushPromises();
      await rejection;

      // when
      wrapper.unmount();
      await flushPromises();
      await new Promise((resolve) => setTimeout(resolve, 20));

      // then
      expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
      expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
        'kml-failure-5',
      );
      expect(unhandled).toHaveLength(0);
    });
  });

  it('should resolve the promise with the KmlLayer and detach it from the map on unmount', async () => {
    // given
    const wrapper = mount(
      { ...KmlLayer, template },
      { props: { kmlKey: 'kml-failure-6' } },
    );

    // when
    await flushPromises();
    const kmlLayer = await kmlPromiseOf(wrapper);
    wrapper.unmount();
    await flushPromises();

    // then
    const { setMap } = kmlLayer as unknown as { setMap: Mock };
    expect(setMap).toHaveBeenCalledWith(null);
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
  });
});
