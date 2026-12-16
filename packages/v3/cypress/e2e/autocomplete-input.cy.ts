type CypressAutocompleteWindow = Window & {
  console: Console;
  __mapMarkers__?: unknown[];
  __gmvAutocompleteDebug__?: {
    hasPlaceSelection: boolean;
    markerSyncReady: boolean;
  };
  __gmvGoogleDebug__?: {
    authFailure: boolean;
    consoleErrors: string[];
    consoleWarnings: string[];
    location?: string;
  };
  gm_authFailure?: () => void;
};

function installGoogleDebugHooks(win: CypressAutocompleteWindow) {
  win.__gmvGoogleDebug__ = {
    authFailure: false,
    consoleErrors: [],
    consoleWarnings: [],
    location: win.location.href,
  };

  const googleDebug = win.__gmvGoogleDebug__;

  win.gm_authFailure = () => {
    googleDebug.authFailure = true;
  };

  const originalError = win.console.error.bind(win.console);
  win.console.error = (...args: unknown[]) => {
    googleDebug.consoleErrors.push(args.join(' '));
    originalError(...args);
  };

  const originalWarn = win.console.warn.bind(win.console);
  win.console.warn = (...args: unknown[]) => {
    googleDebug.consoleWarnings.push(args.join(' '));
    originalWarn(...args);
  };
}

function getGoogleMapsConfigurationError(win: CypressAutocompleteWindow) {
  const debug = win.__gmvGoogleDebug__;
  const messages = [
    ...(debug?.consoleErrors ?? []),
    ...(debug?.consoleWarnings ?? []),
  ];
  const combinedMessage = messages.join('\n');

  if (debug?.authFailure) {
    return 'Google Maps authentication failed. Check the VITE_GOOGLE_API_KEY value and HTTP referrer restrictions.';
  }

  if (combinedMessage.includes('BillingNotEnabledMapError')) {
    return 'Google Maps billing is not enabled for VITE_GOOGLE_API_KEY. Check the Google Cloud billing account/payment method.';
  }

  if (combinedMessage.includes('ApiNotActivatedMapError')) {
    return 'A required Google Maps API is not enabled for VITE_GOOGLE_API_KEY. Enable Maps JavaScript API and Places API for the key project.';
  }

  if (combinedMessage.includes('RefererNotAllowedMapError')) {
    return 'The current test URL is not allowed by VITE_GOOGLE_API_KEY HTTP referrer restrictions. Allow http://localhost:4173/* for CI e2e.';
  }

  if (combinedMessage.includes('InvalidKeyMapError')) {
    return 'VITE_GOOGLE_API_KEY is invalid. Check the GitHub Actions secret value.';
  }

  return undefined;
}

function assertNoGoogleMapsConfigurationError(win: CypressAutocompleteWindow) {
  const configurationError = getGoogleMapsConfigurationError(win);

  expect(configurationError, configurationError).to.equal(undefined);
}

describe('AutocompleteInput component', () => {
  afterEach(function () {
    if (this.currentTest?.state !== 'failed') return;

    cy.window().then((win) => {
      const autocompleteWindow = win as CypressAutocompleteWindow;

      console.log(
        'Autocomplete Google debug:',
        JSON.stringify(autocompleteWindow.__gmvGoogleDebug__, null, 2),
      );
    });
  });

  it('should set a marker on the selected place', function () {
    const search = 'la serranita';

    cy.visit('/', {
      onBeforeLoad(win) {
        installGoogleDebugHooks(win);
      },
    });
    cy.get('button[name=autocomplete]').click();
    cy.get('.gmv-map').should('exist');
    cy.get('.gm-style').should('be.visible');
    cy.window().should((win) => {
      assertNoGoogleMapsConfigurationError(win);
    });
    // eslint-disable-next-line cypress/no-unnecessary-waiting
    cy.wait(500);
    // Click the input to trigger a real pointer interaction — this sets
    // document.activeElement, which Google Places Autocomplete checks before
    // firing prediction requests. Using focus() alone dispatches a synthetic
    // event that does NOT reliably set document.activeElement in headless Electron.
    cy.get('input').should('be.visible').click();
    // 'pac-target-input' is added synchronously by Google's Autocomplete
    // constructor. If this assertion times out, the Autocomplete instance was
    // never attached to the input (initialization failure). If it passes,
    // initialization is fine and the problem is at the Places API response layer.
    cy.get('input').should('have.class', 'pac-target-input');
    // Delay between keystrokes gives the Places API time to react to each
    // character and return suggestions before the next one is typed.
    cy.get('input').type(search, { delay: 100 });
    cy.window().should((win) => {
      assertNoGoogleMapsConfigurationError(win);
    });
    // Increased timeout: on CI the Places API response can take longer than 4 s
    cy.get('.pac-item', { timeout: 10000 }).first().click();
    // eslint-disable-next-line cypress/no-unnecessary-waiting
    cy.wait(500);
    cy.get('#use-place-btn').click();
    cy.window().should((win) => {
      const autocompleteWindow = win as CypressAutocompleteWindow;
      expect(
        autocompleteWindow.__gmvAutocompleteDebug__?.hasPlaceSelection,
      ).to.eq(false);
      expect(
        autocompleteWindow.__gmvAutocompleteDebug__?.markerSyncReady,
      ).to.eq(true);
      expect(autocompleteWindow.__mapMarkers__).to.have.length(1);
    });
  });
});

/**
 * The `nearby` prop. It only reads the widget through
 * `useAutocompletePromise`, it never types in the input, so it does not make
 * paid Places queries.
 */
