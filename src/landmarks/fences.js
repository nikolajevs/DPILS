import * as THREE from 'three';
import { box } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { PB, hb, pick, rnd, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { wallTopSet } from '../buildings/roofs.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { COL } from '../world/data.js';
import { groundSurf } from '../world/ground.js';
import { terrainH } from '../world/terrain.js';
import { lazyLod } from './lazy-tiles.js';
import { LMB } from './core.js';
import { lmStd } from './index.js';
import { GATE, gatePlan } from './fence-gates.mjs';

// Front gardens, from tools/fences.mjs. Street and side panels of the same house share
// their finish and corner posts, its gate between the neighbours too. One cutout atlas for all three kinds,
// with a white strip at its foot for the posts, piers, plinths and frames: the whole fence of a house is in one
// tile mesh of TILE metres, drawn as far as the far things of the yards (fencesLod, from updateLod in post.js).
const WOOD = PB(['#b28b60', '#996544', '#8e9883', '#874533', '#d2c4a4', '#856149', '#809393']);
const IRON = PB(['#4d595b', '#40594c', '#574942', '#41484f']);
const STONE = PB(['#a9a599', '#b6a384', '#a8a39c']);
const MAIL = PB(['#384a40', '#844132', '#44515d']);
const SLOT = hb('#232321'), FENCE_TAG = 8;   // COL tag, also used to skip old runs in tools/fences.mjs
const GATE_TAG = 9;   // COL tag of the gate leaves and posts: a gravel drive of tools/gardens-page.mjs runs through a gate
const LATCH = hb('#2a2a28');
const ENTRY_WIDTH = 2.2;   // between post centres, including the paved threshold
const BASE = -0.5;         // extend through the depth grid beneath the grass on slopes
const ROW = 320, ATLAS_H = 1024;   // three rows of panels over a white strip of 64 px (the bottom row of every mip level)
const WHITE_V = 0.5 / ATLAS_H, TILE = 400;

function panels() {
  const cv = mkCanvas(512, ATLAS_H), g = cv.getContext('2d');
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
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fff'; g.fillRect(0, 3 * ROW, 512, ATLAS_H - 3 * ROW);
  return toTex(cv, true, false);
}

// the tiles: { x0, z0, s, recs: the runs and gates in it, m: the mesh while built } — drawn near the eye only
// (lazy-tiles.js): the load sets up the walk of every fence, a tile draws its fences when the eye comes near
const TILES = new Map(), LIST = [];
const tileOf = (x, z) => {
  const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = (i + 2000) * 4096 + j + 2000;
  let t = TILES.get(k); if (!t) { TILES.set(k, t = { x0: i * TILE, z0: j * TILE, s: TILE, recs: [], m: null }); LIST.push(t); }
  return t;
};
let buildTile = null;
// draws and shows the tiles nearer than r to the eye at (x, z), h above the ground (counted half)
function fencesLod(x, z, h, r) { if (buildTile) lazyLod(LIST, x, z, h, r, buildTile); }
// box() and polyA() of the plain geometry, drawn into a tile on the white strip of the atlas
const plain = T => ({
  vert(x, y, z, nx, ny, nz, c) { if (STATE.GBC) y += STATE.GBC(x, y, z); const k = T.p.length / 3; T.p.push(x, y, z); T.n.push(nx, ny, nz); T.t.push(0.5, WHITE_V); T.c.push(c[0] / 255, c[1] / 255, c[2] / 255); T.l.push(0); return k; },
  tri(a, b, c) { T.i.push(a, b, c); }
});

async function lmFences() {
  // The tiles are culled one by one, and batched (src/render/batch.js) as the yards of src/landmarks/gardens.js
  // are, so the two share the batched program of this material. T: the tile of the fence being drawn, G: its plain.
  let T = null, G = null;
  // The finish of one house: pickets, boards or iron bars, the paint, the piers and the height.
  const finish = id => {
    const kind = Math.floor(rnd(id, 1) * 3), iron = kind === 2;
    const top = 1 - kind * ROW / ATLAS_H, bottom = top - ROW / ATLAS_H;
    return { kind, iron, top, bottom, colour: pick(iron ? IRON : WOOD, id, 2), pier: pick(STONE, id, 3), h: [1.32, 1.52, 1.43][kind] + rnd(id, 4) * 0.16 };
  };
  const pierAt = (x, z, tx, tz, f) => {
    box(G, x, z, tx, tz, 0.115, 0.115, BASE, f.h + 0.055, f.pier);
    box(G, x, z, tx, tz, 0.141, 0.141, f.h + 0.055, f.h + 0.12, sh(f.pier, 0.76));
  };
  let walk = true;   // the load: the walk only, nothing drawn (T, G: sinks); a tile drawn later: no walk
  const SINK_T = { q() {} }, SINK_G = { vert() { return 0; }, tri() {} };
  const solid = (x0, z0, x1, z1, r, top, tag) => { if (!walk) return; const k = COL.s.length / 6; COL.add(x0, z0, x1, z1, r, tag); wallTopSet(k, k + 1, terrainH((x0 + x1) / 2, (z0 + z1) / 2) + top); };
  const mailed = new Set(), MAIL_AT = new Set();   // the runs with the letter box of their house (the first street run of it)
  const draw = g => {
    const [id, ax, az, bx, bz, side] = g;
    if (side === GATE) { gate(g); return; }
    const length = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / length, tz = (bz - az) / length;
    const count = Math.round(length / 2.5), w = length / count;
    const { iron, colour, pier, h, top, bottom } = finish(id);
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
      T.q([x, foot, z], [u, foot, v], [u, h, v], [x, h, z], [tz, 0, -tx], uv, colour);
      // One finite-height collision per bay follows the terrain under the posts.
      solid(x, z, u, v, 0.09, h, FENCE_TAG);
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
    // A letter box on the street face of one gatepost, one to a house.
    if (MAIL_AT.has(g)) {
      const paint = pick(MAIL, id, 6);
      box(G, ax + tz * 0.17, az - tx * 0.17, tx, tz, 0.17, 0.06, 0.89, 1.2, paint);
      box(G, ax + tz * 0.235, az - tx * 0.235, tx, tz, 0.13, 0.01, 1.11, 1.14, SLOT);
      box(G, ax + tz * 0.18, az - tx * 0.18, tx, tz, 0.19, 0.08, 1.2, 1.23, sh(paint, 1.2));
    }
  };
  // A gate in the finish of its house between the end posts of two street runs (src/landmarks/fence-gates.mjs):
  // a pier between the gate and its wicket, and leaves of the same infill in a frame, shut or turned into the yard.
  function gate(g) {
    const f = finish(g[0]), { tx, tz, posts, leaves } = gatePlan(g), lh = f.h + 0.04, frame = f.iron ? sh(f.colour, 0.9) : sh(f.colour, 0.78);
    for (const [x, z] of posts) { pierAt(x, z, tx, tz, f); solid(x, z, x, z, 0.12, f.h, GATE_TAG); }
    for (const [hx, hz, ex, ez, wicket] of leaves) {
      const L = Math.hypot(ex - hx, ez - hz), ux = (ex - hx) / L, uz = (ez - hz) / L, mx = (hx + ex) / 2, mz = (hz + ez) / 2;
      const foot = f.iron ? 0.13 : 0.1, span = Math.min(1, L / 2.5), uv = [0, f.bottom, span, f.bottom, span, f.top, 0, f.top];
      T.q([hx, foot, hz], [ex, foot, ez], [ex, lh, ez], [hx, lh, hz], [uz, 0, -ux], uv, f.colour);
      // the frame: two stiles and a rail top and bottom, on the yard face of a wooden leaf
      const back = f.iron ? 0 : 0.035, bx = -uz * back, bz = ux * back;
      for (const s of [0.035, L - 0.035]) box(G, hx + ux * s + bx, hz + uz * s + bz, ux, uz, 0.035, 0.025, foot - 0.02, lh, frame);
      for (const y of f.iron ? [foot, lh - 0.05] : [0.24, lh - 0.22]) box(G, mx + bx, mz + bz, ux, uz, L / 2 - 0.03, 0.022, y, y + 0.06, frame);
      // the hinges on the post side and a latch or handle at the free end
      for (const y of [0.32, lh - 0.3]) box(G, hx + ux * 0.07, hz + uz * 0.07, ux, uz, 0.08, 0.035, y, y + 0.035, LATCH);
      box(G, ex - ux * 0.09, ez - uz * 0.09, ux, uz, 0.025, 0.06, wicket ? 1.0 : 1.05, wicket ? 1.12 : 1.13, LATCH);
      solid(hx, hz, ex, ez, 0.06, lh, GATE_TAG);
    }
  }
  // the load: the walk of every fence, the fence noted in its tile; drawn later (fencesLod)
  T = SINK_T; G = SINK_G;
  for (const g of window.FENCES) {
    if (due()) await pause();
    const [id, ax, az, , , side] = g;
    if (side !== GATE && !side && !mailed.has(id) && rnd(id, 5) < 0.65) { mailed.add(id); MAIL_AT.add(g); }
    draw(g); tileOf(ax, az).recs.push(g);
  }
  walk = false;
  const mat = lmStd({ map: panels(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.82 }, 'garden-fences');
  buildTile = (t, until) => {   // on from where it stopped (t.k) until the time is up (lazy-tiles.js)
    if (!t.b) { t.b = new LMB(); t.k = 0; }
    T = t.b; G = plain(t.b);
    try { while (t.k < t.recs.length) { draw(t.recs[t.k++]); if ((t.k & 7) === 0 && t.k < t.recs.length && performance.now() > until) return undefined; } } finally { T = SINK_T; G = SINK_G; }
    const m = t.b.mesh(mat); t.b = null; if (m) m.name = 'fences'; return m;
  };
}

export { ENTRY_WIDTH, FENCE_TAG, GATE_TAG, fencesLod, lmFences };
