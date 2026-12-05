// Builds a Live set: picks matching patterns for each scene from the style's pools, every tone part
// on the chords' progression and the lead and pluck kept out of each other's way. With Patterns set to
// Composed, the composer (library/compose.js) writes the set instead: every part from one progression,
// the Lift a build that speeds up and stops dead, a halftime Switch, a hook in the Peaks, a new bass and
// beat in the B scenes; swaps then move between the composed variants.
//
// Reads: S, LV, DEV.
import { DEV, devOn, oneKit, threeKits } from '../core/device.js';
import { S } from '../core/state.js';
import { facById } from '../library/index.js';
import { DEF_ROLES, poolOf, roleInfo, slotOf, trackOf } from '../core/tracks.js';
import { CT_POOL, clipFor, cmFix, patType } from '../services/clip-switch.js';
import { mulberry } from '../core/random.js';
import { LV, lvStyle } from './state.js';
import { lvIsFlash } from './themes.js';
import { lvLoadScenes } from './scene-editor.js';
import { LV_TPL, LV_TPL101, LV_TPL1K } from './scene-templates.js';
import { lvFlavor, lvLively, lvModeFam, lvPool, lvProg } from '../library/pools.js';
import { moodFilter } from '../library/mood.js';
import { composer } from '../library/compose.js';
import { FACMAP } from '../library/index.js';
import { hopPlan, hopTurn } from './kit-hop.js';

const avgPitch = f => f.notes.reduce((a, n) => a + n.n, 0) / Math.max(1, f.notes.length);
/** Two melodic parts that can play together: not both busy, and at least a fifth apart on average. */
const roomFor = (f, g) => !(lvLively(f) > 0.6 && lvLively(g) > 0.6) && Math.abs(avgPitch(f) - avgPitch(g)) >= 7;

