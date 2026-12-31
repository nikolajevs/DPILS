import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { resize } from '../game/loop.js';
import { TX } from '../transit/transit.js';
import { lampsOn } from '../world/lamps.js';
import { lampMost } from '../world/lamp-light.js';
import { setLampShadows } from './lamp-shadows.js';
import { lmNight } from '../landmarks/index.js';
import { matGold } from '../world/data.js';
import { allMats } from './materials.js';
import { probeQuality, probeTime } from './cityprobe.js';
import { mixCube, pmremLike } from './cubemix.js';
import { cloudsReady } from './clouds.js';
import { domeLeap } from './cloud-dome.js';
import { envScene, envSky, pmrem, sky } from '../world/terrain.js';
import { LIGHTDIR, MAXTEX, POST, U, hemi, renderer, scene, sun } from './renderer.js';
import { lin } from '../core/util.js';
import { DAY_MS, dayPhase } from '../../server/daycycle.mjs';
import { IGPU, MEM, TOUCH } from './device.js';

/* ---------- lighting, sky, quality ---------- */
/* Time of day. Colours are linear; sun/moon direction is "towards the light" (+x east, +z south).
   haze = fog density per metre at ground level, lit = share of windows with the light on, lamps = strength of the
   street lamps (src/world/lamp-light.js; in the evening the sky is still light, so they add less), nt = the night of the
   lit windows, the landmarks and the water (U.night), probe = which city cubes the reflections take (0 day, 1 evening,
   2 night; between — a mix of the two, src/render/cityprobe.js). The film (src/render/film.js): con = its contrast, sat =
   the saturation, leaf = how far the greens are held back from it, shade and light = the tints of the dark and of the
   bright parts of the picture. By day so much is in full light that the contrast is the strongest and the exposure the
   lowest of all: without them the sunlit pavement and the sky went pale and the shade grey. thresh is compared with the
   exposed light, it goes with exp. mist: how much of it lies over the water (src/render/mist.js); wet: how wet the streets are after the rain of the night; pools: how much of it stands in their hollows (src/render/wet.js). The tools can also select a
   fixed time. */
const TIMES = [
  { name: 'день', mist: 0, wet: 0, pools: 0.45, dir: [-0.55, 0.62, 0.56], top: '#1f5fbf', hor: '#b9d0e6', glow: [0.9, 0.78, 0.55], gnd: '#737868', sun: '#fff0da', sunI: 3.0, disc: 60, hemi: 0.3, exp: 0.78, con: 1.8, sat: 1.5, leaf: 0.15, shade: [0.985, 1, 1.02], light: [1, 1, 0.99],
    lit: 0, cover: 0.42, cloudLit: [1.35, 1.3, 1.22], cloudDark: [0.36, 0.43, 0.56], stars: 0, haze: 1 / 9000, thresh: 2.5, bloom: 0.5, rays: 0.23, lamps: 0, nt: 0, probe: 0 },
  { name: 'вечер', mist: 0, wet: 0, pools: 0.3, dir: [-0.9, 0.17, -0.4], top: '#2f5596', hor: '#e2b189', glow: [1.7, 0.72, 0.26], gnd: '#6a6052', sun: '#ffaf68', sunI: 2.5, disc: 50, hemi: 0.18, exp: 1.06, con: 1.7, sat: 1.38, leaf: 0.1, shade: [0.87, 0.99, 1.16], light: [1.05, 1, 0.9],
    lit: 0.3, cover: 0.5, cloudLit: [1.5, 0.9, 0.55], cloudDark: [0.3, 0.3, 0.42], stars: 0, haze: 1 / 5500, thresh: 2.3, bloom: 0.62, rays: 0.6, lamps: 0.55, nt: 0.8, probe: 1 },
  { name: 'ночь', mist: 0.35, wet: 1, pools: 1, dir: [0.45, 0.7, -0.4], top: '#03060d', hor: '#111927', glow: [0.1, 0.12, 0.18], gnd: '#0b0f17', sun: '#8ea6f2', sunI: 0.34, disc: 3, hemi: 0.05, exp: 1.48, con: 1.62, sat: 1.28, leaf: 0.08, shade: [0.86, 1, 1.16], light: [1.05, 1, 0.9],
    lit: 0.5, cover: 0.38, cloudLit: [0.1, 0.115, 0.15], cloudDark: [0.02, 0.025, 0.035], stars: 1, haze: 1 / 5000, thresh: 1.3, bloom: 0.9, rays: 0.1, lamps: 1, nt: 1, probe: 2 }
];

