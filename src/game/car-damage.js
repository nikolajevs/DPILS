/* ---------- the damage of the cars: dents, cracked glass, the smoke from under the bonnet ----------
   A knock harder than DMG.min m/s (into a wall, a house, a tree or another car: driveStep and carCollide leave it in
   c.hit — [the point along the car, to its left, the normal into the body along and to the left, the speed]) dents
   the metal there and adds to c.dmg (0 whole … 1 a wreck): ~0.01 at 30 km/h, ~0.17 at 60, ~0.5 at 90. A broken car
   pulls weaker (driveStep: up to 45 % less), smokes white from 35 % and black from 70 %, and its glass cracks after
   a hard knock or past half of the damage. The page that drives the car (or shoves an empty one) dents it and tells
   the server ('dent'); the others dent their copy alike; a car brought anew at its owner's spawn is whole again. */
import * as THREE from 'three';
import { worldSpace } from '../render/world-space.js';
import { CAR_SPEC, toWorld } from '../../server/vehicles.mjs';

export const DMG = { min: 5, span: 22, k: 0.6, gapMs: 250, smoke: 0.35, black: 0.7, crack: 11, crackDmg: 0.5 };

const M = new THREE.Matrix4(), MI = new THREE.Matrix4(), GI = new THREE.Matrix4(), V = new THREE.Vector3(), N = new THREE.Vector3(), SPH = new THREE.Sphere();

// the hit of this frame on a car this page moves: damage, a dent, and the record for the others (null: too soft)
export function hurtCar(c, hit, now) {
  const k = hit[4];
  if (!(k > DMG.min) || (now - (c.dentAt || 0) < DMG.gapMs && k < (c.dentK || 0) * 1.5)) return null;
  c.dentAt = now; c.dentK = k;
  c.dmg = Math.min(1, (c.dmg || 0) + DMG.k * Math.min(1.2, (k - DMG.min) / DMG.span) ** 2);
  const d = hit.map(v => +v.toFixed(2));
  dentCar(c, d);
  return d;
}

// a dent [pu, pq, nu, nl, k] on the car (kept in c.dents: a model that loads later takes them all)
export function dentCar(c, d) {
  (c.dents ??= []).push(d);
  if (c.model) deform(c, d);
  if (d[4] > DMG.crack || (c.dmg || 0) > DMG.crackDmg) crack(c);
}

// the model is in: the dents the car already has
export function dentModel(c, m) {
  c.model = m;
  for (const d of c.dents || []) deform(c, d);
  if (c.cracked) { c.cracked = false; crack(c); }
}

// whole again (a car brought anew): the metal as it was, the glass clear
export function repairCar(c) {
  c.dmg = 0; c.dents = []; c.cracked = false;
  if (!c.model) return;
  c.model.traverse(o => {
    if (!o.isMesh) return;
    const u = o.userData;
    if (u.dent) for (const [key, src] of [['position', u.dent.src], ['normal', u.dent.nsrc]]) {
      const a = o.geometry.attributes[key]; if (!a || !src) continue;
      a.array.set(copy(src).array); a.clearUpdateRanges(); a.needsUpdate = true;
    }
    if (u.glass0) { o.material = u.glass0; u.glass0 = null; }
  });
}

// the server's word on the damage (hello, a car placed or let go): the dents this page has not made yet
export function syncDamage(c, dmg, dents) {
  if (!Array.isArray(dents)) return;
  if (!dmg && !dents.length) { if (c.dents?.length || c.dmg) repairCar(c); return; }
  for (let i = (c.dents || []).length; i < dents.length; i++) if (Array.isArray(dents[i]) && dents[i].length === 5) dentCar(c, dents[i]);
  c.dmg = Math.max(c.dmg || 0, +dmg || 0);
}

/* the metal pushed in around the point that met the knock, as deep as the knock was hard (up to 20 cm, over a patch of
   up to 85 cm), into the body along its normal and a little down, crumpled (a noise of the place, the same for the
   vertices of a hard edge); the normals turned with the bowl's walls and the crumples, or the light would not show
   it. The wheels stay round. A mesh gets its own positions and normals at its first dent (the clones share theirs).
   All this is done in the frame of the knock, and a model has up to 270 000 vertices: the arrays are read straight, the
   vertices out of reach are told by their distance in the mesh's own frame, and only the changed part goes to the GPU */
