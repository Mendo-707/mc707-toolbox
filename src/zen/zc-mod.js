// Modulation shown on the controls it moves, as Vital and Serum do: a translucent band on a slider for how
// far the LFOs swing it (both ways) and the envelopes push it (one way), with the sources in its tooltip.
// Covers the four a tone's partial is most often moved on: cutoff, level, pan and pitch.
//
// Pure: reads values through get(key).
import { paramOf } from './zc-tone.js';

/* [the control, its sources as [key in the same partial, name, 'lfo' | 'env']] */
const TARGETS = [
  [
    /^PTL(\d)\.CUTOFF$/,
    i => [
      ['LFO' + i + '.LFO1_TVF_DEPTH', 'LFO 1', 'lfo'],
      ['LFO' + i + '.LFO2_TVF_DEPTH', 'LFO 2', 'lfo'],
      ['FENV' + i + '.DEPTH', 'Filter envelope', 'env']
    ]
  ],
  [
    /^PTL(\d)\.LEVEL$/,
    i => [
      ['LFO' + i + '.LFO1_TVA_DEPTH', 'LFO 1', 'lfo'],
      ['LFO' + i + '.LFO2_TVA_DEPTH', 'LFO 2', 'lfo']
    ]
  ],
  [
    /^PTL(\d)\.PAN$/,
    i => [
      ['LFO' + i + '.LFO1_PAN_DEPTH', 'LFO 1', 'lfo'],
      ['LFO' + i + '.LFO2_PAN_DEPTH', 'LFO 2', 'lfo'],
      ['PTL' + i + '.PAN_RND', 'Random pan', 'lfo']
    ]
  ],
  [
    /^PTL(\d)\.PIT_(FINE|CRS)$/,
    i => [
      ['LFO' + i + '.LFO1_PIT_DEPTH', 'LFO 1', 'lfo'],
      ['LFO' + i + '.LFO2_PIT_DEPTH', 'LFO 2', 'lfo'],
      ['PENV' + i + '.DEPTH', 'Pitch envelope', 'env']
    ]
  ]
];
const share = (key, d) => {
  const p = paramOf('tone', key);
  if (!p) return 0;
  const [, , , lo, hi] = p[0];
  return d / Math.max(Math.abs(lo), Math.abs(hi), 1);
};

/**
 * How far a control is moved: {m0, m1} as shares of its range (0-1) around the value x, and the
 * sources in words; null when nothing moves it.
 */
export function modOf(get, key, x, lo, hi) {
  const t = TARGETS.find(([r]) => r.test(key));
  if (!t) return null;
  const i = t[0].exec(key)[1];
  let both = 0,
    up = 0,
    down = 0;
  const srcs = [];
  for (const [k, name, how] of t[1](i)) {
    const d = get(k);
    if (typeof d !== 'number' || !d) continue;
    const s = share(k, d);
    if (how === 'lfo') both += Math.abs(s);
    else if (s > 0) up += s;
    else down -= s;
    srcs.push(name + ' ' + (d > 0 ? '+' : '') + d);
  }
  if (!srcs.length) return null;
  const at = (x - lo) / (hi - lo || 1),
    half = Math.min(0.5, both * 0.5);
  const m0 = Math.max(0, at - half - down * 0.6),
    m1 = Math.min(1, at + half + up * 0.6);
  return { m0, m1, srcs };
}
