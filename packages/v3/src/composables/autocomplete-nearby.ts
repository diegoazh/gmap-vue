/**
 * Pure helpers behind the `nearby` prop of `GmvAutocomplete`.
 *
 * Google's legacy `Autocomplete` widget only understands rectangles, so the
 * circle described by `nearby` is converted to the `LatLngBounds` that
 * contains it with `google.maps.Circle#getBounds()`, which already handles
 * the poles and the antimeridian.
 */

import { toRaw } from 'vue';

/** @internal */
export type TNearbyReading =
  | { status: 'none' }
  | { status: 'invalid'; reason: string }
  | { status: 'valid'; lat: number; lng: number; radius: number };

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Reads one coordinate. A `google.maps.LatLng` has methods, and its class can
 * use private fields, which throw when `this` is a Vue reactive proxy, so the
 * method is called on the raw object. A literal is read through the given
 * object, so a watcher that reads it tracks a mutated reactive object.
 */
function readCoordinate(center: Record<string, unknown>, key: 'lat' | 'lng') {
  const raw = toRaw(center);

  return typeof raw[key] === 'function'
    ? (raw[key] as () => unknown).call(raw)
    : center[key];
}

/**
 * Reads the coordinates of a `google.maps.LatLng` or a `LatLngLiteral`.
 * A method that throws makes the center invalid.
 */
function readCenter(center: unknown): { lat: number; lng: number } | undefined {
  if (!isObject(center)) {
    return undefined;
  }

  let lat: unknown;
  let lng: unknown;

  try {
    lat = readCoordinate(center, 'lat');
    lng = readCoordinate(center, 'lng');
  } catch {
    return undefined;
  }

  if (!isFiniteNumber(lat) || !isFiniteNumber(lng) || lat < -90 || lat > 90) {
    return undefined;
  }

  return { lat, lng };
}

/**
 * Reads and validates the value of the `nearby` prop.
 *
 * - `null` and `undefined` mean that there is no limit.
 * - A radius that is not a finite number above 0, or a center that is not a
 *   valid `LatLng` or `LatLngLiteral`, is invalid.
 *
 * @internal
 */
export function readNearby(value: unknown): TNearbyReading {
  if (value == null) {
    return { status: 'none' };
  }

  if (!isObject(value)) {
    return {
      status: 'invalid',
      reason: 'it is not an object like { center, radius }',
    };
  }

  const center = readCenter(value.center);

  if (!center) {
    return {
      status: 'invalid',
      reason:
        '"center" is missing or it is not a google.maps.LatLng or a LatLngLiteral with finite numbers',
    };
  }

  if (!isFiniteNumber(value.radius) || value.radius <= 0) {
    return {
      status: 'invalid',
      reason: '"radius" must be a finite number of metres greater than 0',
    };
  }

  return { status: 'valid', ...center, radius: value.radius };
}

/** @internal */
export function nearbyKey(
  reading: Extract<TNearbyReading, { status: 'valid' }>,
): string {
  return `${String(reading.lat)}|${String(reading.lng)}|${String(reading.radius)}`;
}

/**
 * The warning shown once when `nearby` is invalid.
 *
 * @internal
 */
export function invalidNearbyMessage(reason: string): string {
  return `[GmapVue] GmvAutocomplete: the "nearby" prop was ignored because ${reason}. Expected { center: google.maps.LatLng | google.maps.LatLngLiteral, radius: number }, with the radius in metres.`;
}

/**
 * The rectangle that contains the circle, calculated by Google Maps.
 *
 * @internal
 */
export async function getNearbyBounds(
  reading: Extract<TNearbyReading, { status: 'valid' }>,
): Promise<google.maps.LatLngBounds> {
  const { Circle } = await google.maps.importLibrary('maps');

  if (typeof Circle !== 'function') {
    throw new Error('google.maps.Circle is undefined.');
  }

  const bounds = new Circle({
    center: { lat: reading.lat, lng: reading.lng },
    radius: reading.radius,
  }).getBounds();

  if (!bounds) {
    throw new Error('google.maps.Circle could not calculate its bounds.');
  }

  return bounds;
}
