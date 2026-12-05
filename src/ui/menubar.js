// The top menu bar (File, Edit, Song, Scene, Live, Synth, Settings, View, Help, each shown in the modes it
// belongs to), and wiring the setup wizard's buttons.
//
// Reads: S, SU, STAGE, DEV.
import { songMixerOpen } from '../song/song-mixer.js';
import { liveMixerOpen } from '../live/live-mixer.js';
import { $, el, toast } from '../core/dom.js';
import { DEV, DEVS, isMcName, oneKit, threeKits } from '../core/device.js';
import { MIDI, connectMidi } from '../services/midi.js';
import { HOST, S, scheduleSave } from '../core/state.js';
import { STAGE, isFull, setAwake, toggleFull } from './fullscreen.js';
import { clipMapOpen } from '../clips/clips-screen.js';
import { setDevice, setOneKit, setThreeKits } from './device.js';
import { closePops } from './controls.js';
import { SU, closeSetup, openSetup } from './setup-wizard.js';
import { liveStopCue } from '../live/cues.js';
import { startOpen } from './start-screen.js';
import { trackSetupOpen } from './track-setup.js';
import { liveGenrePick } from '../live/genre-picker.js';
import { grabOpen } from './grabber.js';
import { liveCapture } from './live-capture.js';
import { setMode } from './mode.js';
import { closeMenu, showMenu } from './menu.js';
import { aboutOpen } from './about.js';
import { LINKS, openLink } from '../core/version.js';
import { synthAct, synthViewOpen, synthViewSet } from '../zen/zc-synth.js';
import { songToClipsOpen } from '../zen/zc-seq.js';
import { templateBuilderOpen } from './template-builder.js';
import { kitBuilderOpen } from './kit-builder.js';
import { patternBuilderOpen } from './pattern-builder.js';
import { tutorialOpen } from './tutorial.js';
import { backupsOn, backupsOpen } from './backups.js';
import { saveMpjOpen } from '../scene/save-mpj.js';
import { autoConnectOn, autoConnectSet } from './auto-connect.js';
import { checkUpdateNow } from './update-check.js';
import { macMenus } from './desktop.js';
import { mpjPick } from './mpj-open.js';
import { fillTonesOpen } from './fill-tones.js';
import { sceneToggle } from '../scene/screen.js';
import { addRow, rows } from '../scene/model.js';
import { scenesFromSong, scenesToSong } from '../scene/convert.js';
import { WO, setWO, writeAll, writeChanged } from '../scene/write.js';
import { checkNew } from '../scene/check.js';
import { THEMES, setTheme, themeNow } from '../core/theme.js';
import { sceneGuideOpen } from '../scene/guide.js';
import {
  exitApp,
  projChooseFolder,
  projFolder,
  projNew,
  projOpen,
  projOpenPath,
  projRecents,
  projSave,
  projSaveAs
} from './projects.js';

/* App sounds: the app's own sound in this browser (the preview synth and drums), on or off. The same setting
   as the "Preview sound" boxes in MIDI and sound and in Live Mode. */
