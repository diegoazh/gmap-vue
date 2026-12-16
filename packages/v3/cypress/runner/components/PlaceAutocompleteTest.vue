<template>
  <div id="root">
    <h1>Place autocomplete Example</h1>
    <KeepAlive v-if="shown">
      <gmv-place-autocomplete
        v-if="mounted"
        id="place-autocomplete"
        class="place-search"
        :aria-label="label"
        data-test="place"
        :data-off="false"
        :style="{ minWidth: '240px' }"
        :origin="origin"
        :placeholder="placeholder"
        :location-bias="locationBias"
        :location-restriction="locationRestriction"
        :included-region-codes="includedRegionCodes"
        :fields="['displayName', 'location']"
        @select="onSelect"
        @error="onError"
      />
    </KeepAlive>
    <!-- the place is kept in a normal ref(), as most people will do -->
    <p id="picked">{{ picked?.displayName }}</p>
    <ul>
      <li>
        <button id="bias-radius" @click="setBiasRadius(20000)">20 km</button>
      </li>
      <li>
        <button id="bias-clear" @click="locationBias = undefined">
          Clear bias
        </button>
      </li>
      <li>
        <button id="restriction-set" @click="locationRestriction = restriction">
          Restriction
        </button>
      </li>
      <li>
        <button id="restriction-clear" @click="locationRestriction = undefined">
          Clear restriction
        </button>
      </li>
      <li>
        <button id="codes-change" @click="includedRegionCodes = ['ar']">
          Codes
        </button>
      </li>
      <li>
        <button id="label-change" @click="label = 'Another label'">
          Label
        </button>
      </li>
      <li>
        <button id="refs-set" @click="setRefs">Real LatLng in refs</button>
      </li>
      <li>
        <button id="refs-circle" @click="setCircle">
          Real Circle in a ref
        </button>
      </li>
      <li>
        <button id="toggle-shown" @click="shown = !shown">Unmount</button>
      </li>
      <li>
        <button id="toggle-mounted" @click="mounted = !mounted">Toggle</button>
      </li>
    </ul>
  </div>
</template>
<script setup lang="ts">
import { usePlaceAutocompletePromise } from '../../../dist/composables.es';
import { onMounted, ref } from 'vue';

interface IPlaceTestState {
  element?: google.maps.places.PlaceAutocompleteElement;
  selected: google.maps.places.Place[];
  errors: unknown[];
}

type PlaceWindow = Window & { __gmvPlace__?: IPlaceTestState };

const mounted = ref(true);
const shown = ref(true);
const label = ref('Search a place');
const placeholder = 'Search';
// a normal ref: Vue wraps the Google objects that it holds in a proxy
const locationBias = ref<google.maps.places.LocationBias | undefined>({
  center: { lat: 40.4168, lng: -3.7038 },
  radius: 5000,
});
const origin = ref<google.maps.LatLng>();
const picked = ref<google.maps.places.Place>();
const restriction = { north: 41, south: 40, east: -3, west: -4 };
const locationRestriction = ref<typeof restriction | undefined>();
const includedRegionCodes = ref<string[]>(['es']);
const state: IPlaceTestState = { selected: [], errors: [] };

(window as PlaceWindow).__gmvPlace__ = state;

function setBiasRadius(radius: number) {
  locationBias.value = { center: { lat: 40.4168, lng: -3.7038 }, radius };
}

function setRefs() {
  origin.value = new google.maps.LatLng(40.4, -3.7);
  locationBias.value = {
    center: new google.maps.LatLng(41, -3),
    radius: 3000,
  };
}

function setCircle() {
  locationBias.value = new google.maps.Circle({
    center: new google.maps.LatLng(42, -2),
    radius: 4000,
  });
}

function onSelect(place: google.maps.places.Place) {
  state.selected.push(place);
  picked.value = place;
}

function onError(error: unknown) {
  state.errors.push(error);
}

onMounted(async () => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const element = await usePlaceAutocompletePromise();

  state.element = element as google.maps.places.PlaceAutocompleteElement;
});
</script>
