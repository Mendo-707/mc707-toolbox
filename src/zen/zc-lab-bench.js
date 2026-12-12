// The Slime Lab's variations and morph, two ways of working borrowed from other sound-design tools.
//
//   Variations  (after Synplant's seed and branches) six variations of the tone, each a small random step on
//               its "genes" (oscillator, filter, amp, motion, pitch, space, effect), as far as you choose, keeping
//               the genes you lock. Click one to hear it (the tone becomes it); Grow from it sprouts six more.
//   Morph       (after the A/B snapshots and morphing of Pigments and friends) keeps two snapshots, A and B,
//               and slides the tone between them, or flips between them to compare.
//
// Every change goes through the lab's apply (one undo step per action). Reads: ZE.snd. Owns: BENCH.
import { el, toast } from '../core/dom.js';
import { ZE } from './zc-editor.js';
import { MFX_PARAMS, paramOf } from './zc-tone.js';
import { mfxParams, shown, stored } from './zc-mfx.js';
import { miniSvg } from './zc-lab-scope.js';
import { KNOBS } from './zc-lab-knobs.js';

const BENCH = {
  str: 4,
  locks: new Set(),
  kids: [],
  parent: null,
  pick: -1,
  gen: 0,
  A: null,
  B: null,
  t: 0
};
const KIDS = 6;
const STRENGTH = [
  [2, 'Subtle'],
  [4, 'Medium'],
  [7, 'Wild']
];

/* ---- the genes: per partial [block.id, how far it may move as a share of its range] ---- */
const GENES = {
  Oscillator: [
    ['SPTL.PW', 0.25],
    ['SPTL.PWM_DEPTH', 0.2],
    ['SPTL.SSAW_DETUNE', 0.2],
    ['SPTL.FAT', 0.25],
    ['PTL.PIT_FINE', 0.08]
  ],
  Filter: [
    ['PTL.CUTOFF', 0.22],
    ['PTL.RESO', 0.2],
    ['PTL.CUTOFF_KF', 0.15],
    ['FENV.DEPTH', 0.18],
    ['FENV.T1', 0.12],
    ['FENV.T2', 0.18],
    ['FENV.L2', 0.2],
    ['FENV.L3', 0.2]
  ],
  Amp: [
    ['AENV.T1', 0.12],
    ['AENV.T2', 0.18],
    ['AENV.L2', 0.15],
    ['AENV.T3', 0.15],
    ['AENV.L3', 0.15],
    ['AENV.T4', 0.18]
  ],
  Motion: [
    ['LFO.LFO1_RATE', 0.15],
    ['LFO.LFO2_RATE', 0.15],
    ['LFO.LFO1_PIT_DEPTH', 0.04],
    ['LFO.LFO2_TVF_DEPTH', 0.2],
    ['LFO.LFO1_TVA_DEPTH', 0.12],
    ['LFO.LFO2_PAN_DEPTH', 0.2]
  ],
  Pitch: [
    ['PENV.DEPTH', 0.06],
    ['PENV.T1', 0.15],
    ['PTL.PIT_RND', 0.01],
    ['CMN.PORTA_TIME', 0.15],
    ['CMN.ANALOG_FEEL', 0.25]
  ],
  Space: [
    ['PTL.REV_SEND', 0.25],
    ['PTL.CHO_SEND', 0.25],
    ['PTL.PAN_RND', 0.2],
    ['PTL.STEREO_DETN', 0.15]
  ],
  Effect: 'mfx'
};
const GENE_NAMES = Object.keys(GENES);
const num = (v, k) => {
  const x = v[k];
  if (typeof x === 'number') return x;
  const d = paramOf('tone', k);
  return d ? d[0][5] : 0;
};
/* a normal-ish random number around 0 */
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
/*
 * Would a change to this setting be heard on this partial? Detune only on a SuperSAW, pulse width only on a
 * square wave, an LFO's rate only when that LFO goes somewhere, filter envelope times only when it has depth,
 * portamento only when the time can be heard.
 */
