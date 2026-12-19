import * as THREE from 'three';
import { box } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { STATE } from '../core/state.js';
import { hb, rnd, sh } from '../core/util.js';
import { wallTopSet } from '../buildings/roofs.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { COL } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { LMB } from './core.js';
import { lmStd } from './index.js';

/* The fences and walls of the industrial grounds, from OpenStreetMap through tools/yards.js --industry
   (tools/industry-fences.js): YARDS.works [kind, height, points] and YARDS.workGates [x, z, ux, uz, width, type].
   Kinds as on the street photos: concrete panels between posts, brick walls with piers, profiled sheet, chain-link
   with barbed wire on arms, steel bars. One atlas, five rows over a white strip for the posts and the piers; tiles of
   TILE metres, drawn as far as the garden fences (worksLod, from updateLod in post.js). Each bay and post collides
   with the body and the cars up to its own top over the ground; the openings at gates, roads, paths and sidings
   are clear, with a pier on each side and the leaves of a gate rolled back beside the fence.
   The fences round the school grounds (tools/school-fences.js) are drawn the same way: YARDS.schoolWorks
   [kind, height, points, colour] and YARDS.schoolGates [x, z, ux, uz, width, type, colour, height], kinds weld (welded
   wire panels), bars and chain (chain-link without the barbed wire), in the colour of the photos; the mesh, the bars
   and the panels are painted white in the atlas and take their colour from the vertices. */
const TILE = 400, ROWS = ['panel', 'brick', 'sheet', 'mesh', 'bars', 'weld'], RH = 192, AH = 1280, WHITE_V = 0.5 / AH;
const SPAN = { panel: 3, brick: 4, sheet: 2.5, mesh: 2.6, bars: 2.5, weld: 2.5 };   // metres between posts, and of one texture repeat
const WORKS_TAG = 14;   // COL tag
const BASE = -0.5;
const WHITE = [255, 255, 255];
const CONC = hb('#9d9a93'), BRICK = hb('#8e4a36'), STEEL = hb('#59605f'), WIRE = hb('#6f7475'), STRIPE = hb('#c9b13a');
// the colour of the white rows when the entry gives none: the industrial chain-link and bars
const TINT = { mesh: hb('#9aa0a2'), bars: hb('#4c5551'), weld: hb('#2f5d3a') };

function atlas() {
  const cv = mkCanvas(512, AH), g = cv.getContext('2d');
  const row = k => { g.save(); g.translate(0, k * RH); g.beginPath(); g.rect(0, 0, 512, RH); g.clip(); };
  // concrete panel: a frame and the rows of shallow rhombs of the standard fence panel, weathered at the foot
  row(0);
  g.fillStyle = '#a7a49d'; g.fillRect(0, 0, 512, RH);
  for (let y = 18; y < RH - 34; y += 20) for (let x = 14 + (y / 20 % 2) * 14; x < 500; x += 28) {
    g.fillStyle = '#cdcac3'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 12, y + 9); g.lineTo(x, y + 18); g.lineTo(x - 12, y + 9); g.fill();
    g.fillStyle = '#74716a'; g.beginPath(); g.moveTo(x, y + 18); g.lineTo(x + 12, y + 9); g.lineTo(x + 9, y + 9); g.lineTo(x, y + 15); g.fill();
  }
  g.fillStyle = '#97948d'; g.fillRect(0, RH - 34, 512, 34); g.fillRect(0, 0, 512, 8);
  for (let k = 0; k < 140; k++) { g.fillStyle = `rgba(60,55,45,${0.05 + 0.1 * rnd(k, 1)})`; g.fillRect(512 * rnd(k, 2), RH * (0.4 + 0.6 * rnd(k, 3)), 2 + 5 * rnd(k, 4), 4 + 30 * rnd(k, 5)); }
  g.restore();
  // brick, in stretcher bond, under a darker coping
  row(1);
  g.fillStyle = '#b8ab98'; g.fillRect(0, 0, 512, RH);
  for (let y = 10, j = 0; y < RH; y += 12, j++) for (let x = (j % 2) * -16; x < 512; x += 32) {
    const v = rnd(j * 41 + x, 6); g.fillStyle = `rgb(${150 + 40 * v | 0},${72 + 22 * v | 0},${52 + 14 * v | 0})`; g.fillRect(x + 1, y + 1, 30, 10);
  }
  g.fillStyle = '#6d6a64'; g.fillRect(0, 0, 512, 10);
  g.restore();
  // profiled sheet: trapezoid ribs, painted green, rusty streaks
  row(2);
  for (let x = 0; x < 512; x += 32) {
    g.fillStyle = '#4f6e55'; g.fillRect(x, 0, 32, RH); g.fillStyle = '#6a8a6f'; g.fillRect(x + 4, 0, 10, RH); g.fillStyle = '#3c5541'; g.fillRect(x + 14, 0, 3, RH);
  }
  for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(120,70,40,0.18)'; g.fillRect(512 * rnd(k, 7), 0, 2, RH * rnd(k, 8)); }
  g.restore();
  // chain-link: a diamond mesh, cut out; the line wires top and bottom
  row(3);
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (let x = -RH; x < 512 + RH; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + RH, RH); g.stroke(); g.beginPath(); g.moveTo(x + RH, 0); g.lineTo(x, RH); g.stroke(); }
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 2, 512, 4); g.fillRect(0, RH - 6, 512, 4);
  g.restore();
  // steel bars between three rails, cut out
  row(4);
  g.fillStyle = '#fff';
  for (const y of [4, 92, RH - 12]) g.fillRect(0, y, 512, 8);
  for (let x = 6; x < 512; x += 21) g.fillRect(x, 0, 6, RH);
  g.restore();
  // welded wire panel: vertical wires 50 mm apart, horizontal ones every 200 mm, two V-bends for stiffness
  row(5);
  g.fillStyle = '#fff';
  for (let x = 2; x < 512; x += 10) g.fillRect(x, 0, 5, RH);   // thicker than true, so that the mipmaps keep it
  for (let y = 3; y < RH; y += 27) g.fillRect(0, y, 512, 4);
  for (const y of [58, 139]) for (let x = 0; x < 512; x += 10) { g.fillRect(x, y - 2, 4, 3); g.fillRect(x + 2, y + 3, 3, 3); }
  g.fillStyle = '#d6d6d6'; g.fillRect(0, RH - 4, 512, 4);
  g.restore();
  g.fillStyle = '#fff'; g.fillRect(0, 6 * RH, 512, AH - 6 * RH);
  const t = toTex(cv, true, false); t.wrapS = THREE.RepeatWrapping; return t;
}

