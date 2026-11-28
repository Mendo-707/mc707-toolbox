// The Kit builder's data: the drum instruments and the INIT KIT record read from your MC-707 system update
// file (zen/zc-factory.js fwDrumSet), the recordings of each instrument made on your MC-707 (kit-record.js),
// and the bytes of a kit and of the audition project.
//
// A kit is the INIT KIT record with its 88 keys' instrument numbers and settings changed, plus a copy of
// each key's instrument (216 bytes from the table), as an MC-707 project keeps it (core/mpj-write.js). The
// MC-707 ignores a new instrument sent over USB, so a kit reaches it in a project file. The audition
// project holds every instrument on some key of some clip of track 1 (88 to a clip), so the app can play
// any of them on the MC-707: select the clip, play the key.
//
// Nothing of Roland's is in the app: the instruments come from the user's own update file, and the
// recordings from the user's own MC-707; both stay in this browser's IndexedDB.
//
// Owns: the 'mc707-kitbuilder' IndexedDB (stores 'set' and 'rec').
import { mpjBlank, mpjFill } from '../core/mpj-write.js';

export const KIT_REC = 0xd00,
  INST_REC = 216,
  KEYS = 88,
  LOW = 21;
const KEY0 = 0xa0,
  KEY_SIZE = 20;
/** The MC-707's 16 pads on a drum track, as its factory kits lay them out: pads 1-8 (top row), then 9-16. */
export const PAD_NOTES = [37, 39, 42, 46, 49, 51, 54, 56, 36, 38, 41, 45, 48, 62, 63, 64];
/** Instruments per audition clip, and the most clips (16 hold 1,408). */
export const PER_CLIP = KEYS;

/* ---------- IndexedDB ---------- */
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((ok, no) => {
    const r = indexedDB.open('mc707-kitbuilder', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('set');
      r.result.createObjectStore('rec');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  dbp.catch(() => (dbp = null));
  return dbp;
}
async function req(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode),
      r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r && 'result' in r ? r.result : undefined);
    t.onerror = () => no(t.error);
  });
}
/** The drum set kept from the update file ({base, table, count, from}), or null. */
export const kbSetGet = () => req('set', 'readonly', s => s.get('set')).then(x => x || null);
export const kbSetPut = set => req('set', 'readwrite', s => s.put(set, 'set'));
/** The folder the browser was given for WAV files (a FileSystemDirectoryHandle), or null. */
export const kbDirGet = () => req('set', 'readonly', s => s.get('dir')).then(x => x || null);
export const kbDirPut = h => req('set', 'readwrite', s => s.put(h, 'dir'));
/** A recording of instrument no: {sr, pcm: Int16Array (mono)}, or null. */
export const kbRecGet = no => req('rec', 'readonly', s => s.get(no)).then(x => x || null);
export const kbRecPut = (no, rec) => req('rec', 'readwrite', s => s.put(rec, no));
/** The instrument numbers that have a recording (one kept as silent by an earlier version is dropped, to be
    recorded again). */
export async function kbRecKeys() {
  const d = await db();
  return new Promise((ok, no) => {
    const out = new Set(),
      t = d.transaction('rec', 'readwrite'),
      r = t.objectStore('rec').openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (!c) return;
      if (c.value && c.value.silent) c.delete();
      else out.add(c.key);
      c.continue();
    };
    t.oncomplete = () => ok(out);
    t.onerror = () => no(t.error);
  });
}
export const kbRecClear = () => req('rec', 'readwrite', s => s.clear());

