// The Kit builder's setting up, along its top: read the update file, save the audition project for the
// MC-707, and record every instrument (with the recording panel while that runs, and the option of WAV
// files in a folder of your choosing, kit-files.js).
//
// Owns: nothing (the builder's state is passed in: W from kit-builder.js). Reads: KR.
import { el, toast } from '../core/dom.js';
import { fwDrumSet } from '../zen/zc-factory.js';
import { drumInst, drumInstCount } from '../zen/zc-drum-insts.js';
import { writeFile } from './template-builder.js';
import { auditionBytes, auditionClips, kbRecClear, kbRecGet, kbRecKeys, kbSetPut } from './kit-data.js';
import { KR, kbCacheClear, kbClipReset, kbLive, kbRecordAll } from './kit-record.js';
import { KF, kfChoose, kfMode, kfOpen, kfReady, kfSaveAll, kfSetOn, kfWhere, kfWrite } from './kit-files.js';

const KINDS = ['drum', 'drum', 'drum', 'tone', 'tone', 'tone', 'tone', 'tone'];

/* ---------- reading the update file ---------- */
function readUpdate(W, done) {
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
        W.set = { ...set, from: f.name };
        await kbSetPut(W.set);
        toast(set.count - 1 + ' drum instruments read');
        done();
      } catch (e) {
        toast('That file could not be read');
      }
    }
  });
  i.click();
}
async function saveAudition(W) {
  const where = await writeFile('KIT AUDITION.mpj', await auditionBytes(W.set, KINDS));
  if (where) {
    kbClipReset();
    toast('Saved: copy it to the MC-707, then load KIT AUDITION (PROJECT › LOAD)');
  }
}

/* ---------- recording ---------- */
/** Record every instrument not recorded yet (the recording pass). */
export async function recordAll(W, ui) {
  const list = [];
  for (let n = 2; n <= W.set.count; n++) if (!W.rec.has(n)) list.push(n);
  if (!list.length) return toast('Every instrument is recorded');
  /* (asked here, from the click: a browser lets a page write to a folder only then) */
  if (KF.on && !(await kfReady())) toast('No folder to save WAV files in: they stay in the app only');
  let shown = false;
  const r = await kbRecordAll(W.set, list, got => {
    /* the panel appears once the pass has started, then only its numbers change */
    if (!shown && KR.on) ((shown = true), ui.steps());
    if (got) {
      W.rec.add(got);
      ui.recorded(got);
      if (KF.on) kbRecGet(got).then(rec => kfWrite([{ no: got, rec }]).catch(() => {}));
    }
    recShow(W);
  });
  /* (the same set the list reads its dots from) */
  const have = await kbRecKeys();
  W.rec.clear();
  have.forEach(n => W.rec.add(n));
  if (r.error) toast(r.error);
  else
    toast(
      'Recorded ' +
        r.made +
        ' instruments' +
        (r.silent ? ' (' + r.silent + ' made no sound: they are tried again next time)' : '')
    );
  ui.steps();
}
/** The recording panel's numbers: how far, what is playing, how it is going, how long is left. */
export function recShow(W) {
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
    ? 'Recording ' + Math.min(KR.total, KR.done + 1) + ' of ' + KR.total + ': ' + drumInst(KR.cur).name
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

/* the WAV files line: on/off, where they go, change it, open it, save the ones recorded so far */
function wavLine(W, ui) {
  const where = el('span', { class: 'kbWhere' }, '…'),
    mode = kfMode();
  kfWhere().then(w => (where.textContent = w || 'no folder chosen yet'));
  return el(
    'div',
    { class: 'kbWav' },
    el(
      'label',
      { class: 'kbCheck', title: 'Each recording also goes into a folder as a WAV file, one folder per group' },
      el('input', {
        type: 'checkbox',
        checked: KF.on,
        disabled: mode === 'zip',
        onchange: async e => {
          kfSetOn(e.target.checked);
          if (e.target.checked && mode === 'dir' && !(await kfWhere()) && (await kfChoose())) ui.steps();
        }
      }),
      mode === 'zip' ? 'WAV files: as a .zip' : 'Also save them as WAV files in'
    ),
    mode === 'zip' ? null : where,
    mode === 'zip'
      ? null
      : el(
          'button',
          { type: 'button', class: 'btn sm', onclick: async () => (await kfChoose()) && ui.steps() },
          'Change…'
        ),
    mode === 'app' ? el('button', { type: 'button', class: 'btn sm', onclick: kfOpen }, 'Open') : null,
    W.rec.size
      ? el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            title: 'Every recording made so far, as WAV files',
            onclick: () => kfSaveAll(W.rec)
          },
          mode === 'zip' ? 'Save them as a .zip…' : 'Save the ' + W.rec.size + ' recorded'
        )
      : null
  );
}