function heard(v, blk, i, id) {
  const P = (b, x) => num(v, b + i + '.' + x);
  if (id === 'SSAW_DETUNE') return P('SPTL', 'OSC_TYPE') === 3;
  if (id === 'PW' || id === 'PWM_DEPTH') return P('SPTL', 'OSC_TYPE') === 1 && P('SPTL', 'VA_FORM') === 1;
  if (blk === 'FENV' && id !== 'DEPTH') return P('FENV', 'DEPTH') !== 0;
  if (blk === 'PENV' && id !== 'DEPTH') return P('PENV', 'DEPTH') !== 0;
  const m = /^LFO(\d)_RATE$/.exec(id);
  if (m) return ['PIT', 'TVF', 'TVA', 'PAN'].some(x => P('LFO', 'LFO' + m[1] + '_' + x + '_DEPTH') !== 0);
  if (id === 'CUTOFF_KF' || id === 'RESO') return P('PTL', 'FILTER_TYPE') !== 0;
  return true;
}
/** A variation of the tone: {key: value} for the genes that moved (always something you can hear). */
function mutate(ctx, strength) {
  for (let t = 0; t < 6; t++) {
    const out = mutateOnce(ctx, strength);
    if (Object.keys(out).length >= 2) return out;
  }
  return mutateOnce(ctx, strength);
}
function mutateOnce(ctx, strength) {
  const v = ZE.snd.v,
    out = {},
    s = strength / 10;
  for (const g of GENE_NAMES) {
    if (BENCH.locks.has(g)) continue;
    if (GENES[g] === 'mfx') {
      const sp = mfxParams(num(v, 'MFX.mfxType'));
      sp.forEach((p, i) => {
        if (p.kind !== 'R' || Math.random() > 0.5) return;
        const k = MFX_PARAMS[i],
          span = p.hi - p.lo;
        out[k] = stored(p, Math.max(p.lo, Math.min(p.hi, shown(p, num(v, k)) + gauss() * span * 0.2 * s * 2)));
      });
      continue;
    }
    for (const [key, scale] of GENES[g]) {
      const [blk, id] = key.split('.');
      const keys =
        blk === 'CMN'
          ? [key]
          : ctx
              .parts()
              .filter(i => heard(v, blk, i, id))
              .map(i => blk + i + '.' + id);
      for (const k of keys) {
        const d = paramOf('tone', k);
        if (!d) continue;
        const cur = num(v, k);
        /* settings that are off move less often, so a variation stays recognisable */
        if (Math.random() > (cur === 0 ? 0.25 : 0.55)) continue;
        const span = d[0][4] - d[0][3];
        out[k] = Math.round(Math.max(d[0][3], Math.min(d[0][4], cur + gauss() * span * scale * s * 2)));
      }
    }
  }
  return Object.fromEntries(Object.entries(out).filter(([k, x]) => x !== num(v, k)));
}
/* what a variation does, in the knobs' words: 'brighter · more room' (the settings in its tooltip) */
const WORD = [
  [/\.(CUTOFF)$/, 'brighter', 'darker'],
  [/\.RESO$/, 'more resonant', 'less resonant'],
  [/^FENV\d\.DEPTH$/, 'more filter sweep', 'less filter sweep'],
  [/^FENV/, 'filter sweep changed', 'filter sweep changed'],
  [/^AENV\d\.T1$/, 'slower attack', 'faster attack'],
  [/^AENV\d\.(T2|T3)$/, 'longer decay', 'shorter decay'],
  [/^AENV\d\.(L2|L3)$/, 'more sustain', 'less sustain'],
  [/^AENV\d\.T4$/, 'longer release', 'shorter release'],
  [/(FAT|SSAW_DETUNE|STEREO_DETN)$/, 'fatter', 'thinner'],
  [/\.(PW|PWM_DEPTH)$/, 'hollower', 'fuller'],
  [/PIT_FINE$/, 'detuned', 'detuned'],
  [/_RATE$/, 'faster motion', 'slower motion'],
  [/_DEPTH$/, 'more motion', 'less motion'],
  [/PENV/, 'pitch bend changed', 'pitch bend changed'],
  [/PORTA_TIME/, 'longer glide', 'shorter glide'],
  [/ANALOG_FEEL|PIT_RND/, 'looser', 'tighter'],
  [/REV_SEND/, 'more room', 'drier'],
  [/CHO_SEND/, 'more echo', 'less echo'],
  [/PAN_RND/, 'wider', 'narrower'],
  [/^MFX/, 'effect changed', 'effect changed']
];
const word = (k, up) => {
  const w = WORD.find(([r]) => r.test(k));
  return w ? w[up ? 1 : 2] : up ? 'more' : 'less';
};
function moves(vals, from) {
  return Object.keys(vals)
    .map(k => {
      const d = paramOf('tone', k);
      const span = d ? d[0][4] - d[0][3] : 127;
      return [k, (vals[k] - num(from, k)) / span];
    })
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
}
function gist(ctx, vals, from) {
  /* one word per kind of change: 'longer decay' and 'shorter decay' don't both show */
  const words = [],
    rows = new Set();
  for (const [k, dv] of moves(vals, from)) {
    const row = WORD.findIndex(([r]) => r.test(k));
    if (rows.has(row)) continue;
    rows.add(row);
    words.push(word(k, dv > 0));
    if (words.length === 2) break;
  }
  return words.join(' · ');
}
/* the settings a variation moved, for its tooltip */
function detail(ctx, vals, from) {
  return moves(vals, from)
    .slice(0, 6)
    .map(([k, dv]) => short(ctx, k) + (dv > 0 ? ' ↑' : ' ↓'))
    .join(', ');
}
const short = (ctx, k) => {
  if (k.startsWith('MFX.')) {
    const i = MFX_PARAMS.indexOf(k),
      p = mfxParams(num(ZE.snd.v, 'MFX.mfxType'))[i];
    return p ? p.name : 'effect';
  }
  return ctx
    .keyName(k)
    .replace(/ · P\d$/, '')
    .replace(/^(TVF|TVA) /, '')
    .replace('Cutoff Frequency', 'cutoff')
    .replace('Resonance', 'reso');
};

