// The heavy pack's drums: death metal, thrash, punk, hardcore and powerviolence, each with its own beats
// (blast beats, double kick, the thrash skank, the d-beat, the punk beat, two-steps and breakdowns, stop
// hits and sludge), the cymbal and tom layers that go with them, its fills and its intros.
// library/heavy-pack.js turns it into patterns. Data only.
//
// One bar is 16 16ths; a lane is one bar repeated, or two bars split by '|'. Lanes: k kick, s snare, rim,
// h closed hat, oh open hat, rd ride, cr crash (and the china), lt/mt/ht toms, pc cowbell or ride bell.
// X accent, x hit, g ghost, . rest.
//
// Reads: nothing.

/* the main beats: [name, lanes] */
export const HV_KITS = {
  deathmetal: [
    ['Blast', { k: 'x.x.x.x.x.x.x.x.', s: '.x.x.x.x.x.x.x.x', rd: 'x.x.x.x.x.x.x.x.' }],
    ['Hammer blast', { k: 'x.x.x.x.x.x.x.x.', s: 'x.x.x.x.x.x.x.x.', cr: 'x...x...x...x...' }],
    ['Bomb blast', { k: 'xxxxxxxxxxxxxxxx', s: 'x.x.x.x.x.x.x.x.', rd: 'x...x...x...x...' }],
    ['Double kick march', { k: 'xxxxxxxxxxxxxxxx', s: '....X.......X...', cr: 'x...x...x...x...' }],
    ['Double kick halftime', { k: 'xxxxxxxxxxxxxxxx', s: '........X.......', cr: 'x...x...x...x...' }],
    ['Skank', { k: 'x...x...x...x...', s: '..x...x...x...x.', rd: 'x.x.x.x.x.x.x.x.' }],
    ['Gallop kick', { k: 'x.xxx.xxx.xxx.xx', s: '....X.......X...', rd: 'x.x.x.x.x.x.x.x.' }],
    ['Slam groove', { k: 'x.....x.xx......|x..x..x.xx....x.', s: '........X.......', cr: 'x.......x.......' }],
    ['Mid groove', { k: 'x..x..x...x.x...', s: '....X.......X...', rd: 'x.x.x.x.x.x.x.x.' }],
    ['Tom groove', { k: 'x.x.x.x.x.x.x.x.', s: '....X.......X...', lt: '..x.......x.....', mt: '......x.......x.' }],
    ['Doom crawl', { k: 'x.......x.x.....', s: '........X.......', cr: 'x.......x.......' }],
    [
      'Blast and march',
      {
        k: 'x.x.x.x.x.x.x.x.|xxxxxxxxxxxxxxxx',
        s: '.x.x.x.x.x.x.x.x|....X.......X...',
        rd: 'x.x.x.x.x.x.x.x.',
        cr: '................|x...x...x...x...'
      }
    ],
    ['Gravity hits', { k: 'x..x..x..x..x...', s: 'x..x..x..x..x...', cr: 'x..x..x..x..x...' }],
    ['Triplet kick', { k: 'x.xx.xx.xx.xx.x.', s: '....X.......X...', rd: 'x...x...x...x...' }]
  ],
  thrash: [
    ['Thrash beat', { k: 'x...x...x...x...', s: '..x...x...x...x.', h: 'x.x.x.x.x.x.x.x.' }],
    [
      'Thrash beat ride',
      { k: 'x...x...x...x...', s: '..X...x...X...x.', rd: 'x.x.x.x.x.x.x.x.', cr: 'x...............' }
    ],
    ['Gallop', { k: 'x.xxx.xxx.xxx.xx', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Eighths and backbeat', { k: 'x.x.x.x.x.x.x.x.', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Double kick drive', { k: 'xxxxxxxxxxxxxxxx', s: '....X.......X...', cr: 'x...x...x...x...' }],
    ['Mid groove', { k: 'x..x..x...x.x...', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Bay Area chug', { k: 'x.x..x.xx.x..x..', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Half-time crush', { k: 'x.....x...x.....', s: '........X.......', cr: 'x...x...x...x...' }],
    [
      'Stop hits',
      { k: 'x.....x.........|x.....x...x.x...', s: '....X.......X...', cr: 'x.....x.........|x.....x.........' }
    ],
    [
      'Skank to gallop',
      { k: 'x...x...x...x...|x.xxx.xxx.xxx.xx', s: '..x...x...x...x.|....X.......X...', h: 'x.x.x.x.x.x.x.x.' }
    ],
    ['Open hat drive', { k: 'x.x...x.x.x...x.', s: '....X.......X...', oh: 'x.x.x.x.x.x.x.x.' }],
    ['Tom gallop', { k: 'x...x...x...x...', s: '....X.......X...', lt: 'x.xx..xxx.xx..xx' }],
    ['Kick sixteenths and snare eighths', { k: 'xxxxxxxxxxxxxxxx', s: '..x...x...x...x.', rd: 'x...x...x...x...' }]
  ],
  punk: [
    ['Punk beat', { k: 'x.......x.x.....', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Eighth kicks', { k: 'x.x...x.x.x...x.', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Polka skank', { k: 'x...x...x...x...', s: '..x...x...x...x.', h: 'x.x.x.x.x.x.x.x.' }],
    ['D-beat', { k: 'x.....x.x.......', s: '....X.......X...', cr: 'x.x.x.x.x.x.x.x.' }],
    ['Four on the floor', { k: 'x...x...x...x...', s: '....X.......X...', oh: 'x.x.x.x.x.x.x.x.' }],
    ['Floor tom stomp', { k: 'x.......x.......', s: '....X.......X...', lt: 'x.x.x.x.x.x.x.x.' }],
    ['Pop-punk drive', { k: 'x.....x.x.....x.', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.', cr: 'x...............' }],
    ['Half-time chorus', { k: 'x.....x...x.....', s: '........X.......', cr: 'x...x...x...x...' }],
    ['Ride bash', { k: 'x.......x.x.....', s: '....X.......X...', rd: 'x.x.x.x.x.x.x.x.', cr: 'x...............' }],
    [
      'Stop and go',
      {
        k: 'x.x.....x.x.....|x...............',
        s: '....X.......X...|....X.......X...',
        h: 'x.x.x.x.x.x.x.x.|x...............',
        cr: '................|x...............'
      }
    ],
    ['Bouncing kick', { k: 'x..x..x.x..x..x.', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Snare drive', { k: 'x.......x.......', s: '....X.x.....X.x.', h: 'x.x.x.x.x.x.x.x.' }],
    ['Surf toms', { k: 'x.......x.......', s: '....X.......X...', lt: 'x.xxx.xxx.xxx.xx' }]
  ],
  hardcore: [
    ['Fast skank', { k: 'x...x...x...x...', s: '..x...x...x...x.', cr: 'x.x.x.x.x.x.x.x.' }],
    ['D-beat', { k: 'x.....x.x.......', s: '....X.......X...', cr: 'x.x.x.x.x.x.x.x.' }],
    ['Hardcore drive', { k: 'x.x...x.x.x...x.', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }],
    ['Two-step', { k: 'x.....x.........', s: '........X.......', cr: 'x...x...x...x...' }],
    ['Bounce', { k: 'x.......x.x.....', s: '....X.......X...', rd: 'x...x...x...x...' }],
    ['Breakdown', { k: 'x..x..x.x..x..x.', s: '........X.......', cr: 'x...x...x...x...' }],
    ['Mosh breakdown', { k: 'x...x...xx.x....', s: '........X.......', cr: 'x.......x.......' }],
    ['Beatdown', { k: 'x.........x.....|x.....x...x.x...', s: '........X.......', cr: 'x.......x.......' }],
    ['Floor tom breakdown', { k: 'x..x..x.........', s: '........X.......', lt: 'x...x...x...x...' }],
    ['Gang chant', { k: 'x.......x.......', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.', c: '....x.......x...' }],
    [
      'Stop chug',
      { k: 'x.x.x...........|x.x.x...x.x.x...', s: '....X...........|....X.......X...', cr: 'x...............' }
    ],
    [
      'Skank and two-step',
      {
        k: 'x...x...x...x...|x.....x.........',
        s: '..x...x...x...x.|........X.......',
        cr: 'x.x.x.x.x.x.x.x.|x...x...x...x...'
      }
    ]
  ],
  powerviolence: [
    ['Hammer blast', { k: 'x.x.x.x.x.x.x.x.', s: 'x.x.x.x.x.x.x.x.', cr: 'x.x.x.x.x.x.x.x.' }],
    ['Blast', { k: 'x.x.x.x.x.x.x.x.', s: '.x.x.x.x.x.x.x.x', rd: 'x.x.x.x.x.x.x.x.' }],
    ['Grind blast', { k: 'xxxxxxxxxxxxxxxx', s: 'x.x.x.x.x.x.x.x.', cr: 'x...x...x...x...' }],
    ['Fast d-beat', { k: 'x.....x.x.......', s: '....X.......X...', cr: 'x.x.x.x.x.x.x.x.' }],
    ['Skank', { k: 'x...x...x...x...', s: '..x...x...x...x.', cr: 'x.x.x.x.x.x.x.x.' }],
    ['Sludge', { k: 'x...........x...', s: '........X.......', cr: 'x.......x.......' }],
    ['Sludge drag', { k: 'x.....x.....x...|x.........x.....', s: '........X.......', cr: 'x...............' }],
    ['Stop hits', { k: 'X..X..X.....X...', s: 'X..X..X.....X...', cr: 'X..X..X.....X...' }],
    [
      'Blast and stop',
      {
        k: 'x.x.x.x.x.x.x.x.|X...............',
        s: 'x.x.x.x.x.x.x.x.|X...............',
        cr: 'x.x.x.x.x.x.x.x.|X...............'
      }
    ],
    [
      'D-beat to blast',
      { k: 'x.....x.x.......|x.x.x.x.x.x.x.x.', s: '....X.......X...|.x.x.x.x.x.x.x.x', cr: 'x.x.x.x.x.x.x.x.' }
    ],
    ['Tom blast', { k: 'x.x.x.x.x.x.x.x.', lt: '.x.x.x.x.x.x.x.x', cr: 'x...x...x...x...' }],
    ['Halftime crawl', { k: 'x.....x...x.....', s: '........X.......', cr: 'x...x...x...x...' }]
  ]
};

/* the cymbal layers for the second drum track: [name, lanes] (one bar) */
export const HV_HATS = {
  metal: [
    ['Ride 8ths', { rd: 'x.x.x.x.x.x.x.x.' }],
    ['Ride bell quarters', { pc: 'X...X...X...X...' }],
    ['China quarters', { cr: 'x...x...x...x...' }],
    ['China on 2 and 4', { cr: '....X.......X...' }],
    ['Hat 8ths', { h: 'X.x.X.x.X.x.X.x.' }],
    ['Hat 16ths', { h: 'xgxgxgxgxgxgxgxg' }],
    ['Crash wash 8ths', { cr: 'x.x.x.x.x.x.x.x.' }],
    ['Ride and bell', { rd: 'x.x.x.x.x.x.x.x.', pc: 'x...............' }]
  ],
  punk: [
    ['Hat 8ths', { h: 'X.x.X.x.X.x.X.x.' }],
    ['Open hat 8ths', { oh: 'x.x.x.x.x.x.x.x.' }],
    ['Ride 8ths', { rd: 'x.x.x.x.x.x.x.x.' }],
    ['Crash 8ths', { cr: 'x.x.x.x.x.x.x.x.' }],
    ['Hat quarters and open', { h: 'x...x...x...x...', oh: '..x...x...x...x.' }],
    ['Tambourine 8ths', { pc: 'x.x.x.x.x.x.x.x.' }],
    ['Crash on 1', { cr: 'X...............' }],
    ['Hat 16ths', { h: 'xgxgxgxgxgxgxgxg' }]
  ]
};

/* tom and percussion layers for the third drum track: [name, lanes] (one bar) */
export const HV_PERC = {
  metal: [
    ['Floor tom 8ths', { lt: 'x.x.x.x.x.x.x.x.' }],
    ['Tom gallop', { lt: 'x.xx..xx', mt: '........x.xx..xx' }],
    ['Tribal toms', { lt: 'x..x..x.', mt: '..x...x...x..x..' }],
    ['China accents', { cr: 'x.....x.....x...' }],
    ['Cowbell quarters', { pc: 'x...x...x...x...' }],
    ['Tom pulse', { lt: 'x.......x.......', mt: '....x.......x...' }]
  ],
  punk: [
    ['Floor tom 8ths', { lt: 'x.x.x.x.x.x.x.x.' }],
    ['Cowbell quarters', { pc: 'x...x...x...x...' }],
    ['Tambourine on 2 and 4', { pc: '....X.......X...' }],
    ['Tom bounce', { lt: 'x..x..x.', mt: '........x..x..x.' }],
    ['Tambourine 16ths', { pc: 'xgxgxgxgxgxgxgxg' }],
    ['Rim clicks', { rim: '..x...x...x...x.' }]
  ]
};

/* one-bar fills: [name, lanes]; each keeps the groove for the first beats and fills the rest */
export const HV_FILLS = {
  metal: [
    [
      'Tom cascade',
      { k: 'x...x...x.x.x.x.', s: '....X...', ht: '........xx......', mt: '..........xx....', lt: '............xxxx' }
    ],
    [
      'Double kick and toms',
      { k: 'xxxxxxxxxxxxxxxx', s: '....X...', ht: '........x.x.....', mt: '..........x.x...', lt: '............x.x.' }
    ],
    ['Snare 16ths', { k: 'x.x.x.x.', s: '....X...xxxxxxxx' }],
    ['Unison hits', { k: 'x...x...x..x..x.', s: '....X...x..x..x.', cr: '........x..x..x.' }],
    [
      'Blast into toms',
      {
        k: 'x.x.x.x.x.x.x.x.',
        s: '.x.x.x.x',
        ht: '........xx',
        mt: '..........xx',
        lt: '............xx..',
        cr: '..............x.'
      }
    ],
    ['Snare flams', { k: 'x.x.x.x.x.......', s: '....X...X.X.XXXX' }],
    ['Kick stutter', { k: 'x...x...xxxxxxxx', s: '....X.......X...', cr: '............x...' }],
    ['Tom triplets', { k: 'x...x...', s: '....X...', ht: '........x..x', mt: '.........x..x', lt: '..........x..xxx' }]
  ],
  punk: [
    ['Snare 8ths', { k: 'x.......x.......', s: '....X...x.x.x.x.' }],
    ['Snare 16ths', { k: 'x.......', s: '....X...xxxxxxxx' }],
    ['Tom roll', { k: 'x.......', s: '....X...', ht: '........xx', mt: '..........xx', lt: '............xxxx' }],
    ['Stop and hit', { k: 'x.......x.....x.', s: '....X.......X.x.', cr: '..............x.' }],
    ['Kick and snare pickups', { k: 'x.......x.x.x.x.', s: '....X....x.x.x.x' }],
    ['Floor tom pickup', { k: 'x.......', s: '....X...xx..', lt: '............xxxx' }]
  ]
};

/* intros (the first loop of a jam): [name, lanes] (one or two bars) */
export const HV_INTROS = {
  deathmetal: [
    ['Cymbal swells', { cr: 'x...............', rd: '....x.......x...' }],
    ['Tom pulse', { lt: 'x.......x.......', k: 'x.......x.......' }],
    ['Double kick swell', { k: '........xxxxxxxx|xxxxxxxxxxxxxxxx', cr: 'x...............' }]
  ],
  thrash: [
    ['Hats and kick', { h: 'x.x.x.x.x.x.x.x.', k: 'x.......x.......' }],
    ['Count in', { rim: 'x...x...x...x...' }],
    ['Gallop toms', { lt: 'x.xxx.xxx.xxx.xx' }]
  ],
  punk: [
    ['Count in', { rim: 'x...x...x...x...' }],
    ['Floor tom', { lt: 'x.x.x.x.x.x.x.x.' }],
    ['Hats and kick', { h: 'x.x.x.x.x.x.x.x.', k: 'x.......x.......' }]
  ],
  hardcore: [
    ['Count in', { rim: 'x...x...x...x...' }],
    ['Crash pulses', { cr: 'x.......x.......', k: 'x.......x.......' }],
    ['Floor tom', { lt: 'x...x...x...x...' }]
  ],
  powerviolence: [
    ['Count in', { rim: 'x...x...x...x...' }],
    ['Feedback crash', { cr: 'x...............|........x.......' }],
    ['Snare cue', { s: '............xxxx' }]
  ]
};

/* fills, builds and impacts (library/live-extras.js) and flash breaks (flash.js): the groove each keeps */
export const HV_GROOVE = {
  deathmetal: { k: [0, 2, 4, 6, 8, 10, 12, 14], s: [4, 12], fs: 8, roll: true },
  thrash: { k: [0, 4, 8, 12], s: [2, 6, 10, 14], fs: 8, roll: true },
  punk: { k: [0, 8, 10], s: [4, 12], fs: 12, roll: false },
  hardcore: { k: [0, 6, 8], s: [4, 12], fs: 12, roll: false },
  powerviolence: { k: [0, 2, 4, 6, 8, 10, 12, 14], s: [1, 3, 5, 7, 9, 11, 13, 15], fs: 8, roll: true }
};
