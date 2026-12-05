// The MC-707 setup wizard: connect MIDI, test notes on each channel, and check the clock and audio.
//
// Owns: SU (the setup wizard).
// Reads: S, REC, MIDI, AU.
import { kitMidiIn } from './kit-builder.js';
import { $, el, toast } from '../core/dom.js';
import { LANES, noteName } from '../core/theory.js';
import { DEV, DEVS, TRACK_COLORS, devNum, devOn, isMcName, mcFind } from '../core/device.js';
import { S, pushUndo, scheduleSave } from '../core/state.js';
import { AU, ensureAudio } from '../services/synth.js';
import { MIDI, connectMidi, refreshOuts, sendMidi } from '../services/midi.js';
import { REC, stopAll } from '../services/transport.js';
import { renderDmap, syncControls } from './controls.js';
import { recMidi } from '../song/recording-midi.js';
import { openAudio } from '../song/audio-dialog.js';
import { liveMidi } from '../live/midi-in.js';
import { templateBuilderOpen } from './template-builder.js';

/* ---------- MC-707 setup wizard ---------- */
export const SU = {
  timers: [],
  step: 1,
  scan: {},
  ck: {},
  learn: null,
  learned: {},
  drumLearned: {},
  last: null,
  lastCC: null,
  clk: [],
  clkN: 0,
  clkBpm: 0,
  tr: '',
  clockAns: '',
  clockSending: false,
  hi: -1,
  msgs: 0
};
const ROLAND_USB_URL =
  'https://support.roland.com/hc/en-us/articles/16183425095835-MC-707-How-to-set-the-USB-driver-Mode';

export function setMidiIn(id) {
  if (MIDI.inp) MIDI.inp.onmidimessage = null;
  const i = MIDI.access ? MIDI.access.inputs.get(id) : null;
  MIDI.inp = i || null;
  /* a remembered port not listed (yet) stays remembered; only choosing No input forgets it */
  if (i || !id) S.midiIn = i ? i.id : '';
  if (i) i.onmidimessage = onMidiIn;
  scheduleSave();
}
function suMon() {
  const m = $('#suMon');
  if (!m) return;
  const l = SU.last;
  m.textContent = l
    ? 'Last note in: channel ' + l.ch + ', note ' + noteName(l.note) + ' (' + l.note + '), velocity ' + l.vel
    : MIDI.inp
      ? 'Waiting for MIDI from the MC-707. Press a pad or key on it.'
      : 'No MIDI input selected.';
  const k = $('#suClk');
  if (k)
    k.textContent = SU.clkN
      ? 'Clock detected from the MC-707 (about ' +
        SU.clkBpm +
        ' BPM)' +
        (SU.tr ? '. Last transport message: ' + SU.tr + '.' : '')
      : 'No MIDI clock received from the MC-707 yet.';
}
function onMidiIn(ev) {
  /* (the Kit builder, while open, follows the MC-707's pads) */
  if (kitMidiIn(ev)) return;
  if (document.body.dataset.mode === 'live' && $('#setup').hidden && liveMidi(ev)) return;
  if (REC.on && $('#setup').hidden) {
    recMidi(ev);
    return;
  }
  if ($('#setup').hidden) return;
  const d = ev.data;
  if (!d || !d.length) return;
  const st = d[0];
  if (st === 0xf8) {
    SU.clk.push(ev.timeStamp);
    if (SU.clk.length > 49) SU.clk.shift();
    SU.clkN++;
    if (SU.clk.length >= 25) {
      const a = (SU.clk[SU.clk.length - 1] - SU.clk[0]) / (SU.clk.length - 1);
      SU.clkBpm = Math.round(60000 / (a * 24));
    }
    if (SU.clkN % 12 === 1) suMon();
    return;
  }
  if (st === 0xfa || st === 0xfb || st === 0xfc) {
    SU.tr = st === 0xfc ? 'stop' : st === 0xfa ? 'start' : 'continue';
    suMon();
    return;
  }
  if (st >= 0xf0) return;
  const typ = st & 0xf0,
    ch = (st & 15) + 1;
  if (typ === 0xb0) {
    SU.lastCC = { ch, cc: d[1], val: d[2] };
    return;
  }
  if (typ !== 0x90 || !d[2]) return;
  SU.last = { ch, note: d[1], vel: d[2] };
  suMon();
  const L = SU.learn;
  if (!L) return;
  if (L.mode === 'ch') {
    pushUndo();
    S.tracks[L.idx].ch = ch;
    SU.learned[L.idx] = ch;
    SU.scan[ch] = L.idx + 1;
    SU.learn = L.all && L.idx < 7 ? { mode: 'ch', idx: L.idx + 1, all: true } : null;
  } else {
    S.drumMap[L.idx] = d[1];
    SU.drumLearned[L.idx] = true;
    SU.learn = L.all && L.idx < LANES.length - 1 ? { mode: 'drum', idx: L.idx + 1, all: true } : null;
    renderDmap();
  }
  scheduleSave();
  renderSetup(true);
}
export function testNote(ti) {
  if (!MIDI.out) {
    toast('No MIDI output selected. Press Auto-connect first.');
    return false;
  }
  ensureAudio();
  const t = S.tracks[ti];
  const ch = t.ch - 1,
    now = AU.ctx.currentTime + 0.02;
  const pitch = t.type === 'drum' ? S.drumMap[0] : 60;
  sendMidi([0x90 | ch, pitch, 110], now);
  sendMidi([0x80 | ch, pitch, 0], now + 0.5);
  return true;
}

