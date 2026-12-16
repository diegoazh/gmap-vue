<template>
  <div id="root">
    <h1>Components without key</h1>
    <p>
      Two circles and two autocompletes, none of them has a key prop. Each one
      must act on its own Google Maps object.
    </p>
    <button id="remove-second-circle" @click="showSecondCircle = false">
      Remove the second circle
    </button>
    <button id="remove-first-circle" @click="showFirstCircle = false">
      Remove the first circle
    </button>
    <button id="change-second-bounds" @click="secondBounds = changedBounds">
      Change the bounds of the second autocomplete
    </button>
    <br />
    <gmv-autocomplete
      id="first-autocomplete"
      ref="firstAutocomplete"
      placeholder="first autocomplete"
      :bounds="firstBounds"
    />
    <gmv-autocomplete
      id="second-autocomplete"
      ref="secondAutocomplete"
      placeholder="second autocomplete"
      :bounds="secondBounds"
    />
    <gmv-map class="map" :zoom="4" :center="center" map-id="DEMO_MAP_ID">
      <gmv-circle
        v-if="showFirstCircle"
        ref="firstCircle"
        :center="center"
        :radius="200000"
        :editable="false"
      />
      <gmv-circle
        v-if="showSecondCircle"
        ref="secondCircle"
        :center="{ lat: 41.714, lng: -74.005 }"
        :radius="100000"
        :editable="false"
      />
    </gmv-map>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

// The widgets are only used through the promise that each component exposes.
interface IWithBounds {
  getBounds: () => google.maps.LatLngBounds | undefined;
}

const center = ref<google.maps.LatLngLiteral>({ lat: 40.714, lng: -74.005 });
const showFirstCircle = ref(true);
const showSecondCircle = ref(true);
const firstBounds: google.maps.LatLngBoundsLiteral = {
  north: 41,
  south: 40,
  east: -73,
  west: -74,
};
const changedBounds: google.maps.LatLngBoundsLiteral = {
  north: -33,
  south: -35,
  east: -58,
  west: -59,
};
const secondBounds = ref<google.maps.LatLngBoundsLiteral>({
  north: 51,
  south: 50,
  east: 1,
  west: 0,
});

const firstCircle = ref<{
  circleShapePromise: Promise<google.maps.Circle | undefined>;
} | null>(null);
const secondCircle = ref<{
  circleShapePromise: Promise<google.maps.Circle | undefined>;
} | null>(null);
const firstAutocomplete = ref<{
  autocompletePromise: Promise<IWithBounds | undefined>;
} | null>(null);
const secondAutocomplete = ref<{
  autocompletePromise: Promise<IWithBounds | undefined>;
} | null>(null);

// Lets the Cypress spec reach the Google Maps object of each component.
onMounted(() => {
  (window as unknown as Record<string, unknown>).__ownInstance__ = {
    firstCircle: () => firstCircle.value?.circleShapePromise,
    secondCircle: () => secondCircle.value?.circleShapePromise,
    firstAutocomplete: () => firstAutocomplete.value?.autocompletePromise,
    secondAutocomplete: () => secondAutocomplete.value?.autocompletePromise,
    firstBounds,
    changedBounds,
  };
});
</script>

<style scoped>
.map {
  height: 50vh;
  width: 50vw;
}
</style>
