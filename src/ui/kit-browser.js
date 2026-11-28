// The Kit builder's instrument list: the MC-707's drum instruments by category (zen/zc-drum-insts.js), with
// a search box. Click one to hear it; double-click (or its ➜ button) puts it on the pad that is picked; drag
// it onto any pad.
//
// Owns: KBB (the filter: category and search). Reads: nothing else.
import { el } from '../core/dom.js';
import { DRUM_CATS, drumInst, drumInstCount } from '../zen/zc-drum-insts.js';

export const KBB = { cat: '', q: '' };
/* the categories, folded into the groups a drummer looks for first */
const GROUPS = [
  ['Kicks', ['Kick', 'Elec Kick']],
  ['Snares', ['Snare', 'Elec Snare']],
  ['Claps', ['Clap']],
  ['Sticks', ['Stick&Click']],
  ['Hats', ['Hi-Hat', 'Elec Hi-Hat']],
  ['Cymbals', ['Cymbal', 'Ride']],
  ['Toms', ['Tom', 'Elec Tom']],
  ['Percussion', ['Perc 1', 'Perc 2', 'Perc 3', 'Perc 4']],
  ['FX and hits', ['SFX', 'FX', 'Hit', 'Play Noise', 'Voice']]
];
/* (every category is in a group) */
for (const c of DRUM_CATS) if (c !== 'No Assign' && !GROUPS.some(g => g[1].includes(c))) GROUPS[8][1].push(c);
/** The group an instrument is in ('Kicks'…). */
export const groupOf = inst => (GROUPS.find(g => g[1].includes(inst.cat)) || GROUPS[8])[0];

/**
 * The list. o: {count: instruments this update file has (others are greyed), recorded: Set of numbers,
 * current: number heard last, play(no), put(no)}.
 */
export function kitBrowser(o) {
  const box = el('div', { class: 'kbList', role: 'listbox', 'aria-label': 'Drum instruments' });
  const rows = () => {
    const q = KBB.q.trim().toLowerCase(),
      want = KBB.cat ? GROUPS.find(g => g[0] === KBB.cat)[1] : null,
      out = [];
    for (let n = 2; n <= drumInstCount(); n++) {
      const x = drumInst(n);
      if (want && !want.includes(x.cat)) continue;
      if (q && !(x.name.toLowerCase().includes(q) || x.cat.toLowerCase().includes(q) || String(n) === q)) continue;
      out.push(x);
    }
    return out;
  };
  const draw = () => {
    box.textContent = '';
    const list = rows();
    if (!list.length) box.append(el('p', { class: 'hint' }, 'No instruments match.'));
    for (const x of list) {
      const have = x.no - 1 < o.count;
      box.append(
        el(
          'div',
          {
            class:
              'kbItem' +
              (have ? '' : ' off') +
              (o.recorded.has(x.no) ? ' rec' : '') +
              (o.current === x.no ? ' on' : ''),
            role: 'option',
            tabindex: have ? 0 : -1,
            draggable: have ? 'true' : 'false',
            title: have
              ? x.name + ' · ' + x.cat + ' (No. ' + x.no + '). Click to hear it, double-click to put it on the pad.'
              : x.name + ': not in this update file (a newer MC-707 version has it)',
            'data-no': x.no,
            onclick: () => have && o.play(x.no),
            ondblclick: () => have && o.put(x.no),
            onkeydown: e => {
              if (!have) return;
              if (e.key === 'Enter') o.put(x.no);
              else if (e.key === ' ') (e.preventDefault(), o.play(x.no));
            },
            ondragstart: e => {
              e.dataTransfer.setData('text/x-drum-inst', String(x.no));
              e.dataTransfer.effectAllowed = 'copy';
            }
          },
          el('span', { class: 'kbNo' }, String(x.no)),
          el('span', { class: 'kbName' }, x.name),
          el('small', {}, x.cat),
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm kbPut',
              title: 'Put it on the pad that is picked',
              'aria-label': 'Put ' + x.name + ' on the pad',
              disabled: !have,
              onclick: e => (e.stopPropagation(), o.put(x.no))
            },
            '➜'
          )
        )
      );
    }
  };
  const chips = el(
    'div',
    { class: 'kbCats' },
    ...[['', 'All'], ...GROUPS.map(g => [g[0], g[0]])].map(([v, l]) =>
      el(
        'button',
        {
          type: 'button',
          class: 'btn sm' + (KBB.cat === v ? ' on' : ''),
          onclick: e => {
            KBB.cat = v;
            for (const b of chips.children) b.classList.toggle('on', b === e.currentTarget);
            draw();
          }
        },
        l
      )
    )
  );
  const search = el('input', {
    type: 'search',
    placeholder: 'Search instruments…',
    'aria-label': 'Search instruments',
    value: KBB.q,
    oninput: e => ((KBB.q = e.target.value), draw())
  });
  draw();
  return el('div', { class: 'kbBrowse' }, el('div', { class: 'kbFind' }, search), chips, box);
}
