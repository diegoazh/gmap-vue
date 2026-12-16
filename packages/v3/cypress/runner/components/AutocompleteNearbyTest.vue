<template>
  <div id="root">
    <h1>Autocomplete nearby Example</h1>
    <gmv-autocomplete
      id="autocomplete-nearby"
      name="autocomplete-nearby"
      placeholder="find a place..."
      :nearby="nearby"
      :strict-bounds="strictBounds"
    />
    <ul>
      <li>
        <button id="radius-20km" @click="setRadius(20000)">20 km</button>
      </li>
      <li>
        <button id="center-paris" @click="setCenter(paris)">Paris</button>
      </li>
      <li>
        <button id="center-latlng" @click="setLatLngCenter">
          LatLng in a ref
        </button>
      </li>
      <li>
        <button id="center-antimeridian" @click="setCenter(antimeridian)">
          Antimeridian
        </button>
      </li>
      <li>
        <button id="center-pole" @click="setCenter(pole)">Pole</button>
      </li>
      <li>
        <button id="strict-toggle" @click="strictBounds = !strictBounds">
          Strict bounds
        </button>
      </li>
      <li>
        <button id="nearby-clear" @click="nearby = undefined">Clear</button>
      </li>
    </ul>
  </div>
</template>
<script setup lang="ts">
import { useAutocompletePromise } from '../../../dist/composables.es';
import { onMounted, ref } from 'vue';

// only what the spec reads, google.maps.places.Autocomplete is deprecated
interface IWidget {
  getBounds: () => google.maps.LatLngBounds | undefined;
  get: (key: string) => unknown;
}

type NearbyWindow = Window & {
  __gmvNearby__?: { autocomplete: IWidget };
};

interface INearby {
  center: google.maps.LatLngLiteral | google.maps.LatLng;
  radius: number;
}

const madrid = { lat: 40.4168, lng: -3.7038 };
const paris = { lat: 48.8566, lng: 2.3522 };
const antimeridian = { lat: 0, lng: 179.9 };
const pole = { lat: 89.9, lng: 10 };

// a new object on each change on purpose: it is how a template behaves
// a real google.maps.LatLng inside a ref, so Vue wraps it in a proxy
const barcelonaLatLng = ref<google.maps.LatLng>();
const nearby = ref<INearby | undefined>({ center: madrid, radius: 5000 });
const strictBounds = ref(false);

function setRadius(radius: number) {
  if (nearby.value) {
    nearby.value = { ...nearby.value, radius };
  }
}

function setCenter(center: google.maps.LatLngLiteral) {
  if (nearby.value) {
    nearby.value = { ...nearby.value, center };
  }
}

function setLatLngCenter() {
  if (nearby.value && barcelonaLatLng.value) {
    nearby.value = {
      ...nearby.value,
      center: barcelonaLatLng.value,
    };
  }
}

onMounted(async () => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const autocomplete = await useAutocompletePromise();

  const { LatLng } = await google.maps.importLibrary('core');
  barcelonaLatLng.value = new LatLng(41.3874, 2.1686);

  (window as NearbyWindow).__gmvNearby__ = {
    autocomplete: autocomplete as IWidget,
  };
});
</script>
