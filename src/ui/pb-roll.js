// Pattern Builder's piano roll for a tone part, edited like a DAW's: click an empty spot to add a note and
// drag for its length; drag a note to move it (kept in the key unless you hold Alt), drag its end to
// change its length; Shift-click to add to the selection, Shift-drag on empty space to select an area.
// The velocity lane underneath draws velocities. With the roll focused: arrows move the selection (a step
// of the scale, or a 16th; Shift for an octave or a beat), Delete takes it out, Ctrl+A selects all,
// Ctrl+D duplicates, L locks (locked notes stay through New Idea and every change of settings), + and -
// change velocity. Right-click a note for its menu (duplicate, lock, velocity, length, legato, octave, delete).
// The chords run along the top. small: a picture only (the band's cards).
//
// Owns nothing: each roll is given its notes and calls back with new ones.
import { el } from '../core/dom.js';
import { NOTE_NAMES } from '../core/theory.js';
import { chordName, inMode, snapKey, symShow } from '../library/pb-theory.js';
import { css, fit, font, grid, rr, velPaint } from './pb-canvas.js';
import { popover } from './pb-controls.js';
import { legato, staccato } from '../song/editor-ops.js';
/* a pitch's name (C4…); a row below MIDI note 0 has none */
const noteName = p => (p < 0 || p > 127 ? '' : NOTE_NAMES[p % 12] + (Math.floor(p / 12) - 1));

const KW = 46,
  TOP = 24,
  VH = 46;
