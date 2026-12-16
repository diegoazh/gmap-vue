import {
  componentPromiseFactory,
  deferredPromiseFactory,
} from '@/composables/helpers';
import type { PromiseDeferred } from '@/interfaces';
import type { ILegacyDrawingManager, ILegacyHeatmapLayer } from '@/types';
import {
  $autocompletePromise,
  $circleShapePromise,
  $clusterPromise,
  $drawingManagerPromise,
  $heatmapLayerPromise,
  $infoWindowPromise,
  $kmlLayerPromise,
  $mapPromise,
  $markerPromise,
  $placeAutocompletePromise,
  $polygonShapePromise,
  $polylineShapePromise,
  $rectangleShapePromise,
  $streetViewPanoramaPromise,
} from '@/keys';
import type { MarkerClusterer } from '@googlemaps/markerclusterer';
import {
  getCurrentInstance,
  onBeforeUnmount,
  onUnmounted,
  type InjectionKey,
} from 'vue';

const deferredPromisesList = new Map<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  string | InjectionKey<Promise<any>>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  PromiseDeferred<any>
>();
const componentPromisesList = new Map<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  string | InjectionKey<Promise<any>>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Promise<any>
>();

/**
 * The deferred and the promise of a component that is set up with a key.
 */
interface IRegistration {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  promiseDeferred: PromiseDeferred<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  promise: Promise<any>;
  /** true from the moment the component starts to unmount */
  leaving: boolean;
}

type TKey = string | InjectionKey<Promise<unknown>>;

/**
 * The components that hold a key, in the order they were set up. A component
 * holds it from its setup until one microtask after it is unmounted.
 */
const registrations = new Map<TKey, IRegistration[]>();

/**
 * The component whose promise is the one of the key (`useXPromise(key)`): the
 * first one that was set up. When it is released, the next one that is not
 * leaving takes its place.
 */
const owners = new Map<TKey, IRegistration>();

/**
 * The string keys that were asked for outside of a component or on the server,
 * where nothing tells when they are not in use any more (until
 * `useDestroyPromisesOnUnmounted` is called). Used to warn about duplicates.
 */
const activeStringKeys = new Set<string>();

/**
 * Warns that a string key is already in use. Components in use are known from
 * `registrations`; the other callers from `activeStringKeys`.
 *
 * @internal
 */
function warnKeyInUse(key: string): void {
  console.warn(
    `[GmapVue] A component with the key "${key}" is already mounted. ` +
      'Each component uses its own Google Maps object, and the composable of this key returns only the first one that is mounted. ' +
      'Use unique keys if you need to reach each of them.',
  );
}

/**
 * @param  {string|InjectionKey<Promise<T|undefined>>} key
 *
 * @internal
 * @returns {void}
 */
function createPromises<T>(
  key: string | InjectionKey<Promise<T | undefined>>,
): void {
  const mapPromiseDeferred = deferredPromiseFactory<T>();
  const promise = componentPromiseFactory(mapPromiseDeferred);
  deferredPromisesList.set(key, mapPromiseDeferred);
  componentPromisesList.set(key, promise);
}

/**
 * This function returns a promise, when it is resolved returns the map-layer component
 * object
 *
 * @internal
 * @returns {Promise}
 */
function usePromise<T>(
  key: string | InjectionKey<Promise<T | undefined>>,
): Promise<T | undefined> {
  if (!componentPromisesList.has(key)) {
    createPromises(key);
  }

  return componentPromisesList.get(key) as Promise<T | undefined>;
}

/**
 * @internal
 * @returns {Promise}
 */
function usePromiseDeferred<T>(
  key: string | InjectionKey<Promise<T | undefined>>,
): PromiseDeferred<T> {
  if (!deferredPromisesList.has(key)) {
    createPromises(key);
  }

  return deferredPromisesList.get(key) as PromiseDeferred<T>;
}

/**
 * Creates the deferred and the promise of a component that is not the owner of
 * its key. They are not stored anywhere. Nobody can await a failure of them,
 * so it is marked as handled: the component reports it by itself.
 *
 * @internal
 */
function createOwnPromises<T>(): {
  promiseDeferred: PromiseDeferred<T>;
  promise: Promise<T | undefined>;
} {
  const promiseDeferred = deferredPromiseFactory<T>();
  const promise = componentPromiseFactory(promiseDeferred);
  promise.catch(() => undefined);

  return { promiseDeferred, promise };
}

/**
 * Removes the promise of a key from the lists.
 *
 * @internal
 */
function releaseKey(key: TKey): void {
  owners.delete(key);
  componentPromisesList.delete(key);
  deferredPromisesList.delete(key);
}

