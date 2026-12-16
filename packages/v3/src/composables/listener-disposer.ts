import { effectScope } from 'vue';

/**
 * Keeps what a component adds to a Google Maps object that lives longer than
 * the component (a map that is reused, a shape of the user), so that the
 * component can take away exactly that and nothing else.
 *
 * - Every listener is removed by its own handle (`MapsEventListener.remove()`),
 *   never with `clearInstanceListeners`, which would also remove the listeners
 *   of Google, of the user and of other components.
 * - The watchers that are created inside `run()` are stopped with it. A watcher
 *   that is created after an `await` has no active component instance, so Vue
 *   would not stop it when the component is unmounted.
 * - After `dispose()` nothing stays: a listener that is tracked later is
 *   removed at once and `run()` does not run its function.
 *
 * It must be created while the component setup runs.
 *
 * @internal
 */
export interface IListenerDisposer {
  /** Keeps the handle to remove it with `dispose()`. */
  track: (listener: google.maps.MapsEventListener | undefined) => void;
  /** Runs `fn` so that its watchers belong to this disposer. */
  run: (fn: () => void) => void;
  /** Removes every tracked listener once and stops the watchers. */
  dispose: () => void;
}

/**
 * Removes a listener by its own handle and goes on if that fails: the rest of
 * the clean up of a component (the other listeners, leaving the map free,
 * `setMap(null)`) must run anyway. A handle that is not there is skipped.
 * `handle.remove()` needs nothing else from `google.maps`, so it also works
 * with a partial mock of it.
 *
 * @internal
 */
export function removeListenerSafely(
  handle: google.maps.MapsEventListener | undefined,
): void {
  try {
    handle?.remove();
  } catch (error: unknown) {
    console.error(error);
  }
}

/** @internal */
export function useListenerDisposer(): IListenerDisposer {
  const scope = effectScope();
  let listeners: google.maps.MapsEventListener[] = [];
  let isDisposed = false;

  return {
    track(listener) {
      if (!listener) {
        return;
      }

      if (isDisposed) {
        removeListenerSafely(listener);
        return;
      }

      listeners.push(listener);
    },
    run(fn) {
      if (!isDisposed) {
        scope.run(fn);
      }
    },
    dispose() {
      isDisposed = true;
      scope.stop();

      const toRemove = listeners;
      listeners = [];
      toRemove.forEach(removeListenerSafely);
    },
  };
}
