// Pattern Builder's drum grid, one for each drum track: its lanes down the side, the steps across.
// Click or drag across cells to add or take out hits (Shift for soft ghost notes); right-click a hit to
// set its velocity, or give a step a roll (×2, ×3, ×4) or a flam, as the MC-707's sub steps. Click a lane's
// name for its tools: show its velocities in the strip underneath (drag to draw them), lock it (it stays
// through New Idea and every change of settings, as a locked step does in Riffer), clear, nudge left or
// right, fill it with a Euclidean rhythm, accent the downbeats, humanize, or copy bar 1 to every bar.
// opts.from and opts.span show part of a long pattern (bars from, for span bars).
//
// Owns nothing: each grid is given its notes and calls back with new ones.
import { el } from '../core/dom.js';
import { LANES } from '../core/theory.js';
import { euclid } from '../library/pb-rhythm.js';
import { css, fit, font, grid, rr, velPaint } from './pb-canvas.js';
import { popover } from './pb-controls.js';
import { ROLLS, clearStep, drawRoll, rollOf, setRoll, stepHits, stepNotes } from '../song/step-rolls.js';

/** The lanes each drum layer shows, top to bottom. */
export const LAYER_LANES = {
  kit: [0, 2, 3, 1, 6, 7, 8, 9],
  hats: [4, 5, 10],
  perc: [1, 11, 3, 6, 7, 8, 10],
  /* a full kit: every lane */
  full: [0, 2, 3, 1, 4, 5, 10, 9, 6, 7, 8, 11]
};
const LAB = 104,
  ROW = 20,
  RUL = 14,
  VH = 38,
  NICE = {
    'Closed hat': 'Closed Hat',
    'Open hat': 'Open Hat',
    'Low tom': 'Low Tom',
    'Mid tom': 'Mid Tom',
    'High tom': 'High Tom'
  };
export const laneName = n => {
  const x = (LANES[n] || ['?'])[0];
  return NICE[x] || x;
};
const sorted = ns => ns.map(n => ({ ...n })).sort((a, b) => a.s - b.s || a.n - b.n);

/* a lane's tools: new notes for the lane */
function laneOp(op, ns, lane, bars) {
  const len = bars * 16,
    mine = ns.filter(n => n.n === lane),
    rest = ns.filter(n => n.n !== lane);
  const put = xs => sorted(rest.concat(xs));
  if (op === 'clear') return rest;
  if (op === 'left' || op === 'right')
    return put(mine.map(n => ({ ...n, s: (n.s + (op === 'right' ? 1 : len - 1)) % len })));
  if (op.startsWith('euclid')) {
    const k = +op.slice(6),
      p = euclid(k, 16);
    return put(
      Array.from({ length: len }, (_, s) => p[s % 16] && { s, l: 1, n: lane, v: s % 4 === 0 ? 112 : 92 }).filter(
        Boolean
      )
    );
  }
  if (op === 'accent') return put(mine.map(n => ({ ...n, v: n.s % 4 === 0 ? 118 : n.s % 2 === 0 ? 88 : 66 })));
  if (op === 'human')
    return put(
      mine.map(n => ({ ...n, v: Math.max(20, Math.min(127, n.v + Math.round((Math.random() * 2 - 1) * 20))) }))
    );
  if (op === 'copy1') {
    const one = mine.filter(n => n.s < 16);
    return put(Array.from({ length: bars }, (_, b) => one.map(n => ({ ...n, s: n.s + b * 16 }))).flat());
  }
  return ns;
}

/* a small padlock, drawn (an emoji can't take the theme's colour) */
function lock(g, x, y, c) {
  g.strokeStyle = c;
  g.fillStyle = c;
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(x + 4, y - 1.5, 2.6, Math.PI, 0);
  g.stroke();
  g.fillRect(x, y - 1, 8, 6);
}
/**
 * opts: {lanes, color, bars, notes, onEdit(notes), vLane, onVLane(lane), locked: lanes, onLock(lane), name,
 * from, span (bars shown), row() (a lane's height, to fill the space)}. Returns {wrap, draw(notes), ph}.
 */
