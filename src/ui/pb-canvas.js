// Pattern Builder's drawing helpers, shared by the drum grid (pb-grid.js) and the piano roll (pb-roll.js):
// sizing a canvas to its box (sharp on any screen), the step grid's bar, beat and 16th lines, rounded
// cells, the theme's colours, and painting velocities by dragging across a lane.
//
// Owns nothing.

/** A theme colour (a CSS variable), or d. */
export const css = (cv, v, d) => getComputedStyle(cv).getPropertyValue(v).trim() || d;
/** Size a canvas to its box's width and h pixels high; returns [context, width]. */
export function fit(cv, h) {
  const w = Math.max(200, cv.parentElement ? cv.parentElement.clientWidth : 600),
    dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  cv.style.height = h + 'px';
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [g, w];
}
/** The step grid: bar, beat and 16th lines over w pixels from x0. */
export function grid(g, x0, y0, w, h, steps, line) {
  const cw = w / steps;
  for (let s = 0; s <= steps; s++) {
    g.fillStyle = line;
    g.globalAlpha = s % 16 === 0 ? 0.9 : s % 4 === 0 ? 0.45 : 0.16;
    g.fillRect(Math.round(x0 + s * cw), y0, 1, h);
  }
  g.globalAlpha = 1;
}
/** A filled rounded rectangle. */
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h);
  g.fill();
}
/** The font for labels drawn on a canvas. */
export const font = (cv, px, w = 600) => w + ' ' + px + 'px ' + css(cv, '--font', 'sans-serif');
/**
 * A pointerdown handler for a velocity lane (top and h in pixels, x0 where the steps start, cw a step's
 * width): dragging across calls set(step, velocity), then done() on release.
 */
export function velPaint(cv, top, h, x0, cw, set, done) {
  return e => {
    const at = ev => {
      const r = cv.getBoundingClientRect(),
        y = ev.clientY - r.top - top;
      return [Math.floor((ev.clientX - r.left - x0) / cw), Math.round(Math.max(1, Math.min(127, 127 * (1 - y / h))))];
    };
    cv.setPointerCapture(e.pointerId);
    set(...at(e));
    const move = ev => set(...at(ev));
    const up = () => {
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      done();
    };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
  };
}
