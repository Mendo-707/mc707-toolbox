// The ZenCore editor: opens on one MC-707 clip's tone (or a drum track's kit), reads it from the
// MC-707, sends every change as you make it, and keeps undo, partial linking and the last state of
// each clip. The pages are in zc-panels.js and zc-pages-fx.js, the header actions in zc-actions.js.
//
// Owns: ZE (the open editor).
// Reads: S, DEV, ZX.
import { $, el, toast } from '../core/dom.js';
import { waveSource } from './zc-waves.js';
import { S } from '../core/state.js';
import { DEVS, DEV, devBankB, devNum } from '../core/device.js';
import { MIDI } from '../services/midi.js';
import { PCLAST } from '../services/clip-switch.js';
import { TR, stopAll } from '../services/transport.js';
import { ZX, slotAddr, trackSetAddr, zxBankOk, zxConnect, zxFlush, zxNote, zxRead } from './zc-sysex.js';
import { MFX_PARAMS, newSound, pk, readSound, sendSound, setVal } from './zc-tone.js';
import { clipMemory, rememberClip } from './zc-library.js';
import { mfxDefaults } from './zc-mfx.js';
import {
  pageAmp,
  pageCommon,
  pageEq,
  pageFilter,
  pageLfo,
  pageMatrix,
  pageOsc,
  pagePartials,
  pagePitch
} from './zc-panels.js';
import { pageComp, pageKeys, pageKit, pageMfx } from './zc-pages-fx.js';
import { headerBar, partMenuBtn } from './zc-actions.js';
import { linkedKeys, partialBar } from './zc-partbar.js';

export const ZE = {
  t: 0,
  k: 0,
  kind: 'tone',
  snd: null,
  tab: 'common',
  part: 0,
  key: 15 /* kit key index: 36 (C2) */,
  linked: [false, false, false, false],
  live: true,
  undo: [],
  redo: [],
  pend: {},
  busy: '',
  srcNote: ''
};
const TABS = {
  tone: [
    ['common', 'Common', pageCommon],
    ['osc', 'Oscillator', pageOsc],
    ['filter', 'Filter', pageFilter],
    ['amp', 'Amp', pageAmp],
    ['pitch', 'Pitch', pagePitch],
    ['lfo', 'LFO', pageLfo],
    ['matrix', 'Matrix', pageMatrix],
    ['eq', 'EQ', ctx => pageEq(ctx)],
    ['mix', 'Partials', pagePartials],
    ['mfx', 'MFX', pageMfx]
  ],
  kit: [
    ['common', 'Kit', pageKit],
    ['keys', 'Keys', pageKeys],
    ['comp', 'Comp', pageComp],
    ['mfx', 'MFX', pageMfx]
  ]
};
/** The tone pages that show one partial (the partial bar, and the Partial menu, show on these). */
export const PART_TABS = ['osc', 'filter', 'amp', 'pitch', 'lfo', 'matrix', 'eq'];
/* wave numbers show their names from the sound's own wave group */
waveSource(k => ZE.snd && ZE.snd.v[k]);
/** The MC-707 address of the sound being edited. */
export const zeBase = () => slotAddr(ZE.kind, ZE.t, ZE.k);
const sending = () => ZE.live && ZX.state === 'ready';

/* The MC-707 changes the sound at once but only redraws its screen when the clip is selected again (as
   moving the cursor does). So when a burst of edits has gone out, the editor re-selects the clip it is
   editing: program change k on the track's channel, the way the app switches clips. On by default;
   the "Screen" switch turns it off (kept under its own localStorage key). */
