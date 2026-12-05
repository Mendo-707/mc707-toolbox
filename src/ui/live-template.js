// The Live template project (Live Settings › Live Template): an MC-707 project made for the Live set now
// playing. Each track gets 1, 2 or 4 clips, each with a sound suited to the set's genre (Main, Peak,
// Second, Low); the project's scenes are the set's scenes, each picking the clips that suit it. With
// "Switch clips with the scenes", Live then switches each track to that clip as its scenes play
// (live/scene-clips.js), and the clip map learns the new clips.
//
// Owns: LT (the choices, saved in localStorage 'mc707-live-tpl').
// Reads: S, LV, ZS.
import { el, toast } from '../core/dom.js';
import { devProj } from '../core/device.js';
import { S, scheduleSave } from '../core/state.js';
import { mulberry } from '../core/random.js';
import { askDlg } from './dialogs.js';
import { appRoles, writeFile } from './template-builder.js';
import { ZS, soundsLoad } from '../zen/zc-sounds.js';
import { tplBytes, tplPick, tplPool } from '../zen/zc-template.js';
import { cmFix } from '../services/clip-switch.js';
import { LV, lvStyle, saveLive } from '../live/state.js';
import { lvIsFlash } from '../live/themes.js';
import { liveRenderSettings } from '../live/settings-panel.js';
import { SC_SLOTS, sceneSlot, slotClip } from '../live/scene-clips.js';

const KEY = 'mc707-live-tpl';
const LT = (() => {
  const d = { drums: 2, tones: 4, scenes: true, assign: true, seed: 0, style: null, names: [] };
  try {
    return Object.assign(d, JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch (e) {
    return d;
  }
})();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(LT));
  } catch (e) {}
};

/** The template genre for a Live style (zen/zc-template.js TPL_GENRES). */
export function tplGenreOf(st) {
  const id = st.id;
  if (st.fam === 'dnb') return 'dnb';
  if (st.fam === 'heavy') return 'metal';
  if (st.fam === 'hh') return /trap|drill|phonk|memphis|rage|plugg/.test(id) ? 'trap' : 'boombap';
  if (st.fam === 'edm') return /house|garage/.test(id) ? 'house' : /techno|minimal/.test(id) ? 'techno' : 'edm';
  return /disco|house/.test(id) ? 'house' : 'pop';
}
const drumT = t => S.tracks[t].type === 'drum';
const nOf = t => (drumT(t) ? LT.drums : LT.tones);
const srcs = () => (ZS.list.some(e => e.src === 'factory') ? ['factory', 'mine'] : ['factory', 'mine', 'starter']);
/* the clip type each track's clips hold, for the clip map */
const CT_OF = { kit: 'drums', hats: 'drums', perc: 'drums', bass: 'bass', keys: 'chords', pads: 'pad', leads: 'lead' };
const ctOf = (role, t) => (drumT(t) ? 'drums' : CT_OF[role] || { pluck: 'pluck', fx: 'fx' }[role] || 'lead');

/* the sounds: picked again when the style, the counts or the seed change (or a track's own seed) */
function pick(force) {
  const st = lvStyle(),
    roles = appRoles(),
    /* the track setup (roles, drum or tone) and the sounds there are to pick from count too: a kit name cached
       on what is now a tone track, or "no sound" from before the factory sounds came in, is picked again */
    sig = [
      st.id,
      LT.drums,
      LT.tones,
      LT.seed,
      roles.join(','),
      S.tracks.map(x => x.type[0]).join(''),
      srcs().join(','),
      ZS.list.length
    ].join('|');
  if (!force && LT.sig === sig && LT.names.length === 8) return;
  const genre = tplGenreOf(st),
    used = { drum: new Set(), tone: new Set() },
    r = mulberry(LT.seed + 7);
  LT.names = roles.map((role, t) => {
    const kind = drumT(t) ? 'drum' : 'tone',
      picks = tplPick(genre, role, nOf(t), srcs(), used[kind], LT.seed ? Math.floor(r() * 1e6) + t : 0);
    picks.forEach(e => used[kind].add(e.name));
    return picks.map(e => e.name);
  });
  LT.sig = sig;
  save();
}
const entry = (t, name) => {
  const pool = tplPool(drumT(t) ? 'kit' : 'tone', ['factory', 'mine', 'starter']);
  return pool.find(e => e.name === name) || null;
};

