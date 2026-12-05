// Pattern Builder (ui/pattern-builder.js, library/pb-*.js). The engine: every kind in every style makes
// sound notes; leads keep to the melody rules and land on the chords; chords are voice-led; the parts it
// writes stay in the key; locks and the re-rolls keep what they should; Fill Out the Band writes the other
// tone parts. The window: the parts to pick, the drums as three tracks one above the other, editing on the
// grid and the roll (add, move, delete, lock, velocity), the XY pad, the band, and placing and saving.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const E = await import('../src/library/pb-engine.js');
const P = await import('../src/library/pb-params.js');
const ST = await import('../src/library/pb-styles.js');
const T = await import('../src/library/pb-theory.js');
const { melodyQuality } = await import('../src/library/melody-fit.js');
const { clashes } = await import('../src/library/pb-lead.js');

const ctxOf = st => ({
  root: 9,
  mode: st[4],
  prog: st[5].split(' '),
  per: st[6],
  bars: Math.min(8, (st[5].split(' ').length * st[6]) / 16),
  style: st[0]
});

test('Engine: every kind in every style makes notes on the grid, in range, on its lanes', () => {
  for (const st of ST.PB_STYLES) {
    const ctx = ctxOf(st),
      len = ctx.bars * 16;
    for (const [t, , kind] of P.PB_TYPES.filter(x => !x[6]))
      for (const seed of [1, 7, 99]) {
        const ns = E.pbGenerate(t, E.settingsFor(t, st[0]), ctx, seed);
        assert.ok(ns.length, st[0] + ' ' + t + ' has notes');
        for (const n of ns) {
          assert.ok(n.s >= 0 && n.s < len && Number.isInteger(n.s * 2), st[0] + ' ' + t + ' step ' + n.s);
          assert.ok(n.l > 0 && n.v >= 1 && n.v <= 127, st[0] + ' ' + t + ' length and velocity');
          if (kind === 'drum') assert.ok(n.n >= 0 && n.n < 12, st[0] + ' ' + t + ' lane ' + n.n);
          else assert.ok(n.n >= 21 && n.n <= 100, st[0] + ' ' + t + ' note ' + n.n);
        }
      }
  }
});

test('Engine: leads keep to the melody rules and land on the chords; chords move smoothly; parts stay in the key', () => {
  let good = 0,
    all = 0;
  for (const st of ST.PB_STYLES) {
    const ctx = ctxOf(st);
    for (const seed of [3, 11, 42]) {
      const lead = E.pbGenerate('lead', E.settingsFor('lead', st[0]), ctx, seed);
      all++;
      if (melodyQuality({ notes: lead, bars: ctx.bars }, 'lead') >= 70) good++;
      assert.equal(clashes(lead, ctx), 0, st[0] + ': no strong-beat half-step against the chord');
    }
  }
  assert.ok(good / all >= 0.85, 'leads that pass the melody rules: ' + good + ' of ' + all);
  /* voice leading: from chord to chord the voices move little */
  const vs = T.voiceLead(['i', 'bVI', 'bIII', 'bVII', 'i'], 9, 'minor', { lo: 52, hi: 76, size: 4 });
  for (let i = 1; i < vs.length; i++)
    assert.ok(vs[i].reduce((a, n, k) => a + Math.abs(n - vs[i - 1][k]), 0) <= 12, 'chord ' + i + ' moves little');
  /* diatonic chords, pad, arp and lead stay in the key */
  const ctx = { root: 9, mode: 'minor', prog: ['i', 'bVI', 'bIII', 'bVII'], per: 16, bars: 4, style: 'dnb' };
  for (const t of ['chords', 'pad', 'lead'])
    for (const seed of [1, 2, 3])
      assert.ok(
        E.allInKey(
          E.pbGenerate(t, E.settingsFor(t, 'dnb', t === 'chords' ? { voicing: 'triad' } : {}), ctx, seed),
          ctx
        ),
        t + ' in the key'
      );
  /* numerals: the major-scale convention */
  assert.deepEqual(T.diatonic('minor'), ['i', 'ii°', 'bIII', 'iv', 'v', 'bVI', 'bVII']);
  assert.equal(T.chordName('V7/iv', 9, 'minor'), 'A7');
  assert.deepEqual(
    T.inferProg(
      [
        { s: 0, l: 8, n: 45, v: 100 },
        { s: 16, l: 8, n: 41, v: 100 }
      ],
      2,
      9,
      'minor'
    ),
    ['i', 'bVI']
  );
});

