// MC-707 › Kit builder: make a drum kit on the computer from the MC-707's own drum instruments, hear them as
// you go, and save the kit to your sound library or as a project file to load on the MC-707.
//
// Setting up, once: read the MC-707 system update file (the instruments and the INIT KIT to build on), save
// the audition project and load it on the MC-707 (every instrument on a key of track 1), then let the app
// record every instrument over USB audio, so they play here with no MC-707 connected. Until then an
// instrument plays on the MC-707 itself. A kit reaches the MC-707 only in a project file: it ignores new
// instruments sent over USB (docs/MC707-SYSEX.md).
//
// Owns: KB (the kit being built; localStorage 'mc707-kitbuilder'). Reads: S, ZS.
import { el, toast } from '../core/dom.js';
import { mpjBlank, mpjFill } from '../core/mpj-write.js';
import { fwDrumSet } from '../zen/zc-factory.js';
import { drumInst, drumInstCount } from '../zen/zc-drum-insts.js';
import { newSound } from '../zen/zc-tone.js';
import { ZS, soundAddMany, soundsLoad } from '../zen/zc-sounds.js';
import { writeFile } from './template-builder.js';
import {
  PAD_NOTES,
  auditionBytes,
  auditionClips,
  kbRecClear,
  kbRecKeys,
  kbSetGet,
  kbSetPut,
  kitBytes
} from './kit-data.js';
import { KR, kbCacheClear, kbClipReset, kbLive, kbPlay, kbRecordAll } from './kit-record.js';
import { groupOf, kitBrowser } from './kit-browser.js';
import { kitPadPanel, kitPads } from './kit-pads.js';

const KEY = 'mc707-kitbuilder';
const blankPad = () => ({ inst: 0, level: 110, pan: 0, rev: 60, tune: 0, fine: 0, choke: 0 });
export const KB = (() => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (x && Array.isArray(x.pads) && x.pads.length === 16) return { sel: 8, ...x };
  } catch (e) {}
  return { name: 'MY KIT', sel: 8, pads: Array.from({ length: 16 }, blankPad) };
})();
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(KB));
  } catch (e) {}
};
const W = { set: null, rec: new Set(), cur: 0, ov: null };

/* ---------- the kit as bytes ---------- */
const padsForKit = () => KB.pads.map((p, i) => ({ ...p, note: PAD_NOTES[i] })).filter(p => p.inst > 1);
async function saveLibrary() {
  const made = kitBytes(W.set, padsForKit(), KB.name);
  const snd = newSound('kit');
  snd.v['KCMN.NAME'] = KB.name;
  /* (the instruments in the sound too, so two kits of one name are two sounds) */
  padsForKit().forEach(p => (snd.v['KPTL' + (p.note - 21) + '.INST_NUM'] = p.inst - 1));
  await soundsLoad();
  const n = await soundAddMany([{ snd, name: KB.name, src: 'kitbuilder', mpj: made.mpj }]);
  toast(
    n
      ? 'Saved “' + KB.name + '” to your sounds: pick it for a drum clip in Scene Mode or the Template builder'
      : 'That kit is already in your sounds'
  );
}
async function saveProject() {
  const made = kitBytes(W.set, padsForKit(), KB.name),
    kinds = ['drum', 'drum', 'drum', 'tone', 'tone', 'tone', 'tone', 'tone'],
    u8 = await mpjBlank(kinds),
    name = KB.name.slice(0, 16);
  mpjFill(u8, {
    name,
    bpm: 120,
    clips: [{ t: 0, k: 0, size: 1, steps: 16, slots: [], name }],
    scenes: [],
    sounds: [{ t: 0, k: 0, kind: 'kit', rec: made.rec, keys: made.keys }]
  });
  const where = await writeFile((name.replace(/[^\w\- ]+/g, '').trim() || 'MY KIT') + '.mpj', u8);
  if (where) toast('Saved: load it on the MC-707 (PROJECT › LOAD); the kit is on track 1, clip 1');
}
async function saveAudition() {
  const u8 = await auditionBytes(W.set, ['drum', 'drum', 'drum', 'tone', 'tone', 'tone', 'tone', 'tone']);
  const where = await writeFile('KIT AUDITION.mpj', u8);
  if (where) {
    kbClipReset();
    toast('Saved: copy it to the MC-707, then load KIT AUDITION (PROJECT › LOAD)');
  }
}

