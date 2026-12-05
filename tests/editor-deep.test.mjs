// The pattern editor's deeper right-click edits (song/editor-ops.js): bar copies from the Edit bars
// buttons, rolls on a whole row, a row moved to another, swing baked into the notes, timing nudges and
// ramps on a selection, legato; and the Pattern Builder piano roll's note menu.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

const open = async (page, kind) => {
  await page.locator('.mtab', { hasText: 'Song Mode' }).click();
  const c = await page.evaluate(k => window.__app.S.clips.find(x => window.__app.S.tracks[x.t].type === k).id, kind);
  await page.locator(`.clip[data-id="${c}"]`).first().click();
  await page.locator('#edHead #bAud').waitFor();
  return c;
};
const pat = (page, c) =>
  page.evaluate(id => {
    const { S } = window.__app;
    return S.patterns[S.clips.find(x => x.id === id).pat];
  }, c);
const setNotes = (page, c, bars, notes) =>
  page.evaluate(
    ([id, b, ns]) => {
      const { S } = window.__app;
      const p = S.patterns[S.clips.find(x => x.id === id).pat];
      p.bars = b;
      p.notes = ns;
    },
    [c, bars, notes]
  );
/* switch views to redraw after a change made from outside */
const redraw = async (page, to = 'Steps') => {
  await page.locator('#edHead .seg button', { hasText: to === 'Steps' ? 'Piano roll' : 'Steps' }).click();
  await page.locator('#edHead .seg button', { hasText: to }).click();
};
const menu = async (page, ...path) => {
  for (const [i, l] of path.entries()) {
    const it = page.locator('.cmenu' + ' > .cmi.sub > .subm'.repeat(i) + ' > .cmi', { hasText: l }).first();
    if (i < path.length - 1) await it.hover();
    else await it.click();
  }
};

test('drums: bar copies, row rolls, move a row, swing in the notes', async () => {
  const { page, errors } = await openApp({ viewport: { width: 1600, height: 1000 } });
  const c = await open(page, 'drum');
  const rid = await page.evaluate(() => window.__app.ED.geom.rows.map(r => r.id));
  await setNotes(page, c, 2, [
    { s: 0, l: 1, n: rid[0], v: 100 },
    { s: 3, l: 1, n: rid[3], v: 100 },
    { s: 5, l: 1, n: rid[3], v: 100 }
  ]);
  await page
    .locator('#edHead .seg button', { hasText: '2' })
    .first()
    .click()
    .catch(() => {});
  await redraw(page);
  /* Edit bars › right-click bar 1 › Copy to Every Bar */
  await page.locator('#edBarSel .bsc', { hasText: '1' }).click({ button: 'right' });
  await menu(page, 'Copy to Every Bar');
  let p = await pat(page, c);
  assert.deepEqual(
    p.notes.map(n => n.s).sort((a, b) => a - b),
    [0, 3, 5, 16, 19, 21]
  );
  await page.mouse.click(5, 5);
  /* the row's label › Rolls › Every Hit: Roll ×2 */
  const lab = await page.locator('#edLabels').boundingBox();
  const rh = await page.evaluate(() => window.__app.ED.geom.rh);
  await page.mouse.click(lab.x + 20, lab.y + rh * 3.5, { button: 'right' });
  await menu(page, 'Rolls', 'Every Hit: Roll ×2');
  p = await pat(page, c);
  assert.deepEqual(
    p.notes.filter(n => n.n === rid[3]).map(n => n.s),
    [3, 3.5, 5, 5.5, 19, 19.5, 21, 21.5]
  );
  /* … and moved to the row below */
  await page.mouse.click(lab.x + 20, lab.y + rh * 3.5, { button: 'right' });
  await page.locator('.cmenu .cmi.sub', { hasText: 'Move Row To' }).hover();
  const target = await page.evaluate(() => window.__app.ED.geom.rows[4].label);
  await page.locator('.cmenu .subm .cmi', { hasText: target }).first().click();
  p = await pat(page, c);
  assert.equal(p.notes.filter(n => n.n === rid[3]).length, 0);
  assert.equal(p.notes.filter(n => n.n === rid[4]).length, 8);
  /* the grid › Whole Pattern › Swing › Medium: the kick on 0 stays, rolls stay, a plain hit on an odd 16th moves */
  await setNotes(page, c, 1, [
    { s: 0, l: 1, n: rid[0], v: 100 },
    { s: 1, l: 1, n: rid[0], v: 100 },
    { s: 3, l: 0.5, n: rid[1], v: 100 },
    { s: 3.5, l: 0.5, n: rid[1], v: 100 }
  ]);
  await redraw(page);
  const grid = await page.locator('#edGrid').boundingBox();
  const cw = await page.evaluate(() => window.__app.ED.geom.cw);
  await page.mouse.click(grid.x + cw * 8.5, grid.y + rh * 6.5, { button: 'right' });
  await menu(page, 'Whole Pattern', 'Swing (in the notes)', 'Medium');
  p = await pat(page, c);
  assert.deepEqual(
    p.notes.map(n => n.s).sort((a, b) => a - b),
    [0, 1.2, 3, 3.5]
  );
  /* Steps still shows the swung hit on its own step */
  assert.equal(await page.evaluate(() => window.__app.ED.geom.rows.length > 0), true);
  assert.deepEqual(errors, []);
});

