// The looper (live/looper.js): a pad per melody track worked by one button. Tap to record, tap to close an
// Auto-length loop (it plays at once), tap to overdub every time round, tap to stop overdubbing; undo and
// redo layer by layer (and a pad cleared and brought back); Replace; ⟲ Capture of what you just played;
// ■ Stop and the keys L, Z, X, C.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser, readFixture } from './helpers.mjs';

after(closeBrowser);
/* these tests time recordings from the next bar line (the quick start, not the count-in) */
const QUICK = { 'mc707-live-loop-rec': JSON.stringify({ cv: 2, count: 'bar' }) };

const SAVED = {
  'mc707-song-mode-v1': readFixture('song-v0.10.json'),
  'mc707-live': readFixture('live-settings-v0.10.json')
};
async function setUp(quick = true) {
  const { page, errors } = await openApp({ storage: quick ? { ...QUICK, ...SAVED } : SAVED });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('#lvMidi').click());
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const a = window.__app;
    a.LV.auto = false;
    a.ensureAudio();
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
    window.__key0 = () => a.LV.ctl.base + 24;
    window.__play = (d, at, len) => {
      __to(at);
      window.__key([0x90, __key0() + d, 100]);
      __to(at + len);
      window.__key([0x80, __key0() + d, 0]);
    };
    window.__tap = t => document.querySelector('.lpPad[data-t="' + t + '"] .lpTap').click();
    window.__st = t =>
      document
        .querySelector('.lpPad[data-t="' + t + '"]')
        .className.replace(/lpPad|sel/g, '')
        .trim();
    window.__take = t => a.facById(JSON.parse(localStorage.getItem('mc707-live-loop-rec')).pads[t]);
  });
  return { page, errors };
}

test('Looper: tap to record, tap to close (Auto length), tap to overdub every time round, undo and redo', async () => {
  const { page, errors } = await setUp();
  const r = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV,
      out = {};
    __to(8);
    __tap(6);
    const start = Math.ceil((a.TR.tick + 16) / 32) * 32;
    out.wait = __st(6);
    __play(0, start, 4);
    __play(4, start + 32, 4);
    out.rec = __st(6);
    /* a tap just after bar 3 starts: the loop is the 2 bars played, and plays from there */
    __to(start + 64 + 2);
    __tap(6);
    __step(1);
    out.play = __st(6);
    out.bars = __take(6).bars;
    out.onTrack = !!(LV.voices[6][0] && LV.voices[6][0].f.riff);
    /* overdub: from now, a layer each time round */
    __tap(6);
    out.dub = __st(6);
    const v = LV.voices[6][0],
      L = 64,
      round = v.start + Math.ceil((a.TR.tick - v.start + 1) / L) * L;
    __play(7, round + 8, 4);
    __to(round + L + 1);
    out.layers1 = (__take(6).layers || []).length;
    out.stillDub = __st(6);
    __play(9, round + L + 16, 4);
    __tap(6);
    out.layers2 = (__take(6).layers || []).length;
    out.after = __st(6);
    out.notes = __take(6).notes.length;
    /* undo, undo, redo */
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z' }));
    /* undo: the whole overdub (both its passes) off; redo: back on */
    out.undo1 = (__take(6).layers || []).length;
    out.undoNotes = __take(6).notes.length;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    out.redo = (__take(6).layers || []).length;
    /* 2× on a take with overdubs: its layers sped up too (it used to throw on them) */
    const id = __take(6).id,
      n0 = __take(6).notes.length;
    a.live.riff.speed(id, 2);
    out.fast = { bars: __take(6).bars, layers: (__take(6).layers || []).length, notes: __take(6).notes.length, n0 };
    a.live.riff.speed(id, 0.5);
    out.slow = { bars: __take(6).bars, notes: __take(6).notes.length };
    /* deleted (once it's off its track): off its pad, and gone */
    a.live.riff.del(id);
    out.delPlaying = !!__take(6);
    document.querySelector('.lpPad[data-t="6"] .lpStop')?.click();
    __to(a.TR.tick + 70);
    a.live.riff.del(id);
    out.deleted = {
      pad: JSON.parse(localStorage.getItem('mc707-live-loop-rec')).pads[6] ?? null,
      fac: !!a.facById(id)
    };
    return out;
  });
  assert.deepEqual(r.fast, { bars: 2, layers: r.redo, notes: r.fast.n0 * 2, n0: r.fast.n0 });
  assert.equal(r.slow.bars, 4, 'half speed: twice as long');
  assert.deepEqual(r.deleted, { pad: null, fac: false }, 'a deleted take leaves its pad and the library');
  assert.equal(r.wait, 'wait', 'counting in');
  assert.equal(r.rec, 'rec');
  assert.equal(r.bars, 2, 'closed at 2 bars');
  assert.equal(r.play, 'play', 'playing the moment it closes');
  assert.ok(r.onTrack);
  assert.equal(r.dub, 'dub');
  assert.equal(r.layers1, 1, 'a layer after one time round');
  assert.equal(r.stillDub, 'dub', 'and still overdubbing');
  assert.equal(r.layers2, 2, 'tapping keeps what the pass had');
  assert.equal(r.after, 'play');
  assert.equal(r.notes, 4);
  assert.equal(r.undo1, 0);
  assert.equal(r.undoNotes, 2, 'the loop as first recorded');
  assert.equal(r.redo, 2);
  assert.deepEqual(errors, []);
});

