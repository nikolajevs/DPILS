import * as THREE from 'three';
import { box } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { PB, hb, pick, rnd, sh } from '../core/util.js';
import { wallTopSet } from '../buildings/roofs.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { COL } from '../world/data.js';
import { groundSurf } from '../world/ground.js';
import { terrainH } from '../world/terrain.js';
import { LMB } from './core.js';
import { lmStd } from './index.js';

// Front gardens, from tools/fences.mjs. Street and side panels of the same house share
// their finish and corner posts. One cutout atlas for all three kinds.
const WOOD = PB(['#b28b60', '#996544', '#8e9883', '#874533', '#d2c4a4', '#856149', '#809393']);
const IRON = PB(['#4d595b', '#40594c', '#574942', '#41484f']);
const STONE = PB(['#a9a599', '#b6a384', '#a8a39c']);
const MAIL = PB(['#384a40', '#844132', '#44515d']);
const SLOT = hb('#232321'), FENCE_TAG = 8;   // COL tag, also used to skip old runs in tools/fences.mjs
const ENTRY_WIDTH = 2.2;   // between post centres, including the paved threshold
const BASE = -0.5;         // extend through the depth grid beneath the grass on slopes

function panels() {
  const cv = mkCanvas(512, 960), g = cv.getContext('2d');
  // Draw a pale board, tinted at its vertices, with bevels, grain and fixing heads.
  function board(w, h, seed, horizontal = false) {
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    const shade = Math.round(215 + 35 * rnd(seed, 1));
    g.fillStyle = 'rgb(' + [shade, shade, shade].join(',') + ')';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 60; k++) {
      const t = seed * 101 + k;
      g.fillStyle = k % 3 ? 'rgba(40,26,17,0.07)' : 'rgba(255,255,255,0.33)';
      g.fillRect(w * rnd(t, 3), h * rnd(t, 4), 0.4 + rnd(t, 5), (rnd(t, 6) - 0.5) * h);
    }
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1.5, h);
    g.fillStyle = '#958e82'; g.fillRect(w - 2, 0, 2, h);
    for (const y of horizontal ? [0.045, 0.955] : [0.19, 0.82]) {
      g.fillStyle = '#746e66'; g.fillRect(w / 2 - 1.5, y * h, 3, 3);
      g.fillStyle = '#eee'; g.fillRect(w / 2 - 1, y * h, 2, 1);
    }
  }
  // Pickets with clipped corners and a shallow arch, on two rails.
  g.fillStyle = '#988e80';
  for (const y of [70, 257]) g.fillRect(0, y, 512, 16);
  for (let j = 0; j < 16; j++) {
    const top = 5 + 21 * Math.pow((j - 7.5) / 7.5, 2);
    g.save(); g.translate(j * 32 + 4, top);
    g.beginPath(); g.moveTo(0, 6); g.lineTo(6, 0); g.lineTo(18, 0); g.lineTo(24, 6);
    g.lineTo(24, 310); g.lineTo(0, 310); g.clip();
    board(24, 314 - top, j); g.restore();
  }
  // Horizontal boards, spaced to let light through.
  for (let j = 0; j < 8; j++) {
    g.save(); g.translate(0, 355 + j * 39); g.rotate(-Math.PI / 2);
    board(31, 512, j + 20, true); g.restore();
  }
  // Painted iron bars with collars and a row of rings between the top rails.
  g.fillStyle = '#ddd'; g.strokeStyle = '#ccc'; g.lineWidth = 4;
  for (const y of [668, 705, 920]) g.fillRect(0, y, 512, 9);
  for (let j = 0; j < 16; j++) {
    const x = j * 32;
    g.fillStyle = '#ccc'; g.fillRect(x - 3, 650, 6, 300);
    g.fillStyle = '#fff'; g.fillRect(x - 3, 650, 2, 300);
    g.fillRect(x - 5, 659, 10, 5);
    g.beginPath(); g.arc(x + 16, 691, 13, 0, Math.PI * 2); g.stroke();
  }
  // The foot of each panel darkens towards the ground.
  g.globalCompositeOperation = 'source-atop';
  for (let y = 320; y <= 960; y += 320) {
    const wash = g.createLinearGradient(0, y - 110, 0, y);
    wash.addColorStop(0, 'rgba(42,36,26,0)'); wash.addColorStop(1, 'rgba(42,36,26,0.36)');
    g.fillStyle = wash; g.fillRect(0, y - 110, 512, 110);
  }
  return toTex(cv, true, false);
}