const REFRESH_KEY = 'mc707-zen-refresh';
export function zeRefreshOn() {
  try {
    return localStorage.getItem(REFRESH_KEY) !== '0';
  } catch (e) {
    return true;
  }
}
export function zeSetRefresh(on) {
  try {
    localStorage.setItem(REFRESH_KEY, on ? '1' : '0');
  } catch (e) {}
}
let nudgeT = 0;
function screenNudge() {
  clearTimeout(nudgeT);
  nudgeT = setTimeout(() => {
    if (!$('#zcOv') || !zeRefreshOn() || !ZX.out || ZX.wait || ZX.q.size || ZE.k > 15) return;
    /* never switch the clip under a held note: wait until the keys are let go */
    if (HELD.size) return screenNudge();
    const ch = (S.tracks[ZE.t] && S.tracks[ZE.t].ch) || ZE.t + 1;
    try {
      ZX.out.send([0xc0 | (ch - 1), ZE.k]);
      PCLAST[ZE.t] = ZE.k;
    } catch (e) {}
  }, 450);
}

/* ---- changing values ---- */
function apply(key, v) {
  const keys = linkedKeys(key, ZE.linked);
  for (const k of keys) {
    if (!(k in ZE.pend)) ZE.pend[k] = ZE.snd.v[k];
    setVal(ZE.snd, k, v, sending() ? zeBase() : null);
  }
}
function commit() {
  const ch = ZE.pend;
  ZE.pend = {};
  const keys = Object.keys(ch).filter(k => ch[k] !== ZE.snd.v[k]);
  if (!keys.length) return;
  ZE.undo.push(Object.fromEntries(keys.map(k => [k, ch[k]])));
  undoCap();
  ZE.redo = [];
  remember();
}
/* past 200 steps the oldest goes (not the newest); ZE.drop counts those, so zeUndoPos() keeps counting up */
function undoCap() {
  if (ZE.undo.length <= 200) return;
  const n = ZE.undo.length - 200;
  ZE.undo.splice(0, n);
  ZE.drop = (ZE.drop || 0) + n;
}
/** Where the undo history is: it goes up one for every edit and down one for every undo, past the 200 kept. */
export const zeUndoPos = () => (ZE.drop || 0) + ZE.undo.length;
/** True when changes go to the MC-707 as they are made (Live on and connected). */
export const zeLive = () => sending();
/**
 * Change several values as one undo step (the Sound Lab's potions): {key: value}. Sent together when live.
 * Resolves to the keys that changed.
 */
export function zeBrew(vals, tag = null) {
  const keys = Object.keys(vals).filter(k => vals[k] !== ZE.snd.v[k]);
  if (!keys.length) return [];
  /* the same tag as the last brew (one slider being dragged): it joins that undo step */
  const last = ZE.undo[ZE.undo.length - 1];
  if (tag && ZE.brewTag === tag && last) for (const k of keys) k in last || (last[k] = ZE.snd.v[k]);
  else ZE.undo.push(Object.fromEntries(keys.map(k => [k, ZE.snd.v[k]])));
  ZE.brewTag = tag;
  undoCap();
  ZE.redo = [];
  for (const k of keys) setVal(ZE.snd, k, vals[k], null);
  if (sending()) sendSound(ZE.snd, zeBase(), new Set(keys));
  remember();
  return keys;
}
/**
 * Put another version of the sound in place without an undo step (A/B compare): only the values that
 * differ change and are sent.
 */
export function zeSwap(snd) {
  const keys = Object.keys(snd.v).filter(k => snd.v[k] !== ZE.snd.v[k]);
  for (const k of keys) setVal(ZE.snd, k, snd.v[k], null);
  if (sending() && keys.length) sendSound(ZE.snd, zeBase(), new Set(keys));
  remember();
  zeRender();
}
/** Undo (or redo) the last change. */
export function zeUndo(redo) {
  const from = redo ? ZE.redo : ZE.undo,
    to = redo ? ZE.undo : ZE.redo;
  const step = from.pop();
  ZE.brewTag = null;
  if (!step) return;
  to.push(Object.fromEntries(Object.keys(step).map(k => [k, ZE.snd.v[k]])));
  for (const k in step) setVal(ZE.snd, k, step[k], null);
  if (sending()) sendSound(ZE.snd, zeBase(), new Set(Object.keys(step)));
  remember();
  zeRender();
}
let memT = 0,
  memFor = null;
