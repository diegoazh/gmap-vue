import type { PromiseDeferred } from '@/interfaces';

/**
 * Message used when the Google Maps API promise cannot be obtained, e.g. the
 * plugin was not installed.
 *
 * @internal
 */
export const GOOGLE_MAPS_API_UNAVAILABLE_MESSAGE =
  '[GmapVue] The Google Maps API promise is not available. ' +
  'Install the GmapVue plugin before mounting the component.';

/**
 * Errors that a GmapVue component already reported with `console.error`.
 * Only Error objects are remembered: a primitive reason has no identity, so
 * remembering it would hide later, unrelated failures with the same text, and
 * each component that receives one reports it.
 * A component that fails because of one of them inherits the failure instead
 * of reporting it again.
 */
const reportedFailures = new WeakSet<Error>();

/**
 * Tells if a component already reported this error.
 *
 * @internal
 */
export function hasBeenReported(error: unknown): boolean {
  return error instanceof Error && reportedFailures.has(error);
}

/**
 * An `Error` for any reason: an Error is returned as it is, other reasons are
 * wrapped in an Error that keeps them as `cause`.
 *
 * @internal
 */
export function toError(reason: unknown): Error {
  return reason instanceof Error
    ? reason
    : Object.assign(new Error(String(reason)), { cause: reason });
}

/**
 * Settles the promise of a component when its setup fails: rejects with the
 * original error. A reason that is not an Error is wrapped in an Error that
 * keeps it as `cause`.
 *
 * The first component that fails with an error reports it with
 * `console.error`. With `reportGlobally`, that first report also raises one
 * unhandled rejection even if other components handle the promise. A
 * component that inherits an error that was already
 * reported (for example, a child of a map that failed) still rejects with it,
 * but neither logs it again nor raises its own unhandled rejection: it
 * attaches a no-op handler to its promise.
 *
 * @internal
 */
export function rejectComponentPromise<T>(
  deferred: PromiseDeferred<T>,
  reason: unknown,
  promise?: Promise<T | undefined>,
  reportGlobally = false,
): void {
  const error = toError(reason);

  if (reportedFailures.has(error)) {
    promise?.catch(() => undefined);
  } else {
    reportedFailures.add(error);
    console.error(error.message);

    if (reportGlobally) {
      // Components that others chain on (map, cluster, marker) have handlers
      // attached by their children, which would hide the failure from the
      // global `unhandledrejection` monitoring. Mark their own promise as
      // handled and raise exactly one unhandled rejection instead.
      promise?.catch(() => undefined);
      void Promise.reject(error);
    }
  }

  deferred.reject?.(error);
}

/**
 * Returns the promise of the Google Maps API loader, or settles the component
 * promise as failed and returns `undefined` when the loader is missing or
 * throws.
 *
 * @internal
 */
export function getGoogleMapsApiPromiseOrReject<T>(
  deferred: PromiseDeferred<T>,
  getGoogleMapsApiPromise: () => Promise<unknown> | undefined,
  promise?: Promise<T | undefined>,
  reportGlobally = false,
): Promise<unknown> | undefined {
  try {
    const googleMapsApiPromise = getGoogleMapsApiPromise();

    if (!googleMapsApiPromise) {
      throw new Error(GOOGLE_MAPS_API_UNAVAILABLE_MESSAGE);
    }

    return googleMapsApiPromise;
  } catch (error: unknown) {
    rejectComponentPromise(deferred, error, promise, reportGlobally);
    return undefined;
  }
}
