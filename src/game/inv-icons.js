import * as THREE from 'three';
import { TOUCH } from '../render/device.js';
import { askMore, whenDone } from '../render/programs.js';
import { renderer } from '../render/renderer.js';
import { PICS, picFile } from '../render/small-files.mjs';
import { worldSpace } from '../render/world-space.js';
import { prop } from './props.js';
import { gunSource } from './avatar.js';
import { akReady } from './viewmodel.js';
import { W_KNIFE, isKnife } from '../../server/combat.mjs';

/* ---------- the pictures of the inventory: the models themselves, shot once ----------
   A slot of the inventory (inventory.js) shows the thing as the game draws it, not a drawn sign: once the model of a
   gun or an item has come, the city's renderer shoots it once into a small target of its own — the guns from the side
   with the muzzle to the right, the items three quarters from above, on a transparent ground, lit by a little studio of
   three lights — and the pixels are kept as a picture (an object URL). Taken in the build of the page, all together
   (makePics), or when the panel first wants what had not come by then; until a picture is ready (or if a model never comes) the SVG of the slot stands in.
   A phone takes the same pictures from files (tools/pics.mjs, made again after a change of the studio or the views here): it
   compiles its programs one after another, and seventeen of them were for these shots alone.
   Keys: 'g0'…'g8' — the guns in the order of WEAPONS (mp.js), 'g20'…'g23' — the knives, the item kinds ('nade', 'smoke', 'napalm', 'med',
   'sight', 'mro', 'optic', 'ammo' — the crate, the picture of every box of rounds 'a0'…'a8', inventory.js setPic). */
const KEYS = Object.keys(PICS);
const SIZE = { gun: [480, 150], item: [192, 192] };   // ≈3× the size they are shown at: sharp on a dense screen
// where the camera looks from (towards the middle of the model): the guns from their right side (+z, the muzzle, goes
// to the right of the picture), a little from above; the items three quarters, the optic more from the side (a tube)
const VIEW = { gun: [-1, 0.16, -0.05], item: [0.85, 0.8, 1.15], optic: [1.25, 0.55, 0.45], sight: [1.1, 0.6, -0.8], mro: [1.1, 0.45, -0.8] };
const pics = new Map(TOUCH ? KEYS.map(k => [k, picFile(k)]) : []), subs = new Set();
let stage = null, busy = false;

