import * as THREE from 'three';
import { box } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { SegGrid } from '../core/seg-grid.mjs';
import { hb, rnd, sh } from '../core/util.js';
import { wallTopSet } from '../buildings/roofs.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { COL } from '../world/data.js';
import { WORKS_TAG } from '../world/climb-tags.mjs';
import { addBay, bayMarks } from '../world/fence-fall.js';
import { terrainH } from '../world/terrain.js';
import { LMB } from './core.js';
import { lmStd } from './index.js';
import { PIECE, lazyLod, lmSpeck } from './lazy-tiles.js';
import { onDepoWall } from './depo-plan.mjs';
import { onKsWall } from './ksenukai-plan.mjs';
import { COVERED, MASONRY, onWorks, wallCover, worksGate } from './works-plan.mjs';

/* The fences and walls of the industrial grounds, from OpenStreetMap through tools/yards.js --industry
   (tools/industry-fences.js): YARDS.works [kind, height, points, colour, pier, plinth] and YARDS.workGates
   [x, z, ux, uz, width, type]. Kinds as on the street photos: concrete panels between posts, brick walls with piers,
   profiled sheet, chain-link with barbed wire on arms, steel bars. Each bay and post collides with the body and the
   cars up to its own top over the ground; the openings at gates, roads, paths and sidings are clear, with a pier on
   each side and the leaves of a gate rolled back beside the fence.
   The fences round the school grounds (tools/school-fences.js) are drawn the same way: YARDS.schoolWorks
   [kind, height, points, colour, pier, plinth] and YARDS.schoolGates [x, z, ux, uz, width, type, colour, height], kinds weld (welded
   wire panels), bars and chain (chain-link without the barbed wire), in the colour of the photos.
   And the fences and walls of the rest of the city (tools/city-fences.js): YARDS.city and YARDS.cityGates
   [x, z, ux, uz, width, type, colour, height, kind, pier], with the kinds of the photos of the city
   (tools/fence-photos.js): smooth concrete panels between pilasters (slab), cast concrete sections (euro), rendered
   walls (plaster), split-face blocks (block), rubble stone, close boards, horizontal slats, pickets, post and rail, low frames
   of steel tube (frame, set by hand: tools/school-hand.js);
   piers of brick, stone, blocks or render between the bays and a plinth under the infill where the photos show them.
   One atlas, a row to a kind over a white strip for the posts and the piers; the wire, the bars, the sheet, the
   boards, the render and the blocks are pale in it and take their colour from the vertices. Tiles of TILE metres,
   built near the eye only (src/landmarks/lazy-tiles.js, worksLod from updateLod in post.js); the walk of every bay is
   set up at the load. */
const TILE = 400;
const ROWS = ['panel', 'brick', 'sheet', 'mesh', 'bars', 'weld', 'slab', 'plaster', 'stone', 'boards', 'pickets', 'slats', 'rail', 'euro', 'block', 'frame'];
const RH = 160, AH = 2720, WHITE_V = 0.5 / AH, RV = RH / AH;   // a row of the atlas, the atlas, the white strip under the rows
// metres between posts, and of one texture repeat
const SPAN = { panel: 3, brick: 4, sheet: 2.5, mesh: 2.6, bars: 2.5, weld: 2.5, slab: 3, plaster: 4, stone: 3, boards: 2.5, pickets: 2.5, slats: 2.5, rail: 2.5, euro: 2, block: 3, frame: 2.4 };
const ROWM = 2;   // metres of wall one row of masonry shows (brick, blocks, stone, render): lower walls show its foot
const COURSED = new Set(['brick', 'block', 'stone', 'plaster']);
// WORKS_TAG (src/world/climb-tags.mjs): the COL tag of these fences, which the body climbs over however tall
const BASE = -0.5;
const WHITE = [255, 255, 255];
const CONC = hb('#9d9a93'), BRICK = hb('#8e4a36'), STEEL = hb('#59605f'), WIRE = hb('#6f7475'), STRIPE = hb('#c9b13a'), COPING = hb('#6d6a64');
// the colour of the pale rows when the entry gives none
const TINT = { mesh: hb('#9aa0a2'), bars: hb('#4c5551'), weld: hb('#2f5d3a'), sheet: hb('#668a6c'), plaster: hb('#d9d5cc'), boards: hb('#7a5a40'),
  pickets: hb('#7a5a40'), slats: hb('#7a4a32'), rail: hb('#a9aeae'), block: hb('#d8d2c2'), frame: hb('#a3a8aa') };
