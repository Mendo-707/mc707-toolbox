// MC-707 › Kit builder: make a drum kit on the computer from the MC-707's own drum instruments, hear them as
// you go, and save the kit to your sound library or as a project file to load on the MC-707.
//
// Setting up (kit-setup.js), once: read the MC-707 system update file (the instruments and the INIT KIT to
// build on), save the audition project and load it on the MC-707 (every instrument on a key of track 1), then
// let the app record every instrument over USB audio, so they play here with no MC-707 connected. Until then
// an instrument plays on the MC-707 itself. A kit reaches the MC-707 only in a project file: it ignores new
// instruments sent over USB (docs/MC707-SYSEX.md).
//
// The window is drawn once; picking, filling and changing pads redraws only the pads and the pad's settings,
// so the instrument list keeps its place. Keys Q-I and A-K play the pads, Ctrl+Z undoes, Escape closes.
//
// Owns: KB (the kit being built; localStorage 'mc707-kitbuilder'). Reads: S, ZS.
import { showMenu } from './menu.js';
import { el, toast } from '../core/dom.js';
import { S } from '../core/state.js';
import { mpjBlank, mpjFill } from '../core/mpj-write.js';
import { drumInst } from '../zen/zc-drum-insts.js';
import { newSound } from '../zen/zc-tone.js';
import { ZS, soundAddMany, soundsLoad } from '../zen/zc-sounds.js';
import { askDlg } from './dialogs.js';
import { writeFile } from './template-builder.js';
import { PAD_NOTES, kbRecKeys, kbSetGet, kitBytes } from './kit-data.js';
import { KR, kbLive, kbPlay } from './kit-record.js';
import { groupList, groupOf, kitBrowser } from './kit-browser.js';
import { PAD_KEYS, kitPadPanel, kitPads } from './kit-pads.js';
import { recShow, recordAll, setupView } from './kit-setup.js';
import { GROOVES, KBEAT, beatPlay, beatStop } from './kit-beat.js';

const KEY = 'mc707-kitbuilder';
const blankPad = () => ({ inst: 0, level: 110, pan: 0, rev: 60, tune: 0, fine: 0, choke: 0 });
export const KB = (() => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (x && Array.isArray(x.pads) && x.pads.length === 16) return { sel: 8, groove: 'house', ...x };
  } catch (e) {}
  return { name: 'MY KIT', sel: 8, groove: 'house', pads: Array.from({ length: 16 }, blankPad) };
})();
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(KB));
  } catch (e) {}
};
const W = { set: null, rec: new Set(), ov: null, list: null, setupOpen: null, onKey: null };
const name = n => (n > 1 ? drumInst(n).name : '');
const group = n => (n > 1 ? groupOf(drumInst(n)) : '');
const filled = () => KB.pads.some(p => p.inst > 1);

/* ---------- undo ---------- */
const UNDO = [],
  REDO = [];
let lastPush = 0;
/* before a change: the kit as it was (a run of slider moves is one step) */
function snap(merge) {
  if (merge && Date.now() - lastPush < 700) return void (lastPush = Date.now());
  UNDO.push(JSON.stringify({ name: KB.name, pads: KB.pads }));
  if (UNDO.length > 60) UNDO.shift();
  REDO.length = 0;
  lastPush = merge ? Date.now() : 0;
}
function undo(back = true) {
  const from = back ? UNDO : REDO,
    to = back ? REDO : UNDO;
  if (!from.length) return toast(back ? 'Nothing to undo' : 'Nothing to redo');
  to.push(JSON.stringify({ name: KB.name, pads: KB.pads }));
  Object.assign(KB, JSON.parse(from.pop()));
  keep();
  /* (only the pads and the name: the list keeps its place) */
  drawPads();
}
/* the undo and redo buttons, after a change that redraws nothing else */
function undoBtns() {
  const q = l => W.ov && W.ov.querySelector('.kbHead [aria-label="' + l + '"]');
  if (q('Undo')) q('Undo').disabled = !UNDO.length;
  if (q('Redo')) q('Redo').disabled = !REDO.length;
}

