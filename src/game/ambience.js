import { SET, onChange } from './settings.js';
import { speaker, wakeSound } from './speaker.js';
import { ROAD, buildingAt, waterAt } from '../world/data.js';
import { timeI } from '../render/lighting.js';
import { bearing, neighbourhood, transitNear } from './acoustics.mjs';
import { playSound, soundBuf } from './sfx.js';

/* The ear follows the camera, including when spectating. The street, bank, wind, birds
   and public transport share the outdoor filter. The game master already has the game
   volume, the blast low-pass, the limiter and the phone's mute on it. */
let ctx = null, master = null, outside = null, N = null, last = null;
let probeT = 0, panT = 0, birdT = 2, lapT = 0, hushUntil = 0, sheltered = 0;
const glide = (param, v, tau = 0.35) => param.setTargetAtTime(v, ctx.currentTime, tau);
const level = (node, v, tau) => glide(node.g.gain, v, tau);
function noiseBuffer(c, secs, brown) {
  const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let y = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; y = brown ? (y + 0.02 * w) / 1.02 : w; d[i] = brown ? y * 3.5 : w; }
  // Circular crossfade over the first 50 ms of the loop, with the original start as its tail.
  const blend = Math.floor(c.sampleRate * 0.05);
  for (let i = 0; i < blend; i++) d[i] = d[n - blend + i] * (1 - i / blend) + d[i] * i / blend;
  return b;
}
function layer(buf, type, freq, q, pan = 0, period = 0) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
  s.buffer = buf; s.loop = true;
  // The recorded loops in sounds/ contain two copies of a period; skip MP3 padding.
  s.loopStart = period ? buf.duration * 0.25 : 0;
  s.loopEnd = period ? s.loopStart + period : buf.duration - 0.05;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  p.pan.value = pan; g.gain.value = 0;
  s.connect(f); f.connect(g); g.connect(p); p.connect(outside);
  s.start(0, s.loopStart + Math.random() * (s.loopEnd - s.loopStart));
  return { s, f, g, p };
}
function volume() {
  if (master) master.gain.value = SET.ambVol * (ctx.master ? 1 : SET.vol);
}
onChange(volume);
function start(c) {
  if (N) { wakeSound(ctx); return; }
  try {
    ctx = c || ctx || new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); volume(); master.connect(ctx.master || speaker(ctx));
    const gate = ctx.createGain(), shelter = ctx.createGain(), duck = ctx.createGain();
    gate.gain.value = 0; glide(gate.gain, 1, 0.45);
    outside = ctx.createBiquadFilter(); outside.type = 'lowpass'; outside.frequency.value = 17500; outside.Q.value = -3;
    outside.connect(shelter); shelter.connect(duck); duck.connect(gate); gate.connect(master);
    const white = noiseBuffer(ctx, 3, false), brown = noiseBuffer(ctx, 4, true);
    N = { gate, shelter, duck, brown,
      left: layer(brown, 'bandpass', 240, 0.65, -0.78), right: layer(brown, 'bandpass', 320, 0.6, 0.78),
      leaves: layer(white, 'bandpass', 2400, 0.75), water: layer(white, 'bandpass', 840, 0.7),
      wash: layer(brown, 'bandpass', 480, 0.8), traffic: layer(brown, 'lowpass', 170, -3),
      transit: [null, null] };
    N.right.s.playbackRate.value = 0.872; N.leaves.s.playbackRate.value = 0.73;
    N.wash.s.playbackRate.value = 1.19; N.traffic.s.playbackRate.value = 0.65;
  } catch (e) { ctx = null; master = N = null; }
}
function ambRoom(room) {
  if (!N) return;
  sheltered = room.inside;
  glide(outside.frequency, room.cutoff, 0.16); glide(N.shelter.gain, room.outside, 0.19);
}
// Only the surroundings give way to a close report. No change to footsteps or chat.
// Repeated shots hold the dip instead of stacking more and more gain reductions.
function ambReport() {
  if (!N) return;
  const n = ctx.currentTime, g = N.duck.gain;
  hushUntil = n + 4 + Math.random() * 3;
  g.cancelScheduledValues(n); g.setTargetAtTime(0.52, n, 0.022); g.setTargetAtTime(1, n + 0.19, 0.48);
}
function probe(x, z) {
  return { ...neighbourhood(x, z, buildingAt, waterAt, ROAD), day: timeI < 2 };
}
// Short outdoor phrases: a tit's two-tone "tsi-ta", a sparrow's uneven
// chirps, a warbler's fast trill, a blackbird's low flute notes. Every syllable glides its pitch (up, down or
// up-and-down) under a soft attack-and-decay envelope, with a quiet second harmonic for warmth. dist 0..1 is
// how close the bird is: the farther, the quieter and duller it sounds; when > 0 delays the phrase (an answer).
function bird(pan, dist, when) {
  const t = ctx.currentTime + 0.02 + when, kind = Math.floor(Math.random() * 4);
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
  lp.type = 'lowpass'; lp.frequency.value = 1500 + 6500 * dist; p.pan.value = pan;
  g.gain.value = 0; g.connect(lp); lp.connect(p); p.connect(outside);
  const peak = 0.007 + 0.019 * dist * dist, jit = () => 0.92 + Math.random() * 0.16, syl = [];
  if (kind === 0) { const f = (3600 + Math.random() * 900) * jit();   // tit: high "tsi", lower "ta", 2-3 pairs
    for (let k = 0, n = 2 + Math.floor(Math.random() * 2); k < n; k++) { syl.push([f * 1.05, 0.07, 1, 0.05 + Math.random() * 0.03]); syl.push([f * 0.72, 0.11, -1, 0.09 + Math.random() * 0.05]); }
  } else if (kind === 1) { const f = (2700 + Math.random() * 800) * jit();   // sparrow: 2-4 uneven falling chirps
    for (let k = 0, n = 2 + Math.floor(Math.random() * 3); k < n; k++) syl.push([f * jit(), 0.05 + Math.random() * 0.03, -1, 0.05 + Math.random() * 0.12]);
  } else if (kind === 2) { const f = (4300 + Math.random() * 900) * jit();   // warbler: a fast trill of 7-12 tiny notes
    for (let k = 0, n = 7 + Math.floor(Math.random() * 6); k < n; k++) syl.push([f * (k % 2 ? 0.93 : 1.06) * jit(), 0.032 + Math.random() * 0.014, k % 2 ? -1 : 1, 0.018 + Math.random() * 0.014]);
  } else { const f = 1500 + Math.random() * 800;   // blackbird: 3-5 low flute notes with pauses
    for (let k = 0, n = 3 + Math.floor(Math.random() * 3); k < n; k++) syl.push([f * (0.85 + Math.random() * 0.5), 0.12 + Math.random() * 0.1, Math.random() < 0.5 ? 2 : 1, 0.04 + Math.random() * 0.14]);
  }
  let at = t, lastO = null;
  for (const [f, dur, shape, gap] of syl) {
    const o = ctx.createOscillator(), h = ctx.createOscillator(), hg = ctx.createGain();
    hg.gain.value = 0.12; o.connect(g); h.connect(hg); hg.connect(g);
    const c = shape === -1 ? [1.15, 0.82, 0.78] : shape === 2 ? [0.9, 1.28, 0.86] : [0.92, 1.22, 1.12];
    // A little flutter in the throat. Keep the two partials together as the note bends.
    const bend = 0.33 + Math.random() * 0.24, flutter = 0.96 + Math.random() * 0.08;
    for (const [osc, m] of [[o, 1], [h, 2]]) {
      osc.frequency.setValueAtTime(f * c[0] * m, at);
      osc.frequency.exponentialRampToValueAtTime(f * c[1] * m, at + dur * bend);
      osc.frequency.exponentialRampToValueAtTime(f * c[1] * m * flutter, at + dur * (bend + 0.1));
      osc.frequency.exponentialRampToValueAtTime(f * c[2] * m, at + dur);
      osc.start(at); osc.stop(at + dur + 0.03);
    }
    const pk = peak * (0.8 + Math.random() * 0.2);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(pk, at + Math.min(0.012, dur * 0.25));
    g.gain.setValueAtTime(pk, at + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    g.gain.setValueAtTime(0, at + dur + 0.004);
    lastO = o; at += dur + gap;
  }
  lastO.onended = () => { g.disconnect(); lp.disconnect(); p.disconnect(); };
}
// Reuse the game's tyre and engine loops, pitched and filtered for a passing bus or rail car.
// The second layer on rails is the narrower wheel resonance. The paired knocks follow speed.
function transitMix(slot, vehicle, dt) {
  let pair = N.transit[slot];
  const bus = slot === 1;
  if (!vehicle) {
    if (pair) {
      for (const voice of [pair.roll, pair.motor]) {
        level(voice, 0, 0.1); voice.s.stop(ctx.currentTime + 0.6);
      }
      N.transit[slot] = null;
    }
    return;
  }
  if (!pair) {
    const tyres = soundBuf('car-gravel'), idle = bus && soundBuf('car-idle-e39');
    const roll = layer(tyres || N.brown, 'lowpass', 350, -2, 0, tyres ? 6 : 0);
    const motor = layer(idle || N.brown, bus ? 'lowpass' : 'bandpass', 200, bus ? -2 : 5, 0, idle ? 1.36005 : 0);
    N.transit[slot] = pair = { roll, motor, travel: 0 };
  }
  const { roll, motor } = pair, { speed, doppler, d, pan, level: gain, train } = vehicle;
  const pace = Math.min(1, speed / (train ? 26 : 15)), air = 1 / (1 + d * 0.025);
  for (const voice of [roll, motor]) glide(voice.p.pan, pan, 0.06);
  glide(roll.s.playbackRate, (0.46 + pace * 0.54) * doppler, 0.09);
  glide(roll.f.frequency, 120 + (bus ? 580 : 1250) * pace * air, 0.12);
  level(roll, gain * (0.09 + pace * 0.15), 0.1);
  glide(motor.s.playbackRate, (bus ? 0.66 + pace * 0.61 : 0.82) * doppler, 0.09);
  glide(motor.f.frequency, bus ? 190 + pace * 100 : (320 + 1100 * pace) * doppler, 0.12);
  level(motor, gain * (bus ? 0.14 : 0.12 * air), 0.1);
  if (!bus && (pair.travel += speed * dt) >= (train ? 18 : 12)) {
    pair.travel %= train ? 18 : 12;
    const rate = (train ? 0.48 : 0.63) * doppler;
    for (const delay of [0, Math.min(0.28, 1.8 / speed)]) {
      playSound(ctx, outside, 'impactMetal_00' + Math.floor(Math.random() * 5),
        { pan, rate, vol: gain * 0.14, lp: 850 + 2000 * air, delay });
    }
  }
}

// Short swirls at the edge of a wave. Each narrow band rises as a pocket of air
// collapses. Use the existing noise buffer and keep the number of sources bounded.
function ripple(strength, pan, duration) {
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan + (Math.random() - 0.5) * 0.55)); p.connect(outside);
  for (let i = 0; i < 4; i++) {
    const t = ctx.currentTime + duration * (0.12 + Math.random() * 0.54);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = N.water.s.buffer; f.type = 'bandpass'; f.Q.value = 6 + Math.random() * 6;
    const hz = 340 + Math.random() ** 2 * 1800;
    f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(1.38 * hz, t + 0.073);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(strength * (0.09 + Math.random() * 0.13), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    s.connect(f); f.connect(g); g.connect(p); s.start(t, Math.random() * 2); s.stop(t + 0.14);
  }
}