/** Forget the variations (a new tone, a starting sound: they belong to the old one). */
export function varsForget() {
  BENCH.kids = [];
  BENCH.pick = -1;
}
/* six new variations of the tone as it is now */
function sprout(ctx) {
  BENCH.parent = { ...ZE.snd.v };
  BENCH.gen++;
  BENCH.pick = -1;
  BENCH.kids = Array.from({ length: KIDS }, () => {
    const vals = mutate(ctx, BENCH.str);
    return { vals, gist: gist(ctx, vals, BENCH.parent), detail: detail(ctx, vals, BENCH.parent) };
  });
  ctx.redraw();
}
/* hear a variation: the tone becomes it (one undo step for the whole generation); -1 is the parent */
function pickKid(ctx, i) {
  const tag = 'mutate:' + BENCH.gen;
  const back = Object.fromEntries(
    [...new Set(BENCH.kids.flatMap(k => Object.keys(k.vals)))].map(k => [k, num(BENCH.parent, k)])
  );
  const vals = i < 0 ? back : { ...back, ...BENCH.kids[i].vals };
  ctx.apply(tag, vals, i < 0 ? 'Variations: back to where they grew from' : 'Variation ' + (i + 1));
  BENCH.pick = i;
  BENCH.mix = 1;
  ctx.redraw();
  ctx.hear();
}
/* the picked variation blended with where it grew from: 0 is Before, 1 the variation (same undo step as picking) */
function blendTo(ctx, t) {
  const kid = BENCH.kids[BENCH.pick];
  if (!kid) return;
  BENCH.mix = t;
  const out = {};
  for (const [k, b] of Object.entries(kid.vals)) {
    const a = num(BENCH.parent, k),
      d = paramOf('tone', k);
    /* named settings (a wave, a type) switch half way; numbers (units and ranges included) blend */
    out[k] = d && d[0][8] && d[0][8].v ? (t < 0.5 ? a : b) : Math.round(a + (b - a) * t);
  }
  ctx.apply('mutate:' + BENCH.gen, out, 'Variation ' + (BENCH.pick + 1) + ' at ' + Math.round(t * 100) + '%');
}
function blendRow(ctx) {
  const off = BENCH.pick < 0 || !BENCH.kids[BENCH.pick];
  const val = el('b', { class: 'lxMixV' }, off ? '' : Math.round((BENCH.mix ?? 1) * 100) + '%');
  return el(
    'label',
    { class: 'lxMix', title: 'Blend between where the variations grew from and the one picked' },
    el('span', {}, 'Before'),
    el('input', {
      type: 'range',
      class: 'zcRange',
      style: '--hi:' + (off ? 0 : Math.round((BENCH.mix ?? 1) * 100)) + '%',
      min: 0,
      max: 100,
      value: off ? 0 : Math.round((BENCH.mix ?? 1) * 100),
      disabled: off,
      'aria-label': 'Blend from Before to variation ' + (BENCH.pick + 1),
      oninput: e => {
        const t = +e.target.value / 100;
        e.target.style.setProperty('--hi', e.target.value + '%');
        val.textContent = Math.round(t * 100) + '%';
        ctx.dragged('mix:' + BENCH.gen, () => blendTo(ctx, t));
      },
      onchange: () => ctx.hear()
    }),
    el('span', {}, off ? 'pick a variation' : 'Variation ' + (BENCH.pick + 1)),
    val
  );
}
/** The variations: six small pictures of the tone, how far they go, the genes kept. */
export function varsBox(ctx) {
  const ps = ctx.parts();
  const at0 = BENCH.parent ? Object.fromEntries(KNOBS.map(k => [k.id, k.read(BENCH.parent, ps)])) : {};
  /* five small bars, one per knob, where the variation sits; the ones it moved are lit */
  const bars = vals =>
    el(
      'span',
      { class: 'lxBars', 'aria-hidden': 'true' },
      ...KNOBS.map(k => {
        const x = k.read(vals, ps),
          moved = Math.abs(x - (at0[k.id] ?? x)) > 0.03;
        return el('i', {
          class: moved ? 'on' : '',
          title: k.name,
          style: '--kc:' + k.c + ';--x:' + Math.round(x * 100) + '%'
        });
      })
    );
  const kid = (i, name, what, vals, detail) => {
    const b = el(
      'button',
      {
        type: 'button',
        class: 'lxKid' + (BENCH.pick === i ? ' on' : ''),
        title:
          i < 0 ? 'Back to the tone they grew from' : 'Hear this variation: ' + what + (detail ? '\n' + detail : ''),
        onclick: () => pickKid(ctx, i)
      },
      el('span', { class: 'lxPic' }),
      bars(vals),
      el('b', {}, name),
      el('small', {}, what)
    );
    b.firstChild.innerHTML = miniSvg(vals, ps);
    return b;
  };
  const strength = el(
    'div',
    { class: 'lxSeg', role: 'group', 'aria-label': 'How far the variations go' },
    ...STRENGTH.map(([n, label]) =>
      el(
        'button',
        {
          type: 'button',
          class: BENCH.str === n ? 'on' : '',
          'aria-pressed': String(BENCH.str === n),
          title: label + ' variations',
          onclick: () => ((BENCH.str = n), ctx.redraw())
        },
        label
      )
    )
  );
  const lock = g =>
    el(
      'button',
      {
        type: 'button',
        class: 'lxLock' + (BENCH.locks.has(g) ? ' on' : ''),
        'aria-pressed': String(BENCH.locks.has(g)),
        title: BENCH.locks.has(g) ? g + ' is kept: variations leave it alone' : 'Keep ' + g + ' as it is in variations',
        onclick: () => {
          if (BENCH.locks.has(g)) BENCH.locks.delete(g);
          else BENCH.locks.add(g);
          BENCH.keepOpen = true;
          ctx.redraw();
          BENCH.keepOpen = false;
        }
      },
      g
    );
  const kids = BENCH.kids.length
    ? [
        kid(-1, 'Before', 'as it was', BENCH.parent),
        ...BENCH.kids.map((k, i) =>
          kid(i, String(i + 1), k.gist || 'tiny change', { ...BENCH.parent, ...k.vals }, k.detail)
        )
      ]
    : [];
  return el(
    'div',
    { class: 'lxBox' },
    el(
      'div',
      { class: 'lxTop' },
      el(
        'button',
        {
          type: 'button',
          class: 'btn on lxGrow',
          onclick: () => sprout(ctx),
          title: 'Six new variations of the tone as it is now'
        },
        BENCH.kids.length ? (BENCH.pick >= 0 ? 'Grow from ' + (BENCH.pick + 1) : 'Grow again') : 'Grow variations'
      ),
      strength,
      keepPop(ctx, lock),
      ctx.surprise
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn lxSurprise',
              onclick: () => ctx.surprise(),
              title:
                'The five knobs to new places, all at once (one undo step).' +
                (ctx.locked().length ? ' Locked: ' + ctx.locked().join(', ') : ' Lock a knob to keep it.')
            },
            '🎲 Surprise me'
          )
        : null
    ),
    kids.length
      ? el('div', { class: 'lxKidsBox' }, el('div', { class: 'lxKids' }, ...kids), blendRow(ctx))
      : el(
          'p',
          { class: 'hint lxNone' },
          'Not sure where to go? Grow six variations of your sound, click through them by ear, and grow again from the one you like.'
        )
  );
}

