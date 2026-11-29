// Live Settings: a page of its own, its parts down the side. Playback (the set's patterns, launching,
// entry, fills), MC-707 Pads (laid out as the hardware), Keyboards and Raven (the MC-707 in keyboard mode
// and a USB keyboard together, with what their mute and key keys do), Knobs and Controls, Loop Rec, and
// the Live Template project (drawn by ui/live-template.js through hooks.liveTemplate, since it needs the
// ZenCore sounds).
//
// Owns: the page (#lvSettings) and which part is showing.
// Reads: LV, CTL.
import { $, el } from '../core/dom.js';
import { hooks } from '../core/hooks.js';
import { LV } from './state.js';
import { CTL } from './controller.js';
import { SETTINGS, chSel, knobsSection, noteIn, padsSection } from './settings-panel.js';
import { ravenHead, ravenMc707, ravenRules } from './raven.js';
import { ctlRenderSettings } from './controller-settings.js';
import { riffSettings } from './riff.js';

/* [id, name, what it sets, mark] */
const TABS = [
  ['play', 'Playback', 'How the set plays: its patterns, launching and fills', '▶'],
  ['pads', 'MC-707 Pads', 'The pad layout, and what each of the 16 pads does', '▦'],
  ['keys', 'Keyboards and Raven', 'Mute and key keys on the MC-707 and a USB keyboard', '♫'],
  ['knobs', 'Knobs and Controls', 'Where knobs rest, and learning a controller', '◎'],
  ['loop', 'Loop Rec', 'Recording takes over the set', '●'],
  ['tpl', 'Live Template', 'An MC-707 project with a sound in each clip, for this set', '★']
];
const PG = { tab: 'play', ov: null, last: null };

/* a titled card */
const card = (title, sub, ...kids) =>
  el('section', { class: 'lsCard' }, el('h4', {}, title), sub ? el('p', { class: 'hint' }, sub) : '', ...kids);
const into = (fn, ...a) => {
  const d = el('div', {});
  fn(d, ...a);
  return d;
};

/* each part's contents */
const PARTS = {
  play: () => {},
  pads: b => b.append(card('Your Pads', null, into(padsSection))),
  keys: b => {
    b.append(ravenHead());
    b.append(
      el(
        'div',
        { class: 'lsCols' + (LV.perfOn ? '' : ' off') },
        card(
          'MC-707 in Keyboard Mode',
          'The MC-707 pads as keys: one octave mutes tracks, another changes the key.',
          ravenMc707(chSel, noteIn)
        ),
        card('USB Keyboard', CTL.inp ? 'Connected: ' + CTL.inp.name : null, into(ctlRenderSettings, chSel, 'keyboard'))
      ),
      el('h3', { class: 'lsSub' }, 'What the Keys Do'),
      el(
        'div',
        { class: 'lsCols three' + (LV.perfOn ? '' : ' off') },
        ...ravenRules(),
        el('div', { class: 'rvCard' }, el('b', {}, 'Solo and Wheels'), into(ctlRenderSettings, chSel, 'solo'))
      )
    );
  },
  knobs: b =>
    b.append(
      card('Knob Rests', 'Where each MC-707 knob goes back to after a move.', into(knobsSection)),
      card(
        'Controller Mapping',
        CTL.inp
          ? 'Learn what each knob, fader, button and pad on ' + CTL.inp.name + ' does.'
          : 'Pick your USB keyboard in Keyboards and Raven, then learn its knobs, faders, buttons and pads here.',
        into(ctlRenderSettings, chSel, 'map')
      )
    ),
  loop: b => b.append(card('Loop Rec', 'Record a take over the set, then keep it playing.', riffSettings())),
  tpl: b => {
    if (hooks.liveTemplate) hooks.liveTemplate(b);
  }
};

