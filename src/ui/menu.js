// The right-click menu itself: showMenu() and closeMenu(). Menus pass a list of items.
//
// Owns: CM (the open menu).
import { el } from '../core/dom.js';

export let CM = null;
/** Close the open right-click menu, if any. */
export function closeMenu() {
  if (CM) {
    CM.remove();
    CM = null;
  }
}
/**
 * Open a right-click menu at screen position x, y.
 * @param {number} x
 * @param {number} y
 * @param {Array<import('../core/types.js').MenuItem|string|null>} items  '-' = separator, null = skipped
 * @param {Document} [doc]  the document it opens in (a popped-out window's own; the app's by default)
 */
export function showMenu(x, y, items, doc = document) {
  closeMenu();
  const m = el('div', { class: 'cmenu', role: 'menu' });
  const build = (list, host) => {
    list.forEach(it => {
      if (!it) return;
      if (it === '-') {
        host.append(el('div', { class: 'csep' }));
        return;
      }
      if (it.sub) {
        /* (the window the menu is in: a popped-out mixer's is shorter than the app's) */
        const fit = () =>
          requestAnimationFrame(() => {
            const H = (sm.ownerDocument.defaultView || window).innerHeight;
            sm.style.top = '-5px';
            sm.style.maxHeight = sm.style.overflowY = '';
            const h = H - 12;
            if (sm.getBoundingClientRect().height > h) ((sm.style.maxHeight = h + 'px'), (sm.style.overflowY = 'auto'));
            const r = sm.getBoundingClientRect();
            let dy = 0;
            if (r.bottom > H - 6) dy = r.bottom - (H - 6);
            if (r.top - dy < 6) dy = r.top - 6;
            sm.style.top = -5 - dy + 'px';
          });
        const row = el(
          'div',
          {
            class: 'cmi sub',
            onclick: e => {
              e.stopPropagation();
              row.classList.toggle('open');
              fit();
            },
            onmouseenter: () => fit()
          },
          el('span', {}, it.label),
          ...(it.hint ? [el('span', { class: 'hint', style: 'margin-left:auto' }, it.hint)] : []),
          el('span', { class: 'arr' }, '▸')
        );
        const sm = el('div', { class: 'cmenu subm' });
        build(it.sub, sm);
        row.append(sm);
        host.append(row);
        return;
      }
      host.append(
        el(
          'button',
          {
            class: 'cmi' + (it.danger ? ' danger' : ''),
            disabled: !!it.disabled,
            onclick: e => {
              e.stopPropagation();
              closeMenu();
              if (it.action) it.action();
            }
          },
          el('span', {}, (it.checked ? '✓ ' : '') + it.label),
          ...(it.hint ? [el('span', { class: 'hint' }, it.hint)] : [])
        )
      );
    });
  };
  build(items, m);
  doc.body.append(m);
  CM = m;
  const w = doc.defaultView || window,
    r = m.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(x, w.innerWidth - r.width - 6)) + 'px';
  m.style.top = Math.max(4, Math.min(y, w.innerHeight - r.height - 6)) + 'px';
  if (x + r.width * 2 > w.innerWidth) m.classList.add('flip');
  /* in another window, a click outside it (or Escape) there closes it */
  if (doc !== document) {
    const off = e => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      if (CM === m && (e.type === 'keydown' || !m.contains(e.target))) closeMenu();
      if (CM !== m) {
        doc.removeEventListener('pointerdown', off, true);
        doc.removeEventListener('keydown', off, true);
      }
    };
    doc.addEventListener('pointerdown', off, true);
    doc.addEventListener('keydown', off, true);
  }
}