export function liveBuild() {
  const st = lvStyle();
  /* (auto-pilot's next scene was one of the old set's) */
  LV.apPlan = null;
  LV.style = st.id;
  if (!LV.mode) LV.mode = lvModeFam(st.scale);
  LV.fillIds = lvPool(st, 'fill');
  if (LV.custom) {
    /* A composed set's patterns are written, not kept: write the set again first (the same style, seed,
       key and mood give the same patterns, under the same ids), so the scenes you changed find them. */
    const fresh = LV.flavor === 'composed' && (buildComposed(st), LV.scenes);
    if (lvLoadScenes()) {
      if (LV.cur >= LV.scenes.length || lvIsFlash(LV.scenes[LV.cur])) LV.cur = 0;
      LV.ver++;
      return;
    }
    LV.custom = false;
    if (fresh) return;
  }
  LV.custom = false;
  if (LV.flavor === 'composed') return buildComposed(st);
  const r = mulberry(LV.seed ^ 0x5bd1e995),
    P = {},
    A = {},
    at = {};
  const shuf = a => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const take = (pool, pred) => {
    if (!P[pool]) {
      A[pool] = shuf(lvPool(st, pool));
      P[pool] = shuf(moodFilter(lvFlavor(A[pool], LV.flavor), LV.mood, facById));
    }
    for (const arr of pred ? [P[pool], A[pool]] : [P[pool]]) {
      if (!arr.length) continue;
      at[pool] = at[pool] || 0;
      for (let k = 0; k < arr.length; k++) {
        const id = arr[(at[pool] + k) % arr.length];
        if (!pred || pred(facById(id))) {
          at[pool] = (at[pool] + k + 1) % arr.length;
          return id;
        }
      }
    }
    return null;
  };
  /* two matching sets of parts: bass, pad and pluck follow the chords' progression */
  const bassKeys = new Set(
    lvPool(st, 'bass')
      .map(facById)
      .filter(f => f && lvProg(f))
      .map(f => lvProg(f) + '|' + f.bars)
  );
  const mkSet = () => {
    const o = {};
    o[4] = take('chords', f => lvProg(f) && bassKeys.has(lvProg(f) + '|' + f.bars)) || take('chords');
    let cf = facById(o[4]);
    /* chords that follow no progression: the bass sets it instead */
    if (!(cf && lvProg(cf))) {
      const b = take('bass', f => lvProg(f));
      if (b) {
        o[3] = b;
        cf = facById(b);
      }
    }
    const prog = cf && lvProg(cf),
      pb = cf && cf.bars;
    /* every tone part follows the chords' progression, or follows none; a melody from another progression
       would clash, so a part is left out rather than picked from another one (except the bass) */
    const fit = (p, ok = () => true) =>
      (prog && take(p, f => lvProg(f) === prog && f.bars === pb && ok(f))) ||
      take(p, f => !lvProg(f) && ok(f)) ||
      (prog && take(p, f => lvProg(f) === prog && f.bars === pb)) ||
      take(p, f => !lvProg(f)) ||
      (p === 'bass' || !prog ? take(p) : null);
    /* a guitar riff brings the bass that plays it with it (the heavy genres: lock) */
    o[3] =
      o[3] ||
      (cf && cf.lock && take('bass', f => f.lock === cf.lock && lvProg(f) === prog && f.bars === pb)) ||
      fit('bass');
    o[5] = fit('pad');
    o[6] = fit('lead');
    /* the pluck makes room for the lead: not both busy, and not in the same register */
    const lead = facById(o[6]);
    o[7] = fit('pluck', f => !lead || roomFor(f, lead));
    o[0] = take('kit');
    o[1] = take('hats');
    o[2] = take('perc');
    if (oneKit()) {
      o[0] = take('full') || o[0];
      o[1] = o[2] = null;
    }
    if (DEV === '101') o[5] = o[7] = null;
    /* o is by slot (the default layout's jobs); give each track its part. A second track doing the
       same job, or a track with its own pool (acid), gets a pattern of its own that fits too. */
    const tr = { chords: o[4] },
      seen = new Set();
    for (let t = 0; t < 8; t++) {
      const s = slotOf(t),
        pool = poolOf(t),
        own = !seen.has(s) && pool === roleInfo(DEF_ROLES[s])[4];
      seen.add(s);
      if (own || (s === 0 && oneKit())) tr[t] = o[s];
      else tr[t] = S.tracks[t].type === 'drum' ? take(pool) : fit(pool);
    }
    return tr;
  };
  const sets = { A: mkSet(), B: mkSet() },
    scenes = [];
  const MOVE = ['h2', 'alt', 'rest', 'odd'];
  for (const [name, kind, bars, e, fx, parts] of DEV === '101' ? LV_TPL101 : oneKit() ? LV_TPL1K : LV_TPL) {
    const cells = {};
    for (let t = 0; t < 8; t++) {
      const spec = parts[slotOf(t)];
      if (!spec) continue;
      const [set, play0] = spec.split(':');
      let id,
        pool = poolOf(t);
      if (set === 'R') {
        id = take('build', f => f.bars === bars) || take('build');
        pool = 'build';
      }
      if (t === trackOf(0) && oneKit() && set !== 'R') pool = 'full';
      if (!id) id = sets[set === 'R' ? 'A' : set][t];
      if (!id || !facById(id)) continue;
      let play = play0;
      if (S.tracks[t].type === 'tone' && r() < 0.25)
        play = play ? (r() < 0.5 ? null : play) : MOVE[Math.floor(r() * MOVE.length)];
      cells[t] = { id, pool };
      if (play) cells[t].play = play;
    }
    if (!Object.keys(cells).length)
      [0, 1, 3].map(trackOf).forEach(t => {
        if (t >= 0 && sets.A[t]) cells[t] = { id: sets.A[t], pool: poolOf(t) };
      });
    /* a lead and a pluck that would crowd each other take turns: the lead asks in the first half, the pluck answers */
    const tL = trackOf(6),
      tP = trackOf(7),
      ld = cells[tL] && facById(cells[tL].id),
      pk = cells[tP] && facById(cells[tP].id);
    if (ld && pk && bars >= 4 && !roomFor(ld, pk)) {
      cells[tL].play = 'h1';
      cells[tP].play = 'h2';
    }
    const sc = { kind, name, bars, e, cells };
    if (fx) sc.fx = fx;
    scenes.push(sc);
  }
  {
    /* a track with clips of another kind (e.g. a lead sound on the Chords track) switches to it in the B scenes, then back.
       Live Mode picks the clip itself, whatever Song Mode's automatic switching is set to. */
    for (let t = 0; t < 8; t++) {
      if (!devOn(t) || S.tracks[t].type !== 'tone') continue;
      const mm = cmFix()[t],
        own = patType({ pool: poolOf(t) });
      const alt = mm.types.slice(0, mm.n).find(ty => CT_POOL[ty] && ty !== own);
      if (!alt) continue;
      scenes.forEach(sc => {
        if (/ B$/.test(sc.name) && sc.cells[t]) {
          const cb = facById(sets.B.chords),
            pB = cb && lvProg(cb);
          const id = take(CT_POOL[alt], f => !pB || !lvProg(f) || (lvProg(f) === pB && f.bars === cb.bars));
          if (id) sc.cells[t] = { id, pool: CT_POOL[alt], play: sc.cells[t].play, clip: clipFor(t, alt) };
        }
      });
    }
  }
  LV.scenes = scenes;
  LV.fillIds = lvPool(st, 'fill');
  if (LV.cur >= scenes.length) LV.cur = 0;
  LV.ver++;
}
/* ---- composed sets ----
   The Live scenes (the same names, kinds and energies as the templates, so auto-pilot plays its journey)
   with the composer's parts: [name, kind, bars, energy, move, {role: variant}] */
