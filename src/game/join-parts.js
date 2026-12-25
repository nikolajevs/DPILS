import * as THREE from 'three';
import { onePass } from '../render/world-space.js';
import { glassDone, lookAt } from '../render/pack.js';

/* ---------- the models of a fight in few pieces ----------
   The model files come in the pieces their authors made them of: the M4 is 32 meshes of 5 materials, the Minimi 33 of
   one (every cartridge of its belt), the SCAR 26 of 4 — each a draw call in every pass, for every player who holds it.
   With seventeen fighters in view the parts of their guns were 176 of the 720 draw calls of a frame, twice their bodies
   (counted 2026-12-22, a server full of bots at the station). None of the parts moves on its own.

   joinParts(root, apart): the meshes under root that share a material become one mesh, made once when the file has come,
   so the clones share it. apart: meshes to join only with one another (a gun's own sight, taken off under a mounted
   one). Glass stays in its pieces: three sorts them by distance, and their order shows. The bones and the groups that
   carry something else stay; the emptied nodes go, there is less to clone for every player.
   Skinned meshes are joined if they hang on one skeleton (oneSkeleton below).

   The files are packed (meshopt, attributes quantised to 8–16 bits, each mesh with its own scale in its node or its
   bones), so the pieces are unpacked into one frame: positions in floats, normals in 16 bits — finer than they were. */
const NORM = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 };
// the numbers of an attribute, as the shader reads them, `size` to a vertex (the missing ones 0, the fourth 1)
function read(a, size) {
  const data = a.isInterleavedBufferAttribute ? a.data.array : a.array, step = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, at = a.isInterleavedBufferAttribute ? a.offset : 0;
  const k = a.normalized ? 1 / NORM[data.constructor.name] : 1, low = data instanceof Int8Array || data instanceof Int16Array ? -1 : -Infinity, n = Math.min(size, a.itemSize), out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) out[i * size + c] = c < n ? (a.normalized ? Math.max(low, data[i * step + at + c] * k) : data[i * step + at + c]) : c === 3 ? 1 : 0;
  return out;
}
const pack = f => { const q = new Int16Array(f.length); for (let i = 0; i < f.length; i++) q[i] = Math.round(Math.max(-1, Math.min(1, f[i])) * 32767); return q; };
const V = new THREE.Vector3(), N3 = new THREE.Matrix3();
// what a mesh must share with another to be joined with it: the material, the skeleton, the attributes, the flags
const kind = o => [o.material.uuid, o.isSkinnedMesh ? o.skeleton.uuid : '', Object.keys(o.geometry.attributes).sort().join(), o.renderOrder, o.visible, o.castShadow, o.receiveShadow].join('|');

// the geometry of the meshes `list`, each moved by its matrix (into the frame they will share)
function joined(list, mats) {
  const g = new THREE.BufferGeometry(), names = Object.keys(list[0].geometry.attributes), counts = list.map(o => o.geometry.attributes.position.count), total = counts.reduce((a, b) => a + b, 0);
  for (const name of names) {
    const dir = name === 'normal' || name === 'tangent', size = name === 'position' ? 3 : dir || name.startsWith('skin') ? 4 : list[0].geometry.attributes[name].itemSize, all = new Float32Array(total * size);
    let at = 0;
    list.forEach((o, k) => {
      const f = read(o.geometry.attributes[name], size), m = mats[k];
      if (name === 'position') for (let i = 0; i < f.length; i += 3) V.fromArray(f, i).applyMatrix4(m).toArray(f, i);
      else if (dir) {
        if (name === 'normal') N3.getNormalMatrix(m); else N3.setFromMatrix4(m);
        for (let i = 0; i < f.length; i += 4) { V.fromArray(f, i).applyMatrix3(N3).normalize().toArray(f, i); if (name === 'normal') f[i + 3] = 0; }
      }
      all.set(f, at); at += f.length;
    });
    g.setAttribute(name, dir ? new THREE.BufferAttribute(pack(all), 4, true) : name === 'skinIndex' ? new THREE.BufferAttribute(Uint16Array.from(all), 4) : new THREE.BufferAttribute(all, size));
  }
  const idx = [], put = total > 65535 ? Uint32Array : Uint16Array; let base = 0;
  list.forEach((o, k) => {
    const ix = o.geometry.index, n = ix ? ix.count : counts[k], out = new put(n), flip = mats[k].determinant() < 0;   // a mirrored part: its triangles would turn inside out
    for (let i = 0; i < n; i++) { const j = flip ? i - i % 3 + [0, 2, 1][i % 3] : i; out[i] = (ix ? ix.array[j] : j) + base; }
    idx.push(out); base += counts[k];
  });
  const index = new put(idx.reduce((a, b) => a + b.length, 0)); let at = 0; for (const p of idx) { index.set(p, at); at += p.length; }
  g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}
