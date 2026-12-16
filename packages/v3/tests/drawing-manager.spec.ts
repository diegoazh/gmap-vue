import { flushPromises, mount } from '@vue/test-utils';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import type { ComponentInstance } from 'vue';
// @ts-expect-error Vue SFC imports are handled by Vite/Vitest.
import DrawingManager from '../src/components/drawing-manager.vue';
import * as composables from '../src/composables';
import { useDestroyPromisesOnUnmounted } from '../src/composables';
import { $drawingManagerPromise } from '../src/keys';
import {
  drawingValues,
  googleMock,
  type MockComponentConstructorWithHTML,
} from './mocks/global.mock';
import { outcomeOf, rejectedPromise, settle } from './mocks/setup-failure';

describe('DrawingManager component', () => {
  let Map: MockComponentConstructorWithHTML;

  const createMapMock = () =>
    new (Map as unknown as new () => MockComponentConstructorWithHTML)();

  beforeEach(() => {
    ({ Map } = googleMock.maps.importLibrary());
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () =>
        ({
          exposed: {
            mapPromise: Promise.resolve(createMapMock()),
          },
        }) as unknown as ComponentInstance<unknown>,
    );
    vi.spyOn(composables, 'useDestroyPromisesOnUnmounted');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should be mounted successfully', async () => {
    // given
    const wrapper = mount(DrawingManager);

    // when
    await flushPromises();

    // then
    expect(wrapper).toBeDefined();
  });

  it('should render the correct DOM and expose a drawingManagerPromise', async () => {
    // given
    const props = { drawingKey: 'myDrawingKey', drawingControl: false };
    const template = `<div>\n  <!-- @slot Used to set your drawing manager -->\n</div>`;
    const wrapper = mount(DrawingManager, { props });
    const { drawingKey, ...propsInOptions } = props;

    // when
    await flushPromises();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.html()).toEqual(template);
    expect(wrapper.props()).toEqual({
      ...props,
      circleOptions: undefined,
      drawingControlOptions: undefined,
      drawingMode: null,
      drawingModes: undefined,
      mapKey: undefined,
      markerOptions: undefined,
      options: undefined,
      polygonOptions: undefined,
      polylineOptions: undefined,
      position: undefined,
      rectangleOptions: undefined,
      shapes: undefined,
    });
    expect(JSON.stringify(drawingValues.options)).toEqual(
      JSON.stringify({
        map: createMapMock(),
        ...propsInOptions,
        drawingControlOptions: {
          drawingModes: ['MARKER', 'CIRCLE', 'POLYGON', undefined, undefined],
          position: 'TOP_CENTER',
        },
      }),
    );
    const exposed = wrapper.getCurrentComponent().exposed;
    expect(exposed).not.toBeNull();
    expect(exposed?.drawingManagerPromise).toBeInstanceOf(Promise);
    wrapper.unmount();
  });

  it('should set the drawing mode of the instance when the setup succeeded', async () => {
    // given
    const wrapper = mount(DrawingManager, {
      props: { drawingKey: 'drawing-mode-success' },
    });
    await flushPromises();
    const exposed = wrapper.getCurrentComponent().exposed as {
      setDrawingMode: (mode: string | null) => Promise<void>;
      drawingManagerPromise: Promise<{
        setDrawingMode: ReturnType<typeof vi.fn>;
      }>;
    };
    const instance = await exposed.drawingManagerPromise;

    // when
    await exposed.setDrawingMode('circle');

    // then
    expect(instance.setDrawingMode).toHaveBeenCalledWith('circle');
    wrapper.unmount();
  });

  it('should call useDestroyPromisesOnUnmounted with the default key when the component is unmounted', async () => {
    // given
    const wrapper = mount(DrawingManager);

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      $drawingManagerPromise,
    );
  });

  it('should call useDestroyPromisesOnUnmounted with the custom key when the component is unmounted', async () => {
    // given
    const props = { drawingKey: 'myDrawingKey' };
    const wrapper = mount(DrawingManager, { props });

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      props.drawingKey,
    );
  });

  it('should reject the drawing manager promise with an actionable error when the drawing library is unavailable', async () => {
    // given
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {
      return undefined;
    });
    const googleWithoutDrawingLibrary = {
      ...googleMock,
      maps: {
        ...googleMock.maps,
        importLibrary: vi.fn((library?: string) => {
          if (library === 'drawing') {
            return {};
          }

          return googleMock.maps.importLibrary();
        }),
        drawing: undefined,
      },
    };
    vi.stubGlobal('google', googleWithoutDrawingLibrary);
    const wrapper = mount(DrawingManager);
    const exposed = wrapper.getCurrentComponent().exposed;
    expect(exposed).not.toBeNull();
    const rejectionExpectation = expect(
      exposed?.drawingManagerPromise,
    ).rejects.toThrow('DrawingManager in Maps JavaScript API v3.65+');

    // when
    await flushPromises();

    // then
    await rejectionExpectation;
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('Drawing Library is unavailable'),
    );
  });
});

