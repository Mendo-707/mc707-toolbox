// Rolls and flams on a step, as the MC-707's sub steps: a drum hit played 2, 3 or 4 times evenly across
// its step (1/2, 1/3, 1/4), or a FLAM (a quiet grace note just before it). They stay plain notes in the
// song (so playback, export and Live need nothing new); the Steps view shows a step's notes as one hit
// with ticks for a roll or a dot for a flam, and the MC-707 clip writer turns them back into sub steps.
//
// Reads: nothing (works on the pattern it is given).

/* a flam's grace note: a tenth of a step before the hit, at 60% (what the MC-707 clip reader makes) */
const GRACE = 0.1;
const near = (a, b) => Math.abs(a - b) < 0.04;
/** Roll kinds, for menus and the brush: [value, label]. */
export const ROLLS = [
  [1, 'Off (one hit)'],
  [2, 'Roll ×2'],
  [3, 'Roll ×3 (triplet)'],
  [4, 'Roll ×4'],
  ['flam', 'Flam']
];

/** Is note x a flam's grace note (just before another hit of its pitch)? */
const isGrace = (x, row) =>
  x.l <= GRACE * 1.6 &&
  row.some(y => y !== x && y.s > x.s && y.s - x.s <= GRACE * 2 + 0.001 && near(y.s, Math.round(y.s)));
/** The step a note belongs to (a grace note goes with the hit after it; a hit a hair early, from humanized timing, with its step). */
export function stepOfNote(x, row) {
  if (isGrace(x, row)) return Math.round(x.s + GRACE * 2);
  return Math.floor(x.s + 0.05);
}
/** A step's notes on one row (pitch): every hit of a roll, and a flam's grace note. */
export function stepNotes(p, id, st) {
  const row = p.notes.filter(n => n.n === id);
  return row.filter(n => stepOfNote(n, row) === st);
}
/** What a step's notes are: {roll: 1-4 | 'flam' | 0 (nothing), v: the loudest hit}. */
export function rollOf(ns) {
  if (!ns.length) return { roll: 0, v: 0 };
  const v = Math.max(...ns.map(n => n.v));
  if (ns.length === 2) {
    const [a, b] = [...ns].sort((x, y) => x.s - y.s);
    if (b.s - a.s <= GRACE * 2 + 0.001 && near(b.s, Math.round(b.s))) return { roll: 'flam', v };
  }
  const st = Math.floor(Math.min(...ns.map(n => n.s)) + 0.05),
    k = ns.length,
    offs = ns.map(n => n.s - st).sort((a, b) => a - b);
  if (k >= 2 && k <= 4 && offs.every((o, i) => near(o, i / k))) return { roll: k, v };
  return { roll: 1, v };
}
/**
 * Set a step's roll on a row (adding a hit if the step is empty). kind: 1 (one hit), 2-4, or 'flam'.
 * Returns false when it can't (a flam on the very first step has nowhere for its grace note).
 */
export function setRoll(p, id, st, kind, v) {
  const old = stepNotes(p, id, st);
  const vel = v || (old.length ? rollOf(old).v : 100);
  if (kind === 'flam' && st - GRACE < 0) return false;
  p.notes = p.notes.filter(n => !old.includes(n));
  if (kind === 'flam') {
    p.notes.push({ s: Math.round((st - GRACE) * 1000) / 1000, l: GRACE, n: id, v: Math.max(1, Math.round(vel * 0.6)) });
    p.notes.push({ s: st, l: 1, n: id, v: vel });
  } else if ((kind | 0) <= 1 && old.length === 1 && Math.abs(old[0].s - st) < 0.06) {
    /* one hit already (a tone's note keeps its length): only the velocity, when given */
    p.notes.push({ ...old[0], v: v ? vel : old[0].v });
  } else {
    const k = Math.max(1, Math.min(4, kind | 0));
    for (let j = 0; j < k; j++)
      p.notes.push({ s: Math.round((st + j / k) * 1000) / 1000, l: Math.round((1 / k) * 1000) / 1000, n: id, v: vel });
  }
  p.notes.sort((a, b) => a.s - b.s || a.n - b.n);
  return true;
}
/** Remove a step's notes on a row. */
export function clearStep(p, id, st) {
  const old = stepNotes(p, id, st);
  p.notes = p.notes.filter(n => !old.includes(n));
  return old.length;
}

/**
 * The Steps view's drum hits: per row and step, one hit (its notes, roll and velocity).
 * @returns {{id:number, st:number, ns:object[], roll:number|string, v:number}[]}
 */
export function stepHits(p) {
  const rows = new Map();
  for (const n of p.notes) (rows.get(n.n) || rows.set(n.n, []).get(n.n)).push(n);
  const out = [];
  for (const [id, row] of rows) {
    const by = new Map();
    for (const n of row) {
      const st = stepOfNote(n, row);
      (by.get(st) || by.set(st, []).get(st)).push(n);
    }
    for (const [st, ns] of by) out.push({ id, st, ns, ...rollOf(ns) });
  }
  return out;
}
/** Draw a hit's roll ticks or flam dot inside its cell (x: the canvas, cell at px,y of w×h). */
export function drawRoll(x, roll, px, y, w, h, ink) {
  if (roll === 'flam') {
    x.fillStyle = ink;
    x.beginPath();
    x.arc(px + 6, y + h / 2, Math.min(2.5, h / 5), 0, Math.PI * 2);
    x.fill();
    return;
  }
  if (!(roll >= 2)) return;
  x.fillStyle = ink;
  x.globalAlpha = 0.85;
  /* the cell split into its hits: a dark line between each */
  for (let j = 1; j < roll; j++) x.fillRect(Math.round(px + (w * j) / roll) - 0.5, y + 2, 1.5, h - 4);
  x.globalAlpha = 1;
}
