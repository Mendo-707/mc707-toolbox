// The Kit builder's "Try a beat": a short groove looped on the kit being built, from the app's recordings
// of the instruments, so a kit can be judged playing, not one hit at a time. The grooves name pads by job
// (the MC-707's layout: kick on pad 9, snare 10, clap 2, closed hat 3, open hat 4...), so they play whatever
// is on those pads; a pad with no recording stays quiet.
//
// Owns: KBEAT (the groove playing). Reads: AU.
import { AU, ensureAudio } from '../services/synth.js';
import { kbRecOf, kbVoice } from './kit-record.js';

/* 16 steps a bar; each line: pad number (1-16) and its steps (x loud, o soft, . rest) */
export const GROOVES = {
  house: {
    name: 'House',
    bpm: 124,
    bars: 1,
    lines: [
      [9, 'x...x...x...x...'],
      [2, '....x.......x...'],
      [3, 'x.o.x.o.x.o.x.oo'],
      [4, '..x...x...x...x.'],
      [6, '..............o.']
    ]
  },
  hiphop: {
    name: 'Hip hop',
    bpm: 90,
    bars: 1,
    lines: [
      [9, 'x.....x...x.....'],
      [10, '....x.......x...'],
      [3, 'x.x.x.x.x.x.x.xo'],
      [1, '.......o.....o..']
    ]
  },
  dnb: {
    name: 'Drum and bass',
    bpm: 172,
    bars: 2,
    lines: [
      [9, 'x.........x.....' + '..x.......x.....'],
      [10, '....x.......x...' + '....x..o....x...'],
      [3, 'x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.xox.'],
      [5, 'x...............' + '................']
    ]
  },
  trap: {
    name: 'Trap',
    bpm: 140,
    bars: 1,
    lines: [
      [9, 'x......x..x.....'],
      [2, '........x.......'],
      [3, 'x.x.x.xxx.x.xxxx'],
      [4, '..............x.']
    ]
  },
  toms: {
    name: 'Fill (toms)',
    bpm: 110,
    bars: 1,
    lines: [
      [9, 'x...............'],
      [13, 'x.x.x...........'],
      [12, '......x.x.x.....'],
      [11, '............x.x.'],
      [5, '...............x']
    ]
  }
};
export const KBEAT = { on: '', timer: 0, next: 0, step: 0 };

/** Stop the groove. */
export function beatStop() {
  clearInterval(KBEAT.timer);
  KBEAT.on = '';
  /* (a groove still loading its recordings will not start) */
  KBEAT.gen = (KBEAT.gen || 0) + 1;
}
/**
 * Loop groove id on the pads (pads(): the kit's 16 pads, read each step so changes are heard at once).
 * @returns {Promise<number>} how many of the groove's pads have a recording (0: nothing to hear)
 */
export async function beatPlay(id, pads) {
  beatStop();
  const gen = KBEAT.gen,
    g = GROOVES[id];
  if (!g) return 0;
  ensureAudio();
  /* the recordings the groove needs, loaded before it starts */
  const recs = new Map();
  for (const [pad] of g.lines) {
    const p = pads()[pad - 1];
    if (p && p.inst > 1 && !recs.has(p.inst)) recs.set(p.inst, await kbRecOf(p.inst));
  }
  /* stopped, closed or another groove asked for while these loaded */
  if (gen !== KBEAT.gen) return 0;
  const heard = g.lines.filter(([pad]) => recs.get(pads()[pad - 1].inst)).length;
  if (!heard) return 0;
  const steps = g.bars * 16,
    dur = 60 / g.bpm / 4;
  Object.assign(KBEAT, { on: id, next: AU.ctx.currentTime + 0.08, step: 0 });
  const tick = async () => {
    const now = AU.ctx.currentTime;
    while (KBEAT.next < now + 0.12) {
      const s = KBEAT.step % steps,
        swing = s % 2 ? dur * 0.08 : 0;
      for (const [pad, line] of g.lines) {
        const c = line[s];
        if (c === '.') continue;
        const p = pads()[pad - 1];
        if (!p || p.inst <= 1) continue;
        let rec = recs.get(p.inst);
        /* a pad changed while it plays: its recording is fetched for the next time round */
        if (rec === undefined) kbRecOf(p.inst).then(r => recs.set(p.inst, r));
        if (rec) kbVoice(rec, { ...p, vel: c === 'x' ? 1 : 0.55 }, KBEAT.next + swing);
      }
      KBEAT.step++;
      KBEAT.next += dur;
    }
  };
  tick();
  KBEAT.timer = setInterval(tick, 25);
  return heard;
}
