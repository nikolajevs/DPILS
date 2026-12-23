#!/usr/bin/env node
/* Build the player characters of the game: models/Soldier.glb, Spartan.glb, Alien.glb, 2B.glb,
   and the figures of the bots (never offered to players): models/Mask.glb, Bundeswehr.glb.
   Generalised from tools/soldier.mjs: any rigged body + the same fauze Mixamo clips, retargeted
   by the motion delta from each skeleton's own rest pose (works for Mixamo bodies directly and
   for other humanoid rigs through a bone-name table). The avatar (src/game/avatar.js) holds the
   weapons with two-bone IK and freezes the arms in the Carry clip's first frame.
   After a build here run tools/char-clips.mjs: it retargets the body clips again (all but Carry) from the bind pose of
   the skin — the node poses this script measures from are a frame of the file's own animation, not a T-pose — and adds
   the strafes, the steps back and the crouch that src/game/avatar.js blends.

   Characters (Sketchfab, CC-BY; token in sketchfab.token at the repo root, gitignored):
     swat    S.W.A.T. Operator   9e82fabf26194896b5ad4a364d864eab  SpatialNeglect  -> Soldier.glb
     spartan Spartan Armour MKV  57070b2fd9ff472c8988e76d8c5cbe66  McCarthy3D      -> Spartan.glb
     alien   Free Mixamo model   62990b050faf48dd8590d5d15872857c  JonnyMANSON     -> Alien.glb
     2b      NieR:Automata 2B    cec89dce88cf4b3082c73c07ab5613e7  Negin/LeoZack   -> 2B.glb
     mask    Military tactical suit (LowPolyGameReady) ef698ce36b1545a78ce592dd3db4c7ed 1799danly  -> Mask.glb (bot)
     bw      German Bundeswehr soldier - rigged        3d7944fea17b494abf220cc11ddabfd1 42manako   -> Bundeswehr.glb (bot)
   and, on skeletons of other makes, put on the standard one by tools/char-rig.mjs:
     stalker    Stalker (Mercenary)                    4d1c5aa051aa4914b973596e576577af  KpecT18      -> Stalker.glb
     gunslinger Gunnar the Gunslinger (rigged, motions) 1bb1864f3e414215850e3b37d3c65db2 tegnemaskin  -> Gunslinger.glb
     ninja      Tsukuyomi Ninja                        aef866a40515448698e91c0865d97b62  tnnv         -> Ninja.glb
     striker    Jumpsuit Low Poly Game Ready (Striker14) da288adbddf949aa85962968732f0999 DanlyVostok -> Striker.glb
     fox        Asher                                  17679fa31a184a6699d3c19a3e93ae24  AKM          -> Fox.glb
   Sources: node tools/sf-dl.mjs <uid> <SB>/<name>.glb   (swat comes as a gltf zip: unpack to <SB>/swat/)
   Clips (fauze, CC-BY): rifle-idle d9ed346ee92c4606baca727b0ad6ed7b, pistol-walk 94486ec326714092aec96746e3315c3c,
     synth-fwd 6826f3a868fc4071aac3de237bb3f577 (the run; char-clips puts it in again), walk-back-a 244e1a6443bd43019243e13713ebbf58
     (its skeleton has whole hands: the reference of char-rig), jumping 9d8127cec9f04c3db3287cab301b4529,
     death-falling 61732876c5ad4d548c433252be7f2d25  ->  <SB>/clips/<name>.glb

   Run: npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 sharp meshoptimizer
        node tools/character.mjs <swat|spartan|alien|2b|mask|bw|stalker|gunslinger|ninja|striker|fox|all>
        SB=<dir> OUT=<path> COMPRESS=0 node tools/character.mjs <name>   (overrides) */
