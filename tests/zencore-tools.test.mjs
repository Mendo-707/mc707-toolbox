// The ZenCore editor's tools for working on a sound: the Partials page's zones (drag an edge, one undo
// step), modulation shown on the slider it moves, and the keyboard's octave and Hold.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('ZenCore editor: zones, modulation bands, keyboard octave and Hold', async () => {
  const { page, errors } = await openApp({ viewport: { width: 1440, height: 900 } });
  const z = 'window.__app.zen';
  await page.evaluate(`${z}.open(4, 0)`);
  await page.waitForTimeout(600);

  /* zones: drag partial 1's top key edge down, one undo step */
  await page.locator('#zcOv .zcTab', { hasText: 'Partials' }).click();
  const u0 = await page.evaluate(`${z}.ZE.undo.length`);
  const b = await page.locator('#zcOv .zcZones .zh').nth(1).boundingBox();
  await page.mouse.move(b.x + 4, b.y + 8);
  await page.mouse.down();
  await page.mouse.move(b.x - 300, b.y + 8, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => window.__app.zen.ZE.snd.v['PMT.PMT1_KRANGE_UP'] < 127, null, { timeout: 8000 });
  assert.equal(await page.evaluate(`${z}.ZE.undo.length`), u0 + 1);

  /* an LFO on the cutoff: the Cutoff slider shows its band and says what moves it */
  await page.evaluate(() => {
    window.__app.zen.ZE.snd.v['LFO0.LFO1_TVF_DEPTH'] = 30;
  });
  await page.locator('#zcOv .zcTab', { hasText: 'Filter' }).click();
  const cut = page.locator('#zcOv .zcC.mod[data-k="PTL0.CUTOFF"]');
  await cut.waitFor({ timeout: 8000 });
  assert.match(await cut.getAttribute('title'), /Moved by: LFO 1 \+30/);

  /* the keyboard: + moves it up an octave; Hold keeps a key lit until it is clicked again */
  await page.locator('#zcOv .zcKbT', { hasText: '+' }).click();
  assert.equal(await page.locator('#zcOv .zcKbOct').textContent(), 'C4');
  await page.locator('#zcOv .zcKbT', { hasText: 'Hold' }).click();
  const key = page.locator('#zcOv .zcKbK[data-n="60"]');
  await key.dispatchEvent('pointerdown');
  assert.equal(await page.locator('#zcOv .zcKbK.held').count(), 1);
  await key.dispatchEvent('pointerdown');
  assert.equal(await page.locator('#zcOv .zcKbK.held').count(), 0);
  assert.deepEqual(errors, []);
});
