// The mixers (song/song-mixer.js, live/live-mixer.js, services/mixer-strip.js, services/popout.js): each
// opens in a window of its own; Song's is the song's mix (saved, undoable, sent as CCs), Live's is Live's
// own (kept apart from the song's, sent at Start, mutes on the beat while playing).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

/* move a range input in the mixer window to v */
const setRange = (loc, v) =>
  loc.evaluate((e, v) => {
    e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
    e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  }, v);
const ccSent = (page, ch, n, v) =>
  page.evaluate(([ch, n, v]) => window.__out.some(b => b[0] === (0xb0 | ch) && b[1] === n && b[2] === v), [ch, n, v]);

test('Song mixer: a window of its own; level, pan, sends, velocity, mute and solo go into the song and to the MC-707', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  const [win] = await Promise.all([page.waitForEvent('popup'), page.click('#bMixer')]);
  await win.waitForSelector('.mxStrip');
  assert.equal(await win.locator('.mxStrip:not(.mxMaster)').count(), 8, 'a strip per track');
  assert.ok((await win.title()).includes('Song mixer'));
  await page.evaluate('window.__out.length = 0');
  /* track 4: level, pan and reverb */
  const s4 = win.locator('.mxStrip').nth(3);
  await setRange(s4.locator('.mxFader'), 80);
  await setRange(s4.locator('.mxKnob').nth(0), 30);
  await setRange(s4.locator('.mxKnob').nth(1), 50);
  const cc = await page.evaluate('window.__app.S.tracks[3].cc');
  assert.deepEqual([cc[7], cc[10], cc[91]], [80, 30, 50], 'saved in the song');
  const ch = (await page.evaluate('window.__app.S.tracks[3].ch')) - 1;
  assert.ok(await ccSent(page, ch, 7, 80), 'level sent as CC 7');
  assert.ok(await ccSent(page, ch, 10, 30), 'pan sent as CC 10');
  /* undo takes the reverb back, and the window follows (Undo clicked: a key sent to the song's window can
     be held back while the mixer's window has the focus) */
  await page.bringToFront();
  await page.locator('#bUndo').click();
  /* the window redraws on its animation frames, which a browser can hold back for a window behind */
  await win.bringToFront();
  await page.waitForFunction(() => !window.__app.S.tracks[3].cc[91], null, { polling: 100 });
  /* polled on a timer: a window's animation frames (Playwright's default polling) can be held back */
  await win.waitForFunction(
    () => document.querySelectorAll('.mxStrip')[3].querySelectorAll('.mxKnob')[1].value === '0',
    null,
    { polling: 100 }
  );
  /* mute from the window; the song's track header follows */
  await s4.locator('.mxTg.mute').click();
  assert.equal(await page.evaluate('window.__app.S.tracks[3].mute'), true);
  /* (polled on a timer: the song's window is behind, and its animation frames can be held back) */
  await page.waitForFunction(() => document.querySelectorAll('#arrInner .ms.m.on').length === 1, null, {
    polling: 100
  });
  /* a mute in the song shows in the window */
  await page.evaluate(() => {
    window.__app.S.tracks[5].solo = true;
  });
  await win.waitForFunction(() => document.querySelectorAll('.mxStrip')[5].classList.contains('solo'), null, {
    polling: 100
  });
  /* Space in the window starts the song */
  await win.locator('.mxTitle').click();
  await win.keyboard.press('Space');
  await page.waitForFunction(() => window.__app.TR.playing, null, { timeout: 5000, polling: 100 });
  await win.waitForFunction(() => [...document.querySelectorAll('.mxLight')].some(l => +l.style.opacity > 0.3), null, {
    timeout: 8000
  });
  await page.keyboard.press('Space');
  /* closing the window and opening it again */
  await win.close();
  const [win2] = await Promise.all([page.waitForEvent('popup'), page.click('#bMixer')]);
  await win2.waitForSelector('.mxStrip');
  assert.equal(await win2.locator('.mxStrip').nth(3).locator('.mxFader').inputValue(), '80');
  assert.deepEqual(errors, []);
});

test('Live mixer: its own mix, sent at Start, mutes on the beat', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.click('#menubar .mtab[data-mode=live]');
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelectorAll('.lvGenreOv,.gpOv').forEach(e => e.remove()));
  const [win] = await Promise.all([page.waitForEvent('popup'), page.click('#lvMixer')]);
  await win.waitForSelector('.mxStrip');
  assert.ok((await win.title()).includes('Live mixer'));
  /* Live's level for track 2 is its own: the song's stays as it was */
  const s2 = win.locator('.mxStrip').nth(1);
  await setRange(s2.locator('.mxFader'), 64);
  /* saved with Live once the fader rests */
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('mc707-live') || '{}').mix?.lvl?.[1] === 64, null, {
    timeout: 3000,
    polling: 100
  });
  assert.equal(await page.evaluate('(window.__app.S.tracks[1].cc || {})[7]'), undefined, 'the song’s mix untouched');
  /* Start sends Live's mix */
  await page.evaluate('window.__out.length = 0');
  await page.evaluate(() => document.querySelector('#lvStart').click());
  await page.waitForFunction(() => window.__app.TR.playing, null, { timeout: 5000, polling: 100 });
  const ch = (await page.evaluate('window.__app.S.tracks[1].ch')) - 1;
  await page.waitForFunction(
    ([ch]) => window.__out.some(b => b[0] === (0xb0 | ch) && b[1] === 7 && b[2] === 64),
    [ch],
    {
      timeout: 3000,
      polling: 100
    }
  );
  /* a mute waits for the beat (blinking), then lands */
  await s2.locator('.mxTg.mute').click();
  await win.waitForFunction(() => document.querySelectorAll('.mxStrip')[1].querySelector('.mxTg.mute.on'), null, {
    polling: 100
  });
  await page.waitForFunction(() => window.__app.LV.mute[1] === true, null, { timeout: 4000, polling: 100 });
  /* solo track 1: the others go quiet; again: they come back */
  await win.locator('.mxStrip').nth(0).locator('.mxTg.solo').click();
  await page.waitForFunction(() => [2, 3, 4, 5, 6, 7].every(t => window.__app.LV.mute[t]), null, {
    timeout: 4000,
    polling: 100
  });
  await win.locator('.mxStrip').nth(0).locator('.mxTg.solo').click();
  await page.waitForFunction(() => [2, 3, 4, 5, 6, 7].every(t => !window.__app.LV.mute[t]), null, {
    timeout: 4000,
    polling: 100
  });
  assert.equal(await page.evaluate('window.__app.LV.mute[1]'), true, 'a track muted before the solo stays muted');
  await page.evaluate(() => document.querySelector('#lvStart').click());
  assert.deepEqual(errors, []);
});

