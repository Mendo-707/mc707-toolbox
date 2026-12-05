// Pattern Builder lead: a melody grown from a motif. The motif is a rhythm cell and a line of scale steps
// (steps or leaps, landing on the chord on strong beats, with 9ths, 11ths and 13ths as tension on the weak
// ones); a form turns it into a phrase (hook, call and response, AABA, sequence, through-composed) and the
// development tools change it as it comes back: sequence (up a step), inversion, retrograde, augmentation
// and ornaments. A contour shapes the whole phrase.
//
// Several takes are made and scored by the app's own melody rules (library/melody-fit.js melodyQuality:
// repetition with change, no long scale runs, not every bar the same rhythm, the last note held) and by how
// it sits on the chords (a strong-beat note a half-step against a chord tone counts heavily against it);
// the best is kept.
//
// Pure functions of their settings and a seeded random.
import { chordAt, chordPcs, keyNotes } from './pb-theory.js';
import { human } from './pb-rhythm.js';
import { melodyQuality } from './melody-fit.js';

const REG = { low: [55, 72], mid: [62, 79], high: [69, 86] };
const RHY = {
  sparse: [
    [0, 6, 12],
    [0, 8, 10],
    [2, 8, 14],
    [0, 3, 8],
    [0, 10]
  ],
  sync: [
    [0, 3, 6, 10, 12],
    [0, 3, 6, 8, 11],
    [2, 5, 8, 10, 14],
    [0, 3, 7, 10],
    [0, 2, 6, 11]
  ],
  flow: [
    [0, 2, 4, 6, 8, 10, 12],
    [0, 2, 4, 6, 10, 12, 14],
    [0, 2, 6, 8, 10, 14],
    [0, 4, 6, 8, 12, 14]
  ],
  run: [
    [0, 1, 2, 3, 4, 6, 8, 10, 11, 12],
    [0, 2, 3, 4, 5, 6, 8, 10, 12, 13, 14],
    [0, 1, 2, 4, 6, 7, 8, 12]
  ],
  tres: [
    [0, 3, 6, 8, 11, 14],
    [0, 3, 6, 10, 12],
    [0, 3, 6, 12]
  ]
};
const CONTOUR = {
  arch: [0, 2, 3, 1],
  rise: [0, 1, 2, 3],
  fall: [3, 2, 1, 0],
  wave: [0, 2, 0, 2],
  valley: [2, 0, 0, 2]
};
const pick = (r, a) => a[Math.floor(r() * a.length)];

/* a motif: a rhythm over one bar and scale-step offsets from its first note */
function motif(o, r, given) {
  let rh = given || pick(r, RHY[o.rhythm] || RHY.sync).slice();
  if (!given) rh = rh.filter((s, i) => i === 0 || r() > (o.rest / 100) * 0.35);
  const leap = (o.leap / 100) * 0.6,
    deg = [0];
  for (let i = 1; i < rh.length; i++) {
    const big = r() < leap,
      st = big ? pick(r, [2, 3, 4, -2, -3, -4]) : pick(r, [1, 1, 2, -1, -1, -2, 0]);
    deg.push(deg[i - 1] + st);
  }
  return { rh, deg };
}
const inverted = m => ({ rh: m.rh, deg: m.deg.map(d => -d) });
const retro = m => ({
  rh: m.rh,
  deg: m.deg
    .slice()
    .reverse()
    .map(d => d - m.deg[m.deg.length - 1])
});
const shifted = (m, k) => ({ rh: m.rh, deg: m.deg.map(d => d + k) });
/* the motif's ending changed: its last notes go somewhere new */
const varied = (m, r) => ({
  rh: m.rh,
  deg: m.deg.map((d, i) => (i >= m.deg.length - 2 ? d + pick(r, [-2, -1, 1, 2]) : d))
});
/* the phrase's units (one bar each) by form */
function phrase(o, n, r) {
  const A = motif(o, r),
    B = o.dvInv ? inverted(A) : o.dvRet ? retro(A) : motif(o, r, A.rh);
  const A2 = o.dvSeq ? shifted(A, pick(r, [1, 2, -1])) : A;
  const forms = {
    hook: [A, A2, A, varied(A, r)],
    call: [A, B, A2, varied(B, r)],
    aaba: [A, A2, B, A],
    seq: [A, shifted(A, 1), shifted(A, 2), varied(A, r)],
    free: [A, motif(o, r), motif(o, r), motif(o, r)]
  };
  const f = forms[o.form] || forms.call;
  return Array.from({ length: n }, (_, i) => f[n >= 4 ? Math.floor((i * 4) / n) % 4 : i % 4]);
}