const CMP_TPL = [
  ['Groove', 'groove', 8, 5, null, { kit: 'A', hats: 'A', bass: 'A', pluck: 'intro', pad: 'intro' }],
  [
    'Lift',
    'build',
    8,
    4,
    'build',
    { kit: 'build', perc: 'build', bass: 'build', pad: 'intro', pluck: 'rise', chords: 'intro' }
  ],
  [
    'Peak',
    'peak',
    8,
    9,
    null,
    { kit: 'A', hats: 'A', perc: 'drop', bass: 'A', chords: 'A', lead: 'hook', pluck: 'drop' }
  ],
  ['Stripped', 'strip', 8, 3, 'wash', { pad: 'break', lead: 'break', pluck: 'break', bass: 'intro' }],
  ['Groove B', 'groove', 8, 6, 'pump', { kit: 'B', hats: 'B', bass: 'B', chords: 'B', pad: 'drop' }],
  /* (the Switch is the B groove with two bars of half time in it: a change of gear, not a stop) */
  ['Switch', 'tool', 8, 5, null, { kit: 'switch', hats: 'switch', perc: 'drop', bass: 'switch', chords: 'B' }],
  [
    'Peak B',
    'peak',
    16,
    10,
    null,
    { kit: 'C', hats: 'C', perc: 'drop', bass: 'C', chords: 'B', lead: 'hook', pluck: 'drop', pad: 'drop' }
  ]
];
/* the variants a swap moves between, by role (not the half time: a swap would leave it there) */
const CMP_SWAP = {
  kit: ['A', 'B', 'C'],
  hats: ['A', 'B', 'C'],
  perc: ['drop'],
  bass: ['A', 'B', 'C'],
  chords: ['A', 'B'],
  pad: ['intro', 'break', 'drop'],
  lead: ['hook', 'break'],
  pluck: ['drop', 'break', 'intro'],
  acid: ['A', 'B', 'C']
};
const CMP = { ids: {} };
/* the job each track does in a composed set (the first track of a job plays it; one full kit plays all three drum parts) */
function cmpRole(t) {
  /* (with full kits, the hats are in the beat: Drums 2 is free, or another kit for the beat to move to) */
  if (oneKit() || threeKits()) {
    if (t === trackOf(0)) return 'full';
    if (t === trackOf(1)) return null;
  }
  const pool = poolOf(t);
  return trackOf(slotOf(t)) === t || pool === 'acid' ? pool : null;
}
/* the Mood pad as the composer's dials: dark from the colour (down is dark), edge from the intensity
   (no mood: a little edge) */
export function lvComposeMood() {
  const m = LV.mood;
  if (!m) return { dark: 0, edge: 0.35 };
  return {
    dark: Math.round(Math.max(0, Math.min(1, (55 - m.c) / 45)) * 20) / 20,
    edge: Math.round(Math.max(0, Math.min(1, 0.35 + (m.i - 50) / 70)) * 20) / 20
  };
}
/* How many ways a composed set has each part: the take itself and three more on the same chords (the
   melodic parts written again, the drums turned: composer opts.like and opts.turn). Swaps choose among
   all of them, and a scene that comes round again plays some of its parts another way (lvSceneTurn). */