function studio() {
  if (stage) return stage;
  stage = new THREE.Scene();
  stage.add(new THREE.HemisphereLight(0xe6eefa, 0x3a3430, 1.3 * Math.PI));
  const key = new THREE.DirectionalLight(0xfff0da, 2 * Math.PI); key.position.set(-1.5, 3, 2.2); stage.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 1.1 * Math.PI); fill.position.set(-3, 0.8, -0.6); stage.add(fill);   // the side the guns are seen from: dark metal reads as metal, not as a hole
  const rim = new THREE.DirectionalLight(0xc4d8ff, 0.9 * Math.PI); rim.position.set(1.6, 1.2, -2.6); stage.add(rim);
  return stage;
}
// a fresh copy of the model, or null while it has not come: the geometry is shared, the materials are copies marked
// worldSpace (the page lifts every shader by the terrain under it; the studio stands at its own origin)
function model(key) {
  let src = null;
  if (key[0] === 'g') { const i = +key.slice(1); src = isKnife(i) ? prop('knife' + (i - W_KNIFE)) : i === 0 ? (akReady() || {}).gun : gunSource(i); }
  else src = prop(key);
  if (!src) return null;
  const m = src.clone(true);
  m.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(x => worldSpace(x.clone())) : worldSpace(o.material.clone()); });
  return m;
}
const V = new THREE.Vector3(), PREV = new THREE.Color();
// the model of `key` put in the studio, the orthographic camera fitted to it: { key, holder, cam, W, H }, or null
function pose(key) {
  const obj = model(key); if (!obj) return null;
  const gun = key[0] === 'g', [W, H] = gun ? SIZE.gun : SIZE.item, sc = studio();
  const holder = new THREE.Group(); holder.add(obj); sc.add(holder); holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder, true), mid = box.getCenter(new THREE.Vector3());
  const dir = new THREE.Vector3(...(VIEW[gun ? 'gun' : key] || VIEW.item)).normalize();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 200);
  cam.position.copy(mid).addScaledVector(dir, 50); cam.up.set(0, 1, 0); cam.lookAt(mid); cam.updateMatrixWorld(true);
  // fit the frame to the model as the camera sees it: every vertex taken into the camera's frame
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  holder.traverse(o => {
    if (!o.isMesh) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse); if (V.x < x0) x0 = V.x; if (V.x > x1) x1 = V.x; if (V.y < y0) y0 = V.y; if (V.y > y1) y1 = V.y; }
  });
  const pad = gun ? 1.04 : 1.1, aspect = W / H;
  let hw = (x1 - x0) / 2 * pad, hh = (y1 - y0) / 2 * pad;
  if (!(hw > 0 && hh > 0)) { drop({ holder }); return null; }
  if (hw / hh > aspect) hh = hw / aspect; else hw = hh * aspect;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  cam.left = cx - hw; cam.right = cx + hw; cam.top = cy + hh; cam.bottom = cy - hh; cam.updateProjectionMatrix();
  return { key, holder, cam, W, H };
}
function drop(j) {
  studio().remove(j.holder);
  j.holder.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); });
}
// the shot of one staged model (the others of the studio hidden), its pixels kept as a picture
async function shoot(j) {
  const { W, H } = j, sc = studio();
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;   // the target keeps sRGB, as the screen would (no tone mapping into a target)
  const prevRT = renderer.getRenderTarget(), prevA = renderer.getClearAlpha(); renderer.getClearColor(PREV);
  const shown = sc.children.filter(o => o.isGroup && o !== j.holder && o.visible);
  for (const o of shown) o.visible = false;
  try {
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, j.cam);
  } finally { renderer.setRenderTarget(prevRT); renderer.setClearColor(PREV, prevA); for (const o of shown) o.visible = true; }
  const buf = new Uint8Array(W * H * 4);
  await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H, buf);
  rt.dispose();
  // the rows come bottom up; the edges are premultiplied by their coverage (the samples averaged over a clear ground)
  const img = new ImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const s0 = (H - 1 - y) * W * 4, d0 = y * W * 4;
    for (let x = 0; x < W * 4; x += 4) {
      const a = buf[s0 + x + 3], k = a > 0 && a < 255 ? 255 / a : 1;
      d[d0 + x] = Math.min(255, buf[s0 + x] * k); d[d0 + x + 1] = Math.min(255, buf[s0 + x + 1] * k); d[d0 + x + 2] = Math.min(255, buf[s0 + x + 2] * k); d[d0 + x + 3] = a;
    }
  }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').putImageData(img, 0, 0);
  const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.92));
  if (!blob) return false;
  pics.set(j.key, URL.createObjectURL(blob));
  return true;
}
/* The programs of the pictures, asked for as soon as the models have come, in the line of the build
   (src/render/programs.js askMore). Each model waits in the studio, posed, for makePics. */
const staged = new Map();   // key → its pose, compiled or being compiled
function stageOne(key) {
  if (pics.has(key) || staged.has(key)) return [];
  let j = null; try { j = pose(key); } catch (e) { console.warn('inventory picture ' + key + ':', e); pics.set(key, null); }
  if (!j) return [];
  staged.set(key, j); probe ||= new THREE.WebGLRenderTarget(4, 4);
  const was = renderer.getRenderTarget();
  try { renderer.setRenderTarget(probe); return renderer.compile(j.holder, j.cam, studio()); } finally { renderer.setRenderTarget(was); }   // compiled for a target, as they will be drawn
}
let probe = null;
function askPics() { for (const key of KEYS) askMore(() => stageOne(key)); }
/* shoot whatever has come and is not shot yet. All the models stand in the studio together first, so the browser
   compiles their programs side by side (KHR_parallel_shader_compile) instead of one model after another; then each is
   shot alone, and each new picture is told to the subscribers. The page does it once, at the end of the build
   (src/main.js, after the shaders of the city: nothing waits for the video card then); the panel asks again for what had
   not come by then. */
async function makePics() {
  if (TOUCH) { if (!busy) for (const url of pics.values()) new Image().src = url; busy = true; return; }   // the files, before the panel is first opened
  if (busy) return; busy = true;
  try {
    const fresh = []; for (const key of KEYS) fresh.push(...stageOne(key));
    await whenDone(fresh);
    for (const j of staged.values()) {
      let ok = false; try { ok = await shoot(j); } catch (e) { console.warn('inventory picture ' + j.key + ':', e); pics.set(j.key, null); }
      drop(j);
      if (ok) for (const f of subs) f(j.key);
    }
  } finally { for (const j of staged.values()) if (j.holder.parent) drop(j); staged.clear(); if (probe) probe.dispose(); probe = null; busy = false; }
}
const picUrl = key => pics.get(key) || null;
const onPic = f => { subs.add(f); };
export { askPics, makePics, onPic, picUrl };
