/* Give a character of any humanoid rig the one skeleton of the game (used by tools/character.mjs for the bodies with
   `rig` in CHARS).

   The first bodies came on Mixamo skeletons and only their bones had to be renamed. The later ones do not: a Blender
   Rigify rig of 597 joints (controls, mechanics, faces), a Character Creator one, the Unreal mannequin, a hand-made one
   with a tail. Here the body is taken off its own skeleton and put on a clean one:

     space    the bind pose is turned upright (face +z, the left at +x), scaled to metres, the soles on the ground;
     bones    only the standard bones stay (names of avatar.js), in the hierarchy of Mixamo, each at its place in the bind
              pose. The rest (twists, pelvis halves, faces, ears, a tail) are not animated by any clip of the game: their
              weights go to the nearest standard bone above them, which moves the skin just the same, and a figure has
              ~50 bones to work out a frame instead of up to 600;
     axes     every bone gets the axes of the same bone of the Mixamo T-pose (ref), turned by the least turn that lays it
              along the limb as it is in this body; the hands by the whole frame of the knuckles. So a limb takes the turn
              of the source's limb in the world as it is, whether this body was bound in a T- or an A-pose
              (tools/char-clips.mjs, ABSOLUTE; the Carry clip of character.mjs);
     things   what hangs on a bone without a skin (a holster, glasses) becomes skin of that bone; morph targets are baked
              at their default weights. */
import { Node } from '@gltf-transform/core';
import * as THREE from 'three';

const PARENT = { Hips: null, Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' };
const LINE = ['UpperArm', 'LowerArm', 'Fist'], FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
for (const [S, s] of [['L', 'l'], ['R', 'r']]) {
  PARENT['Shoulder' + S] = 'Spine2'; PARENT['UpperArm' + S] = 'Shoulder' + S; PARENT['LowerArm' + S] = 'UpperArm' + S; PARENT['Fist' + S] = 'LowerArm' + S;
  for (const f of FINGERS) for (let i = 1; i <= 3; i++) PARENT[`${f}_0${i}_${s}`] = i === 1 ? 'Fist' + S : `${f}_0${i - 1}_${s}`;
  PARENT['thigh_' + s] = 'Hips'; PARENT['calf_' + s] = 'thigh_' + s; PARENT['foot_' + s] = 'calf_' + s; PARENT['ball_' + s] = 'foot_' + s;
}
// the bone a limb bone points at
const AIM = {};
for (const [S, s] of [['L', 'l'], ['R', 'r']]) {
  AIM['UpperArm' + S] = 'LowerArm' + S; AIM['LowerArm' + S] = 'Fist' + S; AIM['thigh_' + s] = 'calf_' + s; AIM['calf_' + s] = 'foot_' + s;
  for (const f of FINGERS) for (let i = 1; i <= 2; i++) AIM[`${f}_0${i}_${s}`] = `${f}_0${i + 1}_${s}`;
}
const NEED = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap(S => ['Shoulder' + S, ...LINE.map(n => n + S)]), ...['l', 'r'].flatMap(s => ['thigh_' + s, 'calf_' + s, 'foot_' + s, 'ball_' + s])];

/* ---------- the names of the rigs ---------- */
const both = f => ({ ...f('L', 'l', 'Left'), ...f('R', 'r', 'Right') });
const fingers = (s, name) => Object.fromEntries(FINGERS.flatMap(f => [1, 2, 3].map(i => [name(f, i), `${f}_0${i}_${s}`])));
const RIGIFY = { 'DEF-spine': 'Hips', 'DEF-spine.001': 'Spine', 'DEF-spine.002': 'Spine1', 'DEF-spine.003': 'Spine2', 'DEF-spine.004': 'Neck', 'DEF-spine.006': 'Head',
  ...both((S, s) => ({ ['DEF-shoulder.' + S]: 'Shoulder' + S, ['DEF-upper_arm.' + S]: 'UpperArm' + S, ['DEF-forearm.' + S]: 'LowerArm' + S, ['DEF-hand.' + S]: 'Fist' + S,
    ['DEF-thigh.' + S]: 'thigh_' + s, ['DEF-shin.' + S]: 'calf_' + s, ['DEF-foot.' + S]: 'foot_' + s, ['DEF-toe.' + S]: 'ball_' + s,
    ...fingers(s, (f, i) => f === 'thumb' ? `DEF-thumb.0${i}.${S}` : `DEF-f_${f}.0${i}.${S}`) })) };
