import { VIEW, renderer } from '../render/renderer.js';
import { gpuOk, gpuPoll } from '../render/gputime.js';
import { TOUCH } from '../render/device.js';
import { onAway, onBack } from '../core/away.js';
import { STATE } from '../core/state.js';
import { FightMinutes } from './fight-minutes.mjs';

/* ---------- frame rate ----------
   PERF.fps is the frame rate of the last second or so; it is only shown (the HUD corner, the F3 line of the status).

   The level of the graphics is chosen once, before the city is built — by the device («высокая» on a computer with a
   video card of its own, «низкая» at 0.75 of the pixels on Intel's built-in graphics, «низкая» on a touch screen:
   src/render/device.js) or by the player in the «Графика» tab (src/render/lighting.js, src/game/gfx-panel.js) — and
   only the player changes it: there is no automatic tuning any more. It used to lower the resolution and then the level when the
   frames were slow — and the first seconds of a fight, while the buffers of the spawn point upload, always looked
   slow to it: it dropped «средняя» to «низкая» there, which turns the shadows off and recompiles the shader of every
   material of the city (≈100 programs, seconds to tens of seconds on Direct3D), and later raised it back with the
   same recompile. Those were the worst stalls of the first minute online. */
// calls, tris: draw calls and triangles of the last frame (scene, shadows, post-processing — renderer.info is reset by
// renderFrame); ms: the mean time from frame to frame; cpu/gpu: the average frame time of the last second, ms — CPU is
// the whole frame on the processor (simulation, draw submission, HUD), draw — the part of it inside renderFrame, pick —
// the part of draw before the first call: what is in view (0 where src/render/order.js does not work), build — the houses
// near the eye being finished (lazy-tiles.js), last — the whole of the last frame (gpu-test.js), GPU is
// the video card's work measured by gputime.js (0 and gpuOk false when it cannot). Over the last SPAN seconds: worst —
// the longest frame, slow — how many took over 50 ms, gap — the longest wait for a snapshot of the server. snaps — the
// snapshots of the last second, kbs — what the server sent in it, KB. frames — how many were made since the load: a tick
// of the screen may pass without one (the cap of the frame rate, the queue of the video card: loop.js); card — the video card's work on the latest frame it has told of, cards — of how
// many frames it has (gpu-test.js)
const PERF = { fps: 60, ms: 0, worst: 0, slow: 0, calls: 0, tris: 0, cpu: 0, draw: 0, pick: 0, build: 0, last: 0, gpu: 0, gpuOk, gpuSeen: false, snaps: 0, gap: 0, kbs: 0, frames: 0, card: 0, cards: 0 };
// Start when the spawn cover lifts. Respawns keep the same fight. Keep the results in the lobby
// so the player can copy them after leaving the server, even if the HUD was never opened.
let minutes = null;
if (TOUCH) {
  window.addEventListener('dpils-fight', e => { if (e.detail === 'now') minutes = new FightMinutes(); });
  const pause = () => minutes?.pause();
  onAway(pause); onBack(pause);
}
const SPAN = 10, HITCH = 0.05, past = [];   // past: { worst, slow, gap } of the last seconds, the current one first
const second = () => ({ worst: 0, slow: 0, gap: 0 });
let cur = second(), fpsFrames = 0, fpsSpan = 0, cpuSum = 0, drawSum = 0, pickSum = 0, buildSum = 0, cpuN = 0, gpuSum = 0, gpuN = 0, snaps = 0, snapAt = 0, chars = 0;
let away = false; document.addEventListener('visibilitychange', () => { away = true; snapAt = 0; });   // a hidden page draws no frames: the wait is no hitch
function perfTick(rdt, now) {   // rdt: seconds, now: the frame timestamp in ms, after the FPS cap
  if (minutes && STATE.mp) {
    if (document.hidden || STATE.warmView || STATE.cityHidden) minutes.pause();
    else minutes.frame(now, VIEW.upscale);
  }
  if (away) away = false; else { cur.worst = Math.max(cur.worst, rdt * 1000); if (rdt > HITCH) cur.slow++; }
  fpsFrames++; fpsSpan += rdt;
  if (fpsSpan < 1) return;
  PERF.fps = Math.round(fpsFrames / fpsSpan); PERF.ms = fpsSpan * 1000 / fpsFrames; PERF.snaps = Math.round(snaps / fpsSpan); PERF.kbs = chars / 1024 / fpsSpan;
  fpsFrames = 0; fpsSpan = 0; snaps = 0; chars = 0;
  PERF.cpu = cpuN ? cpuSum / cpuN : 0; PERF.draw = cpuN ? drawSum / cpuN : 0; PERF.pick = cpuN ? pickSum / cpuN : 0; PERF.build = cpuN ? buildSum / cpuN : 0; PERF.gpu = gpuN ? gpuSum / gpuN : 0; PERF.gpuSeen = gpuN > 0; cpuSum = drawSum = pickSum = buildSum = cpuN = gpuSum = gpuN = 0;
  waited(); past.unshift(cur); past.length = Math.min(past.length, SPAN); cur = second();
  PERF.worst = Math.max(...past.map(s => s.worst)); PERF.gap = Math.max(...past.map(s => s.gap)); PERF.slow = past.reduce((n, s) => n + s.slow, 0);
}

/* Called at the end of the frame (loop.js): the draw calls it issued and the CPU time it took, drawMs of it in
   renderFrame, pickMs of that before the first call, buildMs on the houses near the eye; the GPU result of an earlier frame, if one is ready. The averages are published by perfTick with the
   frame rate, once a second. */
function perfSample(cpuMs, drawMs = 0, pickMs = 0, buildMs = 0) {
  PERF.calls = renderer.info.render.calls; PERF.tris = renderer.info.render.triangles;
  PERF.frames++; PERF.last = cpuMs; cpuSum += cpuMs; drawSum += drawMs; pickSum += pickMs; buildSum += buildMs; cpuN++;
  const g = gpuPoll(); if (g >= 0) { gpuSum += g; gpuN++; PERF.card = g; PERF.cards++; }
}

/* The messages of the game server as they come (mp.js): the length of each; of a snapshot of the players also how long
   it was waited for. */
function netSample(length, snap) {
  chars += length; if (!snap) return;
  waited(); snapAt = performance.now(); snaps++;
}
// how long the snapshot is being waited for; from one fight to the next is no wait
function waited() { const w = snapAt ? performance.now() - snapAt : 0; if (w < 15000) cur.gap = Math.max(cur.gap, w); else snapAt = 0; }

/* What holds the frame rate: the cap of the settings, the video card or the processor, when its work fills the time from
   frame to frame (four fifths of it: the rest goes to the browser), else nothing here — the page waits for the screen.
   '' when the card's time is unknown and it is not the processor. */
function bottleneck(p = PERF, cap = 0) {
  if (cap && p.fps >= cap - 2) return 'лимит ' + cap;
  const busy = p.ms * 0.8;
  if (p.gpuSeen && p.gpu >= busy && p.gpu >= p.cpu) return 'видеокарта';
  if (p.cpu >= busy) return 'процессор';
  return p.gpuSeen ? 'запас есть' : '';
}

export { PERF, bottleneck, minutes, netSample, perfSample, perfTick };
