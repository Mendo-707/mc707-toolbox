// MC-707 › Pattern Builder: make a pattern of any kind with the tools of a plugin. Start by picking what
// to make; each kind has a screen of its own (pb-screens.js), the drums as three tracks one above the
// other. The session strip (style, key, mode, bars, chords, tempo, swing) is shared, so every part made
// fits the others; a finished tone part can fill out the band (pb-band.js). Play loops it here (on the
// MC-707 and the preview sound); patterns go to My patterns, into the song at the playhead, or to the
// pattern editor.
//
// Keys: Space plays and stops, N a new idea, Ctrl+Z and Ctrl+Shift+Z undo and redo, Escape goes back.
//
// Owns: the window (W). Reads: S, TR.
import { el, toast } from '../core/dom.js';
import { S, addPattern, pushUndo, scheduleSave } from '../core/state.js';
import { placeClip } from '../core/song-model.js';
import { userSave } from '../library/user-lib.js';
import { pbType } from '../library/pb-params.js';
import { pbStyle } from '../library/pb-styles.js';
import { TR, scenesSwap, startScenes, stopAll } from '../services/transport.js';
import { openView } from '../song/lib-view.js';
import { renderArr } from '../song/arrangement.js';
import { renderEditor } from '../song/editor.js';
import { renderLibrary } from '../song/library-panel.js';
import { askDlg } from './dialogs.js';
import { setMode } from './mode.js';
import {
  DRUMS,
  PB,
  canUndo,
  drumLayers,
  drumSetup,
  isDrum,
  keep,
  make,
  makeScreen,
  patternOf,
  remember,
  TYPES,
  trackFor,
  undo
} from './pb-state.js';
import { chordStrip, sessionStrip } from './pb-harmony.js';
import { pbClipBack, pbClipDone, pbClipKind, pbLoadClip } from './pb-clip.js';
import { drumsView, pickView, toneView } from './pb-screens.js';
import { bandKept, bandMake, bandPlaying, bandView } from './pb-band.js';

const W = { ov: null, box: null, raf: 0, displays: [], onKey: null, playing: false };
/* the kinds the current screen works on (undo, New Idea and the actions use the first) */
const current = () => (PB.screen === 'drums' ? drumFocus() : PB.type);
/* the drum layer being worked on: the settings tab in the split setup, else the full kit picked */
const drumFocus = () =>
  drumSetup() === 'split' ? PB.drumTab : drumLayers().includes(PB.drumFocus) ? PB.drumFocus : 'full1';
const shown = () => (PB.screen === 'drums' ? drumLayers() : PB.screen === 'band' ? bandKept() : [PB.type]);
/* a kind's notes on this screen (the band's own parts on the band screen) */
const notesOf = t => (PB.screen === 'band' && t !== PB.band.src ? PB.band.parts[t] : PB.pats[t]) || [];

/* ---------- playing ---------- */
const parts = () => allParts().filter(Boolean);
function allParts() {
  /* (a part with no track of its type in the Track Setup isn't heard) */
  const p = (t, notes) =>
    trackFor(t) < 0 ? null : { t: trackFor(t), p: { ...patternOf(t), notes: notes || PB.pats[t] || [] } };
  const drums = () =>
    drumLayers()
      .filter(t => !PB.mute[t] && PB.pats[t] && PB.pats[t].length)
      .map(t => p(t));
  if (PB.screen === 'drums') return drums();
  if (PB.screen === 'band')
    return bandPlaying()
      .map(([t, n]) => p(t, n))
      .concat(PB.withDrums ? drums() : []);
  const out = [p(PB.type)];
  if (PB.withDrums) {
    drumLayers().forEach(t => make(t));
    out.push(...drums());
  }
  if (PB.withChords && PB.type !== 'chords') out.push(p('chords', make('chords')));
  return out;
}
/* the Swing knob is 0 (straight) to 75; playback's swing is 50 (straight) to 75 (full shuffle) */
const opts = () => ({ bpm: PB.ctx.bpm, swing: 50 + (Math.max(0, Math.min(75, +PB.ctx.swing || 0)) / 75) * 25 });
function play() {
  const ps = parts();
  if (!ps.length) return;
  startScenes([{ bars: PB.ctx.bars, parts: ps }], 0, true, opts());
  if (TR.scn) TR.scn.pb = true;
  W.playing = true;
  head();
}
/* while it plays, a change is heard from where it is */
function replay() {
  if (!W.playing) return;
  if (!(TR.playing && TR.scn && TR.scn.pb && scenesSwap(parts(), PB.ctx.bars, opts()))) play();
}
function stop() {
  if (TR.playing && TR.scn && TR.scn.pb) stopAll();
  W.playing = false;
  head();
}
function tick() {
  W.raf = requestAnimationFrame(tick);
  if (!W.box) return;
  const on = !!(TR.playing && TR.mode === 'scenes' && TR.scn && TR.scn.pb);
  if (W.playing && !on) ((W.playing = false), head());
  if (on !== W.on) W.box.classList.toggle('playing', (W.on = on));
  if (!on) return;
  /* every frame touches only the playheads (setting it on the whole window restyled all of it each
     frame, about 20 frames a second while playing), and only when it has moved */
  const st = (((TR.tick - TR.scn.from) % (PB.ctx.bars * 32)) / 2).toFixed(2);
  if (st === W.st && W.phs) return;
  W.st = st;
  if (!W.phs || !W.phs[0] || !W.phs[0].isConnected) {
    W.phs = [...W.box.querySelectorAll('.pbPh')];
    W.wraps = [...W.box.querySelectorAll('.pbCvWrap[data-span]')];
  }
  for (const ph of W.phs) ph.style.setProperty('--st', st);
  /* a grid showing other bars hides its playhead */
  for (const w of W.wraps) {
    const out = +st < +w.dataset.from || +st >= +w.dataset.from + +w.dataset.span;
    if (out !== w.classList.contains('phOut')) w.classList.toggle('phOut', out);
  }
}