import { NodeIO, Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { RIGS, bindOfRef, curlFingers, standardRig } from './char-rig.mjs';

const SB = process.env.SB || 'C:/Users/igors/AppData/Local/Temp/chatbox-sandbox/edf6b850-2043-474a-ba0e-70b619aa0027/';
const COMPRESS = process.env.COMPRESS !== '0';
const TARGET_TRIS = 40000;
const CLIPS = { Idle: SB + 'clips/rifle-idle.glb', Walk: SB + 'clips/pistol-walk.glb', Run: SB + 'clips/synth-fwd.glb', Jump: SB + 'clips/jumping.glb', Death: SB + 'clips/death-falling.glb' };

// the standard bone names of avatar.js (MODEL.arms / hand / head)
const STD = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End',
  'ShoulderL', 'UpperArmL', 'LowerArmL', 'FistL', 'ShoulderR', 'UpperArmR', 'LowerArmR', 'FistR',
  'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'toe_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r', 'toe_r'];
// Mixamo -> standard (also used to read the fauze clips)
const MIXAMO = { Hips: 'Hips', Spine: 'Spine', Spine1: 'Spine1', Spine2: 'Spine2', Neck: 'Neck', Head: 'Head', HeadTop_End: 'HeadTop_End',
  LeftShoulder: 'ShoulderL', LeftArm: 'UpperArmL', LeftForeArm: 'LowerArmL', LeftHand: 'FistL',
  RightShoulder: 'ShoulderR', RightArm: 'UpperArmR', RightForeArm: 'LowerArmR', RightHand: 'FistR',
  LeftUpLeg: 'thigh_l', LeftLeg: 'calf_l', LeftFoot: 'foot_l', LeftToeBase: 'ball_l', LeftToe_End: 'toe_l',
  RightUpLeg: 'thigh_r', RightLeg: 'calf_r', RightFoot: 'foot_r', RightToeBase: 'ball_r', RightToe_End: 'toe_r' };
for (const side of ['Left', 'Right']) { const s = side === 'Left' ? 'l' : 'r';
  for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) { const fn = f.toLowerCase();
    for (let i = 1; i <= 4; i++) MIXAMO[`${side}Hand${f}${i}`] = i < 4 ? `${fn}_0${i}_${s}` : `${fn}_end_${s}`; } }
// 3ds Max biped (the 2B file, spaces in names) -> standard; skirt/jaw/breast bones keep their names
const BIPED = { 'root hips': 'Hips', 'spine lower': 'Spine', 'spine middle': 'Spine1', 'spine upper': 'Spine2', 'unused bip spine 3': 'Spine3',
  'head neck lower': 'Neck', 'head neck upper': 'Head',
  'arm left shoulder 1': 'ShoulderL', 'arm left shoulder 2': 'UpperArmL', 'arm left elbow': 'LowerArmL', 'arm left wrist': 'FistL',
  'arm right shoulder 1': 'ShoulderR', 'arm right shoulder 2': 'UpperArmR', 'arm right elbow': 'LowerArmR', 'arm right wrist': 'FistR',
  'leg left thigh': 'thigh_l', 'leg left knee': 'calf_l', 'leg left ankle': 'foot_l', 'leg left toes': 'ball_l', 'unused bip toe l end': 'toe_l',
  'leg right thigh': 'thigh_r', 'leg right knee': 'calf_r', 'leg right ankle': 'foot_r', 'leg right toes': 'ball_r', 'unused bip toe r end': 'toe_r' };
for (const side of ['left', 'right']) { const s = side === 'left' ? 'l' : 'r';
  const fingers = { 1: 'thumb', 2: 'index', 3: 'middle', 4: 'ring', 5: 'pinky' };
  for (const [n, fn] of Object.entries(fingers)) for (const [i, c] of [['a', '01'], ['b', '02'], ['c', '03']]) BIPED[`arm ${side} finger ${n}${i}`] = `${fn}_${c}_${s}`; }

