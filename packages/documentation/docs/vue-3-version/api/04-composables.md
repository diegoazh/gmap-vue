---
id: composables
sidebar_position: 4
sidebar_label: composables
---

# The exposed composables

:::info
**From versions above `v2.0.1`** all components have its own composable to get their promises.
:::

The plugin expose composables from the following path `@gmap-vue/v3/composables`. You can use in your application using the composition API.

You can use it in the following way

```ts showLineNumbers
import {
  useMapPromise,
  useResizeBus,
  useGoogleMapsApiPromiseLazy,
  useStreetViewPanoramaPromise,
  usePluginOptions,
} from "@gmap-vue/v3/composables";

const promise = useMapPromise("yourMapKey");
// ...
```

## Components of the same type without a key

Every component acts on its own Google Maps object, with or without a key: two `GmvCircle` that have no `circle-key` each change and remove their own circle, and the children of each `GmvMap` use the map of their parent.

The key only decides what a composable returns. Called without a key, a composable returns the promise of the first component of that type that is mounted at that moment: when it is unmounted, the next one that is still mounted takes its place. The other components without a key are not reachable from outside. Give each component that you want to reach a unique key, and pass the same key to the composable.

## When a component fails to set up

Every `use*Promise` composable returns the promise of a component. If that component fails to set up, the promise rejects instead of staying pending forever. Setup fails, for example, when the Google Maps API cannot be loaded, when `google.maps.importLibrary` fails or does not provide the class, or when the parent map failed.

- The promise rejects with the original error. A reason that is not an `Error` is wrapped in an `Error` that keeps it as `error.cause`.
- The first component that fails with an error logs its message with `console.error`.
- When the map fails, the components inside it fail too, and their promises reject with the map's error. They inherit a failure that was already reported: they do not log it again and do not raise their own unhandled rejection, so a map with hundreds of markers reports one failure, not one per marker. A failure that no GmapVue component reported before, for example a map promise supplied by your app, is reported once, by the first component that receives it.
- Unmounting a component after a failure still cleans up normally.
- `GmvKmlLayer`, `GmvHeatmapLayer` and `GmvDrawingManager` reject in the same way, and use a named error when the Google class is no longer available. See their component pages.

A failure of `GmvMap`, `GmvCluster` or `GmvMarker` is also reported once globally, as one unhandled promise rejection (the one that `window.onunhandledrejection` and error monitoring tools capture), even if you handle the promise or if components inside it do. Handling the promise gives you the error, but it does not remove that single global report. A component that inherits the failure never adds another. Other components, such as shapes or info windows, raise the unhandled rejection only when nothing handles their promise.

Attach a handler to the promise of the component that you await to get the original error.

```ts showLineNumbers
import { useCirclePromise } from "@gmap-vue/v3/composables";

try {
  const circle = await useCirclePromise("myCircle");
  circle?.setRadius(500);
} catch (error) {
  // The original error, for example the failure of the map or of the Maps API.
  console.warn("The circle could not be created", error);
}
```

## `useGoogleMapsApiPromiseLazy`

This composable return the a promise that when it is resolved return the global `google` object, this mean the `window.google` object added to the `globalThis` object bye the Google Maps API.

You can use it in the following way

```ts showLineNumbers
import { useGoogleMapsApiPromiseLazy } from "@gmap-vue/v3/composables";

const googlePromise = useGoogleMapsApiPromiseLazy();

if (googlePromise) {
  const googleObject = await googlePromise;
}
```

:::warning
If the Google API was not loaded yet you will see a warning message in the console like this: `'$googleMapsApiPromiseLazy was not created yet...'` and the composable function should return `undefined`.
:::

### `useGoogleMapsApiPromiseLazy` API

```ts showLineNumbers
export function useGoogleMapsApiPromiseLazy():
  | Promise<GlobalGoogleObject | undefined>
  | undefined {
  if (!$googleMapsApiPromiseLazy) {
    globalThis.console.warn("$googleMapsApiPromiseLazy was not created yet...");
  }

  return $googleMapsApiPromiseLazy?.();
}
```