/* ---------- reading the update file ---------- */
function readUpdate() {
  const i = el('input', {
    type: 'file',
    accept: '.bin',
    onchange: async () => {
      const f = i.files[0];
      if (!f) return;
      toast('Reading ' + f.name + '…');
      try {
        const set = fwDrumSet(new Uint8Array(await f.arrayBuffer()));
        if (!set) return toast('No drum instruments found. Pick the MC-707 system update file (MC707_UPA_up.bin).');
        await kbSetPut({ ...set, from: f.name });
        W.set = set;
        toast(set.count - 1 + ' drum instruments read');
        render();
      } catch (e) {
        toast('That file could not be read');
      }
    }
  });
  i.click();
}

/* ---------- hearing ---------- */
async function hear(no, o = {}) {
  W.cur = no;
  const how = await kbPlay(W.set, no, o);
  if (!how)
    toast(
      kbLive()
        ? 'Load KIT AUDITION on the MC-707 to hear it'
        : 'Connect the MC-707, or record the instruments, to hear it'
    );
  W.ov && W.ov.querySelectorAll('.kbItem').forEach(x => x.classList.toggle('on', +x.dataset.no === no));
}
const hearPad = i => {
  const p = KB.pads[i];
  if (p.inst > 1) hear(p.inst, p);
};
function put(no, i = KB.sel) {
  const was = KB.pads[i],
    g = groupOf(drumInst(no)),
    wasHat = was.inst > 1 && groupOf(drumInst(was.inst)) === 'Hats';
  KB.pads[i] = {
    ...was,
    inst: no,
    /* as the factory kits do: hats cut each other off (group 1), kicks stay drier */
    choke: g === 'Hats' ? was.choke || 1 : wasHat && was.choke === 1 ? 0 : was.choke,
    rev: g === 'Kicks' && (was.rev ?? 60) === 60 ? 30 : (was.rev ?? 60)
  };
  keep();
  render();
  hearPad(i);
}

/* ---------- recording ---------- */
async function recordAll() {
  if (KR.on) return void (KR.stop = true);
  const list = [];
  for (let n = 2; n <= W.set.count; n++) if (!W.rec.has(n)) list.push(n);
  if (!list.length) return toast('Every instrument is recorded');
  let shown = false;
  const r = await kbRecordAll(W.set, list, got => {
    /* the panel appears once the pass has started, then only its numbers change */
    if (!shown && KR.on) ((shown = true), render());
    if (got) {
      W.rec.add(got);
      const row = W.ov && W.ov.querySelector('.kbItem[data-no="' + got + '"]');
      if (row) row.classList.add('rec');
    }
    recShow();
  });
  W.rec = await kbRecKeys();
  if (r.error) toast(r.error);
  else
    toast(
      'Recorded ' +
        r.made +
        ' instruments' +
        (r.silent ? ' (' + r.silent + ' made no sound: is KIT AUDITION loaded?)' : '')
    );
  render();
}

/* the recording panel's numbers: how far, what is playing, how it is going, how long is left */
function recShow() {
  const box = W.ov && W.ov.querySelector('.kbRec');
  if (!box) return;
  box.classList.toggle('on', KR.on);
  const q = s => box.querySelector(s),
    pct = KR.total ? KR.done / KR.total : 0,
    left = KR.done ? ((Date.now() - KR.t0) / KR.done) * (KR.total - KR.done) : 0,
    mins = Math.round(left / 60000);
  const count = W.ov.querySelector('.kbRecCount');
  if (count) count.textContent = W.rec.size + ' of ' + count.dataset.all + ' recorded';
  q('.kbRecBar').style.width = Math.round(pct * 100) + '%';
  q('.kbRecPct').textContent = Math.round(pct * 100) + '%';
  q('.kbRecNow').textContent = KR.cur
    ? 'Recording ' + (KR.done + 1) + ' of ' + KR.total + ': ' + drumInst(KR.cur).name
    : 'Starting…';
  q('.kbRecStat').textContent =
    KR.made +
    ' recorded' +
    (KR.silent ? ' · ' + KR.silent + ' silent (tried again next time)' : '') +
    (KR.done >= 3 ? ' · about ' + (mins < 1 ? 'a minute' : mins + ' min') + ' left' : '');
  const m = q('.kbRecLvl i');
  m.style.width = Math.min(100, Math.round(Math.sqrt(KR.peak) * 100)) + '%';
  m.classList.toggle('low', KR.done > 0 && KR.peak < 0.002);
}

