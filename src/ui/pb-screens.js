// Pattern Builder's screens: the start (pick what to make), the drums (Main Drums, Hi-Hats and Percussion as
// three tracks one above the other, edited together, the settings of the one you are on at the side) and a
// screen of its own for each tone part (its controls in groups, the roll with the chords over it). Both
// working screens end with the creative tools.
//
// Owns nothing: go(action) asks the window (ui/pattern-builder.js) to redraw, play or open a screen.
import { el } from '../core/dom.js';
import { S } from '../core/state.js';
import { DRUM_SETUPS, PB_CONTROLS, PB_TYPES, pbType } from '../library/pb-params.js';
import { DEV, devNum, devNm } from '../core/device.js';
import { pbStyle } from '../library/pb-styles.js';
import { PB_TOOLS, pbTool } from '../library/pb-engine.js';
import {
  DRUMS,
  PB,
  drumLayers,
  drumSetup,
  sharesTrack,
  isDrum,
  applyXY,
  colorOf,
  ctxOf,
  keep,
  make,
  remember,
  reroll,
  setOf,
  setVal,
  tcStyle,
  trackFor
} from './pb-state.js';
import { control, seg, xyPad } from './pb-controls.js';
import { LAYER_LANES, drumGrid } from './pb-grid.js';
import { toneRoll } from './pb-roll.js';

/* one kind's controls, in their groups */
function controls(t, go, displays) {
  const o = setOf(t);
  const one = (c, g) =>
    control(c[1] === g ? [c[0], '', ...c.slice(2)] : c, o[c[0]], (v, done) => {
      /* in the full-kit setups the drum settings shape every full kit */
      const ts = isDrum(t) && PB.screen === 'drums' && drumSetup() !== 'split' ? drumLayers() : [t];
      ts.forEach(x => remember(x, c[2] === 'knob'));
      setVal(t, c[0], v);
      ts.forEach(x => ((PB.edited[x] = false), make(x)));
      if (c[2] === 'knob' && !done) return ts.forEach(x => go('draw:' + x));
      keep();
      if (c[2] === 'knob') ts.forEach(x => go('draw:' + x));
      else go('redraw');
      go('play');
    });
  return Object.entries(PB_CONTROLS[t]).map(([g, list]) => {
    /* knobs side by side in a row of their own, spread evenly; the other controls each on a line */
    const kids = [];
    let row = null;
    for (const c of list) {
      if (c[2] !== 'knob') {
        row = null;
        kids.push(one(c, g));
        continue;
      }
      if (!row || row.children.length === 4) kids.push((row = el('div', { class: 'pbKnobRow' })));
      row.append(one(c, g));
    }
    kids
      .filter(k => k.classList.contains('pbKnobRow'))
      .forEach(k => k.style.setProperty('--k', Math.max(3, k.children.length)));
    return el('section', { class: 'pbGroup' }, el('h4', {}, g), el('div', { class: 'pbCtls' }, ...kids));
  });
}
/* the creative tools, for kind t */
function tools(t, go) {
  const drum = pbType(t)[2] === 'drum';
  return el(
    'section',
    { class: 'pbGroup pbTools' },
    el('h4', {}, 'Creative Tools'),
    ...TOOL_GROUPS.map(([g, ids]) => {
      const list = PB_TOOLS.filter(x => ids.includes(x[0]) && (drum ? x[3] : x[4]));
      return list.length
        ? el(
            'div',
            { class: 'pbToolSet', style: '--c:' + (list.length === 4 ? 2 : Math.min(3, list.length)) },
            el('span', { class: 'pbLab' }, g),
            el(
              'div',
              { class: 'pbToolGrid' },
              ...list.map(([id, name, tip]) =>
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'pbTool',
                    title: tip,
                    'data-tool': id,
                    onclick: () => {
                      remember(t);
                      if (id === 'pitches' || id === 'rhythm') reroll(t, id);
                      else PB.pats[t] = pbTool(id, make(t), t, ctxOf(), Math.floor(Math.random() * 2 ** 30));
                      PB.edited[t] = true;
                      keep();
                      go('draw:' + t);
                      go('play');
                    }
                  },
                  name
                )
              )
            )
          )
        : '';
    })
  );
}
const view = () => (PB.ctx.bars === 8 && PB.view != null && PB.view !== 'all' ? +PB.view * 4 : 0);
const TOOL_GROUPS = [
  ['Generate', ['mutate', 'pitches', 'rhythm']],
  ['Time', ['reverse', 'double', 'half', 'shift']],
  ['Density', ['thin', 'fillin']],
  ['Pitch', ['invert', 'up', 'down']],
  ['Octave', ['octUp', 'octDown']]
];
const trackLabel = t => {
  const tr = trackFor(t);
  if (tr < 0) return 'No ' + (pbType(t)[2] === 'drum' ? 'drum' : 'tone') + ' track in your Track Setup';
  return (sharesTrack(t) ? 'Shares ' : '') + 'Track ' + (devNum(tr) || tr + 1) + ' · ' + S.tracks[tr].name;
};
/* the drum parts the start screen offers, for the drum setup */
const DRUM_CARDS = {
  split: ['kit', 'hats', 'perc'],
  one: ['full1'],
  three: ['full1', 'full2', 'full3']
};
const DRUM_NOTE = {
  split: 'Main Drums, Hi-Hats and Percussion on three tracks, open together one above the other',
  one: 'The whole kit on one track: kick, snare, hats and percussion together',
  three: 'A full kit on each drum track, open together one above the other: Live moves the beat between them'
};