/* ---------- saving ---------- */
const padsForKit = () => KB.pads.map((p, i) => ({ ...p, note: PAD_NOTES[i] })).filter(p => p.inst > 1);
async function saveLibrary() {
  if (!filled()) return toast('Put some sounds on the pads first');
  const made = kitBytes(W.set, padsForKit(), KB.name);
  const snd = newSound('kit');
  snd.v['KCMN.NAME'] = KB.name;
  /* (the instruments in the sound too, so two kits of one name are two sounds) */
  padsForKit().forEach(p => (snd.v['KPTL' + (p.note - 21) + '.INST_NUM'] = p.inst - 1));
  await soundsLoad();
  const n = await soundAddMany([{ snd, name: KB.name, src: 'kitbuilder', mpj: made.mpj }]);
  toast(
    n
      ? 'Saved “' + KB.name + '” to your sounds: pick it for a drum clip in Scene Mode or the Template builder'
      : 'That kit is already in your sounds'
  );
  drawHead();
}
async function saveProject() {
  if (!filled()) return toast('Put some sounds on the pads first');
  const made = kitBytes(W.set, padsForKit(), KB.name),
    u8 = await mpjBlank(['drum', 'drum', 'drum', 'tone', 'tone', 'tone', 'tone', 'tone']),
    nm = KB.name.slice(0, 16);
  mpjFill(u8, {
    name: nm,
    bpm: 120,
    clips: [{ t: 0, k: 0, size: 1, steps: 16, slots: [], name: nm }],
    scenes: [],
    sounds: [{ t: 0, k: 0, kind: 'kit', rec: made.rec, keys: made.keys }]
  });
  const where = await writeFile((nm.replace(/[^\w\- ]+/g, '').trim() || 'MY KIT') + '.mpj', u8);
  if (where) toast('Saved: load it on the MC-707 (PROJECT › LOAD); the kit is on track 1, clip 1');
}
/* start from a kit in your sounds (a factory kit, or one made here): its pads' instruments and settings */
async function loadKit(e) {
  if (
    filled() &&
    !(await askDlg({
      title: 'Start from ' + e.name + '?',
      text: 'Its 16 pads replace the ones here (Ctrl+Z brings them back).',
      ok: 'Start from it'
    }))
  )
    return drawHead();
  try {
    const rec = Uint8Array.from(atob(e.mpj.rec), c => c.charCodeAt(0)),
      s8 = v => (v > 127 ? v - 256 : v);
    snap();
    KB.pads = PAD_NOTES.map(note => {
      const o = 0xa0 + (note - 21) * 20,
        n = rec[o] | (rec[o + 1] << 8);
      return {
        inst: n ? n + 1 : 0,
        level: rec[o + 6],
        pan: s8(rec[o + 8]),
        rev: rec[o + 10],
        tune: s8(rec[o + 13]),
        fine: s8(rec[o + 14]),
        choke: rec[o + 11]
      };
    });
    KB.name = e.name.toUpperCase().slice(0, 16);
    keep();
    drawAll();
  } catch (err) {
    toast('That kit could not be read');
  }
}

