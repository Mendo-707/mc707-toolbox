// The ZenCore editor's header: which track and clip it edits, and the actions (read from the MC-707,
// send all, starters, the Sound browser, save and open files, copy a partial, copy the sound to another clip).
//
// Reads: ZE, S, DEV.
// Calls up the layers through hooks (core/hooks.js).
import { el, toast } from '../core/dom.js';
import { S } from '../core/state.js';
import { DEVS, DEV, devNum } from '../core/device.js';
import { hooks } from '../core/hooks.js';
import { showMenu } from '../ui/menu.js';
import { slotAddr, zxConnect } from './zc-sysex.js';
import { copySound, newSound, sendSound, soundFrom, soundJSON } from './zc-tone.js';
import { rememberClip } from './zc-library.js';
import { browserOpen } from './zc-browser.js';
import { labOpen } from './zc-lab.js';
import { synthSoundSent } from './zc-synth.js';
import { starterMenu } from './zc-starters-more.js';
import { abCopy, abEnd, abNow, abToggle, randomize } from './zc-compare.js';
import {
  PART_TABS,
  ZE,
  targetName,
  zeLoad,
  zeRead,
  zeRefreshOn,
  zeRender,
  zeSendAll,
  zeSetRefresh,
  zeUndo,
  zeUndoPos,
  zenClose,
  zenOpen
} from './zc-editor.js';

const menuAt = (e, items) => {
  const r = e.currentTarget.getBoundingClientRect();
  showMenu(r.left, r.bottom + 4, items);
};
const btn = (lab, fn, o = {}) =>
  el(
    'button',
    {
      type: 'button',
      class: 'btn sm' + (o.on ? ' on' : '') + (o.primary ? ' zcDone' : '') + (o.cls ? ' ' + o.cls : ''),
      title: o.title || '',
      'aria-label': o.label || null,
      disabled: !!o.off,
      onclick: fn
    },
    lab
  );
const PBLKS = ['PTL', 'PENV', 'FENV', 'AENV', 'LFO', 'EQ', 'SPTL'];
let CLIP = null; /* a copied partial: {key suffix: value} */

function soundName() {
  return ZE.snd.v[ZE.kind === 'kit' ? 'KCMN.NAME' : 'CMN.NAME'] || '';
}
function fileMenu() {
  return [
    {
      label: 'Save to a File…',
      action: () =>
        hooks.saveFile(
          (soundName() || 'zencore').replace(/[^\w -]+/g, '').trim() +
            (ZE.kind === 'kit' ? '.mc707kit.json' : '.mc707tone.json'),
          JSON.stringify(soundJSON(ZE.snd), null, 1)
        )
    },
    {
      label: 'Open a File…',
      action: () => {
        const i = el('input', {
          type: 'file',
          accept: '.json,application/json',
          onchange: async () => {
            try {
              const s = soundFrom(JSON.parse(await i.files[0].text()));
              if (!s) throw 0;
              if (s.kind !== ZE.kind) return toast('That file is a ' + s.kind + '; this track needs a ' + ZE.kind);
              zeLoad(s, 'Opened ' + i.files[0].name);
            } catch (e) {
              toast('That is not a ZenCore sound file from this app');
            }
          }
        });
        i.click();
      }
    }
  ];
}
function partMenu() {
  const p = ZE.part;
  const keysOf = i => Object.keys(ZE.snd.v).filter(k => PBLKS.some(b => k.startsWith(b + i + '.')));
  return [
    {
      label: 'Copy Partial ' + (p + 1),
      action: () => {
        CLIP = Object.fromEntries(keysOf(p).map(k => [k.replace(/^(\D+)\d\./, '$1.'), ZE.snd.v[k]]));
        toast('Copied partial ' + (p + 1));
      }
    },
    {
      label: 'Paste into Partial ' + (p + 1),
      disabled: !CLIP,
      action: () => {
        const s = copySound(ZE.snd);
        for (const k in CLIP) s.v[k.replace('.', p + '.')] = CLIP[k];
        zeLoad(s, 'Pasted into partial ' + (p + 1));
      }
    },
    {
      label: 'Reset Partial ' + (p + 1),
      action: () => {
        const s = copySound(ZE.snd),
          init = newSound('tone');
        for (const k of keysOf(p)) s.v[k] = init.v[k];
        zeLoad(s, 'Reset partial ' + (p + 1));
      }
    }
  ];
}
function copyMenu() {
  const out = [];
  for (const t of DEVS[DEV].tracks) {
    if ((S.tracks[t].type === 'drum') !== (ZE.kind === 'kit')) continue;
    out.push({
      label: 'Track ' + devNum(t) + ' · ' + S.tracks[t].name,
      sub: [...Array.from({ length: 16 }, (_, k) => k), 16].map(k => ({
        label: targetName(k),
        disabled: t === ZE.t && k === ZE.k,
        action: async () => {
          if (!(await zxConnect())) return toast('Connect the ' + DEVS[DEV].name + ' first');
          sendSound(ZE.snd, slotAddr(ZE.kind, t, k));
          rememberClip(copySound(ZE.snd), t, k);
          synthSoundSent(t, k, ZE.snd);
          toast('Copied to track ' + devNum(t) + ', ' + targetName(k));
        }
      }))
    });
  }
  return out;
}
/* the MC-707 menu: read, send, the screen and copying to other clips */
function deviceMenu(dn) {
  return [
    { label: 'Read from the ' + dn, action: () => zeRead() },
    { label: 'Send All to the ' + dn, action: () => zeSendAll() },
    '-',
    {
      label: 'Refresh Its Screen After Each Change',
      checked: zeRefreshOn(),
      action: () => {
        zeSetRefresh(!zeRefreshOn());
        zeRender();
      }
    },
    '-',
    { label: 'Copy to Another Clip', sub: copyMenu() }
  ];
}
/* Randomize: on this page, this partial or the whole tone, by a little or a lot */
function randMenu() {
  const sc = [
    ['page', 'This Page'],
    ...(ZE.kind === 'tone' ? [['partial', 'Partial ' + (ZE.part + 1)]] : []),
    ['tone', ZE.kind === 'kit' ? 'Whole Kit' : 'Whole Tone']
  ];
  return sc.map(([s, l]) => ({
    label: l,
    sub: [
      ['A Little', 0.1],
      ['Some', 0.25],
      ['A Lot', 0.5]
    ].map(([n, a]) => ({ label: n, action: () => randomize(s, a) }))
  }));
}
/** The partial bar's ⋯ menu: copy, paste and reset the partial. */
export const partMenuBtn = () =>
  btn('⋯', e => menuAt(e, partMenu()), { title: 'Copy, paste or reset this partial', label: 'Partial options' });