/** The start: what would you like to make? */
export function pickView(go) {
  const setup = drumSetup();
  const card = ty =>
    el(
      'button',
      {
        type: 'button',
        class: 'pbType',
        style: tcStyle(ty[0]),
        'data-type': ty[0],
        onclick: () => go('open:' + ty[0])
      },
      el('i', { class: 'pbMark', 'aria-hidden': 'true' }, ty[5]),
      el('b', {}, ty[0] === 'full1' && drumSetup() === 'three' ? 'Kit 1 · Main' : ty[1]),
      el('span', {}, ty[0] === 'full1' && drumSetup() === 'three' ? 'The main groove, kit and all' : ty[4]),
      el('small', {}, trackLabel(ty[0]) + (PB.pats[ty[0]] && PB.pats[ty[0]].length ? ' · in progress' : ''))
    );
  return el(
    'div',
    { class: 'pbPick' },
    el(
      'div',
      { class: 'pbPickHead' },
      el('h2', {}, 'What Would You Like to Make?'),
      el(
        'p',
        {},
        'Pick a part. Each has its own screen with the tools for that job, in ' +
          pbStyle(PB.ctx.style)[1] +
          ' to start (change the style at the top any time).'
      )
    ),
    el(
      'h3',
      { class: 'pbPickGroup' },
      'Drums',
      el(
        'small',
        {},
        DEV === '101'
          ? 'The MC-101 plays the whole kit on Track 1: kick, snare, hats and percussion together'
          : DRUM_NOTE[setup]
      ),
      /* how to edit the drums: as three tracks, one full kit or three full kits (the song's setting to start) */
      DEV === '101'
        ? ''
        : (() => {
            const row = seg(['setup', 'Edit as', 'seg', DRUM_SETUPS.map(d => [d[0], d[1]]), 'split'], setup, v => {
              PB.drumSetup = v;
              keep();
              go('redraw');
            });
            row.classList.add('pbPickSetup');
            row.title = DRUM_SETUPS.map(d => d[1] + ': ' + d[2]).join('\n');
            return row;
          })()
    ),
    el('div', { class: 'pbTypes drums n' + DRUM_CARDS[setup].length }, ...DRUM_CARDS[setup].map(t => card(pbType(t)))),
    el(
      'h3',
      { class: 'pbPickGroup' },
      'Tones',
      el(
        'small',
        {},
        'Finish one, then fill out the band with the others' +
          (PB_TYPES.some(x => x[2] === 'tone' && sharesTrack(x[0]))
            ? ' (the ' +
              devNm() +
              ' has ' +
              S.tracks.filter((x, i) => x.type === 'tone' && devNum(i)).length +
              ' tone tracks, so some parts share one)'
            : '')
      )
    ),
    el('div', { class: 'pbTypes' }, ...PB_TYPES.filter(x => x[2] === 'tone').map(card))
  );
}