export function drumGrid(opts) {
  const cv = el('canvas', {
      class: 'pbCv',
      tabindex: -1,
      'aria-label': 'Drum steps: click or drag to add or take out hits; click a lane name for its tools'
    }),
    ph = el('i', { class: 'pbPh' }),
    wrap = el('div', { class: 'pbCvWrap' }, el('div', { class: 'pbCvIn' }, cv, ph));
  /* a copy: edits change it in place, and only onEdit hands them back (so undo keeps the notes before) */
  let notes = (opts.notes || []).map(n => ({ ...n }));
  const lanes = () => [...new Set(opts.lanes.concat(notes.map(n => n.n)))];
  const vl = () =>
    opts.vLane != null && lanes().includes(opts.vLane)
      ? opts.vLane
      : (lanes().find(l => notes.some(n => n.n === l)) ?? lanes()[0]);
  let geo = null;
  const draw = ns => {
    if (ns) notes = ns.map(n => ({ ...n }));
    const L = lanes(),
      R = Math.round(Math.max(16, Math.min(30, (opts.row && opts.row()) || ROW))),
      from = (opts.from || 0) * 16,
      steps = opts.span ? opts.span * 16 : opts.bars * 16,
      gh = L.length * R,
      [g, w] = fit(cv, RUL + gh + VH + 8),
      cw = (w - LAB) / steps,
      line = css(cv, '--line', '#3b3e48'),
      ink = css(cv, '--ink', '#eee'),
      mute = css(cv, '--mute', '#888'),
      V = vl();
    geo = { L, cw, gh, R, vt: RUL + gh + 6, from };
    wrap.style.setProperty('--lab', LAB + 'px');
    wrap.style.setProperty('--off', from);
    wrap.dataset.from = from;
    wrap.dataset.span = steps;
    wrap.style.setProperty('--cw', cw + 'px');
    g.clearRect(0, 0, w, cv.height);
    /* the bar ruler */
    g.font = font(cv, 10, 700);
    g.textBaseline = 'middle';
    for (let b = 0; b < steps / 16; b++) {
      g.fillStyle = mute;
      g.fillText(String(from / 16 + b + 1), LAB + b * 16 * cw + 4, RUL / 2);
    }
    L.forEach((lane, i) => {
      const y = RUL + i * R,
        lk = (opts.locked || []).includes(lane);
      g.fillStyle = lane === V ? 'rgba(127,127,127,0.18)' : i % 2 ? 'rgba(127,127,127,0.05)' : 'rgba(127,127,127,0.1)';
      g.fillRect(LAB, y, w - LAB, R);
      for (let b = (opts.from || 0) % 2; b < steps / 16; b += 2) {
        g.fillStyle = 'rgba(127,127,127,0.05)';
        g.fillRect(LAB + b * 16 * cw, y, 16 * cw, R);
      }
      g.fillStyle = notes.some(n => n.n === lane) ? ink : mute;
      g.font = font(cv, 12);
      g.textBaseline = 'middle';
      if (lk) lock(g, 10, y + R / 2, opts.color);
      g.fillText(laneName(lane), lk ? 24 : 10, y + R / 2);
      g.fillStyle = mute;
      g.globalAlpha = 0.45;
      g.fillText('⋯', LAB - 16, y + R / 2);
      g.globalAlpha = 1;
    });
    /* every other beat shaded, so long patterns still read in beats */
    for (let q = 1; q < steps / 4; q += 2) {
      g.fillStyle = 'rgba(127,127,127,0.06)';
      g.fillRect(LAB + q * 4 * cw, RUL, 4 * cw, gh);
    }
    grid(g, LAB, RUL, w - LAB, gh, steps, line);
    /* each step's hit once, a roll's or flam's notes together, with its ticks or dot */
    for (const h of stepHits({ notes })) {
      const i = L.indexOf(h.id);
      if (i < 0 || h.st < from || h.st >= from + steps) continue;
      const x = LAB + (h.st - from) * cw + 1.5,
        y = RUL + i * R + 2.5,
        wd = Math.max(2, cw - 3);
      g.globalAlpha = 0.3 + 0.7 * (h.v / 127);
      g.fillStyle = opts.color;
      rr(g, x, y, wd, R - 5, 3);
      g.globalAlpha = 1;
      drawRoll(g, h.roll, x, y, wd, R - 5, css(cv, '--bg', '#16171a'));
    }
    /* the velocity strip for one lane */
    const vt = geo.vt;
    g.fillStyle = 'rgba(127,127,127,0.08)';
    g.fillRect(LAB, vt, w - LAB, VH);
    g.fillStyle = mute;
    g.font = font(cv, 9.5, 700);
    g.fillText('VELOCITY', 10, vt + VH / 2 - 7);
    g.fillStyle = ink;
    g.font = font(cv, 11.5);
    let nm = laneName(V);
    while (nm.length > 3 && g.measureText(nm).width > LAB - 16) nm = nm.slice(0, -2) + '…';
    g.fillText(nm, 10, vt + VH / 2 + 8);
    for (const n of notes) {
      if (n.n !== V || n.s < from || n.s >= from + steps) continue;
      const h = (n.v / 127) * (VH - 4),
        x = LAB + (n.s - from) * cw + 1.5;
      g.fillStyle = opts.color;
      g.fillRect(x, vt + VH - h, Math.max(2, Math.min(cw - 3, 6)), h);
    }
  };
  /* right-click a step: its velocity, and a roll or flam (the MC-707's sub steps) */
  cv.addEventListener('contextmenu', e => {
    const c = cell(e);
    if (!c) return;
    e.preventDefault();
    const [lane, st] = c,
      here = stepNotes({ notes }, lane, st),
      now = rollOf(here);
    const ed = f => () => {
      const P = { notes },
        was = JSON.stringify(notes);
      f(P);
      /* (a flam with no room before it changes nothing: no edit to remember) */
      if (JSON.stringify(P.notes) === was) return;
      notes = P.notes;
      draw();
      opts.onEdit(sorted(notes));
    };
    const r = cv.getBoundingClientRect(),
      a = el('span', { class: 'pbAnchor', style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px` });
    wrap.querySelector('.pbCvIn').append(a);
    const vel = (l, hint, v, on) => [l, hint, ed(P => setRoll(P, lane, st, now.roll, v)), on];
    popover(
      a,
      laneName(lane) + ' · step ' + ((st % 16) + 1) + ' of bar ' + (Math.floor(st / 16) + 1),
      [
        ['Hit'],
        ...(here.length
          ? [
              vel('Soft', 'A ghost note', 44, now.v < 60),
              vel('Medium', '', 84, now.v >= 60 && now.v < 100),
              vel('Loud', 'An accent', 118, now.v >= 100),
              ['Take It Out', '', ed(P => clearStep(P, lane, st)), false, 'danger']
            ]
          : [['Add a Hit', '', ed(P => setRoll(P, lane, st, 1, 104))]]),
        ['Roll'],
        ...ROLLS.map(([k, l]) => [
          l,
          k === 'flam'
            ? st === 0
              ? 'Needs a step before it'
              : 'A grace note just before'
            : k === 1
              ? ''
              : 'MC-707 sub step 1/' + k,
          ed(P => setRoll(P, lane, st, k, here.length ? 0 : 104)),
          here.length > 0 && now.roll === k
        ])
      ],
      cv,
      true
    );
    setTimeout(() => a.remove(), 50);
  });
  /* the lane under a y, or null */
  const laneAt = y => (y < RUL || y >= RUL + geo.gh ? null : geo.L[Math.floor((y - RUL) / geo.R)]);
  function cell(ev) {
    const r = cv.getBoundingClientRect(),
      x = ev.clientX - r.left - LAB,
      lane = laneAt(ev.clientY - r.top);
    if (x < 0 || lane == null) return null;
    return [lane, geo.from + Math.floor(x / geo.cw)];
  }
  cv.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !geo) return;
    const r = cv.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    if (y >= geo.vt && x >= LAB)
      return velPaint(
        cv,
        geo.vt,
        VH,
        LAB,
        geo.cw,
        (st, v) => setVel(st + geo.from, v),
        () => opts.onEdit(sorted(notes))
      )(e);
    if (x < LAB && laneAt(y) != null) return laneMenu(laneAt(y), e);
    const first = cell(e);
    if (!first) return;
    cv.setPointerCapture(e.pointerId);
    const steps = opts.bars * 16,
      adding = !stepNotes({ notes }, first[0], first[1]).length,
      soft = e.shiftKey,
      done = new Set();
    const apply = c => {
      if (
        !c ||
        c[1] < geo.from ||
        c[1] >= Math.min(steps, geo.from + (opts.span || opts.bars) * 16) ||
        done.has(c.join())
      )
        return;
      done.add(c.join());
      /* a step's notes go together (a roll's hits, a flam's grace note) */
      const P = { notes };
      clearStep(P, c[0], c[1]);
      notes = P.notes;
      if (adding) notes.push({ s: c[1], l: 1, n: c[0], v: soft ? 44 : 104 });
      draw();
    };
    apply(first);
    const move = ev => apply(cell(ev));
    const up = () => {
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
      opts.onEdit(sorted(notes));
    };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  });
  function setVel(step, v) {
    const V = vl(),
      hit = stepNotes({ notes }, V, step);
    hit.forEach(n => (n.v = v));
    if (hit.length) draw();
  }
  function laneMenu(lane, e) {
    const r = cv.getBoundingClientRect(),
      a = el('span', { class: 'pbAnchor', style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px` });
    wrap.querySelector('.pbCvIn').append(a);
    const op = o => () => {
      notes = laneOp(o, notes, lane, opts.bars);
      draw();
      opts.onEdit(notes.map(n => ({ ...n })));
    };
    const lk = (opts.locked || []).includes(lane);
    popover(
      a,
      (opts.name ? opts.name + ' · ' : '') + laneName(lane),
      [
        ['View'],
        ['Show Velocities', 'In the strip under the grid', () => opts.onVLane(lane), vl() === lane],
        [
          lk ? 'Unlock' : 'Lock',
          lk ? 'New ideas can change it again' : 'Kept through New idea',
          () => opts.onLock(lane),
          lk
        ],
        ['Move'],
        ['Nudge Left', 'Every hit a 16th earlier', op('left')],
        ['Nudge Right', 'Every hit a 16th later', op('right')],
        ['Fill With'],
        ['Euclid 3 / 16', 'Three hits, spread evenly', op('euclid3')],
        ['Euclid 5 / 16', 'Five hits, spread evenly', op('euclid5')],
        ['Euclid 7 / 16', 'Seven hits, spread evenly', op('euclid7')],
        ['Feel'],
        ['Accent Beats', 'Loud on the beat, softer between', op('accent')],
        ['Humanize', 'Every velocity moved a little', op('human')],
        ['Bars'],
        ['Copy Bar 1', 'Bar 1 into every bar', op('copy1')],
        ['Clear', 'Take every hit out', op('clear'), false, 'danger']
      ],
      cv,
      true
    );
    setTimeout(() => a.remove(), 50);
  }
  return { wrap, draw, ph };
}
