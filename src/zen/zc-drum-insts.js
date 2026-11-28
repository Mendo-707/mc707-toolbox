// The MC-707's drum instruments, from Roland's MC-707 Sound List (the Drum Inst list): number 1 is Off,
// then 715 instruments, each with its category. A kit key holds an instrument by number - 1 (0 is Off), the
// same numbering as the instrument table in the MC-707's system update file (zc-factory.js fwDrumSet,
// checked name by name against version 1.82, which holds instruments 1-711).
//
// Reads: nothing.

/** The categories, in the Sound List's order. */
export const DRUM_CATS = [
  'No Assign',
  'Kick',
  'Elec Kick',
  'Snare',
  'Elec Snare',
  'Stick&Click',
  'Clap',
  'Hi-Hat',
  'Elec Hi-Hat',
  'Ride',
  'Cymbal',
  'Tom',
  'Elec Tom',
  'Perc 1',
  'Perc 2',
  'Perc 3',
  'Perc 4',
  'FX',
  'Play Noise',
  'Voice',
  'Hit',
  'SFX'
];
/* "name~category index", separated by |; entry i is instrument number i + 1 */
const RAW =
  'Off~0|Jazz Kick 1~1|Jazz Kick 2~1|Kick Drum 1~1|Kick Drum 2~1|Kick Drum 3~1|Kick Drum 4~1|' +
  'Kick Drum 5~1|Kick Drum 6~1|Kick Drum 7~1|Pop Kick 1~1|Vint Kick P~1|Warm Kick P~1|Studio Kick 1~1|' +
  'Studio Kick 2~1|Concert BD 1~1|Concert BD 2~1|Kick Drum 8~1|Lo-Bit Kick 1 P~1|Reg.Kick ffP~1|' +
  'Lo-Bit Kick 2 P~1|HashKick 1 P~1|HipHop Kick~1|Jungle Kick P~1|Kick Drum 9~1|Mix Kick 1~1|' +
  'Mix Kick 2~1|Mix Kick 3~1|Mix Kick 4~1|PurePhat Kick P~1|TM-2 Kick~1|Lite Kick P~1|' +
  'TR-808 Kick 1aP~2|TR-808 Kick 1bP~2|TR-808 Kick 1cP~2|TR-808 Kick 2aP~2|TR-808 Kick 2bP~2|' +
  'TR-808 Kick 2cP~2|TR-808 Kick 2Lp~2|TR-808 Kick 3aP~2|TR-808 Kick 3bP~2|TR-808 Kick 3cP~2|' +
  'TR-808 Kick 4aP~2|TR-808 Kick 4bP~2|TR-808 Kick 4cP~2|TR-909 DistKickP~2|TR-909 Kick 1aP~2|' +
  'TR-909 Kick 1bP~2|TR-909 Kick 1cP~2|TR-909 Kick 2bP~2|TR-909 Kick 2cP1~2|TR-909 Kick 2cP2~2|' +
  'TR-909 Kick 3P 1~2|TR-909 Kick 3P 2~2|TR-909 Kick 4~2|TR-909 Kick Lp~2|TR-606 Kick P 1~2|' +
  'TR-606 Kick P 2~2|TR-626 Kick 1 P~2|TR-626 Kick 2 P~2|TR-707 Kick 1 P~2|TR-707 Kick 2 P~2|' +
  'CR-78 Kick P~2|Analog Kick P~2|Elec.Kick~2|HashKick 2 P~2|Kick Drum 10~2|Kick Drum 11~2|' +
  'Plastic BD P~2|Pop Kick 2~2|Synth Kick 1~2|Synth Kick 2~2|Synth Kick 3~2|Synth Kick 4~2|' +
  'Synth Kick 5~2|Synth Kick 6~2|Synth Kick 7~2|Synth Kick 8~2|Synth Kick 9~2|TR-909 DstKickRv~2|' +
  'TR-909 Kick Rev~2|Reg.Snr 1~3|Reg.Snr 2~3|Reg.Snr 3~3|Reg.Snr 4~3|Reg.Snr ff 1~3|Reg.Snr ff 2~3|' +
  'Room Snr 1~3|Room Snr 2~3|Room Snr 3~3|Room Snr 4~3|Jazz Rim~3|Jazz Snr 1~3|Jazz Snr 2~3|' +
  'Studio Snr 1~3|Studio Snr 2~3|Ragga Snr~3|DanceHallSnr 1~3|DanceHallSnr 2~3|TM-2 Snr~3|' +
  'Concert SD 1~3|Concert SD 2~3|Brush Swish~3|Brush Tap~3|Swish&Turn~3|Break Snr~3|HphpJazzSnrP~3|' +
  'Jungle Snr~3|Jungle Snr P~3|Lo-Bit Snr1P~3|Lo-Bit Snr2P~3|Lo-Fi Snr~3|PurePhat Snr P~3|' +
  'Reg.Snr ff P~3|Rock Snr f P~3|TR-808 Snr 1a P1~4|TR-808 Snr 1a P2~4|TR-808 Snr 1a P3~4|' +
  'TR-808 Snr 1b P~4|TR-808 Snr 1c P~4|TR-808 Snr 2a P~4|TR-808 Snr 2b P1~4|TR-808 Snr 2b P2~4|' +
  'TR-808 Snr 2c P~4|TR-808 Snr 3a P~4|TR-808 Snr 3b P1~4|TR-808 Snr 3b P2~4|TR-808 Snr 3c P1~4|' +
  'TR-808 Snr 3c P2~4|TR-909 DstSnr1P1~4|TR-909 DstSnr1P2~4|TR-909 DstSnr2P1~4|TR-909 DstSnr2P2~4|' +
  'TR-909 DstSnr2P3~4|TR-909 Snr 1a P~4|TR-909 Snr 1b P~4|TR-909 Snr 1c P~4|TR-909 Snr 1d P~4|' +
  'TR-909 Snr 2a P~4|TR-909 Snr 2b P~4|TR-909 Snr 2c P~4|TR-909 Snr 2d P~4|TR-909 Snr 3a P~4|' +
  'TR-909 Snr 3b P~4|TR-909 Snr 3c P~4|TR-909 Snr 3d P~4|JUNO-106 Snr 1~4|JUNO-106 Snr 2~4|' +
  'TR-606 Snr 1 P~4|TR-606 Snr 2 P~4|TR-626 Snr 1 1~4|TR-626 Snr 1 2~4|TR-626 Snr 1 3~4|' +
  'TR-626 Snr 1 4~4|TR-626 Snr 1 5~4|TR-626 Snr 1a P~4|TR-626 Snr 1b P1~4|TR-626 Snr 1b P2~4|' +
  'TR-626 Snr 1b P3~4|TR-626 Snr 2~4|TR-626 Snr 3~4|TR-707 Snr 1a P~4|TR-707 Snr 1b P~4|' +
  'TR-707 Snr 2a P~4|TR-707 Snr 2b P~4|CR-78 Snr~4|Elec Snr 1~4|Analog Snr 1~4|Analog Snr 2~4|' +
  'Analog Snr 3~4|Elec Snr 2~4|Elec Snr 3~4|Elec Snr 4~4|Elec Snr 5~4|Elec Snr 6~4|Lite Snr~4|' +
  'Elec Snr 7~4|Elec Snr 8~4|Pop Snr 1~4|Pop Snr 2~4|Sim Snr~4|Synth Snr 1~4|Synth Snr 2~4|Elec Slap~4|' +
  'Side Stick 1~5|Side Stick 2~5|Studio Stick~5|TY Crs Stk~5|WD Crs Stk~5|Lo-Bit Stk P~5|' +
  'Wild Stick P 1~5|Wild Stick P 2~5|Vint Stick P~5|TR-808 Rimshot P~5|TR-909 Rimshot P~5|' +
  'TR-626 Rimshot~5|TR-707 Rimshot~5|CR-78 Rimshot~5|Elec Stick 1~5|Elec Stick 2~5|Elec Stick 3~5|' +
  'Elec Stick 4~5|Elec Stick 5~5|Square Click~5|High Q~5|Metronome Bell~5|Metronome Click~5|' +
  'Bright Clap~6|Club FinSnap~6|Club FinSnap w~6|Gospel Clap 1~6|Studio Clap~6|Gospel Clap 2~6|' +
  'Real Clap~6|R8 Clap 1~6|R8 Clap 2~6|Old Clap P~6|Pop Clap~6|Dist Clap 1~6|Dist Clap 2~6|' +
  'TR-808 ClapL1 P~6|TR-808 ClapL2 P~6|TR-808 ClapS1 P1~6|TR-808 ClapS1 P2~6|TR-808 ClapS1 P3~6|' +
  'TR-808 ClapS2 P~6|TR-808 Clap 1~6|TR-808 Clap 2~6|TR-909 Clap 1 P~6|TR-909 Clap 2 P~6|' +
  'TR-909 Clap 3 P~6|TR-909 DistClapP~6|TR-626 Clap~6|TR-707 Clap P~6|Elec Clap~6|Closed Hi-hat 1~7|' +
  'Closed Hi-hat 2~7|Closed Hi-hat 3~7|Closed Hi-hat 4~7|Open Hi-hat 1~7|Open Hi-hat 2~7|' +
  'Open Hi-hat 3~7|Open Hi-hat 4~7|Open Hi-hat 5~7|Pedal Hi-hat 1~7|Pedal Hi-hat 2~7|Pedal Hi-hat 3~7|' +
  'S13 ClHH Tip 1~7|S13 ClHH Tip 2~7|S13 OpHH~7|S13 PHH 1~7|S13 PHH 2~7|Studio ClHH~7|Studio OpHH~7|' +
  'Studio PHH~7|HipHop PHH~7|HipHop ClHH~7|HipHop OpHH~7|TR-808 ClHH 1~8|TR-808 ClHH 2~8|' +
  'TR-808 ClHH 3~8|TR-808 ClHH 4~8|TR-808 OpHH~8|TR-909 ClHH 1~8|TR-909 ClHH 2~8|TR-909 OpHH~8|' +
  'TR-606 ClHH 1~8|TR-606 ClHH 2~8|TR-606 OpHH~8|TR-626 ClHH~8|TR-626 OpHH 1~8|TR-626 OpHH 2~8|' +
  'TR-707 ClHH~8|TR-707 OpHH 1~8|TR-707 OpHH 2~8|CR-78 Hi-hat~8|Elec ClHH~8|Elec OpHH 1~8|Elec PHH 1~8|' +
  'Elec OpHH 2~8|Elec PHH 2~8|Pop Nz 1~8|Pop Nz 2~8|Pop Nz 3~8|Pop Nz 4~8|Pop Nz 5~8|Pop Nz 6~8|' +
  'Ride Bell~9|Ride Cymbal 1~9|Ride Cymbal 2~9|Ride Cymbal 3~9|Ride Cymbal 4~9|Ride Cymbal 5~9|' +
  'Ride Cymbal 6~9|Ride Cymbal 7~9|TR-909 RideCym 1~9|TR-909 RideCym 3~9|TR-909 RideCym 2~9|' +
  'TR-909 RideCym 4~9|TR-626 RideCym 1~9|TR-626 RideCym 2~9|TR-626 RideCym 3~9|TR-626 RideCup~9|' +
  'TR-707 RideCym 1~9|TR-707 RideCym 2~9|TR-707 RideCym 3~9|Elec Ride 1~9|Elec Ride 2~9|Elec Ride 3~9|' +
  'TR-909 Ride Rev1~9|TR-909 Ride Rev2~9|Crash Cym 1~10|Crash Cym 2~10|Crash Cym 3~10|Crash Cym 4~10|' +
  'P17 CrashTip 1~10|P17 CrashTip 2~10|Rock Crash~10|Z18kCrashSoft~10|S18 Crash~10|SplashCymbal 1~10|' +
  'SplashCymbal 2~10|SplashCymbal 3~10|China Cym 1~10|China Cym 2~10|Concert Cym1~10|Concert Cym2~10|' +
  'TR-808 Cymbal 1~10|TR-808 Cymbal 2~10|TR-808 Cymbal 3~10|TR-808 Cymbal 4~10|TR-808 Cymbal 5~10|' +
  'TR-808 Cymbal 6~10|TR-808 Cymbal 7~10|TR-909 Crash 1~10|TR-909 Crash 2~10|TR-909 Crash 3~10|' +
  'TR-909 Crash 4~10|TR-909 Crash 5~10|TR-606 Cymbal 1~10|TR-606 Cymbal 2~10|TR-606 Cymbal 3~10|' +
  'TR-606 Cymbal 4~10|TR-626 ChinaCym~10|TR-626 CrashCym1~10|TR-626 CrashCym2~10|TR-626 CrashCym3~10|' +
  'TR-626 CrashCym4~10|TR-707 CrashCym1~10|TR-707 CrashCym2~10|TR-707 CrashCym3~10|TR-707 CrashCym4~10|' +
  'CR-78 Cymbal 1~10|CR-78 Cymbal 2~10|CR-78 Cymbal 3~10|CR-78 Cymbal 4~10|CR-78 Cymbal 5~10|' +
  'CrashCymbal 1~10|CrashCymbal 2~10|MG Nz Cym 1~10|MG Nz Cym 2~10|MG Nz Cym 3~10|MG Nz Cym 4~10|' +
  'MG Nz Cym 5~10|MG Nz Cym 6~10|MG Nz Cym 7~10|Reverse Cym~10|TR-808 Rev Cym~10|TR-909 Rev Cym 1~10|' +
  'TR-909 Rev Cym 2~10|CR-78 Rev Cym~10|TR-606 Rev Cym~10|TR-626 Rev Cym~10|TR-707 Rev Cym~10|' +
  'MG Nz Rev Cym~10|Low Tom 1~11|Low Tom 2~11|Low Tom 3~11|Low Tom 4~11|Low Tom 5~11|Mid Tom 1~11|' +
  'Mid Tom 2~11|Mid Tom 3~11|Mid Tom 4~11|Mid Tom 5~11|Mid Tom 6~11|Mid Tom 7~11|High Tom 1~11|' +
  'High Tom 2~11|High Tom 3~11|High Tom 4~11|High Tom 5~11|High Tom 6~11|High Tom 7~11|High Tom 8~11|' +
  'PowerLowTom 1~11|PowerLowTom 2~11|PowerMidTom 1~11|PowerMidTom 2~11|PowerMidTom 3~11|' +
  'PowerMidTom 4~11|PowerMidTom 5~11|PowerMidTom 6~11|Power HiTom 1~11|Power HiTom 2~11|' +
  'Power HiTom 3~11|Power HiTom 4~11|Room LowTom 1~11|Room LowTom 2~11|Room MidTom 1~11|' +
  'Room MidTom 2~11|Room Hi Tom 1~11|Room Hi Tom 2~11|Studio Tom 1~11|Studio Tom 2~11|Studio Tom 3~11|' +
  'Studio Tom 4~11|Studio Tom 5~11|Studio Tom 6~11|TR-808 LoTom P 1~12|TR-808 LoTom P 2~12|' +
  'TR-808 MidTom P1~12|TR-808 MidTom P2~12|TR-808 HiTom P 1~12|TR-808 HiTom P 2~12|TR-909 LoTom P 1~12|' +
  'TR-909 LoTom P 2~12|TR-909 MidTom P1~12|TR-909 MidTom P2~12|TR-909 HiTom P 1~12|TR-909 HiTom P 2~12|' +
  'TR-606 LoTom P 1~12|TR-606 LoTom P 2~12|TR-606 LoTom P 3~12|TR-606 LoTom P 4~12|TR-606 HiTom P 1~12|' +
  'TR-606 HiTom P 2~12|TR-626 Lo Tom 1~12|TR-626 Lo Tom 2~12|TR-626 Mid Tom 1~12|TR-626 Mid Tom 2~12|' +
  'TR-626 Hi Tom 1~12|TR-626 Hi Tom 2~12|TR-707 LoTom P 1~12|TR-707 LoTom P 2~12|TR-707 MidTom P1~12|' +
  'TR-707 MidTom P2~12|TR-707 HiTom P 1~12|TR-707 HiTom P 2~12|Deep Tom 1~12|Deep Tom 2~12|' +
  'Deep Tom 3~12|Deep Tom 4~12|Deep Tom 5~12|Deep Tom 6~12|Elec Tom 1~12|Elec Tom 2~12|Elec Tom 3~12|' +
  'Elec Tom 4~12|Elec Tom 5~12|Elec Tom 6~12|Soft Elec Tom 1~12|Soft Elec Tom 2~12|Soft Elec Tom 3~12|' +
  'Soft Elec Tom 4~12|Soft Elec Tom 5~12|Soft Elec Tom 6~12|SimV Tom 1 P 1~12|SimV Tom 1 P 2~12|' +
  'SimV Tom 2 P 1~12|SimV Tom 2 P 2~12|SimV Tom 3 P 1~12|SimV Tom 3 P 2~12|Low Bongo~13|High Bongo~13|' +
  'Bongo Hi Op~13|Bongo Lo Op 1~13|Bongo Lo Op 2~13|Bongo Lo Op 3~13|Bongo Hi Mt~13|Bongo Hi Slp~13|' +
  'Conga Lo Op 1~13|Conga Lo Op 2~13|Conga Hi Op 1~13|Conga Hi Op 2~13|Conga Slap~13|Conga Hi Mt 1~13|' +
  'Conga Hi Mt 2~13|Low Timbale 1~13|Low Timbale 2~13|High Timbale 1~13|High Timbale 2~13|' +
  'Open Surdo~13|Mute Surdo~13|TablaBayam 1~13|TablaBayam 2~13|TablaBayam 3~13|TablaBayam 4~13|' +
  'TablaBayam 5~13|Timpani F~13|Timpani F#~13|Timpani G~13|Timpani G#~13|Timpani A~13|Timpani A#~13|' +
  'Timpani B~13|Timpani c~13|Timpani c#~13|Timpani d~13|Timpani d#~13|Timpani e~13|Timpani f~13|' +
  'CR-78 Bongo Lo P~13|CR-78 Bongo Hi P~13|TR-727 Bongo Lo~13|TR-727 Bongo Hi~13|TR-808 CongaLo P~13|' +
  'TR-808 CongaMidP~13|TR-808 CongaHi P~13|TR-626 Conga Lo~13|TR-626CongaOpHi1~13|TR-626CongaOpHi2~13|' +
  'TR-626CongaMtHi1~13|TR-626CongaMtHi2~13|TR-727 CongaLoP1~13|TR-727 CongaLoP2~13|TR-727CongaOpHiP~13|' +
  'TR-727CongaMtHiP~13|CR-78 Conga Lo P~13|TR-626 Timbal Lo~13|TR-626 Timbal Hi~13|TR-727 Timbal Lo~13|' +
  'TR-727 Timbal Hi~13|Elec Conga 1~13|Elec Conga 2~13|Elec Conga 3~13|Cowbell 1~14|Cowbell 2~14|' +
  'Agogo Lo~14|Agogo Hi~14|Claves 1~14|Claves 2~14|Wood Block Lo~14|Wood Block Hi~14|Castanets 1~14|' +
  'Castanets 2~14|Triangle Op~14|Triangle Mt 1~14|Triangle Mt 2~14|Udu Pot~14|Udu Pot Hi~14|' +
  'Udu Pot Slp~14|TR-808 Cowbell 1~14|TR-808 Cowbell 2~14|TR-626 Cowbell~14|TR-707 Cowbell 1~14|' +
  'TR-707 Cowbell 2~14|TR-727 Agogo Lo~14|TR-727 Agogo Hi~14|TR-626 Agogo Lo~14|TR-626 Agogo Hi~14|' +
  'TR-626 Claves~14|TR-808 Claves P~14|CR-78 Claves P~14|CR-78 Metal Bt P~14|Nz Atk 1~14|Nz Atk 2~14|' +
  'Nz Atk 3~14|Cabasa 1~15|Cabasa 2~15|Maracas 1~15|Maracas 2~15|Shaker 1~15|Shaker 2~15|Shaker w~15|' +
  'Tamborine 1~15|Tamborine 2~15|Tamborine 3~15|TM-2 Tamb~15|Guiro 1~15|Guiro 2~15|Vibra-slap~15|' +
  'Jingle Bell 1~15|Jingle Bell 2~15|Bell Tree~15|TR-626 Shaker~15|TR-626 Shaker w~15|' +
  'TR-727 Cabasa P~15|TR-808 MaracasP~15|TR-727 MaracasP1~15|TR-727 MaracasP2~15|CR-78 Maracas P1~15|' +
  'CR-78 Maracas P2~15|Nz Maracas~15|TR-626 Tamb~15|TR-707 Tamb P~15|CR-78 Tamb~15|TR-727 Quijada~15|' +
  'CR-78 Guiro 1~15|CR-78 Guiro 2~15|CR-78 Guiro 3~15|TR-727 Str Chime~15|Long Whistle~16|' +
  'Short Whistle~16|TR-727 Whistle 1~16|TR-727 Whistle 2~16|TR-727 Whistle 3~16|Cuica Lo~16|' +
  'Cuica Hi~16|Atmosphere~17|MG Zap 1~17|MG Zap 2~17|MG Zap 3~17|SH2 Zap 1~17|SH2 Zap 2~17|' +
  'SH2 Zap 3~17|TB Blip~17|White Nz 1~17|White Nz 2~17|White Nz 3~17|White Nz 4~17|Ac.Bass Body~18|' +
  'Ac.Bass Nz 1~18|Ac.Bass Nz 2~18|El.Bass Nz 1~18|El.Bass Nz 1 w~18|El.Bass Nz 1 wRv~18|' +
  'El.Bass Nz 2~18|El.Bass Nz 2 w~18|El.Bass Nz 2 wRv~18|Slap St.Bass~18|GtFret Noise~18|' +
  'Gtr Fret Nz~18|SteelGtrNz 1~18|SteelGtrNz 2~18|SteelGtrNz 3~18|SteelGtrNz 4~18|SteelGtrNz 5~18|' +
  'SteelGtrNz 5 w~18|SteelGtrNz 6~18|SteelGtrNz 7~18|Cut Noise Dw~18|Cut Noise Up~18|Cutting Nz~18|' +
  'Dist Gtr Atk~18|DistGtr Nz 1~18|DistGtr Nz 2~18|DistGtr Nz 3~18|DistGtr Nz 4~18|Fl.Key Click~18|' +
  "Flute Pad Nz~18|Ahh M~19|C'mon Baby F~19|Hah F~19|Wooh F~19|Yeah F~19|ClassicHouseHit~20|" +
  "Orch. Hit~20|O'Skool Hit~20|Perc Organ 1~20|Perc Organ 2~20|Philly Hit~20|Punch Hit~20|Smear Hit~20|" +
  'Strings Hit~20|Tao Hit~20|Birds~21|Dog~21|Wind Chimes~21|Bubble~21|Stream~21|Rain~21|Seashore~21|' +
  'Wind~21|Thunder~21|Applause~21|Laughing~21|Scream~21|Punch~21|Heart Beat~21|Footsteps 1~21|' +
  'Footsteps 2~21|Horse Gallop~21|Car Engine~21|Car Pass~21|Car Stop~21|Car Crash~21|Siren~21|Train~21|' +
  'Door~21|Door Creak~21|Helicopter~21|Jetplane~21|Starship~21|Flute Fx~21|Scratch 1~21|Scratch 2~21|' +
  'Scratch 3~21|Scratch 4~21|Scratch Pull~21|Scratch Push~21|Gun Shot~21|Machine Gun~21|Lasergun~21|' +
  'Explosion~21|Synth Kick 10~2|Synth Kick 10Rev~2|Synth Snr 3~4|Synth Snr 4~4|Synth Snr 3 Rev~4|' +
  'Synth Snr 4 Rev~4|TR-808 ClapS2 PS~6|TR-909 Clap 1 PS~6|TR-909 Clap 2 PS~6|TR-909 Clap 3 PS~6|' +
  'Trill Claves~14';
let LIST = null;
const list = () => LIST || (LIST = RAW.split('|').map(s => s.split('~')));
/** Instrument number n (1-716): {no, name, cat}, or null. */
export function drumInst(n) {
  const x = list()[n - 1];
  return x ? { no: n, name: x[0], cat: DRUM_CATS[+x[1]] } : null;
}
/** How many instruments the Sound List has (Off included). */
export const drumInstCount = () => list().length;
