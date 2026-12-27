#!/usr/bin/env node
/* Build the guard of the fortress: models/Guard.glb, a soldier of 1812, and models/fp_musket.glb, his musket.
   Both are free models of Sketchfab (CC BY 4.0, credits in models/README.md):
     body    Infantry - rigged for UE4/5 - free download   771050587ce248498178aee2c2f88f36  Andy Woodhead
     musket  Musket                                         8dd65888025f4b34bc2d5cf7b8cc0347  Connor S. Nielsen

   The body is a British infantryman of 1815. The Dünaburg of 1812 had a Russian garrison, so his uniform is painted over
   here (PAINT): the red coat dark green, its yellow facings red, the lace of the chest into the cloth, the shako black
   with white cords, the stock at the neck black, the blue canteen of tin, the number of his regiment gone.

   His skeleton is the Unreal mannequin's: tools/char-rig.mjs puts him on the standard one. The clips need no source files:
   a body on the standard skeleton has the axes of every other such body, so the turns of the ninja's bones (Ninja.glb,
   retargeted by tools/char-clips.mjs) are his too, bone for bone; only the height and the way of the hips are worked out
   anew for the length of his legs, and the speeds of the steps with it.

   The ten pictures of the file go into one of 2048 px (ATLAS): one material, one draw call for each of the guards.

   Run: npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 sharp meshoptimizer
        node tools/guard.mjs <body.glb> <musket.glb>      OUT=<dir> instead of models/, MODELS=<dir> to read Ninja.glb from */
import { Document, NodeIO, Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RIGS, curlFingers, standardRig } from './char-rig.mjs';

const [BODY, MUSKET] = process.argv.slice(2);
if (!BODY || !MUSKET) { console.error('usage: node tools/guard.mjs <body.glb> <musket.glb>'); process.exit(1); }
const MODELS = process.env.MODELS || fileURLToPath(new URL('../models/', import.meta.url)), OUT = process.env.OUT || MODELS;
const TRIS = 20000, HEIGHT = 2.0;   // with the shako: a man of 1.75 m under it
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const clean = s => s.replace(/_\d+$/, ''), V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion();
const parentNode = n => n.listParents().find(p => p instanceof Node);