/* the clip's memory, a moment after the last change: for the sound, track and clip as they were when it changed */
function remember() {
  clearTimeout(memT);
  const snd = ZE.snd,
    t = ZE.t,
    k = ZE.k;
  memFor = () => snd && rememberClip(snd, t, k);
  memT = setTimeout(() => (memFor && memFor(), (memFor = null)), 800);
}
/** A change still waiting to be remembered is remembered now (the editor is moving to another clip). */
export function zeRememberNow() {
  clearTimeout(memT);
  if (memFor) memFor();
  memFor = null;
}
/** Replace the whole sound (a starter, a saved sound, a file) and send it all. */
/**
 * Load a whole sound (a starter, a library sound, a file) into the clip. Only the values that differ
 * from what the MC-707 has are sent, and the effect type only when it changes: rewriting it resets the
 * effect, which can make a small noise.
 */
/* Sending a whole sound: while it is half written the MC-707 plays a mix of the old and new sound, and a new
   effect type first runs with the old effect's settings, then with all zeros, until its own arrive. So the
   track is muted (expression, CC 11) until the new sound is in and checked, any tail is cut (CC 120), and
   the track comes back. Overlapping loads share one mute. */
/* the track's expression to come back to, and the mute in progress on each channel */
const exprBack = t => {
  const c = S.tracks[t] && S.tracks[t].cc && S.tracks[t].cc[11];
  return Number.isFinite(c) && c > 0 ? c : 127;
};
const chOf = t => ((S.tracks[t] && S.tracks[t].ch) || t + 1) - 1;
const QUIET = new Map(); /* channel -> {n: loads in progress, t: track} */
const pause = ms => new Promise(r => setTimeout(r, ms));
/** Expression back to normal on a track (after a load, and whenever the editor opens or closes). */
export function zeUnmute(t) {
  const out = ZX.out || MIDI.out,
    ch = chOf(t);
  QUIET.delete(ch);
  if (out) out.send([0xb0 | ch, 11, exprBack(t)]);
}
/** Send a whole sound to track t with the track muted while it goes in (Synth mode uses it too). */
/** zeQuietly's cap for a whole sound sent in a batch: wait for all of it (a kit is ~190 writes). */
export const WHOLE_SOUND = 30000;
/** The cap for sending a whole sound: a kit's ~190 writes are waited for; a tone is quick, and the track is
 * not left quiet long when the MC-707 does not answer the checks. */
export const capFor = snd => (snd && snd.kind === 'kit' ? WHOLE_SOUND : 1500);
export async function zeQuietly(send, t = ZE.t, after = null, cap = 1500) {
  const ch = chOf(t),
    out = ZX.out || MIDI.out,
    q = QUIET.get(ch) || { n: 0, t };
  if (!q.n++ && out) out.send([0xb0 | ch, 11, 0]);
  QUIET.set(ch, q);
  try {
    /* the writes, the effect's reset and its settings: never more than a moment (cap), whatever the checks
       do. A whole sound sent in a batch (Fill tones, Scene Mode) waits for every write to go out, and the
       MC-707 a moment to take them, before the clip is selected again: selecting it while a kit is still
       arriving, kit after kit, can leave the MC-707 stuck */
    await Promise.race([send(), pause(cap)]);
    await Promise.race([zxFlush(), pause(cap)]);
    await pause(cap > 1500 ? 250 : 40);
    if (after) await after();
    /* and a moment for the MC-707 to build the new voice before the next sound comes */
    if (after && cap > 1500) await pause(250);
  } catch (e) {
    /* the track always comes back */
  } finally {
    if (QUIET.get(ch) === q && --q.n <= 0) {
      if (out) out.send([0xb0 | ch, 120, 0]);
      zeUnmute(t);
    }
  }
}
/* The MC-707 takes every value at once but keeps playing the voice it built until the clip is selected
   again, and selecting the clip it is already on does not count. So after a whole sound goes in (still
   muted), hop to the next clip and straight back. Clips only: the track's own sound has no program.
   Fill tones and Scene Mode's writes use it too. */