/* Glass for the sake of a few triangles. A file marks a material as see-through when a piece of its picture is: so the
   M4's sight was all glass (8 parts, 6617 triangles, 51 of them a pane), the whole AR-15 with its ACOG, the rail of the
   Makarov. three draws glass after everything solid and without depth, so the panes of a shop window behind were
   painted over the sight in the hands and it looked like a ghost; and two-sided glass is drawn twice, its program
   worked out anew each time (onePass, src/render/world-space.js): 16 draws a frame for the M4's sight.
   So the triangles are told apart by the alpha of what they show of the picture: the solid ones go to a mesh of their
   own with a solid twin of the material, those that show nothing at all are left out, the rest stays glass. */
const PIX = 1024, SOLID = 240; let pen = null;   // the pictures of the guns are 1024 pixels wide: taken as they are, so the glass beside a solid piece does not bleed into it
function pictureOf(t, seen) {
  if (!seen.has(t.image)) {
    if (!pen) { const c = document.createElement('canvas'); c.width = c.height = PIX; pen = c.getContext('2d', { willReadFrequently: true }); }
    pen.clearRect(0, 0, PIX, PIX); pen.drawImage(lookAt(t, true), 0, 0, PIX, PIX); seen.set(t.image, pen.getImageData(0, 0, PIX, PIX).data);
  }
  return seen.get(t.image);
}
// the triangles of a mesh, by the corners in its index: { solid, glass }
function sorted(g, t, seen) {
  if (t.matrixAutoUpdate) t.updateMatrix();
  const px = pictureOf(t, seen), e = t.matrix.elements, uv = read(g.attributes[t.channel ? 'uv' + t.channel : 'uv'], 2), ix = g.index, n = ix ? ix.count : uv.length / 2, X = [0, 0, 0], Y = [0, 0, 0], solid = [], glass = [];
  const at = (x, y) => px[4 * ((Math.floor(y) & PIX - 1) * PIX + (Math.floor(x) & PIX - 1)) + 3];
  const side = (a, b, x, y) => (X[b] - X[a]) * (y - Y[a]) - (Y[b] - Y[a]) * (x - X[a]);
  for (let i = 0; i < n; i += 3) {
    const v = [0, 1, 2].map(k => (ix ? ix.getX(i + k) : i + k));
    v.forEach((j, k) => { const a = uv[2 * j], b = uv[2 * j + 1], y = e[1] * a + e[4] * b + e[7]; X[k] = (e[0] * a + e[3] * b + e[6]) * PIX; Y[k] = (t.flipY ? 1 - y : y) * PIX; });
    const x0 = Math.floor(Math.min(...X)), x1 = Math.floor(Math.max(...X)), y0 = Math.floor(Math.min(...Y)), y1 = Math.floor(Math.max(...Y));
    let lo = at((X[0] + X[1] + X[2]) / 3, (Y[0] + Y[1] + Y[2]) / 3), hi = lo;   // the pixel in its middle and those inside: all of them, of a big one two dozen across
    if (x1 - x0 > PIX || y1 - y0 > PIX) lo = 0, hi = 1;   // the picture over and over: glass, as the file says
    else for (let y = y0, s = 1 + (Math.min(x1 - x0, y1 - y0) / 24 | 0); y <= y1; y += s) for (let x = x0; x <= x1; x += s) {
      const p = side(0, 1, x + 0.5, y + 0.5), q = side(1, 2, x + 0.5, y + 0.5), r = side(2, 0, x + 0.5, y + 0.5);
      if (p > 0 && q > 0 && r > 0 || p < 0 && q < 0 && r < 0) { const a = at(x, y); if (a < lo) lo = a; else if (a > hi) hi = a; }
    }
    if (lo >= SOLID) solid.push(...v); else if (hi > 0) glass.push(...v);
  }
  return { solid, glass };
}
function partGlass(root, apart) {
  const list = [], seen = new Map(), twins = new Map();
  root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.material.transparent && !o.geometry.morphAttributes.position) list.push(o); });
  for (const o of list) {
    const m = onePass(o.material), t = m.map; if (m.opacity < 1 || m.transmission > 0 || m.alphaMap || !t || !t.image || !(t.image.width > 0) || o.children.length) continue;
    const g = o.geometry, { solid, glass } = sorted(g, t, seen);
    const piece = ix => { const p = new THREE.BufferGeometry(); for (const n in g.attributes) p.setAttribute(n, g.attributes[n]); p.setIndex(new THREE.BufferAttribute(g.attributes.position.count > 65535 ? Uint32Array.from(ix) : Uint16Array.from(ix), 1)); return p; };
    if (solid.length) {
      if (!twins.has(m)) { const w = m.clone(); w.transparent = false; w.depthWrite = true; twins.set(m, w); }
      const s = o.clone(false); s.geometry = piece(solid); s.material = twins.get(m); o.parent.add(s); if (apart.has(o)) apart.add(s);
    }
    if (glass.length) o.geometry = piece(glass); else o.removeFromParent();
  }
  for (const o of list) if (o.material.map) glassDone(o.material.map);
}
function joinParts(root, apart = []) {
  const own = new Set(apart); partGlass(root, own); root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map();
  root.traverse(o => {
    if (!o.isMesh || o === root || o.children.length || Array.isArray(o.material) || o.material.transparent || o.material.transmission || o.geometry.morphAttributes.position) return;
    const k = kind(o) + own.has(o); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const o = list[0], g = joined(list, list.map(p => (p.isSkinnedMesh ? p.bindMatrix : inv.clone().multiply(p.matrixWorld))));
    let mesh;
    if (o.isSkinnedMesh) { mesh = new THREE.SkinnedMesh(g, o.material); o.parent.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(o.skeleton, new THREE.Matrix4()); }
    else { mesh = new THREE.Mesh(g, o.material); root.add(mesh); }
    mesh.name = o.name; mesh.renderOrder = o.renderOrder; mesh.visible = o.visible; mesh.castShadow = o.castShadow; mesh.receiveShadow = o.receiveShadow; Object.assign(mesh.userData, o.userData);
    for (const p of list) p.removeFromParent();
  }
  const empty = []; root.traverse(o => { if (o !== root && !o.isMesh && !o.isBone && !o.isLight && !o.children.length) empty.push(o); });
  for (let o of empty) while (o && o !== root && !o.isMesh && !o.isBone && !o.children.length) { const p = o.parent; o.removeFromParent(); o = p; }
  return root;
}

/* One skeleton to a figure. The packing gives every skinned mesh of a file a skin of its own: the same bones, but the
   scale and the place of the mesh's quantised box multiplied into the inverse bind matrices. So a soldier of eight
   pieces had eight skeletons: his 66–98 bones multiplied eight times a frame and eight textures of matrices sent to the
   video card — 89 uploads a frame with seventeen fighters in view. That box is one matrix, the same for all bones: it goes into
   the bindMatrix of the mesh, which the skinning shader multiplies in anyway, and all the meshes take the first
   skeleton of the same bones. */
function oneSkeleton(root) {
  const kept = [], D = new THREE.Matrix4(), M = new THREE.Matrix4();
  // the matrix D with inverse(b) = inverse(a) · D for every bone, if there is one (the numbers are 32-bit)
  const between = (a, b) => {
    if (a.bones.length !== b.bones.length || a.bones.some((q, i) => q !== b.bones[i])) return null;
    D.copy(a.boneInverses[0]).invert().multiply(b.boneInverses[0]);
    for (let i = 0; i < a.bones.length; i++) {
      const e = M.multiplyMatrices(a.boneInverses[i], D).elements, f = b.boneInverses[i].elements, eps = 5e-6 * Math.max(...f.map(Math.abs));
      for (let k = 0; k < 16; k++) if (Math.abs(e[k] - f[k]) > eps) return null;
    }
    return D;
  };
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    for (const a of kept) if (between(a, o.skeleton)) { o.skeleton = a; o.bindMatrix.premultiply(D); return; }
    kept.push(o.skeleton);
  });
  return root;
}
// the clone of a figure (SkeletonUtils.clone makes a skeleton for every mesh): shared again where the original shares
function shareSkeleton(copy, source) {
  const from = [], to = [], at = new Map(); source.traverse(o => { if (o.isSkinnedMesh) from.push(o.skeleton); }); copy.traverse(o => { if (o.isSkinnedMesh) to.push(o); });
  to.forEach((o, i) => { const s = from[i]; if (at.has(s)) o.skeleton = at.get(s); else at.set(s, o.skeleton); });
  return copy;
}

export { joinParts, oneSkeleton, read, shareSkeleton };