/** One take of the lead. */
function take(o, c, r) {
  const [lo0, hi0] = REG[o.reg] || REG.mid,
    span = 7 + Math.round((o.range / 100) * 17),
    mid = (lo0 + hi0) / 2,
    lo = Math.round(mid - span / 2),
    hi = Math.round(mid + span / 2),
    scale = keyNotes(c.root, c.mode, lo - 12, hi + 12),
    units = phrase(o, c.bars, r),
    cont = CONTOUR[o.contour] || CONTOUR.arch,
    cScale = span > 12 ? 1 : 0.6;
  /* start on a chord tone of the first chord, near the middle */
  const pcs0 = chordPcs(c.prog[0], c.mode).map(p => (c.root + p) % 12);
  let base = scale.reduce((b, n) => (pcs0.includes(n % 12) && Math.abs(n - mid) < Math.abs(b - mid) ? n : b), scale[0]);
  const bi = scale.indexOf(base);
  const out = [];
  units.forEach((u, b) => {
    const lift = Math.round(cont[Math.floor((b * 4) / Math.max(1, c.bars)) % 4] * cScale);
    const aug = o.dvAug && b === c.bars - 1 && c.bars > 1;
    u.rh.forEach((s0, i) => {
      if (aug && i % 2) return;
      const s = b * 16 + s0;
      let idx = bi + u.deg[i] + lift;
      let n = scale[Math.max(0, Math.min(scale.length - 1, idx))];
      while (n > hi) n -= 12;
      while (n < lo) n += 12;
      /* a range under an octave can leave no octave of the note inside it: the nearest scale note in it */
      if (n > hi) {
        const inside = scale.filter(x => x >= lo && x <= hi);
        if (inside.length) n = inside.reduce((a, x) => (Math.abs(x - n) < Math.abs(a - n) ? x : a), inside[0]);
      }
      out.push({ s, l: 1, n, v: 90 });
    });
  });
  fitHarmony(out, o, c, scale, r);
  /* lengths: up to the next note, by the gate; the last note held */
  out.forEach((x, i) => {
    const gap = (out[i + 1] ? out[i + 1].s : c.bars * 16) - x.s;
    x.l = Math.max(0.5, Math.round(gap * (0.35 + (o.gate / 100) * 0.65) * 2) / 2);
    x.v = human(r, x.s % 4 === 0 ? 106 : x.s % 2 === 0 ? 94 : 86, 0.2);
  });
  if (out.length) {
    const last = out[out.length - 1];
    last.l = Math.max(last.l, c.bars * 16 - last.s);
  }
  if (o.dvOrn) ornament(out, scale, r);
  fixRubs(out, c);
  return out;
}
/* last pass: a strong-beat or long note a half-step against the chord moves to the nearest chord tone */
function fixRubs(out, c) {
  for (const x of out) {
    if (x.s % 4 !== 0 && x.l < 4) continue;
    const pcs = chordPcs(chordAt(c.prog, c.per, Math.floor(x.s)), c.mode).map(p => (c.root + p) % 12);
    if (
      pcs.includes(x.n % 12) ||
      !pcs.some(p => (((x.n - p) % 12) + 12) % 12 === 1 || (((p - x.n) % 12) + 12) % 12 === 1)
    )
      continue;
    for (let d = 1; d < 6; d++) {
      const to = [x.n - d, x.n + d].find(n => pcs.includes(n % 12));
      if (to != null) {
        x.n = to;
        break;
      }
    }
  }
}
/* strong beats and long notes onto the chord; never a half-step against it; tension on the weak beats */
function fitHarmony(out, o, c, scale, r) {
  out.forEach(x => {
    const pcs = chordPcs(chordAt(c.prog, c.per, Math.floor(x.s)), c.mode).map(p => (c.root + p) % 12),
      strong = x.s % 8 === 0 || (x.s % 4 === 0 && r() < o.ct / 100);
    const isCt = pcs.includes(x.n % 12),
      rub = pcs.some(p => Math.abs((((x.n - p) % 12) + 12) % 12) === 1 || (((p - x.n) % 12) + 12) % 12 === 1);
    if ((strong && !isCt && r() < 0.35 + o.ct / 140) || (x.s % 4 === 0 && rub && !isCt)) {
      let best = x.n;
      for (let d = 1; d < 6 && best === x.n; d++)
        for (const s of [-d, d]) if (pcs.includes((x.n + s + 120) % 12)) ((best = x.n + s), (d = 99));
      x.n = best;
    } else if (!strong && isCt && r() < (o.tension / 100) * 0.45) {
      /* a 9th, 11th or 13th of the chord: the scale tone above a chord tone */
      const up = scale.find(n => n > x.n && !pcs.includes(n % 12));
      if (up && up - x.n <= 2) x.n = up;
    }
  });
}
/* grace notes before some longer notes: the scale tone above, a 32nd early */
function ornament(out, scale, r) {
  const add = [];
  out.forEach(x => {
    if (x.l >= 2 && x.s >= 0.5 && r() < 0.35) {
      const up = scale.find(n => n > x.n);
      if (up) add.push({ s: x.s - 0.5, l: 0.5, n: up, v: Math.max(40, x.v - 24) });
    }
  });
  out.push(...add.filter(a => !out.some(x => Math.abs(x.s - a.s) < 0.01)));
  out.sort((a, b) => a.s - b.s);
}
/** How many strong-beat notes rub a half-step against the chord. */
export function clashes(notes, c) {
  let n = 0;
  for (const x of notes) {
    if (x.s % 4 !== 0 && x.l < 4) continue;
    const pcs = chordPcs(chordAt(c.prog, c.per, Math.floor(x.s)), c.mode).map(p => (c.root + p) % 12);
    if (
      !pcs.includes(x.n % 12) &&
      pcs.some(p => (((x.n - p) % 12) + 12) % 12 === 1 || (((p - x.n) % 12) + 12) % 12 === 1)
    )
      n++;
  }
  return n;
}
/** The lead: the best of several takes by the melody rules and the harmony. Also returns its score. */
export function genLead(o, c, r, tries = 8) {
  let best = null,
    bs = -1e9;
  for (let i = 0; i < tries; i++) {
    const notes = take(o, c, r),
      q = melodyQuality({ notes, bars: c.bars }, 'lead'),
      sc = q - clashes(notes, c) * 20;
    if (sc > bs) ((bs = sc), (best = notes));
    if (q >= 85 && sc === q) break;
  }
  return Object.assign(best || [], { score: Math.round(bs) });
}