const CC = { CC_Base_Hip: 'Hips', CC_Base_Waist: 'Spine', CC_Base_Spine01: 'Spine1', CC_Base_Spine02: 'Spine2', CC_Base_NeckTwist01: 'Neck', CC_Base_Head: 'Head',
  ...both((S, s) => { const p = `CC_Base_${S}_`, F = { thumb: 'Thumb', index: 'Index', middle: 'Mid', ring: 'Ring', pinky: 'Pinky' };
    return { [p + 'Clavicle']: 'Shoulder' + S, [p + 'Upperarm']: 'UpperArm' + S, [p + 'Forearm']: 'LowerArm' + S, [p + 'Hand']: 'Fist' + S,
      [p + 'Thigh']: 'thigh_' + s, [p + 'Calf']: 'calf_' + s, [p + 'Foot']: 'foot_' + s, [p + 'ToeBase']: 'ball_' + s, ...fingers(s, (f, i) => p + F[f] + i) }; }) };
const UNREAL = { pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', head: 'Head',
  ...both((S, s) => ({ ['clavicle_' + s]: 'Shoulder' + S, ['upperarm_' + s]: 'UpperArm' + S, ['lowerarm_' + s]: 'LowerArm' + S, ['hand_' + s]: 'Fist' + S,
    ['thigh_' + s]: 'thigh_' + s, ['calf_' + s]: 'calf_' + s, ['foot_' + s]: 'foot_' + s, ['ball_' + s]: 'ball_' + s, ...fingers(s, (f, i) => `${f}_0${i}_${s}`) })) };
const ASHER = { pelvis: 'Hips', spine_lower: 'Spine', spine_mid: 'Spine1', spine_upper: 'Spine2', neck: 'Neck', head: 'Head',
  ...both((S, s) => ({ ['shoulder.' + s]: 'Shoulder' + S, ['bicep.' + s]: 'UpperArm' + S, ['forearm.' + s]: 'LowerArm' + S, ['hand.' + s]: 'Fist' + S,
    ['femur.' + s]: 'thigh_' + s, ['shin.' + s]: 'calf_' + s, ['foot.' + s]: 'foot_' + s, ['toes.' + s]: 'ball_' + s,
    ...fingers(s, (f, i) => `${f === 'thumb' || f === 'pinky' ? f : f + '_finger'}_${['base', 'mid', 'tip'][i - 1]}.${s}`) })) };
export const RIGS = { rigify: RIGIFY, cc: CC, unreal: UNREAL, asher: ASHER };

const V = (...a) => new THREE.Vector3(...a), M4 = a => new THREE.Matrix4().fromArray(a);
const parentNode = n => n.listParents().find(p => p instanceof Node);

// the bind pose of the Mixamo skeleton of a clip: standard name → { p, q }
export function bindOfRef(doc, nameOf) {
  const skin = doc.getRoot().listSkins()[0], ibm = skin.getInverseBindMatrices(), out = new Map();
  skin.listJoints().forEach((j, i) => { const s = nameOf(j.getName()); if (!s) return; const p = V(), q = new THREE.Quaternion(); M4(ibm.getElement(i, [])).invert().decompose(p, q, V()); out.set(s, { p, q }); });
  return out;
}