// the piers and plinths: the row of their material, its colour
const MAT = { brick: ['brick', null], stone: ['stone', null], block: ['block', '#b9b4aa'], plaster: ['plaster', '#d9d5cc'] };

// the rows of the atlas, each painted into 512 × RH px (src/landmarks/fences.js paints some of them into its own atlas,
// at its own row height: paintRow)
const noise = (g, k0, n, a, light = 0.5) => { for (let k = 0; k < n; k++) { const v = rnd(k0 + k, 1) < light; g.fillStyle = v ? `rgba(255,255,255,${a})` : `rgba(40,36,30,${a})`; g.fillRect(512 * rnd(k0 + k, 2), RH * rnd(k0 + k, 3), 1 + 2 * rnd(k0 + k, 4), 1 + 2 * rnd(k0 + k, 5)); } };
const PAINT = {
  // concrete panel: a frame and the rows of shallow rhombs of the standard fence panel, weathered at the foot
  panel(g) {
    g.fillStyle = '#a7a49d'; g.fillRect(0, 0, 512, RH);
    for (let y = 15, j = 0; y < RH - 28; y += 17, j++) for (let x = 14 + (j % 2) * 14; x < 500; x += 28) {
      g.fillStyle = '#cdcac3'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 12, y + 7.5); g.lineTo(x, y + 15); g.lineTo(x - 12, y + 7.5); g.fill();
      g.fillStyle = '#74716a'; g.beginPath(); g.moveTo(x, y + 15); g.lineTo(x + 12, y + 7.5); g.lineTo(x + 9, y + 7.5); g.lineTo(x, y + 12.5); g.fill();
    }
    g.fillStyle = '#97948d'; g.fillRect(0, RH - 28, 512, 28); g.fillRect(0, 0, 512, 7);
    for (let k = 0; k < 140; k++) { g.fillStyle = `rgba(60,55,45,${0.05 + 0.1 * rnd(k, 1)})`; g.fillRect(512 * rnd(k, 2), RH * (0.4 + 0.6 * rnd(k, 3)), 2 + 5 * rnd(k, 4), 4 + 25 * rnd(k, 5)); }
  },
  // brick, in stretcher bond, under a darker coping
  brick(g) {
    g.fillStyle = '#b8ab98'; g.fillRect(0, 0, 512, RH);
    for (let y = 8, j = 0; y < RH; y += 10, j++) for (let x = (j % 2) * -16; x < 512; x += 32) {
      const v = rnd(j * 41 + x, 6); g.fillStyle = `rgb(${150 + 40 * v | 0},${72 + 22 * v | 0},${52 + 14 * v | 0})`; g.fillRect(x + 1, y + 1, 30, 8);
    }
    g.fillStyle = '#6d6a64'; g.fillRect(0, 0, 512, 8);
  },
  // profiled sheet: trapezoid ribs, pale (painted by the vertices), streaks
  sheet(g) {
    for (let x = 0; x < 512; x += 32) {
      g.fillStyle = '#d8d8d8'; g.fillRect(x, 0, 32, RH); g.fillStyle = '#fafafa'; g.fillRect(x + 4, 0, 10, RH); g.fillStyle = '#9a9a9a'; g.fillRect(x + 14, 0, 3, RH); g.fillStyle = '#c4c4c4'; g.fillRect(x + 1, 0, 3, RH);
    }
    for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(80,60,45,0.13)'; g.fillRect(512 * rnd(k, 7), 0, 2, RH * rnd(k, 8)); }
    g.fillStyle = 'rgba(40,35,30,0.18)'; g.fillRect(0, RH - 10, 512, 10);
  },
  // chain-link: a diamond mesh, cut out; the line wires top and bottom
  mesh(g) {
    g.strokeStyle = '#fff'; g.lineWidth = 3;
    for (let x = -RH; x < 512 + RH; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + RH, RH); g.stroke(); g.beginPath(); g.moveTo(x + RH, 0); g.lineTo(x, RH); g.stroke(); }
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 2, 512, 4); g.fillRect(0, RH - 6, 512, 4);
  },
  // steel bars between three rails, cut out
  bars(g) {
    g.fillStyle = '#fff';
    for (const y of [4, 76, RH - 12]) g.fillRect(0, y, 512, 8);
    for (let x = 6; x < 512; x += 21) g.fillRect(x, 0, 6, RH);
  },
  // welded wire panel: vertical wires 50 mm apart, horizontal ones every 200 mm, two V-bends for stiffness
  weld(g) {
    g.fillStyle = '#fff';
    for (let x = 2; x < 512; x += 10) g.fillRect(x, 0, 5, RH);   // thicker than true, so that the mipmaps keep it
    for (let y = 3; y < RH; y += 22) g.fillRect(0, y, 512, 4);
    for (const y of [48, 116]) for (let x = 0; x < 512; x += 10) { g.fillRect(x, y - 2, 4, 3); g.fillRect(x + 2, y + 3, 3, 3); }
    g.fillStyle = '#d6d6d6'; g.fillRect(0, RH - 4, 512, 4);
  },
  // smooth concrete panels, two to a bay one over the other, the joint at the post, stains from the top and the foot
  slab(g) {
    g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, 512, RH);
    noise(g, 1000, 900, 0.09);
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(70,64,54,${0.04 + 0.08 * rnd(k, 11)})`; g.fillRect(512 * rnd(k, 12), 0, 2 + 6 * rnd(k, 13), RH * (0.15 + 0.5 * rnd(k, 14))); }
    for (let k = 0; k < 18; k++) { g.fillStyle = `rgba(80,86,60,${0.06 + 0.06 * rnd(k, 15)})`; g.beginPath(); g.ellipse(512 * rnd(k, 16), RH * (0.6 + 0.4 * rnd(k, 17)), 6 + 20 * rnd(k, 18), 3 + 8 * rnd(k, 19), 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(50,46,40,0.22)'; g.fillRect(0, RH - 16, 512, 16);
    g.fillStyle = '#7d7a73'; g.fillRect(0, RH * 0.5 - 1, 512, 2); g.fillRect(0, 0, 3, RH);
    g.fillStyle = '#d2cfc8'; g.fillRect(0, RH * 0.5 + 1, 512, 1); g.fillRect(0, 0, 512, 2);
  },
  // render: pale, the shadow of the coping at the top, splashes at the foot, patches and cracks
  plaster(g) {
    g.fillStyle = '#f1efea'; g.fillRect(0, 0, 512, RH);
    noise(g, 2000, 1400, 0.07);
    for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(${rnd(k, 21) < 0.5 ? '255,255,255' : '70,64,54'},0.035)`; g.beginPath(); g.ellipse(512 * rnd(k, 22), RH * rnd(k, 23), 20 + 50 * rnd(k, 24), 8 + 22 * rnd(k, 25), 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(60,55,48,0.35)'; g.lineWidth = 1;
    for (let k = 0; k < 6; k++) { let x = 512 * rnd(k, 26), y = RH * rnd(k, 27); g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 6; s++) { x += (rnd(k * 9 + s, 28) - 0.5) * 14; y += 4 + 6 * rnd(k * 9 + s, 29); g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(0, 0, 512, 6);
    const dirt = g.createLinearGradient(0, RH - 30, 0, RH); dirt.addColorStop(0, 'rgba(70,62,50,0)'); dirt.addColorStop(1, 'rgba(70,62,50,0.32)');
    g.fillStyle = dirt; g.fillRect(0, RH - 30, 512, 30);
  },
  // rubble stone: rows of rounded stones in grey mortar, lit from above
  stone(g) {
    g.fillStyle = '#8f897f'; g.fillRect(0, 0, 512, RH);
    for (let y = 0, j = 0; y < RH; y += 22, j++) for (let x = -20 + 13 * (j % 3); x < 532; j++) {
      const w = 26 + 22 * rnd(j, 31), h = 17 + 6 * rnd(j, 32), v = rnd(j, 33), c = [120 + 80 * v, 114 + 72 * v, 102 + 60 * v].map(q => q | 0);
      g.fillStyle = `rgb(${c})`; g.beginPath(); g.ellipse(x + w / 2, y + 11, w / 2 - 1, h / 2, (rnd(j, 34) - 0.5) * 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(x + w / 2, y + 8, w / 2 - 5, h / 4, 0, Math.PI, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.ellipse(x + w / 2, y + 15, w / 2 - 4, h / 4, 0, 0, Math.PI); g.fill();
      x += w;
    }
  },
  // close boards, upright: pale wood, the grain, a dark joint between the boards, two rows of nails
  boards(g) {
    for (let j = 0; j < 16; j++) {
      const x = j * 32, v = 200 + 45 * rnd(j, 41) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 32, RH);
      for (let k = 0; k < 14; k++) { g.fillStyle = k % 3 ? 'rgba(40,26,17,0.09)' : 'rgba(255,255,255,0.25)'; g.fillRect(x + 2 + 28 * rnd(j * 20 + k, 42), 0, 1, RH); }
      g.fillStyle = '#fff'; g.fillRect(x, 0, 1.5, RH); g.fillStyle = '#5a554e'; g.fillRect(x + 30, 0, 2, RH);
      for (const y of [0.18, 0.8]) { g.fillStyle = '#6e685f'; g.fillRect(x + 15, y * RH, 3, 3); }
    }
    g.fillStyle = 'rgba(40,32,24,0.25)'; g.fillRect(0, RH - 12, 512, 12);
  },
  // pickets, pointed, on two rails, cut out between them
  pickets(g) {
    g.fillStyle = '#b8b2a8'; for (const y of [0.22, 0.72]) g.fillRect(0, y * RH, 512, 12);
    for (let j = 0; j < 16; j++) {
      const x = j * 32 + 5, v = 210 + 40 * rnd(j, 51) | 0;
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(x, 12); g.lineTo(x + 11, 2); g.lineTo(x + 22, 12); g.lineTo(x + 22, RH - 4); g.lineTo(x, RH - 4); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x, 12, 1.5, RH - 16); g.fillStyle = 'rgba(60,50,40,0.4)'; g.fillRect(x + 20, 12, 2, RH - 16);
    }
  },
  // horizontal slats with narrow dark gaps
  slats(g) {
    for (let j = 0; j < 8; j++) {
      const y = j * 20, v = 205 + 40 * rnd(j, 61) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 512, 18);
      for (let k = 0; k < 24; k++) { g.fillStyle = k % 3 ? 'rgba(40,26,17,0.09)' : 'rgba(255,255,255,0.25)'; g.fillRect(0, y + 1 + 16 * rnd(j * 30 + k, 62), 512, 1); }
      g.fillStyle = '#fff'; g.fillRect(0, y, 512, 1); g.fillStyle = '#3e3a35'; g.fillRect(0, y + 18, 512, 2);
    }
  },
  // post and rail: a top rail and two lower ones, round, cut out between them
  rail(g) {
    for (const [y, t] of [[4, 16], [76, 11], [128, 11]]) {
      const gr = g.createLinearGradient(0, y, 0, y + t); gr.addColorStop(0, '#d0d0d0'); gr.addColorStop(0.4, '#ffffff'); gr.addColorStop(1, '#8a8a8a');
      g.fillStyle = gr; g.fillRect(0, y, 512, t);
    }
  },
  // a low frame of square tube between two posts, held to them by a stub on either side (along the walk of Parādes iela)
  frame(g) {
    g.fillStyle = '#f4f4f4'; g.fillRect(26, 2, 460, 11); g.fillRect(26, 2, 10, 128); g.fillRect(476, 2, 10, 128); g.fillRect(0, 54, 30, 11); g.fillRect(482, 54, 30, 11);
    g.fillStyle = '#c4c4c4'; g.fillRect(26, 119, 460, 11);
  },
  // cast concrete sections ("euro fence"): four slabs one over the other, an arcade over three of stone relief
  euro(g) {
    g.fillStyle = '#c9c5bc'; g.fillRect(0, 0, 512, RH);
    for (let x = 0; x < 512; x += 32) { g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3; g.beginPath(); g.arc(x + 16, 34, 12, Math.PI, Math.PI * 2); g.stroke(); g.strokeStyle = 'rgba(60,55,45,0.35)'; g.beginPath(); g.arc(x + 16, 36, 12, Math.PI, Math.PI * 2); g.stroke(); }
    for (let s = 1, j = 0; s < 4; s++) for (let x = (s % 2) * -18; x < 512; j++) {
      const w = 26 + 20 * rnd(j, 71), y = s * 40 + 4;
      g.fillStyle = `rgba(255,255,255,${0.12 + 0.15 * rnd(j, 72)})`; g.fillRect(x + 2, y, w - 4, 3);
      g.fillStyle = `rgba(60,55,45,${0.2 + 0.15 * rnd(j, 73)})`; g.fillRect(x + 2, y + 30, w - 4, 3); g.fillRect(x + w - 3, y, 3, 33);
      x += w;
    }
    g.fillStyle = '#8d8981'; for (const y of [40, 80, 120]) g.fillRect(0, y - 1, 512, 3);
    noise(g, 3000, 700, 0.08);
    g.fillStyle = 'rgba(50,46,40,0.2)'; g.fillRect(0, RH - 12, 512, 12);
  },
  // split-face blocks in running bond, pale (coloured by the vertices)
  block(g) {
    g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, 512, RH);
    for (let y = 0, j = 0; y < RH; y += 16, j++) for (let x = (j % 2) * -33; x < 512; x += 66) {
      const v = 222 + 26 * rnd(j * 17 + x, 81) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y + 1, 64, 14);
    }
    noise(g, 4000, 2600, 0.12);
  },
};
// paints the row of a kind at y, h px high, into the 512 px wide canvas of g
function paintRow(g, kind, y, h = RH) { g.save(); g.translate(0, y); g.scale(1, h / RH); g.beginPath(); g.rect(0, 0, 512, RH); g.clip(); PAINT[kind](g); g.restore(); }

