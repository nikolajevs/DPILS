import * as THREE from 'three';
import { onePass, worldSpace } from '../render/world-space.js';
import { carBody } from '../render/metal.js';
import { tintOf } from './car-paints.mjs';

/* The colours of the cars of the city (car-paints.mjs), laid on their models. A colour is a material of its own beside the
   one of the model, with the same pictures and the same program: src/render/metal.js takes its colour for the paint alone. */
const MATS = new Map();   // the material of a model → its copies, by the colour
function paintModel(m, kind, i) {
  if (i < 0) return;
  m.traverse(o => {
    const src = o.isMesh && o.material, base = src && src.userData.paint; if (!base || src.transparent) return;
    let by = MATS.get(src); if (!by) MATS.set(src, by = []);
    if (!by[i]) { const { tint, metal } = tintOf(kind, i, base), c = by[i] = carBody(onePass(worldSpace(src.clone()))); c.color.setRGB(...tint); c.metalness = metal; }
    o.material = by[i];
  });
}
// the same for a far model of the light page (car-far.js): the share of paint in a vertex is the spare number of its normal
const FAR = new WeakMap();
function paintFar(g, kind, i, base) {
  if (i < 0 || !base) return g;
  let by = FAR.get(g); if (!by) FAR.set(g, by = []); if (by[i]) return by[i];
  const { tint, metal } = tintOf(kind, i, base), { color, aSurf, normal } = g.attributes, C = color.array.slice(), S = aSurf.array.slice(), out = new THREE.BufferGeometry();
  for (let v = 0; v < color.count; v++) {
    const k = Math.max(0, normal.array[4 * v + 3]) / 127; if (!k) continue;
    for (let c = 0; c < 3; c++) C[3 * v + c] *= 1 + (tint[c] - 1) * k;
    S[4 * v + 1] *= 1 + (metal - 1) * k;
  }
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  out.setAttribute('color', new THREE.BufferAttribute(C, 3)); out.setAttribute('aSurf', new THREE.BufferAttribute(S, 4, true)); out.setIndex(g.index); out.boundingSphere = g.boundingSphere;
  return by[i] = out;
}
const paintBase = m => { let b = null; m.traverse(o => { if (!b && o.isMesh && o.material.userData.paint) b = o.material.userData.paint; }); return b; };

export { paintBase, paintFar, paintModel };