/* Keep…: a small popover of the genes variations leave alone, closed by a click outside or Esc */
function keepPop(ctx, lock) {
  const n = BENCH.locks.size;
  const pop = el(
    'div',
    { class: 'lxKeepPop', role: 'group', 'aria-label': 'Genes variations keep', hidden: true },
    el('p', { class: 'hint' }, 'Variations leave these alone:'),
    el('div', { class: 'lxKeepList' }, ...GENE_NAMES.map(lock))
  );
  const shut = e => {
    if (e && (wrap.contains(e.target) || (e.key && e.key !== 'Escape'))) return;
    pop.hidden = true;
    open.setAttribute('aria-expanded', 'false');
    removeEventListener('pointerdown', shut, true);
    removeEventListener('keydown', shut, true);
  };
  const open = el(
    'button',
    {
      type: 'button',
      class: 'btn lxKeepBtn' + (n ? ' on' : ''),
      'aria-expanded': 'false',
      title: 'Choose what variations leave alone',
      onclick: () => {
        if (!pop.hidden) return shut();
        pop.hidden = false;
        open.setAttribute('aria-expanded', 'true');
        addEventListener('pointerdown', shut, true);
        addEventListener('keydown', shut, true);
      }
    },
    n ? 'Keeping ' + n + ' ▾' : 'Keep… ▾'
  );
  const wrap = el('span', { class: 'lxKeep' }, open, pop);
  if (BENCH.keepOpen) {
    pop.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    setTimeout(() => {
      addEventListener('pointerdown', shut, true);
      addEventListener('keydown', shut, true);
    });
  }
  return wrap;
}
/* Morph: snapshots A and B, and the tone between them */
export function morphBox(ctx) {
  const snap = slot => {
    BENCH[slot] = { ...ZE.snd.v };
    BENCH.t = slot === 'A' ? 0 : 1;
    toast('Snapshot ' + slot + ' kept: the tone as it is now');
    ctx.redraw();
  };
  const diff = () =>
    BENCH.A && BENCH.B ? Object.keys(BENCH.B).filter(k => k in BENCH.A && BENCH.A[k] !== BENCH.B[k]) : [];
  const ks = diff();
  /* between A and B: numbers slide, choices (a wave, a filter type, an effect type) switch halfway */
  const at = (t, tag) => {
    const A = BENCH.A,
      B = BENCH.B,
      fxSame = A['MFX.mfxType'] === B['MFX.mfxType'],
      out = {};
    for (const k of ks) {
      const d = paramOf('tone', k),
        a = A[k],
        b = B[k];
      const step =
        typeof a !== 'number' ||
        typeof b !== 'number' ||
        (d && d[0][8] && d[0][8].v) ||
        (k.startsWith('MFX.') && !fxSame);
      out[k] = step ? (t < 0.5 ? a : b) : Math.round(a + (b - a) * t);
    }
    ctx.apply(tag, out, 'Morph ' + Math.round(t * 100) + '% to B');
  };
  const slider = el('input', {
    type: 'range',
    min: 0,
    max: 100,
    value: Math.round(BENCH.t * 100),
    disabled: !ks.length,
    'aria-label': 'Morph from A to B',
    oninput: e => {
      BENCH.t = +e.target.value / 100;
      e.target.parentNode.querySelector('.zcV').textContent = Math.round(BENCH.t * 100) + '% B';
      const tag = 'morph:' + ctx.dragN();
      ctx.dragged(tag, t => at(BENCH.t, t));
    },
    onchange: () => ctx.dragDone()
  });
  const flip = t => () => {
    BENCH.t = t;
    at(t, ctx.tag());
    ctx.redraw();
  };
  return el(
    'div',
    { class: 'lbBody' },
    el(
      'div',
      { class: 'lbRow' },
      el(
        'button',
        {
          type: 'button',
          class: 'btn' + (BENCH.A ? ' on' : ''),
          onclick: () => snap('A'),
          title: 'Keep the tone as it is now as A'
        },
        BENCH.A ? 'A ✓ (keep again)' : 'Keep as A'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn' + (BENCH.B ? ' on' : ''),
          onclick: () => snap('B'),
          title: 'Keep the tone as it is now as B'
        },
        BENCH.B ? 'B ✓ (keep again)' : 'Keep as B'
      ),
      el('button', { type: 'button', class: 'btn', disabled: !ks.length, onclick: flip(0), title: 'Hear A' }, 'Hear A'),
      el('button', { type: 'button', class: 'btn', disabled: !ks.length, onclick: flip(1), title: 'Hear B' }, 'Hear B')
    ),
    el(
      'label',
      { class: 'zcC lbMorph' },
      el('span', { class: 'zcL' }, 'A ↔ B'),
      el('span', { class: 'zcV' }, Math.round(BENCH.t * 100) + '% B'),
      slider
    ),
    el(
      'p',
      { class: 'hint' },
      !BENCH.A || !BENCH.B
        ? 'Keep the tone as A, change it (the knobs, a starting sound, a variation, Fine-tune), keep it as B, then slide between them or flip to compare.'
        : ks.length
          ? ks.length + ' settings differ. Numbers slide; waves, types and switches change halfway.'
          : 'A and B are the same: change the tone and keep it again.'
    )
  );
}
