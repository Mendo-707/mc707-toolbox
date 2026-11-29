// Live Mode with Patterns set to Composed (live/set-builder.js): the set is written by the composer, every
// tone part on one progression, the seven scenes with their jobs (a build in the Lift, a hook in the Peaks,
// a halftime Switch), swaps moving between the composed variants, and the jam playing it with auto-pilot.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('Live Mode, Patterns: Composed: a set written from one progression, played with auto-pilot', async () => {
  const { page, errors } = await openApp();
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    document.querySelector('#lvPadSet').click();
    document.querySelector('.lsTab[data-tab=play]').click();
  });
  await page.locator('#lvFlavor').selectOption('composed');
  await page.evaluate(() => document.querySelector('.lsHead .btn').click());
  const r = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV,
      S = a.S;
    a.ensureAudio();
    a.TICKER.stop();
    const sc = LV.scenes,
      f = id => a.facById(id),
      progs = new Set(),
      names = sc.map(s => s.name);
    for (const s of sc)
      for (const t in s.cells) {
        const p = f(s.cells[t].id);
        if (p && p.type === 'tone') progs.add(p._prog);
      }
    const lift = sc.find(s => s.kind === 'build'),
      peak = sc.find(s => s.name === 'Peak'),
      tone = t => S.tracks[t].type === 'tone';
    const swaps = [0, 1, 2, 3, 4, 5, 6, 7].map(t => a.liveSwapIds(t).every(id => f(id) && f(id).composed));
    /* play it: auto-pilot on, 64 bars */
    LV.auto = true;
    a.live.jamStart();
    const seen = new Set();
    let notes = 0;
    for (let n = 0; n < 64 * 32; n++) {
      a.processTick(a.TR.tick, a.TR.nextTime);
      a.advance();
      seen.add(LV.cur);
    }
    notes = window.__out ? window.__out.length : 0;
    a.stopAll();
    return {
      names,
      progs: progs.size,
      composed: sc.every(s => Object.values(s.cells).every(c => f(c.id) && f(c.id).composed)),
      /* (the build as written; some of its other shapes roll right into the drop) */
      liftEnds:
        lift &&
        Object.values(lift.cells).every(c => {
          const p = f((c.ways || [c.id])[0]);
          return !p.notes.some(x => x.s >= p.bars * 16 - 4);
        }),
      hook: peak && Object.keys(peak.cells).some(t => tone(+t) && f(peak.cells[t].id).name.startsWith('Hook')),
      swaps: swaps.every(Boolean),
      scenes: seen.size
    };
  });
  assert.deepEqual(r.names, ['Groove', 'Lift', 'Peak', 'Stripped', 'Groove B', 'Switch', 'Peak B']);
  assert.equal(r.progs, 1, 'every tone part on one progression');
  assert.ok(r.composed, 'every part composed');
  assert.ok(r.liftEnds, 'the Lift stops dead a beat before the drop');
  assert.ok(r.hook, 'the Peak has the hook');
  assert.ok(r.swaps, 'swaps move between composed parts');
  assert.ok(r.scenes >= 3, 'auto-pilot moves through the set: ' + r.scenes + ' scenes');
  assert.deepEqual(errors, []);
});

test('Auto-pilot switched on late, or with a cue of yours waiting at its moment, still moves on', async () => {
  const { page, errors } = await openApp();
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV;
    Object.assign(LV, { style: 'liquid', seed: 3, custom: false, auto: false, chaos: 30, flavor: 'lively' });
    a.liveBuild();
    a.ensureAudio();
    a.TICKER.stop();
    a.live.jamStart();
    const step = n => {
      for (let i = 0; i < n; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
    };
    /* 40 bars with auto-pilot off (the jam's intro, then past the moment it picks the next scene), then on */
    step(40 * 32);
    const first = LV.cur;
    LV.auto = true;
    let moved = null;
    for (let b = 0; b < 32 && moved == null; b++) {
      step(32);
      if (LV.cur !== first) moved = b + 1;
    }
    /* a cue waiting at the moment: auto-pilot picks up once it has gone */
    const at = LV.cur,
      sc = LV.scenes[at],
      total = sc.bars * 32 * LV.autoReps;
    while (a.TR.tick - LV.sceneStart < total - 64 - 1) step(1);
    LV.cues.push({ type: 'blend', tick: a.TR.tick + 1e9 });
    step(4 * 32);
    LV.cues = LV.cues.filter(c => c.type !== 'blend');
    let again = null;
    for (let b = 0; b < 32 && again == null; b++) {
      step(32);
      if (LV.cur !== at) again = b + 1;
    }
    a.stopAll();
    return { moved, again };
  });
  assert.ok(r.moved && r.moved <= 8, 'moves on at the end of the loop playing: ' + r.moved);
  assert.ok(r.again && r.again <= 8, 'moves on once the cue has gone: ' + r.again);
  assert.deepEqual(errors, []);
});

