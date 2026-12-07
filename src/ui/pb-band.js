// Pattern Builder › Fill Out the Band: from a finished tone part, the other tone parts written to go with it
// (library/pb-engine.js fillBand). Each part shows on a card with its track, a small roll, Keep, Mute and
// New Take; Use opens it in the builder to work on; Play All plays them together (with your drums), and
// the kept parts go to My patterns or into the song with the part you started from.
//
// Owns: PB.band (made here, not saved).
import { el } from '../core/dom.js';
import { TONE_TYPES, pbType } from '../library/pb-params.js';
import { fillBand, kickSteps } from '../library/pb-engine.js';
import { chordName, symShow } from '../library/pb-theory.js';
import { PB, kickPat, colorOf, tcStyle, ctxOf, keep, make, remember, trackFor } from './pb-state.js';
import { toneRoll } from './pb-roll.js';
import { S } from '../core/state.js';
import { devNum } from '../core/device.js';

/** Write the band for the part now in the builder. */
export function bandMake() {
  const t = PB.type,
    src = { type: t, notes: make(t), edited: !!PB.edited[t] },
    seed = 1 + Math.floor(Math.random() * 2 ** 30),
    res = fillBand(src, ctxOf(), PB.set, seed, kickSteps(kickPat()));
  PB.band = {
    src: t,
    prog: res.prog,
    parts: res.parts,
    keep: Object.fromEntries(Object.keys(res.parts).map(k => [k, true])),
    mute: {}
  };
}
/* a new take of one part */
function retake(t) {
  const b = PB.band,
    res = fillBand(
      { type: b.src, notes: PB.pats[b.src], edited: !!PB.edited[b.src] },
      ctxOf(),
      PB.set,
      1 + Math.floor(Math.random() * 2 ** 30),
      kickSteps(kickPat())
    );
  b.parts[t] = res.parts[t];
}
/** The band's notes that play in the preview: the source, then the parts not muted. */
export function bandPlaying() {
  const b = PB.band;
  return [[b.src, PB.pats[b.src]], ...Object.entries(b.parts).filter(([t]) => !b.mute[t])];
}
/** The kept parts (with the source first). */
export const bandKept = () => [PB.band.src, ...Object.keys(PB.band.parts).filter(t => PB.band.keep[t])];
/** Put a band part into the builder as that kind's pattern (marked edited, so it stays as it is). */
export function bandUse(t) {
  remember(t);
  PB.pats[t] = PB.band.parts[t];
  PB.edited[t] = true;
  keep();
}

/** The band screen's body. go(action) asks the window to do things: 'redraw', 'play', 'open:<type>'. */
export function bandView(go, displays) {
  const b = PB.band,
    c = { ...ctxOf(), prog: b.prog };
  const prog = el(
    'div',
    { class: 'pbBandProg' },
    el(
      'span',
      { class: 'pbLab' },
      PB.edited[b.src] && b.prog.join() !== PB.ctx.prog.join() ? 'Chords Heard in Your Part' : 'Chords'
    ),
    ...b.prog.map(s =>
      el('span', { class: 'pbChord ro' }, el('b', {}, chordName(s, c.root, c.mode)), el('span', {}, symShow(s)))
    )
  );
  const card = (t, src) => {
    const ty = pbType(t),
      tr = trackFor(t),
      notes = src ? PB.pats[t] : b.parts[t],
      d = toneRoll({ color: colorOf(t), bars: c.bars, notes, ctx: c, small: true });
    displays.push(d);
    return el(
      'section',
      {
        class: 'pbBandCard' + (src ? ' src' : '') + (!src && !b.keep[t] ? ' off' : ''),
        style: tcStyle(t),
        'data-t': t
      },
      el(
        'header',
        {},
        el('i', { class: 'pbMark', 'aria-hidden': 'true' }, ty[5]),
        el(
          'div',
          {},
          el('b', {}, ty[1]),
          el('small', {}, tr < 0 ? 'No track for it here' : 'Track ' + devNum(tr) + ' · ' + S.tracks[tr].name)
        ),
        src
          ? el('span', { class: 'pbTag' }, 'Your Part')
          : el(
              'div',
              { class: 'pbCardBtns' },
              el(
                'button',
                {
                  type: 'button',
                  class: 'pbTog' + (b.keep[t] ? ' on' : ''),
                  role: 'switch',
                  'aria-checked': String(!!b.keep[t]),
                  onclick: () => ((b.keep[t] = !b.keep[t]), go('redraw'))
                },
                el('i', {}),
                'Keep'
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn sm' + (b.mute[t] ? ' on' : ''),
                  title: 'Mute in the preview',
                  onclick: () => ((b.mute[t] = !b.mute[t]), go('redraw'), go('play'))
                },
                b.mute[t] ? 'Muted' : 'Mute'
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn sm',
                  title: 'Write this part again',
                  onclick: () => (retake(t), go('redraw'), go('play'))
                },
                '🎲 New take'
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn sm',
                  title: 'Work on this part in the builder',
                  onclick: () => (bandUse(t), go('open:' + t))
                },
                'Work on it ›'
              )
            )
      ),
      d.wrap
    );
  };
  return el(
    'div',
    { class: 'pbBand' },
    el(
      'div',
      { class: 'pbBandHead' },
      el('h3', {}, 'The Band for Your ' + pbType(b.src)[1]),
      el(
        'p',
        { class: 'hint' },
        'Written on the same chords, busy against quiet, the lead and arp in their own registers. Keep what you like, take another go at the rest, or open one to shape it.'
      ),
      prog
    ),
    el(
      'div',
      { class: 'pbBandGrid' },
      card(b.src, true),
      ...TONE_TYPES.filter(t => t !== b.src).map(t => card(t, false))
    )
  );
}
