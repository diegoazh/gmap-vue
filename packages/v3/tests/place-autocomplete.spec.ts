import { flushPromises, mount } from '@vue/test-utils';
import type { MockInstance } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Component,
  h,
  isProxy,
  KeepAlive,
  nextTick,
  reactive,
  ref,
} from 'vue';
import { PlaceAutocomplete } from '../src/components';
import * as composables from '../src/composables';
import { usePlaceAutocompletePromise } from '../src/composables';
import { $placeAutocompletePromise } from '../src/keys';
import {
  googleMock,
  PlaceAutocompleteMockElement,
  placeAutocompleteValues,
} from './mocks/global.mock';
import { describeSetupFailure, outcomeOf } from './mocks/setup-failure';

describe('PlaceAutocomplete component', () => {
  const madrid = { lat: 40.4, lng: -3.7 };
  const rectangle = { north: 2, south: 1, east: 4, west: 3 };
  let counter = 0;
  let creationCount = 0;
  let consoleWarn: MockInstance<typeof console.warn>;
  let consoleError: MockInstance<typeof console.error>;

  const mountPlace = (
    props: Record<string, unknown> = {},
    attrs: Record<string, unknown> = {},
  ) => {
    counter += 1;
    const placeAutocompleteKey = `place-${String(counter)}`;
    const wrapper = mount(PlaceAutocomplete, {
      props: { placeAutocompleteKey, ...props },
      attrs,
    });
    watchCreation(
      typeof props.placeAutocompleteKey === 'string'
        ? props.placeAutocompleteKey
        : placeAutocompleteKey,
    );

    return wrapper;
  };

  /** the properties that were set before the promise resolved are the creation */
  const watchCreation = (key: string) => {
    const remember = () => {
      creationCount = placeAutocompleteValues.sets.length;
    };

    usePlaceAutocompletePromise(key).then(remember, () => undefined);
  };

  const creationOptions = () =>
    Object.fromEntries(placeAutocompleteValues.sets.slice(0, creationCount));

  const element = (): HTMLElement & Record<string, unknown> => {
    const { element: current } = placeAutocompleteValues;

    if (!current) {
      throw new Error('the element was not created');
    }

    return current;
  };

  /** what was set after the creation */
  const sets = () => placeAutocompleteValues.sets.slice(creationCount);

  const gmapVueWarnings = (): string[] =>
    consoleWarn.mock.calls
      .map(([message]) => String(message))
      .filter((message) => message.startsWith('[GmapVue]'));

  const librariesRequested = (): unknown[] =>
    vi.mocked(googleMock.maps.importLibrary).mock.calls.map(([name]) => name);

  /** a `gmp-select` event like Google's, for a place that has `fetchFields` */
  const select = (
    fetchFields: (place: Record<string, unknown>) => Promise<unknown> = (
      place,
    ) => Promise.resolve({ place }),
    id = 'place-id',
  ) => {
    const place: Record<string, unknown> = { id };
    const fetch = vi.fn(() => fetchFields(place));
    place.fetchFields = fetch;
    placeAutocompleteValues.places.push({
      id,
      fetchFields: fetch,
    });
    const event = Object.assign(new Event('gmp-select'), {
      placePrediction: { toPlace: vi.fn(() => place) },
    });
    element().dispatchEvent(event);

    return { place, fetch, event };
  };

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
    placeAutocompleteValues.throwOn = undefined;
    placeAutocompleteValues.places = [];
    placeAutocompleteValues.sets = [];
    creationCount = 0;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('creation', () => {
    it('should create the element from the places library and expose its promise', async () => {
      // given
      const wrapper = mountPlace();

      // when
      await flushPromises();
      const exposed = wrapper.getCurrentComponent().exposed as {
        placeAutocompletePromise: Promise<unknown>;
      };

      // then
      expect(exposed.placeAutocompletePromise).toBeInstanceOf(Promise);
      await expect(exposed.placeAutocompletePromise).resolves.toBe(element());
      expect((wrapper.element as HTMLElement).contains(element())).toBe(true);
      expect(librariesRequested()).toEqual(['places']);
      wrapper.unmount();
    });

    it('should not send the props that are not set, nor the ones that are not options', async () => {
      // given
      const wrapper = mountPlace({
        placeholder: 'Search',
        fields: ['displayName'],
      });

      // when
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({
        placeholder: 'Search',
      });
      wrapper.unmount();
    });

    it('should send the booleans that are set, also false', async () => {
      // given
      const wrapper = mountPlace({ disabled: false, noClearButton: true });

      // when
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({
        disabled: false,
        noClearButton: true,
      });
      wrapper.unmount();
    });

    it('should merge options last, as the other components do', async () => {
      // given
      const wrapper = mountPlace({
        placeholder: 'from the prop',
        name: 'kept',
        options: { placeholder: 'from options', description: 'extra' },
      });

      // when
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({
        placeholder: 'from options',
        name: 'kept',
        description: 'extra',
      });
      wrapper.unmount();
    });

    it('should send locationBias as a circle with a center and a radius', async () => {
      // given
      const locationBias = { center: madrid, radius: 5000 };
      const wrapper = mountPlace({ locationBias });

      // when
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({ locationBias });
      expect(sets()).toEqual([]);
      wrapper.unmount();
    });

    it('should reject the promise and leave no element when Google rejects a value at creation', async () => {
      // given
      placeAutocompleteValues.throwOn = 'placeholder';
      const wrapper = mountPlace({ placeholder: 'Search' });

      // when
      const outcome = await outcomeOf(
        (
          wrapper.getCurrentComponent().exposed as {
            placeAutocompletePromise: Promise<unknown>;
          }
        ).placeAutocompletePromise,
      );
      await flushPromises();

      // then
      expect(outcome.status).toBe('rejected');
      expect(consoleError).toHaveBeenCalledWith(
        'invalid value for placeholder',
      );
      expect(wrapper.find('gmp-place-autocomplete').exists()).toBe(false);
      wrapper.unmount();
    });

    it('should reject the promise when the places library has no PlaceAutocompleteElement', async () => {
      // given
      vi.mocked(googleMock.maps.importLibrary).mockImplementation((() => ({
        PlaceAutocompleteElement: undefined,
      })) as never);
      const wrapper = mountPlace();

      // when
      const outcome = await outcomeOf(
        (
          wrapper.getCurrentComponent().exposed as {
            placeAutocompletePromise: Promise<unknown>;
          }
        ).placeAutocompletePromise,
      );

      // then
      expect(outcome.status).toBe('rejected');
      expect((outcome as { error: Error }).error.message).toContain(
        'PlaceAutocompleteElement is undefined',
      );
      wrapper.unmount();
    });

    it('should use the custom key with the composable', async () => {
      // given
      const wrapper = mountPlace({ placeAutocompleteKey: 'custom-place-key' });
      await flushPromises();

      // when
      const resolved = await usePlaceAutocompletePromise('custom-place-key');

      // then
      expect(resolved).toBe(element());
      wrapper.unmount();
    });

    it('should not give the key, the fields or unset props to Google', async () => {
      // given
      const wrapper = mountPlace({
        placeAutocompleteKey: 'custom-place-key',
        fields: ['id'],
        placeholder: 'Search',
      });
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({
        placeholder: 'Search',
      });
      wrapper.unmount();
    });

    it('should use a symbol as the default key', async () => {
      // given
      const wrapper = mount(PlaceAutocomplete);
      const exposed = wrapper.getCurrentComponent().exposed as {
        placeAutocompletePromise: Promise<unknown>;
      };

      // when
      const promise = usePlaceAutocompletePromise();
      await flushPromises();

      // then
      expect(promise).toBe(exposed.placeAutocompletePromise);
      expect(typeof $placeAutocompletePromise).toBe('symbol');
      await expect(promise).resolves.toBe(element());
      wrapper.unmount();
    });
  });

  describe('reactive options', () => {
    const reactiveProps: [string, unknown, unknown][] = [
      [
        'locationBias',
        { center: madrid, radius: 100 },
        { center: madrid, radius: 200 },
      ],
      ['locationRestriction', rectangle, { ...rectangle, north: 9 }],
      ['includedRegionCodes', ['es'], ['es', 'ar']],
      ['includedPrimaryTypes', ['restaurant'], ['cafe']],
      ['requestedLanguage', 'es', 'en'],
      ['requestedRegion', 'es', 'ar'],
      ['origin', madrid, { lat: 1, lng: 2 }],
      ['unitSystem', 0, 1],
      ['placeholder', 'one', 'two'],
      ['name', 'one', 'two'],
      ['description', 'one', 'two'],
      ['maxlength', 10, 20],
      ['disabled', false, true],
      ['readonly', false, true],
      ['noClearButton', false, true],
      ['noInputIcon', false, true],
      ['futureOpeningBusinessesIncluded', false, true],
      ['pureServiceAreaBusinessesIncluded', false, true],
    ];

    it.each(reactiveProps)(
      'should update %s without creating the element again, and clear it with undefined and null',
      async (key, first, second) => {
        // given
        const wrapper = mountPlace({ [key]: first });
        await flushPromises();
        const created = element();

        // when
        await wrapper.setProps({ [key]: second });
        await flushPromises();
        await wrapper.setProps({ [key]: undefined });
        await flushPromises();
        await wrapper.setProps({ [key]: first });
        await flushPromises();
        await wrapper.setProps({ [key]: null });
        await flushPromises();

        // then
        expect(element()).toBe(created);
        expect(sets()).toEqual([
          [key, second],
          [key, null],
          [key, first],
          [key, null],
        ]);
        wrapper.unmount();
      },
    );

    it('should not set the property again for an inline object or array with equal values', async () => {
      // given
      const wrapper = mountPlace({
        locationBias: { center: { ...madrid }, radius: 100 },
        locationRestriction: undefined,
        includedRegionCodes: ['es', 'ar'],
      });
      await flushPromises();

      // when
      await wrapper.setProps({
        locationBias: { center: { ...madrid }, radius: 100 },
        includedRegionCodes: ['es', 'ar'],
      });
      await wrapper.setProps({
        locationBias: {
          radius: 100,
          center: { lng: madrid.lng, lat: madrid.lat },
        },
      });
      await flushPromises();

      // then
      expect(sets()).toEqual([]);
      wrapper.unmount();
    });

    it('should set the property again when a reactive object is mutated', async () => {
      // given
      const bias = reactive({ center: { ...madrid }, radius: 100 });
      const codes = reactive(['es']);
      const Parent = () =>
        h(PlaceAutocomplete, {
          locationBias: bias,
          includedRegionCodes: codes,
          placeAutocompleteKey: 'place-reactive',
        });
      const wrapper = mount(Parent);
      watchCreation('place-reactive');
      await flushPromises();

      // when
      bias.radius = 300;
      await nextTick();
      await flushPromises();
      bias.center.lat = 41;
      await nextTick();
      await flushPromises();
      codes.push('ar');
      await nextTick();
      await flushPromises();

      // then
      expect(sets()).toHaveLength(3);
      expect(sets()[0][0]).toBe('locationBias');
      expect(sets()[1][0]).toBe('locationBias');
      expect(sets()[2][0]).toBe('includedRegionCodes');
      expect(sets()[2][1]).toEqual(['es', 'ar']);
      wrapper.unmount();
    });

    it('should read a LatLng with private fields and a Circle inside a ref', async () => {
      // given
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
      const origin = ref<unknown>(new PrivateLatLng(1, 2));
      const bias = ref<unknown>({
        getCenter: () => new PrivateLatLng(3, 4),
        getRadius: () => 100,
      });
      const Parent = () =>
        h(PlaceAutocomplete, {
          origin: origin.value,
          locationBias: bias.value,
          placeAutocompleteKey: 'place-private',
        });
      const wrapper = mount(Parent);
      watchCreation('place-private');
      await flushPromises();

      // when
      origin.value = new PrivateLatLng(5, 6);
      await nextTick();
      await flushPromises();
      origin.value = new PrivateLatLng(5, 6);
      await nextTick();
      await flushPromises();

      // then
      expect(sets()).toHaveLength(1);
      expect(sets()[0][0]).toBe('origin');
      expect(consoleError).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should not walk a Google object that throws or that is very deep', async () => {
      // given
      const throwing = {
        toJSON: () => {
          throw new Error('boom');
        },
      };
      let deep: Record<string, unknown> = { leaf: 1 };
      for (let index = 0; index < 10; index += 1) {
        deep = { next: deep };
      }
      const wrapper = mountPlace({ origin: throwing, locationBias: deep });
      await flushPromises();

      // when
      await wrapper.setProps({ placeholder: 'another prop' });
      await flushPromises();

      // then
      expect(sets()).toEqual([['placeholder', 'another prop']]);
      wrapper.unmount();
    });

    it('should apply the change that happens while the element is created', async () => {
      // given
      const wrapper = mountPlace({ placeholder: 'before' });

      // when
      await wrapper.setProps({ placeholder: 'after' });
      await flushPromises();

      // then
      expect(element().placeholder).toBe('after');
      wrapper.unmount();
    });
  });

  describe('locationBias and locationRestriction together', () => {
    it('should send only the restriction at creation and warn once', async () => {
      // given
      const wrapper = mountPlace({
        locationBias: { center: madrid, radius: 100 },
        locationRestriction: rectangle,
      });

      // when
      await flushPromises();
      await wrapper.setProps({ placeholder: 'x' });
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({
        locationRestriction: rectangle,
      });
      expect(gmapVueWarnings()).toHaveLength(1);
      expect(gmapVueWarnings()[0]).toContain('locationRestriction');
      wrapper.unmount();
    });

    it('should clear the bias when the restriction is set, and bring it back when it is removed', async () => {
      // given
      const bias = { center: madrid, radius: 100 };
      const wrapper = mountPlace({ locationBias: bias });
      await flushPromises();

      // when
      await wrapper.setProps({ locationRestriction: rectangle });
      await flushPromises();
      const whileBoth = [...sets()];
      await wrapper.setProps({ locationRestriction: undefined });
      await flushPromises();

      // then
      expect(whileBoth).toEqual([
        ['locationBias', null],
        ['locationRestriction', rectangle],
      ]);
      expect(sets().slice(2)).toEqual([
        ['locationRestriction', null],
        ['locationBias', bias],
      ]);
      expect(gmapVueWarnings()).toHaveLength(1);
      wrapper.unmount();
    });

    it('should warn again when the conflict comes back after it was solved', async () => {
      // given
      const wrapper = mountPlace({
        locationBias: { center: madrid, radius: 100 },
        locationRestriction: rectangle,
      });
      await flushPromises();

      // when
      await wrapper.setProps({ locationRestriction: undefined });
      await flushPromises();
      await wrapper.setProps({ locationRestriction: rectangle });
      await flushPromises();

      // then
      expect(gmapVueWarnings()).toHaveLength(2);
      wrapper.unmount();
    });

    it('should not warn when only one of them is set', async () => {
      // given
      const wrapper = mountPlace({ locationRestriction: rectangle });

      // when
      await flushPromises();
      await wrapper.setProps({ locationBias: undefined });
      await flushPromises();

      // then
      expect(gmapVueWarnings()).toHaveLength(0);
      wrapper.unmount();
    });
  });

  describe('when Google rejects a value after creation', () => {
    it('should log it, keep working and not repeat the failure', async () => {
      // given
      const wrapper = mountPlace();
      await flushPromises();
      placeAutocompleteValues.throwOn = 'locationBias';

      // when
      await wrapper.setProps({ locationBias: { center: madrid, radius: -1 } });
      await flushPromises();
      await wrapper.setProps({ placeholder: 'still works' });
      await flushPromises();
      placeAutocompleteValues.throwOn = undefined;
      await wrapper.setProps({ locationBias: { center: madrid, radius: 10 } });
      await flushPromises();

      // then
      expect(consoleError).toHaveBeenCalledOnce();
      expect(consoleError.mock.calls[0][0]).toContain('[GmapVue]');
      expect(consoleError.mock.calls[0][0]).toContain('locationBias');
      expect(sets()).toEqual([
        ['placeholder', 'still works'],
        ['locationBias', { center: madrid, radius: 10 }],
      ]);
      wrapper.unmount();
    });
  });

  describe('select', () => {
    it('should emit the place without any request when there are no fields', async () => {
      // given
      const wrapper = mountPlace();
      await flushPromises();

      // when
      const { place, fetch } = select();
      await flushPromises();

      // then
      expect(wrapper.emitted('select')).toEqual([[place]]);
      expect(fetch).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should emit the place without a request when fields is empty', async () => {
      // given
      const wrapper = mountPlace({ fields: [] });
      await flushPromises();

      // when
      const { place, fetch } = select();
      await flushPromises();

      // then
      expect(wrapper.emitted('select')).toEqual([[place]]);
      expect(fetch).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    describe('the emitted place in Vue refs', () => {
      /** like Google's Place: its getter reads a private field */
      class PrivatePlace {
        readonly #name: string;
        readonly id = 'private-place';

        constructor(name: string) {
          this.#name = name;
        }

        get displayName(): string | null {
          // `this` is a proxy when Vue wraps the place: the field is not there
          return #name in this ? this.#name : null;
        }

        fetchFields(): Promise<{ place: PrivatePlace }> {
          return Promise.resolve({ place: this });
        }
      }

      const selectPlace = (place: object) =>
        element().dispatchEvent(
          Object.assign(new Event('gmp-select'), {
            placePrediction: { toPlace: () => place },
          }),
        );

      it.each([
        ['without fields', undefined],
        ['with fields', ['displayName']],
      ])(
        'should give the real place to ref() and reactive(), %s',
        async (_name, fields) => {
          // given
          const wrapper = mountPlace({ fields });
          await flushPromises();
          const place = new PrivatePlace('Puerta del Sol');

          // when
          selectPlace(place);
          await flushPromises();
          const emitted = wrapper.emitted<[PrivatePlace]>('select')?.[0][0];
          if (!emitted) {
            throw new Error('select was not emitted');
          }
          const inRef = ref(emitted);
          const inReactive = reactive({ place: emitted });

          // then
          expect(emitted).toBe(place);
          expect((inRef.value as PrivatePlace).displayName).toBe(
            'Puerta del Sol',
          );
          expect((inReactive.place as PrivatePlace).displayName).toBe(
            'Puerta del Sol',
          );
          expect(inRef.value).toBe(place);
          wrapper.unmount();
        },
      );

      it('should still emit a place that cannot be marked', async () => {
        // given
        const wrapper = mountPlace({ fields: undefined });
        await flushPromises();
        const frozen = Object.freeze({ id: 'frozen-place' });

        // when
        selectPlace(frozen);
        await flushPromises();

        // then
        expect(wrapper.emitted('select')).toEqual([[frozen]]);
        expect(wrapper.emitted<[object]>('select')?.[0][0]).toBe(frozen);
        expect(wrapper.emitted('error')).toBeUndefined();
        wrapper.unmount();
      });
    });

    it('should fetch the fields first and emit the place with its data', async () => {
      // given
      const wrapper = mountPlace({ fields: ['displayName', 'location'] });
      await flushPromises();
      let finish: (value: unknown) => void = () => undefined;

      // when
      const { place, fetch } = select(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      await flushPromises();
      const before = wrapper.emitted('select');
      place.displayName = 'Puerta del Sol';
      finish({ place });
      await flushPromises();

      // then
      expect(fetch).toHaveBeenCalledWith({
        fields: ['displayName', 'location'],
      });
      expect(before).toBeUndefined();
      expect(wrapper.emitted('select')).toEqual([[place]]);
      expect(place.displayName).toBe('Puerta del Sol');
      wrapper.unmount();
    });

    it('should emit the place that fetchFields returns', async () => {
      // given
      const wrapper = mountPlace({ fields: ['id'] });
      await flushPromises();
      const other = { id: 'other' };

      // when
      select(() => Promise.resolve({ place: other }));
      await flushPromises();

      // then
      expect(wrapper.emitted('select')).toEqual([[other]]);
      wrapper.unmount();
    });

    it('should emit only the latest selection', async () => {
      // given
      const wrapper = mountPlace({ fields: ['id'] });
      await flushPromises();
      const finish: ((value: unknown) => void)[] = [];
      const slow = () =>
        new Promise((resolve) => {
          finish.push(resolve);
        });

      // when
      const first = select(slow, 'first');
      const second = select(slow, 'second');
      await flushPromises();
      finish[1]({ place: second.place });
      await flushPromises();
      finish[0]({ place: first.place });
      await flushPromises();

      // then
      expect(wrapper.emitted('select')).toEqual([[second.place]]);
      wrapper.unmount();
    });

    it('should emit error and not select when fetchFields rejects', async () => {
      // given
      const wrapper = mountPlace({ fields: ['id'] });
      await flushPromises();
      const failure = new Error('denied');

      // when
      select(() => Promise.reject(failure));
      await flushPromises();

      // then
      expect(wrapper.emitted('select')).toBeUndefined();
      expect(wrapper.emitted('error')).toEqual([[failure]]);
      wrapper.unmount();
    });

    it('should wrap a reason that is not an Error, keeping it as cause', async () => {
      // given
      const wrapper = mountPlace({ fields: ['id'] });
      await flushPromises();

      // when
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      select(() => Promise.reject('plain'));
      await flushPromises();

      // then
      const [error] = wrapper.emitted('error')?.[0] as [
        Error & { cause?: unknown },
      ];
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe('plain');
      expect(error.cause).toBe('plain');
      wrapper.unmount();
    });

    it('should emit error when toPlace throws', async () => {
      // given
      const wrapper = mountPlace();
      await flushPromises();
      const failure = new Error('no place');

      // when
      element().dispatchEvent(
        Object.assign(new Event('gmp-select'), {
          placePrediction: {
            toPlace: () => {
              throw failure;
            },
          },
        }),
      );
      await flushPromises();

      // then
      expect(wrapper.emitted('error')).toEqual([[failure]]);
      expect(wrapper.emitted('select')).toBeUndefined();
      wrapper.unmount();
    });

    it('should ignore the failure of a selection that is not the latest', async () => {
      // given
      const wrapper = mountPlace({ fields: ['id'] });
      await flushPromises();
      let fail: (reason: unknown) => void = () => undefined;

      // when
      select(
        () =>
          new Promise((_resolve, reject) => {
            fail = reject;
          }),
        'old',
      );
      const latest = select(() => Promise.resolve({ place: { id: 'new' } }));
      await flushPromises();
      fail(new Error('late'));
      await flushPromises();

      // then
      expect(latest.fetch).toHaveBeenCalledOnce();
      expect(wrapper.emitted('error')).toBeUndefined();
      expect(wrapper.emitted('select')).toHaveLength(1);
      wrapper.unmount();
    });

    it('should emit nothing after unmount', async () => {
      // given
      const wrapper = mountPlace({ fields: ['id'] });
      await flushPromises();
      let finish: (value: unknown) => void = () => undefined;
      let fail: (reason: unknown) => void = () => undefined;
      const el = element();
      const pending = select(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      const pendingFailure = select(
        () =>
          new Promise((_resolve, reject) => {
            fail = reject;
          }),
      );

      // when
      wrapper.unmount();
      finish({ place: pending.place });
      fail(new Error('after unmount'));
      el.dispatchEvent(
        Object.assign(new Event('gmp-select'), {
          placePrediction: { toPlace: () => ({ id: 'x' }) },
        }),
      );
      el.dispatchEvent(new Event('gmp-error'));
      await flushPromises();

      // then
      expect(wrapper.emitted('select')).toBeUndefined();
      expect(wrapper.emitted('error')).toBeUndefined();
      expect(pendingFailure.place.id).toBe('place-id');
    });
  });

  describe('error', () => {
    it('should emit the gmp-error event', async () => {
      // given
      const wrapper = mountPlace();
      await flushPromises();
      const event = new Event('gmp-error');

      // when
      element().dispatchEvent(event);

      // then
      expect(wrapper.emitted('error')).toEqual([[event]]);
      wrapper.unmount();
    });
  });

  describe('Google objects inside refs', () => {
    /** a class with private fields throws when `this` is a Vue proxy */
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

    class PrivateCircle {
      readonly #center: PrivateLatLng;
      readonly #radius: number;

      constructor(center: PrivateLatLng, radius: number) {
        this.#center = center;
        this.#radius = radius;
      }

      getCenter(): PrivateLatLng {
        return this.#center;
      }

      getRadius(): number {
        return this.#radius;
      }
    }

    /** every value that reaches Google must work without Vue's proxies */
    const expectRaw = (value: unknown): void => {
      expect(isProxy(value)).toBe(false);

      if (value && typeof value === 'object') {
        for (const item of Object.values(value)) {
          expectRaw(item);
        }
      }
    };

    it('should give Google the raw values at creation, also nested and inside options', async () => {
      // given
      const origin = new PrivateLatLng(1, 2);
      const center = new PrivateLatLng(3, 4);
      const circle = new PrivateCircle(new PrivateLatLng(5, 6), 70);
      const originRef = ref<unknown>(origin);
      const biasRef = ref<unknown>({ center, radius: 100 });
      const optionsRef = ref<Record<string, unknown>>({
        locationRestriction: circle,
        description: 'from options',
      });
      const Parent = () =>
        h(PlaceAutocomplete, {
          origin: originRef.value,
          locationBias: biasRef.value,
          options: optionsRef.value,
          placeAutocompleteKey: 'place-raw',
        });
      const wrapper = mount(Parent);
      watchCreation('place-raw');

      // when
      await flushPromises();

      // then
      const created = creationOptions();
      expect(created.origin).toBe(origin);
      expect((created.origin as PrivateLatLng).lat()).toBe(1);
      expect((created.locationRestriction as PrivateCircle).getRadius()).toBe(
        70,
      );
      expect(created.locationRestriction).toBe(circle);
      expect(created.description).toBe('from options');
      // the bias was dropped by the restriction of options, but it is raw too
      expect(created.locationBias).toBeUndefined();
      expectRaw(created);
      expect(consoleError).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should give Google the raw bias with a LatLng center, at creation and on every update', async () => {
      // given
      const first = new PrivateLatLng(1, 2);
      const second = new PrivateLatLng(3, 4);
      const biasRef = ref<unknown>({ center: first, radius: 100 });
      const Parent = () =>
        h(PlaceAutocomplete, {
          locationBias: biasRef.value,
          placeAutocompleteKey: 'place-raw-bias',
        });
      const wrapper = mount(Parent);
      watchCreation('place-raw-bias');
      await flushPromises();

      // then
      const created = creationOptions().locationBias as {
        center: PrivateLatLng;
        radius: number;
      };
      expect(created.center).toBe(first);
      expect(created.center.lat()).toBe(1);
      expectRaw(created);

      // when
      biasRef.value = { center: second, radius: 200 };
      await nextTick();
      await flushPromises();

      // then
      const updated = sets()[0][1] as {
        center: PrivateLatLng;
        radius: number;
      };
      expect(sets()).toHaveLength(1);
      expect(updated.center).toBe(second);
      expect(updated.center.lng()).toBe(4);
      expectRaw(updated);
      expect(consoleError).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it('should give Google a raw Circle in a ref as locationBias', async () => {
      // given
      const circle = new PrivateCircle(new PrivateLatLng(1, 2), 30);
      const biasRef = ref<unknown>(circle);
      const Parent = () =>
        h(PlaceAutocomplete, {
          locationBias: biasRef.value,
          placeAutocompleteKey: 'place-raw-circle',
        });
      const wrapper = mount(Parent);
      watchCreation('place-raw-circle');

      // when
      await flushPromises();

      // then
      expect(creationOptions().locationBias).toBe(circle);
      wrapper.unmount();
    });
  });

  describe('locationBias and locationRestriction from options', () => {
    const bias = { center: madrid, radius: 100 };
    const warnings = () =>
      gmapVueWarnings().filter((message) => message.includes('both set'));

    it('should send only the restriction when both come from options, and warn once', async () => {
      // given
      const wrapper = mountPlace({
        options: { locationBias: bias, locationRestriction: rectangle },
      });

      // when
      await flushPromises();
      await wrapper.setProps({ placeholder: 'another' });
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({ locationRestriction: rectangle });
      expect(warnings()).toHaveLength(1);
      wrapper.unmount();
    });

    it('should let the restriction of options win over the bias prop, and bring the bias back when a prop clears the restriction', async () => {
      // given
      const wrapper = mountPlace({
        locationBias: bias,
        options: { locationRestriction: rectangle },
      });
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({ locationRestriction: rectangle });
      expect(warnings()).toHaveLength(1);

      // when
      await wrapper.setProps({
        locationRestriction: { ...rectangle, north: 9 },
      });
      await flushPromises();
      await wrapper.setProps({ locationRestriction: undefined });
      await flushPromises();

      // then
      expect(sets()).toEqual([
        ['locationRestriction', { ...rectangle, north: 9 }],
        ['locationRestriction', null],
        ['locationBias', bias],
      ]);
      expect(warnings()).toHaveLength(1);
      wrapper.unmount();
    });

    it('should keep the restriction from a prop over the bias of options, and bring the bias back when it is cleared', async () => {
      // given
      const wrapper = mountPlace({
        locationRestriction: rectangle,
        options: { locationBias: bias },
      });
      await flushPromises();

      // then
      expect(creationOptions()).toEqual({ locationRestriction: rectangle });
      expect(warnings()).toHaveLength(1);

      // when
      await wrapper.setProps({ locationRestriction: undefined });
      await flushPromises();

      // then
      expect(sets()).toEqual([
        ['locationRestriction', null],
        ['locationBias', bias],
      ]);
      wrapper.unmount();
    });

    it('should replace the value that came from options when its prop changes', async () => {
      // given
      const wrapper = mountPlace({
        options: { placeholder: 'from options', locationBias: bias },
      });
      await flushPromises();

      // when
      await wrapper.setProps({
        placeholder: 'from the prop',
        locationBias: { center: madrid, radius: 200 },
      });
      await flushPromises();

      // then
      expect(sets()).toEqual([
        ['locationBias', { center: madrid, radius: 200 }],
        ['placeholder', 'from the prop'],
      ]);
      wrapper.unmount();
    });

    it('should keep what options gave when the prop is set to an equal value', async () => {
      // given
      const wrapper = mountPlace({
        placeholder: 'same',
        options: { placeholder: 'from options' },
      });
      await flushPromises();

      // when
      await wrapper.setProps({ placeholder: 'same' });
      await flushPromises();

      // then
      expect(sets()).toEqual([]);
      expect(element().placeholder).toBe('from options');
      wrapper.unmount();
    });

    it('should set the options that are not props as properties of the element', async () => {
      // given
      const wrapper = mountPlace({ options: { somethingNew: 1 } });

      // when
      await flushPromises();

      // then
      expect((element() as Record<string, unknown>).somethingNew).toBe(1);
      wrapper.unmount();
    });
  });

  describe('unmounting during the setup', () => {
    it('should settle the promise like the other components do, with an element that is not in the DOM', async () => {
      // given
      let resolveLibrary: (value: unknown) => void = () => undefined;
      const library = new Promise<unknown>((resolve) => {
        resolveLibrary = resolve;
      });
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (() => library) as never,
      );
      const wrapper = mount(PlaceAutocomplete, {
        props: { placeAutocompleteKey: 'place-early', placeholder: 'Search' },
        attachTo: document.body,
      });
      const promise = (
        wrapper.getCurrentComponent().exposed as {
          placeAutocompletePromise: Promise<unknown>;
        }
      ).placeAutocompletePromise;
      await flushPromises();

      // when
      wrapper.unmount();
      resolveLibrary({
        PlaceAutocompleteElement: PlaceAutocompleteMockElement,
      });
      await flushPromises();
      const outcome = await outcomeOf(promise);

      // then
      expect(outcome.status).toBe('resolved');
      expect(document.body.querySelector('gmp-place-autocomplete')).toBeNull();
      expect(element().isConnected).toBe(false);
      expect(consoleError).not.toHaveBeenCalled();
    });

    it('should leave the promise pending, like the other components, while the library is loading', async () => {
      // given
      vi.mocked(googleMock.maps.importLibrary).mockImplementation(
        (() => new Promise(() => undefined)) as never,
      );
      const wrapper = mountPlace();
      const promise = (
        wrapper.getCurrentComponent().exposed as {
          placeAutocompletePromise: Promise<unknown>;
        }
      ).placeAutocompletePromise;
      await flushPromises();

      // when
      wrapper.unmount();
      const settled = vi.fn();
      promise.then(settled, settled);
      await flushPromises();

      // then
      expect(settled).not.toHaveBeenCalled();
    });
  });

  describe('attributes', () => {
    const mountWithAttrs = (attrs: Record<string, unknown>) => {
      const state = reactive<Record<string, unknown>>({ ...attrs });
      const Parent = () =>
        h(PlaceAutocomplete, {
          placeAutocompleteKey: 'place-attrs',
          ...state,
        });

      return { state, wrapper: mount(Parent) };
    };

    it('should reach the element and stay reactive', async () => {
      // given
      const { state, wrapper } = mountWithAttrs({
        class: 'one two',
        style: { color: 'red', minWidth: '10px', '--gap': '2px' },
        id: 'search',
        'aria-label': 'Search a place',
        'data-test': 'a',
        'data-count': 3,
        hidden: true,
        'data-off': false,
        'aria-hidden': false,
      });
      await flushPromises();
      const el = element();

      // then
      expect(el.className).toBe('one two');
      expect(el.style.color).toBe('red');
      expect(el.style.minWidth).toBe('10px');
      expect(el.style.getPropertyValue('--gap')).toBe('2px');
      expect(el.getAttribute('id')).toBe('search');
      expect(el.getAttribute('aria-label')).toBe('Search a place');
      expect(el.getAttribute('data-test')).toBe('a');
      expect(el.getAttribute('data-count')).toBe('3');
      expect(el.getAttribute('hidden')).toBe('');
      // Vue renders false as "false" in data-* and aria-*, the manual copy dropped it
      expect(el.getAttribute('data-off')).toBe('false');
      expect(el.getAttribute('aria-hidden')).toBe('false');
      expect((wrapper.element as HTMLElement).hasAttribute('aria-label')).toBe(
        false,
      );

      // when
      state.class = ['three', { four: true, five: false }];
      state.style = 'background: blue;';
      state['aria-label'] = 'Another';
      delete state['data-test'];
      await nextTick();
      await flushPromises();

      // then
      expect(el.className).toBe('three four');
      expect(el.style.color).toBe('');
      expect(el.style.backgroundColor).toBe('blue');
      expect(el.getAttribute('aria-label')).toBe('Another');
      expect(el.hasAttribute('data-test')).toBe(false);
      wrapper.unmount();
    });

    it('should apply attributes that change while the element is created', async () => {
      // given
      const { state, wrapper } = mountWithAttrs({});

      // when
      state.id = 'early';
      await nextTick();
      await flushPromises();

      // then
      expect(element().getAttribute('id')).toBe('early');
      wrapper.unmount();
    });

    it('should honor the modifiers of the listeners of the parent', async () => {
      // given
      const once = vi.fn();
      const capture = vi.fn();
      const { wrapper } = mountWithAttrs({
        onInputOnce: once,
        onChangeCapture: capture,
      });
      await flushPromises();

      // when
      element().dispatchEvent(new Event('input'));
      element().dispatchEvent(new Event('input'));
      element().dispatchEvent(new Event('change'));
      element().dispatchEvent(new Event('change'));

      // then
      expect(once).toHaveBeenCalledOnce();
      expect(capture).toHaveBeenCalledTimes(2);
      wrapper.unmount();
    });

    it('should attach, replace and remove the listeners of the parent', async () => {
      // given
      const first = vi.fn();
      const second = vi.fn();
      const third = vi.fn();
      const { state, wrapper } = mountWithAttrs({ onInput: first });
      await flushPromises();

      // when
      element().dispatchEvent(new Event('input'));
      state.onInput = second;
      await nextTick();
      element().dispatchEvent(new Event('input'));
      state.onInput = [second, third];
      await nextTick();
      element().dispatchEvent(new Event('input'));
      delete state.onInput;
      await nextTick();
      element().dispatchEvent(new Event('input'));

      // then
      expect(first).toHaveBeenCalledOnce();
      expect(second).toHaveBeenCalledTimes(2);
      expect(third).toHaveBeenCalledOnce();
      wrapper.unmount();
    });
  });

  describe('unmount and KeepAlive', () => {
    it('should remove the element and destroy the promise', async () => {
      // given
      const wrapper = mount(PlaceAutocomplete, {
        props: { placeAutocompleteKey: 'place-unmount' },
        attachTo: document.body,
      });
      await flushPromises();
      const el = element();

      // then
      expect(el.isConnected).toBe(true);

      // when
      wrapper.unmount();

      // then
      expect(el.isConnected).toBe(false);
    });

    it('should release its key by itself after the unmount', async () => {
      // given
      const wrapper = mountPlace({ placeAutocompleteKey: 'place-release' });
      await flushPromises();
      const promise = usePlaceAutocompletePromise('place-release');

      // when
      wrapper.unmount();
      await flushPromises();

      // then
      expect(usePlaceAutocompletePromise('place-release')).not.toBe(promise);
    });

    it('should not call the listeners of the parent for the events of the removed element', async () => {
      // given
      const onSelect = vi.fn();
      const onError = vi.fn();
      const Parent = () =>
        h(PlaceAutocomplete, {
          placeAutocompleteKey: 'place-listeners',
          onSelect,
          onError,
        });
      const wrapper = mount(Parent);
      await flushPromises();
      const el = element();

      // when
      wrapper.unmount();
      el.dispatchEvent(new Event('gmp-error'));
      el.dispatchEvent(
        Object.assign(new Event('gmp-select'), {
          placePrediction: { toPlace: () => ({ id: 'late' }) },
        }),
      );

      // then
      expect(onError).not.toHaveBeenCalled();
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('should release its key even if the element was never created', async () => {
      // given
      vi.mocked(composables.useGoogleMapsApiPromiseLazy).mockReturnValue(
        new Promise(() => undefined),
      );
      const wrapper = mountPlace({ placeAutocompleteKey: 'place-never' });
      const promise = usePlaceAutocompletePromise('place-never');

      // when
      wrapper.unmount();
      await flushPromises();

      // then
      expect(usePlaceAutocompletePromise('place-never')).not.toBe(promise);
      expect(consoleError).not.toHaveBeenCalled();
    });

    it('should keep the same element and the listeners with KeepAlive', async () => {
      // given
      const show = ref(true);
      const Inner = PlaceAutocomplete as Component;
      const Parent = () =>
        h(KeepAlive, null, {
          default: () =>
            show.value
              ? h(Inner, { placeAutocompleteKey: 'place-keep-alive' })
              : null,
        });
      const wrapper = mount(Parent);
      await flushPromises();
      const created = element();
      const constructions = vi.mocked(googleMock.maps.importLibrary).mock.calls
        .length;

      // when
      show.value = false;
      await nextTick();
      show.value = true;
      await nextTick();
      await flushPromises();

      // then
      expect(element()).toBe(created);
      expect(
        created.isConnected ||
          (wrapper.element as HTMLElement).contains(created),
      ).toBe(true);
      expect(vi.mocked(googleMock.maps.importLibrary).mock.calls.length).toBe(
        constructions,
      );
      wrapper.unmount();
    });
  });

  describe('setup failure', () => {
    describeSetupFailure({
      component: PlaceAutocomplete,
      exposedPromise: 'placeAutocompletePromise',
      keyProp: 'placeAutocompleteKey',
      source: 'loader',
      watchedProps: {
        placeholder: 'x',
        locationBias: { center: { lat: 1, lng: 2 }, radius: 100 },
        locationRestriction: { north: 2, south: 1, east: 4, west: 3 },
        disabled: true,
      },
    });
  });
});