/** The project for the set now: {bytes, clips, scenes, missing, name}. */
export async function liveTplBytes() {
  await soundsLoad();
  pick();
  const st = lvStyle(),
    roles = appRoles();
  let missing = 0;
  /* the sounds found, in clip order from clip 1: a track's clips are only those with a sound, so no scene
     picks an empty clip (a track with none keeps its own sound and switches nothing) */
  const tracks = roles.map((role, t) => {
    const found = Array.from({ length: nOf(t) }, (_, k) => {
      const e = LT.names[t][k] ? entry(t, LT.names[t][k]) : null;
      if (LT.names[t][k] && !e) missing++;
      return e;
    }).filter(Boolean);
    return { kind: drumT(t) ? 'drum' : 'tone', found, sounds: Array.from({ length: 16 }, (_, k) => found[k] || null) };
  });
  const have = tracks.map(x => x.found.length);
  const scenes = LT.scenes
    ? LV.scenes
        .filter(sc => !lvIsFlash(sc))
        .slice(0, 128)
        .map(sc => ({ bars: sc.bars, pick: have.map(n => (n ? slotClip(sceneSlot(sc), n) : -1)) }))
    : [];
  const name = ('LIVE ' + st.name).toUpperCase().slice(0, 16),
    file = name.replace(/[^\w\- ]+/g, '').trim() || 'LIVE TEMPLATE';
  const made = await tplBytes({ name, bpm: LV.bpm, clipBars: 1, tracks, scenes, chain: false });
  return {
    ...made,
    scenes: scenes.length,
    missing,
    name,
    file,
    roles,
    have,
    names: tracks.map(x => x.found.map(e => e.name))
  };
}
async function ltSave() {
  let made;
  try {
    made = await liveTplBytes();
  } catch (e) {
    return void toast('Could not make the project: ' + ((e && e.message) || e));
  }
  const { name, file, missing, roles } = made;
  const where = await writeFile(file + '.mpj', made.bytes);
  if (!where) return;
  if (LT.assign) ltAssign(made);
  liveRenderSettings();
  const li = (...k) => el('li', {}, ...k);
  await askDlg({
    title: 'Saved ' + file + '.mpj',
    text:
      made.clips +
      ' clips with sounds' +
      (made.scenes ? ' and ' + made.scenes + ' scenes' : '') +
      (missing ? ' (' + missing + ' sounds were not in your library and were left out)' : '') +
      '. ' +
      (where === 'Downloads' ? 'It is in your Downloads folder.' : 'Saved as ' + where + '.'),
    body: el(
      'ol',
      { class: 'hint tplSteps' },
      li(
        'On the MC-707: hold ',
        el('b', {}, 'SHIFT'),
        ' and press ',
        el('b', {}, 'KNOB ASSIGN'),
        ', pick ',
        el('b', {}, 'STORAGE MODE'),
        ' and press ',
        el('b', {}, 'ENTER'),
        '. The SD card shows up as a drive over USB.'
      ),
      li('Put the .mpj file in the folder with the other projects (under ROLAND), then eject the drive.'),
      li(
        'Leave storage mode, press ',
        el('b', {}, 'PROJECT'),
        ', choose ',
        el('b', {}, 'LOAD'),
        ' and pick ',
        el('b', {}, name),
        '.'
      ),
      LT.assign
        ? li(
            'Start the set: each scene switches the tracks to its clips. The MC-707 must receive program change on each track’s channel.'
          )
        : li('Each MC-707 scene picks the clips for the matching Live scene: press a scene to hear its sounds.')
    ),
    ok: 'OK',
    cancel: 'Close'
  });
}
/** Live switches clips with the scenes, and the clip map knows the new clips (made: from liveTplBytes). */
export function ltAssign(made) {
  const map = cmFix();
  made.roles.forEach((role, t) => {
    const n = made.have[t],
      m = map[t];
    if (!n) return;
    m.n = n;
    for (let k = 0; k < n; k++) {
      m.types[k] = ctOf(role, t);
      m.names[k] = made.names[t][k].slice(0, 16);
    }
    m.names.length = n;
  });
  LV.sceneClips = { on: true, n: made.have.slice(), style: LV.style };
  saveLive();
  scheduleSave();
}

/* ---------- the part in Live Settings ---------- */
const seg = (label, val, opts, on) =>
  el(
    'div',
    { class: 'rvSeg' },
    el('small', {}, label),
    el(
      'div',
      { class: 'segb' },
      ...opts.map(([v, l]) =>
        el(
          'button',
          {
            class: 'btn sm' + (val === v ? ' on' : ''),
            onclick: () => {
              on(v);
              save();
              liveRenderSettings();
            }
          },
          l
        )
      )
    )
  );