/* ---------- the day of the game ----------
   The server clock runs for two hours from midnight to midnight (server/daycycle.mjs).
   The sun walks the path it has over Daugavpils (55.9° N) in early May or mid-August: up in the north-east at five, 44°
   over the south at noon, down in the north-west at seven; at night a full moon goes the opposite way, 42° high at
   midnight. The look of the sky and the light is keyed by the height of the sun: the three fixed times and four more
   between them — the morning, the dawn and the sunset with the sun on the horizon, the blue dusk after the sun is gone —
   and every parameter goes smoothly from one key to the next. The morning keys differ from the evening ones (a cooler,
   pinker dawn, the lamps going out). The direct light is the sun while it is up; below the horizon it fades out, and
   in the blue dusk, where it is nothing, the light passes to the moon. */
const SET = { name: 'закат', mist: 0.1, wet: 0, pools: 0.3, top: '#243a70', hor: '#e8946a', glow: [2.2, 0.7, 0.22], gnd: '#544538', sun: '#ff7a38', sunI: 1.8, disc: 40, hemi: 0.1, exp: 1.21, con: 1.7, sat: 1.35, leaf: 0.08, shade: [0.8, 0.99, 1.25], light: [1.05, 1, 0.9],
  lit: 0.4, cover: 0.5, cloudLit: [1.6, 0.62, 0.35], cloudDark: [0.26, 0.2, 0.3], stars: 0, haze: 1 / 5000, thresh: 2.1, bloom: 0.72, rays: 0.75, lamps: 0.8, nt: 0.9, probe: 1.3 };
const BLUE = { name: 'сумерки', mist: 0.45, wet: 0.9, pools: 1, top: '#0a1530', hor: '#2e3b58', glow: [0, 0, 0], gnd: '#171a22', sun: '#8ea6f2', sunI: 0, disc: 0, hemi: 0.07, exp: 1.43, con: 1.66, sat: 1.3, leaf: 0.08, shade: [0.76, 0.99, 1.31], light: [1.04, 1, 0.93],
  lit: 0.48, cover: 0.42, cloudLit: [0.14, 0.12, 0.16], cloudDark: [0.045, 0.05, 0.075], stars: 0.2, haze: 1 / 5000, thresh: 1.6, bloom: 0.85, rays: 0, lamps: 1, nt: 1, probe: 1.75 };
const DAWN = { name: 'рассвет', mist: 1, wet: 0.8, pools: 1, top: '#2c4a86', hor: '#e6a296', glow: [1.8, 0.8, 0.5], gnd: '#4f4a48', sun: '#ff9a70', sunI: 1.8, disc: 40, hemi: 0.1, exp: 1.18, con: 1.66, sat: 1.35, leaf: 0.08, shade: [0.84, 0.99, 1.2], light: [1.04, 1, 0.91],
  lit: 0.3, cover: 0.45, cloudLit: [1.55, 0.85, 0.75], cloudDark: [0.27, 0.25, 0.36], stars: 0, haze: 1 / 4200, thresh: 2.2, bloom: 0.72, rays: 0.65, lamps: 0.8, nt: 0.85, probe: 1.3 };
const MORN = { name: 'утро', mist: 0.7, wet: 0.35, pools: 0.75, top: '#2a59a8', hor: '#d6c4b4', glow: [1.3, 0.92, 0.6], gnd: '#6b695e', sun: '#ffcf9c', sunI: 2.5, disc: 55, hemi: 0.2, exp: 0.95, con: 1.58, sat: 1.32, leaf: 0.07, shade: [0.97, 0.995, 1.04], light: [1.015, 1, 0.97],
  lit: 0.05, cover: 0.42, cloudLit: [1.45, 1.15, 0.95], cloudDark: [0.33, 0.36, 0.48], stars: 0, haze: 1 / 6000, thresh: 2.5, bloom: 0.55, rays: 0.4, lamps: 0, nt: 0.25, probe: 0.5 };
