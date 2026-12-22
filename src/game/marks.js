import * as THREE from 'three';
import { scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';

/* ---------- the marks on the surfaces: bullet holes, scorched ground ----------
   A mark is a quad lying on the surface it was made in. Each used to be a mesh with a material of its own (its tint, its
   opacity while it fades): a firefight of many bots kept up to 140 of them, each a draw call with all the uniforms of a
   material, for two triangles — 75 of the 720 calls of a frame (counted 2026-12-22). A pool draws all its marks in one
   call: an InstancedMesh with the tint, the opacity and the picture of each in instanced attributes. The buffers are
   filled again only when a mark comes, goes or fades.

   map: the picture; with cells > 1 several pictures side by side, a mark has the number of its own; offset: the polygon
   offset that keeps it off its surface. The marks are drawn first of all that is see-through (order: its renderOrder),
   over the wear of the street and under water, glass, dust and smoke. */
const O = new THREE.Object3D(), V = new THREE.Vector3();
function markPool(map, max, offset, { cells = 1, order = -0.5 } = {}) {
  if (cells > 1) map.repeat.set(1 / cells, 1);
  const mat = worldSpace(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset }));
  const base = THREE.Material.prototype.onBeforeCompile;
  mat.onBeforeCompile = function (s) {
    base.call(this, s);   // the page's own patch (this material is worldSpace: no terrain lift)
    s.vertexShader = 'attribute vec2 aMark;\nvarying float vOp;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvOp = aMark.x; vMapUv.x += aMark.y * ${(1 / cells).toFixed(4)};`);
    s.fragmentShader = 'varying float vOp;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vOp;');
  };
  mat.customProgramCacheKey = () => 'mark' + cells;
  const geo = new THREE.PlaneGeometry(1, 1), aMark = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);   // the opacity, the cell
  geo.setAttribute('aMark', aMark);
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));   // allocates the colours
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = order; mesh.userData.noProbe = true; scene.add(mesh);
  const list = []; let dirty = false;
  /* a mark of the width s at (x, y, z), facing n, turned at random; the oldest gives its place to the new one. Returns
     the mark: t — its age, op — its opacity (say changed() after changing it) */
  function put(x, y, z, n, s, color, op = 1, cell = 0) {
    const q = list.length >= max ? list.shift() : { m: new THREE.Matrix4(), c: new THREE.Color() };
    O.position.set(x, y, z); O.scale.set(s, s, 1); O.lookAt(V.set(x + n[0], y + n[1], z + n[2])); O.rotateZ(Math.random() * 6.283); O.updateMatrix();
    q.m.copy(O.matrix); q.c.setHex(color); q.op = op; q.cell = cell; q.t = 0; list.push(q); dirty = true; return q;
  }
  function drop(i) { list.splice(i, 1); dirty = true; }
  function clear() { if (list.length) { list.length = 0; dirty = true; } }
  // after the marks of the frame have been aged
  function flush() {
    if (!dirty) return; dirty = false;
    list.forEach((q, i) => { mesh.setMatrixAt(i, q.m); mesh.setColorAt(i, q.c); aMark.setXY(i, q.op, q.cell); });
    mesh.count = list.length; mesh.visible = list.length > 0;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = aMark.needsUpdate = true;
  }
  // one of its marks out of the scene, for the warm-up of the shaders (mp.js loadModels)
  function sample() { const m = new THREE.InstancedMesh(geo, mat, 1); m.setColorAt(0, new THREE.Color(1, 1, 1)); return m; }
  return { list, put, drop, clear, flush, changed: () => { dirty = true; }, sample };
}

export { markPool };
