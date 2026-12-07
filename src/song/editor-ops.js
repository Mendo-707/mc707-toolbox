// Deeper edits for the pattern editor's right-click menus: on the selected notes (velocity ramps across
// them, legato, staccato, quantize, nudge), on a row (rolls sprinkled or taken out, ghost notes, the row
// moved or copied to another), on the whole pattern (swing baked in, humanized timing) and on a bar
// (the Edit bars buttons: copy to every bar, duplicate to the next, clear, copy and paste).
//
// Each takes the pattern and changes it in place (the callers wrap them in edOp, one undo step).
// Reads: nothing (the pattern it is given).
import { setRoll, stepHits, stepOfNote } from './step-rolls.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r3 = v => Math.round(v * 1000) / 1000;
/* a drum pattern's roll and flam notes: timing edits leave them where they are */
const rollNotes = p =>
  new Set(p.type === 'drum' ? stepHits(p).flatMap(h => (h.roll === 1 || h.roll === 0 ? [] : h.ns)) : []);

/* ---------- selected notes ---------- */
/** Velocities rising (or falling) across the notes, in time order: a build into a drop, a roll that swells. */
export function rampSel(ns, up, lo = 45, hi = 122) {
  const by = [...ns].sort((a, b) => a.s - b.s);
  const a = by[0]?.s ?? 0,
    span = (by.length && by[by.length - 1].s - a) || 1;
  by.forEach(n => {
    const f = (n.s - a) / span;
    n.v = Math.round(up ? lo + (hi - lo) * f : hi - (hi - lo) * f);
  });
}
/** Each note held until the next one starts (on any pitch), for a smooth line. */
export function legato(p, ns) {
  const end = p.bars * 16,
    starts = [...new Set(p.notes.map(n => n.s))].sort((a, b) => a - b);
  ns.forEach(n => {
    const nx = starts.find(s => s > n.s + 0.001);
    n.l = r3(Math.max(0.25, (nx ?? end) - n.s));
  });
}
/** Each note cut to half its length (at least a 1/64). */
export const staccato = ns => ns.forEach(n => (n.l = r3(Math.max(0.25, n.l / 2))));
/** The notes on the 1/16 grid (the rest of the pattern untouched). */
export function quantizeSel(p, ns) {
  const keep = rollNotes(p);
  ns.forEach(n => {
    if (keep.has(n)) return;
    n.s = clamp(Math.round(n.s), 0, p.bars * 16 - 1);
  });
}
/** The notes moved by d 16ths (d can be a fraction: a push or a lay-back), kept inside the pattern. */
export function nudgeSel(p, ns, d) {
  const end = p.bars * 16;
  ns.forEach(n => (n.s = r3(clamp(n.s + d, 0, end - Math.min(n.l, 0.25)))));
}

/* ---------- a row ---------- */
/**
 * Rolls sprinkled along a drum row, as trap hats have them: some single hits become ×2, ×3 or ×4 rolls,
 * more often on the last 16th of a beat (where a roll leads into the next).
 */
export function sprinkleRolls(p, id, amount = 0.3, rnd = Math.random) {
  for (const h of stepHits(p).filter(x => x.id === id && x.roll === 1)) {
    const late = h.st % 4 === 3 ? 1.8 : h.st % 2 ? 1.1 : 0.6;
    if (rnd() > amount * late) continue;
    const x = rnd();
    setRoll(p, id, h.st, x < 0.45 ? 2 : x < 0.8 ? 3 : 4);
  }
}
/** Every hit of a row given a roll (k: 2-4 or 'flam'), or back to one hit (k = 1). */
export function rollRow(p, id, k) {
  for (const h of stepHits(p).filter(x => x.id === id)) if (h.roll !== k) setRoll(p, id, h.st, k);
}
/** Soft ghost notes on some empty 16ths next to a row's hits (a snare's or a hat's in-between feel). */
export function ghostNotes(p, id, amount = 0.35, rnd = Math.random) {
  const N = p.bars * 16,
    hits = new Set(
      stepHits(p)
        .filter(x => x.id === id)
        .map(x => x.st)
    );
  const add = [];
  for (const st of hits)
    for (const d of [-1, 1]) {
      const s = st + d;
      if (s < 0 || s >= N || hits.has(s) || add.includes(s)) continue;
      if (rnd() < amount) add.push(s);
    }
  add.forEach(s => p.notes.push({ s, l: 1, n: id, v: 34 + Math.round(rnd() * 12) }));
}
/** A row's notes moved (or copied) to another row: a clap part onto the snare, hats onto a ride. */
export function rowTo(p, from, to, copy) {
  const ns = p.notes.filter(n => n.n === from);
  if (!copy) p.notes = p.notes.filter(n => n.n !== from);
  p.notes = p.notes.filter(n => n.n !== to);
  p.notes.push(...ns.map(n => ({ ...n, n: to })));
}

/* ---------- the whole pattern ---------- */
/**
 * Swing baked into the notes: every off-beat 16th (steps 2 and 4 of each beat) later by amt of a 16th,
 * so it swings on the MC-707 too (as a note's start offset). Rolls and flams stay where they are.
 */
