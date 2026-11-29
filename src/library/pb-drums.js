// Pattern Builder drums: Main Drums (a groove from 15 styles, then kick push, syncopation, ghost notes,
// bar-to-bar variation, fills and a crash), Hi-Hats (a rate, accents, Euclidean gaps, open hats and trap
// rolls) and Percussion (up to three Euclidean layers, each with its own cycle so they run against the
// bar, or a world clave to start from, with call and response).
//
// Each returns drum notes {s, l, n: lane, v}. Pure functions of their settings and a seeded random.
import { LANE_KEY as L } from '../core/theory.js';
import { ACCENTS, CLAVES, cycle, euclid, human, syncopate } from './pb-rhythm.js';

const range = (a, b, st = 1) => Array.from({ length: Math.ceil((b - a) / st) }, (_, i) => a + i * st);
/* the grooves: kick, snare, kick and snare for the even bars, where an extra kick can go, where ghosts go */
const GROOVES = {
  four: { k: [0, 4, 8, 12], s: [4, 12], push: [14, 7, 10, 3], ghost: [7, 15, 11] },
  twostep: { k: [0, 10], k2: [0, 6, 10], s: [4, 12], push: [7, 11, 14, 6], ghost: [7, 9, 15, 1] },
  amen: {
    k: [0, 2, 10],
    k2: [0, 2, 10, 11],
    s: [4, 12],
    s2: [4, 12],
    fixed: [7, 9, 15],
    push: [11, 6],
    ghost: [1, 14]
  },
  boombap: { k: [0, 7, 8], k2: [0, 3, 8, 10], s: [4, 12], push: [10, 14, 15], ghost: [3, 11, 15, 6] },
  halftime: { k: [0, 7, 11], k2: [0, 3, 10, 14], s: [8], push: [3, 14, 15, 6], ghost: [13, 5] },
  drill: { k: [0, 6, 11], k2: [0, 3, 10], s: [8], s2: [8, 13], push: [3, 14], ghost: [5, 11] },
  garage: { k: [0, 10], k2: [0, 7, 10], s: [4, 12], push: [6, 14, 3], ghost: [7, 15] },
  broken: { k: [0, 7, 10], k2: [0, 6, 11], s: [4, 13], s2: [4, 12, 15], push: [3, 14], ghost: [9, 2] },
  rock: { k: [0, 8, 10], k2: [0, 6, 8], s: [4, 12], push: [3, 14, 7], ghost: [7, 15] },
  skank: { k: [0, 4, 8, 12], s: [2, 6, 10, 14], push: [], ghost: [] },
  dbeat: { k: [0, 6, 8, 14], s: [4, 12], push: [3, 11], ghost: [] },
  blast: { k: range(0, 16, 2), s: range(1, 16, 2), push: [], ghost: [] },
  double: { k: range(0, 16), s: [4, 12], push: [], ghost: [] },
  dembow: { k: [0, 4, 8, 12], s: [3, 6, 11, 14], push: [], ghost: [7, 15] },
  techno: { k: [0, 4, 8, 12], s: [4, 12], rumble: [3, 7, 11, 15], push: [14], ghost: [] }
};
const add = (out, s, n, v, l = 1) => out.push({ s, l, n, v: Math.max(1, Math.min(127, Math.round(v))) });
const BACK = { snare: [L.s], clap: [L.c], both: [L.s, L.c], rim: [L.rim] };

/** Main Drums: kick, backbeat, ghosts, variation, fills and a crash. */
export function genKit(o, bars, r) {
  const G = GROOVES[o.groove] || GROOVES.twostep,
    out = [],
    fill = +o.fill || 0,
    hm = o.human / 100;
  for (let b = 0; b < bars; b++) {
    const at = b * 16,
      alt = b % 2 === 1 && r() < 0.35 + (o.vary / 100) * 0.65,
      isFill = fill && bars > 1 && (b + 1) % Math.min(fill, bars) === 0,
      end = isFill ? (o.fillStyle === 'drop' ? 12 : o.fillStyle === 'toms' ? 8 : 12) : 16;
    let k = (alt && G.k2) || G.k;
    let sn = (alt && G.s2) || G.s;
    /* kick push: more kicks in the gaps, or fewer off the beat */
    const kp = o.kick / 100;
    k = k.slice();
    if (kp > 0.5) for (const p of G.push) if (r() < (kp - 0.5) * 1.4 && !k.includes(p)) k.push(p);
    if (kp < 0.25) k = k.filter(s => s % 4 === 0 || r() > (0.25 - kp) * 3);
    /* variation: after the first bar, move or add a kick */
    if (b > 0 && r() < o.vary / 100) {
      const p = G.push[Math.floor(r() * G.push.length)];
      if (p != null && !k.includes(p)) k.push(p);
      if (r() < 0.4 && k.length > 2) k.splice(1 + Math.floor(r() * (k.length - 1)), 1);
    }
    k = syncopate(k, (o.sync / 100) * 0.5, r, 16).filter(s => s < end);
    for (const s of k) add(out, at + s, L.k, human(r, s % 4 === 0 ? 118 : 104, hm));
    if (G.rumble)
      for (const s of G.rumble) if (s < end && r() < 0.3 + o.ghost / 150) add(out, at + s, L.k, human(r, 38, hm));
    for (const s of sn.filter(s => s < end))
      for (const n of BACK[o.voice] || BACK.snare) add(out, at + s, n, human(r, n === L.c ? 108 : 112, hm));
    if (G.fixed) for (const s of G.fixed) if (s < end) add(out, at + s, L.s, human(r, 70, hm));
    /* ghost notes: quiet snares off the beat, never next to a backbeat */
    const gp = o.ghost / 100;
    for (const s of G.ghost.concat(range(1, 16, 2)))
      if (
        s < end &&
        !sn.includes(s) &&
        !sn.includes(s - 1) &&
        !out.some(x => x.s === at + s && x.n === L.s) &&
        r() < gp * (G.ghost.includes(s) ? 0.55 : 0.12)
      )
        add(out, at + s, L.s, human(r, 32 + r() * 14, hm));
    if (isFill) fillBar(out, at, o.fillStyle, r, hm);
    if (o.crash && (b === 0 || (fill && b % Math.min(fill, bars) === 0))) add(out, at, L.cr, human(r, 110, hm), 4);
  }
  return out;
}
function fillBar(out, at, style, r, hm) {
  if (style === 'roll')
    range(12, 16).forEach((s, i) => {
      add(out, at + s, L.s, human(r, 70 + i * 12, hm));
      if (i >= 2 && r() < 0.7) add(out, at + s + 0.5, L.s, human(r, 64 + i * 10, hm), 0.5);
    });
  else if (style === 'toms') {
    const seq = [L.ht, L.ht, L.mt, L.mt, L.lt, L.lt, L.lt, L.s];
    range(8, 16).forEach((s, i) => add(out, at + s, seq[i], human(r, 92 + i * 3, hm)));
    add(out, at + 8, L.k, 110);
  } else if (style === 'stutter') {
    range(12, 16).forEach((s, i) => add(out, at + s, L.k, human(r, 80 + i * 12, hm)));
    add(out, at + 15, L.s, human(r, 118, hm));
  } else add(out, at + 15.5, L.s, human(r, 96, hm), 0.5);
}

