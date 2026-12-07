// The notes in the MC-707's clips (its sequencer), read over SysEx. Roland never documented this; the
// layout is Ada Locriana's (github.com/Locriana/mctools_seq, MIT licence), found on an MC-707:
//
//   clip descriptor  20 00 00 00 for track 1 clip 1; each clip 08 00 00 further on, skipping addresses
//                    with a byte of 80 or more (so a track's 16 clips end before the next track's)
//   + 02 00 00       step settings: step size (0 1/8, 1 1/16, 2 1/32, 3 1/4T, 4 1/8T, 5 1/16T), then the
//                    number of steps (1-128) as two half-bytes
//   + 03 00 00       the steps, 01 00 apart; in each step up to 16 notes, slot by slot:
//                    +10/+20 pitch (two half-bytes each, FF = empty), +30 velocity,
//                    +40/+50 start in hundredths of a step (two half-bytes, signed, -50..99),
//                    +60 end in hundredths (100 = it carries on into the next step), +70 substep (0-4)
//
// A note longer than a step is stored again in each step it covers (end 100 in every step but the
// last), and a step's notes sit in its lowest slots, each pitch once.
//
// Reading puts a clip in My patterns. Writing puts a pattern into an EMPTY clip only (it reads the clip
// first and refuses one with notes), then reads it back to check. Nothing is kept on the MC-707 until
// its project is saved there.
//
// Owns: localStorage 'mc707-clip-reads' (which My pattern each clip was last read into).
// Reads: S (the drum map), DEV.
import { $, el, toast } from '../core/dom.js';
import { askDlg } from '../ui/dialogs.js';
import { hooks } from '../core/hooks.js';
import { BUSY, S } from '../core/state.js';
import { TR, stopAll } from '../services/transport.js';
import { DEVS, DEV, devNum } from '../core/device.js';
import { userById, userSave } from '../library/user-lib.js';
import { ZX, devTrack, hexAddr, lin, zxConnect, zxFlush, zxRead, zxWrite } from './zc-sysex.js';
import { SCENES, sceneName, songSections, writeScenes } from './zc-scenes.js';

/* the first clip of each device track, packed as Roland writes addresses */
const CLIP1 = [0x20000000, 0x21080000, 0x22100000, 0x23180000, 0x24200000, 0x25280000, 0x26300000, 0x27380000];
/** App steps (16ths) per clip step, by the clip's step size: 1/8, 1/16, 1/32, 1/4T, 1/8T, 1/16T. */
export const STEP_SIZES = [2, 1, 0.5, 8 / 3, 4 / 3, 2 / 3];
export const STEP_NAMES = ['1/8', '1/16', '1/32', '1/4T', '1/8T', '1/16T'];
const EMPTY = 0xff,
  NONE = Array(16).fill(15);

/** A clip's descriptor, packed (0x20080000): device track d (0-7), clip k (0-15). */
export function clipPacked(d, k) {
  let a = CLIP1[d];
  for (let i = 0; i < k; i++) {
    a += 0x80000;
    while (a & 0x80808080) a += 0x80000;
  }
  return a;
}
/** Linear addresses for app track t, clip k: the descriptor, the step settings and step s's notes. */
export const clipAddr = (t, k) => lin(clipPacked(devTrack(t), k));
export const paramAddr = (t, k) => lin(clipPacked(devTrack(t), k) + 0x20000);
export const stepAddr = (t, k, s) => lin(clipPacked(devTrack(t), k) + 0x30000 + s * 0x100);

/* two half-bytes per value */
const pairs = (b, signed) => {
  const out = [];
  for (let i = 0; i + 1 < b.length; i += 2) {
    const v = ((b[i] & 15) << 4) | (b[i + 1] & 15);
    out.push(signed && v > 127 ? v - 256 : v);
  }
  return out;
};
/** The step settings: {size (0-5), steps (1-128)}, or null when they make no sense. */
export function decodeParams(b) {
  if (!b || b.length < 3) return null;
  const size = b[0],
    steps = ((b[1] & 15) << 4) | (b[2] & 15);
  return size >= 0 && size < STEP_SIZES.length && steps >= 1 && steps <= 128 ? { size, steps } : null;
}
/**
 * One step's note slots from its fields (each 16 bytes as the MC-707 sends them; missing ones empty).
 * @returns {{note:number, vel:number, start:number, end:number, sub:number}[]} only the filled slots
 */
export function decodeStep(f) {
  /* a half that did not come stays eight empty slots, so the slots keep their places */
  const notes = [...pairs(f.lo || NONE), ...pairs(f.hi || NONE)];
  const starts = [...pairs(f.startLo || NONE.map(() => 0), true), ...pairs(f.startHi || NONE.map(() => 0), true)];
  const out = [];
  notes.forEach((note, i) => {
    if (note === EMPTY || note > 127) return;
    out.push({
      note,
      vel: (f.vel && f.vel[i]) || 80,
      start: starts[i] || 0,
      end: f.end && f.end[i] != null ? f.end[i] : 80,
      sub: (f.sub && f.sub[i]) || 0
    });
  });
  return out;
}
/**
 * Join the steps' slots into notes: a slot ending at 100 carries on in the next step's slot with the
 * same pitch. Lengths are in hundredths of a step.
 * @param {ReturnType<typeof decodeStep>[]} steps
 * @returns {{step:number, note:number, vel:number, start:number, len:number, sub:number}[]}
 */
export function joinNotes(steps) {
  const used = steps.map(s => s.map(() => false)),
    out = [];
  steps.forEach((slots, si) => {
    slots.forEach((c, ci) => {
      if (used[si][ci]) return;
      used[si][ci] = true;
      let len = c.end < 100 ? Math.max(1, c.end - c.start) : 100 - c.start;
      let at = si + 1,
        on = c.end >= 100;
      while (on && at < steps.length) {
        const j = steps[at].findIndex((x, xi) => x.note === c.note && !used[at][xi]);
        if (j < 0) break;
        used[at][j] = true;
        const x = steps[at][j];
        if (x.end >= 100) len += 100;
        else {
          len += x.end;
          on = false;
        }
        at++;
      }
      out.push({ step: si, note: c.note, vel: c.vel, start: c.start, len, sub: c.sub });
    });
  });
  return out;
}
const BARS = [1, 2, 4, 8, 16, 32];
/**
 * The clip's notes as an app pattern (16ths). Drum notes become lanes through the song's drum map;
 * notes the map has no lane for are left out and counted.
 * @returns {{pattern: import('../core/types.js').Pattern, dropped: number}}
 */
