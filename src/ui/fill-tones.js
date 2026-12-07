// Fill tones: give the MC-707's clips their sounds in one go. Pick a genre and every clip set up on the
// Your MC-707 clips screen gets a suggested tone for its job (bass, chords, pad, lead, pluck, acid, FX;
// a kit for drum clips when the pool has one), different ones across a track's clips. Change any of them
// (from the pool, a shuffle, or any sound in the library), then send them all: each goes into its MC-707
// clip and the track plays its clips' own sounds (Sound Source CLIP).
//
// The pools are editable per genre and job: the suggestions start as the factory tones the song wizard
// suggests for the genre (they need the factory tones added from the MC-707 update file), plus your own
// sounds tagged with the genre; add any sound to a pool, take one out, or reset it.
//
// Owns: localStorage 'mc707-tone-pools' (the edited pools) and 'mc707-fill-genre' (the genre last used).
// Reads: S, ZS, DEV.
import { $, el, toast } from '../core/dom.js';
import { S, scheduleSave } from '../core/state.js';
import { DEVS, DEV, TRACK_COLORS, devNum } from '../core/device.js';
import { CLIP_TYPES, cmFix, ctInfo } from '../services/clip-switch.js';
import { toneGenres } from '../song/sound-suggestions.js';
import { ZS, soundOf, soundsLoad } from '../zen/zc-sounds.js';
import { soundFrom } from '../zen/zc-tone.js';
import { sendSound } from '../zen/zc-tone.js';
import { reselect, WHOLE_SOUND, zeQuietly } from '../zen/zc-editor.js';
import { slotAddr, trackSetAddr, zxConnect, zxFlush, zxRead, zxWrite } from '../zen/zc-sysex.js';
import { decodeParams, paramAddr, stepAddr, writeSession } from '../zen/zc-seq.js';
import { factoryImport } from '../zen/zc-factory-ui.js';
import { pickTone } from '../scene/pick-tone.js';
import { catOf } from '../zen/zc-browse-data.js';
import { GENRE_WORDS, POOL_MAX, fitScore } from './tone-pools.js';

const KEY = 'mc707-tone-pools',
  GKEY = 'mc707-fill-genre';
/** The jobs a clip can have (the clips screen's clip types). */
const ROLES = CLIP_TYPES.map(c => c[0]);
/* suggestions for the jobs the song wizard has none for */
const EXTRA = {
  acid: ['C-83 SL-TB Saw 1', 'D-741 Acid Bs 1', 'D-686 TB Bass 1', 'D-640 MC202 Bs 1'],
  fx: []
};

