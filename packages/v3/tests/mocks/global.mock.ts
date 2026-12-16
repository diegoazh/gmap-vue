import { vi } from 'vitest';

export type MockComponentConstructorWithHTML = (
  html?: HTMLElement,
  options?: Record<string, unknown>,
) => void;
export type MockComponentConstructorWithoutHTML = (
  options?: Record<string, unknown>,
) => void;

export const valueMocks = {
  place: { lat: 1, lng: 1 },
  center: { lat: 2, lng: 2 },
  zoom: 4,
  bounds: { lat: 3, lng: 3 },
};

export const autocompleteValues: {
  input?: unknown;
  options?: Record<string, unknown>;
  placeChanged?: () => void;
  setComponentRestrictions: ReturnType<typeof vi.fn>;
  setBounds: ReturnType<typeof vi.fn>;
  setOptions: ReturnType<typeof vi.fn>;
} = {
  input: undefined,
  options: undefined,
  placeChanged: undefined,
  setComponentRestrictions: vi.fn(),
  setBounds: vi.fn(),
  setOptions: vi.fn(),
};

/** What the mocked `google.maps.Circle#getBounds()` returns for a circle. */
export const circleBoundsOf = (
  options?: Record<string, unknown>,
): { circle: { center: unknown; radius: unknown } } => ({
  circle: { center: options?.center, radius: options?.radius },
});

export const circleBoundsValues: {
  /** the options of every `new google.maps.Circle()` made without a map */
  created: Record<string, unknown>[];
} = { created: [] };

/**
 * The mocked `google.maps.places.PlaceAutocompleteElement`. The real one is a
 * custom element with a closed shadow root and a property per option; the mock
 * is a `gmp-place-autocomplete` element with the same properties.
 */
export const placeAutocompleteValues: {
  options?: Record<string, unknown>;
  element?: HTMLElement & Record<string, unknown>;
  /** every property that was set on the element, in order, after creation */
  sets: [string, unknown][];
  /** the property whose setter throws, like Google does with an invalid value */
  throwOn?: string;
  /** the places that `toPlace()` returned */
  places: {
    id: string;
    fetchFields: ReturnType<typeof vi.fn>;
  }[];
  /** what `fetchFields` does, `undefined` resolves with the place */
  fetchFields?: (request: { fields: string[] }) => Promise<unknown>;
} = { sets: [], places: [] };

export const PLACE_AUTOCOMPLETE_MOCK_KEYS = [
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
];

/**
 * Vue renders the tag, so the mock is a real custom element, like Google's:
 * `document.createElement` and `new` give the same class, with a property per
 * option that records what is set and can throw like Google's setters.
 */
export class PlaceAutocompleteMockElement extends HTMLElement {
  constructor(options?: Record<string, unknown>) {
    super();
    const store: Record<string, unknown> = { ...options };
    placeAutocompleteValues.options = options;
    placeAutocompleteValues.element = this as HTMLElement &
      Record<string, unknown>;
    placeAutocompleteValues.sets = [];

    for (const key of PLACE_AUTOCOMPLETE_MOCK_KEYS) {
      Object.defineProperty(this, key, {
        configurable: true,
        get: () => store[key] ?? null,
        set: (value: unknown) => {
          if (placeAutocompleteValues.throwOn === key) {
            throw new Error(`invalid value for ${key}`);
          }
          store[key] = value;
          placeAutocompleteValues.sets.push([key, value]);
        },
      });
    }
  }
}

if (!customElements.get('gmp-place-autocomplete')) {
  customElements.define('gmp-place-autocomplete', PlaceAutocompleteMockElement);
}

export const mapValues: {
  input?: unknown;
  options?: Record<string, unknown>;
  centerChanged?: () => void;
  zoomChanged?: () => void;
  boundsChanged?: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mapInstance?: any;
} = {
  input: undefined,
  options: undefined,
  centerChanged: undefined,
  zoomChanged: undefined,
  boundsChanged: undefined,
  mapInstance: undefined,
};

export const markerValues: {
  input?: unknown;
  options?: Record<string, unknown>;
  updatePosition?: (event?: google.maps.MapMouseEvent) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  markerInstance?: any;
} = {
  input: undefined,
  options: undefined,
  updatePosition: undefined,
  markerInstance: undefined,
};

export const circleValues: {
  options?: Record<string, unknown>;
} = {
  options: undefined,
};

export const clusterValues: {
  options?: Record<string, unknown>;
  failWith?: Error;
} = {
  options: undefined,
  failWith: undefined,
};

export const drawingValues: {
  options?: Record<string, unknown>;
} = {
  options: undefined,
};

export const heatmapValues: {
  options?: Record<string, unknown>;
} = {
  options: undefined,
};

export const infoWindowValues: {
  options?: Record<string, unknown>;
  close?: ReturnType<typeof vi.fn>;
  open?: ReturnType<typeof vi.fn>;
  setContent?: ReturnType<typeof vi.fn>;
  setPosition?: ReturnType<typeof vi.fn>;
} = {
  options: undefined,
  close: undefined,
  open: undefined,
  setContent: undefined,
  setPosition: undefined,
};

export const kmlLayerValues: {
  options?: Record<string, unknown>;
} = {
  options: undefined,
};

export const polygonValues: {
  options?: Record<string, unknown>;
} = {
  options: undefined,
};

