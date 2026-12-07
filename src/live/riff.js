// Loop rec: record your own riff into the set, and choose when it plays.
//
//   1. Choose      Record to (a melody track, or "the track I play": whichever the MC-707's keys play first),
//                  Length (1, 2, 4 or 8 bars) and Quantize, in the Loop rec panel.
//   2. ● Rec       starts the jam if it is stopped. Recording starts on a bar line: the next one at least two
//                  beats away, or a whole bar later with the count-in on. The panel counts the beats down
//                  (4 3 2 1) and the Now playing box shows REC, so you know when to come in.
//   3. Recording   the track you record to goes quiet (the set's own part stops; Settings can keep it
//                  playing), the strip fills bar by bar with your notes as you play them, and playing on
//                  another track says so. ■ Stop ends it early (the take is the shortest length that holds
//                  what you played); Cancel throws it away.
//   4. The take    the track's own part comes back and nothing else changes: the take waits in a card with
//                  ▶ Play (on its track from the next bar), ↺ Again and ✕ Discard, and joins the takes list.
//                  With "Play a take straight away" on, it plays at once instead.
//   5. Takes       ▶ Play / ■ Back (the set's own part again) from the next bar: a take you play stays on its
//                  track through scene changes, auto-pilot, new patterns and the energy (it is pinned,
//                  live/engine.js lvPinned) until you press ■ Back; ★ the scene keeps it, its own
//                  Quantize (from the notes as you played them), ✕ deletes it. A take follows key changes like
//                  any part (it is written down in the key it was played in); chord lock and variations leave
//                  it as you played it.
//   6. Grow it     on the take's card (click a take's name for its card): ＋ Overdub plays over the take for
//                  one time round and adds what you play as a layer (↶ Undo layer takes the last off); Vary
//                  plays it a little differently some times round (a note left out, an octave jump, a quick
//                  repeat); ½× and 2× change its speed; ⤓ My patterns keeps it for Song Mode.
//
// Owns: RIFF (the recording and the takes), localStorage 'mc707-live-riffs' (the takes, so scenes that keep
// one still have it) and 'mc707-live-loop-rec' (its settings). Reads: LV, TR, S, CTL.
import { el, toast } from '../core/dom.js';
import { CTL } from './controller.js';
import { S } from '../core/state.js';
import { poolOf } from '../core/tracks.js';
import { devOn } from '../core/device.js';
import { FACMAP } from '../library/index.js';
import { touch } from '../core/song-model.js';
import { hashStr, mulberry } from '../core/random.js';
import { userSave } from '../library/user-lib.js';
import { TR, tickDur } from '../services/transport.js';
import { MIDI } from '../services/midi.js';
import { LV } from './state.js';
import { lvNow } from './themes.js';
import { lvOn } from './cues.js';
import { liveReplace, liveStart } from './engine.js';
import { lvSaveScenes } from './scene-editor.js';

const STORE = 'mc707-live-riffs',
  OPTS = 'mc707-live-loop-rec',
  KEEP = 24;
export const RIFF_BARS = [1, 2, 4, 8];
/** Length choices: 0 is Auto (the loop closes when you tap again, at 1, 2, 4 or 8 bars). */
export const RIFF_LENGTHS = [
  [0, 'Auto (tap to close)'],
  [1, '1 bar'],
  [2, '2 bars'],
  [4, '4 bars'],
  [8, '8 bars']
];
/** Overdub: what a new layer does to the notes under it. */
export const RIFF_DUB = [
  ['add', 'Add to the loop'],
  ['replace', 'Replace what it passes over']
];
/** Quantize: the grid a take's notes snap to, in 16ths (0: as played, to a 32nd). */
export const RIFF_QUANT = [
  ['off', 'Off'],
  ['16', '1/16'],
  ['8', '1/8'],
  ['16t', '1/16 triplets'],
  ['8t', '1/8 triplets']
];
const GRID = { off: 0, 16: 1, 8: 2, '16t': 2 / 3, '8t': 4 / 3 };
/* opening ⚙ or History at the bottom of a scrolling column: bring what opened into view */
const reveal = e => {
  const d = e.currentTarget.parentElement;
  if (!d.open) requestAnimationFrame(() => d.isConnected && d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
};

/**
 * A take's notes snapped to a grid (Quantize), from the notes as played: positions to the nearest step (one
 * landing on the loop's end goes round to its start), lengths to whole steps, one note per pitch and step.
 * @param {{s:number,l:number,n:number,v:number}[]} raw
 * @param {string} q  a RIFF_QUANT value
 * @param {number} bars
 */
export function riffQuantize(raw, q, bars) {
  const g = GRID[q] || 0,
    steps = bars * 16,
    seen = new Set(),
    out = [];
  for (const x of raw) {
    let s = g ? Math.round(x.s / g) * g : x.s;
    if (s >= steps - 1e-6) s -= steps;
    s = Math.round(s * 1e4) / 1e4;
    const l = g ? Math.max(g, Math.round(x.l / g) * g) : x.l,
      k = s + ':' + x.n;
    if (s < 0 || seen.has(k)) continue;
    seen.add(k);
    out.push({ s, l: Math.round(l * 1e4) / 1e4, n: x.n, v: x.v });
  }
  return out.sort((a, b) => a.s - b.s || a.n - b.n);
}
export const RIFF_COUNT = [
  ['bar', 'On the next bar (quick)'],
  ['count', 'After a bar’s count-in'],
  ['count2', 'After two bars’ count-in']
];
/* the count-in's bars before recording starts (from a stopped jam, the bar the jam plays first is one) */
const countBars = () => ({ count: 1, count2: 2 })[RIFF.count] || 0;
/**
 * The recording and its settings: state off, wait (counting in to the start) or rec; track (-1: the track
 * you play), bars, quant, count, auto (play a take straight away), quiet (the track's own part stops while
 * you record).
 */
export const RIFF = {
  state: 'off',
  track: -1,
  bars: 0,
  quant: '16',
  /* a bar's count-in by default (the next bar line alone could be two beats away: too quick) */
  count: 'count',
  /* the count-in's beats click (the metronome's sound) */
  click: true,
  auto: true,
  quiet: true,
  /* overdub: 'add' (layers on top) or 'replace' (what it passes over goes) */
  dubMode: 'add',
  /* the loop pads: {track: take id} */
  pads: {},
  /* recording with no length set yet (Auto): it closes on the next tap */
  open: false,
  start: 0,
  end: 0,
  t: -1,
  notes: [],
  held: {},
  key: 0,
  mode: 'minor',
  /* a note played on another track while recording (to say so) */
  miss: -1,
  /* the take just recorded, shown in its card until a newer take or Discard */
  last: null,
  /* plays cued for the next bar: [{t, id, tick}] (id null: the set's own part back) */
  cued: [],
  /* each track's own part before a take took over: {t: id} */
  was: {},
  /* the recording is LoopCompose's (live/loop-compose.js) */
  lc: false
};
const SAVED = ['track', 'bars', 'quant', 'count', 'click', 'auto', 'quiet', 'dubMode', 'pads'];
try {
  const o = JSON.parse(localStorage.getItem(OPTS) || '{}');
  for (const k of SAVED) if (k in o) RIFF[k] = o[k];
  /* (before 2.2.1 the default was the next bar line: those move to the count-in once) */
  if (!o.cv && o.count === 'bar') RIFF.count = 'count';
} catch (e) {}
const saveOpts = () => {
  try {
    localStorage.setItem(OPTS, JSON.stringify({ cv: 2, ...Object.fromEntries(SAVED.map(k => [k, RIFF[k]])) }));
  } catch (e) {}
};

/* the takes, back in the library so the scenes that keep them find them */
let kept = [];
try {
  kept = JSON.parse(localStorage.getItem(STORE) || '[]').filter(f => f && f.riff && Array.isArray(f.notes));
} catch (e) {}
for (const f of kept) FACMAP.set(f.id, f);
/* (pads whose take is gone are empty) */
for (const t in RIFF.pads) if (!kept.some(f => f.id === RIFF.pads[t])) delete RIFF.pads[t];
const storeTakes = () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(kept));
  } catch (e) {}
};
const usedIds = () =>
  new Set([
    ...LV.scenes.flatMap(s => Object.values(s.cells || {}).map(c => c && c.id)),
    ...Object.values(LV.pin || {})
  ]);
