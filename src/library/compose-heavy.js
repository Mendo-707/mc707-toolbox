// The composer's material for the heavy genres (death metal, thrash, punk, hardcore and powerviolence, and
// nothing else): each one's beats by section variant (the verse groove, the faster or blasting Main B and C,
// the half-time breakdown or sludge, the intro and outro), its cymbal and tom layers, the riffs the bass and
// guitar lock together on, and its guitar hooks. library/compose.js plays them. Data only.
//
// Beats: lanes as in library/heavy-drums.js (one bar, or two split by '|'; X accent, x hit, g ghost).
// Riffs: one bar of [step, length, semitones above the chord's root]. Hooks: two-bar motifs as the composer's
// own (compose.js HOOKS): [step, length, scale steps moved, 'c' a chord note or 'p' a passing note].
//
// Reads: nothing.

const blast = { k: 'x.x.x.x.x.x.x.x.', s: '.x.x.x.x.x.x.x.x', rd: 'x.x.x.x.x.x.x.x.' },
  hammer = { k: 'x.x.x.x.x.x.x.x.', s: 'x.x.x.x.x.x.x.x.', cr: 'x...x...x...x...' },
  skank = { k: 'x...x...x...x...', s: '..x...x...x...x.', rd: 'x.x.x.x.x.x.x.x.' },
  dbeat = { k: 'x.....x.x.......', s: '....X.......X...', cr: 'x.x.x.x.x.x.x.x.' },
  march = { k: 'xxxxxxxxxxxxxxxx', s: '....X.......X...', cr: 'x...x...x...x...' };