const check = (label, k, title) =>
  el(
    'label',
    { class: 'lvf', title },
    el('input', {
      type: 'checkbox',
      checked: !!LT[k],
      onchange: e => {
        LT[k] = e.target.checked;
        save();
      }
    }),
    label
  );

/** Live Settings › Live Template, drawn into b (hooks.liveTemplate). */
export function liveTemplateSection(b) {
  if (!devProj()) {
    b.append(el('p', { class: 'hint' }, 'Live template projects are for the MC-707 and MC-107, with 8 tracks.'));
    return;
  }
  if (!ZS.ready) {
    b.append(el('p', { class: 'hint' }, 'Loading your sounds…'));
    soundsLoad().then(() => liveRenderSettings());
    return;
  }
  pick();
  const st = lvStyle(),
    sc = LV.sceneClips,
    on = !!(sc && sc.on),
    counts = [
      [1, 'One sound'],
      [2, 'Main and Peak'],
      [4, 'Four']
    ];
  b.append(
    el(
      'section',
      { class: 'lsCard ltHero' },
      el('h4', {}, 'A Project for ' + st.name),
      el(
        'p',
        { class: 'hint' },
        'An MC-707 project with a sound in each clip, chosen for ' +
          st.name +
          ', and a scene for each of the set’s scenes that picks the right clips. Live can then switch the clips as the set plays: Main in the grooves, Peak in the peaks, Second in the B grooves, Low in the stripped scenes.'
      ),
      el(
        'div',
        { class: 'lvrow' },
        seg('Drum tracks', LT.drums, counts, v => (LT.drums = v)),
        seg('Tone tracks', LT.tones, counts, v => (LT.tones = v))
      )
    )
  );
  const roles = appRoles(),
    grid = el('div', { class: 'ltGrid', style: '--n:' + Math.max(LT.drums, LT.tones) });
  grid.append(
    el('span', {}),
    ...SC_SLOTS.slice(0, Math.max(LT.drums, LT.tones)).map(([n, tip]) => el('b', { class: 'ltSlot', title: tip }, n))
  );
  roles.forEach((role, t) => {
    grid.append(el('span', { class: 'ltTrk' + (drumT(t) ? ' d' : '') }, el('b', {}, String(t + 1)), S.tracks[t].name));
    for (let k = 0; k < Math.max(LT.drums, LT.tones); k++) {
      const nm = k < nOf(t) ? LT.names[t][k] : null;
      grid.append(
        nm
          ? el('span', { class: 'ltSnd', title: nm }, nm)
          : el('span', { class: 'ltSnd none' }, k < nOf(t) ? 'No sound' : '')
      );
    }
  });
  b.append(
    el(
      'section',
      { class: 'lsCard' },
      el(
        'div',
        { class: 'ltBar' },
        el('h4', {}, 'The Clips'),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () => {
              LT.seed = (LT.seed + 1) % 1e6;
              pick(true);
              liveRenderSettings();
            }
          },
          '↻ Other sounds'
        )
      ),
      grid,
      LT.names.some((x, t) => x.length < nOf(t))
        ? el(
            'p',
            { class: 'hint' },
            ZS.list.some(e => e.kind === 'kit')
              ? 'Your library ran out of sounds for some clips: they keep the track’s own sound.'
              : 'No kits in your library yet, so the drum clips keep the tracks’ own kits. Import the MC-707’s factory sounds in the ZenCore Editor to fill them.'
          )
        : ''
    ),
    el(
      'section',
      { class: 'lsCard' },
      el('h4', {}, 'Scenes'),
      check(
        'Add the set’s scenes to the project',
        'scenes',
        'Each MC-707 scene picks the clips for the matching Live scene (' +
          LV.scenes.filter(x => !lvIsFlash(x)).length +
          ' scenes)'
      ),
      check(
        'Switch clips with the scenes',
        'assign',
        'Once saved, Live switches each track to its clip as the scenes play, and your clip map learns the new clips'
      ),
      on
        ? el(
            'div',
            { class: 'ltOn' },
            el(
              'span',
              {},
              'Scenes switch clips now (set up for ' +
                ((sc.style && sc.style === st.id) || !sc.style ? st.name : 'another style') +
                ').'
            ),
            el(
              'button',
              {
                class: 'btn sm',
                onclick: () => {
                  LV.sceneClips = { ...sc, on: false };
                  saveLive();
                  liveRenderSettings();
                  toast('Scenes no longer switch clips');
                }
              },
              'Stop switching'
            )
          )
        : ''
    ),
    el(
      'div',
      { class: 'ltGo' },
      el('button', { class: 'btn on big', id: 'ltSave', onclick: () => ltSave() }, 'Save Live Template Project…')
    )
  );
}