/* ---------- actions ---------- */
async function askName(what) {
  return askDlg({
    title: 'Save to My Patterns',
    text: 'My patterns are kept in this browser and show in the library in every song.',
    input: true,
    def: pbStyle(PB.ctx.style)[1] + ' ' + what,
    ok: 'Save'
  });
}
async function saveMine() {
  const ts = shown();
  if (!ts.some(t => notesOf(t).length)) return void toast('Nothing to save: it’s empty');
  const name = await askName(ts.length > 1 ? (PB.screen === 'drums' ? 'Drums' : 'Band') : pbType(ts[0])[1]);
  if (!name) return;
  let n = 0;
  for (const t of ts)
    if (notesOf(t).length && userSave(patternOf(t, ts.length > 1 ? name + ' · ' + pbType(t)[1] : name, notesOf(t))))
      n++;
  toast(
    n
      ? 'Saved ' + n + (n === 1 ? ' pattern' : ' patterns') + ' to My patterns'
      : 'Could not save: the browser storage is full'
  );
  renderLibrary();
}
/* into the song at the playhead: each kind on its track (kinds that share a track are merged) */
function placeSong() {
  const ts = shown().filter(t => notesOf(t).length),
    at = Math.max(0, Math.floor(S.cursor)),
    byTrack = new Map();
  for (const t of ts) {
    const tr = trackFor(t);
    if (tr < 0) continue;
    if (!byTrack.has(tr)) byTrack.set(tr, []);
    byTrack.get(tr).push(t);
  }
  if (!byTrack.size)
    return void toast(
      ts.length ? 'Your Track Setup has no track for this: change it in Track Setup' : 'Nothing to place: it’s empty'
    );
  pushUndo();
  for (const [tr, list] of byTrack) {
    const p = patternOf(list[0], pbStyle(PB.ctx.style)[1] + ' ' + list.map(t => pbType(t)[1]).join(' + '));
    p.notes = list.flatMap(t => patternOf(t, '', notesOf(t)).notes);
    const pid = addPattern(p.type, p.name, p.bars, p.notes, { key: p.key, role: p.role, genre: p.genre });
    placeClip(tr, at, pid, p.bars);
  }
  scheduleSave();
  renderArr();
  renderLibrary();
  toast(
    'Placed ' +
      byTrack.size +
      (byTrack.size === 1 ? ' pattern' : ' patterns') +
      ' at bar ' +
      (at + 1) +
      (byTrack.size < ts.length ? ' (some share a track, so they were joined)' : '')
  );
}
function openEditor() {
  const t = current(),
    p = patternOf(t, pbStyle(PB.ctx.style)[1] + ' ' + pbType(t)[1]),
    tr = trackFor(t);
  if (tr < 0) return void toast('Your Track Setup has no track for this: change it in Track Setup');
  const pid = addPattern(p.type, p.name, p.bars, p.notes, { key: p.key, role: p.role, genre: p.genre });
  close();
  setMode('song');
  openView({ kind: 'proj', id: pid }, tr);
  scheduleSave();
  toast('In the pattern editor as a project pattern: place it with Place at playhead');
}
function backToClip() {
  if (!pbClipBack()) {
    pbClipDone();
    render();
    return void toast('That clip isn’t in the song any more');
  }
  stop();
  close();
  pbClipDone();
  renderArr();
  /* the pattern editor underneath shows the clip: draw it again with the new notes */
  renderEditor();
  toast('Back in the clip');
}
function newIdea() {
  const ts = [current()];
  ts.forEach(t => (remember(t), make(t, true)));
  keep();
  render();
  replay();
}
function doUndo(back) {
  if (undo(current(), back)) {
    keep();
    render();
    replay();
  }
}