function keep(f) {
  kept.push(f);
  /* the newest, and any a scene still keeps */
  const used = usedIds();
  if (kept.length > KEEP) kept = kept.filter((g, i) => i >= kept.length - KEEP || used.has(g.id));
  storeTakes();
}
/** The takes, newest first. */
export const riffTakes = () => kept.slice().reverse();

const listeners = new Set(),
  takers = new Set();
/** Call fn(take, tick) when a recording ends: the take made, or null (cancelled, or nothing played). */
export const riffOnTake = fn => takers.add(fn);
const took = (f, tick) => takers.forEach(fn => fn(f, tick));
/**
 * Add fn to a set of callbacks for as long as node is on the page: once it has been and isn't any more
 * (the panel drawn again, Live Mode left), the next call drops it, so old panels don't pile up.
 */
export function whileShown(set, fn, node) {
  if (!node) return void set.add(fn);
  let seen = false;
  const born = performance.now();
  const w = (...a) => {
    if (node.isConnected) {
      seen = true;
      return fn(...a);
    }
    if (seen || performance.now() - born > 10000) set.delete(w);
  };
  set.add(w);
}
/** Call fn when the recording or the takes change (to redraw): while node is shown, when given. */
export const riffOnChange = (fn, node) => whileShown(listeners, fn, node);
const changed = () => {
  listeners.forEach(fn => fn());
  animate();
};
/* the length being recorded: the take's for an overdub, else the panel's Length */
const recBars = () =>
  RIFF.dub && FACMAP.get(RIFF.dub)
    ? FACMAP.get(RIFF.dub).bars
    : RIFF.open
      ? RIFF_BARS.find(b => b >= playedBars()) || 8
      : RIFF.take || RIFF.bars || 8;
/* bars played so far in a recording (a tap up to a little after a bar line counts as on it) */
const playedBars = () => Math.max(1, Math.ceil((heard() - RIFF.start - 6) / 32));
const trackName = t => (t >= 0 && S.tracks[t] ? S.tracks[t].name : 'the track you play');
/* where the music you hear is, in ticks (the scheduler runs a little ahead) */
/** Where the music you hear is, in ticks. */
export const riffHeard = () => heard();
const heard = () => (lvOn() ? TR.tick - Math.max(0, TR.nextTime - lvNow()) / tickDur() : TR.tick);

/** Settings and the panel's choices: track, bars, quant, count, auto, quiet. */
export function riffSet(k, v) {
  RIFF[k] = v;
  saveOpts();
  /* a keyboard plays the track recorded to */
  if (k === 'track' && v >= 0 && LV.ctl) LV.ctl.soloT = v;
  changed();
}

/* ---- recording ---- */
/**
 * ● Rec: record from the next bar line (or after a bar's count-in), starting the jam if it is stopped. On, a
 * recording with Auto length closes (riffClose), any other is cancelled. track: a loop pad's track (the take
 * goes on the pad and plays the moment it closes), else the Record to choice.
 */
export function riffArm(track) {
  if (RIFF.state === 'rec' && RIFF.open) return riffClose();
  if (RIFF.state !== 'off') return riffCancel();
  const pad = track != null && track >= 0,
    want = pad ? track : RIFF.track,
    solo = LV.ctl ? LV.ctl.soloT : -1;
  /* the track chosen; or a keyboard's solo track; or the first the MC-707's keys play */
  let t = want >= 0 ? want : CTL.inp && solo >= 0 ? solo : -1;
  if (t >= 0 && (!S.tracks[t] || S.tracks[t].type !== 'tone' || !devOn(t))) t = -1;
  if (t < 0 && !MIDI.out && !CTL.inp) return void toast('Connect the MC-707 or a keyboard to record');
  if (t >= 0 && CTL.inp && LV.ctl) LV.ctl.soloT = t;
  /* stopped: the jam starts, and a bar plays before recording so you can find the groove */
  const fresh = !lvOn();
  if (fresh) {
    liveStart(LV.cur);
    if (!lvOn()) return;
  }
  /* at least two beats to get ready, and the count-in's bars more (from a stopped jam, its first bar is
     the first of them) */
  const cb = countBars(),
    bar = fresh ? 32 : Math.ceil((TR.tick + 16) / 32) * 32,
    start = bar + (fresh ? Math.max(0, cb - 1) : cb) * 32,
    open = !RIFF.bars;
  /* the count-in clicks up to the start */
  TR.countIn = RIFF.click ? start : 0;
  Object.assign(RIFF, {
    state: 'wait',
    from: TR.tick,
    start,
    /* Auto: up to 8 bars, closed by the next tap */
    end: start + (RIFF.bars || 8) * 32,
    take: RIFF.bars || 0,
    open,
    pad,
    t,
    notes: [],
    held: {},
    miss: -1,
    key: LV.key,
    mode: LV.mode === 'major' ? 'major' : 'minor'
  });
  changed();
}
/**
 * Close an Auto-length recording: the loop is the bars played so far (to 1, 2, 4 or 8), and recording goes
 * on to the end of the last of them (tapped on a bar line, it ends there).
 */
export function riffClose() {
  if (RIFF.state !== 'rec' || !RIFF.open) return;
  const b = RIFF_BARS.find(x => x >= playedBars()) || 8;
  RIFF.open = false;
  RIFF.take = b;
  RIFF.end = RIFF.start + b * 32;
  if (TR.tick >= RIFF.end) riffDone(TR.tick, b);
  else changed();
}
/** Cancel: the recording is thrown away and the track plays its own part again. */
export function riffCancel() {
  if (RIFF.state === 'off') return;
  const t = RIFF.t;
  RIFF.state = 'off';
  RIFF.open = false;
  RIFF.notes = [];
  RIFF.held = {};
  RIFF.dub = null;
  TR.countIn = 0;
  handBack(t);
  changed();
  took(null, TR.tick);
  toast('Recording cancelled');
}
/** The jam stopped: a recording going is cancelled, plays waiting for the next bar are dropped. */
export function riffStopped() {
  if (RIFF.state !== 'off') {
    RIFF.state = 'off';
    RIFF.open = false;
    RIFF.pad = false;
    RIFF.notes = [];
    RIFF.held = {};
    RIFF.dub = null;
    took(null, TR.tick);
  }
  RIFF.cued = [];
  changed();
}
/** ■ Stop: end the recording now; the take is the shortest length that holds what you played. */
export function riffStopEarly() {
  if (RIFF.state !== 'rec') return riffCancel();
  if (RIFF.dub && RIFF.cont) return riffDubEnd();
  if (RIFF.dub) return riffDone(TR.tick, recBars());
  if (RIFF.open) return riffClose();
  const played = Math.max(1, Math.ceil((heard() - RIFF.start) / 32)),
    bars = RIFF_BARS.find(b => b >= played) || RIFF.bars;
  riffDone(Math.ceil(TR.tick / 32) * 32, Math.min(bars, RIFF.take || RIFF.bars || 8));
}
/** The track being recorded to is quiet while it records (the set's own part stops), unless set otherwise. */
export const riffQuiet = t => RIFF.state === 'rec' && t === RIFF.t && (RIFF.dub ? RIFF.replace : RIFF.quiet);