function atlas() {
  const cv = mkCanvas(512, AH), g = cv.getContext('2d');
  ROWS.forEach((kind, k) => paintRow(g, kind, k * RH));
  g.fillStyle = '#fff'; g.fillRect(0, ROWS.length * RH, 512, AH - ROWS.length * RH);
  const t = toTex(cv, true, false); t.wrapS = THREE.RepeatWrapping; t.userData.whole = true; return t;   // whole: not packed (src/render/pack-city.js)
}

const TILES = new Map(), LIST = [];
const tileOf = (x, z) => {
  const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = (i + 2000) * 4096 + j + 2000;
  let t = TILES.get(k); if (!t) { TILES.set(k, t = { x0: i * TILE, z0: j * TILE, s: TILE, recs: [], m: null }); LIST.push(t); }
  return t;
};
let buildTile = null;
// draws and shows the tiles nearer than r to the eye at (x, z), h above the ground (counted half)
function worksLod(x, z, h, r) { if (buildTile) lazyLod(LIST, x, z, h, r, buildTile); }
const plain = T => ({
  vert(x, y, z, nx, ny, nz, c) { const k = T.p.length / 3; T.p.push(x, y, z); T.n.push(nx, ny, nz); T.t.push(0.5, WHITE_V); T.c.push(c[0] / 255, c[1] / 255, c[2] / 255); T.l.push(0); return k; },
  tri(a, b, c) { T.i.push(a, b, c); }
});
const solid = (x0, z0, x1, z1, r, top) => { const k = COL.s.length / 6; COL.add(x0, z0, x1, z1, r, WORKS_TAG); wallTopSet(k, k + 1, terrainH((x0 + x1) / 2, (z0 + z1) / 2) + top); };
// the v of row k over a height y1 - y0: the whole row, or the foot of a row of masonry (its scale kept to ROWM)
const vOf = (k, y0, y1, coursed) => { const b = 1 - (k + 1) * RV; return [b, coursed ? b + Math.min(1, (y1 - y0) / ROWM) * RV : b + RV]; };
const WHITE_UV = [0.5, WHITE_V, 0.5, WHITE_V, 0.5, WHITE_V, 0.5, WHITE_V];
// a box with the texture of row k on its four sides (a pier, a plinth), its top in the colour cap
function tbox(T, cx, cz, ux, uz, ha, hb2, y0, y1, k, tint, cap) {
  const vx = -uz, vz = ux, P = (su, sv, y) => [cx + ux * su * ha + vx * sv * hb2, y, cz + uz * su * ha + vz * sv * hb2];
  const [vb, vt] = vOf(k, y0, y1, COURSED.has(ROWS[k])), span = SPAN[ROWS[k]];
  for (const [a1, b1, a2, b2, n, w] of [[-1, -1, 1, -1, [-vx, 0, -vz], 2 * ha], [1, 1, -1, 1, [vx, 0, vz], 2 * ha], [-1, 1, -1, -1, [-ux, 0, -uz], 2 * hb2], [1, -1, 1, 1, [ux, 0, uz], 2 * hb2]]) {
    const du = w / span, u0 = rnd(Math.round(cx * 10 + cz), 3);
    T.q(P(a1, b1, y0), P(a2, b2, y0), P(a2, b2, y1), P(a1, b1, y1), n, [u0, vb, u0 + du, vb, u0 + du, vt, u0, vt], tint);
  }
  T.q(P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1), [0, 1, 0], WHITE_UV, cap);
}
const material = ([m, c, rad]) => { const [r, d] = MAT[m] || MAT.plaster; const tint = c ? hb(c) : d ? hb(d) : WHITE; return { r: rad || 0.19, k: ROWS.indexOf(r), tint, cap: m === 'brick' ? COPING : m === 'stone' ? hb('#8f8a82') : sh(tint, 0.9) }; };

