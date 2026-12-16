// google.maps.KmlLayer was removed from the Maps JavaScript API in 3.66
// (2026-10-22). 3.65 is the last version that has it and is planned to be
// decommissioned in May 2027. A retired or invalid version silently falls back
// to the default channel, hence the explicit version assertion below.
// See https://developers.google.com/maps/documentation/javascript/kmllayer
const KML_MAPS_VERSION = '3.65';

describe('KmlLayer component', () => {
  it('should have a kml icon in the map', function () {
    cy.visit(`/?mapsVersion=${KML_MAPS_VERSION}`);
    cy.get('button[name=kml-layer]').click();
    cy.get('.gmv-map').should('exist');
    cy.get('.gm-style').should('be.visible');
    cy.get('.gmv-map-container').should('be.visible');
    cy.window().should((win) => {
      const google = win.google as { maps?: { version?: string } } | undefined;
      const mapsVersion = google?.maps?.version;
      expect(
        mapsVersion,
        `Maps ${KML_MAPS_VERSION} is no longer served (loaded ${String(mapsVersion)}); KmlLayer needs it, see the comment at the top of this spec`,
      ).to.match(new RegExp(`^${KML_MAPS_VERSION.replace('.', '\\.')}(\\.|$)`));
      expect(win.__gmvKmlLayerDebug__?.isReady).to.eq(true);
      expect(win.__gmvKmlLayerDebug__?.url).to.include('westcampus.kml');
    });
  });
});
