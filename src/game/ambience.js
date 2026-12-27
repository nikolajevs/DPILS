import { SET, onChange } from './settings.js';
import { speaker, wakeSound } from './speaker.js';
import { ROAD, buildingAt, waterAt } from '../world/data.js';
import { TTILE } from '../core/env.js';
import { tileKey, treeTiles } from '../world/trees.js';
import { canopy, landscape, rainfall } from './sound-scene.mjs';
import { timeI } from '../render/lighting.js';
import { bearing, neighbourhood, transitNear } from './acoustics.mjs';
import { playSound, soundBuf } from './sfx.js';

/* The ear follows the camera, including when spectating. The street, bank, wind, birds
   and public transport share the outdoor filter. The game master already has the game
   volume, the blast low-pass, the limiter and the phone's mute on it. */
let ctx = null, master = null, outside = null, N = null, last = null;
let probeT = 0, panT = 0, birdT = 2, cricketT = 1, lapT = 0, hushUntil = 0, sheltered = 0;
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
  // Use the central period, clear of the MP3 encoder's padding on both ends.
  s.loopStart = period ? (buf.duration - period) / 2 : 0;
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
      transit: [null, null], beds: {}, calls: [], lastTake: {} };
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
  return { ...neighbourhood(x, z, buildingAt, waterAt, ROAD), ...canopy(x, z, treeTiles, tileKey, TTILE), day: timeI < 2 };
}
// Each loop has a circular crossfade baked into it. Add it when it has decoded
// and is audible, and stop it once it has faded away. Keep the synthetic wind
// below it for slow gusts and for machines that cannot load a recording.
const periods = { leaves: 12.4, courtyard: 15.7, river: 9.4, rain: 10.7 };
function surroundings(mix) {
  for (const [name, period] of Object.entries(periods)) {
    const target = SET.ambVol > 0 ? mix[name] : 0;
    let v = N.beds[name];
    if (!v) {
      const buf = soundBuf(name);
      if (!buf || target < 0.001) continue;
      N.beds[name] = v = layer(buf, 'lowpass', name === 'courtyard' ? 5200 : 15000, -3, 0, period);
      v.s.playbackRate.value = 0.95 + Math.random() * 0.09;
    }
    level(v, target, name === 'rain' ? 0.19 : 0.58);
    if (!target && v.g.gain.value < 0.0001) { v.s.stop(); delete N.beds[name]; }
  }
}