// how an entry [kind, height, points, colour, pier, plinth] is drawn
function lookOf([kind0, h, , colour, pier, plinth]) {
  const kind = kind0 === 'chain' ? 'mesh' : kind0, k = Math.max(0, ROWS.indexOf(kind));   // chain: chain-link without the barbed wire
  const tint = colour ? hb(colour) : TINT[kind] || WHITE, masonry = MASONRY.has(kind);
  const post = kind === 'brick' ? sh(BRICK, 0.9) : kind === 'panel' ? CONC : kind === 'slab' ? hb('#a9a69f') : kind === 'euro' ? hb('#bdb9b1')
    : masonry ? sh(tint, 0.9) : kind === 'rail' ? sh(tint, 0.9) : /^(boards|slats|pickets|sheet)$/.test(kind) ? sh(tint, 0.65) : colour ? sh(tint, 0.85) : STEEL;
  const pr = kind === 'brick' ? 0.25 : kind === 'panel' ? 0.13 : kind === 'slab' ? 0.12 : kind === 'euro' ? 0.1 : kind === 'weld' ? 0.04 : kind === 'rail' || kind === 'boards' ? 0.06 : kind === 'frame' ? 0.032 : 0.05;
  const ph = kind === 'panel' ? h + 0.1 : kind === 'brick' ? h + 0.15 : kind === 'slab' ? h + 0.08 : kind === 'euro' ? h + 0.12 : kind === 'pickets' ? h - 0.04 : kind === 'frame' ? h + 0.12 : h + 0.05;
  const pl = plinth ? { h: plinth[0], ...material(plinth.slice(1)) } : null;
  const foot = pl ? pl.h : masonry || kind === 'rail' ? BASE : kind === 'sheet' || kind === 'boards' || kind === 'slats' ? 0.05 : 0.08;
  return { kind, k, h, tint, post, pr, ph, foot, pl, pier: pier ? material(pier) : null, wire: kind0 === 'mesh' && !plinth, whole: kind === 'frame', masonry,
    posts: !/^(plaster|block|stone)$/.test(kind), coping: kind === 'brick' ? COPING : /^(plaster|block|stone)$/.test(kind) ? sh(tint, 0.86) : null,
    r: kind === 'brick' ? 0.2 : masonry || pier ? 0.15 : 0.1, span: SPAN[kind] };
}

