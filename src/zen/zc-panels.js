// The pages of the tone editor: Common, Oscillator, Filter, Amp, Pitch, LFO, Matrix, Partials and
// EQ. Each page shows the partial chosen in the editor (ctx.part, 0-3).
//
// Reads: the sound through the editor's ctx.
import { el } from '../core/dom.js';
import { stepSeq } from './zc-stepseq.js';
import { ctl, group, valText } from './zc-widgets.js';
import { envGraph, stepGraph } from './zc-env.js';
import { filterCurve, lfoPreview, oscPreview } from './zc-preview.js';
import { pk } from './zc-tone.js';
import { zonesBox } from './zc-zones.js';

const at = (ctx, blk, ids, o) =>
  ids.map(id => ctl(ctx, pk(blk, ['CMN', 'PMT', 'SCMN', 'SPMT', 'MFX'].includes(blk) ? null : ctx.part, id), o));
const row = (...kids) => el('div', { class: 'zcRow' }, ...kids);

export function pageCommon(ctx) {
  const c = ids => at(ctx, 'CMN', ids);
  return el(
    'div',
    {},
    group('Tone', ctl(ctx, 'CMN.NAME', { wide: true }), ...c(['CATEGORY', 'LEVEL', 'PAN', 'PRIORITY', 'ANALOG_FEEL'])),
    group('Tuning', ...c(['OCTAVE', 'PIT_CRS', 'PIT_FINE', 'STRETCH'])),
    group('Voice', ...c(['MONO_POLY', 'LEGATO_SW', 'RETRIG_INTVL', 'SOFT_LEVEL_SENS', 'PTL_LFO_LOCK'])),
    group('Portamento', ...c(['PORTA_SW', 'PORTA_TIME', 'PORTA_MODE', 'PORTA_TYPE', 'PORTA_START', 'PORTA_CRV'])),
    group(
      'Pitch bend',
      ...c(['BEND_RANGE_UP', 'BEND_RANGE_DW', 'BEND_MODE']),
      ...at(ctx, 'SCMN', ['BEND_RANGE_FINE_UP', 'BEND_RANGE_FINE_DW'])
    ),
    group(
      'Unison and drift',
      ...at(ctx, 'SCMN', ['UNISON_SW', 'UNISON_SIZE', 'UNISON_DETN', 'RND_PIT_VAL', 'RND_PIT_NUM', 'CONDITION'])
    )
  );
}

export function pageOsc(ctx) {
  const ty = ctx.get(pk('SPTL', ctx.part, 'OSC_TYPE'));
  const s = ids => at(ctx, 'SPTL', ids),
    p = ids => at(ctx, 'PTL', ids);
  const wave = group('PCM wave', ...p(['WAV_GTYPE', 'WAV_GID', 'WAV_NUM_L', 'WAV_NUM_R', 'WAV_GAIN', 'TEMPO_SYNC']));
  wave.append(
    el(
      'p',
      { class: 'hint' },
      'Pick a wave from the list, or step through with ◀ ▶: each step plays a note so you hear it.'
    )
  );
  return el(
    'div',
    {},
    group('Oscillator', ...s(['OSC_TYPE']), ...p(['LEVEL']), el('div', { class: 'zcWide' }, oscPreview(ctx))),
    ty === 1 ? group('VA waveform', ...s(['VA_FORM', 'VA_INVERT_SW', 'PW', 'PWM_DEPTH'])) : null,
    ty === 3 ? group('SuperSAW', ...s(['SSAW_DETUNE'])) : null,
    ty === 2 ? group('PCM-Sync', ...s(['SYNC_WAV_NUM'])) : null,
    ty === 0 || ty === 2 ? wave : null,
    group('FXM (cross modulation of the wave)', ...p(['FXM_SW', 'FXM_COLOR', 'FXM_DEPTH'])),
    group('Pitch', ...p(['PIT_CRS', 'PIT_FINE', 'PIT_RND', 'PIT_KF']), ...s(['PITCH_DOWN_DEPTH'])),
    group('Sound', ...s(['CLICK_TYPE', 'OSC_ATT']), ...p(['STEREO_WIDTH', 'STEREO_DETN']))
  );
}

