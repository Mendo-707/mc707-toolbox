// Right-click menus in the arrangement: on clips, lanes, the ruler, track headers and library
// items.
//
// Reads: S, UI, ED, CLIPB, FAVS.
// Calls up the layers through hooks (core/hooks.js).
import { $, toast } from '../core/dom.js';
import { devNm, devOn } from '../core/device.js';
import { ED, S, UI, pushUndo, scheduleSave } from '../core/state.js';
import { placeSrc, renderArr, selectClip } from './arrangement.js';
import { facById } from '../library/index.js';
import { MAXBARS, cloneClip, patOf, qBar, songEnd } from '../core/song-model.js';
import { renderEditor } from './editor.js';
import { ensureAudio } from '../services/synth.js';
import { audition, startPat } from '../services/transport.js';
import { cmMarks } from '../services/clip-switch.js';
import { clipMapOpen } from '../clips/clips-screen.js';
import { dupClip } from './arrangement-input.js';
import {
  FAVS,
  auditionLib,
  itemStyles,
  keyLabel,
  previewTrackFor,
  quickAdd,
  renderLibrary,
  saveFavs
} from './library-panel.js';
import { openView } from './lib-view.js';
import { clipChangeItems } from './clip-change.js';
import { userDelete, userRename } from '../library/user-lib.js';
import { askDlg } from '../ui/dialogs.js';
import { STYLES } from '../library/styles.js';
import {
  CLIPB,
  blkLabel,
  clipBlock,
  clipHasBlocks,
  copyClipTo,
  deleteClipById,
  editBlock,
  glueClips,
  glueRun,
  loopClip,
  makeUnique,
  newPatternAt,
  pasteClip,
  playFrom,
  posBarNow,
  setClipLen,
  setClipTr,
  setClipboard,
  setCursor,
  setLoop,
  splitClip,
  updLoopUI
} from './clip-ops.js';
import { clearTrack, randomLibPattern } from './import.js';
import { addMarker, loopSection } from './markers.js';
import { openXpose } from './transpose.js';
import { openMctl } from './track-midi.js';
import { quickFade } from './shape-editor.js';
import { rangeMenuItems } from './structure.js';
import { hooks } from '../core/hooks.js';

