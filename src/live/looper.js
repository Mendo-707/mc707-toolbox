// The looper: one loop pad per melody track, worked like a hardware looper (one button does it all).
//
//   tap an empty pad   records from the next bar (with the count-in when it is on). Length Auto: tap again
//                      to close the loop (1, 2, 4 or 8 bars, as long as you played); a set Length closes by
//                      itself. The loop plays the moment it closes.
//   tap a playing pad  overdubs from now, every time round as a layer of its own, until you tap again.
//                      Overdub mode Replace takes away what each pass goes over instead of adding to it.
//   tap a stopped pad  plays its loop again from the next bar.
//   ■ on a pad         stops the loop (the set's own part comes back); right-click or ⋯ for the rest.
//   ↶ ↷               a layer off and back on (with no layers left, ↶ clears the pad; ↷ brings it back).
//   ⟲ Capture          the last bars you played on a track become its loop, no arming needed.
//
// The pads work on whichever track you choose: a click, or (keys L, Z, X, C, MC-707 pads and learned
// controller buttons) the pad last used, else the track last played. Recording itself is live/riff.js.
//
// Owns: LOOPER (the chosen pad). Reads: RIFF, LV, S, TR.
import { el, toast } from '../core/dom.js';
import { S } from '../core/state.js';
import { TRACK_COLORS, devNum, devOn } from '../core/device.js';
import { FACMAP } from '../library/index.js';
import { TR } from '../services/transport.js';
import { showMenu } from '../ui/menu.js';
import { LV } from './state.js';
import { lvOn } from './cues.js';
import { liveStart } from './engine.js';
import {
  RIFF,
  riffArm,
  riffBack,
  riffCancel,
  riffCapWhat,
  riffCapture,
  riffClose,
  riffDelete,
  riffDub,
  riffDubs,
  riffDubEnd,
  riffHeard,
  riffOnChange,
  riffPin,
  riffPlay,
  riffPlaying,
  riffRedoLayer,
  riffRoll,
  riffSet,
  riffStopEarly,
  riffUndoLayer
} from './riff.js';

/** The pad last used (-1: none yet). */
export const LOOPER = { sel: -1 };

/** The melody tracks there are loop pads for. */
/* (an MC-101 has 4 tracks: only those) */
export const loopTracks = () => S.tracks.map((x, t) => t).filter(t => S.tracks[t].type === 'tone' && devOn(t));
const take = t => (RIFF.pads[t] ? FACMAP.get(RIFF.pads[t]) : null);
const name = t => (S.tracks[t] ? S.tracks[t].name : 'Track ' + devNum(t));

/**
 * What a pad is doing: 'empty' | 'wait' (counting in) | 'rec' | 'dub' | 'play' | 'cued' (starting or
 * stopping on the next bar) | 'stop' (a loop, not playing).
 */
export function padState(t) {
  if (RIFF.state !== 'off' && RIFF.t === t) return RIFF.state === 'wait' ? 'wait' : RIFF.dub ? 'dub' : 'rec';
  const f = take(t);
  if (RIFF.cued.some(c => c.t === t)) return 'cued';
  if (!f) return 'empty';
  return riffPlaying(t) === f.id ? 'play' : 'stop';
}
/* the pad the keys and pads work on: the one last used, the track last played, or Record to's */
export function loopTarget() {
  const ts = loopTracks();
  if (RIFF.state !== 'off' && RIFF.t >= 0) return RIFF.t;
  for (const t of [LOOPER.sel, RIFF.lastT, RIFF.track]) if (ts.includes(t)) return t;
  return ts.includes(6) ? 6 : ts[0];
}

