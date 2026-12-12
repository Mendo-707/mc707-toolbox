// Behaviour tests: saved work loads, every screen opens without errors, and the main features still work.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openApp, closeBrowser, readFixture, ROOT } from './helpers.mjs';

after(closeBrowser);

const SAVED = {
  'mc707-song-mode-v1': readFixture('song-v0.10.json'),
  'mc707-live': readFixture('live-settings-v0.10.json')
};

/* open the editor's Starters menu, the group holding `name`, and pick it */
async function starter(page, name) {
  await page.locator('.zcActs button', { hasText: 'Starters' }).click();
  const item = page.locator('.cmenu.subm .cmi', { hasText: name }).first();
  await page.locator('.cmenu .cmi.sub', { has: item }).first().click();
  await item.click();
}

test('a song and Live settings saved by v0.10.0 load unchanged', async () => {
  const { page, errors } = await openApp({ storage: SAVED });
  const r = await page.evaluate(() => {
    const a = window.__app;
    return {
      clips: a.S.clips.length,
      marks: a.S.clipMarks.length,
      scene: a.S.markers[0].scene,
      clipAuto: a.S.clipAuto,
      style: a.LV.style,
      theme: a.LV.theme,
      preset: a.LV.ctl.preset,
      brk: a.LV.brkStyle,
      flags: document.querySelectorAll('.cmk').length
    };
  });
  assert.deepEqual(r, {
    clips: 10,
    marks: 3,
    scene: 2,
    clipAuto: true,
    style: 'neuro',
    theme: 'studio',
    preset: 'flkey61',
    brk: 'roll',
    flags: 3
  });
  assert.deepEqual(errors, []);
});

test('every screen and dialog opens without errors', async () => {
  const { page, errors } = await openApp({ storage: SAVED });
  const closeMenus = () => page.evaluate(() => document.querySelectorAll('.cmenu').forEach(m => m.remove()));
  // Song Mode: right-click menus
  for (const sel of ['.rcells', '.clip', '.lane[data-t="5"]', '.thead', '#bPlay']) {
    await page
      .locator(sel)
      .first()
      .click({
        button: 'right',
        position: { '.rcells': { x: 300, y: 8 }, '.lane[data-t="5"]': { x: 900, y: 20 } }[sel]
      });
    assert.ok((await page.locator('.cmenu').count()) > 0, 'right-click menu on ' + sel);
    await closeMenus();
  }
  await page.locator('.clip').first().click();
  await page.click('#grabBtn');
  assert.equal(await page.locator('#grabPop').count(), 1);
  await page.click('#grabPop .grabH .btn');
  await page.evaluate(() => document.querySelector('#bWiz').click());
  await page.waitForTimeout(300);
  assert.equal(await page.isVisible('#wiz'), true);
  await page.evaluate(() => {
    document.querySelector('#wiz').hidden = true;
  });
  // Live Mode
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(300);
  await page.locator('.lvTile').first().click({ button: 'right' });
  assert.ok((await page.locator('.cmenu').count()) > 0);
  await closeMenus();
  await page.locator('.lvPad').first().click({ button: 'right' });
  assert.ok((await page.locator('.cmenu').count()) > 0);
  await closeMenus();
  await page.locator('.lvEdit').first().click();
  assert.equal(await page.isVisible('#lvScEd'), true);
  await page.evaluate(() => document.querySelector('#lvPadSet').click()); // Live › Settings
  await page.click('.lsTab[data-tab=keys]');
  await page.waitForTimeout(200);
  assert.ok((await page.locator('.rvP').count()) >= 8);
  for (const tab of ['play', 'pads', 'knobs', 'loop', 'tpl']) {
    await page.click('.lsTab[data-tab=' + tab + ']');
    await page.waitForTimeout(150);
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#lvSettings'), false, 'Escape closes Live Settings');
  await page.click('#lvStart');
  await page.waitForTimeout(1500);
  await page.click('#lvLock');
  await page.waitForTimeout(300);
  await page.click('#lvStart');
  for (const th of ['neon', 'graphite', 'daylight', 'paper'])
    await page.evaluate(t => {
      const s = document.querySelector('#lvTheme') || null;
      if (s) {
        s.value = t;
        s.dispatchEvent(new Event('change'));
      }
    }, th);
  await page.click('#lvClipsBtn').catch(async () => {
    await page.evaluate(() =>
      [...document.querySelectorAll('#live button')].find(b => /Clips/.test(b.textContent)).click()
    );
  });
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#cmOv').count(), 1);
  await page.locator('.zcOpen').click();
  assert.equal(await page.locator('#zcOv').count(), 1, 'Edit ZenCore opens the editor');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#zcOv').count(), 0);
  await page.locator('.cmPad').nth(2).click({ button: 'right' });
  assert.ok((await page.locator('.cmenu').count()) > 0);
  await closeMenus();
  await page.evaluate(() => document.querySelector('#cmOv').remove());
  assert.deepEqual(errors, []);
});

test('Song Mode: clip changes chase from the middle, glue joins clips', async () => {
  const { page, errors } = await openApp({ storage: SAVED });
  const r = await page.evaluate(async () => {
    const a = window.__app,
      S = a.S;
    a.ensureAudio();
    await a.connectMidi();
    window.__out.length = 0;
    S.cursor = 3;
    a.startSong();
    a.TICKER.stop();
    a.stopAll();
    const pcs = window.__out.filter(m => (m[0] & 0xf0) === 0xc0);
    // glue: split a clip in two touching halves, then glue them back
    const c = S.clips.find(x => x.len >= 2),
      n0 = S.clips.length,
      half = c.len / 2;
    S.clips.push({ ...c, id: 'cX', start: c.start + half, len: half, off: (c.off || 0) + half });
    c.len = half;
    a.glueClips(a.glueRun(c, 'next'));
    return { pcs, glued: S.clips.length === n0 };
  });
  const has = (st, v) => r.pcs.some(m => m[0] === st && m[1] === v);
  assert.ok(has(0xc3, 1) && has(0xc4, 1), 'tracks 4 and 5 switch to clip 2 when playing from bar 4');
  assert.equal(r.glued, true);
  assert.deepEqual(errors, []);
});

test('Live Mode: lock holds the loop, a controller keyboard mutes and solos', async () => {
  const { page, errors } = await openApp({ storage: SAVED });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('#lvMidi').click()); // Live › Connect MC-707
  await page.waitForTimeout(300);
  const r = await page.evaluate(async () => {
    const a = window.__app,
      LV = a.LV;
    LV.vary = 100;
    LV.auto = true;
    a.liveStart(0);
    a.TICKER.stop();
    const step = n => {
      for (let i = 0; i < n; i++) {
        a.processTick(a.TR.tick, a.TR.nextTime);
        a.advance();
      }
    };
    step(64);
    document.querySelector('#lvLock').click();
    const ids0 = JSON.stringify(LV.voices.map(v => v.map(x => x.f.id)));
    step(32 * 24);
    const held = JSON.stringify(LV.voices.map(v => v.map(x => x.f.id))) === ids0;
    // controller keyboard (FLkey preset from the saved settings): lowest octave = mutes, hold mode
    const base = LV.ctl.base;
    window.__key([0x90, base + 3, 100]);
    step(16);
    const muted = !!LV.mute[3];
    window.__key([0x80, base + 3, 0]);
    step(16);
    const back = !LV.mute[3];
    window.__out.length = 0;
    window.__key([0x90, base + 30, 90]);
    const solo = window.__out.find(m => (m[0] & 0xf0) === 0x90);
    a.stopAll();
    return { held, muted, back, soloCh: solo ? (solo[0] & 15) + 1 : null };
  });
  assert.equal(r.held, true, 'locked loop keeps its patterns');
  assert.equal(r.muted, true, 'holding a mute key mutes Bass');
  assert.equal(r.back, true, 'releasing it brings Bass back');
  assert.equal(r.soloCh, 4, 'keys above the zones play the Bass track (channel 4)');
  assert.deepEqual(errors, []);
});