/** A note from the keyboard on its solo track (as it sounds: octave and snap applied). */
export function riffNote(nn, v, on) {
  const solo = LV.ctl ? LV.ctl.soloT : -1;
  heardNote(solo, nn, v, on);
  if (RIFF.state === 'off') return;
  if (RIFF.t < 0 && on && solo >= 0) RIFF.t = solo;
  if (RIFF.t !== solo) return void miss(solo, on);
  riffAt(nn, v, on);
}
/** A note played on the MC-707 itself, on track t: recorded when it is the track recorded to (or the first). */
export function riffKey(t, nn, v, on) {
  if (!S.tracks[t] || S.tracks[t].type !== 'tone') return;
  heardNote(t, nn, v, on);
  if (RIFF.state === 'off') return;
  if (RIFF.t < 0 && on) RIFF.t = t;
  if (RIFF.t === t) riffAt(nn, v, on);
  else miss(t, on);
}
/* a note on another track: say so (once per track) */
function miss(t, on) {
  if (!on || RIFF.miss === t) return;
  RIFF.miss = t;
  changed();
}
/* where a note falls, in 16ths from the start, as played (to a 32nd); Quantize snaps it afterwards */
function riffAt(nn, v, on) {
  /* (an Auto-length loop takes notes up to 8 bars, until it is closed) */
  const steps = (RIFF.open && !RIFF.dub ? 8 : recBars()) * 16;
  let at = Math.round(heard() - RIFF.start) / 2;
  /* an overdub: where the note falls in the take as it loops */
  if (RIFF.dub) {
    const top = LV.voices[RIFF.t] && LV.voices[RIFF.t][0],
      L = steps * 2;
    if (on && heard() < RIFF.start - 1) return;
    if (top) at = Math.round((((heard() - top.start) % L) + L) % L) / 2;
    if (!on && RIFF.held[nn] && at < RIFF.held[nn].s) at = steps;
  }
  if (on) {
    /* a note a touch early for the first beat counts as on it */
    if (at < -0.5 || at >= steps) return;
    RIFF.held[nn] = { s: Math.max(0, at), v };
  } else {
    const h = RIFF.held[nn];
    if (!h) return;
    delete RIFF.held[nn];
    RIFF.notes.push({ s: h.s, l: Math.max(0.5, Math.min(steps, at) - h.s), n: nn, v: h.v });
  }
  /* shown at once */
  RIFF.dirty = true;
  for (const v of views) v();
}

/** Every Live tick: the start, the end, and takes cued for this bar. */
export function riffTick(tick) {
  if (RIFF.state === 'wait' && tick >= RIFF.start) {
    RIFF.state = 'rec';
    changed();
  }
  if (RIFF.state === 'rec' && tick >= RIFF.end) riffDone(tick, recBars());
  varyTick(tick);
  if (RIFF.cued.length && RIFF.cued.some(c => tick >= c.tick)) {
    for (const c of RIFF.cued.filter(c => tick >= c.tick)) put(c.t, c.id, tick);
    RIFF.cued = RIFF.cued.filter(c => tick < c.tick);
    changed();
  }
}
/** True while there is something for riffTick to do. */
export const riffBusy = () => RIFF.state !== 'off' || RIFF.cued.length > 0 || varying();

/* the track was yours while you played: its own part back now (unless a key is still down) */
function handBack(t) {
  if (t >= 0 && LV.userPlay && LV.userPlay[t] && !LV.userPlay[t].held.size) delete LV.userPlay[t];
  LV.ver++;
}
function riffDone(tick, bars) {
  if (RIFF.dub) return dubDone(bars);
  const steps = bars * 16,
    t = RIFF.t;
  /* notes still held run to the end */
  for (const nn in RIFF.held) {
    const h = RIFF.held[nn];
    RIFF.notes.push({ s: h.s, l: Math.max(0.5, steps - h.s), n: +nn, v: h.v });
  }
  RIFF.held = {};
  RIFF.state = 'off';
  RIFF.open = false;
  handBack(t);
  const f = makeTake(t, bars, RIFF.notes, RIFF.key, RIFF.mode);
  if (!f) {
    changed();
    took(null, tick);
    return void toast('Nothing was played, so no take: press ● Rec to try again');
  }
  /* (LoopCompose, recording, puts the take on its track itself) */
  const lc = RIFF.lc,
    pad = RIFF.pad;
  RIFF.lc = false;
  RIFF.pad = false;
  /* from its start: a bar still to come (■ Stop part way through one) waits as a cue, so the take does not
     play its end until then; a loop pad's take plays at once (the recording ended on its bar line) */
  if ((pad || RIFF.auto) && !lc) riffPin(t, f.id, tick);
  took(f, tick);
  changed();
}
/* a take from notes played on track t (16ths from its start), kept and on the track's loop pad; null if no
   notes. As played (kept, so Quantize can change later), and snapped to the grid chosen. */
function makeTake(t, bars, played, key, mode) {
  const steps = bars * 16,
    raw = riffQuantize(
      played.filter(x => x.s < steps).map(x => ({ ...x, l: Math.min(x.l, steps - x.s) })),
      'off',
      bars
    ),
    notes = riffQuantize(raw, RIFF.quant, bars);
  if (!notes.length || t < 0 || !S.tracks[t]) return null;
  const f = {
    id: 'riff' + Date.now().toString(36) + (++made).toString(36),
    name: 'Take ' + (kept.length + 1),
    type: 'tone',
    genre: LV.style,
    bars,
    key: { root: key, scale: mode },
    notes,
    raw,
    q: RIFF.quant,
    pool: poolOf(t),
    track: t,
    riff: true
  };
  FACMAP.set(f.id, f);
  keep(f);
  RIFF.last = f.id;
  RIFF.card = false;
  /* the newest take on a track is its loop pad's */
  RIFF.pads[t] = f.id;
  saveOpts();
  return f;
}
let made = 0;

/* ---- Capture: what you just played, made a loop after the fact ---- */
/* every note played on a melody track while the jam runs, for the last 20 bars: {t, n, v, on, at (ticks)} */
const CAP = [];
function heardNote(t, n, v, on) {
  if (t < 0 || !lvOn()) return;
  const at = heard();
  CAP.push({ t, n, v, on, at });
  while (CAP.length && (CAP[0].at < at - 20 * 32 || CAP.length > 4000)) CAP.shift();
  if (on && RIFF.lastT !== t) {
    RIFF.lastT = t;
    changed();
  }
}
/* track t's notes in the buffer: {at, end, n, v}, in order (one still held ends now) */
function capNotes(t) {
  const out = [],
    open = {};
  for (const e of CAP) {
    if (e.t !== t) continue;
    if (e.on) open[e.n] = out.push({ at: e.at, end: -1, n: e.n, v: e.v }) - 1;
    else if (open[e.n] != null) ((out[open[e.n]].end = e.at), delete open[e.n]);
  }
  const h = heard();
  for (const x of out) if (x.end < 0) x.end = h;
  return out;
}
/* how alike two stretches of notes are, 0 to 1 (the same pitches starting within a 16th of each other) */
function alike(a, b, shift) {
  if (!a.length || !b.length) return 0;
  const hit = a.filter(x => b.some(y => y.n === x.n && Math.abs(y.at + shift - x.at) <= 2)).length;
  return hit / Math.max(a.length, b.length);
}
/**
 * What Capture would make now: {t, bars, ws, end} (the bars from ws to end, in ticks), or null. The loop
 * ends at the bar line after the last note played; Auto length is the phrase you played (from the first note
 * after a bar's silence) in 1, 2, 4 or 8 bars, or for a longer one the shortest length that repeats.
 */