export function toPattern(notes, params, type, name) {
  const k = STEP_SIZES[params.size],
    total = params.steps * k,
    bars = BARS.find(b => b * 16 >= total - 1e-6) || 32;
  let dropped = 0;
  const out = [];
  for (const x of notes) {
    const n = type === 'drum' ? S.drumMap.indexOf(x.note) : x.note;
    if (n < 0) {
      dropped++;
      continue;
    }
    const s = Math.round((x.step + x.start / 100) * k * 1000) / 1000;
    if (s < 0 || s >= bars * 16) continue;
    const l = Math.max(0.05, Math.round((x.len / 100) * k * 1000) / 1000),
      v = Math.max(1, Math.min(127, x.vel)),
      hits = SUB_HITS[x.sub];
    /* a roll's hits, or a flam's grace note, back as notes */
    if (hits)
      for (let j = 0; j < hits; j++) {
        const sj = Math.round((s + (j * k) / hits) * 1000) / 1000;
        /* (a roll on the last step, pushed late, would run past the end) */
        if (sj < bars * 16) out.push({ s: sj, l: Math.min(l, k / hits), n, v });
      }
    else {
      if (x.sub === SUB.flam && s - 0.1 * k >= 0)
        out.push({ s: Math.round((s - 0.1 * k) * 1000) / 1000, l: 0.1 * k, n, v: Math.max(1, Math.round(v * 0.6)) });
      out.push({ s, l, n, v });
    }
  }
  out.sort((a, b) => a.s - b.s || a.n - b.n);
  return {
    pattern: { id: '', name, type, bars, notes: out, role: type === 'drum' ? 'Full kit' : '' },
    dropped
  };
}

/* a read: the bytes, or null when the MC-707 sent nothing usable */
const read = async (l, n, ms) => {
  const r = await zxRead(l, n, ms, true);
  return Array.isArray(r) ? r : null;
};
/* when a read fails: the messages that went back and forth, to see what the MC-707 answered (and
   copied, to paste into a problem report) */
async function showWhy(why, t, k) {
  const lines = ZX.log.slice(0, 12).reverse();
  const text =
    why +
    '. Asked for track ' +
    devNum(t) +
    ' clip ' +
    (k + 1) +
    ' at ' +
    hexAddr(paramAddr(t, k)) +
    ' (step settings) and ' +
    hexAddr(stepAddr(t, k, 0)) +
    ' (step 1). The last SysEx messages (→ sent, ← received):\n' +
    (lines.length ? lines.join('\n') : '(none)');
  if (await askDlg({ title: 'Reading the clip’s notes did not work', text, ok: 'Copy and close', cancel: 'Close' }))
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied: paste it into a problem report');
    } catch (e) {}
}
/**
 * Read clip k of app track t from the MC-707 (read-only).
 * @param {(done:number, of:number) => void} [onStep] progress
 * @returns {Promise<{ok:true, params, notes, name:string} | {ok:false, why:string}>}
 */
export async function readClip(t, k, onStep) {
  if (!(await zxConnect()))
    return { ok: false, why: 'The MC-707 is not connected (or MIDI with SysEx is not allowed)' };
  /* the step settings answer with 3 bytes (seen on an MC-707: 01 01 00 = 16 steps of 1/16) */
  const params = decodeParams(await read(paramAddr(t, k), 3, 600));
  if (!params) return { ok: false, why: 'The MC-707 did not answer for that clip' };
  const nm = await read(clipAddr(t, k), 16, 400);
  const name = nm ? String.fromCharCode(...nm.map(c => (c >= 32 && c < 127 ? c : 32))).trim() : '';
  const steps = [];
  for (let s = 0; s < params.steps; s++) {
    const a = stepAddr(t, k, s);
    /* some steps answer for the first 8 slots only: the rest then count as empty */
    const lo = await read(a + 0x10, 16, 300),
      hi = await read(a + 0x20, 16, 200);
    if (s === 0 && !lo) return { ok: false, why: 'The MC-707 did not send the clip’s notes' };
    const f = { lo, hi };
    if ([...pairs(lo || NONE), ...pairs(hi || NONE)].some(n => n !== EMPTY)) {
      f.vel = await read(a + 0x30, 16, 300);
      f.startLo = await read(a + 0x40, 16, 300);
      f.startHi = await read(a + 0x50, 16, 200);
      f.end = await read(a + 0x60, 16, 300);
      f.sub = await read(a + 0x70, 16, 300);
    }
    steps.push(decodeStep(f));
    if (onStep) onStep(s + 1, params.steps);
  }
  return {
    ok: true,
    params,
    notes: joinNotes(steps),
    name: name || 'Track ' + devNum(t) + ' clip ' + (k + 1),
    /* how many name bytes the MC-707 sent: the name field's length, for writing a name */
    nameLen: nm ? nm.length : 0
  };
}

/**
 * Whether clip k of app track t holds notes (read-only): its name and whether any step has a note,
 * stopping at the first. Quicker than readClip for checking which clips are free.
 * @returns {Promise<{ok:true, notes:boolean, name:string} | {ok:false, why:string}>}
 */
export async function clipHasNotes(t, k) {
  if (!(await zxConnect()))
    return { ok: false, why: 'The MC-707 is not connected (or MIDI with SysEx is not allowed)' };
  const params = decodeParams(await read(paramAddr(t, k), 3, 600));
  if (!params) return { ok: false, why: 'The MC-707 did not answer for that clip' };
  const nm = await read(clipAddr(t, k), 16, 400);
  const name = nm ? String.fromCharCode(...nm.map(c => (c >= 32 && c < 127 ? c : 32))).trim() : '';
  for (let s = 0; s < params.steps; s++) {
    const a = stepAddr(t, k, s),
      lo = await read(a + 0x10, 16, 300),
      hi = await read(a + 0x20, 16, 200);
    if ([...pairs(lo || NONE), ...pairs(hi || NONE)].some(n => n !== EMPTY)) return { ok: true, notes: true, name };
  }
  return { ok: true, notes: false, name };
}

