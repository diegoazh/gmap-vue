---
id: kml-layer
sidebar_position: 12
sidebar_label: KML Layer
---

# KML Layer

:::danger Legacy and version-dependent

`GmvKmlLayer` wraps `google.maps.KmlLayer`, which Google removed from the Maps JavaScript API in version 3.66 (2026-10-22). It works only when your app loads Maps JavaScript API **3.65**, the last version that includes it, which Google plans to decommission in **May 2027**. From 3.66 on, including the default weekly channel (3.67 at the time of writing), `GmvKmlLayer` is unavailable. If the requested version is retired or invalid, Google silently falls back to the default channel, so the layer stops working without a load error.

To pin Maps 3.65, set `v` in the plugin `load` option:

```ts
app.use(
  createGmapVuePlugin({
    load: { key: "YOUR_API_KEY", v: "3.65" },
  }),
);
```

Pinning `v` applies to every component of the app, not only `GmvKmlLayer`.

When the layer cannot be created (the `KmlLayer` constructor is missing or throws, as it does from 3.66 on), `GmvKmlLayer` logs the message with `console.error` and rejects its promise with a `GmapVueKmlLayerUnavailableError`. Google's original error is kept as `error.cause`. See [Handle an unavailable KmlLayer](#handle-an-unavailable-kmllayer).

For new apps, convert your KML to GeoJSON and render it with the Maps [Data layer](https://developers.google.com/maps/documentation/javascript/datalayer) (`map.data.addGeoJson(...)`). Google also suggests data-driven styling for datasets or third-party libraries such as deck.gl and geoxml3; see the [Google KmlLayer migration notes](https://developers.google.com/maps/documentation/javascript/kmllayer). The Data layer does not fit the viewport automatically, so compute the bounds of your features and call `map.fitBounds(...)` yourself.

:::

`GmvKmlLayer` renders a Google Maps `KmlLayer` on a `GmvMap`. Use it when you have a KML, KMZ, or GeoRSS source that Google Maps can fetch and render.

The component is exported as `KmlLayer` from `@gmap-vue/v3/components` and registered by the plugin as `GmvKmlLayer`.

## Basic usage

Pass a public `url` and render the layer inside a map.

```vue title="KmlLayerExample.vue" showLineNumbers
<script setup lang="ts">
// Legacy: GmvKmlLayer works only with Maps JavaScript API 3.65 or earlier (unavailable from 3.66).
const center = { lat: 41.8758, lng: -87.6189 };
const kmlUrl = "https://developers.google.com/maps/documentation/javascript/examples/kml/westcampus.kml";
</script>

<template>
  <GmvMap :center="center" :zoom="11" style="width: 100%; height: 500px">
    <GmvKmlLayer :url="kmlUrl" />
  </GmvMap>
</template>
```

The component imports the Google `maps` library internally with `google.maps.importLibrary('maps')`.

## Configure viewport and overlays

```vue showLineNumbers
<template>
  <GmvMap :center="center" :zoom="11" style="width: 100%; height: 500px">
    <GmvKmlLayer
      :url="kmlUrl"
      :preserve-viewport="true"
      :screen-overlays="true"
      :suppress-info-windows="false"
      :z-index="10"
      @click="handleKmlClick"
    />
  </GmvMap>
</template>
```

```ts showLineNumbers
function handleKmlClick(event: google.maps.KmlMouseEvent) {
  console.log(event.featureData.name);
}
```

`preserveViewport` controls whether the map viewport changes to fit the KML content. `suppressInfoWindows` prevents Google Maps from opening default KML info windows.

## Access the Google instance

Use `kml-key` with `useKmlPromise` when you need direct access to the underlying `google.maps.KmlLayer` instance.

```vue showLineNumbers
<script setup lang="ts">
import { useKmlPromise } from "@gmap-vue/v3/composables";

const kmlKey = "campus-kml";
const kmlPromise = useKmlPromise(kmlKey);

async function logKmlStatus() {
  const kmlLayer = await kmlPromise;
  console.log(kmlLayer?.getStatus());
}
</script>

<template>
  <GmvMap :center="{ lat: 41.8758, lng: -87.6189 }" :zoom="11" style="width: 100%; height: 500px">
    <GmvKmlLayer
      :kml-key="kmlKey"
      url="https://developers.google.com/maps/documentation/javascript/examples/kml/westcampus.kml"
    />
  </GmvMap>

  <button @click="logKmlStatus">Log KML status</button>
</template>
```

## Handle an unavailable KmlLayer

On Maps 3.66 and later, `google.maps.KmlLayer` still exists as a function, but `new KmlLayer()` throws. `GmvKmlLayer` catches that failure, logs it with `console.error`, and rejects `kmlLayerPromise` (the promise returned by `useKmlPromise`) with an error named `GmapVueKmlLayerUnavailableError`. The message states that Maps 3.65 is the last version with `KmlLayer` and that GeoJSON with the Data layer is the alternative. Google's own error is available as `error.cause`.

Any other failure, for example an undefined map instance, also rejects the promise but keeps its own error, so check `error.name` before treating it as the unavailable case. For how every component promise settles when setup fails, see [When a component fails to set up](/docs/vue-3-version/api/composables#when-a-component-fails-to-set-up).

```ts showLineNumbers
import { useKmlPromise } from "@gmap-vue/v3/composables";

async function loadKml() {
  try {
    const kmlLayer = await useKmlPromise("campus-kml");
    console.log(kmlLayer?.getStatus());
  } catch (error) {
    if (error instanceof Error && error.name === "GmapVueKmlLayerUnavailableError") {
      // Fall back to GeoJSON and the Data layer, or pin Maps 3.65.
      console.warn(error.message, error.cause);
    } else {
      throw error;
    }
  }
}
```

## Gotchas

- The KML URL must be publicly reachable by Google. Localhost, private network URLs, authenticated URLs, and blocked crawlers will not load.
- `GmvKmlLayer` needs a parent `GmvMap` or a valid `map-key`.
- The wrapper currently emits `click` for KML feature clicks. Use the Google instance promise when you need methods such as `getStatus()`.
- `options` is spread after explicit props, so it can override wrapper-provided values.
- Use a unique `kmlKey` for every simultaneously mounted KML layer when you use composable access.

## Related pages

- [KML Layer API](/docs/vue-3-version/api/components/kml-layer)
- [Map guide](/docs/vue-3-version/guide/components/map)
- [Google KmlLayer guide](https://developers.google.com/maps/documentation/javascript/kmllayer)
- [Google KmlLayer reference](https://developers.google.com/maps/documentation/javascript/reference/kml#KmlLayer)
