// Pattern Builder's engine: makes a pattern of any kind from its settings and the shared harmony, changes
// one with the creative tools (mutate, invert, reverse, double or half time, shift, thin, fill in, octave,
// diatonic transpose), and fills out the band: from a finished tone part, the other tone parts written to
// go with it (on the chords the part implies when you edited it, with the busy and the quiet parts
// balanced against it, the lead and arp kept apart, and the lead checked against the chords).
//
// ctx: {root, mode, prog: numerals, per: steps per chord, bars, style}. Pure functions.
import { mulberry } from '../core/random.js';
import { genHats, genKit, genPerc } from './pb-drums.js';
import { genArp, genBass, genChords, genPad } from './pb-tones.js';
import { genLead } from './pb-lead.js';
import { inferProg, inMode, keyNotes, snapKey } from './pb-theory.js';
import { TONE_TYPES, defaultsOf } from './pb-params.js';
import { pbStyle } from './pb-styles.js';

const GEN = {
  kit: genKit,
  hats: genHats,
  perc: genPerc,
  bass: genBass,
  chords: genChords,
  pad: genPad,
  lead: genLead,
  pluck: genArp
};
const DRUM = { kit: 1, hats: 1, perc: 1, full1: 1, full2: 1, full3: 1 };
const sorted = ns => ns.sort((a, b) => a.s - b.s || a.n - b.n);
/** A kind's settings: the defaults, then the style's, then yours. */
export const settingsFor = (type, style, mine) => ({
  ...defaultsOf(type),
  ...((pbStyle(style)[7] || {})[type] || {}),
  ...(mine || {})
});
/** The kick steps of a Main Drums pattern (for a bass locked to the kick). */
export const kickSteps = notes =>
  [...new Set((notes || []).filter(n => n.n === 0 && n.v > 60).map(n => n.s))].sort((a, b) => a - b);

/** Make a pattern's notes. kick: kick steps from Main Drums, or null. */
export function pbGenerate(type, o, ctx, seed, kick) {
  const r = mulberry((seed >>> 0) + type.length * 7919);
  if (DRUM[type]) return sorted(GEN[type](o, ctx.bars, r));
  const c = { root: ctx.root, mode: ctx.mode, prog: ctx.prog, per: ctx.per, bars: ctx.bars, kick };
  const res = GEN[type](o, c, r),
    out = sorted(Array.from(res));
  if (res.score != null) out.score = res.score;
  return out;
}

/**
 * A full kit on one drum track (kick, snare, hats and percussion together), for the one-kit and three-kit
 * drum setups. variant 1 is the main groove, 2 a busier take of it, 3 a sparser one (Live moves the beat
 * between the three kits). sets: the Main Drums, Hi-Hats and Percussion settings.
 */
export function pbFullKit(variant, sets, ctx, seed) {
  const kit = { ...sets.kit },
    hats = { ...sets.hats },
    perc = { ...sets.perc };
  if (variant === 2) {
    kit.vary = Math.min(100, kit.vary + 25);
    kit.ghost = Math.min(100, kit.ghost + 20);
    kit.kick = Math.min(100, kit.kick + 15);
    hats.rolls = Math.min(100, hats.rolls + 20);
    hats.gaps = Math.max(0, hats.gaps - 10);
    perc.k1 = Math.min(16, perc.k1 + 1);
  } else if (variant === 3) {
    kit.kick = Math.max(0, kit.kick - 25);
    kit.ghost = Math.max(0, kit.ghost - 20);
    kit.fill = '0';
    if (hats.rate === '16' || hats.rate === 'gallop') hats.rate = '8';
    hats.rolls = 0;
    perc.v3 = '0';
    perc.k2 = Math.max(0, perc.k2 - 1);
  }
  const all = [
    ...pbGenerate('kit', kit, ctx, seed),
    ...pbGenerate('hats', hats, ctx, seed + 1),
    ...pbGenerate('perc', perc, ctx, seed + 2)
  ];
  /* the same lane on the same step from two layers: the louder one */
  const by = new Map();
  for (const n of all) {
    const k = n.n + ':' + n.s,
      o = by.get(k);
    if (!o || n.v > o.v) by.set(k, n);
  }
  return sorted([...by.values()]);
}