let busy = false;
/**
 * Read clip k of app track t from the MC-707 into My patterns (the clips screen's READ NOTES).
 * Nothing is sent to the MC-707 but read requests.
 */
export async function clipNotesToMine(t, k) {
  if (busy) return;
  busy = true;
  const where = 'track ' + devNum(t) + ' clip ' + (k + 1);
  toast('Reading the notes in ' + where + '…');
  try {
    const r = await readClip(t, k, (d, n) => {
      if (d % 8 === 0 && d < n) toast('Reading the notes in ' + where + '… step ' + d + ' of ' + n);
    });
    if (!r.ok) return showWhy(r.why, t, k);
    if (!r.notes.length) return toast('No notes in ' + where);
    const type = S.tracks[t].type === 'drum' ? 'drum' : 'tone';
    const { pattern, dropped } = toPattern(r.notes, r.params, type, r.name);
    if (!pattern.notes.length)
      return toast('None of the notes in ' + where + ' are on a drum lane here (see the drum map)');
    /* a clip read again replaces the copy it was read into before (if that is still in My patterns) */
    const reads = readsMap(),
      before = reads[t + ':' + k] && userById(reads[t + ':' + k]) ? reads[t + ':' + k] : undefined;
    const id = userSave(pattern, before);
    if (!id) return toast('Could not save: the browser storage is full');
    reads[t + ':' + k] = id;
    keepReads(reads);
    hooks.renderAll();
    toast(
      'Read ' +
        pattern.notes.length +
        ' notes from ' +
        where +
        ' (' +
        r.params.steps +
        ' steps of ' +
        STEP_NAMES[r.params.size] +
        ') into My patterns as “' +
        pattern.name +
        '”' +
        (dropped ? '. ' + dropped + ' drum notes had no lane' : '')
    );
  } finally {
    busy = false;
  }
}

/* which My pattern each clip was last read into, by 't:k' */
function readsMap() {
  try {
    return JSON.parse(localStorage.getItem('mc707-clip-reads') || '{}') || {};
  } catch (e) {
    return {};
  }
}
function keepReads(m) {
  try {
    localStorage.setItem('mc707-clip-reads', JSON.stringify(m));
  } catch (e) {}
}

/* ---- writing ---- */
/** The most steps a clip holds (8 bars of 16ths, or 16 bars of 8ths). */
export const MAX_STEPS = 128;
/**
 * A pattern as clip steps, 1/16 up to 8 bars and 1/8 up to 16: the step slots the MC-707 keeps (lowest
 * slots first, each pitch once per step, long notes tied across steps). Drum lanes become notes through
 * the song's drum map. In 1/8 steps two notes of one pitch in the same step cannot both go in.
 * @returns {{steps:number, size:number, slots:{note,vel,start,end,sub}[][], skipped:number} | {error:string}}
 */
/* the MC-707's sub steps (+70 in a step), from Roland's MV-1 database: 1/2, 1/3 and 1/4 play the note two,
   three or four times across its step; FLAM puts a grace note just before it */
export const SUB = { half: 1, third: 2, quarter: 3, flam: 4 };
const SUB_HITS = { 1: 2, 2: 3, 3: 4 };
/**
 * A step holds each pitch once, so a roll (the same note two, three or four times, evenly, inside one
 * step) becomes one note with a sub step, and a grace note just before a hit becomes the hit's FLAM.
 * k is the step size in 16ths. Returns the notes, with sub on the ones that stand for a roll or flam.
 */
function ratchets(notes, k) {
  const near = (a, b) => Math.abs(a - b) < 0.06;
  const groups = new Map();
  for (const x of notes) {
    /* the step a note is in (a note a hair before a step line, from rounding 16ths into triplets, counts as on it) */
    const key = x.n + ':' + Math.floor(x.s / k + 0.02);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }
  const out = [],
    gone = new Set();
  for (const g of groups.values()) {
    if (g.length < 2 || g.length > 4) continue;
    const f = Math.floor(g[0].s / k + 0.02),
      offs = g.map(x => x.s / k - f),
      n = g.length;
    if (!offs.every((o, i) => near(o, i / n))) continue;
    g.forEach(x => gone.add(x));
    out.push({ s: f * k, l: Math.min(...g.map(x => x.l)), n: g[0].n, v: Math.max(...g.map(x => x.v)), sub: n - 1 });
  }
  const rest = notes.filter(x => !gone.has(x));
  /* a flam: the same note a fifth of a step or less before another */
  const grace = new Set(),
    hit = new Set();
  rest.forEach((x, i) => {
    const y = rest.slice(i + 1).find(z => z.n === x.n && z.s > x.s);
    if (y && (y.s - x.s) / k <= 0.2 && !grace.has(x) && !hit.has(x)) {
      grace.add(x);
      hit.add(y);
    }
  });
  return [...out, ...rest.filter(x => !grace.has(x)).map(x => (hit.has(x) ? { ...x, sub: SUB.flam } : x))].sort(
    (a, b) => a.s - b.s || a.n - b.n
  );
}
/* step sizes to try, in order: a pattern whose notes all sit on one of these grids is written in it, so
   triplets (an arp in 16th triplets, say) land exactly on steps instead of off them */
const GRIDS = [1, 5, 0, 4];
/** The clip step size for pattern p: the first grid every note starts on that fits 128 steps, else 1/16
    up to 8 bars and 1/8 up to 16. */
export function stepSize(p) {
  const on = k => p.notes.every(x => Math.abs(x.s / k - Math.round(x.s / k)) < 0.02);
  for (const size of GRIDS) {
    const k = STEP_SIZES[size],
      steps = (p.bars * 16) / k;
    if (Math.abs(steps - Math.round(steps)) < 1e-6 && steps <= MAX_STEPS && on(k)) return size;
  }
  return p.bars * 16 <= MAX_STEPS ? 1 : 0;
}
/**
 * The pattern in one step size: the notes in their steps, each kept off the grid by its start. Where the
 * MC-707 can't take a note as it is, the closest it can: a note that starts while the same pitch is still
 * held cuts the held one short (a synth retriggers it the same way), and two hits of one pitch on the same
 * spot (two drum lanes on one MIDI note) become one, the louder. Only a second hit of a pitch inside one
 * step, at a different moment, can't go in: those are lost, and counted.
 */
