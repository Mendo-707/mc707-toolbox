// A simple ask dialog (OK / Cancel, or a text box).
import { el } from '../core/dom.js';

/**
 * Ask a question in a small dialog. With input: true it shows a text box.
 * @param {{title: string, text?: string, ok?: string, cancel?: string, input?: boolean, def?: string, body?: Node}} o  body: more to show under the text
 * @returns {Promise<boolean|string|null>}  true/false, or the text (null when cancelled)
 */
export function askDlg(o) {
  return new Promise(res => {
    const back = el('div', {
      class: 'askBack',
      style:
        'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9600;padding:16px'
    });
    let inp = null;
    const was = document.activeElement;
    const done = v => {
      back.remove();
      removeEventListener('keydown', kd, true);
      /* focus back where it was */
      if (was && was.focus && document.contains(was)) was.focus();
      res(v);
    };
    const ok = el(
      'button',
      { class: 'btn on', onclick: () => done(o.input ? inp.value.trim() || null : true) },
      o.ok || 'OK'
    );
    const no = el('button', { class: 'btn', onclick: () => done(o.input ? null : false) }, o.cancel || 'Cancel');
    const box = el(
      'div',
      {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': o.title,
        class: 'askBox',
        style:
          'background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:var(--shadow);padding:16px;width:min(420px,100%);display:flex;flex-direction:column;gap:10px'
      },
      el('b', { style: 'font-size:16px' }, o.title),
      o.text
        ? el(
            'div',
            { class: 'hint', style: 'line-height:1.4;white-space:pre-wrap;max-height:55vh;overflow:auto' },
            o.text
          )
        : null
    );
    if (o.body) box.append(o.body);
    if (o.input) {
      inp = el('input', { type: 'text', value: o.def || '', maxlength: 80, style: 'width:100%' });
      box.append(inp);
    }
    box.append(el('div', { style: 'display:flex;gap:8px;justify-content:flex-end' }, no, ok));
    back.append(box);
    document.body.append(back);
    /* while it is open, keys are the dialog's (Space must not start the song behind it); Enter presses
       the button that has the focus, or OK */
    const kd = e => {
      e.stopPropagation();
      if (e.key === 'Escape') done(o.input ? null : false);
      else if (e.key === 'Enter') {
        e.preventDefault();
        (e.target.tagName === 'BUTTON' && box.contains(e.target) ? e.target : ok).click();
      }
    };
    addEventListener('keydown', kd, true);
    setTimeout(() => {
      (inp || ok).focus();
      if (inp) inp.select();
    }, 30);
  });
}