let E = [], LOOK = [];
// a post or pier of the look L at (x, z), the fence along tx, tz
function postAt(T, G, L, x, z, tx, tz, end) {
  if (L.pier) { const p = L.pier; tbox(T, x, z, tx, tz, p.r, p.r, BASE, L.h + 0.12, p.k, p.tint, p.cap); if (p.r > 0.15) box(G, x, z, tx, tz, p.r + 0.04, p.r + 0.04, L.h + 0.12, L.h + 0.18, p.cap); return; }
  if (!L.posts) { if (end) box(G, x, z, tx, tz, 0.15, 0.15, BASE, L.h + 0.06, L.coping); return; }   // a wall: its end only
  box(G, x, z, tx, tz, L.pr, L.kind === 'slab' ? 0.16 : L.pr, BASE, L.ph, L.post);
  if (L.kind === 'brick') box(G, x, z, tx, tz, L.pr + 0.04, L.pr + 0.04, L.ph, L.ph + 0.08, COPING);
  if (L.kind === 'euro') box(G, x, z, tx, tz, 0.13, 0.13, L.ph, L.ph + 0.04, sh(L.post, 0.92));
}
/* a record of a tile: bays j0 to j1 of the segment from point i of entry e, the texture at u0 there; the last bay of the
   entry gets its end post. id: the COL id of its first bay; marks: where each lies in the mesh (src/world/fence-fall.js) */