/* ---------- hearing and filling ---------- */
async function hear(no, o = {}) {
  if (KR.on) return void toast('Recording the instruments: they can be heard when it is done (or Stop it)');
  const how = await kbPlay(W.set, no, o);
  if (!how)
    toast(
      kbLive()
        ? 'Nothing played: load KIT AUDITION on the MC-707 (step 2)'
        : 'Connect the MC-707 with KIT AUDITION loaded, or record the instruments, to hear them'
    );
}
/* a pad played (a click on it, or its key): it lights as it sounds */
function hit(i) {
  const p = KB.pads[i];
  if (p.inst <= 1) return;
  hear(p.inst, p);
  const b = W.ov && W.ov.querySelector('.kbPad[data-pad="' + i + '"]');
  if (b) (b.classList.remove('hit'), void b.offsetWidth, b.classList.add('hit'));
}
function put(no, i = KB.sel) {
  const was = KB.pads[i],
    g = groupOf(drumInst(no)),
    wasHat = was.inst > 1 && groupOf(drumInst(was.inst)) === 'Hats';
  snap();
  KB.pads[i] = {
    ...was,
    inst: no,
    /* as the factory kits do: hats cut each other off (group 1), kicks stay drier */
    choke: g === 'Hats' ? was.choke || 1 : wasHat && was.choke === 1 ? 0 : was.choke,
    rev: g === 'Kicks' && (was.rev ?? 60) === 60 ? 30 : (was.rev ?? 60)
  };
  KB.sel = i;
  keep();
  drawPads();
  hit(i);
}
function swap(a, b, copy) {
  snap();
  const x = KB.pads[a];
  if (copy) KB.pads[b] = { ...x };
  else [KB.pads[a], KB.pads[b]] = [KB.pads[b], x];
  KB.sel = b;
  keep();
  drawPads();
}
/* right-click a pad: play it, its group's next or previous sound, copy and paste it, clear it */
let PADCLIP = null;
function padMenu(i, e) {
  const p = KB.pads[i],
    full = p.inst > 1,
    at = d => () => ((KB.sel = i), step(d));
  showMenu(e.clientX, e.clientY, [
    { label: 'Play', disabled: !full, action: () => hit(i) },
    { label: 'Next Sound in Its Group', disabled: !full, action: at(1) },
    { label: 'Previous Sound in Its Group', disabled: !full, action: at(-1) },
    '-',
    { label: 'Copy Pad', disabled: !full, action: () => (PADCLIP = { ...p }) },
    {
      label: 'Paste Onto This Pad',
      disabled: !PADCLIP,
      action: () => (snap(), (KB.pads[i] = { ...PADCLIP }), (KB.sel = i), keep(), drawPads(), hit(i))
    },
    '-',
    {
      label: 'Clear Pad',
      danger: true,
      disabled: !full,
      action: () => (snap(), (KB.pads[i] = blankPad()), keep(), drawPads())
    }
  ]);
}
/* the next or previous sound of the pad's group */
function step(d) {
  const p = KB.pads[KB.sel],
    list = groupList(group(p.inst), W.set.count),
    i = list.indexOf(p.inst);
  if (i < 0 || !list.length) return;
  put(list[(i + d + list.length) % list.length]);
  W.list.show(KB.pads[KB.sel].inst);
}

