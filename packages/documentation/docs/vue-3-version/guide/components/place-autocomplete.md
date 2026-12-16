---
id: place-autocomplete
sidebar_position: 2
sidebar_label: Place Autocomplete
---

# Place Autocomplete

`GmvPlaceAutocomplete` wraps `google.maps.places.PlaceAutocompleteElement`, the Places Autocomplete widget that Google recommends for new code. Google creates the input, the suggestions list and the clear button. The component creates the element, keeps its options in sync with your props, and emits the selected `google.maps.places.Place` through `select`.

The component is exported as `PlaceAutocomplete` from `@gmap-vue/v3/components` and registered by the plugin as `GmvPlaceAutocomplete`.

:::warning Places API (New) and billing
- `GmvPlaceAutocomplete` uses **Places API (New)**. Enable it in your Google Cloud project and allow it for your API key, separately from the Places API that `GmvAutocomplete` uses. Without it every search is denied with a `403` (`ACCESS_DENIED`) and the component emits `error`.
- Requests are billed. Ask only for the Place fields that you need, because `fields` decides what `fetchFields` requests. Typing sends a request for each letter that Google's element sends, so do not wrap the component in code that types for the user.
- For a project with a billing address in the European Economic Area (EEA), Google's guide offers this widget for use with a Google map only outside the EEA. Read [Google's page for the EEA](https://developers.google.com/maps/comms/eea/places) before you use it.
:::

## Enable the Places library

The component calls `google.maps.importLibrary("places")`. The plugin defaults `load.libraries` to `"places"`; keep it in your loader configuration if you override that option.

## Basic usage

Use `@select` to receive the `google.maps.places.Place` that the user picked. Pass `fields` to get the data you need in that place.

```vue title="PlaceAutocompleteExample.vue" showLineNumbers
<script setup lang="ts">
import { ref } from "vue";

const picked = ref<google.maps.places.Place>();
</script>

<template>
  <GmvPlaceAutocomplete
    placeholder="Search"
    :fields="['displayName', 'location']"
    @select="(place) => (picked = place)"
  />
  <p v-if="picked">
    {{ picked.displayName }} {{ picked.location?.toJSON() }}
  </p>
</template>
```

- With `fields`, the component calls `place.fetchFields({ fields })` and emits `select` when the data arrives. If the user selects again before that, only the latest selection is emitted.
- Without `fields`, no request is made and `select` emits the place that Google gives, which only has its `id`. Call `place.fetchFields()` yourself when you need more.
- The place is emitted marked with Vue's `markRaw`, so you can keep it in a `ref()` or `reactive()`: Vue replaces it when you assign a new place, but it does not track changes inside the `Place` object.
- Google sends one request for every letter typed, and one more for the details when `fields` is set.
- If `fetchFields` rejects, `select` is not emitted and `error` is emitted with the error.

:::tip
`fields` use the field names of the new `Place` class, such as `displayName`, `formattedAddress`, `location` or `addressComponents`. They are not the names of `PlaceResult` that `GmvAutocomplete` used. See the [Place class](https://developers.google.com/maps/documentation/javascript/reference/place#Place) for the list.
:::

## Bias the search to an area

`locationBias` is a soft boundary: suggestions near the area rank higher, but others can still appear. It takes a circle, `{ center, radius }`, with the radius in metres, and the center can be a `google.maps.LatLng` or a literal. It also accepts the other values of Google's `LocationBias`, such as bounds.

```vue title="PlaceAutocompleteBias.vue" showLineNumbers
<script setup lang="ts">
import { computed, ref } from "vue";

const center = { lat: 40.4168, lng: -3.7038 };
const radius = ref(5000);
const locationBias = computed(() => ({ center, radius: radius.value }));
</script>

<template>
  <label>
    Radius
    <select v-model.number="radius">
      <option :value="5000">5 km</option>
      <option :value="20000">20 km</option>
      <option :value="50000">50 km</option>
    </select>
  </label>

  <GmvPlaceAutocomplete placeholder="Search near Madrid" :location-bias="locationBias" />
</template>
```

:::warning Radius limit
Google documents a maximum radius of 50000 metres (50 km) for a circle. The setter does not check it, so a larger radius is not rejected, but you should not rely on it.
:::

`locationBias` has no `nearby` prop and no conversion: it takes the same `{ center, radius }` object that `nearby` takes in `GmvAutocomplete`, and Google applies the circle itself.

Do not update `center` from high-frequency map events such as `center_changed` or `bounds_changed`. Use the `idle` event or an action of the user, such as a button that says "Search in this area".

## Limit the search to a rectangle

`locationRestriction` shows only the places inside a rectangle. Google accepts only rectangles for it: a `LatLngBounds` or a `LatLngBoundsLiteral`.

```vue showLineNumbers
<template>
  <GmvPlaceAutocomplete
    placeholder="Search in this area"
    :location-restriction="{ north: 41, south: 40, east: -3, west: -4 }"
  />
</template>
```

Google says to use `locationBias` or `locationRestriction`, not both. If both are set, the restriction wins, the bias is not sent, and the component writes one `console.warn` that says so. The bias is sent again when you remove the restriction. This also applies when one or both of them come from `options`: the restriction in effect wins, and a later change of a prop replaces the value that came from `options`.

## Filter by region and type

```vue showLineNumbers
<template>
  <GmvPlaceAutocomplete
    :included-region-codes="['es', 'ar']"
    :included-primary-types="['restaurant', 'cafe']"
    requested-language="es"
    requested-region="es"
  />
</template>
```

- `includedRegionCodes` accepts up to 15 CLDR two-character region codes.
- `includedPrimaryTypes` accepts up to 5 [place types](https://developers.google.com/maps/documentation/javascript/place-types). This is not the list that `types` used in `GmvAutocomplete`.
- `requestedLanguage` and `requestedRegion` change the language and the format of the results, they do not restrict them.

## Props

All of these props use the names of Google's `PlaceAutocompleteElement`: `locationBias`, `locationRestriction`, `includedRegionCodes`, `includedPrimaryTypes`, `requestedLanguage`, `requestedRegion`, `origin`, `unitSystem`, `placeholder`, `name`, `description`, `maxlength`, `disabled`, `readonly`, `noClearButton`, `noInputIcon`, `futureOpeningBusinessesIncluded` and `pureServiceAreaBusinessesIncluded`. See the [API page](/docs/vue-3-version/api/components/place-autocomplete) for the types.

- **Every one of them is reactive.** Changing a prop sets the property of the element, without creating it again.
- `undefined` or `null` clears the option. A prop that you do not set does not override Google's default, also for booleans.
- A new object or array with equal values does not set the property again, and the mutation of a reactive object counts as a change.
- `options` is the usual fallback for what the props do not cover. It is merged last when the element is created, so `options` wins over a prop with the same name at creation. A later change of the prop is applied.
- When Google rejects a value after the element was created (for example, an invalid radius), the component logs it with `console.error` and keeps working. When Google rejects the options at creation, the promise rejects like in the other components.

## Attributes and styling

Google creates the input inside a closed shadow root, so attributes go to the element itself. The component renders the `gmp-place-autocomplete` element with Vue, so `class`, `style`, `id`, `aria-label`, `data-*` and listeners such as `@input` (also with modifiers such as `.once`) that you give to `GmvPlaceAutocomplete` behave as on any element, and they stay reactive. As in Vue, `false` in `data-*` and `aria-*` is rendered as `"false"`. Google does not set its own `class` or `style` on the element.

```vue showLineNumbers
<template>
  <GmvPlaceAutocomplete
    id="search"
    class="search-box"
    aria-label="Search for a place"
    data-test="search"
  />
</template>
```

Host `aria-label` reaches the input. `aria-labelledby` and `<label for="...">` do not cross the shadow root, so use `aria-label`.

The element takes part in forms: its `name` and `value` are in `FormData`.

## Read or clear the text

`GmvPlaceAutocomplete` has no `v-model` and no `value` prop. The text is a property of the element. Read it, or clear it, through the promise.

```vue title="PlaceAutocompleteText.vue" showLineNumbers
<script setup lang="ts">
import type { PlaceAutocomplete } from "@gmap-vue/v3/components";
import { ref } from "vue";

const search = ref<InstanceType<typeof PlaceAutocomplete> | null>(null);

async function readText() {
  const element = await search.value?.placeAutocompletePromise;
  console.log(element?.value);
}

async function clearText() {
  const element = await search.value?.placeAutocompletePromise;

  if (element) {
    element.value = "";
  }
}
</script>

<template>
  <GmvPlaceAutocomplete ref="search" />
  <button @click="readText">Read</button>
  <button @click="clearText">Clear</button>
</template>
```

For code outside the component, use `placeAutocompleteKey` with `usePlaceAutocompletePromise(key)`.

```vue showLineNumbers
<script setup lang="ts">
import { usePlaceAutocompletePromise } from "@gmap-vue/v3/composables";

const placeAutocompleteKey = "header-search";
const placeAutocompletePromise = usePlaceAutocompletePromise(placeAutocompleteKey);
</script>

<template>
  <GmvPlaceAutocomplete :place-autocomplete-key="placeAutocompleteKey" />
</template>
```

## Errors

`error` is emitted in two cases:

- Google's element fires `gmp-error`, for example when the key is denied. The payload is the `Event`, which has no details.
- `fetchFields` rejects. The payload is an `Error` (a reason that is not an `Error` is wrapped in one that keeps it as `cause`), and `select` is not emitted.

```vue showLineNumbers
<script setup lang="ts">
function handleError(error: Event | Error) {
  console.error("place search failed", error);
}
</script>

<template>
  <GmvPlaceAutocomplete :fields="['displayName']" @error="handleError" />
</template>
```

If the component cannot be set up, for example when the loader fails or the Maps JavaScript API version has no `PlaceAutocompleteElement`, the promise rejects like in the other components.

## Unmounting and KeepAlive

When the component is unmounted it removes its listeners and the element, and nothing is emitted afterwards, not even for a `fetchFields` that was still pending. Inside `<KeepAlive>` the element is kept, so it is not created again when the component comes back.

## Migrate from `GmvAutocomplete`

| `GmvAutocomplete` | `GmvPlaceAutocomplete` |
| --- | --- |
| `nearby` | `locationBias` takes the same `{ center, radius }` object. |
| `bounds` | `locationBias` with the rectangle. |
| `bounds` and `strictBounds` | `locationRestriction` with the rectangle. |
| `nearby` and `strictBounds` | Not available: `locationRestriction` accepts only rectangles. Calculate a rectangle yourself, or use `locationBias`. |
| `componentRestrictions` | `includedRegionCodes`, up to 15 region codes, such as `['es', 'ar']`. |
| `types` | `includedPrimaryTypes`, up to 5 place types. It is a different list from the old `types`. |
| `fields` and `setFieldsTo` | `fields`, with the field names of the new `Place` class, such as `displayName` and `location`. |
| `@place_changed` (a `PlaceResult`) | `@select` (a `Place`). |
| `slot` and `slotRef` | Not available: Google creates the input itself. Style the element and use `aria-label`. If you need your own input, stay on `GmvAutocomplete` for now. |
| `selectFirstOnEnter` | There is no such option. Enter alone did not select the first suggestion, so the user chooses a suggestion with the arrow keys and Enter, or with the mouse. |
| `autocompleteKey` and `useAutocompletePromise` | `placeAutocompleteKey` and `usePlaceAutocompletePromise`. The promise gives the element. |
| `options` | `options`, with the names of `PlaceAutocompleteElementOptions`. |

```vue title="Before" showLineNumbers
<GmvAutocomplete
  :nearby="{ center, radius: 5000 }"
  :component-restrictions="{ country: ['es', 'ar'] }"
  :set-fields-to="['name', 'geometry']"
  @place_changed="onPlaceChanged"
/>
```

```vue title="After" showLineNumbers
<GmvPlaceAutocomplete
  :location-bias="{ center, radius: 5000 }"
  :included-region-codes="['es', 'ar']"
  :fields="['displayName', 'location']"
  @select="onSelect"
/>
```

## Gotchas

- Typing in the element sends a request per letter. In automated tests, insert the whole text at once and do not type character by character.
- The shadow root of the element is closed. You cannot query its input from your code or from Cypress selectors.
- The element copies what you give it. The component sets a property again when you change a prop, it never relies on a later mutation of the same object.
- `gmp-error` has no payload and does not bubble.
- Each `GmvPlaceAutocomplete` acts on its own element, with or without a key. `usePlaceAutocompletePromise()` without a key returns the first one that is mounted at that moment (the next one takes its place when it is unmounted), so use a unique `placeAutocompleteKey` for every simultaneously mounted component that you want to reach with the composable.

## Related pages

- [Generated component API](/docs/vue-3-version/api/components/place-autocomplete)
- [Composables API](/docs/vue-3-version/api/composables#useplaceautocompletepromise)
- [GmvAutocomplete guide](/docs/vue-3-version/guide/components/autocomplete)
- [Google Place Autocomplete guide](https://developers.google.com/maps/documentation/javascript/place-autocomplete-new)