export function riffCapWhat(t = RIFF.lastT, bars = RIFF.bars) {
  if (t == null || t < 0 || !lvOn()) return null;
  const ns = capNotes(t);
  if (!ns.length) return null;
  const last = ns[ns.length - 1].at,
    end = Math.ceil((last + 1) / 32) * 32;
  let first = last;
  for (let i = ns.length - 1; i > 0 && ns[i].at - ns[i - 1].end < 32; i--) first = ns[i - 1].at;
  const span = Math.max(1, (end - Math.floor((first + 4) / 32) * 32) / 32);
  let L = bars || RIFF_BARS.find(b => b >= span);
  if (!L) {
    const inBar = (a, b) => ns.filter(x => x.at >= a && x.at < b);
    L = RIFF_BARS.find(b => alike(inBar(end - b * 32, end), inBar(end - 2 * b * 32, end - b * 32), b * 32) >= 0.7) || 8;
  }
  return { t, bars: L, ws: end - L * 32, end };
}
/** ⟲ Capture: the last bars played on a track become its loop, playing from the next bar. */
export function riffCapture(t = RIFF.lastT, bars = RIFF.bars) {
  if (!lvOn()) return void toast('Start the jam and play something, then Capture it');
  const w = riffCapWhat(t, bars);
  if (!w) return void toast('Nothing played yet to capture: play a melody track, then press Capture');
  const played = capNotes(w.t)
    .filter(x => x.at >= w.ws - 2 && x.at < w.end)
    .map(x => ({
      s: Math.max(0, Math.round(x.at - w.ws) / 2),
      l: Math.max(0.5, (Math.min(x.end, w.end) - x.at) / 2),
      n: x.n,
      v: x.v
    }));
  const f = makeTake(w.t, w.bars, played, LV.key, LV.mode === 'major' ? 'major' : 'minor');
  if (!f) return void toast('Nothing played in those bars');
  riffPin(w.t, f.id, nextBar());
  changed();
  toast('Captured ' + bars_(w.bars) + ' on ' + trackName(w.t) + ': it loops from the next bar');
}
const bars_ = n => n + (n > 1 ? ' bars' : ' bar');

/* ---- takes in the set ---- */
/* a take on its track now (remembering the set's own part), or (id null) the set's own part back */
function put(t, id, tick) {
  const top = LV.voices[t] && LV.voices[t][0],
    cur = top ? top.f.id : null;
  if (id) {
    /* pinned: it plays on through scene changes, auto-pilot and new patterns until ■ Back */
    if (!LV.pin[t] && !(cur && FACMAP.get(cur) && FACMAP.get(cur).riff)) LV.pinUnder[t] = cur;
    delete LV.pin[t];
    liveReplace(t, id, tick, 0, 0);
    LV.pin[t] = id;
  } else {
    /* back to what the set plays there now (the scene may have changed since) */
    const back = t in LV.pinUnder ? LV.pinUnder[t] : RIFF.was[t];
    delete LV.pin[t];
    delete LV.pinUnder[t];
    delete RIFF.was[t];
    if (back) liveReplace(t, back, tick, 0, 0);
    else LV.voices[t] = [];
  }
  LV.ver++;
}
/** A take on its track now, pinned (LoopCompose), or (id null) the set's own part back. A tick still to come
 * waits as a cue (the take starts from its beginning there, not from its end now). */
export const riffPin = (t, id, tick) =>
  id && tick > TR.tick && lvOn()
    ? (RIFF.cued = RIFF.cued.filter(c => c.t !== t).concat({ t, id, tick }))
    : put(t, id, tick);
const nextBar = () => Math.ceil((TR.tick + 2) / 32) * 32;
/** The take playing on track t now, if one is. */
export const riffPlaying = t => {
  const v = LV.voices[t] && LV.voices[t][0];
  return v && v.f.riff ? v.f.id : null;
};
/** ▶ Play: a take on its track from the next bar. */
export function riffPlay(id) {
  const f = FACMAP.get(id);
  if (!f) return;
  if (!lvOn()) return void toast('Start the jam, then ▶ Play the take');
  RIFF.cued = RIFF.cued.filter(c => c.t !== f.track).concat({ t: f.track, id, tick: nextBar() });
  changed();
}
/** ■ Back: the set's own part on track t again, from the next bar. */
export function riffBack(t) {
  if (!lvOn()) return;
  RIFF.cued = RIFF.cued.filter(c => c.t !== t).concat({ t, id: null, tick: nextBar() });
  changed();
}
/** ★ Keep: the playing scene keeps the take on its track (or lets it go again). */
export function riffKeep(id) {
  const f = FACMAP.get(id),
    sc = LV.scenes[LV.cur];
  if (!f || !sc) return;
  const kept = sc.cells[f.track] && sc.cells[f.track].id === id;
  /* the scene's own part, kept with the scene while a take stands in for it, so ★ off brings it back */
  const was = sc.was || (sc.was = {});
  if (kept) {
    const back = was[f.track];
    if (back) sc.cells[f.track] = back;
    else delete sc.cells[f.track];
    delete was[f.track];
    if (!Object.keys(was).length) delete sc.was;
  } else {
    if (!(f.track in was)) was[f.track] = sc.cells[f.track] ? { ...sc.cells[f.track] } : null;
    sc.cells[f.track] = { id, pool: f.pool };
  }
  lvSaveScenes();
  toast(kept ? 'The scene plays its own part again' : `This scene keeps ${f.name} on ${S.tracks[f.track].name}`);
  changed();
}
/** Quantize a take again (from the notes as played): it changes as it plays, from its next note. */
export function riffRequant(id, q) {
  const f = FACMAP.get(id);
  if (!f) return;
  f.raw = f.raw || f.notes;
  f.q = q;
  f.notes = f.clean = riffQuantize(f.raw, q, f.bars);
  touch(f);
  storeTakes();
  changed();
}
/** True when the playing scene keeps this take. */
export const riffKept = id => {
  const f = FACMAP.get(id),
    sc = LV.scenes[LV.cur];
  return !!(f && sc && sc.cells[f.track] && sc.cells[f.track].id === id);
};
/** ✕: delete a take (not one a scene keeps). */
export function riffDelete(id) {
  const f = FACMAP.get(id);
  /* a pinned (playing) take: ■ Back first; one a scene keeps: un-keep it first */
  if (f && LV.pin && LV.pin[f.track] === id) return void toast('This take is pinned and playing: press ■ Back first');
  if (usedIds().has(id)) return void toast('A scene keeps this take: un-keep it (★) first');
  if (f && riffPlaying(f.track) === id) riffBack(f.track);
  RIFF.cued = RIFF.cued.filter(c => c.id !== id);
  kept = kept.filter(g => g.id !== id);
  forget([id]);
  storeTakes();
  changed();
}
/* deleted takes: gone from the library's map and from any loop pad they sat on */
function forget(ids) {
  for (const id of ids) {
    FACMAP.delete(id);
    if (RIFF.last === id) RIFF.last = null;
    for (const t in RIFF.pads) if (RIFF.pads[t] === id) delete RIFF.pads[t];
  }
  saveOpts();
}
/** Settings › Loop rec › Delete the takes no scene keeps. */
export function riffDeleteUnused() {
  const used = usedIds(),
    n = kept.length;
  /* (a pinned take stays: it's playing; one playing but not pinned goes back to the set's part) */
  const pinned = new Set(Object.values(LV.pin || {})),
    gone = kept.filter(f => !used.has(f.id) && !pinned.has(f.id));
  for (const f of gone) if (riffPlaying(f.track) === f.id) riffBack(f.track);
  RIFF.cued = RIFF.cued.filter(c => !gone.some(f => f.id === c.id));
  kept = kept.filter(f => !gone.includes(f));
  forget(gone.map(f => f.id));
  storeTakes();
  changed();
  toast(n - kept.length ? 'Deleted ' + (n - kept.length) + ' takes' : 'No takes to delete');
}