const DEG = Math.PI / 180, LAT = 55.87 * DEG, DECL = 10 * DEG, MOON_DECL = 8 * DEG, BLUE_E = -7;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// towards a body of declination d at the hour angle H (0 at its highest, growing westwards): +x east, +y up, +z south
function skyDir(H, d, v) {
  const north = Math.sin(d) * Math.cos(LAT) - Math.cos(d) * Math.cos(H) * Math.sin(LAT);
  return v.set(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.sin(LAT) + Math.cos(d) * Math.cos(H) * Math.cos(LAT), -north);
}
// the hour angle (after noon) at which the sun stands e degrees over the horizon
const hourAt = e => Math.acos(clamp((Math.sin(e * DEG) - Math.sin(LAT) * Math.sin(DECL)) / (Math.cos(LAT) * Math.cos(DECL)), -1, 1));
// the keys by the height of the sun, in degrees: after noon to the evening, before noon from the morning
const DUSK = [[24, TIMES[0]], [9, TIMES[1]], [0, SET], [BLUE_E, BLUE], [-14, TIMES[2]]];
const DAWNS = [[24, TIMES[0]], [9, MORN], [0, DAWN], [BLUE_E, BLUE], [-14, TIMES[2]]];
const KEYS = [...TIMES, SET, BLUE, DAWN, MORN];
{ // the direction each key's own sky is drawn with (its glow round the sun): the sun at that height, morning or evening
  const v = new THREE.Vector3(), at = (H, K) => { skyDir(H, DECL, v); K.dir = [v.x, v.y, v.z]; };
  at(hourAt(0), SET); at(hourAt(BLUE_E), BLUE); at(-hourAt(0), DAWN); at(-hourAt(9), MORN);
}
for (const K of KEYS) K.c = { top: lin(K.top), hor: lin(K.hor), gnd: lin(K.gnd), sun: lin(K.sun) };
// the light of this moment: a key, or a mix of two (post.js takes the exposure, the bloom and the rays from it)
const TOD = { c: { top: new THREE.Color(), hor: new THREE.Color(), gnd: new THREE.Color(), sun: new THREE.Color() }, glow: [0, 0, 0], cloudLit: [0, 0, 0], cloudDark: [0, 0, 0], shade: [1, 1, 1], light: [1, 1, 1] };
const SC = ['sunI', 'disc', 'hemi', 'exp', 'con', 'sat', 'leaf', 'lit', 'cover', 'stars', 'thresh', 'bloom', 'rays', 'lamps', 'nt', 'probe', 'mist', 'wet', 'pools'], SC3 = ['glow', 'cloudLit', 'cloudDark', 'shade', 'light'];
function mixKeys(A, B, t) {   // every frame of a running day: no allocations
  for (const k in TOD.c) TOD.c[k].copy(A.c[k]).lerp(B.c[k], t);
  for (const k of SC3) for (let j = 0; j < 3; j++) TOD[k][j] = A[k][j] + (B[k][j] - A[k][j]) * t;
  for (const k of SC) TOD[k] = A[k] + (B[k] - A[k]) * t;
  TOD.haze = Math.exp(Math.log(A.haze) + (Math.log(B.haze) - Math.log(A.haze)) * t);   // the haze thins and thickens by factors
}
function skyLook(s, T, env) {
  cloudsReady();
  const u = s.material.uniforms;
  u.uSkyTop.value.copy(T.c.top); u.uSkyHor.value.copy(T.c.hor); u.uSkyGnd.value.copy(T.c.gnd); u.uSkyGlow.value.fromArray(T.glow);
  u.uSunDisc.value.copy(T.c.sun).multiplyScalar(env ? 0 : T.disc); u.uCloudLit.value.fromArray(T.cloudLit); u.uCloudDark.value.fromArray(T.cloudDark);
  u.uStars.value = env ? 0 : T.stars; u.uCover.value = T.cover; u.uSkyline.value = env ? 1 : 0;
}
/* The surroundings that light the shade (the environment of a key) are not the sky that is seen. Its lower half is the
   ground of the city as the light falls on it: some 0.62 of it in the sun, the rest under the sky alone, the lamps at
   night — the sunlit pavement throws a warm light up a wall in the shade, five times that of a grey "ground" colour, and
   without it every such wall was a black cut-out. And its blue is a third paler: half of the light of a clear sky comes
   to a wall by way of other walls and the haze. */
