// Pattern Builder theory: modes and what they feel like, chords written as roman numerals in the mode
// (i, VI, bVII, iv, V/V, ii°7, IVsus4 …), progressions made from functional harmony (tonic, pre-dominant,
// dominant) with colours (borrowed chords, secondary dominants, a pedal), substitutions for a chord, voice
// leading (each chord voiced as close to the last as it can be), and reading the chords a part implies.
//
// Numerals count from the major scale, as in most harmony books: in a minor key the chords are i, ii°, bIII,
// iv, v, bVI, bVII. A chord here is {r: root as semitones above the key's root, iv: intervals above its
// root, sym: the numeral}.
// Pure functions: nothing is kept.
import { NOTE_NAMES, SCALES } from '../core/theory.js';

/** The modes offered: [scale name in SCALES, label, what it feels like]. */
export const MODES = [
  ['minor', 'Minor', 'Dark, serious, the home of DnB and techno'],
  ['major', 'Major', 'Bright, open, resolved'],
  ['dorian', 'Dorian', 'Minor with a hopeful raised 6th: soul, house, funk'],
  ['phrygian', 'Phrygian', 'Minor with a menacing flat 2nd: metal, dark techno'],
  ['mixolydian', 'Mixolydian', 'Major with a bluesy flat 7th: rock, funk'],
  ['lydian', 'Lydian', 'Major with a floating raised 4th: dreamy, cinematic'],
  ['harmonic minor', 'Harmonic Minor', 'Minor with a pulling leading note: drama, trance'],
  ['melodic minor', 'Melodic Minor', 'Smooth minor with major 6th and 7th: jazz, neo-soul'],
  ['phrygian dominant', 'Phrygian Dominant', 'Exotic, Middle-Eastern: flat 2nd and major 3rd'],
  ['hungarian minor', 'Hungarian Minor', 'Gypsy minor with two leading notes: tense, gothic'],
  ['locrian', 'Locrian', 'Unstable, flat 2nd and flat 5th: extreme metal'],
  ['minor pent', 'Minor Pentatonic', 'Five notes, no wrong ones: hooks, riffs, basslines'],
  ['major pent', 'Major Pentatonic', 'Five bright notes: pop, country, uplifting'],
  ['blues', 'Blues', 'Minor pentatonic plus the blue note']
];
export const modeLabel = m => (MODES.find(x => x[0] === m) || [0, m])[1];
const sc = mode => SCALES[mode] || SCALES.minor;
/* the 7-note scale chords are built on (pentatonic and blues modes borrow their parent) */
const seven = mode => (sc(mode).length === 7 ? sc(mode) : /major/.test(mode) ? SCALES.major : SCALES.minor);
/** Does pitch class pc (above the key root) belong to the mode? */
export const inMode = (pc, mode) => sc(mode).includes(((pc % 12) + 12) % 12);
/** The nearest note to n that is in the key (root, mode); ties go down. */
export function snapKey(n, root, mode) {
  for (let d = 0; d < 7; d++) for (const s of [-d, d]) if (inMode(n + s - root, mode)) return n + s;
  return n;
}
/** The notes of the key from lo to hi. */
export const keyNotes = (root, mode, lo, hi) => {
  const out = [];
  for (let n = lo; n <= hi; n++) if (inMode(n - root, mode)) out.push(n);
  return out;
};