/* ---------- the pictures ---------- */
const GREEN = [26, 51, 37], RED = [150, 20, 20], TIN = [104, 106, 104], BLACK = [30, 30, 33];
const mix = (a, b, k) => a + (b - a) * k, lum = (r, g, b) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
// x, y: 0…1 over the picture; → the new colour of a pixel
const PAINT = {
  Jacket(r, g, b, x, y) {
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = hi ? (hi - lo) / hi : 0; if (hi < 20) return [r, g, b];
    const red = Math.min(1, Math.max(0, sat * (r - Math.max(g, b)) / Math.max(1, r) * 1.2)), yellow = (1 - red) * Math.min(1, Math.max(0, (Math.min(r, g) - b) / Math.max(1, r) * 1.2)), lace = y > 0.6 ? (1 - sat) * +(hi > 60) : 0, sh = 0.7 + 0.3 * hi / 255;
    return [r, g, b].map((c, i) => mix(c * (1 - red - yellow) + GREEN[i] * red * sh + RED[i] * yellow * sh, GREEN[i], lace));
  },
  Shako(r, g, b, x, y) {
    if (r > 120 && b < 0.6 * r) { const l = lum(r, g, b); return [225 * l, 220 * l, 208 * l]; }   // the cords
    if (r > 170 && g > 170 && b > 170) return [176, 140, 66];   // the badge: brass
    return [r, g, b].map((c, i) => c * 0.36 + BLACK[i] * 0.25);
  },
  Head_1: (r, g, b) => (b > r * 1.35 && b > 60 && g < b * 0.85 ? BLACK.map(c => c * (0.7 + 0.9 * lum(r, g, b))) : [r, g, b]),
  Bags_1(r, g, b, x, y) {
    const tin = (x > 0.72 && y < 0.45) || (x > 0.66 && y > 0.48 && y < 0.6);   // the canteen and its rim, the number on it
    if (tin && b > r * 1.1 || (x > 0.75 && x < 0.95 && y > 0.09 && y < 0.27)) return TIN.map(c => c * (0.85 + 0.4 * Math.min(0.5, lum(r, g, b))));
    if (b > r * 1.15 && x < 0.6) return [186, 186, 186];   // the number on the bread bag
    if (r > 110 && g > 0.7 * r && b < 0.6 * r) { const l = lum(r, g, b); return [150 * l, 116 * l, 52 * l]; }   // the plate on the crossed belts: brass, not yellow paint
    return [r, g, b];
  },
  Pack: (r, g, b, x, y) => (x > 0.68 && x < 0.8 && y > 0.52 && y < 0.65 && Math.min(r, g, b) > 35 ? [104, 70, 14] : [r, g, b]),   // the number on the knapsack
};
const ATLAS = { Jacket: [0, 0, 2], Head_1: [2, 0, 2], Trousers: [0, 2, 1], Pack: [1, 2, 1], Bags_1: [2, 2, 1], Shako: [3, 2, 1], Hands: [0, 3, 1], Shoes: [1, 3, 1], Sling: [2, 3, 1], Buttons: [3, 3, 1] };   // the tile of 1/4: column, row, how many
// the black between the pieces of a picture takes the colour of the piece beside it: thinned out and in a smaller picture, the
// edges of the cloth would draw it in as dark seams
function grow(data, w, h, times = 14) {
  let edge = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) edge[k] = +(Math.max(data[k * 3], data[k * 3 + 1], data[k * 3 + 2]) > 10);
  for (let n = 0; n < times; n++) {
    const next = edge.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const k = y * w + x; if (edge[k]) continue; let c = 0, r = 0, g = 0, b = 0;
      for (const o of [-1, 1, -w, w]) if (edge[k + o]) { const i = (k + o) * 3; c++; r += data[i]; g += data[i + 1]; b += data[i + 2]; }
      if (c) { data[k * 3] = r / c; data[k * 3 + 1] = g / c; data[k * 3 + 2] = b / c; next[k] = 1; }
    }
    edge = next;
  }
}
async function picture(tex, px, fn) {
  const { data, info } = await sharp(tex.getImage()).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }), w = info.width, h = info.height;
  grow(data, w, h);
  if (fn) for (let i = 0, k = 0; k < w * h; k++, i += 3) { const c = fn(data[i], data[i + 1], data[i + 2], (k % w) / w, Math.floor(k / w) / h); for (let j = 0; j < 3; j++) data[i + j] = Math.max(0, Math.min(255, Math.round(c[j]))); }
  return sharp(data, { raw: { width: w, height: h, channels: 3 } }).resize(px, px).png().toBuffer();
}
// one picture of all: colour, normals, and roughness with metalness (the factors of each material in it)
async function atlas(mats, size, one, ground) {
  const layers = [];
  for (const [name, [i, j, n]] of Object.entries(ATLAS)) { const m = mats.get(name), t = size / 4; if (!m) throw new Error('no material ' + name); layers.push({ input: await one(m, name, t * n), left: i * t, top: j * t }); }
  return sharp({ create: { width: size, height: size, channels: 3, background: ground } }).composite(layers).removeAlpha();
}
const flat = (px, c) => sharp({ create: { width: px, height: px, channels: 3, background: { r: c[0], g: c[1], b: c[2] } } }).png().toBuffer();

