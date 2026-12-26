import * as THREE from 'three';
import { ANISO } from './renderer.js';
import { canvasArray } from './array-texture.js';
import { picture, uploaded } from './picture.js';
import { SET_BACK } from '../buildings/houses.mjs';
import { hash, hb } from '../core/util.js';

/* ---------- procedural textures ---------- */
let seedR = 12345; const R = () => (seedR = (seedR * 16807) % 2147483647) / 2147483647;
/* The context of a canvas whose pixels the build reads back (getImageData): drawn by the processor. One drawn by the video
   card answers only when that is through with all it was asked for before, and on a phone the shaders of the city stand
   there in a line (src/render/programs.js): the fortress waited so for each of its textures. */
const READ = { willReadFrequently: true };
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function valueNoise(size, period, seed) { // tileable smooth noise in [0,1]
  const g = new Float32Array(period * period); for (let i = 0; i < g.length; i++) g[i] = hash(i * 131 + seed * 7919);
  const out = new Float32Array(size * size), k = period / size;
  // where each column lies in the grid, once for all the rows
  const i0 = new Int32Array(size), i1 = new Int32Array(size), S = new Float64Array(size);
  for (let x = 0; x < size; x++) { const f = x * k, i = Math.floor(f), t = f - i; i0[x] = i % period; i1[x] = (i + 1) % period; S[x] = t * t * (3 - 2 * t); }
  for (let y = 0; y < size; y++) {
    const r0 = i0[y] * period, r1 = i1[y] * period, sy = S[y], o = y * size;
    for (let x = 0; x < size; x++) { const a = g[r0 + i0[x]], c = g[r1 + i0[x]], sx = S[x]; out[o + x] = (a + (g[r0 + i1[x]] - a) * sx) * (1 - sy) + (c + (g[r1 + i1[x]] - c) * sx) * sy; }
  }
  return out;
}
function fbm(size, periods, seed) { const out = new Float32Array(size * size); let w = 0; periods.forEach((p, i) => { const n = valueNoise(size, p, seed + i), a = 1 / (i + 1); w += a; for (let k = 0; k < out.length; k++) out[k] += n[k] * a; }); for (let k = 0; k < out.length; k++) out[k] /= w; return out; }
function toTex(cv, srgb, repeat) {
  const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* Facade atlas: 14 rows × 4 columns (variant); each cell is one bay × one floor. Rows 0–7 are the styles of
   citydata.js; 8–11 are variants of the most common facades that buildBuildings picks per house (src/buildings/
   buildings.js): 8 the board sheds (small timber buildings), 9 log houses, 10 Soviet concrete panels of the industry,
   11 brick garages. Rows 12 and 13 are the plinths: their materials and the openings in them (src/render/plinth-glsl.js).
   Colour atlas is near-neutral; the mask says what the building tint applies to (R), where glass is (G). */
const ATLAS_ROWS = 14, BRICK_GREY = '#d8d8d8';
// The material tiles of the most common facades (tools/gen-facade-textures.py: R albedo, G height, B the share of the
// tint), loaded before the atlas is drawn; each is null if its file is missing, and the row falls back to its drawn material
const loadImg = url => new Promise(res => new THREE.ImageLoader().load(url, res, undefined, () => res(null)));
const MAT_TILES = ['wood', 'boards', 'logs', 'metal', 'concrete', 'block'];
const tilePixels = img => { const c = mkCanvas(256, 256), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 256, 256); return x.getImageData(0, 0, 256, 256).data; };
async function facadePhotos() {
  const imgs = await Promise.all([...MAT_TILES.map(n => `textures/facade_${n}.webp`), 'textures/facade_plinth.webp', 'textures/facade_plinth_n.webp'].map(loadImg));
  const out = { plinth: imgs[MAT_TILES.length], plinthN: imgs[MAT_TILES.length + 1] };
  MAT_TILES.forEach((n, i) => { out[n] = imgs[i] ? tilePixels(imgs[i]) : null; });
  return out;
}
function facadeAtlas(photos) {
  photos = photos || {};
  const S = 256, cv = mkCanvas(S * 4, S * ATLAS_ROWS), mk = mkCanvas(S * 4, S * ATLAS_ROWS), g = cv.getContext('2d'), m = mk.getContext('2d', { willReadFrequently: true });   // the mask is read back twice (grain, normals)
  const WALL = '#ff0000', TRIM = '#000000', GLASS = '#00ff00', HALF = '#5a0000';
  let ox = 0, oy = 0;
  // PBR atlas alongside the colour and the mask: R roughness, G metalness, B height (0.5 = the wall plane), A ambient
  // occlusion baked from the height once everything is drawn (bakeAO). WM/TM are the wall and trim materials of the row
  // being drawn; rect/path take an explicit override where the structure differs from them (mortar, seams, metal sheet).
  const pk = mkCanvas(S * 4, S * ATLAS_ROWS), p = pk.getContext('2d', { willReadFrequently: true });
  p.fillStyle = 'rgb(230,0,128)'; p.fillRect(0, 0, pk.width, pk.height);
  let WM = { r: 0.9, m: 0, h: 0.5 }, TM = { r: 0.6, m: 0, h: 0.66 };
  /* the openings of each cell, in pixels, and how far back the frame or the door stands in them, in metres (IN: that of
     the row, SET_BACK in src/buildings/houses.mjs): the shader gives them their depth (recess, src/render/wall-grain.js). kind 1: the head is half a circle,
     2: a ribbon running on over the bays */
  const openings = []; let IN = 0;
  const open = (x, y, w, h, deep = IN, kind = 0) => { if (deep) (openings[oy / S * 4 + ox / S] ||= []).push([x, y, x + w, y + h, deep, kind]); };
  const GLASSP = { r: 0.06, m: 0, h: 0.5 };
  const ph = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };   // a hash of the position: the PBR jitter must not consume the seeded R of the colours
  const pset = (x, y, w, h, o) => { p.fillStyle = `rgb(${Math.round(o.r * 255)},${Math.round(o.m * 255)},${Math.round(o.h * 255)})`; p.fillRect(ox + x, oy + y, w, h); };
  const pbrOf = msk => msk === GLASS ? GLASSP : msk === TRIM ? TM : WM;
  const rect = (x, y, w, h, col, msk, po) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, w, h); if (msk) { m.fillStyle = msk; m.fillRect(ox + x, oy + y, w, h); } pset(x, y, w, h, po || pbrOf(msk)); };
  const shade = (x, y, w, h, a) => { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(ox + x, oy + y, w, h); };
  const light = (x, y, w, h, a) => { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(ox + x, oy + y, w, h); };
  const path = (fn, col, msk, po) => { g.beginPath(); fn(g, ox, oy); g.fillStyle = col; g.fill(); if (msk) { m.beginPath(); fn(m, ox, oy); m.fillStyle = msk; m.fill(); } const o = po || pbrOf(msk); p.beginPath(); fn(p, ox, oy); p.fillStyle = `rgb(${Math.round(o.r * 255)},${Math.round(o.m * 255)},${Math.round(o.h * 255)})`; p.fill(); };
  const scale = (hex, f) => { const c = hb(hex); return `rgb(${Math.min(255, c[0] * f) | 0},${Math.min(255, c[1] * f) | 0},${Math.min(255, c[2] * f) | 0})`; };
  function glass(x, y, w, h) {
    const gr = g.createLinearGradient(0, oy + y, 0, oy + y + h); gr.addColorStop(0, '#33414c'); gr.addColorStop(0.45, '#5b6d7b'); gr.addColorStop(0.5, '#3d4c58'); gr.addColorStop(1, '#2a343c');
    g.fillStyle = gr; g.fillRect(ox + x, oy + y, w, h); m.fillStyle = GLASS; m.fillRect(ox + x, oy + y, w, h); pset(x, y, w, h, GLASSP);
    shade(x, y, w, Math.min(8, h * 0.1), 0.35); shade(x, y, 5, h, 0.25);
  }
  // window: frame colour, frame width, layout ('soviet' | 'cross' | 'two' | 'one' | 'grid'), sill colour
  function win(x, y, w, h, o) {
    shade(x - 3, y - 2, w + 6, h + 4, 0.12); open(x, y, w, h);
    rect(x, y, w, h, o.frame, TRIM);
    const f = o.ft || 6; glass(x + f, y + f, w - 2 * f, h - 2 * f);
    const bar = (bx, by, bw, bh) => rect(bx, by, bw, bh, o.frame, TRIM);
    const iw = w - 2 * f, ih = h - 2 * f, bw = Math.max(3, f - 1);
    if (o.lay === 'soviet') { bar(x + f + iw * 0.42, y + f, bw, ih); bar(x + f, y + f + ih * 0.28, iw, bw); bar(x + f + iw * 0.71, y + f + ih * 0.28, bw, ih * 0.72); }
    else if (o.lay === 'cross') { bar(x + w / 2 - bw / 2, y + f, bw, ih); bar(x + f, y + f + ih * 0.32, iw, bw); }
    else if (o.lay === 'two') bar(x + w / 2 - bw / 2, y + f, bw, ih);
    else if (o.lay === 'grid') { for (let k = 1; k < 3; k++) bar(x + f + iw * k / 3, y + f, bw, ih); bar(x + f, y + f + ih * 0.3, iw, bw); }
    if (o.sill) { rect(x - 7, y + h, w + 14, 6, o.sill, TRIM, { r: 0.72, m: 0, h: 0.72 }); shade(x - 7, y + h + 6, w + 14, 5, 0.28); }
  }
  // masonry: the shader lays its bricks (src/render/wall-grain.js) and takes from here only how light or dark the point is against BRICK_GREY
  const masonry = () => rect(0, 0, S, S, BRICK_GREY, WALL);
  const cell = (c, r, fn) => { ox = c * S; oy = r * S; g.save(); m.save(); p.save(); g.beginPath(); g.rect(ox, oy, S, S); g.clip(); m.beginPath(); m.rect(ox, oy, S, S); m.clip(); p.beginPath(); p.rect(ox, oy, S, S); p.clip(); fn(); g.restore(); m.restore(); p.restore(); };
  const floorBand = (col) => { rect(0, S - 12, S, 12, col, TRIM); shade(0, S - 12, S, 2, 0.25); shade(0, S - 1, S, 1, 0.2); };
  function shop(frame) {
    open(16, 60, S - 32, S - 60, SET_BACK.shop);
    rect(16, 18, S - 32, 34, '#2d3a33', TRIM, { r: 0.5, m: 0.1, h: 0.62 }); light(28, 30, 90, 8, 0.5); light(130, 30, 60, 8, 0.35);
    rect(16, 60, S - 32, S - 60, frame, TRIM, { r: 0.45, m: 0.4, h: 0.64 }); glass(24, 68, S - 48, S - 76); rect(S / 2 - 2, 68, 4, S - 76, frame, TRIM, { r: 0.45, m: 0.4, h: 0.66 });
    rect(16, S - 10, S - 32, 10, '#55524c', TRIM, { r: 0.8, m: 0, h: 0.6 });
  }
  const plaster = () => rect(0, 0, S, S, '#ece8e0', WALL);
  /* a material tile laid into the cell (or a part of it), shifted dx pixels so neighbouring variants do not repeat:
     its albedo where the tint applies, the bare colour of the material where it does not (B < 255: peeled paint, rust,
     cement); the share of the tint goes to the mask, the height to the PBR atlas. pp: r the roughness of the tinted
     surface, rb of the bare one, m the metalness of the tinted surface. paint, if given, is a fixed colour in place of
     the tint (a gate): the mask then takes none of the building's colour. */
  const BARE = { wood: [0.55, 0.52, 0.47], boards: [0.42, 0.35, 0.28], logs: [0.42, 0.36, 0.28], metal: [0.50, 0.34, 0.25], concrete: [0.30, 0.29, 0.28], block: [0.66, 0.65, 0.62] };
  function material(name, pp, dx = 0, x0 = 0, y0 = 0, w = S, h = S, paint = null) {
    const t = photos[name], bare = BARE[name], ci = g.createImageData(w, h), mi = m.createImageData(w, h), pi = p.createImageData(w, h);
    const cd = ci.data, md = mi.data, pd = pi.data, pc = paint && hb(paint).map(v => v / 255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (((y0 + y) & 255) * 256 + ((x0 + x + dx) & 255)) * 4, o = (y * w + x) * 4;
      const a = t[k] / 255, tw = t[k + 2] / 255;
      for (let c = 0; c < 3; c++) cd[o + c] = 255 * a * (pc ? pc[c] * tw + bare[c] * (1 - tw) : tw + bare[c] * (1 - tw));
      cd[o + 3] = 255;
      md[o] = pc ? 0 : 255 * tw; md[o + 1] = md[o + 2] = 0; md[o + 3] = 255;
      pd[o] = 255 * (pp.r * tw + pp.rb * (1 - tw)); pd[o + 1] = 255 * pp.m * tw; pd[o + 2] = t[k + 1]; pd[o + 3] = 255;
    }
    g.putImageData(ci, ox + x0, oy + y0); m.putImageData(mi, ox + x0, oy + y0); p.putImageData(pi, ox + x0, oy + y0);
  }
  const tiled = new Set();   // the rows drawn from material tiles: they carry their own grain (no plaster grain over them)

  // row 0 — plaster, 19th-century eclectic
  WM = { r: 0.92, m: 0, h: 0.5 }; TM = { r: 0.62, m: 0, h: 0.68 }; IN = SET_BACK[0];
  for (let c = 0; c < 4; c++) cell(c, 0, () => {
    plaster(); light(0, 0, 10, S, 0.12); light(S - 10, 0, 10, S, 0.12);
    if (c === 3) { shop('#3a3a36'); return; }
    floorBand('#f1eee8');
    const x = 80, y = 46, w = 96, h = 152;
    rect(x - 12, y - 10, w + 24, h + 14, '#f3f0ea', TRIM); shade(x - 12, y + h + 4, w + 24, 3, 0.2);
    if (c === 1) path((q, X, Y) => { q.moveTo(X + x - 12, Y + y + 30); q.arc(X + x + w / 2, Y + y + 30, w / 2 + 12, Math.PI, 0); q.lineTo(X + x + w + 12, Y + y + 40); q.lineTo(X + x - 12, Y + y + 40); }, '#f3f0ea', TRIM);
    if (c === 2) { path((q, X, Y) => { q.moveTo(X + x - 20, Y + y - 12); q.lineTo(X + x + w / 2, Y + y - 40); q.lineTo(X + x + w + 20, Y + y - 12); }, '#f3f0ea', TRIM); shade(x - 20, y - 12, w + 40, 4, 0.3); }
    else { rect(x - 20, y - 24, w + 40, 12, '#f5f2ec', TRIM); shade(x - 20, y - 12, w + 40, 4, 0.3); }
    if (c === 1) { open(x, y - 18, w, h + 18, IN, 1); path((q, X, Y) => { q.moveTo(X + x, Y + y + 30); q.arc(X + x + w / 2, Y + y + 30, w / 2, Math.PI, 0); q.lineTo(X + x + w, Y + y + h); q.lineTo(X + x, Y + y + h); }, '#efece5', TRIM); glass(x + 6, y + 30, w - 12, h - 36); rect(x + w / 2 - 2, y + 10, 4, h - 10, '#efece5', TRIM); rect(x + 6, y + 70, w - 12, 4, '#efece5', TRIM); rect(x - 8, y + h, w + 16, 6, '#f3f0ea', TRIM); shade(x - 8, y + h + 6, w + 16, 4, 0.25); }
    else win(x, y, w, h, { frame: '#efece5', ft: 6, lay: 'cross', sill: '#f3f0ea' });
  });
  // row 1 — red brick (Daugavpils fortress and old town)
  WM = { r: 0.9, m: 0, h: 0.5 }; TM = { r: 0.6, m: 0, h: 0.62 }; IN = SET_BACK[1];
  for (let c = 0; c < 4; c++) cell(c, 1, () => {
    const proud = { r: 0.9, m: 0, h: 0.72 };   // what stands out of the wall by a brick
    masonry(); if (c === 3) { shop('#2f2c28'); return; }
    rect(0, S - 12, S, 12, '#dcdcdc', WALL, proud); shade(0, 0, S, 5, 0.3);   // two courses between the storeys and the shade under them
    if (c === 1) { for (let x = 0; x < S; x += 16) { rect(x + 2, 5, 10, 10, '#dcdcdc', WALL, proud); shade(x + 2, 15, 10, 3, 0.4); } rect(0, 0, 14, S, '#dcdcdc', WALL, proud); rect(S - 14, 0, 14, S, '#dcdcdc', WALL, proud); shade(14, 0, 4, S, 0.22); }
    const x = c === 2 ? 70 : 82, w = c === 2 ? 116 : 92, y = 52, h = 150;
    if (c === 2) { win(x, y + 26, w / 2 - 4, h - 26, { frame: '#e9e6df', ft: 6, lay: 'one' }); win(x + w / 2 + 4, y + 26, w / 2 - 4, h - 26, { frame: '#e9e6df', ft: 6, lay: 'one' }); rect(x - 6, y + h, w + 12, 6, '#a39890', HALF); }
    else win(x, y + 26, w, h - 26, { frame: '#e9e6df', ft: 6, lay: 'cross', sill: '#a39890' });
  });
  // row 2 — silicate (white) brick, Soviet 1960–80s
  WM = { r: 0.86, m: 0, h: 0.5 }; TM = { r: 0.6, m: 0, h: 0.62 }; IN = SET_BACK[2];
  for (let c = 0; c < 4; c++) cell(c, 2, () => {
    masonry();
    if (c === 3) { rect(92, 70, 72, S - 70, '#5c4a3c', TRIM); open(92, 70, 72, S - 70); light(98, 76, 60, 2, 0.2); rect(84, 52, 88, 14, '#9a978f', TRIM); shade(84, 66, 88, 4, 0.4); glass(104, 24, 48, 22); return; }
    if (c === 1) { win(78, 66, 100, 134, { frame: '#ece9e2', ft: 7, lay: 'cross', sill: '#b9b6ae' }); return; }   // a narrow one, of a kitchen
    win(56, 66, 144, 134, c === 2 ? { frame: '#f7f7f5', ft: 5, lay: 'two', sill: '#e3e3e0' } : { frame: '#e9e6dd', ft: 7, lay: 'soviet', sill: '#b9b6ae' });
  });
  // row 3 — concrete panel blocks
  WM = { r: 0.9, m: 0, h: 0.55 }; TM = { r: 0.55, m: 0, h: 0.64 }; IN = SET_BACK[3];
  for (let c = 0; c < 4; c++) cell(c, 3, () => {
    rect(0, 0, S, S, '#dedad2', WALL);
    if (c === 1) { for (let y = 0; y < S; y += 9) for (let x = (y / 9 % 2) * 4; x < S; x += 9) rect(x + 1, y + 1, 7, 7, scale('#e6e2da', 0.94 + R() * 0.1), WALL, { r: 0.88, m: 0, h: 0.55 + 0.1 * (ph(x, y) - 0.5) }); }
    rect(0, 0, 3, S, '#8b8880', TRIM, { r: 0.92, m: 0, h: 0.24 }); rect(0, 0, S, 3, '#8b8880', TRIM, { r: 0.92, m: 0, h: 0.24 }); light(3, 3, S, 2, 0.25);
    if (c === 3) { rect(96, 64, 64, S - 64, '#4a4038', TRIM); open(96, 64, 64, S - 64); rect(84, 48, 88, 12, '#a7a49c', TRIM); shade(84, 60, 88, 5, 0.4); return; }
    win(64, 76, 128, 120, c === 2 ? { frame: '#f7f7f5', ft: 5, lay: 'two', sill: '#e3e3e0' } : { frame: '#dcd8cc', ft: 7, lay: 'soviet', sill: '#a9a69e' });
  });
  // row 4 — renovated / modern plaster
  WM = { r: 0.78, m: 0, h: 0.5 }; TM = { r: 0.5, m: 0, h: 0.62 }; IN = SET_BACK[4];
  for (let c = 0; c < 4; c++) cell(c, 4, () => {
    rect(0, 0, S, S, '#efede8', WALL);
    if (c === 3) { shop('#3b3e42'); return; }
    if (c === 2) { rect(0, 0, S, S, '#4a4f55', TRIM, { r: 0.4, m: 0.6, h: 0.55 }); glass(6, 6, S - 12, S - 12); for (let x = 0; x <= S; x += 64) rect(x - 3, 0, 6, S, '#4a4f55', TRIM, { r: 0.35, m: 0.7, h: 0.6 }); rect(0, S - 26, S, 6, '#4a4f55', TRIM, { r: 0.35, m: 0.7, h: 0.6 }); return; }
    if (c === 1) { rect(0, S - 40, S, 40, '#d9d5cc', HALF); win(50, 50, 156, 154, { frame: '#3f4348', ft: 6, lay: 'grid', sill: '#5a5e63' }); return; }
    win(66, 60, 124, 140, { frame: '#f8f8f6', ft: 6, lay: 'two', sill: '#d8d8d4' });
  });
  // the drawn materials, where a tile is missing
  const planks = (base) => {   // horizontal boards
    for (let y = 0; y < S; y += 16) { rect(0, y, S, 16, scale(base, 0.92 + R() * 0.12), WALL, { r: 0.66 + 0.08 * ph(0, y), m: 0, h: 0.56 + 0.08 * (ph(1, y) - 0.5) }); light(0, y, S, 2, 0.18); shade(0, y + 14, S, 2, 0.4); pset(0, y + 14, S, 2, { r: 0.8, m: 0, h: 0.3 }); }
    for (let k = 0; k < 40; k++) { const gx = R() * S, gy = Math.floor(R() * 16) * 16 + 4, gw = 30 + R() * 60; shade(gx, gy, gw, 1, 0.08); pset(gx, gy, gw, 1, { r: 0.72, m: 0, h: 0.47 }); }
  };
  const vplanks = () => { for (let x = 0; x < S; x += 16) { rect(x, 0, 16, S, scale('#d8d2c6', 0.85 + R() * 0.2), WALL, { r: 0.85, m: 0, h: 0.52 }); shade(x + 14, 0, 2, S, 0.55); pset(x + 14, 0, 2, S, { r: 0.9, m: 0, h: 0.28 }); } };
  // the windows, the shutters and the door of a timber house (rows 5 and 9)
  const timberCell = c => {
    if (c === 2) return;
    if (c === 3) { open(98, 50, 60, S - 50); rect(90, 40, 76, S - 40, '#efe9de', TRIM); rect(98, 50, 60, S - 50, '#8c6a4c', HALF, { r: 0.65, m: 0, h: 0.58 }); for (let x = 104; x < 156; x += 12) { shade(x, 50, 2, S - 50, 0.3); pset(x, 50, 2, S - 50, { r: 0.75, m: 0, h: 0.36 }); } return; }
    const x = 92, y = 70, w = 72, h = 118;
    if (c === 1) { for (const sx of [x - 44, x + w + 8]) { rect(sx, y, 36, h, '#c9c2b6', HALF, { r: 0.7, m: 0, h: 0.6 }); for (let yy = y + 6; yy < y + h; yy += 12) { shade(sx + 3, yy, 30, 2, 0.35); pset(sx + 3, yy, 30, 2, { r: 0.78, m: 0, h: 0.4 }); } } }
    rect(x - 12, y - 10, w + 24, h + 22, '#f1ede5', TRIM);
    path((q, X, Y) => { q.moveTo(X + x - 18, Y + y - 10); q.lineTo(X + x + w / 2, Y + y - 46); q.lineTo(X + x + w + 18, Y + y - 10); }, '#f1ede5', TRIM);
    for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(ox + x - 4 + k * (w + 8) / 4, oy + y - 6, 4, 0, Math.PI); g.fill(); }
    shade(x - 18, y - 10, w + 36, 3, 0.3);
    path((q, X, Y) => { q.moveTo(X + x - 10, Y + y + h + 12); q.lineTo(X + x + w + 10, Y + y + h + 12); q.lineTo(X + x + w / 2, Y + y + h + 34); }, '#f1ede5', TRIM);
    win(x, y, w, h, { frame: '#f6f3ed', ft: 6, lay: 'cross' });
  };
  // row 5 — wooden houses: painted lap siding (tile 'wood'), carved window trims
  WM = { r: 0.68, m: 0, h: 0.56 }; TM = { r: 0.55, m: 0, h: 0.72 }; IN = SET_BACK[5];
  for (let c = 0; c < 4; c++) cell(c, 5, () => { if (photos.wood) material('wood', { r: 0.72, rb: 0.9, m: 0 }, c * 64); else planks('#e8e2d8'); timberCell(c); });
  if (photos.wood) tiled.add(5);
  // row 9 — log houses (tile 'logs'): the same windows on round logs with caulking between them
  WM = { r: 0.8, m: 0, h: 0.5 }; IN = SET_BACK[9];
  for (let c = 0; c < 4; c++) cell(c, 9, () => { if (photos.logs) material('logs', { r: 0.8, rb: 0.92, m: 0 }, c * 85); else planks('#d9cfc0'); timberCell(c); });
  if (photos.logs) tiled.add(9);
  // row 6 — industrial halls of trapezoidal steel sheet (tile 'metal'): ribbon windows, plain sheet, blocks, a sectional door
  WM = { r: 0.6, m: 0.35, h: 0.5 }; TM = { r: 0.45, m: 0.5, h: 0.62 }; IN = SET_BACK[6];
  for (let c = 0; c < 4; c++) cell(c, 6, () => {
    if (c === 2) { masonry(); open(38, 24, 180, 40); glass(40, 24, 176, 40); for (let x = 40; x <= 216; x += 44) rect(x - 2, 24, 4, 40, '#55595d', TRIM, { r: 0.4, m: 0.6, h: 0.62 }); return; }   // silicate brick
    if (photos.metal) material('metal', { r: 0.6, rb: 0.92, m: 0.35 }, c * 64);
    else { for (let x = 0; x < S; x++) { const v = 0.86 + 0.14 * Math.sin(x / 16 * Math.PI * 2); g.fillStyle = scale('#e9e9e6', v); g.fillRect(ox + x, oy, 1, S); pset(x, 0, 1, S, { r: 0.42 + 0.12 * (1 - v), m: 0.85, h: 0.5 + 0.16 * Math.sin(x / 16 * Math.PI * 2) }); } m.fillStyle = WALL; m.fillRect(ox, oy, S, S); }
    if (c === 0) { open(0, 28, S, 46, IN, 2); rect(0, 28, S, 46, '#4d5256', TRIM, { r: 0.4, m: 0.6, h: 0.62 }); glass(0, 32, S, 38); for (let x = 0; x < S; x += 32) rect(x, 28, 3, 46, '#4d5256', TRIM, { r: 0.4, m: 0.6, h: 0.64 }); }
    if (c === 3) { open(28, 40, 200, S - 40); rect(28, 40, 200, S - 40, '#9a9c9e', HALF, { r: 0.5, m: 0.75, h: 0.55 }); for (let y = 44; y < S; y += 8) { shade(28, y, 200, 2, 0.25); pset(28, y, 200, 2, { r: 0.55, m: 0.7, h: 0.32 }); } }
  });
  if (photos.metal) tiled.add(6);
  // row 10 — Soviet industry of concrete wall panels (tile 'concrete', four panels a storey): a ribbon of steel-framed
  // glazing, plain panels, a tall window of small panes, a steel gate
  WM = { r: 0.9, m: 0, h: 0.5 }; TM = { r: 0.45, m: 0.5, h: 0.62 }; IN = SET_BACK[10];
  for (let c = 0; c < 4; c++) cell(c, 10, () => {
    if (photos.concrete) material('concrete', { r: 0.9, rb: 0.8, m: 0 });
    else { rect(0, 0, S, S, '#d8d5ce', WALL); for (let y = 0; y < S; y += 64) rect(0, y, S, 2, '#77746e', TRIM, { r: 0.8, m: 0, h: 0.3 }); rect(0, 0, 2, S, '#77746e', TRIM, { r: 0.8, m: 0, h: 0.3 }); }
    const steel = { r: 0.45, m: 0.55, h: 0.6 };
    if (c === 0) { open(0, 70, S, 52, IN, 2); rect(0, 70, S, 52, '#4a5258', TRIM, steel); glass(0, 74, S, 44); for (let x = 0; x < S; x += 32) rect(x, 70, 3, 52, '#4a5258', TRIM, steel); rect(0, 94, S, 3, '#4a5258', TRIM, steel); shade(0, 122, S, 4, 0.3); }
    if (c === 2) { open(24, 70, 208, 120); rect(24, 70, 208, 120, '#465058', TRIM, steel); glass(28, 74, 200, 112); for (let x = 28; x <= 228; x += 25) rect(x - 1, 74, 3, 112, '#465058', TRIM, steel); for (let y = 74; y <= 186; y += 28) rect(28, y - 1, 200, 3, '#465058', TRIM, steel); shade(24, 190, 208, 4, 0.3); }
    if (c === 3) {
      open(48, 54, 160, S - 54); rect(40, 46, 176, S - 46, '#8d8a84', TRIM, { r: 0.85, m: 0, h: 0.62 }); shade(40, 46, 176, 3, 0.3);
      if (photos.metal) material('metal', { r: 0.6, rb: 0.92, m: 0.3 }, 16, 48, 54, 160, S - 54, '#5f7366'); else rect(48, 54, 160, S - 54, '#5f7366', TRIM, steel);
      rect(127, 54, 3, S - 54, '#3a3f3c', TRIM, steel); rect(140, 140, 60, 116, '#3d4440', TRIM, steel); rect(143, 143, 54, 113, '#5b6e62', TRIM, steel);
    }
  });
  if (photos.concrete) tiled.add(10);
  // row 7 — small sheds of cinder blocks under worn whitewash (tile 'block'): plain walls, a small window, a board door
  WM = { r: 0.92, m: 0, h: 0.5 }; TM = { r: 0.6, m: 0, h: 0.64 }; IN = SET_BACK[7];
  for (let c = 0; c < 4; c++) cell(c, 7, () => {
    if (photos.block) material('block', { r: 0.9, rb: 0.95, m: 0 }, c === 2 ? 128 : 0);
    else { rect(0, 0, S, S, '#e4e0d8', WALL); for (let y = 0; y < S; y += 24) { shade(0, y, S, 1, 0.08); pset(0, y, S, 1, { r: 0.9, m: 0, h: 0.38 }); } }
    if (c === 1) { win(98, 62, 60, 54, { frame: '#d9d4ca', ft: 6, lay: 'two', sill: '#9a978f' }); }
    if (c === 3) {
      rect(92, 48, 74, 12, '#9c9991', TRIM, { r: 0.9, m: 0, h: 0.62 }); shade(92, 60, 74, 3, 0.35);   // the concrete lintel
      open(98, 60, 62, S - 60); rect(98, 60, 62, S - 60, '#3c3631', TRIM, { r: 0.9, m: 0, h: 0.3 });
      if (photos.boards) material('boards', { r: 0.8, rb: 0.92, m: 0 }, 40, 101, 62, 56, S - 62, '#6d5a47'); else rect(101, 62, 56, S - 62, '#6d5a47', TRIM);
      rect(147, 150, 6, 10, '#2e2b28', TRIM, { r: 0.5, m: 0.6, h: 0.62 });
    }
  });
  if (photos.block) tiled.add(7);
  // row 8 — board sheds, the small timber buildings (tile 'boards'): plain walls, a small window, a door braced outside
  WM = { r: 0.86, m: 0, h: 0.5 }; TM = { r: 0.7, m: 0, h: 0.62 }; IN = SET_BACK[8];
  for (let c = 0; c < 4; c++) cell(c, 8, () => {
    if (photos.boards) material('boards', { r: 0.86, rb: 0.95, m: 0 }, [0, 96, 160, 40][c]); else vplanks();
    if (c === 1) { rect(94, 52, 68, 76, '#cbc3b5', HALF, { r: 0.8, m: 0, h: 0.6 }); win(102, 60, 52, 60, { frame: '#d8d2c6', ft: 5, lay: 'cross' }); shade(94, 128, 68, 4, 0.3); }
    if (c === 3) {
      rect(90, 34, 76, S - 34, '#2b2723', TRIM, { r: 0.9, m: 0, h: 0.3 });   // the gap round the door
      if (photos.boards) material('boards', { r: 0.86, rb: 0.95, m: 0 }, 200, 93, 37, 70, S - 37); else rect(93, 37, 70, S - 37, '#d0c8ba', WALL);
      const ledge = { r: 0.85, m: 0, h: 0.62 };   // the ledges and the brace on the outside, in the colour of the wall
      for (const ly of [58, 222]) { rect(93, ly, 70, 12, '#cfc7b8', WALL, ledge); shade(93, ly + 12, 70, 3, 0.35); }
      path((q, X, Y) => { q.moveTo(X + 96, Y + 222); q.lineTo(X + 106, Y + 222); q.lineTo(X + 160, Y + 70); q.lineTo(X + 150, Y + 70); }, '#c9c1b2', WALL, ledge);
      for (const hy of [62, 226]) rect(93, hy, 34, 4, '#2c2a28', TRIM, { r: 0.6, m: 0.5, h: 0.66 });   // strap hinges
      rect(154, 140, 5, 14, '#2c2a28', TRIM, { r: 0.6, m: 0.5, h: 0.66 });
    }
  });
  if (photos.boards) tiled.add(8);
  // row 11 — garages of silicate brick: plain walls, and in the front a steel gate in every bay, each painted its own colour
  WM = { r: 0.86, m: 0, h: 0.5 }; TM = { r: 0.55, m: 0.4, h: 0.56 }; IN = SET_BACK[11];
  const GATE = [null, '#56704f', '#6b4b34', '#56687a'];
  for (let c = 0; c < 4; c++) cell(c, 11, () => {
    masonry(); if (c === 0) return;
    open(34, 38, 188, S - 38);
    rect(26, 22, 204, 16, '#a19e97', TRIM, { r: 0.9, m: 0, h: 0.62 }); shade(26, 38, 204, 3, 0.35);   // the concrete lintel
    rect(34, 38, 188, S - 38, '#3f3e3b', TRIM, { r: 0.6, m: 0.5, h: 0.56 });   // the frame of angle steel
    if (photos.metal) material('metal', { r: 0.58, rb: 0.92, m: 0.3 }, c * 48, 38, 42, 180, S - 42, GATE[c]); else rect(38, 42, 180, S - 42, GATE[c], TRIM, { r: 0.6, m: 0.3, h: 0.55 });
    rect(127, 42, 3, S - 42, '#2f2e2c', TRIM, { r: 0.6, m: 0.5, h: 0.4 });   // the leaves meet
    for (const hy of [64, 150, 232]) { rect(36, hy, 8, 12, '#2f2e2c', TRIM, { r: 0.6, m: 0.5, h: 0.62 }); rect(212, hy, 8, 12, '#2f2e2c', TRIM, { r: 0.6, m: 0.5, h: 0.62 }); }
    rect(134, 140, 10, 6, '#262523', TRIM, { r: 0.5, m: 0.6, h: 0.64 });
  });
  // rows 12, 13 — the plinths (tools/gen-plinth-textures.py): cement render, plinth panels, field stones (two cells);
  // granite slabs, red brick, the openings: a cellar window over its iron cover, then a louvre and a perforated
  // plate over a barred hole. The colour of the plinth tints them all but the openings
  const PLN = [[0, 12, 256], [1, 12, 256], [2, 12, 512], [0, 13, 256]];
  WM = { r: 0.93, m: 0, h: 0.5 }; TM = { r: 0.6, m: 0.3, h: 0.62 }; IN = 0;
  { let u = 0; for (const [c, r, w] of PLN) { cell(c, r, () => rect(0, 0, S, S, '#c8c4bc', WALL, r === 13 ? { r: 0.55, m: 0, h: 0.5 } : null)); if (w > S) cell(c + 1, r, () => rect(0, 0, S, S, '#b0a89e', WALL)); if (photos.plinth) g.drawImage(photos.plinth, u, 0, w, S, c * S, r * S, w, S); u += w; } }
  tiled.add(12);
  WM = { r: 0.9, m: 0, h: 0.5 }; cell(1, 13, masonry);
  cell(2, 13, () => {
    const H2 = S / 2; win(0, 0, S, H2, { frame: '#8d8878', ft: 9, lay: 'two' });   // the window: old paint on wood, a dirty pane mended with board
    for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(150,142,122,${0.05 + 0.06 * ph(k, 3)})`; g.fillRect(ox + 9 + ph(k, 1) * 225, oy + 70 + ph(k, 2) * 44, 14, 9); }
    for (let x = 20; x < S; x += 24) rect(x, 0, 4, H2, '#3b3632', TRIM, { r: 0.6, m: 0.5, h: 0.72 });   // the bars before it
    rect(0, H2, S, H2, '#6d6a63', TRIM, { r: 0.6, m: 0.45, h: 0.55 });   // the cover: sheet iron under grey paint, rusting from its edges
    for (let k = 0; k < 60; k++) { const e = ph(k, 9) < 0.5; g.fillStyle = `rgba(${96 + 40 * ph(k, 4) | 0},${52 + 20 * ph(k, 5) | 0},30,0.28)`; g.fillRect(ox + ph(k, 6) * 240, oy + H2 + (e ? ph(k, 7) * 14 : 108 + ph(k, 7) * 16), 6 + ph(k, 8) * 22, 4 + ph(k, 11) * 9); }
    for (const y of [H2 + 10, S - 18]) { shade(0, y + 5, S, 2, 0.35); light(0, y - 1, S, 1, 0.2); pset(0, y, S, 5, { r: 0.6, m: 0.45, h: 0.68 }); }
    rect(S / 2 - 1, H2, 3, H2, '#33312d', TRIM, { r: 0.8, m: 0.2, h: 0.3 }); rect(S / 2 + 8, H2 + 56, 14, 16, '#4a4843', TRIM, { r: 0.45, m: 0.6, h: 0.75 });
  });
  cell(3, 13, () => {
    const H2 = S / 2, IRON = { r: 0.55, m: 0.5, h: 0.6 };
    rect(0, 0, H2, H2, '#7d7f7e', TRIM, IRON);
    for (let y = 10; y < 118; y += 18) { rect(10, y, 108, 9, '#1d1c1b', TRIM, { r: 0.9, m: 0, h: 0.25 }); rect(10, y + 9, 108, 9, '#94979a', TRIM, { r: 0.5, m: 0.5, h: 0.72 }); light(10, y + 9, 108, 2, 0.25); }
    rect(H2, 0, H2, H2, '#8b8579', TRIM, { r: 0.7, m: 0.3, h: 0.58 });
    for (let y = 12; y < 112; y += 17) for (let x = 12; x < 112; x += 17) rect(H2 + x, y, 9, 9, '#171614', TRIM, { r: 0.9, m: 0, h: 0.2 });
    rect(0, H2, S, H2, '#121110', TRIM, { r: 0.95, m: 0, h: 0.2 });
    for (let x = 14; x < S; x += 28) { rect(x, H2, 6, H2, '#4d443c', TRIM, IRON); light(x, H2, 2, H2, 0.18); }
    for (const y of [H2 + 30, H2 + 88]) { rect(0, y, S, 7, '#53493f', TRIM, IRON); light(0, y, S, 2, 0.18); }
  });
  // plaster grain and soiling where the tint applies; the same grain goes into the height and the roughness, so the
  // relief and the sheen carry the grain of the plaster instead of a flat plane
  const id = g.getImageData(0, 0, cv.width, cv.height), md = m.getImageData(0, 0, cv.width, cv.height).data, d = id.data;
  const pid = p.getImageData(0, 0, pk.width, pk.height), pd2 = pid.data;
  const nz = fbm(256, [8, 32, 64], 4);
  for (let y = 0; y < cv.height; y++) if (!tiled.has(Math.floor(y / S))) for (let x = 0; x < cv.width; x++) {
    const k = (y * cv.width + x) * 4, w = md[k] / 255; if (w < 0.05) continue;
    const n = (nz[(y & 255) * 256 + (x & 255)] - 0.5) * 0.18 + (Math.random() - 0.5) * 0.07, f = 1 + n * w;
    d[k] = Math.min(255, d[k] * f); d[k + 1] = Math.min(255, d[k + 1] * f); d[k + 2] = Math.min(255, d[k + 2] * f);
    pd2[k + 2] = Math.max(0, Math.min(255, pd2[k + 2] + n * w * 46));
    pd2[k] = Math.max(0, Math.min(255, pd2[k] + (Math.random() - 0.5) * 14 * w));
  }
  g.putImageData(id, 0, 0); p.putImageData(pid, 0, 0);
  bakeAO(p, pk.width, pk.height, S, S);
  const nk = bakeNormals(p, m, pk.width, pk.height, S, S, (c, r) => ['plaster', 'plaster', 'plaster', 'concrete', 'plaster', 'wood', 'metal', 'plaster', 'wood', 'wood', 'concrete', 'plaster', 'concrete', 'metal'][r], 12);
  if (photos.plinthN) { const n = nk.getContext('2d'); let u = 0; for (const [c, r, w] of PLN) { n.drawImage(photos.plinthN, u, 0, w, S, c * S, r * S, w, S); u += w; } }
  const panes = glassPanes(m, mk.width, mk.height, S, S);
  /* the openings for the shader, two to a cell — of its left half and of its right one: [left + the depth in cm, bottom +
     the kind, right, top] in cells, up from the bottom of the cell */
  const wins = new Float32Array(ATLAS_ROWS * 4 * 2 * 4);
  openings.forEach((l, k) => { for (const h of [0, 1]) { const o = l.length > 1 ? l.find(q => (q[0] + q[2] > S) === (h === 1)) : l[0]; if (o) wins.set([Math.min(o[0] / S, 0.999) + Math.round(o[4] * 100), 1 - o[3] / S + o[5], o[2] / S, 1 - o[1] / S], (k * 2 + h) * 4); } });
  return { atlas: canvasArray([cv, mk, pk, nk]), panes, wins };
}
/* Ambient occlusion from the height channel of a PBR atlas: a pixel lower than the average of its neighbourhood sits in
   a joint, a groove or a recess and takes less indirect light. Samples stay inside the cell (the neighbours across a
   cell border are another material, not a crevice). Writes the A channel; the RGB is left as drawn. */
function bakeAO(ctx, W, H, CW, CH) {
  const id = ctx.getImageData(0, 0, W, H), d = id.data, w = 4 * W;
  for (let cy = 0; cy < H; cy += CH) for (let cx = 0; cx < W; cx += CW) {   // cell by cell: none looks over its edge
    const ex = Math.min(W, cx + CW) - 1, ey = Math.min(H, cy + CH) - 1;
    for (let y = cy; y <= ey; y++) {
      const r = y * w + 2, a = Math.max(cy, y - 3) * w + 2, b = Math.min(ey, y + 3) * w + 2, a2 = Math.max(cy, y - 6) * w + 2, b2 = Math.min(ey, y + 6) * w + 2;   // the height: the third number of a pixel
      for (let x = cx; x <= ex; x++) {
        const o = 4 * x, sum = d[r + 4 * Math.max(cx, x - 3)] + d[r + 4 * Math.min(ex, x + 3)] + d[a + o] + d[b + o] + d[r + 4 * Math.max(cx, x - 6)] + d[r + 4 * Math.min(ex, x + 6)] + d[a2 + o] + d[b2 + o];
        d[r + o + 1] = Math.round((1 - Math.min(0.42, Math.max(0, (sum / 8 - d[r + o]) / 255) * 1.9)) * 255);
      }
    }
  }
  ctx.putImageData(id, 0, 0);
}
/* Tangent-space normal map baked from the height channel of a PBR atlas: a Sobel gradient of the height (mortar joints,
   panel seams, plank grooves, frames) plus the micro-grain of the material that the 8-bit height cannot carry — brick
   pores, plaster sand, wood fibres, the brush of the metal sheet. The grain is added in float before the gradient, so it
   survives the quantisation; the mask keeps it off the glass and softens it on painted trim. kindAt(col, row) picks the
   grain of the cell; strength is the slope per unit of height gradient (the old runtime relief was ≈13.5 for the bays,
   ≈10.5 for the series). RGB = n·0.5+0.5 in the wall-uv frame: x along +u, y along +v (up the canvas). */
/* The panes of an atlas: per cell of CW × CH pixels the rectangles of glass between the bars, [x0, y0, x1, y1] from the top
   left of the cell (the glass is what green the mask has). Each breaks on its own (src/game/glass.js). */
function glassPanes(ctx, W, H, CW, CH) {
  const out = [], seen = new Uint8Array(CW * CH), stack = [];
  for (let cy = 0; cy < H; cy += CH) for (let cx = 0; cx < W; cx += CW) {
    const d = ctx.getImageData(cx, cy, CW, CH).data, list = []; seen.fill(0);
    for (let k = 0; k < CW * CH; k++) {
      if (seen[k] || d[4 * k + 1] < 128) continue;
      let x0 = CW, y0 = CH, x1 = 0, y1 = 0; stack.push(k); seen[k] = 1;
      while (stack.length) {
        const q = stack.pop(), x = q % CW, y = (q - x) / CW; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const n of [x > 0 ? q - 1 : -1, x < CW - 1 ? q + 1 : -1, y > 0 ? q - CW : -1, y < CH - 1 ? q + CW : -1]) if (n >= 0 && !seen[n] && d[4 * n + 1] >= 128) { seen[n] = 1; stack.push(n); }
      }
      if (x1 - x0 > 5 && y1 - y0 > 5) list.push([x0, y0, x1 + 1, y1 + 1]);
    }
    out.push(list);
  }
  return out;
}
function bakeNormals(pctx, mctx, W, H, CW, CH, kindAt, strength) {
  const pd = pctx.getImageData(0, 0, W, H).data, md = mctx.getImageData(0, 0, W, H).data;
  const grain = valueNoise(256, 64, 77), fine = valueNoise(256, 128, 91);
  const hf = new Float32Array(W * H), nk = mkCanvas(W, H), n = nk.getContext('2d'), id = n.createImageData(W, H), d = id.data;
  for (let cy = 0; cy < H; cy += CH) for (let cx = 0; cx < W; cx += CW) {   // cell by cell: one material, and no gradient over its edge
    const kind = kindAt(cx / CW, cy / CH), ex = Math.min(W, cx + CW) - 1, ey = Math.min(H, cy + CH) - 1;
    for (let y = cy; y <= ey; y++) for (let x = cx; x <= ex; x++) {
      const k = y * W + x, o = (y & 255) * 256, t = o + (x & 255);
      let g = 0;
      if (md[k * 4 + 1] < 128) {   // no grain on the glass
        if (kind === 'wood') g = (grain[o + ((x >> 2) & 255)] - 0.5) * 0.07 + (fine[t] - 0.5) * 0.014;   // fibres run along the plank
        else if (kind === 'brick') g = (fine[t] - 0.5) * 0.034 + (grain[t] - 0.5) * 0.014;          // pores and sand
        else if (kind === 'metal') g = (grain[((y >> 1) & 255) * 256 + ((x >> 3) & 255)] - 0.5) * 0.012;                    // a light brush along the sheet
        else g = (fine[t] - 0.5) * 0.022 + (grain[t] - 0.5) * 0.016;                                // plaster / concrete sand
        if (md[k * 4] < 13) g *= 0.35;   // frames, sills and trim are painted smoother than the wall
      }
      hf[k] = pd[k * 4 + 2] / 255 + g;
    }
    for (let y = cy; y <= ey; y++) {
      const r = y * W, a = y > cy ? r - W : r, b = y < ey ? r + W : r;   // the rows: this one, the one over it, the one under it
      for (let x = cx; x <= ex; x++) {
        const x0 = x > cx ? x - 1 : x, x1 = x < ex ? x + 1 : x;
        const sx = (hf[a + x1] + 2 * hf[r + x1] + hf[b + x1] - hf[a + x0] - 2 * hf[r + x0] - hf[b + x0]) / 8;
        const sy = (hf[b + x0] + 2 * hf[b + x] + hf[b + x1] - hf[a + x0] - 2 * hf[a + x] - hf[a + x1]) / 8;
        const nx = -sx * strength, ny = sy * strength, l = 1 / Math.sqrt(nx * nx + ny * ny + 1), k = (r + x) * 4;   // canvas y goes down, texture v goes up
        d[k] = (nx * l * 0.5 + 0.5) * 255; d[k + 1] = (ny * l * 0.5 + 0.5) * 255; d[k + 2] = (l * 0.5 + 0.5) * 255; d[k + 3] = 255;
      }
    }
  }
  n.putImageData(id, 0, 0);
  return nk;
}
/* The photograph `file` into the texture `tex`, in place of its stand-in (a pixel, a noise), once it has come: the texture
   object stays, so the materials keep it. Its copy on the video card is let go first: three keeps the storage it
   allocated for the stand-in and uploads a new picture of the same source into it (texSubImage2D), so a stand-in drawn
   before the file came — a slow network, a material compiled anew — took a picture larger than itself: the warning
   «GL_INVALID_VALUE: glTexSubImage2D: Offset overflows texture dimensions» and the stand-in for good. A texture not
   uploaded yet has nothing to let go. A request that fails (a dropped connection, the server restarting) is asked
   again after 2, 6 and 18 s: it used to leave the stand-in for the whole session — once the lawn of every park lay in
   the white pixel of its photograph, a pale mint field (docs/city-places.md). After the last try it warns and the
   stand-in stays (the ground photographs stand in with their average colour, src/landmarks/parks.js). */
function loadInto(file, tex, tries = 3, wait = 2000) {
  picture(file).then(im => { tex.dispose(); tex.image = im; tex.needsUpdate = true; uploaded(tex); }, () => {
    if (tries > 0) setTimeout(() => loadInto(file, tex, tries - 1, wait * 3), wait);
    else console.warn(`${file} did not load: its stand-in stays`);
  });
  return tex;
}
/* What a ground looks like near the eye, by its kind: 0 grass, 1 asphalt, 2 paving, 3 gravel, 4 earth. The grass and the
   gravel are photographs (ambientCG CC0, textures/detail_*.webp, grey ≈ 128 means "no change"): the procedural noise below
   stands in until the photograph has come; the texture object is kept, only its image swaps. One texture per kind is shared
   by all materials. The hard ones have no picture of their own, only a mark (userData.hard): their grain comes from the
   array of src/render/grain.js. */
const DETAIL_FILES = { 0: 'grass', 3: 'gravel' }, HARD = { 1: 'asph', 2: 'pave', 4: 'earth' }, detailCache = [];
function detailTex(kind) {
  if (detailCache[kind]) return detailCache[kind];
  if (HARD[kind]) return detailCache[kind] = { userData: { hard: HARD[kind] } };
  return detailCache[kind] = loadInto(`textures/detail_${DETAIL_FILES[kind]}.webp`, detailNoise(kind));
}
function detailNoise(kind) {
  const S = 256, cv = mkCanvas(S, S), g = cv.getContext('2d'), id = g.createImageData(S, S), d = id.data;
  const n1 = fbm(S, [4, 8, 16, 32], kind * 17 + 3), n2 = valueNoise(S, 64, kind * 5 + 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, r = Math.random(); let v;
    if (kind === 0) v = 128 + (n1[i] - 0.5) * 70 + (r - 0.5) * 34 + (n2[i] - 0.5) * 20;   // grass / soil
    else v = 128 + (r - 0.5) * 90 + (n1[i] - 0.5) * 30;                                    // gravel ballast
    v = Math.max(0, Math.min(255, v)); d[4 * i] = d[4 * i + 1] = d[4 * i + 2] = v; d[4 * i + 3] = 255;
  }
  g.putImageData(id, 0, 0); return toTex(cv, false, true);
}
/* The macro field of the ground (src/render/materials.js MACRO_GLSL): four tileable noises of different grain in the
   four channels of one 256² picture, each flattened to an even spread over 0…1 (rank by rank), so a threshold of 0.8
   in the shader is a fifth of the ground. R ≈ 4 blobs across the picture, G 8, B 16, A 64 (with a little grain).
   Made at start (≈ 40 ms), no file; one texture shared by every ground material. A DataTexture, not a canvas: a canvas
   keeps its colour premultiplied by the alpha, and the fourth noise in the alpha would eat the other three. */
let macroCache = null;
function macroTex() {
  if (macroCache) return macroCache;
  const S = 256, ch = [fbm(S, [4, 8, 16], 501), fbm(S, [8, 16, 32], 517), fbm(S, [16, 32, 64], 533), fbm(S, [64, 128], 549)];
  const d = new Uint8Array(S * S * 4), ord = new Uint32Array(S * S);
  ch.forEach((n, c) => {
    for (let i = 0; i < ord.length; i++) ord[i] = i;
    ord.sort((a, b) => n[a] - n[b]);
    for (let r = 0; r < ord.length; r++) d[4 * ord[r] + c] = Math.min(255, Math.floor(r * 256 / ord.length));
  });
  const t = macroCache = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO;
  t.needsUpdate = true;
  return t;
}
function glowTex() { const cv = mkCanvas(128, 128), g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return toTex(cv, false, false); }

export { ATLAS_ROWS, BRICK_GREY, R, READ, bakeAO, bakeNormals, detailTex, facadeAtlas, facadePhotos, fbm, glowTex, loadInto, macroTex, mkCanvas, toTex, valueNoise };
