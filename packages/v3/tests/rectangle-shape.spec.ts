import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentInstance } from 'vue';
import { Rectangle } from '../src/components';
import * as composables from '../src/composables';
import { useRectanglePromise } from '../src/composables';
import {
  googleMock,
  type MockComponentConstructorWithHTML,
  rectangleValues,
} from './mocks/global.mock';
import { describeSetupFailure } from './mocks/setup-failure';

describe('RectangleShape component', () => {
  let Map: MockComponentConstructorWithHTML;
  const template = '<div></div>';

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
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should create the rectangle with the props and expose a rectangleShapePromise', async () => {
    // given
    const props = { clickable: false, rectangleKey: 'myRectangle' };
    const wrapper = mount({ ...Rectangle, template }, { props });

    // when
    await flushPromises();
    const rectangle = await (
      wrapper.getCurrentComponent().exposed as {
        rectangleShapePromise: Promise<unknown>;
      }
    ).rectangleShapePromise;

    // then
    expect(rectangle).toBeDefined();
    expect(rectangleValues.options).toMatchObject({ clickable: false });
    wrapper.unmount();
  });

  it('should detach the rectangle and release the default key', async () => {
    // given
    const wrapper = mount({ ...Rectangle, template });
    await flushPromises();
    const rectangle = await (
      wrapper.getCurrentComponent().exposed as {
        rectangleShapePromise: Promise<{ setMap: ReturnType<typeof vi.fn> }>;
      }
    ).rectangleShapePromise;

    const promise = (
      wrapper.getCurrentComponent().exposed as Record<string, Promise<unknown>>
    ).rectangleShapePromise;

    // when
    wrapper.unmount();
    await flushPromises();

    // then
    expect(rectangle.setMap).toHaveBeenCalledWith(null);
    expect(useRectanglePromise()).not.toBe(promise);
  });
});

describe('RectangleShape component setup failure', () => {
  describeSetupFailure({
    component: Rectangle,
    template: '<div></div>',
    exposedPromise: 'rectangleShapePromise',
    keyProp: 'rectangleKey',
    source: 'map',
  });
});