const ALBEDO = [0.2, 0.185, 0.155], BOUNCE = 0.62, PALE = 0.6;
function surroundings(s, K) {
  const u = s.material.uniforms, y = Math.max(0, K.dir[1] / Math.hypot(...K.dir)), sunC = K.c.sun.toArray(), top = K.c.top.toArray(), hor = K.c.hor.toArray();
  const g = ALBEDO.map((a, i) => a * (BOUNCE * K.sunI * y * sunC[i] + 0.55 * top[i] + 0.15 * hor[i] + 0.3 * (0.5 * K.cloudLit[i] + 0.5 * K.cloudDark[i])) + K.lamps * [0.016, 0.011, 0.006][i]);
  u.uSkyGnd.value.fromArray(g);
  for (const c of [u.uSkyTop.value, u.uSkyHor.value]) { const y0 = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; c.r += (y0 - c.r) * PALE; c.g += (y0 - c.g) * PALE; c.b += (y0 - c.b) * PALE; }
}
const SKY_FILL = new THREE.Color(1, 0.98, 0.94), GROUND_FILL = new THREE.Color(0.3, 0.26, 0.22);
// TOD onto the scene: the sky (the water takes the same uniforms), the haze, the sun or the moon, the windows, the lamps
let shownN = -1, shownL = -1;
function apply(force) {
  const T = TOD;
  skyLook(sky, T, false);
  scene.fog.color.copy(T.c.hor); scene.fog.near = T.haze; U.fogGlow.value.fromArray(T.glow);
  sun.color.copy(T.c.sun); sun.intensity = T.sunI * Math.PI; U.sunCol.value.copy(T.c.sun).multiplyScalar(T.sunI);   // ×π: the old scale of light
  sun.position.copy(LIGHTDIR).multiplyScalar(1000);
  // Cool skylight on upward faces, a little warm pavement bounce in the shade. Keep the moon's neutral fill.
  const day = sstep(0.35, 2.0, T.sunI);
  hemi.color.setHex(0xffffff).lerp(SKY_FILL, day);
  hemi.groundColor.setHex(0x444444).lerp(GROUND_FILL, day);
  hemi.intensity = T.hemi * Math.PI;
  renderer.toneMappingExposure = POST ? T.exp : Math.max(T.exp, 1);   // no last pass: one contrast for all hours (renderer.js), and a day darkened for a strong one would only be dark
  U.lit.value = T.lit;
  if (force || Math.abs(T.nt - shownN) > 0.004) { shownN = T.nt; U.night.value = T.nt; lmNight(T.nt); }
  if (force || Math.abs(T.lamps - shownL) > 0.004 || (T.lamps > 0) !== (shownL > 0)) { shownL = T.lamps; lampsOn(T.lamps); for (const g of TX.glow) g.visible = T.lamps > 0; }
}
// a key whole, with its own direction of the light
function show(K) { LIGHTDIR.set(K.dir[0], K.dir[1], K.dir[2]).normalize(); mixKeys(K, K, 0); apply(true); }
/* The environment (the light of the sky on every material) of a key: filtered once (the GGX filter of three.js is
   costly on weak GPUs) and kept. Between two keys the day mixes their two environments into one more cube (cubemix.js),
   anew at every 0.2 % of the way: the dusk keys differ several times in brightness, and the 0.8 % steps there were
   jumps of the light in the shade by some per cent. */