export function pageFilter(ctx) {
  const s = ids => at(ctx, 'SPTL', ids),
    p = ids => at(ctx, 'PTL', ids),
    f = ids => at(ctx, 'FENV', ids);
  const vcf = ctx.get(pk('SPTL', ctx.part, 'FILTER_TYPE')) === 1;
  return el(
    'div',
    {},
    group(
      'Filter',
      ctl(ctx, pk('SPTL', ctx.part, 'FILTER_TYPE'), { label: 'Filter model' }),
      ...(vcf ? s(['VCF_TYPE', 'FILTER_SLOPE', 'VCF_GC']) : p(['FILTER_TYPE'])),
      ...p(['CUTOFF', 'RESO', 'CUTOFF_KF']),
      ...s(['CUTOFF_KF_BP', 'HPF_CUTOFF', 'FAT']),
      el('div', { class: 'zcWide' }, filterCurve(ctx))
    ),
    group('Velocity', ...p(['CUTOFF_VCRV', 'CUTOFF_VSENS', 'RESO_VSENS'])),
    group(
      'Filter envelope',
      envGraph(ctx, pk('FENV', ctx.part, '').slice(0, -1), ['L0', 'L1', 'L2', 'L3', 'L4']),
      el(
        'div',
        { class: 'zcCols' },
        ...f(['DEPTH', 'VCRV', 'VSENS', 'T1_VSENS', 'T4_VSENS']),
        ...s(['FENV_FINE_DEPTH']),
        ...p(['FENV_TKF'])
      )
    ),
    group('Vibrato on the filter', ...p(['VIB_CUT_SENS', 'SOFT_EQ_SENS']))
  );
}

export function pageAmp(ctx) {
  const p = ids => at(ctx, 'PTL', ids),
    a = ids => at(ctx, 'AENV', ids);
  return el(
    'div',
    {},
    group(
      'Amp envelope',
      envGraph(ctx, pk('AENV', ctx.part, '').slice(0, -1), [null, 'L1', 'L2', 'L3', null]),
      el(
        'div',
        { class: 'zcCols' },
        ...a(['T1_VSENS', 'T4_VSENS']),
        ...p(['ENV_MODE', 'AENV_TKF']),
        ...at(ctx, 'SPTL', ['ADSR_ENV_SW'])
      )
    ),
    group('Level', ...p(['LEVEL', 'LEVEL_VCRV', 'LEVEL_VSENS', 'BIAS_LEVEL', 'BIAS_POS', 'BIAS_DIR', 'VIB_AMP_SENS'])),
    group('Pan', ...p(['PAN', 'PAN_KF', 'PAN_RND', 'PAN_ALT'])),
    group('Effects and output', ...p(['CHO_SEND', 'REV_SEND', 'OUT_ASGN'])),
    group('Delay (start of the partial)', ...p(['DELAY_MODE', 'DLY_TIME_SYNC', 'DLY_TIME_NOTE', 'DLY_TIME'])),
    group('Receive', ...p(['RX_BEND', 'RX_EXPR', 'RX_HOLD', 'REDAMP_SW', 'DAMP_FREE', 'DF_DCY_OFST']))
  );
}

export function pagePitch(ctx) {
  const e = ids => at(ctx, 'PENV', ids);
  return el(
    'div',
    {},
    group(
      'Pitch envelope',
      envGraph(ctx, pk('PENV', ctx.part, '').slice(0, -1), ['L0', 'L1', 'L2', 'L3', 'L4']),
      el(
        'div',
        { class: 'zcCols' },
        ...e(['DEPTH', 'VCRV', 'VSENS', 'T1_VSENS', 'T4_VSENS']),
        ...at(ctx, 'PTL', ['PENV_TKF'])
      )
    ),
    group('Vibrato on the pitch', ...at(ctx, 'PTL', ['VIB_PIT_SENS']))
  );
}

export function pageLfo(ctx) {
  const one = n => {
    const pre = 'LFO' + n + '_',
      l = ids =>
        at(
          ctx,
          'LFO',
          ids.map(i => pre + i)
        );
    const step = ctx.get(pk('LFO', ctx.part, pre + 'FORM')) === 10;
    return group(
      'LFO ' + n,
      el('div', { class: 'zcWide' }, lfoPreview(ctx, n)),
      ...l(['FORM', 'RATE_SYNC']),
      ...(ctx.get(pk('LFO', ctx.part, pre + 'RATE_SYNC')) ? l(['RATE_NOTE']) : l(['RATE'])),
      ...l([
        'PIT_DEPTH',
        'TVF_DEPTH',
        'TVA_DEPTH',
        'PAN_DEPTH',
        'OFST',
        'RATE_DETN',
        'DELAY',
        'DELAY_KF',
        'FADE_MODE',
        'FADE',
        'KEY_TRIG',
        'PHASE_POS'
      ]),
      step
        ? el(
            'div',
            { class: 'zcWide' },
            ...l(['STEP_MAX']),
            stepGraph(ctx, pk('LFO', ctx.part, pre)),
            ...l(['STEP_CURVE_1'])
          )
        : null
    );
  };
  return el(
    'div',
    {},
    el('div', { class: 'zcCols2' }, one(1), one(2)),
    group(
      'Envelopes restart the LFO',
      ...at(ctx, 'SPTL', ['PENV_LFO_TRIG_SW', 'FENV_LFO_TRIG_SW', 'AENV_LFO_TRIG_SW'])
    ),
    stepSeq(ctx)
  );
}

