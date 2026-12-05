// Rolls and flams on drum steps (song/step-rolls.js): right-click a hit for Roll ×2/×3/×4 or Flam, or
// paint them with the roll brush; the Steps view shows the step as one hit, a click cycles the whole
// roll's velocity, Quantize leaves rolls alone, and the MC-707 clip writer makes them sub steps.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('drum rolls and flams: menu, brush, clicks, quantize and the MC-707 sub steps', async () => {
  const { page, errors } = await openApp({ viewport: { width: 1600, height: 1000 } });
  await page.locator('.mtab', { hasText: 'Song Mode' }).click();
  const c = await page.evaluate(() => window.__app.S.clips.find(x => window.__app.S.tracks[x.t].type === 'drum').id);
  await page.locator(`.clip[data-id="${c}"]`).first().click();
  await page
    .locator('#edHead button', { hasText: 'Make unique' })
    .click()
    .catch(() => {});
  await page.locator('#edHead .seg button', { hasText: 'Steps' }).click();
  /* an empty pattern of 1 bar, one hit on the first row at step 4 */
  /* one bar, one hit on the first row at step 4 */
  const ID = await page.evaluate(id => {
    const { S, ED } = window.__app;
    const p = S.patterns[S.clips.find(x => x.id === id).pat];
    p.bars = 1;
    const rid = ED.geom.rows[0].id;
    p.notes = [{ s: 4, l: 1, n: rid, v: 100 }];
    return rid;
  }, c);
  await page.locator('#edHead .seg button', { hasText: 'Piano roll' }).click();
  await page.locator('#edHead .seg button', { hasText: 'Steps' }).click();
  const geo = () =>
    page.evaluate(() => {
      const g = window.__app.ED.geom,
        r = document.querySelector('#edGrid').getBoundingClientRect();
      return { x: r.x, y: r.y, cw: g.cw, rh: g.rh, ri: 0 };
    });
  const notes = () =>
    page.evaluate(
      ([id, rid]) => {
        const { S } = window.__app;
        return S.patterns[S.clips.find(x => x.id === id).pat].notes
          .filter(n => n.n === rid)
          .map(n => [Math.round(n.s * 100) / 100, n.v]);
      },
      [c, ID]
    );
  const g = await geo();
  const at = st => ({ x: g.x + st * g.cw + g.cw / 2, y: g.y + g.ri * g.rh + g.rh / 2 });
  /* right-click the hit: Roll › ×3 */
  await page.mouse.click(at(4).x, at(4).y, { button: 'right' });
  await page.locator('.cmenu .cmi.sub', { hasText: 'Roll' }).first().hover();
  await page.locator('.cmenu .subm button', { hasText: /^(✓ )?Roll ×3/ }).click();
  assert.deepEqual(await notes(), [
    [4, 100],
    [4.33, 100],
    [4.67, 100]
  ]);
  /* the menu shows it */
  await page.mouse.click(at(4).x, at(4).y, { button: 'right' });
  assert.match(await page.locator('.cmenu .cmi.sub', { hasText: 'Roll' }).first().textContent(), /×3/);
  assert.match(await page.locator('.cmenu .subm button', { hasText: /^(✓ )?Roll ×3/ }).textContent(), /✓/);
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  /* a click cycles the whole roll: loud, then ghost, then off */
  await page.mouse.click(at(4).x, at(4).y);
  assert.deepEqual(
    (await notes()).map(x => x[1]),
    [127, 127, 127]
  );
  await page.mouse.click(at(4).x, at(4).y);
  assert.deepEqual(
    (await notes()).map(x => x[1]),
    [42, 42, 42]
  );
  await page.mouse.click(at(4).x, at(4).y);
  assert.deepEqual(await notes(), []);
  /* the brush: ×2 painted along steps 8-10, Flam on 12 */
  await page.locator('#edHead .seg button', { hasText: '×2' }).click();
  await page.mouse.move(at(8).x, at(8).y);
  await page.mouse.down();
  await page.mouse.move(at(9).x, at(9).y, { steps: 3 });
  await page.mouse.move(at(10).x, at(10).y, { steps: 3 });
  await page.mouse.up();
  await page.locator('#edHead .seg button', { hasText: 'Flam' }).click();
  await page.mouse.click(at(12).x, at(12).y);
  assert.deepEqual(await notes(), [
    [8, 100],
    [8.5, 100],
    [9, 100],
    [9.5, 100],
    [10, 100],
    [10.5, 100],
    [11.9, 60],
    [12, 100]
  ]);
  /* Quantize leaves them alone */
  await page.locator('#edHead .seg button', { hasText: 'Off' }).click();
  await page.locator('#edHead button', { hasText: 'Quantize' }).click();
  assert.equal((await notes()).length, 8);
  /* the MC-707 gets sub steps: 1/2 on 8, 9 and 10, FLAM on 12 */
  const enc = await page.evaluate(
    ([id, rid]) => {
      const { S, seq } = window.__app;
      const p = S.patterns[S.clips.find(x => x.id === id).pat];
      const r = seq.encode({ ...p, notes: p.notes.filter(n => n.n === rid) }, 'drum');
      return r.error || r.slots.map((sl, i) => sl.filter(Boolean).map(x => i + ':' + x.sub)).flat();
    },
    [c, ID]
  );
  assert.deepEqual(enc, ['8:1', '9:1', '10:1', '12:4']);
  /* undo goes back a step at a time */
  await page.keyboard.press('Control+z');
  assert.equal((await notes()).length, 8, 'quantize changed nothing');
  assert.deepEqual(errors, []);
});