/**
 * A component stops holding its key. If it was the owner, the next component
 * that is not leaving takes the key; without one the promise of the key is
 * dropped. A component that is not the owner (or that lost the key to a new
 * one) changes nothing.
 *
 * @internal
 */
function releaseRegistration(key: TKey, registration: IRegistration): void {
  // a component is registered when it is set up, and released only once
  // eslint-disable-next-line @typescript-eslint/non-nullable-type-assertion-style
  const list = registrations.get(key) as IRegistration[];
  list.splice(list.indexOf(registration), 1);

  if (owners.get(key) === registration) {
    const next = list.find((other) => !other.leaving);

    if (next) {
      owners.set(key, next);
      componentPromisesList.set(key, next.promise);
      deferredPromisesList.set(key, next.promiseDeferred);
    } else {
      releaseKey(key);
    }
  }

  if (!list.length) {
    registrations.delete(key);
  }
}

/**
 * Returns the deferred and the promise of the component that is being set up.
 *
 * The first component of a key gets the promise that `useXPromise(key)` returns,
 * so with one component per key nothing changes. A component that is set up
 * while another one is mounted with the same key, for example a second
 * component that has no key prop, gets a deferred and a promise of its own, so
 * it never reaches the Google Maps object of the other one.
 *
 * The component holds its key until one microtask after it is unmounted, so
 * every hook of the same unmount (the ones of its children and of the page
 * too) still gets its object. Then the next component that is mounted takes the
 * key, or the key is dropped. A component that is set up when the others are
 * already unmounting takes the key with a new promise. Use a different key to
 * reach each of them from outside.
 *
 * @internal
 * @param  {string|InjectionKey<Promise<T|undefined>>} key
 * @returns Object
 */
export function useComponentPromiseFactory<T>(
  key: string | InjectionKey<Promise<T | undefined>>,
): { promiseDeferred: PromiseDeferred<T>; promise: Promise<T | undefined> } {
  const instance = getCurrentInstance();

  // Outside of a component there is nobody to own the key. On the server the
  // components are never unmounted, so they would never release it: it works
  // as it did before components had their own promise.
  if (!instance || typeof window === 'undefined') {
    if (typeof key === 'string') {
      if (activeStringKeys.has(key)) {
        warnKeyInUse(key);
      }
      activeStringKeys.add(key);
    }

    return {
      promiseDeferred: usePromiseDeferred(key),
      promise: usePromise(key),
    };
  }

  const list = registrations.get(key) ?? [];
  let registration: IRegistration;

  if (list.some((other) => !other.leaving)) {
    if (typeof key === 'string') {
      warnKeyInUse(key);
    }
    registration = { ...createOwnPromises<T>(), leaving: false };
  } else {
    if (owners.has(key)) {
      // the owner is leaving: this component takes the key
      componentPromisesList.delete(key);
      deferredPromisesList.delete(key);
    }

    registration = {
      promiseDeferred: usePromiseDeferred(key),
      promise: usePromise(key),
      leaving: false,
    };
    owners.set(key, registration);
  }

  list.push(registration);
  registrations.set(key, list);
  onBeforeUnmount(() => {
    registration.leaving = true;
  }, instance);
  onUnmounted(() => {
    void Promise.resolve().then(() => {
      releaseRegistration(key, registration);
    });
  }, instance);

  return registration;
}

/**
 * Removes the promise of a key that no component holds. A key that a mounted
 * component holds is released by the component itself, so this does nothing
 * for it.
 *
 * @internal
 * @returns {Promise}
 */
