// Pattern Builder's styles: each sets the tempo, swing, mode and chords, and a feel for every kind of
// pattern (on top of the kinds' defaults in pb-params.js). Pure data.

/**
 * The styles: [id, name, bpm, swing, mode, progression, chord length in steps, and settings for each kind].
 * Picking one sets the tempo, swing, key colour and chords, and a feel for every kind.
 */
export const PB_STYLES = [
  [
    'dnb',
    'Drum and Bass',
    174,
    0,
    'minor',
    'i bVI bIII bVII',
    32,
    {
      kit: { groove: 'twostep' },
      hats: { rate: '16', open: 'end' },
      bass: { feel: 'roller' },
      chords: { rhythm: 'stab', voicing: 'ninth' },
      lead: { rhythm: 'sync' },
      pluck: { rate: '16' }
    }
  ],
  [
    'jungle',
    'Jungle',
    168,
    0,
    'minor',
    'i iv',
    32,
    {
      kit: { groove: 'amen', ghost: 60, vary: 70 },
      hats: { rate: '16', cym: 'ride' },
      bass: { feel: 'reese' },
      chords: { rhythm: 'hold' },
      lead: { rhythm: 'sparse' }
    }
  ],
  [
    'house',
    'House',
    124,
    12,
    'dorian',
    'i IV',
    16,
    {
      kit: { groove: 'four', voice: 'clap' },
      hats: { rate: 'off', open: 'off' },
      bass: { feel: 'sync' },
      chords: { rhythm: 'stab', voicing: 'seventh' },
      lead: { rhythm: 'sync' },
      pluck: { rate: '16' }
    }
  ],
  [
    'techno',
    'Techno',
    130,
    0,
    'phrygian',
    'i bII',
    32,
    {
      kit: { groove: 'techno', voice: 'clap' },
      hats: { rate: 'off', open: 'off' },
      bass: { feel: 'roller' },
      chords: { rhythm: 'sync', voicing: 'sus' },
      lead: { rhythm: 'run' },
      pluck: { mode: 'random' }
    }
  ],
  [
    'trance',
    'Trance',
    138,
    0,
    'minor',
    'i bVI bIII bVII',
    16,
    {
      kit: { groove: 'four', voice: 'clap' },
      hats: { rate: 'off', open: 'off' },
      bass: { feel: 'octave' },
      chords: { rhythm: 'gate', voicing: 'triad' },
      lead: { rhythm: 'flow', form: 'seq' },
      pluck: { mode: 'updown', rate: '16' }
    }
  ],
  [
    'dubstep',
    'Dubstep',
    140,
    0,
    'phrygian',
    'i bII i bVII',
    32,
    {
      kit: { groove: 'halftime' },
      hats: { rate: '8' },
      bass: { feel: 'reese', oct: '1' },
      chords: { rhythm: 'hold' },
      lead: { rhythm: 'sparse' }
    }
  ],
  [
    'garage',
    'UK Garage',
    132,
    30,
    'minor',
    'i7 iv7',
    16,
    {
      kit: { groove: 'garage' },
      hats: { rate: 'gallop', open: 'off' },
      bass: { feel: 'sync' },
      chords: { rhythm: 'charleston', voicing: 'ninth' },
      lead: { rhythm: 'sync' }
    }
  ],
  [
    'boombap',
    'Boom Bap',
    90,
    55,
    'dorian',
    'i7 iv7',
    32,
    {
      kit: { groove: 'boombap', ghost: 45 },
      hats: { rate: '8', accent: 'down' },
      bass: { feel: 'walk' },
      chords: { rhythm: 'charleston', voicing: 'ninth' },
      lead: { rhythm: 'sparse' },
      pluck: { mode: 'thumb', rate: '8' }
    }
  ],
  [
    'trap',
    'Trap',
    140,
    0,
    'harmonic minor',
    'i bVI iv V',
    32,
    {
      kit: { groove: 'halftime', voice: 'clap' },
      hats: { rate: '16', rolls: 60, open: 'none' },
      bass: { feel: '808', oct: '1' },
      chords: { rhythm: 'hold' },
      lead: { rhythm: 'sync' },
      pluck: { mode: 'random', rate: '8' }
    }
  ],
  [
    'drill',
    'Drill',
    142,
    0,
    'harmonic minor',
    'i bVI i V',
    32,
    {
      kit: { groove: 'drill' },
      hats: { rate: 'gallop', rolls: 40 },
      bass: { feel: '808', oct: '1', slide: 70 },
      chords: { rhythm: 'hold' },
      lead: { rhythm: 'tres' }
    }
  ],
  [
    'breaks',
    'Breaks',
    130,
    8,
    'minor',
    'i bVII bVI bVII',
    16,
    {
      kit: { groove: 'amen' },
      hats: { rate: '16' },
      bass: { feel: 'riff' },
      chords: { rhythm: 'stab' },
      lead: { rhythm: 'sync' }
    }
  ],
  [
    'metal',
    'Metal',
    180,
    0,
    'phrygian',
    'i bII i bVII',
    16,
    {
      kit: { groove: 'double', voice: 'snare' },
      hats: { rate: '8', cym: 'ride' },
      bass: { feel: 'riff', oct: '1' },
      chords: { rhythm: 'pulse', voicing: 'power', reg: 'low' },
      lead: { rhythm: 'run', contour: 'fall' },
      pluck: { mode: 'pedal', rate: '16' }
    }
  ],
  [
    'punk',
    'Punk',
    180,
    0,
    'major',
    'I bVII IV I',
    16,
    {
      kit: { groove: 'skank', voice: 'snare' },
      hats: { rate: '8', cym: 'ride' },
      bass: { feel: 'riff' },
      chords: { rhythm: 'pulse', voicing: 'power' },
      lead: { rhythm: 'flow' }
    }
  ],
  [
    'pop',
    'Pop',
    118,
    0,
    'major',
    'I V vi IV',
    16,
    {
      kit: { groove: 'rock', voice: 'clap' },
      hats: { rate: '8' },
      bass: { feel: 'octave' },
      chords: { rhythm: 'pulse', voicing: 'triad' },
      lead: { form: 'hook', rhythm: 'sync' },
      pluck: { mode: 'updown', rate: '8' }
    }
  ],
  [
    'funk',
    'Funk and Disco',
    116,
    15,
    'dorian',
    'i7 IV7',
    16,
    {
      kit: { groove: 'four' },
      hats: { rate: '16', accent: 'off', open: 'off' },
      bass: { feel: 'octave', sync: 60 },
      chords: { rhythm: 'sync', voicing: 'ninth', reg: 'high' },
      lead: { rhythm: 'sync' }
    }
  ],
  [
    'lofi',
    'Lo-Fi',
    80,
    50,
    'major',
    'Imaj7 vi7 ii7 V7',
    32,
    {
      kit: { groove: 'boombap', ghost: 50, human: 60 },
      hats: { rate: '8', dyn: 70 },
      bass: { feel: 'walk', gate: 75 },
      chords: { rhythm: 'charleston', voicing: 'ninth', human: 70 },
      lead: { rhythm: 'sparse', rest: 60 },
      pluck: { mode: 'thumb', rate: '8' }
    }
  ],
  [
    'reggae',
    'Reggae and Dub',
    76,
    25,
    'minor',
    'i iv',
    32,
    {
      kit: { groove: 'rock', voice: 'rim' },
      hats: { rate: '8', accent: 'off' },
      bass: { feel: 'skank' },
      chords: { rhythm: 'skank', voicing: 'triad' },
      lead: { rhythm: 'sparse' }
    }
  ],
  [
    'latin',
    'Afro and Latin',
    112,
    10,
    'dorian',
    'i IV bVII i',
    16,
    {
      kit: { groove: 'dembow' },
      hats: { rate: '16' },
      perc: { clave: 'Son Clave 3-2' },
      bass: { feel: 'sync' },
      chords: { rhythm: 'sync' },
      lead: { rhythm: 'tres' },
      pluck: { rate: 'tres' }
    }
  ]
];
export const pbStyle = id => PB_STYLES.find(s => s[0] === id) || PB_STYLES[0];
