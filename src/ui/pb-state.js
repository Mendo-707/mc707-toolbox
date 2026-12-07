// Pattern Builder's state: the screen, the shared harmony and tempo (ctx), your settings and seed for each
// kind, the patterns made (and whether you edited them), the band, and an undo history for each kind.
// Patterns are made again when what they depend on changes, unless you edited them by hand.
//
// Owns: PB (saved in localStorage 'mc707-patbuilder'), the per-kind histories.
// Reads: S (the track setup, for which track each kind plays on).
import { S } from '../core/state.js';
import { TRACK_COLORS } from '../core/device.js';
import { kitTrack, toneTracksAll, trackOf } from '../core/tracks.js';
import { PB_TYPES, pbType } from '../library/pb-params.js';
import { pbStyle } from '../library/pb-styles.js';
import { kickSteps, pbFullKit, pbGenerate, pbReroll, settingsFor } from '../library/pb-engine.js';
import { DEV, devOn } from '../core/device.js';

const KEY = 'mc707-patbuilder';
export const DRUMS = ['kit', 'hats', 'perc'];
/** Is t a drum layer (split or a full kit)? */
export const isDrum = t => DRUMS.includes(t) || /^full/.test(t);
/**
 * The drum setup the drums screen makes: 'split' (Main Drums, Hi-Hats and Percussion on three tracks),
 * 'one' (a full kit on one track) or 'three' (three full kits). Your pick in the builder, else the song's.
 */
export function drumSetup() {
  if (DEV === '101') return 'one';
  return PB.drumSetup || (S.oneKit ? 'one' : S.threeKits ? 'three' : 'split');
}
/** The kick the bass locks to: Main Drums, or the (first) full kit. */
export const kickPat = () => (drumSetup() === 'split' ? PB.pats.kit : PB.pats.full1);
/** The drum layers of the setup, top to bottom. */
export const drumLayers = () => ({ split: DRUMS, one: ['full1'], three: ['full1', 'full2', 'full3'] })[drumSetup()];
const fresh = () => {
  const st = pbStyle('dnb');
  return {
    screen: 'pick',
    type: 'bass',
    drumTab: 'kit',
    ctx: {
      style: st[0],
      root: 9,
      mode: st[4],
      prog: st[5].split(' '),
      per: st[6],
      bars: Math.min(8, (st[5].split(' ').length * st[6]) / 16),
      bpm: st[2],
      swing: st[3]
    },
    set: {},
    seed: {},
    pats: {},
    sig: {},
    edited: {},
    mute: {},
    lockLanes: {},
    vLane: {},
    xy: { x: 45, y: 70 },
    band: null,
    withDrums: true,
    withChords: false
  };
};
export const PB = (() => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (x && x.ctx && Array.isArray(x.ctx.prog)) return { ...fresh(), ...x, band: null };
  } catch (e) {}
  return fresh();
})();
export const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...PB, band: null }));
  } catch (e) {}
};
/** The harmony and length every kind is made in. */
export const ctxOf = () => ({ ...PB.ctx });
/** A kind's settings now. */
export const setOf = t => settingsFor(t, PB.ctx.style, PB.set[t]);
/** Change one setting of a kind. */
export function setVal(t, k, v) {
  (PB.set[t] = PB.set[t] || {})[k] = v;
}
/* what a kind's pattern depends on */
const sigOf = t =>
  JSON.stringify([
    PB.ctx.root,
    PB.ctx.mode,
    PB.ctx.prog,
    PB.ctx.per,
    PB.ctx.bars,
    /^full/.test(t) ? 0 : setOf(t),
    PB.seed[t] || 1,
    t === 'bass' && setOf('bass').lock ? kickSteps(kickPat()) : 0,
    isDrum(t) ? PB.xy.y : 0,
    /^full/.test(t) ? [setOf('kit'), setOf('hats'), setOf('perc')] : 0
  ]);

