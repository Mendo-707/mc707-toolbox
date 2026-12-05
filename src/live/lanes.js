// The Live Mode timeline: lanes showing what each track plays, the status panel and the per-frame
// update.
//
// Reads: S, LV, MIDI, AU, PCLAST, CLIPPIN, CMNOW, DEV, VZ.
import { $, el, toast } from '../core/dom.js';
import { DEV, TRACK_COLORS, devNm, devNum, devOn } from '../core/device.js';
import { S } from '../core/state.js';
import { facById } from '../library/index.js';
import { AU, ensureAudio } from '../services/synth.js';
import { MIDI } from '../services/midi.js';
import { TR } from '../services/transport.js';
import { CLIPPIN, CMNOW, PCLAST, clipFor, patType, sendClip } from '../services/clip-switch.js';
import { cmChipFill, cmPickItems } from '../clips/clip-map.js';
import { NK } from '../library/styles.js';
import { showMenu } from '../ui/menu.js';
import { LV, MUG } from './state.js';
import { hopLane } from './kit-hop.js';
import { trackOf, tracksFor } from '../core/tracks.js';
import { lvIsFlash, lvScCol } from './themes.js';
import { lvPlayOn } from './scene-templates.js';
import { lvEmute, lvTop } from './engine.js';
import { lvEffMute, lvOn } from './cues.js';
import { lvPlanned, lvSegs, lvTickF } from './ui.js';
import { lvAutoTotal } from './autopilot.js';
import { liveRenderKeyRec } from './panels.js';
import { VZ } from './visualizer.js';

