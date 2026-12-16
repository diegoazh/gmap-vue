import { defineConfig } from 'cypress';
import { redactSecrets } from './cypress/support/diagnosis';

export default defineConfig({
  e2e: {
    specPattern: 'cypress/e2e/**/*.{cy,spec}.{js,jsx,ts,tsx}',
    baseUrl: 'http://localhost:4173',
    // Increased from the default 4000ms to give slow CI runners (Windows,
    // macOS) enough time for the Google Maps API to initialise and for
    // window.__mapMarkers__ to be populated before assertions retry out.
    defaultCommandTimeout: 8000,
    setupNodeEvents(on) {
      // `cypress run` only prints the last attempt of a test: the support file
      // sends the ones that failed and will be retried, to print them here
      on('task', {
        log(message: string) {
          console.log(redactSecrets(message));

          return null;
        },
      });
    },
  },
  // Google Maps is an external service: a run can fail because its script did
  // not load. A real error fails the three attempts, so it still fails.
  retries: { runMode: 2, openMode: 0 },
});
