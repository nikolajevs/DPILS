#!/usr/bin/env node
/* Build models/item_knife0…3.glb — the knives in the hand (src/game/knife.js, KNIFE.kinds), from Sketchfab models (CC-BY, uids
   and authors in models/README.md). A file is laid as the hand holds it: the origin in the middle of the grip, the blade along +z, its
   back up (+y), in metres. from: the end of the handle, to: the way to the point, up: the way of the back, in the frame
   of the source; len: the real length; hold: how far from the end of the handle the middle of the grip is, a share of the
   length; drop: the parts left out (the scabbard); tint: the paint of the source brought to the real thing.
   Run: npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 sharp meshoptimizer
        SRC=<dir with <kind>/m.glb> node tools/knife.mjs [akm|m9|nr40|karambit]     OUT=<dir>, by default models/ */
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import sharp from 'sharp';

const SRC = process.env.SRC || path.join(import.meta.dirname, '..', '.claude', 'items-src'), OUT = process.env.OUT || path.join(import.meta.dirname, '..', 'models');
const KINDS = {
  akm: { to: [0, 0, 1], up: [0, -1, 0], len: 0.27, hold: 0.22, drop: /Scabbard/, tint: true },   // «AKM Type II Bayonet»: the edge is on the side of the muzzle ring
  m9: { to: [0, 0, 1], up: [0, 1, 0], len: 0.3, hold: 0.2 },
  nr40: { to: [0.818, 0.052, -0.573], up: [0.573, 0, 0.818], len: 0.265, hold: 0.24, drop: /Holster/ },
  karambit: { to: [0, 0, -1], up: [0, 1, 0], len: 0.2, hold: 0.36 },
};
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const [index, kind] of Object.keys(KINDS).entries()) {
  if (process.argv[2] && process.argv[2] !== kind) continue;
  const K = KINDS[kind];
  const src = (await io.read(`${SRC}/${kind}/m.glb`)).getRoot(), nodes = src.listNodes().filter(n => n.getMesh() && !K.drop?.test(n.getName()));
  const Z = new THREE.Vector3(...K.to).normalize(), Y = new THREE.Vector3(...K.up), X = Y.clone().cross(Z).normalize(); Y.crossVectors(Z, X);
  const turn = new THREE.Matrix4().makeBasis(X, Y, Z).invert(), parts = [], all = [];
  for (const n of nodes) for (const p of n.getMesh().listPrimitives()) {
    const M = turn.clone().multiply(new THREE.Matrix4().fromArray(n.getWorldMatrix())), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), P = p.getAttribute('POSITION'), Nr = p.getAttribute('NORMAL'), pos = [], nrm = [];
    for (let i = 0; i < P.getCount(); i++) { v.fromArray(P.getElement(i, [])).applyMatrix4(M); pos.push(v.clone()); all.push(v.clone()); if (Nr) nrm.push(...v.fromArray(Nr.getElement(i, [])).applyMatrix3(N).normalize().toArray()); }
    parts.push({ p, pos, nrm });
  }
  const box = new THREE.Box3().setFromPoints(all), k = K.len / (box.max.z - box.min.z), hz = box.min.z + (box.max.z - box.min.z) * K.hold, near = all.filter(v => Math.abs(v.z - hz) < 0.09 * (box.max.z - box.min.z));
  const grip = new THREE.Box3().setFromPoints(near).getCenter(new THREE.Vector3()); grip.z = hz;
  const out = new Document(), buffer = out.createBuffer(), scene = out.createScene('item'), mats = new Map();
  const acc = (type, arr) => out.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  /* the red plastic of the source is a toy's: the bakelite of the real one is a dark rust brown; its white steel is greyer */
  const bakelite = async img => {
    const { data, info } = await sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 3) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]], red = Math.max(0, Math.min(1, (r - Math.max(g, b)) / 60));
      const to = [r * 0.68 + 6, r * 0.25 + g * 0.35 + 6, r * 0.1 + b * 0.3 + 5], grey = [r * 0.66, g * 0.67, b * 0.69];
      for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, to[c] * red + grey[c] * (1 - red));
    }
    return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
  };
  const material = async sm => {
    if (mats.has(sm)) return mats.get(sm);
    const sg = sm.getExtension('KHR_materials_pbrSpecularGlossiness'), name = sm.getName() || 'knife', om = out.createMaterial(name); mats.set(sm, om);
    om.setBaseColorFactor(sg ? sg.getDiffuseFactor() : sm.getBaseColorFactor()).setMetallicFactor(sg ? 0 : sm.getMetallicFactor()).setRoughnessFactor(sg ? 1 - (sg.getGlossinessFactor() ?? 0.5) : sm.getRoughnessFactor());
    const put = async (t, set, size, tint) => { const img = t?.getImage(); if (!img) return; const m = await sharp(tint ? await bakelite(img) : img).resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer(); om[set](out.createTexture(name).setImage(m).setMimeType('image/webp')); };
    await put(sm.getBaseColorTexture() || sg?.getDiffuseTexture(), 'setBaseColorTexture', 1024, K.tint); await put(sm.getNormalTexture(), 'setNormalTexture', 512); await put(sm.getMetallicRoughnessTexture(), 'setMetallicRoughnessTexture', 256);
    return om;
  };
  for (const { p, pos, nrm } of parts) {
    const q = new Float32Array(pos.flatMap(v => [(v.x - grip.x) * k, (v.y - grip.y) * k, (v.z - grip.z) * k])), ia = p.getIndices(), uv = p.getAttribute('TEXCOORD_0');
    const prim = out.createPrimitive().setAttribute('POSITION', acc('VEC3', q)).setIndices(acc('SCALAR', ia ? new Uint32Array(ia.getArray()) : Uint32Array.from(pos, (_, i) => i)));
    if (nrm.length) prim.setAttribute('NORMAL', acc('VEC3', new Float32Array(nrm)));
    if (uv) prim.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv.getArray())));
    prim.setMaterial(await material(p.getMaterial())); scene.addChild(out.createNode('knife').setMesh(out.createMesh('knife').addPrimitive(prim)));
  }
  await out.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${OUT}/item_knife${index}.glb`, out);
  console.log(kind, 'size', box.getSize(new THREE.Vector3()).multiplyScalar(k).toArray().map(v => +v.toFixed(3)).join(' x '), 'z', ((box.min.z - hz) * k).toFixed(3), ((box.max.z - hz) * k).toFixed(3), 'triangles', parts.reduce((n, { p }) => n + (p.getIndices()?.getCount() || 0) / 3, 0));
}