test('Mixers in the Windows app: borderless, dragged by the header, with pin, minimise and close', async () => {
  const { page, errors } = await openApp();
  /* stand in for the Windows app's window controls (preload.js) */
  await page.addInitScript(() => {
    window.__pop = [];
    window.toolbox = { popWin: async (name, act, on) => (window.__pop.push([name, act, on]), !!on) };
  });
  await page.reload();
  await page.waitForFunction(() => window.__app);
  const [win] = await Promise.all([page.waitForEvent('popup'), page.click('#bMixer')]);
  await win.waitForSelector('.mxStrip');
  assert.equal(await win.evaluate(() => document.body.classList.contains('popFrameless')), true);
  /* the header drags the window (wait: run from the source, the styles load a moment later) */
  await win.waitForFunction(
    () => getComputedStyle(document.querySelector('.mxTop')).getPropertyValue('-webkit-app-region') === 'drag'
  );
  await win.locator('.popWb.pin').click();
  await win.waitForSelector('.popWb.pin.on');
  await win.locator('.popWb.min').click();
  assert.deepEqual(await page.evaluate('window.__pop'), [
    ['mc707-song-mixer', 'top', true],
    ['mc707-song-mixer', 'min', undefined]
  ]);
  /* the click closes the window, which can end it before the click itself returns */
  await Promise.all([
    win.waitForEvent('close', { timeout: 3000, polling: 100 }).catch(() => {}),
    win
      .locator('.popWb.x')
      .click({ noWaitAfter: true })
      .catch(e => assert.match(String(e), /closed/))
  ]);
  assert.equal(win.isClosed(), true, 'closed');
  assert.deepEqual(errors, []);
});

test('Mixers: each track’s FILTER, MOD, FX and SOUND knobs (CC 80-83), sent once set', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  const [win] = await Promise.all([page.waitForEvent('popup'), page.click('#bMixer')]);
  await win.waitForSelector('.mxStrip');
  const s4 = win.locator('.mxStrip').nth(3),
    knobs = s4.locator('.mxKnobs .mxKnob');
  assert.equal(await knobs.count(), 4, 'Filter, Mod, FX and Sound');
  assert.equal(await s4.locator('.mxKnobs .mxRow.unset').count(), 4, 'none set yet');
  await page.evaluate('window.__out.length = 0');
  /* the song's mix goes out without the knobs nobody set */
  await win.locator('button', { hasText: 'Send to MC-707' }).click();
  assert.equal(
    await page.evaluate(() => window.__out.filter(b => (b[0] & 0xf0) === 0xb0 && b[1] >= 80 && b[1] <= 83).length),
    0
  );
  await setRange(knobs.nth(0), 30);
  await setRange(knobs.nth(3), 110);
  const ch = (await page.evaluate('window.__app.S.tracks[3].ch')) - 1;
  assert.ok(await ccSent(page, ch, 80, 30), 'Filter as CC 80');
  assert.ok(await ccSent(page, ch, 83, 110), 'Sound as CC 83');
  const cc = await page.evaluate('window.__app.S.tracks[3].cc');
  assert.deepEqual([cc[80], cc[83], cc[81]], [30, 110, undefined], 'saved in the song');
  await page.evaluate('window.__out.length = 0');
  await win.locator('button', { hasText: 'Send to MC-707' }).click();
  assert.ok(await ccSent(page, ch, 80, 30), 'a set knob goes out with the mix');
  /* Live's mixer: a track's own knob rest, else Live's knob panel's */
  await win.close();
  await page.evaluate(() => document.querySelector('.mtab[data-mode=live]').click());
  const [lw] = await Promise.all([page.waitForEvent('popup'), page.click('#lvMixer')]);
  await lw.waitForSelector('.mxStrip');
  const l2 = lw.locator('.mxStrip').nth(1).locator('.mxKnobs .mxKnob');
  assert.equal(await l2.count(), 4);
  await setRange(l2.nth(2), 20);
  assert.equal(await page.evaluate('window.__app.LV.mix.fx[1]'), 20, 'Live keeps it in its own mix');
  assert.equal(await page.evaluate('window.__app.LV.mix.fx[2]'), null, 'other tracks follow the knob panel');
  assert.deepEqual(errors, []);
});
