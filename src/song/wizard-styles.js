// The song wizard's choices: picking a style, its default sections and the patterns that fill them.
//
// Reads: WIZ, FAC, DEV.
import { NOTE_NAMES } from '../core/theory.js';
import { FAC } from '../library/factory.js';
import { DEV, devOn, oneKit } from '../core/device.js';
import { facById } from '../library/index.js';
import { SHORT } from './library-panel.js';
import { hashStr, mulberry } from '../core/random.js';
import { DNB_KINDS, HH_KINDS, KIND_TIPS, STRUCT, STYLES } from '../library/styles.js';
import { WIZ } from './wizard-ui.js';
import { lvFlavor, lvPool, lvProg } from '../library/pools.js';
import { moodFilter } from '../library/mood.js';
import { buildTrack, kitTrack, poolOf, slotOf, trackOf, tracksFor, tracksOf } from '../core/tracks.js';

export const kindsOf = fam => (fam === 'dnb' || fam === 'edm' ? DNB_KINDS : HH_KINDS);
STRUCT.edm = STRUCT.dnb;
STRUCT.song = STRUCT.hh;
STRUCT.heavy = STRUCT.hh;
KIND_TIPS.edm = KIND_TIPS.dnb;
KIND_TIPS.song = KIND_TIPS.hh;
KIND_TIPS.heavy = {
  intro: 'Open on the riff alone, or a count-in and feedback, before the drums crash in.',
  verse: 'Lock the bass to the guitar riff and keep the beat driving: the verse is the riff.',
  hook: 'Open up for the chorus: a bigger beat, ringing chords, the lead or gang shouts.',
  bridge: 'Drop to a half-time crush or a breakdown, then hit the last chorus harder.',
  outro: 'End on a held chord and a crash, or stop dead on one hit.'
};
export const KEYTXT = (n, sc) => NOTE_NAMES[n] + ((sc || 'minor') === 'minor' ? ' minor' : ' major');
STYLES.forEach(s => {
  if (!s.genre) s.genre = s.fam === 'dnb' ? 'dnb' : 'hiphop';
});
(function addStyles() {
  const T = (id, fam, name, vibe, bpm, swing, scale, keys, tips, bassName) => ({
    id,
    fam,
    name,
    vibe,
    bpm,
    swing,
    scale,
    keys,
    tips,
    bassName
  });
  const MIN = a => a.map(([r, w]) => [r, w]);
  const list = [
    T(
      'deephouse',
      'edm',
      'Deep House',
      'Warm, soft chords over a steady four-on-the-floor kick.',
      [120, 124, 122],
      52,
      'minor',
      [
        [9, 'Am: warm and the most common deep house key.'],
        [0, 'Cm: dark and smooth.'],
        [2, 'Dm: mellow and open.']
      ],
      [
        'Keep chords soft and slightly behind the kick so the groove can breathe.',
        'The offbeat open hat is the signature. Keep it steady.',
        'Add a shaker layer for movement.'
      ],
      'Sub'
    ),
    T(
      'classichouse',
      'edm',
      'Classic House',
      'Piano-style stabs, bouncy bass and a clap on 2 and 4.',
      [122, 128, 125],
      54,
      'minor',
      [
        [9, 'Am: bright and classic.'],
        [2, 'Dm: soulful.'],
        [7, 'Gm: punchy.']
      ],
      [
        'Short chord stabs on the offbeats are the heart of the sound.',
        'A clap on beats 2 and 4 with a shuffled hat keeps it groovy.'
      ],
      'Bass'
    ),
    T(
      'techhouse',
      'edm',
      'Tech House',
      'Tight, groovy and percussive with a rolling bass.',
      [124, 130, 126],
      50,
      'minor',
      [
        [9, 'Am: tight and common.'],
        [0, 'Cm: dark and driving.'],
        [5, 'Fm: heavy low end.']
      ],
      [
        'Keep the bass short and rolling so it locks to the kick.',
        'Layer percussion (rim, shaker, congas) for the tech groove.'
      ],
      'Bass'
    ),
    T(
      'afrohouse',
      'edm',
      'Afro House',
      'Warm percussion layers with a deep, flowing bassline.',
      [118, 126, 122],
      54,
      'minor',
      [
        [9, 'Am: warm and open.'],
        [2, 'Dm: soulful.'],
        [4, 'Em: bright.']
      ],
      [
        'Percussion does the talking: stack congas, shakers and rims.',
        'Keep chords sparse and let a simple melody float on top.'
      ],
      'Sub'
    ),
    T(
      'techno',
      'edm',
      'Techno',
      'Hard, driving and hypnotic.',
      [128, 142, 135],
      50,
      'minor',
      [
        [9, 'Am: the classic dark tone.'],
        [0, 'Cm: heavy.'],
        [4, 'Em: tense and open.']
      ],
      [
        'Repetition is the point. Change one thing every 8 bars.',
        'A steady rumble bass under a hard kick fills the low end.'
      ],
      'Rumble'
    ),
    T(
      'minimal',
      'edm',
      'Minimal Techno',
      'Sparse, hypnotic and full of small details.',
      [122, 132, 128],
      52,
      'minor',
      [
        [9, 'Am: neutral and clean.'],
        [2, 'Dm: subtle.'],
        [0, 'Cm: dark.']
      ],
      ['Use fewer layers and let small changes carry the energy.', 'Leave space. A silent bar is a strong move.'],
      'Bass'
    ),
    T(
      'acidtechno',
      'edm',
      'Acid Techno',
      'Squelchy acid lines over a pounding kick.',
      [126, 138, 132],
      50,
      'minor',
      [
        [9, 'Am: the classic acid key.'],
        [0, 'Cm: aggressive.'],
        [4, 'Em: biting.']
      ],
      [
        'The acid line is the star. Automate cutoff (CC 74) to make it squelch.',
        'Keep drums plain so the bassline cuts through.'
      ],
      'Acid'
    ),
    T(
      'ukgarage',
      'edm',
      'UK Garage',
      'Skippy 2-step drums with a bouncing sub.',
      [128, 136, 132],
      58,
      'minor',
      [
        [9, 'Am: smooth.'],
        [0, 'Cm: dark and soulful.'],
        [2, 'Dm: warm.']
      ],
      [
        'Use swing (56–60%) and keep the kick off the beat for the 2-step feel.',
        'Chopped chord stabs and shuffled hats finish the sound.'
      ],
      'Sub'
    ),
    T(
      'speedgarage',
      'edm',
      'Speed Garage',
      'Faster, heavier garage with a rolling bass.',
      [132, 140, 136],
      56,
      'minor',
      [
        [9, 'Am: tight.'],
        [0, 'Cm: heavy.'],
        [5, 'Fm: deep low end.']
      ],
      ['Keep the bass rolling and the snare crisp.', 'Use fills on the last bar of every 8 for energy.'],
      'Bass'
    ),
    T(
      'dubstep',
      'edm',
      'Dubstep',
      'Half-time weight with a wobbling bass.',
      [138, 142, 140],
      50,
      'minor',
      [
        [5, 'Fm: deep and heavy.'],
        [7, 'Gm: punchy.'],
        [4, 'Em: big sub.']
      ],
      [
        'The snare lands on beat 3, so bass hits can be long and slow.',
        'Automate cutoff (CC 74) for the wobble if your sound does not have an LFO.'
      ],
      'Wobble'
    ),
    T(
      'riddim',
      'edm',
      'Riddim',
      'Minimal, repetitive bass hits with big gaps.',
      [145, 155, 150],
      50,
      'minor',
      [
        [5, 'Fm: weighty.'],
        [7, 'Gm: sharp.'],
        [4, 'Em: deep.']
      ],
      ['Keep the pattern simple and repetitive. The sound design does the work.', 'Leave gaps so each hit lands hard.'],
      'Wobble'
    ),
    T(
      'trance',
      'edm',
      'Trance',
      'Euphoric, driving and melodic with a long build.',
      [134, 142, 138],
      50,
      'minor',
      [
        [9, 'Am: the classic trance key.'],
        [4, 'Em: uplifting.'],
        [2, 'Dm: emotional.']
      ],
      [
        'Build tension with filter and volume automation across a long build.',
        'A rolling offbeat bass keeps the energy up.'
      ],
      'Bass'
    ),
    T(
      'progtrance',
      'edm',
      'Progressive Trance',
      'Slower, deeper and more gradual builds.',
      [124, 134, 130],
      50,
      'minor',
      [
        [9, 'Am: warm.'],
        [2, 'Dm: moody.'],
        [7, 'Gm: dark.']
      ],
      [
        'Make changes gradual: fade parts in and out with the Shape editor.',
        'Long pads and a simple arpeggio carry the mood.'
      ],
      'Bass'
    ),
    T(
      'electro',
      'edm',
      'Electro',
      'Robotic bounce and punchy drum machine hits.',
      [118, 130, 125],
      50,
      'minor',
      [
        [9, 'Am: classic.'],
        [0, 'Cm: dark.'],
        [4, 'Em: sharp.']
      ],
      ['Syncopated kicks and a tight clap are the base.', 'A simple, bouncy bass with a synthetic lead works well.'],
      'Bass'
    ),
    T(
      'breakbeat',
      'edm',
      'Breakbeat',
      'Chopped breaks and big funky bass.',
      [125, 138, 130],
      54,
      'minor',
      [
        [9, 'Am: funky.'],
        [0, 'Cm: dark.'],
        [2, 'Dm: warm.']
      ],
      ['The break drives the track, so keep the bass simple.', 'Use ghost snares and a swung hat for the funk.'],
      'Bass'
    ),
    T(
      'funk',
      'song',
      'Funk',
      'Tight pocket, slap-style bass and syncopated chords.',
      [96, 112, 105],
      56,
      'major',
      [
        [0, 'C: bright and easy.'],
        [7, 'G: classic funk.'],
        [5, 'F: warm.']
      ],
      [
        'Keep every part short and syncopated. Space is part of the groove.',
        'Ghost notes on the snare add the pocket.'
      ],
      'Bass'
    ),
    T(
      'disco',
      'song',
      'Disco',
      'Four-on-the-floor, octave bass and sparkling chords.',
      [112, 124, 118],
      52,
      'major',
      [
        [0, 'C: bright.'],
        [7, 'G: classic.'],
        [5, 'F: warm.']
      ],
      [
        'Octave bass and an open hat on the offbeat are the signature.',
        'Keep the kick on every beat and the strings or chords lush.'
      ],
      'Bass'
    ),
    T(
      'nudisco',
      'song',
      'Nu-Disco',
      'Modern disco groove with warm synths.',
      [112, 122, 116],
      52,
      'major',
      [
        [0, 'C: bright.'],
        [5, 'F: warm.'],
        [10, 'B♭: smooth.']
      ],
      ['Combine a disco bass with soft synth chords.', 'Use filter automation on the chords to build energy.'],
      'Bass'
    ),
    T(
      'reggae',
      'song',
      'Reggae',
      'One-drop rhythm with a deep, melodic bass.',
      [68, 84, 75],
      56,
      'major',
      [
        [0, 'C: easy and open.'],
        [7, 'G: classic.'],
        [2, 'D: warm.']
      ],
      [
        'The kick and snare land together on beat 3 (the one drop).',
        'Let the bass be melodic and deep, with chord skanks on the offbeats.'
      ],
      'Bass'
    ),
    T(
      'dub',
      'song',
      'Dub',
      'Heavy bass, space and echo.',
      [64, 78, 70],
      54,
      'major',
      [
        [0, 'C: warm.'],
        [7, 'G: open.'],
        [5, 'F: deep.']
      ],
      [
        'Strip parts in and out like a mixing desk. Use mute and fades.',
        'Leave lots of space and let the bass carry the track.'
      ],
      'Sub'
    ),
    T(
      'dancehall',
      'song',
      'Dancehall',
      'Punchy drums with a bouncing riddim.',
      [90, 106, 98],
      52,
      'major',
      [
        [0, 'C: bright.'],
        [7, 'G: punchy.'],
        [9, 'A: sharp.']
      ],
      ['Short, bouncy bass and sparse chords.', 'Use a rim or snare accent pattern that skips around the beat.'],
      'Bass'
    ),
    T(
      'reggaeton',
      'song',
      'Reggaeton',
      'Dembow rhythm and a catchy minor-key hook.',
      [88, 100, 94],
      50,
      'minor',
      [
        [9, 'Am: the classic reggaeton key.'],
        [2, 'Dm: warm.'],
        [7, 'Gm: punchy.']
      ],
      ['The dembow snare pattern is the signature. Keep it steady.', 'Add a simple, singable lead and a deep bass.'],
      '808'
    ),
    T(
      'afrobeats',
      'song',
      'Afrobeats',
      'Warm, syncopated percussion with a pocket bass.',
      [96, 108, 100],
      54,
      'minor',
      [
        [9, 'Am: warm.'],
        [2, 'Dm: soulful.'],
        [4, 'Em: bright.']
      ],
      ['Layer congas, shakers and rim shots for the polyrhythm.', 'Keep chords light and the bass in the pocket.'],
      'Bass'
    ),
    T(
      'synthwave',
      'song',
      'Synthwave',
      'Retro, neon-lit drive with gated drums and big synths.',
      [92, 115, 100],
      50,
      'minor',
      [
        [9, 'Am: the retro default.'],
        [4, 'Em: moody.'],
        [2, 'Dm: warm.']
      ],
      [
        'Gated snare, driving 8th-note bass and big pads define the sound.',
        'Add a simple lead melody and arpeggio over the top.'
      ],
      'Bass'
    ),
    T(
      'pop',
      'song',
      'Pop',
      'Clean, bright and memorable, with strong hooks.',
      [100, 128, 118],
      50,
      'major',
      [
        [0, 'C: bright and easy.'],
        [7, 'G: open and popular.'],
        [2, 'D: sparkling.']
      ],
      [
        'Hooks matter most. Keep the lead simple and repeated.',
        'Use the bridge to change the chords before the final hook.'
      ],
      'Bass'
    ),
    T(
      'indie',
      'song',
      'Indie',
      'Jangly, light and organic.',
      [100, 130, 120],
      52,
      'major',
      [
        [2, 'D: jangly.'],
        [7, 'G: open.'],
        [9, 'A: bright.']
      ],
      ['Keep drums simple and loose, with a gentle swing.', 'Layer a pad and a simple lead for atmosphere.'],
      'Bass'
    ),
    T(
      'ambient',
      'song',
      'Ambient',
      'Slow, spacious pads and sparse percussion.',
      [60, 85, 70],
      50,
      'minor',
      [
        [9, 'Am: calm.'],
        [0, 'Cm: dark.'],
        [2, 'Dm: warm.']
      ],
      [
        'Fade parts in and out slowly with the Shape editor.',
        'Use long pads and sparse hits. Silence is part of the music.'
      ],
      'Sub'
    ),
    T(
      'cinematic',
      'song',
      'Cinematic',
      'Big, slow builds with deep drones and hits.',
      [65, 95, 80],
      50,
      'minor',
      [
        [9, 'Am: emotional.'],
        [0, 'Cm: dramatic.'],
        [2, 'Dm: epic.']
      ],
      [
        'Build energy with long swells: automate volume or filter across the section.',
        'Use deep sub hits and a tom or crash at the big moments.'
      ],
      'Sub'
    ),
    T(
      'phonk',
      'hh',
      'Phonk',
      'Cowbells, distorted 808s and a dark, driving groove.',
      [120, 145, 130],
      50,
      'minor',
      [
        [0, 'Cm: dark and heavy.'],
        [5, 'Fm: deep.'],
        [7, 'Gm: punchy.']
      ],
      ['The cowbell pattern and a heavy 808 define the sound.', 'Keep the melody dark and repetitive.'],
      '808'
    ),
    /* Big Beat's patterns are their own genre, added with the packs at start-up (library/bigbeat-pack.js) */
    {
      ...T(
        'bigbeat',
        'edm',
        'Big Beat',
        'Chopped funk breaks, distorted riffs, stabs and sirens: late-90s breakbeat rock-dance.',
        [110, 140, 128],
        54,
        'minor',
        [
          [4, 'Em: the classic riff key, big and open.'],
          [9, 'Am: gritty and driving.'],
          [2, 'Dm: dark and heavy.'],
          [7, 'Gm: punchy low end.']
        ],
        [
          'The break is the star: keep the kit loud and the tambourine going.',
          'A distorted riff on the bass and one stab or siren on top is enough. Drop everything but the drums, then slam it back in.',
          'Builds are snare rolls that speed up into a crash. Big Beat loves a hard drop.'
        ],
        'Bass'
      ),
      genre: 'bigbeat'
    },
    /* two more drum and bass styles: their beats are drum and bass's own (drumsLike), their parts the genre's */
    {
      ...T(
        'rollers',
        'dnb',
        'Rollers',
        'Minimal, rolling drum and bass: a steady two-step, a sub that rolls under it and very little on top.',
        [172, 176, 174],
        50,
        'minor',
        [
          [2, 'Dm: deep and rolling.'],
          [5, 'Fm: heavy sub weight.'],
          [9, 'Am: clean and moody.']
        ],
        [
          'The groove is the track: keep the two-step steady and let the bassline roll for 16 bars at a time.',
          'One small stab or a vocal chop is plenty on top. Change the hats, not the beat.',
          'Mix the sub loud and mono; leave the mids for the snare.'
        ],
        'Sub'
      ),
      genre: 'dnb',
      drumsLike: ['neuro', 'liquid']
    },
    {
      ...T(
        'dancefloor',
        'dnb',
        'Dancefloor DnB',
        'Big festival drum and bass: a punchy beat, a bouncing bass, huge chords and a hook to sing.',
        [172, 176, 174],
        50,
        'minor',
        [
          [9, 'Am: bright and anthemic.'],
          [4, 'Em: big and open.'],
          [7, 'Gm: punchy.']
        ],
        [
          'Build the drop around one big hook and a bass that bounces with the kick.',
          'Big chords in the breakdown, then a long build with a snare roll.',
          'Keep the energy up: change the bass in the second drop.'
        ],
        'Bass'
      ),
      genre: 'dnb',
      drumsLike: ['jumpup', 'liquid']
    },
    {
      ...T(
        'darkstep',
        'dnb',
        'Darkstep',
        'Faster and darker drum and bass at 180: busy, chopped breaks, a menacing Reese and cold, horror-film stabs.',
        [176, 184, 180],
        50,
        'minor',
        [
          [5, 'Fm: dark and heavy.'],
          [1, 'C#m: menacing.'],
          [6, 'F#m: cold and tense.']
        ],
        [
          'Busy breaks and a Reese that never settles: darkstep is about tension, not a big hook.',
          'Keep the stabs short and dissonant; one horror-film sound is enough.',
          'Switch to a broken, chopped beat for the second drop instead of a new melody.'
        ],
        'Reese'
      ),
      genre: 'dnb',
      drumsLike: ['neuro', 'jungle']
    },
    /* the heavy genres (library/heavy-pack.js): guitar music, played on the MC-707's distorted guitars, bass and
       kits. The tracks are named for the band. */
    {
      ...T(
        'deathmetal',
        'heavy',
        'Death Metal',
        'Blast beats and double kick under low, chromatic tremolo riffs, slams and tritones.',
        [170, 230, 196],
        50,
        'minor',
        [
          [1, 'C#m: tuned down low, the death metal sound.'],
          [4, 'Em: standard tuning, tight and fast.'],
          [0, 'Cm: heavy and dark.'],
          [2, 'Dm: drop D crush.']
        ],
        [
          'Switch between a blast and a double-kick march every 4 or 8 bars: the contrast is the power.',
          'Riffs live on the root with a flat second and the tritone. Keep the bass locked to the guitar.',
          'Drop to the slam or doom groove for the heaviest part, then blast back in.'
        ],
        'Bass'
      ),
      genre: 'deathmetal',
      names: ['Kit', 'Cymbals', 'Toms', 'Bass', 'Guitar', 'Pad', 'Lead gtr', 'Guitar 2']
    },
    {
      ...T(
        'thrash',
        'heavy',
        'Thrash',
        'The thrash beat, gallops and downpicked 16ths: fast, tight riffs and twin-guitar leads.',
        [150, 220, 182],
        50,
        'minor',
        [
          [4, 'Em: the open E chug, thrash’s home.'],
          [9, 'Am: bright and biting.'],
          [2, 'Dm: heavy.']
        ],
        [
          'The thrash beat (kick on the beat, snare on the and) drives the verse; open up to the backbeat for the chorus.',
          'Downpick the riff on the guitar and bass together; a gallop makes it charge.',
          'Save the twin lead for after the second chorus, over a half-time crush.'
        ],
        'Bass'
      ),
      genre: 'thrash',
      names: ['Kit', 'Cymbals', 'Toms', 'Bass', 'Guitar', 'Pad', 'Lead gtr', 'Guitar 2']
    },
    {
      ...T(
        'punk',
        'heavy',
        'Punk',
        'Fast, loud and simple: downstroke power chords, the punk beat and the polka skank, gang shouts.',
        [150, 210, 180],
        50,
        'major',
        [
          [4, 'E: open and loud.'],
          [9, 'A: bright.'],
          [2, 'D: big chorus key.']
        ],
        [
          'Three or four chords, downstrokes on every 8th, and the bass on the roots.',
          'Verse on the punk beat, chorus on the skank or a half-time stomp with gang shouts.',
          'Stop dead for a bar, count back in, and go.'
        ],
        'Bass'
      ),
      genre: 'punk',
      names: ['Kit', 'Cymbals', 'Toms', 'Bass', 'Guitar', 'Gang', 'Lead gtr', 'Guitar 2']
    },
    {
      ...T(
        'hardcore',
        'heavy',
        'Hardcore',
        'Hardcore punk: fast skank and d-beat parts, then two-steps and breakdowns to mosh to.',
        [130, 200, 168],
        50,
        'minor',
        [
          [4, 'Em: the chug key.'],
          [2, 'Dm: drop D breakdowns.'],
          [1, 'C#m: heavy and low.']
        ],
        [
          'Fast part, two-step, breakdown: the breakdown is the payoff, so keep it simple and heavy.',
          'The kick follows the guitar’s chugs in the breakdown; the crash or china on every beat.',
          'Gang shouts on the chorus. Stop the band for one hit before the last breakdown.'
        ],
        'Bass'
      ),
      genre: 'hardcore',
      names: ['Kit', 'Cymbals', 'Toms', 'Bass', 'Guitar', 'Gang', 'Lead gtr', 'Guitar 2']
    },
    {
      ...T(
        'powerviolence',
        'heavy',
        'Powerviolence',
        'Blasts, d-beats and sudden stops that crash into slow sludge: short, chaotic and very loud.',
        [170, 240, 208],
        50,
        'minor',
        [
          [1, 'C#m: low and filthy.'],
          [4, 'Em: fast and tight.'],
          [2, 'Dm: crushing.']
        ],
        [
          'Change the tempo feel every few bars: blast, stop, sludge, blast.',
          'Short songs: two scenes of blast, one of sludge, a stop and out.',
          'Let feedback ring in the gaps.'
        ],
        'Bass'
      ),
      genre: 'powerviolence',
      names: ['Kit', 'Cymbals', 'Toms', 'Bass', 'Guitar', 'Pad', 'Lead gtr', 'Guitar 2']
    }
  ];
  list.forEach(m => {
    const gf = FAC.find(f => f.gen && f.styles && f.styles.includes(m.id));
    const genre = m.genre || (gf ? gf.genre : 'house');
    const pools = {},
      more = {};
    ['kit', 'hats', 'perc', 'fill', 'intro', 'bass', 'chords', 'pad', 'lead', 'pluck'].forEach(pool => {
      const all = FAC.filter(f => f.gen && f.pool === pool && f.styles.includes(m.id)).map(f => f.id);
      pools[pool] = all.slice(0, 10);
      more[pool] = all;
    });
    STYLES.push({ ...m, genre, pools, more, ...(m.genre ? { _genre: m.genre } : {}) });
    SHORT[m.id] = m.name;
  });
})();

