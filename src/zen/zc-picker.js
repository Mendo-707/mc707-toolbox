// The ZenCore editor's pickers for long numbered lists: a PCM wave (by bank, with its name), a PCM-Sync
// wave and a drum key's instrument (by category). The control shows the name beside the number, with ◀ ▶
// to step through (each step plays a note), and opens a searchable list grouped by bank or category.
//
// Owns nothing. Reads: the editor's ctx (get, set, audition).
import { el } from '../core/dom.js';
import { syncWaveList, waveBank, waveList } from './zc-waves.js';
import { DRUM_CATS, drumInst, drumInstCount } from './zc-drum-insts.js';
import { KIT_LOW } from './zc-tone.js';

/* the list a key picks from: {items: [{v, name, group}], label(v)}, or null when it has none */
function listFor(ctx, key) {
  /* the built-in wave banks by name */
  if (/^PTL\d\.WAV_GID$/.test(key) && ctx.kind === 'tone' && waveBank(ctx.get(key))) {
    const B = [
      [8, 'Bank A'],
      [10, 'Bank B'],
      [11, 'Bank C']
    ];
    return {
      title: 'Wave banks',
      items: B.map(([v, n]) => ({ v, name: n, group: '' })),
      label: v => (B.find(b => b[0] === v) || [0, 'Group ' + v])[1]
    };
  }
  let m = /^PTL(\d)\.WAV_NUM_[LR]$/.exec(key);
  if (m && ctx.kind === 'tone') {
    if (ctx.get('PTL' + m[1] + '.WAV_GTYPE')) return null;
    const gid = ctx.get('PTL' + m[1] + '.WAV_GID') ?? 8,
      bank = waveBank(gid),
      names = waveList(gid);
    if (!names.length) return null;
    return {
      title: 'Bank ' + bank + ' waves',
      items: [{ v: 0, name: 'Off', group: '' }].concat(
        names.map((n, i) => ({ v: i + 1, name: n, group: groupOfWave(n) }))
      ),
      label: v => (v ? bank + ' ' + v + ' · ' + (names[v - 1] || '?') : 'Off')
    };
  }
  if (/^SPTL\d\.SYNC_WAV_NUM$/.test(key)) {
    const names = syncWaveList();
    return {
      title: 'PCM-Sync waves',
      items: names.map((n, i) => ({ v: i + 1, name: n, group: groupOfWave(n) })),
      label: v => v + ' · ' + (names[v - 1] || '?')
    };
  }
  if (/^KPTL\d+\.INST_NUM$/.test(key) || /\.INST_NUM$/.test(key)) {
    const n = drumInstCount(),
      items = [];
    for (let i = 1; i <= n; i++) {
      const d = drumInst(i);
      items.push({ v: i - 1, name: d.name, group: d.cat || DRUM_CATS[0] });
    }
    return {
      title: 'Drum instruments',
      items,
      label: v => {
        const d = drumInst(v + 1);
        return d ? (v ? v + ' · ' + d.name : 'Off') : String(v);
      }
    };
  }
  return null;
}
/* a wave's family from its name, to group the long bank lists */
const FAM = [
  [/kick|kik|bd\b|bassdrum/i, 'Kicks'],
  [/snr|snare|sd\b|rim/i, 'Snares'],
  [/clap|clp/i, 'Claps'],
  [/hat|hh\b|cym|crash|ride|china|splash/i, 'Cymbals and hats'],
  [/tom|conga|bongo|perc|tamb|shaker|clave|cowbell|block|timbal|agogo|guiro|cabasa|maraca/i, 'Percussion'],
  [/bass|bs\b|\bsub/i, 'Bass'],
  [/piano|pno|ep\b|rhodes|wurly|clav|keys|organ|org\b/i, 'Keys and organ'],
  [/gtr|guitar|nylon|steel|strat/i, 'Guitar'],
  [/str|violin|cello|pizz|orch|brass|horn|trp|trb|sax|flute|fl\b|oboe|clarinet/i, 'Orchestra and brass'],
  [/vox|voice|choir|aah|ooh|vocal/i, 'Voices'],
  [/saw|sqr|square|pulse|sin|tri|noise|nz|pwm|ssaw|jp-|sh-|jx-|mg |mini|vco|osc/i, 'Synth waves'],
  [/fx|hit|sweep|zap|lazer|scratch|riser|noise/i, 'Effects']
];
const groupOfWave = n => (FAM.find(([r]) => r.test(n)) || [0, 'Other'])[1];

