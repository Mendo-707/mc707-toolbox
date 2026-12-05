// Scene Mode's menus and the actions behind them: a clip's menu (edit, pattern, tone, transpose, play it,
// which scenes play it, write it, copy, paste, move, clear, its notes and sound on the MC-707), a scene's
// menu (play, loop, write, add, copy, move, remove), a scene's track chip (which clip it plays), a
// track's menu (write and check its clips), and the keys Scene Mode answers.
//
// Reads: S, SC.
// Calls up the layers through hooks (core/hooks.js).
import { pumpOpen } from './pump.js';
import { toast } from '../core/dom.js';
import { ED, S, pushUndo, redo, undo } from '../core/state.js';
import { DEV, DEVS, devNum } from '../core/device.js';
import { curPat, touch } from '../core/song-model.js';
import { clipState } from '../core/scene-model.js';
import { hooks } from '../core/hooks.js';
import { drawEditor } from '../song/editor.js';
import { showMenu } from '../ui/menu.js';
import { startPat } from '../services/transport.js';
import { clipNotesToMine } from '../zen/zc-seq.js';
import {
  SC,
  addRow,
  clearClip,
  clipAt,
  copyOf,
  edit,
  freeClip,
  moveRow,
  pasteClip,
  removeRow,
  rows,
  setPattern,
  setPick,
  setTone,
  setTranspose,
  swapClips,
  toneOf
} from './model.js';
import { pickPattern } from './pick-pattern.js';
import { pickTone } from './pick-tone.js';
import { sceneLabel } from './names.js';
import { clipPattern, writeOneClip, writeOneScene, writeTrack } from './write.js';
import { checkTrack } from './check.js';

/**
 * Choose the pattern for clip k of track t. A new clip also goes into the selected scene when that scene
 * plays nothing on the track. after() runs once it is in.
 */
export function choosePattern(t, k, after) {
  const c = clipAt(t, k),
    r = rows()[SC.row];
  pickPattern(
    t,
    'clip ' + (k + 1),
    pid => {
      setPattern(t, k, pid, !c && r && r.pick[t] < 0 ? SC.row : null);
      if (after) after();
    },
    c && c.pat
  );
}
/** Choose the tone for clip k of track t (it needs a pattern first). */
export function chooseTone(t, k) {
  const c = clipAt(t, k);
  if (!c) return toast('Choose a pattern for this clip first');
  const tn = toneOf(c);
  pickTone(t, 'clip ' + (k + 1), tone => setTone(t, k, tone), tn && tn.name);
}
/** Play clip k of track t on its own, on a loop. */
export function playClip(t, k) {
  const c = clipAt(t, k);
  if (c) startPat(clipPattern(c), t);
}