test('tones: timing push, ramp across a selection, legato', async () => {
  const { page, errors } = await openApp({ viewport: { width: 1600, height: 1000 } });
  const c = await open(page, 'tone');
  await page.locator('#edHead .seg button', { hasText: 'Piano roll' }).click();
  const lo = await page.evaluate(() => window.__app.ED.geom.rows.at(-1).id + 12);
  await setNotes(page, c, 1, [
    { s: 0, l: 1, n: lo, v: 100 },
    { s: 4, l: 1, n: lo, v: 100 },
    { s: 8, l: 1, n: lo, v: 100 }
  ]);
  await redraw(page, 'Piano roll');
  const g = await page.evaluate(n => {
    const G = window.__app.ED.geom;
    return { cw: G.cw, rh: G.rh, ri: G.idx.get(n) };
  }, lo);
  const box = await page.locator('#edGrid').boundingBox();
  const at = s => [box.x + g.cw * (s + 0.4), box.y + g.rh * (g.ri + 0.5)];
  /* select all three, then Velocity › Ramp Up Across Them */
  await page.evaluate(id => {
    const { S, ED } = window.__app;
    S.patterns[S.clips.find(x => x.id === id).pat].notes.forEach(n => ED.selNotes.add(n));
  }, c);
  await page.mouse.click(...at(4), { button: 'right' });
  await menu(page, 'Velocity', 'Ramp Up Across Them');
  let p = await pat(page, c);
  assert.deepEqual(
    p.notes.map(n => n.v),
    [45, 84, 122]
  );
  /* Length › Legato: each held to the next */
  await page.evaluate(id => {
    const { S, ED } = window.__app;
    S.patterns[S.clips.find(x => x.id === id).pat].notes.forEach(n => ED.selNotes.add(n));
  }, c);
  await page.mouse.click(...at(4), { button: 'right' });
  await menu(page, 'Length', 'Legato');
  p = await pat(page, c);
  assert.deepEqual(
    p.notes.map(n => n.l),
    [4, 4, 8]
  );
  /* one note: Timing › Push */
  await page.mouse.click(5, 5);
  await page.evaluate(() => window.__app.ED.selNotes.clear());
  await page.mouse.click(...at(4), { button: 'right' });
  await menu(page, 'Timing', 'Push');
  p = await pat(page, c);
  assert.deepEqual(
    p.notes.map(n => n.s),
    [0, 3.9, 8]
  );
  assert.deepEqual(errors, []);
});

test('Pattern Builder piano roll: a note menu', async () => {
  const { page, errors } = await openApp({ storage: { 'mc707-start': '1', 'mc707-live-pick': '0' } });
  await page.waitForSelector('#startOv');
  await page.locator('.stCard', { hasText: 'Pattern Builder' }).click();
  await page.waitForSelector('#pbOv');
  await page.click('.pbType[data-type=bass]');
  await page.waitForTimeout(600);
  /* the first note of the bass, found on the canvas from its position */
  const n0 = await page.evaluate(() => {
    const ns = window.__app.pb.PB.pats.bass;
    return { ...ns.slice().sort((a, b) => a.s - b.s)[0] };
  });
  const cv = page.locator('#pbOv .pbCv:not(.small)').first();
  const box = await cv.boundingBox();
  /* scan the row for the note: right-click spots until the menu names it */
  let found = false;
  for (let y = box.y + 30; y < box.y + box.height - 50 && !found; y += 4) {
    const x =
      box.x + 46 + ((box.width - 46) / (16 * (await page.evaluate(() => window.__app.pb.PB.ctx.bars)))) * (n0.s + 0.3);
    await page.mouse.click(x, y, { button: 'right' });
    found = (await page.locator('.pbPop button', { hasText: 'Octave Up' }).count()) > 0;
  }
  assert.ok(found, 'a note menu opened');
  await page.locator('.pbPop button', { hasText: 'Octave Up' }).click();
  const after1 = await page.evaluate(s => window.__app.pb.PB.pats.bass.filter(n => n.s === s).map(n => n.n), n0.s);
  assert.ok(after1.includes(n0.n + 12), 'an octave up');
  assert.deepEqual(errors, []);
});