/* a short note, so a step through the list is heard (the key's own note on a kit) */
function hear(ctx) {
  if (!ctx.audition) return;
  const n = ctx.kind === 'kit' ? KIT_LOW + (ctx.key || 0) : 60,
    up = ctx.audition(n, true);
  setTimeout(up, 420);
}

/** A picker control for key, or null when the key has no list. */
export function picker(ctx, key, label) {
  const L = listFor(ctx, key);
  if (!L) return null;
  const v = ctx.get(key),
    idx = L.items.findIndex(x => x.v === v);
  const step = d => {
    const i = Math.max(0, Math.min(L.items.length - 1, (idx < 0 ? 0 : idx) + d));
    if (i === idx) return;
    ctx.set(key, L.items[i].v, true);
    hear(ctx);
  };
  const show = el(
    'button',
    {
      type: 'button',
      class: 'zcPick',
      title: 'Choose from the list (or ◀ ▶ to step through and hear each one)',
      onclick: e => open(e.currentTarget, ctx, key, L)
    },
    el('span', {}, L.label(v)),
    el('i', { 'aria-hidden': 'true' }, '▾')
  );
  const b = (d, t, s) =>
    el(
      'button',
      {
        type: 'button',
        class: 'zcStepB ' + (d < 0 ? 'prev' : 'next'),
        title: t,
        'aria-label': t,
        onclick: () => step(d)
      },
      s
    );
  return el(
    'div',
    { class: 'zcC wide zcPickC', 'data-k': key },
    el('span', { class: 'zcL' }, label),
    el('span', { class: 'zcStep' }, show, b(-1, 'Previous (plays it)', '◀'), b(1, 'Next (plays it)', '▶'))
  );
}

/* the searchable list, under the control */
function open(anchor, ctx, key, L) {
  document.querySelectorAll('.zcPickPop').forEach(x => x.remove());
  const host = anchor.closest('.zcBox') || document.body,
    v = ctx.get(key);
  const list = el('div', { class: 'zcPickList', role: 'listbox' });
  const q = el('input', {
    type: 'search',
    placeholder: 'Search ' + L.items.length + ' names…',
    'aria-label': 'Search'
  });
  const pop = el('div', { class: 'zcPickPop', role: 'dialog', 'aria-label': L.title }, el('b', {}, L.title), q, list);
  const draw = () => {
    const f = q.value.trim().toLowerCase();
    list.textContent = '';
    let g = null;
    for (const it of L.items) {
      if (f && !(it.name.toLowerCase().includes(f) || String(it.v) === f || it.group.toLowerCase().includes(f)))
        continue;
      if (it.group !== g && !f) list.append(el('div', { class: 'zcPickG' }, (g = it.group) || ' '));
      list.append(
        el(
          'button',
          {
            type: 'button',
            role: 'option',
            'aria-selected': String(it.v === v),
            class: it.v === v ? 'on' : '',
            onclick: () => {
              ctx.set(key, it.v, true);
              hear(ctx);
              close();
            },
            onmouseenter: e => e.currentTarget.focus({ preventScroll: true })
          },
          el('em', {}, String(it.v)),
          it.name
        )
      );
    }
  };
  const close = () => {
    pop.remove();
    document.removeEventListener('pointerdown', away, true);
    if (anchor.isConnected) anchor.focus();
  };
  const away = e => !pop.contains(e.target) && close();
  pop.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (/^Arrow(Up|Down)$/.test(e.key)) {
      e.preventDefault();
      const bs = [...list.querySelectorAll('button')],
        i = bs.indexOf(document.activeElement);
      bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    }
  });
  q.addEventListener('input', draw);
  draw();
  const a = anchor.getBoundingClientRect(),
    h = host.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(a.left - h.left, h.width - 340)) + 'px';
  host.append(pop);
  const below = h.bottom - a.bottom - 12;
  if (below < 300 && a.top - h.top > below) pop.style.bottom = h.bottom - a.top + 6 + 'px';
  else pop.style.top = a.bottom - h.top + 6 + 'px';
  setTimeout(() => document.addEventListener('pointerdown', away, true));
  q.focus();
  list.querySelector('.on')?.scrollIntoView({ block: 'center' });
}
