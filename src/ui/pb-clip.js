// Pattern Builder ↔ a clip in the pattern editor: Open in Pattern Builder brings the clip's pattern in as
// the builder's own (edited) part of the matching kind, so its tools work on it; Back to the clip writes
// the part over the clip's pattern again (one undo step in the song).
//
// Owns: FROM (which clip's pattern came in, for this run of the app). Reads: S, PB.
import { S, pushUndo, scheduleSave } from '../core/state.js';
import { patOf, touch } from '../core/song-model.js';
import { roleOf } from '../core/tracks.js';
import { MODES } from '../library/pb-theory.js';
import { PB, drumLayers, drumSetup, keep, remember, trackFor } from './pb-state.js';

/* the clip by its id (its pattern looked up again when it goes back: an undo or an opened file in between
   replaces the patterns), and whether its pattern was longer than the builder makes */
const FROM = { clip: null, kind: null, long: false };
const TONES = ['bass', 'chords', 'pad', 'lead', 'pluck'];

/* the builder's kind for a clip: the kind that plays on its track, else the one its track's job matches */
function kindFor(c, p) {
  const list = p.type === 'drum' ? drumLayers() : TONES;
  const on = list.find(k => trackFor(k) === c.t);
  if (on) return on;
  const role = roleOf(c.t) === 'acid' ? 'bass' : roleOf(c.t);
  if (list.includes(role)) return role;
  return p.type === 'drum' ? list[0] : 'lead';
}

/**
 * Bring a clip's pattern into the Pattern Builder. Returns what the builder should open on:
 * { kind, drums } (drums: open the drums screen with that layer in focus), or null if there is nothing.
 */
export function pbLoadClip(c) {
  const p = c && patOf(c);
  if (!p) return null;
  const kind = kindFor(c, p);
  /* the builder makes 1, 2, 4 or 8 bars: the smallest that holds the pattern (its first 8 bars at most) */
  const bars = [1, 2, 4, 8].find(b => b >= Math.min(8, p.bars || 1)) || 8;
  remember(kind);
  PB.ctx.bars = bars;
  if (p.key && MODES.some(m => m[0] === p.key.scale)) {
    PB.ctx.root = p.key.root;
    PB.ctx.mode = p.key.scale;
  }
  const span = bars * 16;
  PB.pats[kind] = p.notes.filter(n => n.s < span).map(n => ({ s: n.s, l: Math.min(n.l, span - n.s), n: n.n, v: n.v }));
  PB.edited[kind] = true;
  if (p.type === 'drum') {
    PB.screen = 'drums';
    if (drumSetup() === 'split') PB.drumTab = kind;
    else PB.drumFocus = kind;
  } else {
    PB.screen = 'tone';
    PB.type = kind;
  }
  keep();
  Object.assign(FROM, { clip: c.id, kind, long: (p.bars || 1) > 8 });
  return { kind, drums: p.type === 'drum', long: FROM.long };
}

/** The kind that came from a clip (and can go back to it), or null. */
export const pbClipKind = () => (FROM.clip ? FROM.kind : null);

/**
 * Write the builder's part over the clip's pattern it came from, at the builder's length (a pattern longer
 * than the builder's 8 bars keeps its bars past what the builder holds). Returns false (and why) when the
 * clip isn't there any more.
 */
export function pbClipBack() {
  const t = FROM.kind,
    c = FROM.clip && S.clips.find(x => x.id === FROM.clip),
    p = c && patOf(c);
  if (!p || !PB.pats[t]) return false;
  const span = PB.ctx.bars * 16;
  pushUndo();
  const mine = PB.pats[t].filter(n => n.s < span).map(n => ({ s: n.s, l: Math.min(n.l, span - n.s), n: n.n, v: n.v }));
  if (FROM.long) p.notes = mine.concat(p.notes.filter(n => n.s >= span));
  else {
    p.bars = PB.ctx.bars;
    p.notes = mine;
  }
  touch(p);
  scheduleSave();
  return true;
}

/** Forget the clip (when the builder closes). */
export const pbClipDone = () => Object.assign(FROM, { clip: null, kind: null, long: false });
