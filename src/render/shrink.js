import { TOUCH } from './device.js';
import { packModel } from './pack.js';
import { SMALL_SIDE } from './small-files.mjs';
import { modelFile } from './small.js';

/* ---------- smaller pictures on a touch screen ----------
   The pictures were the largest part of what a phone could not hold: the models of the players, their guns and the
   items come with 2048² and 1024² maps (base colour, normal, metal/roughness) — ≈ 390 MB on the video card in the lobby
   and ≈ 650 MB in a fight, with their decoded ImageBitmaps (≈ ¾ of that) kept in the page beside them — and the city
   draws a dozen 2048² canvases of signs and facade atlases (≈ 330 MB with their mipmaps). A phone draws its picture at
   one pixel per CSS pixel («низкая», src/render/lighting.js), a few hundred pixels across for a whole character, so
   these are cut down before they are uploaded:
   - a model's picture to 512 at its longer side (SMALL_SIDE). The phone takes a file of the model made so beforehand
     (small-files.mjs): modelTextures puts its address in place of the one the page asks for. What comes big all the same —
     to a browser that cannot read the small files — is cut here: every GLTFLoader of the page registers the plugin of
     modelTextures, whose afterRoot runs before the loader hands the model on, so nothing has been drawn from the big
     picture yet; the decoded original is closed. createImageBitmap resizes the bitmap itself (its pixels stay as the
     loader decoded them: not premultiplied, no colour conversion); where it cannot (Safari before 17 loads the
     pictures as <img>), a canvas halves the picture step by step;
   - a canvas of the city larger than 1024² (CANVAS_AREA) to half of each side: shrinkCanvases runs after each
     step of the build that draws them (src/main.js: all together they were 330 MB of the page, and Safari has a limit for
     its canvases) and before its shaders and textures go to the video card. The UVs are relative and nothing reads
     the size of a texture's picture, so only the sharpness changes. A canvas redrawn later would not reach its texture;
     the big canvases of the city are drawn once (the clock of the landmarks is far smaller), and release.js frees them
     after the upload anyway.
   A computer keeps their size. Both pack them then (pack.js, pack-city.js). STAT: counters for window.__city.shrink. */
const CANVAS_AREA = 1024 * 1024;
const STAT = { models: 0, modelBytes: 0, canvases: 0, canvasBytes: 0 };

const fit = (w, h, cap) => { const k = Math.min(1, cap / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
function canvasScaled(src, w, h) {   // halved step by step: one bilinear step from 2048 to 512 would skip three of four pixels
  let cur = src, cw = src.width, ch = src.height;
  for (;;) {
    const nw = Math.max(w, cw >> 1), nh = Math.max(h, ch >> 1), last = nw === w && nh === h;
    const cv = document.createElement('canvas'); cv.width = nw; cv.height = nh;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, nw, nh);
    if (cur !== src) cur.width = cur.height = 1;
    cur = cv; cw = nw; ch = nh;
    if (last) return cv;
  }
}
async function smaller(img, w, h) {
  if (window.ImageBitmap && window.createImageBitmap && img instanceof window.ImageBitmap) {
    try {
      const b = await window.createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      if (b.width === w && b.height === h) return b;
      b.close();
    } catch (e) { /* the options are not understood: the canvas below */ }
  }
  return canvasScaled(img, w, h);
}
const mats = o => o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
function texturesOf(root, into) {
  root.traverse(o => { for (const m of mats(o)) for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.isRenderTargetTexture) into.add(v); } });
  return into;
}

// the plugin of a GLTFLoader: the pictures of the model cut to SMALL_SIDE before the loader hands it on
async function shrinkModel(result) {
  const bySource = new Map();
  for (const s of result.scenes || [result.scene]) if (s) for (const t of texturesOf(s, new Set())) { if (!bySource.has(t.source)) bySource.set(t.source, []); bySource.get(t.source).push(t); }
  await Promise.all([...bySource].map(async ([src, ts]) => {
    const img = src.data; if (!img || !img.width) return;
    const [w, h] = fit(img.width, img.height, SMALL_SIDE); if (w === img.width && h === img.height) return;
    let small = null; try { small = await smaller(img, w, h); } catch (e) { return; }
    src.data = small; for (const t of ts) t.needsUpdate = true;
    STAT.models++; STAT.modelBytes += (img.width * img.height - w * h) * 4;
    if (img.close) img.close();
  }));
}
// register it on a loader of the page: a touch screen asks for the small files and cuts what comes big all the same, then
// every card that can packs the pictures (pack.js). looks: the page reads their pixels later (join-parts.js,
// far-models.js); once: only the renderer of the city draws them
function modelTextures(loader, how = {}) {
  loader.register(() => ({ name: 'dpils_pictures', afterRoot: async r => { if (TOUCH) await shrinkModel(r); await packModel(r, how); } }));
  if (TOUCH) { const load = loader.load; loader.load = (file, ...on) => { modelFile(file).then(f => load.call(loader, f, ...on)); }; }
  return loader;
}

// the big canvases drawn so far at half of each side, once each, before anything uploads them
const HALF = new WeakSet();   // cut already
function shrinkCanvases(root) {
  if (!TOUCH) return;
  const users = new Map();
  for (const t of texturesOf(root, new Set())) {
    const cv = t.image;
    if (!(cv instanceof HTMLCanvasElement) || HALF.has(cv) || cv.isConnected || cv.width * cv.height <= CANVAS_AREA) continue;
    if (!users.has(cv)) users.set(cv, []);
    users.get(cv).push(t);
  }
  for (const [cv, ts] of users) {
    const w = Math.max(1, cv.width >> 1), h = Math.max(1, cv.height >> 1), small = canvasScaled(cv, w, h); HALF.add(small);
    for (const t of ts) { t.image = small; t.needsUpdate = true; }
    STAT.canvases++; STAT.canvasBytes += (cv.width * cv.height - w * h) * 4;
    cv.width = cv.height = 1;   // its pixels go now: nothing draws from it any more
  }
}

export { STAT as SHRINK, modelTextures, shrinkCanvases };
