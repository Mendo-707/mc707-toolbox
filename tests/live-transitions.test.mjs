// Live Mode transitions: New patterns lands the whole new set on a downbeat after 2 bars (a fill leading
// in), and a new genre picked while playing comes in the same way while the tempo glides to it.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

async function playing() {
  const o = await openApp({ storage: { 'mc707-live-pick': '0' } });
  await o.page.evaluate(() => {
    document.getElementById('startOv')?.remove();
    window.__app.scene.setMode('live');
    document.getElementById('lvPickOv')?.remove();
    window.__app.liveStart(0);
  });
  await o.page.waitForFunction(() => window.__app.TR.playing && window.__app.TR.tick > 4);
  return o;
}

test('New patterns: tones out at the next bar, a fill in the last bar, everything new on the downbeat', async () => {
  const { page, errors } = await playing();
  const r = await page.evaluate(() => {
    const a = window.__app,
      L = a.LV;
    L.fills = true;
    const bars = a.live.blend();
    const at = type => (L.cues.find(c => c.type === type) || {}).tick;
    return {
      bars,
      blend: at('blend'),
      fill: at('fill'),
      scene: at('scene'),
      hard: L.cues.find(c => c.type === 'scene').hard
    };
  });
  assert.equal(r.bars, 2);
  assert.equal(r.blend % 32, 0, 'starts on a bar');
  assert.equal(r.scene - r.blend, 64, 'lands 2 bars later');
  assert.equal(r.fill, r.scene - 32, 'the fill plays the last bar');
  assert.equal(r.hard, true, 'the new set lands at full level');
  /* on Hard cut it takes a single bar */
  const one = await page.evaluate(() => {
    const a = window.__app;
    a.LV.entry = 'hard';
    return a.live.blend();
  });
  assert.equal(one, 1);
  assert.deepEqual(errors, []);
});

test('a new genre while playing: its set comes in on the beat and the tempo glides to it', async () => {
  const { page, errors } = await playing();
  const pick = await page.evaluate(() => {
    const a = window.__app,
      L = a.LV;
    /* a style far from this tempo, but not half or double it */
    const s = a.STYLES.filter(x => x.id !== L.style)
      .filter(x => Math.abs(x.bpm[2] / L.bpm - 2) > 0.1 && Math.abs(x.bpm[2] / L.bpm - 0.5) > 0.03)
      .sort((x, y) => Math.abs(y.bpm[2] - L.bpm) - Math.abs(x.bpm[2] - L.bpm))[0];
    return { from: L.bpm, to: s.bpm[2], name: s.name };
  });
  await page.evaluate(() => window.__app.live.genre());
  await page.fill('#lvPickOv .lpSearch', pick.name);
  await page
    .locator('#lvPickOv .lpStyle', { has: page.locator('.lpName', { hasText: new RegExp('^' + pick.name + '$') }) })
    .first()
    .click();
  const g = await page.evaluate(() => window.__app.LV.glide);
  assert.ok(g, 'a glide is set');
  assert.equal(g.from, pick.from);
  assert.equal(g.t1 - g.t0, 128, 'a big change glides over 4 bars');
  assert.equal(g.t0 % 32, 0, 'from the next bar');
  /* along the way the tempo moves only one way, and lands on the new one */
  const seen = [];
  await page.waitForFunction(
    seen => {
      const a = window.__app;
      seen.push(a.hooks.liveTempo());
      return a.TR.tick >= a.LV.glide.t1;
    },
    seen,
    { polling: 50, timeout: 30000 }
  );
  const temps = await page.evaluate(() => window.__app.hooks.liveTempo());
  assert.equal(temps, pick.to);
  assert.deepEqual(errors, []);
});
