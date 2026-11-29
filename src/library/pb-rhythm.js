// Pattern Builder rhythm tools: Euclidean rhythms (k hits spread as evenly as they go over n steps, the
// maths behind the clave, the tresillo and most of the world's bell patterns), rotation, the named clave
// and bell patterns, accent shapes, syncopation (pulling a hit onto the 16th before it), polymeter (a
// cycle of 3, 5 or 7 steps running against the bar) and velocity humanizing.
//
// Pure functions: nothing is kept.

/** k hits over n steps, as evenly as they go (Bjorklund), turned by rot steps: an array of 0/1. */
export function euclid(k, n, rot = 0) {
  n = Math.max(1, Math.round(n));
  k = Math.max(0, Math.min(n, Math.round(k)));
  const out = Array.from({ length: n }, (_, i) => (Math.floor(((i + 1) * k) / n) - Math.floor((i * k) / n) ? 1 : 0));
  /* start on a hit, as the patterns are known, then turn */
  const first = out.indexOf(1);
  const base = first > 0 ? out.slice(first).concat(out.slice(0, first)) : out;
  const r = ((Math.round(rot) % n) + n) % n;
  return base.slice(n - r).concat(base.slice(0, n - r));
}
/** A cycle of n steps repeated to fill len steps (a polymeter when n does not divide 16). */
export const cycle = (pat, len) => Array.from({ length: len }, (_, i) => pat[i % pat.length]);
/** Named patterns over one bar of 16ths: [name, steps]. */
export const CLAVES = [
  ['Son Clave 3-2', [0, 3, 6, 10, 12]],
  ['Son Clave 2-3', [2, 4, 8, 11, 14]],
  ['Rumba Clave', [0, 3, 7, 10, 12]],
  ['Bossa Nova', [0, 3, 6, 10, 13]],
  ['Tresillo', [0, 3, 6]],
  ['Cinquillo', [0, 2, 3, 5, 6]],
  ['Shiko', [0, 4, 6, 10, 12]],
  ['Soukous', [0, 3, 6, 10, 11]],
  ['Gahu', [0, 3, 6, 10, 14]],
  ['Dembow', [0, 3, 4, 7, 8, 11, 12, 15]]
];
/** Accent shapes over a bar of 16ths: a velocity (0-1) per step. */
export const ACCENTS = {
  down: s => (s % 4 === 0 ? 1 : s % 2 === 0 ? 0.72 : 0.55),
  off: s => (s % 4 === 2 ? 1 : s % 4 === 0 ? 0.7 : 0.55),
  gallop: s => [1, 0.55, 0.8, 0.6][s % 4],
  push: s => (s % 4 === 3 ? 0.95 : s % 4 === 0 ? 0.85 : 0.6),
  flat: () => 0.82,
  wave: s => 0.6 + 0.4 * Math.abs(Math.sin((s / 16) * Math.PI))
};
/** How syncopated a step is: 0 on the beat, 1 on the weakest 16th. */
export const offness = s => (s % 4 === 0 ? 0 : s % 2 === 0 ? 0.5 : 1);
/**
 * Pull some hits onto the 16th before (anticipation), by amount 0-1: a hit on a beat moves back when the
 * step before is free. Returns new steps.
 */
export function syncopate(steps, amt, r, len) {
  const set = new Set(steps);
  for (const s of [...steps].sort((a, b) => a - b))
    if (s % 4 === 0 && s > 0 && r() < amt && !set.has(s - 1) && !set.has(s - 2)) {
      set.delete(s);
      set.add(s - (r() < 0.6 ? 1 : 2));
    }
  return [...set].filter(s => s >= 0 && s < len).sort((a, b) => a - b);
}
/** A velocity with a human wobble: v (1-127) moved by up to amt (0-1) of 24. */
export const human = (r, v, amt) => Math.max(1, Math.min(127, Math.round(v + (r() * 2 - 1) * 24 * amt)));
/** Steps of a rhythm feel over one bar, for melodic parts: [name, steps, a length per note]. */
export const FEELS = {
  pulse8: [0, 2, 4, 6, 8, 10, 12, 14],
  pulse16: [...Array(16).keys()],
  quarter: [0, 4, 8, 12],
  off8: [2, 6, 10, 14],
  charleston: [0, 6],
  tresillo: [0, 3, 6, 8, 11, 14],
  push: [0, 3, 6, 10, 12, 14],
  gallop: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]
};
/** The gaps between steps (the length each note can have before the next), over len steps. */
export const gaps = (steps, len) => steps.map((s, i) => (i + 1 < steps.length ? steps[i + 1] : len + steps[0]) - s);