const crumple = (x, y, z, s) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + s) * 43758.5453; return 2 * (h - Math.floor(h)) - 1; };
function deform(c, [pu, pq, nu, nl, k]) {
  const S = CAR_SPEC[c.kind], R = Math.min(0.85, 0.32 + k * 0.022), depth = Math.min(0.2, 0.011 * k);
  const cx = pu, cy = S.belt * 0.55, cz = -pq, dx = nu, dz = -nl;   // the group's own frame: x forward, y up, z right
  const wheels = new Set((c.parts?.wheels || []).filter(Boolean));
  c.g.updateMatrixWorld(true);
  GI.copy(c.g.matrixWorld).invert();
  c.model.traverse(o => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== c.model; p = p.parent) if (wheels.has(p)) return;
    M.multiplyMatrices(GI, o.matrixWorld);
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    SPH.copy(g.boundingSphere).applyMatrix4(M);
    if (SPH.center.distanceTo(V.set(cx, cy, cz)) > SPH.radius + R) return;
    if (!o.userData.dent) own(o);
    const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal; MI.copy(M).invert();
    const P = pos.array, reach = (R * MI.getMaxScaleOnAxis()) ** 2 * 1.0001; V.set(cx, cy, cz).applyMatrix4(MI);
    const ox = V.x, oy = V.y, oz = V.z;
    let i0 = -1, i1 = 0;
    for (let i = 0; i < pos.count; i++) {
      const ax = P[3 * i] - ox, ay = P[3 * i + 1] - oy, az = P[3 * i + 2] - oz; if (ax * ax + ay * ay + az * az > reach) continue;
      V.fromArray(P, 3 * i).applyMatrix4(M);
      const ex = V.x - cx, ey = (V.y - cy) * 1.3, ez = V.z - cz, q = ex * ex + ey * ey + ez * ez;
      if (q >= R * R) continue;
      const r = Math.sqrt(q), w = 1 - r / R, f = w * w * depth, nx = crumple(V.x, V.y, V.z, 1), ny = crumple(V.x, V.y, V.z, 2), nz = crumple(V.x, V.y, V.z, 3);
      const g = f * (1 + 0.35 * nx);
      V.x += dx * g; V.z += dz * g; V.y -= 0.2 * g;
      V.applyMatrix4(MI).toArray(P, 3 * i); if (i0 < 0) i0 = i; i1 = i + 1;
      if (!nor) continue;
      // the normal (to the group's frame): tilted towards the dent's middle by the slope of the bowl, and crumpled
      N.fromArray(nor.array, 3 * i).transformDirection(M);
      const slope = 2 * depth * w / R / Math.max(r, 1e-3), c2 = 0.6 * w;
      N.x -= ex * slope - nx * c2; N.y -= ey * slope - ny * c2; N.z -= ez * slope - nz * c2;
      N.normalize().transformDirection(MI).toArray(nor.array, 3 * i);
    }
    if (i0 >= 0) for (const a of [pos, nor]) if (a) { a.addUpdateRange(3 * i0, 3 * (i1 - i0)); a.needsUpdate = true; }
  });
}
/* the car this page drives gets its own positions and normals before the first knock, a mesh a frame (the BMWs have up
   to 260 000 vertices to copy: 10–30 ms in one go) */
export function readyDents(c) {
  if (!c.model || c.ready === c.model) return;
  const wheels = new Set((c.parts?.wheels || []).filter(Boolean)), next = o => {
    if (wheels.has(o)) return null;
    if (o.isMesh && !o.userData.dent) return o;
    for (const q of o.children) { const m = next(q); if (m) return m; }
    return null;
  };
  const o = next(c.model); if (o) own(o); else c.ready = c.model;
}
// a mesh of its own positions (floats), the rest of its geometry still shared with the template
function copy(a) {
  const out = new Float32Array(a.count * 3), src = a.isInterleavedBufferAttribute ? a.data.array : a.array, step = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize;
  const k = a.normalized ? THREE.MathUtils.denormalize(1, src) : 1;   // the models are packed into 16-bit integers (tools/car.mjs)
  for (let p = a.offset || 0, q = 0; q < out.length; p += step, q += 3) { out[q] = src[p] * k; out[q + 1] = src[p + 1] * k; out[q + 2] = src[p + 2] * k; }
  return new THREE.BufferAttribute(out, 3);
}
function own(o) {
  const g = o.geometry, src = g.attributes.position, nsrc = g.attributes.normal, n = new THREE.BufferGeometry();
  n.index = g.index;
  for (const key in g.attributes) n.setAttribute(key, key === 'position' ? copy(src) : key === 'normal' ? copy(nsrc) : g.attributes[key]);
  for (const gr of g.groups) n.addGroup(gr.start, gr.count, gr.materialIndex);
  n.boundingSphere = g.boundingSphere; n.boundingBox = g.boundingBox;
  o.geometry = n; o.userData.dent = { src, nsrc };
}
// a car off the field: its own positions and normals off the GPU (the rest of the geometry stays, the clones share it)
export function dropDents(c) {
  c.model?.traverse(o => {
    if (!o.isMesh || !o.userData.dent) return;
    const g = o.geometry; g.index = null;
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    g.dispose();
  });
}