const TMPV = new THREE.Vector3();
function envOf(K) {
  if (K.env) return K.env;
  TMPV.copy(LIGHTDIR); LIGHTDIR.set(K.dir[0], K.dir[1], K.dir[2]).normalize();   // U.sunDir is LIGHTDIR: the glow of the key's sky
  skyLook(envSky, K, true); surroundings(envSky, K);
  K.env = pmrem.fromScene(envScene, 0, 0.1, 100);
  LIGHTDIR.copy(TMPV);
  return K.env;
}
function useEnv(rt) { if (STATE.envRT !== rt) { STATE.envRT = rt; scene.environment = rt.texture; } }
let envMix = null; const envAt = { a: null, b: null, k: -1 };
function mixEnv(A, B, k) {
  const a = envOf(A), b = envOf(B);
  if (!envMix) envMix = pmremLike(a);
  if (a !== envAt.a || b !== envAt.b || Math.abs(k - envAt.k) > 0.002) { envAt.a = a; envAt.b = b; envAt.k = k; mixCube(envMix, a.texture, b.texture, k, a.texture.mipmaps.length); }
  useEnv(envMix);
}

let timeI = 0, fixed = 0, cyc = null;   // timeI: the nearest of the three times (the shadow key, the birds); cyc: the running day, or null — a fixed time
function setTime(i) {
  cyc = null; fixed = timeI = i; const T = TIMES[i];
  show(T); useEnv(envOf(T)); domeLeap();
  STATE.night = i === 2;
  probeTime(T.probe, false, lightForShot);   // the city cubes of this time of day, shot once the city stands (src/render/cityprobe.js)
  STATE.shadowDirty = true; STATE.mapTimer = 0;
}
/* The day from the share f of it gone (0 midnight, 0.5 noon), `len` ms long; len = Infinity stops the clock there
   (the tools: a view at a chosen hour). The environments of all the keys are filtered now, not in the middle of a fight. */
function setCycle(f = dayPhase(Date.now()), len = DAY_MS) {
  if (!cyc || Math.abs(((f - dayShare() + 1.5) % 1) - 0.5) > 0.01) domeLeap();   // another hour, not the clock set right by a second
  cyc = { f0: f, t0: performance.now(), len, f, e: 0 };
  for (const K of KEYS) envOf(K);
  dayTick(true);
}
const dayShare = () => (((cyc.f0 + (performance.now() - cyc.t0) / cyc.len) % 1) + 1) % 1;
const SV = new THREE.Vector3(), MV = new THREE.Vector3();
/* Every frame from the loop: the sun (or the moon), the sky and the light are where the clock says, so the disc, the
   glow, the rays of the post pass and the shading move a little each frame, not in steps (ten updates a second were
   visible as a jerky sun). What costs is kept behind thresholds of its own: the environment (mixEnv), the city cubes
   (cityprobe.js), the lamps and the night of the landmarks (apply); the sun shadow is redrawn by updateSun
   (src/render/post.js) as soon as the light has turned by a share of a texel of its near cascade. */
function dayTick(force) {
  if (!cyc) return;
  const f = dayShare(), H = (f - 0.5) * 2 * Math.PI;
  skyDir(H, DECL, SV); const e = Math.asin(clamp(SV.y, -1, 1)) / DEG;
  const keys = H > 0 ? DUSK : DAWNS;
  let A = keys[0][1], B = A, k = 0;
  if (e < keys[0][0]) {
    A = B = keys[keys.length - 1][1];
    for (let j = 0; j + 1 < keys.length; j++) if (e > keys[j + 1][0]) { A = keys[j][1]; B = keys[j + 1][1]; k = (keys[j][0] - e) / (keys[j][0] - keys[j + 1][0]); break; }
  }
  mixKeys(A, B, k);
  if (e > BLUE_E) { LIGHTDIR.copy(SV); TOD.sunI *= sstep(-1, 3, e); }   // the sun: its light fades as it touches the horizon
  else LIGHTDIR.copy(skyDir(H + Math.PI, MOON_DECL, MV));   // the moon, opposite the sun
  TOD.lamps = clamp((4 - e) / 10, 0, 1);   // the street lamps: on as the sun sets, full in the dusk; out in the morning the same way
  apply(force);
  mixEnv(A, B, k);
  const night = e < BLUE_E; if (night !== STATE.night) { STATE.night = night; STATE.mapTimer = 0; }
  timeI = TOD.probe < 0.5 ? 0 : TOD.probe < 1.5 ? 1 : 2;
  probeTime(TOD.probe, true, lightForShot);   // the day needs the cubes of all three times: shot one after another, then mixed
  if (force) STATE.shadowDirty = true;
  cyc.f = f; cyc.e = e;
}
function relight() { if (cyc) dayTick(true); else setTime(fixed); }
// the city cubes of time i are shot in the light of that time (cityprobe.js): a running day lends it to them for the moment of the shot
function lightForShot(i, shoot) {
  if (!cyc && i === fixed) { shoot(); return; }
  const keep = new THREE.Vector3().copy(LIGHTDIR);
  show(TIMES[i]); useEnv(envOf(TIMES[i]));
  try { shoot(); } finally {
    LIGHTDIR.copy(keep);
    if (cyc) dayTick(true); else { show(TIMES[fixed]); useEnv(envOf(TIMES[fixed])); }
  }
}
// for the tools and window.__city: what the sky shows now
function dayInfo() {
  if (!cyc) return { mode: 'fixed', time: fixed, name: TIMES[fixed].name };
  const h = cyc.f * 24;
  return { mode: 'cycle', f: +cyc.f.toFixed(5), clock: String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor(h % 1 * 60)).padStart(2, '0'), sun: +cyc.e.toFixed(2), lenMin: cyc.len / 60000, light: LIGHTDIR.toArray().map(v => +v.toFixed(3)), night: STATE.night };
}

