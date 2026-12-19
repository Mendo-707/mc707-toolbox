// The genre picker: when Live Mode opens (and nothing is playing) it asks which style to jam in. The families
// down the side (each with its colour and how many styles it has, and All), the family's styles as cards
// (name, tempo, what it sounds like), a search over every style, the styles picked lately, Surprise me, and
// the current set one click away. Arrow keys move between cards; typing searches. Picking a style builds a
// fresh set.
//
// Reads: LV, STYLES.
// Owns: localStorage 'mc707-live-pick' ('0' = do not ask when Live Mode opens), 'mc707-live-recent' (the
// styles picked lately, newest first).
import { $, el, toast } from '../core/dom.js';
import { FAMLABEL, FAMS, STYLES } from '../library/styles.js';
import { LV, liveTempo, lvStyle } from './state.js';
import { lvGenreIn, lvOn } from './cues.js';
import { liveNewSet } from './scene-templates.js';
import { liveRender } from './panels.js';
import { liveSettingsOpen } from './settings-page.js';

const KEY = 'mc707-live-pick',
  RECENT = 'mc707-live-recent';
/* each family's colour and mark */
const FAM_LOOK = {
  dnb: ['#2ee6c8', '≋'],
  hh: ['#ffb02e', '◆'],
  edm: ['#ff3d8b', '◉'],
  heavy: ['#ff5f45', '▲'],
  song: ['#5aa9ff', '♪']
};
/* a line on what each family is */
const FAM_BLURB = {
  dnb: 'Breakbeats at 170 and up, rolling basslines, from liquid soul to neurofunk.',
  hh: 'Beats under 100 or trap at 140: 808s, samples, swing and rolls.',
  edm: 'Four on the floor, breaks and drops: house, techno, garage, dubstep, trance and more.',
  heavy: 'Guitar music: riffs on the MC-707’s distorted guitars and bass, a real kit, played fast and loud.',
  song: 'Songs and grooves: funk, disco, reggae, afro, synthwave, pop and ambient.',
  all: 'Every style, family by family.'
};
/** True unless the picker was turned off. */
export function livePickOnOpen() {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch (e) {
    return true;
  }
}
function recent() {
  try {
    const a = JSON.parse(localStorage.getItem(RECENT) || '[]');
    return Array.isArray(a) ? a.filter(id => STYLES.some(s => s.id === id)).slice(0, 5) : [];
  } catch (e) {
    return [];
  }
}
function remember(id) {
  try {
    localStorage.setItem(RECENT, JSON.stringify([id, ...recent().filter(x => x !== id)].slice(0, 5)));
  } catch (e) {}
}
/* a style's card */
function card(s, cur, pick) {
  const [c] = FAM_LOOK[s.fam] || FAM_LOOK.song;
  return el(
    'button',
    {
      type: 'button',
      class: 'lpStyle' + (s.id === cur.id ? ' on' : ''),
      style: '--ac:' + c,
      title: s.vibe || s.name,
      'data-id': s.id,
      onclick: () => pick(s.id)
    },
    el('b', { class: 'lpName' }, s.name),
    el(
      'span',
      { class: 'lpMeta' },
      el('i', {}, Math.round(s.bpm[2]) + ' BPM'),
      s.id === cur.id ? el('em', { class: 'lpNow' }, 'Playing now') : null
    ),
    s.vibe ? el('small', {}, s.vibe) : null
  );
}
/** Show the genre picker. */
export function liveGenrePick() {
  if ($('#lvPickOv')) return;
  const cur = lvStyle();
  const close = () => ov.remove();
  const pick = id => {
    close();
    remember(id);
    if (id !== LV.style || !LV.scenes.length) {
      /* while playing, the new genre comes in on the beat and the tempo glides to it */
      const playing = lvOn() && LV.scenes.length,
        from = liveTempo();
      liveNewSet(id);
      if (playing) {
        const bars = lvGenreIn(from);
        toast(
          lvStyle().name +
            ' comes in over ' +
            bars +
            ' bars' +
            (LV.glide ? ', the tempo gliding from ' + Math.round(from) + ' to ' + LV.bpm + ' BPM' : '')
        );
      }
    }
    liveRender();
  };
  let fam = cur.fam || FAMS[0],
    q = '';
  const grid = el('div', { class: 'lpGrid', role: 'list' }),
    head = el('div', { class: 'lpListHead' }),
    rail = el('nav', { class: 'lpRail', 'aria-label': 'Families' });
  /* the styles shown: a family, all of them, or the ones the search finds */
  const draw = () => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean),
      hit = s =>
        words.every(w =>
          (s.name + ' ' + (s.vibe || '') + ' ' + FAMLABEL[s.fam] + ' ' + Math.round(s.bpm[2])).toLowerCase().includes(w)
        );
    const list = (words.length ? STYLES.filter(hit) : STYLES.filter(s => fam === 'all' || s.fam === fam))
      .map((s, i) => [s, i])
      .sort((a, b) => FAMS.indexOf(a[0].fam) - FAMS.indexOf(b[0].fam) || a[1] - b[1])
      .map(x => x[0]);
    /* (every style: under its family's name) */
    const cards = [];
    for (const s of list) {
      if ((fam === 'all' || words.length) && (!cards.length || cards[cards.length - 1]._fam !== s.fam)) {
        const h = el(
          'h5',
          { class: 'lpGroup', style: '--ac:' + (FAM_LOOK[s.fam] || FAM_LOOK.song)[0] },
          FAMLABEL[s.fam]
        );
        cards.push(h);
      }
      const c = card(s, cur, pick);
      c._fam = s.fam;
      cards.push(c);
    }
    grid.replaceChildren(
      ...(list.length
        ? cards
        : [
            el(
              'p',
              { class: 'lpNone' },
              'No style matches “' + q.trim() + '”. ',
              el('button', { type: 'button', class: 'btn sm', onclick: () => clear() }, 'Clear the search')
            )
          ])
    );
    const [c] = FAM_LOOK[fam] || ['var(--hot)'];
    head.style.setProperty('--ac', words.length || fam === 'all' ? 'var(--hot)' : c);
    head.replaceChildren(
      el('h4', {}, words.length ? 'Search' : fam === 'all' ? 'Every Style' : FAMLABEL[fam]),
      el('span', {}, list.length + (list.length === 1 ? ' style' : ' styles')),
      ...(words.length ? [] : [el('p', {}, FAM_BLURB[fam])])
    );
    rail.querySelectorAll('.lpFam').forEach(b => {
      const on = !words.length && b.dataset.fam === fam;
      b.classList.toggle('on', on);
      b.setAttribute('aria-current', on ? 'true' : 'false');
      /* (one tab stop: Up and Down move between the families) */
      b.tabIndex = b.dataset.fam === fam ? 0 : -1;
    });
  };
  const clear = () => {
    q = search.value = '';
    draw();
    search.focus();
  };
  for (const f of [...FAMS, 'all']) {
    const n = f === 'all' ? STYLES.length : STYLES.filter(s => s.fam === f).length;
    if (!n) continue;
    const [c, mark] = FAM_LOOK[f] || ['var(--hot)', '✱'];
    rail.append(
      el(
        'button',
        {
          type: 'button',
          class: 'lpFam',
          style: '--ac:' + c,
          'data-fam': f,
          onclick: () => {
            fam = f;
            q = search.value = '';
            draw();
          }
        },
        el('span', { class: 'lpMark', 'aria-hidden': 'true' }, mark),
        el('b', {}, f === 'all' ? 'All Styles' : FAMLABEL[f]),
        el('i', {}, String(n))
      )
    );
  }
  const search = el('input', {
    type: 'search',
    class: 'lpSearch',
    placeholder: 'Search styles…',
    'aria-label': 'Search styles',
    oninput: e => {
      q = e.target.value;
      draw();
    },
    onkeydown: e => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const b = grid.querySelector('.lpStyle');
        if (b) b.focus();
      } else if (e.key === 'Enter') {
        const b = grid.querySelector('.lpStyle');
        if (b && q.trim()) pick(b.dataset.id);
      }
    }
  });
  const recents = recent().filter(id => id !== cur.id),
    others = STYLES.filter(s => s.id !== cur.id);
  /* the styles picked lately, at the foot of the families */
  if (recents.length)
    rail.append(
      el(
        'div',
        { class: 'lpRecent' },
        el('span', {}, 'Lately'),
        ...recents.map(id => {
          const s = STYLES.find(x => x.id === id);
          return el(
            'button',
            {
              type: 'button',
              class: 'lpChip',
              style: '--ac:' + (FAM_LOOK[s.fam] || FAM_LOOK.song)[0],
              onclick: () => pick(id)
            },
            s.name
          );
        })
      )
    );
  const ov = el(
    'div',
    { id: 'lvPickOv', class: 'ptOv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Pick a genre' },
    el(
      'div',
      { class: 'ptBox lpBox' },
      el('div', { class: 'lpGlow', 'aria-hidden': 'true' }),
      el(
        'div',
        { class: 'lpHead' },
        el(
          'div',
          { class: 'lpTitle' },
          el('h3', {}, 'What Are We Jamming?'),
          el('p', { class: 'hint' }, 'Pick a style for a fresh set of scenes, or keep the one you have.')
        ),
        search,
        el('button', { type: 'button', class: 'btn on lpKeep', onclick: () => pick(cur.id) }, 'Keep ' + cur.name + ' →')
      ),
      el('div', { class: 'lpMain' }, rail, el('div', { class: 'lpList' }, head, grid)),
      el(
        'div',
        { class: 'lpFoot' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn',
            title: 'Any style but this one',
            onclick: () => pick(others[Math.floor(Math.random() * others.length)].id)
          },
          '🎲 Surprise me'
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn lpTpl',
            title:
              'An MC-707 project with sounds in its clips for ' +
              cur.name +
              ', and scenes that switch to them (Live Settings › Live Template)',
            onclick: () => {
              close();
              liveSettingsOpen('tpl');
            }
          },
          '★ Create Live Template Project…'
        ),
        el(
          'label',
          { class: 'stShow' },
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
          'Ask when Live Mode opens'
        )
      )
    )
  );
  ov.addEventListener('keydown', e => {
    /* Escape: a search is cleared first, then the picker closes */
    if (e.key === 'Escape') return q ? clear() : close();
    /* Tab stays in the picker */
    if (e.key === 'Tab') {
      const f = [...ov.querySelectorAll('button, input, [tabindex="0"]')].filter(
        x => !x.disabled && x.offsetParent && x.tabIndex >= 0
      );
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) {
        e.preventDefault();
        f[e.shiftKey ? f.length - 1 : 0].focus();
      }
      return;
    }
    const fb = e.target.closest && e.target.closest('.lpFam');
    if (fb && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const fs = [...rail.querySelectorAll('.lpFam')],
        n = fs[(fs.indexOf(fb) + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : fs.length - 1)) % fs.length];
      n.focus();
      n.click();
      return;
    }
    const b = e.target.closest && e.target.closest('.lpStyle');
    if (b && /^Arrow/.test(e.key)) {
      e.preventDefault();
      /* the nearest card that way (the family headings in All styles break up the columns) */
      const r0 = b.getBoundingClientRect(),
        dx = { ArrowRight: 1, ArrowLeft: -1 }[e.key] || 0,
        dy = { ArrowDown: 1, ArrowUp: -1 }[e.key] || 0;
      let best = null,
        bs = Infinity;
      for (const c of grid.querySelectorAll('.lpStyle')) {
        if (c === b) continue;
        const r = c.getBoundingClientRect(),
          ox = r.left - r0.left,
          oy = r.top - r0.top;
        const ahead = dy ? Math.sign(oy) === dy && Math.abs(oy) > 4 : Math.abs(oy) < 4 && Math.sign(ox) === dx;
        if (!ahead) continue;
        const sc = dy ? Math.abs(oy) * 1000 + Math.abs(ox) : Math.abs(ox);
        if (sc < bs) ((bs = sc), (best = c));
      }
      if (!best && dx) {
        /* along a row's end: on to the next row, or back to the last */
        const all = [...grid.querySelectorAll('.lpStyle')];
        best = all[all.indexOf(b) + dx];
      }
      if (!best && e.key === 'ArrowUp') return search.focus();
      if (best) {
        best.focus();
        best.scrollIntoView({ block: 'nearest' });
      }
    } else if (!e.target.closest('input') && e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey) {
      /* typing anywhere searches */
      search.focus();
    }
  });
  draw();
  document.body.append(ov);
  setTimeout(() => {
    const b = ov.querySelector('.lpStyle.on') || ov.querySelector('.lpStyle');
    if (b) b.focus();
  }, 30);
}
