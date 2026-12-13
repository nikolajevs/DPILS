import * as THREE from 'three';
import { box, lathe, polyA } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { PB, pick, rnd, sh } from '../core/util.js';
import { wallTopSet } from '../buildings/roofs.js';
import { LITE } from '../render/device.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { COL } from '../world/data.js';
import { groundSurf } from '../world/ground.js';
import { terrainH } from '../world/terrain.js';
import { LMB } from './core.js';
import { lmStd } from './index.js';

/* The yards of the private houses (gardens.js from tools/gardens.mjs): the vegetable gardens of raised beds with
   potatoes, cabbage, greens, onions, strawberries and flowers, the arched polycarbonate greenhouses, the woodpiles by
   the sheds, the clotheslines with the washing, the rain barrels, the dog kennels, the compost boxes and the gravel
   drives up the gaps of the front fences. The textured parts share one atlas drawn here and the program of the garden
   fences (same material settings and key, src/landmarks/fences.js): no new shader to compile. The solid ones collide
   with the body and the cars (COL, tag YARD_TAG, each with its own top) and the game server keeps its bots out of
   them (server/world.mjs reads the same file). The beds and the drives are walked over. */
const YARD_TAG = 11;   // COL tag; tools/gardens-page.mjs skips the old bake by it
const W = [255, 255, 255];
const BARREL = PB(['#2f5f9a', '#3d6b4f', '#1f2a33', '#6b3b2a', '#365a8a']);
const PAINT = PB(['#6b4a33', '#4f6a3f', '#3f5a74', '#7a5a3a', '#8a3d2f']);
const BOARD = PB(['#8a8070', '#7b6f5f', '#94897a']);
const COVER = PB(['#4a4b4d', '#5a4a3e', '#3b3d42', '#6a6c6a']);
const POST = PB(['#7d8a7a', '#5e6b75', '#8b8f8c', '#4c5a48']);
const AW = 1024, AH = 1024;
// atlas regions in pixels: x, y, w, h
const RG = {
  tops: k => [k * 128, 0, 128, 512],   // 0 potatoes, 1 cabbage, 2 greens, 3 onions, 4 strawberries, 5 dug soil
  soil: [768, 0, 256, 256], gravel: [768, 256, 256, 256],
  potato: [0, 512, 512, 128], flowers: [512, 512, 512, 128], greens: [0, 640, 512, 96], sheet: [512, 640, 256, 96],
  laundry: [0, 736, 1024, 128], logs: [0, 864, 256, 160], bark: [256, 864, 256, 160], poly: [512, 864, 256, 160], end: [768, 864, 256, 160]
};
// the uv of a point (fu, fv) of a region, with a margin of two pixels against the mipmaps of the neighbours
const UV = (r, fu, fv) => [(r[0] + 2 + fu * (r[2] - 4)) / AW, 1 - (r[1] + 2 + (1 - fv) * (r[3] - 4)) / AH];