const CMP_TAKES = 4;
function buildComposed(st) {
  const md = lvComposeMood(),
    /* LoopCompose: every part on the chords of the loops you played (live/loop-compose.js) */
    lc = LV.lc,
    c = composer(st, {
      key: lc ? lc.key : LV.key,
      seed: LV.seed,
      minutes: 4,
      ...md,
      ...(lc ? { prog: lc.prog, scale: lc.scale } : {})
    }),
    takes = [c],
    mk = '-d' + md.dark + 'e' + md.edge + (lc ? '-u' + lc.scale[1] + lc.prog.join('.') : ''),
    tag = 'cmp-' + st.id + '-' + LV.seed + '-' + LV.key + mk + '-',
    prog = 'cmp:' + st.id + ':' + LV.seed + mk;
  for (let k = 1; k < CMP_TAKES; k++)
    takes.push(
      composer(st, {
        key: c.key,
        seed: (Math.imul(LV.seed + k, 2654435761) >>> 0) % 1e9,
        minutes: 4,
        ...md,
        like: c,
        turn: k
      })
    );
  /* (saved with the scenes you change, so they find their parts again after a new key or mood) */
  LV.cmpTag = tag;
  /* the sets before the last one are gone from the library (the last one may still be blending out) */
  CMP.tags = [...(CMP.tags || []).filter(x => x !== tag).slice(-1), tag];
  for (const id of [...FACMAP.keys()])
    if (id.startsWith('cmp-') && FACMAP.get(id).composed && !CMP.tags.some(x => id.startsWith(x))) FACMAP.delete(id);
  /* a composed part as a library pattern the Live engine plays (kept in the library while the set is up);
     k is the take (0: the set's own) */
  /* a part's pattern; 'switch' is its B with two bars of its half time (bars 5 and 6 of 8) */
  const part = (cc, x, v) => {
    const pk = w => {
      const key = cc.make(x, w === 'C' && x !== 'kit' && x !== 'bass' && x !== 'hats' ? 'B' : w);
      return key ? cc.patterns[key] : null;
    };
    if (v !== 'switch') return pk(v);
    const b = pk('B'),
      h = pk('half');
    if (!b || !h) return b || h;
    const L = b.bars * 16,
      lo = L / 2,
      hi = lo + L / 4,
      inH = n => n.s % L >= lo && n.s % L < hi;
    return { ...b, notes: [...b.notes.filter(n => !inH(n)), ...h.notes.filter(n => inH(n) && n.s < L)] };
  };
  const entry = (t, role, v, k = 0) => {
    const cc = takes[k],
      roles = role === 'full' ? ['kit', 'hats', 'perc'] : [role];
    const pats = roles.map(x => part(cc, x, v)).filter(Boolean);
    if (!pats.length) return null;
    const id = tag + t + '-' + v + (k ? '~' + k : '');
    if (!FACMAP.has(id)) {
      const ps = pats,
        p = ps[0];
      FACMAP.set(id, {
        id,
        name: p.name + (role === 'full' ? '' : ' ' + role) + (k ? ' ' + '′″‴'[k - 1] : ''),
        type: p.type,
        genre: st.id,
        bars: p.bars,
        key: p.type === 'tone' ? { root: c.key, scale: c.scale } : null,
        notes: ps.flatMap(x => x.notes),
        pool: role === 'full' ? 'full' : role,
        _prog: p.type === 'tone' ? prog : null,
        composed: true
      });
    }
    return id;
  };
  /* LoopCompose: a melodic part that would crowd a loop of yours (in its register, and one of them busy) */
  const crowds = id => {
    const f = FACMAP.get(id);
    if (!lc || !f || f.type !== 'tone') return false;
    const hit = g => g && Math.abs(avgPitch(f) - avgPitch(g)) < 5 && (lvLively(f) > 0.5 || lvLively(g) > 0.5);
    return Object.values(lc.loops).some(x => hit(FACMAP.get(x)));
  };
  CMP.ids = {};
  const scenes = CMP_TPL.map(([name, kind, bars, e, fx, parts]) => {
    const cells = {};
    for (let t = 0; t < 8; t++) {
      const role = cmpRole(t);
      if (!role || (DEV === '101' && (slotOf(t) === 5 || slotOf(t) === 7))) continue;
      const v =
        role === 'full'
          ? parts.kit
          : role === 'acid'
            ? parts.bass && /^[ABC]$/.test(parts.bass)
              ? parts.bass
              : null
            : parts[role];
      if (!v) continue;
      const id = entry(t, role, v);
      /* (a part that would crowd a loop of yours sits that scene out) */
      if (!id || (lc && lc.loops[t] == null && crowds(id))) continue;
      /* the ways this part can come back: the same variant in the other takes; for a build's kick, perc,
         bass and riser, its other shapes (library/compose.js BUILDS) */
      const ways = [id];
      if (v !== 'build' && v !== 'rise')
        for (let k = 1; k < CMP_TAKES; k++) {
          const a = entry(t, role, v, k);
          if (a && !crowds(a)) ways.push(a);
        }
      else if (['full', 'kit', 'perc', 'bass', 'pluck'].includes(role))
        for (let k = 1; k < 4; k++) {
          const a = entry(t, role, v + k);
          if (a) ways.push(a);
        }
      cells[t] = { id, pool: role, ways, hook: role === 'lead' };
    }
    const sc = { kind, name, bars, e, cells };
    if (fx) sc.fx = fx;
    return sc;
  });
  /* Three full kits: each scene's plan for moving the beat between them */
  hopPlan(scenes, c.recipe.gr, mulberry(LV.seed ^ 0x6b1d));
  CMP.gr = c.recipe.gr;
  /* the variants each track can swap to: every take's */
  for (let t = 0; t < 8; t++) {
    const role = cmpRole(t);
    if (!role) continue;
    const vs = CMP_SWAP[role === 'full' ? 'kit' : role] || [];
    CMP.ids[t] = takes
      .flatMap((_, k) => vs.map(v => entry(t, role, v, k)))
      .filter((id, i, a) => id && a.indexOf(id) === i && !crowds(id));
  }
  LV.scenes = scenes;
  LV.fillIds = lvPool(st, 'fill');
  if (LV.cur >= scenes.length) LV.cur = 0;
  LV.ver++;
}
/**
 * A composed set's scene is cued: the first time it plays as written; after that, some of its parts come
 * back another way (the same variant from another take of the set). How many depends on Variation: none
 * at 0, about a third at Low, half at Medium, three quarters from High. The lead's hook changes less.
 * The Lift is different every time it is cued.
 */
