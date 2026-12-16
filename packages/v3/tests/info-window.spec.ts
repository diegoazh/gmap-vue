import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentInstance } from 'vue';
import { InfoWindow } from '../src/components';
import { rejectComponentPromise } from '../src/composables/component-failure';
import * as composables from '../src/composables';
import { $infoWindowPromise } from '../src/keys';
import {
  googleMock,
  infoWindowValues,
  type MockComponentConstructorWithHTML,
} from './mocks/global.mock';
import { describeSetupFailure, settle } from './mocks/setup-failure';

describe('InfoWindow component', () => {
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
    vi.clearAllMocks();
  });

  it('should be mounted successfully', async () => {
    // give
    const wrapper = mount(InfoWindow);

    // when
    await flushPromises();

    // then
    expect(wrapper).toBeDefined();
  });

  it('should render the correct DOM and return a infoWindowPromise', async () => {
    // give
    const props = { infoWindowKey: 'myInfoWindowKey', disableAutoPan: true };
    const wrapper = mount(InfoWindow, { props });
    const { infoWindowKey, ...propsInOptions } = props;

    // when
    await flushPromises();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.html()).toBe('<div class="info-window-container"></div>');
    expect(JSON.stringify(infoWindowValues.options)).toEqual(
      JSON.stringify({
        map: createMapMock(),
        ...propsInOptions,
        disableAutoPan: true,
        content: {},
      }),
    );
    expect(
      wrapper.getCurrentComponent().exposed?.infoWindowPromise,
    ).toBeInstanceOf(Promise);
    wrapper.unmount();
  });

  it('should call useDestroyPromisesOnUnmounted with the default key when the component is unmounted', async () => {
    // give
    const wrapper = mount(InfoWindow);

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(composables.useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(composables.useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      $infoWindowPromise,
    );
  });

  it('should call useDestroyPromisesOnUnmounted with the custom key when the component is unmounted', async () => {
    // give
    const props = { infoWindowKey: 'myInfoWindowKey' };
    const wrapper = mount(InfoWindow, { props });

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(composables.useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(composables.useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      props.infoWindowKey,
    );
  });

  it('should move an already open info window when the position prop changes', async () => {
    // give
    const initialPosition = { lat: 47.376332, lng: 8.547511 };
    const nextPosition = { lat: 47.374592, lng: 8.548867 };
    const wrapper = mount(InfoWindow, {
      props: {
        opened: true,
        position: initialPosition,
      },
    });
    await flushPromises();
    infoWindowValues.open?.mockClear();
    infoWindowValues.setPosition?.mockClear();

    // when
    await wrapper.setProps({ position: nextPosition });
    await flushPromises();

    // then
    expect(infoWindowValues.setPosition).toHaveBeenCalledWith(nextPosition);
    expect(infoWindowValues.open).toHaveBeenCalled();
    wrapper.unmount();
  });

  it('should update the content of the info window when the content prop changes', async () => {
    // give
    const wrapper = mount(InfoWindow, { props: { content: 'first' } });
    await flushPromises();

    // when
    await wrapper.setProps({ content: 'second' });
    await flushPromises();

    // then
    expect(infoWindowValues.setContent).toHaveBeenCalledWith('second');
    wrapper.unmount();
  });

  it('should reopen an already open info window when the marker prop changes', async () => {
    // give
    const marker = {
      position: { lat: 47.376332, lng: 8.547511 },
    } as unknown as google.maps.marker.AdvancedMarkerElement;
    const nextMarker = {
      position: { lat: 47.374592, lng: 8.548867 },
    } as unknown as google.maps.marker.AdvancedMarkerElement;
    const wrapper = mount(InfoWindow, {
      props: {
        marker,
        opened: true,
      },
    });
    await flushPromises();
    infoWindowValues.open?.mockClear();

    // when
    await wrapper.setProps({ marker: nextMarker });
    await flushPromises();

    // then
    const openCalls = infoWindowValues.open?.mock.calls as
      [[{ map?: unknown; anchor?: unknown }], ...unknown[][]] | undefined;
    expect(openCalls?.at(-1)?.[0]).toMatchObject({
      map: expect.anything() as unknown,
      anchor: nextMarker,
    });
    wrapper.unmount();
  });
});

describe('InfoWindow component setup failure', () => {
  describeSetupFailure({
    component: InfoWindow,
    exposedPromise: 'infoWindowPromise',
    keyProp: 'infoWindowKey',
    source: 'map',
    watchedProps: {
      opened: true,
      position: { lat: 1, lng: 2 },
      content: 'new content',
    },
  });
});

describe('InfoWindow component marker lookup', () => {
  const setup = () => {
    const { Map } = googleMock.maps.importLibrary();
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () =>
        ({
          exposed: { mapPromise: Promise.resolve(new Map()) },
        }) as unknown as ComponentInstance<unknown>,
    );
    return vi.spyOn(console, 'error').mockImplementation(() => undefined);
  };

  const failingMarker = (key: string, reason: unknown, reported: boolean) => {
    const { promiseDeferred, promise } =
      composables.useComponentPromiseFactory(key);
    promise.catch(() => undefined);
    if (reported) {
      rejectComponentPromise(promiseDeferred, reason, promise);
    } else {
      promiseDeferred.reject?.(reason);
    }
  };

  it('should not log again a marker failure that a component already reported', async () => {
    // given
    const consoleError = setup();
    failingMarker('marker-reported', new Error('marker failed'), true);
    consoleError.mockClear();

    // when
    const wrapper = mount(InfoWindow, {
      props: { infoWindowKey: 'iw-reported', markerKey: 'marker-reported' },
    });
    await settle();

    // then
    expect(consoleError).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('should log a marker failure that was not reported before', async () => {
    // given
    const consoleError = setup();
    const error = new Error('marker failed outside');
    failingMarker('marker-unreported', error, false);

    // when
    const wrapper = mount(InfoWindow, {
      props: { infoWindowKey: 'iw-unreported', markerKey: 'marker-unreported' },
    });
    await settle();

    // then
    expect(consoleError).toHaveBeenCalledWith(error);
    wrapper.unmount();
  });
});