export function encodeAt(p, type, size) {
  const k = STEP_SIZES[size],
    steps = Math.round((p.bars * 16) / k);
  const slots = Array.from({ length: steps }, () => []);
  let skipped = 0,
    merged = 0,
    cut = 0,
    id = 0;
  /* what did not fit, and why: [time in 16ths, note, reason] */
  const lost = [];
  const notes = ratchets(
    [...p.notes].sort((a, b) => a.s - b.s || a.n - b.n),
    k
  );
  /* a held note's entries in the steps after its first, so a retrigger can cut it */
  const tail = (from, nid) => {
    for (let i = from; i < steps; i++) {
      const j = slots[i].findIndex(y => y.id === nid);
      if (j < 0) break;
      slots[i].splice(j, 1);
    }
    const before = slots[from - 1] && slots[from - 1].find(y => y.id === nid);
    if (before) before.end = Math.min(before.end, 99);
  };
  /* the steps a pitch has a note right on, so a note half way between two steps can take the one that
     stays free */
  const pitch = x => (type === 'drum' ? S.drumMap[x.n] : x.n),
    onStep = new Set();
  for (const x of notes) {
    const q = x.s / k;
    if (Math.abs(q - Math.round(q)) < 0.02) onStep.add(pitch(x) + ':' + Math.round(q));
  }
  for (const x of notes) {
    const note = pitch(x);
    if (!(note >= 0 && note <= 127)) {
      skipped++;
      lost.push([x.s, x.n, 'nomap']);
      continue;
    }
    /* a note goes in its nearest step, moved early or late by its start (-50 to 49 hundredths), the
       way the MC-707 keeps a note off the grid; past the last step it stays in the last one, late */
    const pos = x.s / k;
    let at = Math.round(pos + 0.02);
    /* half way, and the later step is taken by a note of this pitch right on it: the earlier step, late */
    if (
      Math.abs(pos - Math.floor(pos) - 0.5) < 0.02 &&
      onStep.has(note + ':' + at) &&
      !onStep.has(note + ':' + (at - 1))
    )
      at--;
    if (at >= steps) at = Math.floor(pos + 1e-6);
    let start = Math.round((pos - at) * 100);
    if (start >= 100) (at++, (start = 0));
    if (at < 0 || at >= steps) {
      skipped++;
      lost.push([x.s, note, 'outside']);
      continue;
    }
    /* the pitch already at that spot in its nearest step: the neighbouring step can hold the note too,
       within the start's range (half a step early to nearly a step late) */
    const busy = i => slots[i] && slots[i].some(z => z.note === note && z.head),
      /* (a step holding this pitch at all, a held note's tail included: a step has each pitch once) */
      has = i => slots[i] && slots[i].some(z => z.note === note);
    if (busy(at) && !slots[at].some(z => z.note === note && z.start === start)) {
      const y = slots[at].find(z => z.note === note && z.head);
      if (start < 0 && at > 0 && start + 100 <= 99 && !has(at - 1)) (at--, (start += 100));
      else if (start > 0 && at + 1 < steps && start - 100 >= -50 && !has(at + 1)) (at++, (start -= 100));
      else if (y.start < 0 && y.end < 100 && at > 0 && !has(at - 1) && slots[at - 1].length < 16) {
        /* the note already there sits half a step early and is short: it moves to the step before, late by
           as much, which leaves this step to the new note */
        slots[at].splice(slots[at].indexOf(y), 1);
        y.start += 100;
        y.end = Math.min(99, y.end + 100);
        slots[at - 1].push(y);
      }
    }
    const vel = Math.max(1, Math.min(127, Math.round(x.v || 100)));
    const nid = ++id;
    let left = Math.max(1, Math.round(((x.l || 0.8) / k) * 100)),
      first = true,
      prev = null;
    /* early and over before its step starts: it is a late note in the step before (an end is never below 0) */
    if (start < 0 && start + left < 0 && at > 0 && !has(at - 1) && slots[at - 1].length < 16) (at--, (start += 100));
    while (left > 0 && at < steps) {
      const room = 100 - start,
        tie = left > room;
      const c = {
        note,
        vel,
        start,
        end: tie ? 100 : Math.max(0, Math.min(99, start + left)),
        sub: first ? x.sub || 0 : 0,
        id: nid
      };
      const s = slots[at];
      let y = s.find(z => z.note === note);
      if (y && first) {
        if (!y.head) {
          /* the same pitch still held from an earlier note: that one stops here, this one plays */
          tail(at, y.id);
          cut++;
          y = null;
        } else if (y.start === start) {
          /* the same pitch at the same moment: one hit, the louder */
          y.vel = Math.max(y.vel, vel);
          merged++;
          break;
        }
      }
      /* a full step, or this pitch already in it at another moment: the note is lost (its first step) or
         stops here (a held note running into the next one of its pitch) */
      if (s.length >= 16 || y) {
        if (first) {
          skipped++;
          lost.push([x.s, note, s.length >= 16 ? 'full' : 'twice']);
        }
        if (prev) prev.end = 99;
        prev = null;
        break;
      }
      if (first) c.head = true;
      s.push(c);
      prev = c;
      first = false;
      left -= room;
      start = 0;
      at++;
    }
    /* a note running past the clip's end stops on its last step */
    if (prev && prev.end >= 100) prev.end = 99;
  }
  /* each step's notes in its lowest slots, without the bookkeeping */
  for (const s of slots) for (const c of s) (delete c.id, delete c.head);
  return { steps, size, slots, skipped, lost, merged, cut };
}
/**
 * A pattern as clip steps (see encodeAt). Every step size that holds the pattern in 128 steps is tried,
 * and the one that keeps the most notes is used: the grid its notes sit on first (stepSize), so a pattern
 * that fits exactly is written exactly; a finer or triplet grid when that keeps notes the first would lose
 * (16th triplets over straight 16ths, say). Longer than 16 bars does not fit a clip.
 */