/** The one button: record, close, overdub, stop overdubbing, or play, as the pad's state calls for. */
export function loopTap(t = loopTarget()) {
  if (t == null || t < 0) return;
  LOOPER.sel = t;
  const st = padState(t);
  if (RIFF.state !== 'off' && RIFF.t !== t && RIFF.t >= 0)
    return void toast(`${name(RIFF.t)} is recording: finish it first (tap its pad)`);
  if (st === 'wait') return riffCancel();
  if (st === 'rec') return RIFF.open ? riffClose() : riffStopEarly();
  if (st === 'dub') return riffDubEnd();
  const f = take(t);
  if (st === 'empty' || !f) return riffArm(t);
  if (st === 'play') return riffDub(f.id, true);
  if (st === 'stop') {
    /* (the jam stopped: it starts, with the loop on its track) */
    if (!lvOn()) {
      liveStart(LV.cur);
      if (lvOn()) riffPin(t, f.id, TR.tick);
      return;
    }
    return riffPlay(f.id);
  }
  /* cued: tapping again leaves it as it is */
  changedHere();
}
/** ■: the loop stops (the set's own part plays again), or the recording on the pad is cancelled. */
export function loopStop(t = loopTarget()) {
  /* (no melody track: nothing to do) */
  if (t == null || t < 0) return;
  LOOPER.sel = t;
  const st = padState(t);
  if (st === 'wait' || st === 'rec') return riffCancel();
  if (st === 'dub') riffDubEnd();
  if (lvOn() && riffPlaying(t)) riffBack(t);
  changedHere();
}
/** Clear: the pad is empty (its take stays in History, and ↷ brings it back). */
export function loopClear(t = loopTarget()) {
  /* (no melody track: nothing to do) */
  if (t == null || t < 0) return;
  const f = take(t);
  if (!f) return;
  if (RIFF.state !== 'off' && RIFF.t === t) riffCancel();
  if (lvOn() && riffPlaying(t) === f.id) riffPin(t, null, TR.tick);
  RIFF.cued = RIFF.cued.filter(c => c.t !== t);
  RIFF.cleared = { t, id: f.id };
  delete RIFF.pads[t];
  riffSet('pads', RIFF.pads);
  toast(`${name(t)}'s loop cleared (↷ brings it back)`);
}
/** ↶: the last layer off; with none left, the pad cleared. */
export function loopUndo(t = loopTarget()) {
  /* (no melody track: nothing to do) */
  if (t == null || t < 0) return;
  LOOPER.sel = t;
  if (RIFF.state !== 'off' && RIFF.t === t) {
    /* an overdub going: it stops, and what it added comes off */
    if (RIFF.dub) {
      const id = RIFF.dub,
        n = (FACMAP.get(id).layers || []).length;
      riffDubEnd();
      if ((FACMAP.get(id).layers || []).length > n) riffUndoLayer(id);
      return;
    }
    return riffCancel();
  }
  const f = take(t);
  if (!f) return void toast('Nothing to undo on ' + name(t));
  if (riffUndoLayer(f.id)) return void toast('Layer off ' + f.name + ' (↷ puts it back)');
  loopClear(t);
}
/** ↷: the last layer undone back on, or a cleared loop back on its pad. */
export function loopRedo(t = loopTarget()) {
  /* (no melody track: nothing to do) */
  if (t == null || t < 0) return;
  LOOPER.sel = t;
  const f = take(t);
  if (f && riffRedoLayer(f.id)) return void toast('Layer back on ' + f.name);
  const c = RIFF.cleared;
  if (c && c.t === t && FACMAP.get(c.id) && !f) {
    RIFF.pads[t] = c.id;
    RIFF.cleared = null;
    riffSet('pads', RIFF.pads);
    if (lvOn()) riffPlay(c.id);
    return void toast(`${name(t)}'s loop is back`);
  }
  toast('Nothing to redo on ' + name(t));
}
/** ⟲ Capture, on the chosen pad's track if you played it, else the track you played last. */
export function loopCapture(t) {
  const want = t != null ? t : capTrack();
  riffCapture(want);
  if (want != null) LOOPER.sel = want;
}
/* the track Capture takes: the one played last */
const capTrack = () => (RIFF.lastT != null && RIFF.lastT >= 0 ? RIFF.lastT : null);

