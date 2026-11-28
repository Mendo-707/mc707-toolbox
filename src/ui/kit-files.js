// The Kit builder's recordings as WAV files: each instrument the recording pass records can also go into a
// folder you choose, one sub-folder per group ("Kicks/017 Concert BD 2.wav"), and the ones already recorded
// can be saved there at any time. In the Windows app the folder is chosen like the Recordings folder (by
// default Documents/MC-707 Toolbox/Drum Instruments); in a browser that can, you pick one and the browser
// remembers it; elsewhere they download as one .zip.
//
// The files are recordings of your own MC-707, for your own use; nothing is shared.
//
// Owns: localStorage 'mc707-kit-wav' ('1': save each recording as a WAV too).
import { toast } from '../core/dom.js';
import { HOST } from '../core/state.js';
import { makeZip2 } from '../services/audio-files.js';
import { CRC_T } from '../core/crc.js';
import { saveFile } from '../song/export.js';
import { drumInst } from '../zen/zc-drum-insts.js';
import { groupOf } from './kit-browser.js';
import { kbDirGet, kbDirPut, kbRecGet } from './kit-data.js';

export const KF = {
  on: (() => {
    try {
      return localStorage.getItem('mc707-kit-wav') === '1';
    } catch (e) {
      return false;
    }
  })(),
  dir: null
};
/** Save each new recording as a WAV file too (on/off). */
export function kfSetOn(on) {
  KF.on = !!on;
  try {
    localStorage.setItem('mc707-kit-wav', on ? '1' : '0');
  } catch (e) {}
}
/** How files get out here: 'app' (the Windows app's folder), 'dir' (a folder the browser may write), 'zip'. */
export const kfMode = () => (HOST && HOST.saveRecording ? 'app' : window.showDirectoryPicker ? 'dir' : 'zip');

/** A recording as a 16-bit mono WAV. */
export function wavOf(rec) {
  const n = rec.pcm.length,
    b = new ArrayBuffer(44 + n * 2),
    v = new DataView(b),
    str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rec.sr, true);
  v.setUint32(28, rec.sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  new Int16Array(b, 44).set(rec.pcm);
  return new Uint8Array(b);
}
const crc32 = u => {
  let c = 0xffffffff;
  for (let i = 0; i < u.length; i++) c = CRC_T[(c ^ u[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
/** "Kicks/017 Concert BD 2.wav" */
export function wavName(no) {
  const x = drumInst(no);
  return groupOf(x) + '/' + String(no).padStart(3, '0') + ' ' + x.name.replace(/[^\w.\- &']+/g, '-').trim() + '.wav';
}

/** Where the files go, in words ('' when not chosen yet). */
export async function kfWhere() {
  if (kfMode() === 'app') return HOST.folderPath ? await HOST.folderPath('drums').catch(() => '') : 'Drum Instruments';
  if (kfMode() === 'dir') {
    KF.dir = KF.dir || (await kbDirGet().catch(() => null));
    return KF.dir ? KF.dir.name : '';
  }
  return 'a .zip in your downloads';
}
/** Choose the folder. True once chosen. */
export async function kfChoose() {
  if (kfMode() === 'app') return !!(HOST.chooseFolder && (await HOST.chooseFolder('drums')));
  if (kfMode() !== 'dir') return false;
  try {
    KF.dir = await window.showDirectoryPicker({ id: 'mc707-drums', mode: 'readwrite' });
    await kbDirPut(KF.dir);
    return true;
  } catch (e) {
    return false;
  }
}
/** Open the folder (the Windows app). */
export const kfOpen = () =>
  HOST && HOST.openFolder && HOST.openFolder('drums').catch(() => toast('Could not open the folder'));
/* the browser may write to the folder (asked once per visit, from a click) */
async function canWrite(ask) {
  if (!KF.dir) KF.dir = await kbDirGet().catch(() => null);
  if (!KF.dir) return ask ? kfChoose() : false;
  const opts = { mode: 'readwrite' };
  if ((await KF.dir.queryPermission(opts)) === 'granted') return true;
  return ask ? (await KF.dir.requestPermission(opts)) === 'granted' : false;
}
/** Ready to write as recordings come in: call from the click that starts the pass. */
export async function kfReady() {
  if (!KF.on || kfMode() !== 'dir') return true;
  return canWrite(true);
}
/** Write these recordings ({no, rec}[]) to the folder. Returns how many were written. */
export async function kfWrite(items) {
  const files = items
    .filter(x => x.rec && x.rec.pcm && x.rec.pcm.length)
    .map(x => ({ name: wavName(x.no), data: wavOf(x.rec) }));
  if (!files.length) return 0;
  if (kfMode() === 'app') {
    await HOST.saveRecording(files, '', 'drums');
    return files.length;
  }
  if (kfMode() === 'dir') {
    if (!(await canWrite(false))) return 0;
    for (const f of files) {
      const [sub, name] = f.name.split('/');
      const d = await KF.dir.getDirectoryHandle(sub, { create: true }),
        w = await (await d.getFileHandle(name, { create: true })).createWritable();
      await w.write(f.data);
      await w.close();
    }
    return files.length;
  }
  return 0;
}
/** Save every recording made so far (numbers in recorded) as WAV files: to the folder, or one .zip. */
export async function kfSaveAll(recorded) {
  const items = [];
  for (const no of [...recorded].sort((a, b) => a - b)) items.push({ no, rec: await kbRecGet(no) });
  if (!items.length) return void toast('Nothing recorded yet');
  if (kfMode() === 'zip') {
    const zip = makeZip2(
      items
        .filter(x => x.rec)
        .map(x => {
          const data = wavOf(x.rec);
          return { name: wavName(x.no), blob: new Blob([data]), size: data.length, crc: crc32(data) };
        })
    );
    if (await saveFile('MC-707 drum instruments.zip', zip)) toast('Saved ' + items.length + ' WAV files in a .zip');
    return;
  }
  if (kfMode() === 'dir' && !(await canWrite(true))) return;
  try {
    const n = await kfWrite(items);
    toast('Saved ' + n + ' WAV files to ' + ((await kfWhere()) || 'the folder'));
  } catch (e) {
    toast('Could not save the files: ' + ((e && e.message) || e));
  }
}