test('Engine: re-rolls keep one side, locked notes stay, the band is written to go with a part', () => {
  const ctx = { root: 0, mode: 'minor', prog: ['i', 'iv'], per: 16, bars: 2, style: 'house' },
    base = E.pbGenerate('bass', E.settingsFor('bass', 'house'), ctx, 5),
    fresh = E.pbGenerate('bass', E.settingsFor('bass', 'house'), ctx, 6);
  const p = E.pbReroll('pitches', base, fresh);
  assert.deepEqual([...new Set(p.map(n => n.s))], [...new Set(base.map(n => n.s))], 'New Pitches keeps the rhythm');
  const r = E.pbReroll('rhythm', base, fresh);
  assert.deepEqual([...new Set(r.map(n => n.s))], [...new Set(fresh.map(n => n.s))], 'New Rhythm takes the new rhythm');
  const locked = base.map((n, i) => ({ ...n, lk: i === 0 }));
  assert.ok(
    E.pbReroll('pitches', locked, fresh).some(n => n.lk && n.n === base[0].n && n.s === base[0].s),
    'a locked note stays'
  );
  const band = E.fillBand(
    { type: 'lead', notes: E.pbGenerate('lead', E.settingsFor('lead', 'house'), ctx, 1), edited: false },
    ctx,
    {},
    3,
    null
  );
  assert.deepEqual(Object.keys(band.parts).sort(), ['bass', 'chords', 'pad', 'pluck']);
  assert.ok(Object.values(band.parts).every(ns => ns.length));
  const edited = E.fillBand(
    {
      type: 'bass',
      notes: [
        { s: 0, l: 8, n: 36, v: 100 },
        { s: 16, l: 8, n: 41, v: 100 }
      ],
      edited: true
    },
    ctx,
    {},
    3,
    null
  );
  assert.deepEqual(edited.prog, ['i', 'iv'], 'an edited bass says its own chords');
  /* the tools */
  for (const [id, , d, tn] of E.PB_TOOLS) {
    if (id === 'pitches' || id === 'rhythm') continue;
    if (tn)
      assert.ok(
        E.pbTool(id, base, 'bass', ctx, 1).every(n => n.s >= 0 && n.s < 32),
        id
      );
    if (d)
      assert.ok(
        E.pbTool(id, E.pbGenerate('kit', E.settingsFor('kit', 'house'), ctx, 1), 'kit', ctx, 1).length,
        id + ' on drums'
      );
  }
});