describe('DrawingManager component after the setup failed', () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => unhandled.push(reason);
  let consoleError: MockInstance;

  beforeEach(() => {
    unhandled.length = 0;
    process.on('unhandledRejection', onUnhandled);
    consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'useDestroyPromisesOnUnmounted');
  });

  afterEach(() => {
    process.off('unhandledRejection', onUnhandled);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const mountFailed = (reason: unknown, drawingKey: string) => {
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () =>
        ({
          exposed: { mapPromise: rejectedPromise(reason) },
        }) as unknown as ComponentInstance<unknown>,
    );
    return mount(DrawingManager, { props: { drawingKey } });
  };

  const promiseOf = (wrapper: { getCurrentComponent: () => unknown }) =>
    (
      (wrapper.getCurrentComponent() as { exposed: unknown }).exposed as {
        drawingManagerPromise: Promise<unknown>;
      }
    ).drawingManagerPromise;

  it('should reject with the error of the map and report it once', async () => {
    // given
    const mapError = new Error('the map failed');
    const wrapper = mountFailed(mapError, 'drawing-map-failed');

    // when
    const outcome = await outcomeOf(promiseOf(wrapper));

    // then
    expect(outcome.status).toBe('rejected');
    expect((outcome as { error: Error }).error).toBe(mapError);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith('the map failed');
    wrapper.unmount();
  });

  it('should keep the named error and the cause when the failure is not an Error', async () => {
    // given
    const wrapper = mountFailed('plain failure', 'drawing-plain-failure');

    // when
    const outcome = await outcomeOf(promiseOf(wrapper));

    // then
    const { error } = outcome as { error: Error & { cause?: unknown } };
    expect(error.name).toBe('GmapVueDrawingLibraryUnavailableError');
    expect(error.cause).toBe('plain failure');
    expect(consoleError).toHaveBeenCalledWith(error.message);
    wrapper.unmount();
  });

  it('should tolerate setDrawingMode and every watcher without extra unhandled rejections or logs', async () => {
    // given
    const wrapper = mountFailed(new Error('watchers'), 'drawing-watchers');
    await outcomeOf(promiseOf(wrapper));
    unhandled.length = 0;
    consoleError.mockClear();
    const exposed = wrapper.getCurrentComponent().exposed as {
      setDrawingMode: (mode: null) => Promise<void>;
    };

    // when
    const mode = await outcomeOf(exposed.setDrawingMode(null));
    await wrapper.setProps({
      drawingControlOptions: { position: 'TOP_LEFT' },
      position: 'TOP_LEFT',
      drawingModes: ['circle'],
      circleOptions: { fillColor: '#f00' },
      markerOptions: { draggable: true },
      polygonOptions: { fillColor: '#0f0' },
      polylineOptions: { strokeColor: '#00f' },
      rectangleOptions: { fillColor: '#ff0' },
    });
    await settle();

    // then
    expect(mode.status).toBe('resolved');
    expect(unhandled).toHaveLength(0);
    expect(consoleError).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('should complete the cleanup on unmount after the failure', async () => {
    // given
    const wrapper = mountFailed(new Error('cleanup'), 'drawing-cleanup');
    await outcomeOf(promiseOf(wrapper));
    unhandled.length = 0;

    // when
    wrapper.unmount();
    await settle();

    // then
    expect(composables.useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      'drawing-cleanup',
    );
    expect(unhandled).toHaveLength(0);
  });
});
