#!/usr/bin/env node
/* The small versions of the models and of the grain for a touch screen (src/render/small-files.mjs):
     models/small/<name>.glb    the model with every picture over 512 points cut to 512; its geometry, its animations and
                                the pictures that were small already are copied byte for byte (meshopt is not unpacked)
     textures/small/grain.avif  the four channels of uGrain at 512 points a tile, as grain.js computes them from the two
                                big pictures: four grey sheets, x and y above, z and w below

   Run: npm i --no-save sharp
        node tools/small-files.mjs               what has no small version, or one of an older source
        node tools/small-files.mjs Soldier.glb   only these files (grain.avif: the grain)
        node tools/small-files.mjs all           everything (after a change of SMALL_SIDE or Q), about two minutes

   Every picture is cut as the phone cut it itself (cut, below), so nothing changes on it but the loss of the packing,
   which is printed: colour and masks in dB (the worst picture), normals in degrees (the mean of the worst), alpha as the
   largest step. The pictures are AVIF with the colour at every point. A normal map keeps x in the red and y in the
   green, and WebP stores colour at half the points: at 512 it turned the normals of the AK by 5–6° on average at any
   quality. A browser that cannot read such a picture takes the big files (src/render/small.js).
   A small file carries the mark of its source (glb.mjs), and tools/small-test.mjs (npm test) compares it. */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { GRAIN_FILES, SMALL_GRAIN, SMALL_SIDE, smallModel } from '../src/render/small-files.mjs';
import { glb, markIn, markOf, pieces } from './glb.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), Q = { normal: 90, other: 84, grain: 80 };
const at = f => path.join(ROOT, f), read = f => fs.readFileSync(at(f)), kb = n => (n / 1024).toFixed(0) + ' KB';
const picture = (data, width, height, channels) => sharp(data, { raw: { width, height, channels } });
const avif = (s, quality) => s.avif({ quality, chromaSubsampling: '4:4:4', effort: 4 });
const dB = (a, b, C, chans) => { let e = 0; for (let i = 0; i < a.length; i += C) for (const c of chans) e += (a[i + c] - b[i + c]) ** 2; return e ? 10 * Math.log10(65025 * a.length / C * chans.length / e) : 99; };

/* W × H points of C channels → w × h, as createImageBitmap(…, resizeQuality: 'high') of Chrome does it (shrink.js): four
   points along each side by the Catmull-Rom cubic, every channel by itself. To the last unit the same picture. */
function cut(data, W, H, C, w, h) {
  const cubic = x => (x = Math.abs(x), x < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0);
  // lines of n points → lines of m; rows: the points of a line lie side by side, else one under another
  const along = (s, n, m, lines, rows) => {
    const o = new Float32Array(m * lines * C), at = (n, l, i) => (rows ? l * n + i : i * lines + l) * C;
    for (let x = 0; x < m; x++) {
      const p = (x + 0.5) * n / m - 0.5, first = Math.floor(p) - 1;
      for (let j = 0; j < 4; j++) {
        const i = Math.min(n - 1, Math.max(0, first + j)), k = cubic(p - first - j); if (!k) continue;
        for (let l = 0; l < lines; l++) for (let c = 0, to = at(m, l, x), from = at(n, l, i); c < C; c++) o[to + c] += s[from + c] * k;
      }
    }
    return o;
  };
  return Buffer.from(Uint8ClampedArray.from(along(along(data, W, w, H, true), H, h, w, false)));
}

// what the pictures of a model are: 'normal' for a normal map
function kinds(json) {
  const kind = [], src = t => { const x = json.textures[t.index]; return x.source ?? Object.values(x.extensions)[0].source; };
  for (const m of json.materials || []) if (m.normalTexture) kind[src(m.normalTexture)] = 'normal';
  return kind;
}
const turned = (a, b, C) => {   // the mean angle between the normals of two pictures, degrees
  let s = 0; const n = (d, i) => { const x = d[i] / 127.5 - 1, y = d[i + 1] / 127.5 - 1, z = d[i + 2] / 127.5 - 1, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  for (let i = 0; i < a.length; i += C) { const p = n(a, i), q = n(b, i); s += Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])); }
  return s / (a.length / C) * 180 / Math.PI;
};

async function smallPicture(data, kind, loss) {   // null: it is small already
  const { width: W, height: H, hasAlpha } = await sharp(data).metadata(), k = SMALL_SIDE / Math.max(W, H);
  if (k >= 1) return null;
  const C = hasAlpha ? 4 : 3, w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const small = cut(await sharp(data).toColourspace('srgb').raw().toBuffer(), W, H, C, w, h), out = await avif(picture(small, w, h, C), Q[kind] || Q.other).toBuffer();
  const back = await sharp(out).toColourspace('srgb').raw().toBuffer();
  if (kind === 'normal') loss.normal = Math.max(loss.normal || 0, turned(small, back, C)); else loss.colour = Math.min(loss.colour || 99, dB(small, back, C, [0, 1, 2]));
  if (hasAlpha) for (let i = 3; i < small.length; i += 4) loss.alpha = Math.max(loss.alpha || 0, Math.abs(small[i] - back[i]));
  return out;
}