test('Pattern Builder drum grid: right-click a step for a roll or flam', async () => {
  const { page, errors } = await openApp({ storage: { 'mc707-start': '1', 'mc707-live-pick': '0' } });
  await page.waitForSelector('#startOv');
  await page.locator('.stCard', { hasText: 'Pattern Builder' }).click();
  await page.waitForSelector('#pbOv');
  await page.click('.pbType[data-type=kit]');
  await page.waitForSelector('.pbLayer[data-t=kit] canvas');
  /* the stage settles its row heights after it opens */
  await page.waitForTimeout(600);
  const box = await page.locator('.pbLayer[data-t=kit] canvas').boundingBox();
  const bars = await page.evaluate(() => window.__app.pb.PB.ctx.bars);
  /* the Rim lane (4th row), step 2 */
  const at = [box.x + 104 + ((box.width - 104) / (16 * bars)) * 1.5, box.y + 20 * 3.5];
  let lane = null;
  const step = () =>
    page.evaluate(
      l =>
        window.__app.pb.PB.pats.kit
          .filter(n => n.n === l && n.s > 0.5 && n.s < 2)
          .map(n => Math.round(n.s * 100) / 100),
      lane
    );
  await page.mouse.click(...at, { button: 'right' });
  await page.locator('.pbPop button', { hasText: 'Roll ×3' }).click();
  /* the lane under the pointer: the one with a hit a third of the way through step 2 */
  lane = await page.evaluate(() => window.__app.pb.PB.pats.kit.find(n => Math.abs(n.s - 1.333) < 0.01)?.n);
  await page.waitForTimeout(300);
  assert.ok(lane != null, 'a triplet roll went in');
  assert.deepEqual(await step(), [1, 1.33, 1.67]);
  await page.mouse.click(...at, { button: 'right' });
  await page.locator('.pbPop').waitFor();
  assert.equal(await page.locator('.pbPop button.on', { hasText: 'Roll ×3' }).count(), 1);
  await page.locator('.pbPop button', { hasText: 'Flam' }).click();
  assert.deepEqual(await step(), [0.9, 1]);
  await page.waitForTimeout(300);
  /* a click takes the whole step out, grace note and all */
  await page.mouse.click(...at);
  assert.deepEqual(await step(), []);
  assert.deepEqual(errors, []);
});
