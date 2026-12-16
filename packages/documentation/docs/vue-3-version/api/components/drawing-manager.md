---
id: drawing-manager
sidebar_position: 10
sidebar_label: Drawing Manager
---

# Drawing Manager

:::danger Legacy and version-dependent

`GmvDrawingManager` wraps the Google Maps JavaScript API Drawing Library. Google removed `DrawingManager` from Maps JavaScript API v3.65+, so this component is only useful for legacy environments where Google still serves the `drawing` library.

For new apps, prefer editable Maps shapes, the Data layer with GeoJSON, or a third-party drawing library such as [Terra Draw](https://terradraw.io/).

:::

`GmvDrawingManager` attaches a Google `google.maps.drawing.DrawingManager` to a `GmvMap`. It imports the Google `drawing` library internally and rejects `drawingManagerPromise` with `GmapVueDrawingLibraryUnavailableError` when the library is unavailable.

The component is exported as `DrawingManager` from `@gmap-vue/v3/components` and registered by the plugin as `GmvDrawingManager`.

The `ILegacy*` types on this page come from `@gmap-vue/v3/types` because `@types/google.maps` 3.67 removed the Drawing Library declarations: `google.maps.drawing.DrawingManager` is an empty class there, and `DrawingControlOptions` and `OverlayCompleteEvent` no longer exist.

## Props

```ts title="DrawingManager props interface" showLineNumbers
import type {
  ILegacyDrawingControlOptions,
  ILegacyOverlayCompleteEvent,
} from '@gmap-vue/v3/types';

export interface DrawingManagerProps {
  circleOptions?: google.maps.CircleOptions;
  drawingControl?: boolean;
  drawingControlOptions?: ILegacyDrawingControlOptions;
  drawingMode?: google.maps.drawing.OverlayType | null;
  markerOptions?: google.maps.marker.AdvancedMarkerElementOptions;
  polygonOptions?: google.maps.PolygonOptions;
  polylineOptions?: google.maps.PolylineOptions;
  rectangleOptions?: google.maps.RectangleOptions;
  position?:
    | 'TOP_CENTER'
    | 'TOP_LEFT'
    | 'TOP_RIGHT'
    | 'LEFT_TOP'
    | 'RIGHT_TOP'
    | 'LEFT_CENTER'
    | 'RIGHT_CENTER'
    | 'LEFT_BOTTOM'
    | 'RIGHT_BOTTOM'
    | 'BOTTOM_CENTER'
    | 'BOTTOM_LEFT'
    | 'BOTTOM_RIGHT';
  drawingModes?: google.maps.drawing.OverlayType[];
  shapes?: ILegacyOverlayCompleteEvent[];
  drawingKey?: string;
  mapKey?: string;
  options?: Record<string, unknown>;
}
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `circleOptions` | `google.maps.CircleOptions` | `undefined` | Options for drawn circles. |
| `drawingControl` | `boolean` | `true` | Shows the built-in Google drawing control. Forced to `false` when the component has a default slot. |
| `drawingControlOptions` | `ILegacyDrawingControlOptions` | `undefined` | Google drawing control options. |
| `drawingMode` | `google.maps.drawing.OverlayType \| null` | `null` | Current drawing mode. |
| `markerOptions` | `google.maps.marker.AdvancedMarkerElementOptions` | `undefined` | Options for drawn markers according to wrapper typings. Legacy Google library behavior may differ by Maps version. |
| `polygonOptions` | `google.maps.PolygonOptions` | `undefined` | Options for drawn polygons. |
| `polylineOptions` | `google.maps.PolylineOptions` | `undefined` | Options for drawn polylines. |
| `rectangleOptions` | `google.maps.RectangleOptions` | `undefined` | Options for drawn rectangles. |
| `position` | Drawing control position string | `undefined` | Control position, such as `TOP_CENTER` or `RIGHT_TOP`. |
| `drawingModes` | `google.maps.drawing.OverlayType[]` | `undefined` | Toolbar drawing modes. |
| `shapes` | `ILegacyOverlayCompleteEvent[]` | `undefined` | User-owned tracked shapes array. |
| `drawingKey` | `string` | `undefined` | Promise key used by `useDrawingPromise(key)`. |
| `mapKey` | `string` | `undefined` | Map promise key used when the component is not a direct descendant of `GmvMap`. |
| `options` | `Record<string, unknown>` | `undefined` | Fallback for Google DrawingManager options. Spread after explicit props, so it can override them. |

The wrapper watches `drawingControlOptions`, `position`, `drawingModes`, and the shape option props and forwards updates with `drawingManager.setOptions()`.

## Events

| Event | Payload | Description |
| --- | --- | --- |
| `circlecomplete` | `google.maps.Circle` | Emitted when Google completes a circle. |
| `markercomplete` | `google.maps.marker.AdvancedMarkerElement` | Emitted when Google completes a marker according to wrapper typings. |
| `polygoncomplete` | `google.maps.Polygon` | Emitted when Google completes a polygon. |
| `polylinecomplete` | `google.maps.Polyline` | Emitted when Google completes a polyline. |
| `rectanglecomplete` | `google.maps.Rectangle` | Emitted when Google completes a rectangle. |
| `update:shapes` | `ILegacyOverlayCompleteEvent[]` | Emitted with a new shapes array after the wrapper appends a completed overlay. Enables `v-model:shapes`. |
| `added:shape` | `ILegacyOverlayCompleteEvent` | Emitted when the wrapper appends a completed shape. |
| `removed:shape` | `ILegacyOverlayCompleteEvent` | Intended to emit when the wrapper removes a tracked selected shape. Current source has edge cases; do not rely on this event as the only source of truth. |

The wrapper listens to Google's `overlaycomplete` internally, appends the completed overlay event to `shapes`, emits `added:shape`, and emits `update:shapes` with the new array. The wrapper does not currently re-emit `overlaycomplete` as a Vue event.

## Slots

When a default slot is present, the built-in drawing control is disabled. The slot receives methods for custom controls.

| Slot prop | Type | Description |
| --- | --- | --- |
| `set-drawing-mode` | `(mode: google.maps.drawing.OverlayType \| null) => void` | Sets the current drawing mode. |
| `delete-selection` | `() => void` | Deletes the currently selected shape when possible. Current removal events have edge cases; keep app state defensive. |

`clearAll()` is not a slot prop. Use a component ref for that method.

## Exposed properties and methods

| Exposed member | Type | Description |
| --- | --- | --- |
| `drawingManagerPromise` | `Promise<ILegacyDrawingManager \| undefined>` | Resolves to the underlying Google DrawingManager instance, or rejects with `GmapVueDrawingLibraryUnavailableError` when the Drawing Library is unavailable. |
| `setDrawingMode(mode)` | `(mode: google.maps.drawing.OverlayType \| null) => void` | Sets the current drawing mode. |
| `deleteSelection()` | `() => void` | Deletes the currently selected shape when possible. Current removal events have edge cases; keep app state defensive. |
| `clearAll()` | `() => void` | Removes tracked shapes from the map. It does not emit a replacement `shapes` array. |

`drawingManagerInstance` appears in an interface type but is not exposed by the current Vue component implementation.

```vue showLineNumbers
<script setup lang="ts">
// Legacy: GmvDrawingManager does not work with Maps JavaScript API 3.65 or later.
import { DrawingManager } from '@gmap-vue/v3/components';
import { ref } from 'vue';

const drawingRef = ref<InstanceType<typeof DrawingManager> | null>(null);

function clearShapes() {
  drawingRef.value?.clearAll();
}
</script>

<template>
  <GmvMap :center="{ lat: 37.7749, lng: -122.4194 }" :zoom="12" style="width: 100%; height: 500px">
    <GmvDrawingManager ref="drawingRef" />
  </GmvMap>

  <button @click="clearShapes">Clear all</button>
</template>
```

## Composable access

Use `useDrawingPromise(key?)` when direct component refs are inconvenient. Pair a custom key with the component's `drawing-key` prop.

```ts showLineNumbers
import { useDrawingPromise } from '@gmap-vue/v3/composables';

const drawingManagerPromise = useDrawingPromise('legacy-drawing-manager');
```

For one drawing manager, the key is optional and defaults to the shared `$drawingManagerPromise` key. Without a key, `useDrawingPromise()` returns the first drawing manager that is mounted at that moment, and every drawing manager acts on its own Google Maps object. Use a unique `drawingKey` for every simultaneously mounted drawing manager that you want to reach with the composable.

## Related APIs

- [Drawing Manager guide](/docs/vue-3-version/guide/components/drawing-manager)
- [`useDrawingPromise`](/docs/vue-3-version/api/composables#usedrawingpromise)
- [Google Drawing Library documentation](https://developers.google.com/maps/documentation/javascript/drawinglayer)