export function defaultSecs(st, presetId) {
  const list = STRUCT[st.fam];
  const def =
    list.find(x => x.id === presetId) ||
    list.find(x => x.id === (st.fam === 'dnb' || st.fam === 'edm' ? 'club' : 'full')) ||
    list[0];
  const K = kindsOf(st.fam);
  return def.secs.map(([k, b]) => ({ kind: k, bars: b, name: K[k].name }));
}
export function defaultWiz(id) {
  const st = STYLES.find(s => s.id === id);
  const preset = st.fam === 'dnb' || st.fam === 'edm' ? 'club' : 'full';
  return {
    style: id,
    seed: Math.floor(Math.random() * 1e6) + 1,
    bump: {},
    ov: {},
    bpm: st.bpm[2],
    swing: st.swing,
    key: st.keys[0][0],
    preset,
    secs: defaultSecs(st, preset),
    layers: Array(8).fill(true),
    fills: true,
    fillEvery: 8,
    complexity: 2,
    flavor: 'lively',
    modulate: { on: false, semi: 2 }
  };
}
export function chooseStyle(id) {
  Object.assign(WIZ, defaultWiz(id));
}
export function wizPlan(w) {
  const st = STYLES.find(s => s.id === w.style);
  const kinds = kindsOf(st.fam);
  let secs = (w.secs && w.secs.length ? w.secs : defaultSecs(st)).filter(x => kinds[x.kind]).map(x => ({ ...x }));
  if (w.complexity >= 3) {
    const out = [];
    secs.forEach(s => {
      if (s.bars >= 16 && s.bars % 8 === 0 && !/intro|outro/.test(s.kind)) {
        for (let i = 0; i < s.bars / 8; i++)
          out.push({ kind: s.kind, bars: 8, name: s.name + (i ? ' ' + (i + 1) : '') });
      } else out.push(s);
    });
    secs = out;
  }
  const picks = {};
  for (const pool of new Set([
    ...Object.keys(st.pools),
    'fill',
    'build',
    'impact',
    'acid',
    ...(oneKit() ? ['full'] : [])
  ])) {
    const arr = moodFilter(lvFlavor(lvPool(st, pool), w.flavor || 'mixed'), w.mood || null, facById).slice();
    const r = mulberry(hashStr(st.id + pool) ^ w.seed ^ ((w.bump[pool] || 0) * 7919));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    picks[pool] = arr;
  }
  const pickFrom = (spec, occ) => {
    const m = /^([a-z]+)(\d?)$/.exec(spec);
    const base = m[1];
    const v = (m[2] ? +m[2] - 1 : 0) + (occ - 1);
    const arr = picks[base];
    if (!arr || !arr.length) return { base, id: null };
    return { base, id: arr[v % arr.length] };
  };
  const occ = {};
  const sections = [];
  let start = 0,
    fillN = 0;
  secs.forEach((sec, si) => {
    occ[sec.kind] = (occ[sec.kind] || 0) + 1;
    const K = kinds[sec.kind];
    const cells = {};
    for (let t = 0; t < 8; t++) {
      /* rows name the default layout's tracks: each track takes its job's row (an acid track plays acid lines) */
      const sl = slotOf(t),
        row = K.rows[sl],
        spec = row && poolOf(t) === 'acid' ? row.replace(/^[a-z]+/, 'acid') : row;
      if (!spec || !w.layers[t]) continue;
      if (w.complexity === 1 && (sl === 2 || sl === 7)) continue;
      const pk = pickFrom(spec, occ[sec.kind]);
      if (!pk.id) continue;
      if (sl === 4 && K.rows[3] && picks.bass) {
        const bk = new Set(
          picks.bass
            .map(facById)
            .filter(f => f && lvProg(f))
            .map(f => lvProg(f) + '|' + f.bars)
        );
        const arr = picks[pk.base];
        const i0 = arr.indexOf(pk.id);
        for (let k = 0; k < arr.length; k++) {
          const g = facById(arr[(i0 + k) % arr.length]);
          if (g && lvProg(g) && bk.has(lvProg(g) + '|' + g.bars)) {
            pk.id = g.id;
            break;
          }
        }
      }
      const ovv = w.ov[si + ':' + t];
      cells[t] = { id: ovv !== undefined ? (ovv === '' ? null : ovv) : pk.id, pool: pk.base, auto: pk.id };
    }
    if (oneKit()) {
      const fk = picks.full && picks.full.length ? picks.full[(occ[sec.kind] - 1 + si) % picks.full.length] : null,
        k0 = trackOf(0),
        ov0 = w.ov[si + ':' + k0];
      if (cells[k0] && fk) {
        cells[k0].pool = 'full';
        cells[k0].auto = fk;
        if (ov0 === undefined) cells[k0].id = fk;
      }
      tracksFor([1, 2]).forEach(t => delete cells[t]);
    }
    /* the tracks the MC-101 does not have play nothing (whatever their roles) */
    if (DEV === '101') [0, 1, 2, 3, 4, 5, 6, 7].filter(t => !devOn(t)).forEach(t => delete cells[t]);
    const c4 = cells[trackOf(4)],
      fch = c4 && c4.id && facById(c4.id),
      prog = lvProg(fch);
    if (prog)
      [3, 5, 7].flatMap(tracksOf).forEach(t => {
        const c = cells[t];
        if (!c || !c.id || w.ov[si + ':' + t] !== undefined) return;
        const f = facById(c.id);
        if (f && lvProg(f) === prog && f.bars === fch.bars) return;
        const ok = id => {
          const g = facById(id);
          return g && lvProg(g) === prog && g.bars === fch.bars;
        };
        const alt = (picks[c.pool] || []).find(ok) || lvPool(st, c.pool).find(ok);
        if (alt) {
          c.id = alt;
          c.auto = alt;
        }
      });
    sections.push({
      kind: sec.kind,
      name: sec.name || K.name,
      bars: sec.bars,
      start,
      si,
      cells,
      e: K.e,
      fills: []
    });
    start += sec.bars;
  });
  const fe = w.complexity >= 3 ? Math.min(w.fillEvery || 8, 4) : w.fillEvery || 8;
  sections.forEach((sec, i) => {
    const next = sections[i + 1];
    const c0 = sec.cells[kitTrack()];
    if (!w.fills || !c0 || !c0.id || (c0.pool !== 'kit' && c0.pool !== 'full') || !picks.fill || !picks.fill.length)
      return;
    const set = new Set();
    if (w.complexity === 1) {
      if (next && next.e > sec.e && sec.bars >= 2) set.add(sec.bars - 1);
    } else {
      for (let b = fe; b <= sec.bars; b += fe) if (b < sec.bars || next) set.add(b - 1);
      if (sec.bars % fe !== 0 && sec.bars >= 4 && next) set.add(sec.bars - 1);
    }
    [...set]
      .filter(x => x > 0)
      .sort((a, b) => a - b)
      .forEach(bar => sec.fills.push({ bar, id: picks.fill[fillN++ % picks.fill.length] }));
  });
  if (
    w.fills &&
    w.complexity >= 2 &&
    (DEV === '101' || w.layers[buildTrack()] !== false) &&
    picks.build &&
    picks.build.length
  ) {
    let bn = 0;
    sections.forEach((sec, i) => {
      const next = sections[i + 1];
      if (!next || sec.bars < 4) return;
      if (!(sec.kind === 'build' || next.e - sec.e >= 3)) return;
      const len = sec.bars >= 8 ? 8 : 4,
        id = picks.build.find(x => facById(x).bars === len) || picks.build[0];
      sec.build = { bar: sec.bars - len, len, id };
      if (picks.impact && picks.impact.length) next.impact = picks.impact[bn++ % picks.impact.length];
    });
  }
  return { sections, total: start, st };
}