const CHARS = {
  swat: { body: SB + 'swat/x/scene.gltf', out: 'Soldier.glb', map: MIXAMO, killMats: ['lambert1.003', 'pouch', 'patch'], killStatic: true },
  spartan: { body: SB + 'cand/57070b2f.glb', out: 'Spartan.glb', map: MIXAMO, killMats: ['lambert2'], killStatic: true },
  alien: { body: SB + 'cand/62990b05.glb', out: 'Alien.glb', map: MIXAMO, killMats: [], killStatic: true },
  '2b': { body: SB + 'cand/cec89dce.glb', out: '2B.glb', map: BIPED, killMats: [], killStatic: true },
  // the bots: an olive suit with a cap and a face mask (its eyes are a rigid mesh on an eye bone of the head, so it keeps
  // its static meshes). Tried and dropped: "Game Ready low poly character tactical" (342501b0, 1799danly) — its export
  // has the helmet ~30 cm over the body, the cap at the shins and the gloves in another pose than the bones (no rigid
  // fit: 22 cm off on average), broken in plain three.js too
  // seat: the Sketchfab export put the headphones of the masked one ~20 cm over the head (so does its own glb in three.js);
  // they are moved onto the cap: centred over it and their top a tenth of the cap's height above its top
  // the second bot: a Bundeswehr soldier in flecktarn with a helmet and a backpack (7.6 k triangles, a Mixamo rig)
  bw: { body: SB + 'cand/3d7944fe.glb', out: 'Bundeswehr.glb', map: MIXAMO, killMats: [], killStatic: true },
  // the later characters: bodies on other skeletons, put on the standard one first (rig: tools/char-rig.mjs)
  stalker: { body: SB + 'cand/4d1c5aa0.glb', out: 'Stalker.glb', rig: 'rigify', height: 1.8, solid: true },
  gunslinger: { body: SB + 'cand/1bb1864f.glb', out: 'Gunslinger.glb', rig: 'cc', height: 1.92, solid: true, tris: 52000, cut: ['cowboy-texset-05'], under: { 'cowboy-texset-05': 1.79 }, rough: { 'cowboy-texset-04': 0.72 } },
  ninja: { body: SB + 'cand/aef866a4.glb', out: 'Ninja.glb', rig: 'unreal', height: 1.8, kill: ['M_NinjaSwords'], cut: ['Eyelashes.002'] },
  // the export of the striker gave every part a scale of its own (the head over the collar, the gloves at the knees); the
  // places come from the weights: where a part is held half by one bone and half by the next, there is their joint (the
  // gloves fit to 3–5 mm, the suit to 2 cm); the head by the cap over it and the collar
  striker: { body: SB + 'cand/da288adb.glb', out: 'Striker.glb', rig: 'mixamo', height: 1.86, solid: true, fit: { bones: [0.004116, 0.006635, 0.006635], parts: {
    material: [[0.004116, 0.006635, 0.006635], [0, 0, 0]], Jumpsuit: [[0.00405, 0.0053, 0.0053], [0, 0.015, 0]], gloves: [[0.004124, 0.011, 0.011], [0, 0.081, 0.002]],
    Boots: [[0.00405, 0.0064, 0.0064], [0, -0.021, 0.017]], Head: [[0.00405, 0.005, 0.005], [0.0413, 0.035, -0.018]], Glass: [[0.00405, 0.005, 0.005], [0.0413, 0.035, -0.018]] } } },
  fox: { body: SB + 'cand/17679fa3.glb', out: 'Fox.glb', rig: 'asher', height: 1.95, drop: ['thermal_sword'], white: 0.8 },
  mask: { body: SB + 'cand/ef698ce3.glb', out: 'Mask.glb', map: MIXAMO, killMats: [], killStatic: false, seat: [{ mat: 'HeadphonesT', on: 'GreenCap' }] },
};

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const clean = s => s.replace(/^mixamorig\d*:/, '').replace(/_\d+$/, '');
const qFromM = m => { const q = new THREE.Quaternion(); new THREE.Matrix4().fromArray(m).decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
const qArr = q => [q.x, q.y, q.z, q.w];
const parentNode = n => n.listParents().find(p => p instanceof Node);

function makeSampler(chan) {
  if (!chan) return null;
  const s = chan.getSampler(), times = s.getInput().getArray(), vals = s.getOutput().getArray(), path = chan.getTargetPath();
  const n = times.length, dim = path === 'rotation' ? 4 : 3;
  return t => {
    if (t <= times[0]) return Array.from(vals.slice(0, dim));
    if (t >= times[n - 1]) return Array.from(vals.slice((n - 1) * dim, n * dim));
    let i = 1; while (times[i] < t) i++;
    const a = (t - times[i - 1]) / (times[i] - times[i - 1] || 1), o0 = (i - 1) * dim, o1 = i * dim;
    if (path === 'rotation') { const qa = new THREE.Quaternion().fromArray(vals, o0), qb = new THREE.Quaternion().fromArray(vals, o1); return qArr(qa.slerp(qb, a)); }
    const out = []; for (let k = 0; k < dim; k++) out.push(vals[o0 + k] + (vals[o1 + k] - vals[o0 + k]) * a); return out;
  };
}

// rest-pose skinned height (feet to head) of a document
function restHeight(d) {
  const r = d.getRoot(); let minY = 1e9, maxY = -1e9;
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + rr] * b[c * 4 + k]; o[c * 4 + rr] = s; } return o; };
  for (const n of r.listNodes()) { const skin = n.getSkin(), mesh = n.getMesh(); if (!skin || !mesh) continue;
    const ibm = skin.getInverseBindMatrices(), M = skin.listJoints().map((j, i) => mul(j.getWorldMatrix(), ibm.getElement(i, [])));
    for (const p of mesh.listPrimitives()) { const P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'); if (!J || !W) continue;
      const v = [], jj = [], ww = [];
      for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); J.getElement(i, jj); W.getElement(i, ww); let y = 0;
        for (let k = 0; k < 4; k++) { const w = ww[k]; if (!w) continue; const m = M[jj[k]]; y += w * (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]); }
        minY = Math.min(minY, y); maxY = Math.max(maxY, y); } } }
  return maxY - minY;
}