/* ---------- the soldier ---------- */
const byName = d => new Map(d.getRoot().listNodes().map(n => [n.getName(), n]));
async function soldier() {
  const doc = await io.read(BODY), root = doc.getRoot(), ninja = await io.read(path.join(MODELS, 'Ninja.glb'));
  const skin0 = ninja.getRoot().listSkins()[0], ibm = skin0.getInverseBindMatrices(), ref = new Map();
  skin0.listJoints().forEach((j, i) => { const p = V(), q = Q(); new THREE.Matrix4().fromArray(ibm.getElement(i, [])).invert().decompose(p, q, V()); ref.set(j.getName(), { p, q }); });
  standardRig(doc, { map: RIGS.unreal, kill: ['Musket'], height: HEIGHT }, ref, ref, clean);

  // ---- one material of all
  const mats = new Map(root.listMaterials().map(m => [m.getName(), m]));
  const color = await atlas(mats, 2048, (m, n, px) => picture(m.getBaseColorTexture(), px, PAINT[n]), '#000');
  const normal = await atlas(mats, 1024, (m, n, px) => (m.getNormalTexture() ? picture(m.getNormalTexture(), px) : flat(px, [128, 128, 255])), { r: 128, g: 128, b: 255 });
  const rough = await atlas(mats, 1024, (m, n, px) => { const t = m.getMetallicRoughnessTexture(), r = Math.max(n === 'Bags_1' || n === 'Pack' ? 0.55 : n === 'Head_1' || n === 'Hands' ? 0.6 : 0.5, m.getRoughnessFactor()), k = n === 'Jacket' || n === 'Trousers' ? 0 : m.getMetallicFactor(); return t ? picture(t, px, (a, b, c) => [0, Math.max(b * m.getRoughnessFactor(), r * 160), c * k]) : flat(px, [0, 255 * r, 255 * k]); }, '#00ff00');
  const tex = async (name, img, q) => doc.createTexture(name).setImage(await img.webp({ quality: q }).toBuffer()).setMimeType('image/webp');
  const mat = doc.createMaterial('Guard').setBaseColorTexture(await tex('color', color, 84)).setNormalTexture(await tex('normal', normal, 82)).setMetallicRoughnessTexture(await tex('rough', rough, 80)).setMetallicFactor(1).setRoughnessFactor(1);

  // ---- thinned out, the picture coordinates into the tiles, one mesh
  const nodes = root.listNodes().filter(n => n.getMesh()), prims = nodes.map(n => n.getMesh().listPrimitives()[0]), all = prims.reduce((a, p) => a + p.getIndices().getCount() / 3, 0);
  const P = [], N = [], T = [], J = [], W = [], I = [];
  for (const p of prims) {
    const get = s => p.getAttribute(s).getArray(), name = p.getMaterial().getName(), pos = get('POSITION'), uv = get('TEXCOORD_0'), idx = p.getIndices().getArray(), [ci, cj, n] = ATLAS[name];
    const keep = TRIS / all * (name === 'Head_1' ? 1.8 : name === 'Buttons' ? 0.5 : 1), want = Math.max(36, Math.floor(idx.length * Math.min(1, keep) / 3) * 3);
    const [dst, err] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, uv, 2, [0.5, 0.5], null, want, 0.05);
    let lo = 1e9, hi = -1e9; for (const x of uv) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    console.log(' ', name.padEnd(9), idx.length / 3, '→', dst.length / 3, 'triangles, error', err.toFixed(4), 'uv', lo.toFixed(2), hi.toFixed(2));
    const map = new Map(), base = P.length / 3, nn = get('NORMAL'), jj = get('JOINTS_0'), ww = get('WEIGHTS_0');
    for (const v of dst) {
      if (!map.has(v)) {
        map.set(v, map.size); P.push(...pos.subarray(v * 3, v * 3 + 3)); N.push(...nn.subarray(v * 3, v * 3 + 3)); J.push(...jj.subarray(v * 4, v * 4 + 4)); W.push(...ww.subarray(v * 4, v * 4 + 4));
        const f = c => Math.min(0.998, Math.max(0.002, c - Math.floor(c === 1 ? 0 : c))); T.push((ci + f(uv[v * 2]) * n) / 4, (cj + f(uv[v * 2 + 1]) * n) / 4);
      }
      I.push(base + map.get(v));
    }
  }
  const buf = root.listBuffers()[0], acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf), skin = nodes[0].getSkin(), rig = parentNode(nodes[0]);
  for (const n of nodes) { n.getMesh().dispose(); n.dispose(); }
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint32Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T))).setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(J))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(W)));
  rig.addChild(doc.createNode('Guard').setMesh(doc.createMesh('Guard').addPrimitive(prim)).setSkin(skin));
  for (const [, m] of mats) m.dispose();

  clips(doc, ninja); closeHands(doc); curlFingers(doc);
  await doc.transform(dedup(), prune({ keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(OUT, 'Guard.glb'); await io.write(out, doc); console.log('wrote', out, I.length / 3, 'triangles, clips', root.listAnimations().map(a => a.getName()).join(','));
}

// the ninja's hands lie half open on a thick handguard; round the thin stock of a musket the fingers close further: every
// joint of the index turns GRIP times as far from its rest (curlFingers lays the other three by it), the thumb a little
const GRIP = { index: 1.9, thumb: 1.15 };
function closeHands(doc) {
  const root = doc.getRoot(), e = [], q = new THREE.Quaternion(), rest = new THREE.Quaternion(), ax = new THREE.Vector3(), seen = new Set();
  for (const a of root.listAnimations()) for (const c of a.listChannels()) {
    const n = c.getTargetNode(), k = GRIP[(/^(index|thumb)_0\d_[lr]$/.exec(n.getName()) || [])[1]], out = c.getSampler().getOutput(); if (!k || seen.has(out)) continue; seen.add(out);
    rest.fromArray(n.getRotation());
    for (let i = 0; i < out.getCount(); i++) {
      q.copy(rest).invert().multiply(new THREE.Quaternion().fromArray(out.getElement(i, e))); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      const s = Math.hypot(q.x, q.y, q.z), t = 2 * Math.atan2(s, q.w); if (s < 1e-6) continue;
      out.setElement(i, q.setFromAxisAngle(ax.set(q.x / s, q.y / s, q.z / s), Math.min(1.75, t * k)).premultiply(rest).toArray());
    }
  }
}

/* ---------- the clips of another body on the standard skeleton ---------- */
function poser(doc) {
  const obj = new Map(), scene = new THREE.Object3D(), nodes = doc.getRoot().listNodes();
  for (const n of nodes) { const o = new THREE.Object3D(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); obj.set(n, o); }
  for (const n of nodes) { const p = parentNode(n); (p ? obj.get(p) : scene).add(obj.get(n)); }
  scene.updateMatrixWorld(true); const by = byName(doc), at = n => obj.get(by.get(n)).getWorldPosition(V());
  return { obj, scene, by, at, low: () => Math.min(...['foot_l', 'foot_r', 'ball_l', 'ball_r'].map(n => at(n).y)), leg: at('thigh_l').distanceTo(at('calf_l')) + at('calf_l').distanceTo(at('foot_l')) };
}
function clips(doc, from) {
  const root = doc.getRoot(), S = poser(from), T = poser(doc), k = T.leg / S.leg, hipsRest = T.at('Hips'), buf = root.listBuffers()[0], hip = S.by.get('Hips'), hipT = T.by.get('Hips');
  const inv = new THREE.Matrix4().copy(T.obj.get(hipT).parent.matrixWorld).invert();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  for (const a of from.getRoot().listAnimations()) {
    const anim = doc.createAnimation(a.getName()), rot = [], times = new Set(); let move = null;
    for (const c of a.listChannels()) {
      const n = c.getTargetNode().getName(), s = c.getSampler(), t = Float32Array.from(s.getInput().getArray()); for (const x of t) times.add(x);
      if (c.getTargetPath() === 'translation') { if (n === 'Hips') move = c; continue; }
      if (!T.by.get(n)) throw new Error('no bone ' + n);
      const v = new Float32Array(t.length * 4); for (let i = 0; i < t.length; i++) v.set(s.getOutput().getElement(i, []), i * 4);
      rot.push({ n, t, v });
      const sm = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(acc('SCALAR', t)).setOutput(acc('VEC4', v));
      anim.addSampler(sm); anim.addChannel(doc.createAnimationChannel().setTargetNode(T.by.get(n)).setTargetPath('rotation').setSampler(sm));
    }
    // the hips: across the ground by the length of the legs, up and down so that the feet stand on it
    const ts = [...times].sort((x, y) => x - y), q = Q(), q2 = Q(), mt = move && move.getSampler().getInput().getArray(), low = [], hs = [], e = [];
    const turn = (P, t) => { for (const { n, t: tt, v } of rot) { let i = 0; while (i < tt.length - 1 && tt[i + 1] <= t) i++; const j = Math.min(i + 1, tt.length - 1), f = j > i ? Math.min(1, Math.max(0, (t - tt[i]) / (tt[j] - tt[i]))) : 0; P.obj.get(P.by.get(n)).quaternion.copy(q.fromArray(v, i * 4).slerp(q2.fromArray(v, j * 4), f)); } };
    const pos = t => { let i = 0; while (i < mt.length - 1 && mt[i + 1] <= t) i++; const j = Math.min(i + 1, mt.length - 1), f = j > i ? Math.min(1, Math.max(0, (t - mt[i]) / (mt[j] - mt[i]))) : 0, o = move.getSampler().getOutput(), a0 = o.getElement(i, []).slice(), b0 = o.getElement(j, []); return a0.map((x, c) => x + (b0[c] - x) * f); };
    if (move) {
      for (const t of ts) { turn(S, t); S.obj.get(hip).position.fromArray(pos(t)); S.scene.updateMatrixWorld(true); low.push(S.low()); hs.push(S.at('Hips')); }
      const ground = Math.min(...low), out = new Float32Array(ts.length * 3);
      ts.forEach((t, i) => { turn(T, t); T.scene.updateMatrixWorld(true); const up = T.at('Hips').y - T.low(); V(hipsRest.x + (hs[i].x - hs[0].x) * k, (low[i] - ground) * k + up, hipsRest.z + (hs[i].z - hs[0].z) * k).applyMatrix4(inv).toArray(out, i * 3); });
      const sm = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(acc('SCALAR', Float32Array.from(ts))).setOutput(acc('VEC3', out));
      anim.addSampler(sm); anim.addChannel(doc.createAnimationChannel().setTargetNode(hipT).setTargetPath('translation').setSampler(sm));
    }
    const x = { ...a.getExtras() }; if (x.speed) x.speed = Math.round(x.speed * k * 1000) / 1000; anim.setExtras(x);
  }
  console.log('  legs', T.leg.toFixed(3), 'm, the ninja\'s', S.leg.toFixed(3));
}

/* ---------- the musket: metres, the muzzle along +z, the top +y, the wrist of the stock at the origin ---------- */
async function musket() {
  const doc = await io.read(MUSKET), root = doc.getRoot(), LONG = 1.49, WRIST = 0.225;   // the Brown Bess; the wrist: this share of the length from the butt
  const node = root.listNodes().find(n => n.getMesh()), M = new THREE.Matrix4().fromArray(node.getWorldMatrix()), p = node.getMesh().listPrimitives()[0], pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), n = pos.getCount();
  const R = new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(M), R3 = new THREE.Matrix3().getNormalMatrix(R), A = new Float32Array(n * 3), B = new Float32Array(n * 3), box = new THREE.Box3(), v = V();
  for (let i = 0; i < n; i++) { v.fromArray(pos.getElement(i, [])).applyMatrix4(R); box.expandByPoint(v); v.toArray(A, i * 3); v.fromArray(nor.getElement(i, [])).applyMatrix3(R3).normalize().toArray(B, i * 3); }
  const s = LONG / (box.max.z - box.min.z), z0 = box.min.z + (box.max.z - box.min.z) * WRIST, near = []; for (let i = 0; i < n; i++) if (Math.abs(A[i * 3 + 2] - z0) * s < 0.03) near.push(A[i * 3 + 1]);
  const y0 = near.length ? (Math.min(...near) + Math.max(...near)) / 2 : (box.min.y + box.max.y) / 2, x0 = (box.min.x + box.max.x) / 2;
  for (let i = 0; i < n; i++) { A[i * 3] = (A[i * 3] - x0) * s; A[i * 3 + 1] = (A[i * 3 + 1] - y0) * s; A[i * 3 + 2] = (A[i * 3 + 2] - z0) * s; }
  const buf = root.listBuffers()[0], acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf), scene = root.listScenes()[0];
  p.setAttribute('POSITION', acc('VEC3', A)).setAttribute('NORMAL', acc('VEC3', B)); for (const a of ['TANGENT', 'COLOR_0', 'TEXCOORD_1']) p.setAttribute(a, null);
  const mesh = node.getMesh(); for (const o of root.listNodes()) o.dispose(); scene.addChild(doc.createNode('Musket').setMesh(mesh));
  for (const t of root.listTextures()) t.setImage(await sharp(t.getImage()).resize(512, 512, { fit: 'inside' }).webp({ quality: 82 }).toBuffer()).setMimeType('image/webp');
  const profile = z => { let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) if (Math.abs(A[i * 3 + 2] - z) < 0.06) { lo = Math.min(lo, A[i * 3 + 1]); hi = Math.max(hi, A[i * 3 + 1]); } return lo > hi ? '-' : lo.toFixed(3) + '…' + hi.toFixed(3); };
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(OUT, 'fp_musket.glb'); await io.write(out, doc);
  console.log('wrote', out, p.getIndices().getCount() / 3, 'triangles; from the butt', (-(z0 - box.min.z) * s).toFixed(2), 'to the muzzle', ((box.max.z - z0) * s).toFixed(2), '; its height at the wrist', profile(0), ', 0.1', profile(0.1), ', 0.35', profile(0.35), ', the muzzle', profile(1.1));
}
await soldier(); await musket();