function toggleAppSound() {
  S.preview = !S.preview;
  ['#cPrev', '#lvPrev'].forEach(id => {
    const b = $(id);
    if (b) b.checked = S.preview;
  });
  scheduleSave();
  toast(S.preview ? 'App sounds on: you hear the app in this browser too' : 'App sounds off: only the MC-707 plays');
}
/* ---------- menu bar ---------- */
function initMenubar() {
  const nav = $('#menubar');
  if (!nav) return;
  const go = id => () => {
    const e = $(id);
    if (e) e.click();
  };
  const on = id => () => {
    const e = $(id);
    return !!(e && e.classList.contains('on'));
  };
  /* [label, action, shortcut, checked()] items; [label, null, '', null, sub] opens a submenu (right-click
     menu items); 0 is a divider; 'recent' is the recent projects list */
  const M = [
    [
      'File',
      '',
      [
        ['New Project', projNew, 'Ctrl+N'],
        ['Open Project…', projOpen, 'Ctrl+O'],
        'recent',
        ['Load an MC-707 Project File (.mpj)…', () => mpjPick()],
        ['Save', projSave, 'Ctrl+S'],
        ['Save As…', projSaveAs, 'Ctrl+Shift+S'],
        ['Save as MC-707 Project (.mpj)…', () => saveMpjOpen()],
        ...(backupsOn() ? [['Recover a Backup…', backupsOpen]] : []),
        0,
        ['Start Screen…', () => startOpen('menu')],
        ['Saved Songs (Quick Slots)…', go('#bFile')],
        ['Load Demo Song', go('#fDemo')],
        ['Export MIDI (.zip)', go('#fMidi')],
        0,
        [
          'Folders',
          null,
          '',
          null,
          () => [
            { label: 'Open Project Folder', action: () => projFolder('projects') },
            { label: 'Open Recording Folder', action: () => projFolder('recordings') },
            '-',
            { label: 'Choose Project Folder…', action: () => projChooseFolder('projects') },
            { label: 'Choose Recording Folder…', action: () => projChooseFolder('recordings') }
          ]
        ],
        0,
        ['Exit', exitApp]
      ]
    ],
    [
      'Edit',
      'song',
      [
        ['Undo', go('#bUndo'), 'Ctrl+Z'],
        ['Redo', go('#bRedo'), 'Ctrl+Shift+Z'],
        0,
        ['New Pattern or Load MIDI…', go('#bNewPat')],
        ['Add 8 Bars to the End', go('#bAddBars')]
      ]
    ],
    [
      'Song',
      'song',
      [
        ['Song Wizard…', go('#bWiz')],
        ['Transpose…', go('#bXpose')],
        ['Structure Tools…', go('#bStruct')],
        0,
        ['Loop the Whole Song', go('#bLoopAll')],
        ['Loop the Selected Clip', go('#bLoopClip'), '\\'],
        ['Tap Tempo', go('#bTap')],
        ['Mixer…', () => songMixerOpen()],
        ['Send Patterns to MC-707 Clips…', () => songToClipsOpen()],
        ['Send Song to MC-707 Scenes…', () => songToClipsOpen(true)],
        ['Arrange It in Scene Mode', () => (setMode('scene'), scenesFromSong())],
        0,
        ['Record Audio', go('#bAudRec'), 'R'],
        ['Audio Inputs and Settings…', go('#bAudSet')]
      ]
    ],
    [
      'Scene',
      'scene',
      [
        ['Play / Stop', () => sceneToggle(), 'Space'],
        0,
        ['Add a Scene', () => addRow(rows().length ? rows().length - 1 : null)],
        ['Make Scenes and Clips from the Song…', () => scenesFromSong()],
        ['Lay the Scenes Out in Song Mode…', () => scenesToSong()],
        0,
        ['Write What Changed', () => writeChanged()],
        ['Write Everything', () => writeAll()],
        ['Write the Clips Only', () => writeAll('clips')],
        ['Write the Scenes Only', () => writeAll('scenes')],
        ['Auto-Write Changes', () => setWO('auto', !WO.auto), '', () => WO.auto],
        0,
        ['Check the New Clips on the MC-707', () => checkNew()],
        ['How It Plays on the MC-707…', () => sceneGuideOpen()]
      ]
    ],
    [
      'Live',
      'live',
      [
        ['Start / Stop', go('#lvStart'), 'Space'],
        ['Stop at End of Phrase', () => liveStopCue()],
        0,
        ['New Patterns', go('#lvNew')],
        ['Pick a Genre…', () => liveGenrePick()],
        0,
        ['Grab a Sample…', () => grabOpen($('.mb.open') || $('#lvStart'))],
        ['Capture to Song', () => liveCapture()],
        ['Mixer…', () => liveMixerOpen()],
        0,
        ['Connect MC-707', go('#lvMidi')],
        ['Live Settings…', go('#lvPadSet')]
      ]
    ],
    [
      'Synth',
      'synth',
      [
        ['Read Sounds', () => synthAct('read')],
        0,
        ['Save Setup to a File…', () => synthAct('save')],
        ['Open a Setup File…', () => synthAct('open')],
        ['Keep Setup in This Browser…', () => synthAct('keep')],
        0,
        ['Panic (All Notes Off)', () => synthAct('panic')],
        ['Setting Up Your DAW', () => synthAct('help')]
      ]
    ],
    [
      /* everything that talks to the MC-707 itself, in every mode */
      'MC-707',
      '',
      [
        ['Your MC-707 Clips & ZenCore…', () => clipMapOpen()],
        ['Fill Tones…', () => fillTonesOpen()],
        ['Mixer…', () => (document.body.dataset.mode === 'live' ? liveMixerOpen() : songMixerOpen())],
        0,
        ['Open an MC-707 Project File (.mpj)…', () => mpjPick()],
        ['Save as MC-707 Project (.mpj)…', () => saveMpjOpen()],
        ['Pattern Builder…', () => patternBuilderOpen()],
        ['Template Builder…', () => templateBuilderOpen()],
        ['Kit Builder…', () => kitBuilderOpen()],
        0,
        ['Set Up Your MC-707…', go('#bSetup')],
        ['MIDI and Sound…', go('#bMidi')]
      ]
    ],
    [
      'Settings',
      '',
      [
        [
          'Device',
          null,
          '',
          null,
          () => [
            { label: 'MC-707 (8 Tracks)', checked: DEV === '707', action: () => setDevice('707') },
            { label: 'MC-101 (4 Tracks)', checked: DEV === '101', action: () => setDevice('101') },
            {
              label: 'MC-107 (MC-101 Modded to 8 Tracks)',
              checked: DEV === '107',
              action: () => setDevice('107')
            }
          ]
        ],
        ['Track Setup…', () => trackSetupOpen()],
        ['Drums on One Track (Full Kits)', () => setOneKit(!S.oneKit), '', () => oneKit()],
        ['Three full kits (Live moves the beat between them)', () => setThreeKits(!S.threeKits), '', () => threeKits()],
        [
          'Synth Mode opens',
          null,
          '',
          null,
          () =>
            [
              ['last', 'As I left it'],
              ['strips', 'All eight strips'],
              ['expanded', 'Expanded: one track with its editor']
            ].map(([v, label]) => ({ label, checked: synthViewOpen() === v, action: () => synthViewSet(v) }))
        ],
        0,
        ['Connect to the MC-707 by Itself', () => autoConnectSet(!autoConnectOn()), '', () => autoConnectOn()],
        ['MIDI and Sound…', go('#bMidi')],
        ['Track MIDI Controls…', go('#bTrackCtl')],
        ['Audio Inputs…', go('#bAudSet')],
        ['App Sounds (Hear the App in This Browser)', toggleAppSound, '', () => !!S.preview],
        0,
        [
          'Theme',
          null,
          '',
          null,
          () => THEMES.map(([v, label]) => ({ label, checked: themeNow() === v, action: () => setTheme(v) }))
        ]
      ]
    ],
    [
      'View',
      '',
      [
        ['Fullscreen', toggleFull, 'F11', isFull],
        ['Keep the Screen Awake While Playing', () => setAwake(!STAGE.awake), '', () => STAGE.awake],
        0,
        ['Pattern Library', go('#bLibT'), '', null, null, 'song'],
        ['Follow the Playhead', go('#bFollow'), '', on('#bFollow'), null, 'song'],
        ['Metronome Click', go('#bMetro'), '', on('#bMetro'), null, 'song']
      ]
    ],
    [
      'Help',
      '',
      [
        ['Shortcuts and Tips', go('#bHelp'), '', null, null, 'song'],
        ['Tutorials', () => tutorialOpen()],
        ['Tutorial: Basic Setup', () => tutorialOpen('setup')],
        ['Tutorial: This Mode', () => tutorialOpen(document.body.dataset.mode)],
        ['Guide', () => openLink(LINKS.guide)],
        0,
        [
          'Troubleshooting',
          null,
          '',
          null,
          () => [
            { label: 'Send Test Note', action: go('#bTest') },
            { label: 'All Notes Off', action: go('#bPanic') },
            '-',
            { label: 'Reset Autosave and Reload…', danger: true, action: go('#fReset') }
          ]
        ],
        0,
        ['Check for Updates', () => checkUpdateNow()],
        ['Report a Problem', () => openLink(LINKS.issues)],
        ['About MC707 / 101 Toolbox', () => aboutOpen()]
      ]
    ]
  ];
  let openB = null,
    byMouse = false;
  const closeAll = keepMenu => {
    nav.querySelectorAll('.mdrop').forEach(d => (d.hidden = true));
    nav.querySelectorAll('.mb').forEach(b => {
      b.classList.remove('open');
      b.setAttribute('aria-expanded', 'false');
    });
    openB = null;
    /* a submenu open beside the menu goes with it (not when it is the submenu being clicked) */
    if (keepMenu !== true) closeMenu();
  };
  const show = (b, d) => {
    closeAll();
    d.hidden = false;
    b.classList.add('open');
    b.setAttribute('aria-expanded', 'true');
    openB = b;
    d.style.left = b.offsetLeft + 'px';
    d.querySelectorAll('.mi[data-chk]').forEach(m => {
      const f = m._chk;
      m.firstChild.textContent = (f && f() ? '✔ ' : '') + m.dataset.label;
    });
    if (d._recent) {
      d._recent.textContent = '';
      const rl = HOST ? projRecents() : [];
      if (rl.length) {
        d._recent.append(
          el('div', { class: 'msep' }),
          el('div', { class: 'hint', style: 'padding:2px 10px' }, 'Recent')
        );
        rl.forEach(r =>
          d._recent.append(
            el(
              'button',
              {
                class: 'mi',
                role: 'menuitem',
                title: r.path,
                onclick: ev => {
                  ev.stopPropagation();
                  closeAll();
                  projOpenPath(r.path);
                }
              },
              el('span', {}, r.name),
              el('small', {}, '')
            )
          )
        );
        d._recent.append(el('div', { class: 'msep' }));
      }
    }
  };
  nav.append(el('span', { class: 'mbrand' }, 'MC707 / 101 Toolbox'));
  M.forEach(([name, modes, items]) => {
    const b = el('button', { class: 'mb', role: 'menuitem', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, name);
    const d = el('div', { class: 'mdrop', role: 'menu', hidden: true });
    if (modes) {
      b.dataset.m = modes;
      d.dataset.m = modes;
    }
    items.forEach(it => {
      if (!it) {
        d.append(el('div', { class: 'msep' }));
        return;
      }
      if (it === 'recent') {
        d._recent = el('div', {});
        d.append(d._recent);
        return;
      }
      const [label, fn, key, chk, sub, onlyMode] = it;
      const mi = el(
        'button',
        {
          class: 'mi' + (sub ? ' msub' : ''),
          role: 'menuitem',
          'aria-haspopup': sub ? 'true' : null,
          onclick: ev => {
            ev.stopPropagation();
            if (sub) {
              /* a submenu opens beside the item, as a right-click menu */
              const r = mi.getBoundingClientRect();
              showMenu(r.right - 4, r.top - 4, sub());
              return;
            }
            closeAll();
            try {
              fn();
            } catch (e) {}
          }
        },
        el('span', {}, label),
        el('small', {}, sub ? '▸' : key || '')
      );
      if (onlyMode) mi.dataset.m = onlyMode;
      if (chk) {
        mi.dataset.chk = '1';
        mi.dataset.label = label;
        mi._chk = chk;
      }
      d.append(mi);
    });
    b.addEventListener('click', ev => {
      ev.stopPropagation();
      closePops();
      byMouse = ev.detail > 0;
      if (openB === b) closeAll();
      else show(b, d);
    });
    b.addEventListener('mouseenter', () => {
      if (openB && openB !== b) show(b, d);
    });
    nav.append(b, d);
  });
  const tabs = el('div', { class: 'mtabs', role: 'tablist', 'aria-label': 'Mode' });
  [
    ['song', 'Song Mode', 'Arrange a song on a timeline; the app plays the MC-707 note for note'],
    ['scene', 'Scene Mode', 'Arrange in MC-707 scenes and send them, so the MC-707 plays the song by itself'],
    ['live', 'Live Mode', 'Perform a looping set from 16 pads'],
    ['synth', 'Synth Mode', 'The MC-707 as an 8-track synth for your DAW']
  ].forEach(([m, l, tip]) =>
    tabs.append(
      el(
        'button',
        {
          class: 'mtab' + (document.body.dataset.mode === m ? ' on' : ''),
          role: 'tab',
          'data-mode': m,
          'aria-selected': String(document.body.dataset.mode === m),
          title: tip,
          onclick: () => setMode(m)
        },
        l
      )
    )
  );
  /* the MC-707's connection, the same in every mode: click to connect, or (connected) to open MIDI and sound */
  const conn = el('button', {
    type: 'button',
    class: 'mconn',
    id: 'mConn',
    onclick: () => (MIDI.out ? openSetup() : connectMidi().then(connDraw))
  });
  let connWas = null;
  const connDraw = () => {
    const name = MIDI.out ? MIDI.out.name : '';
    /* (a change of device mode changes the words too) */
    if (name + '|' + DEV === connWas) return;
    connWas = name + '|' + DEV;
    conn.classList.toggle('on', !!name);
    conn.textContent = name ? '● ' + (isMcName(name) ? DEVS[DEV].name : name) + ' connected' : '⚠ Not connected';
    conn.title = name
      ? 'Sending to ' + name + '. Click for MIDI and sound.'
      : 'No ' +
        DEVS[DEV].name +
        ' connected: the app plays with its own sound. Plug it in by USB and click to connect.';
  };
  connDraw();
  setInterval(connDraw, 1000);
  nav.append(el('span', { class: 'mproj', 'data-m': 'song', id: 'mProj' }, 'Untitled'), conn, tabs);
  document.addEventListener(
    'pointerdown',
    e => {
      if (openB && !e.target.closest('#menubar')) closeAll(!!e.target.closest('.cmenu'));
    },
    true
  );
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && openB) {
      /* a menu opened with the mouse leaves no focus ring behind on its name; from the keyboard it does */
      if (byMouse && document.activeElement === openB) openB.blur();
      closeAll();
    }
  });
  addEventListener('blur', closeAll);
  /* on a Mac, the same menus go in the Mac's own menu bar (desktop.js) */
  macMenus(() => {
    const mode = document.body.dataset.mode;
    return M.filter(([, modes]) => !modes || modes === mode).map(([name, , items]) => {
      const out = [];
      for (const it of items) {
        if (!it) out.push('-');
        else if (it === 'recent') {
          const rl = projRecents();
          if (rl.length)
            out.push({ label: 'Open Recent', sub: rl.map(r => ({ label: r.name, run: () => projOpenPath(r.path) })) });
        } else {
          const [label, fn, key, chk, sub, onlyMode] = it;
          if (onlyMode && onlyMode !== mode) continue;
          if (sub)
            out.push({
              label,
              sub: sub().map(x =>
                x === '-' ? '-' : { label: x.label, checked: x.checked == null ? null : x.checked, run: x.action }
              )
            });
          else out.push({ label, key, checked: chk ? chk() : null, run: fn });
        }
      }
      return { label: name, items: out };
    });
  });
}
export function initSetup() {
  initMenubar();
  $('#bSetup').addEventListener('click', openSetup);
  $('#bSetupFromMidi').addEventListener('click', openSetup);
  $('#setup').addEventListener('pointerdown', e => {
    if (e.target.id === 'setup') closeSetup();
  });
  if (S.midiIn) SU.pendingIn = S.midiIn;
}
