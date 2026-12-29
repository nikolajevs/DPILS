#!/usr/bin/env node
/* Builds the models of the public transport: models/transit/<name>.glb. See docs/city-streets.md «Модели транспорта».
     npm i --no-save clipper-lib three-mesh-bvh @gltf-transform/core @gltf-transform/extensions meshoptimizer
     node tools/transit/build.mjs [name …]      (all of them by default, about 2 minutes; OUT=<folder> puts them
                                                 elsewhere, FAST=1 leaves the shading out, for a draft)
   A file holds the meshes near (the body with all its saloon) and glass (its panes); far.glb the light models of all of
   them, each under its name (the name `far` builds it alone; FAR=1 gives each a file of its own too, for the viewer): the colour's
   fourth byte is how much of the sky a vertex sees (worked out here with rays), _SURF the look (roughness, metalness,
   KIND, the slot of the livery), _PART the moving part it belongs to (PART of mesh.mjs, src/transit/fleet-material.js). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import { MeshBVH } from 'three-mesh-bvh';
import { KIND } from './mesh.mjs';
import * as buses from './buses.mjs';
import * as train from './train.mjs';
import * as trams from './trams.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = process.env.OUT || path.join(ROOT, 'models/transit');
export const MODELS = { ...trams, ...buses, ...train };

/* How open every vertex lies: rays into the half space over it, up to `reach` metres; the ground under the vehicle closes
   the lower half a little. The saloon counts its own walls nearer than the skin does. */