// shadow: the map size of EACH sun cascade (the two cascades share one atlas twice as wide, hence the MAXTEX/2 cap);
// lampSh: how many of the nearest lamps throw shadows from a depth map of their own (src/render/lamp-shadows.js);
// mirror: the glass of the wall in view as a mirror, an index of MIRROR (src/render/mirror.js); probes: the city in the
// reflections of the water and the glass (src/render/cityprobe.js)
const QUALITY = [
  { name: 'высокая', shadow: Math.min(4096, MAXTEX >> 1), pr: 2, tree: 300, grass: 34, det: 700, far: 4200, msaa: 4, edge: 1, ao: 1, bloom: 1, ssr: 1, lamps: 16, lampSh: 12, mirror: 2, probes: 1 },
  { name: 'средняя', shadow: Math.min(2048, MAXTEX >> 1), pr: 1.25, tree: 170, grass: 26, det: 520, far: 3000, msaa: 4, edge: 1, ao: 1, bloom: 1, ssr: 1, lamps: 12, lampSh: 6, mirror: 1, probes: 1 },
  { name: 'низкая', shadow: 0, pr: 1, tree: 100, grass: 15, det: 360, far: 2400, msaa: 0, edge: 0, ao: 0, bloom: 0, ssr: 0, lamps: 8, lampSh: 0, mirror: 0, probes: 0 },
  { name: 'минимум', shadow: 0, pr: 0.7, tree: 50, grass: 0, det: 200, far: 1500, msaa: 0, edge: 0, ao: 0, bloom: 0, ssr: 0, lamps: 4, lampSh: 0, mirror: 0, probes: 0 }   // for weak machines: a smaller picture, near houses only
];
// the mirror of the glass: the scene drawn at this share of the screen's size, out to far metres; none on the low levels
const MIRROR = [null, { scale: 0.4, far: 120 }, { scale: 0.5, far: 180 }];
/* ---------- the graphics: the level and the player's own choices ----------
   The level is chosen before the city is built, as the city is built and its shaders are compiled with or without the
   sun's shadows: the fight then draws with programs that are ready. There is no automatic tuning (src/game/perf.js says
   why — the automatic drop at the start of a fight recompiled the whole city). By default («авто») the level is the
   device's (src/render/device.js), chosen once:
   – a computer with a video card of its own (a mouse or a touchpad: the primary pointer is fine) draws at «высокая»;
   – a computer on Intel's graphics built into the processor (IGPU: Iris Xe, UHD) draws at «низкая», at 0.75 of a
     physical pixel along each side (prAuto), with the lighter geometry of a touch screen (LITE). On a laptop with Iris
     Xe and 8 GB at 1920 × 1200 «высокая» drew 12–18 frames a second and the browser closed short of memory, «низкая»
     20–25, and at 0.75 of the pixels 30–32: its frame is bound by the pixels and by the vertices at once
     (docs/graphics.md, «Встроенная графика Intel»);
   – a phone or a tablet (the primary pointer is coarse) starts at «низкая»: the browser of a phone closes the tab long
     before the ~4 GB the city takes at «высокая» on a computer (two 4096 shadow cascades, four-sample float targets at
     twice the screen's pixels, the SSR, AO, bloom and mirror passes, a dozen lamp shadow maps), and its GPU could not
     draw them at a playable rate anyway. «низкая» has none of these and draws at one pixel per CSS pixel. A phone that
     tells it has 2 GB of memory or less (navigator.deviceMemory: Chrome on Android, rounded down to a power of two)
     takes «минимум».
   The resolution of the device belongs to «авто», as its cap of the frame rate (FPS_AUTO): the «Графика» tab shows it
   as the level's value, not as the player's own, and a level picked by the player draws as that level says.
   The «Графика» tab of the settings (src/game/gfx-panel.js) picks another level or changes single things over it (own:
   the knobs that differ from the level), kept in the browser (dpils.gfx), plus a cap of the frame rate. All of it
   applies at once, but the sun's shadows switched on or off: that recompiles the shader of every material of the city
   (≈100 programs, seconds to tens of seconds on Direct3D), so the switch waits for the next load of the page (WISH has
   it, GFX not yet; gfxState().reload). A shadow map of another size, with the shadows on, is taken at once.
   GFX is what is drawn now: the frame loop (src/game/loop.js), the post passes and the detail (src/render/post.js)
   read it every frame. window.__city.setQuality(i) still switches a level for the tools (shadows included). */
