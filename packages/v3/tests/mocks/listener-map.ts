/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return */
import { vi } from 'vitest';

export interface IFakeListener {
  event: string;
  fn: (...args: any[]) => void;
  remove: ReturnType<typeof vi.fn>;
}

/**
 * A Google Maps object that really keeps its listeners, so a test can count
 * them, fire them and see which of them `remove()` took away.
 */
export class FakeEmitter {
  private readonly all: IFakeListener[] = [];

  /** Makes `addListener` throw for this event, once (a failing setup). */
  failOn: string | undefined;

  /** Every listener that was ever added, also the removed ones. */
  readonly added: IFakeListener[] = [];

  addListener(event: string, fn: (...args: any[]) => void) {
    if (this.failOn === event) {
      this.failOn = undefined;
      throw new Error(`addListener failed for ${event}`);
    }

    const listener: IFakeListener = {
      event,
      fn,
      remove: vi.fn(() => {
        const index = this.all.indexOf(listener);

        if (index >= 0) {
          this.all.splice(index, 1);
        }
      }),
    };
    this.all.push(listener);
    this.added.push(listener);

    return listener;
  }

  /** The listeners that are on the object now. */
  count(event?: string): number {
    return this.all.filter((item) => !event || item.event === event).length;
  }

  emit(event: string, ...args: any[]): void {
    [...this.all]
      .filter((item) => item.event === event)
      .forEach((item) => {
        item.fn(...args);
      });
  }
}

export class FakeMap extends FakeEmitter {
  static instances: FakeMap[] = [];

  /** The next map that is created fails when it adds this event. */
  static failNextOn: string | undefined;

  div: HTMLElement;
  zoom: number | undefined;
  center: unknown;
  heading: number | undefined;
  tilt: number | undefined;
  mapTypeId: string | undefined = 'roadmap';
  readonly setCenterCalls: unknown[] = [];
  readonly setZoomCalls: unknown[] = [];

  constructor(div: HTMLElement | null, options: Record<string, any> = {}) {
    super();
    this.failOn = FakeMap.failNextOn;
    FakeMap.failNextOn = undefined;
    this.div = div ?? document.createElement('div');
    this.zoom = options.zoom;
    this.center = options.center;
    FakeMap.instances.push(this);
  }

  getDiv() {
    return this.div;
  }

  setOptions(options: Record<string, any>) {
    this.zoom = options.zoom ?? this.zoom;
  }

  getCenter() {
    return this.center;
  }

  setCenter(center: unknown) {
    this.setCenterCalls.push(center);
    this.center = center;
    this.emit('center_changed');
  }

  getZoom() {
    return this.zoom;
  }

  setZoom(zoom: number) {
    this.setZoomCalls.push(zoom);
    this.zoom = zoom;
    this.emit('zoom_changed');
  }

  getBounds() {
    return { fake: 'bounds' };
  }

  getHeading() {
    return this.heading;
  }

  setHeading(value: number) {
    this.heading = value;
    this.emit('heading_changed');
  }

  getTilt() {
    return this.tilt;
  }

  setTilt(value: number) {
    this.tilt = value;
    this.emit('tilt_changed');
  }

  getMapTypeId() {
    return this.mapTypeId;
  }

  setMapTypeId(value: string) {
    this.mapTypeId = value;
    this.emit('maptypeid_changed');
  }
}

export class FakeDrawingManager extends FakeEmitter {
  static instances: FakeDrawingManager[] = [];

  constructor(public options: Record<string, any> = {}) {
    super();
    FakeDrawingManager.instances.push(this);
  }

  setMap = vi.fn();
  setOptions = vi.fn();
  setDrawingMode = vi.fn();
}

/** A shape (overlay) that is owned by the user and outlives the component. */
export class FakeOverlay extends FakeEmitter {
  setMap = vi.fn();
  set = vi.fn();
  setOptions = vi.fn();
  setDraggable = vi.fn();
}

/** An `MVCArray`: the user can pass one as the path of a shape. */
export class FakeMVCArray extends FakeEmitter {
  constructor(private readonly items: any[] = []) {
    super();
  }

  getLength() {
    return this.items.length;
  }

  getAt(index: number) {
    return this.items[index];
  }
}

export class FakePolygon extends FakeEmitter {
  static instances: FakePolygon[] = [];
  paths: unknown;

  constructor() {
    super();
    FakePolygon.instances.push(this);
  }

  setMap = vi.fn();

  setPaths(paths: unknown) {
    this.paths = paths;
  }

  getPaths() {
    return this.paths;
  }
}

export class FakePolyline extends FakeEmitter {
  static instances: FakePolyline[] = [];
  path: unknown;

  constructor() {
    super();
    FakePolyline.instances.push(this);
  }

  setMap = vi.fn();

  setPath(path: unknown) {
    this.path = path;
  }

  getPath() {
    return this.path;
  }
}

export const createListenerGoogle = (
  library: Record<string, unknown> = {},
) => ({
  maps: {
    importLibrary: vi.fn((name: string) =>
      Promise.resolve(
        name === 'drawing'
          ? {
              DrawingManager: FakeDrawingManager,
              OverlayType: {
                MARKER: 'marker',
                CIRCLE: 'circle',
                POLYGON: 'polygon',
                POLYLINE: 'polyline',
                RECTANGLE: 'rectangle',
              },
              ...library,
            }
          : {
              Map: FakeMap,
              Polygon: FakePolygon,
              Polyline: FakePolyline,
              ...library,
            },
      ),
    ),
    event: {
      addListener: (target: FakeEmitter, event: string, fn: () => void) =>
        target.addListener(event, fn),
      removeListener: (listener: IFakeListener) => {
        listener.remove();
      },
      trigger: (target: FakeEmitter, event: string) => {
        target.emit(event);
      },
    },
    ControlPosition: { TOP_CENTER: 'TOP_CENTER' },
    MapTypeId: { ROADMAP: 'roadmap' },
  },
});
