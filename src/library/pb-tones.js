// Pattern Builder tone parts (the lead is in pb-lead.js): the bassline (eleven feels, locked to the kick if
// you like, with approach notes into each chord change and slides), chords (voicings from triads to
// quartal, voice-led, in eight rhythms), the pad (held harmony with suspensions, a moving inner voice, a
// pedal, shimmer or swells) and the arp (eight orders, rates, octaves and Euclidean accents).
//
// c is the harmony: {root, mode, prog: numerals, per: steps per chord, bars, kick: kick steps or null}.
// Each returns tone notes {s, l, n, v}. Pure functions of their settings and a seeded random.
import { chordAt, chordOf, inMode, keyNotes, snapKey, voiceLead } from './pb-theory.js';
import { euclid, human, syncopate } from './pb-rhythm.js';

const range = (a, b, st = 1) => Array.from({ length: Math.ceil((b - a) / st) }, (_, i) => a + i * st);
const note = (s, l, n, v) => ({
  s,
  l: Math.max(0.5, Math.round(l * 2) / 2),
  n: Math.max(0, Math.min(127, n)),
  v: Math.max(1, Math.min(127, Math.round(v)))
});
/** The register a part sits in: [lowest, highest] MIDI notes. */
const REG = { low: [45, 64], mid: [52, 76], high: [60, 84] };
/* the chord root at or above lo */
const rootAt = (c, sym, lo) => lo + ((((c.root + chordOf(sym, c.mode).r - lo) % 12) + 12) % 12);
/* the chord's tones from lo up through `octs` octaves */
function tonesOf(c, sym, lo, octs, kind = 'seventh') {
  const ch = chordOf(sym, c.mode),
    iv =
      kind === 'triad'
        ? ch.iv.filter(x => x < 10)
        : kind === 'add9'
          ? ch.iv.filter(x => x < 10).concat(14)
          : ch.iv.length > 3
            ? ch.iv
            : ch.iv.concat(ch.iv.includes(4) && ch.r === 7 ? 10 : inMode(ch.r + 10, c.mode) ? 10 : 11);
  const b = rootAt(c, sym, lo),
    out = [];
  if (kind === 'scale') return keyNotes(c.root, c.mode, b, b + 12 * octs);
  for (let o = 0; o < octs; o++)
    for (const i of [...new Set(iv.map(x => x % 12))].sort((x, y) => x - y)) out.push(b + 12 * o + i);
  return out.concat(b + 12 * octs);
}
/** Where each chord starts: [{s, sym, len}] over the pattern. */
export function chordSpans(c) {
  const len = c.bars * 16,
    out = [];
  for (let s = 0; s < len; s += c.per) out.push({ s, sym: chordAt(c.prog, c.per, s), len: Math.min(c.per, len - s) });
  return out;
}
/* steps a bar for each bass feel */
const BASS_STEPS = {
  root: d => (d < 0.35 ? [0, 8] : d < 0.7 ? [0, 4, 8, 12] : range(0, 16, 2)),
  fifth: d => (d < 0.5 ? [0, 4, 8, 12] : range(0, 16, 2)),
  octave: () => range(0, 16, 2),
  roller: d => (d < 0.4 ? [0, 3, 6, 10] : d < 0.75 ? [0, 3, 6, 8, 10, 14] : [0, 2, 3, 6, 8, 10, 11, 14]),
  sync: d => (d < 0.4 ? [0, 3, 6] : d < 0.75 ? [0, 3, 6, 10, 12] : [0, 3, 6, 8, 10, 11, 14]),
  walk: () => [0, 4, 8, 12],
  reese: d => (d < 0.5 ? [0] : [0, 8]),
  acid: d => euclid(Math.round(6 + d * 8), 16).flatMap((x, i) => (x ? [i] : [])),
  riff: d => (d < 0.5 ? range(0, 16, 2) : range(0, 16)),
  808: d => (d < 0.4 ? [0] : d < 0.75 ? [0, 7, 10] : [0, 3, 7, 10, 14]),
  skank: () => [4, 6, 8, 11, 12, 14]
};

