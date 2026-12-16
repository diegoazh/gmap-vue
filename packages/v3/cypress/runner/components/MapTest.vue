<template>
  <div>
    <h2>Test E2E: Map layer</h2>
    <ol>
      <li>You can pan around this map, and the center is updated.</li>
      <li>When you edit the lat/lng the map center is updated</li>
    </ol>

    <div>
      <small>
        <strong>Lat:</strong>
      </small>
      <input
        v-model.number.lazy.trim="reportedMapCenter.lat"
        name="lat"
        step="0.00001"
        type="number"
        @change="sync"
        @keyup.enter="setCenter"
      />
      &nbsp;
      <small><strong>Lng:</strong></small>
      <input
        v-model.number.lazy.trim="reportedMapCenter.lng"
        name="lng"
        step="0.00001"
        type="number"
        @change="sync"
        @keyup.enter="setCenter"
      />
    </div>

    <div>
      <!-- emits `resize` on a custom bus, the map answers to it -->
      <button id="emit-resize" @click="resizeBus.emit('resize')">
        Emit resize on the bus
      </button>
      Resize events of the map:
      <span id="resize-events">{{ resizeEvents }}</span>
    </div>

    <br />

    <div class="flex-container">
      <div>
        <gmv-map
          :center="mapCenter"
          :zoom="12"
          :resize-bus="resizeBus"
          class="map-container"
          @center_changed="updateCenter"
          @idle="sync"
        />
      </div>
      <div>
        <!--        <gmv-street-view-panorama-->
        <!--          ref="pano"-->
        <!--          :position="mapCenter"-->
        <!--          :pov="pov"-->
        <!--          class="map-container"-->
        <!--          @position_changed="updateCenter">-->
        <!--        </gmv-street-view-panorama>-->
      </div>
    </div>
  </div>
</template>

<script>
import mitt from 'mitt';
import { markRaw } from 'vue';
import { useMapPromise } from '../../../dist/composables.es';

export default {
  name: 'MapTest',
  data() {
    return {
      reportedMapCenter: {
        lat: 1.32,
        lng: 103.8,
      },
      mapCenter: {
        lat: 1.32,
        lng: 103.8,
      },
      pov: {
        pitch: 0,
        heading: 0,
      },
      resizeBus: markRaw(mitt()),
      resizeEvents: 0,
    };
  },
  async mounted() {
    const map = await useMapPromise();
    // counts the `resize` events that the map receives
    google.maps.event.addListener(map, 'resize', () => {
      this.resizeEvents += 1;
    });
  },
  onMounted() {
    this.sync();
  },
  methods: {
    updateCenter(latLng) {
      this.reportedMapCenter = {
        lat: latLng.lat(),
        lng: latLng.lng(),
      };
    },
    sync() {
      this.mapCenter.lat = this.reportedMapCenter.lat;
      this.mapCenter.lng = this.reportedMapCenter.lng;
    },
    async setCenter() {
      const map = await useMapPromise();
      this.mapCenter.lat = this.reportedMapCenter.lat;
      this.mapCenter.lng = this.reportedMapCenter.lng;
      map.setCenter(this.mapCenter);
    },
  },
};
</script>

<style lang="stylus" scoped>
.map-container {
  width: 400px;
  height: 400px;
  display: inline-block;
}

.flex-container {
  display: flex;
  flex-direction: row;
  justify-content: space-around;
}
</style>
