// The transport display: position, play state, and moving the playhead in Song Mode, the editor and
// the wizard.
//
// Reads: S, ED, TR, AU, bw, SH.
import { $, $$, clamp } from '../core/dom.js';
import { ICON } from '../core/icons.js';
import { ED, S, curClip } from '../core/state.js';
import { HEAD, bw } from '../song/arrangement.js';
import { curPat, patOf } from '../core/song-model.js';
import { edPlay } from '../song/editor.js';
import { AU } from '../services/synth.js';
import { TR, fmtPos, tickDur } from '../services/transport.js';
import { syncAwake } from './fullscreen.js';
import { SH, drawShape } from '../song/shape-editor.js';
import { wizPlayhead, wizSyncPreview } from '../song/wizard-plan.js';
import { liveFrame } from '../live/lanes.js';
import { liveSync } from '../live/panels.js';

export function updTransport() {
  syncAwake();
  if (typeof liveSync === 'function') liveSync();
  if (typeof wizSyncPreview === 'function' && !$('#wiz').hidden) wizSyncPreview();
  const pb = $('#bPlay');
  const on = TR.playing && TR.mode === 'song';
  pb.innerHTML = on ? ICON.stop + ' Stop' : ICON.play + ' Play';
  pb.classList.toggle('on', on);
  const a = $('#bAud');
  /* the pattern editor's Play pattern (the Shape view's Play from clip keeps its own words) */
  if (a && a.dataset.pat) {
    const p = curPat(),
      on2 = TR.playing && TR.mode === 'pat' && TR.pat === p;
    a.textContent = on2 ? '■ Stop pattern' : '▶ Play pattern';
    a.classList.toggle('on', on2);
  }
  $$('.li .aud').forEach(b => {
    const on2 = TR.playing && TR.mode === 'pat' && TR.pat === b._pat;
    b.textContent = on2 ? '■' : '▶';
  });
}
export function frame() {
  requestAnimationFrame(frame);
  if (!TR.playing) return;
  const now = AU.ctx.currentTime;
  while (TR.vis.length > 1 && TR.vis[1].time <= now) TR.vis.shift();
  const v = TR.vis[0];
  if (!v) return;
  const tick = v.tick + (now >= v.time ? clamp((now - v.time) / (v.dur || tickDur()), 0, 1) : 0);
  if (TR.mode === 'song') {
    const bars = tick / 32;
    updPlayhead(bars);
    $('#pos').textContent = fmtPos(bars);
    const c = curClip();
    if (c && bars >= c.start && bars < c.start + c.len) {
      const pb = patOf(c).bars;
      edPlay(((bars - c.start + c.off) * 16) % (pb * 16));
    } else edPlay(-1);
  } else if (TR.mode === 'wiz') {
    wizPlayhead(tick / 32);
  } else if (TR.mode === 'live') {
    liveFrame(tick);
  } else {
    edPlay(tick / 2);
  }
}
/* the playhead (and its grab button) hides while it is scrolled under the track names, instead of
   drawing over them */
export function phClip() {
  const ph = $('#playhead'),
    a = $('#arr');
  if (!ph || !a) return;
  if (!a.dataset.phClip) {
    a.dataset.phClip = '1';
    a.addEventListener('scroll', phClip, { passive: true });
  }
  ph.style.visibility = HEAD + SH.pos * bw < a.scrollLeft + HEAD ? 'hidden' : '';
}
export function updPlayhead(bars) {
  SH.pos = bars;
  if (ED.mode === 'shape' && TR.playing && $('#edShape') && !$('#edShape').hidden) drawShape();
  const ph = $('#playhead');
  if (!ph) return;
  ph.style.display = 'block';
  ph.style.transform = 'translateX(' + (HEAD + bars * bw) + 'px)';
  const a = $('#arr');
  if (a && TR.playing && TR.mode === 'song' && S.follow) {
    const x = HEAD + bars * bw;
    if (x < a.scrollLeft + HEAD + 10 || x > a.scrollLeft + a.clientWidth - 50)
      a.scrollLeft = Math.max(0, x - HEAD - 40);
  }
  phClip();
  if (!TR.playing) $('#pos').textContent = fmtPos(bars);
}