// A call stays on its tree or in one patch of grass as the camera turns.
// Change the phrase, pitch, rest and position independently.
function call(name, x, z, gain) {
  const prev = N.lastTake[name];
  let take = Math.floor(Math.random() * (prev == null ? 4 : 3));
  if (take >= prev) take++;
  const b = soundBuf(name + '-' + take);
  if (!b) return;
  N.lastTake[name] = take;
  const s = ctx.createBufferSource(), p = ctx.createStereoPanner(), g = ctx.createGain();
  s.buffer = b; s.playbackRate.value = (name === 'meadow' ? 0.83 : 0.90) + Math.random() * 0.21;
  g.gain.value = 0; s.connect(g); g.connect(p); p.connect(outside);
  N.calls.push({ x, z, s, p, g, gain, end: ctx.currentTime + b.duration / s.playbackRate.value });
  s.start();
}
function pointOutdoors(e, ear) {
  const beds = N.beds;
  if (beds.river) glide(beds.river.p.pan, e.bank, 0.1);
  if (beds.leaves) glide(beds.leaves.p.pan, 0.6 * bearing(e.tx, e.tz, ear[0], ear[2], 6), 0.21);
  if (beds.courtyard) glide(beds.courtyard.p.pan, 0.39 * bearing(e.rx, e.rz, ear[0], ear[2], 8), 0.22);
  for (let i = N.calls.length - 1; i >= 0; i--) {
    const c = N.calls[i];
    if (ctx.currentTime >= c.end) { N.calls.splice(i, 1); continue; }
    const dx = c.x - ear[12], dz = c.z - ear[14];
    glide(c.p.pan, 0.83 * bearing(dx, dz, ear[0], ear[2], 4), 0.045);
    const k = Math.max(0, 1 - Math.hypot(dx, dz) / 48);
    glide(c.g.gain, ctx.currentTime < hushUntil ? 0 : c.gain * k, 0.043);
  }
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

function ambTick(dt, ear, vehicles, storm = null) {
  if (!N) return;
  wakeSound(ctx);
  if ((probeT -= dt) <= 0) {
    probeT = 0.5;
    const e = last = probe(ear[12], ear[14]);
    // Slow gusts drift across the stereo field. The higher rustle comes and goes
    // independently of the continuous air, more exposed by the bank and in parks.
    const t = ctx.currentTime, gust = 0.65 + 0.19 * Math.sin(t * 0.67) + 0.16 * Math.sin(t * 1.43) + Math.random() * 0.13;
    e.mix = landscape(e, timeI, gust, rainfall(ear[12], ear[14], storm));
    surroundings(e.mix);
    const wind = (0.029 + 0.055 * e.open) * gust, drift = 0.31 * Math.sin(t * 0.47);
    level(N.left, wind * (1 - drift), 0.7); level(N.right, wind * (1 + drift), 0.7);
    glide(N.left.f.frequency, 150 + 235 * gust, 0.85); glide(N.right.f.frequency, 190 + 260 * gust, 0.85);
    level(N.leaves, (N.beds.leaves ? 0.003 : 0.021) * gust ** 2 * e.trees * (1 - 0.68 * e.road), 0.6);
    glide(N.leaves.p.pan, 0.66 * Math.sin(t * 0.35), 0.9);
    level(N.traffic, e.mix.courtyard * (N.beds.courtyard ? 0.24 : 0.7), 0.65);
    glide(N.traffic.f.frequency, 115 + e.road * 145, 0.7);
    level(N.wash, e.water * (N.beds.river ? 0.021 : 0.084), 0.65);
    if (!e.day) birdT = 3;
  }
  const e = last;
  if ((panT -= dt) <= 0) {
    const elapsed = Math.min(0.2, 0.08 - panT); panT = 0.08;
    e.bank = 0.72 * bearing(e.wx, e.wz, ear[0], ear[2], 2);
    pointOutdoors(e, ear);
    glide(N.water.p.pan, e.bank, 0.09); glide(N.wash.p.pan, e.bank * 0.54, 0.09);
    glide(N.traffic.p.pan, 0.65 * bearing(e.rx, e.rz, ear[0], ear[2], 7), 0.09);
    const near = transitNear(vehicles, ear[12], ear[13], ear[14], ear[0], ear[2]);
    for (let i = 0; i < 2; i++) transitMix(i, near[i], elapsed);
  }
  if ((lapT -= dt) <= 0) {
    lapT = 0.38 + Math.random() * 1.1;
    const t = ctx.currentTime, lap = N.water.g.gain;
    if (!N.beds.river && e.water > 0.2 && sheltered < 0.6 && SET.ambVol > 0) ripple(e.water, e.bank || 0, lapT);
    glide(N.water.f.frequency, 530 + Math.random() * 790, 0.16);
    const spray = e.water * (N.beds.river ? 0.14 : 1);
    lap.setTargetAtTime(spray * (0.017 + Math.random() * 0.026), t, 0.1);
    lap.setTargetAtTime(spray * 0.005, t + lapT * 0.32, 0.22);
  }
  if (sheltered > 0.65 || SET.ambVol === 0 || ctx.currentTime < hushUntil) return;
  if (e.mix.bird > 0.12 && (birdT -= dt) <= 0) {
    birdT = (4.8 + Math.random() * 10) / Math.max(0.46, e.mix.bird);
    call('songbirds', ...e.perch, 0.129 * e.mix.bird);
  }
  if (e.mix.cricket > 0.1 && (cricketT -= dt) <= 0) {
    cricketT = 1.7 + Math.random() * 4.1;
    const a = Math.random() * Math.PI * 2;
    call('meadow', ear[12] + Math.cos(a) * 9, ear[14] + Math.sin(a) * 9, 0.084 * e.mix.cricket);
  }
}
function quiet() {
  if (!N) return;
  // Fade the whole old scene, including scheduled birds and wheel knocks, then retire
  // its loop sources. Re-entering immediately creates a separate gate.
  glide(N.gate.gain, 0, 0.045);
  for (const voice of [N.left, N.right, N.leaves, N.water, N.wash, N.traffic, ...Object.values(N.beds), ...N.calls]) voice.s.stop(ctx.currentTime + 0.3);
  transitMix(0, null, 0); transitMix(1, null, 0);
  probeT = panT = lapT = hushUntil = sheltered = 0; birdT = 2; cricketT = 1;
  N = last = master = outside = null;
}
const ambStatus = () => ({ on: !!N, sheltered, ...(last || {}) });
export { ambReport, ambRoom, ambStatus, ambTick, probe as ambProbe, quiet as ambQuiet, start as ambStart };
