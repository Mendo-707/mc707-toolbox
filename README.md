# MC707 / 101 Toolbox

![MC707 / 101 Toolbox](docs/features/0-banner.png)

Write songs, put them on your **Roland MC-707 or MC-101**, play live sets, build patterns and design sounds, all from your computer. One USB cable carries every track, and the app can record the audio that comes back.

> **Version 2.2.4.** Free to use and share, not for sale (see [Licence](#licence)). An unofficial fan project, not made by or affiliated with Roland. [What's new](CHANGELOG.md) in every release.

**Try it:** open the [web version](https://mendo-707.github.io/mc707-toolbox/) in Chrome or Edge, or download the app for Windows, Mac or Linux from [Releases](../../releases).

## What it does

### Song Mode

Write drums, bass, chords and melodies in a step grid or piano roll (or play them in), arrange them into a whole song, and play it on the MC-707 note for note. Over 34,000 patterns in 50 styles and a song wizard give you a head start. [More](#song-mode-1)

![Song Mode](docs/features/1-song-mode.png)

### Scene Mode

Turn your song into MC-707 clips and a scene chain, on a board laid out like the MC-707's screen. Write it over USB or save a project file, and the MC-707 plays the whole song by itself. [More](#scene-mode-1)

![Scene Mode](docs/features/2-scene-mode.png)

### Live Mode

Play a live set from 16 pads laid out like the MC-707's. Pick a style and the app writes scenes that fit together; change scenes, swap parts and drop breaks, fills and builds on the beat, record your own loops into the set, or let auto-pilot run it. [More](#live-mode-1)

![Live Mode](docs/features/3-live-mode.png)

### Synth Mode

The MC-707 as an 8-track synth for your DAW: pick, edit and mix the sound on each track, and save all eight as a setup. [More](#synth-mode-1)

![Synth Mode](docs/features/4-synth-mode.png)

### ZenCore editor

Every setting of the MC-707's tones and drum kits on a big screen, with filters, envelopes and LFOs you can drag, and a sound library. [More](#zencore-editor-1)

![ZenCore editor](docs/features/5-zencore-editor.png)

### Slime Lab

Sound design made simple: start from a classic sound, shape it with five knobs, grow variations and pick one by ear. [More](#slime-lab-1)

![Slime Lab](docs/features/6-slime-lab.png)

### Pattern Builder

Make drums, basslines, chords, pads, leads and arps with the tools of a plugin, built on real music theory, with every note editable. [More](#pattern-builder-1)

![Pattern Builder](docs/features/7-pattern-builder.png)

## Getting started

### Install

Download from [Releases](../../releases):

| System      | File                                                                                                                                        | First time                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Windows** | `MC-707-Toolbox-Setup.exe` (installer) or `MC-707-Toolbox.exe` (portable, no install). Both keep your work in the same place.               | _"Windows protected your PC"_: click **More info**, then **Run anyway** (the app isn't code-signed). |
| **Mac**     | `…-mac-arm64.dmg` (M1 and later) or `…-mac-x64.dmg` (Intel). Drag the app into **Applications**.                                            | macOS can't check it: click **Done**, then **System Settings › Privacy & Security › Open Anyway**.   |
| **Linux**   | `…-linux-amd64.deb` (`sudo apt install ./…deb`) or the `.AppImage` (`chmod +x`; it needs FUSE 2, `libfuse2t64` on Ubuntu 24.04).            | A sandbox error on Ubuntu 24.04: start it with `--no-sandbox`, or use the .deb.                      |
| **Browser** | The [web version](https://mendo-707.github.io/mc707-toolbox/) or `index.html`, in **Chrome or Edge** (Firefox and Safari have no Web MIDI). | Everything works except real folders and Save As dialogs.                                            |

**Recording each track on Linux:** Chromium only gets the master mix from the MC-707's 20-channel input under PipeWire. Run [`scripts/linux/mc707-pipewire.sh install`](scripts/linux/mc707-pipewire.sh) once (MC-707 connected, Pro Audio profile): it splits the input into ten stereo inputs (MC707_Mix, MC707_Track_1 … 8, MC707_Ext_In), and after Refresh devices each track picks its own.

**Build it yourself:** install Node.js LTS, then double-click `build-exe.bat` (Windows), or run `npm install` and `npm run dist:mac` or `npm run dist:linux`.

### Connect the MC-707

1. Plug it in by USB. The app connects by itself (notes, pads, clock and the ZenCore editor) and says so. If it doesn't, open **MC-707 › Set up your MC-707** and press **Auto-connect MC-707**.
2. Press **Play tracks 1 → 8**: each track should sound in turn.
3. On the MC-707 (SHIFT + KNOB ASSIGN › SET › MIDI), set **MIDI Rx Auto Channel** to OFF and **Track Channel 1-8** to CH1–CH8.
4. Set each track's **Sound Source** to **CLIP** (SHIFT + TRACK SEL, GENERAL tab), so every clip keeps its own sound.
5. Optional: **Make the MC-707 follow this app** sends clock and start/stop (set the MC-707's sync to AUTO or USB).

The start screen has **Load last session**, **Blank song**, **Empty template**, the **Song wizard** and **Live Mode**, and **📖 Tutorials** walk through the setup and each mode.

## Song Mode

| Feature                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Song wizard**         | Pick one of 50 styles and **Compose it now** (with a mood) for a whole song, with Scene Mode and sounds set up to match, or build an arrangement step by step.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Pattern library**     | Over 34,000 drum and tone patterns, filtered by genre, role, key and length, with favourites. Fills, builds and impacts, voice-led chords, basslines that follow the chords, hi-hat rolls, 808 slides and acid lines; packs of unusual progressions, pads, arps, leads and comping rhythms; and genres from drum and bass and hip hop to Big Beat, metal and punk.                                                                                                                                                                                                                           |
| **Pattern editor**      | Step grid, piano roll and automation shapes. Edit any library pattern (your own copy), **Place at playhead** or **Save to My patterns**. Make blank patterns or load MIDI files (or drop `.mid` files on the arranger). **Drum rolls and flams** (×2, ×3, ×4, Flam) like the MC-707's sub steps: right-click a hit, or paint them with the **Roll** brush; they go to the MC-707 as sub steps. Right-click for deeper edits: timing nudges, velocity ramps, legato, rolls and ghost notes on a row, a row moved to another, swing in the notes, and bar copies on the **Edit bars** buttons. |
| **Arranging**           | Clips start and end anywhere, down to 1/256 bar. Linked clips share a pattern; **Glue** (G) joins them. Copy, insert and delete whole sections, and transpose the song or part of it.                                                                                                                                                                                                                                                                                                                                                                                                        |
| **MC-707 clip changes** | **K** switches a track to another MC-707 clip at the playhead; markers can set clips for every track and switch scenes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Record and export**   | Record the mix, or all 8 tracks as separate files over USB, to WAV or MP3. **◉** grabs 1–16 bars as a sample. Export MIDI (the song and one file per track).                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Mixer**               | Level, pan, reverb, chorus, velocity, mute and solo per track, in a window you can drag to another screen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## Live Mode

| Feature                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Composed sets**       | Pick a style and the app writes seven scenes on one progression, with the genre's own groove and conventions (or plays parts from the pattern library). **Mood** rebuilds the set darker, brighter, calmer or harder. **🎲 New patterns** brings in a fresh set in 2 bars: the tones fade, a fill leads in and the whole set lands on the downbeat. A new genre picked while playing comes in the same way, the tempo gliding to the new one (half or double time simply lands). |
| **16 pads**             | Laid out like the MC-707: the scenes, **Break**, part swaps, **Fill**, **Stutter**, **Build → Drop** and **Next**. Play them from the MC-707's pads, the mouse or the keys `Q`–`I` and `A`–`K`.                                                                                                                                                                                                                                                                                  |
| **Auto-pilot**          | Runs the set like a DJ, in a way that suits the genre, with a **Chaos** amount. **Variation** and **Energy** set how busy it gets; **🔒 Lock loop** holds what's playing.                                                                                                                                                                                                                                                                                                        |
| **Looper**              | A loop pad per melody track, one button like a hardware looper: tap to record, tap to close (it plays at once), tap to overdub every time round. A clicked count-in (one bar, two, or none) before it records. Undo/redo per overdub, Replace mode, ⟲ Capture what you just played, and have the composer write a set around your loop.                                                                                                                                          |
| **Feel**                | **Humanize** (natural, laid back, pushed or drunk), moves on the MC-707's own controls (wash, throw, filter dip, pump, wobble…), fades between scenes, and **Chord lock** to keep every part in key.                                                                                                                                                                                                                                                                             |
| **Keyboards**           | **Raven mode** (one octave changes key, another mutes tracks), takeover when you play a track yourself, and USB controller keyboards with learnable controls.                                                                                                                                                                                                                                                                                                                    |
| **Live Settings**       | **⚙ Live Settings** at the top of Live Mode: playback, the MC-707 pads, keyboards, knobs, the Looper, and a **Live template project** with sounds and clips for the set.                                                                                                                                                                                                                                                                                                         |
| **Built for the stage** | Keeps time in the background and through a freeze or an unplugged cable. **Capture to Song** turns what you played into an arrangement. Its own mixer, seven themes, a visualizer, **F11** fullscreen.                                                                                                                                                                                                                                                                           |

## Scene Mode

Arrange a song the way the MC-707 keeps one, then write it there so it plays by itself. Experimental: try it on a project you can lose, and save the project on the MC-707 to keep what's written.

| Feature                  | What it does                                                                                                                                                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Clips board**          | Laid out like the MC-707's CLIP screen: a column of 16 clips per track, each a pattern and the tone it should have. Right-click for everything you can do to a clip.                                                                                                      |
| **Scene chain**          | The scenes in the order the MC-707's chain plays them, each with its length and a chip per track for its clip. ▶ plays the chain here.                                                                                                                                    |
| **Clip editor**          | Always under the board, following the selected clip: **Notes** (the pattern editor) and **Sound** (the ZenCore editor and Sound browser). An empty clip shows how to fill it; **⤢ Expand** gives the editor the board's room.                                             |
| **Write**                | Marks show what's written (**✓**), changed (**●**) or new (**+**); **Write n changes** sends only those. **Pump (sidechain)** writes a duck on every kick into a clip's motion (after Ada Locriana's [mctools_sidechain](https://github.com/Locriana/mctools_sidechain)). |
| **From and to the song** | Make clips and scenes from the Song Mode arrangement in one click, or lay the scenes out in Song Mode.                                                                                                                                                                    |
| **MC-707 project files** | **File › Save as MC-707 project (.mpj)** makes a project for the SD card with every clip's notes, its sound and the scene chain. **File › Load an MC-707 project file** opens one into Scene Mode or Song Mode, with its samples and looper takes as WAV files.           |

To copy a project onto the MC-707: hold **SHIFT**, press **KNOB ASSIGN**, choose **STORAGE MODE** and connect USB, put the file in the projects folder on its SD card, eject, then **PROJECT › LOAD**. On the MC-707 you need system 1.71 or later, Call Scene TYPE2 and CHAIN on (**? How it works** lists the steps).

**Your MC-707 clips** (top right of Song Mode) shows the MC-707 the way CLIP mode does: set what each clip holds, read a clip's notes into My patterns, or write patterns into clips. Clip notes over SysEx were worked out by [Ada Locriana](https://github.com/Locriana/mctools_seq).

## Synth Mode

The MC-707 as an 8-track hardware synth for your DAW, with no plugin: it sends each track's audio to the DAW over USB, the DAW plays each track on its MIDI channel, and this screen picks, edits and mixes the sounds.

- **Strips:** each track's sound, **Browse**, **Edit**, ▶, mute, solo, level and pan, and **Sound settings** for the most used ZenCore controls right on the strip. **⤢ Expand** docks a track's full ZenCore editor beside the others.
- **Setups** save all eight sounds and the mix to a file next to your DAW project. **Notes in** plays a keyboard or your DAW (through a virtual port) on the MC-707; **Panic** stops every note.
- **In the DAW:** one MIDI track per MC-707 track on the channel on its strip, and one audio track per input (install Roland's driver on Windows). Windows lets one program use the MC-707's MIDI port at a time, so pass the DAW through a virtual port, or use Windows 11's MIDI Services.

## ZenCore editor

Edit the sounds inside your MC-707: every parameter of a ZEN-Core tone or drum kit, sent as you change it. Open **My MC-707 clips & ZenCore**, pick a clip and press **Edit ZenCore**.

- **Pages:** Common, Oscillator (PCM waves with a searchable picker, VA, SuperSAW, noise), Filter (with its response curve), Amp, Pitch and LFO (with pictures and the 16-step STEP wave), Matrix, EQ, Partials (with draggable key and velocity zones), all 91 MFX types with 28 presets, and drum kits (each key's instrument, level, tuning, filter and the drum compressors).
- **Working on a sound:** drag envelopes or pick a **Shape**, **A/B** to compare, **🎲 Randomize** a page, partial or the whole tone, **Link** partials, and turn a partial into a **step sequence**. Sliders an LFO or envelope moves show how far. Play from the on-screen keyboard (octave, **Hold**) or the computer keys.
- **Sound browser:** your sounds, the 32 starters, and the 2,770 factory tones read from your MC-707 update file, with folders, favourites, tags, **Feel** filters, **≈ Sounds like this** and **🎲 Random**. **Grab from MC-707** keeps a clip's, a track's or every clip's sound.
- **Keep it:** the editor changes the sound in the MC-707's memory, so save the project on the MC-707.

**For developers:** the MC-707's SysEx is written up in [docs/MC707-SYSEX.md](docs/MC707-SYSEX.md), with every parameter in [docs/ZENCORE-PARAMETERS.md](docs/ZENCORE-PARAMETERS.md). Roland hasn't published it, so the editor builds on community work: [mc-programmer](https://github.com/rsenna/mc-programmer), [mcpoker / mctools_basic](https://github.com/Locriana/mctools_basic) and [Roland-Zen-Decode-XML](https://github.com/DrKnackeratorStrikesAgain/Roland-Zen-Decode-XML). The step sequencer idea comes from Benedetto Schiavone's ZEN-Core editor. A drum kit's instruments can't be changed over MIDI on a real MC-707 (its key settings can), so a kit reaches it in a project file.

## Slime Lab

Sound design for tones, simple to start and as deep as you want: **🧪 Slime Lab** in the ZenCore editor.

- **Start** from a blank tone or one of ten classic sounds, built for you or step by step with **Show me how**.
- **Five knobs** (Bright, Body, Shape, Motion, Space) work the same on every sound while a scope draws the result. Lock some and **🎲 Surprise me** moves the rest.
- **Grow variations** makes six versions you pick by ear, each saying what it changes; blend back toward the one before.
- **★ Takes** and **Recent changes** let you go back to any point. **Learn** explains whatever you touch, and **Fine-tune** has the real settings behind it.
- Play with the computer keys, **Phrase** or **Auto-play**, and **Save…** to My sounds.

## Pattern Builder

**MC-707 › Pattern Builder** (or its card on the start screen) makes one part at a time, each with a screen of its own:

- **Drums:** edit them as **3 tracks** (kit, hats and percussion one above the other), **1 full kit** or **3 full kits**. Grooves with push, syncopation, ghost notes and fills; hats with rates, accents and trap rolls; Euclidean percussion; an **XY pad** from simple to complex.
- **Tones:** basslines (11 feels, locked to the kick if you like), chords (voicings and rhythms), pads, leads (a motif developed into a phrase) and arps, in 14 modes, with chord substitutes and named progressions.
- **Editing:** drum grids and a piano roll, lockable notes, and creative tools (mutate, new pitches or rhythm, reverse, invert, double or half time, thin out, fill in). Right-click a drum step for its velocity, a roll or a flam; right-click a note in the roll for its menu.
- **Fill Out the Band** writes the other parts to go with the one you made. **Place in Song** puts it on its track, **⤓ My Patterns** keeps it.
- **From a clip:** **Open in Pattern Builder** in the pattern editor brings that clip's pattern in to work on with these tools; **↩ Back to the clip** puts it back (one undo in the song).

## More tools

- **Template builder** (**MC-707 ›**): an MC-707 project to start from, with your track layout and a factory sound that suits the genre in every clip. [Empty templates](templates/MC707-Project-Templates.zip), one per layout, are here too.
- **Kit builder** (**MC-707 ›**): build a drum kit from the MC-707's 715 instruments, grouped and searchable, on 16 pads you play from the computer keys, then save it to your sounds or as a project file. The instruments are read from your own MC-707 update file; none of Roland's sounds are in the app.
- **Track setup** (**Settings ›**): from 8 drum tracks to 8 tone tracks, each with its job (kit, hats, perc, bass, chords, pad, lead, pluck or acid). The wizard, Live Mode and the Pattern Builder follow it, as do **Drums on one track** (full kits) and **Three full kits** (Live moves the beat between them).
- **Theme** (**Settings ›**): dark, light or match the computer.

## MC-101 and MC-107

- **MC-101 (beta):** **Settings › Device: MC-101** gives you its four tracks (Drums, Bass, Chords, Lead) with full kits on the drum track. The app switches by itself when it finds one. The ZenCore editor is confirmed on a real MC-101; for the rest, run **Live Settings › MC-707 Pads › Pad test** and send the result in an issue.
- **MC-107 (experimental):** for an MC-101 running the [MC-107 firmware](https://github.com/edco/mc-107), with 8 tracks in two banks. **Settings › Device: MC-107** (or plug it in: newer firmware names itself MC-107 and the app switches) gives you all 8 tracks on channels 1–8 (set **SYSTEM › MIDI › Track Ch5–8** on the MC). Project files and 8-channel recording work as on the MC-707; for that audio install Roland's **MC-707 driver**. Scenes can't be written over USB yet (use a project file).

## Files and folders (desktop app)

Projects and recordings go in `Documents/MC-707 Toolbox` (change either from the **File** menu). Work autosaves, the app keeps backups as you go (**File › Recover a backup**), and **File › Save** (Ctrl+S) writes a project file whole or not at all, keeping the previous one as `.bak`.

## Keyboard shortcuts

| Key                   | Song Mode               | Live Mode                                   |
| --------------------- | ----------------------- | ------------------------------------------- |
| Space                 | Play / stop             | Start / stop                                |
| `Q`–`I` / `A`–`K`     | –                       | Top / bottom row of pads (hold for stutter) |
| K / Shift+K           | Clip change / flip back | –                                           |
| G                     | Glue touching clips     | –                                           |
| Ctrl+S / Ctrl+O       | Save / Open             | Save / Open                                 |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo             | –                                           |
| F11                   | Fullscreen              | Fullscreen                                  |

More are under **Help › Shortcuts and tips**.

## Good to know

- **Stuck notes:** the app sends _All Notes Off_ when you stop, switch modes or close it, and **Panic** is always there.
- **Pads:** with a drum track selected, the MC-707's pads send notes on its channel. If nothing arrives, turn **TxMIDI Note** on for that track (SHIFT + TRACK SEL, MIDI page); **Pad test** shows what your pads send.
- **Song position:** the MC-707 doesn't follow MIDI song position, so starting mid-song doesn't move its own sequencer.
- **Privacy:** no accounts, no tracking, and nothing you make leaves your computer.

## Working on the code

```
index.html      the whole app in one file, built from src/ (don't edit it directly)
src/            the source: JavaScript modules, the page markup and the styles
scripts/        build, development server and code checks
tests/          automated tests (Playwright, with a simulated MC-707)
main.js         desktop app window, file dialogs, folders, keep-awake
preload.js      the small bridge the page uses to reach those features
site/           the project website (plain HTML and CSS, served by GitHub Pages at /site/)
docs/           ARCHITECTURE.md, and the pictures in this README (scripts/feature-cards.mjs makes them)
AGENTS.md       how to work on the code (for people and coding agents)
```

Read [AGENTS.md](AGENTS.md) first, then [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). `npm run tools` once, `npm run dev` to work on `src/` in the browser, `npm run build` to make `index.html`, `npm test` before committing, and `npm start` for the desktop app.

## Reporting problems

Open an [issue](../../issues) with what you pressed, what you expected and what happened, plus your system and MC-707 firmware version. Some features have only been tested against a simulated MC-707, so reports from real hardware are very welcome. If the ZenCore editor doesn't work with your MC, the [diagnostics page](https://mendo-707.github.io/mc707-toolbox/diagnostics/zencore-diagnostics.html) only reads from the device: press **Identity request** and **Read sound**, then save everything to a file and attach it.

## Licence

Free to use, share and change for any **noncommercial** purpose under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may not sell it, charge for it or use it commercially. If you share a copy or a changed version, include the licence and its Required Notice line.

Roland and MC-707 are trademarks of Roland Corporation. This project is not made by, endorsed by or affiliated with Roland, and no Roland sounds or samples are included.
