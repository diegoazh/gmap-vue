/// <reference types="vite/client" />
import '@gmap-vue/v3/dist/style.css';
import { createApp } from 'vue';
import { createGmapVuePlugin } from '../../dist/main.es';
import App from './components/App.vue';

declare global {
  interface Window {
    google: typeof google;

    [key: string | number | symbol]: unknown;
  }
}

// Specs load the default Maps channel unless they visit `/?mapsVersion=X.Y`.
// Only the KmlLayer spec does, because KmlLayer was removed in Maps 3.66.
const requestedMapsVersion = new URLSearchParams(window.location.search).get(
  'mapsVersion',
);
const mapsVersion =
  requestedMapsVersion !== null && /^\d+\.\d+$/.test(requestedMapsVersion)
    ? requestedMapsVersion
    : undefined;

// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
window.app = createApp(App)
  .use(
    createGmapVuePlugin({
      excludeEventsOnAllComponents() {
        return ['mousedown', 'mousemove', 'mouseout', 'mouseover', 'mouseup'];
      },
      load: {
        key: import.meta.env.VITE_GOOGLE_API_KEY,
        libraries: 'places,visualization,drawing',
        mapIds: ['DEMO_MAP_ID'],
        v: mapsVersion,
      },
    }),
  )
  .mount('#app');