/* ---------- creative tools ---------- */
/** The tools: [id, name, what it does, for drums, for tones]. */
export const PB_TOOLS = [
  ['mutate', 'Mutate', 'Change a few notes, keeping the feel', 1, 1],
  ['pitches', 'New pitches', 'New notes on the same rhythm', 0, 1],
  ['rhythm', 'New rhythm', 'The same notes on a new rhythm', 0, 1],
  ['reverse', 'Reverse', 'Play it backwards (retrograde)', 1, 1],
  ['invert', 'Invert', 'Turn the melody upside down, in the key', 0, 1],
  ['double', 'Double time', 'Twice as fast, played twice', 1, 1],
  ['half', 'Half time', 'Half as fast (the first half stretched)', 1, 1],
  ['shift', 'Nudge →', 'Move everything a 16th later', 1, 1],
  ['thin', 'Thin out', 'Take out the weakest notes', 1, 1],
  ['fillin', 'Fill in', 'Add notes in the gaps', 1, 1],
  ['up', 'Step up', 'Up one step of the scale', 0, 1],
  ['down', 'Step down', 'Down one step of the scale', 0, 1],
  ['octUp', 'Octave up', 'Up an octave', 0, 1],
  ['octDown', 'Octave down', 'Down an octave', 0, 1]
];
/* a note moved n steps along the scale */
function degStep(n, k, ctx) {
  const sc = keyNotes(ctx.root, ctx.mode, 0, 127),
    i = sc.indexOf(snapKey(n, ctx.root, ctx.mode));
  return sc[Math.max(0, Math.min(sc.length - 1, i + k))] ?? n;
}
/* notes grouped by when they start (a chord is one group) */
const groups = ns => {
  const m = new Map();
  for (const n of ns) (m.get(n.s) || m.set(n.s, []).get(n.s)).push(n);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([s, g]) => ({ s, g }));
};
/**
 * New pitches on the same rhythm, or the same pitches on a new rhythm (as Riffer re-rolls one side of a
 * pattern and keeps the other): `fresh` is a new take of the part. Locked notes stay as they are.
 */
export function pbReroll(which, notes, fresh) {
  const lk = notes.filter(n => n.lk),
    free = notes.filter(n => !n.lk),
    a = groups(free),
    b = groups(fresh);
  if (!a.length || !b.length) return notes;
  let out;
  if (which === 'pitches')
    out = a.flatMap(({ s, g }) => {
      const near = b.reduce((x, y) => (Math.abs(y.s - s) < Math.abs(x.s - s) ? y : x), b[0]).g;
      return g.map((n, i) => ({ ...n, n: near[i % near.length].n }));
    });
  else
    out = b.flatMap(({ s, g }, i) => {
      const src = a[i % a.length].g;
      return src.map((n, k) => ({ ...n, s, l: g[k % g.length].l }));
    });
  return sorted(out.filter(n => !lk.some(k => k.s < n.s + n.l && n.s < k.s + k.l)).concat(lk));
}
/** A tool used on a pattern's notes: new notes. */
export function pbTool(id, notes, type, ctx, seed) {
  const r = mulberry(seed >>> 0),
    len = ctx.bars * 16,
    drum = !!DRUM[type],
    ns = notes.map(n => ({ ...n }));
  const lo = Math.min(...ns.map(n => n.n)),
    hi = Math.max(...ns.map(n => n.n));
  switch (id) {
    case 'mutate':
      return sorted(
        drum
          ? mutateDrums(ns, r, len)
          : ns.map(n => (n.s % 4 && r() < 0.3 ? { ...n, n: degStep(n.n, r() < 0.5 ? 1 : -1, ctx) } : n))
      );
    case 'reverse':
      return sorted(ns.map(n => ({ ...n, s: Math.max(0, len - n.s - (drum ? 1 : n.l)) })));
    case 'invert':
      return sorted(ns.map(n => ({ ...n, n: snapKey(lo + hi - n.n, ctx.root, ctx.mode) })));
    case 'double': {
      const h = ns.map(n => ({ ...n, s: n.s / 2, l: Math.max(0.5, n.l / 2) })).filter(n => Number.isInteger(n.s * 2));
      return sorted(h.concat(h.map(n => ({ ...n, s: n.s + len / 2 }))));
    }
    case 'half':
      return sorted(
        ns.filter(n => n.s < len / 2).map(n => ({ ...n, s: n.s * 2, l: drum ? n.l : Math.min(n.l * 2, len - n.s * 2) }))
      );
    case 'shift':
      return sorted(ns.map(n => ({ ...n, s: (n.s + 1) % len })));
    case 'thin': {
      const weak = n => (n.s % 4 === 0 ? 2 : n.s % 2 === 0 ? 1 : 0) + n.v / 127;
      const cut = ns
        .slice()
        .sort((a, b) => weak(a) - weak(b))
        .slice(0, Math.floor(ns.length * 0.25));
      return ns.filter(n => !cut.includes(n));
    }
    case 'fillin':
      return sorted(drum ? fillDrums(ns, r, len) : fillTones(ns, r, len, ctx));
    case 'up':
    case 'down':
      return ns.map(n => ({ ...n, n: degStep(n.n, id === 'up' ? 1 : -1, ctx) }));
    case 'octUp':
    case 'octDown':
      return ns.map(n => ({ ...n, n: Math.max(0, Math.min(127, n.n + (id === 'octUp' ? 12 : -12))) }));
  }
  return ns;
}
function mutateDrums(ns, r, len) {
  const out = ns.filter(n => n.s % 4 === 0 || r() > 0.15);
  const lanes = [...new Set(ns.map(n => n.n))];
  /* (an empty pattern: no lanes to add hits on) */
  if (!lanes.length) return out;
  for (let i = 0; i < Math.max(1, ns.length * 0.08); i++) {
    const n = lanes[Math.floor(r() * lanes.length)],
      s = Math.floor(r() * len);
    if (!out.some(x => x.s === s && x.n === n)) out.push({ s, l: 1, n, v: 70 + Math.floor(r() * 40) });
  }
  return out;
}
function fillDrums(ns, r, len) {
  const out = ns.slice(),
    lanes = [...new Set(ns.map(n => n.n))];
  for (const n of lanes)
    for (let s = 1; s < len; s += 2)
      if (!out.some(x => x.n === n && Math.abs(x.s - s) < 1) && r() < 0.12)
        out.push({ s, l: 1, n, v: 40 + Math.floor(r() * 30) });
  return out;
}
function fillTones(ns, r, len, ctx) {
  const out = ns.slice().sort((a, b) => a.s - b.s),
    add = [];
  out.forEach((x, i) => {
    const nx = out[i + 1];
    const gap = (nx ? nx.s : len) - x.s;
    if (gap >= 4 && r() < 0.6) {
      const tgt = nx ? nx.n : x.n,
        s = x.s + Math.floor(gap / 2);
      x.l = Math.min(x.l, s - x.s);
      add.push({
        s,
        l: Math.max(0.5, Math.min(2, gap / 2)),
        n: degStep(tgt, tgt > x.n ? -1 : 1, ctx),
        v: Math.max(40, x.v - 12)
      });
    }
  });
  return out.concat(add);
}

