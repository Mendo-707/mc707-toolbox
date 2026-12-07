// Between Song Mode and Scene Mode: make clips and scenes from the song (each track's different patterns
// become its clips in the order they first play, and a scene starts wherever the patterns playing change,
// named after the song's markers), and lay the scenes out as the song (a clip per run of the same clip, a
// marker per scene).
//
// Reads: S.
import { toast } from '../core/dom.js';
import { S, UI, pushUndo, scheduleSave } from '../core/state.js';
import { DEVS, DEV, devOn } from '../core/device.js';
import { hooks } from '../core/hooks.js';
import { SCN_BARS, SCN_MAX, emptyClips, newRow, sameClip } from '../core/scene-model.js';
import { ensureBars } from '../core/song-model.js';
import { askDlg } from '../ui/dialogs.js';
import { SC, clipAt, edit, rows } from './model.js';

/** The song as clips and scene rows (see the header): {clips, rows, over} (over: patterns left out, no clip left). */
export function songToRows() {
  const tracks = DEVS[DEV].tracks;
  /* (muted tracks stay out, as Song to clips over USB leaves them) */
  const live = S.clips.filter(c => tracks.includes(c.t) && !c.mute && !S.tracks[c.t].mute && S.patterns[c.pat]);
  const cuts = [...new Set(live.flatMap(c => [Math.round(c.start), Math.round(c.start + c.len)]))].sort(
    (a, b) => a - b
  );
  const segs = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i],
      b = cuts[i + 1],
      cells = Array(8).fill(null);
    if (b <= a) continue;
    for (const t of tracks) {
      const c = live.find(c => c.t === t && a + 0.5 >= c.start && a + 0.5 < c.start + c.len);
      if (c) cells[t] = c.tr && S.patterns[c.pat].type === 'tone' ? { pat: c.pat, tr: c.tr } : { pat: c.pat };
    }
    const prev = segs[segs.length - 1];
    if (prev && prev.b === a && cells.every((x, t) => (x ? sameClip(x, prev.cells[t]) : !prev.cells[t]))) prev.b = b;
    else segs.push({ a, b, cells });
  }
  const empty = s => s.cells.every(x => !x);
  while (segs.length && empty(segs[0])) segs.shift();
  while (segs.length && empty(segs[segs.length - 1])) segs.pop();
  const clips = emptyClips(),
    out = [];
  let over = 0;
  for (const s of segs) {
    const pick = s.cells.map((x, t) => {
      if (!x) return -1;
      let k = clips[t].findIndex(c => sameClip(c, x));
      if (k < 0) {
        k = clips[t].findIndex(c => !c);
        if (k < 0) return (over++, -1);
        clips[t][k] = { ...x };
      }
      return k;
    });
    for (let a = s.a; a < s.b; a += SCN_BARS) {
      const mk = S.markers.find(m => m.bar === a);
      const r = newRow('r' + S.nextId++, mk ? mk.name : 'Scene ' + (out.length + 1), Math.min(SCN_BARS, s.b - a));
      r.pick = [...pick];
      out.push(r);
    }
  }
  return { clips, rows: out, over };
}
/** Scene Mode's From the song. */
export async function scenesFromSong() {
  const made = songToRows(),
    list = made.rows;
  if (!list.length) return toast('The song has nothing to make scenes from');
  if (list.length > SCN_MAX) return toast('That would be ' + list.length + ' scenes; the MC-707 holds 128');
  if (
    S.scn &&
    !(await askDlg({
      title: 'Replace the clips and scenes?',
      text:
        'Scene Mode’s clips and scenes are replaced by ' +
        list.length +
        ' scenes made from the song (Undo brings them back).',
      ok: 'Replace'
    }))
  )
    return;
  edit(q => {
    q.rows = list;
    q.clips = made.clips;
    SC.row = 0;
  });
  toast(
    'Made ' +
      made.clips.flat().filter(Boolean).length +
      ' clips and ' +
      list.length +
      ' scenes from the song' +
      (made.over ? ' (some patterns left out: a track holds 16 clips)' : '')
  );
}
/** Scene Mode's To Song Mode: the scenes laid out one after another, replacing the song's clips and markers. True once done. */
export async function scenesToSong() {
  const rs = rows();
  if (!rs.length) return (toast('Add a scene first'), false);
  if (
    S.clips.length &&
    !(await askDlg({
      title: 'Replace the song’s arrangement?',
      text: 'The clips and markers in Song Mode are replaced by the scenes, one after another (Undo brings them back).',
      ok: 'Replace'
    }))
  )
    return false;
  pushUndo();
  S.clips = [];
  S.markers = [];
  /* (the MC-707 clip markers belonged to the old arrangement) */
  S.clipMarks = [];
  UI.sel = null;
  let at = 0;
  const open = Array(8).fill(null);
  const shut = t => {
    if (open[t]) (S.clips.push(open[t].clip), (open[t] = null));
  };
  rs.forEach(r => {
    S.markers.push({ bar: at, name: r.name });
    for (let t = 0; t < 8; t++) {
      /* (an MC-101's 4 tracks only) */
      const c = devOn(t) && r.pick[t] >= 0 ? clipAt(t, r.pick[t]) : null;
      if (open[t] && sameClip(open[t].cell, c)) open[t].clip.len += r.bars;
      else {
        shut(t);
        if (c && S.patterns[c.pat]) {
          const clip = { id: 'c' + S.nextId++, t, start: at, len: r.bars, off: 0, pat: c.pat };
          if (c.tr) clip.tr = c.tr;
          open[t] = { cell: c, clip };
        }
      }
    }
    at += r.bars;
  });
  for (let t = 0; t < 8; t++) shut(t);
  ensureBars(at);
  scheduleSave();
  hooks.renderAll();
  toast('Laid out ' + rs.length + ' scenes (' + at + ' bars) in Song Mode');
  return true;
}