// only TEXCOORD_0 is kept: a picture that asks for another set (copies of the first, by some exporters) is moved to it
function oneUv(prim) {
  const m = prim.getMaterial(); if (!m) return;
  for (const s of ['BaseColor', 'Normal', 'MetallicRoughness', 'Occlusion', 'Emissive']) {
    const info = m[`get${s}TextureInfo`](), k = info ? info.getTexCoord() : 0; if (!k) continue;
    const A = prim.getAttribute('TEXCOORD_0').getArray(), B = prim.getAttribute('TEXCOORD_' + k).getArray();
    if (A.some((v, i) => Math.abs(v - B[i]) > 1e-4)) throw new Error(`${m.getName()}: ${s} lies on picture coordinates of its own`);
    info.setTexCoord(0);
  }
}
// cfg: { map: clean joint name → standard name, kill: [materials], drop: [static mesh or parent names], fit }; height in metres
// fit: { bones: [x, y, z], parts: { material: [[x, y, z], [x, y, z]] } } for a file whose parts lost their common space on
// the export: the scale that brings the joints of the bind pose to metres, and the scale and shift of each part to them
export function standardRig(doc, { map, kill = [], drop = [], fit = null, under = {}, height }, ref, hands, clean) {
  const root = doc.getRoot(), skin = root.listSkins()[0], joints = skin.listJoints(), ibm = skin.getInverseBindMatrices(), jointAt = new Map(joints.map((j, i) => [j, i]));
  if (root.listSkins().length > 1) throw new Error('one skin expected, there are ' + root.listSkins().length);
  const bind = joints.map((_, i) => { const m = M4(ibm.getElement(i, [])).invert(); return fit ? m.premultiply(new THREE.Matrix4().makeScale(...fit.bones)) : m; }), stdOf = j => map[clean(j.getName())], at = new Map();
  joints.forEach((j, i) => { const s = stdOf(j); if (s) { if (at.has(s)) throw new Error('two bones for ' + s); at.set(s, i); } });
  const missing = NEED.filter(n => !at.has(n)); if (missing.length) throw new Error('no bone for ' + missing.join(', '));
  const names = Object.keys(PARENT).filter(n => at.has(n)), index = new Map(names.map((n, i) => [n, i])), pos0 = n => V().setFromMatrixPosition(bind[at.get(n)]);

  // ---- where the weights of the other bones go: the nearest standard bone above; none above (the parts of a Rigify face hang on its controls): the nearest in the bind pose
  const folded = new Map(), to = joints.map((j, i) => {
    let o = j; while (o && !stdOf(o)) o = parentNode(o);
    let s = o && stdOf(o);
    if (!s) { const p = V().setFromMatrixPosition(bind[i]); let best = 1e9; for (const n of names) { const d = pos0(n).distanceTo(p); if (d < best) { best = d; s = n; } } }
    if (!stdOf(j)) folded.set(clean(j.getName()), s);
    return index.get(s);
  });

  // ---- the space: upright, face +z, the left at +x (the axes of the file, told by the bones)
  const snap = v => { const a = v.toArray(), k = a.map(Math.abs).indexOf(Math.max(...a.map(Math.abs))); return V().setComponent(k, Math.sign(a[k])); };
  const up = snap(pos0('Head').sub(pos0('Hips'))), left = snap(pos0('thigh_l').sub(pos0('thigh_r'))), front = V().crossVectors(left, up);
  if (Math.abs(up.dot(left)) > 0.01) throw new Error('cannot tell the axes of the file');
  const N = new THREE.Matrix4().makeBasis(left, up, front).transpose();

  // ---- the pieces: skinned ones and things on bones, as plain arrays in that space
  const used = new Set(), pieces = [];
  const gather = (prim, M, bone, weights) => {
    oneUv(prim);
    const mat = prim.getMaterial(), pa = prim.getAttribute('POSITION'), na = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), n = pa.getCount();
    const G = new THREE.Matrix4().multiplyMatrices(N, M), G3 = new THREE.Matrix3().getNormalMatrix(G), P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), JJ = new Uint8Array(n * 4), WW = new Float32Array(n * 4), v = V(), e = [], w = [];
    const morphs = prim.listTargets().map((t, i) => [t, (weights || [])[i] || 0]).filter(x => x[1]);
    for (let i = 0; i < n; i++) {
      v.fromArray(pa.getElement(i, e)); for (const [t, k] of morphs) { const a = t.getAttribute('POSITION'); if (a) { a.getElement(i, e); v.x += e[0] * k; v.y += e[1] * k; v.z += e[2] * k; } }
      v.applyMatrix4(G).toArray(P, i * 3);
      v.fromArray(na.getElement(i, e)).applyMatrix3(G3).normalize().toArray(Nn, i * 3);
      if (bone != null) { JJ[i * 4] = bone; WW[i * 4] = 1; used.add(bone); continue; }
      J.getElement(i, e); W.getElement(i, w); const sum = new Map(); let all = 0;
      for (let k = 0; k < 4; k++) if (w[k] > 0) { sum.set(to[e[k]], (sum.get(to[e[k]]) || 0) + w[k]); all += w[k]; }
      if (!all) { sum.set(index.get('Hips'), 1); all = 1; }
      [...sum].sort((a, b) => b[1] - a[1]).forEach(([b, x], k) => { JJ[i * 4 + k] = b; WW[i * 4 + k] = x / all; used.add(b); });
    }
    const ix = prim.getIndices(), I = ix ? Uint32Array.from(ix.getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
    if (G.determinant() < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    pieces.push({ mat, P, N: Nn, uv: uv ? Float32Array.from({ length: n * 2 }, (_, i) => uv.getElement(i >> 1, e)[i & 1]) : new Float32Array(n * 2), J: JJ, W: WW, I });
  };
  for (const n of root.listNodes()) {
    const mesh = n.getMesh(); if (!mesh) continue;
    const family = [n.getName(), parentNode(n)?.getName() || ''];
    if (!n.getSkin() && family.some(s => drop.some(d => s.startsWith(d)))) { console.log('  dropped', family[0]); continue; }
    let M = new THREE.Matrix4(), bone = null;
    if (!n.getSkin()) {
      let j = n; while (j && !jointAt.has(j)) j = parentNode(j);
      if (!j) { console.log('  dropped', n.getName(), '(on no bone)'); continue; }
      const i = jointAt.get(j); bone = to[i];
      M = bind[i].clone().multiply(M4(j.getWorldMatrix()).invert()).multiply(M4(n.getWorldMatrix()));
      console.log('  thing', n.getName(), 'on', names[bone]);
    }
    for (const p of mesh.listPrimitives()) { if (kill.includes(p.getMaterial()?.getName())) { console.log('  dropped', n.getName(), 'of', p.getMaterial().getName()); continue; } const f = fit && fit.parts[p.getMaterial()?.getName()];
      gather(p, f ? new THREE.Matrix4().makeTranslation(...f[1]).multiply(new THREE.Matrix4().makeScale(...f[0])) : M, bone, n.getWeights().length ? n.getWeights() : mesh.getWeights()); }
  }

  // ---- metres, the soles on the ground, the hips over the origin
  let lo = 1e9, hi = -1e9; for (const p of pieces) for (let i = 1; i < p.P.length; i += 3) { lo = Math.min(lo, p.P[i]); hi = Math.max(hi, p.P[i]); }
  const s = height / (hi - lo), h = pos0('Hips').applyMatrix4(N), S = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-h.x, -lo, -h.z)), v = V();
  for (const p of pieces) for (let i = 0; i < p.P.length; i += 3) v.fromArray(p.P, i).applyMatrix4(S).toArray(p.P, i);
  // under: { material: height } — what is higher is hidden (the hair in a hat) and left out
  for (const p of pieces) { const top = under[p.mat?.getName()]; if (top) { const I = []; for (let i = 0; i < p.I.length; i += 3) if ([0, 1, 2].some(k => p.P[p.I[i + k] * 3 + 1] < top)) I.push(p.I[i], p.I[i + 1], p.I[i + 2]); console.log('  under', top, 'm:', p.I.length / 3, '→', I.length / 3, 'triangles of', p.mat.getName()); p.I = Uint32Array.from(I); } }
  const T = new Map(names.map(n => [n, pos0(n).applyMatrix4(N).applyMatrix4(S)]));

  // ---- the axes: A — the turn of each bone from the T-pose of ref to this body
  const A = new Map(), Q = () => new THREE.Quaternion(), dir = (P, a, b) => V().subVectors(P(b), P(a)).normalize(), B = n => T.get(n), W = n => hands.get(n).p, R = n => (ref.get(n) || hands.get(n)).p;
  const handFrame = (P, S, s) => { const y = dir(P, 'Fist' + S, 'middle_01_' + s), x = V().subVectors(P('index_01_' + s), P('pinky_01_' + s)), z = V().crossVectors(x, y).normalize(); return new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z); };
  for (const n of names) {   // parents come first in PARENT
    const up1 = PARENT[n], limb = /^(LowerArm|Fist|thumb|index|middle|ring|pinky|calf|foot|ball)/.test(n), a = limb ? A.get(up1).clone() : Q();
    const s = n.slice(-1).toLowerCase(), S = s.toUpperCase();
    if (n.startsWith('Fist') && ['middle_01_', 'index_01_', 'pinky_01_'].every(f => T.has(f + s))) a.setFromRotationMatrix(handFrame(B, S, s).multiply(handFrame(W, S, s).transpose()));
    else if (AIM[n] && T.has(AIM[n])) a.premultiply(Q().setFromUnitVectors(dir(R, n, AIM[n]).applyQuaternion(a), dir(B, n, AIM[n])));
    else if (/^(foot|ball)/.test(n)) a.identity();   // the feet are flat in both
    A.set(n, a);
  }
  const world = new Map(names.map(n => [n, new THREE.Matrix4().compose(T.get(n), A.get(n).clone().multiply((ref.get(n) || hands.get(n)).q), V(1, 1, 1))]));

  // ---- the new document: everything of the old scene out, the clean skeleton and the pieces in
  for (const a of root.listAnimations()) { for (const c of a.listChannels()) c.dispose(); for (const x of a.listSamplers()) x.dispose(); a.dispose(); }
  for (const m of root.listMeshes()) { for (const p of m.listPrimitives()) p.dispose(); m.dispose(); }
  for (const x of root.listSkins()) x.dispose();
  for (const n of root.listNodes()) n.dispose();
  const scene = root.getDefaultScene() || root.listScenes()[0], buf = root.listBuffers()[0], rig = doc.createNode('Rig'), nodes = new Map(); scene.addChild(rig);
  for (const n of names) {
    const o = doc.createNode(n), up1 = PARENT[n] && nodes.get(PARENT[n]), p = V(), q = Q(); nodes.set(n, o); (up1 || rig).addChild(o);
    (up1 ? world.get(PARENT[n]).clone().invert().multiply(world.get(n)) : world.get(n)).decompose(p, q, V()); o.setTranslation(p.toArray()).setRotation(q.toArray());
  }
  const inv = new Float32Array(names.length * 16); names.forEach((n, i) => world.get(n).clone().invert().toArray(inv, i * 16));
  const sk = doc.createSkin('Skin').setSkeleton(nodes.get('Hips')).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(inv).setBuffer(buf)); for (const n of names) sk.addJoint(nodes.get(n));
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  pieces.forEach((p, i) => {
    const prim = doc.createPrimitive().setMaterial(p.mat).setIndices(acc('SCALAR', p.I)).setAttribute('POSITION', acc('VEC3', p.P)).setAttribute('NORMAL', acc('VEC3', p.N)).setAttribute('TEXCOORD_0', acc('VEC2', p.uv)).setAttribute('JOINTS_0', acc('VEC4', p.J)).setAttribute('WEIGHTS_0', acc('VEC4', p.W));
    rig.addChild(doc.createNode('piece' + i).setMesh(doc.createMesh('piece' + i).addPrimitive(prim)).setSkin(sk));
  });
  console.log('  rig:', joints.length, 'joints →', names.length + '; folded:', [...new Set([...folded].filter(([n]) => !/_end|^(MCH|ORG|VIS)|tweak|_fk|_ik/.test(n)).map(([n, t]) => n + '→' + t))].join(' ').slice(0, 900));
  console.log('  heights: hips', T.get('Hips').y.toFixed(2), 'head bone', T.get('Head').y.toFixed(2), 'shoulders', T.get('UpperArmL').y.toFixed(2), 'arm', (T.get('UpperArmL').distanceTo(T.get('LowerArmL')) + T.get('LowerArmL').distanceTo(T.get('FistL'))).toFixed(2), 'of', height, 'm');
}

// the clips move a thumb and an index (their skeletons have no more): the other fingers would stay straight beside a
// curled index. They stand curled as the index is in the first frame of the Carry clip, each about its own joints
export function curlFingers(doc) {
  const root = doc.getRoot(), carry = root.listAnimations().find(a => a.getName() === 'Carry'), find = n => root.listNodes().find(o => o.getName() === n), q = a => new THREE.Quaternion().fromArray(a);
  for (const s of ['l', 'r']) for (let i = 1; i <= 3; i++) {
    const idx = find(`index_0${i}_${s}`), ch = idx && carry.listChannels().find(c => c.getTargetNode() === idx && c.getTargetPath() === 'rotation'); if (!ch) continue;
    const turn = q(idx.getRotation()).invert().multiply(q(ch.getSampler().getOutput().getElement(0, [])));
    for (const f of ['middle', 'ring', 'pinky']) { const o = find(`${f}_0${i}_${s}`); if (o) o.setRotation(q(o.getRotation()).multiply(turn).toArray()); }
  }
}
