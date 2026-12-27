import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { GPU_NAME, SOFT_GPU, TOUCH } from './device.js';
import { fits } from './packer.mjs';

/* ---------- the pictures of the models, packed before they are sent to the video card ----------
   The pictures of the figures, the guns, the things and the cars were 1.6 GB of video memory when the lobby opened (the
   lobby has a context of its own and holds its figures and guns a second time), 1.8 GB with the cars of a fight, and
   their decoded ImageBitmaps another 0.7–0.8 GB in the page (counted 2026-12-25). Packed (packer.mjs: BC7, normal maps
   BC5; on a phone ASTC and EAC) they take a quarter of it on the card, and the page keeps the packed blocks instead of
   the bitmaps. On a touch screen shrink.js cuts them to 512 first: 440 MB of them there became 110 (2026-12-26).

   packModel (the plugin of every GLTFLoader, shrink.js modelTextures) runs before the loader hands the model on: each
   decoded picture goes to the worker (pack-worker.mjs) and comes back as blocks, and the materials get a
   CompressedTexture in its place, so nothing is ever drawn from the big one. Where the card cannot or the worker fails
   the pictures stay as they were.
   localStorage 'dpils-pack': '0' packs nothing, '1' packs on a software renderer too (the tools; it takes it seconds),
   'astc' and 'bc' the same in that format only (a computer's software renderer can do both).

   Two readers want the pixels of a picture on the page: join-parts.js tells glass from metal by its alpha, far-models.js
   takes the colours of the far models from it. lookAt gives them a picture to draw: small, and for the glass the whole one
   until glassDone.

   once: only the renderer of the city draws the model, so the blocks go from the page too as soon as the card has them. */
const SMALL = 128, LEAST = 128 * 128, IDLE = 20000;   // pixels of a side; texels: less is not worth it; ms: the worker goes when nothing has come for so long
const STAT = { packed: 0, kept: 0, before: 0, after: 0, dropped: 0 };
let own = null; try { own = localStorage.getItem('dpils-pack'); } catch (e) {}
const ONLY = own === 'astc' || own === 'bc' ? own : '';
const may = own !== '0' && (own === '1' || !!ONLY || !SOFT_GPU.test(GPU_NAME));
let want = may && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && !!window.ImageBitmap, able = false;   // able: a worker of this page has answered that it can
const FORMATS = { bc: [THREE.RGBA_BPTC_Format, THREE.RED_GREEN_RGTC2_Format], astc: [THREE.RGBA_ASTC_4x4_Format, THREE.RG11_EAC_Format] };   // of a picture, of a normal map
let kind = 'bc';   // what the card of this page has: the worker tells it when it is ready
let team = null;   // { w: the worker, ready: a promise of whether it can, wait: id → resolve, busy: models in work, next, timer }

function open() {
  if (team) return team;
  const t = team = { w: null, ready: null, wait: new Map(), busy: 0, next: 1, timer: 0 };
  t.ready = new Promise(res => {
    const off = (why, late) => { want = !!late && able; if (why) console.warn('pack: the pictures of the models stay as they are: ' + why); res(false); for (const r of t.wait.values()) r(null); t.wait.clear(); if (t.w) t.w.terminate(); if (team === t) team = null; };
    try {
      t.w = new Worker(new URL('./pack-worker.mjs', import.meta.url), { type: 'module', name: able ? kind + ' sure' : ONLY });   // one opened again, often in a fight, does not test the card again
      t.w.onmessage = ({ data: m }) => {
        if ('ready' in m) { clearTimeout(t.timer); if (m.ready) { kind = m.kind; able = true; res(true); rest(t); } else off(''); return; }
        const r = t.wait.get(m.id); t.wait.delete(m.id); if (r) r(m);
      };
      t.w.onerror = t.w.onmessageerror = e => { if (e.preventDefault) e.preventDefault(); off(e.message || 'the worker did not start'); };
      t.timer = setTimeout(() => off('the worker did not answer', true), TOUCH ? 20000 : 8000);   // the shaders of the city keep the card busy: a second worker may be late, a third is asked again
    } catch (e) { off(e.message); }
  });
  return t;
}
function rest(t) { clearTimeout(t.timer); if (!t.busy) t.timer = setTimeout(() => { if (team === t && !t.busy) { t.w.terminate(); team = null; } }, IDLE); }
if (want) open();   // now: the first figure is asked for a moment later

const LOOK = new WeakMap();   // the source of a packed picture → { small, full }
const lookAt = (t, whole = false) => { const l = LOOK.get(t.source); return l ? (whole && l.full) || l.small : t.image; };
function glassDone(t) { const l = LOOK.get(t.source); if (l && l.full) { l.full.close(); l.full = null; } }

