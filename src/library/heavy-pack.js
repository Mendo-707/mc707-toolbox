// The heavy pack: five new genres, death metal, thrash, punk, hardcore and powerviolence. For each, its beats
// (blasts, double kick, skank, d-beat, two-step, breakdowns, stop hits) with crash and tom variants, cymbal
// and tom layers, fills, builds, impacts, flash breaks and intros; and on every progression in every key, the
// riffs the guitar and bass lock together on, extra basslines, a ringing-chords part (the harmony the leads
// are checked against), pads, guitar leads and second-guitar lines. The material is in heavy-drums.js and
// heavy-tones.js. Every tone part of a progression shares its name, length and key, so Live Mode keeps them
// together, and a riff's bass carries its name (lock) so a Live set picks the two together. Ids start with
// 'hv' and come last, after the lead pack.
//
// Reads: FAC.
import { FAC } from './factory.js';
import { LANE_KEY, SCALES } from '../core/theory.js';
import { liveExtrasFor } from './live-extras.js';
import { flashFor } from './flash.js';
import { HV_FILLS, HV_GROOVE, HV_HATS, HV_INTROS, HV_KITS, HV_PERC } from './heavy-drums.js';
import { HV_BASS, HV_GTR2, HV_KEYS, HV_LEADS, HV_MAJOR, HV_PROGS, HV_RIFFS } from './heavy-tones.js';

/** The five genres, with the names shown for them. */
export const HV_GENRES = {
  deathmetal: 'Death Metal',
  thrash: 'Thrash',
  punk: 'Punk',
  hardcore: 'Hardcore',
  powerviolence: 'Powerviolence'
};
/* which shared drum layers and tone parts each genre takes */
const FAMILY = { deathmetal: 'metal', thrash: 'metal', powerviolence: 'metal', punk: 'punk', hardcore: 'punk' };
const VEL = { X: 124, x: 104, g: 52 };
/* how hard each lane is played against the snare: a drummer rides the cymbals under the backbeat, and
   16th-note double kick sits a little under single kicks */
const LANE_VEL = { h: 0.8, oh: 0.84, rd: 0.82, pc: 0.8, cr: 0.9, rim: 0.9 };

/* lanes ('one bar' or 'bar 1|bar 2', padded to 16) -> notes over `bars` bars */
function drums(lanes, bars) {
  const out = [];
  for (const k in lanes) {
    const parts = lanes[k].split('|').map(x => x.padEnd(16, '.').slice(0, 16));
    for (let b = 0; b < bars; b++) {
      const bar = parts[b % parts.length],
        roll = k === 'k' && /xxxx/.test(bar);
      [...bar].forEach((ch, s) => {
        if (!VEL[ch]) return;
        /* the downbeats of a double-kick run stay strong, the notes between them a touch softer */
        const f = (LANE_VEL[k] || 1) * (roll && ch === 'x' && s % 4 ? 0.9 : 1);
        out.push({
          s: b * 16 + s,
          l: 1,
          n: LANE_KEY[k],
          v: Math.round(VEL[ch] * (ch === 'X' ? Math.max(f, 0.95) : f))
        });
      });
    }
  }
  return out.sort((a, b) => a.s - b.s || a.n - b.n);
}
const barsOf = lanes => (Object.values(lanes).some(x => x.includes('|')) ? 2 : 1);
const busy = lanes =>
  Object.values(lanes)
    .join('')
    .replace(/[^xXg]/g, '').length > 40;

/** Add the pack to the library. Called once by finishLibrary() (pools.js), after the lead pack. */
export function addHeavyPack() {
  let uid = 0;
  const push = o => FAC.push({ id: 'hv' + uid++, styles: null, bpm: null, key: null, keyName: null, ...o });
  for (const g in HV_GENRES) {
    const nm = HV_GENRES[g],
      put = o => push({ genre: g, ...o });
    addDrums(g, nm, put);
    /* (claps are dance music's, a band has none: the builds and fills named for them are left out, and a
       clap anywhere else is played on the snare) */
    const band = o =>
      o.type === 'drum'
        ? {
            ...o,
            notes: o.notes
              .filter(n => n.n !== 3 || !o.notes.some(m => m.s === n.s && m.n === 2))
              .map(n => (n.n === 3 ? { ...n, n: 2 } : n))
          }
        : o;
    liveExtrasFor(g, HV_GROOVE[g], nm, o => /clap/i.test(o.name) || put(band(o)));
    flashFor(g, { sn: 2, roll: HV_GROOVE[g].roll }, nm, o => put(band({ lively: true, pool: 'flash', ...o })));
    const progs = g === 'punk' ? HV_PROGS.punk : HV_PROGS[g];
    for (const [kn, root] of HV_KEYS[g]) {
      const major = HV_MAJOR.has(kn);
      for (const p of major || g !== 'punk' ? progs : HV_PROGS.punkMinor) addTones(g, put, p, kn, root, major);
    }
  }
}