export async function reselect(t, k) {
  const out = ZX.out || MIDI.out;
  if (!out || k > 15) return;
  const ch = chOf(t);
  try {
    out.send([0xc0 | ch, k === 15 ? 14 : k + 1]);
    await pause(60);
    out.send([0xc0 | ch, k]);
    PCLAST[t] = k;
    await pause(60);
  } catch (e) {}
}
/** Put a whole sound in the editor (and on the MC-707, with Live on). Resolves once it is on the MC-707. */
export function zeLoad(snd, why) {
  const prev = ZE.snd;
  ZE.undo.push(Object.fromEntries(Object.keys(prev.v).map(k => [k, prev.v[k]])));
  undoCap();
  ZE.redo = [];
  ZE.snd = snd;
  const live = sending();
  let done = Promise.resolve();
  if (live) {
    /* the whole sound, not only what differs from the editor's last one: the clip may hold something the
       editor never read (a sound picked on the MC-707, say), and anything left unsent would stay */
    const base = zeBase(),
      t = ZE.t,
      k = ZE.k;
    /* a whole sound (a kit is ~190 writes) is waited for in full before the track is heard again */
    done = zeQuietly(
      () => sendSound(snd, base, new Set(Object.keys(snd.v))),
      t,
      () => reselect(t, k),
      capFor(snd)
    );
  }
  remember();
  /* a sound just loaded counts as unchanged */
  ZE.savedAt = zeUndoPos();
  zeRender();
  if (why) toast(why + (live ? ' and sent to the ' + DEVS[DEV].name : ''));
  return done;
}
function mfxType(type, vals) {
  /* the type and the new effect's starting values (or a preset's), as one undo step; sendSound sends the
     settings once the MC-707 has finished resetting them for the new type */
  const keys = ['MFX.mfxType', ...MFX_PARAMS],
    d = vals || mfxDefaults(type);
  keys.forEach((k, i) => {
    if (!(k in ZE.pend)) ZE.pend[k] = ZE.snd.v[k];
    ZE.snd.v[k] = i ? d[i - 1] : type;
    ZE.snd.known.add(k);
  });
  commit();
  zeRender();
  if (sending()) sendSound(ZE.snd, zeBase(), new Set(keys)).then(() => $('#zcOv') && zeRender());
}

/* ---- reading from the MC-707 ---- */
/** Read the whole sound from the MC-707 (keeps what cannot be read). */
export async function zeRead() {
  if (!(await zxConnect())) return status();
  if (!ZX.inp) {
    toast('No MIDI input from the ' + DEVS[DEV].name + ': cannot read, but changes are still sent');
    return;
  }
  const t = ZE.t,
    k = ZE.k;
  ZE.busy = 'Reading…';
  status();
  const r = await readSound(ZE.snd, zeBase(), null, (d, n) => {
    /* (a read for a sound no longer open says nothing) */
    if (ZE.t !== t || ZE.k !== k) return;
    ZE.busy = 'Reading… ' + Math.round((d / n) * 100) + '%';
    status();
  });
  if (ZE.t !== t || ZE.k !== k) return;
  ZE.busy = '';
  ZE.srcNote = r.ok
    ? 'Read ' +
      r.ok +
      ' of ' +
      r.total +
      ' values' +
      (r.bad ? ' (' + r.bad + ' could not be read; they show faded)' : '')
    : devBankB(t)
      ? 'Track ' +
        devNum(t) +
        ' (bank B) did not answer at the MC-707’s address, so nothing is sent to it: give it its sound with the Template builder (MC-707 menu) instead.'
      : 'The ' + DEVS[DEV].name + ' did not answer the read. Edits are still sent.';
  remember();
  zeRender();
  if (r.ok) readSource();
}
/* which sound the track plays: the clip's (CLIP) or the track's own (TRACK) */
async function readSource() {
  if (ZE.k === 16 || !ZX.inp) return;
  const d = await zxRead(trackSetAddr(ZE.t) + 4, 1);
  if (d && d[0] === 0) {
    ZE.srcNote += ' · This track’s Sound Source is TRACK, so it plays the track sound, not the clip’s.';
    status();
  }
}
/** Send the whole sound to the MC-707. */
export async function zeSendAll() {
  if (devBankB(ZE.t) && !zxBankOk(ZE.t))
    return toast(
      'Read track ' +
        devNum(ZE.t) +
        ' from the MC-107 first: the editor only sends to a bank B track once it has answered a read'
    );
  if (!(await zxConnect())) return status();
  const snd = ZE.snd,
    base = zeBase();
  zeQuietly(
    () => sendSound(snd, base),
    ZE.t,
    () => reselect(ZE.t, ZE.k),
    capFor(snd)
  );
  toast('Sent the whole ' + (ZE.kind === 'kit' ? 'kit' : 'tone') + ' to track ' + devNum(ZE.t) + ', ' + targetName());
}
export const targetName = (k = ZE.k) => (k === 16 ? 'track sound' : 'clip ' + (k + 1));

