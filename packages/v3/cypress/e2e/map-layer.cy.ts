/* eslint-disable @typescript-eslint/no-unused-expressions */

/* eslint-disable @typescript-eslint/no-explicit-any */
// https://docs.cypress.io/api/introduction/api.html

describe('MapLayer component', () => {
  it('visits the app root url', () => {
    const newCenter = { lat: -31.4196, lng: -64.1939 };
    cy.visit('/');
    cy.get('button[name=map]').click();
    cy.contains('h2', 'Test E2E: Map layer');
    cy.get('.gmv-map').should('exist');
    cy.get('.gm-style').should('be.visible');
    cy.get('.gmv-map-container > .gmv-map > div');
    cy.get('.gmv-map-container > .gmv-map-hidden');
    const inputLat = () => cy.get('input[name=lat]');
    const inputLng = () => cy.get('input[name=lng]');
    inputLat().clear();
    inputLat().type(newCenter.lat.toString());
    inputLat().tab();
    inputLng().clear();
    inputLng().type(`${newCenter.lng.toString()}{enter}`);
    inputLng().tab();
    cy.window().then((win) => {
      const { google, GoogleMapsCallback, __gmc__ } =
        win as Cypress.AUTWindow & {
          google: Record<any, any>;
          GoogleMapsCallback: string;
          __gmc__: { map: Record<any, any> };
        };
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
      const center = __gmc__.map.getCenter();
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
      const rawCenter = { lat: center.lat(), lng: center.lng() };

      expect(google).to.not.be.undefined;
      expect(typeof google).to.be.eq('object');
      expect(typeof GoogleMapsCallback).to.be.eq('function');
      expect(__gmc__).to.not.be.undefined;
      expect(typeof __gmc__).to.be.eq('object');
      expect(__gmc__.map).to.be.instanceof(google.maps.Map);
      expect(rawCenter.lat).to.be.eq(newCenter.lat);
      expect(rawCenter.lng).to.be.eq(newCenter.lng);
    });
  });
});

/**
 * The `resizeBus` prop: a button of the runner emits `resize` on a custom bus
 * and the map receives its `resize` event. The spec makes no search.
 */
describe('MapLayer component with a custom resize bus', () => {
  it('receives the resize event when the bus emits `resize`', () => {
    cy.visit('/');
    cy.get('button[name=map]').click();
    cy.get('.gm-style').should('be.visible');

    // `invoke('text')` gives a string: do not `cy.wrap` the jQuery element
    cy.get('#resize-events')
      .invoke('text')
      .then((text) => {
        const eventsBefore = Number(text);

        cy.get('#emit-resize').click();
        cy.get('#resize-events').should((element) => {
          expect(Number(element.text())).to.be.greaterThan(eventsBefore);
        });
      });
  });
});

/**
 * A map with a key that is removed and added again uses the Google map of the
 * removed one. The spec makes no search, so it makes no Places request that is
 * billed.
 */
describe('MapLayer component that is removed and added again with the same key', () => {
  interface IReusedMap {
    getZoom: () => number;
  }
  const reuseOf = (win: Window) =>
    (
      win as Window & {
        __mapReuse__?: { map: () => Promise<IReusedMap | undefined> };
      }
    ).__mapReuse__;

  it('still emits its events and follows its zoom prop', () => {
    cy.visit('/');
    cy.get('button[name=map-reuse]').click();
    cy.contains('h2', 'Test E2E: Map reuse');
    cy.get('.gm-style').should('be.visible');
    cy.window()
      .then((win) => cy.wrap(reuseOf(win)?.map()))
      .as('firstMap');

    // remove the map and add it again with the same key
    cy.get('#toggle-map').click();
    cy.get('.gm-style').should('not.exist');
    cy.get('#toggle-map').click();
    cy.get('.gm-style').should('be.visible');

    cy.window()
      .then((win) => cy.wrap(reuseOf(win)?.map()))
      .as('secondMap');
    // the second component uses the Google map of the first one
    cy.get('@firstMap').then((first) => {
      cy.get('@secondMap').should('equal', first);
    });

    // the zoom prop moves the map and the map emits `zoom_changed`
    cy.get('#zoom-events')
      .invoke('text')
      .then((text) => {
        const eventsBefore = Number(text);

        cy.get('#zoom-in').click();
        cy.get('#zoom-prop').should('have.text', '5');
        cy.get('@secondMap').should((map) => {
          expect((map as unknown as IReusedMap).getZoom()).to.equal(5);
        });
        cy.get('#zoom-events').should((element) => {
          expect(Number(element.text())).to.be.greaterThan(eventsBefore);
        });
      });
  });
});
