import * as THREE from 'three';
import { buildingAt, onRoad } from '../world/data.js';
import { sky, walkLift } from '../world/terrain.js';
import { lampsAt } from '../world/lamp-light.js';
import { grassCut } from '../world/grass.js';
import { archTraceGround } from '../world/rigas-arch-profile.mjs';
import { STATE } from '../core/state.js';
import { U, camera, hemi, scene } from '../render/renderer.js';
import { smokeFill } from '../render/smoke-fog.mjs';
import { worldSpace } from '../render/world-space.js';
import { reduceMotion } from '../core/env.js';
import { fbm } from './muzzle.js';
import { prop, onProps } from './props.js';
import { markPool } from './marks.js';
import { glassThrough } from './glass.js';
import { makePhysics } from '../../server/physics.mjs';
import { shopRampAt } from '../buildings/wh-floor.js';
import { lazyFences } from '../world/fence-index.js';
import { GL, NADE_STEP, NAPALM as NPM, SMOKE as SMK, fireHeat, fireUnder, smokeCore, smokeDepth } from '../../server/combat.mjs';
import { nadeWater, nadeWaterMp } from './nade-water.js';
import { groundH } from '../fortress/ground-height.js';
import { BALL, HAZE, FLAME, FLAME_N, drop as dropFlame, fireClear, fireSamples, fireTick, layGlow, put, turn } from './fire.js';
import { ADD } from '../render/add-blend.js';

/* ---------- grenades ----------
   The server flies every grenade and says where and when it goes off (server/game.mjs, damage and all). Each page
   also flies its own copy of it, with the same rules (keep NADE and the step in step with server/combat.mjs and
   server/physics.mjs), so that it moves smoothly; at the blast the copy is put where the server's grenade was.
   The copy steps by the server's own step (NADE_STEP), by the clock, and is drawn between its last two steps: the
   flight, the bounces and the roll do not depend on the frame rate, so the copy, the aim arc and the server agree. */
const NADE = { g: 18 };
// the three grenades (keep server/combat.mjs NADE/SMOKE/NAPALM in step): the frag blasts, the smoke lays a screen,
// the napalm a burning patch — the fuse and the reach of each, for the aim arc and its disc
const KIND = { nade: { fuse: 2.5, r: 8 }, smoke: { fuse: 2, r: 6 }, napalm: { fuse: 2, r: 4 }, gl: { fuse: GL.maxMs / 1000, r: GL.radius } };   // gl: the round of the RG-6 (its fuse: the self-destruct)
// the charged throw (keep server/combat.mjs NADE in step): the left mouse button held down gathers the speed from min
// to max over chargeMs; loft lifts the velocity a little above the aim, exactly as the server does
const NADE_THROW = { min: 6, max: 24, loft: 0.17, chargeMs: 1100 };
const list = new Map();
const GEO = new THREE.SphereGeometry(0.1, 10, 8), MAT = worldSpace(new THREE.MeshLambertMaterial({ color: 0x3d5a2a }));
const MATS = { smoke: worldSpace(new THREE.MeshLambertMaterial({ color: 0x6a7a5a })), napalm: worldSpace(new THREE.MeshLambertMaterial({ color: 0x8a2a22 })) };   // the stand-ins until the models come
// the flight is the server's own step (server/physics.mjs), so the copy, the aim arc and the server never drift apart;
// it also reports each touch (n.bounce) for the clink, and rolls a settled grenade downhill on a slope
// Match the server's terrain in a game and the visible surface in a preview.
const gnd = (x, z) => STATE.mp ? groundH(x, z) : walkLift(x, z, null);
const gnd3 = (x, z, y = null) => archTraceGround(x, z, y, STATE.mp ? groundH(x, z, y) : walkLift(x, z, y == null ? null : y - 1.7));
const wat = (x, z) => STATE.mp ? nadeWaterMp(x, z) : nadeWater(x, z);
// the fences too (src/world/fence-index.js: the index the server's grenades bounce off); nadeStart: where a throw leaves
// the hand, short of a fence it is thrown from against (the server's throw starts there too)
const PHYS = makePhysics(buildingAt, gnd3, wat, lazyFences, null, shopRampAt), nadeStart = PHYS.nadeStart;
const stepNade = (n, dt) => PHYS.stepNade(n, dt, n.g || NADE.g, bodiesFn && !n.wet ? bodiesFn(n) : undefined);   // n.g, n.drag, n.impact: the launcher's round (GL) carries its own
let bounceCb = null;
const onNadeBounce = cb => { bounceCb = cb; };   // mp.js plays the clink of a touch it can hear
let bodiesFn = null;
const setNadeBodies = fn => { bodiesFn = fn; };   // mp.js gives the living bodies the grenade bounces off (the thrower is left out, as on the server)
// the server's bounce off a body ('nbounce'): put the copy back onto the server's flight (and its spin), the trail starts afresh
function syncNade(id, p, v, s) { const n = list.get(id); if (!n) return; n.p = p.slice(); n.prev = n.p; n.v = v.slice(); if (Array.isArray(s)) n.s = s.slice(); n.hist.length = 0; }
const liveNades = () => [...list.values()].map(n => ({ p: n.p, age: n.age, by: n.by, kind: n.kind, wet: !!n.wet }));   // for the danger indicator (wet: under water, harmless)
/* модель гранаты посажена дном в ноль (так она стоит на карте); в полёте центруем её вокруг точки сервера. На карте она
   вдвое крупнее настоящей, чтобы её было видно; в полёте — почти настоящего размера, как в руке (viewmodel.js) */
const FLY_S = 0.55, FLY_LOW = 0.06;   // the scale in flight; how far the drawn middle sits under the server's point (it keeps 12 cm over the ground)
const ROLL_R = 0.05, TP = [0, 0, 0];   // the drawn radius it rolls on (its spin turns it by the speed over this); the drawn point of the streak
function flyNade(kind = 'nade') {
  const m = prop(kind); if (!m) return null;
  const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());   // the model stands bottom at 0: centre it on the server's point
  for (const ch of m.children) ch.position.y -= c.y;
  m.scale.setScalar(FLY_S);
  return m;
}
// the shaders of the aim and of the streaks: no lights, no fog, colours brighter than white where the bloom of the page should take them
const aimMat = (vert, frag, uniforms, o = {}) => {
  const m = new THREE.ShaderMaterial(Object.assign({ uniforms, vertexShader: vert, fragmentShader: frag + '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', transparent: true, depthWrite: false }, o));
  return worldSpace(m);
};
/* ---------- the grenade in flight ----------
   It tumbles end over end along its throw (and rolls along the ground once it runs out of bounce), draws a faint
   streak of disturbed air behind it while it flies fast, and at the throw its spoon springs off and clatters down
   beside the thrower, as the lever of a real fuse does. The streaks and the spoons are small pools made once. */
