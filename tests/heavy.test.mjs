// The heavy genres (library/heavy-pack.js, compose-heavy.js): death metal, thrash, punk, hardcore and
// powerviolence. Their library is big and keeps its place at the end; every riff comes with its bass; the
// leads keep to the melody rules; a Live set plays the genre's own parts with the bass on the guitar's riff;
// the composer keeps each genre's beats (blasts, double kick, the skank, the backbeat, breakdowns) and plays
// power chords on the bass's riff. And the genre picker finds them.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

const HEAVY = ['deathmetal', 'thrash', 'punk', 'hardcore', 'powerviolence'];

test('Heavy library: a big pack per genre at the end of the library, riffs with their bass, leads that fit', async () => {
  const { page, errors } = await openApp();
  const r = await page.evaluate(HEAVY => {
    const a = window.__app,
      FAC = a.FAC,
      q = a.melody,
      out = {};
    const first = FAC.findIndex(f => /^hv\d/.test(f.id));
    out.atEnd = FAC.slice(first).every(f => /^hv\d/.test(f.id) || /^fk-/.test(f.id));
    out.beforeAll = FAC.slice(0, first).every(f => !HEAVY.includes(f.genre));
    for (const g of HEAVY) {
      const all = FAC.filter(f => f.genre === g && /^hv\d/.test(f.id)),
        n = p => all.filter(f => f.pool === p).length,
        st = a.STYLES.find(s => s.id === g);
      const riffs = all.filter(f => f.pool === 'chords' && f.lock),
        lonely = riffs.filter(
          f =>
            !all.some(
              b =>
                b.pool === 'bass' &&
                b.lock === f.lock &&
                b.name.endsWith(f.name.slice(f.name.indexOf(' ', 6))) &&
                b.bars === f.bars &&
                b.keyName === f.keyName
            )
        );
      const lines = all.filter(f => f.pool === 'lead' || f.pool === 'pluck'),
        weak = lines.filter(f => q.clashes(f) || q.quality(f, f.pool) < 70);
      out[g] = {
        kit: n('kit'),
        hats: n('hats'),
        perc: n('perc'),
        fill: n('fill'),
        intro: n('intro'),
        chords: n('chords'),
        bass: n('bass'),
        lead: n('lead'),
        pluck: n('pluck'),
        pad: n('pad'),
        claps: all.filter(f => f.type === 'drum' && f.notes.some(x => x.n === 3) && !/gang/i.test(f.name)).length,
        lonely: lonely.length,
        weak: weak.length,
        lines: lines.length,
        pools: ['kit', 'hats', 'perc', 'bass', 'chords', 'pad', 'lead', 'pluck'].map(p => a.pool(st, p).length),
        fam: st.fam
      };
    }
    return out;
  }, HEAVY);
  assert.ok(r.atEnd && r.beforeAll, 'the pack comes last, so every older pattern keeps its place');
  for (const g of HEAVY) {
    const o = r[g];
    assert.equal(o.fam, 'heavy', g + ': in the Metal and punk family');
    assert.ok(
      o.kit >= 36 && o.hats >= 8 && o.perc >= 6 && o.fill >= 12 && o.intro >= 3,
      g + ': drums ' + JSON.stringify(o)
    );
    assert.ok(
      o.chords >= 200 && o.bass >= 250 && o.lead >= 60 && o.pluck >= 90 && o.pad >= 60,
      g + ': tones ' + JSON.stringify(o)
    );
    assert.equal(o.claps, 0, g + ': no claps (a band has none)');
    assert.equal(o.lonely, 0, g + ': every riff has its bass');
    assert.equal(o.weak, 0, g + ': every lead and second guitar fits its chords and is a shaped line');
    assert.ok(
      o.pools.every(x => x > 0),
      g + ': every Live pool has parts ' + o.pools
    );
  }
  assert.deepEqual(errors, []);
});

test('Heavy Live sets: the genre’s own parts, the bass on the guitar’s riff', async () => {
  const { page, errors } = await openApp();
  const r = await page.evaluate(HEAVY => {
    const a = window.__app,
      LV = a.LV,
      out = {};
    for (const style of HEAVY) {
      const o = (out[style] = { other: [], locked: 0, riffs: 0 });
      for (const seed of [1, 2, 3, 4]) {
        Object.assign(LV, { style, seed, custom: false, flavor: 'lively' });
        a.liveBuild();
        for (const sc of LV.scenes) {
          for (const c of Object.values(sc.cells)) {
            const f = a.facById(c.id);
            if (f && f.genre !== style) o.other.push(f.name);
          }
          const g = a.facById(sc.cells[4] && sc.cells[4].id),
            b = a.facById(sc.cells[3] && sc.cells[3].id);
          if (g && g.lock && b) {
            o.riffs++;
            if (b.lock === g.lock) o.locked++;
          }
        }
      }
    }
    return out;
  }, HEAVY);
  for (const [style, o] of Object.entries(r)) {
    assert.deepEqual(o.other, [], style + ': only its own parts');
    assert.ok(
      o.riffs > 0 && o.locked === o.riffs,
      style + ': the bass plays the riff (' + o.locked + '/' + o.riffs + ')'
    );
  }
  assert.deepEqual(errors, []);
});