/* which matrix controls show all four destinations */
const ZE_OPEN = {};
export function pageMatrix(ctx) {
  ctx = { ...ctx, open: ZE_OPEN };
  /* each control as a card: its source, then a row per destination (destination and amount side by
     side), the unused ones folded under "+ Destination"; its summary in the heading */
  const rows = [1, 2, 3, 4].map(m => {
    const pre = 'MCTL' + m + '_',
      K = id => pk('PTL', ctx.part, pre + id),
      c = (id, label) => ctl(ctx, K(id), label ? { label } : {}),
      txt = id => valText(ctx.kind, K(id), ctx.get(K(id))),
      used = [1, 2, 3, 4].filter(i => ctx.get(K('DST' + i))),
      show = ctx.open && ctx.open['m' + m] ? 4 : Math.max(1, used.length ? Math.max(...used) : 1);
    const src = ctx.get(K('SRC'));
    const sum = src
      ? txt('SRC') +
        (used.length ? ' → ' + used.map(i => txt('DST' + i) + ' ' + txt('SENS' + i)).join(', ') : ' → (no destination)')
      : 'Off';
    const g = group('Control ' + m + ' · ' + sum, c('SRC', 'Source'));
    g.classList.add('zcMx');
    for (let i = 1; i <= show; i++)
      g.append(
        el(
          'div',
          { class: 'zcMxRow' },
          el('span', { class: 'zcMxN' }, String(i)),
          c('DST' + i, 'Destination ' + i),
          c('SENS' + i, 'Amount')
        )
      );
    if (show < 4)
      g.append(
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm zcMxMore',
            onclick: () => {
              ((ZE_OPEN['m' + m] = true), ctx.commit());
            }
          },
          '+ Destination'
        )
      );
    return g;
  });
  return el(
    'div',
    {},
    el(
      'p',
      { class: 'hint' },
      'Each control takes a source (a CC, velocity, an LFO or envelope…) and sends it to up to four destinations.'
    ),
    ...rows
  );
}

export function pagePartials(ctx) {
  const cols = [1, 2, 3, 4].map(i => {
    const c = id => ctl(ctx, 'PMT.PMT' + i + '_' + id);
    return group(
      'Partial ' + i,
      c('PTL_SW'),
      c('KRANGE_LO'),
      c('KRANGE_UP'),
      c('KFADE_LO'),
      c('KFADE_UP'),
      c('VRANGE_LO'),
      c('VRANGE_UP'),
      c('VFADE_LO'),
      c('VFADE_UP')
    );
  });
  const sp = ids => at(ctx, 'SPMT', ids);
  return el(
    'div',
    {},
    group('Zones', el('div', { class: 'zcFull' }, zonesBox(ctx))),
    group('Mix', ...at(ctx, 'PMT', ['VEL_CTRL', 'PMT_LEVEL_CRV'])),
    el('div', { class: 'zcCols4' }, ...cols),
    group(
      'Structure 1-2',
      ...sp([
        'STRUCT12',
        'RING12_LEVEL',
        'XMOD12_DEPTH',
        'XMOD2_12_DEPTH',
        'RING_OSC1_LEVEL',
        'RING_OSC2_LEVEL',
        'XMOD_OSC1_LEVEL',
        'XMOD_OSC2_LEVEL'
      ])
    ),
    group(
      'Structure 3-4',
      ...sp([
        'STRUCT34',
        'RING34_LEVEL',
        'XMOD34_DEPTH',
        'XMOD2_34_DEPTH',
        'RING_OSC3_LEVEL',
        'RING_OSC4_LEVEL',
        'XMOD_OSC3_LEVEL',
        'XMOD_OSC4_LEVEL'
      ])
    ),
    group('Phase', ...sp(['PTL_PHS_LOCK']))
  );
}

