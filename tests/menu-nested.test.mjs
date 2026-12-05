// A submenu inside a submenu (the editor's This row › Euclidean Rhythm) opens beside it, whole, and
// works: submenus aren't scroll boxes that clip what opens out of them.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('a nested submenu opens beside its submenu, not clipped inside it', async () => {
  const { page, errors } = await openApp({ viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => {
    const items = [
      { label: 'Top', action: () => {} },
      {
        label: 'This row',
        sub: [
          ...[1, 2, 4, 8].map(n => ({ label: 'Fill every ' + n, action: () => {} })),
          {
            label: 'Euclidean Rhythm',
            sub: [3, 4, 5, 6, 7, 9, 11].map(k => ({ label: k + ' hits per bar', action: () => (window.__hit = k) }))
          },
          '-',
          { label: 'Clear Row', action: () => {} }
        ]
      }
    ];
    window.__app.showMenu(300, 640, items);
  });
  await page.locator('.cmenu .cmi.sub', { hasText: 'This row' }).first().hover();
  const row = page.locator('.cmenu .subm .cmi.sub', { hasText: 'Euclidean Rhythm' });
  await row.hover();
  await page.waitForTimeout(100);
  const outer = await page
    .locator('.cmenu > .cmi.sub > .subm')
    .first()
    .evaluate(e => [getComputedStyle(e).overflowY, e.scrollHeight <= e.clientHeight + 1]);
  assert.deepEqual(outer, ['visible', true], 'the row submenu has no scrollbar');
  const five = page.locator('.cmenu .subm .subm button', { hasText: '5 hits per bar' });
  const b = await five.boundingBox();
  assert.ok(b && b.y + b.height <= 800, 'on screen');
  /* the button is what's under the pointer there: not hidden behind its parent's clipping */
  const top = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.textContent,
    [b.x + b.width / 2, b.y + b.height / 2]
  );
  assert.match(top || '', /5 hits per bar/);
  await five.click();
  assert.equal(await page.evaluate(() => window.__hit), 5);
  assert.deepEqual(errors, []);
});
