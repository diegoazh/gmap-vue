---
id: autocomplete
sidebar_position: 1
sidebar_label: Autocomplete
---

# Autocomplete

:::warning Deprecated in favour of `GmvPlaceAutocomplete`
Google recommends `PlaceAutocompleteElement` over the legacy Places Autocomplete widget that this component wraps. For new code, use [`GmvPlaceAutocomplete`](./place-autocomplete.md), which has a section to [migrate from `GmvAutocomplete`](./place-autocomplete.md#migrate-from-gmvautocomplete).

`GmvAutocomplete` keeps working and it does not change: there is no console warning, and Google has not announced a shutdown date for the legacy widget. If you need your own input (a `slot` or `slotRef`), stay on `GmvAutocomplete` for now, because the new element creates its own input.
:::

`GmvAutocomplete` wraps the Google Maps Places Autocomplete widget. It renders an input, creates a `google.maps.places.Autocomplete` instance, and emits the selected `PlaceResult` through `place_changed`.

The component is exported as `Autocomplete` from `@gmap-vue/v3/components` and registered by the plugin as `GmvAutocomplete`.

## Enable the Places library

`GmvAutocomplete` calls `google.maps.importLibrary("places")`. The plugin defaults `load.libraries` to `"places"`; keeping `places` in your loader config is still useful when you want to make the dependency explicit or preload the library.

```ts title="main.ts excerpt" showLineNumbers
createGmapVuePlugin({
  load: {
    key: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: "places",
  },
});
```

When preloading multiple libraries, use a comma-separated string:

```ts title="main.ts excerpt" showLineNumbers
libraries: "places,visualization";
```

## Basic usage

Use `@place_changed` to receive the `google.maps.places.PlaceResult` selected by the user.

```vue title="AutocompleteExample.vue" showLineNumbers
<script setup lang="ts">
function handlePlaceChanged(place: google.maps.places.PlaceResult) {
  console.log("selected place", place.name, place.geometry?.location?.toJSON());
}
</script>

<template>
  <GmvAutocomplete
    placeholder="Search for a place"
    :set-fields-to="['place_id', 'name', 'formatted_address', 'geometry']"
    @place_changed="handlePlaceChanged"
  />
</template>
```

:::tip
Request only the Place fields your screen needs. Broad field lists can increase Places data usage and billing. `set-fields-to` calls `autocomplete.setFields()` after the Google instance is created.
:::

## Restrict predictions

Pass the same option names used by the Google Maps Autocomplete widget.

```vue showLineNumbers
<template>
  <GmvAutocomplete
    placeholder="Search in Chile"
    :component-restrictions="{ country: 'cl' }"
    :types="['geocode']"
    :set-fields-to="['place_id', 'formatted_address', 'geometry']"
    @place_changed="handlePlaceChanged"
  />
</template>
```

Useful props include:

- `componentRestrictions`, restrict predictions to one or more countries.
- `types`, restrict prediction types.
- `nearby`, bias or restrict predictions to a circle described by a center and a radius in metres. See [Search near a place](#search-near-a-place).
- `bounds` and `strictBounds`, bias or restrict predictions by map bounds. `strictBounds` is reactive.
- `fields`, pass requested fields to the constructor.
- `setFieldsTo`, call `autocomplete.setFields()` after creation.

## Search near a place

Use `nearby` to favour the places around a point. It takes a `center` (a `google.maps.LatLng` or a `LatLngLiteral`) and a `radius` in metres.

```vue title="NearbyAutocomplete.vue" showLineNumbers
<script setup lang="ts">
const nearby = { center: { lat: 40.4168, lng: -3.7038 }, radius: 5000 };
</script>

<template>
  <GmvAutocomplete placeholder="Search near Madrid" :nearby="nearby" />
</template>
```

By default the area only biases the suggestions: places outside it can still appear, after the ones inside. Add `strict-bounds` to show only the places inside the area.

| Props | Result |
| --- | --- |
| `:nearby="nearby"` | Suggestions are biased to the area. Others can still appear. |
| `:nearby="nearby" strict-bounds` | Only places inside the area appear. |

`nearby` and `strict-bounds` are reactive, so you can switch between biasing and limiting without mounting the component again.

:::warning The area is a square
Google's legacy Autocomplete widget accepts only rectangles. GmapVue uses `google.maps.Circle#getBounds()` to get the rectangle that contains your circle, so places in the corners can be up to about 1.4 times the radius away from the center (the diagonal of the square). With `strict-bounds` those places still appear. Near the poles and the antimeridian the rectangle is calculated by Google Maps, so it stays correct.
:::

### Change the radius

The widget is updated, not created again, when the radius or the center change. A new object with the same values, such as an inline object in the template, does nothing, and a reactive object that you mutate is also tracked.

```vue title="NearbyRadiusSelector.vue" showLineNumbers
<script setup lang="ts">
import { computed, ref } from "vue";

const center = { lat: 40.4168, lng: -3.7038 };
const radius = ref(5000);
const nearby = computed(() => ({ center, radius: radius.value }));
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

  <GmvAutocomplete placeholder="Search nearby" :nearby="nearby" />
</template>
```

:::warning Do not follow the map continuously
Do not update `center` from high-frequency map events such as `center_changed` or `bounds_changed`. Use the `idle` event or an action of the user, such as a button that says "Search in this area", as in the next example.
:::

```vue title="SearchInThisArea.vue" showLineNumbers
<script setup lang="ts">
import { MapLayer } from "@gmap-vue/v3/components";
import { ref } from "vue";

const mapRef = ref<InstanceType<typeof MapLayer> | null>(null);
const nearby = ref({ center: { lat: 40.4168, lng: -3.7038 }, radius: 5000 });

// the user decides when the area changes, the map does not do it continuously
async function searchInThisArea() {
  const map = await mapRef.value?.mapPromise;
  const center = map?.getCenter();

  if (center) {
    nearby.value = { center: center.toJSON(), radius: 5000 };
  }
}
</script>

<template>
  <GmvAutocomplete placeholder="Search" :nearby="nearby" />
  <button @click="searchInThisArea">Search in this area</button>
  <GmvMap ref="mapRef" :center="nearby.center" :zoom="12" />
</template>
```

### Remove the limit

Set `nearby` to `undefined` to remove it. The widget goes back to the `bounds` prop when there is one, and to no bounds when there is not.

```vue showLineNumbers
<script setup lang="ts">
import type { IAutocompleteNearby } from "@gmap-vue/v3/interfaces";
import { ref } from "vue";

const nearby = ref<IAutocompleteNearby | undefined>({
  center: { lat: 40.4168, lng: -3.7038 },
  radius: 5000,
});
</script>

<template>
  <GmvAutocomplete :nearby="nearby" />
  <button @click="nearby = undefined">Search everywhere</button>
</template>
```

### Priority over `bounds` and `options`

- `nearby` wins over the `bounds` prop, also when `bounds` changes while `nearby` is set. The `bounds` prop is used again when `nearby` is removed.
- `options` keeps its precedence at creation: it is merged last, so `options.bounds` wins over `nearby` and `bounds` when the widget is created. After that, a change of `nearby` applies its area. While `nearby` is valid, a change of only the `bounds` prop applies nothing, because `nearby` wins, so `options.bounds` stays until `nearby` changes. Do not set the area in both places.

### Invalid values

A radius that is not a finite number greater than 0, or a center that is missing or has no finite `lat` and `lng`, is ignored with one `[GmapVue]` warning in the console. The component behaves as if `nearby` was `undefined`, and it keeps working.

## Custom input

By default, `GmvAutocomplete` renders an `<input>` and forwards attributes such as `placeholder`, `class`, and `aria-label`. Prefer the default input unless you have tested a custom input in your app.

```vue title="DefaultAutocompleteInput.vue" showLineNumbers
<script setup lang="ts">
function handlePlaceChanged(place: google.maps.places.PlaceResult) {
  console.log(place);
}
</script>

<template>
  <GmvAutocomplete
    class="search-input"
    placeholder="Search for a place"
    aria-label="Search for a place"
    :set-fields-to="['place_id', 'name', 'geometry']"
    @place_changed="handlePlaceChanged"
  />
</template>
```

:::warning
Custom slots are advanced. The component needs a real `HTMLInputElement` through `slotRef` by the time `GmvAutocomplete` mounts. A normal parent template ref can be populated too late for this component's current mount flow. If you need a wrapped design-system input, verify it in your app before relying on it in production.
:::

## Access the Autocomplete instance

Use a component ref when the parent needs the Google `Autocomplete` instance.

```vue title="AutocompleteInstanceExample.vue" showLineNumbers
<script setup lang="ts">
import { Autocomplete } from "@gmap-vue/v3/components";
import { ref } from "vue";

const autocompleteRef = ref<InstanceType<typeof Autocomplete> | null>(null);

async function logAutocompleteBounds() {
  const autocomplete = await autocompleteRef.value?.autocompletePromise;
  console.log(autocomplete?.getBounds());
}
</script>

<template>
  <GmvAutocomplete ref="autocompleteRef" placeholder="Search" />
  <button @click="logAutocompleteBounds">Log bounds</button>
</template>
```

For descendants or shared promise access, use `autocompleteKey` with `useAutocompletePromise(key)`.

```vue showLineNumbers
<script setup lang="ts">
import { useAutocompletePromise } from "@gmap-vue/v3/composables";

const autocompleteKey = "header-search";
const autocompletePromise = useAutocompletePromise(autocompleteKey);
</script>

<template>
  <GmvAutocomplete :autocomplete-key="autocompleteKey" placeholder="Search" />
</template>
```

## Gotchas

- `GmvAutocomplete` does not implement `v-model` or emit `update:modelValue`.
- `place_changed` emits the result of `autocomplete.getPlace()`, not a DOM event.
- `selectFirstOnEnter` defaults to `true` and simulates selecting the first prediction when Enter is pressed.
- `nearby` loads the `maps` library of Google Maps to calculate the area. It is not loaded when you do not use `nearby`.
- `strictBounds` is reactive: a change is applied with `setOptions({ strictBounds })`, which changes only that option.
- Use unique `autocompleteKey` values when coordinating promise access for multiple autocomplete instances.

## Related pages

- [Generated component API](/docs/vue-3-version/api/components/autocomplete)
- [Composables API](/docs/vue-3-version/api/composables)
- [Google Places Autocomplete guide](https://developers.google.com/maps/documentation/javascript/place-autocomplete)