test('MC-101 mode hides the unused tracks', async () => {
  const { page, errors } = await openApp({ storage: { ...SAVED, 'mc-device': '101' } });
  const r = await page.evaluate(() => [...document.querySelectorAll('.trow')].map(t => t.classList.contains('devoff')));
  assert.deepEqual(r, [false, true, true, false, false, true, false, true]);
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  await page.click('#lvStart');
  await page.waitForTimeout(800);
  await page.click('#lvStart');
  assert.deepEqual(errors, []);
});

test('MC-107 mode: 8 tracks on channels 1-8, an MC-101 on the cable, bank B written only once it answers', async () => {
  const { page, errors } = await openApp({ storage: { ...SAVED, 'mc-device': '107' } });
  const r = await page.evaluate(() => ({
    off: [...document.querySelectorAll('.trow')].map(t => t.classList.contains('devoff')),
    bankB: [...document.querySelectorAll('.ttype')].map(t => (t.classList.contains('hid') ? t.textContent : '')),
    ch: window.__app.S.tracks.map(t => t.ch),
    brand: document.querySelector('#menubar .mbrand').textContent
  }));
  assert.deepEqual(r.off, Array(8).fill(false), 'all eight tracks play');
  assert.deepEqual(r.bankB, ['', '', '', '', 'Bank B', 'Bank B', 'Bank B', 'Bank B']);
  assert.deepEqual(r.ch, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.match(r.brand, /MC-107 mode/);
  /* an MC-101 port does not switch it to MC-101 mode */
  await page.evaluate(() => window.__app.hooks.matchDevice('MC-101'));
  assert.match(await page.textContent('#menubar .mbrand'), /MC-107 mode/);
  /* nor do its ports named MC-707 (Roland's MC-707 driver, for its 20-channel audio) */
  await page.evaluate(() => window.__app.hooks.matchDevice('MC-707'));
  assert.match(await page.textContent('#menubar .mbrand'), /MC-107 mode/);
  const sysex = n => page.evaluate(n => window.__out.slice(n).filter(b => b[0] === 0xf0 && b[7] === 0x12), n);
  const idle = () =>
    page.waitForFunction(() => !/Reading/.test(document.querySelector('#zcStat').textContent), null, {
      timeout: 30000
    });
  const settle = async () => {
    let len = -1;
    while (len !== (len = await page.evaluate(() => window.__out.length))) await page.waitForTimeout(400);
  };
  const sendAll = async () => {
    await settle();
    const n = await page.evaluate(() => window.__out.length);
    await page.locator('.zcActs button', { hasText: /MC-\d{3} ▾/ }).click();
    await page.locator('.cmenu .cmi', { hasText: 'Send All' }).first().click();
    /* (a slow machine can take a while: up to 15 seconds) */
    for (let i = 0; i < 60 && !(await sysex(n)).length; i++) await page.waitForTimeout(250);
    return sysex(n);
  };
  /* track 2 (bank A) is sent as to an MC-101 (model 0x5E) */
  await page.evaluate(() => window.__app.zen.open(1, 0));
  /* the editor reads the clip first: send once that is over */
  await page.locator('#zcStat').waitFor();
  await idle();
  const two = await sendAll();
  assert.ok(two.length > 0 && two.every(b => b[6] === 0x5e), 'track 2 is sent, with the MC-101 model byte');
  await page.keyboard.press('Escape');
  /* track 6 (bank B) answers no read here, so nothing is written to it */
  await page.evaluate(() => window.__app.zen.open(5, 1));
  await idle();
  assert.match(await page.textContent('#zcOv'), /bank B\) did not answer/);
  assert.equal((await sendAll()).length, 0, 'no SysEx for a bank B track that has not answered');
  await page.keyboard.press('Escape');
  /* once its clip answers a read at the MC-707's address, it is written to */
  await page.evaluate(() => {
    const l = window.__app.zen.slotAddr('tone', 5, 1);
    for (let i = 0; i < 32768; i++) window.__zcMem.set(l + i, 0);
  });
  await page.evaluate(() => window.__app.zen.open(5, 1));
  await settle();
  await page.locator('.zcActs button', { hasText: /MC-\d{3} ▾/ }).click();
  await page.locator('.cmenu .cmi', { hasText: 'Read from' }).first().click();
  await idle();
  assert.ok((await sendAll()).length > 0, 'a bank B track that answered is written to');
  assert.deepEqual(errors, []);
});