async function lmFences(K) {
  // The bays by tiles of 800 m: culled one by one, and batched (src/render/batch.js) as the yards of
  // src/landmarks/gardens.js are, so the two share the batched program of this material.
  const G = K.plain, BAYS = new Map();
  const baysAt = (x, z) => { const k = Math.floor(x / 800) * 4096 + Math.floor(z / 800); let b = BAYS.get(k); if (!b) BAYS.set(k, b = new LMB()); return b; };
  for (const [id, ax, az, bx, bz, side] of window.FENCES) {
    if (due()) await pause();
    const length = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / length, tz = (bz - az) / length;
    const count = Math.round(length / 2.5), w = length / count;
    const kind = Math.floor(rnd(id, 1) * 3), iron = kind === 2;
    const colour = pick(iron ? IRON : WOOD, id, 2), pier = pick(STONE, id, 3);
    const h = [1.32, 1.52, 1.43][kind] + rnd(id, 4) * 0.16;
    const top = 1 - kind / 3, bottom = top - 1 / 3;
    const uv = [0, bottom, 1, bottom, 1, top, 0, top];
    let x = ax, z = az;
    for (let i = 0; i <= count; i++) {
      const end = i === 0 || i === count, r = end ? 0.115 : iron ? 0.05 : 0.065;
      if (i || side !== 1) {   // a continuous return starts on the last post of the street fence
        const post = end ? pier : sh(colour, 0.76);
        box(G, x, z, tx, tz, r, r, BASE, h + 0.055, post);
        if (end) box(G, x, z, tx, tz, r + 0.026, r + 0.026, h + 0.055, h + 0.12, sh(pier, 0.76));
      }
      if (i === count) break;
      const u = ax + tx * w * (i + 1), v = az + tz * w * (i + 1);
      const foot = iron ? 0.11 : 0.055;
      if (iron) box(G, (x + u) / 2, (z + v) / 2, tx, tz, w / 2, 0.075, BASE, 0.17, sh(pier, 0.85));
      baysAt(x, z).q([x, foot, z], [u, foot, v], [u, h, v], [x, h, z], [tz, 0, -tx], uv, colour);
      // One finite-height collision per bay follows the terrain under the posts.
      const k = COL.s.length / 6;
      COL.add(x, z, u, v, 0.09, FENCE_TAG);
      wallTopSet(k, k + 1, terrainH((x + u) / 2, (z + v) / 2) + h);
      x = u; z = v;
    }
    // Three paving slabs cross the opening between the corner and the first side post.
    if (side === 2) {
      const cx = ax - tx * ENTRY_WIDTH / 2, cz = az - tz * ENTRY_WIDTH / 2;
      // The grass depth grid lies 20 cm below the drawn surface (ground.js, TOP_CLEAR).
      const level = Math.max(-0.35, groundSurf(cx, cz) - terrainH(cx, cz) - 0.1);
      for (const s of [-0.64, 0, 0.64])
        box(G, cx - tz * s, cz + tx * s, tx, tz, 0.58, 0.3, BASE, level, sh(pier, 0.68 + s * 0.04));
    }
    // A letter box on the street face of one gatepost.
    if (!side && rnd(id, 5) < 0.65) {
      const paint = pick(MAIL, id, 6);
      box(G, ax + tz * 0.17, az - tx * 0.17, tx, tz, 0.17, 0.06, 0.89, 1.2, paint);
      box(G, ax + tz * 0.235, az - tx * 0.235, tx, tz, 0.13, 0.01, 1.11, 1.14, SLOT);
      box(G, ax + tz * 0.18, az - tx * 0.18, tx, tz, 0.19, 0.08, 1.2, 1.23, sh(paint, 1.2));
    }
  }
  const mat = lmStd({ map: panels(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.82 }, 'garden-fences');
  for (const b of BAYS.values()) b.mesh(mat);
}

export { ENTRY_WIDTH, FENCE_TAG, lmFences };