function openness(M) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M.pos), 3)); g.setIndex([...M.idx]); const bvh = new MeshBVH(g), n = M.pos.length / 3, RAYS = 40, D = [];
  for (let i = 0; i < RAYS; i++) { const z = Math.sqrt((i + 0.5) / RAYS), r = Math.sqrt(1 - z * z), a = i * 2.39996; D.push([r * Math.cos(a), r * Math.sin(a), z]); }
  const ray = new THREE.Ray(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), seen = new Map();
  for (let i = 0; i < n; i++) {
    const k = i * 3, key = [0, 1, 2].map(j => Math.round(M.pos[k + j] * 200)).join() + [0, 1, 2].map(j => Math.round(M.nrm[k + j] * 5)).join(); let o = seen.get(key);
    if (o == null) {
      N.fromArray(M.nrm, k); P.fromArray(M.pos, k); T.set(Math.abs(N.x) > 0.7 ? 0 : 1, Math.abs(N.x) > 0.7 ? 1 : 0, 0).cross(N).normalize(); B.crossVectors(N, T); let s = 0; const kind = M.surf[4 * i + 2], reach = kind === KIND.inside ? 1.3 : 0.9;
      for (const [x, y, z] of D) { ray.direction.set(0, 0, 0).addScaledVector(T, x).addScaledVector(B, y).addScaledVector(N, z); ray.origin.copy(P).addScaledVector(N, 0.012).addScaledVector(ray.direction, 0.012); const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, reach);
        let v = hit ? Math.min(1, hit.distance / reach) ** 1.2 * 0.8 : 1; if (ray.direction.y < 0) { const d = P.y / -ray.direction.y; if (d < 1.6) v = Math.min(v, 0.25 + 0.75 * d / 1.6); } s += v; }
      seen.set(key, o = Math.min(1, s / RAYS * 1.12));
    }
    M.col[4 * i + 3] = Math.round(255 * o);
  }
}
// the same vertex once
function weld(M) {
  const map = new Map(), out = { pos: [], nrm: [], col: [], surf: [], part: [], uv: [], idx: [] }, R = new Uint32Array(M.pos.length / 3);
  for (let i = 0; i < R.length; i++) {
    const key = [...M.pos.slice(3 * i, 3 * i + 3).map(x => Math.round(x * 5000)), ...M.nrm.slice(3 * i, 3 * i + 3).map(x => Math.round(x * 60)), ...M.col.slice(4 * i, 4 * i + 4), ...M.surf.slice(4 * i, 4 * i + 4), ...M.part.slice(4 * i, 4 * i + 4), ...M.uv.slice(2 * i, 2 * i + 2)].join(); let j = map.get(key);
    if (j == null) { map.set(key, j = out.pos.length / 3); out.pos.push(...M.pos.slice(3 * i, 3 * i + 3)); out.nrm.push(...M.nrm.slice(3 * i, 3 * i + 3)); out.col.push(...M.col.slice(4 * i, 4 * i + 4)); out.surf.push(...M.surf.slice(4 * i, 4 * i + 4)); out.part.push(...M.part.slice(4 * i, 4 * i + 4)); out.uv.push(...M.uv.slice(2 * i, 2 * i + 2)); }
    R[i] = j;
  }
  for (let t = 0; t < M.idx.length; t += 3) { const [a, b, c] = [R[M.idx[t]], R[M.idx[t + 1]], R[M.idx[t + 2]]]; if (a !== b && b !== c && a !== c) out.idx.push(a, b, c); }
  return out;
}
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await MeshoptEncoder.ready;
async function write(file, meshes) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('transit'); doc.createExtension(KHRMeshQuantization).setRequired(true); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const mat = doc.createMaterial('fleet');
  for (const [name, M0] of Object.entries(meshes)) {
    const M = weld(M0), q = 1 / 2048;   // positions to half a millimetre in 16 bits: ±16 m
    let idx = new Uint32Array(M.idx); const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true), n = M.pos.length / 3, pick = (src, k, C, f = x => x) => { const a = new C(count * k); for (let i = 0; i < n; i++) if (remap[i] < count) for (let j = 0; j < k; j++) a[remap[i] * k + j] = f(src[i * k + j], j); return a; };
    const A = (t, a, norm) => doc.createAccessor().setType(t).setArray(a).setNormalized(!!norm).setBuffer(buf), p = doc.createPrimitive().setMaterial(mat).setIndices(A('SCALAR', count < 65536 ? new Uint16Array(idx) : idx));
    p.setAttribute('POSITION', A('VEC3', pick(M.pos, 3, Int16Array, x => Math.round(x / q)))).setAttribute('NORMAL', A('VEC3', pick(M.nrm, 3, Int8Array, x => Math.round(x * 127)), true)).setAttribute('COLOR_0', A('VEC4', pick(M.col, 4, Uint8Array), true))
      .setAttribute('_SURF', A('VEC4', pick(M.surf, 4, Uint8Array))).setAttribute('_PART', A('VEC4', pick(M.part, 4, Float32Array)));
    if (M.uv.some(x => x)) p.setAttribute('TEXCOORD_0', A('VEC2', pick(M.uv, 2, Uint16Array, x => Math.round(x * 65535)), true));
    scene.addChild(doc.createNode(name).setScale([q, q, q]).setMesh(doc.createMesh(name).addPrimitive(p)));
  }
  fs.mkdirSync(path.dirname(file), { recursive: true }); await io.write(file, doc);
}
const ask = process.argv.slice(2), all = Object.keys(MODELS), names = ask.length ? ask.filter(n => n !== 'far') : all, far = !ask.length || ask.includes('far');
const bake = (n, f) => { const B = MODELS[n](f); if (!process.env.FAST) openness(B.M); return B; }, kb = f => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB';
for (const n of names) {
  const t = performance.now(), B = bake(n, false); await write(path.join(OUT, n + '.glb'), { near: B.M, glass: B.G }); if (process.env.FAR) await write(path.join(OUT, 'far', n + '.glb'), { far: bake(n, true).M });
  console.log(`${n}: ${B.M.tris} triangles and ${B.G.tris} of glass, ${kb(n + '.glb')}, ${((performance.now() - t) / 1000).toFixed(1)} s`);
}
if (far) { const M = Object.fromEntries(all.map(n => [n, bake(n, true).M])); await write(path.join(OUT, 'far.glb'), M); console.log('far: ' + all.map(n => n + ' ' + M[n].tris).join(', ') + ' triangles, ' + kb('far.glb')); }