/* the grooves: kit (kick, snare, toms), hats (cymbals) and perc (extra toms and bells) by variant */
export const HEAVY_GR = {
  death: {
    kit: {
      intro: { lt: 'x.......x.......', k: 'x.......x.......' },
      A: march,
      B: blast,
      C: { k: 'xxxxxxxxxxxxxxxx', s: 'x.x.x.x.x.x.x.x.', rd: 'x...x...x...x...' },
      half: { k: 'x.....x.xx......|x..x..x.xx....x.', s: '........X.......', cr: 'x.......x.......' },
      outro: { k: 'x.......x.x.....', s: '........X.......', cr: 'x.......x.......' }
    },
    hats: {
      intro: { rd: 'x...x...x...x...' },
      A: { rd: 'x.x.x.x.x.x.x.x.' },
      B: { cr: '....X.......X...' },
      half: { cr: 'x...x...x...x...' }
    },
    perc: { verse: { lt: 'x.......x.......' } }
  },
  thrash: {
    kit: {
      intro: { k: 'x.......x.......', h: 'x.x.x.x.x.x.x.x.' },
      A: { k: 'x.x.x.x.x.x.x.x.', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' },
      B: { ...skank, h: 'x.x.x.x.x.x.x.x.', rd: '' },
      C: { k: 'x.xxx.xxx.xxx.xx', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' },
      half: { k: 'x.....x...x.....', s: '........X.......', cr: 'x...x...x...x...' },
      outro: { k: 'x...............', s: '................', cr: 'x...............' }
    },
    hats: {
      intro: { h: 'x...x...x...x...' },
      A: { cr: 'x...............' },
      B: { rd: 'x.x.x.x.x.x.x.x.' },
      half: { cr: 'x...x...x...x...' }
    },
    perc: { verse: { pc: 'x...x...x...x...' } }
  },
  punk: {
    kit: {
      intro: { rim: '........x...x...|x...x...x...x...' },
      A: { k: 'x.......x.x.....', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' },
      B: { k: 'x...x...x...x...', s: '..x...x...x...x.', h: 'x.x.x.x.x.x.x.x.' },
      C: { ...dbeat },
      half: { k: 'x.....x...x.....', s: '........X.......', cr: 'x...x...x...x...' },
      outro: { k: 'x.......x.x.....', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }
    },
    hats: {
      intro: { h: 'x.x.x.x.x.x.x.x.' },
      A: { oh: '..............x.' },
      B: { cr: 'x...............' },
      half: { cr: 'x.x.x.x.x.x.x.x.' }
    },
    perc: { verse: { pc: 'x.x.x.x.x.x.x.x.' } }
  },
  hardcore: {
    kit: {
      intro: { cr: 'x.......x.......', k: 'x.......x.......' },
      A: { k: 'x.x...x.x.x...x.', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' },
      B: { ...skank, rd: '', cr: 'x.x.x.x.x.x.x.x.' },
      C: { ...dbeat },
      half: { k: 'x..x..x.x..x..x.', s: '........X.......', cr: 'x...x...x...x...' },
      outro: { k: 'x.....x.........', s: '........X.......', cr: 'x...x...x...x...' }
    },
    hats: {
      intro: { cr: 'x...............' },
      A: { cr: 'x...............' },
      B: { h: 'x...x...x...x...' },
      half: { pc: 'x...x...x...x...' }
    },
    perc: { verse: { lt: 'x...............' } }
  },
  pv: {
    kit: {
      intro: { cr: 'x...............|........x.......' },
      A: { ...dbeat },
      B: hammer,
      C: {
        k: 'x.x.x.x.x.x.x.x.|X..X..X.....X...',
        s: 'x.x.x.x.x.x.x.x.|X..X..X.....X...',
        cr: 'x...x...x...x...|X..X..X.....X...'
      },
      half: { k: 'x...........x...', s: '........X.......', cr: 'x.......x.......' },
      outro: { k: 'X...............', s: 'X...............', cr: 'X...............' }
    },
    hats: {
      intro: { cr: 'x...............' },
      A: { cr: 'x...............' },
      B: { rd: 'x.x.x.x.x.x.x.x.' },
      half: { cr: 'x...........x...' }
    },
    perc: { verse: { lt: 'x.......x.......' } }
  }
};

/* the riffs (bass and guitar together) by variant; a variant not listed plays A's */
const t16 = tail => [...Array(16)].map((_, s) => [s, 1, s >= 12 ? tail[s - 12] : 0]);
const e8 = ivs => ivs.map((iv, i) => [i * 2, 2, iv]);
export const HEAVY_RIFFS = {
  death: {
    A: [
      [0, 2, 0],
      [2, 1, 0],
      [3, 1, 0],
      [4, 2, 0],
      [6, 1, 0],
      [7, 1, 0],
      [8, 2, 1],
      [10, 1, 1],
      [11, 1, 1],
      [12, 2, 0],
      [14, 1, 0],
      [15, 1, 0]
    ],
    B: [...Array(16)].map((_, s) => [s, 1, [0, 1, 6, 0][s >> 2]]),
    C: t16([1, 1, 0, 0]),
    half: [
      [0, 3, 0],
      [3, 1, 0],
      [6, 2, 0],
      [8, 1, 1],
      [9, 1, 0],
      [12, 4, 6]
    ],
    intro: [[0, 16, 0]]
  },
  thrash: {
    A: e8([0, 0, 0, 0, 0, 0, 3, 5]),
    B: t16([0, 3, 0, 5]),
    C: [
      [0, 2, 0],
      [2, 1, 0],
      [3, 1, 0],
      [4, 2, 0],
      [6, 1, 0],
      [7, 1, 0],
      [8, 2, 0],
      [10, 1, 0],
      [11, 1, 0],
      [12, 2, 3],
      [14, 1, 2],
      [15, 1, 1]
    ],
    half: [
      [0, 2, 0],
      [3, 1, 0],
      [4, 2, 0],
      [7, 1, 0],
      [8, 2, 1],
      [11, 1, 0],
      [12, 4, 0]
    ],
    intro: [
      [0, 1, 0],
      [1, 1, 0],
      [2, 1, 0],
      [3, 1, 0],
      [4, 4, 10],
      [8, 1, 0],
      [9, 1, 0],
      [10, 1, 0],
      [11, 1, 0],
      [12, 4, 8]
    ]
  },
  punk: {
    A: e8([0, 0, 0, 0, 0, 0, 0, 0]),
    B: e8([0, 12, 0, 12, 0, 12, 0, 12]),
    C: e8([0, 0, 0, 0, 0, 0, 0, 0]),
    half: [
      [0, 8, 0],
      [8, 4, 0],
      [12, 2, 0],
      [14, 2, 0]
    ],
    intro: [[0, 16, 0]]
  },
  hardcore: {
    A: e8([0, 0, 0, 0, 0, 0, 1, 0]),
    B: e8([0, 0, 3, 0, 0, 5, 3, 0]),
    C: e8([0, 0, 0, 0, 0, 0, 1, 0]),
    half: [
      [0, 3, 0],
      [3, 1, 0],
      [6, 2, 0],
      [8, 3, 0],
      [11, 1, 0],
      [12, 1, 1],
      [14, 2, 0]
    ],
    intro: [
      [0, 12, 0],
      [12, 2, 1],
      [14, 2, 0]
    ]
  },
  pv: {
    A: e8([0, 0, 1, 0, 6, 5, 1, 0]),
    B: [...Array(16)].map((_, s) => [s, 1, [0, 1, 6, 0][s >> 2]]),
    C: [
      [0, 1, 0],
      [2, 1, 0],
      [4, 1, 0],
      [12, 4, 6]
    ],
    half: [
      [0, 12, 0],
      [12, 4, 1]
    ],
    intro: [[0, 16, 0]]
  }
};

/* guitar hooks: long, bent notes and gallops (metal), sing-along lines (punk) */
export const HEAVY_HOOKS = {
  metal: [
    [
      [0, 6, 0, 'c'],
      [6, 2, 1, 'p'],
      [8, 8, 1, 'c'],
      [16, 4, 0, 'c'],
      [20, 4, -1, 'c'],
      [24, 6, -1, 'c']
    ],
    [
      [0, 2, 0, 'c'],
      [2, 1, 0, 'c'],
      [3, 1, 1, 'p'],
      [4, 4, 1, 'c'],
      [8, 2, -1, 'c'],
      [10, 2, -1, 'c'],
      [12, 4, 1, 'c'],
      [16, 8, 2, 'c'],
      [24, 6, -2, 'c']
    ],
    [
      [0, 8, 0, 'c'],
      [8, 3, -1, 'c'],
      [11, 1, 1, 'p'],
      [12, 4, 1, 'c'],
      [16, 4, 1, 'c'],
      [20, 4, 2, 'c'],
      [26, 6, -2, 'c']
    ],
    [
      [0, 4, 0, 'c'],
      [4, 4, 2, 'c'],
      [8, 6, -1, 'c'],
      [16, 3, 0, 'c'],
      [19, 3, -1, 'c'],
      [22, 2, -1, 'p'],
      [24, 6, 1, 'c']
    ]
  ],
  punk: [
    [
      [0, 3, 0, 'c'],
      [3, 3, 1, 'c'],
      [6, 2, 1, 'c'],
      [8, 6, -1, 'c'],
      [16, 3, 0, 'c'],
      [19, 3, -1, 'c'],
      [22, 2, -1, 'c'],
      [24, 6, 1, 'c']
    ],
    [
      [0, 2, 0, 'c'],
      [2, 2, 1, 'c'],
      [4, 4, 1, 'c'],
      [8, 4, -1, 'c'],
      [12, 2, -1, 'c'],
      [16, 2, 0, 'c'],
      [18, 2, 1, 'c'],
      [20, 4, 1, 'c'],
      [26, 6, -2, 'c']
    ],
    [
      [0, 6, 0, 'c'],
      [6, 2, -1, 'c'],
      [8, 6, 1, 'c'],
      [16, 3, 1, 'c'],
      [19, 3, -1, 'c'],
      [22, 2, -1, 'c'],
      [24, 6, -1, 'c']
    ]
  ]
};
