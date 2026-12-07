// Synth mode: the MC-707 as an 8-track hardware synth for a DAW. The DAW plays each track on its MIDI
// channel and records each track's audio over USB (the MC-707 sends the eight tracks separately), while
// this screen picks, edits and mixes the eight sounds: the Sound browser and ZenCore editor for each
// track, which sound it plays (a clip or the track's own), level and pan, a setup file with all eight
// sounds, and notes passed through from a DAW's virtual port or a keyboard. The app's own sequencer
// stays quiet here.
//
// Reads: SY, DEV.
import { $, el, toast } from '../core/dom.js';
import { DEVS, DEV, TRACK_COLORS, devNum } from '../core/device.js';
import { hooks } from '../core/hooks.js';
import { MIDI, connectMidi } from '../services/midi.js';
import { showMenu } from '../ui/menu.js';
import { askDlg } from '../ui/dialogs.js';
import { ZE, zenClose, zenOpen } from './zc-editor.js';
import { ZX } from './zc-sysex.js';
import { browserOpen } from './zc-browser.js';
import { flash, strip } from './zc-synth-strip.js';
import { QS, quickForget } from './zc-synth-quick.js';
import {
  SY,
  SYHOOK,
  synthSave,
  kbdSet,
  panic,
  readNames,
  setupForget,
  setupKeep,
  setupRead,
  setupSend,
  setupsList,
  thruInputs,
  thruSet,
  tracks
} from './zc-synth-io.js';

let busy = '';
/* the track expanded to fill the screen with its ZenCore editor (null: all eight strips), and the box the
   editor is docked in (kept across redraws, so the editor in it carries on) */
let exp = null;
const dock = el('div', { class: 'syDock' });
const docked = () => !!$('#zcOv') && dock.contains($('#zcOv'));
const dn = () => DEVS[DEV].name;
/* how Synth mode opens: 'last' (as it was left), 'strips' (all eight) or 'expanded' (a track and its editor);
   last: how it was left, t: the track that was expanded */
const VIEW_KEY = 'mc707-synth-view';
const VIEW = { open: 'last', last: 'strips', t: 0 };
try {
  const v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null');
  if (v && ['last', 'strips', 'expanded'].includes(v.open)) Object.assign(VIEW, v);
} catch (e) {}
const viewSave = () => {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(VIEW));
  } catch (e) {}
};
/** How Synth mode opens: 'last', 'strips' or 'expanded' (Settings). */
export const synthViewOpen = () => VIEW.open;
export function synthViewSet(v) {
  VIEW.open = v;
  viewSave();
}

/** Enter or leave Synth mode (called by the mode switch). */
export function synthEnter(on) {
  if (!on && docked()) zenClose();
  /* leaving: stop watching the editor (it would read every sound again after you'd gone) */
  if (!on) ((exp = null), clearInterval(wait));
  thruSet(SY.thru, on);
  SYHOOK.activity = on ? flash : null;
  if (on) {
    synthRender();
    /* the view it opens in: expanded on the track expanded last, or all eight strips */
    const want = VIEW.open === 'expanded' || (VIEW.open === 'last' && VIEW.last === 'expanded');
    if (want && exp == null) expand(tracks().includes(VIEW.t) ? VIEW.t : tracks()[0]);
    /* the inputs to pass notes from need MIDI access: ask once, then draw the list and start passing */
    if (!MIDI.access)
      connectMidi().then(() => {
        if (document.body.dataset.mode !== 'synth') return;
        thruSet(SY.thru, true);
        synthRender();
      });
    if (!SY.names.some(Boolean)) refresh(true);
  }
}
/* the setup jobs (saving, keeping, sending) one at a time: one asked for while another goes waits its
   turn. Reading the names again doesn't wait (it only reads), and isn't started twice at once. */
let job = Promise.resolve(),
  reading = null;