/* ---- a take grows: overdub layers, speed, variations, My patterns ---- */
/* the take from what was played first and each layer on top, snapped to its Quantize */
/* a layer is its notes, or {n, cut: [from, to]} for a Replace pass: the notes it passed over (from to to, in
   16ths, round the loop's end when from > to) go, then its own are added */
const inCut = (s, [a, b]) => (a <= b ? s >= a && s < b : s >= a || s < b);
export function riffLayered(f) {
  let acc = (f.base || f.raw || f.notes).slice();
  for (const L of f.layers || []) {
    if (Array.isArray(L)) acc = acc.concat(L);
    else acc = (L.cut ? acc.filter(n => !inCut(n.s, L.cut)) : acc).concat(L.n);
  }
  return acc;
}
function rebuild(f) {
  f.raw = riffQuantize(
    riffLayered(f).filter(n => n.s < f.bars * 16),
    'off',
    f.bars
  );
  f.notes = f.clean = riffQuantize(f.raw, f.q || 'off', f.bars);
  touch(f);
  storeTakes();
  changed();
}
/**
 * ＋ Overdub: record over a playing take. From the next bar for one time round; or (loop pads: cont) from now,
 * every time round as a layer of its own, until riffDubEnd. Overdub mode Replace takes the notes each pass
 * goes over away (the track is quiet under you while it does).
 */
export function riffDub(id, cont = false) {
  const f = FACMAP.get(id);
  if (!f || RIFF.state !== 'off') return;
  if (!lvOn() || riffPlaying(f.track) !== id) return void toast('▶ Play the take first, then overdub over it');
  const top = LV.voices[f.track][0],
    L = f.bars * 32,
    /* continuous: from now, each pass ending where the loop goes round */
    start = cont ? TR.tick : nextBar(),
    round = top.start + Math.ceil((start - top.start + 1) / L) * L,
    end = cont ? (round - start < 8 ? round + L : round) : start + L;
  Object.assign(RIFF, {
    state: cont ? 'rec' : 'wait',
    from: TR.tick,
    start,
    end,
    take: f.bars,
    t: f.track,
    notes: [],
    held: {},
    miss: -1,
    dub: id,
    cont,
    dubG: Date.now(),
    replace: RIFF.dubMode === 'replace',
    /* started just before the loop goes round: the first pass runs a whole time round as well */
    passes: 0,
    longFirst: cont && round - start < 8,
    /* where in the loop this pass starts (for Replace), in 16ths */
    cutFrom: ((((start - top.start) % L) + L) % L) / 2
  });
  if (CTL.inp && LV.ctl) LV.ctl.soloT = f.track;
  changed();
}
/** Overdub off (a tap on its pad): what this pass has so far is kept as a layer, and the take plays on. */
export function riffDubEnd() {
  if (!RIFF.dub || RIFF.state === 'off') return;
  if (RIFF.state === 'wait') return riffCancel();
  RIFF.cont = false;
  dubDone(recBars(), true);
}
function dubDone(bars, now = false) {
  const f = FACMAP.get(RIFF.dub),
    steps = bars * 16,
    top = f && LV.voices[f.track] && LV.voices[f.track][0],
    L = steps * 2,
    /* where the pass reached: the loop's round, or (punched out) where it is now */
    upTo = now && top ? ((((heard() - top.start) % L) + L) % L) / 2 : RIFF.cutFrom;
  const carry = RIFF.cont ? { ...RIFF.held } : {};
  for (const nn in RIFF.held) {
    const h = RIFF.held[nn];
    RIFF.notes.push({ s: h.s, l: Math.max(0.5, (now ? upTo : steps) - h.s), n: +nn, v: h.v });
  }
  const notes = riffQuantize(
    RIFF.notes.filter(x => x.s < steps).map(x => ({ ...x, l: Math.max(0.25, Math.min(x.l, steps - x.s)) })),
    'off',
    bars
  );
  /* a Replace pass: the stretch it went over (the whole loop after the first pass) */
  const whole = !now && (RIFF.passes > 0 || RIFF.longFirst),
    cut = RIFF.replace ? (whole ? [0, steps] : [RIFF.cutFrom, now ? upTo : steps]) : null,
    /* (each layer of one overdub carries its number, so undo takes the whole overdub off at once) */
    layer = { n: notes, cut, g: RIFF.dubG };
  /* a pass that added nothing and replaced next to nothing is no layer */
  if (f && (notes.length || (cut && cut[1] - cut[0] + (cut[1] < cut[0] ? steps : 0) >= 1))) {
    f.base = f.base || (f.raw || f.notes).slice();
    f.layers = [...(f.layers || []), layer];
    f.redo = [];
    rebuild(f);
  }
  if (RIFF.cont && f && riffPlaying(f.track) === f.id) {
    /* on round: the next pass, notes still held carried over from its start */
    const L2 = f.bars * 32;
    Object.assign(RIFF, {
      notes: [],
      held: Object.fromEntries(Object.entries(carry).map(([n, h]) => [n, { s: 0, v: h.v }])),
      start: RIFF.end,
      end: RIFF.end + L2,
      cutFrom: 0,
      passes: (RIFF.passes || 0) + 1
    });
    return void changed();
  }
  Object.assign(RIFF, { state: 'off', held: {}, notes: [], dub: null, cont: false, replace: false, passes: 0 });
  if (!f) return void changed();
  RIFF.last = f.id;
  changed();
  if (!notes.length && !cut) return void toast('Nothing was played, so no new layer');
  toast('Overdub ' + riffDubs(f) + ' on ' + f.name + ' (↶ Undo takes it off)');
}
/** ↶ Undo layer: the last overdub off again (↷ Redo puts it back). */
export function riffUndoLayer(id) {
  const f = FACMAP.get(id);
  if (!f || !(f.layers || []).length) return false;
  /* the last overdub: every layer it made */
  const ls = f.layers,
    g = ls[ls.length - 1].g;
  let i = ls.length - 1;
  while (g != null && i > 0 && ls[i - 1].g === g) i--;
  f.redo = [...(f.redo || []), ls.slice(i)];
  f.layers = ls.slice(0, i);
  rebuild(f);
  return true;
}
/** How many overdubs a take has (each one's passes count once). */
export const riffDubs = f => new Set((f.layers || []).map((L, i) => (L.g != null ? 'g' + L.g : i))).size;
/** ↷ Redo layer: the last layer undone on again. */
export function riffRedoLayer(id) {
  const f = FACMAP.get(id);
  if (!f || !(f.redo || []).length) return false;
  const back = f.redo[f.redo.length - 1];
  f.layers = [...(f.layers || []), ...(Array.isArray(back) && !back.n ? back : [back])];
  f.redo = f.redo.slice(0, -1);
  rebuild(f);
  return true;
}
/** ½× / 2×: the take at half speed (twice as long, up to 8 bars) or double speed (played twice). */
export function riffSpeed(id, k) {
  const f = FACMAP.get(id);
  if (!f) return;
  const steps = f.bars * 16,
    nb = k === 2 ? f.bars : Math.min(8, f.bars * 2);
  if (k !== 2 && f.bars >= 8) return void toast('It is 8 bars already, as long as a take can be');
  const sp = ns =>
    k === 2
      ? [0, steps / 2].flatMap(o => ns.map(n => ({ ...n, s: n.s / 2 + o, l: Math.max(0.25, n.l / 2) })))
      : ns.map(n => ({ ...n, s: n.s * 2, l: n.l * 2 })).filter(n => n.s < nb * 16);
  /* a layer is its notes or {n, cut, g} (an overdub's pass); a Replace pass's cut is one stretch of the
     loop, which half speed would need twice: with one of those the layers are merged into the base first */
  const layers = f.layers || [],
    layer = L => (Array.isArray(L) ? sp(L) : { ...L, n: sp(L.n) });
  if (layers.some(L => !Array.isArray(L) && L.cut)) {
    f.base = sp(riffLayered(f));
    f.layers = [];
    f.redo = [];
  } else {
    f.base = sp(f.base || f.raw || f.notes);
    f.layers = layers.map(layer);
    /* (an undone overdub: the list of its layers) */
    f.redo = (f.redo || []).map(g => (Array.isArray(g) ? g.map(layer) : layer(g)));
  }
  f.bars = nb;
  rebuild(f);
}
/** Vary: 0 plays it as recorded, 1 a little different every other time round, 2 more and more often. */
export function riffVary(id, lvl) {
  const f = FACMAP.get(id);
  if (!f) return;
  f.vary = lvl;
  f.notes = (f.clean || riffQuantize(f.raw || f.notes, f.q || 'off', f.bars)).slice();
  touch(f);
  storeTakes();
  changed();
}
const varying = () =>
  lvOn() &&
  S.tracks.some((x, t) => {
    const v = LV.voices[t] && LV.voices[t][0];
    return v && v.f.riff && v.f.vary;
  });
