/**
 * The `GmvPlaceAutocomplete` component on the real Maps API. Only the last
 * test searches, which is the only one that makes billed Places requests: the
 * others read and change the element, they never type in it.
 */
interface IPlaceTestState {
  element?: google.maps.places.PlaceAutocompleteElement;
  selected: (google.maps.places.Place & {
    displayName?: string | null;
    location?: google.maps.LatLng | null;
  })[];
  errors: unknown[];
}

type PlaceWindow = Window & {
  __gmvPlace__?: IPlaceTestState;
  __gmvWarnings__?: string[];
};

const stateOf = (
  win: Window,
): IPlaceTestState & {
  element: google.maps.places.PlaceAutocompleteElement;
} => {
  const state = (win as PlaceWindow).__gmvPlace__;

  if (state?.element === undefined) {
    throw new Error('the place autocomplete element is not ready yet');
  }

  return { ...state, element: state.element };
};

const elementOf = (win: Window) => stateOf(win).element;

/** the circle that Google returns for `locationBias`, as plain data */
const circleOf = (value: unknown) => {
  const circle = value as google.maps.Circle;

  return { center: circle.getCenter()?.toJSON(), radius: circle.getRadius() };
};

/** a rectangle that Google returns, as plain data */
const plain = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value)) as unknown;

const cdp = (command: string, params: Record<string, unknown>) =>
  cy.then(() =>
    Cypress.automation('remote:debugger:protocol', { command, params }),
  );

