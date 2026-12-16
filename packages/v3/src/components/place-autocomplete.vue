<template>
  <div class="gmv-place-autocomplete">
    <!-- Vue renders the element of Google, so the attributes and the listeners of the parent are Vue's -->
    <component
      :is="PLACE_AUTOCOMPLETE_TAG"
      v-if="isReady"
      ref="gmvPlaceAutocompleteRef"
      v-bind="$attrs"
      @gmp-select="onSelect"
      @gmp-error="onError"
    />
  </div>
</template>

<script lang="ts" setup>
import {
  useComponentPromiseFactory,
  useGoogleMapsApiPromiseLazy,
} from '@/composables';
import {
  getGoogleMapsApiPromiseOrReject,
  rejectComponentPromise,
  toError,
} from '@/composables/component-failure';
import {
  PLACE_AUTOCOMPLETE_OPTION_KEYS,
  snapshotOf,
  unwrapValue,
} from '@/composables/place-autocomplete';
import { $placeAutocompletePromise } from '@/keys';
import equal from 'fast-deep-equal';
import {
  nextTick,
  onMounted,
  onUnmounted,
  provide,
  markRaw,
  ref,
  useTemplateRef,
  watch,
} from 'vue';

/**
 * Place autocomplete component
 * @displayName GmvPlaceAutocomplete
 * @see [official guide](https://developers.google.com/maps/documentation/javascript/place-autocomplete-new)
 * @see [official reference](https://developers.google.com/maps/documentation/javascript/reference/places-widget#PlaceAutocompleteElement)
 * @see [source code](https://diegoazh.github.io/gmap-vue/docs/vue-3-version/api/components/place-autocomplete)
 */

/*******************************************************************************
 * DEFINE COMPONENT PROPS
 ******************************************************************************/
const props = withDefaults(
  defineProps<{
    /**
     * A soft boundary to bias the search, for example `{ center, radius }`.
     * It is ignored while `locationRestriction` is set.
     */
    locationBias?: google.maps.places.LocationBias;
    /**
     * A rectangle that limits the search. It wins over `locationBias`.
     */
    locationRestriction?: google.maps.places.LocationRestriction;
    includedRegionCodes?: string[];
    includedPrimaryTypes?: string[];
    requestedLanguage?: string;
    requestedRegion?: string;
    origin?:
      | google.maps.LatLng
      | google.maps.LatLngLiteral
      | google.maps.LatLngAltitude
      | google.maps.LatLngAltitudeLiteral;
    unitSystem?: google.maps.UnitSystem;
    placeholder?: string;
    name?: string;
    description?: string;
    maxlength?: number;
    disabled?: boolean;
    readonly?: boolean;
    noClearButton?: boolean;
    noInputIcon?: boolean;
    futureOpeningBusinessesIncluded?: boolean;
    pureServiceAreaBusinessesIncluded?: boolean;
    /**
     * The Place fields to fetch before `select` is emitted. Without it, no
     * request is made.
     */
    fields?: string[];
    /**
     * the unique key of the promise that `usePlaceAutocompletePromise` returns
     */
    placeAutocompleteKey?: string;
    options?: Record<string, unknown>;
  }>(),
  {
    locationBias: undefined,
    locationRestriction: undefined,
    includedRegionCodes: undefined,
    includedPrimaryTypes: undefined,
    requestedLanguage: undefined,
    requestedRegion: undefined,
    origin: undefined,
    unitSystem: undefined,
    placeholder: undefined,
    name: undefined,
    description: undefined,
    maxlength: undefined,
    // an unset boolean must not become `false`, it would override Google's default
    disabled: undefined,
    readonly: undefined,
    noClearButton: undefined,
    noInputIcon: undefined,
    futureOpeningBusinessesIncluded: undefined,
    pureServiceAreaBusinessesIncluded: undefined,
    fields: undefined,
    placeAutocompleteKey: undefined,
    options: undefined,
  },
);

/*******************************************************************************
 * TEMPLATE REF, ATTRIBUTES, EMITTERS AND SLOTS
 ******************************************************************************/
/** The tag that Google defines for `PlaceAutocompleteElement` */
const PLACE_AUTOCOMPLETE_TAG = 'gmp-place-autocomplete';
const gmvPlaceAutocomplete = useTemplateRef<HTMLElement | null>(
  'gmvPlaceAutocompleteRef',
);
/** The element is rendered once the places library is loaded and its tag defined */
const isReady = ref(false);
const emits = defineEmits<{
  /**
   * The user selected a place. It has the `fields` that were requested.
   */
  select: [value: google.maps.places.Place];
  /**
   * `gmp-error` of the element, or the error of `fetchFields`
   */
  error: [value: Event | Error];
}>();

