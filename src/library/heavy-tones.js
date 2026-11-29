// The heavy pack's tone material: for death metal, thrash, punk, hardcore and powerviolence, the keys they
// are tuned to, their chord progressions, the riffs the guitar and bass play together, extra basslines,
// guitar leads and second-guitar lines. library/heavy-pack.js turns it into patterns. Data only.
//
// Progressions: [name, [[semitones from the key, quality], …]] with 'm' minor, 'M' major, 'p' a power chord
// (root and fifth: the tritone and flat-two chords of death metal). One chord a bar, or one every two bars.
// Riffs: one bar of [step, length, semitones above the chord's root]; the guitar plays a power chord on every
// note, the bass the note itself an octave or two down. Leads and second guitar: [step, length, d] over two
// bars, d a step up the chord's notes (0 its root, 1 its third, 2 its fifth, 3 the octave …), 'p' after a
// number a passing note a scale step above it (the strong beats are always the chord's own notes).
//
// Reads: nothing.

/* keys: [name, root] (a death metal guitar is tuned low: C#, C, B) */
export const HV_KEYS = {
  deathmetal: [
    ['C#m', 1],
    ['Em', 4],
    ['Cm', 0],
    ['Dm', 2]
  ],
  thrash: [
    ['Em', 4],
    ['Am', 9],
    ['Dm', 2]
  ],
  punk: [
    ['E', 4],
    ['A', 9],
    ['D', 2],
    ['Em', 4]
  ],
  hardcore: [
    ['Em', 4],
    ['Dm', 2],
    ['C#m', 1]
  ],
  powerviolence: [
    ['C#m', 1],
    ['Em', 4],
    ['Dm', 2]
  ]
};
/* the keys that are major (punk's), the rest are minor */
export const HV_MAJOR = new Set(['E', 'A', 'D']);

