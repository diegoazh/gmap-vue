<script lang="ts" setup>
import {
  bindGoogleMapsEventsToVueEventsOnSetup,
  bindPropsWithGoogleMapsSettersAndGettersOnSetup,
  findParentInstanceByName,
  getComponentEventsConfig,
  getComponentPropsConfig,
  getPropsValuesWithoutOptionsProp,
  useComponentPromiseFactory,
  useDestroyPromisesOnUnmounted,
  usePluginOptions,
} from '@/composables';
import { rejectComponentPromise } from '@/composables/component-failure';
import type { IHeatmapLayerVueComponentProps } from '@/interfaces';
import type {
  ILegacyHeatmapLayer,
  ILegacyWeightedLocation,
  TLegacyHeatmapLayerConstructor,
} from '@/types';
import { $heatmapLayerPromise } from '@/keys';
import { inject, onUnmounted, provide, watch } from 'vue';

/**
 * HeatmapLayer component
 * @displayName GmvHeatmapLayer
 * @see [source code](/guide/heatmap-layer.html#source-code)
 * @see [Official documentation](https://developers.google.com/maps/documentation/javascript/heatmaplayer)
 * @see [Official reference](https://developers.google.com/maps/documentation/javascript/reference/visualization#HeatmapLayer)
 */

/*******************************************************************************
 * DEFINE COMPONENT PROPS
 ******************************************************************************/
const props = withDefaults(
  defineProps<{
    data?:
      | (google.maps.LatLng | ILegacyWeightedLocation)[]
      | google.maps.MVCArray<google.maps.LatLng | ILegacyWeightedLocation>;
    dissipating?: boolean;
    gradient?: string[];
    maxIntensity?: number;
    opacity?: number;
    number?: number;
    heatmapKey?: string;
    mapKey?: string;
    options?: Record<string, unknown>;
  }>(),
  {
    opacity: 0.6,
    data: undefined,
    dissipating: undefined,
    gradient: undefined,
    maxIntensity: undefined,
    number: undefined,
    heatmapKey: undefined,
    mapKey: undefined,
    options: undefined,
  },
);

/*******************************************************************************
 * TEMPLATE REF, ATTRIBUTES, EMITTERS AND SLOTS
 ******************************************************************************/
const emits = defineEmits<{
  data_changed: [
    value:
      | google.maps.MVCArray<google.maps.LatLng | ILegacyWeightedLocation>
      | (google.maps.LatLng | ILegacyWeightedLocation)[],
  ];
}>();

/*******************************************************************************
 * INJECT
 ******************************************************************************/
const mapPromise = props.mapKey
  ? inject<Promise<google.maps.Map | undefined>>(props.mapKey)
  : (findParentInstanceByName('map-layer')?.exposed?.mapPromise as Promise<
      google.maps.Map | undefined
    >);

if (!mapPromise) {
  throw new Error('The map promise was not built');
}

/*******************************************************************************
 * PROVIDE
 ******************************************************************************/
const { promiseDeferred: heatmapLayerPromiseDeferred, promise } =
  useComponentPromiseFactory(props.heatmapKey ?? $heatmapLayerPromise);
provide(props.heatmapKey ?? $heatmapLayerPromise, promise);

/*******************************************************************************
 * HEATMAP
 ******************************************************************************/
// eslint-disable-next-line vue/component-definition-name-casing
defineOptions({ name: 'heatmap-layer' });
const excludedEvents = usePluginOptions()?.excludeEventsOnAllComponents?.();
const heatmapLayerUnavailableMessage =
  '[GmapVue] The Google Maps JavaScript API HeatmapLayer is unavailable. ' +
  'Google removed HeatmapLayer in Maps JavaScript API v3.65; v3.64 is the last version where it works. ' +
  'Use the HeatmapLayer from deck.gl instead, or pin the Maps version to 3.64.';

const createHeatmapLayerUnavailableError = (cause?: unknown) => {
  const error = new Error(heatmapLayerUnavailableMessage);
  error.name = 'GmapVueHeatmapLayerUnavailableError';

  if (cause !== undefined) {
    (error as Error & { cause?: unknown }).cause = cause;
  }

  return error;
};

mapPromise
  .then(async (mapInstance) => {
    if (!mapInstance) {
      throw new Error('the map instance is not defined');
    }

    const heatmapLayerOptions: IHeatmapLayerVueComponentProps & {
      map: google.maps.Map;
      [key: string]: unknown;
    } = {
      map: mapInstance,
      ...getPropsValuesWithoutOptionsProp(props),
      ...props.options,
    };

    const { HeatmapLayer } = (await google.maps.importLibrary(
      'visualization',
    )) as unknown as Partial<{
      HeatmapLayer: TLegacyHeatmapLayerConstructor;
    }>;

    if (!HeatmapLayer) {
      throw createHeatmapLayerUnavailableError();
    }

    let heatMapLayer: ILegacyHeatmapLayer;
    try {
      heatMapLayer = new HeatmapLayer(heatmapLayerOptions);
    } catch (error: unknown) {
      throw createHeatmapLayerUnavailableError(error);
    }

    const heatmapLayerPropsConfig = getComponentPropsConfig('GmvHeatmapLayer');
    const heatmapLayerEventsConfig = getComponentEventsConfig(
      'GmvHeatmapLayer',
      'auto',
    );

    bindPropsWithGoogleMapsSettersAndGettersOnSetup(
      heatmapLayerPropsConfig,
      heatMapLayer,
      emits as (ev: string, value: unknown) => void,
      props,
    );

    bindGoogleMapsEventsToVueEventsOnSetup(
      heatmapLayerEventsConfig,
      heatMapLayer,
      emits as (ev: string, value: unknown) => void,
      excludedEvents,
    );

    if (!heatmapLayerPromiseDeferred.resolve) {
      throw new Error('heatmapLayerPromiseDeferred.resolve is undefined');
    }

    heatmapLayerPromiseDeferred.resolve(heatMapLayer);
  })
  .catch((error: unknown) => {
    rejectComponentPromise(heatmapLayerPromiseDeferred, error, promise);
  });

/*******************************************************************************
 * COMPUTED
 ******************************************************************************/

/*******************************************************************************
 * METHODS
 ******************************************************************************/

/*******************************************************************************
 * WATCHERS
 ******************************************************************************/
watch(
  () => props.data,
  async (value, oldValue) => {
    const heatMapLayer = await promise.catch(() => undefined);

    if (heatMapLayer) {
      if (value && value !== oldValue) {
        heatMapLayer.setData(value);
        emits('data_changed', value);
      }
    }
  },
);

/*******************************************************************************
 * HOOKS
 ******************************************************************************/
onUnmounted(async () => {
  const heatMapLayer = await promise.catch(() => undefined);
  heatMapLayer?.setMap(null);
  useDestroyPromisesOnUnmounted(props.heatmapKey ?? $heatmapLayerPromise);
});
/*******************************************************************************
 * RENDERS
 ******************************************************************************/

/*******************************************************************************
 * EXPOSE
 ******************************************************************************/
defineExpose({ heatmapLayerPromise: promise });
</script>