let POOLS = null;
function pools() {
  if (POOLS) return POOLS;
  try {
    POOLS = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch (e) {
    POOLS = {};
  }
  return POOLS;
}
function savePools() {
  try {
    localStorage.setItem(KEY, JSON.stringify(POOLS));
  } catch (e) {
    toast('Could not keep the pools: the browser storage is full');
  }
}
const genres = () => toneGenres();
const genreOf = id => genres().find(g => g.id === id) || genres()[0];
function genreNow() {
  try {
    const g = localStorage.getItem(GKEY);
    if (g && genres().some(x => x.id === g)) return g;
  } catch (e) {}
  return 'house';
}

/*
 * A pool item is a factory tone named as the MC-707's Sound List does ('A-5 Dark Sub'), or a sound you
 * added: {name, kind, d} (its values that differ from the initial sound).
 */
const itemName = it => (typeof it === 'string' ? it.replace(/^[A-Z]-\d+ /, '') : it.name);
const itemKey = it => (typeof it === 'string' ? it : 'mine:' + it.kind + ':' + it.name);
/** The library entry or sound an item stands for: {name, snd} or null (a factory tone not added yet). */
function resolve(it) {
  if (typeof it !== 'string') return { name: it.name, snd: soundFrom({ zencore: 1, kind: it.kind, v: it.d }) };
  const m = /^([A-Z])-(\d+) (.*)$/.exec(it);
  const e = m
    ? ZS.list.find(x => x.src === 'factory' && x.bank === m[1] && x.no === +m[2]) ||
      ZS.list.find(x => x.src === 'factory' && x.name === m[3])
    : ZS.list.find(x => x.name === it);
  return e ? { name: e.name, snd: soundOf(e) } : null;
}
/* the made pools, until the library changes */
const MADE = new Map();
let madeFor = '';
/** The suggested items for a genre and job (before any edits). */
function defaults(gid, role) {
  const sig = ZS.list.length + ':' + (ZS.list[0] && ZS.list[0].id);
  if (sig !== madeFor) (MADE.clear(), (madeFor = sig));
  const key = gid + ':' + role;
  if (!MADE.has(key)) MADE.set(key, makeDefaults(gid, role));
  return MADE.get(key);
}
function makeDefaults(gid, role) {
  const g = genreOf(gid),
    list = role === 'drums' ? [] : Array.isArray(g.roles[role]) ? g.roles[role] : EXTRA[role] || [];
  /* your own sounds tagged with the genre and of the right type join in */
  const tag = g.label.toLowerCase(),
    fam = (g.group || '').toLowerCase();
  const typeFor = {
    drums: 'drums',
    bass: 'bass',
    acid: 'bass',
    chords: null,
    pad: 'pad',
    lead: 'lead',
    pluck: 'pluck',
    fx: 'fx'
  };
  const mine = ZS.list
    .filter(
      e =>
        e.src !== 'factory' &&
        (e.tags || []).some(t => [tag, fam].includes(String(t).toLowerCase())) &&
        (role === 'drums' ? e.kind === 'kit' : e.kind === 'tone' && (!typeFor[role] || e.type === typeFor[role]))
    )
    .map(e => ({ name: e.name, kind: e.kind, d: e.d }));
  /* then the sounds you have that fit the job and the genre (rules in tone-pools.js) */
  const words = [GENRE_WORDS[g.id], g.fam !== g.id ? GENRE_WORDS[g.fam] : null],
    hits = [];
  for (const e of ZS.list) {
    const n = fitScore({ name: e.name, cat: catOf(e), kind: e.kind }, role, words);
    if (n != null) hits.push([n, e]);
  }
  hits.sort(
    (a, b) => b[0] - a[0] || (a[1].bank || '').localeCompare(b[1].bank || '') || (a[1].no || 0) - (b[1].no || 0)
  );
  const base = role === 'drums' ? 1 : 3,
    fit = hits.filter(([n]) => n > base + 1),
    take = (fit.length >= 12 ? fit : hits.slice(0, Math.max(12, fit.length))).map(([, e]) => e);
  const out = [...list, ...mine],
    seen = new Set(out.map(itemKey));
  for (const e of take) {
    if (out.length >= POOL_MAX) break;
    const it =
      e.src === 'factory' && e.bank ? e.bank + '-' + e.no + ' ' + e.name : { name: e.name, kind: e.kind, d: e.d };
    const k = itemKey(it);
    if (seen.has(k) || out.some(x => itemName(x) === e.name)) continue;
    seen.add(k);
    out.push(it);
  }
  return out;
}
/** The pool for a genre and job: your edited one, else the suggestions. */
export function poolOf(gid, role) {
  const p = pools()[gid];
  return p && Array.isArray(p[role]) ? p[role] : defaults(gid, role);
}
function setPool(gid, role, list) {
  pools();
  POOLS[gid] = POOLS[gid] || {};
  POOLS[gid][role] = list;
  savePools();
}
function resetPool(gid, role) {
  pools();
  if (POOLS[gid]) delete POOLS[gid][role];
  savePools();
}

/* ---- the plan: for each track's clips (as the clips screen sets them up), the job and the item ---- */
const roleAt = (t, k) =>
  S.tracks[t].type === 'drum' ? 'drums' : cmFix()[t].types[k] === 'drums' ? 'pluck' : cmFix()[t].types[k];
function makePlan(gid) {
  const plan = {};
  for (const t of DEVS[DEV].tracks) {
    const n = cmFix()[t].n,
      used = new Map();
    plan[t] = Array.from({ length: n }, (_, k) => {
      const role = roleAt(t, k);
      /* a kit's drum sounds cannot be changed over MIDI (the MC-707 ignores a new instrument for a key),
         so drum clips are left to the MC-707 */
      if (role === 'drums') return { role, item: null, on: false };
      const pool = poolOf(gid, role),
        ok = pool.filter(resolve);
      const from = ok.length ? ok : pool;
      if (!from.length) return { role, item: null, on: false };
      /* different sounds across the track's clips, starting somewhere random */
      const u = used.get(role) || { at: Math.floor(Math.random() * from.length), n: 0 };
      const item = from[(u.at + u.n++) % from.length];
      used.set(role, u);
      return { role, item, on: !!resolve(item) };
    });
  }
  return plan;
}

/** Open the Fill tones window. */
export async function fillTonesOpen() {
  await soundsLoad();
  $('#ftOv')?.remove();
  let gid = genreNow(),
    plan = makePlan(gid);
  const box = el('div', { class: 'ptBox ftBox ftWin' });
  const ov = el(
    'div',
    { id: 'ftOv', class: 'ptOv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Fill tones' },
    box
  );
  const close = () => ov.remove();
  const hasFactory = () => ZS.list.some(e => e.src === 'factory');
  const genreSel = (cur, on) =>
    el(
      'select',
      { 'aria-label': 'Genre', onchange: e => on(e.target.value) },
      ...[...new Set(genres().map(g => g.group))].map(grp =>
        grp
          ? el(
              'optgroup',
              { label: grp + ' styles' },
              ...genres()
                .filter(g => g.group === grp)
                .map(g => el('option', { value: g.id, selected: g.id === cur }, g.label))
            )
          : el(
              'optgroup',
              { label: 'Genres' },
              ...genres()
                .filter(g => !g.group)
                .map(g => el('option', { value: g.id, selected: g.id === cur }, g.label))
            )
      )
    );
  /* tick (or untick) every clip of these tracks that has something to send */
  const tick = (ts, on) => ts.forEach(t => plan[t].forEach(c => (c.on = on && !!(c.item && resolve(c.item)))));
  const draw = () => {
    /* tone tracks only: a kit's drum sounds can't be changed over MIDI */
    const rows = DEVS[DEV].tracks
      .filter(t => S.tracks[t].type !== 'drum')
      .map(t => {
        /* the track's job (most of its clips'): shown once in its header, and on a clip only when it differs */
        const count = new Map();
        plan[t].forEach(c => count.set(c.role, (count.get(c.role) || 0) + 1));
        const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
        const sending = plan[t].filter(c => c.on).length;
        const clips = plan[t].map((c, k) => {
          const pool = poolOf(gid, c.role),
            r = c.item && resolve(c.item);
          const pick = el(
            'select',
            {
              'aria-label': 'Track ' + devNum(t) + ' clip ' + (k + 1) + ' sound',
              onchange: e => {
                const v = e.target.value;
                if (v === '__lib') return chooseLib(t, k);
                c.item = pool.find(it => itemKey(it) === v) || c.item;
                c.on = !!resolve(c.item);
                draw();
              }
            },
            ...(c.item && !pool.some(it => itemKey(it) === itemKey(c.item))
              ? [el('option', { value: itemKey(c.item), selected: true }, itemName(c.item))]
              : []),
            ...pool.map(it =>
              el(
                'option',
                { value: itemKey(it), selected: c.item && itemKey(it) === itemKey(c.item), disabled: !resolve(it) },
                itemName(it) + (resolve(it) ? '' : ' (not added yet)')
              )
            ),
            el('option', { value: '__lib' }, 'Any sound in the library…')
          );
          if (!c.item)
            pick.prepend(el('option', { value: '', selected: true }, pool.length ? '—' : 'Nothing in the pool'));
          return el(
            'div',
            { class: 'ftClip' + (c.on ? '' : ' off') },
            el('input', {
              type: 'checkbox',
              checked: c.on,
              disabled: !r,
              'aria-label': 'Send clip ' + (k + 1),
              title: r ? 'Send this one' : 'Nothing to send',
              onchange: e => ((c.on = e.target.checked), draw())
            }),
            el('b', {}, String(k + 1)),
            pick,
            el(
              'span',
              { class: 'ftRole' + (c.role === main ? ' same' : ''), style: '--rc:' + ctInfo(c.role)[2] },
              ctInfo(c.role)[1]
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn sm ftDice',
                'aria-label': 'Another suggestion for clip ' + (k + 1),
                title: 'Another suggestion from the pool',
                onclick: () => {
                  const ok = pool.filter(resolve);
                  if (!ok.length) return toast('Nothing in this pool can be sent yet');
                  const others = ok.filter(it => !c.item || itemKey(it) !== itemKey(c.item));
                  c.item = (others.length ? others : ok)[Math.floor(Math.random() * (others.length || ok.length))];
                  c.on = true;
                  draw();
                }
              },
              '🎲'
            )
          );
        });
        return el(
          'section',
          { class: 'ftTrk', style: '--tc:' + TRACK_COLORS[t] },
          el(
            'div',
            { class: 'ftHead' },
            el('b', { class: 'ftNum' }, String(devNum(t))),
            el('b', {}, S.tracks[t].name),
            main ? el('span', { class: 'ftRole ftMain', style: '--rc:' + ctInfo(main)[2] }, ctInfo(main)[1]) : '',
            el(
              'span',
              { class: 'hint' },
              plan[t].length +
                ' clip' +
                (plan[t].length === 1 ? '' : 's') +
                (sending === plan[t].length ? '' : ' · ' + sending + ' to send')
            ),
            el(
              'span',
              { class: 'grp ftSel' },
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn sm',
                  title: 'Send every clip of this track that has a sound',
                  onclick: () => (tick([t], true), draw())
                },
                'All'
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn sm',
                  title: 'Send nothing to this track',
                  onclick: () => (tick([t], false), draw())
                },
                'None'
              )
            )
          ),
          el('div', { class: 'ftClips' }, ...clips)
        );
      });
    const n = DEVS[DEV].tracks.reduce((a, t) => a + plan[t].filter(c => c.on).length, 0);
    box.replaceChildren(
      el('h3', {}, 'Fill Tones'),
      el(
        'p',
        { class: 'hint' },
        'A sound for every clip set up on the Your MC-707 clips screen, from the genre’s pool. Change any, then send them all. ',
        el(
          'details',
          { class: 'ftHow' },
          el('summary', {}, 'How it works'),
          'Each clip gets its own sound and every track written is set to play its clips’ own sounds (Sound Source CLIP), so each clip can have a different tone. Any other clip of the track that holds notes but has no sound of its own gets one too, so none goes quiet; clips that already have their own sound keep it. Tone tracks only: choose drum kits on the ' +
            DEVS[DEV].name +
            ' itself, since it doesn’t take new drum sounds over MIDI. Set up how many clips each track has, and their jobs, on the Your MC-707 clips screen.'
        )
      ),
      el(
        'div',
        { class: 'ftTop' },
        el('span', {}, 'Genre '),
        genreSel(gid, v => {
          gid = v;
          try {
            localStorage.setItem(GKEY, v);
          } catch (e) {}
          plan = makePlan(gid);
          draw();
        }),
        el(
          'button',
          { type: 'button', class: 'btn sm', onclick: () => ((plan = makePlan(gid)), draw()) },
          '🎲 Shuffle all'
        ),
        el(
          'span',
          { class: 'grp ftSel' },
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              title: 'Send every clip that has a sound',
              onclick: () => (tick(DEVS[DEV].tracks, true), draw())
            },
            'Select all'
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              title: 'Send nothing',
              onclick: () => (tick(DEVS[DEV].tracks, false), draw())
            },
            'Select none'
          )
        ),
        el(
          'button',
          { type: 'button', class: 'btn sm', onclick: () => poolsOpen(gid, () => ((plan = makePlan(gid)), draw())) },
          'Edit the pools…'
        )
      ),
      /* '' not null: replaceChildren writes null out as the word "null" */
      hasFactory()
        ? ''
        : el(
            'p',
            { class: 'ftWarn' },
            'The suggestions are MC-707 factory tones: add them once from the MC-707 system update file (MC707_UPA_up.bin) to send them. ',
            el(
              'button',
              { type: 'button', class: 'btn sm', onclick: () => factoryImport(() => ((plan = makePlan(gid)), draw())) },
              'Add the factory tones…'
            )
          ),
      el('div', { class: 'ftTracks' }, ...rows),
      el(
        'div',
        { class: 'ftActs' },
        el(
          'span',
          { class: 'hint ftCount' },
          n +
            ' of ' +
            DEVS[DEV].tracks.reduce((a, t) => a + plan[t].filter(c => c.item && resolve(c.item)).length, 0) +
            ' ticked'
        ),
        el('button', { type: 'button', class: 'btn', onclick: close }, 'Close'),
        el(
          'button',
          { type: 'button', class: 'btn on', disabled: !n, onclick: () => send() },
          'Send ' + n + ' sound' + (n === 1 ? '' : 's') + ' to the ' + DEVS[DEV].name
        )
      )
    );
  };
  /* the list goes back to the clip's sound at once (a cancelled pick leaves it there, not on Any sound…) */
  const chooseLib = (t, k) => (
    draw(),
    pickTone(
      t,
      'Track ' + devNum(t) + ' clip ' + (k + 1),
      tone => {
        if (tone) plan[t][k] = { ...plan[t][k], item: { name: tone.name, kind: tone.kind, d: tone.d }, on: true };
        draw();
      },
      plan[t][k].item ? itemName(plan[t][k].item) : ''
    )
  );
  /* whether clip k of track t holds notes on the MC-707: a quick look at each step's first slot (a step
     fills its slots from the first) */
  const holdsNotes = async (t, k) => {
    const b = await zxRead(paramAddr(t, k), 3, 400, true),
      p = decodeParams(Array.isArray(b) ? b : null);
    if (!p) return false;
    for (let s = 0; s < p.steps; s++) {
      const r = await zxRead(stepAddr(t, k, s) + 0x10, 2, 250, true);
      if (Array.isArray(r) && r.length === 2 && !(r[0] === 15 && r[1] === 15)) return true;
    }
    return false;
  };
  /* a sound slot's name, read from the MC-707 (null: no answer) */
  const ownName = async (kind, t, k) => {
    const r = await zxRead(slotAddr(kind, t, k), 16, 400, true);
    return Array.isArray(r) ? String.fromCharCode(...r.map(c => (c >= 32 && c < 127 ? c : 32))).trim() : null;
  };
  const send = async () => {
    if (!(await zxConnect()))
      return toast('The ' + DEVS[DEV].name + ' is not connected (or MIDI with SysEx is not allowed)');
    const jobs = [];
    for (const t of DEVS[DEV].tracks)
      plan[t].forEach((c, k) => {
        const r = c.on && c.item && resolve(c.item);
        if (r && r.snd.kind !== 'kit') jobs.push({ t, k, r });
      });
    let done = 0,
      extra = 0,
      cancelled = false;
    const ran = await writeSession('Filling tones', async ui => {
      const tracks = new Set();
      /* Every track written plays its clips' own sounds (Sound Source CLIP), so each clip can have a
         different kit or tone. Any other clip of it that holds notes but has no sound of its own (blank
         or INIT) gets one of the track's new sounds, so none goes quiet. */
      const lead = [...new Set(jobs.map(j => j.t))];
      for (const t of lead) {
        const mine = jobs.filter(j => j.t === t),
          n = plan[t].length,
          kind = mine[0].r.snd.kind;
        for (let k = n; k < 16 && !ui.cancelled; k++) {
          ui.set('Track ' + devNum(t) + ': does clip ' + (k + 1) + ' hold notes?', 0);
          /* a clip with a sound of its own keeps it; one without, that holds notes, gets one */
          const own = await ownName(kind, t, k);
          if (own && !/^init (tone|kit)$/i.test(own)) continue;
          if (!(await holdsNotes(t, k))) continue;
          jobs.push({ t, k, r: mine[(k - n) % mine.length].r });
          extra++;
        }
      }
      /* cancelled while it looked: nothing written at all */
      if (ui.cancelled) return;
      /* the tracks play their clips' own sounds: set first, so each clip, selected again once its sound
         is in, plays the new one */
      for (const t of new Set(jobs.map(j => j.t))) zxWrite(trackSetAddr(t) + 4, [1]);
      await zxFlush();
      for (const [i, j] of jobs.entries()) {
        if (ui.cancelled) break;
        ui.set(
          'Track ' + devNum(j.t) + ' clip ' + (j.k + 1) + ': ' + j.r.name + ' (' + (i + 1) + ' of ' + jobs.length + ')',
          i / jobs.length
        );
        /* the whole sound, then the clip selected again: the MC-707 keeps playing the sound it built until
           the clip is selected anew (as the ZenCore editor does) */
        await zeQuietly(
          () => sendSound(j.r.snd, slotAddr(j.r.snd.kind, j.t, j.k), new Set(Object.keys(j.r.snd.v))),
          j.t,
          () => reselect(j.t, j.k),
          WHOLE_SOUND
        );
        /* the clips screen shows the sound's name */
        cmFix()[j.t].names[j.k] = j.r.name.slice(0, 16);
        tracks.add(j.t);
        done++;
      }
      cancelled = ui.cancelled && done < jobs.length;
      await zxFlush();
      /* each track ends on its first clip */
      for (const t of tracks) await reselect(t, 0);
    });
    if (ran === null) return;
    scheduleSave();
    if (!done) return void toast('Cancelled: nothing sent');
    close();
    toast(
      (cancelled ? 'Cancelled after ' : 'Sent ') +
        done +
        ' sound' +
        (done === 1 ? '' : 's') +
        (extra ? ' (' + extra + ' to more clips that hold notes, so none goes quiet)' : '') +
        '. Save the project on the ' +
        DEVS[DEV].name +
        ' to keep them.'
    );
  };
  draw();
  ov.addEventListener('keydown', e => e.key === 'Escape' && close());
  document.body.append(ov);
  /* (focus in the dialog, so Escape closes it straight away) */
  ov.tabIndex = -1;
  ov.focus({ preventScroll: true });
}