/* ---------- drawing ---------- */
function drawHead() {
  const head = W.ov && W.ov.querySelector('.kbHead');
  if (!head) return;
  const kits = ZS.list.filter(e => e.kind === 'kit' && e.mpj);
  /* (replaceChildren would write a null out as text) */
  const kids = [
    el('h3', {}, 'Kit Builder'),
    el('input', {
      type: 'text',
      class: 'kbKitName',
      maxlength: 16,
      value: KB.name,
      'aria-label': 'Kit name',
      title: 'The kit’s name (16 letters, as the MC-707 shows it)',
      /* (one undo step for a run of typing, taken at the first key) */
      oninput: e => (snap(true), (KB.name = e.target.value.toUpperCase().slice(0, 16)), keep(), undoBtns())
    }),
    W.set
      ? el(
          'select',
          {
            class: 'kbStart',
            'aria-label': 'Start from a kit',
            onchange: e => {
              if (e.target.value === 'new') return newKit();
              const k = kits.find(x => x.id === e.target.value);
              if (k) loadKit(k);
            }
          },
          el('option', { value: '' }, 'Start from…'),
          el('option', { value: 'new' }, 'An empty kit'),
          kits.length
            ? null
            : el('option', { disabled: true }, 'Factory kits: add them in the Sound browser (Grab from)'),
          ...(kits.length
            ? [
                el(
                  'optgroup',
                  { label: 'Kits in your sounds' },
                  ...kits.map(k => el('option', { value: k.id }, k.name))
                )
              ]
            : [])
        )
      : null,
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        title: 'Undo (Ctrl+Z)',
        'aria-label': 'Undo',
        disabled: !UNDO.length,
        onclick: () => undo()
      },
      '↶'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        title: 'Redo (Ctrl+Y)',
        'aria-label': 'Redo',
        disabled: !REDO.length,
        onclick: () => undo(false)
      },
      '↷'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn',
        disabled: !W.set,
        onclick: saveLibrary,
        title: 'Into your sounds, for Scene Mode’s drum clips, Save as project and the Template builder'
      },
      'Save to my sounds'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn primary',
        disabled: !W.set,
        onclick: saveProject,
        title: 'A project with this kit on track 1, clip 1, to load on the MC-707'
      },
      'Save as project file…'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn',
        'aria-label': 'Close',
        title: 'Close (Escape). The kit stays here for next time.',
        onclick: close
      },
      '✕'
    )
  ];
  head.replaceChildren(...kids.filter(Boolean));
}
async function newKit() {
  if (
    filled() &&
    !(await askDlg({
      title: 'Start an empty kit?',
      text: 'The pads are cleared (Ctrl+Z brings them back).',
      ok: 'Clear the pads'
    }))
  )
    return drawHead();
  snap();
  KB.pads = Array.from({ length: 16 }, blankPad);
  KB.name = 'MY KIT';
  keep();
  drawAll();
}
function drawSetup() {
  const box = W.ov && W.ov.querySelector('.kbSetupBox');
  if (!box) return;
  const all = W.set ? W.set.count - 1 : 0,
    recd = W.rec.size,
    /* (the pads too: their Play and Hear wait while recording) */
    ui = { steps: () => (drawSetup(), drawPads()), recorded: no => W.list && W.list.recorded(no), all: drawAll };
  /* the steps until something is recorded (or when asked for); after that, and while recording, one line */
  const open = !W.set || (W.setupOpen ?? recd === 0);
  if (open && !KR.on) {
    box.replaceChildren(
      setupView(W, ui),
      W.set && recd
        ? el(
            'button',
            { type: 'button', class: 'btn sm kbFold', onclick: () => ((W.setupOpen = false), drawSetup()) },
            'Hide the steps'
          )
        : ''
    );
  } else {
    const done = recd >= all;
    const view = setupView(W, ui);
    box.replaceChildren(
      el(
        'div',
        { class: 'kbReady' + (done ? ' done' : '') },
        done ? el('b', {}, '✓') : null,
        /* (counted up by recShow while recording) */
        el('b', { class: 'kbRecCount', 'data-all': all }, recd + ' of ' + all + ' recorded'),
        el(
          'span',
          { class: 'hint' },
          done
            ? 'They play here without the MC-707.'
            : KR.on
              ? 'Recording now.'
              : 'The rest play on the MC-707 with KIT AUDITION loaded.'
        ),
        !done && !KR.on
          ? el(
              'button',
              { type: 'button', class: 'btn sm primary', disabled: !kbLive(), onclick: () => recordAll(W, ui) },
              'Record the rest'
            )
          : null,
        el('button', { type: 'button', class: 'btn sm', onclick: () => ((W.setupOpen = true), drawSetup()) }, 'Setup…')
      ),
      /* (the recording panel lives in the steps' view) */
      view.querySelector('.kbRec')
    );
  }
  recShow(W);
}
/* what had the focus in an area about to be drawn again, to give it back after (a pad, or a control by name) */
function focusKey(area) {
  const a = document.activeElement;
  if (!a || !area.contains(a)) return null;
  if (a.dataset.pad) return '[data-pad="' + a.dataset.pad + '"]';
  const l = a.getAttribute('aria-label');
  if (l) return '[aria-label="' + l.replace(/"/g, '') + '"]';
  return a.textContent ? { text: a.textContent, tag: a.tagName } : null;
}
function refocus(area, k) {
  if (!k) return;
  const b =
    typeof k === 'string'
      ? area.querySelector(k)
      : [...area.querySelectorAll(k.tag)].find(x => x.textContent === k.text);
  if (b && !b.disabled) b.focus();
  else area.querySelector('.kbPad.on')?.focus();
}
function drawPads() {
  const right = W.ov && W.ov.querySelector('.kbRight');
  if (!right) return;
  const had = focusKey(right);
  right.replaceChildren(
    beatBar(),
    kitPads({
      pads: KB.pads,
      sel: KB.sel,
      name,
      group,
      pick: i => ((KB.sel = i), keep(), drawPads()),
      drop: (i, no) => put(no, i),
      swap,
      hit,
      menu: padMenu
    }),
    kitPadPanel({
      pad: KB.pads[KB.sel],
      i: KB.sel,
      name,
      group,
      change: v => (
        snap(true),
        (KB.pads[KB.sel] = { ...KB.pads[KB.sel], ...v }),
        keep(),
        'choke' in v ? drawPads() : undoBtns()
      ),
      hear: () => hit(KB.sel),
      busy: KR.on,
      clear: () => (snap(), (KB.pads[KB.sel] = blankPad()), keep(), drawPads()),
      step
    }),
    el(
      'ul',
      { class: 'kbTips' },
      el(
        'li',
        {},
        el('kbd', {}, 'Q'),
        '–',
        el('kbd', {}, 'I'),
        ' and ',
        el('kbd', {}, 'A'),
        '–',
        el('kbd', {}, 'K'),
        ' play the pads'
      ),
      el(
        'li',
        {},
        el('kbd', {}, '↑'),
        el('kbd', {}, '↓'),
        ' in the list hear each sound, ',
        el('kbd', {}, 'Enter'),
        ' puts it on the pad'
      ),
      el('li', {}, 'Drag a pad onto another to swap them, with ', el('kbd', {}, 'Ctrl'), ' to copy'),
      el(
        'li',
        {},
        el('kbd', {}, 'Ctrl'),
        '+',
        el('kbd', {}, 'Z'),
        ' undoes, ',
        el('kbd', {}, 'Esc'),
        ' closes (the kit stays for next time)'
      )
    )
  );
  refocus(right, had);
  drawHead();
}
/* Try a beat: a groove looped on the pads, from the recordings */
function beatBar() {
  const on = !!KBEAT.on;
  return el(
    'div',
    { class: 'kbBeat' },
    el('span', { class: 'kbBeatLbl' }, 'Try it in a beat'),
    el(
      'select',
      {
        'aria-label': 'Groove',
        onchange: e => ((KB.groove = e.target.value), keep(), on && playBeat())
      },
      ...Object.entries(GROOVES).map(([id, g]) =>
        el('option', { value: id, selected: KB.groove === id }, g.name + ' · ' + g.bpm)
      )
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm' + (on ? ' on' : ''),
        disabled: KR.on,
        title: KR.on ? 'Not while the instruments are being recorded' : '',
        onclick: () => (on ? (beatStop(), drawPads()) : playBeat())
      },
      on ? '■ Stop' : '▶ Play'
    ),
    el(
      'small',
      { class: 'hint', title: 'The grooves play the pads as the MC-707 lays them out, from the recordings' },
      'Kick 9 · snare 10 · clap 2 · hats 3 and 4'
    )
  );
}
async function playBeat() {
  if (KR.on) return void toast('Recording the instruments: try a beat when it is done');
  const n = await beatPlay(KB.groove, () => KB.pads);
  if (!n)
    toast(
      W.rec.size
        ? 'The pads this groove uses have no recordings yet'
        : 'A beat plays from the recordings: record the instruments first (step 3)'
    );
  drawPads();
}
function drawAll() {
  const ov = W.ov;
  if (!ov) return;
  const box = el(
    'div',
    { class: 'ptBox kbBox' },
    el('div', { class: 'kbHead' }),
    el('div', { class: 'kbSetupBox' }),
    W.set ? el('div', { class: 'kbMain' }, el('div', { class: 'kbLeft' }), el('div', { class: 'kbRight' })) : null
  );
  ov.replaceChildren(box);
  if (W.set) {
    W.list = kitBrowser({
      count: W.set.count,
      recorded: W.rec,
      busy: () => KR.on,
      play: no => hear(no, { mono: true }),
      put: no => put(no)
    });
    box.querySelector('.kbLeft').append(W.list.node);
  }
  drawHead();
  drawSetup();
  drawPads();
}