/* ---- opening ---- */
/**
 * Open the editor on track t, clip k (0-15, or 16 for the track's own sound). With host, it is drawn
 * inside host (docked in a screen, as Synth Mode's expanded track) instead of over the app; once docked
 * it stays there until closed, even when opened again without one (its own Track menu).
 */
export async function zenOpen(t, k, host) {
  /* the last clip's waiting change goes to that clip before this one opens */
  zeRememberNow();
  ZE.t = t;
  ZE.k = k;
  ZE.kind = S.tracks[t].type === 'drum' ? 'kit' : 'tone';
  if (!TABS[ZE.kind].some(x => x[0] === ZE.tab)) ZE.tab = 'common';
  const mem = clipMemory(ZE.kind, t, k);
  ZE.snd = mem || newSound(ZE.kind);
  /* nothing known about the clip: Roland's INIT TONE, which plays partial 1 (the table's start values
     switch every partial off, so Send all would silence the clip) */
  if (!mem && ZE.kind === 'tone') {
    ZE.snd.v['PMT.PMT1_PTL_SW'] = 1;
    /* and a saw on it, so the first note is heard (the table's start is a PCM wave set to Off) */
    ZE.snd.v['SPTL0.OSC_TYPE'] = 1;
    ZE.snd.v['SPTL0.VA_FORM'] = 0;
  }
  if (!mem) ZE.snd.known.clear();
  ZE.savedAt = 0;
  ZE.drop = 0;
  ZE.undo = [];
  ZE.redo = [];
  ZE.pend = {};
  ZE.srcNote = '';
  let ov = $('#zcOv');
  if (!ov) {
    ov = el('div', { id: 'zcOv', class: 'ptOv', role: 'dialog', 'aria-label': 'ZenCore editor' });
    document.body.append(ov);
    addEventListener('keydown', keys, true);
    addEventListener('keyup', keysUp, true);
  }
  if (host && ov.parentNode !== host) {
    host.append(ov);
    ov.className = 'zcDock';
    ov.setAttribute('role', 'region');
  }
  ZX.onState = status;
  ZX.onIdle = screenNudge;
  zeRender();
  zeUnmute(t);
  if (await zxConnect()) {
    zeUnmute(t);
    zeRead();
  } else status();
}
export function zenClose() {
  const o = $('#zcOv');
  if (o) o.remove();
  /* the Slime Lab over it closes with it (its timers and notes stop) */
  if (ZE.labClose) ZE.labClose(true);
  qwertyOff();
  holdOff();
  removeEventListener('keydown', keys, true);
  removeEventListener('keyup', keysUp, true);
  /* release every note the editor started, then Hold, All Notes Off and, when nothing is playing,
     All Sound Off, so no tone or tail carries on after closing */
  const ch = (S.tracks[ZE.t] && S.tracks[ZE.t].ch) || ZE.t + 1;
  try {
    for (const [c, b] of HELD.values()) noteOut(c, b, false);
    HELD.clear();
    const out = ZX.out || MIDI.out;
    if (out) {
      out.send([0xb0 | (ch - 1), 64, 0]);
      out.send([0xb0 | (ch - 1), 123, 0]);
      if (!TR.playing) out.send([0xb0 | (ch - 1), 120, 0]);
    }
  } catch (e) {}
  zeUnmute(ZE.t);
  if (ZE.snd) rememberClip(ZE.snd, ZE.t, ZE.k);
  ZX.onState = null;
  ZX.onIdle = null;
  clearTimeout(nudgeT);
}
/* while the editor is open it takes undo, redo and Escape (and keeps Space and the app's other
   shortcuts from reaching the song behind it) */