const TILES = new Map();
const tileOf = (x, z) => {
  const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = (i + 2000) * 4096 + j + 2000;
  let t = TILES.get(k); if (!t) TILES.set(k, t = { x0: i * TILE, z0: j * TILE, b: new LMB(), m: null, on: true });
  return t.b;
};
// shows the tiles nearer than r to the eye at (x, z), h above the ground (counted half)
function worksLod(x, z, h, r) {
  for (const t of TILES.values()) {
    if (!t.m) continue;
    const dx = Math.max(t.x0 - x, 0, x - t.x0 - TILE), dz = Math.max(t.z0 - z, 0, z - t.z0 - TILE), on = Math.hypot(dx, dz, h * 0.5) < r;
    if (on !== t.on) { t.on = on; t.m.visible = on; STATE.shadowDirty = true; }
  }
}
const plain = T => ({
  vert(x, y, z, nx, ny, nz, c) { const k = T.p.length / 3; T.p.push(x, y, z); T.n.push(nx, ny, nz); T.t.push(0.5, WHITE_V); T.c.push(c[0] / 255, c[1] / 255, c[2] / 255); T.l.push(0); return k; },
  tri(a, b, c) { T.i.push(a, b, c); }
});
const solid = (x0, z0, x1, z1, r, top) => { const k = COL.s.length / 6; COL.add(x0, z0, x1, z1, r, WORKS_TAG); wallTopSet(k, k + 1, terrainH((x0 + x1) / 2, (z0 + z1) / 2) + top); };