/** What a write left out, in words: how many notes, why, and where the first one was (bar.beat). */
export function lostText(r) {
  const l = r.lost || [],
    n = r.skipped || l.length;
  if (!n) return '';
  const why = {
    nomap: 'no drum note for its lane',
    outside: 'past the end',
    full: 'more than 16 notes at once',
    twice: 'the same note twice too close together for the clip’s steps'
  };
  const kinds = [...new Set(l.map(x => x[2]))].map(k => why[k] || k);
  const at = l.length ? Math.floor(l[0][0] / 16) + 1 + '.' + (Math.floor((l[0][0] % 16) / 4) + 1) : '';
  return (
    n +
    ' note' +
    (n === 1 ? '' : 's') +
    ' could not go in (' +
    (kinds.join(', ') || 'no room') +
    ')' +
    (at ? ', the first at bar ' + at : '')
  );
}
export function encodePattern(p, type) {
  const first = stepSize(p);
  if (Math.round((p.bars * 16) / STEP_SIZES[first]) > MAX_STEPS)
    return { error: 'An MC-707 clip holds up to 16 bars; this pattern is ' + p.bars };
  let best = encodeAt(p, type, first);
  if (!best.skipped) return best;
  for (const size of [1, 2, 5, 4, 0, 3]) {
    if (size === first) continue;
    const steps = (p.bars * 16) / STEP_SIZES[size];
    if (Math.abs(steps - Math.round(steps)) > 1e-6 || steps > MAX_STEPS) continue;
    const e = encodeAt(p, type, size);
    if (e.skipped < best.skipped) best = e;
    if (!best.skipped) break;
  }
  return best;
}
const nib = v => [((v & 0xff) >> 4) & 15, v & 15];
/** The 7 writes (offset, 16 bytes) that set one step's slots; empty slots as the MC-707 keeps them. */
export function stepWrites(slots) {
  const f = Array.from({ length: 16 }, (_, i) => slots[i] || null);
  return [
    [0x10, f.slice(0, 8).flatMap(c => nib(c ? c.note : EMPTY))],
    [0x20, f.slice(8).flatMap(c => nib(c ? c.note : EMPTY))],
    [0x30, f.map(c => (c ? c.vel : 0x50))],
    [0x40, f.slice(0, 8).flatMap(c => nib(c ? c.start : 0))],
    [0x50, f.slice(8).flatMap(c => nib(c ? c.start : 0))],
    [0x60, f.map(c => (c ? c.end : 0x50))],
    [0x70, f.map(c => (c ? c.sub : 0))]
  ];
}
/* the notes as the read gives them back, to compare */
const sig = notes =>
  notes
    .map(x => [x.step, x.note, x.start, x.len, x.vel, x.sub || 0].join(','))
    .sort()
    .join(' ');
/** The clip name bytes for a pattern name: printable ASCII, padded with spaces to the field's length. */
export const nameBytes = (s, n) =>
  Array.from({ length: n }, (_, i) => {
    /* accents off (Für shows as Fur, not F r) */
    const c = String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .charCodeAt(i);
    return c >= 32 && c < 127 ? c : 32;
  });
/**
 * Write pattern p into clip k of app track t, then read it back. A clip that holds notes is left alone
 * unless o.replace; replacing writes all 128 steps, so nothing of the old notes stays past the end.
 * With o.name, the clip is named after the pattern (as many characters as its name field holds).
 * @param {{replace?:boolean, name?:boolean, onStep?:(done:number, of:number)=>void, cancel?:()=>boolean}} [o]
 * @returns {Promise<{ok:boolean, why?:string, notes?:number, skipped?:number, checked?:boolean, replaced?:boolean}>}
 */
export async function writeClip(t, k, p, o = {}) {
  const onStep = o.onStep;
  const type = S.tracks[t].type === 'drum' ? 'drum' : 'tone';
  if (p.type !== type) return { ok: false, why: 'That is a ' + p.type + ' pattern and this is a ' + type + ' track' };
  const enc = encodePattern(p, type);
  if (enc.error) return { ok: false, why: enc.error };
  const before = await readClip(t, k);
  if (!before.ok) return before;
  if (before.notes.length && !o.replace)
    return {
      ok: false,
      why: 'Clip ' + (k + 1) + ' already has notes. Tick Replace the notes to write over them'
    };
  const replaced = before.notes.length > 0;
  zxWrite(paramAddr(t, k), [enc.size, (enc.steps >> 4) & 15, enc.steps & 15]);
  if (o.name && before.nameLen) zxWrite(clipAddr(t, k), nameBytes(p.name, before.nameLen));
  /* every step a replaced clip may have used, so none of its notes stays behind */
  const count = o.replace ? MAX_STEPS : enc.steps;
  /* step by step, each sent before the next is queued, so the MC-707 is never handed a long burst */
  for (let s = 0; s < count; s++) {
    const a = stepAddr(t, k, s);
    for (const [off, data] of stepWrites(enc.slots[s] || [])) zxWrite(a + off, data);
    await zxFlush();
    if (onStep) onStep(s + 1, count);
    if (o.cancel && o.cancel())
      return { ok: false, cancelled: true, why: 'Stopped part-way: clip ' + (k + 1) + ' is only partly written' };
  }
  await zxFlush();
  const want = joinNotes(enc.slots);
  /* the MC-707 can take a moment after a long write before it answers again */
  let after = await readClip(t, k);
  for (let i = 0; i < 2 && !after.ok && /did not/.test(after.why); i++) {
    await pause(1000);
    after = await readClip(t, k);
  }
  const checked =
    after.ok && after.params.steps === enc.steps && after.params.size === enc.size && sig(after.notes) === sig(want);
  return {
    ok: true,
    notes: want.length,
    skipped: enc.skipped,
    lost: enc.lost,
    checked,
    replaced,
    diff: checked ? '' : diffText(enc, want, after)
  };
}
/* what differed when a clip did not read back the same, in a few words, for the report */
function diffText(enc, want, after) {
  if (!after.ok) return 'it did not read back (' + after.why + ')';
  if (after.params.steps !== enc.steps || after.params.size !== enc.size)
    return (
      'its length read back as ' +
      after.params.steps +
      ' steps of ' +
      STEP_NAMES[after.params.size] +
      ', not ' +
      enc.steps +
      ' of ' +
      STEP_NAMES[enc.size]
    );
  const one = x => [x.step, x.note, x.start, x.len, x.vel].join(',');
  const w = want.map(one),
    g = after.notes.map(one),
    miss = w.filter(x => !g.includes(x)),
    extra = g.filter(x => !w.includes(x));
  const say = s => {
    const [step, note, start, len, vel] = s.split(',');
    return 'step ' + (+step + 1) + ' note ' + note + ' (start ' + start + ', length ' + len + ', velocity ' + vel + ')';
  };
  return (
    'wrote ' +
    w.length +
    ' notes, read back ' +
    g.length +
    (miss.length
      ? '; not found: ' + say(miss[0]) + (miss.length > 1 ? ' and ' + (miss.length - 1) + ' more' : '')
      : '') +
    (extra.length
      ? '; read instead: ' + say(extra[0]) + (extra.length > 1 ? ' and ' + (extra.length - 1) + ' more' : '')
      : '')
  );
}

