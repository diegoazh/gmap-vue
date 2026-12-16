# gmap-vue

> **This package is discontinued.** It is for Vue 2, which reached [end of life on December 31st, 2023](https://v2.vuejs.org/eol/). It gets no new features or fixes.
>
> **For Vue 3, use [`@gmap-vue/v3`](https://www.npmjs.com/package/@gmap-vue/v3).** See its [documentation](https://diegoazh.github.io/gmap-vue/docs/vue-3-version/) and the [migration guide](https://diegoazh.github.io/gmap-vue/docs/vue-3-version/#migrating-from-the-vue-2-package).

[![npm version](https://img.shields.io/npm/v/gmap-vue)](https://www.npmjs.com/package/gmap-vue)
[![npm monthly downloads](https://img.shields.io/npm/dm/gmap-vue)](https://www.npmjs.com/package/gmap-vue)
[![license](https://img.shields.io/npm/l/gmap-vue)](https://github.com/diegoazh/gmap-vue/blob/master/LICENSE)

Google Maps components for Vue 2. The package needs `vue` `^2.6.14`.

## Documentation

- [Vue 2 documentation](https://diegoazh.github.io/gmap-vue/docs/vue-2-version/)
- [Repository](https://github.com/diegoazh/gmap-vue)

## Installation

```bash
npm install gmap-vue
```

```bash
pnpm add gmap-vue
```

```bash
yarn add gmap-vue
```

## Quick start

```js
import Vue from 'vue';
import GmapVue from 'gmap-vue';

Vue.use(GmapVue, {
  load: {
    key: process.env.VUE_APP_GOOGLE_MAPS_API_KEY,
    libraries: 'places',
  },
});
```

```vue
<template>
  <GmapMap
    :center="{ lat: -34.6037, lng: -58.3816 }"
    :zoom="12"
    style="width: 100%; height: 500px"
  >
    <GmapMarker :position="{ lat: -34.6037, lng: -58.3816 }" />
  </GmapMap>
</template>
```

## Browser builds

`dist/gmap-vue.min.js` (UMD) and `dist/gmap-vue.iife.js` (IIFE) define the global `GmapVue`. Load Vue 2 first. For app builds, install the package from npm instead.

```html
<script src="https://cdn.jsdelivr.net/npm/vue@2"></script>
<script src="https://cdn.jsdelivr.net/npm/gmap-vue@3.5.5/dist/gmap-vue.min.js"></script>
<script>
  Vue.use(GmapVue, { load: { key: 'YOUR_API_KEY' } });
</script>
```

In in-DOM templates, use kebab-case component names, for example `<gmap-map>` instead of `<GmapMap>`.

## Plugin options

| Option              | Default                   | Description                                                                       |
| ------------------- | ------------------------- | --------------------------------------------------------------------------------- |
| `installComponents` | `true`                    | Register all components globally.                                                 |
| `autoBindAllEvents` | `false`                   | Bind all Google Maps events, not only the ones with a listener.                   |
| `dynamicLoad`       | `false`                   | Do not load the Google Maps script. Your page loads it.                           |
| `load`              | `{ libraries: 'places' }` | Options for the Google Maps script: `key`, `libraries`, `v` and `customCallback`. |

`load.customCallback` is the name of a function on `window`. The plugin calls it after Google Maps is ready.

## Public components

When `installComponents` is enabled, the plugin registers:

- `GmapMap`
- `GmapMarker`
- `GmapInfoWindow`
- `GmapHeatmapLayer`
- `GmapKmlLayer`
- `GmapPolyline`
- `GmapPolygon`
- `GmapCircle`
- `GmapRectangle`
- `GmapDrawingManager`
- `GmapAutocomplete`
- `GmapPlaceInput`
- `GmapStreetViewPanorama`

The default export is the plugin object `{ install }`. The named exports are `install`, `getGoogleMapsAPI`, `components` and `helpers`.

## Google Maps API key

You need a browser API key for the Google Maps JavaScript API. For production applications:

- restrict the key by HTTP referrer,
- enable only the APIs and libraries your app uses,
- monitor billing and quota in Google Cloud Console,
- avoid calling paid APIs from high-frequency map events.

## Breaking changes history

### v3.0.0

- `autobindAllEvents` was renamed to `autoBindAllEvents`.
- `vueGoogleMapsInit` was renamed to `GoogleMapsCallback`.
- `gmapApi` was renamed to `getGoogleMapsAPI`.
- `MapElementMixin` is exported from the `components` object instead of the `helpers` object.
- `load.customCallback` was added to reuse a Google Maps script that is already loaded.

### v2.0.0

- Components were rewritten as Vue single-file components.
- `MarkerCluster` was renamed to `Cluster`.
- `@google/markerclustererplus` was replaced with `@googlemaps/markerclusterer`.
- The plugin exports `components` and `helpers` objects.
- The default export is the plugin object, so use:

  ```js
  import GmapVue from 'gmap-vue';
  ```
