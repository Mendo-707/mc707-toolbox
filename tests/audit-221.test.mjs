// The 2.2.1 audit's fixes: the Looper with playing-yourself off and on an MC-101, ↩ Back to the clip (its
// length, the editor redrawn, a clip that's gone), parts with no track of their kind, MIDI export on an
// MC-101, bar copies with a flam on beat 1, and the menu's Quantize keeping rolls.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);
const QUICK = { 'mc707-live-loop-rec': JSON.stringify({ cv: 2, count: 'bar' }) };

/* the jam stepped by hand, the MC-707's keys played on a track's channel */
const LIVE = async (page, perfOn) =>
  page.evaluate(async perfOn => {
    const a = window.__app,
      LV = a.LV;
    a.ensureAudio();
    await a.connectMidi();
    document.querySelector('[data-mode="live"]:not(body)').click();
    Object.assign(LV, { style: 'deephouse', seed: 2, custom: false, auto: false, perfOn });
    a.liveBuild();
    a.liveStart(0);
    a.TICKER.stop();
    Object.defineProperty(a.AU.ctx, 'currentTime', { get: () => a.TR.nextTime, configurable: true });
    document.querySelector('#lvF-loops').open = true;
    window.__step = n => {
      for (let i = 0; i < n; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
    };
    window.__to = t => {
      while (a.TR.tick < t) window.__step(1);
    };
    window.__keys = (t, from) => {
      const ch = a.S.tracks[t].ch - 1;
      for (let b = 0; b < 4; b++) {
        __to(from + b * 8);
        window.__inject([0x90 | ch, 84 + b * 2, 90]);
        __step(2);
        window.__inject([0x80 | ch, 84 + b * 2, 0]);
      }
    };
  }, perfOn);

test('Looper: records the MC-707’s keys with playing-yourself (Raven mode) off', async () => {
  const { page, errors } = await openApp({ storage: QUICK });
  await LIVE(page, false);
  const r = await page.evaluate(() => {
    const a = window.__app;
    __to(8);
    document.querySelector('.lpPad[data-t="6"] .lpTap').click();
    const start = Math.ceil((a.TR.tick + 16) / 32) * 32;
    __keys(6, start);
    __to(start + 32);
    document.querySelector('.lpPad[data-t="6"] .lpTap').click();
    __step(2);
    const id = JSON.parse(localStorage.getItem('mc707-live-loop-rec')).pads[6];
    return { id: !!id, notes: id ? a.facById(id).notes.length : 0, owned: a.lvUserOwns(6) };
  });
  assert.ok(r.id, 'a take on the pad');
  assert.equal(r.notes, 4, 'the four notes played');
  assert.equal(r.owned, false, 'and the app did not hand the track over (that is Raven mode)');
  assert.deepEqual(errors, []);
});

test('MC-101: loop pads for its tracks only; the song’s MIDI file has its 4 tracks', async () => {
  const { page, errors } = await openApp({ storage: { ...QUICK, 'mc-device': '101' } });
  const tracks = await page.evaluate(() => {
    const m = window.__app.buildMidi();
    /* the header's track count: the tempo track and one per track played */
    return (m[10] << 8) | m[11];
  });
  assert.equal(tracks, 1 + 4, 'a tempo track and the MC-101’s 4 tracks');
  await LIVE(page, true);
  const pads = await page.evaluate(() => [...document.querySelectorAll('.lpPad')].map(p => +p.dataset.t));
  assert.deepEqual(pads, [3, 4, 6], 'Bass, Chords and Lead (not the hidden Pad and Pluck)');
  const opts = await page.evaluate(() =>
    [...document.querySelector('.riffPanel select[aria-label="Record to"]').options].map(o => +o.value)
  );
  assert.deepEqual(opts, [-1, 3, 4, 6]);
  assert.deepEqual(errors, []);
});

test('↩ Back to the clip: the editor shows it at once, at the builder’s length; a gone clip says so', async () => {
  const { page, errors } = await openApp({ viewport: { width: 1600, height: 1000 } });
  await page.locator('.mtab', { hasText: 'Song Mode' }).click();
  const c = await page.evaluate(() => window.__app.S.clips.find(x => x.t === 3).id);
  await page.locator(`.clip[data-id="${c}"]`).first().click();
  await page.locator('#edHead #bAud').waitFor();
  /* a 1-bar clip, made 2 bars in the builder with a note in bar 2 */
  await page.evaluate(id => {
    const { S } = window.__app;
    const p = S.patterns[S.clips.find(x => x.id === id).pat];
    p.bars = 1;
    p.notes = [{ s: 0, l: 2, n: 36, v: 100 }];
  }, c);
  await page.locator('#edHead button', { hasText: 'Open in Pattern Builder' }).click();
  await page.locator('#pbOv').waitFor();
  await page.evaluate(() => {
    const { PB } = window.__app.pb;
    PB.ctx.bars = 2;
    PB.pats.bass.push({ s: 20, l: 2, n: 38, v: 100 });
  });
  await page.locator('#pbOv button', { hasText: 'Back to the clip' }).click();
  const p = await page.evaluate(id => {
    const { S, ED } = window.__app;
    const p = S.patterns[S.clips.find(x => x.id === id).pat];
    return { bars: p.bars, notes: p.notes.map(n => n.s), drawn: ED.geom && ED.geom.N };
  }, c);
  assert.deepEqual(p, { bars: 2, notes: [0, 20], drawn: 32 }, 'two bars, both notes, and the editor drawn with them');
  /* opened from the clip, then the clip deleted: nothing written, it says why */
  await page.locator('#edHead button', { hasText: 'Open in Pattern Builder' }).click();
  await page.locator('#pbOv').waitFor();
  await page.evaluate(id => {
    const { S } = window.__app;
    S.clips = S.clips.filter(x => x.id !== id);
  }, c);
  await page.locator('#pbOv button', { hasText: 'Back to the clip' }).click();
  assert.match(await page.locator('#toast').textContent(), /isn’t in the song/);
  assert.deepEqual(errors, []);
});

test('A Track Setup of all drums: the Pattern Builder’s tone parts have no track (not placed on a drum track)', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(() => {
    const { S } = window.__app;
    S.tracks.forEach(t => (t.type = 'drum'));
    window.__app.fixState();
  });
  /* the Pattern Builder's Bassline: nothing to place it on */
  await page.evaluate(() => window.__app.pb.open('bass'));
  await page.locator('#pbOv').waitFor();
  const n0 = await page.evaluate(() => window.__app.S.clips.length);
  await page.locator('#pbOv button', { hasText: 'Place in Song' }).click();
  assert.equal(await page.evaluate(() => window.__app.S.clips.length), n0, 'nothing placed');
  assert.match(await page.locator('#toast').textContent(), /no track for this/i);
  assert.deepEqual(errors, []);
});