let lvUI = null;
let lvKeyRecK = '';
export function liveRenderLanes(b0, force) {
  const inner = $('#lvInner'),
    labels = $('#lvLabels'),
    view = $('#lvView');
  if (!inner) return;
  const W = 16,
    bw = Math.max(24, Math.floor((view.clientWidth || 640) / W));
  const tickf = lvTickF();
  const segs = lvSegs(tickf);
  if (labels.children.length !== 9 || labels.dataset.dev !== DEV) {
    labels.dataset.dev = DEV;
    labels.textContent = '';
    labels.append(el('div', { class: 'lvHdr' }, ''));
    S.tracks.forEach((t, i) =>
      labels.append(
        el(
          'div',
          { class: 'lvLab' + (devOn(i) ? '' : ' devoff'), id: 'lvLab' + i, style: '--c:' + TRACK_COLORS[i] },
          el('i', { class: 'vu', id: 'lvLVu' + i }),
          el('span', {}, t.name),
          (() => {
            const b = el('button', {
              class: 'thClip lvClip',
              id: 'lvClip' + i,
              onclick: ev => {
                ev.stopPropagation();
                const r = ev.currentTarget.getBoundingClientRect();
                showMenu(r.left, r.bottom + 2, [
                  { label: 'Switch track ' + devNum(i) + ' now (until the next scene)', disabled: true },
                  ...cmPickItems(
                    i,
                    CLIPPIN[i] != null ? CLIPPIN[i] : null,
                    k => {
                      if (k < 0) {
                        delete CLIPPIN[i];
                        delete PCLAST[i];
                        const v = lvTop(i),
                          h = v ? clipFor(i, patType(v.f)) : -1;
                        if (h >= 0) sendClip(i, h, AU.ctx ? AU.ctx.currentTime : 0);
                        return;
                      }
                      ensureAudio();
                      CLIPPIN[i] = k;
                      sendClip(i, k, AU.ctx ? AU.ctx.currentTime : 0);
                      if (!MIDI.out) toast('Connect the ' + devNm() + ' to switch its clips');
                    },
                    'Back to automatic'
                  )
                ]);
              }
            });
            cmChipFill(b, i, CMNOW[i] != null ? CMNOW[i] : null);
            return b;
          })()
        )
      )
    );
  }
  S.tracks.forEach((t, i) => {
    const l = $('#lvLab' + i);
    if (l) {
      l.children[1].textContent = t.name;
      l.classList.toggle('muted', lvEffMute(i) || t.mute || lvEmute(i));
    }
  });
  inner.textContent = '';
  inner.style.width = (W + 2) * bw + 'px';
  const hdr = el('div', { class: 'lvHdr', style: 'width:' + (W + 2) * bw + 'px' });
  inner.append(hdr);
  const segAt = tk => {
    let s = segs[0];
    for (const x of segs) if (x.tick <= tk) s = x;
    return s;
  };
  /* a mark inside a scene (a swap, a guest part, the end of a break) carries the scene's own start */
  const sStart = s => (s.start != null ? s.start : s.tick);
  let prevSeg = null;
  for (let k = 0; k < W + 2; k++) {
    const tk = (b0 + k) * 32,
      s = segAt(tk),
      newSc = !prevSeg || prevSeg.idx !== s.idx || sStart(prevSeg) !== sStart(s);
    const rel = Math.max(0, Math.floor((tk - sStart(s)) / 32)) % (LV.scenes[s.idx] ? LV.scenes[s.idx].bars : 8);
    hdr.append(
      el(
        'div',
        { class: 'lvBar' + (newSc ? ' sc' : ''), style: 'left:' + k * bw + 'px;width:' + bw + 'px' },
        newSc || rel === 0 ? s.label || (LV.scenes[s.idx] ? LV.scenes[s.idx].name : '') : String(rel + 1)
      )
    );
    prevSeg = s;
  }
  const pendFill = LV.cues.filter(c => c.type === 'fill'),
    pendSw = LV.cues.filter(c => c.type === 'swap');
  S.tracks.forEach((t, ti) => {
    const row = el('div', {
      class: 'lvRow' + (devOn(ti) ? '' : ' devoff'),
      style: 'width:' + (W + 2) * bw + 'px;--c:' + TRACK_COLORS[ti]
    });
    let prevId = null;
    for (let k = 0; k < W + 2; k++) {
      const tk = (b0 + k) * 32,
        s = segAt(tk);
      /* the bar playing now: exactly what the track plays (including fades, fills, builds and breaks) */
      const snap = k === 0 && lvOn() && LV.bars && LV.bars.get(b0);
      if (snap) {
        const c = snap[ti],
          sf = c && (facById(c.id) || (c.k === 'roll' ? { name: 'Break roll' } : null));
        if (sf) {
          const lab = { fill: 'Fill', bov: 'Build', brk: 'Break', imp: 'Impact', roll: 'Roll' }[c.k];
          row.append(
            el(
              'div',
              {
                class:
                  'lvCell st' +
                  (lab ? ' fill' : '') +
                  (c.k === 'rest' || c.k === 'fade' ? ' rest' : '') +
                  (c.k === 'em' ? ' em' : ''),
                style: 'left:0;width:' + (bw - 1) + 'px',
                title: sf.name + ({ rest: ' (resting this bar)', em: ' (held back)', fade: ' (fading out)' }[c.k] || '')
              },
              lab || sf.name
            )
          );
        }
        prevId = c ? c.id : null;
        continue;
      }
      /* Three full kits: the beat drawn on the kit it plays on this bar (live/kit-hop.js) */
      const hk = hopLane(LV.scenes[s.idx], ti, Math.floor((tk - sStart(s)) / 32)),
        beatId = hk && s.ids[trackOf(0)];
      const ovFill = ti === trackOf(0) && pendFill.find(c => c.tick <= tk && tk < c.tick + 32);
      let id = s.ids[ti],
        hopped = false;
      if (hk && beatId && ti !== trackOf(0) && hk.on && !id) ((id = beatId), (hopped = true));
      if (!id) {
        if (ovFill)
          row.append(
            el(
              'div',
              {
                class: 'lvCell st fill',
                style: 'left:' + k * bw + 'px;width:' + (bw - 1) + 'px',
                title: ovFill.f.name
              },
              'Fill'
            )
          );
        prevId = null;
        continue;
      }
      const f = facById(id);
      if (!f) continue;
      const ssc = LV.scenes[s.idx],
        scell = ssc && ssc.cells[ti],
        bar = Math.floor((tk - sStart(s)) / 32);
      /* a bar the part sits out (its scene says first half, every other bar …): a faint outline, so the part does not seem to vanish */
      const resting =
        (scell && scell.id === id && scell.play && !lvPlayOn(scell.play, bar % ssc.bars, ssc.bars)) ||
        (hk && ti === trackOf(0) && !hk.on);
      const phase = bar % f.bars;
      const isFill = ti === trackOf(0) && pendFill.some(c => c.tick <= tk && tk < c.tick + 32);
      /* the name once where a part starts and again every four bars (not on every bar of a one-bar loop);
         it runs on over the bars after it, which carry no name */
      const named = id !== prevId || bar % 4 === 0;
      const label = isFill
        ? 'Fill'
        : resting
          ? ''
          : hk && hk.chop && hk.on
            ? '⇄ ' + (named ? f.name : '')
            : named
              ? f.name
              : '';
      row.append(
        el(
          'div',
          {
            class:
              'lvCell' +
              (phase === 0 || id !== prevId ? ' st' : '') +
              (isFill ? ' fill' : '') +
              (resting ? ' rest' : '') +
              (hopped ? ' hop' : '') +
              (hk && hk.chop && hk.on ? ' chop' : '') +
              (lvEmute(ti) ? ' em' : '') +
              (label && !isFill ? ' lab' : ''),
            style: 'left:' + k * bw + 'px;width:' + (bw - 1) + 'px;--run:' + (4 * bw - 12) + 'px',
            title:
              f.name +
              (hk && hk.chop && hk.on
                ? ' (the beat moves between kits in this bar)'
                : hopped
                  ? ' (the beat on this kit)'
                  : resting
                    ? hk && ti === trackOf(0) && !hk.on
                      ? ' (the beat is on another kit this bar)'
                      : ' (resting this bar)'
                    : lvEmute(ti)
                      ? ' (held back by the energy level)'
                      : '')
          },
          label && !isFill ? el('span', { class: 'lvRun' }, label) : label
        )
      );
      prevId = id;
    }
    /* a name runs on only as far as the next named cell */
    const named = [...row.children].filter(c => c.textContent);
    named.forEach((c, i) => {
      const lab = c.querySelector('.lvRun'),
        next = named[i + 1];
      if (lab && next)
        lab.style.maxWidth = Math.max(0, parseFloat(next.style.left) - parseFloat(c.style.left) - 12) + 'px';
    });
    /* a swap waiting: a slim tag along the bottom of the lane from the point it happens (never over a part's
       name, even when it lands in the bar playing now) */
    pendSw.forEach(c => {
      if (c.ids[ti]) {
        const x = (c.tick / 32 - b0) * bw;
        if (x >= 0 && x < (W + 2) * bw) {
          const nf = facById(c.ids[ti]);
          row.append(
            el(
              'div',
              {
                class: 'lvSwap',
                style: 'left:' + Math.round(x) + 'px;width:' + Math.max(bw - 1, 2 * bw - 1) + 'px',
                title: 'Swaps to ' + (nf ? nf.name : '') + ' on this beat'
              },
              '→ ' + (nf ? nf.name : '')
            )
          );
        }
      }
    });
    inner.append(row);
  });
  const cue = LV.cues.filter(c => c.type === 'scene')[0];
  for (const x of [cue, ...lvPlanned()].filter(Boolean)) {
    const k = Math.floor(x.tick / 32) - b0;
    if (k >= 0 && k <= W + 1)
      inner.append(el('div', { class: 'lvLine' + (x === cue ? '' : ' plan'), style: 'left:' + k * bw + 'px' }));
  }
  lvUI = { b0, bw, ver: LV.ver };
}
/* The timing readout next to the MIDI status: whether the computer kept up with the set. */
let timingAt = 0;
function liveTiming() {
  const now = performance.now();
  if (now - timingAt < 500) return;
  timingAt = now;
  const ms = $('#lvMidiSt');
  if (!ms) return;
  let t = $('#lvTiming');
  if (!t) {
    t = el('span', { id: 'lvTiming', class: 'lvTiming' });
    ms.after(t);
  }
  const n = TR.late || 0,
    gap = Math.round(TR.gapMax || 0);
  t.textContent = !TR.playing
    ? ''
    : n
      ? '· Timing: ' + n + (n === 1 ? ' hiccup' : ' hiccups') + ', worst about ' + Math.round(TR.lateMax || 0) + ' ms'
      : '· Timing: steady' + (gap > 60 ? ' (busiest moment ' + gap + ' ms)' : '');
  t.className = 'lvTiming' + (n ? ' bad' : gap > 90 ? ' warn' : '');
  t.title =
    'Whether this computer kept up with the set. A hiccup means it was too busy for a moment and the music paused slightly. Closing other programs, browser tabs or the visualiser helps.';
}
/* Screen updates while playing: only what changed is written, so the browser has nothing to redo
   (rewriting the same text and styles 60 times a second kept it busy enough to make the music stutter). */
