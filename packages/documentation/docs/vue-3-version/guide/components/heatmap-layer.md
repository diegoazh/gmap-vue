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

When the layer cannot be created (the `HeatmapLayer` constructor is missing or throws, as it does from 3.65 on), `GmvHeatmapLayer` logs the message with `console.error` and rejects its promise with a `GmapVueHeatmapLayerUnavailableError`. Google's original error is kept as `error.cause`. See [Handle an unavailable HeatmapLayer](#handle-an-unavailable-heatmaplayer).

:::

`GmvHeatmapLayer` renders a Google Maps `visualization.HeatmapLayer` on a `GmvMap`. Use it when you need to visualize point density or weighted point intensity over an existing map.

The component is exported as `HeatmapLayer` from `@gmap-vue/v3/components` and registered by the plugin as `GmvHeatmapLayer`.

## Basic usage

`GmvHeatmapLayer` must be inside a `GmvMap`, or receive a `map-key` that points to a map promise.

```vue title="HeatmapLayerExample.vue" showLineNumbers
<script setup lang="ts">
// Legacy: GmvHeatmapLayer works only with Maps JavaScript API 3.64 or earlier (unavailable from 3.65).
import { useGoogleMapsApiPromiseLazy } from "@gmap-vue/v3/composables";
import type { ILegacyHeatmapLayerOptions } from "@gmap-vue/v3/types";
import { onMounted, ref } from "vue";

const center = { lat: 37.7749, lng: -122.4194 };
const googleMapsApiPromise = useGoogleMapsApiPromiseLazy();
const heatmapData = ref<ILegacyHeatmapLayerOptions["data"]>([]);

onMounted(async () => {
  const googleApi = await googleMapsApiPromise;
  if (!googleApi?.maps) return;

  heatmapData.value = [
    { location: new googleApi.maps.LatLng(37.782, -122.447), weight: 3 },
    { location: new googleApi.maps.LatLng(37.782, -122.445), weight: 2 },
    new googleApi.maps.LatLng(37.774, -122.419),
  ];
});
</script>

<template>
  <GmvMap :center="center" :zoom="13" style="width: 100%; height: 500px">
    <GmvHeatmapLayer :data="heatmapData" :opacity="0.7" />
  </GmvMap>
</template>
```

The component imports the Google `visualization` library internally with `google.maps.importLibrary('visualization')`.

## Configure intensity and appearance

Use heatmap props for common Google HeatmapLayer options.

```vue showLineNumbers
<template>
  <GmvMap :center="center" :zoom="12" style="width: 100%; height: 500px">
    <GmvHeatmapLayer
      :data="heatmapData"
      :dissipating="true"
      :gradient="['rgba(0, 255, 255, 0)', 'rgba(0, 255, 255, 1)', 'blue']"
      :max-intensity="5"
      :opacity="0.65"
    />
  </GmvMap>
</template>
```

The current wrapper prop for the heatmap radius-like source field is named `number`. Do not use `radius` as a direct prop unless the component source adds it. If you need to pass Google HeatmapLayer options that are not represented by explicit props, use `options`.

```vue showLineNumbers
<GmvHeatmapLayer :data="heatmapData" :options="{ radius: 24 }" />
```

## React to data changes

Changing the `data` prop calls `heatmapLayer.setData(value)` and emits `data_changed` with the new data value.

```vue showLineNumbers
<script setup lang="ts">
import { useGoogleMapsApiPromiseLazy } from "@gmap-vue/v3/composables";
import type { ILegacyHeatmapLayerOptions } from "@gmap-vue/v3/types";
import { ref } from "vue";

const center = { lat: 37.7749, lng: -122.4194 };
const googleMapsApiPromise = useGoogleMapsApiPromiseLazy();
const heatmapData = ref<ILegacyHeatmapLayerOptions["data"]>([]);

async function replaceData() {
  const googleApi = await googleMapsApiPromise;
  if (!googleApi?.maps) return;

  heatmapData.value = [new googleApi.maps.LatLng(37.782, -122.447)];
}
</script>

<template>
  <button @click="replaceData">Replace heatmap data</button>

  <GmvMap :center="center" :zoom="13" style="width: 100%; height: 500px">
    <GmvHeatmapLayer :data="heatmapData" @data_changed="console.log($event)" />
  </GmvMap>
</template>
```

## Access the Google instance

Use `heatmap-key` with `useHeatmapLayerPromise` when you need direct access to the underlying `google.maps.visualization.HeatmapLayer` instance.

```vue showLineNumbers
<script setup lang="ts">
import { useHeatmapLayerPromise } from "@gmap-vue/v3/composables";

const heatmapKey = "traffic-density";
const heatmapLayerPromise = useHeatmapLayerPromise(heatmapKey);

async function hideHeatmap() {
  const heatmap = await heatmapLayerPromise;
  heatmap?.setMap(null);
}
</script>

<template>
  <GmvMap :center="{ lat: 37.7749, lng: -122.4194 }" :zoom="13" style="width: 100%; height: 500px">
    <GmvHeatmapLayer :heatmap-key="heatmapKey" :data="[]" />
  </GmvMap>

  <button @click="hideHeatmap">Hide heatmap</button>
</template>
```

## Handle an unavailable HeatmapLayer

On Maps 3.65 and later, `google.maps.visualization.HeatmapLayer` still exists as a function, but `new HeatmapLayer()` throws. `GmvHeatmapLayer` catches that failure, logs it with `console.error`, and rejects `heatmapLayerPromise` (the promise returned by `useHeatmapLayerPromise`) with an error named `GmapVueHeatmapLayerUnavailableError`. The message states that Maps 3.64 is the last version where `HeatmapLayer` works and that deck.gl's `HeatmapLayer` is the alternative. Google's own error is available as `error.cause`.

Any other failure, for example an undefined map instance, also rejects the promise but keeps its own error, so check `error.name` before treating it as the unavailable case. For how every component promise settles when setup fails, see [When a component fails to set up](/docs/vue-3-version/api/composables#when-a-component-fails-to-set-up).

```ts showLineNumbers
import { useHeatmapLayerPromise } from "@gmap-vue/v3/composables";

async function loadHeatmap() {
  try {
    const heatmap = await useHeatmapLayerPromise("traffic-density");
    heatmap?.setMap(null);
  } catch (error) {
    if (error instanceof Error && error.name === "GmapVueHeatmapLayerUnavailableError") {
      // Switch to deck.gl's HeatmapLayer, or pin Maps 3.64.
      console.warn(error.message, error.cause);
    } else {
      throw error;
    }
  }
}
```

## Gotchas

- `GmvHeatmapLayer` needs a parent `GmvMap` or a valid `map-key`.
- `data_changed` is emitted when the Vue `data` prop changes and the wrapper calls `setData()`.
- `options` is spread after explicit props, so it can override wrapper-provided values.
- The current wrapper prop is named `number`; use `options` for Google options such as `radius` when needed.
- Use a unique `heatmapKey` for every simultaneously mounted heatmap layer when you use composable access.

## Related pages

- [Heatmap Layer API](/docs/vue-3-version/api/components/heatmap-layer)
- [Map guide](/docs/vue-3-version/guide/components/map)
- [Google HeatmapLayer reference](https://developers.google.com/maps/documentation/javascript/reference/visualization#HeatmapLayer)
