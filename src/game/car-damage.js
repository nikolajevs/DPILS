/* ---------- the damage of the cars: the dents of the body and its glass ----------
   A knock harder than DMG.min m/s (into a wall, a house, a tree or another car: driveStep and carCollide leave it in
   c.hit — [the point along the car, to its left, the normal into the body along and to the left, the speed]) dents
   the metal there and adds to c.dmg (0 whole … 1 a wreck): ~0.01 at 30 km/h, ~0.08 at 60, ~0.22 at 90. The same knock
   breaks the parts under the metal there (crashWear of server/breakdown.mjs; what comes of it: src/game/breakdown.js); the
   glass cracks and falls out pane by pane (src/game/car-glass.js). The page that drives the car (or shoves an empty one) dents it and tells
   the server ('dent'); the others dent their copy alike; a car service makes the body whole again (server/repair.mjs). */
import * as THREE from 'three';
import { CAR_SPEC } from '../../server/vehicles.mjs';
import { crashWear } from '../../server/breakdown.mjs';
import { glassDent, glassDrop, glassModel, glassWhole } from './car-glass.js';

export const DMG = { min: 5, span: 30, k: 0.5, gapMs: 250 };

const M = new THREE.Matrix4(), MI = new THREE.Matrix4(), GI = new THREE.Matrix4(), V = new THREE.Vector3(), N = new THREE.Vector3(), SPH = new THREE.Sphere();

// the hit of this frame on a car this page moves: damage, a dent, and the record for the others (null: too soft)
export function hurtCar(c, hit, now) {
  const k = hit[4];
  if (!(k > DMG.min) || (now - (c.dentAt || 0) < DMG.gapMs && k < (c.dentK || 0) * 1.5)) return null;
  c.dentAt = now; c.dentK = k;
  c.dmg = Math.min(1, (c.dmg || 0) + DMG.k * Math.min(1.2, (k - DMG.min) / DMG.span) ** 2);
  const d = hit.map(v => +v.toFixed(2));
  crashWear(c, CAR_SPEC[c.kind], d);   // the server works out the same from the dent told to it
  dentCar(c, d);
  return d;
}

// a dent [pu, pq, nu, nl, k] on the car, or with the height of a blow that is not a wall's (car-roll.js: the roof is pressed down) (kept in c.dents: a model that loads later takes them all)
export function dentCar(c, d) {
  (c.dents ??= []).push(d);
  if (c.model) { deform(c, d); glassDent(c, d); }
}

// the model is in: the dents the car already has
export function dentModel(c, m) {
  c.model = m;
  for (const d of c.dents || []) deform(c, d);
  glassModel(c, m);
}

// a piece that joins the model later (its far models, src/game/car-far.js): the same dents
export function dentPiece(c, o) { for (const d of c.dents || []) deform(c, d, o); }

// whole again (a car service has done with it): the metal as it was, the panes in
export function repairCar(c) {
  c.dmg = 0; c.dents = [];
  if (!c.model) return;
  glassWhole(c);
  c.model.traverse(o => {
    if (!o.isMesh) return;
    const u = o.userData;
    if (u.dent) for (const [key, src] of [['position', u.dent.src], ['normal', u.dent.nsrc]]) {
      const a = o.geometry.attributes[key]; if (!a || !src) continue;
      a.array.set(copy(src).array); a.clearUpdateRanges(); a.needsUpdate = true;
    }
  });
}

// the server's word on the damage (hello, a car placed or let go): the dents this page has not made yet
export function syncDamage(c, dmg, dents) {
  if (!Array.isArray(dents)) return;
  if (!dmg && !dents.length) { if (c.dents?.length || c.dmg) repairCar(c); return; }
  for (let i = (c.dents || []).length; i < dents.length; i++) if (Array.isArray(dents[i]) && dents[i].length >= 5) dentCar(c, dents[i]);
  c.dmg = Math.max(c.dmg || 0, +dmg || 0);
}

/* the metal pushed in around the point that met the knock, as deep as the knock was hard (up to 20 cm, over a patch of
   up to 85 cm), into the body along its normal and a little down, crumpled (a noise of the place, the same for the
   vertices of a hard edge); the normals turned with the bowl's walls and the crumples, or the light would not show
   it. The wheels stay round. A mesh gets its own positions and normals at its first dent (the clones share theirs).
   All this is done in the frame of the knock, and a model has up to 270 000 vertices: the arrays are read straight, the
   vertices out of reach are told by their distance in the mesh's own frame, and only the changed part goes to the GPU */
const crumple = (x, y, z, s) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + s) * 43758.5453; return 2 * (h - Math.floor(h)) - 1; };
function deform(c, [pu, pq, nu, nl, k, up], root = c.model) {
  const S = CAR_SPEC[c.kind], R = Math.min(0.85, 0.32 + k * 0.022), depth = Math.min(0.2, 0.011 * k);
  const cx = pu, cy = up ?? S.belt * 0.55, sag = up > S.belt ? 0.9 : 0.2, cz = -pq, dx = nu, dz = -nl;   // the group's own frame: x forward, y up, z right
  const wheels = new Set((c.parts?.wheels || []).filter(Boolean));
  c.g.updateMatrixWorld(true);
  GI.copy(c.g.matrixWorld).invert();
  root.traverse(o => {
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
      V.x += dx * g; V.z += dz * g; V.y -= sag * g;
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
  glassDrop(c);
  c.model?.traverse(o => {
    if (!o.isMesh || !o.userData.dent) return;
    const g = o.geometry; g.index = null;
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    g.dispose();
  });
}