const SHOWN = new Map();
function put(id, text) {
  const e = $('#' + id);
  if (!e || SHOWN.get(e) === text) return;
  SHOWN.set(e, text);
  e.textContent = text;
}
function cssVar(e, k, v) {
  if (!e) return;
  if (e.__lvv && e.__lvv[k] === v) return;
  (e.__lvv = e.__lvv || {})[k] = v;
  e.style.setProperty(k, v);
}
export function liveStatus(tickf) {
  liveTiming();
  const on = lvOn(),
    sg = on ? lvSegs(tickf) : null;
  let sc = LV.scenes[LV.cur],
    s0 = null;
  if (on && sg) {
    s0 = sg.filter(x => x.tick <= tickf).pop() || sg[0];
    sc = LV.scenes[s0.idx];
  }
  const nm = $('#lvNowName');
  if (!nm) return;
  put(
    'lvNowName',
    on && LV.flash && LV.flash.start <= tickf && LV.flash.end > tickf
      ? '⚡ Break: ' + LV.flash.name
      : on && s0 && s0.label
        ? s0.label + (LV.jam && LV.jam.kind === 'in' ? ' → ' + (sc ? sc.name : '') : '')
        : on && sc
          ? sc.name
          : 'Stopped'
  );
  const root = $('#live');
  if (root && sc) cssVar(root, '--acc', lvScCol(sc.e, 58));
  const barNo = on && sc ? Math.floor((tickf - s0.tick) / 32) % sc.bars : 0;
  put(
    'lvNowBar',
    on && sc
      ? 'bar ' +
          (barNo + 1) +
          ' of ' +
          sc.bars +
          (LV.auto
            ? ' · loop ' + (Math.floor((tickf - s0.tick) / (sc.bars * 32)) + 1) + '/' + lvAutoTotal(sc) / (sc.bars * 32)
            : '')
      : 'Press Start Jam, or hit a scene pad'
  );
  const pg = $('#lvProg');
  if (pg && sc) {
    if (pg.children.length !== sc.bars) {
      pg.textContent = '';
      for (let i = 0; i < sc.bars; i++) pg.append(el('i', {}));
    }
    [...pg.children].forEach((x, i) => {
      x.classList.toggle('done', on && i < barNo);
      x.classList.toggle('now', on && i === barNo);
    });
  }
  /* what is cued next, or else auto-pilot's plan (chosen when this scene started) */
  const plan = lvPlanned()[0],
    cue = LV.cues.filter(c => c.type === 'scene')[0] || plan,
    ns = cue ? LV.scenes[cue.idx] : null;
  put(
    'lvNextName',
    on && plan && !LV.cues.some(c => c.type === 'scene') && plan.fresh
      ? 'New patterns'
      : on && ns
        ? ns.name
        : on && LV.auto
          ? 'Auto'
          : '—'
  );
  const nb = cue ? Math.max(0, Math.ceil((cue.tick - tickf) / 32)) : 0;
  put('lvNextIn', on && cue ? 'in ' + nb + ' bar' + (nb === 1 ? '' : 's') + (cue === plan ? ' · auto-pilot' : '') : '');
  const kc = LV.cues.filter(c => c.type === 'key')[0];
  put('lvKeyShow', NK(LV.key, LV.mode));
  const ks = $('#lvKey');
  if (ks && +ks.value !== LV.key) ks.value = LV.key;
  const ms = $('#lvMode');
  if (ms && ms.value !== LV.mode) ms.value = LV.mode;
  if (lvKeyRecK !== LV.key + LV.mode + LV.style) {
    lvKeyRecK = LV.key + LV.mode + LV.style;
    liveRenderKeyRec();
  }
  put('lvKeyNext', kc ? '→ ' + NK(kc.key, kc.mode || LV.mode) + ' next bar' : '');
  put('lvBpmShow', String(Math.round(LV.bpm * LV.rate)));
  const bi = $('#lvBpm');
  if (bi && document.activeElement !== bi && +bi.value !== LV.bpm) bi.value = LV.bpm;
  put('lvRateShow', LV.rate === 1 ? '' : LV.rate === 0.5 ? 'half speed' : 'double speed');
  const ec = LV.cues.filter(c => c.type === 'energy').pop(),
    en = $('#lvEnergy');
  if (en && document.activeElement !== en) {
    const ev = ec ? ec.n : LV.energy;
    if (+en.value !== ev) en.value = ev;
    put('lvEnVal', ev + (ec ? ' →' : ''));
  }
  LV.scenes.forEach((s, i) => {
    const c = $('#lvCard' + i);
    if (!c) return;
    let isCur = on && sc === s && !(LV.flash && LV.flash.start <= tickf),
      isQ = on && cue && cue.idx === i,
      qn = nb;
    if (lvIsFlash(s)) {
      const fc = LV.cues.find(x => x.type === 'flash' && x.idx === i);
      isCur = !!(on && LV.flash && LV.flash.idx === i && LV.flash.start <= tickf);
      isQ = !!(on && (fc || (LV.flash && LV.flash.idx === i && LV.flash.start > tickf)));
      qn = fc ? Math.max(0, Math.ceil((fc.tick - tickf) / 32)) : 0;
    }
    c.classList.toggle('cur', !!isCur);
    c.classList.toggle('queued', !!isQ);
    c.classList.toggle('plan', !!isQ && cue === plan);
    put(
      'lvCardQ' + i,
      isQ
        ? qn
          ? 'in ' + qn + ' bar' + (qn === 1 ? '' : 's')
          : 'next bar'
        : isCur
          ? lvIsFlash(s)
            ? 'FLASH!'
            : 'playing'
          : ''
    );
  });
  for (let i = 0; i < 16; i++) {
    const a = LV.acts[i],
      b = $('#lvPad' + i);
    if (!b) continue;
    let cur = false,
      q = false;
    if (/^s\d$/.test(a)) {
      const ix = +a.slice(1);
      if (lvIsFlash(LV.scenes[ix])) {
        cur = !!(on && LV.flash && LV.flash.idx === ix && LV.flash.start <= tickf);
        q = !cur && LV.cues.some(c => c.type === 'flash' && c.idx === ix);
      } else {
        cur = !!(on && sc === LV.scenes[ix] && !(LV.flash && LV.flash.start <= tickf));
        q = !!(on && cue && cue.idx === ix);
      }
    } else if (a.startsWith('mu:')) cur = on && tracksFor(MUG[a.slice(3)]).every(lvEffMute);
    else if (a.startsWith('mt:')) cur = on && lvEffMute(+a.slice(3));
    else if (a.startsWith('key:')) cur = LV.key === +a.slice(4);
    else if (a.startsWith('sw:')) q = LV.cues.some(c => c.type === 'swap' && c.group === a.slice(3));
    else if (a === 'fill') q = LV.cues.some(c => c.type === 'fill' && !c.auto);
    else if (a === 'brk') {
      cur = !!(on && LV.flash && LV.flash.start <= tickf && LV.flash.end > tickf);
      q = !cur && LV.cues.some(c => c.type === 'brk');
    } else if (a === 'stop') q = LV.cues.some(c => c.type === 'stop');
    else if (a === 'auto') cur = LV.auto;
    else if (a === 'lock') cur = !!LV.lock;
    else if (a.startsWith('rise:') || a === 'bd') cur = !!LV.rise;
    b.classList.toggle('cur', !!cur);
    b.classList.toggle('queued', !!q);
    b.classList.toggle('plan', !!q && /^s\d$/.test(a) && cue === plan);
  }
  for (let i = 0; i < 12; i++) {
    const b = $('#lvK' + i);
    if (b) {
      b.classList.toggle('on', LV.key === i);
      b.classList.toggle('queued', !!(kc && kc.key === i));
    }
  }
  for (let i = 0; i < 8; i++) {
    const b = $('#lvM' + i);
    if (b) b.classList.toggle('off', lvEffMute(i) || lvEmute(i));
  }
}
const FR = { status: 0, vu: 0, bar: -1, beat: -1 };
export function liveFrame(tickf) {
  VZ.tickf = tickf;
  const b0 = Math.floor(tickf / 32),
    k = b0 + '|' + LV.ver;
  if (k !== LV.lastKey) {
    LV.lastKey = k;
    liveRenderLanes(b0);
  }
  const inner = $('#lvInner');
  if (inner && lvUI) inner.style.transform = 'translateX(' + -(tickf / 32 - b0) * lvUI.bw + 'px)';
  /* the status (names, bars, cards, pads) about 10 times a second, the meters about 30: plenty to read
     and see, and it leaves the computer free for the music */
  const ms = performance.now();
  if (ms - FR.status >= 95 || b0 !== FR.bar) {
    FR.status = ms;
    FR.bar = b0;
    liveStatus(tickf);
  }
  const beat = Math.floor((tickf % 32) / 8);
  if (beat !== FR.beat) {
    FR.beat = beat;
    for (let i = 0; i < 4; i++) {
      const d = $('#lvBeat' + i);
      if (d) d.classList.toggle('on', i === beat);
    }
  }
  const root = $('#live');
  if (ms - FR.vu >= 33) {
    FR.vu = ms;
    const now = AU.ctx ? AU.ctx.currentTime : 0;
    for (let t = 0; t < 8; t++) {
      const p = LV.pulse[t],
        v = (now >= p.time ? Math.max(0, 1 - (now - p.time) / 0.28) * p.v : 0).toFixed(1);
      cssVar($('#lvVu' + t), '--v', v);
      cssVar($('#lvLVu' + t), '--v', v);
    }
  }
  if (LV.dropTick != null && tickf >= LV.dropTick) {
    LV.dropTick = null;
    if (root) {
      root.classList.remove('drop');
      void root.offsetWidth;
      root.classList.add('drop');
    }
  }
}