The plugin creates this promise during install and provides it through Vue app context. Components should call the composable from setup/lifecycle code so the app-scoped value is used. Deprecated module-level fallback behavior remains for compatibility, but it can return `undefined` before the plugin is installed.

:::info

- Check the `LazyValueGetterFn` type [here](/docs/vue-3-version/api/types#lazyvaluegetterfn)
- Check the `GlobalGoogleObject` type [here](/docs/vue-3-version/api/types#globalgoogleobject)

:::

## `usePluginOptions`

This composable return the final options object used by the plugin when it was initialized.

How to use it

```ts showLineNumbers
import { usePluginOptions } from "@gmap-vue/v3/composables";

const options = usePluginOptions();

// do something with the options
```

### `usePluginOptions` API

- Check the [**Options Interface**](/docs/vue-3-version/api/gmap-vue-plugin#plugin-options)

- The plugin options are provided through Vue app context during install. Outside app context, the deprecated module-level fallback can return `undefined` before the plugin is installed.

- The core public shape of this composable is:

```ts showLineNumbers
export function usePluginOptions(): IGmapVuePluginOptions | undefined {
  const finalOptions = useInjectedPluginOptions() ?? $finalOptions;

  if (!finalOptions) {
    globalThis.console.warn("$finalOptions was not defined yet...");
  }

  return finalOptions;
}
```

:::warning
The `saveLazyPromiseAndFinalOptions` is internal and it is not exposed by the plugin
:::

## `useResizeBus`

Every `GmvMap` listens to `resize` on a bus, the `resizeBus` prop or, when it has none, the default bus of the plugin, and answers by resizing itself and keeping its center. See the `resizeBus` prop of [`GmvMap`](./components/map.md).

Google Maps already resizes the map when its container changes, so you only need the bus for special cases. To use your own bus, create a [mitt](https://github.com/developit/mitt) emitter and pass it to the map. Install `mitt` in your project to import it (`npm install mitt`).

```vue showLineNumbers
<script setup lang="ts">
import mitt from "mitt";

const resizeBus = mitt();

// call it when the container of the map changed its size
function onPanelToggled() {
  resizeBus.emit("resize");
}
</script>

<template>
  <button @click="onPanelToggled">Toggle panel</button>
  <gmv-map :center="{ lat: 40.7, lng: -74 }" :zoom="8" :resize-bus="resizeBus" />
</template>
```

To use the default bus, leave the prop out and emit on `$gmapDefaultResizeBus`, that the plugin adds to `app.config.globalProperties`:

```vue showLineNumbers
<button @click="$gmapDefaultResizeBus.emit('resize')">Resize the maps</button>
```

The maps that use the same bus all answer. Do not emit `resize` on the bus from a handler of the `resize` event of the map itself: it would never end. Do not call `off('resize')` or `all.clear()` on a bus that maps use: each map removes only its own handler when it leaves the bus.

The composable returns `currentResizeBus`, `_resizeCallback` and `_delayedResizeCallback`:

```ts showLineNumbers
import { useResizeBus } from "@gmap-vue/v3/composables";

const { currentResizeBus, _resizeCallback, _delayedResizeCallback } =
  useResizeBus();

// currentResizeBus is a ref: the bus of the last map that was set up
currentResizeBus.value?.emit("resize");
```

- `currentResizeBus` is a `ref` with the bus of the last map that was set up (`undefined` before any map).
- `_resizeCallback` resizes the last map that was set up and keeps its center. `_delayedResizeCallback` does it after `nextTick`.
- To act on one particular map use the `_resizeCallback` and `_delayedResizeCallback` that `GmvMap` exposes, they belong to that map.

## `useMapPromise`

:::warning

- From **v2.0.1 and below** we only use one instance of map, because in the previous implementation we always use the same promise to return the same map or we overwrite that promise with a new map instance. **From versions above v2.0.1** every map and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `mapKey` prop on each map**, the old `recycle` prop, we use that key to get the correct map instance and add marker, shapes, etc to the correct map instance.

:::

This composable returns a promise and, when it is resolved return the `GmvMap` component.

You can use it to be sure that the `GmvMap` component is ready.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Google Maps component instance
 *
 * @param  {string} key - the recycle prop of the map
 * @returns {Promise}
 * @public
 */
export function useMapPromise(
  key: string | InjectionKey<Promise<google.maps.Map | undefined>> = $mapPromise,
): Promise<google.maps.Map | undefined> {
  return usePromise<google.maps.Map>(key);
}
```

When the GmvMap component is initialized and the map is ready this promise is resolved

```ts title="map-layer.vue" showLineNumbers
//...

const { promiseDeferred: mapPromiseDeferred, promise } =
  useComponentPromiseFactory(defineMapKey() || $mapPromise);
provide(defineMapKey() || $mapPromise, promise);

mapPromiseDeferred.resolve(mapInstance);

// ...
```

:::warning
If the Map object was not loaded yet the composable function returns `undefined`.
:::

## `useAutocompletePromise`

This composable returns a promise that resolves to the underlying `google.maps.places.Autocomplete` instance for a `GmvAutocomplete` component.

For one autocomplete instance, you can call it without arguments. When coordinating multiple instances, use the same key that you pass to the component's `autocomplete-key` prop. Without a key the composable returns the first autocomplete that is mounted at that moment, and every autocomplete still acts on its own Google Maps object.

```vue title="AutocompletePromiseExample.vue" showLineNumbers
<script setup lang="ts">
import { useAutocompletePromise } from "@gmap-vue/v3/composables";

const autocompleteKey = "header-search";
const autocompletePromise = useAutocompletePromise(autocompleteKey);

async function readBounds() {
  const autocomplete = await autocompletePromise;
  console.log(autocomplete?.getBounds());
}
</script>

<template>
  <GmvAutocomplete :autocomplete-key="autocompleteKey" placeholder="Search" />
  <button @click="readBounds">Read bounds</button>
</template>
```

```ts title="How to use it" showLineNumbers
export function useAutocompletePromise(
  key: string | InjectionKey<Promise<google.maps.places.Autocomplete | undefined>> = $autocompletePromise,
): Promise<google.maps.places.Autocomplete | undefined> {
  return usePromise<google.maps.places.Autocomplete>(key);
}
```

## `usePlaceAutocompletePromise`

This composable returns a promise that resolves to the underlying `google.maps.places.PlaceAutocompleteElement` for a `GmvPlaceAutocomplete` component.

For one component, you can call it without arguments. For multiple simultaneously mounted components, use a unique key for each instance and pass the same key to the component's `place-autocomplete-key` prop. Without a key the composable returns the first one that is mounted at that moment (the next one takes its place when it is unmounted), and every component still acts on its own element.

```vue title="PlaceAutocompletePromiseExample.vue" showLineNumbers
<script setup lang="ts">
import { usePlaceAutocompletePromise } from "@gmap-vue/v3/composables";

const placeAutocompleteKey = "header-search";
const placeAutocompletePromise = usePlaceAutocompletePromise(placeAutocompleteKey);

async function clearText() {
  const element = await placeAutocompletePromise;

  if (element) {
    element.value = "";
  }
}
</script>

<template>
  <GmvPlaceAutocomplete :place-autocomplete-key="placeAutocompleteKey" placeholder="Search" />
  <button @click="clearText">Clear</button>
</template>
```

```ts title="How to use it" showLineNumbers
export function usePlaceAutocompletePromise(
  key:
    | string
    | InjectionKey<Promise<google.maps.places.PlaceAutocompleteElement | undefined>> = $placeAutocompletePromise,
): Promise<google.maps.places.PlaceAutocompleteElement | undefined> {
  return usePromise<google.maps.places.PlaceAutocompleteElement>(key);
}
```

## `useStreetViewPanoramaPromise`

This composable returns a promise that resolves to the underlying `google.maps.StreetViewPanorama` instance for a `GmvStreetViewPanorama` component.

For one panorama, you can call it without arguments. For multiple simultaneously mounted panoramas, always use a unique key for each instance and pass the same key to the component's `street-view-key` prop. Without a key the composable returns the first one that is mounted at that moment (the next one takes its place when it is unmounted), and every component still acts on its own Google Maps object.

```vue title="StreetViewPanoramaPromiseExample.vue" showLineNumbers
<script setup lang="ts">
import { useStreetViewPanoramaPromise } from "@gmap-vue/v3/composables";

const streetViewKey = "main-street-view";
const streetViewPanoramaPromise = useStreetViewPanoramaPromise(streetViewKey);

async function readPov() {
  const panorama = await streetViewPanoramaPromise;
  console.log(panorama?.getPov());
}
</script>

<template>
  <GmvStreetViewPanorama
    style="position: relative; width: 100%; height: 500px"
    :street-view-key="streetViewKey"
    :position="{ lat: 40.758, lng: -73.9855 }"
  />

  <button @click="readPov">Read POV</button>
</template>
```

```ts title="How to use it" showLineNumbers
export function useStreetViewPanoramaPromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.StreetViewPanorama | undefined>
      > = $streetViewPanoramaPromise,
): Promise<google.maps.StreetViewPanorama | undefined> {
  return usePromise<google.maps.StreetViewPanorama>(key);
}
```

## `useMarkerPromise`

:::warning

- From **v2.0.1 and below** we only use one instance of marker, because in the previous implementation we always use the same promise to return the same marker or we overwrite that promise with a new marker instance. **From versions above v2.0.1** every marker and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `markerKey` prop on each marker**, we use this key to get the correct marker instance.

:::

This composable is similar to the previous above, the only difference is that it return the marker object from the Google Maps API.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Google Advanced Marker Element component instance
 *
 * @param  {string} key - the markerKey prop of the marker
 * @returns {Promise}
 * @public
 */
export function useMarkerPromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.marker.AdvancedMarkerElement | undefined>
      > = $markerPromise,
): Promise<google.maps.marker.AdvancedMarkerElement | undefined> {
  return usePromise<google.maps.marker.AdvancedMarkerElement>(key);
}
```

:::warning
If the marker object was not loaded yet the composable function returns `undefined`.
:::

## `useCirclePromise`

:::warning

- From **v2.0.1 and below** we only use one instance of circle, because in the previous implementation we always use the same promise to return the same circle or we overwrite that promise with a new circle instance. **From versions above v2.0.1** every circle and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `circleKey` prop on each circle**, we use this key to get the correct circle instance.

:::

This composable is similar to the previous above, the only difference is that it return the circle object from the Google Maps API.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Google Circle component instance
 *
 * @param  {string} key - the circleKey prop of the CircleShape
 * @returns {Promise}
 * @public
 */
export function useCirclePromise(
  key: string | InjectionKey<Promise<google.maps.Circle | undefined>> = $circleShapePromise,
): Promise<google.maps.Circle | undefined> {
  return usePromise<google.maps.Circle>(key);
}
```

:::warning
If the circle object was not loaded yet the composable function returns `undefined`.
:::

## `useClusterPromise`

:::warning

- From **v2.0.1 and below** we only use one instance of cluster, because in the previous implementation we always use the same promise to return the same cluster or we overwrite that promise with a new cluster instance. **From versions above v2.0.1** every cluster and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `clusterKey` prop on each cluster**, we use this key to get the correct cluster instance.

:::

This composable is similar to the previous above, the only difference is that it return the cluster object from the Google Maps API.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Cluster component instance
 *
 * @param  {string} key - the clusterKey prop of the Cluster
 * @returns {Promise}
 * @public
 */
export function useClusterPromise(
  key: string | InjectionKey<Promise<MarkerClusterer | undefined>> = $clusterPromise,
): Promise<MarkerClusterer | undefined> {
  return usePromise<MarkerClusterer>(key);
}
```

:::warning
If the cluster object was not loaded yet the composable function returns `undefined`.
:::

## `useDrawingPromise`

:::danger Legacy and version-dependent

`useDrawingPromise` resolves a `GmvDrawingManager` instance only in environments where Google still serves the removed Drawing Library. Maps JavaScript API v3.65+ no longer provides `DrawingManager`.

:::

This composable returns a promise that resolves to the underlying Google `DrawingManager` instance for a `GmvDrawingManager` component, typed as `ILegacyDrawingManager` from `@gmap-vue/v3/types` (see the [Drawing Manager API](./components/drawing-manager.md)).

For one drawing manager, you can call it without arguments. For multiple simultaneously mounted drawing managers, use a unique key for each instance and pass the same key to the component's `drawing-key` prop. Without a key the composable returns the first one that is mounted at that moment (the next one takes its place when it is unmounted), and every component still acts on its own Google Maps object.

```ts title="How to use it" showLineNumbers
import type { ILegacyDrawingManager } from '@gmap-vue/v3/types';

export function useDrawingPromise(
  key:
    | string
    | InjectionKey<
        Promise<ILegacyDrawingManager | undefined>
      > = $drawingManagerPromise,
): Promise<ILegacyDrawingManager | undefined> {
  return usePromise<ILegacyDrawingManager>(key);
}
```

:::warning
If the drawing manager was not loaded yet the composable function returns `undefined`. If the Drawing Library is unavailable, the component promise rejects with `GmapVueDrawingLibraryUnavailableError`.
:::

## `useHeatmapLayerPromise`

This composable returns a promise that resolves to the underlying Google `HeatmapLayer` instance for a `GmvHeatmapLayer` component, typed as `ILegacyHeatmapLayer` from `@gmap-vue/v3/types` (see the [Heatmap Layer API](./components/heatmap-layer.md)).

For one heatmap layer, you can call it without arguments. For multiple simultaneously mounted heatmap layers, use a unique key for each instance and pass the same key to the component's `heatmap-key` prop. Without a key the composable returns the first one that is mounted at that moment (the next one takes its place when it is unmounted), and every component still acts on its own Google Maps object.

```ts title="How to use it" showLineNumbers
import type { ILegacyHeatmapLayer } from '@gmap-vue/v3/types';

export function useHeatmapLayerPromise(
  key:
    | string
    | InjectionKey<
        Promise<ILegacyHeatmapLayer | undefined>
      > = $heatmapLayerPromise,
): Promise<ILegacyHeatmapLayer | undefined> {
  return usePromise<ILegacyHeatmapLayer>(key);
}
```

:::caution Legacy and version-dependent

`google.maps.visualization.HeatmapLayer` works only in Maps JavaScript API 3.64 and earlier. From 3.65 on, including the default channel, `GmvHeatmapLayer` cannot create the layer, so this promise rejects with an error named `GmapVueHeatmapLayerUnavailableError` (Google's error is in `error.cause`) and the component logs the message with `console.error`. Any other failure rejects with its own error. Attach a handler:

```ts
try {
  const heatmap = await useHeatmapLayerPromise();
} catch (error) {
  if (error instanceof Error && error.name === 'GmapVueHeatmapLayerUnavailableError') {
    console.warn(error.message, error.cause);
  }
}
```

See the [Heatmap Layer API](./components/heatmap-layer.md).

:::

## `useInfoWindowPromise`

:::warning

- From **v2.0.1 and below** we only use one instance of Info Window, because in the previous implementation we always use the same promise to return the same Info Window or we overwrite that promise with a new Info Window instance. **From versions above v2.0.1** every Info Window and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `infoWindowKey` prop on each Info Window**, we use this key to get the correct Info Window instance.

:::

This composable is similar to the previous above, the only difference is that it return the Info Window object from the Google Maps API.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Google Map Info Window component instance
 *
 * @param  {string} key - the infoWindowKey prop of the Info Window
 * @returns {Promise}
 * @public
 */
export function useInfoWindowPromise(
  key: string | InjectionKey<Promise<google.maps.InfoWindow | undefined>> = $infoWindowPromise,
): Promise<google.maps.InfoWindow | undefined> {
  return usePromise<google.maps.InfoWindow>(key);
}
```

:::warning
If the Info Window object was not loaded yet the composable function returns `undefined`.
:::

## `useKmlPromise`

This composable returns a promise that resolves to the underlying `google.maps.KmlLayer` instance for a `GmvKmlLayer` component.

:::caution Legacy and version-dependent

`google.maps.KmlLayer` exists only in Maps JavaScript API 3.65 and earlier (decommissioned in May 2027). From 3.66 on, `GmvKmlLayer` cannot create the layer, so this promise rejects with an error named `GmapVueKmlLayerUnavailableError` (Google's error is in `error.cause`) and the component logs the message with `console.error`. Any other failure rejects with its own error. Attach a handler:

```ts
try {
  const kmlLayer = await useKmlPromise();
} catch (error) {
  if (error instanceof Error && error.name === 'GmapVueKmlLayerUnavailableError') {
    console.warn(error.message, error.cause);
  }
}
```

See the [KML Layer API](./components/kml-layer.md).

:::

For one KML layer, you can call it without arguments. For multiple simultaneously mounted KML layers, use a unique key for each instance and pass the same key to the component's `kml-key` prop. Without a key the composable returns the first one that is mounted at that moment (the next one takes its place when it is unmounted), and every component still acts on its own Google Maps object.

```ts title="How to use it" showLineNumbers
export function useKmlPromise(
  key:
    | string
    | InjectionKey<Promise<google.maps.KmlLayer | undefined>> = $kmlLayerPromise,
): Promise<google.maps.KmlLayer | undefined> {
  return usePromise<google.maps.KmlLayer>(key);
}
```

## `usePolygonPromise`

:::warning

- From **v2.0.1 and below** we only use one instance of polygon, because in the previous implementation we always use the same promise to return the same polygon or we overwrite that promise with a new polygon instance. **From versions above v2.0.1** every polygon and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `polygonKey` prop on each polygon**, we use this key to get the correct polygon instance.

:::

This composable is similar to the previous above, the only difference is that it return the polygon object from the Google Maps API.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Google Map Polygon component instance
 *
 * @param  {string} key - the polygonKey prop of the Polygon
 * @returns {Promise}
 * @public
 */
export function usePolygonPromise(
  key: string | InjectionKey<Promise<google.maps.Polygon | undefined>> = $polygonShapePromise,
): Promise<google.maps.Polygon | undefined> {
  return usePromise<google.maps.Polygon>(key);
}
```

:::warning
If the polygon object was not loaded yet the composable function returns `undefined`.
:::

## `usePolylinePromise`

:::warning

- From **v2.0.1 and below** we only use one instance of polyline, because in the previous implementation we always use the same promise to return the same polyline or we overwrite that promise with a new polyline instance. **From versions above v2.0.1** every polyline and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `polylineKey` prop on each polyline**, we use this key to get the correct polyline instance.

:::

This composable is similar to the previous above, the only difference is that it return the polyline object from the Google Maps API.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Google Map Polyline component instance
 *
 * @param  {string} key - the polylineKey prop of the Polyline
 * @returns {Promise}
 * @public
 */
export function usePolylinePromise(
  key: string | InjectionKey<Promise<google.maps.Polyline | undefined>> = $polylineShapePromise,
): Promise<google.maps.Polyline | undefined> {
  return usePromise<google.maps.Polyline>(key);
}
```

:::warning
If the polyline object was not loaded yet the composable function returns `undefined`.
:::

## `useRectanglePromise`

:::warning

- From **v2.0.1 and below** we only use one instance of rectangle, because in the previous implementation we always use the same promise to return the same rectangle or we overwrite that promise with a new rectangle instance. **From versions above v2.0.1** every rectangle and component is saved in its own promise and is independent to other components.
- **We strongly recommend to set the `rectangleKey` prop on each rectangle**, we use this key to get the correct rectangle instance.

:::

This composable is similar to the previous above, the only difference is that it return the rectangle object from the Google Maps API.

```ts title="How to use it" showLineNumbers
/**
 * This function returns a promise, when it is resolved returns the Google Map Rectangle component instance
 *
 * @param  {string} key - the rectangleKey prop of the Rectangle
 * @returns {Promise}
 * @public
 */
export function useRectanglePromise(
  key: string | InjectionKey<Promise<google.maps.Rectangle | undefined>> = $rectangleShapePromise,
): Promise<google.maps.Rectangle | undefined> {
  return usePromise<google.maps.Rectangle>(key);
}
```

:::warning
If the rectangle object was not loaded yet the composable function returns `undefined`.
:::