test('switching to MC-107 moves kit, bass, chords and lead to tracks 1-4, clips and all', async () => {
  const { page, errors } = await openApp({ storage: SAVED });
  const before = await page.evaluate(() => {
    const S = window.__app.S;
    return S.clips.map(c => S.tracks[c.t].name + ':' + c.pat).sort();
  });
  await page.locator('#menubar .mb', { hasText: 'Settings' }).first().click();
  await page.locator('#menubar .mdrop:not([hidden]) button', { hasText: 'Device' }).first().click();
  await page.getByText('MC-107 (MC-101 modded to 8 tracks)').click();
  await page.locator('[role=dialog] button', { hasText: 'Move them' }).click();
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => {
    const S = window.__app.S;
    return {
      names: S.tracks.map(t => t.name),
      ch: S.tracks.map(t => t.ch),
      clips: S.clips.map(c => S.tracks[c.t].name + ':' + c.pat).sort()
    };
  });
  assert.deepEqual(r.names, ['Drums 1', 'Bass', 'Chords', 'Lead', 'Drums 2', 'Drums 3', 'Pad', 'Pluck']);
  assert.deepEqual(r.ch, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(r.clips, before, 'every clip is still on the track it was on');
  await page.keyboard.press('Control+z');
  assert.equal(await page.evaluate(() => window.__app.S.tracks[1].name), 'Drums 2', 'one undo puts them back');
  assert.deepEqual(errors, []);
});

test('a new project and undo replace the whole song', async () => {
  const { page, errors } = await openApp({ storage: SAVED });
  const clips = () => page.evaluate(() => window.__app.S.clips.length);
  assert.equal(await clips(), 10);
  await page.locator('#arr').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+n');
  await page.waitForTimeout(200);
  const ok = page.locator('[role=dialog] button.on');
  if (await ok.count()) await ok.first().click();
  await page.waitForTimeout(200);
  assert.equal(await clips(), 0, 'Ctrl+N starts an empty project');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  assert.equal(await clips(), 10, 'Ctrl+Z brings the song back');
  assert.equal(await page.locator('.clip').count(), 10, 'and the arrangement shows it');
  assert.deepEqual(errors, []);
});

test('every hook in core/hooks.js is filled in when the app starts', async () => {
  // Lower modules call up the layers through hooks; a hook left empty would only fail when that path runs.
  const listed = [
    ...fs.readFileSync(path.join(ROOT, 'src', 'core', 'hooks.js'), 'utf8').matchAll(/^\/\/ {3}(\w+)\s+src\//gm)
  ].map(m => m[1]);
  assert.ok(listed.length > 0, 'hooks.js lists its hooks');
  const { page, errors } = await openApp();
  const missing = await page.evaluate(
    names =>
      names.filter(n => !['function', 'object'].includes(typeof window.__app.hooks[n]) || !window.__app.hooks[n]),
    listed
  );
  assert.deepEqual(missing, []);
  assert.deepEqual(errors, []);
});

test('a library pattern opens in the editor, is placed, saved to My patterns; K flips clips', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(() => {
    document.querySelector('#wiz').hidden = true;
  });
  const count = () => page.evaluate(() => Object.keys(window.__app.S.patterns).length);
  const n0 = await count();
  await page.locator('#libList .li').nth(2).click();
  assert.equal(await page.isVisible('.edView'), true, 'the library pattern is in the editor');
  assert.equal(await count(), n0, 'just looking adds nothing to the song');
  const g = await page.locator('#edGrid').boundingBox();
  await page.mouse.click(g.x + 26 * 3 + 5, g.y + 26 * 2 + 5);
  assert.equal(await count(), n0 + 1, 'the first edit keeps an edited copy');
  await page.locator('.edView button', { hasText: 'Save to My patterns' }).click();
  await page.waitForSelector('[role=dialog] input');
  await page.waitForTimeout(100);
  await page.keyboard.type('Mine 1');
  await page.keyboard.press('Enter');
  const clips = await page.evaluate(() => window.__app.S.clips.length);
  await page.locator('.edView button', { hasText: 'Place at playhead' }).click();
  assert.equal(await page.evaluate(() => window.__app.S.clips.length), clips + 1);
  await page.locator('#libTabs button', { hasText: 'Mine' }).click();
  assert.equal(await page.locator('#libList .li b').first().innerText(), 'Mine 1');
  await page.evaluate(() => {
    const S = window.__app.S;
    S.clipMap = S.clipMap || [];
    S.clipMap[0] = { n: 2, types: ['drums', 'drums'], names: ['', ''] };
  });
  await page.locator('.lane[data-t="0"] .clip').first().click();
  await page.evaluate(() => (window.__app.S.cursor = 4));
  await page.keyboard.press('Shift+K');
  await page.evaluate(() => (window.__app.S.cursor = 6));
  await page.keyboard.press('Shift+K');
  assert.deepEqual(await page.evaluate(() => window.__app.S.clipMarks), [
    { t: 0, bar: 4, k: 1 },
    { t: 0, bar: 6, k: 0 }
  ]);
  assert.deepEqual(errors, []);
});

