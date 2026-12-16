/**
 * Legacy Google Maps types owned by GmapVue.
 *
 * Recent releases of `@types/google.maps` (3.65+ in the Maps JavaScript API,
 * 3.67+ in the typings) emptied or removed the Drawing and Heatmap
 * declarations, because Google removed `DrawingManager` and `HeatmapLayer`
 * from the Maps JavaScript API. GmapVue still ships components for them, so
 * the shapes that were published in `@types/google.maps@3.58.1` are declared
 * here, inside the library, instead of augmenting the global `google.maps`
 * namespace (which would leak into the typings of the consumer's project).
 *
 * Every declaration only depends on types that exist in both old and new
 * versions of `@types/google.maps`, and each one is structurally identical to
 * the 3.58.1 declaration with the same name, so values typed with the original
 * `google.maps.*` declarations stay assignable to these ones.
 */

/**
 * Options for the rendering of the drawing control.
 * @see https://developers.google.com/maps/documentation/javascript/reference/drawing#DrawingControlOptions
 */
export interface ILegacyDrawingControlOptions {
  /**
   * The drawing modes to display in the drawing control, in the order in
   * which they are to be displayed. The hand icon (which corresponds to the
   * `null` drawing mode) is always available and is not to be specified in
   * this array.
   */
  drawingModes?: google.maps.drawing.OverlayType[] | null;
  /**
   * Position id. Used to specify the position of the control on the map.
   * @defaultValue `google.maps.ControlPosition.TOP_LEFT`
   */
  position?: google.maps.ControlPosition | null;
}

/**
 * Options for the drawing manager.
 * @see https://developers.google.com/maps/documentation/javascript/reference/drawing#DrawingManagerOptions
 */
export interface ILegacyDrawingManagerOptions {
  /** Options to apply to any new circles created with this manager. */
  circleOptions?: google.maps.CircleOptions | null;
  /**
   * The enabled/disabled state of the drawing control.
   * @defaultValue `true`
   */
  drawingControl?: boolean | null;
  /** The display options for the drawing control. */
  drawingControlOptions?: ILegacyDrawingControlOptions | null;
  /**
   * The drawing mode, which defines the type of overlay to be added on the
   * map. `null` means that clicks do not draw anything.
   */
  drawingMode?: google.maps.drawing.OverlayType | null;
  /** The map to which the drawing manager is attached. */
  map?: google.maps.Map | null;
  /** Options to apply to any new markers created with this manager. */
  markerOptions?: google.maps.MarkerOptions | null;
  /** Options to apply to any new polygons created with this manager. */
  polygonOptions?: google.maps.PolygonOptions | null;
  /** Options to apply to any new polylines created with this manager. */
  polylineOptions?: google.maps.PolylineOptions | null;
  /** Options to apply to any new rectangles created with this manager. */
  rectangleOptions?: google.maps.RectangleOptions | null;
}

/**
 * The properties of an `overlaycomplete` event on a drawing manager.
 * @see https://developers.google.com/maps/documentation/javascript/reference/drawing#OverlayCompleteEvent
 */
export interface ILegacyOverlayCompleteEvent {
  /** The completed overlay. */
  overlay:
    | google.maps.Marker
    | google.maps.Polygon
    | google.maps.Polyline
    | google.maps.Rectangle
    | google.maps.Circle;
  /** The completed overlay's type. */
  type: google.maps.drawing.OverlayType;
}

/**
 * Instance side of `google.maps.drawing.DrawingManager` as it was typed in
 * `@types/google.maps@3.58.1`.
 * @see https://developers.google.com/maps/documentation/javascript/reference/drawing#DrawingManager
 */
export interface ILegacyDrawingManager extends google.maps.MVCObject {
  /** Returns the drawing mode. */
  getDrawingMode: () => google.maps.drawing.OverlayType | null;
  /** Returns the map to which the drawing manager is attached. */
  getMap: () => google.maps.Map | null;
  /** Changes the drawing mode. `null` lets the user interact with the map. */
  setDrawingMode: (drawingMode: google.maps.drawing.OverlayType | null) => void;
  /** Attaches the drawing manager to the specified map. */
  setMap: (map: google.maps.Map | null) => void;
  /** Sets the drawing manager options. */
  setOptions: (options: ILegacyDrawingManagerOptions | null) => void;
}

/** Constructor side of the legacy drawing manager. */
export type TLegacyDrawingManagerConstructor = new (
  options?: ILegacyDrawingManagerOptions | null,
) => ILegacyDrawingManager;

/**
 * A data point entry for a heatmap: a geographical data point with a weight.
 * @see https://developers.google.com/maps/documentation/javascript/reference/visualization#WeightedLocation
 */
export interface ILegacyWeightedLocation {
  /** The location of the data point. */
  location: google.maps.LatLng | null;
  /** The weighting value of the data point. */
  weight: number;
}

/**
 * The properties that can be set on a heatmap layer.
 * @see https://developers.google.com/maps/documentation/javascript/reference/visualization#HeatmapLayerOptions
 */
export interface ILegacyHeatmapLayerOptions {
  /** The data points to display. */
  data?:
    | google.maps.MVCArray<google.maps.LatLng | ILegacyWeightedLocation>
    | null
    | (google.maps.LatLng | ILegacyWeightedLocation)[];
  /** Specifies whether heatmaps dissipate on zoom. */
  dissipating?: boolean | null;
  /** The color gradient of the heatmap, as an array of CSS color strings. */
  gradient?: string[] | null;
  /** The map on which to display the layer. */
  map?: google.maps.Map | null;
  /** The maximum intensity of the heatmap. */
  maxIntensity?: number | null;
  /**
   * The opacity of the heatmap, expressed as a number between 0 and 1.
   * @defaultValue `0.6`
   */
  opacity?: number | null;
  /** The radius of influence for each data point, in pixels. */
  radius?: number | null;
}

/**
 * Instance side of `google.maps.visualization.HeatmapLayer` as it was typed in
 * `@types/google.maps@3.58.1`.
 * @see https://developers.google.com/maps/documentation/javascript/reference/visualization#HeatmapLayer
 */
export interface ILegacyHeatmapLayer extends google.maps.MVCObject {
  /** Returns the data points currently displayed by this heatmap. */
  getData: () => google.maps.MVCArray<
    google.maps.LatLng | ILegacyWeightedLocation
  >;
  /** Returns the map on which the heatmap is rendered. */
  getMap: () => google.maps.Map | undefined;
  /** Sets the data points to be displayed by this heatmap. */
  setData: (
    data:
      | google.maps.MVCArray<google.maps.LatLng | ILegacyWeightedLocation>
      | (google.maps.LatLng | ILegacyWeightedLocation)[],
  ) => void;
  /** Renders the heatmap on the map, or removes it when `null`. */
  setMap: (map: google.maps.Map | null) => void;
  /** Sets the heatmap options. */
  setOptions: (options: ILegacyHeatmapLayerOptions | null) => void;
}

/** Constructor side of the legacy heatmap layer. */
export type TLegacyHeatmapLayerConstructor = new (
  options?: ILegacyHeatmapLayerOptions | null,
) => ILegacyHeatmapLayer;