/** opts: {color, bars, notes, ctx, onEdit(notes), small}. Returns {wrap, draw(notes, ctx), ph}. */
export function toneRoll(opts) {
  const small = !!opts.small,
    cv = el('canvas', {
      class: 'pbCv' + (small ? ' small' : ''),
      tabindex: small ? -1 : 0,
      'aria-label': small
        ? 'The part'
        : 'Piano roll: click to add a note, drag to move, drag its end for its length; arrows, Delete, L to lock'
    }),
    ph = el('i', { class: 'pbPh' }),
    info = el('span', { class: 'pbSelInfo' }),
    bar = small ? '' : el('div', { class: 'pbRollBar' }, info),
    wrap = el('div', { class: 'pbCvWrap' + (small ? ' small' : '') }, bar, el('div', { class: 'pbCvIn' }, cv, ph));
  /* a copy: edits change it in place, and only onEdit hands them back (so undo keeps the notes before) */
  let notes = (opts.notes || []).map(n => ({ ...n })),
    ctx = opts.ctx,
    v = null,
    marquee = null;
  const sel = new Set();
  const kw = small ? 0 : KW,
    top = small ? 0 : TOP,
    len = () => opts.bars * 16;
  const edit = () => opts.onEdit(notes.map(n => ({ ...n })).sort((a, b) => a.s - b.s || a.n - b.n));

  /* notes copied d steps later, cut to the pattern's end */
  const dup = (ns, d) =>
    ns
      .map(n => ({ ...n, s: n.s + d, lk: false }))
      .filter(n => n.s < len())
      .map(n => ({ ...n, l: Math.max(0.25, Math.min(n.l, len() - n.s)) }));
  function draw(ns, c) {
    if (ns) ((notes = ns.map(n => ({ ...n }))), sel.clear());
    if (c) ctx = c;
    const ps = notes.map(n => n.n),
      lo0 = ps.length ? Math.min(...ps) : 60,
      hi0 = ps.length ? Math.max(...ps) : 72,
      span = Math.max(small ? 12 : 24, hi0 - lo0 + 6),
      lo = v && v.keep ? v.lo : Math.round((lo0 + hi0) / 2 - span / 2),
      hi = v && v.keep ? v.hi : lo + span,
      rows = hi - lo + 1,
      rh = small
        ? 104 / rows
        : Math.max(8, Math.min(26, ((opts.avail && opts.avail()) || Math.max(300, window.innerHeight - 470)) / rows)),
      steps = len(),
      vh = small ? 0 : VH,
      [g, w] = fit(cv, top + rows * rh + (vh ? vh + 6 : 0)),
      cw = (w - kw) / steps,
      line = css(cv, '--line', '#3b3e48'),
      mute = css(cv, '--mute', '#888'),
      ink = css(cv, '--ink', '#eee'),
      rootRow = css(cv, '--pbRootRow', 'rgba(255,95,69,0.10)'),
      keyDark = css(cv, '--pbKeyDark', 'rgba(0,0,0,0.12)'),
      edge = css(cv, '--pbNoteEdge', '');
    v = { lo, hi, rh, cw, keep: v && v.keep, vt: top + rows * rh + 6 };
    wrap.style.setProperty('--lab', kw + 'px');
    wrap.style.setProperty('--cw', cw + 'px');
    g.clearRect(0, 0, w, cv.height);
    for (let p = lo; p <= hi; p++) {
      const y = top + (hi - p) * rh,
        k = inMode(p - ctx.root, ctx.mode);
      g.fillStyle = (p - ctx.root) % 12 === 0 ? rootRow : k ? 'rgba(127,127,127,0.10)' : keyDark;
      g.fillRect(kw, y, w - kw, rh - (small ? 0 : 1));
      if (!small && (p % 12 === 0 || (p - ctx.root) % 12 === 0)) {
        g.fillStyle = mute;
        g.font = font(cv, 10);
        g.textBaseline = 'middle';
        g.fillText(noteName(p), 4, y + rh / 2);
      }
    }
    if (!small) chords(g, w, cw, steps, ink);
    grid(g, kw, top, w - kw, rows * rh, steps, line);
    for (const n of notes) {
      if (n.n < lo || n.n > hi) continue;
      const x = kw + n.s * cw + 0.5,
        y = top + (hi - n.n) * rh + 0.5,
        nw = Math.max(2, n.l * cw - 1.5);
      g.fillStyle = opts.color;
      g.globalAlpha = sel.has(n) ? 1 : 0.45 + 0.55 * (n.v / 127);
      rr(g, x, y, nw, rh - 1.5, small ? 1 : 3);
      g.globalAlpha = 1;
      if (edge && !sel.has(n)) {
        g.strokeStyle = edge;
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, y + 0.5, nw - 1, rh - 2.5);
      }
      if (sel.has(n) || n.lk) {
        g.strokeStyle = sel.has(n) ? ink : 'rgba(255,255,255,0.75)';
        g.lineWidth = sel.has(n) ? 2 : 1.2;
        g.setLineDash(n.lk && !sel.has(n) ? [3, 2] : []);
        g.strokeRect(x, y, nw, rh - 1.5);
        g.setLineDash([]);
      }
    }
    if (vh) {
      /* the velocity lane */
      const vt = v.vt;
      g.fillStyle = 'rgba(127,127,127,0.08)';
      g.fillRect(kw, vt, w - kw, vh);
      g.fillStyle = mute;
      g.font = font(cv, 9, 700);
      g.fillText('VELOCITY', kw + 6, vt + 9);
      for (const n of notes) {
        const hgt = (n.v / 127) * (vh - 24),
          x = kw + n.s * cw + 1;
        g.fillStyle = opts.color;
        g.globalAlpha = sel.size && !sel.has(n) ? 0.35 : 0.9;
        g.fillRect(x, vt + vh - 6 - hgt, Math.max(2, Math.min(cw - 2, 5)), hgt);
        g.fillRect(x - 1, vt + vh - 6 - hgt - 1, Math.max(4, Math.min(cw - 1, 8)), 3);
      }
      g.globalAlpha = 1;
    }
    if (marquee) {
      g.strokeStyle = ink;
      g.setLineDash([4, 3]);
      g.strokeRect(marquee.x, marquee.y, marquee.w, marquee.h);
      g.setLineDash([]);
    }
    cv.dataset.sel = sel.size;
    if (info)
      info.textContent = sel.size
        ? sel.size +
          (sel.size === 1 ? ' note' : ' notes') +
          ' selected · arrows move · Delete · L locks · Ctrl+D duplicates · + and − velocity'
        : 'Click to add · drag to move · drag an end to resize · Shift-drag to select · Alt drags off the key';
  }
  function chords(g, w, cw, steps, ink) {
    for (let s = 0, i = 0; s < steps; s += ctx.per, i++) {
      const sym = ctx.prog[i % ctx.prog.length],
        x = kw + s * cw;
      g.fillStyle = i % 2 ? 'rgba(127,127,127,0.16)' : 'rgba(127,127,127,0.26)';
      rr(g, x + 1, 2, Math.min(ctx.per, steps - s) * cw - 2, TOP - 5, 4);
      g.fillStyle = ink;
      g.font = font(cv, 11, 700);
      g.textBaseline = 'middle';
      g.fillText(chordName(sym, ctx.root, ctx.mode) + '  ' + symShow(sym), x + 7, TOP / 2);
    }
  }
  const at = e => {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const noteAt = (x, y) => {
    const s = (x - kw) / v.cw,
      p = v.hi - Math.floor((y - top) / v.rh);
    return notes.find(n => n.n === p && s >= n.s && s < n.s + n.l);
  };
  if (!small) {
    cv.addEventListener('contextmenu', e => {
      const { x, y } = at(e),
        hit = noteAt(x, y);
      if (!hit) return;
      e.preventDefault();
      /* a menu for the note (and the rest of the selection, when it's in it) */
      if (!sel.has(hit)) (sel.clear(), sel.add(hit));
      draw();
      const list = [...sel],
        n1 = list.length > 1;
      const act = f => () => {
        f(list);
        draw();
        edit();
      };
      const r = cv.getBoundingClientRect(),
        a = el('span', { class: 'pbAnchor', style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px` });
      wrap.querySelector('.pbCvIn').append(a);
      const locked = list.every(n => n.lk);
      popover(
        a,
        n1 ? list.length + ' notes' : noteName(hit.n),
        [
          ['Note'],
          [
            'Duplicate',
            'Right after (Ctrl+D)',
            act(l => {
              const lo = Math.min(...l.map(n => n.s)),
                hi = Math.max(...l.map(n => n.s + n.l)),
                copy = dup(l, hi - lo);
              notes = notes.concat(copy);
              sel.clear();
              copy.forEach(n => sel.add(n));
            })
          ],
          [locked ? 'Unlock' : 'Lock', 'Kept through New Idea (L)', act(l => l.forEach(n => (n.lk = !locked))), locked],
          ['Velocity'],
          ...[
            ['Soft', 50],
            ['Medium', 84],
            ['Loud', 118]
          ].map(([l, v]) => [l, '', act(ls => ls.forEach(n => (n.v = v))), list.every(n => Math.abs(n.v - v) < 17)]),
          ['Length'],
          ...[
            ['1/16', 1],
            ['1/8', 2],
            ['1/4', 4],
            ['1/2 bar', 8],
            ['1 bar', 16]
          ].map(([l, v]) => [
            l,
            '',
            act(ls => ls.forEach(n => (n.l = Math.max(0.25, Math.min(v, len() - n.s))))),
            list.every(n => n.l === v)
          ]),
          ['Legato', 'Held to the next note', act(ls => legato({ bars: len() / 16, notes }, ls))],
          ['Staccato', 'Half as long', act(staccato)],
          ['Pitch'],
          ['Octave Up', 'Shift+↑', act(ls => ls.forEach(n => (n.n = Math.min(127, n.n + 12))))],
          ['Octave Down', 'Shift+↓', act(ls => ls.forEach(n => (n.n = Math.max(0, n.n - 12))))],
          [
            n1 ? 'Delete ' + list.length + ' Notes' : 'Delete',
            'Delete key',
            act(() => ((notes = notes.filter(n => !sel.has(n))), sel.clear())),
            false,
            'danger'
          ]
        ],
        cv,
        true
      );
      setTimeout(() => a.remove(), 50);
    });
    cv.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !v) return;
      cv.focus();
      const { x, y } = at(e);
      if (x < kw) return;
      if (y >= v.vt) return velPaint(cv, v.vt, VH, kw, v.cw, setVel, () => edit())(e);
      if (y < top) return;
      const hit = noteAt(x, y);
      v.keep = true;
      if (hit) return grab(e, hit, x);
      if (e.shiftKey) return area(e, x, y);
      /* a new note: drag for its length */
      const s = Math.floor((x - kw) / v.cw),
        p = v.hi - Math.floor((y - top) / v.rh),
        nn = { s, l: Math.max(1, Math.min(2, len() - s)), n: e.altKey ? p : snapKey(p, ctx.root, ctx.mode), v: 100 };
      notes = notes.concat(nn);
      sel.clear();
      sel.add(nn);
      draw();
      drag(e, ev => {
        nn.l = Math.max(1, Math.min(len() - s, Math.ceil((at(ev).x - kw) / v.cw) - s));
        draw();
      });
    });
    cv.addEventListener('keydown', key);
    cv.addEventListener('blur', () => v && (v.keep = false));
  }
  function setVel(step, val) {
    const hit = notes.filter(n => Math.floor(n.s) === step && (!sel.size || sel.has(n)));
    hit.forEach(n => (n.v = val));
    if (hit.length) draw();
  }
  /* select: a selection only (Shift-drag), which changes no notes and is not an edit */
  function drag(e, move, up, select) {
    cv.setPointerCapture(e.pointerId);
    const end = () => {
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', end);
      cv.removeEventListener('pointercancel', end);
      if (up) up();
      if (!select) edit();
    };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }
  /* a note grabbed: its end resizes, the rest moves (the whole selection) */
  function grab(e, hit, x) {
    if (e.shiftKey) {
      sel.has(hit) ? sel.delete(hit) : sel.add(hit);
      return draw();
    }
    if (!sel.has(hit)) (sel.clear(), sel.add(hit));
    const endX = kw + (hit.s + hit.l) * v.cw,
      resize = x > endX - Math.max(5, v.cw * 0.3),
      orig = [...sel].map(n => [n, n.s, n.n, n.l]),
      x0 = x,
      y0 = at(e).y;
    drag(e, ev => {
      const p = at(ev),
        ds = Math.round((p.x - x0) / v.cw),
        dp = Math.round((y0 - p.y) / v.rh);
      for (const [n, s, nn, l] of orig) {
        if (resize) n.l = Math.max(0.5, Math.min(len() - n.s, l + ds));
        else {
          n.s = Math.max(0, Math.min(len() - n.l, s + ds));
          n.n = Math.max(0, Math.min(127, ev.altKey ? nn + dp : snapKey(nn + dp, ctx.root, ctx.mode)));
        }
      }
      draw();
    });
  }
  function area(e, x0, y0) {
    drag(
      e,
      ev => {
        const p = at(ev);
        marquee = { x: Math.min(x0, p.x), y: Math.min(y0, p.y), w: Math.abs(p.x - x0), h: Math.abs(p.y - y0) };
        sel.clear();
        for (const n of notes) {
          const nx = kw + n.s * v.cw,
            ny = top + (v.hi - n.n) * v.rh;
          if (
            nx + n.l * v.cw > marquee.x &&
            nx < marquee.x + marquee.w &&
            ny + v.rh > marquee.y &&
            ny < marquee.y + marquee.h
          )
            sel.add(n);
        }
        draw();
      },
      () => ((marquee = null), draw()),
      true
    );
  }
  function key(e) {
    const k = e.key,
      list = [...sel];
    let did = true;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'a') notes.forEach(n => sel.add(n));
    else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'd' && list.length) {
      const a = Math.min(...list.map(n => n.s)),
        b = Math.max(...list.map(n => n.s + n.l)),
        copy = dup(list, b - a);
      sel.clear();
      notes = notes.concat(copy);
      copy.forEach(n => sel.add(n));
    } else if (!list.length) did = false;
    else if (k === 'Delete' || k === 'Backspace') ((notes = notes.filter(n => !sel.has(n))), sel.clear());
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
      const d = k === 'ArrowUp' ? 1 : -1;
      list.forEach(
        n =>
          (n.n = Math.max(
            0,
            Math.min(
              127,
              e.shiftKey
                ? n.n + 12 * d
                : snapKey(n.n + d, ctx.root, ctx.mode) === n.n
                  ? snapKey(n.n + 2 * d, ctx.root, ctx.mode)
                  : snapKey(n.n + d, ctx.root, ctx.mode)
            )
          ))
      );
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const d = (k === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 4 : 1);
      list.forEach(n => (n.s = Math.max(0, Math.min(len() - n.l, n.s + d))));
    } else if (k.toLowerCase() === 'l') {
      const on = !list.every(n => n.lk);
      list.forEach(n => (n.lk = on));
    } else if (k === '+' || k === '=' || k === '-')
      list.forEach(n => (n.v = Math.max(1, Math.min(127, n.v + (k === '-' ? -10 : 10)))));
    else if (k === 'Escape') sel.clear();
    else did = false;
    if (!did) return;
    e.preventDefault();
    e.stopPropagation();
    draw();
    /* (Escape and select-all, Ctrl or Cmd, change no notes) */
    if (k !== 'Escape' && !((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'a')) edit();
  }
  return { wrap, draw, ph, cv };
}