const TR_N = 24, TR_MAX = 12, TR_LEN = 2.6;   // 12: a drum of the RG-6 in the air and a grenade or two besides
const trailMat = aimMat('attribute vec3 aT; varying vec3 vT;\nvoid main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  `varying vec3 vT;
void main() {
  float a = (1.0 - vT.x * vT.x) * pow(clamp(1.0 - vT.y, 0.0, 1.0), 1.7) * vT.z * 0.42;
  gl_FragColor = vec4(0.95, 0.93, 0.88, a);`, {}, { side: THREE.DoubleSide });
const trails = Array.from({ length: TR_MAX }, () => {
  const geo = new THREE.BufferGeometry(), ix = [];
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TR_N * 6), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(TR_N * 6), 3).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < TR_N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(ix);
  const mesh = new THREE.Mesh(geo, trailMat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1; mesh.userData.noProbe = true; scene.add(mesh);
  return { mesh, geo, used: false };
});
function freeTrail(t) { if (t) { t.used = false; t.mesh.visible = false; } }
// the streak of a grenade: its last positions, turned to the camera, thinning and fading to the tail
function drawTrail(n, dt, p) {
  const t = n.trail; if (!t) return;
  const h = n.hist;
  if (!h.length || Math.hypot(p[0] - h[0][0], p[1] - h[0][1], p[2] - h[0][2]) > 0.08) { h.unshift(p.slice()); if (h.length > TR_N) h.pop(); } else h[0] = p.slice();
  n.ta += ((Math.hypot(n.v[0], n.v[1], n.v[2]) > 5 ? 1 : 0) - n.ta) * Math.min(1, dt * (n.ta > 0.5 ? 5 : 12));
  if (n.ta < 0.01 || h.length < 2) { t.mesh.visible = false; return; }
  const cam = camera.position, P = t.geo.attributes.position.array, A = t.geo.attributes.aT.array;
  let s = 0, m = 0;
  for (let i = 0; i < h.length; i++) {
    const q = h[i], a = h[Math.max(0, i - 1)], b = h[Math.min(h.length - 1, i + 1)];
    if (i) s += Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]);
    const k = Math.min(1, s / TR_LEN);
    const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], vx = cam.x - q[0], vy = cam.y - q[1], vz = cam.z - q[2];
    const sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx, sl = Math.hypot(sx, sy, sz) || 1;
    const hw = (0.022 + 0.0016 * Math.hypot(vx, vy, vz)) * (1 - 0.6 * k) / sl, o = i * 6;
    P[o] = q[0] + sx * hw; P[o + 1] = q[1] + sy * hw; P[o + 2] = q[2] + sz * hw; P[o + 3] = q[0] - sx * hw; P[o + 4] = q[1] - sy * hw; P[o + 5] = q[2] - sz * hw;
    A[o] = -1; A[o + 3] = 1; A[o + 1] = A[o + 4] = k; A[o + 2] = A[o + 5] = n.ta * Math.min(1, (n.age - 0.04) * 8);
    m = i + 1; if (k >= 1) break;
  }
  t.geo.attributes.position.needsUpdate = true; t.geo.attributes.aT.needsUpdate = true; t.geo.setDrawRange(0, (m - 1) * 6); t.mesh.visible = true;
}
// the spoon: a strip of olive steel bent over at its head
const SPOON_MAX = 6, spoonMat = worldSpace(new THREE.MeshLambertMaterial({ color: 0x6f7358 }));
const spoonLong = new THREE.BoxGeometry(0.016, 0.075, 0.0022).translate(0, -0.0375, 0), spoonHead = new THREE.BoxGeometry(0.016, 0.024, 0.0022).translate(0, 0.012, 0);
const spoons = Array.from({ length: SPOON_MAX }, () => {
  const g = new THREE.Group(), a = new THREE.Mesh(spoonLong, spoonMat), b = new THREE.Mesh(spoonHead, spoonMat);
  b.rotation.x = 1.25; g.add(a, b); g.visible = false; g.userData.noProbe = true; scene.add(g);
  return { g, on: false, p: [0, 0, 0], v: [0, 0, 0], ax: new THREE.Vector3(), w: 0, t: 0, rest: false };
});
function popSpoon(p, v) {
  const s = spoons.find(x => !x.on) || spoons.reduce((a, b) => (a.t > b.t ? a : b));
  const h = Math.hypot(v[0], v[2]) || 1, dx = v[0] / h, dz = v[2] / h, side = rnd(0.9, 2.1);
  s.on = true; s.rest = false; s.t = 0; s.p = p.slice();
  s.v = [v[0] * 0.18 - dz * side - dx * 0.4, rnd(2.4, 3.6), v[2] * 0.18 + dx * side - dz * 0.4];   // up and off to the right of the throw
  s.ax.set(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).normalize(); s.w = rnd(22, 34);
  s.g.position.set(p[0], p[1], p[2]); s.g.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); s.g.visible = true;
}
const QT = new THREE.Quaternion(), TA = new THREE.Vector3();
function tickSpoons(dt) {
  for (const s of spoons) {
    if (!s.on) continue;
    s.t += dt; if (s.t > 4) { s.on = false; s.g.visible = false; continue; }
    if (s.rest) continue;
    s.v[1] -= 9.8 * dt; const e = Math.exp(-dt * 0.6); s.v[0] *= e; s.v[2] *= e;
    s.p[0] += s.v[0] * dt; s.p[1] += s.v[1] * dt; s.p[2] += s.v[2] * dt;
    const b = buildingAt(s.p[0], s.p[2], s.p[1]), gr = gnd(s.p[0], s.p[2]), top = b ? b.y ?? gr + (b.top || 12) : gr, floor = (b && s.p[1] > top - 0.5 ? top : gr) + 0.006;
    if (s.p[1] < floor && s.v[1] < 0) {   // a clink on the ground: it hops once or twice and lies flat
      s.p[1] = floor; s.v[1] *= -0.32; s.v[0] *= 0.45; s.v[2] *= 0.45; s.w *= 0.4;
      if (Math.abs(s.v[1]) < 0.6) { s.rest = true; s.g.rotation.set(-Math.PI / 2 + rnd(-0.15, 0.15), rnd(0, 6.28), 0, 'YXZ'); s.g.position.set(s.p[0], floor, s.p[2]); continue; }
    }
    s.g.position.set(s.p[0], s.p[1], s.p[2]); s.g.quaternion.premultiply(QT.setFromAxisAngle(s.ax, s.w * dt));
  }
}
/* The round of the RG-6 (kind 'gl', server/combat.mjs GL): a 40 mm grenade, a short olive body with a rounded brass nose,
   flying nose first. It flies the grenade's own step with its own gravity and air (n.g, n.drag) and stops at the first
   touch (n.impact): the server's 'boom' takes it there, or its 'dud' leaves it lying where it struck. No spoon, no fuse
   smoke — only the streak of the air behind it. */
const GL_GEO = new THREE.CylinderGeometry(0.02, 0.02, 0.07, 10).rotateX(Math.PI / 2), GL_NOSE = new THREE.SphereGeometry(0.02, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0, 0.035);
const GL_MAT = worldSpace(new THREE.MeshLambertMaterial({ color: 0x4f5634 })), GL_BRASS = worldSpace(new THREE.MeshLambertMaterial({ color: 0xb08a3c }));
const ZF = new THREE.Vector3(0, 0, 1);
function glRound() { const g = new THREE.Group(); g.add(new THREE.Mesh(GL_GEO, GL_MAT), new THREE.Mesh(GL_NOSE, GL_BRASS)); return g; }
// the server's 'dud': the round struck nearer than GL.arm and lies there dead — the copy is put where it lay, and goes in a few seconds
function dudNade(m) {
  const n = list.get(m.id); if (!n) return;
  n.p = [m.x, m.y, m.z]; n.prev = n.p; n.v = [0, 0, 0]; n.hit = true; n.dud = n.age;
  n.mesh.position.set(m.x, m.y, m.z); n.mesh.rotateX(rnd(-0.5, 0.5)); n.mesh.rotateY(rnd(1, 2));   // fallen over on its side
}
// from: where the grenade in hand was drawn when it left it (your own throw): the flying copy starts there and slides onto
// the server's flight within a tenth of a second
function addNade(m, from = null) {
  const kind = m.kind || 'nade';
  if (kind === 'gl') {
    const mesh = glRound(); mesh.position.set(m.p[0], m.p[1], m.p[2]); mesh.quaternion.setFromUnitVectors(ZF, V.set(m.v[0], m.v[1], m.v[2]).normalize()); mesh.userData.noProbe = true; scene.add(mesh);
    const trail = trails.find(t => !t.used) || null; if (trail) trail.used = true;
    list.set(m.id, { mesh, model: true, kind, p: m.p.slice(), prev: m.p.slice(), acc: 0, v: m.v.slice(), s: [0, 0, 0], age: 0, w: 0, trail, hist: [], ta: 0, fz: 0, by: m.by, g: GL.g, drag: GL.drag, impact: true, off: from ? [from.x - m.p[0], from.y - m.p[1], from.z - m.p[2]] : null });
    return;
  }
  const model = flyNade(kind);
  const mesh = model || new THREE.Mesh(GEO, MATS[kind] || MAT); if (!model) mesh.scale.setScalar(FLY_S); mesh.position.set(m.p[0], m.p[1], m.p[2]);
  mesh.quaternion.setFromAxisAngle(V.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), rnd(0, 6.283)); mesh.userData.noProbe = true; scene.add(mesh);
  const trail = trails.find(t => !t.used) || null; if (trail) trail.used = true;
  list.set(m.id, { mesh, model: !!model, kind, p: m.p.slice(), prev: m.p.slice(), acc: 0, v: m.v.slice(), s: [0, 0, 0], age: 0, w: rnd(10, 15), trail, hist: [], ta: 0, fz: 0, by: m.by, off: from ? [from.x - m.p[0], from.y - m.p[1], from.z - m.p[2]] : null });
  popSpoon(from ? [from.x, from.y, from.z] : m.p, m.v);
}
onProps(() => {
  for (const n of list.values()) if (!n.model) {
    const m = flyNade(n.kind); if (!m) continue;
    m.position.copy(n.mesh.position); m.quaternion.copy(n.mesh.quaternion);
    scene.remove(n.mesh); n.mesh = m; n.model = true;
  }
});
/* ---------- the blast ----------
   A frag grenade going off as it looks on film, not as a ball of fire: a white flash of a few hundredths of a second
   that lights the street around (the one light of the flashes, mp.js flashLit), a small fireball burnt out in a fifth
   of a second, hot fragments streaking away, a skirt of dust that the shock throws out along the ground, clods of earth
   (grit of the road, of the roof) flung up that trail dust and fall back, and a dark cloud of smoke and dust that swells,
   glows orange from the fire inside for a moment, then rises, drifts with the wind, greys and thins over several
   seconds. A burst in the air throws no earth and leaves no mark; one on a surface leaves a black scorch for most of a
   minute. Near the blast the camera jolts (camShake, called by loop.js), the ears ring and the world goes dull (mp.js
   deafen). Two instanced meshes draw every particle, so a fight makes and disposes no materials: the smoke is lit by
   the scene like any surface (the sun, the sky and the flash itself: grey by day, dark at night, orange in the flash),
   its quads bent like the face of a ball so that a puff has a lit and a shaded side; the fire, the glow and the
   fragments are added on top in colours brighter than white for the bloom of the page. Each particle has its own cell
   of a small atlas painted once from smooth noise, its own turn, size, colour, opacity and glow. */
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, rnd = (a, b) => a + Math.random() * (b - a);
const V = new THREE.Vector3();
const CELL = 128;
// n × n drawings in the cells of one canvas: fn(cell, x, y, out) puts [brightness, opacity] into out, x and y from −1 to 1
function paint(n, fn) {
  const side = CELL * n, c = document.createElement('canvas'); c.width = c.height = side;
  const g = c.getContext('2d'), img = g.createImageData(side, side), d = img.data, out = [0, 0];
  for (let i = 0; i < n * n; i++) {
    const ox = (i % n) * CELL, oy = Math.floor(i / n) * CELL;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const u = (x - 3) / (CELL - 7), v = (y - 3) / (CELL - 7);
      if (u <= 0 || v <= 0 || u >= 1 || v >= 1) continue;   // a clear margin: the mipmaps of one cell do not bleed into the next
      fn(i, u * 2 - 1, v * 2 - 1, out);
      const o = ((oy + y) * side + ox + x) * 4; d[o] = d[o + 1] = d[o + 2] = Math.round(255 * clamp(out[0])); d[o + 3] = Math.round(255 * clamp(out[1]));
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// the smoke: three billows (a rim that wanders with the angle, denser lumps inside, frayed at the edge) and a clod of earth
const SMOKE_TEX = paint(2, (i, x, y, out) => {
  const r = Math.hypot(x, y), ca = r ? x / r : 1, sa = r ? y / r : 0;
  if (i === 3) { const R = 0.5 + 0.4 * fbm(ca * 1.7 + 5, sa * 1.7 + 3, 77); out[0] = 0.5 + 0.5 * fbm(x * 5 + 1, y * 5 + 2, 91); out[1] = clamp((R - r) * 12); return; }
  const s = i * 37 + 11, R = 0.58 + 0.34 * fbm(ca * 1.5 + s, sa * 1.5 - s, s), lump = fbm(x * 2.3 + s * 3, y * 2.3 - s, s + 5), fine = fbm(x * 6.5 + s, y * 6.5 + s * 2, s + 9);
  const e = clamp((R * (0.82 + 0.36 * fine) - r) / 0.5);
  out[0] = 0.72 + 0.28 * (lump * 0.6 + fine * 0.4); out[1] = e * e * (3 - 2 * e) * (0.55 + 0.45 * lump);
});
// the fire: two billows of flame, white-hot where they are dense, a soft glow, and a streak with its head at +x
const FIRE_TEX = paint(2, (i, x, y, out) => {
  const r = Math.hypot(x, y);
  if (i === 2) { out[0] = 1; out[1] = Math.exp(-r * r * 5) * clamp((1 - r) * 4); return; }
  if (i === 3) { const a = (x + 1) / 2, w = 0.06 + 0.12 * a; out[0] = 1; out[1] = a * a * Math.exp(-(y * y) / (w * w)) * clamp((1 - x) * 10); return; }
  const ca = r ? x / r : 1, sa = r ? y / r : 0, s = i * 53 + 7, R = 0.5 + 0.4 * fbm(ca * 1.6 + s, sa * 1.6 - s, s), lump = fbm(x * 3 + s, y * 3 - s, s + 3);
  const e = clamp((R - r) / 0.45), I = clamp(e * e * (0.35 + 0.65 * lump) + Math.max(0, 1 - r / 0.3) * 0.5);
  out[0] = 0.55 + 0.45 * I; out[1] = I;
});
// the water off a wheel: two sheets of it, thick at the foot (−x), torn into threads and then into lumps at the edge that flies ahead (+x); a mist; a scatter of drops
const BEADS = (() => { let q = 7; const r = () => { q = q * 16807 % 2147483647; return q / 2147483647; }; return Array.from({ length: 150 }, () => { const a = r() * 6.283, d = 0.9 * r() ** 0.8; return [Math.cos(a) * d, Math.sin(a) * d * 0.8, 0.01 + 0.026 * r() ** 4, 0.5 + 0.5 * r()]; }); })();
// A boot sends fewer, larger drops than a tyre. Frame 4 is a single drop with
// a bright rim and a translucent core. 5–8 are broken threads off the fan.
const THREADS = Array.from({ length: 4 }, (_, i) => BEADS.slice(i * 11, i * 11 + 9).map(([x, y, r]) => [x * 0.9, y * 0.75, r * 2.8]));
const WATER_TEX = paint(3, (i, x, y, out) => {
  const r = Math.hypot(x, y), s = i * 29 + 5; out[0] = 1;
  if (i === 4) {
    const shine = clamp(1 - 4.5 * Math.hypot(x - 0.34, y + 0.38));
    out[0] = clamp(0.58 + 0.39 * r + shine);
    out[1] = clamp((0.92 - r) * 7) * clamp(0.32 + r * r + shine);
    return;
  }
  if (i > 4) {
    let a = 0;
    for (const [bx, by, br] of THREADS[i - 5]) a = Math.max(a, clamp((br - Math.hypot(x - bx, y - by)) / 0.025 + 0.5));
    out[1] = a; return;
  }
  if (i === 2) { const e = clamp(1 - r); out[0] = 0.9 + 0.1 * fbm(x * 3, y * 3, 17); out[1] = e * e * (0.35 + 0.65 * fbm(x * 2.6 + 9, y * 2.6 - 4, 23)) * (0.6 + 0.4 * fbm(x * 9, y * 9, 31)); return; }
  if (i === 3) { let a = 0; for (const [bx, by, br, o] of BEADS) { const d = Math.hypot(x - bx, y - by); if (d < br + 0.02) a = Math.max(a, o * clamp((br - d) / 0.018 + 0.5)); } out[1] = a; return; }
  const u = (x + 1) / 2, v = (y + 0.25 * (fbm(x * 1.3 + s, 4, s) - 0.5)) / (0.3 + 0.62 * u), side = clamp((1 - Math.abs(v)) * 1.8), k = clamp((u - 0.35) / 0.5);
  const thread = fbm(x * 1.6 - s, v * 6.5 + s, s + 3), lump = fbm(x * 13 + s, y * 13 - s, s + 7), sheet = 0.34 * fbm(x * 1.5 + s, v * 2.2 - s, s + 1) + 0.5 * clamp((thread - 0.42) * 3.2);
  out[0] = 0.9 + 0.1 * thread; out[1] = side * clamp(u * 6) * clamp((1.02 - u) * 4) * (1.2 * sheet * (1 - k) + 0.75 * k * clamp((lump * 0.8 + thread * 0.4 - 0.66) * 6));
});
// the scorch: black soot at the heart, grey ash towards a ragged rim, rays of soot thrown out past it
const SCORCH_TEX = paint(1, (i, x, y, out) => {
  const r = Math.hypot(x, y), ca = r ? x / r : 1, sa = r ? y / r : 0;
  const R = 0.5 + 0.28 * fbm(ca * 2 + 3, sa * 2 + 7, 41), rays = fbm(ca * 7 + 1, sa * 7 + 2, 53), grain = fbm(x * 9, y * 9, 61);
  const body = clamp((R - r) / 0.3) * (0.6 + 0.4 * grain), streak = clamp((R + 0.45 * rays - r) / 0.4) * rays * rays * 0.9;
  out[0] = 0.25 + 0.5 * grain * clamp(r / R); out[1] = Math.max(body, streak) * clamp((1 - r) * 5) * (0.75 + 0.25 * grain);
});
// the opacity and the glow of a particle (x, y) and the corner of its atlas cell (z, w) ride one instanced attribute aP;
// the glow is the light of the fire inside the smoke, added to what the scene lights.
// The smoke scatters (scatter): a cloud is not lit like a wall — it sends the light all round, and seen against the sun
// it glows through. So the sun does not light it as a surface (a puff turned to the camera with the sun behind it went
// black-brown at sunset); it takes the colours the sky's own clouds have at this hour instead (world/terrain.js, set by
// lighting.js) with some of the sun in them (smokeLight): the lit one on its side to the sun, the dark one on the far side,
// and the lit one again through the puff when the camera looks into the sun. The sides are those of the cloud as much as of
// the puff (half the normal is the way to the eye): each puff shaded as a ball of its own made a heap of dark spots. The
// lamps, the hemisphere and the flash of a blast (point lights) light it as before.
const SMK_LIT = { value: new THREE.Vector3(1.35, 1.3, 1.22) }, SMK_DARK = { value: new THREE.Vector3(0.36, 0.43, 0.56) };   // the day's, till the sky is there
const NO_SUN = THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0');
if (NO_SUN === THREE.ShaderChunk.lights_fragment_begin) throw new Error('nades.js: the sun of lights_fragment_begin changed (three.js update?)');
function particleMat(m, key, scatter = false) {
  const base = THREE.Material.prototype.onBeforeCompile;   // the page's own patch (world/terrain.js) stays: these are worldSpace, it lifts nothing
  m.onBeforeCompile = function (s) {
    base.call(this, s);
    s.vertexShader = 'attribute vec4 aP;\nvarying vec2 vP;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * 0.5 + aP.zw;\nvP = aP.xy;');
    s.fragmentShader = 'varying vec2 vP;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vP.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vP.y * vec3(2.4, 1.0, 0.3);');
    if (!scatter) return;
    s.uniforms.uSmkLit = SMK_LIT; s.uniforms.uSmkDark = SMK_DARK; s.uniforms.uSmkSun = U.sunDir;
    s.fragmentShader = 'uniform vec3 uSmkLit, uSmkDark, uSmkSun;\n' + s.fragmentShader
      .replace('#include <lights_fragment_begin>', NO_SUN)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 sv = normalize((viewMatrix * vec4(uSmkSun, 0.0)).xyz);\n'
        + '  float k = 0.5 + 0.5 * dot(normalize(normal + normalize(vViewPosition)), sv), f = pow(max(0.0, dot(normalize(-vViewPosition), sv)), 5.0);\n'
        + '  totalEmissiveRadiance += diffuseColor.rgb * (mix(uSmkDark, uSmkLit, k) + uSmkLit * f * 0.6); }');
  };
  m.customProgramCacheKey = () => key;
  return worldSpace(m);
}
// a quad bent like the face of a ball (its normals lean out towards the rim): a puff turned to the camera gets a lit and a shaded side
function bentQuad() {
  const g = new THREE.PlaneGeometry(1, 1, 2, 2), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { V.set(p.getX(i) * 1.7, p.getY(i) * 1.7, 1).normalize(); n.setXYZ(i, V.x, V.y, V.z); }
  return g;
}
const WHITE = [1, 1, 1];
// a particle: where it is and flies, how long it lives, its size from s0 to s1 (grow: how soon it gets there), its turn and spin,
// drag towards the air around (rise: the speed it climbs at, wind: how much of the wind takes it), gravity, colour from
// c0 to c1 (sy: its height over its width — a flame tongue stands tall), opacity (fin: the fade-in, fout: the share of its life before it fades out), the glow of the fire for heatT
// seconds, the atlas cell; len and w make a streak along the flight (s0 and s1: times what, as it comes apart); a clod falls to the ground and may trail dust
const PD = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 1, s1: 1, sy: 1, grow: 2, roll: 0, spin: 0, drag: 0, rise: 0, wind: 0, grav: 0, c0: WHITE, c1: WHITE, op: 1, fin: 0, fout: 0.5, heat: 0, heatT: 0.25, frame: 0, len: 0, w: 0, floor: -1e9, clod: false, roof: 0, trail: 0, tt: 0, dust: WHITE, d: 0, zone: null, body: false, drop: false };
// zone: the smoke screen a puff belongs to (it thins with it, see drawCloud); body: it is one of the screen's own count;
// drop: a drop of water, gone when it falls back through the surface (floor)
// The spare particles are made with every field of PD at once: filled into an empty object, more than a dozen fields are
// kept in a hash table by the browser, and a step of a smoke screen's 900 puffs took fifteen times as long
function cloud(geo, mat, max, order) {
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); aP.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aP', aP);
  const mesh = new THREE.InstancedMesh(geo, mat, max); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = order;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);   // allocates the colours
  mesh.userData.noProbe = true; scene.add(mesh);
  // The shared shader halves the map UV. Apply the remaining scale through
  // three's map transform for larger atlases, retaining one spray draw call.
  const cells = mat.map.image.width / CELL;
  mat.map.repeat.setScalar(2 / cells);
  const uv = Array.from({ length: cells * cells }, (_, i) => [(i % cells) / cells, 1 - (1 + Math.floor(i / cells)) / cells]);
  return { mesh, aP, uv, list: [], free: Array.from({ length: max }, () => ({ ...PD })) };
}
// The alpha of the picture tells the passes after it whose shades to lay on (post.js: 1 a common thing, −1 the grass, which
// takes next to none). They read the depth of what stands behind the smoke, so a puff brings it down to −1 by as much as it covers.
const puffMat = (map, cover = true) => particleMat(new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, ...(cover ? { blendEquationAlpha: THREE.ReverseSubtractEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } : { blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }) }), 'nade-smoke', true), smokeMat = puffMat(SMOKE_TEX);
const fireMat = particleMat(new THREE.MeshBasicMaterial({ map: FIRE_TEX, transparent: true, depthWrite: false, ...ADD, fog: false }), 'nade-fire');
const SMOKE = cloud(bentQuad(), smokeMat, 900, 1), FIRE = cloud(new THREE.PlaneGeometry(1, 1), fireMat, 320, 2);
const TYRE = cloud(bentQuad(), smokeMat, 420, 1);   // the smoke of the cars' tyres and the dust off their wheels (vehicles.js): the same lit puffs, a pool of their own so a drift takes nothing from a smoke screen
// The water thrown up by the wheels (src/game/car-splash.mjs): lit as the smoke is, by the same program. It leaves the alpha of the picture alone: a mist
// is thin for all its life, and where it covered a quarter the alpha stood at the mark of the grass (0.5, AO_FRAG in post.js): a dark ring round every puff.
const SPRAY = cloud(bentQuad(), puffMat(WATER_TEX, false), 760, 1);
function emit(sys, o) {
  const p = sys.free.pop() || sys.list.shift();
  if (p.body && p.zone) p.zone.n--;   // the oldest taken from a screen: the screen makes it up
  Object.assign(p, PD, o); sys.list.push(p); return p;
}
const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// the colours of what a blast throws up, by what it went off on: the dust, the clods, the soot of the first cloud
const SURF = {
  ground: { dust: lin(0xa39580), dirt: lin(0x3b2e22), soot: lin(0x302a24) },
  road: { dust: lin(0xb0aea8), dirt: lin(0x4a4946), soot: lin(0x2c2a28) },
  roof: { dust: lin(0xb0aca6), dirt: lin(0x4a4744), soot: lin(0x2c2a28) },
  air: { dust: lin(0xa8a5a0), dirt: lin(0x3a3835), soot: lin(0x2a2826) }
};
const WIND = [0.9, 0.35];   // m/s: the smoke drifts east-south-east
// a random direction; from a burst on a surface none goes into it: up is the least it rises (0 — along the surface)
function dir(air, up) {
  let x, y, z, l;
  do { x = rnd(-1, 1); y = rnd(-1, 1); z = rnd(-1, 1); l = x * x + y * y + z * z; } while (l > 1 || l < 0.01);
  if (!air) y = Math.abs(y) * (1 - up) + up * Math.sqrt(l);
  l = Math.hypot(x, y, z); return [x / l, y / l, z / l];
}
const glow = { x: 0, y: 0, z: 0, t: 9 }, shake = { a: 0, t: 9, ph: [0, 0, 0, 0, 0, 0] };
// k: its size (1 the frag; the RG-6's 40 mm round 0.7) — fewer and smaller billows, a shorter reach of the jolt, a smaller scorch
function blast(x, y, z, k = 1) {
  const gr = gnd(x, z), b = buildingAt(x, z, y), top = b ? b.y ?? gr + (b.top || 12) : -1e9, onRoof = !!b && y > top - 0.6;
  const floor = onRoof ? top : gr, air = y - floor > 1.3, kind = air ? 'air' : onRoof ? 'roof' : onRoad(x, z, 0.5) ? 'road' : 'ground', S = SURF[kind];
  const cy = air ? y : floor + 0.12;   // the heart of the burst
  // the flash: a white-hot core and a wide glow in the air, gone in a few hundredths of a second
  emit(FIRE, { x, y: cy + 0.4, z, life: 0.08, s0: 3 * k, s1: 5 * k, grow: 1, c0: [6.5, 4.4, 2], c1: [3.5, 1.5, 0.4], fout: 0, frame: 2 });
  emit(FIRE, { x, y: cy + 0.7, z, life: 0.25, s0: 7 * k, s1: 10 * k, c0: [1.8, 0.85, 0.3], c1: [0.8, 0.22, 0.04], op: 0.55, fout: 0, frame: 2 });
  // the fireball: billows of flame thrown out a metre or two and burnt out in a fifth of a second
  for (let i = 0, n = Math.round(14 * k); i < n; i++) {
    const [dx, dy, dz] = dir(air, 0.2), sp = rnd(6, 14) * k;
    emit(FIRE, { x: x + dx * 0.3, y: cy + 0.35 + dy * 0.3, z: z + dz * 0.3, vx: dx * sp, vy: dy * sp, vz: dz * sp, drag: 8, life: rnd(0.14, 0.3), s0: rnd(0.9, 1.3) * k, s1: rnd(2.2, 3.4) * k, grow: 2.5, roll: rnd(0, 6.28), spin: rnd(-3, 3), c0: [5, 2.6, 0.9], c1: [1.3, 0.28, 0.04], op: 0.95, fout: 0.3, frame: i & 1 });
  }
  // hot fragments: fast streaks out in every direction (from a surface — along it and up)
  for (let i = 0, n = Math.round(34 * k); i < n; i++) {
    const [dx, dy, dz] = dir(air, 0.03), sp = rnd(28, 70);
    emit(FIRE, { x, y: cy + 0.15, z, vx: dx * sp, vy: dy * sp, vz: dz * sp, drag: 1.2, grav: -9.8, life: rnd(0.07, 0.28), len: rnd(0.7, 1.6), w: rnd(0.035, 0.06), c0: [4, 2.6, 1.1], c1: [2.6, 0.9, 0.2], fout: 0.4, frame: 3 });
  }
  // the cloud: dark smoke and dust shot up and out, glowing from the fire inside for a moment, then rising, drifting and greying
  for (let i = 0, n = Math.round(28 * k); i < n; i++) {
    const [dx, dy, dz] = dir(air, 0.35), sp = rnd(3, 10) * k;
    emit(SMOKE, { x: x + dx * 0.3, y: cy + 0.25 + dy * 0.3, z: z + dz * 0.3, vx: dx * sp, vy: dy * sp, vz: dz * sp, drag: 2.6, rise: rnd(0.12, 0.45), wind: 1, life: rnd(6, 10), s0: rnd(0.8, 1.2) * k, s1: rnd(3.6, 5.8) * k, grow: 3, roll: rnd(0, 6.28), spin: rnd(-0.5, 0.5), c0: S.soot, c1: S.dust, op: rnd(0.85, 1), fin: 0.03, fout: 0.4, heat: rnd(0.5, 1), heatT: rnd(0.15, 0.35), floor, frame: i % 3 });
  }
  glow.x = x; glow.y = cy + 0.8; glow.z = z; glow.t = 0;
  const d = camera.position.distanceTo(V.set(x, cy, z)), a = clamp(1 - d / (32 * k)) ** 1.6;   // the jolt, when the shock reaches the camera
  if (a > 0.01 && a >= shake.a * Math.exp(-Math.max(0, shake.t) * 5)) { shake.a = a; shake.t = -d / 340; for (let i = 0; i < 6; i++) shake.ph[i] = rnd(0, 6.283); }
  if (air) return kind;
  // the skirt: the shock throws dust out along the surface in a ring that slows, rolls and settles
  for (let i = 0, n = Math.round(22 * k); i < n; i++) {
    const an = (i + rnd(-0.3, 0.3)) / n * 6.283, ca = Math.cos(an), sa = Math.sin(an), sp = rnd(8, 15) * k;
    emit(SMOKE, { x: x + ca * 0.5, y: floor + 0.4, z: z + sa * 0.5, vx: ca * sp, vy: rnd(0.3, 1.5), vz: sa * sp, drag: 3.2, rise: rnd(0.1, 0.35), wind: 1, life: rnd(3.5, 5.5), s0: 0.8 * k, s1: rnd(3.2, 4.6) * k, grow: 3, roll: rnd(0, 6.28), spin: rnd(-0.6, 0.6), c0: S.dust, c1: S.dust, op: 0.7, fin: 0.03, fout: 0.3, floor, frame: i % 3 });
  }
  // a low haze of dust that hangs on longest
  for (let i = 0, n = Math.round(4 * k); i < n; i++) {
    const an = rnd(0, 6.283), r = rnd(0.5, 2) * k, ca = Math.cos(an), sa = Math.sin(an);
    emit(SMOKE, { x: x + ca * r, y: floor + 0.8, z: z + sa * r, vx: ca * 1.5, vz: sa * 1.5, drag: 1.5, rise: 0.12, wind: 1, life: rnd(9, 13), s0: 2 * k, s1: rnd(5, 7) * k, roll: rnd(0, 6.28), spin: rnd(-0.15, 0.15), c0: S.dust, c1: S.dust, op: 0.4, fin: 0.4, fout: 0.25, floor, frame: i % 3 });
  }
  // clods flung up (the bigger ones trail dust), falling back and lying a moment
  for (let i = 0, n = Math.round(28 * k); i < n; i++) {
    const an = rnd(0, 6.283), el = rnd(0.35, 1.45), sp = rnd(5, 12) * Math.sqrt(k), ce = Math.cos(el), s = rnd(0.06, 0.17);
    emit(SMOKE, { x, y: floor + 0.1, z, vx: Math.cos(an) * ce * sp, vy: Math.sin(el) * sp, vz: Math.sin(an) * ce * sp, grav: -9.8, drag: 0.25, life: rnd(1.4, 2.4), s0: s, s1: s, roll: rnd(0, 6.28), spin: rnd(-12, 12), c0: S.dirt, c1: S.dirt, fout: 0.85, frame: 3, clod: true, roof: onRoof ? top : 0, trail: i < 12 ? 0.06 : 0, dust: S.dust });
  }
  scorch(x, floor, z, onRoof, rnd(3.2, 4.2) * k);
  return kind;
}
/* ---------- the water ----------
   A grenade that comes down on a river or a pond plunges in (server/physics.mjs): a crown of drops is thrown up and out
   round the hole, a spout of spray stands over it for a moment and a ring of foam runs out on the surface — the harder
   it went in, the bigger. A frag that goes off under water throws no fire and no fragments over the surface: the water
   heaves up in a column of white spray many metres high that falls back in a rain of drops, a ring of white water runs
   out, a mist drifts off with the wind; the shock is felt much less than in the air. */
const WATER_C = [0.8, 0.86, 0.9], FOAM_C = [0.95, 0.97, 0.98];
const waterTop = (x, z, y) => { const w = nadeWater(x, z); return w != null ? w : y; };   // the drawn surface, else the one given
function splash(x, y, z, sp) {
  const k = Math.min(1, sp / 18);
  for (let i = 0, n = 10 + Math.round(16 * k); i < n; i++) {   // the crown of drops
    const a = rnd(0, 6.283), out = rnd(0.5, 1.8) * (0.6 + k), up = rnd(2, 4.2) * (0.6 + 0.7 * k);
    emit(SMOKE, { x: x + Math.cos(a) * 0.1, y: y + 0.04, z: z + Math.sin(a) * 0.1, vx: Math.cos(a) * out, vy: up, vz: Math.sin(a) * out, grav: -9.8, life: 1.6, s0: rnd(0.04, 0.08), s1: rnd(0.03, 0.06), roll: rnd(0, 6.28), spin: rnd(-4, 4), c0: FOAM_C, c1: WATER_C, op: 0.9, fout: 0.85, frame: 3, drop: true, floor: y });
  }
  for (let i = 0, n = 3 + Math.round(4 * k); i < n; i++)   // the spout of spray
    emit(SMOKE, { x: x + rnd(-0.1, 0.1), y: y + 0.1, z: z + rnd(-0.1, 0.1), vx: rnd(-0.4, 0.4), vy: rnd(1.2, 2.6) * (0.5 + k), vz: rnd(-0.4, 0.4), drag: 2.5, rise: -0.5, life: rnd(0.5, 0.9), s0: 0.12, s1: rnd(0.5, 0.9) * (0.6 + 0.6 * k), grow: 2.5, roll: rnd(0, 6.28), spin: rnd(-0.6, 0.6), c0: FOAM_C, c1: WATER_C, op: 0.6, fin: 0.02, fout: 0.3, floor: y, frame: i % 3 });
  for (let i = 0, n = 9; i < n; i++) {   // the ring of foam
    const an = (i + rnd(-0.3, 0.3)) / n * 6.283, ca = Math.cos(an), sa = Math.sin(an), v = rnd(0.5, 1.1) * (0.6 + 0.6 * k);
    emit(SMOKE, { x: x + ca * 0.25, y: y + 0.03, z: z + sa * 0.25, vx: ca * v, vz: sa * v, drag: 1.3, life: rnd(1.2, 1.9), s0: 0.25, s1: rnd(0.6, 0.9), sy: 0.35, roll: rnd(0, 6.28), c0: FOAM_C, c1: FOAM_C, op: 0.45, fin: 0.05, fout: 0.3, floor: y, frame: i % 3 });
  }
}
function waterBlast(x, y, z) {
  for (let i = 0; i < 9; i++) {   // the heave: the surface bulges up in a white dome at once
    const a = rnd(0, 6.283), r = rnd(0, 1.2);
    emit(SMOKE, { x: x + Math.cos(a) * r, y: y + 0.4, z: z + Math.sin(a) * r, vx: Math.cos(a) * rnd(0.5, 2), vy: rnd(1.5, 4), vz: Math.sin(a) * rnd(0.5, 2), grav: -6, drag: 1, life: rnd(1, 1.6), s0: rnd(1.2, 1.8), s1: rnd(2.6, 3.6), grow: 3, roll: rnd(0, 6.28), spin: rnd(-0.4, 0.4), c0: FOAM_C, c1: WATER_C, op: 0.9, fout: 0.4, floor: y, frame: i % 3 });
  }
  for (let i = 0; i < 30; i++) {   // the column of spray: dense white billows shot up six to nine metres, slowing and falling back
    const a = rnd(0, 6.283), r = rnd(0, 0.6), up = rnd(7, 15), out = rnd(0.2, 1.4);
    emit(SMOKE, { x: x + Math.cos(a) * r, y: y + 0.3, z: z + Math.sin(a) * r, vx: Math.cos(a) * out, vy: up, vz: Math.sin(a) * out, grav: -9, drag: 0.3, life: rnd(2, 3), s0: rnd(0.6, 1), s1: rnd(2, 3.2), grow: 2, roll: rnd(0, 6.28), spin: rnd(-0.5, 0.5), c0: FOAM_C, c1: WATER_C, op: rnd(0.8, 1), fin: 0.02, fout: 0.45, floor: y, frame: i % 3 });
  }
  for (let i = 0; i < 60; i++) {   // the rain of drops flung up and out
    const a = rnd(0, 6.283), el = rnd(0.85, 1.5), sp = rnd(5, 15), ce = Math.cos(el);
    emit(SMOKE, { x, y: y + 0.2, z, vx: Math.cos(a) * ce * sp, vy: Math.sin(el) * sp, vz: Math.sin(a) * ce * sp, grav: -9.8, drag: 0.15, life: 3, s0: rnd(0.05, 0.13), s1: rnd(0.04, 0.1), roll: rnd(0, 6.28), spin: rnd(-6, 6), c0: FOAM_C, c1: WATER_C, op: 0.9, fout: 0.9, frame: 3, drop: true, floor: y });
  }
  for (let i = 0, n = 16; i < n; i++) {   // the ring of white water running out on the surface
    const an = (i + rnd(-0.3, 0.3)) / n * 6.283, ca = Math.cos(an), sa = Math.sin(an), v = rnd(3, 6);
    emit(SMOKE, { x: x + ca * 0.6, y: y + 0.1, z: z + sa * 0.6, vx: ca * v, vy: 0, vz: sa * v, drag: 1.6, life: rnd(2.5, 3.6), s0: 0.6, s1: rnd(2, 3), sy: 0.4, roll: rnd(0, 6.28), spin: rnd(-0.3, 0.3), c0: FOAM_C, c1: FOAM_C, op: 0.6, fin: 0.04, fout: 0.35, floor: y, frame: i % 3 });
  }
  for (let i = 0; i < 5; i++) {   // the mist that hangs and drifts off with the wind
    const an = rnd(0, 6.283), r = rnd(0.5, 2.5);
    emit(SMOKE, { x: x + Math.cos(an) * r, y: y + rnd(1, 3), z: z + Math.sin(an) * r, vx: Math.cos(an) * 0.8, vy: 0.4, vz: Math.sin(an) * 0.8, drag: 1.2, rise: 0.15, wind: 1, life: rnd(5, 7), s0: 2, s1: rnd(4.5, 6.5), roll: rnd(0, 6.28), spin: rnd(-0.12, 0.12), c0: FOAM_C, c1: WATER_C, op: 0.28, fin: 0.3, fout: 0.3, floor: y, frame: i % 3 });
  }
  const d = camera.position.distanceTo(V.set(x, y, z)), a = 0.5 * clamp(1 - d / 22) ** 1.6;   // the jolt: the water takes most of it
  if (a > 0.01 && a >= shake.a * Math.exp(-Math.max(0, shake.t) * 5)) { shake.a = a; shake.t = -d / 340; for (let i = 0; i < 6; i++) shake.ph[i] = rnd(0, 6.283); }
  return 'water';
}
// the server's blast: the flying copy goes, the blast is drawn; gives what it went off on ('ground', 'road', 'roof', 'air' or 'water') for its sound
function boomNade(m) {
  const n = list.get(m.id); if (n) { scene.remove(n.mesh); freeTrail(n.trail); list.delete(m.id); }
  if (m.w != null) return waterBlast(m.x, waterTop(m.x, m.z, m.w), m.z);   // under water (the server says the surface)
  return blast(m.x, m.y, m.z, m.size || (m.k === 'gl' ? 0.7 : 1));   // the RG-6's 40 mm round: the same blast, smaller; a drone's by its kind (mp.js)
}
/* ---------- the scorch marks ---------- */
const SCORCHES = markPool(SCORCH_TEX, 10, -4, { order: -0.6 }), SCORCH_LIFE = 45;   // under the bullet holes
let burnt = 0;
// s: its width; fade: the seconds it takes to come up (the napalm's ground blackens under the fire, not at once)
function scorch(x, y, z, roof, s = rnd(3.2, 4.2), fade = 0) {
  let nx = 0, ny = 1, nz = 0;
  if (!roof) { const e = 0.8, hx = (gnd(x + e, z) - gnd(x - e, z)) / (2 * e), hz = (gnd(x, z + e) - gnd(x, z - e)) / (2 * e), L = Math.hypot(hx, 1, hz); nx = -hx / L; ny = 1 / L; nz = -hz / L; }   // lies along the slope
  SCORCHES.put(x + nx * 0.04, y + ny * 0.04, z + nz * 0.04, [nx, ny, nz], s, 0x1c1915, fade ? 0 : 0.9).fade = fade;
  if (!roof) grassCut('scorch' + (burnt = (burnt + 1) % 32), x, z, s * 0.36, SCORCH_LIFE * 1000);   // the grass is burnt away
}
/* ---------- the zones: the smoke screen and the burning patch ----------
   The server lays them where the special grenade went off ('zone', server/game.mjs) and says when they are out
   ('zoneEnd'); the page breathes them out of the same particle clouds the blast uses. A late joiner gets the live zones
   with their age in 'hello'.
   The napalm's patch is the server's own cells (napalmCells, server/combat.mjs: spread over the surface from the burst,
   stopped by the walls, kept on a roof), each burning by the same clock the server burns by (fireHeat): the AN-M14 lies
   where it went off, its thermite spitting white sparks for the first seconds, then charred; the filler bursts in a
   whoomp of flame and flings burning gobs out over the patch, the fire runs out from the burst to the rim, each cell
   breathes flame — tall in the heart, low at the rim — with a glow on the ground under it, sparks jump, black soot rolls
   up and goes with the wind, the ground blackens. The rim burns out first and smoulders; a cell the smoke puts out
   ('fireOut') hisses off in a puff of steam. One flickering light follows the heart of the nearest patch; the bodies
   standing in the fire burn (burnBodies).
   The smoke screen follows the server's own shape of it (smokeCore, server/combat.mjs), which hides the street from the
   bots and the name tags: the M18 lies on its side where it went off and pours a jet of white smoke out of its head —
   hard for the first second and a half, then steady while it burns; the screen swells out of it to its full width in
   2.5 s, a low dome of dense billows that hardly drifts, wisps fraying off its top and going with the wind; over the
   last 3.5 s the canister is spent and the screen thins from the edge in, gone when the server says. Inside it the
   camera is wrapped in smoke (the veil below), so a screen is as blind from within as from without. */
const zones = new Map();
const fireLight = new THREE.PointLight(0xff7a2a, 0, 45, 1.7); fireLight.userData.noProbe = true; scene.add(fireLight);
const SMOKE_C0 = [0.86, 0.86, 0.84], SMOKE_C1 = [0.76, 0.76, 0.74], JET_C = [0.93, 0.93, 0.91];
const SCREEN_N = 90;   // the billows a screen keeps in its body (the pool holds 900: two screens and a fight fit)
const FADE = SMK.fadeMs / 1000, GROW = SMK.growMs / 1000;
// the spent canister on its side; its size, measured once from the model in its flight scale
const QZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), YA = new THREE.Vector3(0, 1, 0);
const canSizes = {};
// the napalm's canister once its thermite is spent: black with soot (one material, made once, warmed with the rest)
const charMat = worldSpace(new THREE.MeshLambertMaterial({ color: 0x1b1816 }));
const charCan = m => m.traverse(o => { if (o.isMesh) o.material = charMat; });
function layCanister(z, n, kind = 'smoke') {
  let m = n && n.model ? n.mesh : null;
  if (n && !n.model) scene.remove(n.mesh);   // the ball stand-in is not laid down
  if (!m) { m = flyNade(kind); if (!m) return; m.userData.noProbe = true; scene.add(m); }
  if (!canSizes[kind]) { const t = flyNade(kind); canSizes[kind] = new THREE.Box3().setFromObject(t).getSize(new THREE.Vector3()); }
  const canSize = canSizes[kind], a = rnd(0, 6.283), r = Math.max(canSize.x, canSize.z) / 2, h = canSize.y / 2;
  m.quaternion.setFromAxisAngle(YA, a).multiply(QZ);   // the long axis (y of the model) laid level, the head towards (−cos a, 0, sin a)
  m.position.set(z.x, z.y + r, z.z);
  z.can = m; z.hx = -Math.cos(a); z.hz = Math.sin(a);
  z.nx = z.x + z.hx * h * 0.95; z.ny = z.y + r * 1.2; z.nz = z.z + z.hz * h * 0.95;   // the nozzle at its head
}
function addZone(m) {
  const n = list.get(m.id); if (n) { freeTrail(n.trail); list.delete(m.id); if (m.kind !== 'smoke' && m.kind !== 'fire') scene.remove(n.mesh); }   // the flying copy goes into its zone (the canisters lie on)
  const durMs = m.durMs != null ? m.durMs : m.left != null ? m.left : 8000, age = m.left != null && m.durMs != null ? Math.max(0, m.durMs - m.left) : 0;
  // born: the zone's clock runs by the wall clock, not by the sum of the frames: a tab left in the background (its
  // frames held back) or a hitch would leave it behind the server's, and the server's zoneEnd would cut it off unfaded
  const z = { kind: m.kind, x: m.x, y: m.y, z: m.z, r: m.r || 4, t: age / 1000, born: performance.now() - age, dur: durMs / 1000, acc: 0, acc2: 0, acc3: 0, acc4: 0, n: 0, fk: 1, core: null, can: null, nx: m.x, ny: m.y + 0.1, nz: m.z, hx: 1, hz: 0, by: m.by || 0, cells: null, heat: 0, hx0: m.x, hy0: m.y, hz0: m.z, charred: false, lamp: 0 };
  zones.set(m.id, z);
  if (m.kind === 'fire') { lightFire(z, m, n); return; }
  if (m.kind === 'beacon') {   // the cargo's signal smoke: a red-orange plume rising tall over the landing
    const near = Math.max(0.12, Math.min(1, (Math.hypot(camera.position.x - m.x, camera.position.z - m.z) - 10) / 25));   // thin smoke at the crate itself: the taker must see it
    for (let i = 0; i < Math.round(22 * near); i++) { const a = rnd(0, 6.283), r = rnd(0, z.r * 0.3); emit(SMOKE, { x: m.x + Math.cos(a) * r, y: m.y + rnd(0.1, 0.8), z: m.z + Math.sin(a) * r, vx: Math.cos(a) * rnd(0.3, 1), vy: rnd(1.5, 3), vz: Math.sin(a) * rnd(0.3, 1), drag: 1.2, rise: rnd(2.2, 3.6), wind: 0.35, life: rnd(4, 7), s0: rnd(0.8, 1.2), s1: rnd(3, 5), grow: 2.2, roll: rnd(0, 6.28), spin: rnd(-0.3, 0.3), c0: [1, 0.42, 0.22], c1: [0.9, 0.28, 0.14], op: rnd(0.75, 0.9), fin: 0.12, fout: 0.3, floor: m.y, frame: i % 3 }); }
    return;
  }
  layCanister(z, n); z.lamp = lampsAt(m.x, m.y + 1.8, m.z) * PUFF * 0.4 / Math.PI;   // 0.4: the mean of what falls on the sides of a puff
  if (z.t > 0.3) return;   // joined late: the screen is already standing, its body comes up at once (tickSmoke)
  // the ignition: a pop of smoke round the canister and a few sparks of the burning filler at its head
  for (let i = 0; i < 10; i++) { const a = rnd(0, 6.283), sp = rnd(1, 2.5); emit(SMOKE, { x: z.nx, y: z.ny, z: z.nz, vx: Math.cos(a) * sp, vy: rnd(0.4, 1.2), vz: Math.sin(a) * sp, drag: 2.5, rise: 0.3, wind: 0.3, life: rnd(1.2, 2), s0: 0.2, s1: rnd(0.9, 1.4), grow: 2.5, roll: rnd(0, 6.28), spin: rnd(-0.6, 0.6), c0: JET_C, c1: SMOKE_C0, op: 0.8, fin: 0.03, fout: 0.4, floor: z.y, frame: i % 3, zone: z }); }
  for (let i = 0; i < 7; i++) emit(FIRE, { x: z.nx, y: z.ny, z: z.nz, vx: z.hx * rnd(2, 4) + rnd(-1, 1), vy: rnd(1, 3), vz: z.hz * rnd(2, 4) + rnd(-1, 1), grav: -9.8, life: rnd(0.15, 0.35), s0: 0.03, s1: 0.05, c0: [4, 2.6, 1], c1: [2, 0.8, 0.2], fout: 0.3, frame: 2 });
}
// the napalm's patch laid: its cells (the server's; a disc of them from an older server), the canister on its side, and
// when it is fresh the burst — the pop, the whoomp of flame, the gobs flung out over the patch, the first black cloud
function lightFire(z, m, n) {
  const rel = Array.isArray(m.cells) && m.cells.length ? m.cells : discCells(z.r);
  z.cells = rel.map(([dx, dy, dz, on, off]) => { const d = Math.hypot(dx, dz); return { x: m.x + dx, y: m.y + dy, z: m.z + dz, on, off, w: Math.max(0, 1 - d / z.r), d, k: 0, fl: null, was: false, doused: false }; });
  layCanister(z, n, 'napalm');
  if (z.t > 2.8 && z.can) { charCan(z.can); z.charred = true; }
  const roof = onRoof(m.x, m.y, m.z);
  if (!roof) for (const c of [z.cells[0], ...z.cells.filter(c => c.d > 2 && c.d < 3.4)].slice(0, 5)) grassCut('scorch' + (burnt = (burnt + 1) % 32), c.x, c.z, c.d ? 1.3 : 2.4, SCORCH_LIFE * 1000);   // the grass burns away
  // the filler burning on the ground: as high as the ground, or as the nearest cell where the ground is not what burns (a roof, a bridge)
  layGlow(m.x, m.z, z.r, z.cells, (x, zz) => { let b = null, bd = 1e9; for (const c of z.cells) { const d = (c.x - x) ** 2 + (c.z - zz) ** 2; if (d < bd) { bd = d; b = c; } } const g = roof ? -1e9 : gnd(x, zz); return Math.abs(g - b.y) < 0.8 ? g : b.y; });
  if (z.t > 0.3) return;   // joined late: the burst is over, the patch burns on (tickFire)
  // the pop of ignition: a white flash and a wide glow
  emit(FIRE, { x: m.x, y: m.y + 0.5, z: m.z, life: 0.12, s0: 3, s1: 5, grow: 1, c0: [6, 4, 1.8], c1: [3, 1.3, 0.35], fout: 0, frame: 2 });
  emit(FIRE, { x: m.x, y: m.y + 1, z: m.z, life: 0.55, s0: 8, s1: 12, c0: [1.5, 0.6, 0.16], c1: [0.7, 0.18, 0.03], op: 0.5, fout: 0, frame: 2 });
  // the fireball: the filler blown up burning, a ball of petrol fire that swells, rolls up and chokes in its own black smoke
  put({ kind: BALL, x: m.x, y: m.y + 1.2, z: m.z, vy: 3.2, drag: 1.1, rise: 1.5, wind: 0.7, life: 2.6, s0: 6.4, s1: 9.4, grow: 1.4, f0: 0, f1: 31, fp: 0.72, mir: coin(), roll: rnd(-0.4, 0.4), spin: rnd(-0.1, 0.1), op: 0.98, fout: 0.45, under: 0.5 });
  for (let i = 0; i < 3; i++) put({ kind: BALL, x: m.x + rnd(-0.7, 0.7), y: m.y + rnd(0.9, 1.8), z: m.z + rnd(-0.7, 0.7), vx: rnd(-1.6, 1.6), vy: rnd(2, 4.5), vz: rnd(-1.6, 1.6), drag: 1.3, rise: 1.6, wind: 0.7, life: rnd(1.7, 2.4), s0: rnd(3.6, 4.6), s1: rnd(5.5, 7), f0: rnd(0, 4), f1: 31, fp: rnd(0.7, 0.9), mir: coin(), roll: rnd(-0.9, 0.9), spin: rnd(-0.3, 0.3), op: 0.95, fout: 0.45, under: 0.5 });
  // and low rolls of it thrown out over the ground
  for (let i = 0, n = 7, a0 = rnd(0, 6.283); i < n; i++) {
    const a = a0 + (i + rnd(-0.3, 0.3)) / n * 6.283, ca = Math.cos(a), sa = Math.sin(a), sp = rnd(4.5, 8);
    put({ kind: BALL, x: m.x + ca * 0.4, y: m.y + 0.7, z: m.z + sa * 0.4, vx: ca * sp, vy: rnd(0.4, 1.6), vz: sa * sp, drag: 2.6, rise: rnd(1.2, 2), wind: 0.8, life: rnd(1.3, 2), s0: rnd(2.4, 3.2), s1: rnd(3.6, 4.8), f0: rnd(0, 3), f1: 31, fp: rnd(0.75, 0.95), mir: coin(), roll: rnd(-0.6, 0.6), spin: rnd(-0.5, 0.5), op: 0.95, fout: 0.45, under: 0.6 });
  }
  // the gobs: burning filler flung out in arcs, each falling about where its cell will catch, dripping fire (stepGobs)
  const far = z.cells.filter(c => c.d > 0.8);
  for (let i = 0; i < 16 && far.length; i++) {
    const c = far[(Math.random() * far.length) | 0], tf = rnd(0.4, 0.8), over = i < 5 ? rnd(1.05, 1.3) : 1;
    GOBS.push({ x: m.x, y: m.y + 0.35, z: m.z, vx: (c.x - m.x) * over / tf, vy: 9.8 * tf / 2 + (c.y - m.y - 0.3) / tf, vz: (c.z - m.z) * over / tf, t: 0, tf, acc: 0, y1: c.y, s: rnd(0.35, 0.6) });
  }
  for (let i = 0; i < 26; i++) {   // hot drops, faster and smaller
    const [dx, dy, dz] = dir(false, 0.15), sp = rnd(5, 14);
    emit(FIRE, { x: m.x, y: m.y + 0.4, z: m.z, vx: dx * sp, vy: dy * sp + 1.5, vz: dz * sp, drag: 0.6, grav: -9.8, life: rnd(0.35, 0.9), len: rnd(0.2, 0.5), w: rnd(0.03, 0.06), c0: [5, 2.6, 0.9], c1: [2.6, 0.7, 0.12], fout: 0.6, frame: 3 });
  }
  glow.x = m.x; glow.y = m.y + 0.6; glow.z = m.z; glow.t = 0;   // the ignition lights the street for a moment (blastGlow)
}
const coin = () => (Math.random() < 0.5 ? -1 : 1), fr = () => (Math.random() < 0.5 ? 64 : 0) + rnd(0, FLAME_N);   // a mirror, a frame of one of the two loops of flame
/* the gobs of burning filler in the air: each drags a tail of flame and a thread of soot, and splashes into fire where it falls */
const GOBS = [];
function stepGobs(dt) {
  for (let i = GOBS.length - 1; i >= 0; i--) {
    const g = GOBS[i]; g.t += dt; g.vy -= 9.8 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
    for (g.acc += 42 * dt; g.acc >= 1; g.acc--) {
      const b = Math.random() * dt, s0 = g.s * rnd(0.7, 1.1);
      put({ kind: FLAME, x: g.x - g.vx * b, y: g.y - g.vy * b - s0 * 0.4, z: g.z - g.vz * b, vx: g.vx * 0.15, vy: g.vy * 0.15 + 0.3, vz: g.vz * 0.15, drag: 2, rise: 0.7, life: rnd(0.25, 0.45), s0, s1: s0 * 0.7, asp: rnd(1.5, 2), f0: fr(), f1: 0, mir: coin(), lx: -g.vx * 0.06, lz: -g.vz * 0.06, op: 1, fout: 0.25, heat: 1.7 });
    }
    if (g.t < g.tf && g.y > g.y1) continue;
    GOBS.splice(i, 1);
    for (let k = 0; k < 3; k++) { const h = rnd(1, 1.7); put({ kind: FLAME, x: g.x + rnd(-0.35, 0.35), y: g.y1 - 0.1, z: g.z + rnd(-0.35, 0.35), life: rnd(0.45, 0.8), s0: h * 0.7, s1: h, asp: rnd(1.2, 1.7), grow: 3, f0: fr(), mir: coin(), lx: rnd(-0.3, 0.3), lz: rnd(-0.3, 0.3), op: 1, fin: 0.05, fout: 0.35, floor: g.y1, heat: 1.9 }); }
    for (let k = 0; k < 4; k++) emit(FIRE, { x: g.x, y: g.y1 + 0.15, z: g.z, vx: rnd(-2.5, 2.5), vy: rnd(1.5, 4), vz: rnd(-2.5, 2.5), grav: -9.8, life: rnd(0.25, 0.5), len: rnd(0.1, 0.25), w: 0.03, c0: [4.5, 2.2, 0.7], c1: [2.2, 0.6, 0.1], fout: 0.5, frame: 3 });
  }
}
// a patch with no cells from its server: a disc of them, the spread by the distance
function discCells(r) {
  const out = [];
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    const dx = (i + j * 0.5) * NPM.step, dz = j * NPM.step * 0.866, d = Math.hypot(dx, dz); if (d > r * 0.9) continue;
    out.push([dx, 0, dz, Math.round(NPM.spreadMs * d / r), Math.round(NPM.durMs - NPM.dieMs * d / r)]);
  }
  return out;
}
const onRoof = (x, y, z) => { const b = buildingAt(x, z, y); return !!b && y > (b.y ?? gnd(x, z) + (b.top || 12)) - 0.6; };
const SOOT0 = [0.045, 0.04, 0.035], SOOT1 = [0.2, 0.19, 0.18];
// the smoke puts cells out ('fireOut' from the server, game.mjs douse): they go out at the server's new time, and the
// burning ones hiss off in steam at once (the patch may be gone by the time they are out)
function douseFire(m) {
  const z = zones.get(m.id); if (!z || !z.cells) return;
  for (const [i, off] of m.cells || []) {
    const c = z.cells[i]; if (!c || c.doused) continue;
    c.off = off; c.doused = true;
    if (c.was) { c.was = false; steam(c); }
  }
  z.dur = Math.max(...z.cells.map(c => c.off)) / 1000;
}
// the spent canisters lie a while after their screen is gone
const spent = [], SPENT_LIFE = 20;
function dropZone(id) {
  const z = zones.get(id); if (!z) return;
  zones.delete(id); z.fk = 0; z.core = null;   // its last puffs go with it
  if (z.cells) for (const c of z.cells) { c.k = 0; darkCell(c); }
  if (z.can) { if (z.kind === 'fire' && !z.charred) charCan(z.can); spent.push({ m: z.can, t: 0 }); z.can = null; }
}
const endZone = id => dropZone(id);
// the screen's shape now (the server's), and how far it has run out (fk 1 → 0 over the last FADE seconds)
function screenShape(z) {
  const c = smokeCore(z.r, z.t * 1000, z.dur * 1000);
  z.core = c; z.fk = Math.max(0, Math.min(1, (z.dur - z.t) / FADE));
  return c;
}
// the thinning of a running-out screen: the puffs past its shrinking edge fade
function screenMask(p) {
  const z = p.zone; if (!(z.fk > 0)) return 0;
  const rv = z.r * z.fk + 0.8, hv = SMK.height * (0.4 + 0.6 * z.fk) + 0.8;
  const rho = Math.hypot((p.x - z.x) / rv, (p.y - z.y) / hv, (p.z - z.z) / rv);
  return clamp((1.05 - rho) / 0.35) * clamp(z.fk * 4);
}
function tickSmoke(z, dt) {
  const c = screenShape(z); if (!c) return;
  const g = Math.min(1, z.t / GROW), grow = 1 - (1 - g) * (1 - g);
  if (z.t >= z.dur - FADE) return;   // spent: nothing more comes out, the screen thins (screenMask)
  // the jet out of the nozzle, along the canister and up
  z.acc += (z.t < 1.5 ? 36 : 11) * dt;
  while (z.acc >= 1) {
    z.acc--; const sp = rnd(3.5, 7) * (z.t < 1.5 ? 1 : 0.7), up = rnd(0.25, 0.7);
    emit(SMOKE, { x: z.nx, y: z.ny, z: z.nz, vx: (z.hx + rnd(-0.35, 0.35)) * sp, vy: up * sp, vz: (z.hz + rnd(-0.35, 0.35)) * sp, drag: 2.4, rise: rnd(0.2, 0.45), wind: 0.35, life: rnd(1.6, 2.8), s0: 0.14, s1: rnd(1.3, 2.3), grow: 2.2, roll: rnd(0, 6.28), spin: rnd(-0.8, 0.8), c0: JET_C, c1: SMOKE_C0, op: rnd(0.75, 0.9), fin: 0.04, fout: 0.45, floor: z.y, frame: (Math.random() * 3) | 0, zone: z });
  }
  // the body: kept at its count, each new billow somewhere inside the dome as wide as the screen is now; it swells in,
  // and while the screen grows it is pushed out just as far as the dome has still to go (the drag stops it there: a
  // throw of v goes v/drag metres), so the billows born small end up spread over the whole width; then it hangs, the
  // wind barely moving it
  const want = Math.round(SCREEN_N * (0.25 + 0.75 * grow)), rx = c.rc * 0.95 + 0.2, ry = c.hc * 0.78;
  const RX = z.r * 0.85 * 0.95 + 0.2, RY = SMK.height * 0.78, DR = 1.1;
  for (let k = 0, most = z.t > 0.3 && z.n < want * 0.5 ? 14 : 6; z.n < want && k < most; k++) {
    // the dome filled up to its crown, not heaped at its foot; and each third puff, a smaller one, along the foot of its edge:
    // there the smoke lies ragged on the ground, not cut off by a line
    const foot = Math.random() < 0.34, S = foot ? 0.7 : 1; let u, v, w, l;
    if (foot) { const a = rnd(0, 6.283), r = rnd(0.72, 1.04); u = Math.cos(a) * r; v = rnd(0, 0.32); w = Math.sin(a) * r; }
    else do { u = rnd(-1, 1); v = Math.sqrt(Math.random()); w = rnd(-1, 1); l = u * u + v * v + w * w; } while (l > 1);
    emit(SMOKE, { x: z.x + u * rx, y: z.y + 0.3 + v * ry, z: z.z + w * rx, vx: (u * (RX - rx) + rnd(-0.15, 0.15)) * DR, vy: v * (RY - ry) * DR, vz: (w * (RX - rx) + rnd(-0.15, 0.15)) * DR, drag: DR, rise: rnd(0.03, 0.12), wind: 0.12, life: Math.min(rnd(5, 8), z.dur - z.t + 0.2), s0: rnd(1.2, 1.8) * S, s1: rnd(3.8, 5.4) * S, grow: 3, roll: rnd(0, 6.28), spin: rnd(-0.12, 0.12), c0: SMOKE_C0, c1: SMOKE_C1, op: rnd(0.88, 1), fin: 0.6, fout: 0.75, floor: z.y, frame: (Math.random() * 3) | 0, zone: z, body: true });
    z.n++;
  }
  // wisps fraying off the top and drifting off with the wind
  if (z.t > 1) {
    z.acc2 += 3.5 * dt;
    while (z.acc2 >= 1) {
      z.acc2--; const a = rnd(0, 6.283), r = rnd(0, c.rc * 0.6);
      emit(SMOKE, { x: z.x + Math.cos(a) * r, y: z.y + c.hc * rnd(0.6, 0.85), z: z.z + Math.sin(a) * r, vy: rnd(0.2, 0.5), drag: 0.8, rise: rnd(0.35, 0.7), wind: 1, life: rnd(4, 6.5), s0: rnd(1.6, 2.2), s1: rnd(3.5, 5), grow: 2, roll: rnd(0, 6.28), spin: rnd(-0.2, 0.2), c0: SMOKE_C0, c1: SMOKE_C1, op: rnd(0.35, 0.5), fin: 0.8, fout: 0.35, floor: z.y, frame: (Math.random() * 3) | 0, zone: z });
    }
  }
}
/* the napalm's patch, cell by cell at the server's heat. Each burning cell holds three flames as long as it burns: a tall
   one (man-high and more in the heart, knee-high at the rim) and two low ones that close the gaps between them at the
   ground. They breathe, bend with the gusts and lean into the heart, as a pool of fire draws the air in from all sides.
   Off the top roll burning puffs that turn to black soot, embers fly up and swirl; the soot climbs in a column, lit
   from below. A cell burnt out smoulders a moment, one the smoke put out hisses off in steam. The canister's thermite
   spits white sparks for the first seconds. */
const LIT = [];
function lightCell(c, z) {
  const a = Math.atan2(c.z - z.z, c.x - z.x), tall = 1.15 + 2.5 * c.w ** 1.15;
  c.fl = [];
  for (let i = 0; i < 3; i++) {
    const big = i === 0, r = big ? rnd(0, 0.25) : rnd(0.3, 0.65), b = rnd(0, 6.283), h = big ? tall * rnd(0.85, 1.25) : rnd(0.8, 1.3) * (0.8 + 0.7 * c.w), w = big ? rnd(0.95, 1.2) * h ** 0.62 : rnd(1.2, 1.6);
    const p = put({ kind: FLAME, x: c.x + Math.cos(b) * r, y: c.y - 0.06 * h, z: c.z + Math.sin(b) * r, w: 0.01, h: 0.01, f: fr(), mir: coin(), floor: c.y, heat: big ? 1.6 : 1.3 });
    if (p) c.fl.push({ p, h, w, ph: rnd(0, 6.283), sp: rnd(30, 38) / Math.sqrt(h / 1.4), w1: rnd(3, 5), w2: rnd(7, 11), inx: -Math.cos(a) * 0.3 * (1 - c.w), inz: -Math.sin(a) * 0.3 * (1 - c.w) });
  }
}
function darkCell(c) { if (c.fl) { for (const q of c.fl) dropFlame(q.p); c.fl = null; } }
function tickFire(z, dt) {
  const ms = z.t * 1000, gx = 0.13 + 0.1 * Math.sin(clock * 1.1) + 0.06 * Math.sin(clock * 2.7 + 1), gz = 0.05 + 0.09 * Math.sin(clock * 0.9 + 2) + 0.05 * Math.sin(clock * 2.2); let sum = 0, sx = 0, sy = 0, sz = 0;
  LIT.length = 0;
  for (const c of z.cells) {
    const k = c.k = fireHeat(c, ms);
    if (!k) { darkCell(c); if (c.was) { c.was = false; smoulder(c); } continue; }
    if (!c.doused) c.was = true; sum += k; sx += c.x * k; sy += c.y * k; sz += c.z * k; LIT.push(c);
    if (!c.fl) lightCell(c, z);
    const up = 0.3 + 0.7 * k;
    for (const q of c.fl) {   // a cell catching or dying lower: its flames shrink and are eaten from their edges
      const p = q.p, br = 1 + 0.15 * Math.sin(clock * q.w1 + q.ph) + 0.09 * Math.sin(clock * q.w2 + q.ph * 2);
      p.h = q.h * up * br; p.w = q.w * (0.6 + 0.4 * k) * (1.06 - 0.06 * br); p.op = 1 - 0.5 * (1 - k) ** 1.5;
      p.lx = gx + q.inx + 0.1 * Math.sin(clock * 1.7 + q.ph); p.lz = gz + q.inz + 0.1 * Math.cos(clock * 1.4 + q.ph);
      p.f = turn(p.f, q.sp * dt);
    }
  }
  z.heat = sum / z.cells.length;
  if (sum) { z.hx0 = sx / sum; z.hy0 = sy / sum; z.hz0 = sz / sum; }
  if (LIT.length) {
    const hot = Math.min(1, z.heat * 1.6);
    for (z.acc += 20 * hot * dt; z.acc >= 1; z.acc--) {   // the embers, carried up by the draught
      const c = LIT[(Math.random() * LIT.length) | 0];
      emit(FIRE, { x: c.x + rnd(-0.6, 0.6), y: c.y + rnd(0.3, 1.4), z: c.z + rnd(-0.6, 0.6), vx: rnd(-1.4, 1.4), vy: rnd(1.5, 4.5), vz: rnd(-1.4, 1.4), drag: 0.9, rise: rnd(1.2, 2.8), wind: rnd(0.8, 2.2), life: rnd(0.7, 2.2), s0: rnd(0.035, 0.06), s1: 0.02, grow: 1, c0: [5, 2.2, 0.55], c1: [2.4, 0.5, 0.06], fout: 0.7, frame: 2 });
    }
    for (z.acc4 += 5 * hot * dt; z.acc4 >= 1; z.acc4--) {   // the burning puffs that roll off the top and choke
      const c = LIT[(Math.random() * LIT.length) | 0], top = 1.5 + 1.9 * c.w; if (c.w < 0.3) continue;
      put({ kind: BALL, x: c.x * 0.7 + z.hx0 * 0.3, y: c.y + top * rnd(0.9, 1.15), z: c.z * 0.7 + z.hz0 * 0.3, vx: rnd(-0.4, 0.4), vy: rnd(1.6, 2.8), vz: rnd(-0.4, 0.4), drag: 0.8, rise: 2.2, wind: 0.7, life: rnd(1.1, 1.7), s0: rnd(1.1, 1.6), s1: rnd(2.2, 3.2), f0: rnd(11, 14), f1: 31, mir: coin(), roll: rnd(-0.8, 0.8), spin: rnd(-0.8, 0.8), op: 0.75, fin: 0.25, fout: 0.4, heat: 0.9, under: 0.7 });
    }
    for (z.acc2 += (z.t < 2.5 ? 9 : 7) * hot * dt; z.acc2 >= 1; z.acc2--) {   // the soot: a black column that swells, leans with the wind and thins
      const c = LIT[(Math.random() * LIT.length) | 0], top = 1.3 + 2 * c.w;
      put({ kind: BALL, x: c.x * 0.6 + z.hx0 * 0.4 + rnd(-0.3, 0.3), y: c.y + top * rnd(0.9, 1.3), z: c.z * 0.6 + z.hz0 * 0.4 + rnd(-0.3, 0.3), vx: rnd(-0.3, 0.3), vy: rnd(1.4, 2.4), vz: rnd(-0.3, 0.3), drag: 0.7, rise: rnd(1.8, 2.6), wind: 1, life: rnd(3, 4.6), s0: rnd(1.1, 1.5), s1: rnd(4, 5.6), grow: 1.5, f0: rnd(17, 21), f1: 31, mir: coin(), roll: rnd(-0.9, 0.9), spin: rnd(-0.35, 0.35), op: 0.85, fin: 0.3, fout: 0.35, heat: 0, under: 1 });
    }
  }
  if (z.can && !z.charred) {
    if (z.t < 2.8) {   // the thermite at the canister's head: a jet of white sparks and a white-hot glow
      z.acc3 += 34 * dt;
      while (z.acc3 >= 1) {
        z.acc3--; const sp = rnd(2.5, 6);
        emit(FIRE, { x: z.nx, y: z.ny, z: z.nz, vx: (z.hx + rnd(-0.6, 0.6)) * sp, vy: rnd(1.5, 5), vz: (z.hz + rnd(-0.6, 0.6)) * sp, grav: -9.8, drag: 0.6, life: rnd(0.25, 0.6), len: rnd(0.12, 0.3), w: 0.025, c0: [6, 5, 3.8], c1: [3.5, 1.6, 0.4], fout: 0.5, frame: 3 });
      }
      if (Math.random() < dt * 22) emit(FIRE, { x: z.nx, y: z.ny, z: z.nz, life: 0.1, s0: rnd(0.5, 0.8), s1: rnd(0.8, 1.1), grow: 1, c0: [6, 5.2, 4.2], c1: [4, 2.6, 1.2], op: 0.8, fout: 0.2, frame: 2 });
    } else { charCan(z.can); z.charred = true; }
  }
}
// a cell burnt out: a wisp of grey smoke off the embers
function smoulder(c) {
  for (let i = 0; i < 2; i++) emit(SMOKE, { x: c.x + rnd(-0.4, 0.4), y: c.y + 0.15, z: c.z + rnd(-0.4, 0.4), vy: rnd(0.4, 0.9), drag: 1, rise: rnd(0.6, 1.1), wind: 0.9, life: rnd(2.5, 4.5), s0: 0.4, s1: rnd(1.8, 2.8), grow: 1.5, roll: rnd(0, 6.28), spin: rnd(-0.4, 0.4), c0: [0.16, 0.155, 0.15], c1: [0.34, 0.335, 0.33], op: 0.3, fin: 0.7, fout: 0.3, floor: c.y, frame: (Math.random() * 3) | 0 });
}
// a cell the smoke put out: puffs of white steam, a last couple of sparks
function steam(c) {
  for (let i = 0; i < 3; i++) emit(SMOKE, { x: c.x + rnd(-0.4, 0.4), y: c.y + 0.25, z: c.z + rnd(-0.4, 0.4), vx: rnd(-0.4, 0.4), vy: rnd(1.5, 3), vz: rnd(-0.4, 0.4), drag: 1.5, rise: rnd(0.9, 1.4), wind: 0.6, life: rnd(1.4, 2.4), s0: 0.4, s1: rnd(1.5, 2.3), grow: 2.2, roll: rnd(0, 6.28), spin: rnd(-0.6, 0.6), c0: [0.96, 0.96, 0.95], c1: [0.86, 0.86, 0.85], op: 0.6, fin: 0.05, fout: 0.4, floor: c.y, frame: i % 3 });
  for (let i = 0; i < 2; i++) emit(FIRE, { x: c.x, y: c.y + 0.1, z: c.z, vx: rnd(-1, 1), vy: rnd(1.5, 3), vz: rnd(-1, 1), grav: -9.8, life: rnd(0.2, 0.4), s0: 0.04, s1: 0.06, c0: [4, 2.6, 1], c1: [2, 0.8, 0.2], fout: 0.3, frame: 2 });
}
/* ---------- the burning bodies ----------
   A body standing in a burning cell of a patch its thrower's fire burns (the teammates of the thrower do not: spared)
   catches: flames lick up its legs and body, a wisp of soot off it, while it stands in the fire — and the napalm sticks:
   out of the fire it burns on, lower, for the server's NAPALM.stickMs, unless the water or a smoke puts it out ('burnOut',
   quench: a puff of steam). A body gone from the list (dead, in a car) goes out quickly. mp.js gives the bodies every
   frame: { id, x, y (the feet), z, h (the height) }. */
const burning = new Map();
function burnBodies(list, dt, spared) {
  if (!zones.size && !burning.size) return;
  for (const s of burning.values()) s.seen = s.in = false;
  for (const b of list) {
    let k = 0;
    for (const z of zones.values()) {
      if (z.kind !== 'fire' || !z.cells || (spared && spared(z.by, b.id))) continue;
      if ((b.x - z.x) ** 2 + (b.z - z.z) ** 2 > (z.r + 1) ** 2) continue;
      k = Math.max(k, fireUnder(z.cells, z.t * 1000, b.x, b.y, b.z));
    }
    let s = burning.get(b.id);
    if (k >= NPM.hot) { if (!s) burning.set(b.id, s = { t: 0, fl: null, px: b.x, pz: b.z, vx: 0, vz: 0 }); s.t = NPM.stickMs / 1000; s.in = true; }
    if (s) { s.x = b.x; s.y = b.y; s.z = b.z; s.h = b.h || 1.7; s.seen = true; }
  }
  for (const [id, s] of burning) {
    if (!s.seen) s.t = Math.min(s.t, 0.3);
    s.t -= dt; if (s.t <= 0) { darkBody(s); burning.delete(id); continue; }
    const f = Math.min(1, s.t / 0.5) * (s.in ? 1 : 0.8);   // lower once out of the fire, dying down at the end
    if (!s.fl) lightBody(s);
    const e = Math.min(1, dt * 8), idt = dt > 0 ? 1 / dt : 0;   // the flames stream back off a running body
    s.vx += (Math.max(-9, Math.min(9, (s.x - s.px) * idt)) - s.vx) * e; s.vz += (Math.max(-9, Math.min(9, (s.z - s.pz) * idt)) - s.vz) * e; s.px = s.x; s.pz = s.z;
    for (const q of s.fl) {
      const p = q.p, br = 1 + 0.2 * Math.sin(clock * q.w1 + q.ph);
      p.x = s.x + q.dx; p.y = s.y + q.dy * s.h; p.z = s.z + q.dz; p.h = q.h * (0.35 + 0.65 * f) * br; p.w = q.w * (0.6 + 0.4 * f); p.op = 1 - 0.45 * (1 - f);
      p.lx = 0.08 - s.vx * 0.13 + 0.12 * Math.sin(clock * 3 + q.ph); p.lz = 0.04 - s.vz * 0.13 + 0.12 * Math.cos(clock * 2.6 + q.ph);
      p.f = turn(p.f, q.sp * dt);
    }
    if (Math.random() < 9 * f * dt) emit(FIRE, { x: s.x + rnd(-0.25, 0.25), y: s.y + rnd(0.3, 1.5), z: s.z + rnd(-0.25, 0.25), vx: rnd(-0.6, 0.6), vy: rnd(1, 2.5), vz: rnd(-0.6, 0.6), drag: 1, rise: 1.8, wind: 1, life: rnd(0.5, 1.3), s0: 0.04, s1: 0.02, c0: [5, 2.2, 0.55], c1: [2.4, 0.5, 0.06], fout: 0.7, frame: 2 });   // its embers
    if (Math.random() < 5 * f * dt) put({ kind: BALL, x: s.x, y: s.y + s.h * rnd(0.9, 1.15), z: s.z, vx: s.vx * 0.2, vy: rnd(0.8, 1.6), vz: s.vz * 0.2, drag: 1.2, rise: 1.5, wind: 0.9, life: rnd(1.3, 2.2), s0: 0.6, s1: rnd(1.6, 2.4), f0: rnd(16, 20), f1: 31, mir: coin(), roll: rnd(-0.9, 0.9), spin: rnd(-0.5, 0.5), op: 0.6, fin: 0.12, fout: 0.3, heat: 0, under: 0.8 });
  }
}
// the flames of a burning body: up the legs, the back and the arms, over the head
function lightBody(s) {
  s.fl = []; s.px = s.x; s.pz = s.z; s.vx = s.vz = 0;
  for (const [dy, r, h, w] of [[0, 0.2, 1.15, 0.62], [0.03, 0.22, 1.05, 0.6], [0.28, 0.2, 1.15, 0.68], [0.4, 0.24, 1.05, 0.62], [0.52, 0.2, 1.25, 0.72], [0.64, 0.25, 1, 0.58], [0.78, 0.08, 1.2, 0.62]]) {
    const a = rnd(0, 6.283), p = put({ kind: FLAME, x: s.x, y: s.y, z: s.z, w: 0.01, h: 0.01, f: fr(), mir: coin(), floor: s.y - 0.3, heat: 1 });
    if (p) s.fl.push({ p, dx: Math.cos(a) * r, dy, dz: Math.sin(a) * r, h: h * rnd(0.9, 1.15), w, ph: rnd(0, 6.283), w1: rnd(5, 9), sp: rnd(40, 52) });
  }
}
function darkBody(s) { if (s.fl) { for (const q of s.fl) dropFlame(q.p); s.fl = null; } }
// the server put a burning body out (the water, a smoke): the flames go in a puff of steam
function quench(id) {
  const s = burning.get(id); if (!s) return null;
  darkBody(s); burning.delete(id);
  steam({ x: s.x, y: s.y + 0.6, z: s.z }); steam({ x: s.x, y: s.y + 1.1, z: s.z });
  return s;
}
/* ---------- the veil: inside a smoke screen ----------
   Three big billows of the smoke's own atlas, lit by the scene like the rest of it, ride on the camera half a metre, a
   metre and two metres ahead, turning slowly against each other; their dense middles cover the whole view. They thicken as the
   camera goes into a screen's core (a little past its edge already) and thin as it comes out or the screen runs out.
   They sit behind the arms in hand (drawn over everything, viewmodel.js), so the gun and the grenade stay in sight. */
const VEIL = cloud(bentQuad(), smokeMat, 3, 3), VEIL_D = [2, 1, 0.5];   // the far one first
scene.remove(VEIL.mesh); camera.add(VEIL.mesh);
let veil = 0;
function veilTarget() {
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  let v = 0;
  for (const z of zones.values()) {
    const c = z.kind === 'smoke' && z.core; if (!c || cy < z.y - 0.5) continue;
    const rho = Math.hypot((cx - z.x) / (c.rc + 0.7), (cy - z.y) / (c.hc + 0.7), (cz - z.z) / (c.rc + 0.7));
    const k = clamp((1 - rho) / 0.55); v = Math.max(v, k * k * (3 - 2 * k));
  }
  return v;
}
function drawVeil(dt) {
  const want = veilTarget(); veil += (want - veil) * Math.min(1, dt * (want > veil ? 5 : 3));
  const mesh = VEIL.mesh;
  if (veil < 0.01) { veil = 0; mesh.count = 0; return; }
  const diag = Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect), col = mesh.instanceColor.array, ap = VEIL.aP.array;
  for (let i = 0; i < 3; i++) {
    const d = VEIL_D[i], s = 4.8 * d * diag, sw = clock * (0.07 + 0.02 * i);
    PV.set(Math.sin(sw * 1.3 + i) * 0.12 * d, Math.cos(sw + i * 2) * 0.08 * d, -d);
    QR.setFromAxisAngle(ZA, (i & 1 ? -1 : 1) * clock * (0.04 + 0.01 * i) + i * 1.7); PS.set(s, s, s);
    M.compose(PV, QR, PS); mesh.setMatrixAt(i, M);
    col[i * 3] = SMOKE_C0[0]; col[i * 3 + 1] = SMOKE_C0[1]; col[i * 3 + 2] = SMOKE_C0[2];
    ap[i * 4] = veil * 0.85; ap[i * 4 + 1] = 0; ap[i * 4 + 2] = (i & 1) * 0.5; ap[i * 4 + 3] = 0.5 - (i >> 1) * 0.5;
  }
  mesh.count = 3; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; VEIL.aP.needsUpdate = true;
}
function tickZones(dt) {
  let lit = null, ld = 1e9;
  const now = performance.now();
  for (const [id, z] of zones) {
    z.t = (now - z.born) / 1000;
    if (z.t >= z.dur) { dropZone(id); continue; }
    if (z.kind === 'smoke') { tickSmoke(z, dt); continue; }
    const fade = Math.min(1, z.t * 3) * Math.min(1, (z.dur - z.t) / 1.5 + 0.15);   // breathes in, dies out
    if (z.kind === 'beacon') {   // the cargo's signal plume: red-orange smoke climbing tall, seen across the city
      const near = Math.max(0.12, Math.min(1, (Math.hypot(camera.position.x - z.x, camera.position.z - z.z) - 10) / 25));   // up close the smoke thins: the crate stays visible to its taker
      z.acc += (z.t < 2 ? 40 : 14) * fade * near * dt;
      while (z.acc >= 1) {
        z.acc--; const a = rnd(0, 6.283), r = rnd(0, z.r * 0.25);
        emit(SMOKE, { x: z.x + Math.cos(a) * r, y: z.y + rnd(0.1, 0.6), z: z.z + Math.sin(a) * r, vx: Math.cos(a) * rnd(0.2, 0.8), vy: rnd(1.5, 3), vz: Math.sin(a) * rnd(0.2, 0.8), drag: 1.2, rise: rnd(2.2, 3.6), wind: 0.35, life: rnd(5, 8), s0: rnd(0.7, 1.1), s1: rnd(3.5, 6), grow: 2.2, roll: rnd(0, 6.28), spin: rnd(-0.3, 0.3), c0: [1, 0.42, 0.22], c1: [0.9, 0.28, 0.14], op: rnd(0.75, 0.9), fin: 0.12, fout: 0.3, floor: z.y, frame: (Math.random() * 3) | 0 });
      }
      if (Math.random() < dt * 5) emit(FIRE, { x: z.x + rnd(-0.4, 0.4), y: z.y + 0.3, z: z.z + rnd(-0.4, 0.4), vy: rnd(2, 4), life: rnd(0.3, 0.6), s0: 0.05, s1: 0.1, c0: [4, 2.2, 0.8], c1: [2, 0.7, 0.2], fout: 0.3, frame: 2 });   // the embers the bloom takes
      continue;
    }
    tickFire(z, dt);
    const d = z.heat > 0 ? camera.position.distanceTo(V.set(z.hx0, z.hy0 + 1, z.hz0)) : 1e9;   // the nearest patch takes the flickering light
    if (d < ld) { ld = d; lit = z; }
  }
  if (lit) {   // at the heart of the burning cells, as bright as the patch burns; whiter while the thermite flares
    const th = lit.t < 2.8 && !lit.charred ? 1 - lit.t / 2.8 : 0;
    const fl = 0.8 + 0.1 * Math.sin(clock * 11.3) + 0.09 * Math.sin(clock * 17.9 + 1) + 0.07 * Math.sin(clock * 29 + 2) + 0.06 * Math.sin(clock * 4.1);   // the flicker, and the shadows of the light swaying with it
    fireLight.position.set(lit.hx0 + 0.25 * Math.sin(clock * 7.3), lit.hy0 + 2.3 + 0.25 * Math.sin(clock * 9.1 + 1), lit.hz0 + 0.25 * Math.cos(clock * 6.1)); fireLight.color.setRGB(1, 0.45 + 0.3 * th, 0.13 + 0.4 * th);
    fireLight.intensity = 130 * fl * Math.min(1, 0.25 + lit.heat * 1.5) + 14 * th;
    HAZE.x = lit.hx0; HAZE.y = lit.hy0 + 2.6; HAZE.z = lit.hz0; HAZE.r = lit.r + 1.2;
  }
  else fireLight.intensity = 0;
  HAZE.k += ((lit ? Math.min(1, lit.heat * 1.6) : 0) - HAZE.k) * Math.min(1, dt * 2.5);
  for (let i = spent.length - 1; i >= 0; i--) { const c = spent[i]; if ((c.t += dt) > SPENT_LIFE) { scene.remove(c.m); spent.splice(i, 1); } }
  stepGobs(dt); drawVeil(dt); fillSmoke();
}
// the light in the smoke at this hour: the colours of the clouds and a part of the sun
function smokeLight() {
  const su = sky && sky.material && sky.material.uniforms; if (!su || !su.uCloudLit) return;
  const a = su.uCloudLit.value, b = su.uCloudDark.value, s = U.sunCol.value, c = v => v.isColor ? [v.r, v.g, v.b] : [v.x, v.y, v.z];
  SMK_LIT.value.fromArray(c(a)); SMK_DARK.value.fromArray(c(b)); V.set(s.r, s.g, s.b); SMK_LIT.value.addScaledVector(V, 0.3); SMK_DARK.value.addScaledVector(V, 0.2);
}
// the body of the screens for the shaders (src/render/smoke-fog.mjs), in the colours the puffs have now
const PUFF = 0.66;   // what a puff gives back of the light on it: the mean of its picture times SMOKE_C0 … SMOKE_C1
function fillSmoke() {
  const t = U.smoke.value; smokeFill(t, smokeCores(), camera.position); const n = t[3]; if (!n) return;
  const h = hemi.intensity / Math.PI / 2, s = hemi.color, g = hemi.groundColor;
  V.set(s.r + g.r, s.g + g.g, s.b + g.b).multiplyScalar(h).add(SMK_LIT.value).multiplyScalar(PUFF).toArray(t, 0); t[3] = n;
  V.set(s.r + g.r, s.g + g.g, s.b + g.b).multiplyScalar(h).add(SMK_DARK.value).multiplyScalar(PUFF).toArray(t, 4); t[7] = clock % 600;
  U.sunDir.value.toArray(t, 8);
}
// the screens now, for the page's own judgements: whether a sight line is blind (the name tags, mp.js — the bots of the
// server judge theirs by the same smokeCore), how deep the camera is in one (the sounds), and where they lie (the map)
function smokeCores() {
  const out = [];
  for (const z of zones.values()) if (z.kind === 'smoke' && z.core) out.push({ x: z.x, y: z.y, z: z.z, rc: z.core.rc, hc: z.core.hc, lamp: z.lamp });
  return out;
}
const smokeHides = (a, b, cores = smokeCores()) => cores.length > 0 && smokeDepth(cores, a, b) >= SMK.hide;
const liveZones = () => [...zones.values()].map(z => ({ kind: z.kind, x: z.x, z: z.z, r: z.kind === 'smoke' ? (z.core ? z.core.rc / 0.85 : 0) : z.r, t: z.t, n: z.n, cells: z.cells ? z.cells.filter(c => c.was).map(c => ({ x: c.x, z: c.z })) : null }));
// how a napalm's patch burns now, for its sound (mp.js): the mean heat of its cells and where its heart is; null when out
const fireNow = id => { const z = zones.get(id); return z && z.kind === 'fire' ? { k: z.heat, x: z.hx0, y: z.hy0, z: z.hz0 } : null; };
const inSmoke = () => veil;
/* ---------- the frame ---------- */
function stepCloud(sys, dt) {
  const L = sys.list;
  for (let i = L.length - 1; i >= 0; i--) {
    const p = L[i]; p.t += dt;
    if (p.t >= p.life) { L.splice(i, 1); sys.free.push(p); if (p.body && p.zone) p.zone.n--; p.zone = null; continue; }
    if (p.drag) {   // the air takes the particle: towards its climb and the wind (which takes hold as the burst slows)
      const e = Math.exp(-p.drag * dt), wk = p.wind * Math.min(1, p.t / 1.5), tx = WIND[0] * wk, tz = WIND[1] * wk;
      p.vx = tx + (p.vx - tx) * e; p.vy = p.rise + (p.vy - p.rise) * e; p.vz = tz + (p.vz - tz) * e;
    }
    // Ballistic drops meet the rings scheduled by foot-splash.mjs at the
    // same point even when the frame is long. Use the mid-step velocity.
    if (p.drop && !p.drag) p.y -= 0.5 * p.grav * dt * dt;
    p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.roll += p.spin * dt;
    if (p.drop && p.vy < 0 && p.y < p.floor) { p.life = p.t; continue; }   // a drop back in the water
    if (p.clod) {
      if (p.trail && p.t < 0.7 && (p.tt -= dt) <= 0 && sys.free.length) {   // a wisp of dust behind it (only from the spare particles: none is taken away mid-loop)
        p.tt = p.trail;
        emit(sys, { x: p.x, y: p.y, z: p.z, vx: p.vx * 0.1, vy: p.vy * 0.1, vz: p.vz * 0.1, drag: 2, rise: 0.2, wind: 1, life: rnd(0.6, 1.1), s0: 0.12, s1: rnd(0.5, 0.8), roll: rnd(0, 6.28), c0: p.dust, c1: p.dust, op: 0.35, fin: 0.05, fout: 0.2, frame: (Math.random() * 3) | 0 });
      }
      const g = (p.roof && buildingAt(p.x, p.z, p.y) ? p.roof : gnd(p.x, p.z)) + p.s0 * 0.4;
      if (p.y < g && p.vy < 0) {   // down: it lies a moment and is gone
        if (p.vy < -4 && sys.free.length) emit(sys, { x: p.x, y: g, z: p.z, vy: 0.4, drag: 2, rise: 0.15, life: rnd(0.5, 0.8), s0: 0.15, s1: 0.6, roll: rnd(0, 6.28), c0: p.dust, c1: p.dust, op: 0.3, fout: 0.2, frame: (Math.random() * 3) | 0 });
        p.y = g; p.vx = p.vy = p.vz = 0; p.grav = 0; p.spin = 0; p.trail = 0; p.drag = 0; p.life = p.t + 1.2;
      }
    }
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), QR = new THREE.Quaternion(), QI = new THREE.Quaternion(), PV = new THREE.Vector3(), PS = new THREE.Vector3(), ZA = new THREE.Vector3(0, 0, 1);
function drawCloud(sys, sort) {
  const L = sys.list, mesh = sys.mesh, n = L.length;
  if (!n && !mesh.count) return;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  if (sort && n > 1) { for (const p of L) p.d = (p.x - cx) ** 2 + (p.y - cy) ** 2 + (p.z - cz) ** 2; L.sort((a, b) => b.d - a.d); }   // the far ones first: the near smoke covers them
  const col = mesh.instanceColor.array, ap = sys.aP.array;
  QI.copy(camera.quaternion).invert();
  for (let i = 0; i < n; i++) {
    const p = L[i], k = p.t / p.life;
    let a = p.op * (p.fin ? Math.min(1, p.t / p.fin) : 1);
    if (k > p.fout) { const f = (k - p.fout) / (1 - p.fout); a *= 1 - f * f * (3 - 2 * f); }
    if (p.zone && p.zone.fk < 1) a *= screenMask(p);   // a smoke screen running out thins from its edge in
    const m = k ** 0.35, c0 = p.c0, c1 = p.c1;
    col[i * 3] = c0[0] + (c1[0] - c0[0]) * m; col[i * 3 + 1] = c0[1] + (c1[1] - c0[1]) * m; col[i * 3 + 2] = c0[2] + (c1[2] - c0[2]) * m;
    const h = p.heat * Math.max(0, 1 - p.t / p.heatT) ** 2;
    const cell = sys.uv[p.frame];
    ap[i * 4] = a; ap[i * 4 + 1] = h; ap[i * 4 + 2] = cell[0]; ap[i * 4 + 3] = cell[1];
    if (p.len) {   // a streak: along its flight as the camera sees it, its head at the particle
      const sp = Math.hypot(p.vx, p.vy, p.vz) || 1;
      PV.set(p.vx, p.vy, p.vz).applyQuaternion(QI);
      const fs = Math.hypot(PV.x, PV.y) / sp, g = p.s0 + (p.s1 - p.s0) * k, w = p.w * g, l = p.len * g * fs + w;
      if (sort) { const dd = Math.sqrt(p.d); if (dd < 0.4 + l) ap[i * 4] *= clamp((dd - 0.4) / l); }
      QR.setFromAxisAngle(ZA, Math.atan2(PV.y, PV.x)); Q.copy(camera.quaternion).multiply(QR);
      PS.set(l, w, 1); PV.set(p.x - p.vx / sp * l * 0.5, p.y - p.vy / sp * l * 0.5, p.z - p.vz / sp * l * 0.5);
    } else {
      let s = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) ** p.grow), y = p.y;
      if (y < p.floor + s * p.sy * 0.28) y = p.floor + s * p.sy * 0.28;   // a puff does not sink into the ground it rolls on
      if (sort) { const dd = Math.sqrt(p.d); if (dd < 0.35 + 0.45 * s) ap[i * 4] *= clamp((dd - 0.35) / (0.45 * s)); }   // a puff the camera walks into melts away instead of cutting the near plane
      QR.setFromAxisAngle(ZA, p.roll); Q.copy(camera.quaternion).multiply(QR); PS.set(s, s * p.sy, s); PV.set(p.x, y, p.z);
    }
    M.compose(PV, Q, PS); mesh.setMatrixAt(i, M);
  }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; sys.aP.needsUpdate = true;
}
function tickNades(dt) {
  clock += dt; AIM_U.uT.value = clock;
  for (const [id, n] of list) {
    // the server's step, by the clock: as many as the time holds (a stall of more than a few seconds is dropped, the copy
    // goes at 4 s anyway); each touch clinks (mp.js) and a plunge splashes
    n.acc += dt;
    for (let s = 0; n.acc >= NADE_STEP && s < 150 && !n.hit; s++) {
      n.prev = n.p; stepNade(n, NADE_STEP); n.acc -= NADE_STEP; glassThrough(n.prev, n.p);   // through a window: the pane goes (glass.js)
      if (n.impact && n.touch) { n.hit = true; n.prev = n.p; n.acc = 0; break; }   // the round struck: it waits there for the server's blast (or dud)
      const b = n.bounce; if (!b) continue;
      if (bounceCb) bounceCb(n.p, b);
      if (b.kind === 'water') splash(n.p[0], waterTop(n.p[0], n.p[2], n.ws), n.p[2], b.sp);
    }
    if (n.acc >= NADE_STEP) n.acc = 0;
    n.age += dt;
    if (n.impact) {   // the RG-6's round: nose along its flight, no tumble, no fuse; gone if the server's word got lost
      if (n.dud == null) {
        const a = n.acc / NADE_STEP, q = n.prev, P = n.p, k = n.off ? Math.max(0, 1 - n.age / 0.12) ** 2 : 0;
        TP[0] = q[0] + (P[0] - q[0]) * a + (k ? n.off[0] * k : 0); TP[1] = q[1] + (P[1] - q[1]) * a + (k ? n.off[1] * k : 0); TP[2] = q[2] + (P[2] - q[2]) * a + (k ? n.off[2] * k : 0);
        n.mesh.position.set(TP[0], TP[1], TP[2]);
        if (!n.hit && Math.hypot(n.v[0], n.v[1], n.v[2]) > 1) n.mesh.quaternion.setFromUnitVectors(ZF, V.set(n.v[0], n.v[1], n.v[2]).normalize());
        if (n.hit) n.ta = 0;   // the streak goes out with the strike
        drawTrail(n, dt, TP);
      } else if (n.trail) { freeTrail(n.trail); n.trail = null; }
      if (n.hit && n.hitAt == null) n.hitAt = n.age;
      const lost = n.dud == null ? n.age > KIND.gl.fuse + 1.5 || (n.hitAt != null && n.age - n.hitAt > 1.5) : n.age - n.dud > 6;   // a dud lies a few seconds
      if (lost) { scene.remove(n.mesh); freeTrail(n.trail); list.delete(id); }
      continue;
    }
    const a = n.acc / NADE_STEP, q = n.prev, P = n.p, ix = q[0] + (P[0] - q[0]) * a, iy = q[1] + (P[1] - q[1]) * a, iz = q[2] + (P[2] - q[2]) * a;   // drawn between its last two steps
    const k = n.off ? Math.max(0, 1 - n.age / 0.12) ** 2 : 0, rest = n.on ? FLY_LOW : FLY_LOW * Math.min(1, n.age * 4);
    n.mesh.position.set(ix + (k ? n.off[0] * k : 0), iy - rest + (k ? n.off[1] * k : 0), iz + (k ? n.off[2] * k : 0));
    // its spin is the physics' own once it has touched something (n.s: the speed the spin would roll at, so a rolling
    // grenade turns as far as it goes and one that skidded off a wall flies on spinning); before that, end over end
    // about the level axis across its way, as the hand let it go
    const sp = n.s, sl = Math.hypot(sp[0], sp[1], sp[2]), vh = Math.hypot(n.v[0], n.v[2]);
    if (sl > 0.05) n.mesh.quaternion.premultiply(QT.setFromAxisAngle(TA.set(sp[0] / sl, sp[1] / sl, sp[2] / sl), sl / ROLL_R * dt));
    else if (vh > 0.03 && !n.on && !n.wet) { n.mesh.quaternion.premultiply(QT.setFromAxisAngle(TA.set(n.v[2] / vh, 0, -n.v[0] / vh), n.w * dt)); n.w *= Math.exp(-dt * 0.5); }
    TP[0] = ix; TP[1] = iy; TP[2] = iz; drawTrail(n, dt, TP);
    if (n.age < 2.5 && !n.wet && (n.fz -= dt) <= 0) {   // the fuse: a wisp of smoke and now and then a spark, so it reads at night too (none under water)
      n.fz = 0.07;
      emit(SMOKE, { x: ix, y: iy + 0.05, z: iz, vx: rnd(-0.2, 0.2), vy: rnd(0.3, 0.7), vz: rnd(-0.2, 0.2), drag: 2, rise: 0.4, wind: 1, life: rnd(0.4, 0.7), s0: 0.05, s1: rnd(0.18, 0.3), roll: rnd(0, 6.28), c0: [0.8, 0.8, 0.78], c1: [0.7, 0.7, 0.68], op: 0.3, fin: 0.05, fout: 0.3, frame: (Math.random() * 3) | 0 });
      if (Math.random() < 0.3) emit(FIRE, { x: ix, y: iy + 0.05, z: iz, vx: rnd(-1, 1), vy: rnd(0.5, 2), vz: rnd(-1, 1), grav: -9.8, life: rnd(0.05, 0.12), s0: 0.03, s1: 0.05, c0: [4, 2.6, 1], c1: [2, 0.8, 0.2], fout: 0.2, frame: 2 });
    }
    if (n.age > 4) { scene.remove(n.mesh); freeTrail(n.trail); list.delete(id); }   // the server's blast message got lost
  }
  tickSpoons(dt);
  smokeLight(); tickZones(dt);
  glow.t += dt; shake.t += dt;
  stepCloud(SMOKE, dt); stepCloud(FIRE, dt); stepCloud(TYRE, dt); stepCloud(SPRAY, dt); drawCloud(TYRE, true); drawCloud(SPRAY, true); drawCloud(SMOKE, true); drawCloud(FIRE, false); fireTick(dt);
  for (let i = SCORCHES.list.length - 1; i >= 0; i--) {
    const d = SCORCHES.list[i], op = d.op; d.t += dt;
    if (d.t >= SCORCH_LIFE) { SCORCHES.drop(i); continue; }
    if (d.t > SCORCH_LIFE - 10) d.op = 0.9 * (SCORCH_LIFE - d.t) / 10;
    else if (d.fade) d.op = 0.9 * Math.min(1, d.t / d.fade);
    if (d.op !== op) SCORCHES.changed();
  }
  SCORCHES.flush();
}
// the light of the latest blast for the one light of the flashes (mp.js flashLit): white in the flash, then the flicker of the fireball
function blastGlow(out, col) {
  const t = glow.t; if (t > 0.5) return 0;
  const flash = t < 0.02 ? 1 : Math.exp(-(t - 0.02) / 0.05), fire = (1 - t / 0.5) ** 2 * (0.7 + 0.3 * Math.sin(t * 97) * Math.sin(t * 61 + 1));
  out.set(glow.x, glow.y, glow.z); col.setRGB(1, 0.62 + 0.3 * flash, 0.3 + 0.55 * flash);
  return 150 * flash + 12 * fire;
}
// the jolt of a blast near the camera, put on after the camera is placed for the frame (loop.js); it dies in half a second
function camShake(cam) {
  const t = shake.t; if (t < 0 || t > 1 || reduceMotion) return;
  const e = shake.a * Math.exp(-t * 5) * Math.min(1, t / 0.015), ph = shake.ph;
  cam.position.x += e * 0.06 * Math.sin(t * 80 + ph[0]); cam.position.y += e * 0.09 * Math.sin(t * 95 + ph[1]); cam.position.z += e * 0.06 * Math.sin(t * 70 + ph[2]);
  cam.rotation.x += e * 0.03 * Math.sin(t * 55 + ph[3]); cam.rotation.y += e * 0.018 * Math.sin(t * 62 + ph[4]); cam.rotation.z += e * 0.035 * Math.sin(t * 48 + ph[5]);
}
function clearNades() { for (const n of list.values()) { scene.remove(n.mesh); freeTrail(n.trail); } list.clear(); for (const s of spoons) { s.on = false; s.g.visible = false; } }
// a new game: no smoke, fire or scorch of the last one
function clearBlasts() {
  for (const s of [SMOKE, FIRE, TYRE, SPRAY]) { s.free.push(...s.list); s.list.length = 0; s.mesh.count = 0; }
  SCORCHES.clear(); SCORCHES.flush();
  for (const z of zones.values()) if (z.can) scene.remove(z.can);
  for (const c of spent) scene.remove(c.m); spent.length = 0;
  zones.clear(); burning.clear(); GOBS.length = 0; fireClear(); fireLight.intensity = 0; veil = 0; VEIL.mesh.count = 0; U.smoke.value[3] = 0;
  glow.t = shake.t = 9;
}

/* ---------- the arc of the aimed throw ----------
   The same flight the server will fly (stepNade above is the server's physics.mjs), stepped ahead from the hand for
   the whole fuse. Two things only, so the street stays in sight: one line and one mark. The line is a single smooth
   stroke of light with a soft shadow round it (it reads on a pale street too), growing out of the hand and brightening
   towards the target; after the first touch of ground, roof or wall the bounces and the roll go on as the same line,
   thinner and quieter. Where it goes off a disc lies on the ground, the roofs and the slopes: the reach of the blast,
   clear in the middle, one clean rim with a soft glow inside it, a bright dot at the point. Where a wall hides the line it shows
   through as a faint ghost of itself. The line widens with the distance, so it stays a few pixels wide on the screen.
   Shown while the grenade is in hand (G), warmed by the charge of the left mouse button. Every part is made once;
   aiming only rewrites the numbers of two small meshes. (Until 2026-11-29 there were pulses running along the arc,
   dots after the bounce, a dashed turning rim, a second rim, a sonar wave, a ring with ticks, a beam of light over the
   spot and a ring at the bounce: too many lines at once, the owner asked for less.) */
const FUSE = 2.5;   // keep server/combat.mjs NADE.fuseMs in step; the reach of each kind is in KIND above
let clock = 0;   // seconds, for the slow breathing of the disc and the veil
// o: the launcher's round (g, drag, impact: it ends at the first touch) and `every`, a point of the line kept every so many steps
function predictNade(p, v, maxT = FUSE, o = null) {
  const n = { p: p.slice(), v: v.slice(), preview: true, ...o }, pts = [n.p.slice()], dt = NADE_STEP, every = (o && o.every) || 1;   // preview: the aim arc bends round the bodies too, but not round your own
  let first = -1;
  for (let t = 0, i = 1; t < maxT - 1e-6; t += dt, i++) {
    stepNade(n, dt);
    if (n.impact && n.touch) { pts.push(n.p.slice()); first = pts.length - 1; break; }   // the round strikes: there it goes off
    if (i % every) continue;
    pts.push(n.p.slice());
    if (first < 0 && n.touch) first = pts.length - 1;   // the first touch of ground, roof, wall, body or water
    if (first >= 0 && n.rest) break;   // lies still: the rest of the fuse adds nothing
  }
  return { pts, first, end: n.p, wet: !!n.wet };
}
const surfAt = (x, z, roof) => { const g = gnd(x, z); if (roof != null) { const b = buildingAt(x, z, roof); if (b) return b.y ?? g + (b.top || 12); } return g; };   // roof: the height of the roof it lies on, or null
const AIM_U = { uT: { value: 0 }, uCol: { value: new THREE.Color(1, 0.74, 0.34) }, uRim: { value: new THREE.Color(1, 0.24, 0.12) }, uLen: { value: 10 } };
const DISC_U = { value: 8 };   // the reach of the disc: the blast, the screen or the patch (KIND)
// the ribbon: aArc = (across −1…1, metres along the arc, 0 before the first touch / 1 after); uLen: the metres of the flight to the first touch
const ARC_MAX = 96;
const arcGeo = new THREE.BufferGeometry();
arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
arcGeo.setAttribute('aArc', new THREE.BufferAttribute(new Float32Array(ARC_MAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
{ const ix = []; for (let i = 0; i < ARC_MAX - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } arcGeo.setIndex(ix); }
const ARC_V = 'attribute vec3 aArc; varying vec3 vA;\nvoid main() { vA = aArc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const ARC_F = `uniform float uT, uGhost, uLen; uniform vec3 uCol; varying vec3 vA;
void main() {
  float u = abs(vA.x), s = vA.y, fw = fwidth(vA.x);
  float core = 1.0 - smoothstep(0.32 - fw, 0.32 + fw, u);   // the stroke, crisp at its edge
  float edge = 1.0 - smoothstep(0.32, 1.0, u);             // its soft dark outline
  float lead = smoothstep(0.15, 1.6, s);                   // it grows out of the hand
  float near = smoothstep(0.0, uLen, s);                    // and brightens towards the target
  vec3 col = mix(vec3(0.015, 0.01, 0.005), uCol * (0.95 + 0.5 * near), core);
  float a = max(core * (0.8 + 0.2 * near), edge * edge * 0.6);
  if (vA.z > 0.5) a *= 0.45;                                // after the first touch: the bounces and the roll, quieter
  if (uGhost > 0.5) { col = uCol; a = core * 0.2 * (vA.z > 0.5 ? 0.5 : 1.0); }
  gl_FragColor = vec4(col, a * lead);`;
const arcLine = new THREE.Mesh(arcGeo, aimMat(ARC_V, ARC_F, { ...AIM_U, uGhost: { value: 0 } }, { side: THREE.DoubleSide }));
const arcGhost = new THREE.Mesh(arcGeo, aimMat(ARC_V, ARC_F, { ...AIM_U, uGhost: { value: 1 } }, { side: THREE.DoubleSide, depthFunc: THREE.GreaterDepth }));
arcLine.renderOrder = 4; arcGhost.renderOrder = 3;
// the disc of the blast, draped over what it lies on: rings of vertices, the shading drawn from the metres to the centre (aL)
const DISC_R = [0, 0.35, 0.8, 1.4, 2.2, 3.1, 4, 5, 6, 6.9, 7.6, 8, 8.5], DISC_S = 48, DISC_N = 1 + (DISC_R.length - 1) * DISC_S;
const discGeo = new THREE.BufferGeometry();
discGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DISC_N * 3), 3).setUsage(THREE.DynamicDrawUsage));
{
  const L = new Float32Array(DISC_N * 2), ix = [];
  for (let r = 1; r < DISC_R.length; r++) for (let k = 0; k < DISC_S; k++) {
    const i = 1 + (r - 1) * DISC_S + k, an = k / DISC_S * Math.PI * 2; L[i * 2] = Math.cos(an) * DISC_R[r]; L[i * 2 + 1] = Math.sin(an) * DISC_R[r];
    const k1 = (k + 1) % DISC_S, a = 1 + (r - 1) * DISC_S;
    if (r === 1) ix.push(0, a + k1, a + k); else { const b = a - DISC_S; ix.push(b + k, b + k1, a + k, b + k1, a + k1, a + k); }
  }
  discGeo.setAttribute('aL', new THREE.BufferAttribute(L, 2)); discGeo.setIndex(ix);
}
const DISC_V = 'attribute vec2 aL; varying vec2 vL;\nvoid main() { vL = aL; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// the reach, painted in layers one over the other (over): the middle left clear (an unlit tint over the whole of it
// browned a shaded lawn), a faint glow only in the outer third, breathing slowly, a soft shadow just inside the edge (it
// reads on a pale street too), the edge itself one clean line; the point a bright dot in a dark ring and a small glow
const DISC_F = `uniform float uT, uR; uniform vec3 uCol, uRim; varying vec2 vL;
vec4 acc = vec4(0.0);
void over(vec3 c, float a) { acc = vec4(c * a, a) + acc * (1.0 - a); }
void main() {
  float r = length(vL), fw = fwidth(r), k = r / uR;
  float inside = 1.0 - smoothstep(uR - fw, uR + fw, r);
  float band = smoothstep(0.62, 1.0, k);
  over(uRim, inside * band * band * 0.17 * (0.85 + 0.15 * sin(uT * 2.6)));
  over(vec3(0.0), inside * (1.0 - smoothstep(0.0, 0.35 + fw, uR - 0.06 - r)) * 0.22);
  over(uRim * 1.3, 1.0 - smoothstep(0.05, 0.05 + fw * 1.5, abs(r - uR)));
  over(uCol * 1.4, exp(-r * r * 4.0) * 0.3);
  over(vec3(0.0), (1.0 - smoothstep(0.21, 0.21 + fw * 1.5, r)) * 0.55);
  over(uCol * 1.8, 1.0 - smoothstep(0.13, 0.13 + fw * 1.5, r));
  gl_FragColor = vec4(acc.rgb / max(acc.a, 1e-3), acc.a);`;
const disc = new THREE.Mesh(discGeo, aimMat(DISC_V, DISC_F, { ...AIM_U, uR: DISC_U }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
disc.renderOrder = 2;
const aimGroup = new THREE.Group(); aimGroup.add(arcGhost, arcLine, disc); aimGroup.visible = false;
aimGroup.traverse(o => { o.frustumCulled = false; }); aimGroup.userData.noProbe = true; scene.add(aimGroup);
// the aim's colours by kind: the frag warms amber to red, the smoke stays pale steel, the napalm burns orange
const AIM_COLD = { nade: new THREE.Color(1, 0.66, 0.2), smoke: new THREE.Color(0.72, 0.8, 0.88), napalm: new THREE.Color(1, 0.45, 0.12) };
const AIM_HOT = { nade: new THREE.Color(1, 0.34, 0.07), smoke: new THREE.Color(0.92, 0.96, 1), napalm: new THREE.Color(1, 0.2, 0.03) };
const AIM_RIM = { nade: [1, 0.24, 0.12], smoke: [0.78, 0.84, 0.9], napalm: [1, 0.42, 0.1] };
let discAt = [1e9, 0, 0];
// p, v: where the grenade leaves the hand and how fast (as the server will fly it); power 0…1 warms the colour; from: where
// the grenade in hand is drawn, the arc starts there and sweeps into the true flight within a couple of metres.
// Gives the metres along the ground to where it goes off, and whether it bursts in the air
const ARC_Q = Array.from({ length: ARC_MAX }, () => [0, 0, 0]), ARC_S = new Float32Array(ARC_MAX);
// kind 'gl': the RG-6's round — its own gravity and air, the line ends where it strikes (up to ~400 m of flight, a point
// every two steps), and the disc lies there only if it strikes armed, GL.arm metres or more from the muzzle
function showNadePreview(p, v, power = 0, from = null, kind = 'nade') {
  const K = KIND[kind] || KIND.nade, gl = kind === 'gl';
  const { pts, first, end, wet } = gl ? predictNade(p, v, ARC_MAX * 2 * NADE_STEP, { g: GL.g, drag: GL.drag, impact: true, every: 2 }) : predictNade(p, v, K.fuse), n = Math.min(ARC_MAX, pts.length);
  AIM_U.uCol.value.copy(AIM_COLD[kind] || AIM_COLD.nade).lerp(AIM_HOT[kind] || AIM_HOT.nade, power);
  AIM_U.uRim.value.setRGB(...(AIM_RIM[kind] || AIM_RIM.nade));
  DISC_U.value = K.r;
  const ox = from ? from.x - p[0] : 0, oy = from ? from.y - p[1] : 0, oz = from ? from.z - p[2] : 0;
  for (let i = 0, s = 0; i < n; i++) {
    const q = pts[i]; if (i) s += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1], q[2] - pts[i - 1][2]);
    const k = Math.min(1, s / 2.4), w = 1 - k * k * (3 - 2 * k), Q = ARC_Q[i];
    Q[0] = q[0] + ox * w; Q[1] = q[1] + oy * w; Q[2] = q[2] + oz * w; ARC_S[i] = s;
  }
  AIM_U.uLen.value = Math.max(2, ARC_S[first >= 0 && first < n ? first : n - 1]);
  // the ribbon, turned to the camera point by point, about as wide on the screen near and far
  const cam = camera.position, P = arcGeo.attributes.position.array, A = arcGeo.attributes.aArc.array;
  for (let i = 0; i < n; i++) {
    const q = ARC_Q[i], a = ARC_Q[Math.max(0, i - 1)], b = ARC_Q[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], vx = cam.x - q[0], vy = cam.y - q[1], vz = cam.z - q[2];
    const sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx, sl = Math.hypot(sx, sy, sz) || 1;
    const after = first >= 0 && i > first ? 1 : 0, hw = (0.001 + 0.008 * Math.hypot(vx, vy, vz)) * (after ? 0.75 : 1) / sl;
    const o = i * 6;
    P[o] = q[0] + sx * hw; P[o + 1] = q[1] + sy * hw; P[o + 2] = q[2] + sz * hw;
    P[o + 3] = q[0] - sx * hw; P[o + 4] = q[1] - sy * hw; P[o + 5] = q[2] - sz * hw;
    A[o] = -1; A[o + 3] = 1; A[o + 1] = A[o + 4] = ARC_S[i]; A[o + 2] = A[o + 5] = after;
  }
  arcGeo.attributes.position.needsUpdate = true; arcGeo.attributes.aArc.needsUpdate = true; arcGeo.setDrawRange(0, Math.max(0, n - 1) * 6);
  // the disc where it goes off, draped again only when the spot has moved
  const [ex, ey, ez] = end, gr = gnd(ex, ez), b = buildingAt(ex, ez, ey), top = b ? b.y ?? gr + (b.top || 12) : gr, roof = !!b && ey > top - 0.6, floor = roof ? top : gr;
  if (Math.abs(ex - discAt[0]) + Math.abs(ez - discAt[2]) + Math.abs(ey - discAt[1]) > 0.02) {
    discAt = [ex, ey, ez];
    const D = discGeo.attributes.position.array, L = discGeo.attributes.aL.array;
    for (let i = 0; i < DISC_N; i++) { const x = ex + L[i * 2], z = ez + L[i * 2 + 1]; D[i * 3] = x; D[i * 3 + 1] = surfAt(x, z, roof ? floor : null) + 0.07; D[i * 3 + 2] = z; }
    discGeo.attributes.position.needsUpdate = true;
  }
  const air = ey - floor > 1.3;
  const armed = !gl || (first >= 0 && Math.hypot(ex - p[0], ey - p[1], ez - p[2]) >= GL.arm);   // a round that strikes nearer is a dud
  disc.visible = gl ? armed && !wet : !(wet && kind === 'nade');   // a frag that ends under water hurts nobody: no reach to show
  aimGroup.visible = true;
  return { dist: Math.hypot(ex - p[0], ez - p[2]), air, wet, armed, hit: first >= 0 };
}
function hideNadePreview() { aimGroup.visible = false; discAt[0] = 1e9; }

// a flying grenade (the ready model, or the ball while it has not come), the smoke and the fire of a blast, a scorch and the aim, out of
// the scene, for the warm-up (mp.js loadModels): their programs compiled and their drawings sent to the GPU before the first blast
function nadeSamples() {
  const cloudSample = sys => { const m = new THREE.InstancedMesh(sys.mesh.geometry, sys.mesh.material, 1); m.setColorAt(0, new THREE.Color(1, 1, 1)); return m; };
  const aim = [arcLine, arcGhost, disc].map(o => new THREE.Mesh(o.geometry, o.material));   // the aim, the streak and the spoon too
  return [flyNade() || new THREE.Mesh(GEO, MAT), flyNade('smoke'), flyNade('napalm'), cloudSample(SMOKE), cloudSample(FIRE), ...fireSamples(), SCORCHES.sample(), new THREE.Mesh(GEO, charMat), ...aim, new THREE.Mesh(trails[0].geo, trailMat), new THREE.Mesh(spoonLong, spoonMat), glRound()];   // glRound: the RG-6's round
}

// a jolt with its own amplitude (the siege dome's collapse, siege.js): the blast's shake reaches 32 m, but the fall
// of the shield is felt across the whole fortress — the amplitude is given by the caller, the delay is still the
// sound's travel time, capped so the far staging ground jolts within a second and a bit
function quake(x, y, z, a) {
  if (reduceMotion || a <= 0.01) return;
  const d = camera.position.distanceTo(V.set(x, y, z));
  if (a >= shake.a * Math.exp(-Math.max(0, shake.t) * 5)) { shake.a = a; shake.t = -Math.min(1.2, d / 340); for (let i = 0; i < 6; i++) shake.ph[i] = rnd(0, 6.283); }
}
const tyrePuff = o => emit(TYRE, o), wheelSpray = o => emit(SPRAY, o);
export { splash as waterSplash, tyrePuff, wheelSpray, nadeSamples, nadeStart, addNade, dudNade, addZone, endZone, douseFire, burnBodies, quench, fireNow, boomNade, blastGlow, camShake, quake, clearBlasts, clearNades, tickNades, onNadeBounce, setNadeBodies, syncNade, liveNades, liveZones, smokeCores, smokeHides, inSmoke, NADE_THROW, showNadePreview, hideNadePreview };