function drawRec(T, G, { e, i, j0, j1, u0, end, id }, marks) {
  const L = LOOK[e], pts = E[e][2], ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], len = Math.hypot(bx - ax, bz - az);
  const tx = (bx - ax) / len, tz = (bz - az) / len, n = Math.max(1, Math.round(len / L.span)), w = len / n;
  const top = 1 - L.k * RV, [vb, vt] = vOf(L.k, L.foot, L.h, COURSED.has(L.kind)), bottom = COURSED.has(L.kind) ? vb : top - RV;
  let u = u0;
  for (let j = j0; j < j1; j++) {
    const x0 = ax + tx * w * j, z0 = az + tz * w * j, x1 = x0 + tx * w, z1 = z0 + tz * w, u1 = u + (L.whole ? 1 : w / L.span), i0 = T.i.length;
    T.q([x0, L.foot, z0], [x1, L.foot, z1], [x1, L.h, z1], [x0, L.h, z0], [tz, 0, -tx], [u, bottom, u1, bottom, u1, COURSED.has(L.kind) ? vt : top, u, COURSED.has(L.kind) ? vt : top], L.tint);
    // the barbed wire of chain-link, on its arms: seen from the side, thin bands
    if (L.wire) for (const k of [1, 2, 3]) { const wx = tz * 0.13 * k, wz = -tx * 0.13 * k, y = L.h + 0.07 * k; T.q([x0 + wx, y, z0 + wz], [x1 + wx, y, z1 + wz], [x1 + wx, y + 0.014, z1 + wz], [x0 + wx, y + 0.014, z0 + wz], [tz, 0, -tx], WHITE_UV, WIRE); }
    const i1 = T.i.length;
    if (L.pl) { const p = L.pl; tbox(T, (x0 + x1) / 2, (z0 + z1) / 2, tx, tz, w / 2, 0.14, BASE, p.h, p.k, p.tint, p.cap); }
    postAt(T, G, L, x0, z0, tx, tz, j === 0 && i === 0);
    if (L.wire) box(G, x0 + tz * 0.2, z0 - tx * 0.2, tx, tz, 0.025, 0.24, L.h + 0.25, L.h + 0.3, STEEL);
    marks.push(id + j - j0, i0, i1, i1, T.i.length); u = u1;
  }
  // along the bays: the coping of a wall
  const s0 = w * j0, s1 = w * j1, mx = ax + tx * (s0 + s1) / 2, mz = az + tz * (s0 + s1) / 2, hl = (s1 - s0) / 2;
  if (L.coping) box(G, mx, mz, tx, tz, hl, L.kind === 'brick' ? 0.16 : 0.14, L.h, L.h + 0.06, L.coping);
  if (end) postAt(T, G, L, bx, bz, tx, tz, true);
}