const inTurn = fn => {
  const r = job.then(fn);
  job = r.catch(() => {});
  return r;
};
function refresh(quiet) {
  /* (the screen drawn now: the editor closing comes back to the strips straight away) */
  if (reading) return void synthRender();
  reading = refresh1(quiet).finally(() => (reading = null));
  return reading;
}
async function refresh1(quiet) {
  busy = 'Reading the sounds…';
  synthRender();
  const ok = await readNames();
  busy = '';
  synthRender();
  if (!ok && !quiet) toast('The ' + dn() + ' did not answer. Connect it by USB and allow MIDI with SysEx.');
}
/* opening the editor (or the browser over it); the strip's name is read again when it closes */
let edT = 0,
  wait = 0;
function openEditor(t, browse) {
  if (exp != null) return expand(t, browse);
  edT = t;
  zenOpen(t, SY.slot[t]);
  if (browse) setTimeout(browserOpen, 0);
  watch();
}
/* expand track t: the other strips shrink to a rail and its ZenCore editor fills the rest of the screen */
function expand(t, browse) {
  if (docked() && edT !== t) quickForget(edT);
  exp = t;
  edT = t;
  VIEW.last = 'expanded';
  VIEW.t = t;
  viewSave();
  synthRender();
  zenOpen(t, SY.slot[t], dock);
  if (browse) setTimeout(browserOpen, 0);
  watch();
}
/* back to all eight strips (closing the editor; the watch below redraws) */
function collapse() {
  VIEW.last = 'strips';
  viewSave();
  if (docked()) zenClose();
  else {
    exp = null;
    synthRender();
  }
}
/* while the editor is open: follow it to another track (its Track menu), and when it closes read the
   sound's name again and, when it was docked, go back to all eight strips */
function watch() {
  clearInterval(wait);
  wait = setInterval(() => {
    if ($('#zcOv')) {
      if (exp != null && ZE.t !== exp && tracks().includes(ZE.t)) {
        quickForget(edT);
        exp = edT = VIEW.t = ZE.t;
        viewSave();
        synthRender();
      }
      return;
    }
    clearInterval(wait);
    quickForget(edT);
    /* the docked editor closed (Done) while in Synth mode: back to the strips, and it opens that way */
    if (exp != null && document.body.dataset.mode === 'synth') {
      VIEW.last = 'strips';
      viewSave();
    }
    exp = null;
    refresh(true);
  }, 400);
}
/* read every sound (the progress shows on the screen) */
const readSetup = () => inTurn(readSetup1);
async function readSetup1() {
  busy = 'Reading all ' + tracks().length + ' sounds…';
  synthRender();
  const o = await setupRead((t, f) => {
    busy = 'Reading track ' + devNum(t) + '… ' + Math.round(f * 100) + '%';
    const s = $('#syBusy');
    if (s) s.textContent = busy;
  });
  busy = '';
  synthRender();
  if (!o) toast('The ' + dn() + ' did not answer, so the sounds could not be read');
  return o;
}
async function saveSetup() {
  const o = await readSetup();
  if (o) hooks.saveFile('mc707-synth-setup.json', JSON.stringify(o));
}
async function keepSetup() {
  const name = await askDlg({
    title: 'Keep this setup in the browser',
    input: true,
    def: 'Setup ' + (setupsList().length + 1),
    ok: 'Keep'
  });
  if (!name || !name.trim()) return;
  const o = await readSetup();
  if (o) toast(setupKeep(name.trim(), o) ? 'Kept ' + name.trim() : 'The browser would not store it (storage full?)');
}
const sendSetup = o => inTurn(() => sendSetup1(o));
async function sendSetup1(o) {
  busy = 'Sending the setup…';
  synthRender();
  try {
    for (const k in QS) delete QS[k];
    const n = await setupSend(o, t => {
      const s = $('#syBusy');
      if (s) s.textContent = 'Sent track ' + devNum(t);
    });
    toast(n ? 'Sent ' + n + ' sounds to the ' + dn() : 'Nothing in that setup fits these tracks');
  } catch (e) {
    toast('That is not a Synth mode setup');
  }
  busy = '';
  synthRender();
}
function setupsMenu(e) {
  const r = e.currentTarget.getBoundingClientRect(),
    kept = setupsList();
  showMenu(r.left, r.bottom + 4, [
    { label: 'Save to a File…', action: saveSetup },
    { label: 'Open a File…', action: openSetup },
    { label: 'Keep in This Browser…', action: keepSetup },
    kept.length ? '-' : null,
    ...kept.map(k => ({
      label: k.name,
      sub: [
        { label: 'Send to the ' + dn(), action: () => sendSetup(k.setup) },
        { label: 'Forget', action: () => (setupForget(k.name), toast('Forgot ' + k.name)) }
      ]
    }))
  ]);
}
function openSetup() {
  const i = el('input', {
    type: 'file',
    accept: '.json,application/json',
    onchange: async () => {
      let o = null;
      try {
        o = JSON.parse(await i.files[0].text());
      } catch (e) {
        return toast('That is not a Synth mode setup file from this app');
      }
      sendSetup(o);
    }
  });
  i.click();
}

