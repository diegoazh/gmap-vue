// The Cypress project has no Google Maps typings: these are the only members
// of the Google Maps objects that the spec uses.
interface ICircleLike {
  getRadius: () => number;
  getMap: () => unknown;
}

interface IBoundsLike {
  toJSON: () => Record<string, number>;
}

interface IMapLike {
  getZoom: () => number;
}

interface IMarkerLike {
  map: unknown;
}

interface OwnInstanceMaps {
  firstMap: () => Promise<IMapLike | undefined> | undefined;
  secondMap: () => Promise<IMapLike | undefined> | undefined;
  firstMarker: () => Promise<IMarkerLike | undefined> | undefined;
  secondMarker: () => Promise<IMarkerLike | undefined> | undefined;
}

/**
 * `cy.wrap()` and the aliases give a jQuery object for an HTML element, such as
 * a marker, and `.map` of it is the jQuery method. This returns the element.
 */
const markerOf = (subject: unknown): IMarkerLike =>
  (Cypress.dom.isJquery(subject) ? subject.get(0) : subject) as IMarkerLike;

const expectBoundsCloseTo = (
  bounds: Record<string, number> | undefined,
  expected: Record<string, number>,
) => {
  for (const side of ['south', 'north', 'west', 'east']) {
    expect(bounds?.[side]).to.be.closeTo(expected[side], 0.0001);
  }
};

interface IWithBounds {
  getBounds: () => IBoundsLike | undefined;
}

interface OwnInstance {
  firstCircle: () => Promise<ICircleLike | undefined> | undefined;
  secondCircle: () => Promise<ICircleLike | undefined> | undefined;
  firstAutocomplete: () => Promise<IWithBounds | undefined> | undefined;
  secondAutocomplete: () => Promise<IWithBounds | undefined> | undefined;
  firstBounds: Record<string, number>;
  changedBounds: Record<string, number>;
}

const ownInstanceOf = (win: Window): OwnInstance | undefined =>
  (win as Window & { __ownInstance__?: OwnInstance }).__ownInstance__;

const asCircle = (value: unknown) => value as ICircleLike;
const asWidget = (value: unknown) => value as IWithBounds;
const asOwn = (value: unknown) => value as OwnInstance;

/**
 * Two components of the same type without key prop: each one acts on its own
 * Google Maps object. The spec makes no search, so it makes no Places request
 * that is billed.
 */