/* ---- while writing: playback held, a slower pace, and a panel that shows it ---- */
let wbusy = false;
/* ms between writes to the sequencer (the sound editor's 6 ms was too much for it, alongside playback) */
const SEQ_PACE = 12;
const pause = ms => new Promise(r => setTimeout(r, ms));
/* the panel that stays up while the MC-707 is written: what is going on, how far, and Cancel */
function writePanel(title) {
  const line = el('div', { class: 'wpLine' }, 'Starting…'),
    fill = el('i', {}),
    st = { cancelled: false };
  const cancel = el(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: () => {
        st.cancelled = true;
        cancel.disabled = true;
        cancel.textContent = 'Stopping…';
      }
    },
    'Cancel'
  );
  const box = el(
    'div',
    { id: 'wpPanel', class: 'wpPanel', role: 'status', 'aria-live': 'polite' },
    el('b', {}, title),
    el('div', { class: 'hint' }, 'Don’t play the song or the ' + DEVS[DEV].name + ' until this is done.'),
    line,
    el('div', { class: 'wpBar' }, fill),
    el('div', { style: 'display:flex;justify-content:flex-end' }, cancel)
  );
  document.body.append(box);
  return {
    set: (text, f) => {
      line.textContent = text;
      fill.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%';
    },
    get cancelled() {
      return st.cancelled;
    },
    close: () => box.remove()
  };
}
/* one writing job: playback stopped and held, the slower pace, the panel; fn(panel) does the work */
export async function writeSession(title, fn) {
  if (wbusy) return null;
  wbusy = true;
  if (TR.playing) stopAll();
  BUSY.write = 'Still writing to the ' + DEVS[DEV].name + ': wait until it is done, or press Cancel';
  ZX.pace = SEQ_PACE;
  const ui = writePanel(title);
  try {
    return await fn(ui);
  } finally {
    ZX.pace = 0;
    BUSY.write = '';
    ui.close();
    wbusy = false;
  }
}

/* the picker: which track (of the pattern's type) and which clip */
/** Ask where to send pattern p (from app track t, if any), then write it (the editor's → MC-707 clip). */
export function clipWriteAsk(p, t) {
  if (wbusy || $('#cwOv')) return;
  const tracks = DEVS[DEV].tracks.filter(i => (S.tracks[i].type === 'drum' ? 'drum' : 'tone') === p.type);
  if (!tracks.length) return toast('No ' + p.type + ' track to send it to');
  const trk = el(
    'select',
    { 'aria-label': 'Track' },
    ...tracks.map(i => el('option', { value: i, selected: i === t }, 'Track ' + devNum(i) + ' · ' + S.tracks[i].name))
  );
  const clip = el(
    'select',
    { 'aria-label': 'Clip' },
    ...Array.from({ length: 16 }, (_, k) => el('option', { value: k }, 'Clip ' + (k + 1)))
  );
  const box = (label, on, title) =>
    el('label', { class: 'cwOpt', title }, el('input', { type: 'checkbox', checked: on }), ' ' + label);
  const repl = box('Replace the notes if the clip has some', false, 'Otherwise a clip that holds notes is left alone'),
    named = box('Name the clip after the pattern', true, 'The clip’s name on the MC-707');
  const close = () => ov.remove();
  const go = el(
    'button',
    {
      type: 'button',
      class: 'btn on',
      onclick: () => {
        close();
        clipWriteNow(p, +trk.value, +clip.value, {
          replace: repl.firstChild.checked,
          name: named.firstChild.checked
        });
      }
    },
    'Write'
  );
  const ov = el(
    'div',
    { id: 'cwOv', class: 'ptOv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Send to an MC-707 clip' },
    el(
      'div',
      { class: 'ptBox', style: 'max-width:460px' },
      el('h3', {}, 'Send “' + (p.name || 'this pattern') + '” to an MC-707 clip'),
      el(
        'p',
        { class: 'hint', style: 'line-height:1.45' },
        'Experimental. The app reads the clip first, and leaves one that holds notes alone unless you tick Replace. Up to 8 bars go in 1/16 steps, up to 16 in 1/8 steps. Nothing is kept until you save the project on the ' +
          DEVS[DEV].name +
          '; use a project you can lose while trying this.'
      ),
      el('div', { style: 'display:flex;gap:8px;margin:12px 0' }, trk, clip),
      el('div', { style: 'display:flex;flex-direction:column;gap:6px;margin-bottom:12px' }, repl, named),
      el(
        'div',
        { style: 'display:flex;gap:8px;justify-content:flex-end' },
        el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
        go
      )
    )
  );
  ov.addEventListener('keydown', e => e.key === 'Escape' && close());
  document.body.append(ov);
  setTimeout(() => go.focus(), 30);
}
/** Write pattern p into clip k of app track t now, with progress, then say how it went. */
export async function clipWriteNow(p, t, k, o = {}) {
  if (wbusy) return;
  const where = 'track ' + devNum(t) + ' clip ' + (k + 1);
  if (!(await zxConnect())) return toast('The MC-707 is not connected (or MIDI with SysEx is not allowed)');
  const r = await writeSession('Writing “' + (p.name || 'pattern') + '” to ' + where, ui => {
    ui.set('Reading ' + where + ' first…', 0);
    return writeClip(t, k, p, {
      ...o,
      onStep: (d, n) => ui.set('Step ' + d + ' of ' + n, d / n),
      cancel: () => ui.cancelled
    });
  });
  if (!r) return;
  if (!r.ok) return r.why && /answer|send/.test(r.why) ? showWhy(r.why, t, k) : toast(r.why);
  toast(
    (r.replaced ? 'Replaced the notes in ' + where + ' with ' : 'Wrote ') +
      r.notes +
      (r.replaced ? ' notes' : ' notes to ' + where) +
      (r.checked ? ', read back and checked' : '. The read-back did not match: check the clip on the MC-707') +
      (r.skipped ? '. ' + lostText(r) : '')
  );
}