function keys(e) {
  /* the Slime Lab (zc-lab.js) has its own keys while it is open */
  if (!$('#zcOv') || $('#labOv') || $('[role=dialog][aria-modal]:not([hidden])') || $('.cmenu')) return;
  const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range';
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
    e.preventDefault();
    e.stopPropagation();
    zeUndo(e.shiftKey);
  } else if (e.key === 'Escape') {
    if ($('.zcPickPop')) return;
    e.stopPropagation();
    zenClose();
  } else if (!typing && !e.ctrlKey && !e.metaKey) {
    e.stopPropagation();
    if (e.repeat) return;
    /* the computer keyboard plays the sound: A W S E D F T G Y H U J K, Z and X move the octave */
    const k = e.key.toLowerCase(),
      semi = QWERTY.indexOf(k);
    if (semi >= 0 && !e.altKey && ZE.kind === 'tone') {
      const n = 12 * (5 + KEYOCT.oct) + semi;
      if (PLAYING.has(k)) return;
      PLAYING.set(k, audition(n, true));
      $('.zcKbK[data-n="' + n + '"]')?.classList.add('lit');
      e.preventDefault();
    } else if ((k === 'z' || k === 'x') && ZE.kind === 'tone') {
      KEYOCT.oct = Math.max(-3, Math.min(3, KEYOCT.oct + (k === 'x' ? 1 : -1)));
      redrawKeys();
    } else if (/^[1-4]$/.test(k) && ZE.kind === 'tone' && PART_TABS.includes(ZE.tab)) {
      /* 1-4 pick the partial */
      ZE.part = +k - 1;
      zeRender();
    } else if (k === '[' || k === ']') {
      /* [ and ] go to the page before or after */
      const tabs = TABS[ZE.kind],
        i = tabs.findIndex(x => x[0] === ZE.tab);
      ZE.tab = tabs[(i + (k === ']' ? 1 : tabs.length - 1)) % tabs.length][0];
      zeRender();
    }
  }
}
/* the computer keyboard as a piano: notes held by key, and its octave */
const QWERTY = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k'];
const PLAYING = new Map(),
  KEYOCT = { oct: -1 };
/* every computer-keyboard note let go (the editor closing, or the window losing focus with a key down) */
function qwertyOff() {
  for (const up of PLAYING.values())
    try {
      up();
    } catch (e) {}
  PLAYING.clear();
  document.querySelectorAll('.zcKbK.lit').forEach(x => x.classList.remove('lit'));
}
addEventListener('blur', qwertyOff);
function keysUp(e) {
  const k = e.key.toLowerCase(),
    up = PLAYING.get(k);
  if (!up) return;
  up();
  PLAYING.delete(k);
  document.querySelectorAll('.zcKbK.lit').forEach(x => x.classList.remove('lit'));
}

/* ---- the screen ---- */
/* previews and graphs that redraw while a value changes (cleared on each render) */
let WATCH = [];
function ctx() {
  return {
    kind: ZE.kind,
    snd: ZE.snd,
    part: ZE.part,
    key: ZE.key,
    get: key => ZE.snd.v[key],
    set: (key, v, final) => {
      apply(key, v);
      WATCH.forEach(f => f(key));
      if (final) {
        commit();
        zeRender();
      }
    },
    commit: () => {
      commit();
      zeRender();
    },
    watch: f => WATCH.push(f),
    mfxType,
    pickKey: i => {
      ZE.key = i;
      zeRender();
    },
    /* go to a page (the kit's pads open the key on Keys) */
    goTab: id => {
      ZE.tab = id;
      zeRender();
    },
    audition
  };
}
/** The editor's ctx for its pages and controls, with the editor's state as ze (the Slime Lab's Fine-tune). */
export const zeCtx = () => ({ ...ctx(), ze: ZE });
/* notes the editor's keyboard is holding: [channel, note] by 'ch:note' */
const HELD = new Map();
const noteOut = (ch, b, on) => {
  if (ZX.out) zxNote(ch, b, on);
  else if (MIDI.out) MIDI.out.send(on ? [0x90 | (ch - 1), b, 100] : [0x80 | (ch - 1), b, 0]);
};
/** Play note n on the edited track while the pointer is held (the keyboard and the Sound browser). */
/**
 * Play note n on the track while the pointer is held. manual: the caller releases it, with the function
 * returned (a key held on the computer keyboard, a latched note).
 */