describe('Components of the same type without key prop', () => {
  beforeEach(() => {
    cy.visit('/');
    cy.get('button[name=own-instance]').click();
    cy.get('.gmv-map').should('exist');
    cy.get('.gm-style').should('be.visible');
    // both components of each type are mounted
    cy.window().should((win) => {
      const own = ownInstanceOf(win);

      expect(own?.secondCircle()).to.not.equal(undefined);
      expect(own?.secondAutocomplete()).to.not.equal(undefined);
    });
  });

  it('each circle has its own Google Maps object and removes only its own from the map', function () {
    cy.window()
      .then((win) => cy.wrap(ownInstanceOf(win)?.firstCircle()))
      .as('firstCircle');
    cy.window()
      .then((win) => cy.wrap(ownInstanceOf(win)?.secondCircle()))
      .as('secondCircle');

    cy.get('@firstCircle').then((firstValue) => {
      cy.get('@secondCircle').then((secondValue) => {
        const first = asCircle(firstValue);
        const second = asCircle(secondValue);

        expect(first).to.not.equal(second);
        expect(first.getRadius()).to.equal(200000);
        expect(second.getRadius()).to.equal(100000);
        expect(first.getMap()).to.not.equal(null);
        expect(second.getMap()).to.not.equal(null);
      });
    });

    cy.get('#remove-second-circle').click();

    // the removed circle leaves the map and the other one stays on it
    cy.get('@secondCircle').should((second) => {
      expect(asCircle(second).getMap()).to.equal(null);
    });
    cy.get('@firstCircle').should((first) => {
      expect(asCircle(first).getMap()).to.not.equal(null);
    });
  });

  it('removing the first circle leaves the second one on the map', function () {
    cy.window()
      .then((win) => cy.wrap(ownInstanceOf(win)?.firstCircle()))
      .as('firstCircle');
    cy.window()
      .then((win) => cy.wrap(ownInstanceOf(win)?.secondCircle()))
      .as('secondCircle');

    cy.get('#remove-first-circle').click();

    cy.get('@firstCircle').should((first) => {
      expect(asCircle(first).getMap()).to.equal(null);
    });
    cy.get('@secondCircle').should((second) => {
      expect(asCircle(second).getMap()).to.not.equal(null);
    });
  });

  it('changing the bounds of the second autocomplete does not change the first one', function () {
    cy.window()
      .then((win) => cy.wrap(ownInstanceOf(win)?.firstAutocomplete()))
      .as('firstWidget');
    cy.window()
      .then((win) => cy.wrap(ownInstanceOf(win)?.secondAutocomplete()))
      .as('secondWidget');
    cy.window()
      .then((win) => cy.wrap(ownInstanceOf(win)))
      .as('own');

    cy.get('@firstWidget').then((firstValue) => {
      cy.get('@secondWidget').then((secondValue) => {
        expect(firstValue).to.not.equal(secondValue);
      });
    });

    cy.get('#change-second-bounds').click();

    cy.get('@own').then((ownValue) => {
      const own = asOwn(ownValue);

      cy.get('@secondWidget').should((second) => {
        expectBoundsCloseTo(
          asWidget(second).getBounds()?.toJSON(),
          own.changedBounds,
        );
      });
      cy.get('@firstWidget').should((first) => {
        expectBoundsCloseTo(
          asWidget(first).getBounds()?.toJSON(),
          own.firstBounds,
        );
      });
    });
  });
});

describe('Maps without key prop', () => {
  const mapsOf = (win: Window) =>
    (win as Window & { __ownInstanceMaps__?: OwnInstanceMaps })
      .__ownInstanceMaps__;

  beforeEach(() => {
    cy.visit('/');
    cy.get('button[name=own-instance-maps]').click();
    cy.get('.gmv-map').should('have.length', 2);
    cy.window().should((win) => {
      expect(mapsOf(win)?.secondMarker()).to.not.equal(undefined);
    });
  });

  it('each marker is on its own map', function () {
    cy.window()
      .then((win) => cy.wrap(mapsOf(win)?.firstMap()))
      .as('firstMap');
    cy.window()
      .then((win) => cy.wrap(mapsOf(win)?.secondMap()))
      .as('secondMap');
    cy.window()
      .then((win) => cy.wrap(mapsOf(win)?.firstMarker()))
      .as('firstMarker');
    cy.window()
      .then((win) => cy.wrap(mapsOf(win)?.secondMarker()))
      .as('secondMarker');

    cy.get('@firstMap').then((first) => {
      cy.get('@secondMap').then((second) => {
        expect(first).to.not.equal(second);
      });
    });
    cy.get('@firstMap').then((first) => {
      cy.get('@secondMap').then((second) => {
        cy.get('@firstMarker').should((marker) => {
          const { map } = markerOf(marker);
          expect(map).to.equal(first);
          expect(map).to.not.equal(second);
        });
        cy.get('@secondMarker').should((marker) => {
          const { map } = markerOf(marker);
          expect(map).to.equal(second);
          expect(map).to.not.equal(first);
        });
      });
    });
  });

  it('the zoom of the second map does not move the first one', function () {
    cy.window()
      .then((win) => cy.wrap(mapsOf(win)?.firstMap()))
      .as('firstMap');
    cy.window()
      .then((win) => cy.wrap(mapsOf(win)?.secondMap()))
      .as('secondMap');

    cy.get('#zoom-second-map').click();

    cy.get('@secondMap').should((second) => {
      expect((second as unknown as IMapLike).getZoom()).to.equal(9);
    });
    cy.get('@firstMap').should((first) => {
      expect((first as unknown as IMapLike).getZoom()).to.equal(4);
    });
  });
});
