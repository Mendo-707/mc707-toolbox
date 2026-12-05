// Pattern Builder's controls, made to feel like a plugin's: a knob (drag up and down, Shift for fine, the
// wheel, arrow keys, double-click for its default), a row of choices, a list, a switch, and a popover.
// Each takes a control from library/pb-params.js ([key, label, kind, options or range, default, tip]), the
// value now, and on(value, done) (done is false while a knob is still being dragged).
//
// Owns nothing.
import { el } from '../core/dom.js';

const ARC = 270,
  R = 17;
/* an SVG arc from angle a to b (degrees, 0 at the top) */
function arc(a, b) {
  const p = d => {
    const t = ((d - 90) * Math.PI) / 180;
    return [22 + R * Math.cos(t), 22 + R * Math.sin(t)];
  };
  const [x1, y1] = p(a),
    [x2, y2] = p(b);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, at) => {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  return e;
};

/** A knob. fmt(v) shows its value. */
export function knob(ctl, val, on, fmt = v => String(Math.round(v))) {
  const [key, label, , rg, def, tip] = ctl,
    [lo, hi] = rg || [0, 100];
  let v = val;
  const frac = () => (v - lo) / (hi - lo || 1);
  const g = svg('svg', { viewBox: '0 0 44 44', class: 'pbKnobSvg', 'aria-hidden': 'true' });
  const track = svg('path', { d: arc(-ARC / 2, ARC / 2), class: 'pbKTrack' }),
    fill = svg('path', { class: 'pbKFill' }),
    cap = svg('circle', { cx: 22, cy: 22, r: 12, class: 'pbKCap' }),
    dot = svg('line', { class: 'pbKDot', x1: 22, y1: 22, x2: 22, y2: 13 });
  g.append(track, fill, cap, dot);
  const out = el('output', { class: 'pbKVal' });
  const draw = () => {
    const a = -ARC / 2 + frac() * ARC;
    fill.setAttribute('d', frac() > 0.003 ? arc(-ARC / 2, a) : '');
    dot.setAttribute('transform', `rotate(${a} 22 22)`);
    out.textContent = fmt(v);
    box.setAttribute('aria-valuenow', Math.round(v));
    box.setAttribute('aria-valuetext', fmt(v));
  };
  const set = (nv, done) => {
    nv = Math.max(lo, Math.min(hi, Math.round(nv)));
    if (nv === v && !done) return;
    v = nv;
    draw();
    on(v, done);
  };
  const box = el(
    'div',
    {
      class: 'pbKnob',
      role: 'slider',
      tabindex: 0,
      title: tip || '',
      'data-k': key,
      'aria-label': label,
      'aria-valuemin': lo,
      'aria-valuemax': hi,
      ondblclick: () => set(def, true),
      onkeydown: e => {
        const st = e.shiftKey ? 10 : 1;
        if (/^Arrow(Up|Right)$/.test(e.key)) set(v + st * Math.max(1, (hi - lo) / 100), true);
        else if (/^Arrow(Down|Left)$/.test(e.key)) set(v - st * Math.max(1, (hi - lo) / 100), true);
        else if (e.key === 'Home') set(lo, true);
        else if (e.key === 'End') set(hi, true);
        else return;
        e.preventDefault();
      },
      onwheel: e => {
        e.preventDefault();
        set(v - Math.sign(e.deltaY) * Math.max(1, (hi - lo) / 50), true);
      },
      onpointerdown: e => {
        if (e.button !== 0) return;
        e.preventDefault();
        box.focus();
        box.setPointerCapture(e.pointerId);
        box.classList.add('drag');
        const y0 = e.clientY,
          v0 = v;
        const move = ev => set(v0 + ((y0 - ev.clientY) / (ev.shiftKey ? 600 : 150)) * (hi - lo), false);
        const up = () => {
          box.classList.remove('drag');
          box.removeEventListener('pointermove', move);
          box.removeEventListener('pointerup', up);
          box.removeEventListener('pointercancel', up);
          on(v, true);
        };
        box.addEventListener('pointermove', move);
        box.addEventListener('pointerup', up);
        box.addEventListener('pointercancel', up);
      }
    },
    g,
    label ? el('span', { class: 'pbKLab' }, label) : '',
    out
  );
  draw();
  return box;
}

/* a row of choices that won't fit on one line goes in even columns: 2 for four long ones, 3 for five or more */
const segGrid = opts => {
  const chars = opts.reduce((a, o) => a + String(o[1]).length, 0);
  return opts.length >= 5 ? ' g3' : opts.length === 4 && chars > 26 ? ' g2' : '';
};
/** A row of choices. */
export function seg(ctl, val, on) {
  const [key, label, , opts, , tip] = ctl;
  return el(
    'div',
    { class: 'pbSeg', title: tip || '', 'data-k': key },
    el('span', { class: 'pbLab' }, label),
    el(
      'div',
      {
        role: 'radiogroup',
        'aria-label': label,
        class: 'pbSegB' + segGrid(opts)
      },
      ...opts.map(([v, l]) =>
        el(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(String(val) === String(v)),
            class: String(val) === String(v) ? 'on' : '',
            onclick: () => on(v, true)
          },
          l
        )
      )
    )
  );
}

/** A longer list of choices, as a menu that looks like a plugin's display. */
export function list(ctl, val, on) {
  const [key, label, , opts, , tip] = ctl;
  return el(
    'label',
    { class: 'pbList', title: tip || '', 'data-k': key },
    label ? el('span', { class: 'pbLab' }, label) : '',
    el(
      'select',
      { 'aria-label': label || ctl[0], onchange: e => on(e.target.value, true) },
      ...opts.map(([v, l]) => el('option', { value: v, selected: String(v) === String(val) }, l))
    )
  );
}

