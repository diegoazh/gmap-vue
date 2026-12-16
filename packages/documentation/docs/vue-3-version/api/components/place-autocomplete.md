---
id: place-autocomplete
sidebar_position: 3
sidebar_label: Place Autocomplete
---

# Place Autocomplete

:::info Official sources

- [Reference](https://developers.google.com/maps/documentation/javascript/reference/places-widget#PlaceAutocompleteElement)
- [Guide](https://developers.google.com/maps/documentation/javascript/place-autocomplete-new)

:::

`GmvPlaceAutocomplete` wraps `google.maps.places.PlaceAutocompleteElement`. It creates the element, keeps its options in sync with the props, and emits the selected `google.maps.places.Place` through `select`.

The component is exported as `PlaceAutocomplete` from `@gmap-vue/v3/components` and registered by the plugin as `GmvPlaceAutocomplete`.

:::warning Places API (New) and billing
The element uses **Places API (New)**. Enable it in your Google Cloud project and allow it for your API key, separately from Places API. Requests are billed: ask for few `fields`. For a billing address in the European Economic Area, Google's guide offers this widget for use with a Google map only outside the EEA; see [Google's page](https://developers.google.com/maps/comms/eea/places).
:::

## Required Google Maps library

The component imports the Places library internally:

```ts showLineNumbers
const { PlaceAutocompleteElement } = await google.maps.importLibrary("places");
```

If the version of the Maps JavaScript API has no `PlaceAutocompleteElement`, the promise rejects with an error that says so.

## Props

```ts title="PlaceAutocomplete props interface" showLineNumbers
export interface IPlaceAutocompleteVueComponentProps {
  locationBias?: google.maps.places.LocationBias;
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
  fields?: string[];
  placeAutocompleteKey?: string;
  options?: Record<string, unknown>;
}
```

| Prop | Type | Description |
| --- | --- | --- |
| `locationBias` | `google.maps.places.LocationBias` | A soft boundary. A circle `{ center, radius }` (radius in metres, up to 50000) is the usual value, and bounds are accepted too. Ignored while `locationRestriction` is set. |
| `locationRestriction` | `google.maps.LatLngBounds \| google.maps.LatLngBoundsLiteral` | Limits the search to a rectangle. It wins over `locationBias`. |
| `includedRegionCodes` | `string[]` | Up to 15 CLDR two-character region codes. |
| `includedPrimaryTypes` | `string[]` | Up to 5 primary place types. |
| `requestedLanguage` | `string` | Language of the results. It does not restrict them. |
| `requestedRegion` | `string` | Region code used to format and filter the results. It does not restrict the suggestions. |
| `origin` | `LatLng \| LatLngLiteral \| LatLngAltitude \| LatLngAltitudeLiteral` | Where the distance is calculated from. |
| `unitSystem` | `google.maps.UnitSystem` | Unit system of the distances. |
| `placeholder`, `name`, `description` | `string` | Attributes of the input. `name` is the name in `FormData`. |
| `maxlength` | `number` | Maximum number of characters. |
| `disabled`, `readonly` | `boolean` | State of the input. |
| `noClearButton`, `noInputIcon` | `boolean` | Hide the clear button or the input icon. |
| `futureOpeningBusinessesIncluded` | `boolean` | Include places that are not open yet. |
| `pureServiceAreaBusinessesIncluded` | `boolean` | Include pure service area businesses. |
| `fields` | `string[]` | The `Place` fields to fetch before `select` is emitted. Without it, no request is made. |
| `placeAutocompleteKey` | `string` | Promise key used by `usePlaceAutocompletePromise(key)`. Each component acts on its own element with or without a key; use a unique key for every simultaneously mounted component that you want to reach with the composable. |
| `options` | `Record<string, unknown>` | Fallback for options that the props do not cover. It is merged last at creation, so it wins over a prop with the same name when the element is created. |

Behaviour of the options:

- All the options of Google are reactive. `undefined` or `null` clears one. A prop that is not set does not override `options` or Google's default.
- A new object with equal values does not set the property again. The mutation of a reactive object does.
- If `locationBias` and `locationRestriction` are both set, also when they come from `options`, the restriction wins, the bias is not sent, and one `console.warn` says so. The bias is sent again when the restriction is removed.
- If Google throws when a value is set after creation, the error is logged with `console.error` and the component keeps working. At creation it rejects the promise.
- There is no `v-model` and no `value` prop. Read or clear the text through the element: `element.value`.

## Exposed properties

| Property | Type | Description |
| --- | --- | --- |
| `placeAutocompletePromise` | `Promise<google.maps.places.PlaceAutocompleteElement \| undefined>` | Resolves to the Google element. It rejects if the setup fails. |

```ts title="IPlaceAutocompleteVueComponentExpose" showLineNumbers
export interface IPlaceAutocompleteVueComponentExpose {
  placeAutocompletePromise: Promise<
    google.maps.places.PlaceAutocompleteElement | undefined
  >;
}
```

## Events

| Event | Payload | Description |
| --- | --- | --- |
| `select` | `google.maps.places.Place` | The user selected a place, from `placePrediction.toPlace()`. With `fields` it is emitted after `fetchFields({ fields })` and has the data. Only the latest selection is emitted. The place is marked with `markRaw`, so it can be kept in a `ref()`. |
| `error` | `Event \| Error` | The `gmp-error` event of the element (an `Event` without payload), or the error of a `fetchFields` that rejected. In the second case `select` is not emitted. |

Nothing is emitted after the component is unmounted.

## Attributes

`inheritAttrs` is off. The component renders the Google element with Vue and binds the attributes of the parent to it, so `class`, `style`, `id`, `aria-*`, `data-*` and listeners (with their modifiers) behave as on a normal element and stay reactive. Attributes that have the name of a prop are props.

## Related APIs

- [`usePlaceAutocompletePromise`](/docs/vue-3-version/api/composables#useplaceautocompletepromise)
- [User guide](/docs/vue-3-version/guide/components/place-autocomplete)
- [`GmvAutocomplete`](/docs/vue-3-version/api/components/autocomplete), the legacy widget
- [Google `Place` reference](https://developers.google.com/maps/documentation/javascript/reference/place#Place)