function atlas() {
  const cv = mkCanvas(AW, AH), g = cv.getContext('2d');
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clip = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const blob = (x, y, rx, ry, c, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2); g.fill(); };
  const soil = (w, h, base = '#5a4231', n = 1) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let k = 0; k < w * h / 18 * n; k++) blob(r() * w, r() * h, 0.6 + r() * 2.2, 0.5 + r() * 1.6, r() < 0.5 ? 'rgba(30,20,12,0.28)' : 'rgba(140,110,80,0.22)', r() * 3);
    for (let k = 0; k < w * h / 900; k++) blob(r() * w, r() * h, 1 + r() * 1.5, 0.8 + r(), 'rgba(170,160,145,0.6)');   // pebbles
  };
  const leaf = (x, y, s, c) => { for (let k = 0; k < 5; k++) blob(x + (r() - 0.5) * s * 1.4, y + (r() - 0.5) * s * 1.4, s * (0.35 + r() * 0.3), s * (0.22 + r() * 0.2), c[k % c.length], r() * 3); };
  const GREEN = ['#2f5a22', '#3f6e2a', '#4d7f31', '#5b8c3a', '#365f26'];
  // ---- the tops of the beds (along the bed: down the region)
  clip(RG.tops(0), (w, h) => {   // potatoes: two rows of leafy hills, a few flowers
    soil(w, h);
    for (const x of [32, 96]) for (let y = 14; y < h; y += 42 + r() * 8) {
      blob(x, y + 4, 26, 22, 'rgba(20,30,12,0.45)');
      for (let k = 0; k < 7; k++) leaf(x + (r() - 0.5) * 30, y + (r() - 0.5) * 28, 11 + r() * 5, GREEN);
      if (r() < 0.5) for (let k = 0; k < 4; k++) blob(x + (r() - 0.5) * 24, y + (r() - 0.5) * 24, 1.6, 1.6, r() < 0.5 ? '#e8e4f0' : '#b9a3d6');
    }
  });
  clip(RG.tops(1), (w, h) => {   // cabbage: two rows of heads in blue-green outer leaves
    soil(w, h);
    for (const x of [32, 96]) for (let y = 24 + (x > 64 ? 26 : 0); y < h; y += 54) {
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + r(); blob(x + Math.cos(a) * 14, y + Math.sin(a) * 14, 13, 8, k % 2 ? '#5f8a72' : '#6f9b80', a); }
      blob(x, y, 13, 13, '#a9c78f'); blob(x - 3, y - 3, 7, 7, '#c3dba6');
      g.strokeStyle = 'rgba(80,110,70,0.6)'; g.lineWidth = 1; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x, y, 4 + k * 2.5, k, k + 2); g.stroke(); }
    }
  });
  clip(RG.tops(2), (w, h) => {   // greens: four rows of feathery carrot and dill tops
    soil(w, h);
    for (const x of [18, 50, 80, 110]) for (let y = 0; y < h; y += 3) {
      g.strokeStyle = r() < 0.5 ? '#5d9a3a' : '#4a8430'; g.lineWidth = 1 + r();
      const a = r() * 6.283, l = 4 + r() * 7; g.beginPath(); g.moveTo(x + (r() - 0.5) * 6, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
  clip(RG.tops(3), (w, h) => {   // onions: five rows of blue-green blades
    soil(w, h, '#5e4635');
    for (const x of [14, 38, 63, 88, 112]) for (let y = 6; y < h; y += 9) for (let k = 0; k < 4; k++) {
      g.strokeStyle = k % 2 ? '#6c9a5a' : '#7fa76a'; g.lineWidth = 1.4; const a = r() * 6.283, l = 5 + r() * 6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
  clip(RG.tops(4), (w, h) => {   // strawberries: straw between the rows, low clumps of leaves, a few berries
    soil(w, h);
    for (let k = 0; k < 900; k++) { g.strokeStyle = r() < 0.5 ? 'rgba(206,182,120,0.8)' : 'rgba(170,146,92,0.8)'; g.lineWidth = 1; const x = r() * w, y = r() * h, a = r() * 6.283; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke(); }
    for (const x of [30, 98]) for (let y = 16; y < h; y += 34) {
      for (let k = 0; k < 6; k++) leaf(x + (r() - 0.5) * 22, y + (r() - 0.5) * 22, 8, ['#2f6a26', '#3d7a2e', '#285a20']);
      for (let k = 0; k < 3; k++) blob(x + (r() - 0.5) * 24, y + (r() - 0.5) * 24, 2.2, 2.6, '#c8282a');
    }
  });
  clip(RG.tops(5), (w, h) => {   // dug soil: furrows across, darker and fresh
    soil(w, h, '#4e3a2b', 1.4);
    for (let y = 0; y < h; y += 14) { g.fillStyle = 'rgba(25,16,10,0.35)'; g.fillRect(0, y + 9, w, 4); g.fillStyle = 'rgba(150,120,90,0.2)'; g.fillRect(0, y + 2, w, 4); }
  });
  clip(RG.soil, (w, h) => {   // the trodden ground between the beds, a few weeds
    soil(w, h, '#6a5340', 0.8);
    for (let k = 0; k < 60; k++) leaf(r() * w, r() * h, 3 + r() * 3, ['#557f37', '#6a8f45']);
  });
  clip(RG.gravel, (w, h) => {   // the drive: grey gravel, two pressed ruts, grass up the middle and at the edges
    g.fillStyle = '#8b867c'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 7000; k++) { const v = 95 + r() * 90; g.fillStyle = `rgb(${v + 8},${v + 4},${v - 4})`; g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2); }
    for (const x of [0.26, 0.74]) { const grad = g.createLinearGradient(w * x - 26, 0, w * x + 26, 0); grad.addColorStop(0, 'rgba(60,55,48,0)'); grad.addColorStop(0.5, 'rgba(60,55,48,0.32)'); grad.addColorStop(1, 'rgba(60,55,48,0)'); g.fillStyle = grad; g.fillRect(w * x - 26, 0, 52, h); }
    for (const [x0, x1] of [[0.43, 0.57], [0, 0.07], [0.93, 1]]) for (let k = 0; k < 420; k++) leaf(w * (x0 + r() * (x1 - x0)), r() * h, 3 + r() * 2.5, ['#5c7f3a', '#4c6f30', '#6b8a45']);
  });
  // ---- the cards seen from the side (cut out): the potato haulms, the flowers, the dill
  clip(RG.potato, (w, h) => {
    for (let x = 10; x < w; x += 30 + r() * 20) {
      const top = 18 + r() * 34;
      g.strokeStyle = '#3c5a24'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x + (r() - 0.5) * 10, h); g.quadraticCurveTo(x + (r() - 0.5) * 30, (h + top) / 2, x + (r() - 0.5) * 34, top + r() * 20); g.stroke(); }
      for (let k = 0; k < 22; k++) leaf(x + (r() - 0.5) * 48, top + r() * (h - top - 14), 7 + r() * 5, GREEN);
      if (r() < 0.5) for (let k = 0; k < 4; k++) blob(x + (r() - 0.5) * 36, top + r() * 12, 2.2, 2.2, r() < 0.5 ? '#efeaf4' : '#c1a6dc');
    }
    g.fillStyle = '#4d3a2a'; g.fillRect(0, h - 9, w, 9);   // the earthed-up ridge
  });
  clip(RG.flowers, (w, h) => {
    const HEADS = ['#e8862a', '#f2c12e', '#d23a3a', '#e27fb0', '#f4f1ea', '#9b5fc0'];
    for (let x = 6; x < w; x += 12 + r() * 14) {
      const top = 12 + r() * 60, c = HEADS[Math.floor(r() * HEADS.length)];
      g.strokeStyle = '#3f6a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, h); g.lineTo(x + (r() - 0.5) * 8, top); g.stroke();
      for (let k = 0; k < 3; k++) blob(x + (r() - 0.5) * 12, top + 20 + r() * (h - top - 20), 6, 2.5, '#4a7a30', r() * 3);
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; blob(x + Math.cos(a) * 4, top + Math.sin(a) * 4, 4, 2.5, c, a); }
      blob(x, top, 2.4, 2.4, c === '#f4f1ea' ? '#e9c23a' : sh2(c));
    }
  });
  function sh2(c) { const n = parseInt(c.slice(1), 16), f = 0.7; return `rgb(${((n >> 16) & 255) * f | 0},${((n >> 8) & 255) * f | 0},${(n & 255) * f | 0})`; }
  clip(RG.greens, (w, h) => {   // dill: thin stalks, feathery leaves, yellow umbels
    for (let x = 4; x < w; x += 9 + r() * 10) {
      const top = 8 + r() * 40;
      g.strokeStyle = '#4f7f36'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, h); g.lineTo(x + (r() - 0.5) * 6, top); g.stroke();
      for (let k = 0; k < 10; k++) { g.strokeStyle = '#6a9a45'; g.lineWidth = 1; const y = top + 10 + r() * (h - top - 10), a = r() * 6.283; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 5); g.stroke(); }
      if (r() < 0.6) for (let k = 0; k < 7; k++) blob(x + (r() - 0.5) * 12, top + r() * 4, 1.6, 1.6, '#d9c23a');
    }
  });
  clip(RG.sheet, (w, h) => {   // corrugated roofing sheet: the waves across, light at their crests
    for (let x = 0; x < w; x++) { const v = 0.5 + 0.5 * Math.sin(x / w * 6.283 * 8); const c = 120 + v * 70; g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(x, 0, 1, h); }
    for (let k = 0; k < 300; k++) blob(r() * w, r() * h, 2 + r() * 6, 1 + r() * 3, 'rgba(60,50,40,0.12)');
  });
  clip(RG.laundry, (w, h) => {   // the washing on the line: sheets, towels, shirts, trousers, socks and pegs
    const CL = ['#f2f0ea', '#dfe8f2', '#c93c3c', '#3f6fb4', '#e8c84a', '#7a9c5a', '#e9a2b8', '#3a3e48', '#f4f4f4', '#8a6fb0'];
    let x = 4;
    while (x < w - 40) {
      const kind = Math.floor(r() * 5), c = CL[Math.floor(r() * CL.length)];
      g.fillStyle = c;
      let wd;
      if (kind === 0) { wd = 150 + r() * 60; g.fillRect(x, 3, wd, 104 + r() * 16); }   // a sheet
      else if (kind === 1) { wd = 60 + r() * 26; g.fillRect(x, 3, wd, 56 + r() * 16); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x, 3 + 40, wd, 4); }   // a towel
      else if (kind === 2) { wd = 70; g.beginPath(); g.moveTo(x + 14, 3); g.lineTo(x + 56, 3); g.lineTo(x + 70, 22); g.lineTo(x + 60, 30); g.lineTo(x + 56, 26); g.lineTo(x + 56, 78); g.lineTo(x + 14, 78); g.lineTo(x + 14, 26); g.lineTo(x + 10, 30); g.lineTo(x, 22); g.closePath(); g.fill(); }   // a shirt
      else if (kind === 3) { wd = 46; g.fillRect(x, 3, 46, 14); g.fillRect(x, 3, 20, 92); g.fillRect(x + 26, 3, 20, 92); }   // trousers
      else { wd = 34; for (const o of [0, 18]) { g.fillRect(x + o, 3, 12, 28); g.fillRect(x + o, 25, 18, 8); } }   // socks
      // folds: soft vertical shading
      g.globalCompositeOperation = 'source-atop';
      for (let k = 0; k < wd / 14; k++) { g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(x + r() * wd, 3, 3 + r() * 6, h); }
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#d6b36a'; for (const p of [x + 4, x + wd - 6]) g.fillRect(p, 0, 3, 9);
      x += wd + 8 + r() * 30;
    }
  });
  clip(RG.logs, (w, h) => {   // the ends of split and round logs in a stack
    g.fillStyle = '#231a12'; g.fillRect(0, 0, w, h);
    for (let y = 8; y < h + 10; y += 19) for (let x = (y / 19) % 2 ? 0 : 9; x < w + 10; x += 19 + r() * 3) {
      const rr = 8 + r() * 3.5, birch = r() < 0.22, split = r() < 0.55;
      g.fillStyle = birch ? '#e6e0d2' : '#5b4230';
      g.beginPath(); if (split) { g.moveTo(x, y); g.arc(x, y, rr, r() * 6.283, r() * 6.283 + 4.2); g.closePath(); } else g.arc(x, y, rr, 0, 6.283); g.fill();
      g.fillStyle = r() < 0.5 ? '#c9a274' : '#b48b5c'; g.beginPath(); if (split) { g.moveTo(x, y); g.arc(x, y, rr - 1.6, 0.4, 4.0); g.closePath(); } else g.arc(x, y, rr - 1.6, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(110,76,44,0.55)'; g.lineWidth = 0.8; for (let k = 1; k < 3; k++) { g.beginPath(); g.arc(x, y, (rr - 2) * k / 3, 0, 6.283); g.stroke(); }
      if (r() < 0.4) { g.strokeStyle = 'rgba(40,26,14,0.7)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * rr * 2, y + (r() - 0.5) * rr * 2); g.stroke(); }
    }
  });
  clip(RG.bark, (w, h) => {   // the logs from the side: bark in horizontal bands, birch among them
    for (let y = 0; y < h; y += 16) {
      const birch = r() < 0.25, grad = g.createLinearGradient(0, y, 0, y + 16);
      grad.addColorStop(0, birch ? '#efe9dd' : '#7a5c44'); grad.addColorStop(1, birch ? '#a9a296' : '#3f2c1e'); g.fillStyle = grad; g.fillRect(0, y, w, 16);
      for (let k = 0; k < 40; k++) g.fillStyle = birch ? 'rgba(30,30,30,0.7)' : 'rgba(25,16,10,0.35)', g.fillRect(r() * w, y + r() * 14, birch ? 3 + r() * 8 : 6 + r() * 20, birch ? 1.5 : 1);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, y + 15, w, 1);
    }
  });
  const poly = (w, h) => {   // twin-wall polycarbonate: milky, its channels up the arch, the frame at the edges, dirt at the foot
    g.fillStyle = '#d9e2df'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(120,140,135,0.18)'; g.fillRect(x, 0, 1, h); }
    for (let k = 0; k < 40; k++) blob(r() * w, r() * h, 8 + r() * 20, 5 + r() * 12, 'rgba(255,255,255,0.18)');
    const foot = g.createLinearGradient(0, h, 0, h * 0.7); foot.addColorStop(0, 'rgba(90,100,70,0.45)'); foot.addColorStop(1, 'rgba(90,100,70,0)'); g.fillStyle = foot; g.fillRect(0, h * 0.7, w, h * 0.3);
  };
  clip(RG.poly, (w, h) => { poly(w, h); g.fillStyle = '#aeb3b4'; g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h); });
  clip(RG.end, (w, h) => {   // the end wall: a door in a galvanised frame
    poly(w, h);
    const dw = 70, dh = h * 0.86, x0 = (w - dw) / 2;
    g.strokeStyle = '#a8adaf'; g.lineWidth = 6; g.strokeRect(x0, h - dh, dw, dh + 4); g.beginPath(); g.moveTo(x0, h - dh * 0.5); g.lineTo(x0 + dw, h - dh * 0.5); g.stroke();
    g.fillStyle = '#6c7070'; g.fillRect(x0 + dw - 14, h - dh * 0.55, 6, 12);
  });
  return toTex(cv, true, false);
}