export const HV_PROGS = {
  deathmetal: [
    [
      'i-bII-i-bII',
      [
        [0, 'm'],
        [1, 'M'],
        [0, 'm'],
        [1, 'M']
      ]
    ],
    [
      'i-bv-iv-bII',
      [
        [0, 'm'],
        [6, 'p'],
        [5, 'm'],
        [1, 'M']
      ]
    ],
    [
      'i-iv-bv-iv',
      [
        [0, 'm'],
        [5, 'm'],
        [6, 'p'],
        [5, 'm']
      ]
    ],
    [
      'i-bVI-bII-bv',
      [
        [0, 'm'],
        [8, 'M'],
        [1, 'M'],
        [6, 'p']
      ]
    ],
    [
      'i-bIII-bII-i',
      [
        [0, 'm'],
        [3, 'M'],
        [1, 'M'],
        [0, 'm']
      ]
    ],
    [
      'i-bVI-bVII-bII',
      [
        [0, 'm'],
        [8, 'M'],
        [10, 'M'],
        [1, 'M']
      ]
    ]
  ],
  thrash: [
    [
      'i-bVII-bVI-bVII',
      [
        [0, 'm'],
        [10, 'M'],
        [8, 'M'],
        [10, 'M']
      ]
    ],
    [
      'i-bIII-bII-i',
      [
        [0, 'm'],
        [3, 'M'],
        [1, 'M'],
        [0, 'm']
      ]
    ],
    [
      'i-iv-bVII-bVI',
      [
        [0, 'm'],
        [5, 'm'],
        [10, 'M'],
        [8, 'M']
      ]
    ],
    [
      'i-bVI-bVII-i',
      [
        [0, 'm'],
        [8, 'M'],
        [10, 'M'],
        [0, 'm']
      ]
    ],
    [
      'i-bII-bVII-i',
      [
        [0, 'm'],
        [1, 'M'],
        [10, 'M'],
        [0, 'm']
      ]
    ],
    [
      'i-bv-iv-bIII',
      [
        [0, 'm'],
        [6, 'p'],
        [5, 'm'],
        [3, 'M']
      ]
    ]
  ],
  punk: [
    [
      'I-IV-V-IV',
      [
        [0, 'M'],
        [5, 'M'],
        [7, 'M'],
        [5, 'M']
      ]
    ],
    [
      'I-V-vi-IV',
      [
        [0, 'M'],
        [7, 'M'],
        [9, 'm'],
        [5, 'M']
      ]
    ],
    [
      'I-bVII-IV-I',
      [
        [0, 'M'],
        [10, 'M'],
        [5, 'M'],
        [0, 'M']
      ]
    ],
    [
      'I-IV-I-V',
      [
        [0, 'M'],
        [5, 'M'],
        [0, 'M'],
        [7, 'M']
      ]
    ],
    [
      'I-vi-IV-V',
      [
        [0, 'M'],
        [9, 'm'],
        [5, 'M'],
        [7, 'M']
      ]
    ]
  ],
  /* punk in a minor key */
  punkMinor: [
    [
      'i-bVI-bIII-bVII',
      [
        [0, 'm'],
        [8, 'M'],
        [3, 'M'],
        [10, 'M']
      ]
    ],
    [
      'i-bVII-bVI-bVII',
      [
        [0, 'm'],
        [10, 'M'],
        [8, 'M'],
        [10, 'M']
      ]
    ],
    [
      'i-iv-bVI-bVII',
      [
        [0, 'm'],
        [5, 'm'],
        [8, 'M'],
        [10, 'M']
      ]
    ]
  ],
  hardcore: [
    [
      'i-bII-i-bVII',
      [
        [0, 'm'],
        [1, 'M'],
        [0, 'm'],
        [10, 'M']
      ]
    ],
    [
      'i-bVII-bVI-bVII',
      [
        [0, 'm'],
        [10, 'M'],
        [8, 'M'],
        [10, 'M']
      ]
    ],
    [
      'i-bIII-iv-bv',
      [
        [0, 'm'],
        [3, 'M'],
        [5, 'm'],
        [6, 'p']
      ]
    ],
    [
      'i-i-bII-i',
      [
        [0, 'm'],
        [0, 'm'],
        [1, 'M'],
        [0, 'm']
      ]
    ],
    [
      'i-iv-bIII-bVII',
      [
        [0, 'm'],
        [5, 'm'],
        [3, 'M'],
        [10, 'M']
      ]
    ]
  ],
  powerviolence: [
    [
      'i-bII-bv-i',
      [
        [0, 'm'],
        [1, 'M'],
        [6, 'p'],
        [0, 'm']
      ]
    ],
    [
      'i-bv-i-bII',
      [
        [0, 'm'],
        [6, 'p'],
        [0, 'm'],
        [1, 'M']
      ]
    ],
    [
      'i-bIII-bII-i',
      [
        [0, 'm'],
        [3, 'M'],
        [1, 'M'],
        [0, 'm']
      ]
    ],
    [
      'i-bVI-bv-iv',
      [
        [0, 'm'],
        [8, 'M'],
        [6, 'p'],
        [5, 'm']
      ]
    ],
    [
      'i-iv-i-bII',
      [
        [0, 'm'],
        [5, 'm'],
        [0, 'm'],
        [1, 'M']
      ]
    ]
  ]
};

/* 16ths on the root, the last beat taking it somewhere */
const sixteenths = tail => [...Array(16)].map((_, s) => [s, 1, s >= 12 ? tail[s - 12] : 0]);
const eighths = ivs => ivs.map((iv, i) => [i * 2, 2, iv]);