/* an opening: a pier each side; a vehicle gate's leaf rolled back along the fence, a lift gate's arm up. The gates of
   the schools: steel posts and leaves of bars in the colour of their fence, as high; the gates of the city: the piers
   and the infill of their fence, a steel gate in a wall */
function drawGate(T, G, g, id, marks) {
  const [x, z, tx, tz, w, type, colour, fh, kind, pier] = g, hw = w / 2, { posts, pr, leaf } = worksGate(g);
  const city = !!kind, L = city ? lookOf([kind, fh, null, colour, pier]) : null, c = colour ? hb(colour) : null;
  const ph = city ? fh + 0.12 : colour ? fh + 0.15 : 2.3, lh = city ? Math.min(fh, 2.2) : colour ? fh : 2.0;
  for (const [px, pz] of posts) {
    if (L && L.pier) postAt(T, G, L, px, pz, tx, tz, true);
    else if (L && L.masonry && L.kind !== 'panel') tbox(T, px, pz, tx, tz, pr, pr, BASE, ph, L.kind === 'slab' || L.kind === 'euro' ? ROWS.indexOf('slab') : L.k, L.kind === 'slab' || L.kind === 'euro' ? WHITE : L.tint, L.coping || sh(L.post, 0.9));
    else box(G, px, pz, tx, tz, pr, pr, BASE, ph, L ? L.post : c ? sh(c, 0.8) : CONC);
  }
  if (leaf) {   // a sliding leaf, parked 0.3 m in front of the fence beyond the right pier: bars, or the infill of its fence
    const i0 = T.i.length, lk = L && !L.masonry ? L : null, k = lk ? lk.k : 4, tint = lk ? lk.tint : L ? hb('#3b4540') : c || TINT.bars, span = lk ? lk.span : 2.5;
    const [x0, z0, x1, z1] = leaf, top = 1 - k * RV;
    T.q([x0, 0.12, z0], [x1, 0.12, z1], [x1, lh, z1], [x0, lh, z0], [tz, 0, -tx], [0, top - RV, w / span, top - RV, w / span, top, 0, top], tint);
    box(G, (x0 + x1) / 2, (z0 + z1) / 2, tx, tz, hw, 0.04, 0.05, 0.15, lk ? sh(tint, 0.7) : c || STEEL);
    if (city) for (const s of [0.04, w - 0.04]) box(G, x0 + tx * s, z0 + tz * s, tx, tz, 0.04, 0.03, 0.05, lh, sh(tint, 0.75));
    marks.push(id, i0, T.i.length, 0, 0);
  } else if (type === 2) {   // the arm of a lift gate, raised
    box(G, x - tx * (hw - 0.2), z - tz * (hw - 0.2), tx, tz, 0.25, 0.2, BASE, 1.0, STRIPE);
    for (let k = 0; k < 6; k++) box(G, x - tx * (hw - 0.2), z - tz * (hw - 0.2), tx, tz, 0.04, 0.04, 1.0 + k * 0.6, 1.6 + k * 0.6, k % 2 ? WHITE : hb('#c23a2e'));
  }
}

