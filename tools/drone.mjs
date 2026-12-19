#!/usr/bin/env node
/* Build models/drone.glb — the FPV kamikaze drone of the «Горячие небеса» event (src/game/drones.js).

   Source (Sketchfab, CC-BY-4.0, attribution in models/README.md):
     "FPV kamikaze drone Low-poly" by Kvasovich — uid 87f5bbb5b08641b782bc084ddd4082a7.
     One mesh, one material (FPV_Drone), 14 k triangles: an X frame with four motors and two-blade props, a water
     jug of a battery on top, the antenna at the back and an anti-tank warhead slung under it, nose forward.

   Pipeline (the cargo.mjs one): the world transform baked (the source is z-up), the mesh split into its connected
   pieces; the four props (flat pieces round a motor's axis) become nodes of their own, 'prop0'…'prop3', each with its
   origin on its motor's axis so the page can spin it, and everything else is the node 'body'. The drone is centred on
   its frame (origin between the motors, at the motor level), nose along +z, top +y, scaled so the motors stand
   DIAG metres apart across the diagonal. Textures WebP (colour and normals 1024, metal/rough 512; the emissive map is
   black and dropped), geometry EXT_meshopt_compression.
   Run: node tools/sf-dl.mjs 87f5bbb5b08641b782bc084ddd4082a7 .claude/drone-src/kamikaze.zip gltf
        Expand-Archive .claude/drone-src/kamikaze.zip .claude/drone-src/kamikaze   (scene.gltf at the top)
        node tools/drone.mjs            (writes models/drone.glb)
        SRC=<dir> node tools/drone.mjs  (folder with scene.gltf and textures/)
   Sources default to <repo>/.claude/drone-src/kamikaze (gitignored). COMPRESS=0 skips meshopt. */
import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = process.env.SRC || path.join(ROOT, '.claude', 'drone-src', 'kamikaze');
const OUT = process.env.OUT || path.join(ROOT, 'models');
const DIAG = 0.5;   // metres between the diagonal motors: a 10" combat quad (the source is about half that)

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(path.join(SRC, 'scene.gltf')), root = doc.getRoot();
const node = root.listNodes().find(n => n.getMesh()), prim = node.getMesh().listPrimitives()[0], sm = prim.getMaterial();
const M = new THREE.Matrix4().fromArray(node.getWorldMatrix()), NM = new THREE.Matrix3().getNormalMatrix(M);
const Pa = prim.getAttribute('POSITION'), Na = prim.getAttribute('NORMAL'), Ua = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices().getArray();
const n = Pa.getCount(), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), a = [0, 0, 0], v = new THREE.Vector3();
for (let i = 0; i < n; i++) {
  Pa.getElement(i, a); v.fromArray(a).applyMatrix4(M); pos.set([v.x, v.y, v.z], i * 3);
  Na.getElement(i, a); v.fromArray(a).applyMatrix3(NM).normalize(); nrm.set([v.x, v.y, v.z], i * 3);
  Ua.getElement(i, a); uv.set([a[0], a[1]], i * 2);
}
// the connected pieces: the vertices welded by position, a union-find over the triangles
const W = new Map(), wid = new Int32Array(n);
for (let i = 0; i < n; i++) { const k = Math.round(pos[i * 3] * 1e5) + ',' + Math.round(pos[i * 3 + 1] * 1e5) + ',' + Math.round(pos[i * 3 + 2] * 1e5); if (!W.has(k)) W.set(k, W.size); wid[i] = W.get(k); }
const par = Int32Array.from({ length: W.size }, (_, i) => i), find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
for (let t = 0; t < I.length; t += 3) { const r = find(wid[I[t]]); par[find(wid[I[t + 1]])] = r; par[find(wid[I[t + 2]])] = r; }
const pieces = new Map();
for (let t = 0; t < I.length; t += 3) { const r = find(wid[I[t]]); if (!pieces.has(r)) pieces.set(r, { tris: [], box: new THREE.Box3() }); const p = pieces.get(r); p.tris.push(t); for (let k = 0; k < 3; k++) p.box.expandByPoint(v.fromArray(pos, I[t + k] * 3)); }
const size = p => p.box.getSize(new THREE.Vector3()), mid = p => p.box.getCenter(new THREE.Vector3());
// the motors: the four bulky pieces out at the corners; a prop: a flat piece wider than 8 cm over a motor
const motors = [...pieces.values()].filter(p => { const s = size(p), c = mid(p); return Math.hypot(c.x, c.z) > 0.09 && s.y > 0.02 && s.x < 0.04 && s.z < 0.04; }).map(mid);
if (motors.length !== 4) throw new Error('expected 4 motors, found ' + motors.length);
const props = [];
for (const p of pieces.values()) {
  const s = size(p), c = mid(p); if (s.y > 0.015 || Math.max(s.x, s.z) < 0.08) continue;
  const m = motors.reduce((b, q) => (Math.hypot(q.x - c.x, q.z - c.z) < Math.hypot(b.x - c.x, b.z - c.z) ? q : b));
  if (Math.hypot(m.x - c.x, m.z - c.z) > 0.04) continue;
  p.motor = m; props.push(p);
}
if (props.length !== 4) throw new Error('expected 4 props, found ' + props.length);
const cx = motors.reduce((s, m) => s + m.x, 0) / 4, cz = motors.reduce((s, m) => s + m.z, 0) / 4, cy = motors.reduce((s, m) => s + m.y, 0) / 4;
const diag = Math.hypot(motors[0].x - cx, motors[0].z - cz) * 2, S = DIAG / diag;
console.log('motors', motors.map(m => [m.x, m.z].map(x => +x.toFixed(3))), 'diag', diag.toFixed(3), 'scale', S.toFixed(3));