const startLevel = () => (TOUCH ? (MEM > 0 && MEM <= 2 ? 3 : 2) : IGPU ? 2 : 0);   // the kind of the device: src/render/device.js
const PREF_GFX = 'dpils.gfx';
const KNOBS = {   // what a player may change and to what: [min, max] of a number, or the list of the values allowed
  shadow: [0, 1024, 2048, 4096].filter(v => v <= MAXTEX >> 1), pr: [0.5, 2], far: [1000, 5000], det: [150, 900], tree: [30, 400], grass: [0, 36],
  msaa: [0, 2, 4], edge: [0, 1], ao: [0, 1], bloom: [0, 1], ssr: [0, 1], lamps: [2, 16], lampSh: [0, 12], mirror: [0, 1, 2], probes: [0, 1]
};
if (TOUCH && POST) KNOBS.upscale = [0, 1];   // opt in until the cost has been measured on phones
const LISTS = new Set(['shadow', 'msaa', 'edge', 'upscale', 'ao', 'bloom', 'ssr', 'mirror', 'probes']);
const FPS = [0, 30, 60];   // the cap of the frame rate: none, 30, 60 a second
/* The cap of the device till the player picks one: a phone or a tablet 60 a second. Their screens run at 90–120 Hz,
   and the city drawn at that rate only heats the phone and drains it (the mobile shooters hold 60 too); the frames
   come more evenly at a rate the phone can keep. A computer draws as often as its screen. */
const FPS_AUTO = TOUCH ? 60 : 0;
/* The resolution of the device at «авто»: the built-in Intel graphics draw at most 0.75 of a physical pixel along each
   side, 0.75 × devicePixelRatio (down to the step of the slider of the «Графика» tab): 0.75 on a screen of one pixel per
   CSS pixel; on a HiDPI laptop «низкая» (one pixel per CSS pixel) is under it already. 0: the level's own. Read when the
   level is composed, as the pixel ratio itself is (applyGfx). */
