#!/usr/bin/env node
/* The paint of the cars that stand about the city in many colours (src/game/car-paints.mjs says which). The file of a car
   tells the page what of it is paint: the red channel of the metal-and-roughness picture (three.js reads metal from the blue
   one, roughness from the green, the red is spare) is 255 where the paint lies, 0 elsewhere, and the material carries
   extras.paint, the colour the model came in: [r, g, b], 0–255. src/render/metal.js lays another colour there.
   tools/car.mjs marks the cars it builds. On the files as they are, without the downloads of their authors:
     node tools/car-paint.mjs [uaz469|vaz2107|gaz24|outlander …]
   PAINT: material: what bears the paint; cell: in a palette, the colour of its cell; olive: by the colour of the pixels
   (the UAZ: one picture for the body, the seats and the tent; skip — the tent, in shares of the picture); sand: the same for the Niva 1600, its stripes and its mud stay; wash: the paint
   of the source is of two colours and worn (the Niva: tan, a door and the tailgate blue), so before the pictures are
   packed it is made one light paint, its dirt, its scratches and its rust left. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const PAINT = {
  vaz2107: { material: /^PaletteMaterial001$/, cell: [214, 214, 214] },
  gaz24: { material: /^PaletteMaterial001$/, cell: [43, 98, 62] },
  outlander: { material: /^PaletteMaterial001$/, cell: [129, 44, 17] },
  uaz469: { material: /^u469$/, olive: true, skip: [0.011, 0.016, 0.367, 0.39], base: [80, 81, 58] },
  niva: { material: /^niva_bodyshell$/, wash: true, base: [196, 193, 184] },
  niva1600: { material: /^SP_Car_paint$/, sand: true, base: [194, 171, 101] },
};
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const raw = async (t, w, h) => { let s = sharp(Buffer.from(t.getImage())).toColourspace('srgb').removeAlpha(); if (w) s = s.resize(w, h, { fit: 'fill' }); const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; };
const back = p => sharp(p.d, { raw: { width: p.w, height: p.h, channels: 3 } });

// the olive paint of the UAZ: as green as red, little blue; the bare metal and the rust are redder, the seats grey
const olive = (r, g, b) => step(0.9, 0.97, g / (r + 1)) * step(0.2, 0.27, 1 - b / (Math.max(r, g) + 1));

// the sand paint of the Niva 1600: its stripes are far more saturated or another hue, its mud is dark
const sand = (r, g, b) => { const hi = Math.max(r, g, b), s = 1 - Math.min(r, g, b) / (hi + 1), h = 60 * (g - b) / (hi - Math.min(r, g, b) + 0.01); return step(70, 125, hi) * step(0.3, 0.4, s) * (1 - step(0.54, 0.62, s)) * step(33, 39, h); };

/* the paint of the Niva made one; keeps where it lies for markPaint (spec.at) */
export async function washPaint(doc, spec) {
  const m = doc.getRoot().listMaterials().find(m => spec.material.test(m.getName())), t = m.getBaseColorTexture(), p = await raw(t, 2048, 2048), { d } = p, n = p.w * p.h, at = Buffer.alloc(n), L = new Float32Array(n);
  const mean = [0, 0], sum = [0, 0], kind = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = d[3 * i], g = d[3 * i + 1], b = d[3 * i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), s = (hi - lo) / (hi + 1); L[i] = 0.3 * r + 0.59 * g + 0.11 * b;
    const h = hi === lo ? 0 : hi === r ? 60 * (g - b) / (hi - lo) : hi === g ? 120 + 60 * (b - r) / (hi - lo) : 240 + 60 * (r - g) / (hi - lo);
    const tan = step(23, 29, h) * (1 - step(48, 58, h)) * step(0.12, 0.3, s) * step(70, 95, hi), blue = step(180, 192, h) * (1 - step(235, 250, h)) * step(0.03, 0.09, s) * step(34, 52, hi) * (1 - step(150, 175, hi));
    at[i] = Math.round(255 * Math.max(tan, blue)); kind[i] = blue > tan ? 1 : 0; mean[kind[i]] += at[i] * L[i]; sum[kind[i]] += at[i];
  }
  for (let i = 0; i < n; i++) if (at[i]) {
    const k = at[i] / 255, l = Math.min(1.28, L[i] / (mean[kind[i]] / sum[kind[i]])) ** 0.8;
    for (let c = 0; c < 3; c++) d[3 * i + c] = Math.min(255, Math.round(d[3 * i + c] * (1 - k) + spec.base[c] * l * k));
  }
  // the shade in the folds goes into the colour: the red channel it shares a picture with is wanted for the paint
  const occ = m.getOcclusionTexture();
  if (occ) { const o = await raw(occ, p.w, p.h); for (let i = 0; i < n; i++) { const k = 0.35 + 0.65 * o.d[3 * i] / 255; for (let c = 0; c < 3; c++) d[3 * i + c] = Math.round(d[3 * i + c] * k); } m.setOcclusionTexture(null); }
  t.setImage(await back(p).png().toBuffer()).setMimeType('image/png'); spec.at = { d: at, w: p.w, h: p.h };
}
/* the red channel of the picture of metal, and the note on the material */
export async function markPaint(doc, spec) {
  let marked = 0;
  for (const m of doc.getRoot().listMaterials()) {
    if (!spec.material.test(m.getName())) continue;
    const t = m.getMetallicRoughnessTexture(), q = await raw(t), c = spec.at ? null : await raw(m.getBaseColorTexture(), q.w, q.h);
    const at = spec.at && (await sharp(spec.at.d, { raw: { width: spec.at.w, height: spec.at.h, channels: 1 } }).resize(q.w, q.h).extractChannel(0).raw().toBuffer());
    for (let y = 0, i = 0; y < q.h; y++) for (let x = 0; x < q.w; x++, i++) {
      const [r, g, b] = c ? [c.d[3 * i], c.d[3 * i + 1], c.d[3 * i + 2]] : [0, 0, 0], u = x / q.w, v = y / q.h, s = spec.skip;
      const k = at ? at[i] : spec.cell ? 255 * (r === spec.cell[0] && g === spec.cell[1] && b === spec.cell[2]) : s && u > s[0] && u < s[2] && v > s[1] && v < s[3] ? 0 : Math.round(255 * (spec.sand ? sand : olive)(r, g, b));
      q.d[3 * i] = k; if (k > 127) marked++;
    }
    t.setImage(await (spec.cell ? back(q).png() : back(q).webp({ quality: 90, smartSubsample: true })).toBuffer()).setMimeType(spec.cell ? 'image/png' : 'image/webp');
    m.setExtras({ ...m.getExtras(), paint: spec.cell || spec.base });
  }
  if (!marked) throw new Error('no paint found');
  return marked;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [{ NodeIO }, { ALL_EXTENSIONS }, { MeshoptDecoder, MeshoptEncoder }] = await Promise.all([import('@gltf-transform/core'), import('@gltf-transform/extensions'), import('meshoptimizer')]);
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const names = process.argv.slice(2);
  for (const n of names.length ? names : ['uaz469', 'vaz2107', 'gaz24', 'outlander']) {
    const f = fileURLToPath(new URL(`../models/car_${n}.glb`, import.meta.url)), was = fs.statSync(f).size, doc = await io.read(f), px = await markPaint(doc, PAINT[n]);
    await io.write(f, doc); console.log(n, px, 'pixels of paint,', was, '→', fs.statSync(f).size, 'bytes');
  }
}
