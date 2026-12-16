<template>
  <div id="root">
    <h1>Maps without key</h1>
    <p>
      Two maps, none of them has a key prop. Each one has a marker and must act
      on its own Google Maps object.
    </p>
    <button id="zoom-second-map" @click="secondZoom = 9">
      Zoom the second map
    </button>
    <gmv-map
      ref="firstMap"
      class="map"
      :zoom="4"
      :center="{ lat: 40.714, lng: -74.005 }"
      map-id="DEMO_MAP_ID"
    >
      <gmv-marker ref="firstMarker" :position="{ lat: 40.714, lng: -74.005 }" />
    </gmv-map>
    <gmv-map
      ref="secondMap"
      class="map"
      :zoom="secondZoom"
      :center="{ lat: -34.6, lng: -58.4 }"
      map-id="DEMO_MAP_ID"
    >
      <gmv-marker ref="secondMarker" :position="{ lat: -34.6, lng: -58.4 }" />
    </gmv-map>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

const secondZoom = ref(5);
const firstMap = ref<{ mapPromise: Promise<unknown> } | null>(null);
const secondMap = ref<{ mapPromise: Promise<unknown> } | null>(null);
const firstMarker = ref<{ markerPromise: Promise<unknown> } | null>(null);
const secondMarker = ref<{ markerPromise: Promise<unknown> } | null>(null);

// Lets the Cypress spec reach the Google Maps object of each component.
onMounted(() => {
  (window as unknown as Record<string, unknown>).__ownInstanceMaps__ = {
    firstMap: () => firstMap.value?.mapPromise,
    secondMap: () => secondMap.value?.mapPromise,
    firstMarker: () => firstMarker.value?.markerPromise,
    secondMarker: () => secondMarker.value?.markerPromise,
  };
});
</script>

<style scoped>
.map {
  height: 30vh;
  width: 50vw;
}
</style>