/* ---------- kits ---------- */
const b64 = u => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
function putName(rec, name) {
  const t = String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  for (let i = 0; i < 16; i++) {
    const c = t.charCodeAt(i);
    rec[i] = c >= 32 && c < 127 ? c : 32;
  }
}
/* table number (0 Off) of Sound List number no (1-716), or 0 when this update file does not have it */
const idxOf = (set, no) => (no > 1 && no - 1 < set.count ? no - 1 : 0);
const s8 = v => (Math.round(v) + 256) & 255;
/**
 * A kit's bytes: {rec, keys} for a project (mpjFill's sounds), and mpj for the sound library (the shape
 * zen/zc-factory.js fwKits gives a factory kit, so Scene Mode, Save as project and the Template builder
 * take it as one).
 * @param {{base:Uint8Array, table:Uint8Array, count:number}} set
 * @param {{note:number, inst:number, level?:number, pan?:number, tune?:number, fine?:number, choke?:number}[]} pads
 *   inst: Sound List number; level 0-127; pan -64..63; rev: reverb send 0-127; tune -24..24 semitones;
 *   fine -50..50 cents; choke 0-31 (a key entry: instrument u16 at 0, level 6, pan 8, reverb send 10, mute
 *   group 11, coarse 13, fine 14, as the factory kits have them: their hats share group 1, toms pan ±20)
 */
export function kitBytes(set, pads, name) {
  const rec = set.base.slice(0, KIT_REC),
    keys = new Uint8Array(KEYS * INST_REC),
    inst = {};
  putName(rec, name || 'MY KIT');
  /* every key Off, then the pads' keys */
  for (let i = 0; i < KEYS; i++) rec[KEY0 + i * KEY_SIZE] = rec[KEY0 + i * KEY_SIZE + 1] = 0;
  for (const p of pads) {
    const i = p.note - LOW;
    if (i < 0 || i >= KEYS) continue;
    const o = KEY0 + i * KEY_SIZE,
      n = idxOf(set, p.inst);
    rec[o] = n & 255;
    rec[o + 1] = n >> 8;
    rec[o + 6] = Math.max(0, Math.min(127, p.level ?? 127));
    rec[o + 8] = s8(Math.max(-64, Math.min(63, p.pan || 0)));
    rec[o + 10] = Math.max(0, Math.min(127, p.rev ?? 60));
    rec[o + 11] = Math.max(0, Math.min(31, p.choke || 0));
    rec[o + 13] = s8(Math.max(-24, Math.min(24, p.tune || 0)));
    rec[o + 14] = s8(Math.max(-50, Math.min(50, p.fine || 0)));
  }
  for (let i = 0; i < KEYS; i++) {
    const n = rec[KEY0 + i * KEY_SIZE] | (rec[KEY0 + i * KEY_SIZE + 1] << 8),
      r = set.table.subarray(n * INST_REC, (n + 1) * INST_REC);
    keys.set(r, i * INST_REC);
    if (!(n in inst)) inst[n] = b64(r);
  }
  return { rec, keys, mpj: { rec: b64(rec), inst } };
}

/* ---------- the audition project ---------- */
/** How many clips the audition project needs. */
export const auditionClips = set => Math.ceil((set.count - 1) / PER_CLIP);
/** Where Sound List instrument no plays in the audition project: {clip 0-15, note}, or null. */
export function auditionAt(set, no) {
  const n = idxOf(set, no);
  if (!n) return null;
  return { clip: Math.floor((n - 1) / PER_CLIP), note: LOW + ((n - 1) % PER_CLIP) };
}
/**
 * The audition project: track 1 a drum track whose clips each hold 88 instruments in turn, on keys A0-C8.
 * @param kinds the 8 tracks' kinds ('drum'/'tone'): track 1 must be a drum track
 */
export async function auditionBytes(set, kinds) {
  const u8 = await mpjBlank(kinds),
    clips = [],
    sounds = [];
  for (let c = 0; c < auditionClips(set); c++) {
    const pads = [];
    for (let i = 0; i < PER_CLIP; i++) {
      const n = c * PER_CLIP + i + 1;
      if (n < set.count) pads.push({ note: LOW + i, inst: n + 1 });
    }
    const name = 'AUDITION ' + (c + 1),
      kit = kitBytes(set, pads, name);
    clips.push({ t: 0, k: c, size: 1, steps: 16, slots: [], name });
    sounds.push({ t: 0, k: c, kind: 'kit', rec: kit.rec, keys: kit.keys });
  }
  mpjFill(u8, {
    name: 'KIT AUDITION',
    bpm: 120,
    clips,
    scenes: [{ bars: 1, pick: [0, -1, -1, -1, -1, -1, -1, -1] }],
    sounds
  });
  return u8;
}