/**
 * The steps along the top, and the recording panel. ui: {steps(): draw them again, recorded(no): mark a
 * row recorded, all(): draw everything again (a new update file read)}.
 */
export function setupView(W, ui) {
  const set = W.set,
    recd = W.rec.size,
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
        'The drum instruments come from the MC-707 system update file (MC707_UPA_up.bin, in the update download from Roland). It is read here, on your computer, and nothing of it leaves it.',
        el(
          'button',
          { type: 'button', class: 'btn primary', onclick: () => readUpdate(W, ui.all) },
          'Pick the update file…'
        )
      )
    );
  const all = set.count - 1;
  const steps = el(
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
      el('button', { type: 'button', class: 'btn sm', onclick: () => readUpdate(W, ui.all) }, 'Read another…')
    ),
    step(
      2,
      recd > 0,
      'Hear them on the MC-707',
      'Save KIT AUDITION, copy it to the MC-707’s SD card and load it there: track 1’s ' +
        auditionClips(set) +
        ' clips hold every instrument, so clicking one plays it on the MC-707. Load your own project again after.',
      el('button', { type: 'button', class: 'btn', onclick: () => saveAudition(W) }, 'Save KIT AUDITION…'),
      kbLive()
        ? el('small', { class: 'hint kbOk' }, 'The MC-707 is connected.')
        : el('small', { class: 'hint kbWarn' }, 'The MC-707 is not connected.')
    ),
    step(
      3,
      recd >= all,
      'Record them, to hear them with no MC-707',
      'With KIT AUDITION loaded and the MC-707’s USB audio set up (Audio), the app plays each instrument and records it, a second or two each, about 20 minutes in all. Stop any time: it carries on where it left off.',
      el('b', { class: 'kbRecCount', 'data-all': all }, recd + ' of ' + all + ' recorded'),
      KR.on
        ? el('small', { class: 'hint' }, 'Recording now: the panel below shows how it is going.')
        : el(
            'div',
            { class: 'kbBtns' },
            el(
              'button',
              {
                type: 'button',
                class: 'btn' + (recd < all ? ' primary' : ''),
                onclick: () => recordAll(W, ui),
                disabled: !kbLive() || recd >= all,
                title: kbLive() ? '' : 'Connect the MC-707 first'
              },
              recd >= all ? 'All recorded' : recd ? 'Record the rest (' + (all - recd) + ')' : 'Record them all'
            ),
            recd
              ? el(
                  'button',
                  {
                    type: 'button',
                    class: 'btn sm',
                    title: 'Forget every recording (they can be made again)',
                    onclick: async () => {
                      await kbRecClear();
                      kbCacheClear();
                      W.rec.clear();
                      ui.all();
                    }
                  },
                  'Clear recordings'
                )
              : null
          ),
      wavLine(W, ui)
    )
  );
  /* the recording pass, while it runs */
  const panel = el(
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
      el('span', { class: 'kbRecLvl', title: 'How loud the last one came in (red: nothing)' }, el('i'))
    )
  );
  return el('div', { class: 'kbSetup' }, steps, panel);
}