test('Bar copies keep a flam’s grace note with its hit; the menu’s Quantize keeps rolls', async () => {
  const { page, errors } = await openApp({ viewport: { width: 1600, height: 1000 } });
  await page.locator('.mtab', { hasText: 'Song Mode' }).click();
  const c = await page.evaluate(() => window.__app.S.clips.find(x => window.__app.S.tracks[x.t].type === 'drum').id);
  await page.locator(`.clip[data-id="${c}"]`).first().click();
  await page.locator('#edHead .seg button', { hasText: 'Steps' }).click();
  const rid = await page.evaluate(() => window.__app.ED.geom.rows[1].id);
  /* bar 2 has a flam on beat 1 (its grace note at the end of bar 1) and a triplet roll */
  await page.evaluate(
    ([id, rid]) => {
      const { S } = window.__app;
      const p = S.patterns[S.clips.find(x => x.id === id).pat];
      p.bars = 2;
      p.notes = [
        { s: 15.9, l: 0.1, n: rid, v: 60 },
        { s: 16, l: 1, n: rid, v: 100 },
        { s: 20, l: 0.333, n: rid, v: 100 },
        { s: 20.333, l: 0.333, n: rid, v: 100 },
        { s: 20.667, l: 0.333, n: rid, v: 100 }
      ];
    },
    [c, rid]
  );
  await page.locator('#edHead .seg button', { hasText: 'Piano roll' }).click();
  await page.locator('#edHead .seg button', { hasText: 'Steps' }).click();
  const notes = () =>
    page.evaluate(id => {
      const { S } = window.__app;
      return S.patterns[S.clips.find(x => x.id === id).pat].notes.map(n => n.s).sort((a, b) => a - b);
    }, c);
  /* clear bar 1: the grace note is bar 2's, so it stays */
  await page.locator('#edBarSel .bsc', { hasText: '1' }).click({ button: 'right' });
  await page.locator('.cmenu .cmi', { hasText: 'Clear Bar 1' }).click();
  assert.deepEqual(await notes(), [15.9, 16, 20, 20.333, 20.667]);
  /* the grid's menu › Whole Pattern › Quantize To 1/16: the flam and the roll stay */
  const g = await page.locator('#edGrid').boundingBox();
  await page.mouse.click(g.x + 30, g.y + 200, { button: 'right' });
  await page.locator('.cmenu .cmi.sub', { hasText: 'Whole Pattern' }).first().hover();
  await page.locator('.cmenu .subm .cmi', { hasText: 'Quantize To 1/16' }).first().click();
  assert.deepEqual(await notes(), [15.9, 16, 20, 20.333, 20.667]);
  assert.deepEqual(errors, []);
});
