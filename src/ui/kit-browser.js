// The Kit builder's instrument list: the MC-707's drum instruments by group (zen/zc-drum-insts.js), with a
// search box. One Tab stop: the arrow keys move through it and play each instrument as they go, Enter puts
// it on the pad that is picked. Click to hear one, double-click (or ➜) to put it on the pad, or drag it onto
// any pad. The list is drawn once and kept (its scroll and place stay as pads change); marks change in place.
//
// Owns: KBB (the filter: group and search). Reads: nothing else.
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
/** The instruments of a group, in order (for stepping through similar sounds). */
export function groupList(group, count) {
  const out = [];
  for (let n = 2; n <= Math.min(count, drumInstCount()); n++) if (groupOf(drumInst(n)) === group) out.push(n);
  return out;
}

/**
 * The list. o: {count: instruments the update file has (others are greyed), recorded: Set of numbers,
 * play(no), put(no), busy(): true while instruments may not be played (recording)}.
 * @returns {{node, mark(), recorded(no), show(no)}} mark: show the recorded dots again
 */
export function kitBrowser(o) {
  let cur = 0;
  const box = el('div', {
    class: 'kbList',
    role: 'listbox',
    tabindex: 0,
    'aria-label': 'Drum instruments: arrow keys to hear them, Enter to put one on the pad'
  });
  const rowOf = no => box.querySelector('.kbItem[data-no="' + no + '"]');
  const rows = () => [...box.querySelectorAll('.kbItem:not(.off)')];
  const show = (no, play) => {
    const was = rowOf(cur);
    if (was) (was.classList.remove('on'), was.setAttribute('aria-selected', 'false'));
    cur = no;
    const r = rowOf(no);
    if (!r) return;
    r.classList.add('on');
    r.setAttribute('aria-selected', 'true');
    box.setAttribute('aria-activedescendant', r.id);
    r.scrollIntoView({ block: 'nearest' });
    if (play && !o.busy()) o.play(no);
  };
  const want = () => (KBB.cat ? GROUPS.find(g => g[0] === KBB.cat)[1] : null);
  const draw = () => {
    box.textContent = '';
    const q = KBB.q.trim().toLowerCase(),
      cats = want();
    let any = false;
    for (let n = 2; n <= drumInstCount(); n++) {
      const x = drumInst(n);
      if (cats && !cats.includes(x.cat)) continue;
      if (q && !(x.name.toLowerCase().includes(q) || x.cat.toLowerCase().includes(q) || String(n) === q)) continue;
      any = true;
      const have = n - 1 < o.count;
      box.append(
        el(
          'div',
          {
            id: 'kbi' + n,
            class: 'kbItem' + (have ? '' : ' off') + (o.recorded.has(n) ? ' rec' : '') + (cur === n ? ' on' : ''),
            role: 'option',
            'aria-selected': String(cur === n),
            'aria-disabled': have ? null : 'true',
            draggable: have ? 'true' : 'false',
            title: have
              ? x.name +
                ' · ' +
                x.cat +
                ' (No. ' +
                n +
                ')' +
                (o.recorded.has(n) ? ', recorded (plays here without the MC-707)' : '') +
                '. Click to hear, double-click to put it on the pad, or drag it.'
              : x.name + ': not in this update file (read a newer one)',
            'data-no': n,
            onclick: () => have && (show(n, false), o.busy() || o.play(n)),
            ondblclick: () => have && o.put(n),
            ondragstart: e => {
              e.dataTransfer.setData('text/x-drum-inst', String(n));
              e.dataTransfer.effectAllowed = 'copy';
            }
          },
          el('span', { class: 'kbNo' }, String(n)),
          el('span', { class: 'kbName' }, x.name),
          el('small', {}, x.cat),
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm kbPut',
              tabindex: -1,
              title: 'Put it on the pad that is picked',
              'aria-label': 'Put ' + x.name + ' on the pad',
              disabled: !have,
              onclick: e => (e.stopPropagation(), o.put(n))
            },
            '➜'
          )
        )
      );
    }
    if (!any) box.append(el('p', { class: 'hint kbNone' }, 'No instruments match.'));
  };
  box.addEventListener('keydown', e => {
    const list = rows();
    if (!list.length) return;
    const i = list.findIndex(r => +r.dataset.no === cur);
    const go = j => (e.preventDefault(), show(+list[Math.max(0, Math.min(list.length - 1, j))].dataset.no, true));
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i < 0 ? 0 : i - 1);
    else if (e.key === 'PageDown') go(i + 12);
    else if (e.key === 'PageUp') go(i - 12);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === ' ' && cur) (e.preventDefault(), o.busy() || o.play(cur));
    else if (e.key === 'Enter' && cur) (e.preventDefault(), o.put(cur));
    else return;
    /* (handled here: the pad keys play the pads only outside the list) */
    e.stopPropagation();
  });
  const chips = el(
    'div',
    { class: 'kbCats', role: 'group', 'aria-label': 'Groups' },
    ...[['', 'All'], ...GROUPS.map(g => [g[0], g[0]])].map(([v, l]) =>
      el(
        'button',
        {
          type: 'button',
          class: 'btn sm' + (KBB.cat === v ? ' on' : ''),
          'aria-pressed': String(KBB.cat === v),
          onclick: e => {
            KBB.cat = v;
            for (const b of chips.children) {
              b.classList.toggle('on', b === e.currentTarget);
              b.setAttribute('aria-pressed', String(b === e.currentTarget));
            }
            draw();
            box.scrollTop = 0;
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
    oninput: e => ((KBB.q = e.target.value), draw(), (box.scrollTop = 0)),
    onkeydown: e => {
      if (e.key === 'ArrowDown' && rows().length) {
        e.preventDefault();
        box.focus();
        show(+rows()[0].dataset.no, true);
      }
    }
  });
  draw();
  return {
    node: el('div', { class: 'kbBrowse' }, el('div', { class: 'kbFind' }, search), chips, box),
    mark() {
      for (const r of box.querySelectorAll('.kbItem')) r.classList.toggle('rec', o.recorded.has(+r.dataset.no));
    },
    recorded(no) {
      const r = rowOf(no);
      if (r) r.classList.add('rec');
    },
    show: no => show(no, false)
  };
}
