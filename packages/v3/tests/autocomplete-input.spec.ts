import type { VueWrapper } from '@vue/test-utils';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentInstance } from 'vue';
import { h } from 'vue';
import { Autocomplete } from '../src/components';
import * as composables from '../src/composables';
import { useDestroyPromisesOnUnmounted } from '../src/composables';
import { $autocompletePromise } from '../src/keys';
import {
  autocompleteValues,
  googleMock,
  valueMocks,
} from './mocks/global.mock';
import { describeSetupFailure, outcomeOf } from './mocks/setup-failure';

describe('AutocompleteInput component', () => {
  let wrapper: VueWrapper<unknown, ComponentInstance<Autocomplete>>;

  beforeEach(() => {
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(composables, 'useDestroyPromisesOnUnmounted');
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be mounted successfully', async () => {
    // given
    wrapper = mount(Autocomplete);

    // when
    await flushPromises();

    // then
    expect(wrapper).not.toBeNull();
  });

  it('should render a correct DOM and export an autocompletePromise', async () => {
    // given
    wrapper = mount(Autocomplete, {
      attrs: { class: 'my-class' },
      props: { slotRef: undefined },
    });

    // when
    await flushPromises();
    const component = wrapper.getCurrentComponent();

    // then
    expect(wrapper.isVisible()).toBeTruthy();
    expect(wrapper.get('input')).toBeDefined();
    expect(wrapper.get('.my-class')).toBeDefined();
    expect(Object.keys(component.slots).length).toEqual(0);
    expect(autocompleteValues.options).toEqual({
      selectFirstOnEnter: true,
    });
    expect(component.exposed?.autocompletePromise).instanceOf(Promise);
  });

  it('should has the right content in the slot', async () => {
    // given
    const input = document.createElement('input');
    wrapper = mount(Autocomplete, {
      attrs: { class: 'my-class' },
      props: { slotRef: input }, // Pass the real DOM element
      slots: { default: () => h('input') }, // Keep the slot as a VNode
    });

    // when
    await flushPromises();
    const component = wrapper.getCurrentComponent();

    // then
    expect(Object.keys(component.slots).length).toEqual(1);
  });

  it('should emit the correct events', async () => {
    // given
    wrapper = mount(Autocomplete, { props: { slotRef: undefined } });

    // when
    await flushPromises();
    autocompleteValues.placeChanged?.();
    const emitted = wrapper.emitted('place_changed');

    // then
    expect(emitted).toHaveLength(1);
    expect(emitted?.[0]).toEqual([valueMocks.place]);
  });

  it('should call useDestroyPromisesOnUnmounted with the default key when the component is unmounted', async () => {
    // given
    const wrapper = mount(Autocomplete);

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      $autocompletePromise,
    );
  });

  it('should call useDestroyPromisesOnUnmounted with the custom key when the component is unmounted', async () => {
    // given
    const props = { autocompleteKey: 'myAutocomplete', slotRef: undefined };
    const wrapper = mount(Autocomplete, { props });

    // when
    await flushPromises();
    wrapper.unmount();
    await flushPromises();

    // then
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledOnce();
    expect(useDestroyPromisesOnUnmounted).toHaveBeenCalledWith(
      props.autocompleteKey,
    );
  });
});

describe('AutocompleteInput component restrictions', () => {
  it('should apply the new component restrictions when the setup succeeded', async () => {
    // given
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    const wrapper = mount(Autocomplete, {
      props: { autocompleteKey: 'restrictions' },
    });
    await flushPromises();
    autocompleteValues.setComponentRestrictions.mockClear();

    // when
    await wrapper.setProps({ componentRestrictions: { country: 'es' } });
    await flushPromises();

    // then
    expect(autocompleteValues.setComponentRestrictions).toHaveBeenCalledWith({
      country: 'es',
    });
    wrapper.unmount();
  });
});

describe('AutocompleteInput component setup failure', () => {
  describeSetupFailure({
    component: Autocomplete,
    exposedPromise: 'autocompletePromise',
    keyProp: 'autocompleteKey',
    source: 'loader',
    watchedProps: { componentRestrictions: { country: 'us' } },
  });
});

describe('AutocompleteInput component without an input to attach to', () => {
  it('should reject the promise when the default input is replaced by a slot without the ref', async () => {
    // given
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const wrapper = mount(Autocomplete, {
      props: { autocompleteKey: 'no-input' },
      slots: { default: () => h('div') },
    });

    // when
    const outcome = await outcomeOf(
      (
        wrapper.getCurrentComponent().exposed as {
          autocompletePromise: Promise<unknown>;
        }
      ).autocompletePromise,
    );

    // then
    expect(outcome.status).toBe('rejected');
    expect((outcome as { error: Error }).error.message).toContain(
      'gmvAutoCompleteInput',
    );
    expect(consoleError).toHaveBeenCalled();
    wrapper.unmount();
  });
});
