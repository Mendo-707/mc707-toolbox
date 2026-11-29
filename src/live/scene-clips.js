// Live template clips: which MC-707 clip each track switches to in each kind of Live scene, once a Live
// template project (ui/live-template.js) has put a sound in each clip. LV.sceneClips holds how many clips
// each track has and whether the scenes switch to them; live/engine.js lvCellClip asks lvSceneClip.
//
// Reads: LV.
import { LV } from './state.js';

/** The clip slots, in clip order: [name, what it is for]. */
export const SC_SLOTS = [
  ['Main', 'The grooves and the builds'],
  ['Peak', 'The peaks'],
  ['Second', 'The B grooves'],
  ['Low', 'The stripped and tool scenes']
];
/** Which slot a Live scene uses (Groove B and Peak B by their names). */
export const sceneSlot = sc => {
  const b = / B$/.test((sc && sc.name) || '');
  return { groove: b ? 2 : 0, build: 0, peak: 1, strip: 3, tool: 3 }[sc && sc.kind] ?? 0;
};
/** The clip a slot falls back to on a track with n clips (1, 2 or 4): two clips are Main and Peak. */
export const slotClip = (slot, n) => (n >= 4 ? slot : n >= 2 ? (slot === 1 ? 1 : 0) : 0);
/** The clip track t switches to in scene sc, or null when the scenes do not switch clips. */
export function lvSceneClip(sc, t) {
  const m = LV.sceneClips;
  if (!m || !m.on || !sc || !Array.isArray(m.n) || !(m.n[t] > 0)) return null;
  return slotClip(sceneSlot(sc), m.n[t]);
}