/** Hi-Hats: a rate, accents, Euclidean gaps, open hats and trap rolls. */
export function genHats(o, bars, r) {
  const base =
      {
        4: [0, 4, 8, 12],
        8: range(0, 16, 2),
        off: [2, 6, 10, 14],
        16: range(0, 16),
        gallop: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]
      }[o.rate] || range(0, 16),
    acc = ACCENTS[o.accent] || ACCENTS.off,
    hm = o.human / 100,
    dyn = o.dyn / 100,
    out = [],
    lane = o.cym === 'ride' ? L.rd : L.h;
  const keep =
    o.gaps > 0 ? euclid(Math.round(base.length * (1 - (o.gaps / 100) * 0.55)), base.length, Math.floor(r() * 4)) : null;
  for (let b = 0; b < bars; b++) {
    const at = b * 16,
      opens = new Set();
    if (o.open === 'off')
      base.filter(s => s % 4 === 2).forEach(s => r() < 0.25 + (o.openAmt / 100) * 0.75 && opens.add(s));
    if (o.open === 'end')
      [14, 6].forEach((s, i) => (i === 0 ? r() < 0.4 + o.openAmt / 120 : r() < o.openAmt / 150) && opens.add(s));
    if (o.open === 'euclid') euclid(1 + Math.round((o.openAmt / 100) * 4), 16, 2).forEach((x, s) => x && opens.add(s));
    /* rolls: a beat (often the last) replaced by a roll */
    const rolled = new Set();
    for (let q = 0; q < 4; q++) if (r() < (o.rolls / 100) * (q === 3 ? 0.7 : 0.25)) rolled.add(q);
    base.forEach((s, i) => {
      if (keep && !keep[i] && s % 4) return;
      if (rolled.has(Math.floor(s / 4))) return;
      const a = acc(s),
        v = 100 * (1 - dyn) + (34 + 90 * a) * dyn;
      if (opens.has(s)) add(out, at + s, L.oh, human(r, v + 6, hm), 2);
      else add(out, at + s, lane, human(r, v, hm));
    });
    for (const q of rolled) roll(out, at + q * 4, o.rollStyle, lane, r, hm);
    if (o.cym === 'both') [0, 4, 8, 12].forEach(s => add(out, at + s, L.rd, human(r, 84, hm)));
  }
  return out;
}
function roll(out, at, style, lane, r, hm) {
  const steps =
    style === 'burst' ? [0, 0.5, 1, 1.5, 2] : style === 'ramp' ? [0, 2, 3, 3.5] : range(0, 8).map(i => i / 2);
  steps.forEach((d, i) =>
    add(out, at + d, lane, human(r, style === 'ramp' ? 60 + i * 14 : 92 - (i % 2) * 22, hm), 0.5)
  );
}

/** Percussion: up to three Euclidean layers (or a clave first), with call and response. */
export function genPerc(o, bars, r) {
  const len = bars * 16,
    out = [],
    acc = ACCENTS[o.accent] || ACCENTS.down,
    hm = o.human / 100,
    clave = CLAVES.find(c => c[0] === o.clave);
  [1, 2, 3].forEach(i => {
    const lane = +o['v' + i];
    if (!lane && i === 3) return;
    let pat;
    if (i === 1 && clave)
      pat = cycle(
        range(0, 16).map(s => (clave[1].includes(s) ? 1 : 0)),
        len
      );
    else pat = cycle(euclid(o['k' + i], o['n' + i], o['r' + i]), len);
    pat.forEach((x, s) => {
      if (!x) return;
      if (o.answer && i === 1 && s % 16 >= 8) return;
      if (o.answer && i === 2 && s % 16 < 8) return;
      add(out, s, lane, human(r, 56 + 60 * acc(s % 16) - (i - 1) * 6, hm));
    });
  });
  return out;
}
