// The Kit builder's 16 pads, laid out as on the MC-707 (pads 1-8 on top, 9-16 below), each with the
// computer key that plays it, and the settings of the pad that is picked: its instrument (step through the
// others of its group with ◀ ▶), level, pan, reverb send, tuning and choke group.
//
// Owns: nothing. Reads: nothing (kit-builder.js passes the pads in).
import { el } from '../core/dom.js';
import { PAD_NOTES } from './kit-data.js';

const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = n => NN[n % 12] + (Math.floor(n / 12) - 1);
/** The computer keys that play pads 1-16: the top row, then the home row, as the pads sit. */
export const PAD_KEYS = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k'];
/* a colour for each group, so a kit reads at a glance */
const HUE = {
  Kicks: 0,
  Snares: 42,
  Claps: 325,
  Sticks: 95,
  Hats: 172,
  Cymbals: 208,
  Toms: 262,
  Percussion: 132,
  'FX and hits': 290
};

/**
 * The pads. o: {pads, sel, name(no), group(no), pick(i), drop(i, no), swap(from, to, copy), hit(i)}.
 * Dropping a pad on another swaps them (Ctrl: copies it).
 */
export function kitPads(o) {
  const pad = i => {
    const p = o.pads[i],
      g = o.group(p.inst),
      full = p.inst > 1;
    return el(
      'button',
      {
        type: 'button',
        class: 'kbPad' + (i === o.sel ? ' on' : '') + (full ? '' : ' empty'),
        style: g ? '--h:' + HUE[g] : null,
        draggable: full ? 'true' : 'false',
        'aria-pressed': String(i === o.sel),
        title:
          'Pad ' +
          (i + 1) +
          ' (' +
          noteName(PAD_NOTES[i]) +
          ', key ' +
          PAD_KEYS[i].toUpperCase() +
          ')' +
          (full ? ': ' + o.name(p.inst) + '. Drag it onto another pad to swap them (Ctrl to copy).' : ': empty'),
        'data-pad': i,
        onpointerdown: e => e.button === 0 && full && o.hit(i),
        onclick: () => o.pick(i),
        oncontextmenu: e => o.menu && (e.preventDefault(), o.menu(i, e)),
        ondragstart: e => {
          e.dataTransfer.setData('text/x-kit-pad', String(i));
          e.dataTransfer.effectAllowed = 'copyMove';
        },
        ondragover: e => {
          const t = [...e.dataTransfer.types];
          if (t.includes('text/x-drum-inst') || t.includes('text/x-kit-pad'))
            (e.preventDefault(), e.currentTarget.classList.add('drop'));
        },
        ondragleave: e => e.currentTarget.classList.remove('drop'),
        ondrop: e => {
          e.preventDefault();
          e.currentTarget.classList.remove('drop');
          const no = +e.dataTransfer.getData('text/x-drum-inst'),
            from = e.dataTransfer.getData('text/x-kit-pad');
          if (no) o.drop(i, no);
          else if (from !== '' && +from !== i) o.swap(+from, i, e.ctrlKey || e.metaKey);
        }
      },
      el('span', { class: 'kbPadTop' }, el('small', {}, String(i + 1)), el('kbd', {}, PAD_KEYS[i].toUpperCase())),
      /* (a non-breaking hyphen: "Hi-hat" stays on one line) */
      el('span', { class: 'kbPadName' }, full ? o.name(p.inst).replace(/-/g, '\u2011') : '+')
    );
  };
  return el(
    'div',
    { class: 'kbPads', role: 'group', 'aria-label': 'Pads (keys Q to I and A to K play them)' },
    ...Array.from({ length: 16 }, (_, i) => pad(i))
  );
}

/* a slider with its value, for one pad setting; double-click puts it back */
function knob(label, v, min, max, def, fmt, set, off) {
  const out = el('output', {}, fmt(v));
  return el(
    'label',
    { class: 'kbKnob' + (off ? ' off' : '') },
    el('span', {}, label),
    el('input', {
      type: 'range',
      min,
      max,
      value: v,
      disabled: off,
      'aria-label': label,
      oninput: e => ((out.textContent = fmt(+e.target.value)), set(+e.target.value)),
      ondblclick: e => {
        e.target.value = def;
        out.textContent = fmt(def);
        set(def);
      }
    }),
    out
  );
}
/**
 * The picked pad's settings. o: {pad, i, name(no), group(no), change(values), hear(), clear(), step(±1)}.
 */
export function kitPadPanel(o) {
  const p = o.pad,
    empty = p.inst <= 1,
    sign = v => (v > 0 ? '+' : '') + v;
  const set = k => v => o.change({ [k]: v });
  return el(
    'div',
    { class: 'kbPanel' },
    el(
      'div',
      { class: 'kbPanelHead' },
      el('b', {}, 'Pad ' + (o.i + 1) + ' · ' + noteName(PAD_NOTES[o.i])),
      el(
        'button',
        {
          type: 'button',
          class: 'btn sm',
          disabled: empty,
          title: 'The one before in its group',
          'aria-label': 'Previous sound in its group',
          onclick: () => o.step(-1)
        },
        '◀'
      ),
      el(
        'span',
        { class: 'kbPadInst' + (empty ? ' none' : '') },
        empty ? 'Empty: pick a sound in the list' : o.name(p.inst),
        empty ? null : el('small', {}, ' ' + o.group(p.inst))
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn sm',
          disabled: empty,
          title: 'The next one in its group',
          'aria-label': 'Next sound in its group',
          onclick: () => o.step(1)
        },
        '▶'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn sm',
          disabled: empty || o.busy,
          title: o.busy ? 'Not while the instruments are being recorded' : 'Hear it (or press its key)',
          onclick: o.hear
        },
        'Hear'
      ),
      el('button', { type: 'button', class: 'btn sm', disabled: empty, onclick: o.clear }, 'Clear')
    ),
    el(
      'div',
      { class: 'kbKnobs' },
      knob('Level', p.level ?? 110, 0, 127, 110, v => String(v), set('level'), empty),
      knob('Pan', p.pan || 0, -64, 63, 0, v => (v ? (v < 0 ? 'L' + -v : 'R' + v) : 'C'), set('pan'), empty),
      knob('Reverb', p.rev ?? 60, 0, 127, 60, v => String(v), set('rev'), empty),
      knob('Tune', p.tune || 0, -24, 24, 0, v => sign(v) + ' st', set('tune'), empty),
      knob('Fine', p.fine || 0, -50, 50, 0, v => sign(v) + ' ct', set('fine'), empty),
      el(
        'label',
        { class: 'kbKnob' + (empty ? ' off' : '') },
        el('span', {}, 'Choke'),
        el(
          'select',
          {
            'aria-label': 'Choke group',
            disabled: empty,
            title: 'Pads in the same group cut each other off (an open hat stopped by the closed hat)',
            onchange: e => o.change({ choke: +e.target.value })
          },
          /* the MC-707's 31 groups (the first eight are the usual ones) */
          ...Array.from({ length: 32 }, (_, g) =>
            el('option', { value: g, selected: (p.choke || 0) === g }, g ? 'Group ' + g : 'Off')
          )
        )
      )
    ),
    el(
      'p',
      { class: 'hint' },
      p.choke && !empty
        ? 'Choke group ' + p.choke + ': pads in the same group cut each other off (hats get group 1 by themselves). '
        : '',
      'Double-click a slider to put it back.'
    )
  );
}
