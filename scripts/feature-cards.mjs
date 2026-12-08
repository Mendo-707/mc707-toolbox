// Makes the README's pictures (docs/features/): a banner, one card per main feature (Song Mode, Scene
// Mode, Live Mode, Synth Mode, the ZenCore editor, the Slime Lab and the Pattern Builder), each a
// screenshot of the built app in a window frame beside what it does, in the feature's own colour, and a
// promo picture of the best of it all (promo.png). Drawn at 1.5x so they stay sharp on high-density
// screens. Run after npm run build:
//   node scripts/feature-cards.mjs [--site DIR]
// Needs the test tools (npm run tools). The screenshots use the tests' stand-in MIDI device.
import fs from 'node:fs';
import path from 'node:path';
import { openApp, closeBrowser, ROOT } from '../tests/helpers.mjs';

const OUT = path.join(ROOT, 'docs', 'features');
fs.mkdirSync(OUT, { recursive: true });
const NAME = 'MC707 / 101 Toolbox';
const png = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const ICON = png(path.join(ROOT, 'icon.png'));

const SYNTH = {
  names: [
    'Liquid Kit',
    'Two-Step Hats',
    'Perc Loop',
    'Reese Bass',
    'Dream Pad',
    'Lo-fi Keys',
    'Sync Lead',
    'House Pluck'
  ],
  slot: [0, 0, 0, 0, 0, 0, 0, 0],
  level: [100, 92, 80, 104, 88, 90, 96, 84],
  pan: [64, 64, 70, 64, 50, 78, 64, 58],
  rev: [0, 0, 10, 0, 40, 20, 24, 30]
};

/* ---- the screenshots ---- */
async function shots() {
  const { page, errors } = await openApp({
    viewport: { width: 1440, height: 900 },
    scale: 2,
    /* Live Mode as a new user finds it: a Composed set */
    storage: { 'mc707-synth': JSON.stringify(SYNTH), 'mc707-live': JSON.stringify({ flavor: 'composed' }) }
  });
  await page.addStyleTag({ content: '#toast{display:none!important}' });
  const raw = {};
  const shot = async n => {
    await page.waitForTimeout(500);
    const f = path.join(OUT, '.raw-' + n + '.png');
    await page.screenshot({ path: f });
    raw[n] = f;
  };
  const tab = m => page.click('#menubar .mtab[data-mode=' + m + ']');
  await page.keyboard.press('Escape');
  /* Song Mode: a composed song, its chords open in the editor */
  await page.evaluate(() => window.__app.compose.now('liquid', { minutes: 4, seed: 3 }));
  await page.waitForTimeout(400);
  /* the chords' second clip (the groove after the intro) */
  await page.locator('#arrInner .lane[data-t="4"] .clip').nth(1).click();
  /* the middle of the song, where every part plays */
  await page.evaluate(() => {
    const a = document.getElementById('arr'),
      drop = [...document.querySelectorAll('#arrInner .lane[data-t="6"] .clip')].find(c =>
        /Hook|Drop/.test(c.textContent)
      );
    a.scrollTo(drop ? drop.offsetLeft - 60 : 0, 0);
  });
  await shot('song');
  /* Scene Mode: the same song as scenes, on the board laid out like the MC-707's CLIP screen */
  await tab('scene');
  await page.waitForTimeout(800);
  await shot('scene');
  /* Live Mode: a set playing */
  await tab('live');
  await page.locator('#lvStart').click();
  await page.waitForTimeout(6000);
  await shot('live');
  await page.locator('#lvStart').click();
  await page.locator('#lvStart').click();
  await page.waitForTimeout(400);
  /* Synth Mode: eight sounds */
  await tab('synth');
  await shot('synth');
  /* the Slime Lab, with a classic sound built and variations grown */
  await tab('song');
  await page.evaluate('window.__app.zen.open(4, 0)');
  await page.waitForTimeout(600);
  await page.locator('#zcOv button', { hasText: 'Slime Lab' }).click();
  await page.locator('#labOv .lsChip[data-id="reese"]').click();
  await page.waitForTimeout(2500);
  await page.locator('#labOv .lxGrow').click();
  await page.locator('#labOv .lkKnob[data-id="body"]').hover();
  await shot('lab');
  /* the ZenCore editor: the same sound's filter page */
  await page.keyboard.press('Escape');
  await page.locator('#zcOv .zcTab', { hasText: 'Filter' }).click();
  await shot('zen');
  /* the Pattern Builder: a lead over its chords, then the band written for it */
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    localStorage.removeItem('mc707-patbuilder');
    window.__app.pb.open('lead');
  });
  await page.waitForTimeout(700);
  await shot('pb');
  await page.locator('.pbGo').click();
  await page.waitForTimeout(700);
  await shot('band');
  if (errors.length) console.warn('page errors:', errors);
  return raw;
}