/* ---- the pools: per genre and job, the sounds suggestions come from ---- */
function poolsOpen(gid, after) {
  $('#fpOv')?.remove();
  let role = 'bass';
  const box = el('div', { class: 'ptBox ftBox' });
  const ov = el(
    'div',
    { id: 'fpOv', class: 'ptOv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tone pools' },
    box
  );
  const close = () => (ov.remove(), after && after());
  /* a track of the right kind, for the library picker */
  /* (none of that kind: null, so the picker is not opened on a track of the other kind) */
  const trackFor = r => DEVS[DEV].tracks.find(t => (S.tracks[t].type === 'drum') === (r === 'drums')) ?? null;
  const draw = () => {
    const list = poolOf(gid, role),
      edited = !!(pools()[gid] && pools()[gid][role]);
    box.replaceChildren(
      el('h3', {}, 'Tone Pools'),
      el(
        'p',
        { class: 'hint' },
        'Fill tones suggests sounds from these, by genre and by each clip’s job. They start as the factory tones the song wizard suggests, plus your own sounds tagged with the genre. Add any sound, take one out, or put a pool back to the suggestions.'
      ),
      el(
        'div',
        { class: 'ftTop' },
        el('span', {}, 'Genre '),
        el(
          'select',
          { 'aria-label': 'Genre', onchange: e => ((gid = e.target.value), draw()) },
          ...genres().map(g =>
            el('option', { value: g.id, selected: g.id === gid }, (g.group ? g.group + ' › ' : '') + g.label)
          )
        )
      ),
      el(
        'div',
        { class: 'grp ftRoles', role: 'tablist' },
        ...ROLES.filter(r => r !== 'drums').map(r =>
          el(
            'button',
            {
              type: 'button',
              role: 'tab',
              'aria-selected': String(r === role),
              class: 'btn sm' + (r === role ? ' on' : ''),
              onclick: () => ((role = r), draw())
            },
            ctInfo(r)[1]
          )
        )
      ),
      el(
        'div',
        { class: 'ftPool' },
        ...(list.length
          ? list.map((it, i) =>
              el(
                'div',
                { class: 'ftItem' + (resolve(it) ? '' : ' off') },
                el('span', {}, itemName(it)),
                el(
                  'span',
                  { class: 'hint' },
                  typeof it === 'string'
                    ? resolve(it)
                      ? 'factory'
                      : 'factory, not added yet'
                    : it.kind === 'kit'
                      ? 'your kit'
                      : 'your sound'
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'btn sm',
                    title: 'Take it out of the pool',
                    onclick: () => (
                      setPool(
                        gid,
                        role,
                        list.filter((x, j) => j !== i)
                      ),
                      draw()
                    )
                  },
                  '✕'
                )
              )
            )
          : [
              el(
                'p',
                { class: 'hint' },
                role === 'drums' ? 'No kits yet: add your own kits here.' : 'Nothing in this pool yet.'
              )
            ])
      ),
      el(
        'div',
        { class: 'ftActs' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            onclick: () =>
              trackFor(role) == null
                ? toast('No ' + (role === 'drums' ? 'drum' : 'tone') + ' track to pick a sound for (Track Setup)')
                : pickTone(trackFor(role), 'Add to the ' + ctInfo(role)[1] + ' pool', tone => {
                    if (!tone) return;
                    const it = { name: tone.name, kind: tone.kind, d: tone.d };
                    if (!list.some(x => itemKey(x) === itemKey(it))) setPool(gid, role, [...list, it]);
                    draw();
                  })
          },
          '+ Add a sound…'
        ),
        el(
          'button',
          { type: 'button', class: 'btn sm', disabled: !edited, onclick: () => (resetPool(gid, role), draw()) },
          'Back to the suggestions'
        ),
        el('button', { type: 'button', class: 'btn on', style: 'margin-left:auto', onclick: close }, 'Done')
      )
    );
  };
  draw();
  ov.addEventListener('keydown', e => e.key === 'Escape' && (e.stopPropagation(), close()));
  document.body.append(ov);
  /* (focus in the dialog, so Escape closes it straight away) */
  ov.tabIndex = -1;
  ov.focus({ preventScroll: true });
}