async function lmWorks() {
  const Y = window.YARDS; if (!Y?.works?.length && !Y?.schoolWorks?.length) return;
  for (const [kind0, h, pts, colour] of (Y.works || []).concat(Y.schoolWorks || [])) {
    if (due()) await pause();
    const kind = kind0 === 'chain' ? 'mesh' : kind0;   // chain: the school chain-link, without the barbed wire
    const row = ROWS.indexOf(kind), top = 1 - row * RH / AH, bottom = top - RH / AH, span = SPAN[kind];
    const tint = colour ? hb(colour) : TINT[kind] || WHITE;
    const post = kind === 'brick' ? sh(BRICK, 0.9) : kind === 'panel' ? CONC : colour ? sh(tint, 0.85) : STEEL;
    const foot = kind === 'panel' || kind === 'brick' ? BASE : kind === 'sheet' ? 0.05 : 0.08;
    const wire = kind0 === 'mesh';
    let u = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, n = Math.max(1, Math.round(L / span)), w = L / n;
      const T = tileOf(ax, az), G = plain(T);
      for (let j = 0; j < n; j++) {
        const x0 = ax + tx * w * j, z0 = az + tz * w * j, x1 = x0 + tx * w, z1 = z0 + tz * w, u1 = u + w / span;
        T.q([x0, foot, z0], [x1, foot, z1], [x1, h, z1], [x0, h, z0], [tz, 0, -tx], [u, bottom, u1, bottom, u1, top, u, top], tint);
        solid(x0, z0, x1, z1, kind === 'brick' ? 0.2 : 0.1, h);
        u = u1;
        // the post at the start of the bay, a pier for brick, and the arm with the barbed wire of chain-link
        const r = kind === 'brick' ? 0.25 : kind === 'panel' ? 0.13 : kind === 'weld' ? 0.04 : 0.05, ph = kind === 'panel' ? h + 0.1 : kind === 'brick' ? h + 0.15 : h + 0.05;
        box(G, x0, z0, tx, tz, r, r, BASE, ph, post);
        if (kind === 'brick') box(G, x0, z0, tx, tz, r + 0.04, r + 0.04, ph, ph + 0.08, hb('#6d6a64'));
        if (wire) box(G, x0 + tz * 0.2, z0 - tx * 0.2, tx, tz, 0.025, 0.24, h + 0.25, h + 0.3, STEEL);
      }
      if (i + 4 >= pts.length) {   // the end post
        const r = kind === 'brick' ? 0.25 : kind === 'panel' ? 0.13 : 0.05;
        box(G, bx, bz, tx, tz, r, r, BASE, h + 0.1, post);
      }
      if (wire) for (const k of [1, 2, 3]) box(G, (ax + bx) / 2 + tz * 0.13 * k, (az + bz) / 2 - tx * 0.13 * k, tx, tz, L / 2, 0.006, h + 0.07 * k, h + 0.07 * k + 0.012, WIRE, false);
      if (kind === 'brick') box(G, (ax + bx) / 2, (az + bz) / 2, tx, tz, L / 2, 0.16, h, h + 0.06, hb('#6d6a64'));
    }
  }
  // the openings: a pier each side; a vehicle gate's leaf rolled back along the fence, a lift gate's arm up
  // the gates of the schools: steel posts and leaves of bars in the colour of their fence, as high
  const school = (Y.schoolGates || []).map(([x, z, tx, tz, w, type, colour, h]) => [x, z, tx, tz, w, type, hb(colour), h]);
  for (const [x, z, tx, tz, w, type, colour, fh] of (Y.workGates || []).concat(school)) {
    const T = tileOf(x, z), G = plain(T), hw = w / 2, pr = colour ? 0.06 : 0.15, ph = colour ? fh + 0.15 : 2.3, lh = colour ? fh : 2.0;
    if (type === 3) continue;   // a siding: the line just ends
    for (const s of [-1, 1]) { const px = x + tx * (hw + pr) * s, pz = z + tz * (hw + pr) * s; box(G, px, pz, tx, tz, pr, pr, BASE, ph, colour ? sh(colour, 0.8) : CONC); solid(px, pz, px, pz, pr, ph); }
    if (type === 0) {   // a sliding leaf of bars, parked 0.3 m in front of the fence beyond the right pier
      const cx = x + tx * (hw + 0.3 + hw) - tz * 0.3, cz = z + tz * (hw + 0.3 + hw) + tx * 0.3;
      T.q([cx - tx * hw, 0.12, cz - tz * hw], [cx + tx * hw, 0.12, cz + tz * hw], [cx + tx * hw, lh, cz + tz * hw], [cx - tx * hw, lh, cz - tz * hw], [tz, 0, -tx],
        [0, 1 - 5 * RH / AH, w / 2.5, 1 - 5 * RH / AH, w / 2.5, 1 - 4 * RH / AH, 0, 1 - 4 * RH / AH], colour || TINT.bars);
      box(G, cx, cz, tx, tz, hw, 0.04, 0.05, 0.15, colour || STEEL);
      solid(cx - tx * hw, cz - tz * hw, cx + tx * hw, cz + tz * hw, 0.06, lh);
    } else if (type === 2) {   // the arm of a lift gate, raised
      box(G, x - tx * (hw - 0.2), z - tz * (hw - 0.2), tx, tz, 0.25, 0.2, BASE, 1.0, STRIPE);
      for (let k = 0; k < 6; k++) box(G, x - tx * (hw - 0.2), z - tz * (hw - 0.2), tx, tz, 0.04, 0.04, 1.0 + k * 0.6, 1.6 + k * 0.6, k % 2 ? WHITE : hb('#c23a2e'));
    }
  }
  const mat = lmStd({ map: atlas(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.85 }, 'works-fences');
  for (const t of TILES.values()) { t.m = t.b.mesh(mat); t.b = null; if (t.m) t.m.name = 'works'; }
}

// an OSM wall (citydata.js, line class 12) that is one of these fences: streets.js leaves it to us
function worksSkipLine(cls, pts) {
  if (cls !== 12) return false;
  const k = (pts.length >> 2) << 1;
  return onWorks(pts[k], pts[k + 1], window.YARDS?.works) || onWorks(pts[k], pts[k + 1], window.YARDS?.schoolWorks);
}
// is (x, z) on one of the fences W (within 1 m)? schools.js keeps the OSM fences of the school grounds that we draw
function onWorks(x, z, W) {
  if (!W) return false;
  for (const [, , p] of W) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 1) return true;
  }
  return false;
}

export { WORKS_TAG, lmWorks, onWorks, worksLod, worksSkipLine };