const out = new Document(), buffer = out.createBuffer(), scene = out.createScene('drone');
const acc = (type, arr) => out.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
const om = out.createMaterial('drone').setBaseColorFactor(sm.getBaseColorFactor()).setMetallicFactor(sm.getMetallicFactor()).setRoughnessFactor(sm.getRoughnessFactor()).setDoubleSided(true);
const tex = async (t, name, w) => { const buf = await sharp(t.getImage()).resize({ width: w, height: w, fit: 'inside' }).webp({ quality: 82 }).toBuffer(); return out.createTexture(name).setImage(buf).setMimeType('image/webp'); };
om.setBaseColorTexture(await tex(sm.getBaseColorTexture(), 'drone_base', 1024));
om.setNormalTexture(await tex(sm.getNormalTexture(), 'drone_normal', 1024));
om.setMetallicRoughnessTexture(await tex(sm.getMetallicRoughnessTexture(), 'drone_mr', 512));
// one mesh from triangles, its vertices relative to (ox, oy, oz) of the source
function meshOf(name, tris, ox, oy, oz) {
  const map = new Map(), P = [], Nn = [], U = [], idx = [];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const i = I[t + k]; let j = map.get(i);
    if (j === undefined) { j = map.size; map.set(i, j); P.push((pos[i * 3] - ox) * S, (pos[i * 3 + 1] - oy) * S, (pos[i * 3 + 2] - oz) * S); Nn.push(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]); U.push(uv[i * 2], uv[i * 2 + 1]); }
    idx.push(j);
  }
  const pr = out.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(Nn)))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U))).setIndices(acc('SCALAR', new Uint32Array(idx))).setMaterial(om);
  return out.createMesh(name).addPrimitive(pr);
}
const propSet = new Set(props);
const bodyTris = [...pieces.values()].filter(p => !propSet.has(p)).flatMap(p => p.tris);
scene.addChild(out.createNode('body').setMesh(meshOf('body', bodyTris, cx, cy, cz)));
// the props in a fixed order: front-left, front-right, back-left, back-right (front = +z, left = +x as the drone sees it)
props.sort((p, q) => (q.motor.z - p.motor.z) || (q.motor.x - p.motor.x));
props.forEach((p, k) => {
  const m = p.motor, py = p.box.min.y;   // the prop's pivot: its motor's axis, at the prop's underside
  scene.addChild(out.createNode('prop' + k).setTranslation([(m.x - cx) * S, (py - cy) * S, (m.z - cz) * S]).setMesh(meshOf('prop' + k, p.tris, m.x, py, m.z)));
});
await out.transform(dedup(), prune(), ...(process.env.COMPRESS === '0' ? [] : [meshopt({ encoder: MeshoptEncoder, level: 'medium' })]));
const dest = path.join(OUT, 'drone.glb');
await io.write(dest, out);
let tris = 0; for (const m of out.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
const box = new THREE.Box3(); for (let i = 0; i < n; i++) box.expandByPoint(v.set((pos[i * 3] - cx) * S, (pos[i * 3 + 1] - cy) * S, (pos[i * 3 + 2] - cz) * S));
console.log('wrote', dest, 'tris', tris, 'box', box.min.toArray().map(x => +x.toFixed(3)), box.max.toArray().map(x => +x.toFixed(3)));
