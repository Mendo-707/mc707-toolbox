// The Kit builder's sound: hearing a drum instrument, from the app's own recording of it when there is one,
// else on the MC-707 itself (with the audition project loaded: select the instrument's clip on track 1,
// play its key), and the recording pass that plays every instrument on the MC-707 once and records it
// over USB audio, so they can be heard later with no MC-707 connected.
//
// Owns: KR (the recording pass). Reads: S, MIDI, AU.
import { S } from '../core/state.js';
import { AU, ensureAudio } from '../services/synth.js';
import { MIDI, sendMidi } from '../services/midi.js';
import { AUDREC, capAttachOne, capDetach, capOpen } from '../services/audio-capture.js';
import { grabDef } from './grabber.js';
import { auditionAt, kbRecGet, kbRecPut } from './kit-data.js';

/** The recording pass: on, stop (asked to), done of total, made (with sound), silent, cur (the number
    playing), t0 (when it started, ms), peak (the last hit's), error. */
export const KR = { on: false, stop: false, done: 0, total: 0, made: 0, silent: 0, cur: 0, t0: 0, peak: 0, error: '' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* track 1's channel on the MC-707 (the audition project's drum track), and the clip it is on */
const ch = () => Math.max(0, (S.tracks[0].ch || 1) - 1);
let onClip = -1;
/** Forget which audition clip the MC-707 is on (after loading the project again). */
export const kbClipReset = () => (onClip = -1);

/* ---------- hearing an instrument ---------- */
const cache = new Map();
let playing = null;
function bufferOf(rec) {
  const b = AU.ctx.createBuffer(1, rec.pcm.length, rec.sr),
    d = b.getChannelData(0);
  for (let i = 0; i < rec.pcm.length; i++) d[i] = rec.pcm[i] / 32768;
  return b;
}
/** True when the MC-707 can play instruments (it is connected). */
export const kbLive = () => !!MIDI.out;
/** The recording of instrument no, ready to play (cached), or null. */
export async function kbRecOf(no) {
  let rec = cache.get(no);
  if (rec === undefined) {
    rec = await kbRecGet(no).catch(() => null);
    cache.set(no, rec);
  }
  if (!rec || !rec.pcm || !rec.pcm.length) return null;
  ensureAudio();
  if (!rec.buf) rec.buf = bufferOf(rec);
  return rec;
}
/* a small room for the pads' reverb send, made once (a stand-in for the MC-707's reverb, so the setting is
   heard) */
let room = null;
function roomOf(ctx) {
  if (room && room.context === ctx) return room;
  const sec = 1.3,
    n = Math.round(ctx.sampleRate * sec),
    ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
  }
  room = ctx.createConvolver();
  room.buffer = ir;
  const out = ctx.createGain();
  out.gain.value = 0.35;
  room.connect(out).connect(AU.out || ctx.destination);
  return room;
}
/* the voice playing in each choke group, so the next in the group cuts it off as on the MC-707 */
const choked = new Map();
/**
 * Play a recording at time `at` (AudioContext seconds) with a pad's level, pan, tune and choke group.
 * @returns the source node
 */
export function kbVoice(rec, o = {}, at = 0) {
  const ctx = AU.ctx,
    src = ctx.createBufferSource(),
    g = ctx.createGain(),
    p = ctx.createStereoPanner ? ctx.createStereoPanner() : null,
    t = Math.max(ctx.currentTime, at || 0);
  src.buffer = rec.buf;
  src.playbackRate.value = Math.pow(2, ((o.tune || 0) + (o.fine || 0) / 100) / 12);
  const lvl = Math.pow((o.level ?? 127) / 127, 2) * 0.9 * (o.vel ?? 1);
  g.gain.setValueAtTime(lvl, t);
  src.connect(g);
  if (p) {
    p.pan.value = Math.max(-1, Math.min(1, (o.pan || 0) / 64));
    g.connect(p).connect(AU.out || ctx.destination);
  } else g.connect(AU.out || ctx.destination);
  const rev = (o.rev ?? 0) / 127;
  if (rev > 0.01) {
    const send = ctx.createGain();
    send.gain.value = rev * rev;
    g.connect(send).connect(roomOf(ctx));
  }
  if (o.choke) {
    const was = choked.get(o.choke);
    if (was && was.end > t) {
      was.g.gain.setValueAtTime(was.lvl, t);
      was.g.gain.linearRampToValueAtTime(0, t + 0.01);
    }
    choked.set(o.choke, { g, lvl, end: t + rec.buf.duration });
  }
  src.start(t);
  return src;
}
/**
 * Play Sound List instrument no: its recording, or on the MC-707 (audition project). Level 0-127 and tune
 * in semitones shape a recording as they will the kit. Resolves to 'rec', 'mc' or '' (nothing to play).
 * o.mono: stop the one heard before (browsing the list); pads play over each other.
 */
export async function kbPlay(set, no, o = {}) {
  ensureAudio();
  const rec = await kbRecOf(no);
  if (rec) {
    if (o.mono && playing) playing.stop();
    const src = kbVoice(rec, o);
    if (o.mono) playing = src;
    return 'rec';
  }
  if (!kbLive() || !set) return '';
  const at = auditionAt(set, no);
  if (!at) return '';
  await mcHit(at, o.level ?? 110);
  return 'mc';
}
/* select the audition clip if need be (the MC-707 takes a moment to load a kit), then the key */
async function mcHit(at, vel) {
  const c = ch();
  if (onClip !== at.clip) {
    sendMidi([0xc0 | c, at.clip]);
    onClip = at.clip;
    await sleep(350);
  }
  const t = AU.ctx.currentTime + 0.03;
  sendMidi([0x90 | c, at.note, Math.max(1, Math.min(127, vel))], t);
  sendMidi([0x80 | c, at.note, 0], t + 0.12);
  return t;
}
/** A recording was made or cleared: forget the cached copies. */
export const kbCacheClear = () => cache.clear();