/* ---- a whole song into clips ---- */
/**
 * What the song would send: for each track, its patterns in the order they first play (one per
 * pattern and transpose), each with the clip it goes to from that track's starting clip.
 * @param {Record<number, number>} starts  first clip (0-15) by app track
 * @returns {{t:number, items:{k:number, p:object, label:string, skip?:string}[]}[]}
 */
export function songPlan(starts = {}) {
  const out = [];
  for (const t of DEVS[DEV].tracks) {
    const seen = new Map();
    for (const c of [...S.clips].filter(c => c.t === t).sort((a, b) => a.start - b.start)) {
      const p = S.patterns[c.pat];
      if (!p || !p.notes.length) continue;
      const tr = p.type === 'tone' ? c.tr || 0 : 0,
        key = c.pat + ':' + tr;
      if (seen.has(key)) continue;
      const q = tr
        ? {
            ...p,
            name: p.name + ' ' + (tr > 0 ? '+' : '') + tr,
            notes: p.notes.map(n => ({ ...n, n: Math.max(0, Math.min(127, n.n + tr)) }))
          }
        : p;
      seen.set(key, { ...q, key });
    }
    if (!seen.size) continue;
    let k = starts[t] || 0;
    const items = [];
    for (const { key, ...p } of seen.values()) {
      const skip = p.bars * 8 > MAX_STEPS ? 'longer than 16 bars' : k > 15 ? 'no clip left on this track' : '';
      items.push({ k: skip ? -1 : k, key, p, label: p.name, ...(skip ? { skip } : {}) });
      if (!skip) k++;
    }
    out.push({ t, items });
  }
  return out;
}
/**
 * The Song menu's Send patterns to MC-707 clips (or, with scenes, Send song to MC-707 scenes): pick each
 * track's first clip (and the first scene), then write them all.
 * @param {boolean} [scenes] also write the song's sections into scenes, chained so it plays through
 */
export function songToClipsOpen(scenes = false) {
  if (wbusy || $('#scOv')) return;
  if (scenes && DEV !== '707') return toast('Scenes are only mapped on the MC-707 so far');
  const starts = {};
  let first = 0;
  const plan0 = songPlan();
  if (!plan0.length) return toast('The song has no patterns to send');
  const body = el('div', { class: 'scRows' }),
    scBody = el('div', { class: 'scScenes' });
  const tick = (text, on) =>
    el('label', { class: 'cwOpt' }, el('input', { type: 'checkbox', checked: on }), ' ' + text);
  const repl = tick('Replace the notes in clips that have some', false),
    named = tick('Name each clip after its pattern', true),
    clipsToo = tick('Send the clips too (untick when they are already on the MC-707)', true);
  const draw = () => {
    body.textContent = '';
    const plan = songPlan(starts);
    for (const row of plan) {
      const sel = el(
        'select',
        {
          'aria-label': 'First clip for track ' + devNum(row.t),
          onchange: e => ((starts[row.t] = +e.target.value), draw())
        },
        ...Array.from({ length: 16 }, (_, k) =>
          el('option', { value: k, selected: (starts[row.t] || 0) === k }, 'from clip ' + (k + 1))
        )
      );
      body.append(
        el(
          'div',
          { class: 'scRow' },
          el('b', {}, 'Track ' + devNum(row.t) + ' · ' + S.tracks[row.t].name),
          sel,
          el(
            'span',
            { class: 'hint' },
            row.items
              .map(i => (i.skip ? i.label + ' (skipped: ' + i.skip + ')' : 'clip ' + (i.k + 1) + ': ' + i.label))
              .join(' · ')
          )
        )
      );
    }
    if (!scenes) return;
    scBody.textContent = '';
    const secs = songSections(plan),
      over = first + secs.length > SCENES;
    secs.forEach((x, i) =>
      scBody.append(
        el(
          'div',
          { class: 'scRow' },
          el('b', {}, 'Scene ' + (first + i < SCENES ? sceneName(first + i) : '—')),
          el(
            'span',
            {},
            (x.bars === 1 ? 'bar ' + (x.a + 1) : 'bars ' + (x.a + 1) + '–' + (x.a + x.bars)) +
              (i === secs.length - 1 ? ', then stays' : ' · ' + x.bars + (x.bars === 1 ? ' bar' : ' bars'))
          ),
          el(
            'span',
            { class: 'hint' },
            plan
              .map(r => (x.clips[r.t] >= 0 ? 'T' + devNum(r.t) + ' clip ' + (x.clips[r.t] + 1) : ''))
              .filter(Boolean)
              .join(' · ') || 'nothing plays'
          )
        )
      )
    );
    if (!secs.length) scBody.append(el('p', { class: 'hint' }, 'The song has nothing to play.'));
    if (over)
      scBody.append(
        el('p', { class: 'hint warn' }, 'That is more scenes than the MC-707 has: start from an earlier scene.')
      );
    go.disabled = !secs.length || over;
  };
  const close = () => ov.remove();
  const go = el(
    'button',
    {
      type: 'button',
      class: 'btn on',
      onclick: () => {
        close();
        songToClipsNow(songPlan(starts), {
          replace: repl.firstChild.checked,
          name: named.firstChild.checked,
          clips: !scenes || clipsToo.firstChild.checked,
          scenes: scenes ? { first } : null
        });
      }
    },
    'Send'
  );
  const firstSel = el(
    'select',
    { 'aria-label': 'First scene', onchange: e => ((first = +e.target.value), draw()) },
    ...Array.from({ length: SCENES }, (_, s) => el('option', { value: s }, 'from scene ' + sceneName(s)))
  );
  draw();
  const name = DEVS[DEV].name;
  const ov = el(
    'div',
    {
      id: 'scOv',
      class: 'ptOv',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': scenes ? 'Send song to MC-707 scenes' : 'Send patterns to MC-707 clips'
    },
    el(
      'div',
      { class: 'ptBox', style: 'max-width:760px' },
      el('h3', {}, scenes ? 'Send the song to ' + name + ' scenes' : 'Send the song’s patterns to ' + name + ' clips'),
      el(
        'p',
        { class: 'hint', style: 'line-height:1.45' },
        'Experimental. Each track’s patterns go into its clips in the order they play, from the clip you pick (a pattern with a transpose counts as its own). Up to 8 bars each go in 1/16 steps, up to 16 in 1/8 steps. Clips that hold notes are left alone unless you tick Replace. Nothing is kept until you save the project on the ' +
          name +
          '.'
      ),
      body,
      scenes
        ? el(
            'div',
            { class: 'scSceneBox' },
            el('h4', {}, 'Scenes'),
            el(
              'p',
              { class: 'hint', style: 'line-height:1.45' },
              'Each part of the song where the patterns change becomes a scene, with its LENGTH in bars so the scene chain moves on by itself; the last scene stays. Scenes are numbered as Call Scene TYPE2 shows them (8 banks of 16). Afterwards, turn CHAIN on in the SCENE CHAIN screen (MUTE, then SHIFT + a step button) and press play on the first scene.'
            ),
            el('div', { style: 'margin:6px 0' }, firstSel),
            scBody
          )
        : null,
      el(
        'div',
        { style: 'display:flex;flex-direction:column;gap:6px;margin:12px 0' },
        scenes ? clipsToo : null,
        repl,
        named
      ),
      el(
        'div',
        { style: 'display:flex;gap:8px;justify-content:flex-end' },
        el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
        go
      )
    )
  );
  ov.addEventListener('keydown', e => e.key === 'Escape' && close());
  document.body.append(ov);
}
/**
 * Write a song plan (songPlan) clip by clip, and with o.scenes the song's sections into scenes, then
 * show what went where.
 * @param {{replace?:boolean, name?:boolean, clips?:boolean, scenes?:{first:number}|null}} [o]
 */