/** The Synth menu's actions: read, save, open, keep, panic, help. */
export function synthAct(what) {
  if (what === 'read') refresh(false);
  else if (what === 'save') saveSetup();
  else if (what === 'open') openSetup();
  else if (what === 'keep') keepSetup();
  else if (what === 'panic') (panic(), toast('All notes off'));
  else if (what === 'help') {
    const d = $('#synth .syHelp');
    if (d) {
      d.open = true;
      d.scrollIntoView({ block: 'nearest' });
    }
  }
}
/* what the strips call back */
const ACT = {
  open: (t, b) => openEditor(t, b),
  refresh: () => refresh(true),
  render: () => synthRender(),
  exp: () => exp,
  expand: t => (exp === t ? collapse() : expand(t))
};
/* a track shrunk to the rail while another is expanded: click to expand it instead */
const mini = t =>
  el(
    'button',
    {
      type: 'button',
      class: 'syMini' + (SY.mute[t] ? ' muted' : '') + (SY.solo[t] ? ' solo' : ''),
      style: '--tc:' + (TRACK_COLORS[t] || '#39ff7a'),
      title: 'Expand track ' + devNum(t) + (SY.names[t] ? ', ' + SY.names[t] : '') + ' and edit it here',
      onclick: () => expand(t)
    },
    el('span', { class: 'syNum' }, String(devNum(t))),
    el('i', { class: 'syAct', id: 'syAct' + t }),
    el('span', { class: 'syMiniName' }, SY.names[t] || '—')
  );

/**
 * A sound was sent to track t's clip k from elsewhere (the editor's Copy to): when it is the sound the
 * track plays, its strip shows the new name at once.
 */