/** The bassline. */
export function genBass(o, c, r) {
  const lo = { 1: 28, 2: 36, 3: 45 }[o.oct] || 36,
    d = o.dens / 100,
    len = c.bars * 16,
    out = [];
  let steps = [];
  for (let b = 0; b < c.bars; b++) {
    let bs = (BASS_STEPS[o.feel] || BASS_STEPS.root)(d);
    if (o.lock && c.kick && c.kick.length) bs = c.kick.filter(s => s >= b * 16 && s < b * 16 + 16).map(s => s - b * 16);
    else if (!/walk|octave|riff/.test(o.feel)) bs = syncopate(bs, (o.sync / 100) * 0.6, r, 16);
    steps.push(...bs.map(s => s + b * 16));
  }
  steps = [...new Set(steps)].sort((a, b) => a - b);
  const spans = chordSpans(c);
  steps.forEach((s, i) => {
    const sym = chordAt(c.prog, c.per, s),
      root = rootAt(c, sym, lo),
      ch = chordOf(sym, c.mode),
      next = steps[i + 1] ?? len,
      nextSym = chordAt(c.prog, c.per, next % len),
      change = next < len ? nextSym !== sym : spans.length > 1,
      strong = s % 4 === 0,
      k = i % 2;
    let n = root;
    if (o.feel === 'fifth') n = k ? root + 7 : root;
    else if (o.feel === 'octave' || o.feel === 'roller') n = k && r() < 0.8 ? root + 12 : root;
    else if (o.feel === 'acid')
      n =
        r() < 0.3 ? root + 12 : r() < 0.25 ? snapKey(root + [3, 5, 7, 10][Math.floor(r() * 4)], c.root, c.mode) : root;
    else if (o.feel === 'walk')
      n = (s % 16) / 4 === 0 ? root : snapKey(root + [0, 3, 4, 7, 9, 10][Math.floor(r() * 6)], c.root, c.mode);
    else if (o.feel === 'riff')
      n = s % 16 >= 12 && r() < 0.5 ? snapKey(root + [3, 5, 7, 10, 12][Math.floor(r() * 5)], c.root, c.mode) : root;
    /* movement: around the chord off the beat */
    if (!strong && o.feel !== 'octave' && r() < (o.leap / 100) * 0.5)
      n = root + (ch.iv[Math.floor(r() * ch.iv.length)] % 12) + (r() < 0.3 ? 12 : 0);
    /* an approach note into the next chord */
    if (change && !strong && next - s <= 4 && r() < o.approach / 100) {
      const tgt = rootAt(c, nextSym, lo);
      n = r() < 0.5 ? tgt + (n > tgt ? 1 : -1) : snapKey(tgt + (r() < 0.5 ? 2 : -2), c.root, c.mode);
    }
    const gap = next - s,
      slide = /acid|808/.test(o.feel) ? o.slide / 100 : (o.slide / 100) * 0.3;
    let l =
      o.feel === 'reese' || o.feel === '808'
        ? gap * (0.5 + o.gate / 200)
        : Math.max(0.5, gap * (0.2 + (o.gate / 100) * 0.8));
    if (next < len && r() < slide) l = gap + 0.5;
    out.push(
      note(s, Math.min(l, len - s), n, human(r, strong ? 112 : o.feel === 'acid' && r() < 0.35 ? 120 : 92, 0.25))
    );
  });
  return out;
}

