// Fixes from the v2.1.3 code audit, one check each where it can be seen from outside: songs keep fine clips,
// Glue's undo leaves nothing behind, the MC-101's hidden tracks stay out of the way, the Live pad list has
// Break, and Escape reaches Track Setup.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('Audit: a saved song keeps 1/64 clips, fine starts and the Free snap', async () => {
  const { page, errors } = await openApp();
  const r = await page.evaluate(() => {
    const a = window.__app,
      S = a.S,
      pid = Object.keys(S.patterns).find(k => S.patterns[k].type === 'tone') || null;
    const s = JSON.parse(JSON.stringify(S));
    s.snap = 0.00390625;
    const p = pid || 'pT';
    if (!pid) s.patterns.pT = { id: 'pT', name: 'T', type: 'tone', bars: 1, notes: [], mod: false };
    s.clips = [{ id: 'c1', t: 3, start: 1.00390625, len: 0.015625, off: 0, pat: p }];
    const f = a.fixState(s);
    return { snap: f.snap, clips: f.clips.map(c => [c.start, c.len]) };
  });
  assert.equal(r.snap, 0.00390625, 'Free snap kept');
  assert.deepEqual(r.clips, [[1.00390625, 0.015625]], 'a 1/64-bar clip at a 1/256-bar start kept as it is');
  assert.deepEqual(errors, []);
});

test('Audit: Glue then Undo leaves no glued pattern behind', async () => {
  const { page, errors } = await openApp();
  const r = await page.evaluate(() => {
    const a = window.__app,
      S = a.S,
      c = S.clips.find(x => x.len >= 2);
    if (!c) return null;
    const half = c.len / 2;
    S.clips.push({ ...c, id: 'cX', start: c.start + half, len: half, off: (c.off || 0) + half });
    c.len = half;
    /* (a version with its own notes, so Glue makes a new pattern) */
    S.patterns[c.pat].notes.push({ s: 0, l: 1, n: 60, v: 100 });
    const before = Object.keys(a.S.patterns).length;
    a.glueClips(a.glueRun(c, 'next'));
    const glued = Object.keys(a.S.patterns).length;
    a.undoSong();
    return { before, glued, after: Object.keys(a.S.patterns).length };
  });
  assert.ok(r, 'the demo song has a long clip');
  assert.equal(r.after, r.before, 'undo takes away the pattern Glue made too');
  assert.deepEqual(errors, []);
});

test('Audit: Live Settings › MC-707 Pads offers Break, and pad 8 shows it', async () => {
  const { page, errors } = await openApp();
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  await page.click('#lvSetTop');
  await page.locator('#lvSettings button', { hasText: 'MC-707 Pads' }).first().click();
  await page.waitForTimeout(150);
  const r = await page.evaluate(() => {
    const sels = [...document.querySelectorAll('#lvSettings .lvPadGrid select')];
    return {
      hasBrk: sels.length > 0 && sels.every(s => [...s.options].some(o => o.value === 'brk')),
      pad8: sels[7] ? sels[7].value : null
    };
  });
  assert.equal(r.hasBrk, true, 'Break is in every pad’s list');
  assert.equal(r.pad8, 'brk', 'pad 8 shows Break, not Scene 1');
  assert.deepEqual(errors, []);
});

test('Audit: Escape closes Track Setup; the MC-101 offers no 8-track presets', async () => {
  const { page, errors } = await openApp();
  await page.locator('#menubar .mb', { hasText: 'Settings' }).click();
  await page.locator('.mdrop:not([hidden]) button', { hasText: 'Track setup' }).click();
  await page.waitForSelector('#tsOv');
  assert.ok((await page.locator('#tsOv .tsPresets .btn').count()) > 0, 'presets on the MC-707');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#tsOv').count(), 0, 'Escape closes it');
  /* MC-101 mode */
  await page.locator('#menubar .mb', { hasText: 'Settings' }).click();
  await page.locator('#menubar .mdrop:not([hidden]) button', { hasText: 'Device' }).first().click();
  await page.getByText('MC-101', { exact: false }).first().click();
  await page.waitForTimeout(200);
  const ch = await page.evaluate(() => window.__app.S.tracks.map(t => t.ch));
  assert.deepEqual(ch, [1, 11, 12, 2, 3, 13, 4, 14], 'the hidden tracks are off the channels in use');
  await page.locator('#menubar .mb', { hasText: 'Settings' }).click();
  await page.locator('.mdrop:not([hidden]) button', { hasText: 'Track setup' }).click();
  await page.waitForSelector('#tsOv');
  assert.equal(await page.locator('#tsOv .tsPresets .btn').count(), 0, 'no 8-track presets on the MC-101');
  assert.deepEqual(errors, []);
});