export function audition(n, manual = false) {
  /* a pattern preview looping elsewhere stops, so the note is heard on its own (a song or Live set plays on) */
  if (TR.playing && TR.mode === 'pat') stopAll();
  const ch = S.tracks[ZE.t].ch || ZE.t + 1;
  const send = (b, on) => {
    noteOut(ch, b, on);
    if (on) HELD.set(ch + ':' + b, [ch, b]);
    else HELD.delete(ch + ':' + b);
  };
  send(n, true);
  if (manual) return () => send(n, false);
  /* release on pointer up, a cancelled touch or the window losing focus, so no note is left hanging */
  const up = () => {
    send(n, false);
    for (const ev of ['pointerup', 'pointercancel', 'blur']) removeEventListener(ev, up);
  };
  for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, up);
  return up;
}
/* two octaves to play the sound, from the computer keyboard's octave: white keys side by side, black keys on
   top, C named and the QWERTY letters on the keys they play; − + move the octave, Hold keeps a note on until
   it is pressed again */
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const KB = { hold: false, held: new Map() };
function holdOff() {
  for (const off of KB.held.values()) off();
  KB.held.clear();
  document.querySelectorAll('.zcKbK.held').forEach(x => x.classList.remove('held'));
}
function keyboard() {
  const base = 12 * (5 + KEYOCT.oct);
  const box = el('div', { class: 'zcKb', 'aria-label': 'Play notes' });
  const whites = [];
  for (let n = base; n <= base + 24; n++) if (![1, 3, 6, 8, 10].includes(n % 12)) whites.push(n);
  const w = 100 / whites.length;
  const key = (n, cls, style) => {
    const q = QWERTY[n - base];
    return el(
      'button',
      {
        type: 'button',
        class: 'zcKbK' + cls + (KB.held.has(n) ? ' held' : ''),
        style,
        title: 'Play ' + NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 1) + (q ? ' (key ' + q.toUpperCase() + ')' : ''),
        'data-n': n,
        onpointerdown: e => {
          e.preventDefault();
          if (!KB.hold) return audition(n);
          const b = e.currentTarget;
          if (KB.held.has(n)) {
            KB.held.get(n)();
            KB.held.delete(n);
            b.classList.remove('held');
          } else {
            KB.held.set(n, audition(n, true));
            b.classList.add('held');
          }
        }
      },
      n % 12 === 0 ? el('b', {}, 'C' + (Math.floor(n / 12) - 1)) : null,
      q ? el('kbd', {}, q.toUpperCase()) : null
    );
  };
  whites.forEach((n, i) => box.append(key(n, '', 'left:' + i * w + '%;width:' + w + '%')));
  whites.forEach((n, i) => {
    if ([0, 2, 5, 7, 9].includes(n % 12) && n < base + 24)
      box.append(key(n + 1, ' b', 'left:' + ((i + 1) * w - w * 0.32) + '%;width:' + w * 0.64 + '%'));
  });
  const oct = d => () => {
    KEYOCT.oct = Math.max(-3, Math.min(3, KEYOCT.oct + d));
    redrawKeys();
  };
  const tool = (label, fn, title, cls = '') =>
    el('button', { type: 'button', class: 'zcKbT' + cls, title, onclick: fn }, label);
  return el(
    'div',
    { class: 'zcKbWrap' },
    el(
      'div',
      { class: 'zcKbTools' },
      tool('−', oct(-1), 'Octave down (Z)'),
      el('span', { class: 'zcKbOct' }, 'C' + (Math.floor(base / 12) - 1)),
      tool('+', oct(1), 'Octave up (X)'),
      tool(
        'Hold',
        () => {
          KB.hold = !KB.hold;
          if (!KB.hold) holdOff();
          redrawKeys();
        },
        'Hold: a click keeps the note on until you click it again (for chords and slow sounds)',
        KB.hold ? ' on' : ''
      )
    ),
    box
  );
}
function redrawKeys() {
  const old = $('#zcOv .zcKbWrap');
  if (old) old.replaceWith(keyboard());
}
/** The status line: connection, reading, what was read. */
export function status() {
  const s = $('#zcStat');
  if (!s) return;
  const dn = DEVS[DEV].name;
  const st = {
    off: 'Not connected',
    asking: 'Asking the browser for SysEx access…',
    ready: 'Connected to ' + (ZX.out ? ZX.out.name : dn) + (ZE.live ? ', sending changes live' : ', live sending off'),
    blocked: 'SysEx access was blocked. Allow MIDI (with SysEx) for this page, or use the Windows app.',
    noport: 'No ' + dn + ' found. Plug it in by USB.'
  }[ZX.state];
  s.textContent = ZE.busy || st + (ZE.srcNote ? ' · ' + ZE.srcNote : '');
  s.className = 'zcStat ' + (ZX.state === 'ready' ? 'ok' : ZX.state === 'asking' ? '' : 'bad');
}
export function zeRender() {
  const ov = $('#zcOv');
  if (!ov || !ZE.snd) return;
  WATCH = [];
  const c = ctx(),
    tabs = TABS[ZE.kind],
    cur = tabs.find(x => x[0] === ZE.tab) || tabs[0];
  /* each page keeps its own scroll, and focus stays on the control it was on through a redraw */
  const old = $('.zcPage', ov);
  if (old && ZE.lastTab) (ZE.scroll = ZE.scroll || {})[ZE.lastTab] = old.scrollTop;
  const scroll = (ZE.scroll || {})[cur[0]] || 0;
  ZE.lastTab = cur[0];
  const a = document.activeElement,
    focusK = a && ov.contains(a) && a.closest('[data-k]') ? a.closest('[data-k]').dataset.k : null,
    focusSel =
      a && focusK
        ? a.tagName === 'SELECT'
          ? 'select'
          : a.tagName === 'INPUT'
            ? 'input'
            : a.tagName === 'BUTTON'
              ? 'button'
              : ''
        : '',
    focusId = a && ov.contains(a) && !focusK && a.dataset ? a.dataset.fid : null;
  /* the Slime Lab, open over the editor, stays open through a redraw */
  const lab = $('#labOv', ov);
  ov.textContent = '';
  const nav = el(
    'nav',
    { class: 'zcTabs' },
    ...tabs.map(([id, lab]) =>
      el(
        'button',
        {
          type: 'button',
          'data-fid': 'tab-' + id,
          class: 'zcTab' + (id === cur[0] ? ' on' : ''),
          onclick: () => ((ZE.tab = id), zeRender())
        },
        lab
      )
    )
  );
  const parts =
    ZE.kind === 'tone' && PART_TABS.includes(cur[0])
      ? partialBar(ZE, zeRender, (k, v) => c.set(k, v, true), partMenuBtn())
      : null;
  const page = el('div', { class: 'zcPage' }, cur[2](c));
  ov.append(
    el(
      'div',
      { class: 'ptBox zcBox' },
      headerBar(),
      el('div', { id: 'zcStat', class: 'zcStat' }),
      el('div', { class: 'zcBar' }, nav, parts),
      page,
      ZE.kind === 'tone' ? keyboard() : null
    )
  );
  page.scrollTop = scroll;
  if (lab) $('.zcBox', ov).append(lab);
  if (focusK) {
    const box = ov.querySelector('[data-k="' + focusK + '"]'),
      f = box && (box.querySelector(focusSel || 'input, select, button') || box);
    if (f && f.focus) f.focus({ preventScroll: true });
  } else if (focusId) ov.querySelector('[data-fid="' + focusId + '"]')?.focus({ preventScroll: true });
  status();
}
