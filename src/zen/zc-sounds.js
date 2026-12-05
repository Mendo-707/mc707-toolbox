// The sound library behind the ZenCore editor's Sound browser: tones and kits you save or grab from the
// MC-707, each with a name, an instrument type, genre tags and a favourite star. Kept in this browser's
// IndexedDB (room for thousands; only the values that differ from Roland's initial sound are stored),
// with a backup file to export and import. The older My sounds list moves in on first use.
//
// Your own sounds can sit in folders you make (an entry's folder; the names are kept apart too, so an
// empty folder stays).
//
// Owns: ZS (the library in memory), the 'mc707-sounds' IndexedDB, localStorage 'mc707-zen-favs',
// 'mc707-zen-ratings' (0-3 stars by id; a rated sound is a favourite) and 'mc707-zen-folders'.
// Reads: localStorage 'mc707-zen' (My sounds, once).
import { ZC_CATEGORIES } from './zc-data.js';
import { newSound, soundFrom } from './zc-tone.js';

export const ZS = { list: [], ready: false, favs: new Set(), rate: {} };
/** Instrument types: [id, label, ZenCore categories, words in a name]. */
export const TYPES = [
  [
    'keys',
    'Piano and keys',
    [
      'Ac.Piano',
      'Pop-Piano',
      'E.Grand Piano',
      'E.Piano1',
      'E.Piano2',
      'Harpsichord',
      'Clav',
      'Celesta',
      'Synth PolyKey'
    ],
    /piano|\bep\b|keys|rhodes|wurl|clav/i
  ],
  ['organ', 'Organ', ['E.Organ', 'Pipe Organ', 'Reed Organ', 'Accordion', 'Harmonica'], /organ|accord/i],
  ['bell', 'Bells and mallets', ['Bell', 'Mallet', 'Synth BellPad'], /bell|mallet|marimba|vibe|kalimba|glock/i],
  ['guitar', 'Guitar and plucked', ['Ac.Guitar', 'E.Guitar', 'Dist.Guitar', 'Plucked/Stroke'], /guitar|gtr|harp\b/i],
  ['bass', 'Bass', ['Ac.Bass', 'E.Bass', 'Synth Bass'], /bass|\bbs\b|sub\b|808|reese|wobble/i],
  [
    'strings',
    'Strings and orchestra',
    ['Solo Strings', 'Ensemble Strs', 'Orchestral'],
    /string|\bstr\b|orch|cello|violin/i
  ],
  [
    'brass',
    'Brass, wind and stabs',
    ['Solo Brass', 'Ensemble Brass', 'Wind', 'Flute', 'Sax', 'Recorder', 'Synth Brass', 'Hit'],
    /brass|horn|sax|flute|stab|hit\b/i
  ],
  ['vox', 'Voices', ['Vox/Choir', 'Scat'], /vox|choir|voice|vocal/i],
  ['lead', 'Synth lead', ['Synth Lead'], /lead|\bld\b|hoover|sync|saw/i],
  ['pad', 'Pads', ['Synth Pad/Str'], /pad|warm|atmos/i],
  [
    'pluck',
    'Plucks, sequences and arps',
    ['Synth Seq/Pop', 'Pulsating', 'Phrase', 'Beat&Groove'],
    /pluck|seq|arp|step/i
  ],
  ['fx', 'Effects', ['Synth FX', 'Sound FX'], /\bfx\b|noise|riser|zap|sweep/i],
  ['drums', 'Drums and kits', ['Drums', 'Percussion'], /kick|snare|drum|perc|kit\b|hat\b/i],
  ['other', 'Other', [], null]
];
export const TYPE_LABEL = Object.fromEntries(TYPES.map(([id, l]) => [id, l]));
/** Genre tags offered in the browser (you can type your own too). */
export const GENRE_TAGS = [
  'House',
  'Techno',
  'Trance',
  'DnB',
  'Dubstep',
  'Hip hop',
  'Trap',
  'Lo-fi',
  'Big beat',
  'Electro',
  'Garage',
  'Synthwave',
  'Pop',
  'Funk',
  'Ambient',
  'Cinematic',
  'Metal',
  'Punk'
];