/** A switch. */
export function toggle(ctl, val, on) {
  const [key, label, , , , tip] = ctl;
  return el(
    'button',
    {
      type: 'button',
      class: 'pbTog' + (val ? ' on' : ''),
      role: 'switch',
      'aria-checked': String(!!val),
      title: tip || '',
      'data-k': key,
      onclick: () => on(!val, true)
    },
    el('i', { 'aria-hidden': 'true' }),
    label
  );
}

/** Any control by its kind. */
export function control(ctl, val, on) {
  return { knob, seg, list, toggle }[ctl[2]](ctl, val, on);
}

/**
 * A small menu by `anchor`: items [label, sub, action, on], or [label] alone for a group heading. Opens below
 * (or above, when there is no room), closes on a pick, Escape or a click away, and gives focus back to
 * `back` (or the anchor). Arrow keys move through it.
 */
export function popover(anchor, title, items, back, compact) {
  document.querySelectorAll('.pbPop').forEach(x => x.remove());
  const ret = back || anchor;
  const pop = el(
    'div',
    {
      class: 'pbPop' + (compact ? ' compact' + (compact === true ? '' : ' ' + compact) : ''),
      role: 'menu',
      'aria-label': title || 'Menu'
    },
    title ? el('div', { class: 'pbPopT' }, title) : '',
    ...items.map(([l, sub, act, on, cls]) =>
      !act
        ? el('div', { class: 'pbPopG' }, l)
        : el(
            'button',
            {
              type: 'button',
              role: 'menuitem',
              class: (on ? 'on ' : '') + (cls || ''),
              onclick: () => {
                done();
                act();
              }
            },
            el('b', {}, l),
            sub ? el('span', {}, sub) : ''
          )
    )
  );
  const host = anchor.closest('.pbBox') || document.body,
    a = anchor.getBoundingClientRect(),
    h = host.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(a.left - h.left, h.width - 350)) + 'px';
  host.append(pop);
  const below = h.bottom - a.bottom - 14,
    above = a.top - h.top - 14,
    up = below < Math.min(pop.offsetHeight, 320) && above > below;
  pop.style.maxHeight = Math.max(160, up ? above : below) + 'px';
  if (up) pop.style.bottom = h.bottom - a.top + 6 + 'px';
  else pop.style.top = a.bottom - h.top + 6 + 'px';
  const btns = () => [...pop.querySelectorAll('button')];
  function done() {
    pop.remove();
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', key, true);
    if (ret && ret.isConnected && ret.focus) ret.focus();
  }
  /* (a popover taken away some other way, by a redraw or another popover, lets go of the keys too) */
  const gone = () => {
    if (pop.isConnected) return false;
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', key, true);
    return true;
  };
  const away = e => !gone() && !pop.contains(e.target) && done();
  const key = e => {
    if (gone()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      done();
    } else if (/^Arrow(Up|Down)$/.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const b = btns(),
        i = b.indexOf(document.activeElement);
      b[(i + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length]?.focus();
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', away, true));
  document.addEventListener('keydown', key, true);
  btns()[0]?.focus();
  return pop;
}

/**
 * An XY pad (as Logic's Drummer has): x from Simple to Complex, y from Soft to Loud. on(x, y, done) with
 * both 0-100; arrow keys move the puck.
 */
export function xyPad(x, y, on) {
  const puck = el('i', { class: 'pbPuck' }),
    pad = el(
      'div',
      {
        class: 'pbXY',
        role: 'slider',
        tabindex: 0,
        'aria-label': 'Complexity and loudness',
        'aria-valuetext': 'Complexity ' + x + ', loudness ' + y,
        onkeydown: e => {
          const d = e.shiftKey ? 10 : 3,
            m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
          if (!m) return;
          e.preventDefault();
          set(x + m[0], y + m[1], true);
        },
        onpointerdown: e => {
          if (e.button !== 0) return;
          e.preventDefault();
          pad.focus();
          pad.setPointerCapture(e.pointerId);
          const at = ev => {
            const r = pad.getBoundingClientRect();
            set(((ev.clientX - r.left) / r.width) * 100, (1 - (ev.clientY - r.top) / r.height) * 100, false);
          };
          at(e);
          const up = () => {
            pad.removeEventListener('pointermove', at);
            pad.removeEventListener('pointerup', up);
            pad.removeEventListener('pointercancel', up);
            on(x, y, true);
          };
          pad.addEventListener('pointermove', at);
          pad.addEventListener('pointerup', up);
          pad.addEventListener('pointercancel', up);
        }
      },
      el('span', { class: 'pbXYl t' }, 'Loud'),
      el('span', { class: 'pbXYl b' }, 'Soft'),
      el('span', { class: 'pbXYl l' }, 'Simple'),
      el('span', { class: 'pbXYl r' }, 'Complex'),
      puck
    );
  const place = () => {
    puck.style.left = x + '%';
    puck.style.top = 100 - y + '%';
    pad.setAttribute('aria-valuetext', 'Complexity ' + Math.round(x) + ', loudness ' + Math.round(y));
  };
  function set(nx, ny, done) {
    nx = Math.round(Math.max(0, Math.min(100, nx)));
    ny = Math.round(Math.max(0, Math.min(100, ny)));
    if (nx === x && ny === y && !done) return;
    x = nx;
    y = ny;
    place();
    on(x, y, done);
  }
  place();
  return pad;
}
