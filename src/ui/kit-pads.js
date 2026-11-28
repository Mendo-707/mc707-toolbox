// The Kit builder's 16 pads, laid out as on the MC-707 (pads 1-8 on top, 9-16 below), and the settings of
// the pad that is picked: its instrument, level, pan, tuning and choke group.
//
// Owns: nothing. Reads: nothing (kit-builder.js passes the pads in).
import { el } from '../core/dom.js';
import { PAD_NOTES } from './kit-data.js';

const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = n => NN[n % 12] + (Math.floor(n / 12) - 1);
/* a colour for each group, so a kit reads at a glance */
const HUE = {
  Kicks: 8,
  Snares: 32,
  Claps: 48,
  Sticks: 70,
  Hats: 175,
  Cymbals: 200,
  Toms: 280,
  Percussion: 120,
  'FX and hits': 320
};

/** The pads. o: {pads, sel, name(no), group(no), pick(i), drop(i, no)}. */
export function kitPads(o) {
  const pad = i => {
    const p = o.pads[i],
      g = o.group(p.inst);
    return el(
      'button',
      {
        type: 'button',
        class: 'kbPad' + (i === o.sel ? ' on' : '') + (p.inst > 1 ? '' : ' empty'),
        style: g ? '--h:' + HUE[g] : null,
        title:
          'Pad ' + (i + 1) + ' (' + noteName(PAD_NOTES[i]) + ')' + (p.inst > 1 ? ': ' + o.name(p.inst) : ': empty'),
        onclick: () => o.pick(i),
        ondragover: e => {
          if ([...e.dataTransfer.types].includes('text/x-drum-inst'))
            (e.preventDefault(), e.currentTarget.classList.add('drop'));
        },
        ondragleave: e => e.currentTarget.classList.remove('drop'),
        ondrop: e => {
          e.preventDefault();
          const no = +e.dataTransfer.getData('text/x-drum-inst');
          if (no) o.drop(i, no);
        }
      },
      el('small', {}, String(i + 1)),
      el('span', {}, p.inst > 1 ? o.name(p.inst) : 'Drop a sound')
    );
  };
  return el(
    'div',
    { class: 'kbPads', role: 'group', 'aria-label': 'Pads' },
    ...Array.from({ length: 16 }, (_, i) => pad(i))
  );
}

/* a slider with its value, for one pad setting */
function knob(label, v, min, max, fmt, set) {
  const out = el('output', {}, fmt(v));
  return el(
    'label',
    { class: 'kbKnob' },
    el('span', {}, label),
    el('input', {
      type: 'range',
      min,
      max,
      value: v,
      'aria-label': label,
      oninput: e => ((out.textContent = fmt(+e.target.value)), set(+e.target.value)),
      ondblclick: e => {
        const d = label === 'Level' ? 110 : label === 'Reverb' ? 60 : 0;
        e.target.value = d;
        out.textContent = fmt(d);
        set(d);
      }
    }),
    out
  );
}
/**
 * The picked pad's settings. o: {pad, i, name(no), change(values), hear(), clear(), kits (kits in your
 * sounds), load(kit)}.
 */
export function kitPadPanel(o) {
  const p = o.pad,
    sign = v => (v > 0 ? '+' : '') + v;
  const set = k => v => o.change({ [k]: v });
  return el(
    'div',
    { class: 'kbPanel' },
    el(
      'div',
      { class: 'kbPanelHead' },
      el('b', {}, 'Pad ' + (o.i + 1) + ' · ' + noteName(PAD_NOTES[o.i])),
      el('span', { class: 'kbPadInst' }, o.name(p.inst)),
      el('button', { type: 'button', class: 'btn sm', disabled: p.inst <= 1, onclick: o.hear }, '▶ Hear'),
      el('button', { type: 'button', class: 'btn sm', disabled: p.inst <= 1, onclick: o.clear }, 'Clear')
    ),
    el(
      'div',
      { class: 'kbKnobs' },
      knob('Level', p.level ?? 110, 0, 127, v => String(v), set('level')),
      knob('Pan', p.pan || 0, -64, 63, v => (v ? (v < 0 ? 'L' + -v : 'R' + v) : 'C'), set('pan')),
      knob('Reverb', p.rev ?? 60, 0, 127, v => String(v), set('rev')),
      knob('Tune', p.tune || 0, -24, 24, v => sign(v) + ' st', set('tune')),
      knob('Fine', p.fine || 0, -50, 50, v => sign(v) + ' ct', set('fine')),
      el(
        'label',
        { class: 'kbKnob' },
        el('span', {}, 'Choke'),
        el(
          'select',
          {
            'aria-label': 'Choke group',
            title: 'Pads in the same group cut each other off (an open hat stopped by the closed hat)',
            onchange: e => o.change({ choke: +e.target.value })
          },
          ...Array.from({ length: 9 }, (_, g) =>
            el('option', { value: g, selected: (p.choke || 0) === g }, g ? 'Group ' + g : 'Off')
          )
        )
      )
    ),
    el(
      'p',
      { class: 'hint' },
      'Pick a pad, then double-click a sound in the list (or drag it onto any pad). Double-click a slider to reset it.'
    ),
    o.kits.length
      ? el(
          'label',
          { class: 'kbStart' },
          el('span', {}, 'Start from'),
          el(
            'select',
            {
              'aria-label': 'Start from a kit in your sounds',
              onchange: e => {
                const k = o.kits.find(x => x.id === e.target.value);
                if (k) o.load(k);
              }
            },
            el('option', { value: '' }, 'A kit in your sounds…'),
            ...o.kits.map(k => el('option', { value: k.id }, k.name))
          )
        )
      : null
  );
}