function addDrums(g, nm, put) {
  const fam = FAMILY[g];
  const kit = (name, lanes, extra = {}) =>
    put({
      name: nm + ': ' + name,
      type: 'drum',
      bars: 2,
      notes: drums(lanes, 2),
      role: 'Full kit',
      pool: 'kit',
      ...extra
    });
  for (const [name, L] of HV_KITS[g]) {
    const lively = busy(L);
    kit(name, L, { lively });
    /* with a crash on the one: the cymbal the beat keeps time on goes on, only its first hit becomes the crash */
    const crash = { ...L };
    const one = (v, at0) => {
      const bars = (v || '').split('|').map(x => x.padEnd(16, '.'));
      bars[0] = at0(bars[0]);
      return bars.join('|');
    };
    crash.cr = one(L.cr, b => 'X' + b.slice(1));
    for (const t of ['h', 'oh', 'rd', 'pc']) if (L[t]) crash[t] = one(L[t], b => '.' + b.slice(1));
    kit(name + ' crash', crash, { lively });
    /* the last beat of the second bar turned into a run down the toms */
    const turn = drums(L, 2).filter(n => n.s < 28);
    [
      [28, 'ht'],
      [29, 'ht'],
      [30, 'mt'],
      [31, 'lt']
    ].forEach(([at, t], i) =>
      turn.push({ s: at, l: 1, n: LANE_KEY[t], v: 100 + i * 7 }, ...(i % 3 ? [] : [{ s: at, l: 1, n: 0, v: 110 }]))
    );
    put({
      name: nm + ': ' + name + ' tom turn',
      type: 'drum',
      bars: 2,
      notes: turn.sort((a, b) => a.s - b.s || a.n - b.n),
      role: 'Full kit',
      pool: 'kit',
      lively
    });
  }
  for (const [name, L] of HV_HATS[fam])
    put({ name: nm + ' cymbals: ' + name, type: 'drum', bars: 1, notes: drums(L, 1), role: 'Hats', pool: 'hats' });
  for (const [name, L] of HV_PERC[fam])
    put({ name: nm + ' toms: ' + name, type: 'drum', bars: 1, notes: drums(L, 1), role: 'Perc', pool: 'perc' });
  for (const [name, L] of HV_FILLS[fam])
    put({ name: nm + ' fill: ' + name, type: 'drum', bars: 1, notes: drums(L, 1), role: 'Fill', pool: 'fill' });
  for (const [name, L] of HV_INTROS[g])
    put({
      name: nm + ' intro: ' + name,
      type: 'drum',
      bars: barsOf(L),
      notes: drums(L, barsOf(L)),
      role: 'Full kit',
      pool: 'intro'
    });
}

/* a chord's notes as steps up from its root: 0 root, 1 third (or the fifth of a power chord) … */
const LADDER = { m: [0, 3, 7], M: [0, 4, 7], p: [0, 7] };
const rung = (q, d) => {
  const L = LADDER[q];
  return L[d % L.length] + 12 * Math.floor(d / L.length);
};
/* a note's pitch from the root (near `center`), a chord step d and a passing note ('2p': a scale step above) */
function stepNote(pc, q, d, center, scale, key) {
  let r = pc;
  while (r + 6 < center) r += 12;
  while (r - 6 > center) r -= 12;
  const pass = typeof d === 'string',
    n = r + rung(q, parseInt(d, 10));
  if (!pass) return n;
  let x = n + 1;
  while (!scale.includes((((x - key) % 12) + 12) % 12)) x++;
  return x;
}

