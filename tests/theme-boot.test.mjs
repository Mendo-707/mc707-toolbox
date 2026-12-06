// The theme is on the page before anything is drawn (index.html's first script): dark by default even on a
// computer set to light, light when chosen, the computer's when chosen. Before, with no theme saved, a
// light computer showed the start box light for a moment, then dark once the app's code ran.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

/* what <html> says the moment <body> starts (before the start box is drawn) */
const WATCH = () => {
  new MutationObserver((ms, ob) => {
    if (!document.body) return;
    window.__first = [document.documentElement.dataset.theme || '', document.documentElement.style.colorScheme];
    ob.disconnect();
  }).observe(document, { childList: true, subtree: true });
};

for (const [saved, want] of [
  [null, 'dark'],
  ['dark', 'dark'],
  ['light', 'light'],
  ['system', '']
])
  test('the theme before the first draw: ' + (saved || 'none saved') + ' on a light computer', async () => {
    const { page, errors } = await openApp({
      colorScheme: 'light',
      init: WATCH,
      storage: saved ? { 'mc707-theme': saved } : {}
    });
    const first = await page.evaluate(() => window.__first);
    assert.equal(first[0], want);
    assert.equal(first[1], want);
    /* and the app's code agrees afterwards */
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme || ''), want);
    assert.deepEqual(errors, []);
  });