test('ZenCore editor: edits go out as Roland SysEx, a sound reads back, MFX and kits open', async () => {
  const { page, errors } = await openApp();
  const hex = b => b.map(x => x.toString(16).padStart(2, '0')).join(' ');
  const sysex = n => page.evaluate(n => window.__out.slice(n).filter(b => b[0] === 0xf0 && b[7] === 0x12), n);
  const idle = () =>
    page.waitForFunction(() => !/Reading/.test(document.querySelector('#zcStat').textContent), null, {
      timeout: 20000
    });
  /* track 4, clip 1: the fake MC-707 is empty, so the first read finds nothing and gives up quickly */
  await page.evaluate(() => window.__app.zen.open(3, 0));
  await idle();
  assert.match(await page.textContent('#zcStat'), /did not answer/);
  /* a cutoff change is one DT1 at track 4 clip 1's partial 1 (30 66 20 32), value 500 in four nibbles */
  await page.locator('.zcTab', { hasText: 'Filter' }).click();
  let n = await page.evaluate(() => window.__out.length);
  await page.evaluate(() => {
    const r = [...document.querySelectorAll('.zcC')]
      .find(c => c.textContent.startsWith('Cutoff'))
      .querySelector('input[type=range]');
    r.value = 500;
    r.dispatchEvent(new Event('input'));
    r.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(80);
  assert.deepEqual((await sysex(n)).map(hex), ['f0 41 10 00 00 00 5d 12 30 66 20 32 00 01 0f 04 04 f7']);
  /* once the edits settle, the clip is selected again (program change 0 on track 4's channel) so the
     MC-707 redraws its screen; with the Screen switch off it is not */
  const pcs = n =>
    page.evaluate(
      n =>
        window.__out
          .slice(n)
          .filter(b => (b[0] & 0xf0) === 0xc0)
          .map(b => b.join(',')),
      n
    );
  await page.waitForTimeout(600);
  assert.deepEqual(await pcs(n), ['195,0']);
  await page.locator('.zcActs button', { hasText: /MC-\d{3} ▾/ }).click();
  await page.locator('.cmenu .cmi', { hasText: 'Refresh Its Screen' }).first().click();
  n = await page.evaluate(() => window.__out.length);
  await page.evaluate(() => {
    const r = [...document.querySelectorAll('.zcC')]
      .find(c => c.textContent.startsWith('Cutoff'))
      .querySelector('input[type=range]');
    r.value = 600;
    r.dispatchEvent(new Event('input'));
    r.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(600);
  assert.equal((await sysex(n)).length, 1);
  assert.deepEqual(await pcs(n), []);
  await page.locator('.zcActs button', { hasText: /MC-\d{3} ▾/ }).click();
  await page.locator('.cmenu .cmi', { hasText: 'Refresh Its Screen' }).first().click();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(600);
  /* undo sends the old value back */
  n = await page.evaluate(() => window.__out.length);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(80);
  assert.deepEqual((await sysex(n)).map(hex), ['f0 41 10 00 00 00 5d 12 30 66 20 32 00 03 0f 0f 77 f7']);
  /* a starter goes to the MC-707 whole; scrambled here and read back, every value matches */
  await starter(page, 'Sub 808');
  await page.waitForTimeout(600);
  const want = await page.evaluate(() => ({ ...window.__app.zen.ZE.snd.v }));
  await page.evaluate(() => {
    const E = window.__app.zen.ZE;
    for (const k in E.snd.v) if (typeof E.snd.v[k] === 'number') E.snd.v[k] = 0;
  });
  await page.locator('.zcActs button', { hasText: /MC-\d{3} ▾/ }).click();
  await page.locator('.cmenu .cmi', { hasText: 'Read from' }).first().click();
  await idle();
  assert.match(await page.textContent('#zcStat'), /Read 1151 of 1151 values/);
  const got = await page.evaluate(() => window.__app.zen.ZE.snd.v);
  assert.deepEqual(
    Object.keys(want).filter(k => want[k] !== got[k]),
    []
  );
  /* MFX: choosing Delay writes the type (30 66 01 00 = 37) and shows its parameters */
  await page.locator('.zcTab', { hasText: 'MFX' }).click();
  n = await page.evaluate(() => window.__out.length);
  await page.selectOption('.zcG select', '37');
  await page.waitForTimeout(500);
  assert.ok((await sysex(n)).map(hex).includes('f0 41 10 00 00 00 5d 12 30 66 01 00 25 44 f7'));
  assert.ok((await page.locator('.zcG legend', { hasText: 'Delay' }).count()) > 0);
  /* a drum track opens the kit editor with all 88 keys */
  await page.evaluate(() => window.__app.zen.open(0, 0));
  await idle();
  await page.locator('.zcTab', { hasText: 'Keys' }).click();
  assert.equal(await page.locator('.zcKey').count(), 88);
  assert.ok((await page.locator('.zcPadK').count()) >= 8, 'your pads, with their instruments');
  await page.locator('.zcActs button', { hasText: 'Done' }).click();
  assert.equal(await page.locator('#zcOv').count(), 0);
  assert.deepEqual(errors, []);
});

test('ZenCore editor reads a whole tone from an MC-707 that splits replies and sends strays', async () => {
  const { page, errors } = await openApp();
  const idle = () =>
    page.waitForFunction(() => !/Reading/.test(document.querySelector('#zcStat').textContent), null, {
      timeout: 30000
    });
  await page.evaluate(() => window.__app.zen.open(3, 0));
  await idle();
  await starter(page, 'Saw lead');
  await page.waitForTimeout(600);
  const want = await page.evaluate(() => ({ ...window.__app.zen.ZE.snd.v }));
  /* from now on the fake MC-707 answers like the real one */
  await page.evaluate(() => {
    window.__zcReal = true;
    window.__zcReqs = 0;
    const E = window.__app.zen.ZE;
    for (const k in E.snd.v) if (typeof E.snd.v[k] === 'number') E.snd.v[k] = 0;
  });
  await page.locator('.zcActs button', { hasText: /MC-\d{3} ▾/ }).click();
  await page.locator('.cmenu .cmi', { hasText: 'Read from' }).first().click();
  await idle();
  assert.match(await page.textContent('#zcStat'), /Read 1151 of 1151 values/);
  const got = await page.evaluate(() => window.__app.zen.ZE.snd.v);
  assert.deepEqual(
    Object.keys(want).filter(k => want[k] !== got[k]),
    [],
    'every value read back correctly'
  );
  /* one request per run, no slow one-by-one fallback */
  const reqs = await page.evaluate(() => window.__zcReqs);
  assert.ok(reqs <= 70, 'read in ' + reqs + ' requests');
  assert.deepEqual(errors, []);
});

test('ZenCore effects: settings survive the MC-707 resetting them after a type change', async () => {
  const { page, errors } = await openApp();
  const idle = () =>
    page.waitForFunction(() => !/Reading/.test(document.querySelector('#zcStat').textContent), null, {
      timeout: 30000
    });
  /* like a real MC-707: 150 ms after the MFX type is written, its 32 settings are set to 0 */
  await page.evaluate(() => {
    const lin = a => (a[0] << 21) | (a[1] << 14) | (a[2] << 7) | a[3];
    const mfx = lin([0x30, 0x66, 0x01, 0x00]);
    window.__onDT1 = l => {
      if (l !== mfx) return;
      setTimeout(() => {
        for (let i = 0; i < 32; i++) [8, 0, 0, 0].forEach((x, j) => window.__zcMem.set(mfx + 16 + i * 4 + j, x));
      }, 150);
    };
    window.__slot = n => {
      const b = [0, 1, 2, 3].map(j => window.__zcMem.get(mfx + 16 + (n - 1) * 4 + j));
      return ((b[0] << 12) | (b[1] << 8) | (b[2] << 4) | b[3]) - 32768;
    };
  });
  await page.evaluate(() => window.__app.zen.open(3, 0));
  await idle();
  await page.locator('.zcTab', { hasText: 'MFX' }).click();
  /* Enhancer (7): Sens, Mix, Low Gain, High Gain, Level */
  await page.selectOption('.zcG select', '7');
  await page.waitForTimeout(1500);
  assert.deepEqual(
    await page.evaluate(() => [1, 2, 3, 4, 5].map(window.__slot)),
    [64, 64, 15, 15, 127],
    'the MC-707 ends up with the starting values (0 dB is stored as 15)'
  );
  const lvl = await page.evaluate(() =>
    [...document.querySelectorAll('.zcC')].find(c => /^Level/.test(c.textContent)).textContent.replace(/\s+/g, '')
  );
  assert.equal(lvl, 'Level127');
  /* undo goes back to the previous type and its settings, also after the reset */
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__app.zen.ZE.snd.v['MFX.mfxType']), 0);
  assert.deepEqual(errors, []);
});

test('ZenCore previews, envelope numbers, shape presets, copying and the starter sounds', async () => {
  const { page, errors } = await openApp();
  const idle = () =>
    page.waitForFunction(() => !/Reading/.test(document.querySelector('#zcStat').textContent), null, {
      timeout: 30000
    });
  await page.evaluate(() => window.__app.zen.open(3, 0));
  await idle();
  /* every starter loads without errors */
  await page.locator('.zcActs button', { hasText: 'Starters' }).click();
  const names = await page.$$eval('.cmenu.subm .cmi', m => m.map(x => x.textContent.trim()));
  await page.keyboard.press('Escape');
  assert.ok(names.length >= 32, names.length + ' starters');
  for (const n of names) {
    await starter(page, n);
    await page.waitForTimeout(80);
  }
  /* previews on the Oscillator, Filter and LFO pages; the filter curve follows Cutoff while it moves */
  for (const [tab, n] of [
    ['Oscillator', 1],
    ['Filter', 1],
    ['LFO', 2]
  ]) {
    await page.locator('.zcTab', { hasText: tab }).click();
    assert.equal(await page.locator('.zcPrev').count(), n, tab + ' preview');
  }
  await page.locator('.zcTab', { hasText: 'Filter' }).click();
  const curve = () => page.evaluate(() => document.querySelector('.zcPrev path.line').getAttribute('d'));
  const c0 = await curve();
  await page.evaluate(() => {
    const r = [...document.querySelectorAll('.zcC')]
      .find(c => c.textContent.startsWith('Cutoff'))
      .querySelector('input[type=range]');
    r.value = 200;
    r.dispatchEvent(new Event('input'));
  });
  assert.notEqual(await curve(), c0);
  /* envelope: a typed time, a shape preset, and copying it to the other partials (one undo each) */
  await page.locator('.zcTab', { hasText: 'Amp' }).click();
  await page.fill('.zcEnvN input[aria-label="Time 1"]', '300');
  await page.locator('.zcEnvN input[aria-label="Time 1"]').dispatchEvent('change');
  assert.equal(await page.evaluate(() => window.__app.zen.ZE.snd.v['AENV0.T1']), 300);
  await page.selectOption('select[aria-label="Shape preset"]', { label: 'Pluck' });
  await page.selectOption('select[aria-label="Copy this envelope"]', { label: 'to the other 3 partials' });
  const env = () => page.evaluate(() => [0, 1, 2, 3].map(p => window.__app.zen.ZE.snd.v['AENV' + p + '.T2']));
  assert.deepEqual(await env(), [300, 300, 300, 300]);
  await page.keyboard.press('Control+z');
  assert.equal((await env())[1] === 300, false, 'undo takes the copy back');
  assert.deepEqual(errors, []);
});

test('ZenCore editor on the MC-101: its own track numbers, model byte, and it learns the byte that answers', async () => {
  const { page, errors } = await openApp({ storage: { 'mc-device': '101' } });
  const hex = b => b.map(x => x.toString(16).padStart(2, '0')).join(' ');
  const sysex = n => page.evaluate(n => window.__out.slice(n).filter(b => b[0] === 0xf0 && b[7] === 0x12), n);
  const idle = () =>
    page.waitForFunction(() => !/Reading/.test(document.querySelector('#zcStat').textContent), null, {
      timeout: 20000
    });
  const cutoff = async v => {
    await page.evaluate(v => {
      const r = [...document.querySelectorAll('.zcC')]
        .find(c => c.textContent.startsWith('Cutoff'))
        .querySelector('input[type=range]');
      r.value = v;
      r.dispatchEvent(new Event('input'));
      r.dispatchEvent(new Event('change'));
    }, v);
    await page.waitForTimeout(80);
  };
  /* this fake MC-101 only answers reads sent with the MC-707's model byte */
  await page.evaluate(async () => {
    const acc = await navigator.requestMIDIAccess();
    const o = [...acc.outputs.values()][0],
      send = o.send;
    o.send = (b, t) => (b[0] === 0xf0 && b[7] === 0x11 && b[6] !== 0x5d ? window.__out.push([...b]) : send(b, t));
  });
  /* app track 4 is the MC-101's track 2 (device index 1), so its clip 1 is at 30 22 00 00 */
  await page.evaluate(() => window.__app.zen.open(3, 0));
  await idle();
  const opts = await page.$$eval('.zcTarget select:first-child option', o => o.map(x => x.textContent));
  assert.equal(opts.length, 4, 'four tracks to pick from');
  await page.locator('.zcTab', { hasText: 'Filter' }).click();
  let n = await page.evaluate(() => window.__out.length);
  await cutoff(500);
  assert.deepEqual((await sysex(n)).map(hex), ['f0 41 10 00 00 00 5e 12 30 22 20 32 00 01 0f 04 48 f7']);
  /* a read: the 0x5E request gets no answer, the 0x5D one does, and from then on everything uses 0x5D */
  await starter(page, 'Sub 808');
  await page.waitForTimeout(600);
  await page.locator('.zcActs button', { hasText: /MC-\d{3} ▾/ }).click();
  await page.locator('.cmenu .cmi', { hasText: 'Read from' }).first().click();
  await idle();
  assert.match(await page.textContent('#zcStat'), /Read \d+ of \d+ values/);
  n = await page.evaluate(() => window.__out.length);
  await cutoff(300);
  const w = (await sysex(n)).map(hex);
  assert.equal(w.length, 1);
  assert.match(w[0], /^f0 41 10 00 00 00 5d 12 30 22 20 32 /);
  assert.deepEqual(errors, []);
});

test('the start screen opens the last session or Live Mode, which asks for a genre', async () => {
  const { page, errors } = await openApp({
    storage: { ...SAVED, 'mc707-start': '1', 'mc707-live-pick': '1' }
  });
  await page.waitForSelector('#startOv');
  const cards = await page.$$eval('.stCard b', b => b.map(x => x.textContent));
  assert.deepEqual(cards, [
    'Load Last Session',
    'Blank Song',
    'Empty Template',
    'Song Wizard',
    'Scene Mode',
    'Live Mode',
    'Synth Mode',
    'Pattern Builder',
    'Template Builder',
    'Kit Builder',
    'ZenCore Editor'
  ]);
  const clips = await page.evaluate(() => window.__app.S.clips.length);
  assert.ok(clips > 0, 'the saved song is loaded behind the screen');
  await page.locator('.stCard', { hasText: 'Empty template' }).click();
  assert.equal(await page.evaluate(() => window.__app.S.clips.length), 0);
  assert.equal(await page.evaluate(() => window.__app.S.markers.length), 7);
  /* File › Start screen, then ZenCore editor: the editor opens on the first tone track */
  await page.locator('#menubar .mb', { hasText: 'File' }).click();
  await page.locator('.mdrop:not([hidden]) button', { hasText: 'Start screen' }).click();
  await page.locator('.stCard', { hasText: 'ZenCore editor' }).click();
  await page.waitForSelector('#zcOv');
  assert.equal(await page.evaluate(() => window.__app.S.tracks[window.__app.zen.ZE.t].type), 'tone');
  await page.locator('#zcOv button', { hasText: 'Done' }).click();
  /* File › Start screen, then Live Mode: the genre picker opens and builds a set in the chosen style */
  await page.locator('#menubar .mb', { hasText: 'File' }).click();
  await page.locator('.mdrop:not([hidden]) button', { hasText: 'Start screen' }).click();
  await page.locator('.stCard', { hasText: 'Live Mode' }).click();
  await page.waitForSelector('#lvPickOv');
  await page.locator('.lpFam', { hasText: 'Dance and club' }).click();
  await page.locator('.lpStyle', { hasText: 'Acid techno' }).click();
  assert.equal(await page.locator('#lvPickOv').count(), 0);
  assert.equal(await page.evaluate(() => document.querySelector('#lvStyle').value), 'acidtechno');
  assert.deepEqual(errors, []);
});

test('track setup: 8 drum or 8 tone tracks, and the wizard and Live Mode follow it', async () => {
  const { page, errors } = await openApp({ storage: SAVED });
  const types = () => page.evaluate(() => window.__app.S.tracks.map(t => t.type).join(','));
  assert.equal(await types(), 'drum,drum,drum,tone,tone,tone,tone,tone', 'the default is 3 drum + 5 tone');
  const openSetup = async () => {
    await page.locator('#menubar .mb', { hasText: 'Settings' }).click();
    await page.locator('.mdrop:not([hidden]) button', { hasText: 'Track setup' }).click();
    await page.waitForSelector('#tsOv');
  };
  const pick = async name => {
    await page.locator('#tsOv .tsPresets .btn', { hasText: name }).click();
    const ask = page.locator('button', { hasText: 'Change and remove them' });
    if (await ask.count()) await ask.click();
    await page.waitForTimeout(150);
  };
  const check = async (want, label) => {
    assert.equal(await types(), want, label);
    const bad = await page.evaluate(() => {
      const { S, LV } = window.__app;
      const out = [];
      S.clips.forEach(c => S.tracks[c.t].type !== S.patterns[c.pat].type && out.push('song ' + c.t));
      (LV.scenes || []).forEach(sc =>
        Object.entries(sc.cells || {}).forEach(([t, c]) => {
          const p = c && window.__app.FAC.find(f => f.id === c.id);
          if (p && p.type !== S.tracks[t].type) out.push('live ' + t + ' ' + c.id);
        })
      );
      return out;
    });
    assert.deepEqual(bad, [], label + ': every clip fits its track');
  };
  await openSetup();
  for (const [name, want] of [
    ['8 drums', 'drum,drum,drum,drum,drum,drum,drum,drum'],
    ['8 tone', 'tone,tone,tone,tone,tone,tone,tone,tone'],
    ['4 drums + 4 tone', 'drum,drum,drum,drum,tone,tone,tone,tone']
  ]) {
    await pick(name);
    await check(want, name);
    /* the song wizard builds a song on this layout */
    await page.click('#tsOv .cmHead .btn');
    await page.evaluate(() => document.querySelector('#bWiz').click());
    await page.locator('#wiz .scard', { hasText: 'Acid techno' }).first().click();
    for (let i = 0; i < 6 && !(await page.locator('#wizFoot button', { hasText: 'Create song' }).count()); i++)
      await page.locator('#wizFoot button', { hasText: 'Next' }).click();
    await page.locator('#wizFoot button', { hasText: 'Create song' }).click();
    await page.waitForTimeout(200);
    assert.ok(await page.evaluate(() => window.__app.S.clips.length > 0), name + ': the wizard made a song');
    await check(want, name + ' after the wizard');
    /* Live Mode plays it */
    await page.evaluate(() => {
      window.__app.liveBuild();
      window.__app.liveStart();
    });
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__app.stopAll());
    await check(want, name + ' in Live Mode');
    await openSetup();
  }
  await pick('Default');
  assert.equal(await types(), 'drum,drum,drum,tone,tone,tone,tone,tone');
  assert.equal(await page.evaluate(() => window.__app.S.tracks.some(t => t.role)), false, 'the default saves no roles');
  assert.deepEqual(errors, []);
});

test('ZenCore ideas: linked partials, effect presets and the step sequencer', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(() => window.__app.zen.open(3, 0));
  await page.waitForFunction(() => !/Reading/.test(document.querySelector('#zcStat').textContent), null, {
    timeout: 30000
  });
  const v = k => page.evaluate(k => window.__app.zen.ZE.snd.v[k], k);
  /* link partials 1 and 3: a cutoff change on partial 1 reaches 3, not 2 */
  await page.locator('.zcTab', { hasText: 'Filter' }).click();
  await page.locator('.zcLinkChip', { hasText: /^1$/i }).click();
  await page.locator('.zcLinkChip', { hasText: /^3$/i }).click();
  const before2 = await v('PTL1.CUTOFF');
  await page.evaluate(() => {
    const r = [...document.querySelectorAll('.zcC')]
      .find(c => c.textContent.startsWith('Cutoff'))
      .querySelector('input[type=range]');
    r.value = 321;
    r.dispatchEvent(new Event('change'));
  });
  assert.equal(await v('PTL0.CUTOFF'), 321);
  assert.equal(await v('PTL2.CUTOFF'), 321);
  assert.equal(await v('PTL1.CUTOFF'), before2);
  await page.locator('.zcLinkChip', { hasText: /^1$/i }).click();
  await page.locator('.zcLinkChip', { hasText: /^3$/i }).click();
  /* an effect preset sets the type and its settings in one go, and goes to the MC-707 */
  await page.locator('.zcTab', { hasText: 'MFX' }).click();
  const n = await page.evaluate(() => window.__out.length);
  await page.selectOption('.zcC:has-text("Presets") select', { label: 'Delay: Dotted 1/8 Ping-Pong' });
  await page.waitForTimeout(700);
  assert.equal(await v('MFX.mfxType'), 37);
  assert.equal(await v('MFX.param_9'), 1, 'feedback mode CROSS');
  const sent = await page.evaluate(n => window.__out.slice(n).filter(b => b[0] === 0xf0 && b[7] === 0x12).length, n);
  assert.ok(sent >= 2, 'the type and its settings go to the MC-707 (' + sent + ' messages)');
  /* the step sequencer: the template, then a pattern; one undo takes the pattern back */
  await page.locator('.zcTab', { hasText: 'LFO' }).click();
  await page.locator('button', { hasText: 'Make this partial a step sequence' }).click();
  assert.equal(await v('LFO0.LFO1_FORM'), 10);
  assert.equal(await v('LFO0.LFO1_PIT_DEPTH'), 63);
  assert.equal(await v('LFO0.LFO2_TVA_DEPTH'), 100);
  assert.equal(await page.locator('.zcSeqStep').count(), 16);
  await page.selectOption('.zcC:has-text("Pattern") select', { label: 'Minor arp up' });
  assert.equal(await v('LFO0.LFO1_STEP_2'), 12, 'a minor third is 3 semitones = 12 units');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(100);
  assert.equal(await v('LFO0.LFO1_STEP_2'), 0);
  assert.deepEqual(errors, []);
});