/** The drums: the three tracks stacked, the settings of the one you are on at the side. */
export function drumsView(go, displays) {
  const tab = PB.drumTab,
    setup = drumSetup(),
    split = setup === 'split',
    layers = drumLayers(),
    focus = split ? tab : layers.includes(PB.drumFocus) ? PB.drumFocus : layers[0];
  layers.forEach(t => make(t));
  const side = el(
    'aside',
    { class: 'pbSide', style: tcStyle(tab) },
    el(
      'div',
      { class: 'pbTabs', role: 'tablist' },
      ...DRUMS.map(t =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: t === tab ? 'on' : '',
            'aria-selected': String(t === tab),
            style: tcStyle(t),
            onclick: () => ((PB.drumTab = t), keep(), go('redraw'))
          },
          pbType(t)[1]
        )
      )
    ),
    el(
      'section',
      { class: 'pbGroup pbXYBox' },
      el('h4', {}, split ? 'All Three Tracks' : layers.length > 1 ? 'All Three Kits' : 'The Whole Kit'),
      xyPad(PB.xy.x, PB.xy.y, (x, y, done) => {
        layers.forEach(t => remember(t, true));
        applyXY(x, y);
        layers.forEach(t => ((PB.edited[t] = false), make(t)));
        layers.forEach(t => go('draw:' + t));
        if (done) (keep(), go('redraw'), go('play'));
      })
    ),
    split
      ? ''
      : el(
          'p',
          { class: 'hint pbSideHint' },
          'These settings shape ' + (layers.length > 1 ? 'every full kit.' : 'the full kit.')
        ),
    ...controls(tab, go, displays),
    tools(focus, go)
  );
  /* the drum setup, as the song has it (the MC-101 has one drum track) */
  const setupRow =
    DEV === '101'
      ? ''
      : seg(['setup', 'Drums', 'seg', DRUM_SETUPS.map(d => [d[0], d[1]]), 'split'], setup, v => {
          PB.drumSetup = v;
          keep();
          go('redraw');
          go('play');
        });
  if (setupRow) setupRow.title = DRUM_SETUPS.map(d => d[1] + ': ' + d[2]).join('\n');
  /* an 8-bar pattern: all eight bars, or four at a time to edit closely */
  const viewRow =
    PB.ctx.bars === 8
      ? el(
          'div',
          { class: 'pbView' },
          seg(
            [
              'view',
              'Show',
              'seg',
              [
                ['all', 'All 8 bars'],
                ['0', 'Bars 1–4'],
                ['1', 'Bars 5–8']
              ],
              'all'
            ],
            String(PB.view ?? 'all'),
            v => ((PB.view = v), keep(), go('redraw'))
          )
        )
      : '';
  /* each lane's height: the three grids share the stage's height (20 to 30 pixels a lane) */
  let stage = null;
  const laneCount = t => new Set((LAYER_LANES[t] || LAYER_LANES.full).concat((PB.pats[t] || []).map(n => n.n))).size;
  const row = () => {
    if (!stage || stage.clientHeight < 300) return 0;
    const fixed = 34 + 10 * layers.length + 40 + layers.length * (46 + 14 + 38 + 8 + 4);
    return (stage.clientHeight - fixed) / layers.reduce((a, t) => a + laneCount(t), 0);
  };
  const lanes = layers.map(t => {
    const ty = t === 'full1' && layers.length > 1 ? ['full1', 'Kit 1 · Main', 'drum', 0, '', '◉'] : pbType(t),
      d = drumGrid({
        lanes: LAYER_LANES[t] || LAYER_LANES.full,
        name: pbType(t)[1],
        row,
        color: colorOf(t),
        bars: PB.ctx.bars,
        notes: PB.pats[t],
        from: view(),
        span: PB.ctx.bars === 8 && (PB.view ?? 'all') !== 'all' ? 4 : 0,
        vLane: PB.vLane[t],
        onVLane: lane => ((PB.vLane[t] = lane), keep(), go('redraw')),
        locked: PB.lockLanes[t] || [],
        onLock: lane => {
          const L = (PB.lockLanes[t] = PB.lockLanes[t] || []);
          L.includes(lane) ? L.splice(L.indexOf(lane), 1) : L.push(lane);
          keep();
          go('redraw');
        },
        onEdit: ns => {
          remember(t);
          PB.pats[t] = ns;
          PB.edited[t] = true;
          keep();
          go('play');
        }
      });
    d.t = t;
    displays.push(d);
    return el(
      'section',
      {
        class: 'pbLayer' + (t === focus ? ' on' : '') + (PB.mute[t] ? ' muted' : ''),
        style: tcStyle(t),
        'data-t': t
      },
      el(
        'header',
        {
          onclick: e => {
            if (e.target.closest('button') || t === focus) return;
            if (split) PB.drumTab = t;
            else PB.drumFocus = t;
            keep();
            go('redraw');
          }
        },
        el('i', { class: 'pbMark', 'aria-hidden': 'true' }, ty[5]),
        el('b', {}, ty[1]),
        el('small', {}, trackLabel(t) + (PB.edited[t] ? ' · edited' : '')),
        el(
          'div',
          { class: 'pbCardBtns' },
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              title: 'A new ' + ty[1] + ' pattern with the same settings',
              onclick: () => (remember(t), make(t, true), keep(), go('draw:' + t), go('play'))
            },
            '🎲 New idea'
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm' + (PB.mute[t] ? ' on' : ''),
              'aria-pressed': String(!!PB.mute[t]),
              onclick: () => ((PB.mute[t] = !PB.mute[t]), keep(), go('redraw'), go('play'))
            },
            PB.mute[t] ? 'Muted' : 'Mute'
          )
        )
      ),
      d.wrap
    );
  });
  stage = el(
    'div',
    { class: 'pbStage pbStack' },
    setupRow || viewRow ? el('div', { class: 'pbStageBar' }, setupRow, viewRow) : '',
    ...lanes
  );
  return el('div', { class: 'pbWork' }, side, stage);
}