/** A clip's menu at x, y. onEdit(t, k, tab) opens it in the editor. */
export function clipMenu(t, k, x, y, onEdit) {
  const c = clipAt(t, k),
    tr = (c && c.tr) || 0,
    tone = S.tracks[t].type === 'tone',
    r = rows()[SC.row],
    st = clipState(S.scn || { clips: [[]], done: { c: {} } }, S.patterns, t, k);
  const shift = d => ({ label: (d > 0 ? '+' : '') + d, action: () => setTranspose(t, k, tr + d) });
  const free = Array.from({ length: 16 }, (_, j) => j).filter(j => j !== k);
  showMenu(x, y, [
    c ? { label: 'Edit the Notes', action: () => onEdit(t, k, 'notes') } : null,
    c ? { label: 'Edit the Sound (ZenCore)', action: () => onEdit(t, k, 'sound') } : null,
    { label: c ? 'Change Pattern…' : 'Choose a Pattern…', action: () => choosePattern(t, k) },
    c && tone ? { label: toneOf(c) ? 'Change Tone…' : 'Choose a Tone…', action: () => chooseTone(t, k) } : null,
    c && tone && toneOf(c) ? { label: 'Keep the MC-707 Clip’s Own Sound', action: () => setTone(t, k, null) } : null,
    c && tone
      ? {
          label: 'Transpose' + (tr ? ' (' + (tr > 0 ? '+' : '') + tr + ')' : ''),
          sub: [shift(1), shift(-1), shift(12), shift(-12), { label: 'None', action: () => setTranspose(t, k, 0) }]
        }
      : null,
    c ? { label: 'Play It on Its Own', action: () => playClip(t, k) } : null,
    c
      ? {
          label: 'Pump (sidechain)…' + (c.pump ? ' · ' + (c.pump.mode === 'level' ? 'Volume' : 'Filter') : ''),
          action: () => pumpOpen(t, k)
        }
      : null,
    '-',
    c && r
      ? r.pick[t] === k
        ? { label: 'Take it out of scene ' + sceneLabel(SC.row), action: () => setPick(SC.row, t, -1) }
        : { label: 'Play it in scene ' + sceneLabel(SC.row), action: () => setPick(SC.row, t, k) }
      : null,
    c
      ? { label: 'Write it to the MC-707' + (st === 'written' ? ' again' : ''), action: () => writeOneClip(t, k) }
      : null,
    '-',
    c ? { label: 'Copy', hint: 'Ctrl+C', action: () => (SC.copy = copyOf(c)) } : null,
    SC.copy ? { label: 'Paste', hint: 'Ctrl+V', action: () => paste(t, k) } : null,
    c
      ? {
          label: 'Move or Swap With',
          sub: free.map(j => ({
            label: 'clip ' + (j + 1) + (clipAt(t, j) ? ' (swap)' : ''),
            action: () => swapClips(t, k, j)
          }))
        }
      : null,
    c ? { label: 'Clear', hint: 'Del', danger: true, action: () => clearClip(t, k) } : null,
    '-',
    { label: 'On the MC-707: read its notes into My patterns', action: () => clipNotesToMine(t, k) },
    { label: 'On the MC-707: open its sound in the ZenCore editor', action: () => hooks.zenOpen(t, k) }
  ]);
}
function paste(t, k) {
  if (!pasteClip(t, k, SC.copy)) toast('That clip is for the other kind of track (drums and tones don’t mix)');
}
/** A scene's track chip: which of the track's clips the scene plays. */
export function chipMenu(i, t, x, y) {
  const q = S.scn,
    have = Array.from({ length: 16 }, (_, k) => k).filter(k => q.clips[t][k]);
  showMenu(x, y, [
    ...have.map(k => ({
      label: 'Clip ' + (k + 1) + ': ' + S.patterns[q.clips[t][k].pat].name,
      checked: q.rows[i].pick[t] === k,
      action: () => setPick(i, t, k)
    })),
    have.length ? '-' : null,
    {
      label: 'A New Clip…',
      disabled: freeClip(t) < 0,
      action: () => {
        const k = freeClip(t);
        pickPattern(t, 'clip ' + (k + 1), pid => setPattern(t, k, pid, i));
      }
    },
    { label: 'Nothing on track ' + devNum(t), checked: q.rows[i].pick[t] < 0, action: () => setPick(i, t, -1) }
  ]);
}
/** A scene's menu at x, y. play(i, loop) plays from it. */
export function sceneMenu(i, x, y, play) {
  const n = rows().length;
  showMenu(x, y, [
    { label: 'Play from This Scene', action: () => play(i, false) },
    { label: 'Loop This Scene', action: () => play(i, true) },
    { label: 'Write It to the MC-707', action: () => writeOneScene(i) },
    '-',
    { label: 'Add a Scene Before It', action: () => addRow(i - 1) },
    { label: 'Add a Scene After It', action: () => addRow(i) },
    { label: 'Copy It Below', action: () => addRow(i, true) },
    { label: 'Move Up', disabled: i === 0, action: () => moveRow(i, -1) },
    { label: 'Move Down', disabled: i === n - 1, action: () => moveRow(i, 1) },
    '-',
    { label: 'Remove the Scene', danger: true, action: () => removeRow(i) }
  ]);
}
/** A track's menu (its name on the board). */
export function trackMenu(t, x, y) {
  showMenu(x, y, [
    { label: 'Write Its New and Changed Clips', action: () => writeTrack(t) },
    { label: 'Write All Its Clips', action: () => writeTrack(t, true) },
    { label: 'Check Its 16 Clips on the MC-707 (Read-Only)', action: () => checkTrack(t) },
    '-',
    { label: 'Take It Out of Every Scene', action: () => edit(q => q.rows.forEach(r => (r.pick[t] = -1))) }
  ]);
}

/* keys while working in the docked pattern editor: delete or clear the selected notes, select all */
function editorKey(e, mod, k) {
  const p = curPat();
  if (!p) return false;
  if ((e.key === 'Delete' || e.key === 'Backspace') && ED.selNotes.size) {
    e.preventDefault();
    pushUndo();
    p.notes = p.notes.filter(n => !ED.selNotes.has(n));
    ED.selNotes.clear();
    touch(p);
    drawEditor();
    return true;
  }
  if (e.key === 'Escape' && ED.selNotes.size) return (ED.selNotes.clear(), drawEditor(), true);
  if (mod && k === 'a') {
    e.preventDefault();
    p.notes.forEach(n => ED.selNotes.add(n));
    drawEditor();
    return true;
  }
  return false;
}
/**
 * Scene Mode's keys. Returns true when it used the key. togglePlay plays or stops; open(t, k) opens or
 * fills the selected clip.
 */
export function sceneKey(e, togglePlay, open) {
  const mod = e.ctrlKey || e.metaKey,
    k = e.key.toLowerCase();
  if (e.code === 'Space') return (e.preventDefault(), togglePlay(), true);
  if (mod && (k === 'z' || k === 'y')) {
    e.preventDefault();
    (k === 'y' || e.shiftKey ? redo : undo)();
    SC.draw();
    return true;
  }
  if (SC.inDock) return editorKey(e, mod, k);
  if (!S.scn) return false;
  const c = clipAt(SC.t, SC.k);
  if (mod && k === 'c' && c) return ((SC.copy = copyOf(c)), toast('Copied clip ' + (SC.k + 1)), true);
  if (mod && k === 'v' && SC.copy) return (paste(SC.t, SC.k), true);
  if (e.key === 'Delete' || e.key === 'Backspace') return (clearClip(SC.t, SC.k), true);
  if (e.key === 'Enter') return (open(SC.t, SC.k), true);
  if (e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault();
    SC.row = Math.max(0, Math.min(rows().length - 1, SC.row + (e.key === 'PageUp' ? -1 : 1)));
    SC.draw();
    return true;
  }
  /* the board as the MC-707's CLIP screen: tracks across, clips down */
  const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!mv) return false;
  e.preventDefault();
  /* across the tracks the device has (the MC-101 has four) */
  if (mv[0]) {
    const ts = DEVS[DEV].tracks,
      i = Math.max(0, ts.indexOf(SC.t));
    SC.t = ts[Math.max(0, Math.min(ts.length - 1, i + mv[0]))];
  }
  SC.k = Math.max(0, Math.min(15, SC.k + mv[1]));
  SC.draw();
  return true;
}
