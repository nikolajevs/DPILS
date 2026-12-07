import { renderer } from '../render/renderer.js';
import { gpuOk, gpuPoll } from '../render/gputime.js';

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
// calls: draw calls of the last frame (scene, shadows, post-processing — renderer.info is reset by renderFrame);
// cpu/gpu: the average frame time of the last second, ms — CPU is the whole frame on the processor (simulation,
// draw submission, HUD), GPU is the video card's work measured by gputime.js (0 and gpuOk false when it cannot)
const PERF = { fps: 60, calls: 0, cpu: 0, gpu: 0, gpuOk, gpuSeen: false };
let fpsFrames = 0, fpsSpan = 0, cpuSum = 0, cpuN = 0, gpuSum = 0, gpuN = 0;
function perfTick(rdt) {   // rdt: the real time of the frame, seconds
  fpsFrames++; fpsSpan += rdt;
  if (fpsSpan < 1) return;
  PERF.fps = Math.round(fpsFrames / fpsSpan); fpsFrames = 0; fpsSpan = 0;
  PERF.cpu = cpuN ? cpuSum / cpuN : 0; PERF.gpu = gpuN ? gpuSum / gpuN : 0; PERF.gpuSeen = gpuN > 0; cpuSum = cpuN = gpuSum = gpuN = 0;
}

/* Called at the end of the frame (loop.js): the draw calls it issued and the CPU time it took; the GPU result of
   an earlier frame, if one is ready. The averages are published by perfTick with the frame rate, once a second. */
function perfSample(cpuMs) {
  PERF.calls = renderer.info.render.calls;
  cpuSum += cpuMs; cpuN++;
  const g = gpuPoll(); if (g >= 0) { gpuSum += g; gpuN++; }
}

export { PERF, perfSample, perfTick };