const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
async function packOne(t, u, { looks, once }) {
  const src = u.src, bmp = src.data, w = bmp.width, h = bmp.height, l = looks && !u.normal ? {} : null;
  if (l) { l.small = await window.createImageBitmap(bmp, { ...RAW, resizeWidth: SMALL, resizeHeight: SMALL, resizeQuality: 'medium' }); l.full = u.glass ? await window.createImageBitmap(bmp, RAW) : null; }
  if (team !== t) return;   // it failed meanwhile
  const id = t.next++, a = await new Promise(r => { t.wait.set(id, r); t.w.postMessage({ id, bmp, srgb: u.srgb, normal: u.normal, calm: STATE.mp && !STATE.warmView }, u.alone ? [bmp] : []); });
  if (!a || !a.out) { if (a && a.bmp && u.alone) { src.data = a.bmp; for (const x of u.pics) x.needsUpdate = true; } STAT.kept++; return; }
  const mips = a.parts.map(p => ({ width: p.w, height: p.h, data: a.out.subarray(p.at, p.at + p.n) })), format = FORMATS[kind][u.normal ? 1 : 0]; let first = null;
  const size = a.out.length;
  for (const x of u.pics) {
    const c = new THREE.CompressedTexture(mips, w, h, format, THREE.UnsignedByteType, x.mapping, x.wrapS, x.wrapT, x.magFilter, x.minFilter, x.anisotropy, x.colorSpace);
    c.name = x.name; c.channel = x.channel; c.offset.copy(x.offset); c.repeat.copy(x.repeat); c.center.copy(x.center); c.rotation = x.rotation; c.matrixAutoUpdate = x.matrixAutoUpdate; c.matrix.copy(x.matrix); Object.assign(c.userData, x.userData);
    if (first) c.source = first.source; else first = c;   // one picture on the card for all of them
    c.needsUpdate = true; for (const [m, k] of u.at) if (m[k] === x) m[k] = c;
    if (once) c.onUpdate = () => { if (!mips.length) return; mips.length = 0; STAT.dropped += size; };
  }
  if (l) LOOK.set(first.source, l);
  STAT.packed++; STAT.before += w * h * 16 / 3; STAT.after += size;
}
async function packModel(result, how) {
  if (!want) return;
  const t = open(); t.busy++;
  try { if (await t.ready) await packPictures(t, result, how); } finally { t.busy--; if (team === t) rest(t); }
}
async function packPictures(t, result, how) {
  const by = new Map(), seen = new Set(), per = new Map();
  for (const s of result.scenes || [result.scene]) if (s) s.traverse(o => {
    for (const m of o.material ? [].concat(o.material) : []) {
      if (seen.has(m)) continue; seen.add(m);
      for (const k in m) {
        const x = m[k]; if (!x || !x.isTexture || !(x.image instanceof window.ImageBitmap)) continue;
        const normal = /normalMap$/i.test(k), srgb = x.colorSpace === THREE.SRGBColorSpace, key = [x.source.uuid, normal, srgb, x.wrapS, x.wrapT, x.magFilter, x.minFilter, x.anisotropy].join();   // what has a texture of its own on the card
        if (!fits(x.image.width, x.image.height) || (!normal && x.image.width * x.image.height < LEAST) || x.minFilter < THREE.NearestMipmapNearestFilter) continue;
        let u = by.get(key); if (!u) { by.set(key, u = { src: x.source, pics: new Set(), at: [], normal, srgb, glass: false, alone: true }); per.set(x.source, (per.get(x.source) || 0) + 1); }
        u.pics.add(x); u.at.push([m, k]); if (k === 'map' && m.transparent) u.glass = true;
      }
    }
  });
  const list = [...by.values()]; for (const u of list) u.alone = per.get(u.src) === 1;   // a picture packed in two ways goes as a copy
  await Promise.all(list.map(u => packOne(t, u, how)));
  for (const [src, n] of per) if (n > 1 && src.data && src.data.close && list.every(u => u.src !== src || u.at.every(([m, k]) => m[k].isCompressedTexture))) src.data.close();
}
const packing = () => want;   // whether the models come packed: known once a model has come
const mayPack = () => may;   // whether pictures are packed at all: the city asks the card itself (pack-city.js)
const normalFormat = () => FORMATS[kind][1];   // of their packed normal maps

// for a packer in another context of this page: the format to take and whether the card has been tested for it already
const tested = () => (able ? [kind, true] : [ONLY]);

export { STAT as PACK, glassDone, lookAt, mayPack, normalFormat, packModel, packing, tested };