async function model(file) {
  const src = read(file), { json, bin } = glb(src), images = json.images || [], kind = kinds(json), loss = {};
  const small = new Map();
  await Promise.all(images.map(async (im, i) => { const v = json.bufferViews[im.bufferView], out = await smallPicture(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), kind[i], loss); if (out) small.set(im.bufferView, [i, out]); }));
  // the pieces of the file one after another in their old order, the pictures cut, each at a multiple of 4
  const parts = []; let n = 0;
  for (const p of pieces(json)) {
    const c = small.get(p.view), data = c ? c[1] : bin.subarray(p.at, p.at + p.size);
    for (const o of p.owners) { o.byteOffset = n; o.byteLength = data.length; }
    if (c) images[c[0]].mimeType = 'image/avif';
    parts.push(data, Buffer.alloc(-data.length & 3)); n += data.length + (-data.length & 3);
  }
  json.buffers[0].byteLength = n;
  json.asset.extras = { ...json.asset.extras, smallOf: markOf(src) };
  let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + n, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(n, 0); mid.write('BIN\0', 4);
  const said = [loss.colour && `colour ${loss.colour.toFixed(1)} dB`, loss.normal && `normals ${loss.normal.toFixed(2)}°`, loss.alpha && `alpha ${loss.alpha}`].filter(Boolean);
  return [src.length, Buffer.concat([head, text, mid, ...parts]), [`${small.size} of ${images.length} pictures`, ...said].join(', ')];
}

/* The shader of grain.js (pack), on the page of the computer it runs over the big pictures: a point of uGrain is the mean of
   what 2 × 2 points of them give — not what the mean of the points gives. Six tiles, three in a row; the first of the
   second row is the wear, which has its own channels. */
async function grain() {
  const [a, b] = await Promise.all(GRAIN_FILES.map(f => sharp(read(f)).raw().toBuffer({ resolveWithObject: true })));
  const W = a.info.width, H = a.info.height, w = W / 2, h = H / 2, sheet = Buffer.alloc(W * H * 3), A = a.data, B = b.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const g = [0, 0, 0, 0], wear = y >= h / 2 && x < w / 3;
    for (let j = 0; j < 4; j++) {
      const i = ((y * 2 + (j >> 1)) * W + x * 2 + (j & 1)) * 3, r = (A[i] / 255) ** 2, m = (A[i + 1] / 255) ** 2, l = (A[i + 2] / 255) ** 2;
      const v = wear ? [0.5, 0.5, A[i + 1] / 255, B[i + 1] / 255] : [B[i] / 255, B[i + 1] / 255, Math.sqrt(0.2126 * r + 0.7152 * m + 0.0722 * l), 0.5 + 0.5 * (r - l) / Math.max(r + l, 1e-3)];
      for (let c = 0; c < 4; c++) g[c] += v[c] / 4;
    }
    for (let c = 0; c < 4; c++) sheet.fill(Math.round(g[c] * 255), (((c >> 1) * h + y) * W + (c & 1) * w + x) * 3, (((c >> 1) * h + y) * W + (c & 1) * w + x) * 3 + 3);
  }
  const out = await avif(picture(sheet, W, H, 3).withExif({ IFD0: { ImageDescription: 'smallOf:' + markOf(...GRAIN_FILES.map(read)) } }), Q.grain).toBuffer();
  return [GRAIN_FILES.reduce((s, f) => s + read(f).length, 0), out, `${dB(sheet, await sharp(out).toColourspace('srgb').raw().toBuffer(), 3, [0]).toFixed(1)} dB`];
}

const args = process.argv.slice(2), all = args[0] === 'all';
const jobs = [{ to: SMALL_GRAIN, from: GRAIN_FILES, make: grain }, ...fs.readdirSync(at('models')).filter(f => f.endsWith('.glb')).map(f => ({ to: smallModel('models/' + f), from: ['models/' + f], make: () => model('models/' + f) }))];
for (const a of args) if (!all && !jobs.some(j => path.basename(j.to) === a)) { console.error(`no such file: ${a}`); process.exit(1); }
const old = j => !fs.existsSync(at(j.to)) || markIn(read(j.to)) !== markOf(...j.from.map(read));
const list = jobs.filter(j => all || (args.length ? args.includes(path.basename(j.to)) : old(j)));
let was = 0, now = 0;
await Promise.all([0, 1, 2, 3].map(async () => {
  for (let j; (j = list.shift());) {
    const [size, out, what] = await j.make();
    fs.mkdirSync(path.dirname(at(j.to)), { recursive: true }); fs.writeFileSync(at(j.to), out);
    was += size; now += out.length; console.log(`${j.to}: ${kb(size)} → ${kb(out.length)}, ${what}`);
  }
}));
for (const f of fs.readdirSync(at('models/small'))) if (!jobs.some(j => j.to === 'models/small/' + f)) { fs.unlinkSync(at('models/small/' + f)); console.log(`models/small/${f}: its model is gone, removed`); }
console.log(was ? `${kb(was)} → ${kb(now)}` : 'every small version is of the file as it is now');
