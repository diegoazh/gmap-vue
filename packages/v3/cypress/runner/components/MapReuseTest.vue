<template>
  <div id="root">
    <h2>Test E2E: Map reuse</h2>
    <p>
      A map with a key is removed and added again. The new component uses the
      Google map of the removed one and must emit its events and follow its
      props. It makes no search.
    </p>
    <button id="toggle-map" @click="showMap = !showMap">
      {{ showMap ? 'Remove the map' : 'Add the map' }}
    </button>
    <button id="zoom-in" @click="zoom += 1">Zoom in</button>
    <p>
      Zoom prop: <span id="zoom-prop">{{ zoom }}</span>
      <br />
      Zoom events: <span id="zoom-events">{{ zoomEvents }}</span>
    </p>
    <gmv-map
      v-if="showMap"
      ref="map"
      class="map"
      map-key="reuse-test"
      :zoom="zoom"
      :center="{ lat: 40.714, lng: -74.005 }"
      map-id="DEMO_MAP_ID"
      @zoom_changed="zoomEvents += 1"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

const showMap = ref(true);
const zoom = ref(4);
const zoomEvents = ref(0);
const map = ref<{ mapPromise: Promise<unknown> } | null>(null);

// Lets the Cypress spec reach the Google Maps object of the current map.
onMounted(() => {
  (window as unknown as Record<string, unknown>).__mapReuse__ = {
    map: () => map.value?.mapPromise,
  };
});
</script>

<style scoped>
.map {
  height: 40vh;
  width: 50vw;
}
</style>
