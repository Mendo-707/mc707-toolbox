// Pattern Builder's top strips: the session (style, key, mode, bars, chord length, tempo and swing) and,
// for tone parts, the chords: a chip for each chord with its numeral and its real name. Click a chip for
// the chords that could go there (relatives, the parallel mode's chord, sus4, seventh, add9, a secondary
// dominant, a tritone substitute, or any chord of the key); Presets has named progressions for the mode;
// New Chords writes a progression by function, plain or with borrowed chords, secondary dominants or 7ths.
//
// Owns nothing: it changes PB.ctx and calls changed(what).
import { el } from '../core/dom.js';
import { NOTE_NAMES } from '../core/theory.js';
import { MODES, chordName, diatonic, genProg, progsFor, subsFor, symShow } from '../library/pb-theory.js';
import { PB_STYLES, pbStyle } from '../library/pb-styles.js';
import { PB } from './pb-state.js';
import { knob, popover, seg } from './pb-controls.js';

/** Pick a style: its tempo, swing, mode, chords and a feel for every kind. */
export function applyStyle(id) {
  const st = pbStyle(id);
  const prog = st[5].split(' ');
  Object.assign(PB.ctx, { style: st[0], bpm: st[2], swing: st[3], mode: st[4], prog, per: st[6] });
  /* long enough for the whole progression */
  PB.ctx.bars = Math.min(8, Math.max(PB.ctx.bars, (prog.length * st[6]) / 16));
  PB.set = {};
}
const field = (label, ctlEl, cls = '') =>
  el('div', { class: 'pbField ' + cls }, el('span', { class: 'pbLab' }, label), ctlEl);

/** The session strip. drums: leave out the key and the chords. */
export function sessionStrip(changed, drums) {
  const c = PB.ctx;
  const sel = (val, opts, on, lab) =>
    el(
      'select',
      { 'aria-label': lab, onchange: e => on(e.target.value) },
      ...opts.map(([v, l]) => el('option', { value: v, selected: String(v) === String(val) }, l))
    );
  const kids = [
    field(
      'Style',
      sel(
        c.style,
        PB_STYLES.map(s => [s[0], s[1]]),
        v => {
          applyStyle(v);
          changed('style');
        },
        'Style'
      ),
      'wide'
    )
  ];
  if (!drums)
    kids.push(
      field(
        'Key',
        sel(
          c.root,
          NOTE_NAMES.map((n, i) => [i, n]),
          v => {
            c.root = +v;
            changed('key');
          },
          'Key'
        )
      ),
      field(
        'Mode',
        sel(
          c.mode,
          MODES.map(m => [m[0], m[1]]),
          v => {
            c.mode = v;
            /* keep the chords if they still make sense, else the mode's own first progression */
            const minorNow = /minor|dorian|phrygian|locrian|blues|hungarian/.test(v);
            if (minorNow !== /^i(?![iv])/.test(c.prog[0])) c.prog = progsFor(v)[0][1].split(' ');
            changed('mode');
          },
          'Mode'
        ),
        'mid'
      )
    );
  kids.push(
    seg(
      [
        'bars',
        'Bars',
        'seg',
        [
          [1, '1'],
          [2, '2'],
          [4, '4'],
          [8, '8']
        ],
        4
      ],
      c.bars,
      v => {
        c.bars = +v;
        changed('bars');
      }
    )
  );
  if (!drums)
    kids.push(
      seg(
        [
          'per',
          'Each Chord',
          'seg',
          [
            [8, '½ bar'],
            [16, '1 bar'],
            [32, '2 bars']
          ],
          16
        ],
        c.per,
        v => {
          c.per = +v;
          changed('per');
        }
      )
    );
  kids.push(
    field(
      'Tempo',
      el('input', {
        type: 'number',
        min: 60,
        max: 220,
        value: c.bpm,
        'aria-label': 'Tempo (BPM)',
        onchange: e => {
          c.bpm = Math.max(60, Math.min(220, +e.target.value || c.bpm));
          changed('tempo');
        }
      })
    ),
    field(
      'Swing',
      knob(['swing', '', 'knob', [0, 75], 0, 'Push every second 16th later'], c.swing, (v, done) => {
        c.swing = v;
        if (done) changed('tempo');
      }),
      'swing'
    )
  );
  return el('div', { class: 'pbSession' }, ...kids);
}

