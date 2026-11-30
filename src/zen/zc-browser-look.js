// The Sound browser's look at a sound, in the Slime Lab's words:
//
//   Character    each tone read as Bright, Body, Shape, Motion and Space (the lab's five knobs), from its
//                settings, so the list can be filtered by feel (Bright, Dark, Plucky, Swell, Moving, Wide,
//                Wet) and sorted by how close each sound is to one you like (Sounds like this).
//   Detail       the pane beside the table for the sound loaded: a picture of its wave and envelope, its
//                category, bank and tags, its character as five bars, and what to do next.
//   Colours      one colour per category group, for the dot beside each name.
//
// Pure reads plus the pane; the browser keeps the state (B.feel, B.like) and passes actions in.
// Reads: ZS (via soundOf).
import { el } from '../core/dom.js';
import { KNOBS, knobWord } from './zc-lab-knobs.js';
import { miniSvg } from './zc-lab-scope.js';
import { soundOf, ratingOf } from './zc-sounds.js';
import { bankName, bankOf, catLabel, catOf, groupOf } from './zc-browse-data.js';

/* a sound's full values (starters are made, saved sounds are diffs filled in) */
export const valsOf = e => (e.src === 'starter' ? e.make() : soundOf(e)).v;
const partsOf = v => {
  const on = [0, 1, 2, 3].filter(i => v['PMT.PMT' + (i + 1) + '_PTL_SW'] === 1);
  return on.length ? on : [0];
};
/* the five readings, worked out once per sound */
const CH = new Map();
export function feelOf(e) {
  let x = CH.get(e.id);
  if (x) return x;
  try {
    const v = valsOf(e),
      ps = partsOf(v);
    x = Object.fromEntries(KNOBS.map(k => [k.id, k.read(v, ps)]));
  } catch (err) {
    x = { bright: 0.5, body: 0.5, shape: 0.5, motion: 0, space: 0 };
  }
  CH.set(e.id, x);
  return x;
}
/** Forget a sound's reading (it was saved again). */
export const feelForget = id => CH.delete(id);

/** The quick filters by feel: [id, label, test on the five readings, tooltip]. */
export const FEELS = [
  ['bright', 'Bright', x => x.bright > 0.72, 'An open filter: lots of top end'],
  ['dark', 'Dark', x => x.bright < 0.38, 'A closed filter: warm and round'],
  ['pluck', 'Plucky', x => x.shape > 0.65, 'Starts hard and dies away: plucks, stabs, keys'],
  ['swell', 'Swell', x => x.shape < 0.35, 'Fades in: pads and swells'],
  ['fat', 'Fat', x => x.body > 0.66, 'Thick: detuned, unison, layered'],
  ['moving', 'Moving', x => x.motion > 0.25, 'Wobbles, sweeps or pulses by itself'],
  ['wet', 'Spacious', x => x.space > 0.4, 'Lots of reverb and chorus']
];
/** Keep the sounds that have every feel picked. */
export function byFeel(list, feels) {
  if (!feels.size) return list;
  const tests = FEELS.filter(f => feels.has(f[0])).map(f => f[2]);
  return list.filter(e => e.kind !== 'tone' || tests.every(t => t(feelOf(e))));
}
/** Sort the sounds by how close they feel to one (it comes first). */
export function byLikeness(list, like) {
  const a = feelOf(like),
    d = e => KNOBS.reduce((s, k) => s + (feelOf(e)[k.id] - a[k.id]) ** 2, 0) + (catOf(e) === catOf(like) ? 0 : 0.08);
  return list
    .map(e => [e, e.id === like.id ? -1 : d(e)])
    .sort((p, q) => p[1] - q[1])
    .map(p => p[0]);
}

/* one colour per category group */
const HUE = {
  Piano: 210,
  'E.Piano': 225,
  Organ: 30,
  Keyboard: 190,
  Guitar: 20,
  Bass: 265,
  Strings: 345,
  Brass: 40,
  Wind: 95,
  Vocal: 320,
  Synth: 168,
  Motion: 140,
  FX: 290,
  Drums: 5,
  Other: 0
};
/** The colour dot for a sound's category group. */
export function catDot(e) {
  const g = groupOf(e),
    h = HUE[g];
  return el('i', {
    class: 'zbDot',
    title: g,
    style: g === 'Other' ? '--dc: var(--zc-dim)' : '--dc: hsl(' + h + ' 70% 58%)'
  });
}

/**
 * The detail pane for a sound (or a hint when none is loaded).
 * act: {play(e, x) hold to play, like(e) sounds like this, lab() open the Slime Lab, more(e, x) its menu}.
 */
export function detailPane(e, act) {
  if (!e)
    return el(
      'aside',
      { class: 'zbInfo zbInfoNone' },
      el('div', { class: 'zbInfoIcon', 'aria-hidden': 'true' }, '∿'),
      el('b', {}, 'Pick a sound to hear it'),
      el(
        'p',
        { class: 'hint' },
        'Click a sound to load it and see its character here. ↑ ↓ step through the list, R picks one at random, and the Feel chips narrow it down.'
      )
    );
  const tone = e.kind === 'tone';
  let v = null;
  try {
    v = valsOf(e);
  } catch (err) {}
  const pic = el('div', { class: 'zbPic' });
  if (v && tone) pic.innerHTML = miniSvg(v, partsOf(v));
  const x = tone ? feelOf(e) : null;
  const r = ratingOf(e.id);
  return el(
    'aside',
    { class: 'zbInfo', 'aria-label': 'About ' + e.name },
    pic,
    el('h3', {}, catDot(e), el('span', {}, e.name)),
    el(
      'p',
      { class: 'zbMeta' },
      catLabel(catOf(e)) + ' · ' + bankName(bankOf(e)) + (e.no ? ' ' + String(e.no).padStart(4, '0') : '')
    ),
    r ? el('p', { class: 'zbStars' }, '★'.repeat(r) + '☆'.repeat(3 - r)) : null,
    x
      ? el(
          'div',
          { class: 'zbFeel', role: 'list', 'aria-label': 'Character' },
          ...KNOBS.map(k =>
            el(
              'div',
              {
                class: 'zbFeelRow',
                role: 'listitem',
                style: '--kc:' + k.c + ';--x:' + Math.round(x[k.id] * 100) + '%'
              },
              el('span', {}, k.name),
              el('i', {}),
              el('small', {}, knobWord(k, x[k.id]))
            )
          )
        )
      : null,
    (e.tags || []).length ? el('div', { class: 'zbPills' }, ...e.tags.map(t => el('span', {}, t))) : null,
    act.orig && act.orig()
      ? el(
          'button',
          {
            type: 'button',
            class: 'btn zbBack',
            title: 'Put back the sound you had when you opened the browser',
            onclick: act.back
          },
          '↶ Back to ' + act.orig()
        )
      : null,
    el(
      'div',
      { class: 'zbInfoActs' },
      el(
        'button',
        { type: 'button', class: 'btn on', title: 'Hold to play a note', onpointerdown: z => act.play(e, z) },
        '▶︎ Hold to play'
      ),
      tone
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn',
              title: 'Sort the list by how close each sound feels to this one',
              onclick: () => act.like(e)
            },
            '≈ Sounds like this'
          )
        : null,
      tone
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn',
              title: 'Shape this sound with the five knobs, variations and the guide',
              onclick: act.lab
            },
            'Open in Slime Lab'
          )
        : null,
      e.src !== 'starter'
        ? el(
            'button',
            { type: 'button', class: 'btn', title: 'Rename, type, tags, delete', onclick: z => act.more(e, z) },
            'Edit details…'
          )
        : null
    )
  );
}