/*******************************************************************************
 * INJECT
 ******************************************************************************/

/*******************************************************************************
 * PLACE AUTOCOMPLETE
 ******************************************************************************/
// Google creates the input, so the attributes go to its element
// eslint-disable-next-line vue/component-definition-name-casing
defineOptions({ inheritAttrs: false, name: 'place-autocomplete' });

/*******************************************************************************
 * PROVIDE
 ******************************************************************************/
const { promiseDeferred: placeAutocompletePromiseDeferred, promise } =
  useComponentPromiseFactory(
    props.placeAutocompleteKey ?? $placeAutocompletePromise,
  );
provide(props.placeAutocompleteKey ?? $placeAutocompletePromise, promise);

/*******************************************************************************
 * COMPUTED
 ******************************************************************************/

/*******************************************************************************
 * METHODS
 ******************************************************************************/
let isUnmounted = false;
let warnedAboutBothAreas = false;
/** The snapshot of every option that the element has now. */
const appliedOptions: Record<string, unknown> = {};
/** The options that came in `options` at creation, and what their props were. */
let optionsAtCreation: Record<string, unknown> = {};
const propsAtCreation: Record<string, unknown> = {};
/** The props that changed since creation: they replace what `options` gave. */
const overriddenKeys = new Set<string>();
/** Only the latest selection may be emitted. */
let selectionId = 0;

/**
 * Google accepts a bias or a restriction, not both, so the restriction wins
 * and the bias is not sent. It warns once while both are set.
 */
function resolveAreas(values: Record<string, unknown>): void {
  if (values.locationBias != null && values.locationRestriction != null) {
    values.locationBias = undefined;

    if (!warnedAboutBothAreas) {
      warnedAboutBothAreas = true;
      console.warn(
        '[GmapVue] GmvPlaceAutocomplete: "locationBias" and "locationRestriction" are both set. Google accepts only one of them, so "locationBias" is not sent until "locationRestriction" is removed.',
      );
    }
  } else {
    warnedAboutBothAreas = false;
  }
}

/**
 * The value that every option must have now. A prop wins over `options`
 * once it changed; until then what `options` gave is kept.
 */
function effectiveOptions(): Record<string, unknown> {
  const values: Record<string, unknown> = {};

  for (const key of PLACE_AUTOCOMPLETE_OPTION_KEYS) {
    if (
      key in optionsAtCreation &&
      !overriddenKeys.has(key) &&
      equal(snapshotOf(props[key]), propsAtCreation[key])
    ) {
      values[key] = optionsAtCreation[key];
    } else {
      overriddenKeys.add(key);
      values[key] = props[key];
    }
  }

  resolveAreas(values);

  return values;
}

/**
 * Sets the options of the first time. `options` goes last, so it wins over
 * the props with the same name, as in the other components. A value that
 * Google rejects throws, and the setup fails.
 */
function applyCreationOptions(
  element: google.maps.places.PlaceAutocompleteElement,
): void {
  optionsAtCreation = {};

  for (const [key, value] of Object.entries(props.options ?? {})) {
    if (value != null) {
      optionsAtCreation[key] = value;
    }
  }

  const values: Record<string, unknown> = {};

  for (const key of PLACE_AUTOCOMPLETE_OPTION_KEYS) {
    propsAtCreation[key] = snapshotOf(props[key]);
    values[key] =
      key in optionsAtCreation ? optionsAtCreation[key] : props[key];
  }

  const extras = Object.keys(optionsAtCreation).filter(
    (key) =>
      !(PLACE_AUTOCOMPLETE_OPTION_KEYS as readonly string[]).includes(key),
  );

  for (const key of extras) {
    values[key] = optionsAtCreation[key];
  }

  resolveAreas(values);

  for (const [key, value] of Object.entries(values)) {
    appliedOptions[key] = snapshotOf(value);

    if (value != null) {
      (element as unknown as Record<string, unknown>)[key] = unwrapValue(value);
    }
  }
}

/**
 * Sets on the element the options that changed. The ones that are cleared go
 * first, so the element never has a bias and a restriction at the same time.
 * Google throws when it does not accept a value: it is reported and the
 * component keeps working.
 */
