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
import { HeatmapLayer } from '../src/components';
import * as composables from '../src/composables';
import { useDestroyPromisesOnUnmounted } from '../src/composables';
import { $heatmapLayerPromise } from '../src/keys';
import {
  googleMock,
  heatmapValues,
  type MockComponentConstructorWithHTML,
} from './mocks/global.mock';

type HeatmapWrapper = ReturnType<typeof mount>;

const heatmapPromiseOf = (wrapper: HeatmapWrapper) =>
  (
    wrapper.getCurrentComponent().exposed as {
      heatmapLayerPromise: Promise<unknown>;
    }
  ).heatmapLayerPromise;

const captureRejection = (wrapper: HeatmapWrapper): Promise<Error> =>
  heatmapPromiseOf(wrapper).then(
    () => {
      throw new Error('the heatmap promise resolved unexpectedly');
    },
    (error: unknown) => error as Error,
  );

describe('HeatmapLayer component', () => {
  let Map: MockComponentConstructorWithHTML;
  let template: string;

  beforeEach(() => {
    template = '<div class="myHeatmap"></div>';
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
    const wrapper = mount({ ...HeatmapLayer, template });

    // when
    await flushPromises();

    // then
    expect(wrapper).toBeDefined();
  });

  it('should render the correct DOM and return a heatmapLayerPromise', async () => {
    // given
    const props = { heatmapKey: 'myHeatmapKey', dissipating: true };
    const wrapper = mount({ ...HeatmapLayer, template }, { props });
    const { heatmapKey, ...propsInOptions } = props;

    // when
    await flushPromises();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.html()).toEqual(template);
    expect(JSON.stringify(heatmapValues.options)).toEqual(
      JSON.stringify({
        map: new Map() as MockComponentConstructorWithHTML,
        ...propsInOptions,
        opacity: 0.6,
      }),
    );
    expect(
      wrapper.getCurrentComponent().exposed.heatmapLayerPromise,
    ).toBeInstanceOf(Promise);
    wrapper.unmount();
  });

  it('should call useDestroyPromisesOnUnmounted with the default key when the component is unmounted', async () => {
    // given
    const wrapper = mount({ ...HeatmapLayer, template });

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      $heatmapLayerPromise,
    );
  });

  it('should call useDestroyPromisesOnUnmounted with the custom key when the component is unmounted', async () => {
    // given
    const props = { heatmapKey: 'myHeatmapKey' };
    const wrapper = mount({ ...HeatmapLayer, template }, { props });

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      props.heatmapKey,
    );
  });

  describe('when the HeatmapLayer is unavailable or fails', () => {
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
        'The Heatmap Layer functionality in the Maps JavaScript API is no longer available as of version 3.65',
      );
      stubGoogleLibrary({
        ...googleMock.maps.importLibrary(),
        HeatmapLayer: function () {
          throw googleError;
        },
      });
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-failure-1' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('GmapVueHeatmapLayerUnavailableError');
      expect(error.message).toContain('3.65');
      expect(error.message).toContain('3.64');
      expect(error.message).toContain('deck.gl');
      expect((error as Error & { cause?: unknown }).cause).toBe(googleError);
      expect(consoleError).toHaveBeenCalledWith(error.message);
    });

    it('should reject with the named error when the HeatmapLayer constructor is missing', async () => {
      // given
      stubGoogleLibrary({});
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-failure-2' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('GmapVueHeatmapLayerUnavailableError');
      expect((error as Error & { cause?: unknown }).cause).toBeUndefined();
      expect(consoleError).toHaveBeenCalledWith(error.message);
    });

    it('should settle the promise keeping its own error when the failure is unrelated to the HeatmapLayer', async () => {
      // given
      mockMapPromise(Promise.resolve(undefined));
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-failure-3' } },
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
        HeatmapLayer: function () {
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw 'plain string failure';
        },
      });
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-failure-4' } },
      );
      const rejection = captureRejection(wrapper);

      // when
      await flushPromises();
      const error = await rejection;

      // then
      expect(error.name).toBe('GmapVueHeatmapLayerUnavailableError');
      expect((error as Error & { cause?: unknown }).cause).toBe(
        'plain string failure',
      );
    });

    it('should wrap a non-Error rejection of the map promise into a plain Error keeping the value as cause', async () => {
      // given
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      mockMapPromise(Promise.reject('map promise rejected'));
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-failure-map-rejected' } },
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
        { ...HeatmapLayer, template },
        {
          props: { heatmapKey: 'heatmap-mapkey', mapKey: 'myMapKey' },
          global: { provide: { myMapKey: Promise.resolve(new Map()) } },
        },
      );

      // when
      await flushPromises();
      const heatmapLayer = await heatmapPromiseOf(wrapper);

      // then
      expect(heatmapLayer).toBeDefined();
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
          { ...HeatmapLayer, template },
          { props: { heatmapKey: 'heatmap-no-map-promise' } },
        ),
      ).toThrow('The map promise was not built');
    });

    it('should not raise extra unhandled rejections when the data changes after a failure', async () => {
      // given
      stubGoogleLibrary({});
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-failure-6', data: [] } },
      );
      const rejection = captureRejection(wrapper);
      await flushPromises();
      await rejection;

      // when
      await wrapper.setProps({ data: [] });
      await flushPromises();
      await new Promise((resolve) => setTimeout(resolve, 20));

      // then
      expect(unhandled).toHaveLength(0);
      wrapper.unmount();
    });

    it('should update the data of a ready HeatmapLayer and emit data_changed', async () => {
      // given
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-data-1', data: [] } },
      );
      await flushPromises();
      const heatmapLayer = (await heatmapPromiseOf(wrapper)) as {
        setData?: Mock;
      };
      heatmapLayer.setData = vi.fn();
      const nextData = [{ location: null, weight: 1 }];

      // when
      await wrapper.setProps({ data: nextData });
      await flushPromises();

      // then
      expect(heatmapLayer.setData).toHaveBeenCalledWith(nextData);
      expect(wrapper.emitted('data_changed')).toEqual([[nextData]]);
      wrapper.unmount();
    });

    it('should complete the cleanup on unmount after a failure without throwing or extra unhandled rejections', async () => {
      // given
      stubGoogleLibrary({});
      const wrapper = mount(
        { ...HeatmapLayer, template },
        { props: { heatmapKey: 'heatmap-failure-5' } },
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
        'heatmap-failure-5',
      );
      expect(unhandled).toHaveLength(0);
    });
  });

  it('should resolve the promise with the HeatmapLayer and detach it from the map on unmount', async () => {
    // given
    const wrapper = mount(
      { ...HeatmapLayer, template },
      { props: { heatmapKey: 'heatmap-success-1' } },
    );

    // when
    await flushPromises();
    const heatmapLayer = await heatmapPromiseOf(wrapper);
    wrapper.unmount();
    await flushPromises();

    // then
    const { setMap } = heatmapLayer as { setMap: Mock };
    expect(setMap).toHaveBeenCalledWith(null);
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
  });
});