test('an MC-101 on the MIDI port switches the app to MC-101 mode by itself', async () => {
  const { page, errors } = await openApp();
  /* the usual fake MC-707 leaves MC-707 mode alone */
  await page.evaluate(() => window.__app.connectMidi());
  assert.notEqual(await page.evaluate(() => document.body.dataset.dev), '101');
  /* the same port named like an MC-101 */
  const r = await page.evaluate(async () => {
    const acc = await navigator.requestMIDIAccess();
    acc.outputs.get('o1').name = 'MC-101';
    await window.__app.connectMidi();
    return { dev: document.body.dataset.dev, chans: window.__app.S.tracks.map(t => t.ch) };
  });
  assert.equal(r.dev, '101');
  assert.deepEqual(r.chans.slice(0, 1), [1]);
  assert.deepEqual(errors, []);
});

test('Live Mode: no Scatter any more; a pad saved as a Scatter pad goes back to its own action', async () => {
  const live = JSON.parse(SAVED['mc707-live']);
  live.acts = Array.from({ length: 16 }, (_, i) => (i === 5 ? 'sc:3' : 'brk'));
  const { page, errors } = await openApp({ storage: { ...SAVED, 'mc707-live': JSON.stringify(live) } });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({
    panel: !!document.querySelector('#lvF-scatter, #lvScG'),
    pad5: window.__app.LV.acts[5],
    words: /scatter/i.test(document.body.textContent)
  }));
  assert.equal(r.panel, false, 'no Scatter panel');
  assert.ok(!r.pad5.startsWith('sc:'), 'the pad has an action of its own again (' + r.pad5 + ')');
  assert.equal(r.words, false, 'Scatter is not mentioned anywhere');
  assert.deepEqual(errors, []);
});

test('MC-107 firmware that names itself MC-107 on USB: the app switches to MC-107 mode', async () => {
  const { page, errors } = await openApp({ storage: { ...SAVED, 'mc-device': '707' } });
  await page.evaluate(() => window.__app.hooks.matchDevice('MC-107'));
  assert.match(await page.textContent('#menubar .mbrand'), /MC-107 mode/);
  /* and an MC-101 in MC-707 mode still switches to MC-101 mode */
  const b = await openApp({ storage: { ...SAVED, 'mc-device': '707' } });
  await b.page.evaluate(() => window.__app.hooks.matchDevice('MC-101'));
  assert.match(await b.page.textContent('#menubar .mbrand'), /MC-101 mode/);
  assert.deepEqual(errors, []);
  assert.deepEqual(b.errors, []);
});
