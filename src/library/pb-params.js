// Pattern Builder's kinds of pattern: the eight it makes, each with its own controls (their ranges and
// defaults). The styles that set them all up at once are in pb-styles.js.
//
// A control is [key, label, kind, options or [min, max], default, tip]. Kinds: 'knob' (0-100 unless given),
// 'seg' (a row of choices), 'list' (a longer list), 'toggle'. Pure data.

/** The kinds of pattern: [id, name, drum or tone, the track slot it plays on, what it is, mark]. */
export const PB_TYPES = [
  ['kit', 'Main Drums', 'drum', 0, 'Kick, snare and claps: the groove itself', '◉'],
  ['hats', 'Hi-Hats', 'drum', 1, 'Closed and open hats, rides and trap rolls', '≋'],
  ['perc', 'Percussion', 'drum', 2, 'Rims, toms and shakers in Euclidean layers', '✲'],
  ['bass', 'Bassline', 'tone', 3, 'Roots, riffs, rollers, acid and 808s', '∿'],
  ['chords', 'Chords', 'tone', 4, 'Voiced, voice-led and played in rhythm', '♯'],
  ['pad', 'Pad', 'tone', 5, 'Held harmony with moving inner voices', '◠'],
  ['lead', 'Lead / Melody', 'tone', 6, 'Motifs developed into a phrase', '♪'],
  ['pluck', 'Arp / Pluck', 'tone', 7, 'Arpeggios and broken chords', '⋰'],
  /* the full kits of the one-kit and three-kit drum setups (not on the start screen) */
  ['full1', 'Full Kit', 'drum', 0, 'Kick, snare, hats and percussion on one track', '◉', true],
  ['full2', 'Kit 2 · Busier', 'drum', 1, 'A busier take on the groove', '◉', true],
  ['full3', 'Kit 3 · Sparse', 'drum', 2, 'A sparser take on the groove', '◉', true]
];
export const pbType = id => PB_TYPES.find(t => t[0] === id) || PB_TYPES[0];
export const TONE_TYPES = PB_TYPES.filter(t => t[2] === 'tone').map(t => t[0]);
/** The drum setups: [id, name, what it is]. */
export const DRUM_SETUPS = [
  ['split', '3 tracks', 'Main Drums, Hi-Hats and Percussion on Drums 1, 2 and 3'],
  ['one', '1 full kit', 'The whole kit on Drums 1 (as an MC-101 plays it)'],
  ['three', '3 full kits', 'A full kit on each of Drums 1, 2 and 3: Live moves the beat between them']
];

