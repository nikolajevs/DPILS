import * as THREE from 'three';
import { letGo } from '../core/let-go.mjs';
import { renderer, scene } from './renderer.js';

/* ---------- what the video card already holds is let go on the page ----------
   three.js keeps every array it uploads: the vertices and indices of a geometry and the canvas of a texture stay in
   the page after the video card has its own copy, and the browser holds a third one in its GPU process. For the city
   that was most of the memory of the tab (measured 2026-11-29 in a headless Chrome on an RTX 3050 laptop, 1600×900:
   5.6 GB private for all its processes, of them 427 MB vertex arrays and 245 MB canvas pixels the page never read
   again). Two kinds are let go here, both only drawn, never read:

   – the buffers of the batches of the still city (src/render/batch.js, ≈ 300 MB): each array is dropped the moment
     three uploads it (onUpload), leaving an empty array of its own type. The WebGL buffer is noted then, so the one
     reader of those arrays, the safety net that gives a moved piece its own geometry back (giveBack), reads its range
     back from the video card (readBack, getBufferSubData of WebGL 2).
   – the big canvases of the signs and atlases (≥ 512², not in the page itself): once every texture drawn from one has
     been uploaded, the canvas is cut to 1×1 and its pixels are freed. A canvas texture updated again later (the
     clock of the landmarks is far smaller and stays) keeps its picture on the video card and warns in the console
     instead of uploading a blank pixel; one whose image is swapped for a loaded file updates as usual. The atlases of
     the facades lie in arrays of textures (src/render/array-texture.js) and go the moment they are drawn there.

   Not here: the decoded pictures of the models (ImageBitmap): the lobby draws the same textures with its own renderer
   (src/ui/lobby.js) and the characters of other players come into the fight later, so they still need them.

   A lost WebGL context would come back with the city's buffers and canvases empty: the page reloads instead (three
   uploads everything anew from the arrays, which are gone). localStorage 'dpils-norelease' set to 1 keeps every copy
   (to compare). */
const RELEASE = { bytes: 0, attrs: 0, canvases: 0, canvasBytes: 0, data: 0, readBacks: 0 };
const gl = renderer.getContext();
const GLBUF = new WeakMap();   // a dropped attribute → its WebGL buffer
let OFF = false; try { OFF = localStorage.getItem('dpils-norelease') === '1'; } catch (e) {}

// drop the arrays of a geometry once they are on the video card; own: nothing else holds them, so they go at once (let-go.mjs)
function releaseOnUpload(geometry, own = false) {
  if (OFF) return;
  for (const n in geometry.attributes) watch(geometry.attributes[n], gl.ARRAY_BUFFER_BINDING, own);
  if (geometry.index) watch(geometry.index, gl.ELEMENT_ARRAY_BUFFER_BINDING, own);
}
function watch(attr, binding, own) {
  if (attr.isInterleavedBufferAttribute) return;
  attr.onUpload(function () {   // three calls it right after bufferData, with the new buffer still bound
    GLBUF.set(this, gl.getParameter(binding));
    RELEASE.bytes += this.array.byteLength; RELEASE.attrs++;
    const a = this.array; this.array = new a.constructor(0); if (own) letGo(a);   // the type stays: three reads BYTES_PER_ELEMENT of the index every frame
  });
}
/* A geometry sent to the video card before anything draws it: three sends the arrays of what it draws, so it is drawn with
   none of its triangles, by a program that does nothing, into a target of one pixel. */
