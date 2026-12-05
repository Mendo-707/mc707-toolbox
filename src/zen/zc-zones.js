// The Partials page's zones, as Roland's editors and Kontakt draw them: for each partial, where on the
// keyboard it plays and how hard you have to play it, as bars over a keyboard and a velocity scale, with
// their fades as slopes. Drag a bar's end to move that edge (Shift-drag for the fade); a partial that is
// off is dim. The sliders below stay for exact values.
//
// Reads: the tone through ctx.get; changes through ctx.set (one undo step per drag).
import { el } from '../core/dom.js';

const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, at) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) n.setAttribute(k, v);
  return n;
};
const W = 1000,
  LANE = 18,
  GAP = 8,
  L = 34; /* room for the partial numbers */
const NOTE = n => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][n % 12] + (Math.floor(n / 12) - 1);

/** The zones box for the Partials page. */
export function zonesBox(ctx) {
  const K = (i, id) => 'PMT.PMT' + i + '_' + id;
  const H = 4 * (LANE * 2 + GAP) + 26;
  const svg = sv('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'zcZones',
    role: 'img',
    'aria-label': 'Key and velocity zones'
  });
  /* each of the 128 notes (or velocities) is a slot; n is a slot's left edge */
  const X = (n, max) => L + (n / (max + 1)) * (W - L);
  const draw = () => {
    svg.textContent = '';
    /* the octaves under the key lanes */
    for (let c = 0; c <= 120; c += 12) {
      svg.append(sv('line', { x1: X(c, 127), x2: X(c, 127), y1: 0, y2: H - 18, class: 'zg' }));
      const t = sv('text', { x: X(c, 127) + 3, y: H - 5, class: 'zt' });
      t.textContent = 'C' + (c / 12 - 1);
      svg.append(t);
    }
    for (let i = 1; i <= 4; i++) {
      const on = ctx.get(K(i, 'PTL_SW')) === 1,
        y = (i - 1) * (LANE * 2 + GAP);
      const lane = (id, max, y0, kind) => {
        const lo = ctx.get(K(i, id + 'RANGE_LO')),
          up = ctx.get(K(i, id + 'RANGE_UP')),
          flo = ctx.get(K(i, id + 'FADE_LO')) || 0,
          fup = ctx.get(K(i, id + 'FADE_UP')) || 0;
        const x0 = X(Math.max(0, lo - flo), max),
          x1 = X(lo, max),
          x2 = X(up + 1, max),
          x3 = X(Math.min(max + 1, up + 1 + fup), max);
        const grab = x => Math.max(L, Math.min(W - 8, x - 4));
        svg.append(sv('rect', { x: L, y: y0, width: W - L, height: LANE - 2, class: 'zl', rx: 3 }));
        svg.append(
          sv('path', {
            d: `M${x0},${y0 + LANE - 2} L${x1},${y0} L${x2},${y0} L${x3},${y0 + LANE - 2} Z`,
            class: 'zb z' + kind + (on ? '' : ' off')
          })
        );
        const t = sv('text', { x: x1 + 4, y: y0 + LANE - 6, class: 'zn' });
        t.textContent = kind === 'k' ? NOTE(lo) + '–' + NOTE(up) : 'vel ' + lo + '–' + up;
        svg.append(t);
        /* grab handles on both ends */
        for (const [edge, x] of [
          ['LO', x1],
          ['UP', x2]
        ]) {
          const h = sv('rect', { x: grab(x), y: y0, width: 8, height: LANE - 2, class: 'zh', rx: 2 });
          const tip = sv('title', {});
          tip.textContent =
            'Partial ' +
            i +
            ' ' +
            (kind === 'k' ? 'key' : 'velocity') +
            ' range ' +
            (edge === 'LO' ? 'bottom' : 'top') +
            ': drag (Shift: the fade)';
          h.append(tip);
          h.addEventListener('pointerdown', e => drag(e, i, id, edge, max));
          svg.append(h);
        }
      };
      lane('K', 127, y, 'k');
      lane('V', 127, y + LANE, 'v');
      const t = sv('text', { x: L - 10, y: y + LANE + 4, class: 'zp' + (on ? '' : ' off'), 'text-anchor': 'end' });
      t.textContent = String(i);
      svg.append(t);
    }
  };
  const drag = (e, i, id, edge, max) => {
    e.preventDefault();
    const fade = e.shiftKey;
    const key = K(i, id + (fade ? 'FADE_' : 'RANGE_') + edge);
    const box = svg.getBoundingClientRect();
    const at = ev =>
      Math.max(0, Math.min(max, Math.floor(((((ev.clientX - box.left) / box.width) * W - L) / (W - L)) * (max + 1))));
    const lo = ctx.get(K(i, id + 'RANGE_LO')),
      up = ctx.get(K(i, id + 'RANGE_UP'));
    /* velocity ranges start at 1 (keys at 0) */
    const min = id === 'V' ? 1 : 0;
    const val = ev => {
      const n = Math.max(min, at(ev));
      if (!fade) return edge === 'LO' ? Math.min(n, up) : Math.max(n, lo);
      return edge === 'LO' ? Math.max(0, lo - n) : Math.max(0, n - up);
    };
    const mv = ev => {
      ctx.set(key, val(ev), false);
      draw();
    };
    const end = ev => {
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      ctx.set(key, val(ev), true);
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  draw();
  ctx.watch(k => /^PMT\.PMT\d_(PTL_SW|[KV](RANGE|FADE))/.test(k) && draw());
  return el(
    'div',
    { class: 'zcZonesBox' },
    el(
      'div',
      { class: 'zcZonesKey' },
      el('span', {}, el('i', { class: 'zk' }), 'Keys'),
      el('span', {}, el('i', { class: 'zv' }), 'Velocity'),
      el('small', { class: 'hint' }, 'Drag an end to move it; Shift-drag for its fade.')
    ),
    svg
  );
}
