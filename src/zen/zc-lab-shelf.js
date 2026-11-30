// The Slime Lab's shelf, on the Learn side when no knob is being explained:
//
//   Takes            ★ keeps the tone as it is now, with a small picture and its name in the knobs' words.
//                    Starred takes stay between visits (localStorage); click one to go back to it (one undo step).
//   Recent changes   every change made in the lab, newest first; click one to go back to the tone as it was
//                    right after it (one undo step, so nothing is lost).
//
// The lab tells the shelf about each change (shelfNote) and draws it (shelfEl). Reads: ZE.snd. Owns: SHELF.
import { el, toast } from '../core/dom.js';
import { ZE } from './zc-editor.js';
import { miniSvg } from './zc-lab-scope.js';

const STORE = 'mc707-lab-takes';
const MAX_TAKES = 12,
  MAX_HIST = 30;
const SHELF = { takes: [], hist: [], n: 0 };
try {
  SHELF.takes = (JSON.parse(localStorage.getItem(STORE) || '[]') || []).filter(t => t && t.v && t.name);
} catch (e) {}
const keep = () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(SHELF.takes));
  } catch (e) {
    toast('Couldn’t keep the take: the browser’s storage is full');
  }
};

/** A change happened: a new step (tag) goes on top of Recent changes; more of the same step updates it. */
export function shelfNote(tag, label) {
  const top = SHELF.hist[0];
  if (top && top.tag === tag) {
    top.label = label;
    top.v = { ...ZE.snd.v };
    return;
  }
  SHELF.hist.unshift({ tag, label, v: { ...ZE.snd.v }, t: Date.now() });
  SHELF.hist.length = Math.min(SHELF.hist.length, MAX_HIST);
}
/** A new session in the lab: Recent changes start again (the starred takes stay). */
export function shelfReset() {
  SHELF.hist = [];
}
/* the settings that differ between the tone now and v, to go back to v */
const toward = v =>
  Object.fromEntries(
    Object.keys(v)
      .filter(k => v[k] !== ZE.snd.v[k])
      .map(k => [k, v[k]])
  );

/**
 * The shelf. ctx: {apply(tag, vals, label), tag(), parts(), name(v) the tone in the knobs' words, hear()}.
 */
export function shelfEl(ctx) {
  const ps = ctx.parts();
  const go = (v, label) => {
    const vals = toward(v);
    if (!Object.keys(vals).length) return toast('That’s the tone as it is now');
    ctx.apply(ctx.tag(), vals, label);
    ctx.hear();
  };
  const take = (t, i) => {
    const b = el(
      'div',
      { class: 'lhTake' },
      el(
        'button',
        {
          type: 'button',
          class: 'lhPick',
          title: 'Go back to this take: ' + t.name,
          onclick: () => go(t.v, 'Take: ' + t.name)
        },
        el('span', { class: 'lxPic' }),
        el('b', {}, t.name),
        el('small', {}, t.what)
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'lhDel',
          'aria-label': 'Forget the take ' + t.name,
          title: 'Forget this take',
          onclick: () => {
            SHELF.takes.splice(i, 1);
            keep();
            ctx.redraw();
          }
        },
        '×'
      )
    );
    b.querySelector('.lxPic').innerHTML = miniSvg(t.v, ps);
    return b;
  };
  const star = el(
    'button',
    {
      type: 'button',
      class: 'btn sm on lhStar',
      title: 'Keep the tone as it is now, to come back to (kept between visits)',
      onclick: () => {
        const v = { ...ZE.snd.v },
          name = (v['CMN.NAME'] || 'Tone').trim();
        SHELF.takes.unshift({ name: name + ' ' + ++SHELF.n, what: ctx.name(v), v, t: Date.now() });
        SHELF.takes.length = Math.min(SHELF.takes.length, MAX_TAKES);
        keep();
        toast('Take kept: click it on the shelf to come back to it');
        ctx.redraw();
      }
    },
    '★ Keep this take'
  );
  const hist = SHELF.hist.slice(0, 12).map((h, i) =>
    el(
      'li',
      {},
      el(
        'button',
        {
          type: 'button',
          class: 'lhHist' + (i === 0 ? ' now' : ''),
          title: i === 0 ? 'The tone as it is now' : 'Go back to the tone right after this change',
          disabled: i === 0,
          onclick: () => go(h.v, 'Back to: ' + h.label)
        },
        el('span', {}, h.label),
        el('small', {}, i === 0 ? 'now' : ago(h.t))
      )
    )
  );
  return el(
    'div',
    { class: 'lhShelf' },
    el('h4', {}, 'Takes', star),
    SHELF.takes.length
      ? el('div', { class: 'lhTakes' }, ...SHELF.takes.map(take))
      : el('p', { class: 'hint' }, 'Like where the sound is? Keep it as a take, try something wild, and come back.'),
    el('h4', {}, 'Recent Changes'),
    hist.length
      ? el('ol', { class: 'lhList' }, ...hist)
      : el('p', { class: 'hint' }, 'Each change you make shows here. Click one to go back to it.')
  );
}
const ago = t => {
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? s + 's ago' : Math.round(s / 60) + 'm ago';
};