/** The chords strip, for tone parts. */
export function chordStrip(changed) {
  const c = PB.ctx;
  const chip = (sym, i) =>
    el(
      'button',
      {
        type: 'button',
        class: 'pbChord',
        title: 'Change this chord',
        onclick: e =>
          popover(
            e.currentTarget,
            'Chord ' + (i + 1) + ' · ' + chordName(sym, c.root, c.mode),
            chordMenu(sym, i),
            null,
            'chords'
          )
      },
      el('b', {}, chordName(sym, c.root, c.mode)),
      el('span', {}, symShow(sym))
    );
  /* what could go there: suggestions first, then the rest of the key, each once */
  const chordMenu = (sym, i) => {
    const subs = subsFor(sym, c.mode, c.prog[(i + 1) % c.prog.length]),
      key = diatonic(c.mode).filter(s => s !== sym && !subs.includes(s)),
      item = s => [chordName(s, c.root, c.mode), symShow(s), () => put(i, s)];
    return [
      ['Suggested'],
      ...subs.map(item),
      ['In the Key'],
      ...key.map(item),
      ...(c.prog.length > 1
        ? [['This Chord'], ['Remove', 'Take this chord out', () => (c.prog.splice(i, 1), changed('chords'))]]
        : [])
    ];
  };
  const put = (i, s) => {
    c.prog[i] = s;
    changed('chords');
  };
  return el(
    'div',
    { class: 'pbChords' },
    el('span', { class: 'pbLab' }, 'Chords'),
    el('div', { class: 'pbChips' }, ...c.prog.map(chip)),
    c.prog.length * c.per > c.bars * 16
      ? el(
          'span',
          { class: 'pbWarn', title: 'Make it longer (Bars) or the chords shorter (Each Chord) to hear them all' },
          'Only ' +
            Math.max(1, Math.floor((c.bars * 16) / c.per)) +
            ' of ' +
            c.prog.length +
            ' fit in ' +
            c.bars +
            (c.bars === 1 ? ' bar' : ' bars')
        )
      : '',
    c.prog.length < 8
      ? el(
          'button',
          {
            type: 'button',
            class: 'pbChord add',
            title: 'Add a chord',
            onclick: () => {
              const d = diatonic(c.mode);
              c.prog.push(d[[3, 4, 5][c.prog.length % 3]]);
              changed('chords');
            }
          },
          '＋'
        )
      : '',
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        onclick: e =>
          popover(
            e.currentTarget,
            'Progressions in ' + MODES.find(m => m[0] === c.mode)?.[1],
            progsFor(c.mode).map(p => [
              p[0],
              symShow(p[1]) + ' · ' + p[3],
              () => ((c.prog = p[1].split(' ')), changed('chords')),
              p[1] === c.prog.join(' ')
            ])
          )
      },
      'Presets ▾'
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        title: 'Write new chords by function: home, away, tension, home',
        onclick: e =>
          popover(e.currentTarget, 'New Chords', [
            ['Diatonic', 'Only chords of the key', () => newProg('diatonic')],
            ['Borrowed', 'Some chords from the parallel mode (modal interchange)', () => newProg('borrowed')],
            ['Secondary Dominants', 'The dominant of the next chord before it', () => newProg('secondary')],
            ['Sevenths', 'Every chord a seventh chord', () => newProg('sevenths')]
          ])
      },
      '🎲 New chords ▾'
    )
  );
  function newProg(colour) {
    const r = Math.random;
    c.prog = genProg(r, c.mode, Math.max(2, c.prog.length), colour);
    changed('chords');
  }
}