function render() {
  const ov = PG.ov;
  if (!ov || ov.hidden) return;
  const t = TABS.find(x => x[0] === PG.tab) || TABS[0];
  ov.querySelectorAll('.lsTab').forEach(x => {
    const on = x.dataset.tab === t[0];
    x.classList.toggle('on', on);
    x.setAttribute('aria-selected', on);
    x.tabIndex = on ? 0 : -1;
  });
  $('#lsTitle').textContent = t[1];
  $('#lsSub').textContent = t[2];
  $('#lvSetPlay').hidden = t[0] !== 'play';
  const b = $('#lvSetBody'),
    y = PG.last === t[0] ? $('#lsPane').scrollTop : 0;
  b.textContent = '';
  PARTS[t[0]](b);
  $('#lsPane').scrollTop = y;
  PG.last = t[0];
}

/** Open Live Settings, on a part ('play', 'pads', 'keys', 'knobs', 'loop' or 'tpl'). */
export function liveSettingsOpen(tab) {
  if (!PG.ov) return;
  if (tab) PG.tab = tab;
  PG.ov.hidden = false;
  /* a dialog only while open, so a closed page is never taken for one */
  PG.ov.setAttribute('role', 'dialog');
  PG.ov.setAttribute('aria-modal', 'true');
  PG.last = null;
  render();
  (PG.ov.querySelector('.lsTab.on') || PG.ov).focus();
}
export function liveSettingsClose() {
  if (!PG.ov || PG.ov.hidden) return;
  PG.ov.hidden = true;
  PG.ov.removeAttribute('role');
  PG.ov.removeAttribute('aria-modal');
  CTL.learn = null;
  CTL.learnLow = false;
  $('#lvPadSet')?.focus();
}
export const liveSettingsShown = () => !!(PG.ov && !PG.ov.hidden);

/** The page, closed, holding playOpts (Live's playback controls, which stay in the page). */
export function liveSettingsPage(playOpts) {
  SETTINGS.render = render;
  const tabs = TABS.map(([id, name, , mark]) =>
    el(
      'button',
      {
        class: 'lsTab',
        role: 'tab',
        'data-tab': id,
        onclick: () => {
          PG.tab = id;
          render();
        }
      },
      el('i', { 'aria-hidden': 'true' }, mark),
      name
    )
  );
  const ov = el(
    'div',
    {
      id: 'lvSettings',
      class: 'lsOv',
      hidden: true,
      'aria-labelledby': 'lsTitle',
      tabindex: -1,
      onclick: e => {
        if (e.target === ov) liveSettingsClose();
      },
      onkeydown: e => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          liveSettingsClose();
        } else if (e.target.classList.contains('lsTab') && /^Arrow(Up|Down)$/.test(e.key)) {
          e.preventDefault();
          const i = TABS.findIndex(x => x[0] === PG.tab),
            n = (i + (e.key === 'ArrowDown' ? 1 : TABS.length - 1)) % TABS.length;
          PG.tab = TABS[n][0];
          render();
          ov.querySelector('.lsTab.on').focus();
        }
      }
    },
    el(
      'div',
      { class: 'lsBox' },
      el(
        'nav',
        { class: 'lsNav', role: 'tablist', 'aria-orientation': 'vertical' },
        el('div', { class: 'lsBrand' }, el('b', {}, 'Live'), el('span', {}, 'Settings')),
        ...tabs
      ),
      el(
        'div',
        { class: 'lsMain' },
        el(
          'header',
          { class: 'lsHead' },
          el('div', {}, el('h2', { id: 'lsTitle' }, ''), el('p', { id: 'lsSub' }, '')),
          el('button', { class: 'btn', 'aria-label': 'Close', onclick: liveSettingsClose }, 'Done')
        ),
        el(
          'div',
          { class: 'lsPane', id: 'lsPane', role: 'tabpanel' },
          el(
            'div',
            { id: 'lvSetPlay', class: 'lsCard' },
            el('h4', {}, 'How the Set Plays'),
            el(
              'p',
              { class: 'hint' },
              'Patterns and Loops rebuild the set (it changes with the next scene while playing); the rest take effect straight away.'
            ),
            playOpts
          ),
          el('div', { id: 'lvSetBody' })
        )
      )
    )
  );
  PG.ov = ov;
  return ov;
}