async function build(name) {
  const cfg = CHARS[name];
  const OUT = process.env.OUT || fileURLToPath(new URL('../models/' + cfg.out, import.meta.url));
  const doc = await io.read(cfg.body), root = doc.getRoot();
  if (cfg.rig) {
    // the clips' own skeleton has a thumb and an index only; the other fingers as in the skeleton of a clip with whole hands
    const std = n => MIXAMO[clean(n)], ref = bindOfRef(await io.read(CLIPS.Idle), std), hands = bindOfRef(await io.read(SB + 'clips/walk-back-a.glb'), std);
    standardRig(doc, { map: cfg.rig === 'mixamo' ? MIXAMO : RIGS[cfg.rig], kill: cfg.kill, drop: cfg.drop, fit: cfg.fit, under: cfg.under, height: cfg.height }, ref, hands, clean);
    for (const m of root.listMaterials()) if (m.getAlphaMode() === 'BLEND') m.setAlphaMode((cfg.cut || []).includes(m.getName()) ? 'MASK' : 'BLEND').setAlphaCutoff(0.3);   // hair and lashes: cut out, not glass
    for (const m of root.listMaterials()) {
      m.setExtension('KHR_materials_specular', null);   // a standard material: the game's shaders of the figures, not a physical one of its own
      // one-sided, and no roughness picture on lashes: the shader programs the first characters have already, so nothing is
      // left to compile when such a figure turns up in a fight
      if (cfg.solid && m.getAlphaMode() === 'OPAQUE') m.setDoubleSided(false);
      if (m.getAlphaMode() === 'MASK') m.setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9);
      const c = m.getBaseColorFactor(), floor = (cfg.rough || {})[m.getName()], mr = m.getMetallicRoughnessTexture();
      if (cfg.white) m.setBaseColorFactor([...c.slice(0, 3).map(x => Math.min(x, cfg.white)), c[3]]);   // pure white fur burns out in the sun: snow is about this bright
      if (floor && mr) {   // cloth baked as smooth as plastic: no smoother than floor
        const { data, info } = await sharp(mr.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        for (let i = 1; i < data.length; i += 3) data[i] = Math.max(data[i], floor * 255);
        mr.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png');
      }
    }
  }
  const renamed = n => (cfg.map && cfg.map[clean(n)]) || clean(n);
  const skin = root.listSkins()[0], joints = skin.listJoints();
  // ---- strip display gear ----
  const KILL_MATS = new Set(cfg.killMats || []);
  const disposed = new Set();
  const disposeTree = n => { if (disposed.has(n)) return; disposed.add(n); for (const c of [...n.listChildren()]) disposeTree(c); const m = n.getMesh(); n.dispose(); if (m && !disposed.has(m)) { disposed.add(m); m.dispose(); } };
  for (const n of [...root.listNodes()]) {
    const m = n.getMesh(); if (!m) continue;
    const gear = (cfg.killStatic && !n.getSkin()) || m.listPrimitives().some(p => KILL_MATS.has(p.getMaterial()?.getName()));
    if (gear) disposeTree(n);
  }
  for (const a of root.listAnimations()) a.dispose();
  for (const j of joints) j.setName(renamed(j.getName()));
  const bone = nm => root.listNodes().find(n => n.getName() === nm);
  const tgtHeight = restHeight(doc);
  const missing = STD.filter(n => !bone(n));
  if (missing.length) console.log('WARN missing bones:', missing.join(', '));

  // ---- pieces the export left out of place: moved in the bind space of the skin ----
  for (const st of cfg.seat || []) {
    const prims = m => root.listNodes().filter(n => n.getMesh() && n.getSkin()).flatMap(n => n.getMesh().listPrimitives()).filter(p => p.getMaterial()?.getName() === m);
    const box = ps => { const b = new THREE.Box3(), v = new THREE.Vector3(); for (const p of ps) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) b.expandByPoint(v.fromArray(a.getElement(i, []))); } return b; };
    const move = prims(st.mat), on = box(prims(st.on)), it = box(move);
    if (!move.length || on.isEmpty()) { console.log('WARN seat: no', st.mat, 'or', st.on); continue; }
    const d = new THREE.Vector3((on.min.x + on.max.x - it.min.x - it.max.x) / 2, on.max.y + (on.max.y - on.min.y) * 0.1 - it.max.y, (on.min.z + on.max.z - it.min.z - it.max.z) / 2);
    for (const p of move) { const a = p.getAttribute('POSITION'), arr = a.getArray().slice(); for (let i = 0; i < arr.length; i += 3) { arr[i] += d.x; arr[i + 1] += d.y; arr[i + 2] += d.z; } a.setArray(arr); }
    console.log(' seat', st.mat, 'on', st.on, 'moved by', d.toArray().map(x => +(x / (on.max.y - on.min.y)).toFixed(2)).join(','), 'cap heights');
  }

  // ---- merge skinned primitives per material ----
  const groups = new Map();
  for (const n of root.listNodes()) { const m = n.getMesh(); if (!m || !n.getSkin()) continue;
    for (const p of m.listPrimitives()) { const key = p.getMaterial()?.getName() || 'none'; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p); } }
  const mergeGroup = prims => {
    const attrs = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].filter(a => prims.every(p => p.getAttribute(a)));
    const counts = prims.map(p => p.getAttribute('POSITION').getCount()), total = counts.reduce((a, b) => a + b, 0);
    const prim = doc.createPrimitive().setMaterial(prims[0].getMaterial()).setMode(prims[0].getMode());
    for (const a of attrs) { const ref = prims[0].getAttribute(a), size = ref.getElementSize();
      const Arr = ref.getArray().constructor, data = new Arr(total * size); let off = 0;
      for (const p of prims) { const arr = p.getAttribute(a).getArray(); data.set(arr, off); off += arr.length; }
      prim.setAttribute(a, doc.createAccessor().setType(ref.getType()).setArray(data)); }
    const idx = []; let base = 0;
    for (let i = 0; i < prims.length; i++) { const ia = prims[i].getIndices(); if (ia) { const arr = ia.getArray(); for (let k = 0; k < arr.length; k++) idx.push(arr[k] + base); } else { for (let k = 0; k < counts[i]; k++) idx.push(base + k); } base += counts[i]; }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)));
    return prim;
  };
  const armParent = parentNode(joints[0]);
  const oldSkinned = root.listNodes().filter(n => n.getMesh() && n.getSkin());
  for (const [mname, prims] of groups) { const mesh = doc.createMesh(mname).addPrimitive(mergeGroup(prims)); const nd = doc.createNode(mname).setMesh(mesh).setSkin(skin); armParent.addChild(nd); }
  for (const n of oldSkinned) { const m = n.getMesh(); n.dispose(); if (m && !m.listParents().some(p => p.propertyType === 'Node')) m.dispose(); }
  for (const m of root.listMeshes()) if (!m.listPrimitives().length) m.dispose();
  for (const m of root.listMaterials()) if (!m.listParents().some(p => p.propertyType === 'Primitive')) m.dispose();
  console.log(name + ':', groups.size, 'material groups, height', tgtHeight.toFixed(3));

  // ---- retarget the fauze clips ----
  const FPS = 30;
  const ARM_RE = /^(Shoulder[LR]|UpperArm[LR]|LowerArm[LR]|Fist[LR]|(thumb|index|middle|ring|pinky)_)/;
  async function retargetClip(srcPath, clipName, { stripRoot = false, armsAbsolute = false } = {}) {
    const sdoc = await io.read(srcPath), sroot = sdoc.getRoot();
    const sjoints = sroot.listSkins()[0].listJoints(), sAnim = sroot.listAnimations()[0];
    const rotS = new Map(), posS = new Map(); let dur = 0;
    for (const c of sAnim.listChannels()) { const nm = clean(c.getTargetNode().getName()), ta = c.getSampler().getInput().getArray(); dur = Math.max(dur, ta[ta.length - 1]);
      if (c.getTargetPath() === 'rotation') rotS.set(nm, makeSampler(c)); else if (c.getTargetPath() === 'translation') posS.set(nm, makeSampler(c)); }
    const sHips = sjoints.find(j => clean(j.getName()) === 'Hips'), sRoot = parentNode(sHips), sRootM = sRoot.getWorldMatrix(), sRootQ = qFromM(sRootM);
    const sRestP = sHips.getTranslation().slice();
    const tHips = bone('Hips'), tRoot = parentNode(tHips), tRootM = tRoot.getWorldMatrix(), tRootQ = qFromM(tRootM);
    const tRestHipsWorld = new THREE.Vector3().fromArray(tHips.getWorldMatrix().slice(12, 15));
    const invTRootM = new THREE.Matrix4().fromArray(tRootM).invert();
    const scale = tgtHeight / restHeight(sdoc);
    const frames = Math.max(2, Math.round(dur * FPS) + 1), times = []; for (let i = 0; i < frames; i++) times.push(i / FPS);
    const anim = doc.createAnimation(clipName);
    const sSet = new Set(sjoints), sOrder = [], sPar = new Map();
    (function rec(j) { sOrder.push(j); sPar.set(j, parentNode(j)); for (const c of j.listChildren()) if (sSet.has(c)) rec(c); })(sHips);
    const fk = localFn => { const w = new Map(); for (const j of sOrder) { const par = sPar.get(j); const pw = w.has(par) ? w.get(par) : sRootQ; w.set(j, pw.clone().multiply(localFn(j))); } return w; };
    const srcRest = fk(j => new THREE.Quaternion().fromArray(j.getRotation()));
    // every source joint matched to a target bone by the standard name (source through MIXAMO, target through cfg.map)
    const matched = [], tRestQ = new Map();
    for (const j of sjoints) { const std = MIXAMO[clean(j.getName())]; if (!std) continue; const tNode = bone(std); if (!tNode) continue; matched.push({ j, tNode }); tRestQ.set(j, qFromM(tNode.getWorldMatrix())); }
    const outs = new Map(matched.map(({ j, tNode }) => [j, { tNode, arr: new Float32Array(frames * 4) }]));
    for (let i = 0; i < frames; i++) {
      const t = times[i];
      const srcAnim = fk(j => { const s = rotS.get(clean(j.getName())); return new THREE.Quaternion().fromArray(s ? s(t) : j.getRotation()); });
      const desired = new Map();
      for (const { j } of matched) { const std = MIXAMO[clean(j.getName())];
        const d = (armsAbsolute && ARM_RE.test(std)) ? srcAnim.get(j).clone() : srcAnim.get(j).clone().multiply(srcRest.get(j).clone().invert()).multiply(tRestQ.get(j));
        desired.set(j, d); }
      for (const { j } of matched) { const par = sPar.get(j); const pw = (j === sHips) ? tRootQ : desired.get(par);
        outs.get(j).arr.set(qArr(pw.clone().invert().multiply(desired.get(j))), i * 4); }
    }
    for (const { tNode, arr } of outs.values()) {
      const tin = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times));
      const tout = doc.createAccessor().setType('VEC4').setArray(arr);
      const sampler = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(tin).setOutput(tout);
      anim.addSampler(sampler);
      anim.addChannel(doc.createAnimationChannel().setTargetNode(tNode).setTargetPath('rotation').setSampler(sampler));
    }
    const posSamp = posS.get(clean(sHips.getName()));
    const world = times.map(t => new THREE.Vector3().fromArray(posSamp ? posSamp(t) : sRestP).applyMatrix4(new THREE.Matrix4().fromArray(sRootM)));
    const rest0 = world[0].clone();
    const delta = world.map(v => v.clone().sub(rest0).multiplyScalar(scale));
    if (stripRoot) { const last = delta[delta.length - 1], t0 = times[0], t1 = times[times.length - 1];
      for (let i = 0; i < delta.length; i++) { const f = (times[i] - t0) / (t1 - t0 || 1); delta[i].x -= last.x * f; delta[i].z -= last.z * f; } }
    const out = new Float32Array(frames * 3);
    for (let i = 0; i < frames; i++) { const wp = tRestHipsWorld.clone().add(delta[i]).applyMatrix4(invTRootM); out.set([wp.x, wp.y, wp.z], i * 3); }
    const tin = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times));
    const tout = doc.createAccessor().setType('VEC3').setArray(out);
    const sampler = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(tin).setOutput(tout);
    anim.addSampler(sampler);
    anim.addChannel(doc.createAnimationChannel().setTargetNode(tHips).setTargetPath('translation').setSampler(sampler));
    console.log(' clip', clipName, dur.toFixed(2) + 's', frames, 'frames, matched', matched.length, 'scale', scale.toFixed(3));
  }
  await retargetClip(CLIPS.Idle, 'Idle');
  await retargetClip(CLIPS.Walk, 'Walk', { stripRoot: true });
  await retargetClip(CLIPS.Run, 'Run', { stripRoot: true });
  await retargetClip(CLIPS.Jump, 'Jump', { stripRoot: true });
  await retargetClip(CLIPS.Death, 'Death');
  await retargetClip(CLIPS.Idle, 'Carry', { armsAbsolute: true });
  if (cfg.rig) curlFingers(doc);

  // ---- decimate + compress ----
  if (COMPRESS) {
    let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() || 0) / 3;
    const cut = m => cfg.rig && (cfg.cut || []).includes(m.getName());   // the cards of hair stay whole: thinned out, a beard comes in tufts
    let kept = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) if (cut(p.getMaterial())) kept += p.getIndices().getCount() / 3;
    const ratio = Math.min(1, ((cfg.tris || TARGET_TRIS) - kept) / (tris - kept));
    if (ratio < 1) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
      const pos = p.getAttribute('POSITION').getArray(), idx = p.getIndices().getArray();
      if (cut(p.getMaterial())) continue;
      const n = Math.max(3, Math.floor(idx.length * ratio / 3) * 3), uv = p.getAttribute('TEXCOORD_0');
      // with the picture coordinates among what must stay put, the simplifier does not drag a triangle over a seam (specks of the neighbour's colour)
      const [dst, err] = cfg.rig ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, uv.getArray(), 2, [0.5, 0.5], null, n, 0.02) : MeshoptSimplifier.simplify(idx, pos, 3, n, 0.02);
      if (err < 1) { p.getIndices().setArray(dst); }
    }
    for (const t of root.listTextures()) { const img = t.getImage(); if (!img) continue;
      const meta = await sharp(img).metadata(); const w = Math.min(1024, meta.width || 1024);
      const buf = await sharp(img).resize({ width: w, height: w, fit: 'inside' }).webp({ quality: 82 }).toBuffer();
      t.setImage(buf).setMimeType('image/webp'); }
    await doc.transform(dedup(), prune({ keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  }
  await io.write(OUT, doc);
  let finalTris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) finalTris += (p.getIndices()?.getCount() || 0) / 3;
  console.log('wrote', OUT, 'tris', finalTris, 'clips', root.listAnimations().map(a => a.getName()).join(','));
}

const which = process.argv[2] || 'all';
for (const name of which === 'all' ? Object.keys(CHARS) : [which]) {
  if (!CHARS[name]) { console.error('unknown character', name); process.exit(1); }
  await build(name);
}
