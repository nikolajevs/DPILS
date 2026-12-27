import * as THREE from 'three';
import { rest } from '../core/pause.js';
import { renderer, scene } from './renderer.js';
import { mayPack, tested } from './pack.js';
import { noteAsked } from './programs.js';
import { fits, levelsOf, packer } from './packer.mjs';

/* ---------- the pictures of the city, packed where they lie ----------
   The facades, the signs, the goods of the shops, the trees seen from afar: 0.8 GB on the video card (counted 2026-12-25).
   They are painted by the page or drawn by the card itself, so there is no file to pack them from. Once the first frame
   has sent them all, the card packs each into BC7 blocks (packer.mjs) and the packed texture takes the place of the big
   one under the same THREE.Texture: no material and no program changes, and no pixel comes back to the page.

   On a touch screen (early) most of them go before the first frame, one at a time: sent, packed, the big one let go. The
   first frame sent them all at once, and the memory of a phone had to hold for a moment what it was being spared.

   Not here: what a shader reads as numbers and not as a picture (heights, masks, tables, the grain: they are DataTextures or
   lie in KEEP), what loses by it (KEEP; a texture that says so itself, userData.whole: the fences, holes of a few texels
   each), the normal maps (one line of colours is not enough for them, and BC5 would be another program), what is small, what
   may be painted again. A picture that does come again is sent whole into a texture of its own (needsUpdate). */
const LEAST = 512 * 1024;   // texels
const NORMAL = /normal|bump|N$/, KEEP = /^t(Terr|Patch|Det|Lamp|Sh)|^u(Grain|Kit)$/;
const STAT = { packed: 0, before: 0, after: 0, wait: 0, send: 0 }, DONE = new WeakSet();
const gl = renderer.getContext();

function pictures() {
  const out = new Map(), take = (t, k) => { if (t && t.isTexture) { const e = out.get(t); if (!e) out.set(t, new Set([k])); else e.add(k); } }, seen = new Set();
  scene.traverse(o => {
    for (const m of o.material ? [].concat(o.material) : []) {
      if (seen.has(m)) continue; seen.add(m);
      for (const k in m) take(m[k], k);
      for (const us of [m.uniforms, renderer.properties.get(m).uniforms]) for (const k in us || {}) { const v = us[k] && us[k].value; if (Array.isArray(v)) v.forEach(x => take(x, k)); else take(v, k); }
    }
  });
  return out;
}
// what the texture is on the card, if it can be packed: its size, levels, layers
function shape(t, names) {
  const p = renderer.properties.get(t), im = t.image; if (!p.__webglTexture || !im || t.userData.whole || t.isCompressedTexture || t.isDepthTexture || t.isCubeTexture || t.isData3DTexture || t.isVideoTexture) return null;
  if (t.format !== THREE.RGBAFormat || t.type !== THREE.UnsignedByteType || t.internalFormat || !t.generateMipmaps || [...names].some(k => NORMAL.test(k) || KEEP.test(k))) return null;
  const array = !!(t.isDataArrayTexture || t.isArrayTexture), drawn = t.isRenderTargetTexture; if (t.isDataTexture || (t.version < 1 && !drawn) || (!drawn && p.__version !== t.version)) return null;
  const b = array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(b, p.__webglTexture);
  return { p, b, layers: array ? im.depth : 0, srgb: t.colorSpace === THREE.SRGBColorSpace && !drawn };
}
const PARAMS = ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER', 'TEXTURE_WRAP_S', 'TEXTURE_WRAP_T', 'TEXTURE_WRAP_R'].map(n => gl[n]), ANI = gl.getExtension('EXT_texture_filter_anisotropic');
let P = null;
// its two programs, among the longest of the page, asked for while the city is being built — once the card is known to pack
function askPack() { const t = tested(); if (!mayPack() || !t[1] || P) return; P = packer(gl, ...t); if (P.ok) for (const k of [0, 1]) { P.ask(k); noteAsked('сжатие'); } }
async function packCity(early = false) {
  if (!mayPack()) return;
  // the worker of the models has tested the card by now: a second test compiled the program of the normal maps, the longest of all, which the city has no use for
  P ||= packer(gl, ...tested()); renderer.resetState(); if (!P.ok) return;
  if (early) { const t = performance.now(); P.ready(0); P.ready(1); STAT.wait += performance.now() - t; }
  const all = pictures(), users = new Map();   // the texture of the card → how many of three draw it: two of one image share it, and three keeps count of that by itself
  const later = t => early && !DONE.has(t) && t.version > 0 && t.image && !t.isRenderTargetTexture && !t.isDataTexture && t.image.width * t.image.height >= LEAST && fits(...SIZE(t)) && renderer.properties.get(t).__version !== t.version;   // big, and not on the card yet
  for (const t of all.keys()) { const g = renderer.properties.get(t).__webglTexture; if (g) users.set(g, (users.get(g) || 0) + 1); }
  for (const [t, names] of all) {
    if (DONE.has(t)) continue;
    if (later(t)) { const from = performance.now(); renderer.initTexture(t); STAT.send += performance.now() - from; const g = renderer.properties.get(t).__webglTexture; users.set(g, [...all.keys()].filter(x => x.source === t.source).length); }
    const s = shape(t, names), old = s && s.p.__webglTexture; if (!s || users.get(old) > 1) continue;
    const [w, h] = SIZE(t); if (!fits(w, h) || w * h < LEAST) continue;
    const o = { w, h, n: levelsOf(w, h), layers: s.layers, srgb: s.srgb }, keep = [...PARAMS, ...(ANI ? [ANI.TEXTURE_MAX_ANISOTROPY_EXT] : [])].map(n => [n, gl.getTexParameter(s.b, n)]);
    const e = P.encode(old, o), tex = P.store(e, o); gl.deleteBuffer(e.buf);
    gl.bindTexture(s.b, tex); for (const [n, v] of keep) if (n === (ANI && ANI.TEXTURE_MAX_ANISOTROPY_EXT)) gl.texParameterf(s.b, n, v); else gl.texParameteri(s.b, n, v); gl.bindTexture(s.b, null);
    DONE.add(t); s.p.__webglTexture = tex; free(t); again(t); gl.deleteTexture(old); renderer.resetState();   // three deletes the packed one with the texture
    STAT.packed++; STAT.before += w * h * 16 / 3 * Math.max(1, s.layers); STAT.after += e.bytes;
    await rest();
  }
}
const SIZE = t => [t.image.width, t.image.height];
// painted again: whole, into a new texture (the packed one takes no pixels)
function again(t) {
  if (Object.hasOwn(t, 'needsUpdate')) return;
  Object.defineProperty(t, 'needsUpdate', { configurable: true, set(v) { if (!v) return; delete t.needsUpdate; DONE.delete(t); t.dispose(); t.needsUpdate = true; } });
}
// the frame buffers a picture was drawn through hold it alive
function free(t) {
  const rt = t.renderTarget, q = rt && renderer.properties.get(rt).__webglFramebuffer; if (!q) return;
  for (const f of [].concat(q).flat()) if (f) gl.deleteFramebuffer(f);
  renderer.properties.get(rt).__webglFramebuffer = undefined;
}

export { STAT as PACK_CITY, askPack, packCity };