const pressKey = (
  key: string,
  code: string,
  keyCode: number,
  text?: string,
) => {
  const event = {
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  };

  cdp('Input.dispatchKeyEvent', {
    ...event,
    type: 'keyDown',
    ...(text ? { text } : {}),
  });
  cdp('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
};

describe('PlaceAutocomplete component', () => {
  beforeEach(() => {
    cy.visit('/', {
      onBeforeLoad(win) {
        const warnings: string[] = [];
        (win as PlaceWindow).__gmvWarnings__ = warnings;
        const originalWarn = win.console.warn.bind(win.console);
        win.console.warn = (...args: unknown[]) => {
          warnings.push(args.join(' '));
          originalWarn(...args);
        };
      },
    });
    cy.get('button[name=place-autocomplete]').click();
    cy.get('gmp-place-autocomplete').should('exist');
    cy.window().should((win) => {
      stateOf(win);
    });
  });

  it('should create the element with the options and the attributes', function () {
    cy.window().should((win) => {
      const element = elementOf(win);

      expect(element.placeholder).to.equal('Search');
      expect(element.includedRegionCodes).to.deep.equal(['es']);
      expect(circleOf(element.locationBias)).to.deep.equal({
        center: { lat: 40.4168, lng: -3.7038 },
        radius: 5000,
      });
      expect(element.locationRestriction).to.equal(null);
      expect(element.id).to.equal('place-autocomplete');
      expect(element.classList.contains('place-search')).to.equal(true);
      expect(element.getAttribute('aria-label')).to.equal('Search a place');
      expect(element.getAttribute('data-test')).to.equal('place');
      // Vue renders false in data-* as "false", and the style is Vue's
      expect(element.getAttribute('data-off')).to.equal('false');
      expect(element.style.minWidth).to.equal('240px');
    });
  });

  it('should give Google real LatLng and Circle objects that live in refs, at creation and on update', function () {
    const originOf = (win: Cypress.AUTWindow) =>
      (elementOf(win).origin as google.maps.LatLng).toJSON();

    cy.get('#refs-set').click();
    cy.window().should((win) => {
      expect(originOf(win)).to.include({ lat: 40.4, lng: -3.7 });
      expect(circleOf(elementOf(win).locationBias)).to.deep.equal({
        center: { lat: 41, lng: -3 },
        radius: 3000,
      });
    });

    cy.get('#refs-circle').click();
    cy.window().should((win) => {
      expect(circleOf(elementOf(win).locationBias)).to.deep.equal({
        center: { lat: 42, lng: -2 },
        radius: 4000,
      });
    });

    // a new element is created with the objects that the refs hold now
    let first: unknown;
    cy.window().then((win) => {
      first = elementOf(win);
    });
    cy.get('#toggle-shown').click();
    cy.get('gmp-place-autocomplete').should('not.exist');
    cy.get('#toggle-shown').click();
    cy.get('gmp-place-autocomplete').should('exist');
    cy.window().should((win) => {
      const created =
        win.document.querySelector<google.maps.places.PlaceAutocompleteElement>(
          'gmp-place-autocomplete',
        );

      expect(created).not.to.equal(null);
      expect(created).not.to.equal(first);
      expect((created?.origin as google.maps.LatLng).toJSON()).to.include({
        lat: 40.4,
        lng: -3.7,
      });
      expect(circleOf(created?.locationBias)).to.deep.equal({
        center: { lat: 42, lng: -2 },
        radius: 4000,
      });
    });
  });

  it('should change and clear the options without creating the element again', function () {
    cy.window().then((win) => {
      (win as Window & { __first__?: unknown }).__first__ = elementOf(win);
    });

    cy.get('#bias-radius').click();
    cy.window().should((win) => {
      expect(circleOf(elementOf(win).locationBias).radius).to.equal(20000);
    });

    cy.get('#codes-change').click();
    cy.get('#label-change').click();
    cy.window().should((win) => {
      expect(elementOf(win).includedRegionCodes).to.deep.equal(['ar']);
      expect(elementOf(win).getAttribute('aria-label')).to.equal(
        'Another label',
      );
    });

    cy.get('#bias-clear').click();
    cy.window().should((win) => {
      expect(elementOf(win).locationBias).to.equal(null);
      expect(elementOf(win)).to.equal(
        (win as Window & { __first__?: unknown }).__first__,
      );
    });
  });

  it('should send only the restriction when both areas are set, and bring the bias back', function () {
    cy.get('#restriction-set').click();
    cy.window().should((win) => {
      const element = elementOf(win);

      expect(element.locationBias).to.equal(null);
      expect(plain(element.locationRestriction)).to.deep.equal({
        south: 40,
        west: -4,
        north: 41,
        east: -3,
      });
      expect(
        ((win as PlaceWindow).__gmvWarnings__ ?? []).filter((message) =>
          message.includes('locationRestriction'),
        ),
      ).to.have.length(1);
    });

    cy.get('#restriction-clear').click();
    cy.window().should((win) => {
      expect(elementOf(win).locationRestriction).to.equal(null);
      expect(circleOf(elementOf(win).locationBias).radius).to.equal(5000);
    });
  });

  it('should keep the element with KeepAlive', function () {
    cy.window().then((win) => {
      (win as Window & { __first__?: unknown }).__first__ = elementOf(win);
    });

    // the same element comes back, not a new one
    cy.get('#toggle-mounted').click();
    cy.get('gmp-place-autocomplete').should('not.exist');
    cy.get('#toggle-mounted').click();
    cy.get('gmp-place-autocomplete').should('exist');
    cy.window().should((win) => {
      expect(win.document.querySelector('gmp-place-autocomplete')).to.equal(
        (win as Window & { __first__?: unknown }).__first__,
      );
    });
  });

  it('should remove the element when the component is unmounted', function () {
    cy.window().then((win) => {
      (win as Window & { __first__?: unknown }).__first__ = elementOf(win);
    });

    cy.get('#toggle-shown').click();
    cy.get('gmp-place-autocomplete').should('not.exist');
    cy.window().should((win) => {
      const first = (win as Window & { __first__?: HTMLElement }).__first__;

      expect(first?.isConnected).to.equal(false);
      // Vue removes the wrapper, and the element goes with it
      expect(first?.parentElement?.isConnected ?? false).to.equal(false);
    });
  });

  it('should search, select a place and give it with its data', function () {
    cy.intercept({ url: /places\.googleapis\.com.*AutocompletePlaces/ }).as(
      'autocomplete',
    );

    // a real click on the input, the shadow root is closed
    cy.get('gmp-place-autocomplete').then(($element) => {
      const element = $element[0];
      const win = element.ownerDocument.defaultView as Window;
      const rect = element.getBoundingClientRect();
      const autFrame = window.top?.document.querySelector('iframe.aut-iframe');

      if (!autFrame) {
        throw new Error('the iframe of the application was not found');
      }

      const frame = autFrame.getBoundingClientRect();
      const scale = frame.width / win.innerWidth;
      const point = {
        x: frame.left + (rect.left + 60) * scale,
        y: frame.top + (rect.top + rect.height / 2) * scale,
        button: 'left',
        clickCount: 1,
      };

      cdp('Input.dispatchMouseEvent', { ...point, type: 'mousePressed' });
      cdp('Input.dispatchMouseEvent', { ...point, type: 'mouseReleased' });
    });

    // the whole text at once: one request, not one per letter
    cdp('Input.insertText', { text: 'Puerta del Sol Madrid' });
    cy.wait('@autocomplete').its('response.statusCode').should('equal', 200);

    // let the list render after the answer
    cy.window().then(
      (win) =>
        new Cypress.Promise<void>((resolve) => {
          win.requestAnimationFrame(() => {
            win.requestAnimationFrame(() => {
              resolve();
            });
          });
        }),
    );
    pressKey('ArrowDown', 'ArrowDown', 40);
    pressKey('Enter', 'Enter', 13, '\r');

    cy.window().should((win) => {
      const state = stateOf(win);

      expect(state.errors, 'errors').to.have.length(0);
      expect(state.selected, 'selected places').to.have.length(1);

      const [place] = state.selected;

      expect(place.id).to.be.a('string').and.not.equal('');
      expect(place.displayName).to.be.a('string').and.not.equal('');
      expect(place.location?.lat()).to.be.a('number');
      expect(place.location?.lng()).to.be.a('number');
    });

    // the page keeps the place in a normal ref(): the template reads the real one
    cy.window().then((win) => {
      const [place] = stateOf(win).selected;

      cy.get('#picked').should('have.text', place.displayName);
    });
  });
});