/* a take with Vary on: each time round starts with its notes as recorded or with small changes (a note
   left out, one up or down an octave, a quick repeat, a different accent), never on the first time */
function varyTick(tick) {
  S.tracks.forEach((x, t) => {
    const v = LV.voices[t] && LV.voices[t][0];
    if (!v || !v.f.riff || !v.f.vary) return;
    const f = v.f,
      L = f.bars * 32;
    if (tick < v.start || (tick - v.start) % L) return;
    const pass = (tick - v.start) / L,
      plain = f.clean || f.notes;
    f.clean = plain;
    const keep = pass === 0 || (f.vary === 1 ? pass % 2 === 0 : pass % 4 === 0);
    f.notes = keep ? plain.slice() : varied(plain, pass, f.vary, f.id, f.bars * 16);
    touch(f);
  });
}
function varied(ns, pass, lvl, id, steps) {
  const r = mulberry(hashStr(id) ^ Math.imul(pass + 1, 2654435761)),
    p = lvl === 2 ? 0.3 : 0.15,
    at = new Set(ns.map(n => n.s + ':' + n.n)),
    out = [];
  for (const n of ns) {
    const x = r();
    if (x < p * 0.3 && n.s > 0) continue;
    if (x < p * 0.6) out.push({ ...n, n: Math.max(24, Math.min(108, n.n + (r() < 0.5 ? 12 : -12))) });
    else if (x < p && n.l <= 1.01 && !at.has(n.s + 1 + ':' + n.n)) {
      out.push(n, { ...n, s: n.s + 1, v: Math.max(1, Math.round(n.v * 0.7)) });
      at.add(n.s + 1 + ':' + n.n);
    } else out.push({ ...n, v: Math.max(1, Math.min(127, n.v + Math.round((r() - 0.5) * 20))) });
  }
  return out.filter(n => n.s < steps).sort((a, b) => a.s - b.s || a.n - b.n);
}
/** ⤓ My patterns: keep a take in your own library, for Song Mode and every song. */
export function riffSaveMine(id) {
  const f = FACMAP.get(id);
  if (!f) return;
  const saved = userSave({
    name: f.name + ' · ' + trackName(f.track),
    type: 'tone',
    bars: f.bars,
    notes: f.clean || f.notes,
    key: f.key,
    role: f.pool || '',
    genre: f.genre || ''
  });
  toast(
    saved
      ? 'Saved ' + f.name + ' to My patterns: it is in the library in Song Mode'
      : 'Could not save: the browser storage is full'
  );
}