/* the riffs: [name, cells] (guitar and bass play them together) */
export const HV_RIFFS = {
  deathmetal: [
    ['Tremolo', sixteenths([1, 1, 0, 0])],
    [
      'Chromatic crawl',
      [
        [0, 2, 0],
        [2, 2, 0],
        [4, 2, 1],
        [6, 2, 0],
        [8, 2, 6],
        [10, 2, 5],
        [12, 2, 1],
        [14, 2, 0]
      ]
    ],
    [
      'Gallop',
      [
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
      ]
    ],
    [
      'Slam',
      [
        [0, 3, 0],
        [3, 1, 0],
        [6, 2, 0],
        [8, 1, 1],
        [9, 1, 0],
        [12, 4, 6]
      ]
    ],
    ['Blast tremolo', [...Array(16)].map((_, s) => [s, 1, [0, 1, 6, 0][s >> 2]])],
    [
      'Doom drag',
      [
        [0, 8, 0],
        [8, 4, 1],
        [12, 4, 0]
      ]
    ],
    [
      'Pinch chug',
      [
        [0, 1, 0],
        [1, 1, 0],
        [3, 1, 0],
        [4, 2, 12],
        [6, 1, 0],
        [7, 1, 0],
        [10, 2, 1],
        [12, 1, 0],
        [13, 1, 0],
        [14, 2, 6]
      ]
    ],
    [
      'Tritone stab',
      [
        [0, 2, 0],
        [3, 2, 6],
        [6, 2, 0],
        [8, 2, 1],
        [11, 2, 6],
        [14, 2, 5]
      ]
    ]
  ],
  thrash: [
    ['Downpicked 16ths', sixteenths([0, 3, 0, 5])],
    [
      'Gallop',
      [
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
      ]
    ],
    ['Skank riff', eighths([0, 0, 3, 0, 5, 0, 6, 5])],
    [
      'Chug and stab',
      [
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
    ],
    [
      'Bay Area stop',
      [
        [0, 2, 0],
        [3, 1, 0],
        [4, 2, 0],
        [7, 1, 0],
        [8, 2, 1],
        [11, 1, 0],
        [12, 4, 0]
      ]
    ],
    [
      'Chromatic run',
      [
        [0, 2, 0],
        [2, 1, 0],
        [3, 1, 0],
        [4, 2, 1],
        [6, 1, 0],
        [7, 1, 0],
        [8, 2, 2],
        [10, 1, 0],
        [11, 1, 0],
        [12, 2, 3],
        [14, 2, 2]
      ]
    ],
    ['Palm-muted 8ths', eighths([0, 0, 0, 0, 0, 0, 3, 5])]
  ],
  punk: [
    ['Downstrokes', eighths([0, 0, 0, 0, 0, 0, 0, 0])],
    [
      'Open chords',
      [
        [0, 8, 0],
        [8, 4, 0],
        [12, 2, 0],
        [14, 2, 0]
      ]
    ],
    ['Octave bounce', eighths([0, 12, 0, 12, 0, 12, 0, 12])],
    [
      'Stop and go',
      [
        [0, 2, 0],
        [4, 2, 0],
        [6, 2, 0],
        [10, 2, 0],
        [12, 4, 0]
      ]
    ],
    [
      'Push',
      [
        [0, 3, 0],
        [3, 3, 0],
        [6, 2, 0],
        [8, 3, 0],
        [11, 3, 0],
        [14, 2, 0]
      ]
    ],
    ['Sixteenth chug', sixteenths([0, 0, 0, 0])],
    [
      'Quarters',
      [
        [0, 4, 0],
        [4, 4, 0],
        [8, 4, 0],
        [12, 4, 0]
      ]
    ]
  ],
  hardcore: [
    ['Fast 8ths', eighths([0, 0, 0, 0, 0, 0, 1, 0])],
    [
      'Two-step chug',
      [
        [0, 1, 0],
        [2, 1, 0],
        [3, 1, 0],
        [6, 1, 0],
        [8, 2, 1],
        [10, 1, 0],
        [12, 1, 0],
        [14, 2, 6]
      ]
    ],
    [
      'Breakdown',
      [
        [0, 3, 0],
        [3, 1, 0],
        [6, 2, 0],
        [8, 3, 0],
        [11, 1, 0],
        [12, 1, 1],
        [14, 2, 0]
      ]
    ],
    [
      'Mosh open',
      [
        [0, 8, 0],
        [8, 2, 0],
        [12, 4, 1]
      ]
    ],
    [
      'Chug stops',
      [
        [0, 1, 0],
        [1, 1, 0],
        [2, 1, 0],
        [4, 2, 0],
        [8, 1, 0],
        [9, 1, 0],
        [10, 1, 0],
        [12, 2, 6]
      ]
    ],
    ['Bounce', eighths([0, 0, 3, 0, 0, 5, 3, 0])],
    [
      'Open ring',
      [
        [0, 12, 0],
        [12, 2, 1],
        [14, 2, 0]
      ]
    ]
  ],
  powerviolence: [
    ['Blast tremolo', [...Array(16)].map((_, s) => [s, 1, [0, 1, 6, 0][s >> 2]])],
    [
      'Sludge',
      [
        [0, 12, 0],
        [12, 4, 1]
      ]
    ],
    [
      'Stop-start',
      [
        [0, 1, 0],
        [2, 1, 0],
        [4, 1, 0],
        [12, 4, 6]
      ]
    ],
    ['Grind chug', eighths([0, 0, 1, 0, 6, 5, 1, 0])],
    ['Feedback hold', [[0, 16, 0]]],
    ['Fast 16ths', sixteenths([6, 6, 1, 1])],
    [
      'Power chord stabs',
      [
        [0, 2, 0],
        [3, 2, 0],
        [6, 2, 1],
        [12, 4, 0]
      ]
    ]
  ]
};

/* basslines of their own (beside the riffs): [name, cells] in the same form */
export const HV_BASS = {
  metal: [
    ['Held roots', [[0, 16, 0]]],
    ['Root 8ths', eighths([0, 0, 0, 0, 0, 0, 0, 0])],
    ['Octave pulse', eighths([0, 0, 12, 0, 0, 0, 12, 0])]
  ],
  punk: [
    ['Root 8ths', eighths([0, 0, 0, 0, 0, 0, 0, 0])],
    ['Walk up', eighths([0, 0, 0, 0, 0, 0, 2, 4])],
    ['Fifth bounce', eighths([0, 0, 7, 0, 0, 0, 7, 0])],
    ['Held roots', [[0, 16, 0]]]
  ]
};

/* guitar leads: [name, two bars of cells] (see the header for d) */
export const HV_LEADS = {
  deathmetal: [
    [
      'Wail',
      [
        [0, 8, 3],
        [8, 3, 2],
        [11, 1, '2p'],
        [12, 4, 2],
        [16, 4, 2],
        [20, 2, 1],
        [24, 8, 0]
      ]
    ],
    [
      'Chromatic moan',
      [
        [0, 6, 2],
        [6, 1, 2],
        [7, 1, '1p'],
        [8, 8, 1],
        [16, 4, 1],
        [20, 4, 3],
        [24, 8, 2]
      ]
    ],
    [
      'Harmonic cry',
      [
        [0, 4, 4],
        [4, 4, 3],
        [8, 2, 2],
        [10, 6, 3],
        [16, 8, 2],
        [24, 4, 1],
        [28, 4, 0]
      ]
    ],
    [
      'Slow climb',
      [
        [0, 4, 0],
        [4, 4, 1],
        [8, 8, 2],
        [16, 7, 3],
        [23, 1, '2p'],
        [24, 8, 2]
      ]
    ]
  ],
  thrash: [
    [
      'Twin gallop',
      [
        [0, 2, 2],
        [2, 1, 2],
        [3, 1, '2p'],
        [4, 4, 3],
        [8, 2, 2],
        [10, 2, 1],
        [12, 4, 2],
        [16, 2, 3],
        [18, 1, 3],
        [19, 1, '3p'],
        [20, 4, 4],
        [24, 8, 3]
      ]
    ],
    [
      'Screamer',
      [
        [0, 6, 4],
        [6, 2, 3],
        [8, 4, 2],
        [12, 4, 3],
        [16, 4, 2],
        [20, 2, 1],
        [22, 2, 2],
        [24, 8, 0]
      ]
    ],
    [
      'Call and answer',
      [
        [0, 3, 0],
        [3, 3, 2],
        [6, 1, 2],
        [7, 1, '2p'],
        [8, 8, 3],
        [16, 3, 3],
        [19, 3, 2],
        [22, 2, 1],
        [24, 8, 0]
      ]
    ],
    [
      'Bend and drop',
      [
        [0, 8, 3],
        [8, 2, 2],
        [10, 2, 3],
        [12, 4, 2],
        [16, 4, 1],
        [20, 4, 2],
        [24, 8, 0]
      ]
    ]
  ],
  punk: [
    [
      'Octave hook',
      [
        [0, 3, 3],
        [3, 3, 2],
        [6, 2, 3],
        [8, 6, 2],
        [16, 3, 1],
        [19, 3, 2],
        [22, 2, 1],
        [24, 6, 0]
      ]
    ],
    [
      'Sing-along',
      [
        [0, 2, 0],
        [2, 2, 1],
        [4, 4, 2],
        [8, 4, 1],
        [12, 4, 0],
        [16, 2, 0],
        [18, 2, 1],
        [20, 4, 2],
        [24, 8, 3]
      ]
    ],
    [
      'Whoa-oh',
      [
        [0, 6, 2],
        [6, 2, 1],
        [8, 6, 2],
        [16, 3, 3],
        [19, 3, 2],
        [22, 2, 1],
        [24, 6, 0]
      ]
    ],
    [
      'Surf lick',
      [
        [0, 2, 3],
        [2, 2, 2],
        [4, 4, 3],
        [8, 2, 2],
        [10, 1, 2],
        [11, 1, '1p'],
        [12, 4, 1],
        [16, 4, 2],
        [20, 4, 1],
        [24, 8, 0]
      ]
    ]
  ],
  hardcore: [
    [
      'Siren',
      [
        [0, 8, 3],
        [8, 8, 2],
        [16, 4, 3],
        [20, 4, 2],
        [24, 8, 1]
      ]
    ],
    [
      'Dissonant ring',
      [
        [0, 4, 2],
        [4, 3, 2],
        [7, 1, '1p'],
        [8, 8, 1],
        [16, 8, 2],
        [24, 8, 0]
      ]
    ],
    [
      'Gang hook',
      [
        [0, 4, 0],
        [4, 4, 2],
        [8, 4, 1],
        [12, 4, 0],
        [16, 4, 2],
        [20, 4, 3],
        [24, 8, 2]
      ]
    ]
  ],
  powerviolence: [
    [
      'Noise wail',
      [
        [0, 6, 4],
        [6, 2, 3],
        [8, 8, 4],
        [16, 3, 2],
        [19, 5, 3],
        [24, 6, 1]
      ]
    ],
    [
      'Dirge',
      [
        [0, 6, 0],
        [6, 1, 0],
        [7, 1, '0p'],
        [8, 8, 1],
        [16, 6, 2],
        [22, 2, 1],
        [24, 8, 0]
      ]
    ],
    [
      'Scream',
      [
        [0, 4, 3],
        [4, 4, 4],
        [8, 6, 3],
        [16, 2, 2],
        [18, 2, 1],
        [20, 4, 2],
        [26, 6, 0]
      ]
    ]
  ]
};

/* second guitar (the pluck track): [name, two bars of cells] in the same form */
export const HV_GTR2 = {
  metal: [
    [
      'Tremolo melody',
      [
        ...[0, 1, 2, 1].flatMap((d, q) => [0, 1, 2, 3].map(i => [q * 4 + i, 1, d])),
        ...[2, 3, 2, 0].flatMap((d, q) => [0, 1, 2, 3].map(i => [16 + q * 4 + i, 1, d]))
      ]
    ],
    [
      'Tremolo descent',
      [
        ...[3, 2, 1, 0].flatMap((d, q) => [0, 1, 2, 3].map(i => [q * 4 + i, 1, d])),
        ...[1, 1, 2, 2].flatMap((d, q) => [0, 1, 2, 3].map(i => [16 + q * 4 + i, 1, d]))
      ]
    ],
    [
      'Harmony thirds',
      [
        [0, 2, 1],
        [2, 2, 2],
        [4, 4, 3],
        [8, 2, 2],
        [10, 2, 1],
        [12, 4, 2],
        [16, 2, 1],
        [18, 2, 2],
        [20, 4, 1],
        [24, 8, 0]
      ]
    ],
    [
      'Arpeggio',
      [
        [0, 2, 0],
        [2, 2, 1],
        [4, 2, 2],
        [6, 2, 3],
        [8, 2, 2],
        [10, 2, 1],
        [12, 4, 0],
        [16, 2, 0],
        [18, 2, 2],
        [20, 2, 3],
        [22, 2, 4],
        [24, 8, 3]
      ]
    ]
  ],
  punk: [
    [
      'Octave lead',
      [
        [0, 4, 3],
        [4, 4, 3],
        [8, 4, 2],
        [12, 4, 2],
        [16, 4, 1],
        [20, 4, 1],
        [24, 8, 0]
      ]
    ],
    [
      'Jangle',
      [
        [0, 2, 0],
        [2, 2, 2],
        [4, 2, 3],
        [6, 2, 2],
        [8, 2, 1],
        [10, 2, 2],
        [12, 4, 0],
        [16, 2, 0],
        [18, 2, 2],
        [20, 2, 3],
        [22, 2, 4],
        [24, 8, 3]
      ]
    ],
    [
      'Ringing notes',
      [
        [0, 8, 2],
        [8, 8, 1],
        [16, 8, 2],
        [24, 8, 3]
      ]
    ]
  ]
};
