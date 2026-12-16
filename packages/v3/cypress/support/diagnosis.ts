/**
 * The script of Google Maps has the API key in its URL. Nothing that the e2e
 * support adds to an error or prints may contain a URL or a key.
 */
export const redactKeys = (text: string): string =>
  text
    .replace(/\bkey=[^&\s"'<>)#]*/gi, 'key=[redacted]')
    .replace(/AIza(?:[\w-]|%[0-9a-f]{2})*/gi, '[redacted]');

/** Also hides the URLs: for the text that this support writes itself. */
export const redactSecrets = (text: string): string =>
  redactKeys(text.replace(/https?:\/\/[^\s"'<>)]+/gi, '[url]'));

interface IMapsWindow extends Window {
  google?: { maps?: { version?: string } };
}

/** True when the host of the URL is exactly the one of Google Maps. */
const isMapsUrl = (value: string, base: string): boolean => {
  try {
    return new URL(value, base).hostname === 'maps.googleapis.com';
  } catch {
    return false;
  }
};

/**
 * Says why a page without a map may have failed: was the Maps script
 * requested and did it finish, which version of the API is loaded, and the
 * last console errors of the page. It never prints a URL.
 */
export function describeMapsLoad(
  win: IMapsWindow | undefined,
  consoleErrors: string[],
): string {
  if (!win) {
    return '\n\n[maps diagnosis] the page was not loaded';
  }

  const base = win.location.href;
  const scripts = Array.from(win.document.scripts).filter((script) =>
    isMapsUrl(script.src, base),
  ).length;
  const requests = (
    win.performance.getEntriesByType('resource') as PerformanceResourceTiming[]
  ).filter((entry) => isMapsUrl(entry.name, base));
  const finished = requests.filter((entry) => entry.responseEnd > 0).length;
  const version = win.google?.maps?.version ?? 'undefined';

  return redactSecrets(
    [
      '\n\n[maps diagnosis]',
      `maps script tags: ${String(scripts)}, requested: ${String(requests.length)}, finished: ${String(finished)}`,
      `google.maps.version: ${version}`,
      `last console errors: ${
        consoleErrors.length ? consoleErrors.join(' | ') : 'none'
      }`,
    ].join('\n'),
  );
}