/* ---------- the recording pass ---------- */
const MAX_S = 2.5,
  TAIL_S = 0.25;
/* the part of the recording that is the instrument: from its first sound to where it has died away */
export function trimHit(mono, sr) {
  let peak = 0;
  for (let i = 0; i < mono.length; i++) peak = Math.max(peak, Math.abs(mono[i]));
  if (peak < 0.002) return null;
  const on = peak * 0.05;
  let a = 0;
  while (a < mono.length && Math.abs(mono[a]) < on) a++;
  a = Math.max(0, a - Math.round(sr * 0.002));
  /* the end: the last 10 ms window louder than -60 dB of the peak */
  const w = Math.round(sr * 0.01),
    quiet = peak * 0.001;
  let end = a;
  for (let i = a; i + w <= mono.length; i += w) {
    let m = 0;
    for (let j = i; j < i + w; j++) m = Math.max(m, Math.abs(mono[j]));
    if (m > quiet) end = i + w;
  }
  end = Math.min(mono.length, end, a + Math.round(sr * MAX_S));
  const out = new Int16Array(end - a),
    fade = Math.min(out.length, Math.round(sr * 0.005)),
    gain = Math.min(1, 0.7 / peak);
  for (let i = 0; i < out.length; i++) {
    const f = i >= out.length - fade ? (out.length - i) / fade : 1;
    out[i] = Math.max(-32767, Math.min(32767, Math.round(mono[a + i] * gain * f * 32767)));
  }
  return out;
}
/**
 * Play every instrument of the audition project on the MC-707 and record it (track 1's USB channels, or
 * the mix). list: Sound List numbers; skip: those already recorded. progress() runs as it goes.
 * @returns {Promise<{made:number, silent:number, error?:string}>}
 */
export async function kbRecordAll(set, list, progress) {
  if (KR.on) return { made: 0, silent: 0, error: 'Already recording' };
  if (!kbLive()) return { made: 0, silent: 0, error: 'Connect the MC-707 first' };
  ensureAudio();
  const def = grabDef('t0') || grabDef('mix');
  if (!def) return { made: 0, silent: 0, error: 'Set up the MC-707’s USB audio in Audio first' };
  try {
    if (def.cap !== 'pv' && !AUDREC.caps[def.cap]) await capOpen(def.cap);
  } catch (e) {
    return { made: 0, silent: 0, error: (e && e.message) || 'Could not open the audio input' };
  }
  const sr = AU.ctx.sampleRate;
  let buf = null,
    got = 0,
    from = 0,
    loud = -1;
  const sk = {
    cap: def.cap,
    l: def.l,
    r: def.r,
    feed(L, R, n) {
      if (!buf) return;
      let a = 0;
      if (from > 0) {
        a = Math.min(n, from);
        from -= a;
      }
      for (let i = a; i < n && got < buf.length; i++) {
        const x = (L[i] + R[i]) / 2;
        if (x > 0.002 || x < -0.002) loud = got;
        buf[got++] = x;
      }
    }
  };
  AUDREC.sinks.push(sk);
  capAttachOne(def.cap);
  Object.assign(KR, {
    on: true,
    stop: false,
    done: 0,
    total: list.length,
    made: 0,
    silent: 0,
    cur: 0,
    peak: 0,
    error: ''
  });
  KR.t0 = Date.now();
  if (progress) progress();
  let made = 0,
    silent = 0;
  try {
    for (const no of list) {
      if (KR.stop) break;
      const at = auditionAt(set, no);
      if (!at) continue;
      KR.cur = no;
      if (progress) progress();
      buf = null;
      const t = await mcHit(at, 110);
      /* collect from just before the note, for the longest a hit may ring */
      buf = new Float32Array(Math.round(sr * (MAX_S + TAIL_S + 0.1)));
      got = 0;
      loud = -1;
      from = Math.max(0, Math.round((t - AU.ctx.currentTime - 0.01) * sr));
      /* until it has died away (a quarter second of quiet), or nothing came at all */
      /* (and never longer than the hit could ring: a capture that stopped sending would wait for ever) */
      const until = performance.now() + (MAX_S + TAIL_S + 2) * 1000;
      while (got < buf.length && !KR.stop && performance.now() < until) {
        await sleep(50);
        if (loud >= 0 ? got - loud > sr * TAIL_S : got > sr * 0.8) break;
      }
      const pcm = trimHit(buf.subarray(0, got), sr);
      let pk = 0;
      for (let i = 0; i < got; i++) pk = Math.max(pk, Math.abs(buf[i]));
      KR.peak = pk;
      /* (a silent one is not kept: the next pass tries it again) */
      if (pcm) {
        await kbRecPut(no, { sr, pcm });
        cache.delete(no);
        made++;
      } else silent++;
      Object.assign(KR, { made, silent });
      KR.done++;
      if (progress) progress(pcm ? no : 0);
      /* nothing at all from the first ones: the wrong project, or no audio coming in */
      if (!made && silent >= 8) {
        KR.error =
          'Nothing came in from the MC-707. Check KIT AUDITION is loaded, track 1 is not muted, and the USB audio is set up in Audio.';
        break;
      }
    }
  } finally {
    buf = null;
    AUDREC.sinks = AUDREC.sinks.filter(x => x !== sk);
    if (!AUDREC.sinks.length && !AUDREC.on && !AUDREC.metering) capDetach();
    KR.on = false;
    if (progress) progress();
  }
  return { made, silent, error: KR.error || undefined };
}