async function lmWorks() {
  const Y = window.YARDS; if (!Y?.works?.length && !Y?.schoolWorks?.length && !Y?.city?.length) return;
  E = (Y.works || []).concat(Y.schoolWorks || [], Y.city || []); LOOK = E.map(lookOf);
  // the load: the walk of every bay, the bays noted in the tiles they stand in
  for (let e = 0; e < E.length; e++) {
    if (due()) await pause();
    const L = LOOK[e], pts = E[e][2]; let u = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue;
      const tx = (bx - ax) / len, tz = (bz - az) / len, n = Math.max(1, Math.round(len / L.span)), w = len / n;
      let rec = null;
      for (let j = 0; j < n; j++) {
        const x0 = ax + tx * w * j, z0 = az + tz * w * j, t = tileOf(x0 + tx * w / 2, z0 + tz * w / 2);
        const id = COL.s.length / 6; addBay(id, L.kind, { solid: !!(L.pier || L.pl), joined: i + j > 0 });
        solid(x0, z0, x0 + tx * w, z0 + tz * w, L.r, L.h);
        if (!rec || rec.t !== t) { rec = { t, e, i, j0: j, j1: j, u0: u, end: false, id }; t.recs.push(rec); }
        rec.j1 = j + 1; u += L.whole ? 1 : w / L.span;
      }
      if (rec && i + 4 >= pts.length) rec.end = true;
    }
  }
  const school = (Y.schoolGates || []).map(g => g.slice(0, 8));
  for (const g of (Y.workGates || []).concat(school, Y.cityGates || [])) {
    const [x, z, tx, tz, w, type, colour, fh, kind] = g; if (type === 3) continue;   // a siding: the line just ends
    const { posts, pr, leaf } = worksGate(g), ph = kind ? fh + 0.12 : colour ? fh + 0.15 : 2.3;
    for (const [px, pz] of posts) solid(px, pz, px, pz, pr, ph);
    const id = COL.s.length / 6; if (leaf && kind && !MASONRY.has(kind)) addBay(id, kind === 'chain' ? 'mesh' : kind, { gate: true });
    if (leaf) solid(leaf[0], leaf[1], leaf[2], leaf[3], 0.06, kind ? Math.min(fh, 2.2) : colour ? fh : 2.0);
    tileOf(x, z).recs.push({ gate: g, id });
  }
  const mat = lmStd({ map: atlas(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.85 }, 'works-fences');
  lmSpeck(mat, true);   // a car breaks them
  buildTile = function* (t) {   // (lazy-tiles.js)
    const T = new LMB(), G = plain(T), marks = [], take = () => { const m = T.take(mat); if (m) { m.name = 'works'; bayMarks(m, marks); } marks.length = 0; return m; };
    for (const r of t.recs) {
      if (r.gate) drawGate(T, G, r.gate, r.id, marks); else drawRec(T, G, r, marks);
      yield; if (T.size > PIECE) yield take();
    }
    yield take();
  };
}

/* an OSM wall (citydata.js, line class 12) that is one of these fences: streets.js leaves it to us. Its middle on a
   fence of the works or the schools, or COVERED of it under these fences and those of the city (works-plan.mjs
   wallCover: tools/city-fences.js decides the same, and gives way to a wall they cover in part) */
let COVER = null;
function worksSkipLine(cls, pts) {
  if (cls !== 12) return false; if (onDepoWall(pts) || onKsWall(pts)) return true;   // the walls of the yards of Depo and K SENUKAI: src/landmarks/depo.js, ksenukai.js
  const Y = window.YARDS, k = (pts.length >> 2) << 1;
  if (onWorks(pts[k], pts[k + 1], Y?.works) || onWorks(pts[k], pts[k + 1], Y?.schoolWorks)) return true;
  if (!Y?.city?.length) return false;
  if (!COVER) { COVER = new SegGrid(10); for (const [, , p] of (Y.works || []).concat(Y.schoolWorks || [], Y.city)) for (let i = 0; i + 3 < p.length; i += 2) COVER.add(p[i], p[i + 1], p[i + 2], p[i + 3], 0, 0); }
  return wallCover(pts, (x, z) => { let hit = false; COVER.near(x, z, 1, () => { hit = true; }); return hit; }) >= COVERED;
}

const worksLinesDone = () => { COVER = null; };   // the lines are all read

export { WORKS_TAG, lmWorks, onWorks, paintRow, worksLinesDone, worksLod, worksSkipLine };
