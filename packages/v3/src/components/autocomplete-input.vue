<template>
  <div>
    <!--
				@slot Used to set your custom component for the input, eg: v-text-field.
        It has two binding properties:
        - `attrs`, it's type is `object`, it's all attributes passed to the component ([vm.$attrs](https://vuejs.org/v2/api/?#vm-attrs))<br>
			-->
    <slot :attrs="$attrs">
      <input ref="gmvAutoCompleteInputRef" v-bind="$attrs" />
    </slot>
  </div>
</template>

<script lang="ts" setup>
import {
  bindGoogleMapsEventsToVueEventsOnSetup,
  bindPropsWithGoogleMapsSettersAndGettersOnSetup,
  downArrowSimulator,
  getComponentEventsConfig,
  getComponentPropsConfig,
  getPropsValuesWithoutOptionsProp,
  useComponentPromiseFactory,
  useDestroyPromisesOnUnmounted,
  useGoogleMapsApiPromiseLazy,
  usePluginOptions,
} from '@/composables';
import {
  getGoogleMapsApiPromiseOrReject,
  rejectComponentPromise,
} from '@/composables/component-failure';
import {
  getNearbyBounds,
  invalidNearbyMessage,
  nearbyKey,
  readNearby,
} from '@/composables/autocomplete-nearby';
import type {
  IAutoCompleteInputVueComponentProps,
  IAutocompleteNearby,
} from '@/interfaces';
import { $autocompletePromise } from '@/keys';
import equal from 'fast-deep-equal';
import { onMounted, onUnmounted, provide, useTemplateRef, watch } from 'vue';

/**
 * Autocomplete component
 * @displayName GmvAutocomplete
 * @see [official guide](https://developers.google.com/maps/documentation/javascript/place-autocomplete)
 * @see [official reference](https://developers.google.com/maps/documentation/javascript/reference/places-widget#Autocomplete)
 * @see [source code](https://diegoazh.github.io/gmap-vue/docs/vue-3-version/api/components/autocomplete)
 */

/*******************************************************************************
 * DEFINE COMPONENT PROPS
 ******************************************************************************/
const props = withDefaults(
  defineProps<{
    bounds?: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral;
    componentRestrictions?: google.maps.places.ComponentRestrictions;
    fields?: string[];
    /**
     * Limits or biases the suggestions to the square that contains the circle
     * with this `center` and `radius` (in metres). It has priority over `bounds`.
     * Use `strictBounds` to show only the places inside the area.
     */
    nearby?: IAutocompleteNearby;
    strictBounds?: boolean;
    types?: string[];
    /**
     * Select the first result in the list when press enter keyboard
     * @values true, false
     */
    selectFirstOnEnter?: boolean;
    /**
     * the unique ref set to the component passed in the slot input
     */
    slotRef?: HTMLInputElement;
    /**
     * To avoid paying for data that you don't need,
     * be sure to use Autocomplete.setFields() to specify
     * only the place data that you will use.
     *
     * @see [Place information](https://developers.google.com/maps/documentation/javascript/places-autocomplete#get-place-information)
     * @see [setFields](https://developers.google.com/maps/documentation/javascript/reference/places-widget#Autocomplete.setFields)
     * @see [PlaceResult](https://developers.google.com/maps/documentation/javascript/reference/places-service#PlaceResult)
     */
    setFieldsTo?: string[];
    autocompleteKey?: string;
    options?: Record<string, unknown>;
  }>(),
  {
    selectFirstOnEnter: true,
    bounds: undefined,
    nearby: undefined,
    componentRestrictions: undefined,
    fields: undefined,
    strictBounds: undefined,
    types: undefined,
    slotRef: undefined,
    setFieldsTo: undefined,
    autocompleteKey: undefined,
    options: undefined,
  },
);

/*******************************************************************************
 * TEMPLATE REF, ATTRIBUTES, EMITTERS AND SLOTS
 ******************************************************************************/
const gmvAutoCompleteInput = useTemplateRef<HTMLInputElement | null>(
  'gmvAutoCompleteInputRef',
);
const emits = defineEmits<{
  place_changed: [value: google.maps.places.PlaceResult];
}>();

/*******************************************************************************
 * INJECT
 ******************************************************************************/

/*******************************************************************************
 * AUTOCOMPLETE
 ******************************************************************************/
// eslint-disable-next-line vue/component-definition-name-casing
defineOptions({ inheritAttrs: false, name: 'autocomplete-input' });
const excludedEvents = usePluginOptions()?.excludeEventsOnAllComponents?.();

/*******************************************************************************
 * PROVIDE
 ******************************************************************************/
const { promiseDeferred: autocompletePromiseDeferred, promise } =
  useComponentPromiseFactory(props.autocompleteKey ?? $autocompletePromise);
provide(props.autocompleteKey ?? $autocompletePromise, promise);

/*******************************************************************************
 * COMPUTED
 ******************************************************************************/

/*******************************************************************************
 * METHODS
 ******************************************************************************/
type TAppliedBounds =
  | { kind: 'nearby'; key: string }
  | { kind: 'bounds'; value: unknown }
  | undefined;

/** What the widget has now, to not repeat a call with equal values. */
let appliedBounds: TAppliedBounds;
/** The `strictBounds` value that the widget has now. */
let appliedStrictBounds = false;
let warnedInvalidNearby = false;
let isUnmounted = false;
/** Only the last request may touch the widget when they overlap. */
let boundsRequestId = 0;

/** A request is stale when the component is gone or a newer one started. */
function isStale(requestId: number): boolean {
  return isUnmounted || requestId !== boundsRequestId;
}

/**
 * Reads `nearby` and warns once, until it changes, when it is invalid.
 */
function readNearbyOrWarn() {
  const reading = readNearby(props.nearby);

  if (reading.status === 'invalid') {
    if (!warnedInvalidNearby) {
      warnedInvalidNearby = true;
      console.warn(invalidNearbyMessage(reading.reason));
    }
  } else {
    warnedInvalidNearby = false;
  }

  return reading;
}

function reportNearbyFailure(error: unknown): void {
  console.error(
    '[GmapVue] GmvAutocomplete: the "nearby" area could not be calculated',
    error,
  );
}

/**
 * Applies to a created widget the limit that comes from `nearby` or `bounds`.
 * `nearby` has priority. When it is removed or invalid the widget goes back to
 * the `bounds` prop, or to no limit when there is none. It reads the current
 * props after every await, so only the latest values can win.
 */
async function syncBounds(): Promise<void> {
  const requestId = ++boundsRequestId;
  const autocomplete = await promise.catch(() => null);

  if (!autocomplete || isStale(requestId)) {
    // when the setup failed it was already reported when the promise rejected
    return;
  }

  const reading = readNearbyOrWarn();

  if (reading.status === 'valid') {
    const key = nearbyKey(reading);

    if (appliedBounds?.kind === 'nearby' && appliedBounds.key === key) {
      return;
    }

    try {
      const bounds = await getNearbyBounds(reading);

      if (isStale(requestId)) {
        return;
      }

      autocomplete.setBounds(bounds);
      appliedBounds = { kind: 'nearby', key };
    } catch (error: unknown) {
      // a request that is no longer current has nothing to report
      if (!isStale(requestId)) {
        reportNearbyFailure(error);
      }
    }

    return;
  }

  if (props.bounds != null) {
    if (
      appliedBounds?.kind === 'bounds' &&
      equal(appliedBounds.value, props.bounds)
    ) {
      return;
    }

    autocomplete.setBounds(props.bounds);
    appliedBounds = { kind: 'bounds', value: props.bounds };
  } else if (appliedBounds?.kind === 'nearby') {
    // setBounds(undefined) removes the bounds of the widget
    autocomplete.setBounds(undefined);
    appliedBounds = undefined;
  }
}

/*******************************************************************************
 * WATCHERS
 ******************************************************************************/
watch(
  () => props.componentRestrictions,
  async (newValue, oldValue) => {
    const autocomplete = await promise.catch(() => null);

    if (autocomplete === null) {
      // the setup failed and was already reported when the promise rejected
      return;
    }

    if (!autocomplete) {
      console.error('the autocomplete instance is not defined');
      return;
    }

    if (newValue && newValue !== oldValue) {
      autocomplete.setComponentRestrictions(newValue);
    }
  },
);

/**
 * `bounds` and `nearby` are not bound by `bindPropsWithGoogleMapsSettersAndGettersOnSetup`
 * because `nearby` must win over `bounds` and a null value must clear the limit.
 * `nearby` is read inside the getter, so a mutated reactive object is tracked,
 * and `syncBounds` ignores a new object that has the same values.
 */
watch(
  () => [readNearby(props.nearby), props.bounds] as const,
  () => {
    void syncBounds();
  },
);

/**
 * Google has no `setStrictBounds`, so the value is only used at creation
 * unless it is changed through `setOptions`, which only changes the given keys.
 */
watch(
  () => props.strictBounds,
  async () => {
    const autocomplete = await promise.catch(() => null);

    if (!autocomplete || isUnmounted) {
      return;
    }

    const strictBounds = !!props.strictBounds;

    if (strictBounds !== appliedStrictBounds) {
      autocomplete.setOptions({ strictBounds });
      appliedStrictBounds = strictBounds;
    }
  },
);

/*******************************************************************************
 * HOOKS
 ******************************************************************************/
onMounted(() => {
  getGoogleMapsApiPromiseOrReject(
    autocompletePromiseDeferred,
    useGoogleMapsApiPromiseLazy,
    promise,
  )
    ?.then(async () => {
      const scopedInput = props.slotRef ?? gmvAutoCompleteInput.value;

      if (!scopedInput) {
        throw new Error(
          `we can find the template ref: 'gmvAutoCompleteInput' or we can't use the slotRef prop`,
        );
      }

      if (props.selectFirstOnEnter) {
        downArrowSimulator(scopedInput);
      }

      const { Autocomplete } = await google.maps.importLibrary('places');

      if (typeof Autocomplete !== 'function') {
        throw new Error(
          "google.maps.places.Autocomplete is undefined. Did you add 'places' to libraries when loading Google Maps?",
        );
      }

      const propsValues: Record<string, unknown> = {
        ...getPropsValuesWithoutOptionsProp(props),
      };
      // `nearby` is not an option of Google, it becomes the `bounds` option
      delete propsValues.nearby;

      const reading = readNearbyOrWarn();
      let nearbyBounds: google.maps.LatLngBounds | undefined;

      if (reading.status === 'valid') {
        try {
          nearbyBounds = await getNearbyBounds(reading);
          propsValues.bounds = nearbyBounds;
        } catch (error: unknown) {
          reportNearbyFailure(error);
        }
      }

      // `options` keeps its precedence at creation, so `options.bounds` wins
      // over `nearby` and `bounds` until one of them changes.
      const autocompleteOptions: IAutoCompleteInputVueComponentProps &
        Record<string, unknown> = {
        ...propsValues,
        ...props.options,
      };

      const autocomplete = new Autocomplete(scopedInput, autocompleteOptions);

      if (reading.status === 'valid' && nearbyBounds) {
        appliedBounds = { kind: 'nearby', key: nearbyKey(reading) };
      } else if (props.bounds != null) {
        autocomplete.setBounds(props.bounds);
        appliedBounds = { kind: 'bounds', value: props.bounds };
      }

      appliedStrictBounds = !!autocompleteOptions.strictBounds;

      const autocompletePropsConfig =
        getComponentPropsConfig('GmvAutocomplete');
      const autocompleteEventsConfig = getComponentEventsConfig(
        'GmvAutocomplete',
        'auto',
      );

      bindPropsWithGoogleMapsSettersAndGettersOnSetup(
        autocompletePropsConfig,
        autocomplete,
        emits as (ev: string, value: unknown) => void,
        props,
      );

      bindGoogleMapsEventsToVueEventsOnSetup(
        autocompleteEventsConfig,
        autocomplete,
        emits as (ev: string, value: unknown) => void,
        excludedEvents,
      );

      if (props.setFieldsTo) {
        autocomplete.setFields(props.setFieldsTo);
      }

      /**
       * Not using `bindEvents` because we also want
       * to return the result of `getPlace()`
       */
      autocomplete.addListener('place_changed', () => {
        /**
         * Place change event
         * @event place_changed
         * @property {object} place `this.$autocomplete.getPlace()`
         * @see [Get place information](https://developers.google.com/maps/documentation/javascript/places-autocomplete#get-place-information)
         */
        emits('place_changed', autocomplete.getPlace());
      });

      if (!autocompletePromiseDeferred.resolve) {
        throw new Error('autocompletePromiseDeferred.resolve is undefined');
      }

      autocompletePromiseDeferred.resolve(autocomplete);
    })
    .catch((error: unknown) => {
      rejectComponentPromise(autocompletePromiseDeferred, error, promise);
    });
});

onUnmounted(() => {
  isUnmounted = true;
  useDestroyPromisesOnUnmounted(props.autocompleteKey ?? $autocompletePromise);
});

/*******************************************************************************
 * RENDERS
 ******************************************************************************/

/*******************************************************************************
 * EXPOSE
 ******************************************************************************/
defineExpose({
  autocompletePromise: promise,
});
</script>