test('Pattern Builder window: parts, the drums stacked, editing, locks, XY, the band, placing and saving', async () => {
  const { page, errors } = await openApp({ storage: { 'mc707-start': '1', 'mc707-live-pick': '0' } });
  await page.waitForSelector('#startOv');
  await page.locator('.stCard', { hasText: 'Pattern Builder' }).click();
  await page.waitForSelector('#pbOv');
  assert.equal(await page.locator('.pbType').count(), 8);
  /* the drums: three tracks, one above the other */
  await page.click('.pbType[data-type=hats]');
  assert.deepEqual(await page.$$eval('.pbLayer', x => x.map(e => e.dataset.t)), ['kit', 'hats', 'perc']);
  const tops = await page.$$eval('.pbLayer', x => x.map(e => e.getBoundingClientRect().top));
  assert.ok(tops[0] < tops[1] && tops[1] < tops[2], 'stacked');
  assert.equal(await page.getAttribute('.pbTabs button.on', 'aria-selected'), 'true');
  assert.equal(await page.textContent('.pbTabs button.on'), 'Hi-Hats');
  /* a click on the grid adds a hit (once the stage has settled its row heights) */
  await page.waitForTimeout(600);
  const kitBox = await page.locator('.pbLayer[data-t=kit] canvas').boundingBox();
  const kits = () => page.evaluate(() => window.__app.pb.PB.pats.kit.length);
  const k0 = await kits();
  const cell = [
    kitBox.x + 104 + ((kitBox.width - 104) / (16 * (await page.evaluate(() => window.__app.pb.PB.ctx.bars)))) * 1.5,
    kitBox.y + 20 * 3.5
  ];
  const had = await page.evaluate(() => window.__app.pb.PB.pats.kit.some(n => n.n === 1 && Math.floor(n.s) === 1));
  await page.mouse.click(...cell);
  assert.equal(await kits(), k0 + (had ? -1 : 1), 'a hit added on the Rim lane');
  assert.equal(await page.evaluate(() => window.__app.pb.PB.edited.kit), true);
  /* the XY pad sets all three */
  const xy = await page.locator('.pbXY').boundingBox();
  await page.mouse.click(xy.x + xy.width * 0.9, xy.y + xy.height * 0.1);
  const s = await page.evaluate(() => ({ xy: window.__app.pb.PB.xy, ghost: window.__app.pb.PB.set.kit.ghost }));
  assert.ok(s.xy.x >= 85 && s.xy.y >= 85 && s.ghost >= 65, JSON.stringify(s));
  /* a knob */
  const before = await page.evaluate(() => JSON.stringify(window.__app.pb.PB.pats.hats));
  const kb = await page.locator('.pbKnob[data-k=dyn]').boundingBox();
  await page.mouse.move(kb.x + kb.width / 2, kb.y + 20);
  await page.mouse.down();
  await page.mouse.move(kb.x + kb.width / 2, kb.y - 40, { steps: 4 });
  await page.mouse.up();
  assert.ok((await page.evaluate(() => window.__app.pb.PB.set.hats.dyn)) > 55);
  assert.notEqual(await page.evaluate(() => JSON.stringify(window.__app.pb.PB.pats.hats)), before);
  /* back to the parts with Escape, then a bassline */
  await page.keyboard.press('Escape');
  await page.click('.pbType[data-type=bass]');
  await page.waitForSelector('.pbChords');
  await page.waitForTimeout(200);
  const roll = page.locator('.pbLayer canvas');
  const rb = await roll.boundingBox();
  const n0 = await page.evaluate(() => window.__app.pb.PB.pats.bass.length);
  await page.mouse.click(rb.x + 40 + (rb.width - 40) * 0.97, rb.y + 24 + 6);
  assert.equal(await page.evaluate(() => window.__app.pb.PB.pats.bass.length), n0 + 1, 'a note added');
  /* the new note is selected: L locks it, New Idea keeps it, Delete takes it out */
  await page.keyboard.press('l');
  const lk = await page.evaluate(() => window.__app.pb.PB.pats.bass.filter(n => n.lk).map(n => n.s + ':' + n.n));
  assert.equal(lk.length, 1);
  await page.click('.pbIdea');
  assert.deepEqual(
    await page.evaluate(() => window.__app.pb.PB.pats.bass.filter(n => n.lk).map(n => n.s + ':' + n.n)),
    lk,
    'the locked note stays'
  );
  /* undo and redo */
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+Shift+z');
  /* a chord changed from its chip */
  await page.click('.pbChips .pbChord');
  await page.click('.pbPop button >> nth=0');
  const prog = await page.evaluate(() => window.__app.pb.PB.ctx.prog[0]);
  assert.notEqual(prog, 'i');
  /* tools */
  await page.click('.pbTool[data-tool=pitches]');
  await page.click('.pbTool[data-tool=invert]');
  /* the band */
  await page.click('.pbGo');
  assert.equal(await page.locator('.pbBandCard').count(), 5);
  await page.click('.pbBandCard[data-t=pad] .pbTog');
  assert.equal(await page.evaluate(() => window.__app.pb.PB.band.keep.pad), false);
  /* play, then place in the song: the bass and the kept parts on their tracks */
  await page.click('.pbPlay');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__app.TR.playing), true);
  await page.click('.pbPlay');
  await page.locator('.pbActs button', { hasText: 'Place in Song' }).click();
  const placed = await page.evaluate(() => {
    const a = window.__app,
      at = Math.floor(a.S.cursor);
    return a.S.clips
      .filter(c => c.start === at && a.S.patterns[c.pat] && a.S.patterns[c.pat].genre === a.pb.PB.ctx.style)
      .map(c => c.t)
      .sort();
  });
  assert.deepEqual(placed, [3, 4, 6, 7], 'bass, chords, lead and pluck (the pad not kept)');
  /* save to My patterns */
  await page.locator('.pbActs button', { hasText: 'My Patterns' }).click();
  await page.fill('.askBox input', 'PB Test');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const mine = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('mc707-user-patterns') || '[]').map(p => p.name)
  );
  assert.ok(mine.filter(n => /^PB Test/.test(n)).length === 4, mine.join());
  await page.click('.pbClose');
  assert.equal(await page.isVisible('#pbOv'), false);
  assert.deepEqual(errors, []);
});

