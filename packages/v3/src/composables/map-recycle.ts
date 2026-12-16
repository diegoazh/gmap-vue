import { $recyclePrefix } from '@/keys';
import type { IGoogleRecycleObject } from '@/types';

/**
 * Prefix of the key, in `window`, of the maps that are free and are not the
 * one that is kept in the record `window[recycleKey]`.
 */
const $freePrefix = '__gmcfree__';

type TRecycleWindow = Record<string, unknown>;

function freeKeyOf(recycleKey: string): string {
  return `${$freePrefix}${recycleKey.slice($recyclePrefix.length)}`;
}

/**
 * Takes a map that an unmounted map left free, if there is one. A map is taken
 * by only one component: it is not free any more after this call.
 *
 * `window[recycleKey]` keeps its shape (`map` and `div`) and is the record of
 * the first map of the key. Its `div` is there only while that map is free.
 *
 * @internal
 */
export function takeFreeMap(
  recycleKey: string,
): IGoogleRecycleObject | undefined {
  const recycleWindow = window as unknown as TRecycleWindow;
  const record = recycleWindow[recycleKey] as IGoogleRecycleObject | undefined;

  if (record?.div) {
    recycleWindow[recycleKey] = { map: record.map };

    return { map: record.map, div: record.div };
  }

  return (
    recycleWindow[freeKeyOf(recycleKey)] as IGoogleRecycleObject[] | undefined
  )?.shift();
}

/**
 * Keeps the record of the key for the first map that is created. A map that is
 * created while another one has the same key does not take it.
 *
 * @internal
 */
export function keepMapRecord(recycleKey: string, map: google.maps.Map): void {
  const recycleWindow = window as unknown as TRecycleWindow;

  recycleWindow[recycleKey] ??= { map };
}

/**
 * Leaves the div of an unmounted map free, so another map can use it. The
 * record of the key keeps the div of its own map only.
 *
 * @internal
 */
export function leaveFreeMap(
  recycleKey: string,
  map: google.maps.Map,
  div: HTMLElement,
): void {
  const recycleWindow = window as unknown as TRecycleWindow;
  const record = recycleWindow[recycleKey] as IGoogleRecycleObject | undefined;

  if (!record || record.map === map) {
    recycleWindow[recycleKey] = { map, div };

    return;
  }

  const freeKey = freeKeyOf(recycleKey);
  const free =
    (recycleWindow[freeKey] as IGoogleRecycleObject[] | undefined) ?? [];
  free.push({ map, div });
  recycleWindow[freeKey] = free;
}
