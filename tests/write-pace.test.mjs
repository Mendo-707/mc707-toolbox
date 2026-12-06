// A knob turned fast doesn't flood the MC-707: a SysEx parameter goes at most every 40 ms (its last value
// always), a Live mixer knob's CC at most every 25 ms, and the Live state saves once the knob rests.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('a fast-turned effect setting: few SysEx writes, the last value lands', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  const r = await page.evaluate(async () => {
    const F = window.__app.hooks.fx;
    window.__out.length = 0;
    /* 60 moves of the reverb level in 300 ms (a fast flick of the knob) */
    const t0 = performance.now();
    for (let v = 0; v < 60; v++) {
      F.setMaster('revLevel', v * 2);
      await new Promise(res => setTimeout(res, 5));
    }
    await F.total.flush?.();
    await new Promise(res => setTimeout(res, 300));
    const sx = window.__out.filter(b => b[0] === 0xf0 && b.length < 24 && b.slice(0, 10).includes(0x12));
    return { n: sx.length, ms: performance.now() - t0, last: sx.at(-1)?.at(-3) };
  });
  assert.ok(r.n >= 2 && r.n <= Math.ceil(r.ms / 40) + 2, 'paced: ' + r.n + ' writes in ' + Math.round(r.ms) + ' ms');
  assert.equal(r.last, 118, 'the last value went out');
  assert.deepEqual(errors, []);
});

test('a fast-turned Live mixer knob: CCs paced, the last one sent, saved once it rests', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.click('#menubar .mtab[data-mode=live]');
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelectorAll('.lvGenreOv,.gpOv').forEach(e => e.remove()));
  const [win] = await Promise.all([page.waitForEvent('popup'), page.click('#lvMixer')]);
  await win.waitForSelector('.mxStrip');
  const ch = (await page.evaluate('window.__app.S.tracks[1].ch')) - 1;
  await page.evaluate('window.__out.length = 0; localStorage.removeItem("mc707-live")');
  const ms = await win.evaluate(async () => {
    const f = document.querySelectorAll('.mxStrip')[1].querySelector('.mxFader');
    const t0 = performance.now();
    for (let v = 20; v <= 110; v += 2) {
      f.value = v;
      f.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(res => setTimeout(res, 4));
    }
    return performance.now() - t0;
  });
  assert.equal(await page.evaluate('localStorage.getItem("mc707-live")'), null, 'not saved on every move');
  await page.waitForTimeout(600);
  const cc = await page.evaluate(ch => window.__out.filter(b => b[0] === (0xb0 | ch) && b[1] === 7).map(b => b[2]), ch);
  assert.ok(cc.length <= Math.ceil(ms / 25) + 2, 'paced: ' + cc.length + ' CCs in ' + Math.round(ms) + ' ms');
  assert.equal(cc.at(-1), 110, 'the last value went out');
  assert.equal(await page.evaluate('JSON.parse(localStorage.getItem("mc707-live")).mix.lvl[1]'), 110, 'saved');
  assert.deepEqual(errors, []);
});