export function synthSoundSent(t, k, snd) {
  if (!tracks().includes(t) || SY.slot[t] !== k) return;
  SY.names[t] = (snd.v[snd.kind === 'kit' ? 'KCMN.NAME' : 'CMN.NAME'] || '').trim();
  quickForget(t);
  synthSave();
  if (document.body.dataset.mode === 'synth') synthRender();
}
/** Draw the Synth mode screen. */
export function synthRender() {
  const box = $('#synth');
  if (!box) return;
  box.textContent = '';
  const thru = el(
    'select',
    {
      'aria-label': 'Pass notes through from',
      title:
        'Notes from this input go to the ' +
        dn() +
        ': a keyboard, or the DAW through a virtual MIDI port (loopMIDI on Windows) when the DAW cannot share the ' +
        dn() +
        '’s port',
      onchange: e => thruSet(e.target.value, true)
    },
    el('option', { value: '' }, 'Off'),
    ...thruInputs().map(p => el('option', { value: p.id, selected: SY.thru === p.id }, p.name))
  );
  const kbd = el(
    'select',
    {
      'aria-label': 'Where passed-through notes go',
      title:
        'Each on its own channel (a DAW), or all to one track (a keyboard). Click a strip’s sound name to move it there.',
      onchange: e => (kbdSet(e.target.value === 'own' ? 'own' : +e.target.value), synthRender())
    },
    el('option', { value: 'own', selected: SY.kbd === 'own' }, 'Each track’s channel'),
    ...tracks().map(t => el('option', { value: t, selected: SY.kbd === t }, 'Track ' + devNum(t)))
  );
  const on = ZX.state === 'ready';
  const steps = [
    [
      'Audio',
      'On the ' +
        dn() +
        ', set USB audio to send the tracks separately (see its manual), and install Roland’s driver on Windows. Your DAW then sees one input per track.'
    ],
    [
      'Tracks',
      'Make one MIDI track per ' +
        dn() +
        ' track in the DAW, sending on the channel shown on its strip, and one audio track recording each input.'
    ],
    [
      'MIDI port',
      'Windows lets one program use the ' +
        dn() +
        '’s MIDI port at a time. Let the DAW send to a virtual port (loopMIDI) and pick it under Notes in, or use Windows 11’s MIDI Services to share the port. Macs share it anyway.'
    ],
    [
      'Saving',
      'Setups › Save to a file keeps all eight sounds and the mix next to your DAW project. Saving the project on the ' +
        dn() +
        ' keeps them too.'
    ]
  ];
  box.append(
    el(
      'header',
      { class: 'syTop' },
      el(
        'div',
        { class: 'syTitle' },
        el('h2', {}, 'Synth Mode'),
        el(
          'p',
          {},
          'Your DAW plays the ' +
            dn() +
            '’s ' +
            tracks().length +
            ' tracks and records each one’s audio over USB. Pick, edit and mix the sounds here.'
        )
      ),
      el(
        'div',
        {
          class: 'syLink' + (on ? ' on' : ''),
          title: on
            ? 'Reading and writing sounds over SysEx'
            : MIDI.out
              ? 'MIDI is connected, but the ' +
                dn() +
                ' has not answered over SysEx yet: allow MIDI with SysEx, then Read sounds'
              : 'Connect the ' + dn() + ' by USB and allow MIDI with SysEx'
        },
        el('i'),
        /* (connected for notes but not answering SysEx: say so, rather than "not connected" beside the
           menu bar's "connected") */
        on ? dn() + ' sounds linked' : MIDI.out ? 'Sounds not read yet' : dn() + ' not connected'
      )
    ),
    el(
      'div',
      { class: 'syBar' },
      el(
        'div',
        { class: 'syActs' },
        el(
          'button',
          { type: 'button', class: 'btn', onclick: () => refresh(false), title: 'Read every track’s sound name again' },
          'Read sounds'
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: setupsMenu,
            title: 'Save, open or keep all eight sounds with the mix'
          },
          'Setups ▾'
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn syPanic',
            onclick: () => (panic(), toast('All notes off')),
            title: 'Stop every note on every track'
          },
          'Panic'
        )
      ),
      el(
        'div',
        { class: 'syIn', title: 'Notes from another input played on the ' + dn() },
        el('span', {}, 'Notes in'),
        thru,
        el('span', { class: 'syArrow', 'aria-hidden': 'true' }, '→'),
        kbd
      ),
      el('span', { id: 'syBusy', class: 'syBusy' }, busy)
    ),
    exp != null && tracks().includes(exp)
      ? el(
          'div',
          { class: 'syExp' },
          el(
            'nav',
            { class: 'syRail', 'aria-label': 'The other tracks' },
            ...tracks().map(t => (t === exp ? null : mini(t))),
            el(
              'button',
              { type: 'button', class: 'btn sm syAll', onclick: collapse, title: 'Back to all eight strips (Esc)' },
              'All tracks'
            )
          ),
          strip(exp, ACT),
          dock
        )
      : el('div', { class: 'syGrid' }, ...tracks().map(t => strip(t, ACT))),
    el(
      'details',
      { class: 'syHelp' },
      el('summary', {}, 'Setting Up Your DAW'),
      el('ol', {}, ...steps.map(([h, t]) => el('li', {}, el('b', {}, h), el('span', {}, t))))
    )
  );
}