test('Looper: Replace takes away what a pass goes over; ■ stops; undo clears the pad and redo brings it back', async () => {
  const { page, errors } = await setUp();
  const r = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV,
      out = {};
    const pick = (label, v) => {
      const s = document.querySelector('.riffPanel select[aria-label="' + label + '"]');
      s.value = String(v);
      s.dispatchEvent(new Event('change'));
    };
    pick('Length', 1);
    pick('Overdub', 'replace');
    __to(8);
    __tap(6);
    const start = Math.ceil((a.TR.tick + 16) / 32) * 32;
    __play(0, start, 4);
    __play(2, start + 16, 4);
    __to(start + 33);
    out.first = __take(6).notes.map(n => n.n - __key0());
    /* Replace over a whole time round: only the new note is left */
    __tap(6);
    const v = LV.voices[6][0],
      round = v.start + Math.ceil((a.TR.tick - v.start + 1) / 32) * 32;
    __to(round);
    __play(5, round + 8, 4);
    __to(round + 32 + 1);
    __tap(6);
    out.replaced = __take(6).notes.map(n => n.n - __key0());
    /* ■: the set's own part again */
    document.querySelector('.lpPad[data-t="6"] .lpStop').click();
    __to(Math.ceil((a.TR.tick + 2) / 32) * 32 + 1);
    out.stopped = __st(6);
    out.ownPart = !(LV.voices[6][0] && LV.voices[6][0].f.riff);
    /* undo: the layer off; again: the pad cleared; redo: back */
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z' }));
    out.undone = __take(6).notes.map(n => n.n - __key0());
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z' }));
    out.cleared = __st(6);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    out.back = !!__take(6);
    return out;
  });
  assert.deepEqual(r.first, [0, 2]);
  assert.deepEqual(r.replaced, [5], 'the pass replaced what it went over');
  assert.equal(r.stopped, 'stop');
  assert.ok(r.ownPart, 'the set’s own part is back');
  assert.deepEqual(r.undone, [0, 2], 'undo brings the replaced notes back');
  assert.equal(r.cleared, 'empty');
  assert.equal(r.back, true);
  assert.deepEqual(errors, []);
});

test('Looper: ⟲ Capture makes what you just played a loop, without arming', async () => {
  const { page, errors } = await setUp();
  const r = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV;
    LV.ctl.soloT = 3;
    __to(40);
    const b = Math.ceil(a.TR.tick / 32) * 32 + 32;
    /* a bar's riff, played twice */
    for (const o of [0, 32]) {
      __play(0, b + o, 4);
      __play(3, b + o + 8, 4);
      __play(7, b + o + 16, 8);
    }
    __to(b + 64 + 4);
    return null;
  });
  /* (the button's label follows on the next frames) */
  await page.waitForTimeout(500);
  const r2 = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV;
    const label = document.querySelector('.lpCap').textContent;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
    const f = __take(3);
    __to(Math.ceil((a.TR.tick + 2) / 32) * 32 + 1);
    return {
      label,
      bars: f && f.bars,
      notes: f && f.notes.map(n => [n.s, n.n - __key0()]),
      playing: !!(LV.voices[3][0] && LV.voices[3][0].f.riff),
      st: __st(3)
    };
  });
  assert.equal(r, null);
  assert.match(r2.label, /Capture Bass · 2 bars/);
  assert.equal(r2.bars, 2);
  assert.deepEqual(r2.notes, [
    [0, 0],
    [4, 3],
    [8, 7],
    [16, 0],
    [20, 3],
    [24, 7]
  ]);
  assert.ok(r2.playing, 'it loops from the next bar');
  assert.equal(r2.st, 'play');
  assert.deepEqual(errors, []);
});

test('Looper: a bar’s count-in by default (it clicks), two bars to choose, the quick start still there', async () => {
  const { page, errors } = await setUp(false);
  const r = await page.evaluate(() => {
    const a = window.__app;
    const t = +document.querySelector('.lpPad').dataset.t;
    __to(40);
    __tap(t);
    const one = { st: __st(t), countIn: a.TR.countIn };
    __to(95);
    one.before = __st(t);
    __to(97);
    one.after = __st(t);
    return { t, one };
  });
  /* tapped on beat 2 of bar 2: the next bar line is bar 3 (tick 64), then a bar's count-in: tick 96 */
  assert.equal(r.one.st, 'wait');
  assert.equal(r.one.countIn, 96, 'the count-in clicks up to the start');
  assert.equal(r.one.before, 'wait');
  assert.equal(r.one.after, 'rec');
  /* two bars, from ⚙ (once the loop is closed: it can't change while recording) */
  await page.evaluate(() => {
    __tap(+document.querySelector('.lpPad').dataset.t);
    __to(window.__app.TR.tick + 300);
  });
  const sel = page.locator('select', { has: page.locator('option[value=count2]') }).first();
  await page.evaluate(() => document.querySelector('#lvF-loops .riffOpts')?.setAttribute('open', ''));
  await sel.selectOption('count2');
  const two = await page.evaluate(() => {
    const a = window.__app;
    /* another pad, on beat 1 of a bar: the next bar line two beats on, then two bars */
    const t2 = +document.querySelectorAll('.lpPad')[1].dataset.t;
    __to(Math.ceil(a.TR.tick / 32) * 32 + 32);
    const at = a.TR.tick;
    __tap(t2);
    return { at, countIn: a.TR.countIn, st: __st(t2) };
  });
  assert.equal(two.st, 'wait');
  assert.equal(two.countIn, two.at + 32 + 64);
  const opts = JSON.parse(await page.evaluate('localStorage.getItem("mc707-live-loop-rec")'));
  assert.equal(opts.count, 'count2', 'kept');
  assert.deepEqual(errors, []);
});
