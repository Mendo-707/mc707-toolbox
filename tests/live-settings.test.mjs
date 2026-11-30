// Live Settings (live/settings-page.js) and the Live template project (ui/live-template.js): the page's
// parts, keys and closing; the project's clips and scenes; and Live switching to those clips as its
// scenes play (live/scene-clips.js).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

async function openLive() {
  const o = await openApp({ storage: { 'mc707-live-pick': '0' } });
  await o.page.click('#menubar .mtab[data-mode=live]');
  await o.page.waitForTimeout(300);
  await o.page.evaluate(() => document.querySelector('#lvPickOv')?.remove());
  return o;
}

test('Live Settings: a page of its own, its parts down the side, arrow keys and Escape', async () => {
  const { page, errors } = await openLive();
  await page.evaluate(() => document.querySelector('#lvPadSet').click());
  assert.equal(await page.isVisible('#lvSettings'), true);
  assert.deepEqual(await page.locator('.lsTab').allInnerTexts(), [
    '▶\nPlayback',
    '▦\nMC-707 Pads',
    '♫\nKeyboards and Raven',
    '◎\nKnobs and Controls',
    '●\nLoop Rec',
    '★\nLive Template'
  ]);
  /* Playback holds Live's playback controls */
  await page.click('.lsTab[data-tab=play]');
  assert.equal(await page.isVisible('#lvFlavor'), true);
  /* MC-707 Pads: the top row of 8 above the bottom row */
  await page.click('.lsTab[data-tab=pads]');
  assert.equal(await page.locator('.lvPadCfg').count(), 16);
  assert.equal(await page.locator('.lvPadCfg.low').count(), 8);
  const tops = await page.evaluate(() =>
    [...document.querySelectorAll('.lvPadCfg')].map(e => [e.classList.contains('low'), e.getBoundingClientRect().top])
  );
  assert.ok(
    Math.max(...tops.filter(x => !x[0]).map(x => x[1])) < Math.min(...tops.filter(x => x[0]).map(x => x[1])),
    'the top row is above the bottom row'
  );
  /* Keyboards and Raven: the switch and presets, the two keyboards, then what the keys do */
  await page.click('.lsTab[data-tab=keys]');
  assert.ok((await page.locator('.rvP').count()) >= 8);
  const cards = await page.locator('.lsCard > h4').allInnerTexts();
  assert.ok(cards.includes('MC-707 in Keyboard Mode') && cards.includes('USB Keyboard'), cards.join());
  assert.equal(await page.locator('#ctlIn').count(), 1);
  assert.deepEqual(await page.locator('.lsCols.three .rvCard > b').allInnerTexts(), [
    'Mutes',
    'Key Changes',
    'Solo and Wheels'
  ]);
  /* a choice redraws the part in place */
  await page.locator('.rvCard', { hasText: 'Mutes' }).locator('button', { hasText: 'Hold' }).click();
  assert.equal(await page.evaluate(() => window.__app.LV.ctl.muteMode), 'hold');
  assert.equal(await page.isVisible('.lsTab.on[data-tab=keys]'), true);
  /* arrow keys move between the parts */
  await page.focus('.lsTab.on');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getAttribute('.lsTab.on', 'data-tab'), 'knobs');
  assert.equal((await page.locator('.ctlRow').count()) > 8, true, 'the controller mapping shows open');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getAttribute('.lsTab.on', 'data-tab'), 'tpl');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#lvSettings'), false);
  /* the genre picker opens it on Live Template */
  await page.evaluate(() => {
    document.querySelector('#lvPadSet').click();
    document.querySelector('.lsHead .btn').click();
  });
  assert.equal(await page.isVisible('#lvSettings'), false, 'Done closes it');
  assert.deepEqual(errors, []);
});

test('Live template project: clips with sounds, the set’s scenes picking them, and Live switching to them', async () => {
  const { page, errors } = await openLive();
  await page.evaluate(() => document.querySelector('#lvPadSet').click());
  await page.click('.lsTab[data-tab=tpl]');
  await page.waitForSelector('#ltSave');
  const r = await page.evaluate(async () => {
    const a = window.__app,
      LV = a.LV,
      made = await a.tpl.live(),
      read = a.tpl.read(made.bytes),
      scenes = LV.scenes.filter(s => s.kind !== 'flash');
    a.tpl.liveAssign(made);
    return {
      scenes: made.scenes,
      want: scenes.length,
      kinds: read.map(x => x.kind),
      tracks: a.S.tracks.map(x => x.type),
      clips: read.map(x => x.clips.filter(Boolean).length),
      /* MC-707 scene i picks: Peak (clip 2) in the peaks, Main (1) in the grooves */
      picks: scenes.map((s, i) => [s.name, read[3].picks[i], read[0].picks[i]]),
      have: made.have,
      map: a.S.clipMap.map(m => m.n),
      on: LV.sceneClips && LV.sceneClips.on
    };
  });
  assert.equal(r.scenes, r.want);
  assert.deepEqual(r.kinds, r.tracks, 'the tracks are the set’s drum and tone tracks');
  /* a clip for each sound found: 4 on the bass; drums only when the library has kits */
  assert.deepEqual(r.clips, r.have, 'a clip for each sound');
  assert.equal(r.have[3], 4);
  for (const [name, bass, drums] of r.picks) {
    const want = /^Peak/.test(name) ? 2 : /Groove B/.test(name) ? 3 : /Stripped|Tool/.test(name) ? 4 : 1;
    assert.equal(bass, want, name + ': the bass clip');
    assert.equal(drums, r.have[0] ? (/^Peak/.test(name) ? 2 : 1) : 0, name + ': the drum clip (Main and Peak)');
  }
  assert.deepEqual(
    r.map,
    r.have.map(n => n || 1),
    'the clip map knows the new clips'
  );
  assert.equal(r.on, true);
  /* playing the set: each scene switches the bass to its clip */
  const k = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV,
      out = [];
    const i = LV.scenes.findIndex(s => /^Peak/.test(s.name) && s.cells[3]);
    a.ensureAudio();
    a.liveScene(i, 0, true);
    out.push(a.PCLAST[3]);
    return out;
  });
  assert.equal(k[0], 1, 'the bass switched to its Peak clip (program change 1)');
  assert.deepEqual(errors, []);
});

test('Live Settings: the button at the top of Live Mode opens it', async () => {
  const { page, errors } = await openLive();
  assert.equal(await page.isVisible('#lvSetTop'), true);
  await page.click('#lvSetTop');
  assert.equal(await page.isVisible('#lvSettings'), true);
  assert.deepEqual(errors, []);
});