export function swingNotes(p, amt) {
  const keep = rollNotes(p);
  p.notes.forEach(n => {
    if (keep.has(n)) return;
    const st = Math.round(n.s);
    if (Math.abs(n.s - st) < 0.02 && st % 2 === 1) n.s = r3(st + amt);
  });
}
/** The timing loosened a little (each note up to amt of a 16th early or late), not the rolls and flams. */
export function humanizeTime(p, amt = 0.04, rnd = Math.random) {
  const keep = rollNotes(p),
    end = p.bars * 16;
  p.notes.forEach(n => {
    if (keep.has(n)) return;
    n.s = r3(clamp(n.s + (rnd() * 2 - 1) * amt, 0, end - 0.05));
  });
}
/** The whole pattern on the 1/16 grid (drum rolls and flams stay as they are). */
export function quantizeAll(p) {
  const keep = rollNotes(p);
  p.notes.forEach(n => {
    if (keep.has(n)) return;
    n.s = clamp(Math.round(n.s), 0, p.bars * 16 - 1);
    n.l = Math.max(1, Math.round(n.l));
  });
}
/** Back to front. A drum hit moves as a whole, so a roll stays a roll and a flam's grace stays before its hit. */
export function reverseNotes(p) {
  const N = p.bars * 16;
  if (p.type !== 'drum') {
    p.notes.forEach(n => (n.s = Math.max(0, N - n.s - n.l)));
    return;
  }
  const hits = stepHits(p);
  p.notes = [];
  for (const h of hits) {
    const st = N - 1 - h.st;
    if (st < 0 || st >= N) continue;
    if (!setRoll(p, h.id, st, h.roll || 1, h.v)) setRoll(p, h.id, st, 1, h.v);
  }
}
/** Every hit or roll in the pattern back to a single hit. */
export function unrollAll(p) {
  for (const h of stepHits(p)) if (h.roll !== 1) setRoll(p, h.id, h.st, 1);
}

/* ---------- a bar ---------- */
let BAR = null;
/* the bar a note belongs to: its step's (a flam's grace note, a hair before beat 1, goes with its hit; a
   note pushed a little early by Humanize goes with its step) */
const barOfs = p => {
  const rows = new Map();
  for (const n of p.notes) (rows.get(n.n) || rows.set(n.n, []).get(n.n)).push(n);
  const m = new Map();
  for (const n of p.notes) m.set(n, Math.floor(stepOfNote(n, rows.get(n.n)) / 16));
  return m;
};
let BARS = null;
const inBar = (n, i) => (BARS ? BARS.get(n) : Math.floor(n.s / 16)) === i;
/* (run fn with each note's bar worked out once, from the pattern as it was) */
const withBars = (p, fn) => {
  BARS = barOfs(p);
  try {
    return fn();
  } finally {
    BARS = null;
  }
};
/** Bar i's notes into every other bar. */
export const barToAll = (p, i) => withBars(p, () => barToAll1(p, i));
function barToAll1(p, i) {
  const src = p.notes.filter(n => inBar(n, i));
  p.notes = p.notes.filter(n => inBar(n, i));
  for (let b = 0; b < p.bars; b++)
    if (b !== i)
      p.notes.push(
        ...fits(
          p,
          src.map(n => ({ ...n, s: r3(n.s + (b - i) * 16) }))
        )
      );
}
/* (a grace note moved before the first bar has nowhere to go) */
const fits = (p, ns) => ns.filter(n => n.s >= 0 && n.s < p.bars * 16);
/** Bar i copied over bar i + 1. */
export const barToNext = (p, i) => (i + 1 >= p.bars ? false : withBars(p, () => barToNext1(p, i)));
function barToNext1(p, i) {
  const src = p.notes.filter(n => inBar(n, i));
  p.notes = p.notes.filter(n => !inBar(n, i + 1));
  p.notes.push(
    ...fits(
      p,
      src.map(n => ({ ...n, s: r3(n.s + 16) }))
    )
  );
  return true;
}
export const barClear = (p, i) => withBars(p, () => (p.notes = p.notes.filter(n => !inBar(n, i))));
export const barCopy = (p, i) => withBars(p, () => barCopy1(p, i));
function barCopy1(p, i) {
  BAR = { type: p.type, notes: p.notes.filter(n => inBar(n, i)).map(n => ({ ...n, s: n.s - i * 16 })) };
}
export const barCanPaste = p => !!BAR && BAR.type === p.type;
export const barPaste = (p, i) => (barCanPaste(p) ? withBars(p, () => barPaste1(p, i)) : false);
function barPaste1(p, i) {
  p.notes = p.notes.filter(n => !inBar(n, i));
  p.notes.push(
    ...fits(
      p,
      BAR.notes.map(n => ({ ...n, s: r3(n.s + i * 16) }))
    )
  );
}
/** Is there any roll or flam in the pattern? (for menus) */
export const hasRolls = p => p.type === 'drum' && stepHits(p).some(h => h.roll !== 1);