/** A tone part's screen. */
export function toneView(go, displays) {
  const t = PB.type,
    ty = pbType(t);
  make(t);
  let stage = null;
  const d = toneRoll({
    /* the roll's rows fill the stage: its height less the header, the chords, velocities and the band card */
    avail: () => {
      if (!stage || stage.clientHeight < 300) return 0;
      /* the stage's height less everything in it but the roll's rows (its chords, velocities, the card) */
      const cs = getComputedStyle(stage),
        kids = [...stage.children],
        content =
          kids.reduce((a, k) => a + k.offsetHeight, 0) +
          (parseFloat(cs.rowGap) || 0) * (kids.length - 1) +
          parseFloat(cs.paddingTop) +
          parseFloat(cs.paddingBottom);
      return Math.max(220, stage.clientHeight - (content - d.cv.offsetHeight) - 24 - 52 - 2);
    },
    color: colorOf(t),
    bars: PB.ctx.bars,
    notes: PB.pats[t],
    ctx: ctxOf(),
    onEdit: ns => {
      remember(t);
      PB.pats[t] = ns;
      PB.edited[t] = true;
      keep();
      go('play');
    }
  });
  d.t = t;
  displays.push(d);
  const hear = (k, label, tip) =>
    el(
      'button',
      {
        type: 'button',
        class: 'pbTog' + (PB[k] ? ' on' : ''),
        role: 'switch',
        'aria-checked': String(!!PB[k]),
        title: tip,
        onclick: () => ((PB[k] = !PB[k]), keep(), go('redraw'), go('play'))
      },
      el('i', {}),
      label
    );
  const score = PB.pats[t] && PB.pats[t].score;
  return el(
    'div',
    { class: 'pbWork' },
    el('aside', { class: 'pbSide', style: tcStyle(t) }, ...controls(t, go, displays), tools(t, go)),
    (stage = el(
      'div',
      { class: 'pbStage' },
      el(
        'section',
        { class: 'pbLayer on solo', style: tcStyle(t) },
        el(
          'header',
          {},
          el('i', { class: 'pbMark', 'aria-hidden': 'true' }, ty[5]),
          el('b', {}, ty[1]),
          el('small', {}, trackLabel(t) + (PB.edited[t] ? ' · edited' : '') + ''),
          score != null && !PB.edited[t]
            ? el(
                'span',
                { class: 'pbScore', title: 'How well the melody keeps to the app’s melody rules (70 and up passes)' },
                'Melody ' + score
              )
            : '',
          el(
            'div',
            { class: 'pbCardBtns' },
            hear('withDrums', 'With drums', 'Hear it with the drums you made (or the style’s)'),
            t !== 'chords' ? hear('withChords', 'With chords', 'Hear it over the chords') : ''
          )
        ),
        d.wrap
      ),
      el(
        'div',
        { class: 'pbBandCta' },
        el(
          'div',
          {},
          el('b', {}, 'Happy with it?'),
          el('span', {}, ' Fill out the band: the other tone parts, written to go with this one.')
        ),
        el('button', { type: 'button', class: 'btn on pbGo', onclick: () => go('band') }, 'Fill out the band ›')
      )
    ))
  );
}