/* the numerals with the voicing's extensions */
function voiced(sym, v) {
  /* a secondary chord (V7/iv): the voicing goes on the chord, the /iv stays as it is */
  const sl = sym.indexOf('/');
  if (sl > 0) return voiced(sym.slice(0, sl), v) + sym.slice(sl);
  const plain = sym.replace(/(maj7|m7|7|9|add9|6|sus2|sus4|5)$/, '');
  if (v === 'triad' || v === 'open') return plain;
  if (v === 'seventh') return /7|9/.test(sym) ? sym : plain.replace(/°$/, '°') + '7';
  if (v === 'ninth') return /°/.test(plain) ? plain + '7' : plain + '9';
  if (v === 'sus') return plain.replace(/[°+]/, '') + (/^[b#]?[iv]+/.test(plain) ? 'sus2' : 'sus4');
  if (v === 'power') return plain.replace(/[°+]/, '') + '5';
  return sym;
}
/** Each chord's notes, voiced: quartal stacks fourths in the key; the rest are voice-led or in root position. */
function voicings(o, c, syms) {
  const [lo, hi] = REG[o.reg] || REG.mid;
  if (o.voicing === 'quartal')
    return syms.map(sym => {
      const b = rootAt(c, sym, lo),
        v = [b];
      for (let i = 0; i < 3; i++) v.push(snapKey(v[v.length - 1] + 5, c.root, c.mode));
      return v;
    });
  const vs = syms.map(s => voiced(s, o.voicing)),
    size = o.voicing === 'power' ? 3 : o.voicing === 'triad' ? 3 : 4;
  if (o.lead !== false && o.voicing !== 'power')
    return voiceLead(vs, c.root, c.mode, { lo, hi, size, spread: o.voicing === 'open' ? 1 : 0 });
  return vs.map(sym => {
    const ch = chordOf(sym, c.mode),
      b = rootAt(c, sym, lo);
    const v = ch.iv.slice(0, size).map(i => b + i);
    return o.voicing === 'power' ? v.concat(b + 12) : v;
  });
}
const CHORD_STEPS = {
  hold: () => [0],
  stab: d => (d < 0.35 ? [2, 10] : d < 0.7 ? [2, 6, 10, 14] : [2, 6, 7, 10, 14]),
  pulse: d => (d < 0.5 ? [0, 4, 8, 12] : range(0, 16, 2)),
  skank: () => [2, 6, 10, 14],
  charleston: d => (d < 0.6 ? [0, 6] : [0, 6, 10]),
  sync: (d, rot) => euclid(Math.round(3 + d * 4), 16, rot).flatMap((x, i) => (x ? [i] : [])),
  gate: d => euclid(Math.round(8 + d * 5), 16).flatMap((x, i) => (x ? [i] : [])),
  strum: d => (d < 0.5 ? [0] : [0, 8])
};

/** Chords: voiced, voice-led and played in a rhythm. */
export function genChords(o, c, r) {
  const spans = chordSpans(c),
    vs = voicings(
      o,
      c,
      spans.map(x => x.sym)
    ),
    rot = Math.floor(r() * 4),
    out = [];
  spans.forEach((sp, i) => {
    const pos = [];
    for (let b = 0; b < sp.len; b += 16)
      pos.push(
        ...(CHORD_STEPS[o.rhythm] || CHORD_STEPS.hold)(o.dens / 100, rot)
          .map(s => s + b)
          .filter(s => s < Math.min(sp.len, b + 16))
      );
    pos.forEach((p, j) => {
      const gap = (pos[j + 1] ?? sp.len) - p,
        held = o.rhythm === 'hold' || o.rhythm === 'strum',
        l = held ? gap * (0.5 + o.gate / 200) : Math.max(0.5, Math.min(gap, 1 + (o.gate / 100) * (gap - 1))),
        v = human(r, p % 4 === 0 ? 100 : 92, o.human / 100);
      vs[i].forEach((n, k) => {
        const st = o.rhythm === 'strum' ? k * 0.5 : 0;
        out.push(note(sp.s + p + st, l - st, n, v - (k === vs[i].length - 1 ? 0 : 6)));
      });
    });
  });
  return out;
}

/** The pad: held harmony that moves inside. */
export function genPad(o, c, r) {
  const spans = chordSpans(c),
    [lo, hi] = REG[o.reg] || REG.mid,
    vs = voiceLead(
      spans.map(x => voiced(x.sym, o.voicing)),
      c.root,
      c.mode,
      { lo, hi, size: 4, spread: o.width > 60 ? 1 : 0 }
    ),
    out = [],
    mv = o.dens / 100;
  spans.forEach((sp, i) => {
    const v = vs[i].slice(),
      ch = chordOf(sp.sym, c.mode),
      third = v.findIndex(
        n => (((n - c.root - ch.r) % 12) + 12) % 12 === 3 || (((n - c.root - ch.r) % 12) + 12) % 12 === 4
      );
    v.forEach((n, k) => {
      let parts = [[0, sp.len, n]];
      if (o.motion === 'susp' && k === third && sp.len >= 8 && r() < 0.5 + mv) {
        const up = snapKey(n + 2, c.root, c.mode),
          cut = sp.len / 2;
        parts = [
          [0, cut, up],
          [cut, sp.len - cut, n]
        ];
      } else if (o.motion === 'inner' && k === 1 && sp.len >= 8) {
        const step = mv > 0.6 ? 4 : 8;
        parts = range(0, sp.len, step).map((s, j) => [
          s,
          step,
          j % 2 && r() < 0.5 + mv / 2 ? snapKey(n + (r() < 0.5 ? 2 : -1), c.root, c.mode) : n
        ]);
      } else if (o.motion === 'swell') parts = range(0, sp.len, 8).map(s => [s, 8, n]);
      parts.forEach(([s, l, p], j) => out.push(note(sp.s + s, l, p, o.motion === 'swell' ? 60 + j * 14 : 82 - k * 3)));
    });
    if (o.motion === 'shimmer') out.push(note(sp.s + sp.len / 2, sp.len / 2, Math.max(...v) + 12, 64));
  });
  if (o.motion === 'pedal') out.push(note(0, c.bars * 16, lo - 12 + ((((c.root - lo) % 12) + 12) % 12), 76));
  return o.tie ? tie(out) : out;
}
/* a note that carries on into the next with the same pitch becomes one long note */
function tie(ns) {
  const open = new Map(),
    out = [];
  for (const x of ns.slice().sort((a, b) => a.s - b.s)) {
    const p = open.get(x.n);
    if (p && Math.abs(p.s + p.l - x.s) < 0.01) {
      p.l += x.l;
      continue;
    }
    const y = { ...x };
    out.push(y);
    open.set(x.n, y);
  }
  return out;
}

const ARP_STEPS = {
  8: range(0, 16, 2),
  16: range(0, 16),
  gallop: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15],
  tres: [0, 3, 6, 8, 11, 14]
};
/* the order the chord's notes go in, as a list of indexes, for n notes */
function order(mode, n, r) {
  const up = range(0, n);
  if (mode === 'down') return up.slice().reverse();
  if (mode === 'updown') return up.concat(up.slice(1, -1).reverse());
  if (mode === 'converge') return up.map((_, i) => (i % 2 ? n - 1 - (i >> 1) : i >> 1));
  if (mode === 'random') return up.map(() => Math.floor(r() * n));
  if (mode === 'alberti') return [0, Math.min(2, n - 1), Math.min(1, n - 1), Math.min(2, n - 1)];
  if (mode === 'pedal') return up.slice(1).flatMap(i => [0, i]);
  if (mode === 'thumb') return [0, Math.min(2, n - 1), Math.min(3, n - 1), Math.min(1, n - 1)];
  return up;
}

/** The arp. */
export function genArp(o, c, r) {
  const [lo] = REG[o.reg] || REG.mid,
    steps = ARP_STEPS[o.rate] || ARP_STEPS[16],
    acc = euclid(o.acc, 16),
    keep = o.gaps ? euclid(Math.round(16 * (1 - (o.gaps / 100) * 0.5)), 16, 1) : null,
    out = [];
  chordSpans(c).forEach(sp => {
    const pool = tonesOf(c, sp.sym, lo, +o.octs || 1, o.notes),
      ord = order(o.mode, pool.length, r);
    let k = 0;
    for (let s = 0; s < sp.len; s++) {
      if (!steps.includes(s % 16) || (keep && !keep[s % 16])) continue;
      const nx = steps.find(x => x > s % 16),
        gap = (nx ?? 16 + steps[0]) - (s % 16),
        n = pool[ord[k++ % ord.length]];
      out.push(
        note(
          sp.s + s,
          Math.min(gap, 0.5 + gap * (o.gate / 100) * 1.2),
          n,
          human(r, acc[s % 16] ? 112 : 80, o.human / 100)
        )
      );
    }
  });
  return out;
}