/* ---------- drawing ---------- */
function go(a) {
  if (a === 'redraw') render();
  else if (a === 'play') replay();
  else if (a === 'band') {
    bandMake();
    PB.screen = 'band';
    render();
    replay();
  } else if (a.startsWith('draw:')) {
    const t = a.slice(5);
    W.displays.filter(d => d.t === t).forEach(d => d.draw(PB.pats[t]));
    head();
  } else if (a.startsWith('open:')) {
    const t = a.slice(5);
    if (DRUMS.includes(t)) ((PB.screen = 'drums'), (PB.drumTab = t));
    else if (/^full/.test(t)) ((PB.screen = 'drums'), (PB.drumFocus = t));
    else ((PB.screen = 'tone'), (PB.type = t));
    keep();
    render();
    replay();
  }
}
/* after the strips change the session: everything on the screen made again */
function changed(what) {
  if (what === 'style' || what === 'bars') for (const t of Object.keys(PB.edited)) PB.edited[t] = false;
  else if (what !== 'tempo') for (const t of Object.keys(PB.edited)) if (!isDrum(t)) PB.edited[t] = false;
  if (PB.screen === 'band' && what !== 'tempo') PB.screen = 'tone';
  keep();
  render();
  replay();
}
function head() {
  const h = W.box && W.box.querySelector('.pbHead');
  if (h) h.replaceWith(header());
}
function header() {
  const t = current(),
    sc = PB.screen,
    title =
      sc === 'pick' ? 'Choose a Part' : sc === 'drums' ? 'Drums' : sc === 'band' ? 'Fill Out the Band' : pbType(t)[1];
  const b = (label, on, attrs = {}) => el('button', { type: 'button', class: 'btn', onclick: on, ...attrs }, label);
  return el(
    'header',
    { class: 'pbHead' },
    el('div', { class: 'pbBrand' }, el('b', {}, 'Pattern'), el('span', {}, 'Builder')),
    sc !== 'pick' && sc !== 'band'
      ? b('‹ Parts', () => ((PB.screen = 'pick'), keep(), render()), {
          class: 'btn pbBack',
          title: 'Back to the parts (Escape)'
        })
      : '',
    sc === 'band'
      ? b('‹ ' + pbType(PB.band.src)[1], () => go('open:' + PB.band.src), {
          class: 'btn pbBack',
          title: 'Back to your part (Escape)'
        })
      : '',
    el('div', { class: 'pbTitle' }, el('h2', { id: 'pbTitle' }, title)),
    sc !== 'pick'
      ? el(
          'div',
          { class: 'pbTransport' },
          el(
            'button',
            {
              type: 'button',
              class: 'pbPlay' + (W.playing ? ' on' : ''),
              'aria-label': W.playing ? 'Stop' : 'Play',
              title: 'Play and stop (Space)',
              onclick: () => (W.playing ? stop() : play())
            },
            W.playing ? '■' : '▶'
          ),
          sc !== 'band'
            ? b('↶', () => doUndo(true), { title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', disabled: !canUndo(t) })
            : '',
          sc !== 'band'
            ? b('↷', () => doUndo(false), {
                title: 'Redo (Ctrl+Shift+Z)',
                'aria-label': 'Redo',
                disabled: !canUndo(t, false)
              })
            : '',
          sc !== 'band'
            ? b('🎲 New idea', newIdea, { class: 'btn pbIdea', title: 'A new pattern with the same settings (N)' })
            : b('🎲 New band', () => go('band'), { class: 'btn pbIdea' })
        )
      : '',
    sc !== 'pick'
      ? el(
          'div',
          { class: 'pbActs' },
          b('⤓ My patterns', saveMine, { title: 'Keep ' + (sc === 'tone' ? 'it' : 'them') + ' in your own library' }),
          b('Place in song', placeSong, {
            title: 'Put ' + (sc === 'tone' ? 'it' : 'them') + ' in the song at the playhead, each on its track'
          }),
          sc !== 'band' ? b('Edit…', openEditor, { title: 'Open ' + pbType(t)[1] + ' in the pattern editor' }) : '',
          sc !== 'band' && pbClipKind() === t
            ? b('↩ Back to the clip', backToClip, {
                class: 'btn pbBack',
                title: 'Put ' + pbType(t)[1] + ' back into the clip it came from (Ctrl+Z in the song undoes it)'
              })
            : ''
        )
      : '',
    el(
      'button',
      {
        type: 'button',
        class: 'btn pbClose',
        'aria-label': 'Close',
        title: 'Close (Escape from the parts)',
        onclick: () => close()
      },
      '✕'
    )
  );
}
function render() {
  if (!W.box) return;
  document.querySelectorAll('.pbPop').forEach(x => x.remove());
  if (PB.screen === 'band' && !PB.band) PB.screen = 'tone';
  if (PB.screen !== 'pick') makeScreen();
  W.displays = [];
  const sc = PB.screen,
    body =
      sc === 'pick'
        ? pickView(go)
        : sc === 'drums'
          ? drumsView(go, W.displays)
          : sc === 'band'
            ? bandView(go, W.displays)
            : toneView(go, W.displays);
  W.box.replaceChildren(
    header(),
    el('div', { class: 'pbStrips' }, sessionStrip(changed, sc === 'drums'), sc === 'tone' ? chordStrip(changed) : ''),
    el('div', { class: 'pbBody' }, body)
  );
  W.box.dataset.screen = sc;
  W.phs = null;
  W.on = undefined;
  W.st = '';
  /* the displays follow their space: drawn once laid out (the observer's first report comes then), and
     again whenever the stage changes size; at most once a frame (they used to draw twice per change) */
  if (W.ro) W.ro.disconnect();
  const redraw = () => W.displays.forEach(d => d.draw());
  let raf = 0;
  const soon = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(redraw);
  };
  const stages = W.box.querySelectorAll('.pbStage, .pbBand');
  if (window.ResizeObserver && stages.length) {
    W.ro = new ResizeObserver(soon);
    stages.forEach(x => W.ro.observe(x));
  } else soon();
}

/* ---------- the window ---------- */
function onKey(e) {
  if (!W.ov) return;
  const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox';
  if (document.querySelector('.askBack')) return;
  if (e.key === 'Escape') {
    /* a popover, or a roll with notes selected, takes Escape first */
    if (document.querySelector('.pbPop') || +(e.target.dataset && e.target.dataset.sel) > 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (PB.screen === 'pick') close();
    else if (PB.screen === 'band') go('open:' + PB.band.src);
    else {
      PB.screen = 'pick';
      keep();
      render();
    }
    return;
  }
  if (typing) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space' && PB.screen !== 'pick') {
    e.preventDefault();
    e.stopPropagation();
    W.playing ? stop() : play();
  } else if ((e.ctrlKey || e.metaKey) && k === 'z' && PB.screen !== 'band') {
    e.preventDefault();
    e.stopPropagation();
    doUndo(!e.shiftKey);
  } else if (k === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && /drums|tone/.test(PB.screen)) {
    e.preventDefault();
    e.stopPropagation();
    newIdea();
  }
}
function close(keepClip = false) {
  /* closed: no clip to go back to (opening from a clip keeps the one it just brought in) */
  if (!keepClip) pbClipDone();
  stop();
  cancelAnimationFrame(W.raf);
  if (W.onKey) document.removeEventListener('keydown', W.onKey, true);
  window.removeEventListener('resize', W.onResize);
  if (W.ro) W.ro.disconnect();
  if (W.ov) W.ov.remove();
  W.ov = W.box = W.onKey = null;
}
/** Open the Pattern Builder (on a kind's screen when given one). */
export function patternBuilderOpen(type, fromClip = false) {
  close(fromClip);
  /* a kind the builder doesn't make (from an odd clip) opens where it was, instead of failing */
  if (type && !/^full/.test(type) && !DRUMS.includes(type) && !TYPES.includes(type)) type = '';
  if (type && /^full/.test(type)) PB.screen = 'drums';
  else if (type) {
    if (DRUMS.includes(type)) ((PB.screen = 'drums'), (PB.drumTab = type));
    else ((PB.screen = 'tone'), (PB.type = type));
  } else if (PB.screen === 'band') PB.screen = 'tone';
  W.box = el('div', { class: 'pbBox' });
  W.ov = el(
    'div',
    { id: 'pbOv', class: 'pbOv', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pbTitle', tabindex: -1 },
    W.box
  );
  document.body.append(W.ov);
  W.onKey = onKey;
  document.addEventListener('keydown', onKey, true);
  W.onResize = () => W.displays.forEach(d => d.draw());
  window.addEventListener('resize', W.onResize);
  render();
  tick();
  W.ov.focus();
}
export const patternBuilderShown = () => !!W.ov;
/** Open in Pattern Builder (the pattern editor): the clip's pattern as the builder's part, to send back. */
export function patternBuilderFromClip(c) {
  const r = pbLoadClip(c);
  if (!r) return;
  patternBuilderOpen(r.kind, true);
  if (r.long) toast('Its first 8 bars are in the builder (the most it makes); the rest stays as it is');
}