test('Composed is the default (a set on the old default moves to it), and the Wobble, Chop and Lift moves send their knobs', async () => {
  const { page, errors } = await openApp({ storage: { 'mc707-live': JSON.stringify({ flavor: 'lively' }) } });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(async () => {
    const a = window.__app,
      LV = a.LV;
    const flavor = LV.flavor,
      groups = [...document.querySelectorAll('#lvFlavor optgroup')].map(g => g.label);
    a.ensureAudio();
    await a.connectMidi();
    a.live.jamStart();
    a.TICKER.stop();
    const sent = [];
    const real = a.MIDI.out.send.bind(a.MIDI.out);
    a.MIDI.out.send = (m, t) => {
      if ((m[0] & 0xf0) === 0xb0) sent.push([(m[0] & 15) + 1, m[1], m[2]]);
      return real(m, t);
    };
    const run = (label, bars) => {
      [...document.querySelectorAll('.lvMain button')].find(b => b.textContent === label).click();
      for (let i = 0; i < bars * 32; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
    };
    const out = {};
    for (const [label, cc] of [
      ['Wobble', 80],
      ['Chop', 11],
      ['Lift', 71]
    ]) {
      sent.length = 0;
      run(label, 4);
      const v = sent.filter(m => m[1] === cc).map(m => m[2]);
      out[label] = { moved: new Set(v).size > 3, back: v.length ? v[v.length - 1] : null };
    }
    a.stopAll();
    return { flavor, groups, out };
  });
  assert.equal(r.flavor, 'composed', 'Composed by default');
  assert.deepEqual(r.groups, ['From the pattern library']);
  for (const k of ['Wobble', 'Chop', 'Lift']) assert.ok(r.out[k].moved, k + ' moves its knob');
  assert.deepEqual(errors, []);
});

test('A composed set has four takes of each part: bigger swap pools, and a scene that comes round again plays parts another way', async () => {
  const { page, errors } = await openApp({
    storage: { 'mc707-live': JSON.stringify({ flavor: 'composed', flavorPick: true, style: 'liquid' }) }
  });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(async () => {
    const a = window.__app,
      LV = a.LV;
    a.ensureAudio();
    await a.connectMidi();
    Object.defineProperty(a.AU.ctx, 'currentTime', { get: () => a.TR.nextTime, configurable: true });
    const kitT = a.S.tracks.findIndex(t => t.type === 'drum'),
      bassT = a.S.tracks.findIndex(t => t.type === 'tone');
    const out = { kitPool: a.liveSwapIds(kitT).length, bassPool: a.liveSwapIds(bassT).length };
    const ids = () =>
      Object.values(LV.scenes[0].cells)
        .map(c => c.id)
        .join();
    const run = vary => {
      LV.vary = vary;
      LV.auto = false;
      a.liveStart(0);
      a.TICKER.stop();
      const first = ids();
      let changed = 0;
      /* scene 0 cued again and again (a scene is chosen when cued, so the timeline shows what plays) */
      const step = n => {
        for (let i = 0; i < n; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
      };
      for (let i = 0; i < 6; i++) {
        a.liveCue(1);
        step(64 - (a.TR.tick % 32));
        a.liveCue(0);
        if (ids() !== first) changed++;
        step(64 - (a.TR.tick % 32));
      }
      /* every part it plays is on the set's one progression */
      const progs = new Set(
        Object.values(LV.scenes[0].cells)
          .map(c => a.facById(c.id))
          .filter(f => f && f.type === 'tone')
          .map(f => f._prog)
      );
      a.stopAll();
      return { changed, progs: progs.size };
    };
    out.off = run(0);
    a.liveBuild();
    out.high = run(80);
    return out;
  });
  assert.ok(r.kitPool >= 12, 'kit swaps to choose from: ' + r.kitPool);
  assert.ok(r.bassPool >= 12, 'bass swaps to choose from: ' + r.bassPool);
  assert.equal(r.off.changed, 0, 'Variation at 0 holds every scene as written');
  assert.ok(r.high.changed >= 4, 'the scene comes back another way: ' + r.high.changed);
  assert.equal(r.high.progs, 1, 'still one progression');
  assert.deepEqual(errors, []);
});

test('Auto-pilot: a lift plays once into a peak (even one you cued), and its next two scenes show from the start', async () => {
  const { page, errors } = await openApp({
    storage: { 'mc707-live': JSON.stringify({ flavor: 'composed', flavorPick: true, style: 'liquid', auto: true }) }
  });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(async () => {
    const a = window.__app,
      LV = a.LV;
    a.ensureAudio();
    await a.connectMidi();
    Object.defineProperty(a.AU.ctx, 'currentTime', { get: () => a.TR.nextTime, configurable: true });
    LV.auto = true;
    a.liveStart(0);
    a.TICKER.stop();
    const step = n => {
      for (let i = 0; i < n; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
    };
    const out = { runs: [], seen: [] };
    /* a bar into the set: the plan is there, two scenes, and the Next card says so */
    step(40);
    const segs = a.lvSegs(a.TR.tick).filter(s => s.plan);
    out.plan = segs.map(s => ({ name: LV.scenes[s.idx].name, bars: (s.tick - LV.sceneStart) / 32 }));
    return out;
  });
  /* (the Next card redraws on the screen's own frames) */
  await page.waitForTimeout(400);
  const next = await page.evaluate(
    () => document.querySelector('#lvNextName').textContent + ' ' + document.querySelector('#lvNextIn').textContent
  );
  Object.assign(
    r,
    await page.evaluate(async () => {
      const a = window.__app,
        LV = a.LV,
        out = { runs: [] };
      const step = n => {
        for (let i = 0; i < n; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
      };
      /* what plays, bar by bar (sampled mid-bar), for 120 bars */
      const log = [];
      for (let b = 0; b < 120; b++) {
        step(16);
        log.push({ idx: LV.cur, start: LV.sceneStart });
        step(16);
      }
      for (const x of log) {
        const last = out.runs[out.runs.length - 1];
        if (last && last.start === x.start) last.n++;
        else out.runs.push({ kind: LV.scenes[x.idx].kind, name: LV.scenes[x.idx].name, start: x.start, n: 1 });
      }
      out.played = out.runs.slice(0, 3).map(x => x.name);
      /* your own Lift: auto-pilot follows it with a peak */
      const lift = LV.scenes.findIndex(s => s.kind === 'build');
      while (LV.scenes[LV.cur].kind === 'build') step(32);
      a.liveCue(lift);
      const at = LV.cues.find(c => c.type === 'scene').tick;
      while (LV.sceneStart !== at) step(1);
      const s0 = LV.sceneStart;
      /* (nothing gets cued into the middle of a lift: fills, swaps, drop-outs) */
      out.midLift = [];
      while (a.TR.tick < s0 + 5 * 32) {
        step(32);
        out.midLift.push(
          ...LV.cues
            .filter(c => ['fill', 'swap', 'mute', 'guest', 'brk'].includes(c.type) && c.tick < s0 + 6 * 32)
            .map(c => c.type)
        );
      }
      while (LV.sceneStart === s0) step(32);
      out.afterMine = LV.scenes[LV.cur].kind;
      out.mineBars = (LV.sceneStart - s0) / 32;
      a.stopAll();
      return out;
    })
  );
  assert.equal(r.plan.length, 2, 'two scenes planned: ' + JSON.stringify(r.plan));
  assert.match(next, new RegExp(r.plan[0].name + ' in \\d+ bars · auto-pilot'));
  assert.deepEqual(
    r.played.slice(1),
    r.plan.map(x => x.name),
    'the plan is what plays'
  );
  const runs = r.runs.slice(0, -1);
  for (let i = 0; i < runs.length; i++)
    if (runs[i].kind === 'build') {
      assert.equal(runs[i].n, 8, 'a lift plays once (8 bars): ' + JSON.stringify(runs));
      if (runs[i + 1]) assert.equal(runs[i + 1].kind, 'peak', 'into a peak: ' + JSON.stringify(runs));
    }
  assert.ok(
    runs.some(x => x.kind === 'build'),
    'a lift came: ' + JSON.stringify(runs)
  );
  assert.equal(r.mineBars, 8, 'your lift plays once too');
  assert.deepEqual(r.midLift, [], 'nothing cued into the middle of the lift');
  assert.equal(r.afterMine, 'peak', 'and into a peak');
  assert.deepEqual(errors, []);
});

test('Build → Drop shorter than the lift’s build: the build joins part way and peaks on the drop', async () => {
  const { page, errors } = await openApp({
    storage: { 'mc707-live': JSON.stringify({ flavor: 'composed', flavorPick: true, style: 'techno', auto: false }) }
  });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(async () => {
    const a = window.__app,
      LV = a.LV;
    a.ensureAudio();
    await a.connectMidi();
    Object.defineProperty(a.AU.ctx, 'currentTime', { get: () => a.TR.nextTime, configurable: true });
    LV.auto = false;
    LV.riseBars = 4;
    a.liveStart(0);
    a.TICKER.stop();
    const step = n => {
      for (let i = 0; i < n; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
    };
    step(40);
    a.liveBuildDrop();
    const lift = LV.scenes.findIndex(s => s.kind === 'build');
    while (LV.cur !== lift) step(1);
    const t = Number(Object.keys(LV.scenes[lift].cells).find(k => a.facById(LV.scenes[lift].cells[k].id).bars === 8));
    const v = LV.voices[t][0],
      out = { phase: (LV.sceneStart - v.start) / 32, bars: v.f.bars };
    const s0 = LV.sceneStart;
    while (LV.sceneStart === s0) step(1);
    out.len = (LV.sceneStart - s0) / 32;
    out.drop = LV.scenes[LV.cur].kind;
    a.stopAll();
    return out;
  });
  assert.equal(r.len, 4, 'a 4-bar build');
  assert.equal(r.phase, 4, 'the 8-bar build starts half way: ' + JSON.stringify(r));
  assert.equal(r.drop, 'peak');
  assert.deepEqual(errors, []);
});

test('Builds and drops vary: the Lift takes other shapes each time, and Mixed drops land different ways', async () => {
  const { page, errors } = await openApp({
    storage: { 'mc707-live': JSON.stringify({ flavor: 'composed', flavorPick: true, style: 'techno', auto: false }) }
  });
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(async () => {
    const a = window.__app,
      LV = a.LV;
    a.ensureAudio();
    await a.connectMidi();
    Object.defineProperty(a.AU.ctx, 'currentTime', { get: () => a.TR.nextTime, configurable: true });
    const out = { style: LV.dropStyle };
    LV.riseBars = 2;
    a.liveStart(0);
    a.TICKER.stop();
    const step = n => {
      for (let i = 0; i < n; i++) (a.processTick(a.TR.tick, a.TR.nextTime), a.advance());
    };
    const lift = LV.scenes.findIndex(s => s.kind === 'build'),
      sc = LV.scenes[lift];
    out.ways = Object.values(sc.cells).map(c => c.ways.length);
    /* six Build → Drops: what the Lift plays each time, and how each drop lands */
    out.builds = [];
    out.lands = [];
    out.own = true;
    out.same = 0;
    let last = '';
    for (let i = 0; i < 6; i++) {
      step(40);
      a.liveBuildDrop();
      const ids = Object.values(sc.cells)
        .map(c => c.id)
        .join(' ');
      if (ids === last) out.same++;
      last = ids;
      out.builds.push(ids);
      out.own = out.own && a.lvOwnBuild(sc) && !LV.cues.some(c => c.type === 'bov');
      const drop = LV.cues.filter(c => c.type === 'scene').pop().tick,
        gap = LV.cues.find(c => c.type === 'gap');
      out.lands.push((LV.cues.some(c => c.type === 'thin') ? 'thin' : 'full') + ':' + (gap ? drop - gap.tick : 0));
      while (LV.cur !== lift) step(1);
      const s0 = LV.sceneStart;
      while (LV.sceneStart === s0) step(1);
      /* every part of the build is a real pattern with notes */
      out.empty = Object.values(sc.cells).some(c => !a.facById(c.id) || !a.facById(c.id).notes.length);
    }
    a.stopAll();
    return out;
  });
  assert.equal(r.style, 'mix', 'Mixed drops are the default');
  assert.ok(
    r.ways.filter(n => n === 4).length >= 2,
    'the build’s kick, perc, bass or riser have four shapes: ' + r.ways
  );
  assert.equal(r.same, 0, 'no build twice in a row');
  assert.ok(new Set(r.builds).size >= 4, 'at least four different builds in six: ' + new Set(r.builds).size);
  assert.ok(r.own, 'the composed build needs no library build on top');
  assert.equal(r.empty, false);
  assert.ok(new Set(r.lands).size >= 3, 'the drops land at least three ways in six: ' + r.lands.join(', '));
  for (let i = 1; i < r.lands.length; i++)
    assert.notEqual(r.lands[i], r.lands[i - 1], 'not the same landing twice running');
  assert.deepEqual(errors, []);
});

test('A composed set you changed comes back after a restart, with its parts (and never as an empty set)', async () => {
  const live = { flavor: 'composed', flavorPick: true, style: 'techno', auto: false };
  const first = await openApp({ storage: { 'mc707-live': JSON.stringify(live) } });
  await first.page.click('#menubar .mtab[data-mode=live]');
  await first.page.waitForTimeout(200);
  /* what renaming a scene saves (live/scene-editor.js lvSaveScenes) */
  const saved = await first.page.evaluate(() => {
    const LV = window.__app.LV;
    LV.scenes[1].name = 'My lift';
    return {
      scenes: JSON.stringify({ style: LV.style, seed: LV.seed, scenes: LV.scenes }),
      live: JSON.stringify({
        ...JSON.parse(localStorage.getItem('mc707-live')),
        custom: true,
        seed: LV.seed,
        key: LV.key
      }),
      cells: LV.scenes.map(s => Object.keys(s.cells).length)
    };
  });
  const look = async storage => {
    const { page, errors } = await openApp({ storage });
    await page.click('#menubar .mtab[data-mode=live]');
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({
      names: window.__app.LV.scenes.map(s => s.name),
      cells: window.__app.LV.scenes.map(s => Object.keys(s.cells).length)
    }));
    return { ...r, errors };
  };
  const back = await look({ 'mc707-live': saved.live, 'mc707-live-scenes2': saved.scenes });
  assert.equal(back.names[1], 'My lift', 'your change is kept');
  assert.deepEqual(back.cells, saved.cells, 'every scene has its parts');
  /* saved scenes whose patterns cannot be written again (another key since): a fresh set, not an empty one */
  const other = JSON.stringify({ ...JSON.parse(saved.live), key: (JSON.parse(saved.live).key + 5) % 12 });
  const fresh = await look({ 'mc707-live': other, 'mc707-live-scenes2': saved.scenes });
  assert.ok(
    fresh.cells.every(n => n > 0),
    'a fresh set: ' + fresh.cells
  );
  assert.deepEqual([...first.errors, ...back.errors, ...fresh.errors], []);
});

test('Live library sets: no generic leads among the parts picked (they stay in the library to pick by hand)', async () => {
  const { page, errors } = await openApp();
  await page.click('#menubar .mtab[data-mode=live]');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => {
    const a = window.__app,
      LV = a.LV,
      q = a.melody.quality,
      out = { n: 0, weak: [] };
    for (const style of ['liquid', 'deephouse', 'trap', 'electro', 'trance', 'boombap'])
      for (const flavor of ['lively', 'mixed', 'classic'])
        for (const seed of [1, 2, 3]) {
          Object.assign(LV, { style, flavor, flavorPick: true, custom: false, seed });
          a.liveBuild();
          for (const sc of LV.scenes)
            for (const c of Object.values(sc.cells)) {
              const f = a.facById(c.id);
              if (!f || f.pool !== 'lead') continue;
              out.n++;
              if (q(f, 'lead') < 70) out.weak.push(style + ' ' + c.id);
            }
        }
    return out;
  });
  assert.ok(r.n > 20, 'leads picked: ' + r.n);
  assert.deepEqual(r.weak, []);
  assert.deepEqual(errors, []);
});