export async function songToClipsNow(plan, o = {}) {
  if (wbusy) return;
  if (!(await zxConnect())) return toast('The MC-707 is not connected (or MIDI with SysEx is not allowed)');
  const todo = o.clips === false ? [] : plan.flatMap(r => r.items.filter(i => !i.skip).map(i => ({ t: r.t, ...i })));
  const secs = o.scenes ? songSections(plan) : [];
  const lines = [];
  let done = 0,
    left = 0,
    bad = 0,
    stopped = false,
    sc = null;
  const ran = await writeSession(
    o.scenes ? 'Sending the song to MC-707 scenes' : 'Sending the song’s patterns to MC-707 clips',
    async ui => {
      for (const [n, it] of todo.entries()) {
        if (ui.cancelled) {
          stopped = true;
          break;
        }
        const where = 'track ' + devNum(it.t) + ' clip ' + (it.k + 1),
          head = 'Clip ' + (n + 1) + ' of ' + todo.length + ': ' + it.label + ' → ' + where;
        ui.set(head + ' (reading it first)', n / (todo.length + 1));
        const r = await writeClip(it.t, it.k, it.p, {
          replace: o.replace,
          name: o.name,
          onStep: (d, c) => ui.set(head + ' · step ' + d + ' of ' + c, (n + d / c) / (todo.length + 1)),
          cancel: () => ui.cancelled
        });
        if (r.ok) {
          done++;
          if (!r.checked) bad++;
          lines.push(where + ': ' + it.label + (r.checked ? '' : ' (read-back did not match: ' + r.diff + ')'));
        } else {
          if (r.cancelled) stopped = true;
          left++;
          lines.push(where + ': ' + it.label + ' (not sent: ' + r.why + ')');
          if (r.cancelled) break;
        }
        /* a breather between clips */
        await pause(400);
      }
      if (o.scenes && !stopped) {
        ui.set('Writing ' + secs.length + ' scenes', todo.length / (todo.length + 1));
        sc = await writeScenes(secs, o.scenes.first);
      }
      return true;
    }
  );
  if (!ran) return;
  for (const r of plan)
    for (const i of r.items)
      if (i.skip) lines.push('track ' + devNum(r.t) + ': ' + i.label + ' (skipped: ' + i.skip + ')');
  const f = o.scenes ? o.scenes.first : 0,
    last = f + secs.length - 1;
  const scLine = !o.scenes
    ? ''
    : stopped
      ? 'Scenes not written (stopped).\n'
      : !sc.ok
        ? 'Scenes not written: ' + sc.why + '.\n'
        : 'Scenes ' +
          sceneName(f) +
          ' to ' +
          sceneName(last) +
          ' written' +
          (sc.checked ? ', read back and checked' : ' (the read-back did not match: check them on the MC-707)') +
          '. Turn CHAIN on in the SCENE CHAIN screen, then play from scene ' +
          sceneName(f) +
          '.\n';
  await askDlg({
    title: o.scenes
      ? stopped
        ? 'Stopped after ' + done + ' clips'
        : 'Sent the song to MC-707 scenes'
      : (stopped ? 'Stopped after ' : 'Sent ') + done + ' pattern' + (done === 1 ? '' : 's') + ' to MC-707 clips',
    text:
      scLine +
      (bad ? bad + ' clips did not read back the same; check those clips. ' : '') +
      (left ? left + ' were not sent. ' : '') +
      'Save the project on the ' +
      DEVS[DEV].name +
      ' to keep it.\n\n' +
      lines.join('\n'),
    ok: 'OK',
    cancel: 'Close'
  });
}