/* ---------- history ---------- */
const H = {};
const hist = t => (H[t] = H[t] || { back: [], fwd: [] });
/* a copy (the roll and grid change notes in place), and for a full kit the kit, hats and perc knobs it is made from */
const setsOf = t => (/^full/.test(t) ? { kit: PB.set.kit, hats: PB.set.hats, perc: PB.set.perc } : { [t]: PB.set[t] });
const snap = t => ({
  notes: PB.pats[t] ? PB.pats[t].map(n => ({ ...n })) : PB.pats[t],
  seed: PB.seed[t],
  edited: !!PB.edited[t],
  set: JSON.stringify(setsOf(t))
});
/** Remember a kind's pattern before it changes (a run of knob moves is one step). */
export function remember(t, merge) {
  const h = hist(t),
    now = Date.now();
  if (merge && h.at && now - h.at < 900) return void (h.at = now);
  if (PB.pats[t]) h.back.push(snap(t));
  if (h.back.length > 50) h.back.shift();
  h.fwd.length = 0;
  h.at = merge ? now : 0;
}
/** Undo (back) or redo a kind's last change. */
export function undo(t, back = true) {
  const h = hist(t),
    from = back ? h.back : h.fwd,
    to = back ? h.fwd : h.back;
  if (!from.length) return false;
  to.push(snap(t));
  const x = from.pop();
  PB.pats[t] = x.notes;
  PB.seed[t] = x.seed;
  PB.edited[t] = x.edited;
  const sets = JSON.parse(x.set);
  for (const k of Object.keys(setsOf(t))) PB.set[k] = sets[k] || {};
  PB.sig[t] = sigOf(t);
  return true;
}
export const canUndo = (t, back = true) => !!hist(t)[back ? 'back' : 'fwd'].length;

/* ---------- making ---------- */
/** Make a kind's pattern again (with a new seed when `idea`), or only when it is out of date. */
export function make(t, idea) {
  if (idea) PB.seed[t] = 1 + Math.floor(Math.random() * 2 ** 30);
  if (!PB.seed[t]) PB.seed[t] = 1;
  const sig = sigOf(t);
  if (!idea && PB.pats[t] && (PB.edited[t] || PB.sig[t] === sig)) return PB.pats[t];
  PB.pats[t] = keepLocked(t, generate(t, PB.seed[t]), PB.pats[t]);
  PB.sig[t] = sigOf(t);
  PB.edited[t] = !!PB.pats[t].some(n => n.lk);
  return PB.pats[t];
}
function generate(t, seed) {
  const kick = t === 'bass' && setOf('bass').lock ? kickSteps(kickPat()) : null,
    ns = /^full/.test(t)
      ? pbFullKit(+t.slice(4), { kit: setOf('kit'), hats: setOf('hats'), perc: setOf('perc') }, ctxOf(), seed)
      : pbGenerate(t, setOf(t), ctxOf(), seed, kick);
  /* the drums' energy (the XY pad's height): every hit softer or harder */
  if (isDrum(t)) {
    const f = 0.62 + (PB.xy.y / 100) * 0.52;
    ns.forEach(n => (n.v = Math.max(1, Math.min(127, Math.round(n.v * f)))));
  }
  return ns;
}
/* locked notes (and a drum layer's locked lanes) come through a new take unchanged */
function keepLocked(t, ns, prev) {
  const lanes = PB.lockLanes[t] || [],
    lk = (prev || []).filter(n => n.lk || lanes.includes(n.n)),
    drum = isDrum(t);
  if (!lk.length) return ns;
  const out = ns.filter(
    n =>
      !lanes.includes(n.n) &&
      !lk.some(k => (drum ? k.n === n.n && Math.floor(k.s) === Math.floor(n.s) : k.s < n.s + n.l && n.s < k.s + k.l))
  );
  return out.concat(lk.map(n => ({ ...n }))).sort((a, b) => a.s - b.s || a.n - b.n);
}
/** New pitches on the same rhythm, or the same pitches on a new rhythm ('pitches' or 'rhythm'). */
export function reroll(t, which) {
  const fresh = generate(t, 1 + Math.floor(Math.random() * 2 ** 30));
  PB.pats[t] = pbReroll(which, make(t), fresh);
  PB.edited[t] = true;
}
/**
 * The drums' XY pad (as Logic's Drummer): x from simple to complex sets the three layers' busy controls,
 * y from soft to loud their energy.
 */