/* ---------- fill out the band ---------- */
/** How busy a part is: notes a bar, chords counted once. */
const busy = (ns, bars) => new Set(ns.map(n => n.s)).size / Math.max(1, bars);
/**
 * The other tone parts for a finished one. src: {type, notes, edited}; mine: your settings by kind;
 * returns {prog: the chords used, parts: {type: notes}}.
 */
export function fillBand(src, ctx, mine, seed, kick) {
  let prog = ctx.prog;
  /* an edited bass, chords or pad says the chords itself */
  if (src.edited && /bass|chords|pad/.test(src.type) && src.notes.length)
    prog = inferProg(src.notes, ctx.bars, ctx.root, ctx.mode, ctx.per);
  const c2 = { ...ctx, prog },
    b = busy(src.notes, ctx.bars),
    parts = {};
  const leadReg = src.type === 'lead' ? (mine.lead && mine.lead.reg) || 'mid' : null;
  for (const t of TONE_TYPES) {
    if (t === src.type) continue;
    const o = settingsFor(t, ctx.style, mine[t]);
    /* balance: a busy part gets quiet company, a sparse one livelier company */
    if (b >= 7) {
      if (t === 'chords') ((o.rhythm = o.rhythm === 'gate' ? 'hold' : o.rhythm), (o.dens = Math.min(o.dens, 35)));
      if (t === 'pluck') ((o.rate = '8'), (o.gaps = Math.max(o.gaps, 40)));
      if (t === 'lead') ((o.rhythm = 'sparse'), (o.rest = Math.max(o.rest, 50)));
    } else if (b <= 3) {
      if (t === 'pluck') o.rate = '16';
      if (t === 'chords') o.dens = Math.max(o.dens, 55);
    }
    /* the lead and the arp kept apart */
    if (t === 'pluck' && (leadReg || (mine.lead && mine.lead.reg)) === (o.reg || 'mid'))
      o.reg = (leadReg || 'mid') === 'high' ? 'mid' : 'high';
    if (t === 'lead' && src.type === 'pluck') o.reg = (mine.pluck && mine.pluck.reg) === 'high' ? 'mid' : 'high';
    parts[t] = pbGenerate(t, o, c2, (seed + t.length * 104729) >>> 0, kick);
  }
  return { prog, parts };
}
/** Is every note of these tone notes in the key? (for the tests) */
export const allInKey = (ns, ctx) => ns.every(n => inMode(n.n - ctx.root, ctx.mode));