/* ---------- chords ---------- */
const NUM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const MAJ = SCALES.major;
const QUAL = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  5: [0, 7]
};
/* the triad on degree d of the mode, by stacking its thirds */
function triadQ(d, mode) {
  const s = seven(mode),
    a = s[d],
    t = (s[(d + 2) % 7] - a + 12) % 12,
    f = (s[(d + 4) % 7] - a + 12) % 12;
  return t === 4 ? (f === 8 ? 'aug' : 'maj') : f === 6 ? 'dim' : 'min';
}
/** The numeral for degree d (0-6) of the mode, in the right case and with its flat or sharp: i, ii°, bIII … */
export function romanOf(d, mode) {
  const q = triadQ(d, mode),
    a = seven(mode)[d] - MAJ[d];
  return (
    (a < 0 ? 'b' : a > 0 ? '#' : '') +
    (q === 'min' || q === 'dim' ? NUM[d].toLowerCase() : NUM[d]) +
    (q === 'dim' ? '°' : q === 'aug' ? '+' : '')
  );
}
/** The 7 diatonic chords of the mode. */
export const diatonic = mode => [0, 1, 2, 3, 4, 5, 6].map(d => romanOf(d, mode));
const RX = /^(b|#)?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(°|\+)?(sus2|sus4|5|maj7|m7|7|9|add9|6)?(?:\/(.+))?$/;
/**
 * A numeral as a chord in the mode: its root (semitones above the key root), its intervals and its symbol.
 * Case gives the third (upper major, lower minor), ° diminished, + augmented; b and # move the root;
 * 7 adds the mode's own 7th (a dominant 7th on a major V), maj7, m7, 9, add9, 6, sus2, sus4 and 5 as written;
 * X/Y is the dominant of Y (V/V, V7/iv).
 */
export function chordOf(sym, mode) {
  const m = RX.exec(String(sym).trim());
  if (!m) return { r: 0, iv: [0, 3, 7], sym };
  const [, acc, num, dq, ext, of] = m;
  if (of) {
    const t = chordOf(of, mode),
      c = chordOf(acc ? acc + num + (dq || '') + (ext || '') : num + (dq || '') + (ext || ''), 'major');
    return { r: (t.r + c.r) % 12, iv: c.iv, sym };
  }
  const d = NUM.indexOf(num.toUpperCase()),
    s = seven(mode);
  const r = (MAJ[d] + (acc === 'b' ? -1 : acc === '#' ? 1 : 0) + 12) % 12,
    k = s.indexOf(r);
  const up = num === num.toUpperCase();
  let q = dq === '°' ? 'dim' : dq === '+' ? 'aug' : up ? 'maj' : 'min';
  if (ext === 'sus2' || ext === 'sus4' || ext === '5') q = ext;
  const iv = QUAL[q].slice();
  /* the 7th: the mode's own when the root is in it, else by the chord (dominant on a major chord) */
  const own7 = () => {
    if (q === 'maj' && r === 7) return 10;
    if (k >= 0 && q !== 'sus2' && q !== 'sus4') return (s[(k + 6) % 7] - r + 12) % 12;
    return q === 'dim' ? 9 : 10;
  };
  if (ext === '7') iv.push(own7());
  if (ext === 'maj7') iv.push(11);
  if (ext === 'm7') iv.push(10);
  if (ext === '9') iv.push(own7(), 14);
  if (ext === 'add9') iv.push(14);
  if (ext === '6') iv.push(9);
  return { r, iv, sym };
}
/** A numeral as it is shown: ♭ and ♯ for the b and # in it (bVI → ♭VI). */
export const symShow = sym =>
  String(sym)
    .replace(/b(?=[IViv])/g, '♭')
    .replace(/#(?=[IViv])/g, '♯');
/** The chord's name with its real notes: Am7, F, Gsus4, Bdim … */
export function chordName(sym, root, mode) {
  const c = chordOf(sym, mode),
    n = NOTE_NAMES[(root + c.r) % 12],
    has = x => c.iv.includes(x);
  let q = has(4) ? (has(8) && !has(7) ? '+' : '') : has(3) ? (has(6) && !has(7) ? 'dim' : 'm') : '';
  if (!has(3) && !has(4)) q = has(5) ? 'sus4' : has(2) ? 'sus2' : '5';
  const s = has(11) ? 'maj7' : has(10) ? '7' : has(9) && q === 'dim' ? '7' : has(9) ? '6' : '';
  const body = q === 'dim' && has(10) ? 'm7b5' : q === 'dim' && has(9) ? 'dim7' : q + s;
  return n + body + (has(14) ? (s ? '(9)' : 'add9') : '');
}
/** The pitch classes of a chord, above the key root. */
export const chordPcs = (sym, mode) => {
  const c = chordOf(sym, mode);
  return c.iv.map(i => (c.r + i) % 12);
};

/* ---------- progressions ---------- */
/** Named progressions: [name, numerals, for minor-like (m) or major-like (M) modes, what it does]. */
export const PROGS = [
  ['Epic', 'i bVI bIII bVII', 'm', 'The anthem loop: DnB, trance, film'],
  ['Dark Drive', 'i bVI iv v', 'm', 'Brooding and restless'],
  ['Descent', 'i bVII bVI bVII', 'm', 'The Aeolian rock shuffle'],
  ['Andalusian', 'i bVII bVI V', 'm', 'Flamenco fall to a major V'],
  ['Minor Circle', 'i iv bVII bIII', 'm', 'Circle of fifths in minor'],
  ['Heartbreak', 'i bVI iv V', 'm', 'Sad, with the harmonic-minor V pulling home'],
  ['Two Chord', 'i bVII', 'm', 'Minimal vamp: techno, house, grime'],
  ['Dorian Vamp', 'i IV', 'm', 'The soul and funk vamp (raised 6th)'],
  ['Phrygian Menace', 'i bII', 'm', 'Half-step dread'],
  ['Pop Axis', 'I V vi IV', 'M', 'The four chords of a thousand hits'],
  ['Sensitive', 'vi IV I V', 'M', 'The same, started on the minor'],
  ['Fifties', 'I vi IV V', 'M', 'Doo-wop and ballads'],
  ['Royal Road', 'IV V iii vi', 'M', 'J-pop and anime lift'],
  ['Jazz Turn', 'ii7 V7 Imaj7 vi7', 'M', 'ii–V–I with sevenths'],
  ['Mixolydian Rock', 'I bVII IV I', 'M', 'Classic rock and big beat'],
  ['Borrowed iv', 'I iii IV iv', 'M', 'The bittersweet minor iv'],
  ['Lydian Float', 'I II', 'M', 'Dreamy major II'],
  ['Gospel Lift', 'I IV vi V', 'M', 'Rising hope']
];
const MINORISH = m => !/major|lydian|mixolydian/.test(m);
export const progsFor = mode => PROGS.filter(p => (p[2] === 'm') === MINORISH(mode));
/* functional groups of degrees: tonic, pre-dominant, dominant */
const FN = { T: [0, 5, 2], P: [3, 1, 5], D: [4, 6] };
const pick = (r, a) => a[Math.floor(r() * a.length)];
/**
 * A new progression of n chords, by function: it starts on the tonic and moves T → P → D → T, with a
 * colour: 'diatonic', 'borrowed' (chords from the parallel mode), 'secondary' (the dominant of the next
 * chord before it), 'pedal' (a tonic pedal under moving chords: the numerals stay plain) or 'sevenths'.
 */
export function genProg(r, mode, n = 4, colour = 'diatonic') {
  const out = [romanOf(0, mode)];
  let fn = 'T';
  const NEXT = { T: ['P', 'P', 'D', 'T'], P: ['D', 'D', 'T', 'P'], D: ['T', 'T', 'P'] };
  while (out.length < n) {
    fn = out.length === n - 1 && r() < 0.6 ? 'D' : pick(r, NEXT[fn]);
    let d = pick(r, FN[fn]);
    let sym = romanOf(d, mode);
    if (sym === out[out.length - 1])
      sym = romanOf(
        pick(
          r,
          FN[fn].filter(x => x !== d)
        ) ?? d,
        mode
      );
    if (/°/.test(sym) && r() < 0.85) sym = romanOf(fn === 'D' ? 4 : 3, mode);
    out.push(sym);
  }
  return colourProg(r, out, mode, colour);
}
const PARALLEL = m => (MINORISH(m) ? 'major' : 'minor');
/** The degree (0-6) a numeral stands on. */
export const degOf = sym =>
  Math.max(
    0,
    NUM.indexOf(
      String(sym)
        .replace(/^[b#]/, '')
        .match(/^[ivIV]+/)?.[0]
        ?.toUpperCase() ?? 'I'
    )
  );
function colourProg(r, prog, mode, colour) {
  if (colour === 'borrowed') return prog.map((s, i) => (i && r() < 0.45 ? romanOf(degOf(s), PARALLEL(mode)) : s));
  if (colour === 'secondary') {
    /* the dominant of the next chord in place of this one (never the first chord, never two in a row) */
    const out = prog.slice();
    for (let i = 1; i < out.length - 1; i++)
      if (!/\//.test(out[i - 1]) && !/^(i|I)$/.test(prog[i + 1]) && !/°/.test(prog[i + 1]) && r() < 0.5)
        out[i] = 'V7/' + prog[i + 1].replace(/[°+]|(7|maj7|m7|9|add9|6|sus2|sus4|5)$/g, '');
    return out;
  }
  if (colour === 'sevenths') return prog.map(s => (/[57]|sus|9|6/.test(s) ? s : s + '7'));
  return prog;
}
/**
 * Other chords that could go where this one is: its relatives (a third away), the parallel mode's chord,
 * a sus4 or seventh of itself, the dominant of the next chord, and a tritone substitute for a dominant.
 */
export function subsFor(sym, mode, next) {
  const base = sym.replace(/(7|maj7|m7|9|add9|6|sus2|sus4|5)$/, ''),
    d = degOf(sym),
    out = [];
  if (!/\//.test(sym)) {
    out.push(romanOf((d + 5) % 7, mode), romanOf((d + 2) % 7, mode), romanOf(d, PARALLEL(mode)));
    out.push(base.replace(/[°+]/g, '') + 'sus4', base + '7', base.replace(/[°+]/g, '') + 'add9');
    if (d === 4) out.push('bII7');
  }
  if (next && !/^(i|I)\b/.test(next))
    out.push('V7/' + next.replace(/(7|maj7|m7|9|add9|6|sus2|sus4|5)$/, '').replace(/[°+]/g, ''));
  return [...new Set(out)].filter(x => x !== sym && RX.test(x));
}

/* ---------- voicing ---------- */
/**
 * Voice the chords so each moves as little as it can from the last: every chord gets `size` notes (its
 * tones, doubled from the root or extended to fill), placed between lo and hi.
 */
export function voiceLead(syms, root, mode, { lo = 52, hi = 76, size = 4, spread = 0 } = {}) {
  let prev = null;
  return syms.map(sym => {
    const c = chordOf(sym, mode),
      pcs = [...new Set(c.iv.map(i => (root + c.r + i) % 12))];
    const cands = [];
    /* every inversion in closed position (stacking round the chord, so a 4th voice doubles from the bottom),
       in a few octaves */
    for (let inv = 0; inv < pcs.length; inv++)
      for (let o = 3; o <= 6; o++) {
        const v = [];
        let last = -1;
        for (let k = 0; k < size; k++) {
          const pc = pcs[(inv + k) % pcs.length];
          let n = o * 12 + pc;
          while (n <= last) n += 12;
          v.push(n);
          /* open (spread): the voice above the lowest goes up an octave, so the chord spans more */
          last = n + (spread && k === 0 ? 12 * spread : 0);
        }
        if (v[0] >= lo && v[v.length - 1] <= hi + (spread ? 12 : 0)) cands.push(v);
      }
    if (!cands.length) {
      const b = lo + ((((root + c.r - lo) % 12) + 12) % 12);
      cands.push(c.iv.slice(0, size).map(i => b + i));
    }
    const mid = (lo + hi) / 2,
      cost = v =>
        prev
          ? v.reduce((a, n, i) => a + Math.abs(n - (prev[Math.min(i, prev.length - 1)] ?? n)), 0)
          : Math.abs(v.reduce((a, n) => a + n, 0) / v.length - mid) + (v[0] % 12 === (root + c.r) % 12 ? 0 : 4);
    cands.sort((a, b) => cost(a) - cost(b));
    prev = cands[0];
    return prev;
  });
}

/* ---------- reading a part ---------- */
/**
 * The chords a part implies, one per span of steps: for each span, the diatonic chord (or its seventh)
 * whose tones cover the most of what sounds there, weighted by length, the strong beats and the bass.
 */
export function inferProg(notes, bars, root, mode, span = 16) {
  const n = Math.max(1, Math.round((bars * 16) / span)),
    cands = diatonic(mode);
  return Array.from({ length: n }, (_, i) => {
    const a = i * span,
      b = a + span,
      w = new Array(12).fill(0);
    let low = 999,
      lowPc = -1;
    for (const x of notes) {
      const s = Math.max(a, x.s),
        e = Math.min(b, x.s + x.l);
      if (e <= s) continue;
      const pc = (((x.n - root) % 12) + 12) % 12;
      w[pc] += (e - s) * (x.s % 4 === 0 ? 1.6 : 1);
      if (x.n < low) ((low = x.n), (lowPc = pc));
    }
    if (lowPc >= 0) w[lowPc] += 2;
    let best = cands[0],
      bs = -1e9;
    for (const sym of cands) {
      const pcs = chordPcs(sym, mode),
        sc2 =
          w.reduce((t, v, pc) => t + (pcs.includes(pc) ? v : -0.4 * v), 0) +
          (pcs[0] === lowPc ? 2 : 0) -
          (/°/.test(sym) ? 3 : 0);
      if (sc2 > bs) ((bs = sc2), (best = sym));
    }
    return best;
  });
}
/** The chord sounding at step s: progression `prog` spread so each chord lasts `per` steps, repeating. */
export const chordAt = (prog, per, s) => prog[Math.floor(s / per) % prog.length];