/**
 * A note from the MC-707 while the builder is open: hitting one of its pads on track 1 picks that pad here
 * (the MC-707 plays it itself). True when it was one.
 */
export function kitMidiIn(ev) {
  const d = ev && ev.data;
  if (!W.ov || !W.set || !d || d.length < 3 || (d[0] & 0xf0) !== 0x90 || !d[2]) return false;
  if ((d[0] & 15) !== Math.max(0, (S.tracks[0].ch || 1) - 1)) return false;
  const i = PAD_NOTES.indexOf(d[1]);
  if (i < 0) return false;
  KB.sel = i;
  keep();
  drawPads();
  const b = W.ov.querySelector('.kbPad[data-pad="' + i + '"]');
  if (b) b.classList.add('hit');
  return true;
}

/* ---------- keys ---------- */
function onKey(e) {
  if (!W.ov) return;
  /* (a dialog over the builder has its own keys) */
  const other = e.target.closest && e.target.closest('[role=dialog]');
  if (other && other !== W.ov) return;
  const typing = e.target.closest && e.target.closest('input[type=text], input[type=search], textarea');
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    /* in a text box: out of it first (a search is cleared); then the builder closes */
    if (typing) {
      if (typing.type === 'search' && typing.value) {
        typing.value = '';
        typing.dispatchEvent(new Event('input'));
      } else typing.blur();
      return;
    }
    return close();
  }
  /* Space presses a button here; it does not start the song behind (the list hears it itself) */
  if (e.key === ' ' && W.ov.contains(e.target) && !e.target.closest('.kbList')) e.stopPropagation();
  if ((e.ctrlKey || e.metaKey) && !typing) {
    const k = e.key.toLowerCase();
    if (k === 'z') return (e.preventDefault(), undo(!e.shiftKey));
    if (k === 'y') return (e.preventDefault(), undo(false));
    return;
  }
  if (typing || e.altKey || e.repeat || !W.set) return;
  const i = PAD_KEYS.indexOf(e.key.toLowerCase());
  /* (a pad key on a menu plays the pad, not the menu's letter) */
  if (i >= 0) (e.preventDefault(), e.stopPropagation(), hit(i));
}
function close() {
  if (KR.on) KR.stop = true;
  beatStop();
  if (W.onKey) document.removeEventListener('keydown', W.onKey, true);
  W.onKey = null;
  if (W.ov) W.ov.remove();
  W.ov = W.list = null;
}
/** Open the Kit builder. */
export async function kitBuilderOpen() {
  close();
  const ov = el('div', {
    tabindex: -1,
    id: 'kbOv',
    class: 'ptOv',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Kit builder'
  });
  W.ov = ov;
  /* (on the document, so Escape and the pad keys work wherever the focus is) */
  W.onKey = onKey;
  document.addEventListener('keydown', onKey, true);
  document.body.append(ov);
  try {
    W.set = await kbSetGet();
    W.rec = await kbRecKeys();
  } catch (e) {
    W.set = null;
  }
  await soundsLoad().catch(() => {});
  W.setupOpen = null;
  drawAll();
  ov.focus();
}
