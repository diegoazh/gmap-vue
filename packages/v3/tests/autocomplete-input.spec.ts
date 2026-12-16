import type { VueWrapper } from '@vue/test-utils';
import { flushPromises, mount } from '@vue/test-utils';
import type { MockInstance } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentInstance } from 'vue';
import { h, nextTick, reactive, ref } from 'vue';
import { Autocomplete } from '../src/components';
import * as composables from '../src/composables';
import { useDestroyPromisesOnUnmounted } from '../src/composables';
import { $autocompletePromise } from '../src/keys';
import {
  autocompleteValues,
  circleBoundsOf,
  circleBoundsValues,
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
    watchedProps: {
      componentRestrictions: { country: 'us' },
      nearby: { center: { lat: 1, lng: 2 }, radius: 3000 },
      strictBounds: true,
    },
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

describe('AutocompleteInput component nearby', () => {
  const originalImportLibrary = googleMock.maps.importLibrary;
  const madrid = { lat: 40.4, lng: -3.7 };
  const bounds = { north: 2, south: 1, east: 4, west: 3 };
  let counter = 0;
  let consoleWarn: MockInstance<typeof console.warn>;
  let consoleError: MockInstance<typeof console.error>;

  const boundsFor = (center: unknown, radius: unknown) =>
    circleBoundsOf({ center, radius });

  const mountAutocomplete = (props: Record<string, unknown> = {}) => {
    counter += 1;

    return mount(Autocomplete, {
      props: { autocompleteKey: `nearby-${String(counter)}`, ...props },
    });
  };

  const gmapVueWarnings = (): string[] =>
    consoleWarn.mock.calls
      .map(([message]) => String(message))
      .filter((message) => message.startsWith('[GmapVue]'));

  const librariesRequested = (): unknown[] =>
    vi.mocked(googleMock.maps.importLibrary).mock.calls.map(([name]) => name);

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('google', googleMock);
    vi.spyOn(composables, 'useGoogleMapsApiPromiseLazy').mockResolvedValue({});
    vi.spyOn(composables, 'usePluginOptions').mockReturnValue({
      load: { key: 'abc', mapId: 'test' },
    });
    vi.spyOn(googleMock.maps, 'importLibrary');
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    autocompleteValues.setBounds.mockClear();
    autocompleteValues.setOptions.mockClear();
    circleBoundsValues.created.length = 0;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('at creation', () => {
    it('should bias the widget to the rectangle that contains the circle without leaking the prop to Google', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });

      // when
      await flushPromises();

      // then
      expect(autocompleteValues.options).toEqual({
        selectFirstOnEnter: true,
        bounds: boundsFor(madrid, 5000),
      });
      expect(autocompleteValues.options).not.toHaveProperty('nearby');
      expect(autocompleteValues.setBounds).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should accept a google.maps.LatLng center', async () => {
      // given
      const latLng = { lat: () => 10, lng: () => 20 };
      const wrapper = mountAutocomplete({
        nearby: { center: latLng, radius: 100 },
      });

      // when
      await flushPromises();

      // then
      expect(circleBoundsValues.created).toEqual([
        { center: { lat: 10, lng: 20 }, radius: 100 },
      ]);
      wrapper.unmount();
    });

    it('should load the maps library only when nearby is used', async () => {
      // given
      const withoutNearby = mountAutocomplete();
      await flushPromises();

      // then
      expect(librariesRequested()).toEqual(['places']);
      expect(circleBoundsValues.created).toHaveLength(0);

      // when
      const withNearby = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // then
      expect(librariesRequested()).toContain('maps');
      withoutNearby.unmount();
      withNearby.unmount();
    });

    it('should make nearby win over the bounds prop', async () => {
      // given
      const wrapper = mountAutocomplete({
        bounds,
        nearby: { center: madrid, radius: 5000 },
      });

      // when
      await flushPromises();

      // then
      expect(autocompleteValues.options?.bounds).toEqual(
        boundsFor(madrid, 5000),
      );
      wrapper.unmount();
    });

    it('should keep the precedence of options.bounds at creation', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
        options: { bounds },
      });

      // when
      await flushPromises();

      // then
      expect(autocompleteValues.options?.bounds).toEqual(bounds);
      wrapper.unmount();
    });

    it('should pass strictBounds as it always did', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
        strictBounds: true,
      });

      // when
      await flushPromises();

      // then
      expect(autocompleteValues.options).toEqual({
        selectFirstOnEnter: true,
        strictBounds: true,
        bounds: boundsFor(madrid, 5000),
      });
      wrapper.unmount();
    });
  });

  describe('when it changes', () => {
    it('should update the bounds when the radius changes', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ nearby: { center: madrid, radius: 20000 } });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(
        boundsFor(madrid, 20000),
      );
      wrapper.unmount();
    });

    it('should update the bounds when the center changes', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();
      const paris = { lat: 48.8, lng: 2.3 };

      // when
      await wrapper.setProps({ nearby: { center: paris, radius: 5000 } });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(
        boundsFor(paris, 5000),
      );
      wrapper.unmount();
    });

    it('should not call setBounds again for a new inline object with the same values', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: { ...madrid }, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({
        nearby: { center: { ...madrid }, radius: 5000 },
      });
      await wrapper.setProps({
        nearby: {
          center: { lat: () => madrid.lat, lng: () => madrid.lng },
          radius: 5000,
        },
      });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should react to the mutation of a reactive object', async () => {
      // given
      const nearby = reactive({ center: { ...madrid }, radius: 5000 });
      const Parent = () =>
        h(Autocomplete, { nearby, autocompleteKey: 'nearby-reactive' });
      const wrapper = mount(Parent);
      await flushPromises();

      // when
      nearby.radius = 50000;
      await nextTick();
      await flushPromises();
      nearby.center.lat = 41;
      await nextTick();
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledTimes(2);
      expect(autocompleteValues.setBounds).toHaveBeenNthCalledWith(
        1,
        boundsFor({ lat: 40.4, lng: -3.7 }, 50000),
      );
      expect(autocompleteValues.setBounds).toHaveBeenNthCalledWith(
        2,
        boundsFor({ lat: 41, lng: -3.7 }, 50000),
      );
      wrapper.unmount();
    });

    it('should apply nearby to a widget that was created without it', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();

      // when
      await wrapper.setProps({ nearby: { center: madrid, radius: 1000 } });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(
        boundsFor(madrid, 1000),
      );
      wrapper.unmount();
    });

    it('should clear the limit when nearby becomes undefined and there is no bounds prop', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ nearby: undefined });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(undefined);
      wrapper.unmount();
    });

    it('should fall back to the bounds prop when nearby becomes undefined', async () => {
      // given
      const wrapper = mountAutocomplete({
        bounds,
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ nearby: undefined });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(bounds);
      wrapper.unmount();
    });

    it('should keep nearby over a bounds prop that changes while nearby is set', async () => {
      // given
      const wrapper = mountAutocomplete({
        bounds,
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({
        bounds: { north: 9, south: 8, east: 7, west: 6 },
      });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should not set the limit twice when nearby and bounds change together', async () => {
      // given
      const wrapper = mountAutocomplete({
        bounds,
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({
        bounds: { north: 9, south: 8, east: 7, west: 6 },
        nearby: { center: madrid, radius: 6000 },
      });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(
        boundsFor(madrid, 6000),
      );
      wrapper.unmount();
    });
  });

  describe('after a value was applied at runtime', () => {
    it('should not call setBounds again for repeated inline objects with equal values', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();
      await wrapper.setProps({
        nearby: { center: { ...madrid }, radius: 1000 },
      });
      await flushPromises();
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();

      // when
      await wrapper.setProps({
        nearby: { center: { ...madrid }, radius: 1000 },
      });
      await flushPromises();
      await wrapper.setProps({
        nearby: { center: { ...madrid }, radius: 1000 },
      });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      wrapper.unmount();
    });
  });

  describe('with a center that Vue wraps in a reactive proxy', () => {
    class PrivateLatLng {
      readonly #lat: number;
      readonly #lng: number;

      constructor(lat: number, lng: number) {
        this.#lat = lat;
        this.#lng = lng;
      }

      lat(): number {
        return this.#lat;
      }

      lng(): number {
        return this.#lng;
      }
    }

    it('should read a LatLng with private fields inside a ref at creation and when it changes', async () => {
      // given
      const nearby = ref({ center: new PrivateLatLng(10, 20), radius: 100 });
      const Parent = () =>
        h(Autocomplete, {
          nearby: nearby.value,
          autocompleteKey: 'nearby-private',
        });
      const wrapper = mount(Parent);
      await flushPromises();

      // when
      nearby.value = { center: new PrivateLatLng(30, 40), radius: 100 };
      await nextTick();
      await flushPromises();

      // then
      expect(circleBoundsValues.created).toEqual([
        { center: { lat: 10, lng: 20 }, radius: 100 },
        { center: { lat: 30, lng: 40 }, radius: 100 },
      ]);
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(gmapVueWarnings()).toHaveLength(0);
      wrapper.unmount();
    });

    it('should keep tracking a literal center that is mutated inside a ref', async () => {
      // given
      const nearby = ref({ center: { ...madrid }, radius: 100 });
      const Parent = () =>
        h(Autocomplete, {
          nearby: nearby.value,
          autocompleteKey: 'nearby-literal-ref',
        });
      const wrapper = mount(Parent);
      await flushPromises();

      // when
      nearby.value.center.lat = 41;
      await nextTick();
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(
        boundsFor({ lat: 41, lng: madrid.lng }, 100),
      );
      wrapper.unmount();
    });

    it('should treat a center whose method throws as invalid without failing', async () => {
      // given
      const throwing = {
        lat: () => {
          throw new Error('boom');
        },
        lng: () => 1,
      };
      const wrapper = mountAutocomplete({
        bounds,
        nearby: { center: throwing, radius: 100 },
      });

      // when
      await flushPromises();
      await wrapper.setProps({ nearby: { center: throwing, radius: 200 } });
      await flushPromises();

      // then
      expect(gmapVueWarnings()).toHaveLength(1);
      expect(autocompleteValues.options?.bounds).toEqual(bounds);
      expect(wrapper.exists()).toBe(true);
      wrapper.unmount();
    });
  });

  describe('without nearby (existing behaviour)', () => {
    it('should keep binding the bounds prop to setBounds', async () => {
      // given
      const wrapper = mountAutocomplete({ bounds });
      await flushPromises();
      const next = { north: 9, south: 8, east: 7, west: 6 };

      // when
      await wrapper.setProps({ bounds: next });
      await flushPromises();

      // then
      expect(autocompleteValues.options?.bounds).toEqual(bounds);
      // the first call is the immediate one the bounds prop always made
      expect(autocompleteValues.setBounds).toHaveBeenCalledTimes(2);
      expect(autocompleteValues.setBounds).toHaveBeenNthCalledWith(1, bounds);
      expect(autocompleteValues.setBounds).toHaveBeenNthCalledWith(2, next);
      wrapper.unmount();
    });

    it('should ignore the same bounds and an undefined bounds as before', async () => {
      // given
      const wrapper = mountAutocomplete({ bounds });
      await flushPromises();

      // when
      await wrapper.setProps({ bounds: { ...bounds } });
      await wrapper.setProps({ bounds: undefined });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(bounds);
      wrapper.unmount();
    });

    it('should not touch the bounds nor the library when nothing is set', async () => {
      // given
      const wrapper = mountAutocomplete();

      // when
      await flushPromises();
      await wrapper.setProps({ types: ['geocode'] });
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).not.toHaveBeenCalled();
      expect(autocompleteValues.setOptions).not.toHaveBeenCalled();
      expect(librariesRequested()).toEqual(['places']);
      wrapper.unmount();
    });
  });

  describe('strictBounds', () => {
    it('should switch from biasing to limiting at runtime through setOptions', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ strictBounds: true });
      await flushPromises();

      // then
      expect(autocompleteValues.setOptions).toHaveBeenCalledOnce();
      expect(autocompleteValues.setOptions).toHaveBeenCalledWith({
        strictBounds: true,
      });
      wrapper.unmount();
    });

    it('should switch back to biasing, also when the prop is removed', async () => {
      // given
      const wrapper = mountAutocomplete({ strictBounds: true });
      await flushPromises();

      // when
      await wrapper.setProps({ strictBounds: false });
      await flushPromises();
      await wrapper.setProps({ strictBounds: true });
      await flushPromises();
      await wrapper.setProps({ strictBounds: undefined });
      await flushPromises();

      // then
      expect(autocompleteValues.setOptions).toHaveBeenNthCalledWith(1, {
        strictBounds: false,
      });
      expect(autocompleteValues.setOptions).toHaveBeenNthCalledWith(2, {
        strictBounds: true,
      });
      expect(autocompleteValues.setOptions).toHaveBeenNthCalledWith(3, {
        strictBounds: false,
      });
      wrapper.unmount();
    });

    it('should not call setOptions when the effective value does not change', async () => {
      // given
      const wrapper = mountAutocomplete({ strictBounds: false });
      await flushPromises();

      // when
      await wrapper.setProps({ strictBounds: undefined });
      await flushPromises();

      // then
      expect(autocompleteValues.setOptions).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should send only strictBounds so the other options are not reset', async () => {
      // given
      const wrapper = mountAutocomplete({
        types: ['geocode'],
        componentRestrictions: { country: 'es' },
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ strictBounds: true });
      await flushPromises();

      // then
      expect(
        Object.keys(
          autocompleteValues.setOptions.mock.calls[0][0] as Record<
            string,
            unknown
          >,
        ),
      ).toEqual(['strictBounds']);
      wrapper.unmount();
    });
  });

  describe('with invalid values', () => {
    it.each([
      ['a zero radius', { center: madrid, radius: 0 }],
      ['a negative radius', { center: madrid, radius: -1 }],
      ['a NaN radius', { center: madrid, radius: Number.NaN }],
      ['an infinite radius', { center: madrid, radius: Infinity }],
      ['a string radius', { center: madrid, radius: '5000' }],
      ['a missing radius', { center: madrid }],
      ['a missing center', { radius: 5000 }],
      ['a null center', { center: null, radius: 5000 }],
      [
        'a center with a NaN lat',
        { center: { lat: Number.NaN, lng: 1 }, radius: 5 },
      ],
      [
        'a center with a string lng',
        { center: { lat: 1, lng: '1' }, radius: 5 },
      ],
      [
        'a center with a lat above 90',
        { center: { lat: 91, lng: 1 }, radius: 5 },
      ],
      [
        'a center with a lng that is infinite',
        { center: { lat: 1, lng: Infinity }, radius: 5 },
      ],
      [
        'a LatLng that returns NaN',
        { center: { lat: () => Number.NaN, lng: () => 1 }, radius: 5 },
      ],
      ['a value that is not an object', 'madrid'],
    ])(
      'should warn once and behave as if nearby was undefined with %s',
      async (_label, nearby) => {
        // given
        const wrapper = mountAutocomplete({ bounds, nearby });

        // when
        await flushPromises();
        await wrapper.setProps({
          nearby: Array.isArray(nearby) ? nearby : { ...(nearby as object) },
        });
        await flushPromises();

        // then
        // Vue can add its own prop type warning, the plugin warns only once
        const pluginWarnings = gmapVueWarnings();
        expect(pluginWarnings).toHaveLength(1);
        expect(pluginWarnings[0]).toMatch(/^\[GmapVue\]/);
        expect(autocompleteValues.options?.bounds).toEqual(bounds);
        // only the immediate call of the bounds prop, as without nearby
        expect(autocompleteValues.setBounds.mock.calls).toEqual([[bounds]]);
        expect(librariesRequested()).not.toContain('maps');
        expect(wrapper.exists()).toBe(true);
        wrapper.unmount();
      },
    );

    it('should clear the limit and warn when a valid nearby becomes invalid', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ nearby: { center: madrid, radius: -5 } });
      await flushPromises();

      // then
      expect(consoleWarn).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(undefined);
      wrapper.unmount();
    });

    it('should warn again when it turns invalid again after being valid', async () => {
      // given
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 0 },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ nearby: { center: madrid, radius: 100 } });
      await flushPromises();
      await wrapper.setProps({ nearby: { center: madrid, radius: 0 } });
      await flushPromises();

      // then
      expect(consoleWarn).toHaveBeenCalledTimes(2);
      wrapper.unmount();
    });
  });

  describe('when the maps library is not available', () => {
    it('should report it and still create the widget without the limit', async () => {
      // given
      const real = originalImportLibrary;
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (name?: string) =>
          name === 'maps'
            ? (Promise.reject(new Error('maps failed')) as never)
            : real(name),
      );
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 5000 },
      });

      // when
      await flushPromises();

      // then
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('[GmapVue]'),
        expect.any(Error),
      );
      expect(autocompleteValues.options).toEqual({ selectFirstOnEnter: true });
      wrapper.unmount();
    });

    it('should report a library without Circle when it changes later', async () => {
      // given
      const real = originalImportLibrary;
      const wrapper = mountAutocomplete();
      await flushPromises();
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (name?: string) => (name === 'maps' ? ({} as never) : real(name)),
      );

      // when
      await wrapper.setProps({ nearby: { center: madrid, radius: 5000 } });
      await flushPromises();

      // then
      expect(consoleError).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).not.toHaveBeenCalled();
      wrapper.unmount();
    });
  });

  describe('strictBounds binding', () => {
    it('should leave a strictBounds property of the instance to setOptions', async () => {
      // given
      const real = originalImportLibrary;
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (name?: string) => {
          const library = real(name);
          const Base = library.Autocomplete as unknown as new (
            html?: HTMLElement,
            options?: Record<string, unknown>,
          ) => Record<string, unknown>;

          return {
            ...library,
            Autocomplete: function (
              this: Record<string, unknown>,
              html?: HTMLElement,
              options?: Record<string, unknown>,
            ) {
              Object.assign(this, new Base(html, options));
              // like an API that exposes the option as a property
              this.strictBounds = false;
            },
          };
        },
      );
      const wrapper = mountAutocomplete({ strictBounds: true });
      await flushPromises();

      // when
      await wrapper.setProps({ strictBounds: false });
      await flushPromises();
      await wrapper.setProps({ strictBounds: true });
      await flushPromises();

      // then
      const instance = await (
        wrapper.getCurrentComponent().exposed as {
          autocompletePromise: Promise<Record<string, unknown>>;
        }
      ).autocompletePromise;
      expect(instance.strictBounds).toBe(false);
      expect(autocompleteValues.setOptions).toHaveBeenCalledWith({
        strictBounds: true,
      });
      wrapper.unmount();
    });
  });

  describe('when Circle cannot be used', () => {
    it.each([
      ['it is not a function', { Circle: 'not a function' }],
      [
        'it cannot calculate its bounds',
        {
          Circle: function (this: Record<string, unknown>) {
            this.getBounds = () => undefined;
          },
        },
      ],
    ])('should report it when %s', async (_label, library) => {
      // given
      const real = originalImportLibrary;
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (name?: string) => (name === 'maps' ? (library as never) : real(name)),
      );
      const wrapper = mountAutocomplete({
        nearby: { center: madrid, radius: 100 },
      });

      // when
      await flushPromises();

      // then
      expect(consoleError).toHaveBeenCalledOnce();
      expect(consoleError.mock.calls[0][0]).toContain('[GmapVue]');
      expect((consoleError.mock.calls[0][1] as Error).message).toMatch(
        /google\.maps\.Circle/,
      );
      expect(autocompleteValues.options).toEqual({ selectFirstOnEnter: true });
      wrapper.unmount();
    });
  });

  describe('with a failing library for a request that is no longer current', () => {
    const controlledMapsLibrary = () => {
      const real = originalImportLibrary;
      const settlers: {
        resolve: () => void;
        reject: (error: Error) => void;
      }[] = [];
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (name?: string) =>
          name === 'maps'
            ? (new Promise((resolve, reject) => {
                settlers.push({
                  resolve: () => {
                    resolve(real(name));
                  },
                  reject,
                });
              }) as never)
            : real(name),
      );

      return settlers;
    };

    it('should not log the failure of a superseded request', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();
      const settlers = controlledMapsLibrary();
      await wrapper.setProps({ nearby: { center: madrid, radius: 1000 } });
      await flushPromises();
      await wrapper.setProps({ nearby: { center: madrid, radius: 2000 } });
      await flushPromises();

      // when
      settlers[0].reject(new Error('old failure'));
      await flushPromises();
      settlers[1].resolve();
      await flushPromises();

      // then
      expect(consoleError).not.toHaveBeenCalled();
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      wrapper.unmount();
    });

    it('should not log the failure of a request after the component was unmounted', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();
      const settlers = controlledMapsLibrary();
      await wrapper.setProps({ nearby: { center: madrid, radius: 1000 } });
      await flushPromises();

      // when
      wrapper.unmount();
      settlers[0].reject(new Error('late failure'));
      await flushPromises();

      // then
      expect(consoleError).not.toHaveBeenCalled();
    });

    it('should still log the failure of the current request', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();
      const settlers = controlledMapsLibrary();
      await wrapper.setProps({ nearby: { center: madrid, radius: 1000 } });
      await flushPromises();

      // when
      settlers[0].reject(new Error('current failure'));
      await flushPromises();

      // then
      expect(consoleError).toHaveBeenCalledOnce();
      wrapper.unmount();
    });
  });

  describe('with quick changes and unmounting', () => {
    const slowMapsLibrary = () => {
      const real = originalImportLibrary;
      const resolvers: (() => void)[] = [];
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (name?: string) =>
          name === 'maps'
            ? (new Promise((resolve) => {
                resolvers.push(() => {
                  resolve(real(name));
                });
              }) as never)
            : real(name),
      );

      return resolvers;
    };

    it('should apply only the latest value when the library answers out of order', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();
      const resolvers = slowMapsLibrary();

      // when
      await wrapper.setProps({ nearby: { center: madrid, radius: 1000 } });
      await flushPromises();
      await wrapper.setProps({ nearby: { center: madrid, radius: 2000 } });
      await flushPromises();
      resolvers[1]();
      await flushPromises();
      resolvers[0]();
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).toHaveBeenCalledOnce();
      expect(autocompleteValues.setBounds).toHaveBeenCalledWith(
        boundsFor(madrid, 2000),
      );
      wrapper.unmount();
    });

    it('should not apply a value that arrives after the component was unmounted', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();
      const resolvers = slowMapsLibrary();
      await wrapper.setProps({ nearby: { center: madrid, radius: 1000 } });
      await flushPromises();

      // when
      wrapper.unmount();
      resolvers[0]();
      await flushPromises();

      // then
      expect(autocompleteValues.setBounds).not.toHaveBeenCalled();
    });

    it('should not apply strictBounds after the component was unmounted', async () => {
      // given
      const wrapper = mountAutocomplete();
      await flushPromises();

      // when
      await wrapper.setProps({ strictBounds: true });
      wrapper.unmount();
      await flushPromises();

      // then
      expect(autocompleteValues.setOptions).not.toHaveBeenCalled();
    });
  });
});
