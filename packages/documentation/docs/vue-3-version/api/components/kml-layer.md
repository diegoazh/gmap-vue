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

When the layer cannot be created, `kmlLayerPromise` rejects with a `GmapVueKmlLayerUnavailableError`; see [Errors](#errors).

For new apps, convert your KML to GeoJSON and render it with the Maps [Data layer](https://developers.google.com/maps/documentation/javascript/datalayer) (`map.data.addGeoJson(...)`). Google also suggests data-driven styling for datasets or third-party libraries such as deck.gl and geoxml3; see the [Google KmlLayer migration notes](https://developers.google.com/maps/documentation/javascript/kmllayer). The Data layer does not fit the viewport automatically, so compute the bounds of your features and call `map.fitBounds(...)` yourself.

:::

:::info Official sources

- [KML Layer guide](https://developers.google.com/maps/documentation/javascript/kmllayer)
- [KmlLayer reference](https://developers.google.com/maps/documentation/javascript/reference/kml#KmlLayer)
- [KmlLayerOptions reference](https://developers.google.com/maps/documentation/javascript/reference/kml#KmlLayerOptions)

:::

`GmvKmlLayer` wraps `google.maps.KmlLayer`. It attaches to a parent `GmvMap` or to the map identified by `map-key`.

The component is exported as `KmlLayer` from `@gmap-vue/v3/components` and registered by the plugin as `GmvKmlLayer`.

## Props

```ts title="KmlLayer props interface" showLineNumbers
export interface KmlLayerProps {
  clickable?: boolean;
  preserveViewport?: boolean;
  screenOverlays?: boolean;
  suppressInfoWindows?: boolean;
  url?: string;
  zIndex?: number;
  kmlKey?: string;
  mapKey?: string;
  options?: Record<string, unknown>;
}
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `clickable` | `boolean` | `true` | Whether KML features receive click events. |
| `preserveViewport` | `boolean` | `false` | Prevents the map from moving to fit the KML content. |
| `screenOverlays` | `boolean` | `true` | Whether screen overlays are rendered. |
| `suppressInfoWindows` | `boolean` | `undefined` | Suppresses Google Maps default KML info windows. |
| `url` | `string` | `undefined` | Public KML/KMZ/GeoRSS URL to load. |
| `zIndex` | `number` | `undefined` | Layer stacking order. |
| `kmlKey` | `string` | `undefined` | Promise key used by `useKmlPromise(key)`. |
| `mapKey` | `string` | `undefined` | Map promise key used when the layer is not a direct descendant of `GmvMap`. |
| `options` | `Record<string, unknown>` | `undefined` | Fallback for Google KmlLayer options not represented by explicit props. Spread after explicit props, so it can override them. |

`clickable`, `preserveViewport`, `screenOverlays`, and `suppressInfoWindows` are passed into the layer options. The current wrapper does not bind those props reactively after creation.

## Events

| Event | Payload | Description |
| --- | --- | --- |
| `click` | `google.maps.KmlMouseEvent` | Fired when a clickable KML feature is clicked. |

The component declares `defaultviewport_changed` and `status_changed` internally, but the current event binding helper skips `_changed` auto events and the component does not manually emit those events. Use the Google instance promise when you need to call methods such as `getDefaultViewport()` or `getStatus()`.

## Exposed properties

| Property | Type | Description |
| --- | --- | --- |
| `kmlLayerPromise` | `Promise<google.maps.KmlLayer \| undefined>` | Resolves to the underlying Google KmlLayer instance, or rejects with `GmapVueKmlLayerUnavailableError` when `KmlLayer` is missing or its constructor throws. |

```vue showLineNumbers
<script setup lang="ts">
// Legacy: GmvKmlLayer works only with Maps JavaScript API 3.65 or earlier (unavailable from 3.66).
import { KmlLayer } from '@gmap-vue/v3/components';
import { ref } from 'vue';

const kmlRef = ref<InstanceType<typeof KmlLayer> | null>(null);

async function logStatus() {
  const kmlLayer = await kmlRef.value?.kmlLayerPromise;
  console.log(kmlLayer?.getStatus());
}
</script>

<template>
  <GmvMap :center="{ lat: 41.8758, lng: -87.6189 }" :zoom="11" style="width: 100%; height: 500px">
    <GmvKmlLayer
      ref="kmlRef"
      url="https://developers.google.com/maps/documentation/javascript/examples/kml/westcampus.kml"
    />
  </GmvMap>

  <button @click="logStatus">Log status</button>
</template>
```

## Errors

The component settles `kmlLayerPromise` when it fails, and logs the error message with `console.error`.

| Failure | Promise rejects with |
| --- | --- |
| The `KmlLayer` constructor is missing from the `maps` library, or `new KmlLayer()` throws (Maps 3.66 and later). | An `Error` named `GmapVueKmlLayerUnavailableError`. `error.cause` holds Google's error when the constructor threw. The message says Maps 3.65 is the last version with `KmlLayer` and suggests GeoJSON with the Data layer. |
| Any other failure, such as an undefined map instance. | That failure's own error, unchanged. |

For how every component promise settles when setup fails, see [When a component fails to set up](/docs/vue-3-version/api/composables#when-a-component-fails-to-set-up).

```ts showLineNumbers
import { useKmlPromise } from '@gmap-vue/v3/composables';

try {
  const kmlLayer = await useKmlPromise('campus-kml');
  console.log(kmlLayer?.getStatus());
} catch (error) {
  if (error instanceof Error && error.name === 'GmapVueKmlLayerUnavailableError') {
    console.warn(error.message, error.cause);
  } else {
    throw error;
  }
}
```

## Composable access

Use `useKmlPromise(key?)` when direct component refs are inconvenient.

```ts showLineNumbers
import { useKmlPromise } from '@gmap-vue/v3/composables';

const kmlLayerPromise = useKmlPromise('campus-kml');
```

For one KML layer, the key is optional and defaults to the shared `$kmlLayerPromise` key. Without a key, `useKmlPromise()` returns the first KML layer that is mounted at that moment, and every KML layer acts on its own Google Maps object. Use a unique `kmlKey` for every simultaneously mounted KML layer when you need direct instance access.

## Related APIs

- [KML Layer guide](/docs/vue-3-version/guide/components/kml-layer)
- [`useKmlPromise`](/docs/vue-3-version/api/composables#usekmlpromise)
- [Map API](/docs/vue-3-version/api/components/map)
