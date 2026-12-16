/**
 * Pure helpers behind `GmvPlaceAutocomplete`.
 */
import { toRaw } from 'vue';

/**
 * The props that are options of `google.maps.places.PlaceAutocompleteElement`.
 * `fields`, `options` and the key are not options of the element.
 *
 * @internal
 */
export const PLACE_AUTOCOMPLETE_OPTION_KEYS = [
  'locationBias',
  'locationRestriction',
  'includedRegionCodes',
  'includedPrimaryTypes',
  'requestedLanguage',
  'requestedRegion',
  'origin',
  'unitSystem',
  'placeholder',
  'name',
  'description',
  'maxlength',
  'disabled',
  'readonly',
  'noClearButton',
  'noInputIcon',
  'futureOpeningBusinessesIncluded',
  'pureServiceAreaBusinessesIncluded',
] as const;

/** @internal */
export type TPlaceAutocompleteOptionKey =
  (typeof PLACE_AUTOCOMPLETE_OPTION_KEYS)[number];

const MAX_DEPTH = 6;

/**
 * A plain copy of the data of a value, to compare values and to track them
 * with Vue. It reads through the reactive proxies, so a watcher that calls it
 * tracks the mutation of a reactive object. Google objects (`LatLng`,
 * `LatLngBounds`, `Circle`) are read through their own methods, never walked,
 * because their internals are big and can be circular. `null` and `undefined`
 * are the same value: no value.
 *
 * @internal
 */
export function snapshotOf(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (depth > MAX_DEPTH) {
    return null;
  }

  if (Array.isArray(value)) {
    return value.map((item) => snapshotOf(item, depth + 1));
  }

  // a method of a class with private fields throws when `this` is a proxy
  const raw = toRaw(value) as Record<string, unknown>;

  try {
    if (typeof raw.toJSON === 'function') {
      return snapshotOf((raw.toJSON as () => unknown).call(raw), depth + 1);
    }

    if (typeof raw.lat === 'function' && typeof raw.lng === 'function') {
      return {
        lat: (raw.lat as () => unknown).call(raw),
        lng: (raw.lng as () => unknown).call(raw),
      };
    }

    if (
      typeof raw.getCenter === 'function' &&
      typeof raw.getRadius === 'function'
    ) {
      return {
        center: snapshotOf(
          (raw.getCenter as () => unknown).call(raw),
          depth + 1,
        ),
        radius: (raw.getRadius as () => unknown).call(raw),
      };
    }
  } catch {
    return null;
  }

  const record = value as Record<string, unknown>;

  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .map((key) => [key, snapshotOf(record[key], depth + 1)]),
  );
}

/**
 * The value as Google must receive it: without Vue's proxies. A class with
 * private fields (`LatLng`, `LatLngBounds`, `Circle`) throws when `this` is a
 * proxy, also when it is inside a plain object such as `{ center, radius }`.
 * Plain objects and arrays are copied, anything else is given as it is.
 *
 * @internal
 */
export function unwrapValue(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  const raw = toRaw(value);

  if (depth > MAX_DEPTH) {
    return raw;
  }

  if (Array.isArray(raw)) {
    return raw.map((item: unknown) => unwrapValue(item, depth + 1));
  }

  const prototype = Object.getPrototypeOf(raw) as unknown;

  if (prototype === Object.prototype || prototype === null) {
    return Object.fromEntries(
      Object.entries(raw).map(([key, item]) => [
        key,
        unwrapValue(item, depth + 1),
      ]),
    );
  }

  return raw;
}