/* ---- the pads ---- */
const LABEL = {
  empty: ['●', 'Tap to record'],
  wait: ['…', 'Get ready'],
  rec: ['●', 'Recording'],
  dub: ['＋', 'Overdubbing'],
  play: ['▶', 'Playing'],
  stop: ['▶', 'Stopped'],
  cued: ['…', 'Next bar']
};
const TAP_TIP = {
  empty: 'Record a loop from the next bar',
  wait: 'Cancel (it has not started)',
  rec: 'Close the loop: it plays from here',
  dub: 'Stop overdubbing (the layer is kept)',
  play: 'Overdub: play over it, a layer each time round',
  stop: 'Play the loop again from the next bar',
  cued: 'It changes on the next bar'
};
let changedHere = () => {};
/** The loop pads, a row for each melody track, with Capture, Undo and Redo above them. */
export function loopPads() {
  const box = el('div', { class: 'lpPads', role: 'group', 'aria-label': 'Loop pads' });
  const draw = () => {
    if (!box.isConnected && box.dataset.drawn) return;
    box.dataset.drawn = '1';
    const ts = loopTracks(),
      tgt = loopTarget();
    box.replaceChildren(
      el(
        'div',
        { class: 'lpTop' },
        capLabel(el('button', { type: 'button', class: 'btn sm lpCap', onclick: () => loopCapture() })),
        el('span', { class: 'lpGap' }),
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            title: 'Take the last layer off ' + name(tgt) + ' (key Z)',
            onclick: () => loopUndo()
          },
          '↶'
        ),
        el(
          'button',
          { type: 'button', class: 'btn sm', title: 'Put it back on (key X)', onclick: () => loopRedo() },
          '↷'
        )
      ),
      ...ts.map(t => pad(t, t === tgt))
    );
  };
  changedHere = () => box.isConnected && draw();
  draw();
  riffOnChange(draw, box);
  /* the playheads and the count-in move between redraws */
  let n = 0;
  const move = () => {
    if (!box.isConnected) return;
    for (const p of box.querySelectorAll('.lpPad')) head(p, +p.dataset.t);
    /* what Capture would take changes as you play */
    if (++n % 15 === 0) capLabel(box.querySelector('.lpCap'));
    requestAnimationFrame(move);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(move);
  return box;
}
/* the Capture button: what it would take now */
function capLabel(b) {
  if (!b) return b;
  const cw = riffCapWhat(capTrack()),
    txt = '⟲ Capture' + (cw ? ' ' + name(cw.t) + ' · ' + cw.bars + (cw.bars > 1 ? ' bars' : ' bar') : '');
  if (b.textContent !== txt) b.textContent = txt;
  b.disabled = !cw;
  b.title = cw
    ? `Make the last ${cw.bars} bar${cw.bars > 1 ? 's' : ''} you played on ${name(cw.t)} its loop (key C)`
    : 'Play something on a melody track while the jam runs, then Capture it as a loop (key C)';
  return b;
}
function pad(t, chosen) {
  const st = padState(t),
    f = take(t),
    [sym, word] = LABEL[st],
    rec = RIFF.state !== 'off' && RIFF.t === t;
  /* counting in: the beats left, in the button */
  const beats = st === 'wait' ? Math.max(1, Math.ceil((RIFF.start - riffHeard()) / 8)) : 0;
  const tap = el(
    'button',
    {
      type: 'button',
      class: 'lpTap',
      'aria-label': name(t) + ': ' + word + '. ' + TAP_TIP[st],
      title: TAP_TIP[st] + (chosen ? ' (key L)' : ''),
      onclick: () => loopTap(t)
    },
    st === 'wait' ? String(beats) : sym
  );
  /* an empty pad says what it would do only when it is the one the keys work on */
  const info =
    (st === 'empty' ? (chosen ? 'Tap to record · key L' : 'Empty') : word) +
    (f && !rec ? ' · ' + f.bars + (f.bars > 1 ? ' bars' : ' bar') : '') +
    (rec && RIFF.open ? ' · tap to close' : '');
  const layers = f && riffDubs(f) ? riffDubs(f) + 1 : 0;
  const notes = rec && !RIFF.dub ? RIFF.notes : f ? f.notes : [];
  const bars = rec && !RIFF.dub ? RIFF.take || 8 : f ? f.bars : 1;
  return el(
    'div',
    {
      class: 'lpPad ' + st + (chosen ? ' sel' : ''),
      'data-t': t,
      style: '--tc:' + TRACK_COLORS[t],
      oncontextmenu: e => (e.preventDefault(), menu(t, e.clientX, e.clientY)),
      onpointerdown: () => (LOOPER.sel = t)
    },
    tap,
    el(
      'div',
      { class: 'lpMid' },
      el(
        'div',
        { class: 'lpName' },
        el('b', {}, name(t)),
        el('span', { class: 'lpState' }, info),
        layers
          ? el('span', { class: 'lpLayers', title: layers + ' layers (↶ takes the last overdub off)' }, '×' + layers)
          : null
      ),
      notes.length || rec ? riffRoll(notes, bars, { cls: 'mini' }) : el('div', { class: 'lpEmpty' }),
      el('i', { class: 'lpPlayhead', style: 'display:none' })
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'lpStop',
        'aria-label': 'Stop ' + name(t),
        title: rec ? 'Cancel the recording' : 'Stop the loop: the set’s own part plays again',
        disabled: st === 'empty' || st === 'stop',
        onclick: () => loopStop(t)
      },
      '■'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'lpMore',
        'aria-label': 'More for ' + name(t),
        title: 'Undo, redo, clear, capture',
        onclick: e => {
          const r = e.currentTarget.getBoundingClientRect();
          menu(t, r.left, r.bottom);
        }
      },
      '⋯'
    )
  );
}
/* the playhead along a pad's roll, and the count-in filling its button */
function head(p, t) {
  const h = p.querySelector('.lpPlayhead');
  if (!h) return;
  const st = padState(t),
    now = riffHeard();
  let x = -1;
  if (st === 'rec' && !RIFF.dub) x = (now - RIFF.start) / ((RIFF.take || 8) * 32);
  else if (st === 'play' || st === 'dub' || st === 'cued') {
    const v = LV.voices[t] && LV.voices[t][0];
    if (v && v.f.riff) {
      const L = v.f.bars * 32;
      x = ((((now - v.start) % L) + L) % L) / L;
    }
  }
  h.style.left = x >= 0 ? Math.min(100, x * 100) + '%' : '';
  h.style.display = x >= 0 ? '' : 'none';
  if (st === 'wait') {
    const span = Math.max(1, RIFF.start - RIFF.from),
      b = Math.max(1, Math.ceil((RIFF.start - now) / 8)),
      tap = p.querySelector('.lpTap');
    p.style.setProperty('--fill', Math.min(1, Math.max(0, (now - RIFF.from) / span)));
    if (tap && b <= 4 && tap.textContent !== String(b)) tap.textContent = String(b);
  }
}
function menu(t, x, y) {
  const f = take(t),
    cw = riffCapWhat(t);
  LOOPER.sel = t;
  showMenu(x, y, [
    { label: '↶ Undo (a layer off)', disabled: !f, action: () => loopUndo(t) },
    { label: '↷ Redo', disabled: !f && !(RIFF.cleared && RIFF.cleared.t === t), action: () => loopRedo(t) },
    '-',
    {
      label: cw
        ? `⟲ Capture the last ${cw.bars} bar${cw.bars > 1 ? 's' : ''} played here`
        : '⟲ Capture (play here first)',
      disabled: !cw,
      action: () => loopCapture(t)
    },
    {
      label: 'Vary, speed, save… (its card)',
      disabled: !f,
      action: () => f && ((RIFF.last = f.id), (RIFF.card = true), riffSet('pads', RIFF.pads))
    },
    { label: 'Clear the pad', disabled: !f, action: () => loopClear(t) },
    { label: 'Delete this take', disabled: !f, action: () => f && (loopClear(t), riffDelete(f.id)) }
  ]);
}

/** Live Mode keys: L the loop, Z undo, X redo, C capture (false: not a looper key). */
export function loopKey(e) {
  if (!lvOn() && !/^l$/i.test(e.key)) return false;
  const k = e.key.toLowerCase();
  if (k === 'l') loopTap();
  else if (k === 'z') loopUndo();
  else if (k === 'x') loopRedo();
  else if (k === 'c') loopCapture();
  else return false;
  return true;
}
/** Pad and controller actions: 'lp:tap' | 'lp:undo' | 'lp:redo' | 'lp:cap' | 'lp:stop'. */
export function loopAct(a) {
  if (a === 'lp:tap') loopTap();
  else if (a === 'lp:undo') loopUndo();
  else if (a === 'lp:redo') loopRedo();
  else if (a === 'lp:cap') loopCapture();
  else if (a === 'lp:stop') loopStop();
}