/* ---- the cards ---- */
const CSS = `
*{box-sizing:border-box}
body{margin:0;width:1600px;height:1000px;color:#f1eee8;font-family:Inter,"DejaVu Sans",sans-serif;overflow:hidden;position:relative;
  background:radial-gradient(900px 620px at 92% 18%,color-mix(in srgb,var(--ac) 30%,transparent),transparent 62%),
  radial-gradient(700px 500px at 8% 105%,color-mix(in srgb,var(--ac) 14%,transparent),transparent 60%),#0f1015}
body::before{content:'';position:absolute;inset:0;background-image:radial-gradient(rgb(255 255 255/7%) 1px,transparent 1.3px);background-size:26px 26px;
  -webkit-mask-image:radial-gradient(900px 700px at 30% 40%,#000,transparent 75%)}
.l{position:absolute;left:72px;top:78px;width:520px}
.kicker{display:inline-flex;align-items:center;gap:10px;padding:8px 16px 8px 12px;border-radius:999px;font-size:15px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;
  color:color-mix(in srgb,var(--ac) 70%,#fff);background:color-mix(in srgb,var(--ac) 14%,transparent);border:1px solid color-mix(in srgb,var(--ac) 35%,transparent)}
.kicker i{width:9px;height:9px;border-radius:50%;background:var(--ac);box-shadow:0 0 12px var(--ac)}
h1{font-family:"Inter Display",Inter,sans-serif;font-size:58px;line-height:1.04;margin:26px 0 16px;letter-spacing:-2px;font-weight:800;text-wrap:balance}
.lede{font-size:19px;line-height:1.5;color:#a9abb4;margin:0 0 34px}
.it{display:flex;gap:16px;margin:0 0 22px;align-items:flex-start}
.n{flex:none;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;font-weight:800;font-size:15px;
  color:color-mix(in srgb,var(--ac) 80%,#fff);background:color-mix(in srgb,var(--ac) 16%,transparent);border:1px solid color-mix(in srgb,var(--ac) 38%,transparent)}
.it b{display:block;font-size:19px;font-weight:700;margin:5px 0 4px}.it span{font-size:16px;line-height:1.45;color:#9ea1ab}
.win{position:absolute;left:640px;top:120px;width:1040px;border-radius:14px;overflow:hidden;background:#16171c;
  box-shadow:0 50px 120px rgb(0 0 0/70%),0 0 0 1px rgb(255 255 255/9%),0 0 80px color-mix(in srgb,var(--ac) 18%,transparent)}
.bar{height:38px;display:flex;align-items:center;gap:8px;padding:0 16px;background:#1d1e24;border-bottom:1px solid rgb(255 255 255/6%)}
.bar i{width:12px;height:12px;border-radius:50%;background:#3a3c45}.bar span{margin-left:12px;font-size:13px;color:#7d808b;font-weight:600}
.win img{display:block;width:100%}
.brand{position:absolute;left:72px;bottom:52px;display:flex;align-items:center;gap:14px;color:#8d909a;font-size:15px;font-weight:600;letter-spacing:3px;text-transform:uppercase}
.brand img{width:36px;height:36px;image-rendering:pixelated}.brand em{font-style:normal;color:color-mix(in srgb,var(--ac) 75%,#fff);letter-spacing:1px;text-transform:none;font-weight:700}
`;
/* MC-707 and MC-101 never break across lines */
const nb = s => s.replace(/MC-(707|101)/g, 'MC&#8209;$1');
function card({ kicker, title, lede, items, shot, ac }) {
  return nb(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body style="--ac:${ac}">
  <div class="l"><div class="kicker"><i></i>${kicker}</div><h1>${title}</h1><p class="lede">${lede}</p>
  ${items.map(([b, s], i) => `<div class="it"><div class="n">${i + 1}</div><div><b>${b}</b><span>${s}</span></div></div>`).join('')}
  </div>
  <div class="win"><div class="bar"><i></i><i></i><i></i><span>${NAME} · ${kicker}</span></div><img src="${png(shot)}"></div>
  <div class="brand"><img src="${ICON}">${NAME}</div></body></html>`);
}
/* the main features, in plain words (no fine details): [shot, file, name, colour, title, lede, items] */
const CARDS = [
  [
    'song',
    '1-song-mode.png',
    'Song Mode',
    '#5aa9ff',
    'Make your own music',
    'Write it, arrange it and hear it on the MC-707 note for note.',
    [
      ['Write your parts', 'Drums, bass, chords and melodies in a step grid or piano roll, or play them in.'],
      ['Arrange your track', 'Lay your patterns out on a timeline into a whole song.'],
      ['A head start', 'Over 34,000 patterns in 50 styles, and a wizard that sketches a song for you.'],
      ['Record and export', 'Record every track’s audio over USB, or export your song as MIDI.']
    ]
  ],
  [
    'scene',
    '2-scene-mode.png',
    'Scene Mode',
    '#ffb02e',
    'Put the song on the MC-707',
    'Clips and scenes, laid out just like the MC-707’s own screen.',
    [
      ['From your song', 'Turn a Song Mode arrangement into clips and scenes in one click.'],
      ['Send it over', 'Write it over USB, or save a project file for the SD card.'],
      ['No computer needed', 'The MC-707 then plays the whole song by itself, sounds and all.']
    ]
  ],
  [
    'live',
    '3-live-mode.png',
    'Live Mode',
    '#ff3d8b',
    'Play a set from 16 pads',
    'Pick one of 50 styles and the app writes a set that fits together.',
    [
      ['Perform it', 'Change scenes, swap parts, drop breaks, fills and builds, all on the beat.'],
      ['Your own riffs', 'Loop rec your playing into the set, or have the composer write around it.'],
      ['Raven mode', 'Mute and key keys on the MC-707 and a USB keyboard, like the Quasimidi Raven.'],
      ['Auto-pilot', 'Let the set play and change by itself, in a way that suits the genre.']
    ]
  ],
  [
    'synth',
    '4-synth-mode.png',
    'Synth Mode',
    '#39e07a',
    'An 8-track synth for your DAW',
    'The MC-707’s eight tracks as eight synths, mixed in one place.',
    [
      ['Eight sounds', 'Pick, browse and mix the sound on each track.'],
      ['Edit any track', 'Open a track’s full sound editor right beside the others.'],
      ['Setups', 'Save all eight sounds and the mix, and bring them back any time.']
    ]
  ],
  [
    'zen',
    '5-zencore-editor.png',
    'ZenCore Editor',
    '#2ee6c8',
    'Every setting on a big screen',
    'The MC-707’s tones and drum kits, laid out clearly.',
    [
      ['See your sound', 'Filters, envelopes and LFOs drawn as graphs you can drag.'],
      ['Sound library', 'Your own sounds in folders, beside starters and factory tones.'],
      ['Use them anywhere', 'Put a sound on any track or clip, or save it for later.']
    ]
  ],
  [
    'lab',
    '6-slime-lab.png',
    'Slime Lab',
    '#a3e635',
    'Sound design made simple',
    'Start from a classic sound and make it yours by ear.',
    [
      ['Five simple knobs', 'Brightness, body, shape, motion and space, the same on every sound.'],
      ['Variations', 'Grow new versions of your sound and pick the one you like.'],
      ['Go deeper', 'Fine-tune the real settings when you want, and keep it in your sounds.']
    ]
  ],
  [
    'pb',
    '7-pattern-builder.png',
    'Pattern Builder',
    '#ff5f45',
    'Patterns with a plugin’s tools',
    'Drums, basslines, chords, leads and arps, built on real music theory.',
    [
      ['A screen for every part', 'Knobs and choices made for the job: grooves, voicings, motifs, arps.'],
      ['Edit every note', 'Lock notes, draw velocities, re-roll the pitches or the rhythm alone.'],
      ['Fill out the band', 'Finish one part and the others are written to go with it.'],
      ['Straight to the song', 'Save to My patterns, or place it on its track in one click.']
    ]
  ]
];
function banner() {
  return nb(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
  body{height:440px;--ac:#ff5f45}
  .big{position:absolute;left:84px;top:84px;width:272px;height:272px;image-rendering:pixelated;filter:drop-shadow(0 20px 40px rgb(0 0 0/60%))}
  .t{position:absolute;left:420px;top:104px;right:84px}
  .t h1{font-size:78px;margin:0 0 16px}
  .t p{font-size:24px;margin:0;line-height:1.5;color:#a9abb4;max-width:960px}
  .pills{display:flex;gap:10px;margin-top:26px}
  .pills span{padding:7px 14px;border-radius:999px;font-size:14px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#d8d5ce;background:rgb(255 255 255/6%);border:1px solid rgb(255 255 255/10%)}
  .pills span.v{color:#fff;background:linear-gradient(120deg,#ff5f45,#ff3d8b);border:0}
  </style></head><body><img class="big" src="${ICON}">
  <div class="t"><h1>${NAME}</h1><p>Write songs, put them on your MC-707 or MC-101, play live sets, build patterns and design sounds, all from your computer.</p>
  <div class="pills"><span class="v">Free</span><span>Windows · Mac · Linux · Web</span></div></div>
  </body></html>`);
}