let SEND = null;   // { scene, mesh, cam, rt }
function sendGeometry(geometry) {
  if (OFF) return;
  if (!SEND) {
    const mat = new THREE.RawShaderMaterial({ vertexShader: 'attribute vec3 position; void main() { gl_Position = vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
    SEND = { scene: new THREE.Scene(), mesh: new THREE.Mesh(NONE, mat), cam: new THREE.Camera(), rt: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }) };
    SEND.mesh.frustumCulled = false; SEND.mesh.boundingSphere = new THREE.Sphere(); SEND.scene.add(SEND.mesh);   // (a sphere of its own: three would work it out from the array that has just gone)
  }
  const { start, count } = geometry.drawRange, was = renderer.getRenderTarget();
  geometry.setDrawRange(0, 0); SEND.mesh.geometry = geometry;
  try { renderer.setRenderTarget(SEND.rt); renderer.render(SEND.scene, SEND.cam); }
  finally { renderer.setRenderTarget(was); geometry.setDrawRange(start, count); SEND.mesh.geometry = NONE; }
}
const NONE = new THREE.BufferGeometry();
// items [from, from + n) of an attribute: from its array, or read back from the video card once the array is dropped
function itemsOf(attr, from, n) {
  const s = attr.itemSize;
  if (attr.array.length || !GLBUF.has(attr)) return attr.array.slice(from * s, (from + n) * s);
  const out = new attr.array.constructor(n * s);
  gl.bindBuffer(gl.COPY_READ_BUFFER, GLBUF.get(attr));
  gl.getBufferSubData(gl.COPY_READ_BUFFER, from * s * out.BYTES_PER_ELEMENT, out);
  gl.bindBuffer(gl.COPY_READ_BUFFER, null);   // three does not track this binding
  RELEASE.readBacks++;
  return out;
}

// the big canvases of the city's textures, freed once each of their textures is uploaded (called when the city is built)
const MIN_CANVAS = 512 * 512;
function releaseCanvases() {
  if (OFF) return;
  const users = new Map();   // canvas → the textures drawn from it
  const seen = new Set();
  const take = t => {
    if (!t || !t.isTexture || seen.has(t)) return; seen.add(t);
    const cv = t.image;
    if (t.isRenderTargetTexture || !(cv instanceof HTMLCanvasElement) || cv.isConnected || cv.width * cv.height < MIN_CANVAS) return;
    if (!users.has(cv)) users.set(cv, []);
    users.get(cv).push(t);
  };
  scene.traverse(o => {
    for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
      for (const k in m) take(m[k]);
      if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (Array.isArray(v)) v.forEach(take); else take(v); }
    }
  });
  const uploaded = t => t.version > 0 && renderer.properties.get(t).__version === t.version;
  for (const [cv, ts] of users) {
    const tryFree = () => { if (cv.width > 1 && ts.every(t => t.image !== cv || uploaded(t))) free(cv, ts); };
    for (const t of ts) if (!uploaded(t)) { const prev = t.onUpdate; t.onUpdate = function (tex) { if (prev) prev.call(this, tex); tryFree(); }; }
    tryFree();
  }
}
// the numbers of a data texture that nobody reads or changes again: let go once they are on the video card
function releaseData(t) {
  if (!OFF) t.onUpdate = () => { RELEASE.data += t.image.data ? t.image.data.byteLength : 0; t.image.data = null; };
  return t;
}
// a canvas whose picture is on the video card for good: its pixels go
function freeCanvas(cv) {
  if (OFF) return;
  RELEASE.canvases++; RELEASE.canvasBytes += cv.width * cv.height * 4; cv.width = cv.height = 1;
}
function free(cv, ts) {
  freeCanvas(cv);
  for (const t of ts) {
    if (t.image !== cv) continue;
    // an update of the freed canvas would upload one pixel: keep the picture on the video card and say so; a texture
    // whose image was swapped (a loaded file instead of its stand-in) updates as usual
    const was = Object.getOwnPropertyDescriptor(t, 'needsUpdate');   // of a packed picture (src/render/pack-city.js)
    Object.defineProperty(t, 'needsUpdate', { configurable: true, set(v) {
      if (t.image !== cv) { delete t.needsUpdate; if (was) Object.defineProperty(t, 'needsUpdate', was); t.needsUpdate = v; return; }
      if (v) console.warn('release: a texture of a freed canvas was updated, its picture stays as it was (src/render/release.js)', t.name || t.uuid);
    } });
  }
}

renderer.domElement.addEventListener('webglcontextrestored', () => {
  if (!RELEASE.attrs && !RELEASE.canvases) return;
  console.warn('release: the WebGL context came back, but the city\'s buffers were let go — reloading the page');
  location.reload();
});

export { RELEASE, freeCanvas, itemsOf, releaseCanvases, releaseData, releaseOnUpload, sendGeometry };