/** Each kind's controls, in the groups its screen shows them in: {group: [controls]}. */
export const PB_CONTROLS = {
  kit: {
    Beat: [
      [
        'groove',
        'Groove',
        'list',
        [
          ['four', 'Four on the Floor'],
          ['twostep', 'Two-Step (DnB)'],
          ['amen', 'Breakbeat'],
          ['boombap', 'Boom Bap'],
          ['halftime', 'Half-Time (Trap)'],
          ['drill', 'Drill'],
          ['garage', 'Garage 2-Step'],
          ['broken', 'Broken Beat'],
          ['rock', 'Rock'],
          ['skank', 'Punk Skank'],
          ['dbeat', 'D-Beat'],
          ['blast', 'Blast Beat'],
          ['double', 'Double Kick'],
          ['dembow', 'Dembow'],
          ['techno', 'Techno Rumble']
        ],
        'twostep',
        'The beat the pattern is built on'
      ],
      [
        'voice',
        'Backbeat',
        'seg',
        [
          ['snare', 'Snare'],
          ['clap', 'Clap'],
          ['both', 'Both'],
          ['rim', 'Rim']
        ],
        'snare',
        'What plays the backbeat'
      ]
    ],
    Shape: [
      ['kick', 'Kick push', 'knob', [0, 100], 40, 'More kicks in the gaps (syncopated), or fewer'],
      ['sync', 'Syncopation', 'knob', [0, 100], 25, 'Pull hits onto the 16th before the beat'],
      ['ghost', 'Ghost notes', 'knob', [0, 100], 30, 'Quiet snares between the backbeats'],
      ['vary', 'Variation', 'knob', [0, 100], 40, 'How much each bar differs from the first']
    ],
    Ends: [
      [
        'fill',
        'Fills',
        'seg',
        [
          ['0', 'Off'],
          ['2', 'Every 2'],
          ['4', 'Every 4'],
          ['8', 'Every 8']
        ],
        '4',
        'A fill at the end of every few bars'
      ],
      [
        'fillStyle',
        'Fill style',
        'seg',
        [
          ['roll', 'Snare roll'],
          ['toms', 'Toms'],
          ['stutter', 'Kick stutter'],
          ['drop', 'Drop-out']
        ],
        'roll',
        'What the fill does'
      ],
      ['crash', 'Crash on 1', 'toggle', null, true, 'A crash at the start'],
      ['human', 'Humanize', 'knob', [0, 100], 35, 'Velocity like a drummer played it']
    ]
  },
  hats: {
    Rate: [
      [
        'rate',
        'Rate',
        'seg',
        [
          ['4', '¼'],
          ['8', '8ths'],
          ['off', 'Offbeat'],
          ['16', '16ths'],
          ['gallop', 'Gallop']
        ],
        '16',
        'How often the hat plays'
      ],
      [
        'cym',
        'Cymbal',
        'seg',
        [
          ['closed', 'Closed hat'],
          ['ride', 'Ride'],
          ['both', 'Hat + ride']
        ],
        'closed',
        'Which cymbal keeps time'
      ]
    ],
    Movement: [
      [
        'accent',
        'Accents',
        'seg',
        [
          ['down', 'Downbeat'],
          ['off', 'Offbeat'],
          ['gallop', 'Gallop'],
          ['push', 'Push'],
          ['wave', 'Wave']
        ],
        'off',
        'Where the loud hits fall'
      ],
      ['dyn', 'Dynamics', 'knob', [0, 100], 55, 'Loud against soft'],
      ['gaps', 'Gaps', 'knob', [0, 100], 15, 'Leave some hits out (Euclidean, so it still grooves)'],
      ['human', 'Humanize', 'knob', [0, 100], 30, 'A drummer’s wobble']
    ],
    Opens: [
      [
        'open',
        'Open hats',
        'seg',
        [
          ['none', 'None'],
          ['off', 'Offbeats'],
          ['end', 'Bar ends'],
          ['euclid', 'Euclid']
        ],
        'end',
        'Where the open hat goes'
      ],
      ['openAmt', 'Open amount', 'knob', [0, 100], 40, 'How many open hats'],
      ['rolls', 'Rolls', 'knob', [0, 100], 20, 'Trap-style 32nd rolls'],
      [
        'rollStyle',
        'Roll shape',
        'seg',
        [
          ['32', '32nds'],
          ['burst', 'Burst'],
          ['ramp', 'Ramp up']
        ],
        '32',
        'How a roll goes'
      ]
    ]
  },
  perc: {
    Pattern: [
      [
        'clave',
        'Start from',
        'list',
        [
          ['none', 'Euclid only'],
          ['Son Clave 3-2', 'Son Clave 3-2'],
          ['Son Clave 2-3', 'Son Clave 2-3'],
          ['Rumba Clave', 'Rumba Clave'],
          ['Bossa Nova', 'Bossa Nova'],
          ['Tresillo', 'Tresillo'],
          ['Cinquillo', 'Cinquillo'],
          ['Shiko', 'Shiko'],
          ['Soukous', 'Soukous'],
          ['Gahu', 'Gahu'],
          ['Dembow', 'Dembow']
        ],
        'none',
        'A world bell pattern for the first layer'
      ],
      ['answer', 'Call and response', 'toggle', null, false, 'Layer 2 answers in the second half of the bar']
    ],
    'Layer 1': [
      [
        'v1',
        'Sound',
        'seg',
        [
          ['1', 'Rim'],
          ['11', 'Perc'],
          ['3', 'Clap'],
          ['10', 'Ride']
        ],
        '1',
        null
      ],
      ['k1', 'Hits', 'knob', [0, 16], 5, 'Hits in the cycle'],
      ['n1', 'Cycle', 'knob', [3, 16], 16, 'Steps before it repeats: not 16 runs against the bar'],
      ['r1', 'Rotate', 'knob', [0, 15], 0, 'Turn the pattern']
    ],
    'Layer 2': [
      [
        'v2',
        'Sound',
        'seg',
        [
          ['11', 'Perc'],
          ['6', 'Low tom'],
          ['7', 'Mid tom'],
          ['8', 'High tom']
        ],
        '11',
        null
      ],
      ['k2', 'Hits', 'knob', [0, 16], 3, null],
      ['n2', 'Cycle', 'knob', [3, 16], 12, null],
      ['r2', 'Rotate', 'knob', [0, 15], 2, null]
    ],
    'Layer 3': [
      [
        'v3',
        'Sound',
        'seg',
        [
          ['0', 'Off'],
          ['6', 'Low tom'],
          ['8', 'High tom'],
          ['3', 'Clap']
        ],
        '0',
        null
      ],
      ['k3', 'Hits', 'knob', [0, 16], 2, null],
      ['n3', 'Cycle', 'knob', [3, 16], 7, null],
      ['r3', 'Rotate', 'knob', [0, 15], 0, null]
    ],
    Feel: [
      [
        'accent',
        'Accents',
        'seg',
        [
          ['down', 'Downbeat'],
          ['off', 'Offbeat'],
          ['wave', 'Wave']
        ],
        'down',
        null
      ],
      ['human', 'Humanize', 'knob', [0, 100], 40, null]
    ]
  },
  bass: {
    Feel: [
      [
        'feel',
        'Feel',
        'list',
        [
          ['root', 'Root Pulse'],
          ['fifth', 'Root and Fifth'],
          ['octave', 'Octave Jump'],
          ['roller', 'Roller (DnB)'],
          ['sync', 'Syncopated'],
          ['walk', 'Walking'],
          ['reese', 'Long Notes'],
          ['acid', 'Acid'],
          ['riff', 'Riff'],
          ['808', '808 Glide'],
          ['skank', 'Offbeat (Reggae)']
        ],
        'roller',
        'The kind of bassline'
      ],
      [
        'oct',
        'Register',
        'seg',
        [
          ['1', 'Sub'],
          ['2', 'Low'],
          ['3', 'Mid']
        ],
        '2',
        'How low it sits'
      ]
    ],
    Rhythm: [
      ['dens', 'Density', 'knob', [0, 100], 50, 'How many notes'],
      ['sync', 'Syncopation', 'knob', [0, 100], 35, 'Off the beat'],
      ['gate', 'Note length', 'knob', [0, 100], 60, 'Short and plucked, or held'],
      ['lock', 'Lock to kick', 'toggle', null, false, 'Play where the Main Drums kick plays (make drums first)']
    ],
    Notes: [
      ['approach', 'Approach notes', 'knob', [0, 100], 35, 'Passing notes leading into the next chord'],
      ['leap', 'Movement', 'knob', [0, 100], 40, 'Stay on the root, or move around the chord'],
      ['slide', 'Slides', 'knob', [0, 100], 20, 'Notes that run into the next (acid and 808 glides)']
    ]
  },
  chords: {
    Voicing: [
      [
        'voicing',
        'Voicing',
        'list',
        [
          ['triad', 'Triads'],
          ['seventh', 'Sevenths'],
          ['ninth', 'Ninths'],
          ['sus', 'Suspended'],
          ['power', 'Power (5ths)'],
          ['open', 'Open (Spread)'],
          ['quartal', 'Quartal (4ths)']
        ],
        'seventh',
        'What notes each chord has'
      ],
      [
        'reg',
        'Register',
        'seg',
        [
          ['low', 'Low'],
          ['mid', 'Mid'],
          ['high', 'High']
        ],
        'mid',
        null
      ],
      ['lead', 'Voice leading', 'toggle', null, true, 'Each chord moves as little as it can from the last']
    ],
    Rhythm: [
      [
        'rhythm',
        'Rhythm',
        'list',
        [
          ['hold', 'Held'],
          ['stab', 'Offbeat Stabs'],
          ['pulse', '8th Pulse'],
          ['skank', 'Skank'],
          ['charleston', 'Charleston'],
          ['sync', 'Syncopated'],
          ['gate', 'Trance Gate'],
          ['strum', 'Strummed']
        ],
        'stab',
        'How the chords are played'
      ],
      ['dens', 'Density', 'knob', [0, 100], 50, null],
      ['gate', 'Note length', 'knob', [0, 100], 55, null],
      ['human', 'Humanize', 'knob', [0, 100], 25, null]
    ]
  },
  pad: {
    Harmony: [
      [
        'voicing',
        'Voicing',
        'seg',
        [
          ['triad', 'Triads'],
          ['seventh', 'Sevenths'],
          ['ninth', 'Ninths'],
          ['open', 'Open']
        ],
        'ninth',
        null
      ],
      [
        'motion',
        'Motion',
        'list',
        [
          ['hold', 'Held'],
          ['susp', 'Suspensions'],
          ['inner', 'Moving Inner Voice'],
          ['pedal', 'Pedal Note'],
          ['shimmer', 'Shimmer Octaves'],
          ['swell', 'Swell Pulses']
        ],
        'susp',
        'How the harmony moves inside each chord'
      ],
      [
        'reg',
        'Register',
        'seg',
        [
          ['low', 'Low'],
          ['mid', 'Mid'],
          ['high', 'High']
        ],
        'mid',
        null
      ]
    ],
    Shape: [
      ['width', 'Width', 'knob', [0, 100], 40, 'Close or spread over octaves'],
      ['dens', 'Movement', 'knob', [0, 100], 40, 'How much the inner voices move'],
      ['tie', 'Tie notes', 'toggle', null, true, 'Notes shared by two chords keep sounding']
    ]
  },
  lead: {
    Phrase: [
      [
        'form',
        'Form',
        'list',
        [
          ['hook', 'Hook (A A A A’)'],
          ['call', 'Call and Response'],
          ['aaba', 'A A B A'],
          ['seq', 'Sequence'],
          ['free', 'Through-Composed']
        ],
        'call',
        'How the motif becomes a phrase'
      ],
      [
        'contour',
        'Contour',
        'seg',
        [
          ['arch', 'Arch'],
          ['rise', 'Rise'],
          ['fall', 'Fall'],
          ['wave', 'Wave'],
          ['valley', 'Valley']
        ],
        'arch',
        'The overall shape'
      ],
      [
        'rhythm',
        'Rhythm',
        'seg',
        [
          ['sparse', 'Sparse'],
          ['sync', 'Syncopated'],
          ['flow', 'Flowing'],
          ['run', '16th runs'],
          ['tres', 'Tresillo']
        ],
        'sync',
        'The motif’s rhythm'
      ]
    ],
    Melody: [
      ['range', 'Range', 'knob', [0, 100], 45, 'From a fifth to two octaves'],
      ['leap', 'Leaps', 'knob', [0, 100], 30, 'Steps (singable) or leaps (dramatic)'],
      ['ct', 'Chord tones', 'knob', [0, 100], 70, 'Land on the chord on the strong beats'],
      ['tension', 'Tension', 'knob', [0, 100], 25, '9ths, 11ths and 13ths on the weak beats']
    ],
    Space: [
      ['rest', 'Rests', 'knob', [0, 100], 35, 'Room to breathe'],
      ['gate', 'Note length', 'knob', [0, 100], 60, null],
      [
        'reg',
        'Register',
        'seg',
        [
          ['low', 'Low'],
          ['mid', 'Mid'],
          ['high', 'High']
        ],
        'mid',
        null
      ]
    ],
    Develop: [
      ['dvSeq', 'Sequence', 'toggle', null, true, 'Repeat the motif a step higher or lower'],
      ['dvInv', 'Inversion', 'toggle', null, false, 'Answer with the motif upside down'],
      ['dvRet', 'Retrograde', 'toggle', null, false, 'Answer with the motif backwards'],
      ['dvAug', 'Augmentation', 'toggle', null, false, 'The last phrase in longer notes'],
      ['dvOrn', 'Ornaments', 'toggle', null, false, 'Grace notes and turns']
    ]
  },
  pluck: {
    Arpeggio: [
      [
        'mode',
        'Pattern',
        'list',
        [
          ['up', 'Up'],
          ['down', 'Down'],
          ['updown', 'Up and Down'],
          ['converge', 'Converge'],
          ['random', 'Random'],
          ['alberti', 'Broken (Alberti)'],
          ['pedal', 'Pedal Tone'],
          ['thumb', 'Thumb and Fingers']
        ],
        'updown',
        'The order the notes go in'
      ],
      [
        'rate',
        'Rate',
        'seg',
        [
          ['8', '8ths'],
          ['16', '16ths'],
          ['gallop', 'Gallop'],
          ['tres', 'Tresillo']
        ],
        '16',
        null
      ],
      [
        'octs',
        'Octaves',
        'seg',
        [
          ['1', '1'],
          ['2', '2'],
          ['3', '3']
        ],
        '2',
        'How far it climbs'
      ]
    ],
    Notes: [
      [
        'notes',
        'Notes',
        'seg',
        [
          ['triad', 'Triad'],
          ['seventh', '7th'],
          ['add9', 'Add 9'],
          ['scale', 'Scale']
        ],
        'seventh',
        'Which notes it uses'
      ],
      [
        'reg',
        'Register',
        'seg',
        [
          ['low', 'Low'],
          ['mid', 'Mid'],
          ['high', 'High']
        ],
        'mid',
        null
      ]
    ],
    Shape: [
      ['gate', 'Gate', 'knob', [0, 100], 45, 'Note length'],
      ['acc', 'Accents', 'knob', [0, 16], 5, 'Euclidean accents per bar'],
      ['gaps', 'Gaps', 'knob', [0, 100], 10, 'Leave some notes out'],
      ['human', 'Humanize', 'knob', [0, 100], 20, null]
    ]
  }
};
/** Every control of a kind, in one list. */
export const controlsOf = type => Object.values(PB_CONTROLS[type]).flat();
/** A kind's settings at their defaults. */
export const defaultsOf = type => Object.fromEntries(controlsOf(type).map(c => [c[0], c[4]]));