/* one progression in one key, in 4 bars (a chord a bar) and 8 bars (a chord every two) */
function addTones(g, put, [prog, chords], keyName, root, major) {
  const fam = FAMILY[g],
    key = { root, scale: major ? 'major' : 'minor' },
    scale = SCALES[key.scale];
  for (const per of [16, 32]) {
    const total = per * 4,
      base = { type: 'tone', bars: total / 16, key, keyName },
      tag = ' ' + prog;
    /* the chord (pitch class and quality) sounding at a step */
    const at = s => {
      const [off, q] = chords[Math.floor(s / per) % 4];
      return [(root + off) % 12, q];
    };
    const perBar = fn => {
      const o = [];
      for (let b = 0; b < total; b += 16) fn(o, b, ...at(b));
      return o;
    };
    /* the guitar's power chord and the bass's note for a riff note. The key's root is the guitar's lowest
       string, tuned to it as heavy bands do (C#, C and D below standard E; A and the rest on the low E string),
       and the chords climb from there; the bass plays an octave under. */
    const low = 36 + root,
      gtr = pc => low + ((pc - root + 12) % 12),
      bass = pc => gtr(pc) - 12;
    /* the harmony first: ringing chords (the leads are checked against the first chords of a progression) */
    put({
      ...base,
      name: 'Riff: Ringing chords' + tag,
      role: 'Chords',
      pool: 'chords',
      /* the way a distorted guitar rings a chord: a power chord at the bottom, the third (if it has one) up
         top as a tenth, where it stays clear instead of turning to mud */
      notes: perBar((o, b, pc, q) => {
        const r = gtr(pc);
        [0, 7, 12, q === 'p' ? 19 : 12 + LADDER[q][1]].forEach((iv, i) =>
          o.push({ s: b, l: 16, n: r + iv, v: i ? 94 : 106 })
        );
      })
    });
    for (const [nm, cells] of HV_RIFFS[g]) {
      const lively = cells.length >= 12;
      put({
        ...base,
        name: 'Riff: ' + nm + tag,
        role: 'Chords',
        pool: 'chords',
        lively,
        lock: nm,
        notes: perBar((o, b, pc) =>
          cells.forEach(([s, l, iv]) => {
            const r = gtr(pc) + iv;
            [r, r + 7, r + 12].forEach((n, i) => o.push({ s: b + s, l, n, v: (s % 4 === 0 ? 118 : 102) - i * 6 }));
          })
        )
      });
      put({
        ...base,
        name: 'Bass: ' + nm + tag,
        role: 'Bass',
        pool: 'bass',
        lively,
        lock: nm,
        notes: perBar((o, b, pc) =>
          cells.forEach(([s, l, iv]) =>
            o.push({ s: b + s, l, n: bass(pc) + (iv >= 12 ? iv - 12 : iv), v: s % 4 === 0 ? 118 : 104 })
          )
        )
      });
    }
    for (const [nm, cells] of HV_BASS[fam])
      put({
        ...base,
        name: 'Bass: ' + nm + tag,
        role: 'Bass',
        pool: 'bass',
        notes: perBar((o, b, pc) =>
          cells.forEach(([s, l, iv]) => o.push({ s: b + s, l, n: bass(pc) + iv, v: s % 4 === 0 ? 116 : 100 }))
        )
      });
    addPads(g, put, base, tag, perBar, gtr);
    /* leads and the second guitar: two-bar phrases on the chords' own notes, repeated through the progression */
    const line = (cells, center) => {
      const out = [];
      for (let b0 = 0; b0 < total; b0 += 32)
        for (const [s, l, d] of cells) {
          const at0 = b0 + s;
          if (at0 >= total) continue;
          const [pc, q] = at(at0);
          out.push({
            s: at0,
            l: Math.min(l, total - at0),
            n: stepNote(pc, q, d, center, scale, root),
            v: s % 4 === 0 ? 112 : 96
          });
        }
      return out;
    };
    for (const [nm, cells] of HV_LEADS[g])
      put({ ...base, name: 'Lead: ' + nm + tag, role: 'Lead', pool: 'lead', lively: true, notes: line(cells, 64) });
    for (const [nm, cells] of HV_GTR2[fam])
      put({ ...base, name: 'Guitar 2: ' + nm + tag, role: 'Lead', pool: 'pluck', notes: line(cells, 57) });
  }
}

/* pads: a choir or strings for metal, feedback for all, gang shouts for punk and hardcore */
function addPads(g, put, base, tag, perBar, gtr) {
  const pad = (nm, fn) => put({ ...base, name: 'Pad: ' + nm + tag, role: 'Pad', pool: 'pad', notes: perBar(fn) });
  const triad = (pc, q, center) => {
    let r = pc;
    while (r + 4 < center) r += 12;
    return LADDER[q].map(iv => r + iv);
  };
  pad('Feedback', (o, b, pc) =>
    o.push({ s: b, l: 16, n: gtr(pc) + 24, v: 70 }, { s: b + 8, l: 8, n: gtr(pc) + 31, v: 60 })
  );
  if (FAMILY[g] === 'metal') {
    pad('Choir', (o, b, pc, q) => triad(pc, q, 60).forEach(n => o.push({ s: b, l: 16, n, v: 76 })));
    pad('Dark strings', (o, b, pc, q) => triad(pc, q, 52).forEach(n => o.push({ s: b, l: 16, n, v: 72 })));
  } else {
    pad('Gang shouts', (o, b, pc, q) =>
      [4, 12].forEach(s => triad(pc, q, 60).forEach(n => o.push({ s: b + s, l: 2, n, v: 104 })))
    );
    pad('Organ', (o, b, pc, q) => triad(pc, q, 62).forEach(n => o.push({ s: b, l: 16, n, v: 74 })));
  }
}