async function syncOptions(): Promise<void> {
  const element = await promise.catch(() => null);

  if (!element || isUnmounted) {
    // when the setup failed it was already reported when the promise rejected
    return;
  }

  const values = effectiveOptions();
  const changed = PLACE_AUTOCOMPLETE_OPTION_KEYS.filter(
    (key) => !equal(snapshotOf(values[key]), appliedOptions[key]),
  );
  const cleared = changed.filter((key) => values[key] == null);
  const withValue = changed.filter((key) => values[key] != null);

  for (const key of [...cleared, ...withValue]) {
    appliedOptions[key] = snapshotOf(values[key]);

    try {
      (element as unknown as Record<string, unknown>)[key] =
        values[key] == null ? null : unwrapValue(values[key]);
    } catch (error: unknown) {
      console.error(
        `[GmapVue] GmvPlaceAutocomplete: Google Maps rejected the "${key}" value`,
        error,
      );
    }
  }
}

/*******************************************************************************
 * EVENTS
 ******************************************************************************/
function isStaleSelection(id: number): boolean {
  return isUnmounted || id !== selectionId;
}

/**
 * `gmp-select`: the place of the prediction, with the data of `fields` when
 * there are any. A selection that is not the latest is never emitted. The
 * place is emitted with `markRaw`: Vue must not wrap it in a proxy, because
 * the getters of Google's `Place` (`displayName`) read private fields and give
 * the wrong value when `this` is a proxy, as happens with a normal `ref()`.
 */
function onSelect(event: Event): void {
  const id = ++selectionId;

  try {
    const { placePrediction } = event as Event & {
      placePrediction: google.maps.places.PlacePrediction;
    };
    const place = placePrediction.toPlace();
    const fields = props.fields;

    if (!fields?.length) {
      emits('select', markRaw(place));
      return;
    }

    place.fetchFields({ fields }).then(
      (result) => {
        if (!isStaleSelection(id)) {
          emits('select', markRaw(result.place));
        }
      },
      (reason: unknown) => {
        if (!isStaleSelection(id)) {
          emits('error', toError(reason));
        }
      },
    );
  } catch (error: unknown) {
    emits('error', toError(error));
  }
}

function onError(event: Event): void {
  emits('error', event);
}

/*******************************************************************************
 * WATCHERS
 ******************************************************************************/
/**
 * Every option is applied here and not by
 * `bindPropsWithGoogleMapsSettersAndGettersOnSetup`, because `null` and
 * `undefined` must clear the option, a mutated reactive object is a change,
 * and an equal object is not.
 */
watch(
  () => PLACE_AUTOCOMPLETE_OPTION_KEYS.map((key) => snapshotOf(props[key])),
  () => {
    void syncOptions();
  },
);

/*******************************************************************************
 * HOOKS
 ******************************************************************************/
onMounted(() => {
  getGoogleMapsApiPromiseOrReject(
    placeAutocompletePromiseDeferred,
    useGoogleMapsApiPromiseLazy,
    promise,
  )
    ?.then(async () => {
      const { PlaceAutocompleteElement } =
        await google.maps.importLibrary('places');

      if (typeof PlaceAutocompleteElement !== 'function') {
        throw new Error(
          "google.maps.places.PlaceAutocompleteElement is undefined. Is the Maps JavaScript API version too old, or is 'places' missing from the libraries?",
        );
      }

      if (!isUnmounted) {
        // the library is loaded, so the tag is defined and Vue can render it
        isReady.value = true;
        await nextTick();
      }

      // Like the other components, an unmounted one still settles its promise
      const rendered = gmvPlaceAutocomplete.value;

      if (rendered && !(rendered instanceof PlaceAutocompleteElement)) {
        throw new Error(
          `<${PLACE_AUTOCOMPLETE_TAG}> was rendered but it is not a google.maps.places.PlaceAutocompleteElement`,
        );
      }

      const element = rendered ?? new PlaceAutocompleteElement();

      try {
        applyCreationOptions(element);
      } catch (error: unknown) {
        // no element is left behind when Google rejects a value
        isReady.value = false;
        throw error;
      }

      if (!placeAutocompletePromiseDeferred.resolve) {
        throw new Error(
          'placeAutocompletePromiseDeferred.resolve is undefined',
        );
      }

      placeAutocompletePromiseDeferred.resolve(element);
    })
    .catch((error: unknown) => {
      rejectComponentPromise(placeAutocompletePromiseDeferred, error, promise);
    });
});

onUnmounted(() => {
  isUnmounted = true;
  selectionId++;
});

/*******************************************************************************
 * RENDERS
 ******************************************************************************/

/*******************************************************************************
 * EXPOSE
 ******************************************************************************/
defineExpose({
  placeAutocompletePromise: promise,
});
</script>