/* ---- what you see ---- */
/** A picture of notes: a little piano roll, bars across, pitch up (an SVG). */
/** A take's notes drawn as a small piano roll (opts.at: a playhead, in 16ths; opts.cls: a class). */
export function riffRoll(notes, bars, opts = {}) {
  return roll(notes, bars, opts);
}
function roll(notes, bars, opts = {}) {
  const W = bars * 16,
    ns = notes.length ? notes : [],
    lo = Math.min(...ns.map(n => n.n), 60) - 1,
    hi = Math.max(...ns.map(n => n.n), lo + 12) + 1,
    H = hi - lo;
  const lines = [];
  for (let b = 1; b < bars; b++) lines.push(`<line x1="${b * 16}" y1="0" x2="${b * 16}" y2="${H}" class="rlBar"/>`);
  for (let q = 4; q < W; q += 4) if (q % 16) lines.push(`<line x1="${q}" y1="0" x2="${q}" y2="${H}" class="rlBeat"/>`);
  const rects = ns.map(
    n =>
      `<rect x="${n.s}" y="${hi - n.n - 1}" width="${Math.max(0.35, n.l)}" height="1" rx="0.3" class="rlNote${
        n.open ? ' open' : ''
      }"/>`
  );
  const head =
    opts.at != null
      ? `<rect x="0" y="0" width="${Math.max(0, Math.min(W, opts.at))}" height="${H}" class="rlDone"/>` +
        `<line x1="${opts.at}" y1="0" x2="${opts.at}" y2="${H}" class="rlHead"/>`
      : '';
  const box = el('div', { class: 'riffRoll' + (opts.cls ? ' ' + opts.cls : '') });
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${head}${lines.join(
    ''
  )}${rects.join('')}</svg>`;
  return box;
}
/* the notes so far, those still held running up to now */
const liveNotes = at => [
  ...RIFF.notes,
  ...Object.entries(RIFF.held).map(([n, h]) => ({ s: h.s, l: Math.max(0.35, at - h.s), n: +n, open: true }))
];
/** What the recording is doing now: {big, line, cls} for the card and the badge. */
function now() {
  const h = heard(),
    tn = trackName(RIFF.t);
  if (RIFF.state === 'wait') {
    const beats = Math.max(1, Math.ceil((RIFF.start - h) / 8));
    /* the beats left all the way down (a two-bar count-in is 8 of them); before the count-in's own bars
       start (the wait to the next bar line), "…" */
    const inCount = beats <= countBars() * 4 || beats <= 4;
    return {
      big: inCount ? String(beats) : '…',
      line: inCount
        ? 'Get ready: ' +
          (RIFF.dub ? 'overdubbing ' : 'recording ') +
          tn +
          ' in ' +
          beats +
          (beats > 1 ? ' beats' : ' beat')
        : 'Count-in: recording ' + tn + ' starts soon',
      badge: 'REC in ' + Math.min(beats, 99),
      cls: 'wait'
    };
  }
  if (RIFF.state === 'rec') {
    /* an open (Auto) loop goes on past its planned bars until you close it: its own count, no "of" */
    const nb = recBars(),
      played = Math.floor((h - RIFF.start) / 32) + 1,
      bar = RIFF.open ? played : Math.min(nb, played);
    return {
      big: '●',
      line:
        (RIFF.dub ? 'Overdubbing ' : 'Recording ') +
        tn +
        ': bar ' +
        Math.max(1, bar) +
        (RIFF.open ? ' (tap its pad, or Stop, to close the loop)' : ' of ' + nb),
      badge:
        (RIFF.dub ? '● DUB ' : '● REC ') +
        (RIFF.t >= 0 ? S.tracks[RIFF.t].name + ' ' : '') +
        Math.max(1, bar) +
        (RIFF.open ? '' : '/' + nb),
      cls: 'rec'
    };
  }
  return null;
}

/* the moving parts (count-down, playhead, notes, badge), each animation frame while something moves */
let raf = 0;
const views = new Set();
function animate() {
  if (raf || typeof requestAnimationFrame !== 'function') return;
  raf = requestAnimationFrame(frame);
}
function frame() {
  raf = 0;
  for (const v of views) v();
  badge();
  if (RIFF.state !== 'off' || RIFF.cued.length || takesPlaying()) animate();
}
const takesPlaying = () => lvOn() && kept.some(f => riffPlaying(f.track) === f.id);
/** The REC badge in the Now playing box (live/ui.js makes #lvRecBadge): click it for the panel. */
function badge() {
  const b = document.getElementById('lvRecBadge');
  if (!b) return;
  const n = now();
  b.hidden = !n;
  if (!n) return;
  b.textContent = n.badge;
  b.className = 'lvRecBadge ' + n.cls;
}
/** Open the Loop rec panel and bring it into view (the badge's click). */
export function riffShow() {
  const d = document.getElementById('lvF-loops');
  if (!d) return;
  d.open = true;
  d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

const trackOpts = () => [
  [-1, 'The track I play'],
  ...S.tracks.map((tr, t) => [t, tr.name]).filter(([t]) => S.tracks[t].type === 'tone' && devOn(t))
];
const sel = (label, val, opts, on, disabled) =>
  el(
    'label',
    { class: 'lvf' },
    label,
    el(
      'select',
      { 'aria-label': label, disabled: !!disabled, onchange: e => on(e.target.value) },
      ...opts.map(([v, l]) => el('option', { value: v, selected: String(v) === String(val) }, l))
    )
  );
const btn = (label, fn, title, cls) =>
  el('button', { type: 'button', class: 'btn sm' + (cls ? ' ' + cls : ''), title: title || '', onclick: fn }, label);
const bars = n => n + (n > 1 ? ' bars' : ' bar');
let optsOpen = false,
  histOpen = false;

/**
 * The Loop rec panel: choices, ● Rec, the recording as it happens, the take just made, and the takes.
 * LoopCompose (live/loop-compose.js, which builds the panel) adds to it through `ext`: options(going) more
 * rows of choices, rec() the ● Rec button's {label, title, fn, hint} when it takes the recording over,
 * takeActs(take) more buttons on a take's card, info() what it is doing, listen(fn) its changes.
 */
export function riffPanel(ext = {}) {
  const box = el('div', { class: 'riffPanel' }),
    /* the loop pads (live/looper.js, through LoopCompose's panel), drawn once: they redraw themselves */
    pads = ext.pads ? ext.pads() : null;
  let card = null,
    strip = null,
    fill = null,
    status = null,
    big = null;
  /* the parts that move, redrawn each frame while recording */
  const tick = () => {
    if (!box.isConnected || !strip) return;
    const n = now();
    if (!n) return;
    const h = heard(),
      at = (h - RIFF.start) / 2;
    big.textContent = n.big;
    status.textContent = n.line;
    card.className = 'riffCard ' + n.cls;
    if (n.cls === 'wait') {
      /* the count-down fills towards the start */
      const span = Math.max(1, RIFF.start - RIFF.from);
      fill.style.width = Math.min(100, Math.max(0, ((h - RIFF.from) / span) * 100)) + '%';
    } else fill.style.width = '100%';
    if (RIFF.state === 'rec' || RIFF.dirty) {
      RIFF.dirty = false;
      const nb = recBars(),
        under = RIFF.dub && FACMAP.get(RIFF.dub) ? FACMAP.get(RIFF.dub).notes : [];
      strip.replaceChildren(
        roll([...under, ...liveNotes(Math.max(0, at))], nb, { at: RIFF.state === 'rec' && !RIFF.dub ? at : null })
      );
    }
  };
  whileShown(views, tick, box);
  const draw = () => {
    const going = RIFF.state !== 'off';
    /* the choices, out of the way under ⚙ (open while you set them) */
    const opts = el(
      'details',
      {
        class: 'riffOpts',
        open: optsOpen,
        ontoggle: e => (optsOpen = e.target.open)
      },
      el(
        'summary',
        /* kept at once (the toggle event comes later, after a redraw may have built the panel again) */
        { onclick: e => ((optsOpen = !e.currentTarget.parentElement.open), reveal(e)) },
        '⚙ ' +
          [
            RIFF.bars ? bars(RIFF.bars) : 'Auto length',
            RIFF.quant === 'off' ? 'not quantized' : 'quantize ' + RIFF.quant.replace('t', 'T'),
            RIFF.dubMode === 'replace' ? 'overdub replaces' : 'overdub adds'
          ].join(' · ')
      ),
      el(
        'div',
        { class: 'riffRow' },
        sel('Length', RIFF.bars, RIFF_LENGTHS, v => riffSet('bars', +v), going),
        sel('Quantize', RIFF.quant, RIFF_QUANT, v => riffSet('quant', v), going),
        sel('Overdub', RIFF.dubMode, RIFF_DUB, v => riffSet('dubMode', v), going)
      ),
      ...(ext.options ? ext.options(going) : [])
    );
    const more = [],
      own = (!going && ext.rec && ext.rec()) || null;
    /* idle: ● Rec and where it will listen; going: the count-down or the recording; done: the take */
    card = strip = fill = status = big = null;
    let main;
    if (going) {
      big = el('b', { class: 'riffBig', 'aria-live': 'polite' });
      status = el('span', { class: 'riffStat', 'aria-live': 'polite' });
      fill = el('i');
      strip = el('div', { class: 'riffStrip' });
      card = el(
        'div',
        { class: 'riffCard' },
        el('div', { class: 'riffTop' }, big, status),
        el('div', { class: 'riffCount' }, fill),
        strip,
        RIFF.miss >= 0
          ? el(
              'p',
              { class: 'riffWarn' },
              `You played on ${S.tracks[RIFF.miss].name}, but this records ${trackName(RIFF.t)}: select ${trackName(
                RIFF.t
              )} on the MC-707 (or record to "The track I play").`
            )
          : null,
        el(
          'div',
          { class: 'riffRow' },
          RIFF.state === 'rec'
            ? btn('■ Stop', riffStopEarly, 'End the recording now and keep what you played', 'on')
            : null,
          btn('Cancel', riffCancel, 'Throw this recording away')
        )
      );
      main = card;
    } else {
      /* the take's card: a take that waits for ▶ Play, or one you opened (its pad's ⋯, or History); a loop
         playing on its pad needs none */
      const lastF = RIFF.last && FACMAP.get(RIFF.last),
        last = lastF && (RIFF.card || riffPlaying(lastF.track) !== lastF.id) ? lastF : null;
      const hint =
        (own ? own.hint : lvOn() ? 'Records from the next bar. ' : 'Starts the jam, then records after a bar. ') +
        (RIFF.track >= 0
          ? `Play ${trackName(RIFF.track)} on a keyboard, or on the MC-707 with ${trackName(RIFF.track)} selected.`
          : 'Play any melody track on the MC-707, or a keyboard.');
      const rec = el(
        'button',
        {
          type: 'button',
          class: 'btn riffBtn',
          title: (own ? own.title + '. ' : '') + hint,
          onclick: () => (own ? own.fn() : riffArm())
        },
        own ? own.label : '● Rec'
      );
      main = el(
        'div',
        {},
        el(
          'div',
          { class: 'riffRow' },
          rec,
          sel('Record to', RIFF.track, trackOpts(), v => riffSet('track', +v), going),
          /* (LoopCompose's: what its ● Rec will do) */
          own ? el('span', { class: 'hint riffStat' }, own.hint) : null
        ),
        last
          ? el(
              'div',
              { class: 'riffCard done' },
              el(
                'div',
                { class: 'riffTop' },
                el('b', { class: 'riffBig' }, '✓'),
                el(
                  'span',
                  { class: 'riffStat' },
                  `${last.name} is ready: ${(last.clean || last.notes).length} notes on ${trackName(last.track)}, ${bars(last.bars)}` +
                    (riffDubs(last) ? ', ' + (riffDubs(last) + 1) + ' layers' : '') +
                    '. ' +
                    (riffPlaying(last.track) === last.id ? 'Playing in the set.' : 'The set is unchanged.')
                )
              ),
              roll(last.notes, last.bars),
              el(
                'div',
                { class: 'riffRow' },
                takeBtn(last),
                btn('↺ Again', () => riffArm(), 'Record it again (this take stays in the list)'),
                btn('✕ Discard', () => riffDelete(last.id), 'Throw this take away'),
                RIFF.card ? btn('Hide', () => ((RIFF.card = false), changed()), 'Close this card') : null
              ),
              el(
                'div',
                { class: 'riffRow riffMore' },
                btn(
                  '＋ Overdub',
                  () => riffDub(last.id),
                  riffPlaying(last.track) === last.id
                    ? 'Play over the take for one time round, from the next bar: what you play is added as a layer'
                    : '▶ Play the take first, then add layers over it'
                ),
                (last.layers || []).length
                  ? btn('↶ Undo layer', () => riffUndoLayer(last.id), 'Take the last layer off')
                  : null,
                sel(
                  'Vary',
                  last.vary || 0,
                  [
                    [0, 'As played'],
                    [1, 'A little'],
                    [2, 'More']
                  ],
                  v => riffVary(last.id, +v)
                ),
                btn('½×', () => riffSpeed(last.id, 0.5), 'Half speed: the take twice as long (up to 8 bars)'),
                btn('2×', () => riffSpeed(last.id, 2), 'Double speed: the take played twice in its length'),
                btn(
                  '⤓ My patterns',
                  () => riffSaveMine(last.id),
                  'Keep it in My patterns, for Song Mode and every song'
                ),
                ...(ext.takeActs ? ext.takeActs(last) : [])
              )
            )
          : null
      );
    }
    const takes = riffTakes().slice(0, 8);
    box.replaceChildren(
      ...(pads ? [pads] : []),
      opts,
      ...more,
      main,
      ...[ext.info ? ext.info() : null].filter(Boolean),
      el(
        'details',
        { class: 'riffHist', open: histOpen, ontoggle: e => (histOpen = e.target.open) },
        el(
          'summary',
          { class: 'riffH', onclick: e => ((histOpen = !e.currentTarget.parentElement.open), reveal(e)) },
          'History · ' + riffTakes().length + (riffTakes().length === 1 ? ' take' : ' takes')
        ),
        takes.length
          ? el(
              'ul',
              { class: 'riffTakes', 'aria-label': 'Takes' },
              ...takes.map(f => {
                const on = riffPlaying(f.track) === f.id,
                  keptHere = riffKept(f.id);
                return el(
                  'li',
                  { class: (on ? 'on' : '') + (f.id === RIFF.last ? ' last' : '') },
                  el(
                    'div',
                    {
                      class: 'riffName',
                      role: 'button',
                      tabindex: 0,
                      title: 'Show this take’s card: overdub, vary, speed and save it',
                      onclick: () => ((RIFF.last = f.id), (RIFF.card = true), changed())
                    },
                    el('b', {}, f.name),
                    el('span', { class: 'hint' }, trackName(f.track) + ' · ' + bars(f.bars) + (on ? ' · playing' : ''))
                  ),
                  roll(f.notes, f.bars, { cls: 'mini' }),
                  el(
                    'div',
                    { class: 'riffActs' },
                    el(
                      'select',
                      {
                        class: 'riffQ',
                        'aria-label': 'Quantize ' + f.name,
                        title: 'Quantize this take (from the notes as you played them)',
                        onchange: e => riffRequant(f.id, e.target.value)
                      },
                      ...RIFF_QUANT.map(([v, l]) =>
                        el('option', { value: v, selected: v === (f.q || 'off') }, l.replace(' triplets', 'T'))
                      )
                    ),
                    takeBtn(f),
                    btn(
                      '★',
                      () => riffKeep(f.id),
                      keptHere ? 'This scene keeps it: click to let it go' : 'This scene keeps it',
                      keptHere ? 'on' : ''
                    ),
                    btn('✕', () => riffDelete(f.id), 'Delete this take')
                  )
                );
              })
            )
          : el('p', { class: 'hint' }, 'No takes yet: tap a loop pad, or ⟲ Capture what you just played.')
      )
    );
    tick();
  };
  draw();
  riffOnChange(draw, box);
  if (ext.listen) ext.listen(draw, box);
  return box;
}
/* ▶ Play / ■ Back for a take, or what it is waiting for */
function takeBtn(f) {
  const on = riffPlaying(f.track) === f.id,
    cued = RIFF.cued.find(c => c.t === f.track && (c.id === f.id || (on && c.id === null)));
  if (cued) return btn('Next bar…', () => {}, 'It changes on the next bar', 'wait');
  return on
    ? btn(
        '■ Back',
        () => riffBack(f.track),
        'Take it off: the part of the scene playing then comes back, from the next bar',
        'on'
      )
    : btn(
        '▶ Play',
        () => riffPlay(f.id),
        'Play this take on ' +
          trackName(f.track) +
          ' from the next bar. It stays there through scene changes and auto-pilot until ■ Back'
      );
}
/** Settings › Loop rec: count-in, the track while recording, play straight away, and tidying the takes. */
export function riffSettings() {
  const check = (label, k, title) =>
    el(
      'label',
      { class: 'lvf', title: title || '' },
      el('input', { type: 'checkbox', checked: !!RIFF[k], onchange: e => riffSet(k, e.target.checked) }),
      label
    );
  return el(
    'div',
    {},
    el(
      'div',
      { class: 'lvrow' },
      sel('Recording starts', RIFF.count, RIFF_COUNT, v => riffSet('count', v)),
      check(
        'Quiet the track while recording',
        'quiet',
        'The set’s own part on the track you record to stops while you record'
      ),
      check('Click the count-in', 'click', 'The beats click (the metronome’s sound) until recording starts'),
      check('Play a take straight away', 'auto', 'Otherwise a take waits until you press ▶ Play')
    ),
    el(
      'div',
      { class: 'lvrow' },
      el('button', { type: 'button', class: 'btn sm', onclick: riffDeleteUnused }, 'Delete the takes no scene keeps')
    ),
    el(
      'p',
      { class: 'hint' },
      'Recording always starts on a bar line at least two beats away, plus the count-in’s bars; from a stopped jam it starts the jam, and its first bar counts in. Takes are kept between sessions; a scene that keeps one (★) still has it next time.'
    )
  );
}