export function lvSceneTurn(idx) {
  const sc = LV.scenes[idx];
  if (LV.flavor !== 'composed' || !sc || !sc.cells) return;
  sc.n = (sc.n || 0) + 1;
  /* a build is another one every time: each of its parts takes a shape of its own (never the one it just
     had), whatever Variation is set to */
  if (sc.kind === 'build') {
    for (const t in sc.cells) {
      const cell = sc.cells[t],
        others = (cell.ways || []).filter(id => id !== cell.id && FACMAP.has(id));
      if (others.length) cell.id = others[Math.floor(Math.random() * others.length)];
    }
    LV.ver++;
    return;
  }
  if (sc.n < 2 || LV.vary <= 0) return;
  hopTurn(sc, CMP.gr);
  const p = LV.vary < 35 ? 0.33 : LV.vary < 70 ? 0.5 : 0.75;
  let any = false;
  for (const t in sc.cells) {
    const cell = sc.cells[t];
    if (!cell.ways || cell.ways.length < 2 || Math.random() >= p * (cell.hook ? 0.4 : 1)) continue;
    const others = cell.ways.filter(id => id !== cell.id && FACMAP.has(id));
    if (!others.length) continue;
    cell.id = others[Math.floor(Math.random() * others.length)];
    any = true;
  }
  if (any) LV.ver++;
}

export function liveSwapIds(t) {
  if (LV.flavor === 'composed' && CMP.ids[t] && CMP.ids[t].length) return CMP.ids[t].slice();
  const st = lvStyle(),
    pool = t === trackOf(0) && oneKit() ? 'full' : poolOf(t);
  return moodFilter(lvFlavor(lvPool(st, pool), LV.flavor), LV.mood, facById).filter(id => {
    const f = facById(id);
    return f && f.type === S.tracks[t].type;
  });
}