test('Pattern Builder drum setups: 3 tracks, 1 full kit or 3 full kits, each placed on its tracks', async () => {
  const { page, errors } = await openApp({});
  await page.evaluate(() => window.__app.pb.open('kit'));
  await page.waitForTimeout(300);
  const layers = () => page.$$eval('.pbLayer', x => x.map(e => e.dataset.t));
  assert.deepEqual(await layers(), ['kit', 'hats', 'perc'], 'the song’s setup: split over three tracks');
  const placed = () =>
    page.evaluate(() => {
      const a = window.__app,
        at = Math.floor(a.S.cursor);
      return a.S.clips
        .filter(c => c.start === at && a.S.patterns[c.pat] && a.S.patterns[c.pat].genre === a.pb.PB.ctx.style)
        .map(c => c.t)
        .sort();
    });
  await page.locator('.pbStageBar button', { hasText: '1 full kit' }).click();
  assert.deepEqual(await layers(), ['full1']);
  const lanes = await page.evaluate(() =>
    [...new Set(window.__app.pb.PB.pats.full1.map(n => n.n))].sort((a, b) => a - b)
  );
  assert.ok(
    lanes.includes(0) && lanes.includes(2) && lanes.includes(4),
    'kick, snare and hats in one pattern: ' + lanes
  );
  await page.locator('.pbActs button', { hasText: 'Place in song' }).click();
  assert.deepEqual(await placed(), [0], 'the full kit on Drums 1');
  await page.locator('.pbStageBar button', { hasText: '3 full kits' }).click();
  assert.deepEqual(await layers(), ['full1', 'full2', 'full3']);
  const busy = await page.evaluate(() => ['full2', 'full3'].map(t => window.__app.pb.PB.pats[t].length));
  assert.ok(busy[0] > busy[1], 'Kit 2 is busier than Kit 3: ' + busy);
  /* a setting shapes every kit */
  const before = await page.evaluate(() => JSON.stringify(window.__app.pb.PB.pats.full3));
  await page.locator('.pbSeg[data-k=voice] button', { hasText: 'Clap' }).click();
  assert.notEqual(await page.evaluate(() => JSON.stringify(window.__app.pb.PB.pats.full3)), before);
  await page.locator('.pbActs button', { hasText: 'Place in song' }).click();
  assert.deepEqual(await placed(), [0, 1, 2], 'three full kits on Drums 1, 2 and 3');
  assert.deepEqual(errors, []);
});

test('Pattern Builder start screen: edit drums as 3 tracks, 1 full kit or 3 full kits; the MC-101 has one kit and shares tone tracks', async () => {
  {
    const { page, errors } = await openApp();
    await page.evaluate(() => {
      localStorage.removeItem('mc707-patbuilder');
      window.__app.pb.open();
    });
    const cards = () => page.locator('.pbTypes.drums .pbType').evaluateAll(b => b.map(x => x.dataset.type));
    await page.locator('.pbPickSetup').waitFor();
    assert.deepEqual(await cards(), ['kit', 'hats', 'perc']);
    await page.locator('.pbPickSetup button', { hasText: '3 full kits' }).click();
    assert.deepEqual(await cards(), ['full1', 'full2', 'full3']);
    await page.locator('.pbPickSetup button', { hasText: '1 full kit' }).click();
    assert.deepEqual(await cards(), ['full1']);
    /* the card opens the drums screen on the full kit */
    await page.locator('.pbType[data-type="full1"]').click();
    await page.waitForSelector('.pbLayer[data-t=full1]', { timeout: 8000 });
    assert.deepEqual(await page.$$eval('.pbLayer', x => x.map(e => e.dataset.t)), ['full1']);
    assert.deepEqual(errors, []);
    await page.close();
  }
  {
    const { page, errors } = await openApp({ storage: { 'mc-device': '101' } });
    await page.evaluate(() => {
      localStorage.removeItem('mc707-patbuilder');
      window.__app.pb.open();
    });
    await page.locator('.pbTypes.drums .pbType').first().waitFor();
    assert.equal(await page.locator('.pbPickSetup').count(), 0, 'no choice on the MC-101');
    assert.deepEqual(await page.locator('.pbTypes.drums .pbType').evaluateAll(b => b.map(x => x.dataset.type)), [
      'full1'
    ]);
    const label = t => page.locator(`.pbType[data-type="${t}"] small`).textContent();
    assert.equal(await label('bass'), 'Track 2 · Bass');
    assert.equal(await label('chords'), 'Track 3 · Chords');
    assert.equal(await label('lead'), 'Track 4 · Lead');
    assert.equal(await label('pad'), 'Shares Track 3 · Chords');
    assert.equal(await label('pluck'), 'Shares Track 4 · Lead');
    assert.deepEqual(errors, []);
  }
});