export function applyXY(x, y) {
  PB.xy = { x, y };
  const f = x / 100,
    hats = setOf('hats');
  const put = (t, o) => (PB.set[t] = { ...(PB.set[t] || {}), ...o });
  put('kit', {
    kick: Math.round(15 + f * 70),
    sync: Math.round(f * 60),
    ghost: Math.round(f * 80),
    vary: Math.round(10 + f * 80),
    crash: y > 40
  });
  put('hats', {
    gaps: Math.round(Math.max(0, 50 - f * 60)),
    rolls: Math.round(hats.rolls > 25 ? 20 + f * 70 : f * 20),
    dyn: Math.round(30 + y * 0.5),
    openAmt: Math.round(15 + y * 0.6)
  });
  put('perc', { k1: Math.round(2 + f * 6), k2: Math.round(1 + f * 5), human: Math.round(20 + f * 40) });
}
/** Make the kinds on the screen up to date (the three drum layers together). */
export const makeScreen = () => (PB.screen === 'drums' ? drumLayers().forEach(t => make(t)) : make(PB.type));

/** A pattern as the app keeps one. */
export function patternOf(t, name, notes) {
  const ty = pbType(t);
  return {
    name: name || ty[1],
    type: ty[2],
    bars: PB.ctx.bars,
    notes: (notes || PB.pats[t] || []).map(n => ({ s: n.s, l: n.l, n: n.n, v: n.v })),
    key: ty[2] === 'tone' ? { root: PB.ctx.root, scale: PB.ctx.mode } : null,
    role: ty[2] === 'drum' ? ty[1] : '',
    genre: PB.ctx.style
  };
}
/**
 * The track a kind plays on: the track doing its job, else the kit track or the first tone track, on this
 * device (an MC-101's 4 tracks). -1 when the Track Setup has no track of that type at all (all drums, or
 * all tones): the part can't be placed or played there.
 */
export function trackFor(t) {
  /* full kits: the kit track, or Drums 1, 2 and 3 */
  if (/^full/.test(t)) {
    const drums = S.tracks.map((x, i) => (x.type === 'drum' && devOn(i) ? i : -1)).filter(i => i >= 0),
      k = +t.slice(4);
    return drumSetup() === 'one' ? kitOn() : (drums[k - 1] ?? drums[0] ?? -1);
  }
  const ty = pbType(t),
    tr = trackOf(ty[3]);
  if (tr >= 0 && S.tracks[tr].type === ty[2] && devOn(tr)) return tr;
  if (ty[2] === 'drum') return kitOn();
  /* a part this device has no track for shares the nearest one: the pad the chords' track, the arp the
     lead's (the MC-101 has Bass, Chords and Lead) */
  const near = { pad: 'chords', pluck: 'lead' }[t];
  if (near) {
    const n = trackOf(pbType(near)[3]);
    if (n >= 0 && devOn(n) && S.tracks[n].type === 'tone') return n;
  }
  return toneTracksAll().find(x => devOn(x)) ?? -1;
}
/* the kit track, if it is a drum track on this device; else the first drum track there is (-1: none) */
const kitOn = () => {
  const k = kitTrack();
  if (k >= 0 && devOn(k) && S.tracks[k].type === 'drum') return k;
  return S.tracks.findIndex((x, i) => x && x.type === 'drum' && devOn(i));
};
/** True when a part has no track of its own on this device and shares another part's. */
export const sharesTrack = t => {
  const tr = trackOf(pbType(t)[3]);
  return !/^full/.test(t) && !(tr >= 0 && devOn(tr) && S.tracks[tr].type === pbType(t)[2]);
};
export const colorOf = t => TRACK_COLORS[trackFor(t)] || '#ff5f45';
/** Text on a part's colour: dark on the light colours (yellow, lime, amber), white on the rest. */
export function inkOf(t) {
  const m = /^#?([0-9a-f]{6})$/i.exec(colorOf(t));
  if (!m) return '#fff';
  const v = parseInt(m[1], 16),
    lum = (0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255;
  return lum > 0.6 ? '#1d1600' : '#fff';
}
/** A part's colour and the text on it, as CSS variables. */
export const tcStyle = t => '--tc:' + colorOf(t) + ';--tcInk:' + inkOf(t);
/** The kinds that play on the screen now: the drums (unmuted) and the part, or the band. */
export const TYPES = PB_TYPES.map(x => x[0]);
