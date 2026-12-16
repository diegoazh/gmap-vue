---
id: heatmap-layer
sidebar_position: 11
sidebar_label: Heatmap Layer
---

# Heatmap Layer

:::caution Legacy and version-dependent

Google deprecated `google.maps.visualization.HeatmapLayer` in May 2025 and made it unavailable from Maps JavaScript API **3.65** (see Google's [deprecations page](https://developers.google.com/maps/deprecations)), which suggests deck.gl's `HeatmapLayer` as the alternative. `GmvHeatmapLayer` works only when your app loads Maps **3.64**, the last version where it works. From 3.65 on, including the default channel, it is unavailable. Google says it will delete 3.64 after mid-February 2027. If the requested version is retired or invalid, Google silently falls back to the default channel, so the layer stops working without a load error.

To keep using it for now, pin Maps 3.64 with `v` in the plugin `load` option (it applies to every component of the app), and plan a migration to deck.gl's `HeatmapLayer`:

```ts
app.use(
  createGmapVuePlugin({
    load: { key: "YOUR_API_KEY", libraries: "visualization", v: "3.64" },
  }),
);
```

When the layer cannot be created (the `HeatmapLayer` constructor is missing or throws, as it does from 3.65 on), `GmvHeatmapLayer` logs the message with `console.error` and rejects its promise with a `GmapVueHeatmapLayerUnavailableError`. Google's original error is kept as `error.cause`. See [Errors](#errors).

:::

:::info Official sources

- [Heatmap Layer guide](https://developers.google.com/maps/documentation/javascript/heatmaplayer)
- [HeatmapLayer reference](https://developers.google.com/maps/documentation/javascript/reference/visualization#HeatmapLayer)
- [HeatmapLayerOptions reference](https://developers.google.com/maps/documentation/javascript/reference/visualization#HeatmapLayerOptions)

:::

`GmvHeatmapLayer` wraps `google.maps.visualization.HeatmapLayer`. It attaches to a parent `GmvMap` or to the map identified by `map-key`.

The component is exported as `HeatmapLayer` from `@gmap-vue/v3/components` and registered by the plugin as `GmvHeatmapLayer`.

The `ILegacy*` types on this page come from `@gmap-vue/v3/types` because `@types/google.maps` 3.67 removed the Heatmap Layer declarations: `google.maps.visualization.HeatmapLayer` is an empty class there, and `WeightedLocation` and `HeatmapLayerOptions` no longer exist.

## Required Google Maps library

The component imports the Visualization library internally:

```ts showLineNumbers
const { HeatmapLayer } = (await google.maps.importLibrary(
  'visualization',
)) as google.maps.VisualizationLibrary;
```

## Props

```ts title="HeatmapLayer props interface" showLineNumbers
import type { ILegacyWeightedLocation } from '@gmap-vue/v3/types';

export interface HeatmapLayerProps {
  data?:
    | (google.maps.LatLng | ILegacyWeightedLocation)[]
    | google.maps.MVCArray<
        google.maps.LatLng | ILegacyWeightedLocation
      >;
  dissipating?: boolean;
  gradient?: string[];
  maxIntensity?: number;
  opacity?: number;
  number?: number;
  heatmapKey?: string;
  mapKey?: string;
  options?: Record<string, unknown>;
}
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `data` | `(google.maps.LatLng \| ILegacyWeightedLocation)[] \| google.maps.MVCArray<google.maps.LatLng \| ILegacyWeightedLocation>` | `undefined` | Heatmap points or weighted points. |
| `dissipating` | `boolean` | `undefined` | Whether heatmap intensity dissipates on zoom. |
| `gradient` | `string[]` | `undefined` | Color gradient CSS color strings. |
| `maxIntensity` | `number` | `undefined` | Maximum heatmap intensity. |
| `opacity` | `number` | `0.6` | Layer opacity. |
| `number` | `number` | `undefined` | Current wrapper prop name forwarded by the source. Use `options` for Google options such as `radius` when needed. |
| `heatmapKey` | `string` | `undefined` | Promise key used by `useHeatmapLayerPromise(key)`. |
| `mapKey` | `string` | `undefined` | Map promise key used when the layer is not a direct descendant of `GmvMap`. |
| `options` | `Record<string, unknown>` | `undefined` | Fallback for Google HeatmapLayer options not represented by explicit props. Spread after explicit props, so it can override them. |

## Events

| Event | Payload | Description |
| --- | --- | --- |
| `data_changed` | New `data` value | Emitted by the wrapper when the Vue `data` prop changes and `setData(value)` is called. |

This is not a `v-model` update.

## Exposed properties

| Property | Type | Description |
| --- | --- | --- |
| `heatmapLayerPromise` | `Promise<ILegacyHeatmapLayer \| undefined>` | Resolves to the underlying Google HeatmapLayer instance, or rejects with `GmapVueHeatmapLayerUnavailableError` when the layer cannot be created. See [Errors](#errors). |

```vue showLineNumbers
<script setup lang="ts">
// Legacy: GmvHeatmapLayer works only with Maps JavaScript API 3.64 or earlier (unavailable from 3.65).
import { HeatmapLayer } from '@gmap-vue/v3/components';
import { ref } from 'vue';

const heatmapRef = ref<InstanceType<typeof HeatmapLayer> | null>(null);

async function hideHeatmap() {
  const heatmap = await heatmapRef.value?.heatmapLayerPromise;
  heatmap?.setMap(null);
}
</script>

<template>
  <GmvMap :center="{ lat: 37.7749, lng: -122.4194 }" :zoom="13" style="width: 100%; height: 500px">
    <GmvHeatmapLayer ref="heatmapRef" :data="[]" />
  </GmvMap>

  <button @click="hideHeatmap">Hide heatmap</button>
</template>
```

## Errors

The component settles `heatmapLayerPromise` when it fails, and logs the error message with `console.error`.

| Failure | Promise rejects with |
| --- | --- |
| The `HeatmapLayer` constructor is missing from the `visualization` library, or `new HeatmapLayer()` throws (Maps 3.65 and later). | An `Error` named `GmapVueHeatmapLayerUnavailableError`. `error.cause` holds Google's error when the constructor threw. The message says Maps 3.64 is the last version where `HeatmapLayer` works and suggests deck.gl's `HeatmapLayer`. |
| Any other failure, such as an undefined map instance. | That failure's own error, unchanged. |

For how every component promise settles when setup fails, see [When a component fails to set up](/docs/vue-3-version/api/composables#when-a-component-fails-to-set-up).

```ts showLineNumbers
import { useHeatmapLayerPromise } from '@gmap-vue/v3/composables';

try {
  const heatmap = await useHeatmapLayerPromise('traffic-density');
  heatmap?.setMap(null);
} catch (error) {
  if (error instanceof Error && error.name === 'GmapVueHeatmapLayerUnavailableError') {
    console.warn(error.message, error.cause);
  } else {
    throw error;
  }
}
```

## Composable access

Use `useHeatmapLayerPromise(key?)` when direct component refs are inconvenient.

```ts showLineNumbers
import { useHeatmapLayerPromise } from '@gmap-vue/v3/composables';

const heatmapLayerPromise = useHeatmapLayerPromise('traffic-density');
```

For one heatmap layer, the key is optional and defaults to the shared `$heatmapLayerPromise` key. Without a key, `useHeatmapLayerPromise()` returns the first heatmap layer that is mounted at that moment, and every heatmap layer acts on its own Google Maps object. Use a unique `heatmapKey` for every simultaneously mounted heatmap layer when you need direct instance access.

## Related APIs

- [Heatmap Layer guide](/docs/vue-3-version/guide/components/heatmap-layer)
- [`useHeatmapLayerPromise`](/docs/vue-3-version/api/composables#useheatmaplayerpromise)
- [Map API](/docs/vue-3-version/api/components/map)