/** The header: the sound and what it edits on the left, then the tools, then Done. */
export function headerBar() {
  const dn = DEVS[DEV].name;
  const trk = el('select', { title: 'Track', 'aria-label': 'Track', onchange: e => zenOpen(+e.target.value, ZE.k) });
  DEVS[DEV].tracks.forEach(t =>
    trk.append(el('option', { value: t, selected: t === ZE.t }, 'Track ' + devNum(t) + ' · ' + S.tracks[t].name))
  );
  const clip = el('select', { title: 'Clip', 'aria-label': 'Clip', onchange: e => zenOpen(ZE.t, +e.target.value) });
  [...Array.from({ length: 16 }, (_, k) => k), 16].forEach(k =>
    clip.append(el('option', { value: k, selected: k === ZE.k }, targetName(k).replace(/^c/, 'C').replace(/^t/, 'T')))
  );
  const ab = abNow(),
    edited = zeUndoPos() > (ZE.savedAt || 0);
  const sep = () => el('i', { class: 'zcSep', 'aria-hidden': 'true' });
  return el(
    'div',
    { class: 'zcHead' },
    el(
      'div',
      { class: 'zcTitle' },
      el('b', {}, 'ZenCore ' + (ZE.kind === 'kit' ? 'Drum Kit' : 'Tone')),
      el(
        'span',
        { class: 'zcSnd', title: edited ? 'Changed since it was loaded or saved' : '' },
        soundName() || '—',
        edited ? el('em', { class: 'zcDirty', 'aria-label': 'changed' }, '•') : ''
      )
    ),
    el('div', { class: 'zcTarget' }, trk, clip),
    el(
      'div',
      { class: 'zcActs' },
      btn('↶', () => zeUndo(false), { off: !zeUndoPos(), title: 'Undo (Ctrl+Z)', label: 'Undo' }),
      btn('↷', () => zeUndo(true), { off: !ZE.redo.length, title: 'Redo (Ctrl+Shift+Z)', label: 'Redo' }),
      sep(),
      btn(ab ? 'A/B · ' + ab.side : 'A/B', () => abToggle(), {
        on: !!ab,
        title: ab
          ? 'Hearing ' + ab.side + ': press to switch to ' + (ab.side === 'A' ? 'B' : 'A')
          : 'Keep this version as A, edit on, and switch between them to compare'
      }),
      ab
        ? btn(
            '▾',
            e =>
              menuAt(e, [
                { label: 'Copy ' + ab.side + ' to ' + (ab.side === 'A' ? 'B' : 'A'), action: abCopy },
                { label: 'Stop Comparing (Keep ' + ab.side + ')', action: abEnd }
              ]),
            { title: 'A/B options', label: 'A/B options' }
          )
        : null,
      btn('🎲 Randomize ▾', e => menuAt(e, randMenu()), {
        title: 'Nudge the values by a little or a lot, as one undo step'
      }),
      sep(),
      ZE.kind === 'tone'
        ? btn('Starters ▾', e =>
            menuAt(e, [
              { label: 'Browse All Sounds…', action: browserOpen },
              '-',
              ...starterMenu().map(([g, list]) => ({
                label: g,
                sub: list.map(([n, f]) => ({ label: n, action: () => zeLoad(f(), 'Loaded ' + n) }))
              }))
            ])
          )
        : btn('Init kit', () => zeLoad(newSound('kit'), 'Reset the kit')),
      ZE.kind === 'tone'
        ? btn('Sounds', () => browserOpen(), {
            title:
              'The Sound browser: starters and the sounds you saved or grabbed from the MC-707, with search, types, tags and favourites'
          })
        : null,
      ZE.kind === 'tone'
        ? btn('🧪 Slime Lab', () => labOpen(), {
            cls: 'zcAccent',
            title: 'Simple sound design: five knobs, variations to pick by ear, and classic sounds built step by step'
          })
        : null,
      ZE.kind === 'tone'
        ? btn('Save…', () => browserOpen(true), { title: 'Save this sound to My sounds', cls: 'zcAccent' })
        : null,
      btn('File ▾', e => menuAt(e, fileMenu())),
      btn(dn + ' ▾', e => menuAt(e, deviceMenu(dn)), { title: 'Read, send all, its screen, and copy to another clip' }),
      sep(),
      btn(ZE.live ? '● Live' : '○ Live', () => ((ZE.live = !ZE.live), zeRender()), {
        on: ZE.live,
        cls: 'zcLive',
        title: 'Send each change to the ' + dn + ' as you make it'
      }),
      btn('Done', () => zenClose(), { primary: true })
    )
  );
}