test('Heavy composer: blasts and double kick, the skank, breakdowns; power chords on the bass’s riff', async () => {
  const { page, errors } = await openApp();
  const r = await page.evaluate(HEAVY => {
    const a = window.__app,
      out = {};
    for (const id of HEAVY) {
      const st = a.STYLES.find(s => s.id === id),
        o = (out[id] = {
          blast: 0,
          double: 0,
          skank: 0,
          back: 0,
          half: 0,
          power: 0,
          chordNotes: 0,
          lock: 0,
          bassOn: 0,
          claps: 0
        });
      for (const seed of [3, 11, 29]) {
        const c = a.compose.composer(st, { seed, minutes: 4 }),
          P = (role, v) => {
            const k = c.make(role, v);
            return k ? c.patterns[k].notes : [];
          };
        for (const v of ['A', 'B', 'C', 'half', 'build1', 'build2', 'build3'])
          o.claps += P('kit', v).filter(n => n.n === 3).length;
        const bar = (notes, b, lane) =>
          new Set(notes.filter(n => n.n === lane && Math.floor(n.s / 16) === b).map(n => n.s % 16));
        for (const v of ['A', 'B', 'C']) {
          const kit = P('kit', v);
          for (let b = 0; b < 7; b++) {
            const sn = bar(kit, b, 2),
              k = bar(kit, b, 0);
            if (
              [1, 3, 5, 7, 9, 11, 13, 15].every(s => sn.has(s)) ||
              ([0, 2, 4, 6, 8, 10, 12, 14].every(s => sn.has(s)) && k.size >= 8)
            )
              o.blast++;
            if (k.size === 16) o.double++;
            if ([2, 6, 10, 14].every(s => sn.has(s)) && [0, 4, 8, 12].every(s => k.has(s))) o.skank++;
            if (sn.has(4) && sn.has(12) && !sn.has(8)) o.back++;
          }
        }
        const half = P('kit', 'half');
        for (let b = 0; b < 8; b++) if (bar(half, b, 2).has(8) && !bar(half, b, 2).has(4)) o.half++;
        const ch = P('chords', 'A'),
          bass = P('bass', 'A');
        const at = new Map();
        for (const n of ch) (at.get(n.s) || at.set(n.s, []).get(n.s)).push(n.n);
        for (const ns of at.values()) {
          o.chordNotes++;
          ns.sort((x, y) => x - y);
          if (ns.length === 3 && ns[1] - ns[0] === 7 && ns[2] - ns[0] === 12) o.power++;
        }
        for (const n of bass) {
          o.bassOn++;
          if (at.has(n.s)) o.lock++;
        }
      }
    }
    return out;
  }, HEAVY);
  const o = r;
  assert.ok(o.deathmetal.blast >= 15, 'death metal blasts ' + JSON.stringify(o.deathmetal));
  assert.ok(o.deathmetal.double >= 15, 'death metal: double kick');
  assert.ok(o.powerviolence.blast >= 15, 'powerviolence blasts');
  assert.ok(o.thrash.skank >= 15, 'thrash: the thrash beat');
  assert.ok(o.punk.skank >= 15 && o.punk.back >= 15, 'punk: the skank and the backbeat');
  assert.ok(o.hardcore.skank >= 15 && o.hardcore.half >= 12, 'hardcore: the skank and the breakdown');
  assert.ok(o.powerviolence.half >= 12, 'powerviolence: the sludge');
  for (const [id, x] of Object.entries(o)) {
    assert.equal(x.claps, 0, id + ': no claps');
    assert.equal(x.power, x.chordNotes, id + ': the guitar plays power chords');
    assert.equal(x.lock, x.bassOn, id + ': every bass note is on a guitar note');
  }
  assert.deepEqual(errors, []);
});

test('Genre picker: families down the side, search, Lately, the current style marked', async () => {
  const { page, errors } = await openApp({ storage: { 'mc707-live-recent': '["thrash","trap"]' } });
  await page.click('#menubar .mtab[data-mode=live]');
  if (!(await page.locator('#lvPickOv').count())) {
    await page.locator('.mb:visible', { hasText: 'Live' }).click();
    await page.locator('.mi', { hasText: 'Pick a genre' }).click();
  }
  await page.waitForSelector('#lvPickOv');
  const fams = await page.$$eval('.lpFam b', b => b.map(x => x.textContent));
  assert.deepEqual(fams, [
    'Drum and Bass',
    'Hip Hop',
    'Dance and Club',
    'Metal and Punk',
    'Grooves and Songs',
    'All Styles'
  ]);
  assert.equal(await page.locator('.lpStyle.on').count(), 1, 'the current style is marked');
  assert.deepEqual(await page.$$eval('.lpChip', b => b.map(x => x.textContent)), ['Thrash', 'Trap']);
  await page.locator('.lpFam', { hasText: 'Metal and Punk' }).click();
  assert.deepEqual(await page.$$eval('.lpStyle .lpName', b => b.map(x => x.textContent)), [
    'Death Metal',
    'Thrash',
    'Punk',
    'Hardcore',
    'Powerviolence'
  ]);
  /* typing on a card searches every family */
  await page.locator('.lpStyle').first().focus();
  await page.keyboard.type('blast');
  assert.equal(await page.locator('.lpSearch').inputValue(), 'blast');
  const found = await page.$$eval('.lpStyle .lpName', b => b.map(x => x.textContent));
  assert.ok(found.includes('Death Metal') && found.includes('Powerviolence'), found.join());
  await page.locator('.lpSearch').fill('zzzz');
  assert.equal(await page.locator('.lpNone').count(), 1);
  await page.locator('.lpSearch').fill('powerv');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#lvPickOv').count(), 0);
  const r = await page.evaluate(() => [window.__app.LV.style, localStorage.getItem('mc707-live-recent')]);
  assert.equal(r[0], 'powerviolence');
  assert.equal(JSON.parse(r[1])[0], 'powerviolence', 'it is remembered as picked lately');
  assert.deepEqual(errors, []);
});