function sendClockTest() {
  if (!MIDI.out) {
    toast('No MIDI output selected. Press Auto-connect first.');
    return;
  }
  stopAll();
  ensureAudio();
  const t0 = AU.ctx.currentTime + 0.1,
    beat = 60 / S.bpm,
    n = 24 * 8;
  sendMidi([0xfa], t0);
  for (let i = 0; i < n; i++) sendMidi([0xf8], t0 + (i * beat) / 24);
  sendMidi([0xfc], t0 + (n * beat) / 24 + 0.02);
  SU.clockSending = true;
  SU.clockAns = '';
  renderSetup(true);
  setTimeout(
    () => {
      SU.clockSending = false;
      renderSetup(true);
    },
    (8 * beat + 0.4) * 1000
  );
}
export function openSetup() {
  $('#midiPop').hidden = true;
  $('#setup').hidden = false;
  renderSetup();
  suMon();
}
export function closeSetup() {
  $('#setup').hidden = true;
  SU.learn = null;
  SU.timers.forEach(clearTimeout);
  SU.timers = [];
  SU.hi = -1;
}
const ckLine = (state, title, detail) =>
  el(
    'div',
    { class: 'ck ' + state },
    el('span', { class: 'ico' }, state === 'ok' ? '✔' : state === 'bad' ? '✖' : '•'),
    el('span', {}, el('b', {}, title), detail ? el('small', {}, detail) : null)
  );
