import type { Emitter, EventType } from 'mitt';
import mitt from 'mitt';
import { nextTick, onScopeDispose, ref, watch } from 'vue';

const defaultResizeBus = mitt();
/** The bus of the last map that was set up. */
const currentResizeBus = ref<Emitter<Record<EventType, unknown>> | undefined>();
/** The resize function of the last map that was set up. */
let lastResizeFn: (() => void) | undefined;

/**
 * Makes a map listen to `resize` on its own bus: `props.resizeBus` or, when
 * there is none, the default bus. When the event arrives, the map runs
 * `resizeFn` once after `nextTick`. When the prop changes, the map leaves the
 * old bus and joins the new one.
 *
 * It must run inside the effect scope of the map (`useListenerDisposer().run`)
 * so that the map leaves its bus, with `off(event, handler)` and nothing else,
 * when that scope stops. An event that waits for `nextTick` then does nothing.
 *
 * @param {Object} props - The Vue props of MapLayer component
 * @param {() => void} resizeFn - The resize function of the map
 *
 * @internal
 */
export function onMountedResizeBusHook(
  props: { resizeBus?: Emitter<Record<EventType, unknown>> },
  resizeFn: () => void,
) {
  let bus: Emitter<Record<EventType, unknown>> | undefined;
  let isActive = true;

  const delayedResize = (): void => {
    nextTick()
      .then(() => {
        if (isActive) {
          resizeFn();
        }
      })
      .catch((error: unknown) => {
        console.error(error);
      });
  };

  const join = (next: Emitter<Record<EventType, unknown>> | undefined) => {
    bus?.off('resize', delayedResize);
    bus = next ?? defaultResizeBus;
    bus.on('resize', delayedResize);
    currentResizeBus.value = bus;
  };

  lastResizeFn = resizeFn;
  join(props.resizeBus);
  watch(() => props.resizeBus, join);

  onScopeDispose(() => {
    isActive = false;
    bus?.off('resize', delayedResize);
    bus = undefined;

    if (lastResizeFn === resizeFn) {
      lastResizeFn = undefined;
    }
  });
}

/**
 * Kept so that the exports do not change. A map leaves its bus when its effect
 * scope stops (see `onMountedResizeBusHook`), so this does nothing.
 *
 * @internal
 */
export function onUnmountedResizeBusHook() {
  // nothing to do: the map already left its bus
}

/**
 * This function return the defaultResizeBus function
 *
 * @returns {() => void}
 *
 * @internal
 */
export function useDefaultResizeBus() {
  return defaultResizeBus;
}

const _resizeCallback = (): void => {
  lastResizeFn?.();
};

const _delayedResizeCallback = (): void => {
  nextTick()
    .then(_resizeCallback)
    .catch((error: unknown) => {
      console.error(error);
    });
};

/**
 * @typedef ResizeBus
 * @property {Ref} currentResizeBus The bus of the last map that was set up
 * @property {() => void} _resizeCallback Resizes the last map that was set up
 * @property {() => void} _delayedResizeCallback The same, after `nextTick`
 */
/**
 * this function returns the rezise bus functions
 *
 * @public
 * @returns {ResizeBus}
 */
export function useResizeBus() {
  return {
    currentResizeBus,
    _resizeCallback,
    _delayedResizeCallback,
  };
}