/** The instrument type of a sound: from its ZenCore category, else from words in its name. */
export function typeOf(snd, name) {
  if (snd.kind === 'kit') return 'drums';
  const cat = ZC_CATEGORIES[snd.v['CMN.CATEGORY'] | 0];
  for (const [id, , cats] of TYPES) if (cats.includes(cat)) return id;
  const n = name || snd.v['CMN.NAME'] || '';
  for (const [id, , , re] of TYPES) if (re && re.test(n)) return id;
  return 'other';
}

/* ---- storing only what differs from the initial sound ---- */
const INIT = {};
const init = kind => INIT[kind] || (INIT[kind] = newSound(kind));
export function diffOf(snd) {
  const d = {},
    i = init(snd.kind).v;
  for (const k in snd.v) if (snd.v[k] !== i[k]) d[k] = snd.v[k];
  return d;
}
/** A fingerprint of a sound's values, to spot one that is already in the library. */
export function hashOf(kind, d) {
  const s =
    kind +
    JSON.stringify(
      Object.keys(d)
        .sort()
        .map(k => [k, d[k]])
    );
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}
/** The sound of a library entry. */
export const soundOf = e => soundFrom({ zencore: 1, kind: e.kind, v: e.d });

/* ---- IndexedDB, with this browser session's memory as a fallback ---- */
let dbP = null;
function db() {
  if (!dbP)
    dbP = new Promise(res => {
      try {
        const r = indexedDB.open('mc707-sounds', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('sounds', { keyPath: 'id' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) {
        res(null);
      }
    });
  return dbP;
}
async function tx(mode, fn) {
  const d = await db();
  if (!d) return null;
  return new Promise(res => {
    try {
      const t = d.transaction('sounds', mode),
        out = fn(t.objectStore('sounds'));
      t.oncomplete = () => res(out && 'result' in out ? out.result : true);
      t.onerror = t.onabort = () => res(null);
    } catch (e) {
      res(null);
    }
  });
}
const saveFavs = () => {
  try {
    localStorage.setItem('mc707-zen-favs', JSON.stringify([...ZS.favs]));
    localStorage.setItem('mc707-zen-ratings', JSON.stringify(ZS.rate));
  } catch (e) {}
};
/** A sound's star rating, 0-3 (a favourite starred before ratings counts as 3). */
export const ratingOf = id => ZS.rate[id] || (ZS.favs.has(id) ? 3 : 0);
/** Rate a sound 0-3 stars; rated sounds are the favourites. */
export function setRating(id, n) {
  if (n > 0) {
    ZS.rate[id] = n;
    ZS.favs.add(id);
  } else {
    delete ZS.rate[id];
    ZS.favs.delete(id);
  }
  saveFavs();
}

/** Load the library (once), moving the older My sounds in. */
export async function soundsLoad() {
  if (ZS.ready) return ZS.list;
  try {
    ZS.favs = new Set(JSON.parse(localStorage.getItem('mc707-zen-favs') || '[]'));
    ZS.rate = JSON.parse(localStorage.getItem('mc707-zen-ratings') || '{}') || {};
  } catch (e) {}
  const all = (await tx('readonly', s => s.getAll())) || [];
  ZS.list = all.filter(e => e && e.id && e.d).sort((a, b) => b.at - a.at);
  ZS.ready = true;
  try {
    const old = JSON.parse(localStorage.getItem('mc707-zen') || '{}');
    if (Array.isArray(old.lib) && old.lib.length && !localStorage.getItem('mc707-zen-moved')) {
      for (const o of old.lib.slice().reverse()) {
        const s = soundFrom(o.s);
        if (s) await soundAdd(s, { name: o.s.name, src: 'mine', at: o.at });
      }
      localStorage.setItem('mc707-zen-moved', '1');
    }
  } catch (e) {}
  return ZS.list;
}
/**
 * Add a sound. Returns the entry, or null when the same sound is already in the library (dup) or it
 * could not be stored. With mine (a save asked for), only the same sound under the same name in My
 * sounds counts as already there.
 * @param {object} snd
 * @param {{name?:string,type?:string,tags?:string[],src?:string,at?:number,mine?:boolean,folder?:string}} meta
 */
export async function soundAdd(snd, meta = {}) {
  const d = diffOf(snd),
    h = hashOf(snd.kind, d);
  const name = (meta.name || snd.v['CMN.NAME'] || snd.v['KCMN.NAME'] || 'Untitled').trim();
  /* a sound already in the library is skipped (grabbing, importing); a save you ask for (meta.mine)
     only skips one already in the same place in My sounds under the same name */
  const folder = (meta.folder || '').trim();
  const same = e => e.src === 'mine' && e.name === name && (e.folder || '') === folder;
  if (ZS.list.some(e => e.h === h && (!meta.mine || same(e)))) return null;
  const e = {
    id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    at: meta.at || Date.now(),
    kind: snd.kind,
    name,
    type: meta.type || typeOf(snd, name),
    tags: meta.tags || [],
    src: meta.src || 'mine',
    ...(folder ? { folder } : {}),
    h,
    d
  };
  await tx('readwrite', s => s.put(e));
  ZS.list.unshift(e);
  return e;
}
/**
 * Add many sounds in one go (one store write): [{snd, name, src, bank?, no?, mpj?}] (bank and no: a factory
 * tone's bank letter and number; folder: one of your folders; mpj: a factory kit's bytes). Sounds already in the library (or, with among,
 * among the sounds it picks) are skipped. Returns how many were added.
 */
export async function soundAddMany(items, among = null) {
  /* among: only the sounds a new one may already be (a folder's); every sound in the library otherwise */
  const seen = new Set((among ? ZS.list.filter(among) : ZS.list).map(e => e.h)),
    at = Date.now(),
    add = [];
  items.forEach(({ snd, name, src, bank, no, folder, mpj }, i) => {
    const d = diffOf(snd),
      h = hashOf(snd.kind, d);
    if (seen.has(h)) return;
    seen.add(h);
    const nm = (name || snd.v['CMN.NAME'] || snd.v['KCMN.NAME'] || 'Untitled').trim();
    add.push({
      id: 's' + at.toString(36) + '_' + i.toString(36),
      at: at - i,
      kind: snd.kind,
      name: nm,
      type: typeOf(snd, nm),
      tags: [],
      src: src || 'mine',
      ...(bank ? { bank, no } : {}),
      ...(folder ? { folder } : {}),
      /* a factory kit's bytes for MC-707 project files (zc-factory.js fwKits) */
      ...(mpj ? { mpj } : {}),
      h,
      d
    });
  });
  await tx('readwrite', s => add.forEach(e => s.put(e)));
  ZS.list = [...ZS.list, ...add].sort((a, b) => b.at - a.at);
  return add.length;
}
/** Remove the sounds gone(e) picks. Returns how many went. */
export async function soundsRemoveWhere(gone) {
  const out = ZS.list.filter(gone);
  ZS.list = ZS.list.filter(e => !gone(e));
  await tx('readwrite', s => out.forEach(e => s.delete(e.id)));
  return out.length;
}
/** Remove every sound from one source ('factory', say). Returns how many went. */
export async function soundsRemoveSrc(src) {
  const gone = ZS.list.filter(e => e.src === src);
  ZS.list = ZS.list.filter(e => e.src !== src);
  await tx('readwrite', s => gone.forEach(e => s.delete(e.id)));
  return gone.length;
}
export async function soundUpdate(id, patch) {
  const e = ZS.list.find(x => x.id === id);
  if (!e) return;
  Object.assign(e, patch);
  await tx('readwrite', s => s.put(e));
}
/** Change several entries at once (fn changes each) in one store write. Returns how many. */
export async function soundsUpdate(ids, fn) {
  const want = new Set(ids),
    hit = ZS.list.filter(e => want.has(e.id));
  hit.forEach(fn);
  await tx('readwrite', s => hit.forEach(e => s.put(e)));
  return hit.length;
}
/** Set a library tone's ZenCore category (by name), as the MC-707 shows it once loaded. */
export function setCategoryOf(e, cat) {
  const n = Math.max(0, ZC_CATEGORIES.indexOf(cat));
  if (n === init('tone').v['CMN.CATEGORY']) delete e.d['CMN.CATEGORY'];
  else e.d['CMN.CATEGORY'] = n;
  e.h = hashOf(e.kind, e.d);
  delete e.cat;
}

/* ---- your folders ---- */
const FKEY = 'mc707-zen-folders';
function storedFolders() {
  try {
    const a = JSON.parse(localStorage.getItem(FKEY) || '[]');
    return Array.isArray(a) ? a.filter(x => typeof x === 'string' && x) : [];
  } catch (e) {
    return [];
  }
}
function keepFolders(a) {
  try {
    localStorage.setItem(FKEY, JSON.stringify([...new Set(a)]));
  } catch (e) {}
}
/** Your folders, by name (the kept ones and any an entry is in). */
export const folderList = () =>
  [...new Set([...storedFolders(), ...ZS.list.map(e => e.folder).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
/** Make a folder. Returns its name ('' for none). */
export function folderAdd(name) {
  name = String(name || '')
    .trim()
    .slice(0, 30);
  if (name) keepFolders([...storedFolders(), name]);
  return name;
}
/** Rename a folder (its sounds go with it). */
export async function folderRename(from, to) {
  to = String(to || '')
    .trim()
    .slice(0, 30);
  if (!to || to === from) return;
  keepFolders([...storedFolders().filter(x => x !== from), to]);
  await soundsUpdate(
    ZS.list.filter(e => e.folder === from).map(e => e.id),
    e => (e.folder = to)
  );
}
/** Remove a folder; its sounds go back to My sounds. Returns how many it held. */
export async function folderDelete(name) {
  keepFolders(storedFolders().filter(x => x !== name));
  return soundsUpdate(
    ZS.list.filter(e => e.folder === name).map(e => e.id),
    e => delete e.folder
  );
}

export async function soundDelete(id) {
  ZS.list = ZS.list.filter(x => x.id !== id);
  ZS.favs.delete(id);
  delete ZS.rate[id];
  saveFavs();
  await tx('readwrite', s => s.delete(id));
}
/** Star or unstar (library entries and starters alike, by id). */
export function toggleFav(id) {
  setRating(id, ZS.favs.has(id) ? 0 : 3);
}
/** The whole library as a backup file's JSON (without the factory tones: those come from your own update file). */
export const libraryJSON = () =>
  JSON.stringify({
    app: 'mc707-toolbox',
    sounds: 1,
    favs: [...ZS.favs],
    ratings: ZS.rate,
    folders: folderList(),
    list: ZS.list.filter(e => e.src !== 'factory').map(({ h, cat, ...e }) => e)
  });
/** Add the sounds from a backup file. Returns {added, same}. */
export async function libraryImport(text) {
  const o = JSON.parse(text);
  if (!o || o.sounds !== 1 || !Array.isArray(o.list)) throw new Error('not a sound library');
  let added = 0,
    same = 0;
  if (Array.isArray(o.folders)) o.folders.forEach(f => typeof f === 'string' && folderAdd(f));
  for (const e of o.list.slice().reverse()) {
    const s = soundOf(e || {});
    if (!s) continue;
    const r = await soundAdd(s, {
      name: e.name,
      type: e.type,
      tags: Array.isArray(e.tags) ? e.tags : [],
      src: e.src,
      at: e.at,
      folder: typeof e.folder === 'string' ? e.folder : '',
      /* your own sounds: the same sound kept under another name or folder is its own entry */
      mine: !e.src || e.src === 'mine'
    });
    const n = (o.ratings && o.ratings[e.id]) || ((o.favs || []).includes(e.id) ? 3 : 0);
    if (r) {
      added++;
      if (n) setRating(r.id, n);
    } else {
      same++;
      /* already here (a starter or factory sound, say): its stars come over if it has none yet */
      const h = hashOf(s.kind, diffOf(s)),
        have = ZS.list.find(x => x.h === h);
      if (n && have && !ratingOf(have.id)) setRating(have.id, n);
    }
  }
  saveFavs();
  return { added, same };
}