export function clipMenuItems(c) {
  const p = patOf(c);
  const isTone = p.type === 'tone';
  const others = S.tracks.map((x, i) => i).filter(i => S.tracks[i].type === p.type && i !== c.t && devOn(i));
  const shared = S.clips.filter(x => x.pat === c.pat).length > 1;
  const cur = Math.floor(posBarNow());
  return [
    { label: 'Open in Editor', action: () => selectClip(c.id) },
    ...(clipHasBlocks(c) && UI.ctxBar != null
      ? (() => {
          const { a, b } = clipBlock(c, UI.ctxBar);
          const bar = UI.ctxBar;
          return [
            {
              label: 'Edit ' + blkLabel(a, b) + ' on its own',
              hint: 'Double-click',
              action: () => editBlock(c, bar)
            }
          ];
        })()
      : []),
    {
      label: 'Preview Pattern',
      action: () => {
        selectClip(c.id);
        startPat(p, c.t, null);
      }
    },
    { label: 'Play from Clip Start', action: () => playFrom(c.start) },
    { label: 'Loop This Clip', action: () => loopClip(c) },
    '-',
    {
      label: 'Mute Clip',
      checked: !!c.mute,
      action: () => {
        pushUndo();
        c.mute = !c.mute;
        renderArr();
        scheduleSave();
      }
    },
    devOn(c.t)
      ? {
          label: 'Insert ' + devNm() + ' clip change at bar ' + (Math.floor(c.start) + 1),
          sub: clipChangeItems(c.t, c.start)
        }
      : null,
    isTone ? { label: 'Transpose This Clip’s Range…', action: () => openXpose({ scope: 'clip' }) } : null,
    isTone
      ? {
          label: 'Transpose Clip',
          sub: [
            { label: '+12 (Octave Up)', action: () => setClipTr(c, (c.tr || 0) + 12) },
            { label: '+7', action: () => setClipTr(c, (c.tr || 0) + 7) },
            { label: '+5', action: () => setClipTr(c, (c.tr || 0) + 5) },
            { label: '+1', action: () => setClipTr(c, (c.tr || 0) + 1) },
            { label: '−1', action: () => setClipTr(c, (c.tr || 0) - 1) },
            { label: '−5', action: () => setClipTr(c, (c.tr || 0) - 5) },
            { label: '−7', action: () => setClipTr(c, (c.tr || 0) - 7) },
            { label: '−12 (Octave Down)', action: () => setClipTr(c, (c.tr || 0) - 12) },
            '-',
            { label: 'Reset To 0', action: () => setClipTr(c, 0) }
          ]
        }
      : null,
    {
      label: 'Clip Velocity',
      sub: [50, 75, 100, 125, 150].map(v => ({
        label: v + '%',
        checked: (c.vel || 100) === v,
        action: () => {
          pushUndo();
          if (v === 100) delete c.vel;
          else c.vel = v;
          renderArr();
          scheduleSave();
        }
      }))
    },
    {
      label: 'Clip Length',
      sub: [
        [0.0625, '1 step'],
        [0.25, '1 beat'],
        [0.5, '1/2 bar'],
        [1, '1 bar'],
        [2, '2 bars'],
        [4, '4 bars'],
        [8, '8 bars'],
        [16, '16 bars']
      ]
        .map(([n, l]) => ({ label: l, checked: Math.abs(c.len - n) < 1e-6, action: () => setClipLen(c, n) }))
        .concat([
          '-',
          {
            label: 'Match pattern (' + p.bars + (p.bars === 1 ? ' bar' : ' bars') + ')',
            action: () => setClipLen(c, p.bars)
          },
          { label: 'Double', action: () => setClipLen(c, c.len * 2) },
          {
            label: 'Halve',
            disabled: c.len <= 0.125,
            action: () => setClipLen(c, Math.max(0.0625, qBar(c.len / 2)))
          }
        ])
    },
    {
      label: 'Fades and Automation',
      sub: [
        {
          label: 'Edit Shape…',
          action: () => {
            selectClip(c.id);
            ED.mode = 'shape';
            renderEditor();
          }
        },
        '-',
        { label: 'Fade in: 1 Beat', action: () => quickFade(c, 'fi', 4) },
        { label: 'Fade in: 1 Bar', action: () => quickFade(c, 'fi', 16) },
        { label: 'Fade in: 2 Bars', action: () => quickFade(c, 'fi', 32) },
        { label: 'Fade Out: 1 Beat', action: () => quickFade(c, 'fo', 4) },
        { label: 'Fade Out: 1 Bar', action: () => quickFade(c, 'fo', 16) },
        { label: 'Fade Out: 2 Bars', action: () => quickFade(c, 'fo', 32) },
        '-',
        {
          label: 'Clear Fades and Shapes',
          danger: true,
          action: () => {
            pushUndo();
            delete c.fi;
            delete c.fo;
            delete c.fcv;
            delete c.ve;
            delete c.cc;
            renderArr();
            renderEditor();
            scheduleSave();
          }
        }
      ]
    },
    '-',
    {
      label: 'Split at Playhead',
      disabled: !(cur > c.start && cur < c.start + c.len),
      action: () => splitClip(c, cur)
    },
    (() => {
      const n = glueRun(c, 'next');
      return { label: 'Glue to the Next Clip', disabled: n.length < 2, action: () => glueClips(n) };
    })(),
    (() => {
      const a = glueRun(c, 'all');
      return a.length > 2
        ? { label: 'Glue all ' + a.length + ' touching clips', hint: 'G', action: () => glueClips(a) }
        : null;
    })(),
    {
      label: 'Duplicate After',
      hint: 'Ctrl+D',
      action: () => {
        selectClip(c.id);
        dupClip();
      }
    },
    others.length
      ? {
          label: 'Copy to Track',
          sub: others.map(i => ({
            label: 'Track ' + (i + 1) + ': ' + S.tracks[i].name,
            action: () => copyClipTo(c, i)
          }))
        }
      : null,
    shared ? { label: 'Make Unique', action: () => makeUnique(c) } : null,
    {
      label: 'Rename Pattern',
      action: () => {
        selectClip(c.id);
        setTimeout(() => {
          const i = $('#edName');
          if (i) {
            i.focus();
            i.select();
          }
        }, 40);
      }
    },
    '-',
    {
      label: 'Copy Clip',
      action: () => {
        setClipboard(cloneClip(c));
        toast('Clip copied. Right-click a lane to paste.');
      }
    },
    {
      label: 'Cut Clip',
      action: () => {
        setClipboard(cloneClip(c));
        deleteClipById(c.id);
      }
    },
    { label: 'Delete Clip', danger: true, hint: 'Del', action: () => deleteClipById(c.id) }
  ];
}
function libSubmenu(t, bar) {
  const type = S.tracks[t].type;
  const saved = [...FAVS]
    .map(k => k.split(':'))
    .filter(([kind, id]) => kind === 'fac' && facById(id) && facById(id).type === type)
    .slice(0, 10);
  const items = [
    {
      label: 'Random ' + (type === 'drum' ? 'drum' : 'tone') + ' pattern',
      action: () => {
        const f = randomLibPattern(type);
        if (f) placeSrc({ kind: 'fac', id: f.id }, t, bar);
      }
    }
  ];
  const st = S.tracks[t].type === 'tone' ? ['Bass', 'Chords', 'Pad', 'Lead'] : ['Full kit', 'Hats', 'Perc', 'Fill'];
  st.forEach(role =>
    items.push({
      label: 'Random ' + role.toLowerCase(),
      action: () => {
        const f = randomLibPattern(type, x => x.role === role);
        if (f) placeSrc({ kind: 'fac', id: f.id }, t, bar);
      }
    })
  );
  if (saved.length) {
    items.push('-');
    saved.forEach(([kind, id]) =>
      items.push({ label: '★ ' + facById(id).name, action: () => placeSrc({ kind: 'fac', id }, t, bar) })
    );
  }
  items.push('-', {
    label: 'Open Library…',
    action: () => {
      UI.libType = type;
      $('#main').classList.remove('nolib');
      $('#bLibT').classList.add('on');
      renderLibrary();
    }
  });
  return items;
}
export function laneMenuItems(t, bar) {
  const tr = S.tracks[t];
  return [
    { label: 'New Pattern Here', action: () => newPatternAt(t, bar) },
    { label: 'Paste Clip Here', disabled: !CLIPB, action: () => pasteClip(t, bar) },
    { label: 'Add from Library', sub: libSubmenu(t, bar) },
    devOn(t)
      ? {
          label: 'Insert ' + devNm() + ' clip change at bar ' + (Math.floor(bar) + 1),
          sub: clipChangeItems(t, bar)
        }
      : null,
    '-',
    { label: 'Play from Here', action: () => playFrom(bar) },
    { label: 'Set Playhead Here', action: () => setCursor(bar) },
    { label: 'Loop Starts Here', action: () => setLoop(bar, Math.max(bar + 1, S.loop.end)) },
    { label: 'Loop Ends After This Bar', action: () => setLoop(Math.min(S.loop.start, bar), bar + 1) },
    { label: 'Loop 4 Bars from Here', action: () => setLoop(bar, bar + 4) },
    '-',
    {
      label: tr.mute ? 'Unmute Track' : 'Mute Track',
      action: () => {
        pushUndo();
        tr.mute = !tr.mute;
        renderArr();
        scheduleSave();
      }
    },
    {
      label: tr.solo ? 'Unsolo Track' : 'Solo Track',
      action: () => {
        pushUndo();
        tr.solo = !tr.solo;
        renderArr();
        scheduleSave();
      }
    },
    {
      label: 'Clear This Track',
      danger: true,
      disabled: !S.clips.some(c => c.t === t),
      action: () => clearTrack(t)
    }
  ];
}
export function rulerMenuItems(bar) {
  const mi = S.markers
    .map((m, i) => i)
    .filter(i => S.markers[i].bar <= bar)
    .pop();
  return [
    { label: 'Add Marker Here', action: () => addMarker(bar) },
    { label: 'Transpose from Here…', action: () => openXpose({ scope: 'from', fromBar: bar }) },
    { label: 'Range Tools (Loop Range)', sub: rangeMenuItems(Math.floor(bar)) },
    mi !== undefined ? { label: 'Loop section “' + S.markers[mi].name + '”', action: () => loopSection(mi) } : null,
    '-',
    { label: 'Move Playhead Here', action: () => setCursor(bar) },
    { label: 'Play from Here', action: () => playFrom(bar) },
    '-',
    { label: 'Loop Starts Here', action: () => setLoop(bar, Math.max(bar + 1, S.loop.end)) },
    { label: 'Loop Ends After This Bar', action: () => setLoop(Math.min(S.loop.start, bar), bar + 1) },
    {
      label: 'Loop from Here',
      sub: [1, 2, 4, 8, 16, 32].map(n => ({
        label: n + (n === 1 ? ' bar' : ' bars'),
        action: () => setLoop(bar, bar + n)
      }))
    },
    { label: 'Loop the Whole Song', action: () => setLoop(0, Math.max(1, Math.ceil(songEnd()))) },
    {
      label: 'Loop Off',
      disabled: !S.loop.on,
      action: () => {
        S.loop.on = false;
        updLoopUI();
        scheduleSave();
      }
    },
    '-',
    {
      label: 'Add 8 Bars',
      action: () => {
        S.bars = Math.min(MAXBARS, S.bars + 8);
        hooks.syncControls();
        renderArr();
        scheduleSave();
      }
    }
  ];
}
export function trackMenuItems(t) {
  const tr = S.tracks[t];
  return [
    {
      label: tr.mute ? 'Unmute' : 'Mute',
      action: () => {
        pushUndo();
        tr.mute = !tr.mute;
        renderArr();
        scheduleSave();
      }
    },
    {
      label: tr.solo ? 'Unsolo' : 'Solo',
      action: () => {
        pushUndo();
        tr.solo = !tr.solo;
        renderArr();
        scheduleSave();
      }
    },
    {
      label: 'Solo Only This Track',
      action: () => {
        pushUndo();
        S.tracks.forEach((x, i) => {
          x.solo = i === t;
        });
        renderArr();
        scheduleSave();
      }
    },
    {
      label: 'Clear All Mute and Solo',
      action: () => {
        pushUndo();
        S.tracks.forEach(x => {
          x.mute = false;
          x.solo = false;
        });
        renderArr();
        scheduleSave();
      }
    },
    '-',
    {
      label: 'MIDI Channel',
      sub: Array.from({ length: 16 }, (_, i) => ({
        label: 'Channel ' + (i + 1),
        checked: tr.ch === i + 1,
        action: () => {
          pushUndo();
          tr.ch = i + 1;
          renderArr();
          scheduleSave();
        }
      }))
    },
    {
      label: 'Track Velocity',
      sub: [50, 75, 90, 100, 110, 127].map(v => ({
        label: String(v),
        checked: tr.vol === v,
        action: () => {
          pushUndo();
          tr.vol = v;
          renderArr();
          scheduleSave();
        }
      }))
    },
    tr.type === 'tone'
      ? { label: 'Transpose This Track…', action: () => openXpose({ scope: 'song', tracks: new Set([t]) }) }
      : null,
    { label: 'MIDI Controls (CC)…', action: () => openMctl(t) },
    devOn(t) ? { label: devNm() + ' clips on this track…', action: () => clipMapOpen(t) } : null,
    devOn(t)
      ? {
          label: 'Remove This Track’s Clip Changes',
          disabled: !cmMarks().some(m => m.t === t),
          action: () => {
            pushUndo();
            S.clipMarks = cmMarks().filter(m => m.t !== t);
            scheduleSave();
            renderArr();
          }
        }
      : null,
    {
      label: 'Timing Nudge (ms)',
      sub: [-20, -10, -5, 0, 5, 10, 20].map(v => ({
        label: (v > 0 ? '+' : '') + v,
        checked: (tr.nudge || 0) === v,
        action: () => {
          pushUndo();
          tr.nudge = v;
          scheduleSave();
        }
      }))
    },
    {
      label: 'Humanize Timing (ms)',
      sub: [0, 3, 6, 10, 15].map(v => ({
        label: v ? '±' + v : 'Off',
        checked: (tr.hum || 0) === v,
        action: () => {
          pushUndo();
          tr.hum = v;
          scheduleSave();
        }
      }))
    },
    {
      label: 'Send Test Note',
      action: () => {
        ensureAudio();
        audition(t, tr.type === 'drum' ? 0 : 60, 100);
      }
    },
    '-',
    {
      label: 'Select First Clip',
      disabled: !S.clips.some(c => c.t === t),
      action: () => {
        const c = S.clips.filter(x => x.t === t).sort((a, b) => a.start - b.start)[0];
        if (c) selectClip(c.id);
      }
    },
    { label: 'Clear Track', danger: true, disabled: !S.clips.some(c => c.t === t), action: () => clearTrack(t) }
  ];
}
export function libMenuItems(it) {
  const m = it.m;
  const src = { kind: it.kind, id: it.id };
  const fk = it.kind + ':' + it.id;
  const faved = FAVS.has(fk);
  const tracks = S.tracks.map((x, i) => i).filter(i => S.tracks[i].type === m.type && devOn(i));
  const styles = itemStyles(it);
  const k = keyLabel(m);
  return [
    { label: 'Open in Editor', action: () => openView(src, previewTrackFor(m, true)) },
    { label: 'Preview', action: () => auditionLib(m) },
    {
      label: 'Preview on Track…',
      sub: tracks.map(i => ({
        label: 'Track ' + (i + 1) + ': ' + S.tracks[i].name + ' (ch ' + S.tracks[i].ch + ')',
        action: () => auditionLib(m, i)
      }))
    },
    '-',
    { label: 'Add at Playhead', action: () => quickAdd(src) },
    {
      label: 'Add to Track at Playhead',
      sub: tracks.map(i => ({
        label: 'Track ' + (i + 1) + ': ' + S.tracks[i].name,
        action: () => placeSrc(src, i, Math.floor(S.cursor))
      }))
    },
    {
      label: 'Tap a Lane to Place It',
      action: () => {
        UI.arm = src;
        renderLibrary();
        renderArr();
      }
    },
    '-',
    {
      label: faved ? 'Remove from Saved' : 'Save (★)',
      action: () => {
        if (faved) FAVS.delete(fk);
        else FAVS.add(fk);
        saveFavs();
        renderLibrary();
      }
    },
    styles.length
      ? {
          label: 'Show Only This Style',
          sub: styles.map(id => ({
            label: STYLES.find(s => s.id === id).name,
            action: () => {
              UI.libStyle = id;
              renderLibrary();
            }
          }))
        }
      : null,
    {
      label: 'Show same role (' + (m.role || (m.type === 'drum' ? 'Full kit' : 'Tone')) + ')',
      disabled: !m.role && m.type !== 'drum',
      action: () => {
        UI.libRole = m.role || 'Full kit';
        renderLibrary();
      }
    },
    k
      ? {
          label: 'Show same key (' + k + ')',
          action: () => {
            UI.libKey = k;
            renderLibrary();
          }
        }
      : null,
    ...(it.kind === 'user'
      ? [
          '-',
          {
            label: 'Rename…',
            action: async () => {
              const n = await askDlg({ title: 'Rename pattern', input: true, def: m.name, ok: 'Rename' });
              if (n) userRename(it.id, n);
              renderLibrary();
            }
          },
          {
            label: 'Delete from My Patterns',
            danger: true,
            action: async () => {
              const ok = await askDlg({
                title: 'Delete "' + m.name + '" from My patterns?',
                text: 'Songs that already use it keep their own copy.',
                ok: 'Delete'
              });
              if (!ok) return;
              userDelete(it.id);
              renderLibrary();
            }
          }
        ]
      : [])
  ];
}