/* ---------- the window ---------- */
function setupSteps() {
  const set = W.set,
    recd = [...W.rec].length,
    step = (n, done, title, text, ...btns) =>
      el(
        'li',
        { class: 'kbStep' + (done ? ' done' : '') },
        el('b', {}, n + '. ' + title),
        el('span', { class: 'hint' }, text),
        ...btns
      );
  if (!set)
    return el(
      'ol',
      { class: 'kbSteps' },
      step(
        1,
        false,
        'Read your MC-707 update file',
        'The drum instruments come from the MC-707 system update file (MC707_UPA_up.bin, in the update download from Roland). It is read here, on your computer.',
        el('button', { type: 'button', class: 'btn primary', onclick: readUpdate }, 'Pick the update file…')
      )
    );
  const all = set.count - 1;
  return el(
    'ol',
    { class: 'kbSteps' },
    step(
      1,
      true,
      'Update file read',
      all +
        ' drum instruments' +
        (set.from ? ', from ' + set.from : '') +
        '.' +
        (set.count < drumInstCount() ? ' Read it again to add the newest ' + (drumInstCount() - set.count) + '.' : ''),
      el('button', { type: 'button', class: 'btn sm', onclick: readUpdate }, 'Read another…')
    ),
    step(
      2,
      recd > 0,
      'Hear them on the MC-707',
      'Save KIT AUDITION, copy it to the MC-707’s SD card and load it there: track 1’s ' +
        auditionClips(set) +
        ' clips hold every instrument, so clicking one plays it on the MC-707. (Load your own project again after.)',
      el('button', { type: 'button', class: 'btn', onclick: saveAudition }, 'Save KIT AUDITION…')
    ),
    step(
      3,
      recd >= all,
      'Record them, to hear them with no MC-707',
      'With KIT AUDITION loaded and the MC-707’s USB audio set up (Audio), the app plays each instrument and records it, a second or two each. The recordings stay in this app on this computer.',
      /* (kept up to date while the pass runs: recShow) */
      el('b', { class: 'kbRecCount', 'data-all': all }, recd + ' of ' + all + ' recorded'),
      KR.on
        ? el('small', { class: 'hint' }, 'Recording now: the panel below shows how it is going.')
        : el(
            'button',
            { type: 'button', class: 'btn', onclick: recordAll, disabled: !kbLive() },
            recd ? 'Record the rest' : 'Record them all'
          ),
      recd && !KR.on
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn sm',
              onclick: async () => (await kbRecClear(), kbCacheClear(), (W.rec = new Set()), render())
            },
            'Clear recordings'
          )
        : null
    )
  );
}
function render() {
  const ov = W.ov;
  if (!ov) return;
  const set = W.set;
  const box = el(
    'div',
    { class: 'ptBox kbBox' },
    el(
      'div',
      { class: 'kbHead' },
      el('h3', {}, 'Kit builder'),
      el('input', {
        type: 'text',
        class: 'kbKitName',
        maxlength: 16,
        value: KB.name,
        'aria-label': 'Kit name',
        oninput: e => ((KB.name = e.target.value.toUpperCase().slice(0, 16)), keep())
      }),
      el(
        'button',
        {
          type: 'button',
          class: 'btn',
          disabled: !set,
          onclick: saveLibrary,
          title: 'Into your sounds, for Scene Mode, Save as project and the Template builder'
        },
        'Save to my sounds'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn primary',
          disabled: !set,
          onclick: saveProject,
          title: 'A project with this kit on track 1, clip 1, to load on the MC-707'
        },
        'Save as project file…'
      ),
      el('button', { type: 'button', class: 'btn', 'aria-label': 'Close', onclick: close }, '✕')
    ),
    setupSteps(),
    /* the recording pass, while it runs */
    el(
      'div',
      { class: 'kbRec' + (KR.on ? ' on' : ''), role: 'status', 'aria-live': 'polite' },
      el(
        'div',
        { class: 'kbRecTop' },
        el('b', { class: 'kbRecNow' }),
        el('span', { class: 'kbRecPct' }),
        el('button', { type: 'button', class: 'btn sm', onclick: () => (KR.stop = true) }, 'Stop')
      ),
      el('div', { class: 'kbRecTrack' }, el('i', { class: 'kbRecBar' })),
      el(
        'div',
        { class: 'kbRecFoot' },
        el('small', { class: 'kbRecStat' }),
        el('span', { class: 'kbRecLvl', title: 'How loud the last one came in' }, el('i'))
      )
    ),
    set
      ? el(
          'div',
          { class: 'kbMain' },
          kitBrowser({ count: set.count, recorded: W.rec, current: W.cur, play: no => hear(no), put: no => put(no) }),
          el(
            'div',
            { class: 'kbRight' },
            kitPads({
              pads: KB.pads,
              sel: KB.sel,
              name: n => (n > 1 ? drumInst(n).name : ''),
              group: n => (n > 1 ? groupOf(drumInst(n)) : ''),
              pick: i => ((KB.sel = i), keep(), render(), hearPad(i)),
              drop: (i, no) => put(no, i)
            }),
            kitPadPanel({
              pad: KB.pads[KB.sel],
              i: KB.sel,
              name: n => (n > 1 ? drumInst(n).name : 'Empty'),
              change: v => ((KB.pads[KB.sel] = { ...KB.pads[KB.sel], ...v }), keep()),
              hear: () => hearPad(KB.sel),
              clear: () => ((KB.pads[KB.sel] = blankPad()), keep(), render()),
              kits: ZS.list.filter(e => e.kind === 'kit' && e.mpj),
              load: e => loadKit(e)
            })
          )
        )
      : null
  );
  ov.textContent = '';
  ov.append(box);
  recShow();
}
/* start from a kit in your sounds (a factory kit, or one made here): its pads' instruments and settings */
function loadKit(e) {
  try {
    const rec = Uint8Array.from(atob(e.mpj.rec), c => c.charCodeAt(0)),
      s8 = v => (v > 127 ? v - 256 : v);
    KB.pads = PAD_NOTES.map(note => {
      const o = 0xa0 + (note - 21) * 20,
        n = rec[o] | (rec[o + 1] << 8);
      return {
        inst: n ? n + 1 : 0,
        level: rec[o + 6],
        pan: s8(rec[o + 8]),
        rev: rec[o + 10],
        tune: s8(rec[o + 13]),
        fine: s8(rec[o + 14]),
        choke: rec[o + 11]
      };
    });
    KB.name = e.name.toUpperCase().slice(0, 16);
    keep();
    render();
  } catch (err) {
    toast('That kit could not be read');
  }
}
function close() {
  if (KR.on) KR.stop = true;
  if (W.ov) W.ov.remove();
  W.ov = null;
}
/** Open the Kit builder. */
export async function kitBuilderOpen() {
  document.getElementById('kbOv')?.remove();
  const ov = el('div', {
    tabindex: -1,
    id: 'kbOv',
    class: 'ptOv',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Kit builder'
  });
  ov.addEventListener('keydown', e => e.key === 'Escape' && !e.target.closest('input') && close());
  W.ov = ov;
  document.body.append(ov);
  try {
    W.set = await kbSetGet();
    W.rec = await kbRecKeys();
  } catch (e) {
    W.set = null;
  }
  await soundsLoad().catch(() => {});
  render();
  ov.focus();
}