export async function suAutoConnect() {
  await connectMidi();
  if (MIDI.access) {
    MIDI.access.onstatechange = () => {
      refreshOuts();
      if (!$('#setup').hidden) renderSetup(true);
    };
    const outs = [...MIDI.access.outputs.values()],
      ins = [...MIDI.access.inputs.values()];
    const mo = mcFind(outs);
    if (mo && (!MIDI.out || !isMcName(MIDI.out.name))) {
      S.midiOut = mo.id;
      refreshOuts();
    }
    const mi = mcFind(ins) || ins.find(i => i.id === S.midiIn);
    if (mi) setMidiIn(mi.id);
    if (mo && !S.clock) {
      S.clock = true;
      syncControls();
      scheduleSave();
    }
  }
  renderSetup(true);
}
function renderSetup(keep) {
  const sc = $('#setupBody').scrollTop;
  const head = $('#setupHead');
  head.textContent = '';
  head.append(
    el('h2', { id: 'setupTitle' }, 'Quick Setup'),
    el('div', { class: 'steps' }),
    el('button', { class: 'btn sm', onclick: closeSetup }, 'Close')
  );
  const b = $('#setupBody');
  b.textContent = '';
  const sup = !!navigator.requestMIDIAccess;
  const outs = MIDI.access ? [...MIDI.access.outputs.values()] : [],
    ins = MIDI.access ? [...MIDI.access.inputs.values()] : [];
  const mcOut = mcFind(outs);
  b.append(
    el('p', { class: 'wlead' }, 'Plug in the MC-707 over USB, then press one button. Everything below is optional.')
  );
  /* 1 connect */
  const c1 = el('div', { class: 'wcard' }, el('h3', {}, '1. Connect'));
  if (!sup)
    c1.append(
      ckLine(
        'bad',
        'This browser has no Web MIDI',
        'Use Chrome or Edge on a computer, or the desktop app (Windows, Mac or Linux).'
      )
    );
  c1.append(
    el(
      'div',
      { class: 'row' },
      el(
        'button',
        { class: 'btn on', onclick: suAutoConnect },
        MIDI.access ? 'Rescan and auto-connect' : 'Auto-connect MC-707'
      )
    )
  );
  if (MIDI.access) {
    c1.append(
      ckLine(
        MIDI.out ? 'ok' : 'bad',
        'Output: ' + (MIDI.out ? MIDI.out.name : 'none'),
        MIDI.out ? '' : outs.length ? 'Pick your MC-707 below.' : 'No MIDI outputs found. Open “Not showing up?” below.'
      ),
      ckLine(
        MIDI.inp ? 'ok' : 'pend',
        'Input: ' + (MIDI.inp ? MIDI.inp.name : 'none'),
        MIDI.inp ? '' : 'Optional. Lets you learn channels and record from the MC-707.'
      )
    );
    if (!mcOut || outs.length > 1 || ins.length > 1) {
      const os = el('select', {
        'aria-label': 'MIDI output',
        onchange: e => {
          S.midiOut = e.target.value;
          /* your own choice holds over auto-connect for the rest of the session */
          MIDI.picked = e.target.value ? true : 'none';
          refreshOuts();
          renderSetup(true);
        }
      });
      os.append(el('option', { value: '' }, 'No output'));
      outs.forEach(o => os.append(el('option', { value: o.id, selected: MIDI.out && MIDI.out.id === o.id }, o.name)));
      const is = el('select', {
        'aria-label': 'MIDI input',
        onchange: e => {
          setMidiIn(e.target.value);
          renderSetup(true);
        }
      });
      is.append(el('option', { value: '' }, 'No input'));
      ins.forEach(i => is.append(el('option', { value: i.id, selected: MIDI.inp && MIDI.inp.id === i.id }, i.name)));
      c1.append(
        el(
          'div',
          { class: 'wcols', style: 'margin:8px 0 0' },
          el('label', { class: 'cprow', style: 'flex-direction:column;align-items:stretch' }, 'Send notes to', os),
          el('label', { class: 'cprow', style: 'flex-direction:column;align-items:stretch' }, 'Listen to', is)
        )
      );
    }
  }
  b.append(c1);
  /* 2 test */
  const c2 = el('div', { class: 'wcard', style: 'margin-top:12px' }, el('h3', {}, '2. Test the Tracks'));
  c2.append(
    el(
      'div',
      { class: 'row' },
      el(
        'button',
        {
          class: 'btn on',
          disabled: !MIDI.out,
          onclick: () => {
            /* the tracks the device has, in turn; closing Quick Setup stops it */
            SU.timers.forEach(clearTimeout);
            const ts = DEVS[DEV].tracks;
            SU.timers = ts.map((t, n) =>
              setTimeout(() => {
                if ($('#setup').hidden) return;
                SU.hi = t;
                renderSetup(true);
                testNote(t);
              }, n * 1100)
            );
            SU.timers.push(
              setTimeout(() => {
                SU.hi = -1;
                if (!$('#setup').hidden) renderSetup(true);
              }, ts.length * 1100)
            );
          }
        },
        'Play tracks 1 → ' + DEVS[DEV].tracks.length
      ),
      el(
        'button',
        {
          class: 'btn',
          disabled: !MIDI.inp,
          title: MIDI.inp ? 'Press a pad on each MC-707 track in turn' : 'Needs a MIDI input',
          onclick: () => {
            SU.learn = { mode: 'ch', idx: 0, all: true };
            renderSetup(true);
          }
        },
        SU.learn && SU.learn.mode === 'ch'
          ? 'Waiting: play a pad on MC-707 track ' + (SU.learn.idx + 1) + '…'
          : 'Learn channels from the MC-707'
      ),
      el('span', { class: 'hint' }, 'Each MC-707 track should sound in turn. If one is wrong, change its channel here.')
    )
  );
  const tbl = el('div', { class: 'sut' });
  S.tracks.forEach((t, i) => {
    /* (the MC-101's four tracks only) */
    if (!devOn(i)) return;
    const chs = el('select', {
      'aria-label': 'Channel for track ' + devNum(i),
      onchange: e => {
        pushUndo();
        t.ch = +e.target.value;
        scheduleSave();
        renderSetup(true);
      }
    });
    for (let c = 1; c <= 16; c++) chs.append(el('option', { value: c, selected: t.ch === c }, 'Ch ' + c));
    tbl.append(
      el(
        'div',
        { class: 'sur' + (SU.hi === i ? ' hi' : ''), style: '--c:' + TRACK_COLORS[i] },
        el('span', { class: 'tn' }, devNum(i) + '. ' + t.name + (t.type === 'drum' ? ' (drums)' : '')),
        chs,
        el(
          'button',
          {
            class: 'btn sm',
            disabled: !MIDI.out,
            onclick: () => {
              SU.hi = i;
              testNote(i);
              renderSetup(true);
            }
          },
          'Send test'
        )
      )
    );
  });
  c2.append(tbl, el('div', { id: 'suMon', class: 'mon', style: 'margin-top:6px' }, ''));
  b.append(c2);
  /* 3 clock */
  const c3 = el('div', { class: 'wcard', style: 'margin-top:12px' }, el('h3', {}, '3. Tempo Sync'));
  c3.append(
    el(
      'label',
      { class: 'lay', style: '--c:var(--hot)' },
      el('input', {
        type: 'checkbox',
        checked: S.clock,
        onchange: e => {
          S.clock = e.target.checked;
          syncControls();
          scheduleSave();
        }
      }),
      el(
        'span',
        {},
        el('b', {}, 'Make the MC-707 follow this app'),
        el('small', {}, 'Sends MIDI clock and start/stop when you press Play. On the MC-707 set sync to AUTO or USB.')
      )
    )
  );
  c3.append(
    el(
      'div',
      { class: 'row' },
      el(
        'button',
        { class: 'btn', disabled: SU.clockSending || !MIDI.out, onclick: sendClockTest },
        SU.clockSending ? 'Sending… watch the MC-707' : 'Test: send start + clock'
      ),
      el('span', { id: 'suClk', class: 'hint' }, '')
    )
  );
  b.append(c3);
  /* 4 audio */
  const c4 = el(
    'div',
    { class: 'wcard', style: 'margin-top:12px' },
    el('h3', {}, '4. Audio Recording (Optional)'),
    el(
      'p',
      { class: 'hint' },
      'Record the mix and all 8 MC-707 tracks over USB, or the mix from your audio interface.'
    ),
    el(
      'div',
      { class: 'row' },
      el(
        'button',
        {
          class: 'btn',
          onclick: () => {
            closeSetup();
            openAudio();
          }
        },
        'Set up audio inputs…'
      )
    )
  );
  b.append(c4);
  /* the MC-707 settings that matter, as simple steps */
  const step = (where, what, why) =>
    el('li', {}, el('b', {}, where), ' ', what, why ? el('small', {}, ' ' + why) : null);
  const chk = el(
    'details',
    { class: 'wcard', style: 'margin-top:12px', open: true },
    el('summary', {}, 'Settings on the MC-707'),
    el(
      'p',
      { class: 'hint' },
      'Hold SHIFT and press KNOB ASSIGN, choose SET, then open the MIDI tab. These stay set on the MC-707.'
    ),
    el(
      'ol',
      { class: 'suSteps' },
      step(
        'MIDI Rx Auto Channel: OFF.',
        'Otherwise everything the app sends on that channel goes to whichever track is selected on the MC-707.',
        '(Added in firmware 1.30.)'
      ),
      step(
        'Track Channel 1-8: CH1 to CH8.',
        'Each track on its own channel, the same as the app’s tracks (track 1 = channel 1 … track 8 = channel 8).'
      ),
      step(
        'MIDI Sync: AUTO (or USB),',
        'so the MC-707 follows the app’s tempo when “Make the MC-707 follow this app” is on.'
      ),
      step(
        'RX Start Stop USB: OFF',
        'if your clips hold notes and you only want the app’s parts. With it ON, Play here also starts the MC-707’s own sequencer.'
      ),
      step('Device ID: 17', '(the default) for the ZenCore editor.'),
      step('USB driver:', 'VENDOR (with Roland’s driver) or GENERIC, under SET › USB DRIVER. ', null),
      step(
        'For the pads in Live Mode:',
        'select a drum track, hold SHIFT and press its TRACK SEL, open the MIDI tab, and turn Tx MIDI Note and Tx USB MIDI ON.'
      ),
      step(
        'Sound Source: CLIP on every track.',
        'Select the track, hold SHIFT and press its TRACK SEL, open the GENERAL tab and set Sound Source to CLIP, so each clip keeps its own sound. Then give each clip a sound (a new clip can be silent until you do).',
        '(Scene Mode, the clip switching and MC-707 project files all count on it.)'
      ),
      step(
        'Sounds:',
        'tracks 1-3 hold drum kits and 4-8 tone sounds, unmuted with their levels up. Clips that hold a sound but no notes work best.'
      ),
      el(
        'li',
        {},
        el('b', {}, 'Quickest:'),
        ' let the app make the project. The Template builder sets up the tracks the way the app has them, puts a kit or tone in every clip and turns Sound Source to CLIP. Save it onto the MC-707 in storage mode and load it. ',
        el(
          'button',
          { type: 'button', class: 'btn sm on', onclick: () => (closeSetup(), templateBuilderOpen()) },
          'Template builder…'
        )
      )
    ),
    el('a', { href: ROLAND_USB_URL, target: '_blank', rel: 'noopener' }, 'Roland’s USB driver instructions')
  );
  b.append(chk);
  const help = el('details', { class: 'wcard', style: 'margin-top:12px' }, el('summary', {}, 'Not Showing Up?'));
  help.append(
    el(
      'ul',
      {},
      el('li', {}, 'Use a data USB cable in the COMPUTER port, then power on the MC-707.'),
      el('li', {}, 'Try the other USB driver mode (VENDOR or GENERIC) and restart the MC-707.'),
      el('li', {}, 'Close other programs holding the MIDI port (a DAW, other tabs), then press Rescan.'),
      el('li', {}, 'If this page is embedded, open it in its own tab and allow MIDI when asked.')
    )
  );
  b.append(help);
  b.scrollTop = keep ? sc : 0;
  const f = $('#setupFoot');
  f.textContent = '';
  f.append(el('div', { class: 'sp' }), el('button', { class: 'btn on', onclick: closeSetup }, 'Done'));
  suMon();
}
