// The start screen: when the app opens (in Song Mode) it offers to load the last session, start
// a blank song or an empty template with its sections marked, open the song wizard, go to Scene, Live
// or Synth Mode, or open the Template builder, the Kit builder or the ZenCore editor. A tick box turns it off.
//
// Reads: S, PROJ.
// Owns: localStorage 'mc707-start' ('0' = do not show at start).
import { $, el } from '../core/dom.js';
import { PROJ, S, UI, pushUndo, replaceState, newState, projDetach } from '../core/state.js';
import { afterReplaceKeepUndo } from './controls.js';
import { openWiz } from '../song/wizard-ui.js';
import { setMode } from './mode.js';
import { DEVS, DEV, devProj } from '../core/device.js';
import { zenOpen } from '../zen/zc-editor.js';
import { VERSION, openLink } from '../core/version.js';
import { checkUpdate } from './update-check.js';
import { tutorialOpen } from './tutorial.js';
import { templateBuilderOpen } from './template-builder.js';
import { kitBuilderOpen } from './kit-builder.js';
import { patternBuilderOpen } from './pattern-builder.js';

const KEY = 'mc707-start';
/** True unless the start screen was turned off. */
export function startOnOpen() {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch (e) {
    return true;
  }
}
/* sections of the empty template: 64 bars in a classic dance shape */
const TEMPLATE = [
  [0, 'Intro'],
  [8, 'Build'],
  [16, 'Drop'],
  [32, 'Break'],
  [40, 'Build 2'],
  [48, 'Drop 2'],
  [56, 'Outro']
];
function fresh(template) {
  pushUndo();
  const m = S.midiOut;
  replaceState(newState());
  S.midiOut = m;
  if (template) {
    S.bars = 64;
    S.markers = TEMPLATE.map(([bar, name]) => ({ bar, name }));
  }
  UI.sel = null;
  afterReplaceKeepUndo();
  projDetach();
  /* a new song is made in Song Mode */
  if (document.body.dataset.mode !== 'song') setMode('song');
}
/**
 * Show the start screen. `last` is true when the app opened with the session it saved last time
 * (it is already loaded behind the screen, so Load last session simply keeps it); 'menu' when
 * opened from the File menu, where that card goes back to the song open now.
 */
