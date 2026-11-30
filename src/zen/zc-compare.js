// The ZenCore editor's quick sound design: A/B compare (keep a version, then switch between it and your
// edits to hear the difference) and Randomize (nudge the values on this page, this partial or the whole
// tone by a little or a lot, as one undo step, leaving alone what would break the sound: its name, which
// partials play, the oscillator, filter and effect types, waves and key ranges).
//
// Owns: ZE.ab (the other version: {other, side, t, k}). Reads: ZE.
import { toast } from '../core/dom.js';
import { copySound } from './zc-tone.js';
import { paramOf } from './zc-tone.js';
import { ZE, zeBrew, zeRender, zeSwap } from './zc-editor.js';

/** The A/B state for the sound being edited (null when not comparing, or for another clip). */
export const abNow = () => (ZE.ab && ZE.ab.t === ZE.t && ZE.ab.k === ZE.k ? ZE.ab : null);
/** Start comparing (what you have now is A; you go on editing B), or switch to the other version. */
export function abToggle() {
  const ab = abNow();
  if (!ab) {
    ZE.ab = { other: copySound(ZE.snd), side: 'B', t: ZE.t, k: ZE.k };
    toast('A is kept: edit on, then press A/B to hear the difference');
    return zeRender();
  }
  const now = copySound(ZE.snd);
  zeSwap(ab.other);
  ab.other = now;
  ab.side = ab.side === 'A' ? 'B' : 'A';
  zeRender();
}
/** Make the other version the same as this one (Copy A to B, or B to A). */
export function abCopy() {
  const ab = abNow();
  if (!ab) return;
  ab.other = copySound(ZE.snd);
  toast('Copied ' + ab.side + ' to ' + (ab.side === 'A' ? 'B' : 'A'));
  zeRender();
}
/** Stop comparing, keeping the version you are on. */
export function abEnd() {
  ZE.ab = null;
  zeRender();
}

/* never randomized: the name and category, which partials play, the types that rebuild the sound, waves,
   instruments, key and velocity ranges, levels that could silence it, and the effect type */
const KEEP =
  /NAME|CATEGORY|PTL_SW|OSC_TYPE|FILTER_TYPE|VCF_TYPE|WAV_|SYNC_WAV|INST_|KEY_RANGE|KEYRANGE|VELO_RANGE|VELORANGE|FADE|mfxType|RX_|ctrlAsgn|PRIORITY|MONO|LEGATO|PORT_|BEND|STEP|^MFX\.|TONE_LEVEL|ASGN|SW$/;
/** The keys a scope covers: 'page' (the controls showing), 'partial' or 'tone'. */
function keysOf(scope) {
  if (scope === 'page') return [...document.querySelectorAll('#zcOv .zcPage [data-k]')].map(x => x.dataset.k);
  if (scope === 'partial')
    return Object.keys(ZE.snd.v).filter(k => new RegExp('^(PTL|SPTL|PENV|FENV|AENV|LFO|EQ)' + ZE.part + '\\.').test(k));
  return Object.keys(ZE.snd.v);
}
/** Nudge the values in scope by amount (0-1) as one undo step. */
export function randomize(scope, amount) {
  const vals = {};
  for (const k of new Set(keysOf(scope))) {
    if (KEEP.test(k) || !(k in ZE.snd.v)) continue;
    const pr = paramOf(ZE.kind, k);
    if (!pr || !pr[0]) continue;
    const p = pr[0],
      lo = p[3],
      hi = p[4],
      v = ZE.snd.v[k];
    if (typeof v !== 'number' || hi - lo < 2 || hi - lo > 2000) continue;
    /* about half the values move, each by up to amount of its range */
    if (Math.random() > 0.35 + amount) continue;
    const span = (hi - lo) * amount * (hi - lo > 40 ? 0.5 : 0.8),
      n = Math.round(v + (Math.random() * 2 - 1) * span);
    vals[k] = Math.max(lo, Math.min(hi, n));
  }
  const changed = zeBrew(vals);
  zeRender();
  toast(changed.length ? 'Randomized ' + changed.length + ' values (Ctrl+Z to undo)' : 'Nothing here to randomize');
}