function ambTick(dt, ear, vehicles) {
  if (!N) return;
  wakeSound(ctx);
  if ((probeT -= dt) <= 0) {
    probeT = 0.5;
    const e = last = probe(ear[12], ear[14]);
    // Slow gusts drift across the stereo field. The higher rustle comes and goes
    // independently of the continuous air, more exposed by the bank and in parks.
    const t = ctx.currentTime, gust = 0.65 + 0.19 * Math.sin(t * 0.67) + 0.16 * Math.sin(t * 1.43) + Math.random() * 0.13;
    const wind = (0.038 + 0.082 * e.open) * gust, drift = 0.31 * Math.sin(t * 0.47);
    level(N.left, wind * (1 - drift), 0.7); level(N.right, wind * (1 + drift), 0.7);
    glide(N.left.f.frequency, 150 + 235 * gust, 0.85); glide(N.right.f.frequency, 190 + 260 * gust, 0.85);
    level(N.leaves, 0.021 * gust ** 2 * e.open * (1 - 0.68 * e.road), 0.6);
    glide(N.leaves.p.pan, 0.66 * Math.sin(t * 0.35), 0.9);
    level(N.traffic, (0.012 + e.road * 0.072 + e.bld * 0.07) * [1, 0.7, 0.35][timeI], 0.65);
    glide(N.traffic.f.frequency, 115 + e.road * 145, 0.7);
    level(N.wash, e.water * 0.084, 0.65);
    if (!e.day) birdT = 3;
  }
  const e = last;
  if ((panT -= dt) <= 0) {
    const elapsed = Math.min(0.2, 0.08 - panT); panT = 0.08;
    e.bank = 0.72 * bearing(e.wx, e.wz, ear[0], ear[2], 2);
    glide(N.water.p.pan, e.bank, 0.09); glide(N.wash.p.pan, e.bank * 0.54, 0.09);
    glide(N.traffic.p.pan, 0.65 * bearing(e.rx, e.rz, ear[0], ear[2], 7), 0.09);
    const near = transitNear(vehicles, ear[12], ear[13], ear[14], ear[0], ear[2]);
    for (let i = 0; i < 2; i++) transitMix(i, near[i], elapsed);
  }
  if ((lapT -= dt) <= 0) {
    lapT = 0.38 + Math.random() * 1.1;
    const t = ctx.currentTime, lap = N.water.g.gain;
    if (e.water > 0.2 && sheltered < 0.6 && SET.ambVol > 0) ripple(e.water, e.bank || 0, lapT);
    glide(N.water.f.frequency, 530 + Math.random() * 790, 0.16);
    lap.setTargetAtTime(e.water * (0.017 + Math.random() * 0.026), t, 0.1);
    lap.setTargetAtTime(e.water * 0.005, t + lapT * 0.32, 0.22);
  }
  if (e.day && e.open > 0.46 && e.road < 0.72 && sheltered < 0.6 && ctx.currentTime > hushUntil && (birdT -= dt) <= 0) {
    birdT = (3.4 + Math.random() * 8) * (timeI === 1 ? 2 : 1);
    bird(Math.random() * 1.6 - 0.8, 0.35 + Math.random() * 0.65, 0);
    if (Math.random() < 0.3) bird(Math.random() * 1.6 - 0.8, 0.25 + Math.random() * 0.4, 0.6 + Math.random() * 1.4);
  }
}
function quiet() {
  if (!N) return;
  // Fade the whole old scene, including scheduled birds and wheel knocks, then retire
  // its loop sources. Re-entering immediately creates a separate gate.
  glide(N.gate.gain, 0, 0.045);
  for (const voice of [N.left, N.right, N.leaves, N.water, N.wash, N.traffic]) voice.s.stop(ctx.currentTime + 0.3);
  transitMix(0, null, 0); transitMix(1, null, 0);
  probeT = panT = lapT = hushUntil = sheltered = 0; birdT = 2;
  N = last = master = outside = null;
}
const ambStatus = () => ({ on: !!N, sheltered, ...(last || {}) });
export { ambReport, ambRoom, ambStatus, ambTick, probe as ambProbe, quiet as ambQuiet, start as ambStart };