export function startOpen(last = true) {
  if ($('#startOv')) return;
  const has = !!last;
  const close = () => ov.remove();
  /* the version, and whether a newer one is out (asked once a session, quietly) */
  const upd = el('span', { class: 'stUpd', role: 'status', 'aria-live': 'polite' }, '');
  let found = null;
  const show = (u, asked) => {
    found = u;
    upd.classList.toggle('new', !!(u && u.newer));
    upd.textContent = !u
      ? asked
        ? 'Could not reach GitHub to check'
        : ''
      : u.newer
        ? 'Version ' + u.latest + ' is out'
        : asked
          ? 'Up to date'
          : '';
    updBtn.textContent = u && u.newer ? 'Get ' + u.latest : 'Check for updates';
  };
  const updBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn sm',
      title: 'See whether a newer version is out',
      onclick: async () => {
        if (found && found.newer) return openLink(found.url);
        upd.textContent = 'Checking…';
        show(await checkUpdate(true), true);
      }
    },
    'Check for updates'
  );
  checkUpdate().then(u => show(u, false));
  const card = (icon, title, text, fn, o = {}) =>
    el(
      'button',
      {
        type: 'button',
        class: 'stCard' + (o.on ? ' on' : '') + (o.cls ? ' ' + o.cls : ''),
        style: '--ac:' + (o.ac || 'var(--hot)'),
        onclick: () => {
          close();
          fn();
        }
      },
      o.art ? Object.assign(el('span', { class: 'stArt', 'aria-hidden': 'true' }), { innerHTML: o.art }) : null,
      el('span', { class: 'stIcon', 'aria-hidden': 'true' }, icon),
      el('b', {}, title),
      el('small', {}, text),
      o.tags ? el('span', { class: 'stTags' }, ...o.tags.map(t => el('i', {}, t))) : null
    );
  /* a row of cards: four across when there are four, otherwise as many as fit */
  const section = (name, ...cards) => {
    cards = cards.filter(Boolean);
    return el(
      'section',
      { class: 'stSec' },
      el('h3', { class: 'stSecName' }, name),
      el('div', { class: 'stGrid ' + (cards.length === 4 ? 'four' : 'three') }, ...cards)
    );
  };
  /* the header's 16 pads as a 16-step beat: a playhead runs along the top row then the bottom row, and the
     steps that play flash */
  const HITS = new Set([0, 3, 4, 6, 8, 10, 11, 12, 14]);
  const PADC = ['#ff5f45', '#ffb02e', '#ff3d8b', '#39ff7a', '#5aa9ff', '#b98cff', '#2ee6c8', '#ffd23f'];
  const pads = el(
    'div',
    { class: 'stPads', 'aria-hidden': 'true' },
    ...[...Array(16)].map((_, i) =>
      el('span', {
        class: HITS.has(i) ? 'hit' : null,
        style: '--d:' + (i * 0.15).toFixed(2) + 's;--pc:' + PADC[i % 8]
      })
    )
  );
  /* little pictures along the top of the mode cards */
  const ART = {
    scene:
      '<svg viewBox="0 0 120 22"><rect x="0" y="3" width="26" height="16" rx="3"/><rect x="31" y="3" width="26" height="16" rx="3"/><rect x="62" y="3" width="26" height="16" rx="3"/><rect x="93" y="3" width="26" height="16" rx="3"/></svg>',
    live:
      '<svg viewBox="0 0 120 22">' +
      [...Array(8)]
        .map((_, k) => '<rect x="' + k * 15 + '" y="' + (k % 2 ? 12 : 1) + '" width="12" height="9" rx="2"/>')
        .join('') +
      '</svg>',
    synth:
      '<svg viewBox="0 0 120 22"><path d="M0 11 C 10 -4, 20 -4, 30 11 S 50 26, 60 11 S 80 -4, 90 11 S 110 26, 120 11" fill="none" stroke-width="2.5"/></svg>'
  };
  const lastInfo = has ? [S.clips.length ? S.clips.length + ' clips' : 'empty', Math.round(S.bpm) + ' BPM'] : null;
  const ov = el(
    'div',
    { id: 'startOv', class: 'ptOv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Start' },
    el(
      'div',
      { class: 'ptBox stBox' },
      el('div', { class: 'stGlow', 'aria-hidden': 'true' }),
      el(
        'div',
        { class: 'stHero' },
        el(
          'div',
          { class: 'stHeroText' },
          el('h2', {}, el('span', { class: 'stMark' }, 'MC707'), ' / 101 Toolbox'),
          el('div', { class: 'stHead' }, el('span', { class: 'stVer' }, 'Version ' + VERSION), upd, updBtn),
          el('p', { class: 'stLede' }, 'What would you like to do?')
        ),
        pads
      ),
      section(
        'Make a Song',
        has
          ? card(
              '↻',
              last === 'menu' ? 'Back to This Song' : 'Load Last Session',
              PROJ.name || 'Your last song',
              () => {},
              { on: true, cls: 'main', tags: lastInfo }
            )
          : null,
        card('＋', 'Blank Song', 'An empty arrangement: drag patterns in from the library.', () => fresh(false), {
          on: !has,
          cls: has ? '' : 'main'
        }),
        card('▤', 'Empty Template', '64 bars with the sections marked: intro, build, drop, break, drop 2, outro.', () =>
          fresh(true)
        ),
        card(
          '✦',
          'Song Wizard',
          'Pick a style: compose a whole song in one go, or build it step by step.',
          () => openWiz(),
          { ac: '#ffb02e' }
        )
      ),
      section(
        'Play the MC-707',
        card(
          '▦',
          'Scene Mode',
          'Arrange in MC-707 scenes, then send them so the MC-707 plays the song by itself.',
          () => setMode('scene'),
          { ac: '#ffb02e', art: ART.scene, cls: 'mode' }
        ),
        card(
          '◉',
          'Live Mode',
          'Pick a genre and jam: scenes on 16 pads, drops, breaks and effects.',
          () => setMode('live'),
          { ac: '#ff3d8b', art: ART.live, cls: 'mode' }
        ),
        card(
          '≋',
          'Synth Mode',
          'The MC-707 as an 8-track synth for your DAW: pick, edit and mix each track’s sound.',
          () => setMode('synth'),
          { ac: '#39e07a', art: ART.synth, cls: 'mode' }
        )
      ),
      section(
        'Sounds and Projects',
        card(
          '✺',
          'Pattern Builder',
          'Make drums, basslines, chords, leads and arps with plugin-style tools, then fill out the band.',
          () => patternBuilderOpen(),
          { ac: '#ff5f45' }
        ),
        devProj()
          ? card(
              '▧',
              'Template Builder',
              'Make an MC-707 project to start from: your track layout with a kit or tone in every clip.',
              () => templateBuilderOpen(),
              { ac: '#5aa9ff' }
            )
          : null,
        card(
          '⬢',
          'Kit Builder',
          'Build a drum kit on the computer: hear every drum instrument, then save it as a project.',
          () => kitBuilderOpen(),
          { ac: '#b98cff' }
        ),
        card(
          '◈',
          'ZenCore Editor',
          'Edit a sound on the MC-707: every parameter, the Sound browser and the factory tones.',
          /* the first tone track's clip 1; the editor's own Track and Clip menus pick another */
          () => zenOpen(DEVS[DEV].tracks.find(t => S.tracks[t].type !== 'drum') ?? DEVS[DEV].tracks[0], 0),
          { ac: '#2ee6c8' }
        )
      ),
      el(
        'div',
        { class: 'stFoot' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => {
              close();
              tutorialOpen();
            }
          },
          el('span', { class: 'stIcon', 'aria-hidden': 'true' }, '?'),
          'Tutorials: basic setup, then each mode'
        ),
        el('span', { class: 'hint' }, 'What to set on the MC-707 and in the app'),
        el(
          'label',
          { class: 'stShow', title: 'You can open it again from File › Start screen' },
          el('input', {
            type: 'checkbox',
            /* as it is set (opened from the menu, it may be off) */
            checked: (() => {
              try {
                return localStorage.getItem(KEY) !== '0';
              } catch (er) {
                return true;
              }
            })(),
            onchange: e => {
              try {
                localStorage.setItem(KEY, e.target.checked ? '1' : '0');
              } catch (er) {}
            }
          }),
          'Show at start'
        )
      )
    )
  );
  ov.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
  });
  document.body.append(ov);
  /* (focus once the app is showing: while it is still starting up, focus is lost) */
  const focus = () => {
    if (document.documentElement.classList.contains('boot')) return void setTimeout(focus, 50);
    const b = ov.querySelector('.stCard.on') || ov.querySelector('.stCard');
    if (b && document.contains(b)) b.focus();
  };
  setTimeout(focus, 30);
}
