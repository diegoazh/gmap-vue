// ***********************************************************
// This example support/index.js is processed and
// loaded automatically before your test files.
//
// This is a great place to put global configuration and
// behavior that modifies Cypress.
//
// You can change the location of this file or turn off
// automatically serving support files with the
// 'supportFile' configuration option.
//
// You can read more here:
// https://on.cypress.io/configuration
// ***********************************************************

// Import commands.js using ES2015 syntax:
import './commands';

// Alternatively you can use CommonJS syntax:
// require('./commands')

import { describeMapsLoad, redactKeys, redactSecrets } from './diagnosis';

// What a failed attempt needs to explain itself: the page and its last errors.
let autWindow: Window | undefined;
let consoleErrors: string[] = [];
let lastFailure = '';

Cypress.on('window:before:load', (win) => {
  autWindow = win;
  consoleErrors = [];
  const original = win.console.error.bind(win.console);
  win.console.error = (...args: unknown[]) => {
    // the app gets its error first, and the capture can not throw
    original(...args);

    try {
      consoleErrors = [
        ...consoleErrors.slice(-2),
        redactSecrets(args.map(String).join(' ')).slice(0, 200),
      ];
    } catch {
      // not printable (for example `Object.create(null)`): nothing to keep
    }
  };
});

// Every attempt starts without the page, the errors or the failure of the last
beforeEach(() => {
  autWindow = undefined;
  consoleErrors = [];
  lastFailure = '';
});

// Adds the diagnosis to the message and throws the same error again, so the
// original message and stack stay and the test still fails.
Cypress.on('fail', (error) => {
  try {
    // the original text keeps its URLs, but not a key
    error.message = redactKeys(error.message);
    error.stack = redactKeys(error.stack ?? '');
  } catch {
    // a read-only error stays as it is
  }

  try {
    error.message += describeMapsLoad(autWindow, consoleErrors);
  } catch {
    // the diagnosis never hides the original error
  }

  lastFailure = error.message;

  throw error;
});

// `cypress run` prints only the last attempt: print the earlier ones too
afterEach(function () {
  const { runMode } = Cypress.config('retries') as { runMode: number };

  if (this.currentTest?.state === 'failed' && Cypress.currentRetry < runMode) {
    cy.task(
      'log',
      `[retried] attempt ${String(Cypress.currentRetry + 1)} of "${this.currentTest.fullTitle()}" failed: ${lastFailure}`,
      { log: false },
    );
  }
});
