import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentInstance } from 'vue';
import { h } from 'vue';
import { Marker } from '../src/components';
import { rejectComponentPromise } from '../src/composables/component-failure';
import * as composables from '../src/composables';
import { useDestroyPromisesOnUnmounted } from '../src/composables';
import { $markerPromise } from '../src/keys';
import {
  googleMock,
  markerValues,
  type MockComponentConstructorWithHTML,
} from './mocks/global.mock';
import {
  captureUnhandledRejections,
  describeSetupFailure,
  outcomeOf,
  rejectedPromise,
  settle,
} from './mocks/setup-failure';

describe('MarkerIcon component', () => {
  let Map: MockComponentConstructorWithHTML;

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
            mapPromise: Promise.resolve(new Map()),
          },
        }) as unknown as ComponentInstance<unknown>,
    );
    vi.spyOn(composables, 'useDestroyPromisesOnUnmounted');
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should mount successfully', async () => {
    // given
    const wrapper = mount({ ...Marker, template: '<div></div>' }); // we added a template to avoid warnings in the console

    // when
    await flushPromises();

    // then
    expect(wrapper).toBeDefined();
  });

  it('should render a correct DOM and export a markerPromise', async () => {
    // given
    const template = `<div></div>`;
    const props = {
      content: h('p', 'Test'),
      title: 'this is the title',
      markerKey: 'myMarker',
    };
    const wrapper = mount(
      {
        ...Marker,
        template,
      },
      { props },
    ); // we added a template to avoid warnings in the console

    // when
    await flushPromises();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.html()).toBe(template);
    expect(JSON.stringify(markerValues.options)).toEqual(
      JSON.stringify({
        map: new Map() as MockComponentConstructorWithHTML,
        content: {
          __v_isVNode: true,
          __v_skip: true,
          type: 'p',
          props: null,
          key: null,
          ref: null,
          scopeId: null,
          slotScopeIds: null,
          children: 'Test',
          component: null,
          suspense: null,
          ssContent: null,
          ssFallback: null,
          dirs: null,
          transition: null,
          el: null,
          anchor: null,
          target: null,
          targetStart: null,
          targetAnchor: null,
          staticCount: 0,
          shapeFlag: 9,
          patchFlag: 0,
          dynamicProps: null,
          dynamicChildren: null,
          appContext: null,
          ctx: null,
        },
        gmpClickable: true,
        gmpDraggable: false,
        title: 'this is the title',
      }),
    );
    expect(wrapper.getCurrentComponent().exposed?.markerPromise).toBeInstanceOf(
      Promise,
    );
    wrapper.unmount();
  });

  it('should emit events successfully', async () => {
    // given
    const props = {
      content: h('div', 'Test'),
      title: 'title',
      gmpDraggable: true,
    };
    const wrapper = mount(
      {
        ...Marker,
        template: '<div></div>',
      },
      { props },
    ); // we added a template to avoid warnings in the console

    // when
    await flushPromises();
    const dragendEvent = {} as google.maps.MapMouseEvent;
    markerValues.updatePosition?.(dragendEvent);

    // then
    expect(wrapper.emitted('dragend')).toEqual([[dragendEvent]]);
    expect(wrapper.emitted()).toHaveProperty('update:position');
    expect(wrapper.emitted('update:position')).toEqual([
      [{ lat: undefined, lng: undefined }],
    ]);
  });

  it('should call useDestroyPromisesOnUnmounted with the default key when the component is unmounted', async () => {
    // given
    const props = {
      content: h('div', 'Test'),
      title: 'title',
      gmpDraggable: true,
    };
    const wrapper = mount(
      {
        ...Marker,
        template: '<div></div>',
      },
      { props },
    ); // we added a template to avoid warnings in the console

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith($markerPromise);
  });

  it('should call useDestroyPromisesOnUnmounted with the custom key when the component is unmounted', async () => {
    // given
    const props = {
      content: h('div', 'Test'),
      title: 'title',
      gmpDraggable: true,
      markerKey: 'myMarker',
    };
    const wrapper = mount(
      {
        ...Marker,
        template: '<div></div>',
      },
      { props },
    ); // we added a template to avoid warnings in the console

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(props.markerKey);
  });

  it('should update marker.position directly when the position prop changes', async () => {
    // given
    const template = `<div></div>`;
    const initialPosition = { lat: 1, lng: 1 };
    const wrapper = mount(
      { ...Marker, template },
      { props: { position: initialPosition } },
    );
    await flushPromises();

    // when
    const newPosition = { lat: 5, lng: 10 };
    await wrapper.setProps({ position: newPosition });
    await flushPromises();

    // then
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    expect(markerValues.markerInstance?.position).toEqual(newPosition);
  });
});

describe('MarkerIcon component setup failure', () => {
  it('should complete the cleanup with the default key when the setup failed', async () => {
    // given
    const stopCapture = captureUnhandledRejections([]);
    vi.stubGlobal('google', googleMock);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'useDestroyPromisesOnUnmounted');
    vi.spyOn(composables, 'findParentInstanceByName').mockImplementation(
      () =>
        ({
          exposed: {
            mapPromise: rejectedPromise(new Error('map failed')),
          },
        }) as unknown as ComponentInstance<unknown>,
    );
    // a previous test may have left the default promise registered
    useDestroyPromisesOnUnmounted($markerPromise);
    vi.mocked(useDestroyPromisesOnUnmounted).mockClear();
    const wrapper = mount({ ...Marker, template: '<div></div>' });
    await outcomeOf(
      (
        wrapper.getCurrentComponent().exposed as {
          markerPromise: Promise<unknown>;
        }
      ).markerPromise,
    );
    await settle();

    // when
    wrapper.unmount();
    await settle();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith($markerPromise);
    stopCapture();
  });

  describeSetupFailure({
    component: Marker,
    template: '<div></div>',
    exposedPromise: 'markerPromise',
    keyProp: 'markerKey',
    source: 'map',
  });
});

describe('MarkerIcon component cluster lookup', () => {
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

  const failingCluster = (key: string, reason: unknown, reported: boolean) => {
    const { promiseDeferred, promise } =
      composables.useComponentPromiseFactory(key);
    promise.catch(() => undefined);
    if (reported) {
      rejectComponentPromise(promiseDeferred, reason, promise);
    } else {
      promiseDeferred.reject?.(reason);
    }
  };

  it('should not log again a cluster failure that a component already reported', async () => {
    // given
    const consoleError = setup();
    const error = new Error('cluster failed');
    failingCluster('cluster-reported', error, true);
    consoleError.mockClear();

    // when
    const wrapper = mount(
      { ...Marker, template: '<div></div>' },
      {
        props: { markerKey: 'marker-reported', clusterKey: 'cluster-reported' },
      },
    );
    await settle();

    // then
    expect(consoleError).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('should log a cluster failure that was not reported before', async () => {
    // given
    const consoleError = setup();
    const error = new Error('cluster failed outside');
    failingCluster('cluster-unreported', error, false);

    // when
    const wrapper = mount(
      { ...Marker, template: '<div></div>' },
      {
        props: {
          markerKey: 'marker-unreported',
          clusterKey: 'cluster-unreported',
        },
      },
    );
    await settle();

    // then
    expect(consoleError).toHaveBeenCalledWith(error);
    wrapper.unmount();
  });
});