/* the glass crazed white, as safety glass breaks: the alpha-blended glass of the models (named so, or merged into the
   palette of the blended pieces by tools/car.mjs) a matte light grey, hardly clear. One cracked copy per material.
   The picture of the glass gives way to a white one, not to none: a material without a picture is another shader
   program, and the browser compiled it (four of them: the two sides of the see-through glass, with and without the
   metal's picture) in the very frame of the first hard knock — the page stood still. With the white one the cracked
   glass is drawn by the programs the whole glass is already drawn by */
const cracked = new Map(), whites = new Map();
function white(map) {   // as map is read (its uv channel is a part of the program)
  let t = whites.get(map.channel);
  if (!t) { t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.channel = map.channel; t.needsUpdate = true; whites.set(map.channel, t); }
  return t;
}
const isGlass = m => m && m.transparent && /glass|window|^PaletteMaterial002/i.test(m.name || '');
function crackOf(m) {
  let q = cracked.get(m);
  if (!q) {
    q = m.clone(); if (m.map) q.map = white(m.map); q.color.setRGB(0.74, 0.77, 0.79); q.opacity = 0.88; q.roughness = 1; q.metalness = 0;
    worldSpace(q); cracked.set(m, q);
  }
  return q;
}
function crack(c) {
  if (c.cracked) return; c.cracked = true;
  if (!c.model) return;
  c.model.traverse(o => {
    if (!o.isMesh || o.userData.glass0) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    if (!list.some(isGlass)) return;
    o.userData.glass0 = o.material;
    const out = list.map(m => (isGlass(m) ? crackOf(m) : m));
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}

// the smoke from under the bonnet of a broken car: white steam from DMG.smoke, thick and black from DMG.black
const STEAM = [[0.84, 0.84, 0.83], [0.72, 0.72, 0.72]], SOOT = [[0.22, 0.22, 0.23], [0.34, 0.34, 0.35]];
const rnd = (a, b) => a + Math.random() * (b - a);
export function damageSmoke(c, dt, puff) {   // puff: tyrePuff of src/game/nades.js
  const d = c.dmg || 0; if (d < DMG.smoke || !c.g.visible || (c.sub || 0) > 0.4) return;
  const black = d >= DMG.black, S = CAR_SPEC[c.kind];
  c.smokeN = (c.smokeN || 0) + dt * (black ? 9 + 8 * (d - DMG.black) : 2.5 + 10 * (d - DMG.smoke));
  while (c.smokeN >= 1) {
    c.smokeN--;
    const [x, z] = toWorld(c, S.x1 - 0.75 + rnd(-0.25, 0.25), rnd(-0.3, 0.3)), y = c.y + S.belt + 0.05, col = black ? SOOT : STEAM;
    puff({ x, y, z, vx: rnd(-0.3, 0.3), vy: rnd(0.8, 1.6), vz: rnd(-0.3, 0.3), drag: 1.1, rise: black ? 0.7 : 0.5, wind: 1,
      life: rnd(1.6, 2.6) * (black ? 1.3 : 1), s0: 0.3, s1: rnd(1.6, 2.6) * (black ? 1.4 : 1), grow: 2, roll: rnd(0, 6.28), spin: rnd(-0.5, 0.5), c0: col[0], c1: col[1],
      op: black ? 0.55 : 0.28, fin: 0.06, fout: 0.4, frame: (Math.random() * 3) | 0, floor: y });
  }
}