const prAuto = () => (IGPU ? Math.max(KNOBS.pr[0], Math.floor(0.75 * (window.devicePixelRatio || 1) * 20) / 20) : 0);
// the level i as it is drawn here: at «авто» (dev) with the resolution of the device
function levelOf(i, dev) {
  const q = { ...QUALITY[i] }, pr = dev ? prAuto() : 0;
  if (pr) q.pr = Math.min(q.pr, pr);
  if (KNOBS.upscale) q.upscale = 0;
  return q;
}
function knob(k, v) {   // a stored value as one the knob takes, or undefined
  const r = KNOBS[k]; if (!r || typeof v !== 'number' || !isFinite(v)) return undefined;
  return LISTS.has(k) ? (r.includes(v) ? v : undefined) : Math.max(r[0], Math.min(r[1], v));
}
const pref = { level: 'auto', own: {}, fps: FPS_AUTO };
try {
  const s = JSON.parse(localStorage.getItem(PREF_GFX) || 'null');
  if (s && typeof s === 'object') {
    if ([0, 1, 2, 3].includes(s.level)) pref.level = s.level;
    if (s.own && typeof s.own === 'object') for (const k in KNOBS) { const v = knob(k, s.own[k]); if (v !== undefined) pref.own[k] = v; }
    if (FPS.includes(s.fps)) pref.fps = s.fps;
  }
} catch (e) {}
const WISH = {}, GFX = {};   // WISH: what the player chose; GFX: what is drawn now (the shadows as the shaders were built)
let qi = pref.level === 'auto' ? startLevel() : pref.level, dev = pref.level === 'auto';   // dev: the level is the device's («авто»)
function compose(own) {
  Object.assign(WISH, levelOf(qi, dev), own); WISH.fps = pref.fps;
  Object.assign(GFX, WISH);
  const n = Object.keys(own).length;
  STATE.gfx = QUALITY[qi].name + (n ? ' (изменена)' : '');   // the name, for the tools and the settings
}
compose(pref.own);
/* What GFX says onto the renderer. full: the sun's shadows may be switched on or off, every material recompiled (before
   the build, and for the tools); otherwise they stay as they are and the map only takes another size. */
function applyGfx(full) {
  const on = renderer.shadowMap.enabled && sun.castShadow, want = GFX.shadow > 0;
  if (!full && want !== on) GFX.shadow = on ? sun.shadow.mapSize.x : 0;   // till the next load of the page
  const g = GFX, sh = g.shadow > 0;
  lampMost(g.lamps);   // the most street lamps one point takes, nearest first (src/world/lamp-light.js)
  setLampShadows(sh ? g.lampSh : 0);   // how many of the nearest lamps have a shadow map (src/render/lamp-shadows.js); they need the sun's
  if (sh) { if (sun.shadow.map && sun.shadow.mapSize.x !== g.shadow) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(g.shadow, g.shadow); }
  if (renderer.shadowMap.enabled !== sh || sun.castShadow !== sh) { renderer.shadowMap.enabled = sh; sun.castShadow = sh; for (const m of allMats) m.needsUpdate = true; matGold && (matGold.needsUpdate = true); }
  resize(); STATE.lodTimer = 0; STATE.shadowDirty = true;
  probeQuality(!!g.probes);   // the city cubes: shot when first wanted, a frame between them
}
// a level for the tools: the player's own choices left aside (not stored), the shadows switched at once
function setQuality(i) { qi = i; dev = false; compose({}); applyGfx(true); }
// the choice of the settings: a level ('auto' or 0–3), the own knobs over it, the cap of the frame rate; stored
function setGfx(level, own, fps) {
  pref.level = [0, 1, 2, 3].includes(level) ? level : 'auto'; pref.fps = FPS.includes(fps) ? fps : 0;
  qi = pref.level === 'auto' ? startLevel() : pref.level; dev = pref.level === 'auto';
  pref.own = {};
  const lv = levelOf(qi, dev);
  for (const k in own) { const v = knob(k, own[k]); if (v !== undefined && v !== lv[k]) pref.own[k] = v; }   // a knob back at the level's value is not own any more
  try { localStorage.setItem(PREF_GFX, JSON.stringify(pref)); } catch (e) {}
  compose(pref.own); applyGfx(false);
}
// for the settings: the choice, the level of the device and its resolution (0: the level's), what waits for a reload
const gfxState = () => ({ level: pref.level, own: { ...pref.own }, fps: pref.fps, fpsAuto: FPS_AUTO, qi, auto: startLevel(), prAuto: prAuto(), wish: { ...WISH }, reload: (WISH.shadow > 0) !== (GFX.shadow > 0) });

export { GFX, KNOBS, MIRROR, QUALITY, TIMES, TOD, applyGfx, dayInfo, dayTick, gfxState, qi, relight, setCycle, setGfx, setQuality, setTime, timeI };