export function useDestroyPromisesOnUnmounted<T>(
  key: string | InjectionKey<Promise<T | undefined>>,
): void {
  if (registrations.has(key)) {
    return;
  }

  if (typeof key === 'string') {
    activeStringKeys.delete(key);
  }

  releaseKey(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Maps PlaceAutocompleteElement instance
 *
 * @param  {string} key - the placeAutocompleteKey prop of the component
 * @returns {Promise}
 * @public
 */
export function usePlaceAutocompletePromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.places.PlaceAutocompleteElement | undefined>
      > = $placeAutocompletePromise,
): Promise<google.maps.places.PlaceAutocompleteElement | undefined> {
  return usePromise<google.maps.places.PlaceAutocompleteElement>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Maps component instance
 *
 * @param  {string} key - the recycle prop of the map
 * @returns {Promise}
 * @public
 */
export function useAutocompletePromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.places.Autocomplete | undefined>
      > = $autocompletePromise,
): Promise<google.maps.places.Autocomplete | undefined> {
  return usePromise<google.maps.places.Autocomplete>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Maps component instance
 *
 * @param  {string} key - the recycle prop of the map
 * @returns {Promise}
 * @public
 */
export function useMapPromise(
  key:
    string | InjectionKey<Promise<google.maps.Map | undefined>> = $mapPromise,
): Promise<google.maps.Map | undefined> {
  return usePromise<google.maps.Map>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Advanced Marker Element component instance
 *
 * @param  {string} key - the markerKey prop of the marker
 * @returns {Promise}
 * @public
 */
export function useMarkerPromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.marker.AdvancedMarkerElement | undefined>
      > = $markerPromise,
): Promise<google.maps.marker.AdvancedMarkerElement | undefined> {
  return usePromise<google.maps.marker.AdvancedMarkerElement>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Circle component instance
 *
 * @param  {string} key - the circleKey prop of the CircleShape
 * @returns {Promise}
 * @public
 */
export function useCirclePromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.Circle | undefined>
      > = $circleShapePromise,
): Promise<google.maps.Circle | undefined> {
  return usePromise<google.maps.Circle>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Cluster component instance
 *
 * @param  {string} key - the clusterKey prop of the Cluster
 * @returns {Promise}
 * @public
 */
export function useClusterPromise(
  key:
    | string
    | InjectionKey<Promise<MarkerClusterer | undefined>> = $clusterPromise,
): Promise<MarkerClusterer | undefined> {
  return usePromise<MarkerClusterer>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map Drawing Manager component instance
 *
 * @param  {string} key - the drawingKey prop of the DrawingManager
 * @returns {Promise}
 * @public
 */
export function useDrawingPromise(
  key:
    | string
    | InjectionKey<
        Promise<ILegacyDrawingManager | undefined>
      > = $drawingManagerPromise,
): Promise<ILegacyDrawingManager | undefined> {
  return usePromise<ILegacyDrawingManager>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map Heatmap Layer component instance
 *
 * @param  {string} key - the heatmapKey prop of the Heatmap Layer
 * @returns {Promise}
 * @public
 */
export function useHeatmapLayerPromise(
  key:
    | string
    | InjectionKey<
        Promise<ILegacyHeatmapLayer | undefined>
      > = $heatmapLayerPromise,
): Promise<ILegacyHeatmapLayer | undefined> {
  return usePromise<ILegacyHeatmapLayer>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map Info Window component instance
 *
 * @param  {string} key - the infoWindowKey prop of the Info Window
 * @returns {Promise}
 * @public
 */
export function useInfoWindowPromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.InfoWindow | undefined>
      > = $infoWindowPromise,
): Promise<google.maps.InfoWindow | undefined> {
  return usePromise<google.maps.InfoWindow>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map Kml Layer component instance
 *
 * @param  {string} key - the kmlKey prop of the Kml Layer
 * @returns {Promise}
 * @public
 */
export function useKmlPromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.KmlLayer | undefined>
      > = $kmlLayerPromise,
): Promise<google.maps.KmlLayer | undefined> {
  return usePromise<google.maps.KmlLayer>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map Polygon component instance
 *
 * @param  {string} key - the polygonKey prop of the Polygon
 * @returns {Promise}
 * @public
 */
export function usePolygonPromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.Polygon | undefined>
      > = $polygonShapePromise,
): Promise<google.maps.Polygon | undefined> {
  return usePromise<google.maps.Polygon>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map Polyline component instance
 *
 * @param  {string} key - the polylineKey prop of the Polyline
 * @returns {Promise}
 * @public
 */
export function usePolylinePromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.Polyline | undefined>
      > = $polylineShapePromise,
): Promise<google.maps.Polyline | undefined> {
  return usePromise<google.maps.Polyline>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map Rectangle component instance
 *
 * @param  {string} key - the rectangleKey prop of the Rectangle
 * @returns {Promise}
 * @public
 */
export function useRectanglePromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.Rectangle | undefined>
      > = $rectangleShapePromise,
): Promise<google.maps.Rectangle | undefined> {
  return usePromise<google.maps.Rectangle>(key);
}

/**
 * This function returns a promise, when it is resolved returns the Google Map StreetViewPanorama component instance
 *
 * @param  {string} key - the streetViewKey prop of the StreetViewPanorama
 * @returns {Promise}
 * @public
 */
export function useStreetViewPanoramaPromise(
  key:
    | string
    | InjectionKey<
        Promise<google.maps.StreetViewPanorama | undefined>
      > = $streetViewPanoramaPromise,
): Promise<google.maps.StreetViewPanorama | undefined> {
  return usePromise<google.maps.StreetViewPanorama>(key);
}
