import * as THREE from 'three';
import { LITE } from '../render/device.js';
import { carBody } from '../render/metal.js';
import { dentPiece } from './car-damage.js';
import { paintBase, paintFar } from './car-paint.js';
import { farLevel, farMaterial, farStiff } from './far-models.js';

/* ---------- the far models of the cars ----------
   A car has 60–270 thousand vertices and some 21 draws, wherever it stands: a VAZ at the kerb 36 m away was 104 thousand
   triangles of a phone's 1.2 million (2026-12-26), 70 thousand of them the rims of its wheels, a few pixels each. So on
   the light page a kind of car gets far models as the fighters do (far-models.js): one draw for the body and one for each
   wheel, without pictures. They are worked out once a kind, by a helper, when its file has come; till then the car is
   drawn whole. The wheels turn with the nodes they hang on, the panes are drawn as they are (they crack and fall out,
   car-glass.js), the dents go into the far body too.
   CELLS: their cubes, metres. NEARER: a car takes them so much farther off than a fighter: its body is all smooth lines,
   and a line shows a step sooner. */
const CELLS = [0.03, 0.045, 0.07, 0.11, 0.17], NEARER = 1.25, KINDS = new Map(), MAT = LITE ? carBody(farMaterial()) : null;
// no more than SLICE milliseconds of a frame
const SLICE = 3; let since = 0;
const frame = () => (performance.now() - since < SLICE ? null : new Promise(r => { requestAnimationFrame(() => { since = performance.now(); r(); }); }));

// scene: the model of the kind as it came (vehicles.js model), wheels: its four wheels
function farKind(kind, scene, wheels) {
  if (!LITE || KINDS.has(kind)) return; KINDS.set(kind, null);
  const groups = [[scene, []], ...wheels.filter(Boolean).map(w => [w, []])];
  scene.updateMatrixWorld(true);
  scene.traverse(o => { if (!whole(o)) return; let g = groups[0]; for (let p = o; p; p = p.parent) g = groups.find(q => q[0] === p && p !== scene) || g; g[1].push(o); });
  const make = () => farStiff(groups, CELLS, frame).then(([body, ...rims]) => { KINDS.set(kind, { body, rims, paint: paintBase(scene) }); });
  turn = turn.then(() => make().catch(make)).catch(e => console.warn('far cars: ' + e.message));   // once more: during the build the helpers go when its work is done (main.js)
}
let turn = Promise.resolve();   // one kind at a time: a kind in work holds a copy of its vertices
const whole = o => o.isMesh && !o.material.transparent && !o.userData.far;

function add(node, geo) { const m = new THREE.Mesh(geo, MAT); m.visible = false; m.castShadow = m.receiveShadow = true; m.userData.far = true; node.add(m); return m; }
function join(c, set) {
  const f = c.far = { k: 0, whole: [], body: set.body.map(g => add(c.model, paintFar(g, c.kind, c.paint, set.paint))), rims: [], sets: set.rims };
  c.model.traverse(o => { if (whole(o)) f.whole.push(o); });
  c.parts.wheels.filter(Boolean).forEach((w, i) => f.rims.push(add(w, set.rims[i][0])));
  for (const o of f.body) dentPiece(c, o);
}
/* every frame: which model of the car c shows. ppm: the pixels a metre takes at its place; the car the player sits in
   stays whole */
function farCar(c, ppm, own) {
  if (!LITE || !c.model) return;
  if (!c.far) { const set = KINDS.get(c.kind); if (!set || own) return; join(c, set); }
  const f = c.far, k = own ? 0 : farLevel(ppm * NEARER, f.k, CELLS); if (k === f.k) return; f.k = k;
  for (const o of f.whole) o.visible = !k;
  f.body.forEach((o, i) => { o.visible = i + 1 === k; });
  f.rims.forEach((o, i) => { o.visible = k > 0; if (k) o.geometry = f.sets[i][k - 1]; });
}
// a mesh for the warm-up of the shaders (vehicles.js carSample)
function farCarSample() {
  if (!MAT) return null; const g = new THREE.PlaneGeometry(), n = g.attributes.position.count, set = (name, size) => g.setAttribute(name, new THREE.BufferAttribute(new Uint8Array(size * n), size, true));
  g.deleteAttribute('uv'); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(4 * n), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); set('aSurf', 4); set('aGlow', 4);
  return new THREE.Mesh(g, MAT);
}

export { farCar, farCarSample, farKind };
