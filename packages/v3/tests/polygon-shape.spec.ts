import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentInstance } from 'vue';
import { Polygon } from '../src/components';
import * as composables from '../src/composables';
import { usePolygonPromise } from '../src/composables';
import {
  googleMock,
  type MockComponentConstructorWithHTML,
  polygonValues,
} from './mocks/global.mock';
import { describeSetupFailure } from './mocks/setup-failure';

describe('PolygonShape component', () => {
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
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be mounted successfully', async () => {
    // given
    const wrapper = mount({ ...Polygon, template });

    // when
    await flushPromises();

    // then
    expect(wrapper).toBeDefined();
  });

  it('should render the correct DOM and return a polygonShapePromise', async () => {
    // given
    const props = { polygonKey: 'myPolygonKey', clickable: false };
    const wrapper = mount({ ...Polygon, template }, { props });
    const { polygonKey, ...propsInOptions } = props;

    // when
    await flushPromises();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.html()).toBe(template);
    expect(JSON.stringify(polygonValues.options)).toEqual(
      JSON.stringify({
        map: new Map() as MockComponentConstructorWithHTML,
        ...propsInOptions,
        draggable: false,
        editable: false,
        geodesic: false,
        strokePosition: 0,
        visible: true,
        deepWatch: false,
      }),
    );
    expect(
      wrapper.getCurrentComponent().exposed.polygonShapePromise,
    ).toBeInstanceOf(Promise);
    wrapper.unmount();
  });

  it('should release the default key when the component is unmounted', async () => {
    // given
    const wrapper = mount({ ...Polygon, template });

    // when
    await flushPromises();
    const promise = (
      wrapper.getCurrentComponent().exposed as Record<string, Promise<unknown>>
    ).polygonShapePromise;
    wrapper.unmount();
    await flushPromises();

    // then
    expect(usePolygonPromise()).not.toBe(promise);
  });

  it('should release the custom key when the component is unmounted', async () => {
    // given
    const props = { polygonKey: 'myPolygonKey' };
    const wrapper = mount({ ...Polygon, template }, { props });

    // when
    await flushPromises();
    const promise = (
      wrapper.getCurrentComponent().exposed as Record<string, Promise<unknown>>
    ).polygonShapePromise;
    wrapper.unmount();
    await flushPromises();

    // then
    expect(usePolygonPromise(props.polygonKey)).not.toBe(promise);
  });
});

describe('PolygonShape component setup failure', () => {
  describeSetupFailure({
    component: Polygon,
    template: '<div></div>',
    exposedPromise: 'polygonShapePromise',
    keyProp: 'polygonKey',
    source: 'map',
    watchedProps: {
      paths: [
        [
          { lat: 1, lng: 1 },
          { lat: 2, lng: 2 },
        ],
      ],
    },
  });
});