async function lmGardens(K) {
  if (!window.GARDENS) return;
  const G = K.plain, T = new LMB();
  const lift = (x, z) => Math.max(0, groundSurf(x, z) - terrainH(x, z));
  // a textured quad standing on its own two ground points: from (ax, az) to (bx, bz), y0..y1, uv of region r (u0..u1)
  const wall = (ax, az, bx, bz, y0, y1, r, u0, u1, c, v0 = 0, v1 = 1) => {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    const A = UV(r, u0, v0), B = UV(r, u1, v0), Cc = UV(r, u1, v1), D = UV(r, u0, v1);
    T.q([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], [dz / l, 0, -dx / l], [...A, ...B, ...Cc, ...D], c);
  };
  // a flat textured quad (corners in order round it) at height y, uv of region r in the frame of the item
  const flat = (P, y, r, uvs, c) => {
    const uv = []; for (const [fu, fv] of uvs) uv.push(...UV(r, fu, fv));
    T.q([P[0][0], y, P[0][1]], [P[1][0], y, P[1][1]], [P[2][0], y, P[2][1]], [P[3][0], y, P[3][1]], [0, 1, 0], uv, c);
  };
  // the solid outline of an item for the body and the cars: four sides with their top over the ground
  const solid = (x, z, ux, uz, a, b, top) => {
    const vx = -uz, vz = ux, P = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => [x + ux * p + vx * q, z + uz * p + vz * q]);
    const k = COL.s.length / 6;
    for (let i = 0; i < 4; i++) COL.add(P[i][0], P[i][1], P[(i + 1) % 4][0], P[(i + 1) % 4][1], 0.04, YARD_TAG);
    wallTopSet(k, k + 4, terrainH(x, z) + top);
  };
  const post = (x, z, r, top) => { const k = COL.s.length / 6; COL.add(x, z, x, z, r, YARD_TAG); wallTopSet(k, k + 1, terrainH(x, z) + top); };

  let n = 0;
  for (const [kind, x, z, hd, a, b] of window.GARDENS) {
    if ((++n & 255) === 0 && due()) await pause();
    const ang = hd / 1800 * Math.PI, ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    const id = Math.round(x * 10) * 7 + Math.round(z * 10) * 13;
    const at = (p, q) => [x + ux * p + vx * q, z + uz * p + vz * q];
    if (kind === 0) {   // ---- the vegetable garden
      const y0 = Math.max(lift(x, z), ...[[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => lift(...at(p, q)))) + 0.03;
      // the trodden ground under it, a tile every 2.5 m or less
      const ni = Math.ceil(2 * a / 2.5), nj = Math.ceil(2 * b / 2.5);
      for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
        const p0 = -a + 2 * a * i / ni, p1 = -a + 2 * a * (i + 1) / ni, q0 = -b + 2 * b * j / nj, q1 = -b + 2 * b * (j + 1) / nj;
        flat([at(p0, q0), at(p1, q0), at(p1, q1), at(p0, q1)], y0, RG.soil, [[0, 0], [1, 0], [1, 1], [0, 1]], W);
      }
      // the beds across it, 0.9–1.2 m with paths of 0.45 m; a crop each
      const wb = 0.9 + 0.3 * rnd(id, 1), path = 0.45, nb = Math.max(1, Math.floor((2 * b + path) / (wb + path)));
      const span = nb * wb + (nb - 1) * path, hb = 0.1 + 0.06 * rnd(id, 2), len = 2 * a - 0.3, ns = Math.ceil(len / 3.2);
      for (let k = 0; k < nb; k++) {
        const q0 = -span / 2 + k * (wb + path), q1 = q0 + wb, qm = (q0 + q1) / 2, f = rnd(id, 10 + k);
        const crop = f < 0.38 ? 0 : f < 0.5 ? 1 : f < 0.64 ? 2 : f < 0.74 ? 3 : f < 0.84 ? 4 : f < 0.93 ? 5 : 6;   // 6: flowers
        const top = crop === 6 ? RG.tops(5) : RG.tops(crop), tint = sh(W, 0.86 + 0.14 * rnd(id, 30 + k));
        for (let s = 0; s < ns; s++) {
          const p0 = -len / 2 + len * s / ns, p1 = -len / 2 + len * (s + 1) / ns, i = 0.05;
          flat([at(p0 + i, q0 + i), at(p1 - i, q0 + i), at(p1 - i, q1 - i), at(p0 + i, q1 - i)], y0 + hb, top, [[0, 0], [0, 1], [1, 1], [1, 0]], tint);
          // the sloping sides of the bed, the soil of the paths
          for (const [qa, qb] of [[q0, q0 + i], [q1, q1 - i]]) { const [ax, az] = at(p0, qa), [bx, bz] = at(p1, qa), [cx2, cz2] = at(p1, qb), [dx2, dz2] = at(p0, qb); T.q([ax, y0 - 0.06, az], [bx, y0 - 0.06, bz], [cx2, y0 + hb, cz2], [dx2, y0 + hb, dz2], [vx * Math.sign(qa - qm), 0.6, vz * Math.sign(qa - qm)], [...UV(RG.soil, 0, 0), ...UV(RG.soil, 1, 0), ...UV(RG.soil, 1, 0.1), ...UV(RG.soil, 0, 0.1)], sh(tint, 0.8)); }
          // the plants standing up: two rows of potato haulms, one of dill, one of flowers
          const rows = LITE ? [] : crop === 0 ? [qm - wb / 4, qm + wb / 4] : crop === 2 && rnd(id, 40 + k) < 0.5 ? [qm] : crop === 6 ? [qm - wb / 5, qm + wb / 5] : [];
          const card = crop === 0 ? RG.potato : crop === 2 ? RG.greens : RG.flowers, hh = crop === 0 ? 0.5 + 0.15 * rnd(id, 50 + k) : crop === 2 ? 0.6 : 0.45;
          for (const q of rows) {
            const [ax, az] = at(p0 + 0.08, q), [bx, bz] = at(p1 - 0.08, q), u0 = rnd(id * 3 + s, k) * 0.5;
            wall(ax, az, bx, bz, y0 + hb - 0.05, y0 + hb + hh, card, u0, u0 + (p1 - p0) / 5, tint);
          }
        }
        // the ends of the bed
        for (const p of [-len / 2, len / 2]) { const [ax, az] = at(p, q0), [bx, bz] = at(p, q1); wall(ax, az, bx, bz, y0 - 0.06, y0 + hb, RG.soil, 0, 1, sh(tint, 0.75), 0, 0.1); }
      }
    } else if (kind === 1) {   // ---- the greenhouse: an arched tunnel of polycarbonate on a galvanised frame
      const hgt = 2.1, wall0 = 0.85, PR = [[b, -0.2], [b, wall0]];
      for (let k = 1; k <= 6; k++) { const t = k / 6 * Math.PI / 2; PR.push([b * Math.cos(t), wall0 + (hgt - wall0) * Math.sin(t)]); }
      const prof = [...PR, ...PR.slice(0, -1).reverse().map(([q, y]) => [-q, y])];   // across: from +b over the top to -b
      let arc = 0; const tot = []; for (let k = 0; k < prof.length; k++) { if (k) arc += Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]); tot.push(arc); }
      const ns = Math.max(2, Math.round(2 * a)), tint = sh(W, 0.92 + 0.08 * rnd(id, 1));
      for (let s = 0; s < ns; s++) {
        const p0 = -a + 2 * a * s / ns, p1 = -a + 2 * a * (s + 1) / ns;
        for (let k = 0; k + 1 < prof.length; k++) {
          const [q0, y0] = prof[k], [q1, y1] = prof[k + 1], [ax, az] = at(p0, q0), [bx, bz] = at(p1, q0), [cx2, cz2] = at(p1, q1), [dx2, dz2] = at(p0, q1);
          const mq = (q0 + q1) / 2, my = (y0 + y1) / 2 - wall0 * 0.6, nl = Math.hypot(mq, my) || 1;
          const fv0 = 1 - Math.abs(tot[k] - arc / 2) / (arc / 2), fv1 = 1 - Math.abs(tot[k + 1] - arc / 2) / (arc / 2);
          T.q([ax, y0, az], [bx, y0, bz], [cx2, y1, cz2], [dx2, y1, dz2], [vx * mq / nl, my / nl, vz * mq / nl], [...UV(RG.poly, 0, fv0), ...UV(RG.poly, 1, fv0), ...UV(RG.poly, 1, fv1), ...UV(RG.poly, 0, fv1)], tint);
        }
      }
      // the end walls, strips between the two halves of the arch; the door on the end towards the yard
      for (const p of [-a, a]) for (let k = 0; k + 1 < PR.length; k++) {
        const [q0, y0] = PR[k], [q1, y1] = PR[k + 1], [ax, az] = at(p, q0), [bx, bz] = at(p, -q0), [cx2, cz2] = at(p, -q1), [dx2, dz2] = at(p, q1);
        const fu = q => 0.5 + q / (2 * b), fv = y => Math.max(0, y) / hgt;
        T.q([ax, y0, az], [bx, y0, bz], [cx2, y1, cz2], [dx2, y1, dz2], [ux * Math.sign(p), 0, uz * Math.sign(p)], [...UV(RG.end, fu(q0), fv(y0)), ...UV(RG.end, fu(-q0), fv(y0)), ...UV(RG.end, fu(-q1), fv(y1)), ...UV(RG.end, fu(q1), fv(y1))], tint);
      }
      // the sill along the foot
      for (const q of [-b, b]) { const [mx, mz] = at(0, q); box(G, mx, mz, ux, uz, a + 0.03, 0.05, -0.3, 0.14, [150, 152, 150]); }
      solid(x, z, ux, uz, a, b, hgt);
    } else if (kind === 2) {   // ---- the woodpile: log ends out, bark at the ends, often a sheet over it
      const H = 1.15 + 0.55 * rnd(id, 1), tint = sh(W, 0.88 + 0.12 * rnd(id, 2)), ns = Math.max(1, Math.round(2 * a / 1.3));
      for (let s = 0; s < ns; s++) {
        const p0 = -a + 2 * a * s / ns, p1 = -a + 2 * a * (s + 1) / ns, u0 = rnd(id, 10 + s) * 0.3;
        const [ax, az] = at(p0, b), [bx, bz] = at(p1, b);
        wall(ax, az, bx, bz, -0.2, H, RG.logs, u0, u0 + 0.7, tint, 0, Math.min(1, H / 1.7));   // the front, towards the yard
        const [cx2, cz2] = at(p1, -b), [dx2, dz2] = at(p0, -b);
        wall(cx2, cz2, dx2, dz2, -0.2, H, RG.bark, 0, 1, sh(tint, 0.7));   // the back, against the wall
        flat([at(p0, -b), at(p1, -b), at(p1, b), at(p0, b)], H, RG.bark, [[0, 0], [1, 0], [1, 0.25], [0, 0.25]], sh(tint, 0.85));
      }
      for (const p of [-a, a]) { const [ax, az] = at(p, p < 0 ? b : -b), [bx, bz] = at(p, p < 0 ? -b : b); wall(ax, az, bx, bz, -0.2, H, RG.bark, 0, 0.4, tint); }
      if (rnd(id, 3) < 0.6) {   // a roofing sheet laid over, its back edge up on the wall
        const c = pick(COVER, id, 4), o = 0.12;
        const P = [at(-a - o, -b - 0.02), at(a + o, -b - 0.02), at(a + o, b + o), at(-a - o, b + o)], Y = [H + 0.16, H + 0.16, H + 0.03, H + 0.03];
        const uv = [...UV(RG.sheet, 0, 1), ...UV(RG.sheet, 1, 1), ...UV(RG.sheet, 1, 0), ...UV(RG.sheet, 0, 0)];
        T.q([P[0][0], Y[0], P[0][1]], [P[1][0], Y[1], P[1][1]], [P[2][0], Y[2], P[2][1]], [P[3][0], Y[3], P[3][1]], [vx * 0.13, 0.99, vz * 0.13], uv, c);
      }
      solid(x, z, ux, uz, a, b, H);
    } else if (kind === 3) {   // ---- the clothesline: two T-posts, three lines, the washing on some of them
      const c = pick(POST, id, 1), top = 1.95 + 0.2 * rnd(id, 2), arm = 0.45;
      for (const p of [-a, a]) {
        const [px, pz] = at(p, 0);
        box(G, px, pz, ux, uz, 0.035, 0.035, -0.4, top + 0.05, c);
        box(G, px, pz, vx, vz, arm + 0.03, 0.03, top - 0.06, top, c);
        post(px, pz, 0.06, top);
      }
      const lines = [-arm * 0.9, 0, arm * 0.9], hung = rnd(id, 3);
      for (const [k, q] of lines.entries()) {
        const [ax, az] = at(-a, q), [bx, bz] = at(a, q);
        box(G, (ax + bx) / 2, (az + bz) / 2, ux, uz, a, 0.006, top - 0.05, top - 0.04, [210, 210, 205], false);
        if (!LITE && ((k === 1 && hung < 0.85) || (k === 0 && hung < 0.3) || (k === 2 && hung > 0.7))) {
          const u0 = rnd(id, 10 + k) * 0.4, span = (2 * a - 0.2) / 7.5;   // the strip is 7.5 m of washing
          const [cx2, cz2] = at(-a + 0.1, q), [dx2, dz2] = at(a - 0.1, q);
          wall(cx2, cz2, dx2, dz2, top - 0.05 - 0.92, top - 0.05, RG.laundry, u0, u0 + span, W);
        }
      }
    } else if (kind === 4) {   // ---- the rain barrel, a 200-litre drum
      const c = pick(BARREL, id, 1), R = a, Hb = 0.88;
      lathe(G, x, z, -0.1, [[0, 0], [R, 0], [R, 0.12], [R + 0.015, 0.14], [R, 0.16], [R, Hb * 0.5], [R + 0.015, Hb * 0.52], [R, Hb * 0.54], [R, Hb], [R - 0.03, Hb + 0.01], [R - 0.03, Hb - 0.06], [0, Hb - 0.06]], 10, rnd(id, 2), c);
      post(x, z, R + 0.02, Hb);
    } else if (kind === 5) {   // ---- the dog kennel: a box with a gable roof, the door at its gable end
      const c = pick(PAINT, id, 1), roof = sh(pick(COVER, id, 2), 0.9), wh = 0.68, rh = 1.0;
      box(G, x, z, ux, uz, b, a, -0.2, wh, c);
      // the gable roof, the ridge along the heading (the door looks along +u)
      const P = (p, q, y) => { const [px, pz] = at(p, q); return [px, y, pz]; }, o = 0.08;
      polyA(G, [P(-b - o, -a - o, wh - 0.04), P(b + o, -a - o, wh - 0.04), P(b + o, 0, rh), P(-b - o, 0, rh)], roof, -vx, 0.8, -vz);
      polyA(G, [P(-b - o, a + o, wh - 0.04), P(b + o, a + o, wh - 0.04), P(b + o, 0, rh), P(-b - o, 0, rh)], roof, vx, 0.8, vz);
      for (const p of [-b, b]) polyA(G, [P(p, -a, wh), P(p, a, wh), P(p, 0, rh - 0.04)], c, ux * Math.sign(p), 0, uz * Math.sign(p));
      const [dx2, dz2] = at(b + 0.005, 0); box(G, dx2, dz2, vx, vz, 0.17, 0.01, 0.04, 0.48, [26, 22, 20]);
      solid(x, z, ux, uz, b, a, rh);
    } else if (kind === 6) {   // ---- the compost box: four walls of boards with gaps, the heap inside
      const c = pick(BOARD, id, 1), H = 0.75;
      for (const [p, q, ha, hb2, dir] of [[0, -b, a, 0.025, 0], [0, b, a, 0.025, 0], [-a, 0, b, 0.025, 1], [a, 0, b, 0.025, 1]]) {
        const [px, pz] = at(p, q), [ex, ez] = dir ? [vx, vz] : [ux, uz];
        for (let k = 0; k < 4; k++) box(G, px, pz, ex, ez, ha, hb2, -0.1 + k * 0.21, 0.07 + k * 0.21, sh(c, 0.9 + 0.1 * rnd(id, 10 + k)));
      }
      for (const [p, q] of [[-a, -b], [a, -b], [a, b], [-a, b]]) { const [px, pz] = at(p, q); box(G, px, pz, ux, uz, 0.04, 0.04, -0.2, H + 0.05, sh(c, 0.8)); }
      box(G, x, z, ux, uz, a - 0.04, b - 0.04, -0.2, 0.55, [70, 56, 40]);
      box(G, x, z, ux, uz, a - 0.2, b - 0.2, 0.55, 0.62, [86, 100, 52]);
      solid(x, z, ux, uz, a, b, H);
    } else if (kind === 7) {   // ---- the gravel drive: from the street up the gap into the yard
      const ns = Math.max(1, Math.round(2 * a / 2.6));
      for (let s = 0; s < ns; s++) {
        const p0 = -a + 2 * a * s / ns, p1 = -a + 2 * a * (s + 1) / ns, Pq = [at(p0, -b), at(p1, -b), at(p1, b), at(p0, b)];
        const y = Math.max(...Pq.map(([px, pz]) => lift(px, pz))) + 0.035;
        flat(Pq, y, RG.gravel, [[0, 0], [0, 1], [1, 1], [1, 0]], W);
      }
    }
  }
  const m = T.mesh(lmStd({ map: atlas(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.82 }, 'garden-fences'));
  if (m) m.name = 'yards';
}

export { YARD_TAG, lmGardens };