/* one picture of the best of it: the name, then eight features each with its screen */
function promo(raw) {
  const tiles = [
    ['song', '#5aa9ff', 'Make your own music', 'Write, arrange and record, with 34,000 patterns to start from'],
    ['scene', '#ffb02e', 'Songs on the MC-707', 'Clips and scenes it plays by itself'],
    ['live', '#ff3d8b', 'Play live from 16 pads', 'A full set in any of 50 styles'],
    ['synth', '#39e07a', 'An 8-track synth', 'Pick, edit and mix all eight sounds'],
    ['pb', '#ff5f45', 'Pattern Builder', 'Every part with a plugin’s tools'],
    ['band', '#b98cff', 'Fill out the band', 'One part in, a whole band out'],
    ['zen', '#2ee6c8', 'Full sound editor', 'Every setting of tones and kits'],
    ['lab', '#a3e635', 'Slime Lab', 'Sound design made simple']
  ];
  return nb(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
  body{width:1920px;height:1080px;--ac:#ff5f45}
  .top{position:absolute;left:72px;top:56px;right:72px;display:flex;align-items:center;gap:26px}
  .top img{width:96px;height:96px;image-rendering:pixelated}
  .top h1{font-size:60px;margin:0 0 6px}.top p{margin:0;font-size:22px;color:#a9abb4}
  .tag{margin-left:auto;align-self:center;padding:11px 20px;border-radius:999px;color:#fff;font-weight:800;font-size:17px;letter-spacing:2px;text-transform:uppercase;white-space:nowrap;background:linear-gradient(120deg,#ff5f45,#ff3d8b);box-shadow:0 10px 30px rgb(255 61 139/30%)}
  .grid{position:absolute;left:72px;right:72px;top:206px;bottom:92px;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(2,1fr);gap:24px}
  .tile{position:relative;background:#17181e;border:1px solid rgb(255 255 255/8%);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 50px rgb(0 0 0/45%)}
  .tile .img{flex:1;background-size:cover;background-position:top left;border-bottom:1px solid rgb(255 255 255/7%)}
  .tile .c{padding:14px 18px 16px;background:linear-gradient(180deg,color-mix(in srgb,var(--tc) 10%,transparent),transparent)}
  .tile b{display:flex;align-items:center;gap:9px;font-size:20px;margin-bottom:3px}.tile b::before{content:'';width:9px;height:9px;border-radius:50%;background:var(--tc);box-shadow:0 0 10px var(--tc)}
  .tile span{font-size:15px;color:#9ea1ab}
  .foot{position:absolute;left:72px;right:72px;bottom:34px;display:flex;justify-content:space-between;color:#8d909a;font-size:17px;font-weight:600;letter-spacing:2px}
  </style></head><body>
  <div class="top"><img src="${ICON}"><div><h1>${NAME}</h1><p>Songs, live sets, patterns and sounds for your Roland MC-707 and MC-101</p></div>
  <div class="tag">Free</div></div>
  <div class="grid">${tiles
    .map(
      ([k, c, b, t]) =>
        `<div class="tile" style="--tc:${c}"><div class="img" style="background-image:url('${png(raw[k])}')"></div><div class="c"><b>${b}</b><span>${t}</span></div></div>`
    )
    .join('')}</div>
  <div class="foot"><span>Windows · Mac · Linux · in the browser</span><span>One USB cable is all you need</span></div>
  </body></html>`);
}

const raw = await shots();
const { page } = await openApp({ viewport: { width: 1600, height: 1000 }, scale: 1.5 });
for (const [k, file, kicker, ac, title, lede, items] of CARDS) {
  await page.setContent(card({ kicker, title, lede, items, shot: raw[k], ac }));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, file) });
  console.log('made', file);
}
await page.setViewportSize({ width: 1600, height: 440 });
await page.setContent(banner());
await page.screenshot({ path: path.join(OUT, '0-banner.png') });
await page.setViewportSize({ width: 1920, height: 1080 });
await page.setContent(promo(raw));
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, 'promo.png') });
console.log('made promo.png');
/* --site DIR: keep the bare screenshots there (the project site, site/, is made from them) */
const keep = process.argv.indexOf('--site');
for (const [k, f] of Object.entries(raw)) {
  if (keep > 0) fs.copyFileSync(f, path.join(process.argv[keep + 1], k + '.png'));
  fs.unlinkSync(f);
}
await closeBrowser();
console.log('made 0-banner.png');