export const polylineValues: {
  options?: Record<string, unknown>;
} = {
  options: undefined,
};

export const rectangleValues: {
  options?: Record<string, unknown>;
} = {
  options: undefined,
};

export const streetViewValues: {
  html?: HTMLElement;
  options?: Record<string, unknown>;
  setPosition?: ReturnType<typeof vi.fn>;
} = {
  html: undefined,
  options: undefined,
  setPosition: undefined,
};

export const googleMock = {
  maps: {
    importLibrary: (
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      _name?: string,
    ): {
      Autocomplete: MockComponentConstructorWithHTML;
      PlaceAutocompleteElement: typeof PlaceAutocompleteMockElement;
      Map: MockComponentConstructorWithHTML;
      AdvancedMarkerElement: MockComponentConstructorWithoutHTML;
      Circle: MockComponentConstructorWithoutHTML;
      DrawingManager: MockComponentConstructorWithoutHTML;
      HeatmapLayer: MockComponentConstructorWithoutHTML;
      InfoWindow: MockComponentConstructorWithoutHTML;
      KmlLayer: MockComponentConstructorWithoutHTML;
      Polygon: MockComponentConstructorWithoutHTML;
      Polyline: MockComponentConstructorWithoutHTML;
      Rectangle: MockComponentConstructorWithoutHTML;
      StreetViewPanorama: MockComponentConstructorWithHTML;
    } => ({
      Autocomplete: function (
        html?: HTMLElement,
        options?: Record<string, unknown>,
      ) {
        autocompleteValues.input = html;
        autocompleteValues.options = options;
        this.getPlace = vi.fn().mockReturnValue(valueMocks.place);
        this.setComponentRestrictions =
          autocompleteValues.setComponentRestrictions;
        this.setBounds = autocompleteValues.setBounds;
        this.setOptions = autocompleteValues.setOptions;
        this.addListener = (name: string, cbk: () => void) => {
          if (name === 'place_changed') {
            autocompleteValues.placeChanged = cbk;
          }
        };
      },
      PlaceAutocompleteElement: PlaceAutocompleteMockElement,
      Map: function (html?: HTMLElement, options?: Record<string, unknown>) {
        mapValues.input = html;
        mapValues.options = options;
        this.getCenter = vi.fn().mockReturnValue(valueMocks.center);
        this.setCenter = vi.fn();
        this.getZoom = vi.fn().mockReturnValue(valueMocks.zoom);
        this.setZoom = vi.fn();
        this.getBounds = vi.fn().mockReturnValue(valueMocks.bounds);
        this.getDiv = vi.fn();
        mapValues.mapInstance = this;
        this.addListener = (name: string, cbk: () => void) => {
          if (name === 'center_changed') {
            mapValues.centerChanged = cbk;
          }
          if (name === 'zoom_changed') {
            mapValues.zoomChanged = cbk;
          }
          if (name === 'bounds_changed') {
            mapValues.boundsChanged = cbk;
          }
        };
      },
      AdvancedMarkerElement: function (options?: Record<string, unknown>) {
        markerValues.options = options;
        this.position = options?.position ?? null;
        markerValues.markerInstance = this;
        this.addListener = (
          name: string,
          cbk: (event?: google.maps.MapMouseEvent) => void,
        ) => {
          if (name === 'dragend') {
            markerValues.updatePosition = cbk;
          }
        };
      },
      Circle: function (options?: Record<string, unknown>) {
        circleValues.options = options;
        circleBoundsValues.created.push({ ...options });
        this.getBounds = () => circleBoundsOf(options);
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
      },
      DrawingManager: function (options?: Record<string, unknown>) {
        drawingValues.options = options;
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
        this.setDrawingMode = vi.fn();
      },
      HeatmapLayer: function (options?: Record<string, unknown>) {
        heatmapValues.options = options;
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
      },
      InfoWindow: function (options?: Record<string, unknown>) {
        infoWindowValues.options = options;
        infoWindowValues.close = vi.fn();
        infoWindowValues.open = vi.fn();
        infoWindowValues.setContent = vi.fn();
        infoWindowValues.setPosition = vi.fn();
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
        this.close = infoWindowValues.close;
        this.open = infoWindowValues.open;
        this.setContent = infoWindowValues.setContent;
        this.setPosition = infoWindowValues.setPosition;
      },
      KmlLayer: function (options?: Record<string, unknown>) {
        kmlLayerValues.options = options;
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
      },
      Polygon: function (options?: Record<string, unknown>) {
        polygonValues.options = options;
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
      },
      Polyline: function (options?: Record<string, unknown>) {
        polylineValues.options = options;
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
      },
      Rectangle: function (options?: Record<string, unknown>) {
        rectangleValues.options = options;
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
      },
      StreetViewPanorama: function (
        html?: HTMLElement,
        options?: Record<string, unknown>,
      ) {
        streetViewValues.html = html;
        streetViewValues.options = options;
        streetViewValues.setPosition = vi.fn();
        this.setPosition = streetViewValues.setPosition;
        this.addListener = () => {
          return undefined;
        };
        this.setMap = vi.fn();
      },
    }),
    drawing: {
      OverlayType: {
        MARKER: 'MARKER',
        CIRCLE: 'CIRCLE',
        POLYGON: 'POLYGON',
      },
    },
    ControlPosition: { TOP_CENTER: 'TOP_CENTER' },
  },
};