export function pageEq(ctx, blk = 'EQ', inst = ctx.part) {
  const e = id => ctl(ctx, pk(blk, inst, id)),
    band = (name, ...kids) => el('div', { class: 'zcEqBand' }, el('b', {}, name), ...kids);
  return group(
    'EQ',
    e('SW'),
    el('div', { class: 'zcFull' }, eqCurve(ctx, blk, inst)),
    el(
      'div',
      { class: 'zcFull zcEqBands' },
      band('Low', e('LO_FREQ'), e('LO_GAIN')),
      band('Mid', e('MID_FREQ'), e('MID_GAIN'), e('MID_Q')),
      band('High', e('HI_FREQ'), e('HI_GAIN'))
    )
  );
}
/* the EQ's curve: a low shelf, a mid peak and a high shelf, each band's point dragged sideways for its
   frequency and up and down for its gain */
function eqCurve(ctx, blk, inst) {
  const W = 760,
    H = 150,
    K = id => pk(blk, inst, id),
    NS = 'http://www.w3.org/2000/svg',
    sv = (t, a = {}) => {
      const x = document.createElementNS(NS, t);
      for (const k in a) x.setAttribute(k, a[k]);
      return x;
    };
  const fx = f => (Math.log10(f / 20) / Math.log10(16000 / 20)) * W,
    xf = x => 20 * (16000 / 20) ** Math.max(0, Math.min(1, x / W)),
    gy = g => H / 2 - (g / 24) * (H / 2 - 10),
    yg = y => Math.max(-24, Math.min(24, ((H / 2 - y) / (H / 2 - 10)) * 24));
  const dB = id => ctx.get(K(id)) / 10;
  /* the response at f: shelves as smooth steps, the peak as a bell its Q wide */
  const resp = f => {
    const lo = dB('LO_GAIN') / (1 + (f / ctx.get(K('LO_FREQ'))) ** 2),
      hi = dB('HI_GAIN') / (1 + (ctx.get(K('HI_FREQ')) / f) ** 2),
      q = ctx.get(K('MID_Q')) / 10,
      oc = Math.log2(f / ctx.get(K('MID_FREQ'))),
      mid = dB('MID_GAIN') * Math.exp(-((oc * q) ** 2) * 1.4);
    return ctx.get(K('SW')) ? lo + mid + hi : 0;
  };
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'zcEnv zcEq', role: 'img', 'aria-label': 'EQ curve' });
  const draw = () => {
    svg.textContent = '';
    for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
      svg.append(sv('line', { x1: fx(f), x2: fx(f), y1: 0, y2: H, class: 'zero' }));
      const t = sv('text', { x: fx(f) + 3, y: H - 4, class: 'lab' });
      t.textContent = f >= 1000 ? f / 1000 + 'k' : String(f);
      svg.append(t);
    }
    svg.append(sv('line', { x1: 0, x2: W, y1: gy(0), y2: gy(0), class: 'zero' }));
    let d = '';
    for (let x = 0; x <= W; x += 4) d += (x ? ' L' : 'M') + x + ',' + gy(resp(xf(x))).toFixed(1);
    svg.append(sv('path', { d: d + ` L${W},${gy(0)} L0,${gy(0)} Z`, class: 'fill' }), sv('path', { d, class: 'line' }));
    [
      ['LO_FREQ', 'LO_GAIN', 'Low'],
      ['MID_FREQ', 'MID_GAIN', 'Mid'],
      ['HI_FREQ', 'HI_GAIN', 'High']
    ].forEach(([fk, gk, n]) => {
      const h = sv('circle', { cx: fx(ctx.get(K(fk))), cy: gy(dB(gk)), r: 7, class: 'h' }),
        tip = sv('title');
      tip.textContent =
        n + ': ' + ctx.get(K(fk)) + ' Hz, ' + (dB(gk) > 0 ? '+' : '') + dB(gk).toFixed(1) + ' dB (drag)';
      h.append(tip);
      h.addEventListener('pointerdown', ev => {
        ev.preventDefault();
        const r = svg.getBoundingClientRect(),
          move = m => {
            ctx.set(K(fk), Math.round(xf(((m.clientX - r.left) / r.width) * W)), false);
            ctx.set(K(gk), Math.round(yg(((m.clientY - r.top) / r.height) * H) * 10), false);
            draw();
          },
          up = () => {
            removeEventListener('pointermove', move);
            removeEventListener('pointerup', up);
            ctx.commit();
          };
        addEventListener('pointermove', move);
        addEventListener('pointerup', up);
      });
      svg.append(h);
    });
  };
  draw();
  ctx.watch(k => k.startsWith(K('')) && draw());
  return svg;
}