describe('AutocompleteInput component nearby', () => {
  // only what is read, google.maps.places.Autocomplete is deprecated
  interface IWidget {
    getBounds: () => google.maps.LatLngBounds | undefined;
    get: (key: string) => unknown;
  }
  type NearbyWindow = Window & {
    __gmvNearby__?: { autocomplete: IWidget };
  };

  const EARTH_RADIUS = 6378137;
  const toDegrees = (radians: number) => (radians * 180) / Math.PI;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  /** The rectangle that contains the circle, on the sphere that Google uses */
  function expectedBounds(
    center: google.maps.LatLngLiteral,
    radius: number,
  ): google.maps.LatLngBoundsLiteral {
    const angle = radius / EARTH_RADIUS;
    const lngDelta = toDegrees(
      Math.asin(Math.sin(angle) / Math.cos(toRadians(center.lat))),
    );

    return {
      south: center.lat - toDegrees(angle),
      north: center.lat + toDegrees(angle),
      west: center.lng - lngDelta,
      east: center.lng + lngDelta,
    };
  }

  function getBounds(win: Window) {
    return (win as NearbyWindow).__gmvNearby__?.autocomplete
      .getBounds()
      ?.toJSON();
  }

  function expectBounds(
    win: Window,
    expected: google.maps.LatLngBoundsLiteral,
  ) {
    const bounds = getBounds(win);

    expect(bounds, 'the widget bounds').to.not.equal(undefined);
    expect(bounds?.south).to.be.closeTo(expected.south, 0.0001);
    expect(bounds?.north).to.be.closeTo(expected.north, 0.0001);
    expect(bounds?.west).to.be.closeTo(expected.west, 0.0001);
    expect(bounds?.east).to.be.closeTo(expected.east, 0.0001);
  }

  const madrid = { lat: 40.4168, lng: -3.7038 };
  const paris = { lat: 48.8566, lng: 2.3522 };
  const barcelona = { lat: 41.3874, lng: 2.1686 };

  beforeEach(() => {
    cy.visit('/', {
      onBeforeLoad(win) {
        installGoogleDebugHooks(win);
      },
    });
    cy.get('button[name=autocomplete-nearby]').click();
    cy.get('input#autocomplete-nearby').should(
      'have.class',
      'pac-target-input',
    );
    cy.window().should((win) => {
      assertNoGoogleMapsConfigurationError(win);
    });
  });

  it('should follow the radius, the center and the removal of nearby', function () {
    // the initial area
    cy.window().should((win) => {
      expectBounds(win, expectedBounds(madrid, 5000));
    });

    // a larger radius updates the same widget, it is not created again
    cy.window().then((win) => {
      (win as NearbyWindow & { __first__?: unknown }).__first__ = (
        win as NearbyWindow
      ).__gmvNearby__?.autocomplete;
    });
    cy.get('#radius-20km').click();
    cy.window().should((win) => {
      expectBounds(win, expectedBounds(madrid, 20000));
      expect(
        (win as NearbyWindow & { __first__?: unknown }).__first__,
      ).to.equal((win as NearbyWindow).__gmvNearby__?.autocomplete);
    });

    // a new center
    cy.get('#center-paris').click();
    cy.window().should((win) => {
      expectBounds(win, expectedBounds(paris, 20000));
    });

    // a real google.maps.LatLng inside a ref (a Vue reactive proxy)
    cy.get('#center-latlng').click();
    cy.window().should((win) => {
      expectBounds(win, expectedBounds(barcelona, 20000));
    });

    // biasing and limiting, with the area kept
    cy.window().should((win) => {
      expect(
        (win as NearbyWindow).__gmvNearby__?.autocomplete.get('strictBounds'),
      ).to.not.equal(true);
    });
    cy.get('#strict-toggle').click();
    cy.window().should((win) => {
      expect(
        (win as NearbyWindow).__gmvNearby__?.autocomplete.get('strictBounds'),
      ).to.equal(true);
      expectBounds(win, expectedBounds(barcelona, 20000));
    });
    cy.get('#strict-toggle').click();
    cy.window().should((win) => {
      expect(
        (win as NearbyWindow).__gmvNearby__?.autocomplete.get('strictBounds'),
      ).to.equal(false);
    });

    // without nearby the widget has no bounds
    cy.get('#nearby-clear').click();
    cy.window().should((win) => {
      expect(getBounds(win)).to.equal(undefined);
    });
  });

  it('should handle the antimeridian and the poles', function () {
    cy.window().should((win) => {
      expect(getBounds(win)).to.not.equal(undefined);
    });

    cy.get('#radius-20km').click();

    // the rectangle crosses the antimeridian, so the west is greater than the east
    cy.get('#center-antimeridian').click();
    cy.window().should((win) => {
      const bounds = getBounds(win);

      // 20 km are 0.1797 degrees of longitude at the equator
      expect(bounds?.west, 'west').to.be.closeTo(179.9 - 0.1797, 0.001);
      expect(bounds?.east, 'east').to.be.closeTo(179.9 + 0.1797 - 360, 0.001);
      expect(bounds?.west).to.be.greaterThan(bounds?.east ?? 0);
    });

    // the area around a pole covers every longitude
    cy.get('#center-pole').click();
    cy.window().should((win) => {
      const bounds = getBounds(win);

      expect(bounds?.north, 'north').to.equal(90);
      expect(bounds?.west, 'west').to.equal(-180);
      expect(bounds?.east, 'east').to.equal(180);
    });
  });
});
