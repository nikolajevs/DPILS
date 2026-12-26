import * as THREE from 'three';
import { box } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { PB, hb, pick, rnd, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { wallTopSet } from '../buildings/roofs.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { COL } from '../world/data.js';
import { FENCE_TAG, GATE_TAG } from '../world/climb-tags.mjs';
import { addBay, bayMarks } from '../world/fence-fall.js';
import { groundSurf } from '../world/ground.js';
import { terrainH } from '../world/terrain.js';
import { PIECE, lazyLod, lmSpeck } from './lazy-tiles.js';
import { LMB } from './core.js';
import { lmStd } from './index.js';
import { paintRow } from './industry.js';
import { finish } from './fence-finish.mjs';
import { GATE, gatePlan } from './fence-gates.mjs';

// Front gardens, from tools/fences.mjs. Street and side panels of the same house share their finish
// (src/landmarks/fence-finish.mjs) and corner posts, its gate between the neighbours too. One cutout atlas for all
// the kinds and the masonry of the piers, with a white strip at its foot for the posts, caps, rails and frames: the
// whole fence of a house is in one tile mesh of TILE metres, drawn as far as the far things of the yards (fencesLod,
// from updateLod in post.js).
const MAIL = PB(['#384a40', '#844132', '#44515d']);
const SLOT = hb('#232321');
// FENCE_TAG: the COL tag of the runs, also used to skip old runs in tools/fences.mjs; GATE_TAG: of the gate leaves and
// posts (a gravel drive of tools/gardens-page.mjs runs through a gate) — src/world/climb-tags.mjs, the body climbs both
const LATCH = hb('#2a2a28'), CONC = hb('#b4b0a7'), ZINC = hb('#8f9595'), CAP = hb('#8f8c86');
const ENTRY_WIDTH = 2.2;   // between post centres, including the paved threshold
const BASE = -0.5;         // extend through the depth grid beneath the grass on slopes
// the rows of the atlas, ROW px each, over a white strip of 64 px (the bottom row of every mip level)
const ROWS = ['pickets', 'slats', 'bars', 'sheet', 'boards', 'euro', 'chain', 'weld', 'brick', 'block'];
const ROW = 256, ATLAS_H = ROWS.length * ROW + 64;
const WHITE_V = 0.5 / ATLAS_H, TILE = 400;
const ROWM = 2;   // metres of masonry (brick, blocks) one row shows, the courses true to size on any pier
const SPAN = { brick: 2, block: 3 };   // metres of masonry across the atlas
const OPENWORK = new Set(['bars', 'chain', 'weld']);   // steel that the light passes, a frame flush with it

function panels() {
  const cv = mkCanvas(512, ATLAS_H), g = cv.getContext('2d');
  // a row drawn in a space of 512 × 320 px (the old atlas), squeezed into its ROW
  const old = (k, paint) => { g.save(); g.translate(0, k * ROW); g.scale(1, ROW / 320); g.beginPath(); g.rect(0, 0, 512, 320); g.clip(); paint(); g.restore(); };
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
  // the foot of an old row darkens towards the ground
  const wash = () => {
    g.globalCompositeOperation = 'source-atop';
    const w = g.createLinearGradient(0, 210, 0, 320);
    w.addColorStop(0, 'rgba(42,36,26,0)'); w.addColorStop(1, 'rgba(42,36,26,0.36)');
    g.fillStyle = w; g.fillRect(0, 210, 512, 110);
    g.globalCompositeOperation = 'source-over';
  };
  // Pickets with clipped corners and a shallow arch, on two rails.
  old(0, () => {
    g.fillStyle = '#988e80';
    for (const y of [70, 257]) g.fillRect(0, y, 512, 16);
    for (let j = 0; j < 16; j++) {
      const top = 5 + 21 * Math.pow((j - 7.5) / 7.5, 2);
      g.save(); g.translate(j * 32 + 4, top);
      g.beginPath(); g.moveTo(0, 6); g.lineTo(6, 0); g.lineTo(18, 0); g.lineTo(24, 6);
      g.lineTo(24, 310); g.lineTo(0, 310); g.clip();
      board(24, 314 - top, j); g.restore();
    }
    wash();
  });
  // Horizontal boards, spaced to let light through.
  old(1, () => {
    for (let j = 0; j < 8; j++) {
      g.save(); g.translate(0, 35 + j * 39); g.rotate(-Math.PI / 2);
      board(31, 512, j + 20, true); g.restore();
    }
    wash();
  });
  // Painted iron bars with collars and a row of rings between the top rails.
  old(2, () => {
    g.fillStyle = '#ddd'; g.strokeStyle = '#ccc'; g.lineWidth = 4;
    for (const y of [28, 65, 280]) g.fillRect(0, y, 512, 9);
    for (let j = 0; j < 16; j++) {
      const x = j * 32;
      g.fillStyle = '#ccc'; g.fillRect(x - 3, 10, 6, 300);
      g.fillStyle = '#fff'; g.fillRect(x - 3, 10, 2, 300);
      g.fillRect(x - 5, 19, 10, 5);
      g.beginPath(); g.arc(x + 16, 51, 13, 0, Math.PI * 2); g.stroke();
    }
    wash();
  });
  // profiled sheet, close boards, cast concrete sections and welded panels as the fences of the city have them
  // (src/landmarks/industry.js), at the scale of a garden fence
  for (const [k, kind] of [[3, 'sheet'], [4, 'boards'], [5, 'euro'], [7, 'weld'], [9, 'block']]) paintRow(g, kind, k * ROW, ROW);
  // chain-link: a diamond mesh of 6 cm of zinc wire, cut out, the wire thicker than true so that the mipmaps keep it
  g.save(); g.translate(0, 6 * ROW); g.beginPath(); g.rect(0, 0, 512, ROW); g.clip();
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (let x = -ROW, step = 512 / 42; x < 512 + ROW; x += step) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + ROW, ROW); g.stroke();
    g.beginPath(); g.moveTo(x + ROW, 0); g.lineTo(x, ROW); g.stroke();
  }
  g.restore();
  // brick in stretcher bond, pale (the vertices colour it: red, sand-lime or yellow), the joints a shade deeper
  g.save(); g.translate(0, 8 * ROW);
  g.fillStyle = '#a9a69f'; g.fillRect(0, 0, 512, ROW);
  for (let y = 0, j = 0; y < ROW; y += 10, j++) for (let x = (j % 2) * -32, i = 0; x < 512; x += 64, i++) {
    const v = 214 + 40 * rnd(j * 37 + i, 6) | 0;
    g.fillStyle = `rgb(${v},${v - 3},${v - 7})`; g.fillRect(x + 1.5, y + 1.5, 61, 8);
  }
  for (let k = 0; k < 900; k++) { g.fillStyle = rnd(k, 7) < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(40,36,30,0.12)'; g.fillRect(512 * rnd(k, 8), ROW * rnd(k, 9), 1 + 2 * rnd(k, 10), 1 + 2 * rnd(k, 11)); }
  g.restore();
  g.fillStyle = '#fff'; g.fillRect(0, ROWS.length * ROW, 512, ATLAS_H - ROWS.length * ROW);
  const t = toTex(cv, true, false); t.wrapS = THREE.RepeatWrapping; t.userData.whole = true; return t;   // whole: not packed (src/render/pack-city.js)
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
  // the v of the foot and the top of the row of a kind
  const rowV = kind => { const top = 1 - ROWS.indexOf(kind) * ROW / ATLAS_H; return [top - ROW / ATLAS_H, top]; };
  // The finish of one house (fence-finish.mjs) in the colours and rows of the atlas: the post or pier at the ends of a
  // run (end) and between its bays (mid), each { r: half width, top, colour, row: the masonry row or null, cap }.
  const LOOKS = new Map();
  const look = id => {
    let L = LOOKS.get(id); if (L) return L;
    const f = finish(id), colour = hb(f.colour), [bottom, top] = rowV(f.kind);
    const pier = f.pier && hb(f.pier[1]), masonry = f.pier && f.pier[0] !== 'plain' ? f.pier[0] : null;
    const pierPost = f.pier && (masonry
      ? { r: masonry === 'brick' ? 0.19 : 0.2, top: f.h + 0.1, colour: pier, row: masonry, cap: f.kind === 'sheet' ? sh(colour, 0.9) : CAP }
      : { r: 0.115, top: f.h + 0.055, colour: pier, row: null, cap: sh(pier, 0.76) });
    const steel = f.kind === 'chain' ? ZINC : sh(colour, f.kind === 'weld' ? 1 : 0.76);
    const plain = f.post === 'conc' ? { r: 0.075, top: f.h + 0.06, colour: sh(CONC, 0.95), row: null, cap: null }
      : f.post === 'steel' ? { r: f.kind === 'bars' ? 0.05 : 0.03, top: f.h + 0.03, colour: steel, row: null, cap: null }
      : { r: 0.065, top: f.h + 0.055, colour: sh(colour, 0.76), row: null, cap: null };
    const end = pierPost || (f.post === 'steel' ? { ...plain, r: Math.max(plain.r, 0.045) } : f.post === 'wood' ? { ...plain, r: 0.085 } : plain);
    const [ph, pm, pc] = f.plinth || [0];
    const plinth = f.plinth && (pm === 'conc' ? { h: ph, row: null, colour: sh(pier || CONC, 0.85) } : { h: ph, row: pm, colour: hb(pc) });
    const leafKind = f.leaf[0], leafColour = hb(f.leaf[1]), [lb, lt] = rowV(leafKind);
    L = { ...f, colour, top, bottom, mid: f.every ? pierPost : plain, end, plinth, pave: sh(pier || CONC, 0.68),
      foot: plinth ? plinth.h : { bars: 0.11, euro: -0.05, sheet: 0.06, weld: 0.06 }[f.kind] ?? 0.055,
      leaf: { kind: leafKind, colour: leafColour, bottom: lb, top: lt, metal: OPENWORK.has(leafKind), frame: sh(leafColour, OPENWORK.has(leafKind) ? 0.9 : leafKind === 'sheet' ? 0.8 : 0.78) } };
    LOOKS.set(id, L); return L;
  };
  // a box of masonry: its sides in the courses of its row (true to size, from its foot), a cap on its top
  const WHITE_UV = [0.5, WHITE_V, 0.5, WHITE_V, 0.5, WHITE_V, 0.5, WHITE_V];
  const tbox = (cx, cz, ux, uz, ha, hb2, y0, y1, row, tint, cap) => {
    const vx = -uz, vz = ux, P = (su, sv, y) => [cx + ux * su * ha + vx * sv * hb2, y, cz + uz * su * ha + vz * sv * hb2];
    const vb = 1 - (ROWS.indexOf(row) + 1) * ROW / ATLAS_H, vt = vb + Math.min(1, (y1 - y0) / ROWM) * ROW / ATLAS_H;
    const u0 = rnd(Math.round(cx * 10 + cz), 3);
    for (const [a1, b1, a2, b2, n, w] of [[-1, -1, 1, -1, [-vx, 0, -vz], 2 * ha], [1, 1, -1, 1, [vx, 0, vz], 2 * ha], [-1, 1, -1, -1, [-ux, 0, -uz], 2 * hb2], [1, -1, 1, 1, [ux, 0, uz], 2 * hb2]]) {
      const du = w / SPAN[row];
      T.q(P(a1, b1, y0), P(a2, b2, y0), P(a2, b2, y1), P(a1, b1, y1), n, [u0, vb, u0 + du, vb, u0 + du, vt, u0, vt], tint);
    }
    T.q(P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1), [0, 1, 0], WHITE_UV, cap);
  };
  // a post or a pier: masonry in its courses under a cap, a plain one in its colour (a plain pier with its cap)
  const postAt = (x, z, tx, tz, p) => {
    if (p.row) {
      tbox(x, z, tx, tz, p.r, p.r, BASE, p.top, p.row, p.colour, p.cap);
      box(G, x, z, tx, tz, p.r + 0.03, p.r + 0.03, p.top, p.top + 0.06, p.cap);
    } else {
      box(G, x, z, tx, tz, p.r, p.r, BASE, p.top, p.colour);
      if (p.cap) box(G, x, z, tx, tz, p.r + 0.026, p.r + 0.026, p.top, p.top + 0.065, p.cap);
    }
  };
  // the yard face of a bay or a leaf from a to b: a rail (h high, d deep) at y, a quad on its face and one on its top
  const rail = (ax, az, bx, bz, nx, nz, off, y, h, d, c) => {
    const ox = nx * off, oz = nz * off, fx = nx * (off + d), fz = nz * (off + d);
    T.q([ax + fx, y, az + fz], [bx + fx, y, bz + fz], [bx + fx, y + h, bz + fz], [ax + fx, y + h, az + fz], [nx, 0, nz], WHITE_UV, c);
    T.q([ax + ox, y + h, az + oz], [ax + fx, y + h, az + fz], [bx + fx, y + h, bz + fz], [bx + ox, y + h, bz + oz], [0, 1, 0], WHITE_UV, sh(c, 1.08));
  };
  // a bay from (x, z) to (u, v): its plinth, the infill, the rails behind it or its frame
  const bay = (x, z, u, v, tx, tz, w, L) => {
    const nx = -tz, nz = tx;   // n: towards the yard (the letter box looks the other way)
    if (L.plinth) {
      if (L.plinth.row) tbox((x + u) / 2, (z + v) / 2, tx, tz, w / 2, 0.12, BASE, L.plinth.h, L.plinth.row, L.plinth.colour, CAP);
      else box(G, (x + u) / 2, (z + v) / 2, tx, tz, w / 2, 0.075, BASE, L.plinth.h, L.plinth.colour);
    }
    // sheet and close boards are fixed to the street face of the posts and of two rails, which the yard sees
    const solidFace = (L.kind === 'sheet' || L.kind === 'boards') && !L.every, o = solidFace ? L.mid.r + 0.015 : 0;
    const ax = x - nx * o, az = z - nz * o, bx = u - nx * o, bz = v - nz * o;
    T.q([ax, L.foot, az], [bx, L.foot, bz], [bx, L.h, bz], [ax, L.h, az], [tz, 0, -tx], [0, L.bottom, 1, L.bottom, 1, L.top, 0, L.top], L.colour);
    if (L.kind === 'sheet' || L.kind === 'boards') {   // the rails on the yard face, a capping strip over the sheet
      const c = L.kind === 'sheet' ? sh(L.colour, 0.7) : sh(L.colour, 0.8), d = L.kind === 'sheet' ? 0.02 : 0.04;
      for (const y of [0.35, L.h - 0.4]) rail(ax, az, bx, bz, nx, nz, 0.005, y, 0.05, d, c);
      if (L.kind === 'sheet') box(G, (ax + bx) / 2, (az + bz) / 2, tx, tz, w / 2, 0.018, L.h - 0.02, L.h + 0.02, sh(L.colour, 0.85));
    } else if (L.kind === 'chain') {   // the angle frame of the section
      const mx = (x + u) / 2, mz = (z + v) / 2;
      for (const y of [L.foot, L.h - 0.03]) box(G, mx, mz, tx, tz, w / 2 - 0.03, 0.015, y, y + 0.035, ZINC);
    }
  };
  let walk = true;   // the load: the walk only, nothing drawn (T, G: sinks); a tile drawn later: no walk
  const SINK_T = { q() {}, i: [] }, SINK_G = { vert() { return 0; }, tri() {} };
  // the bays for the cars (src/world/fence-fall.js): bay0 — the COL id of the first of the fence being drawn, MARKS — where they lie in the mesh being built
  let bay0 = 0, MARKS = [];
  const solid = (x0, z0, x1, z1, r, top, tag) => { if (!walk) return; const k = COL.s.length / 6; COL.add(x0, z0, x1, z1, r, tag); wallTopSet(k, k + 1, terrainH((x0 + x1) / 2, (z0 + z1) / 2) + top); };
  const mailed = new Set(), MAIL_AT = new Set();   // the runs with the letter box of their house (the first street run of it)
  const draw = g => {
    const [id, ax, az, bx, bz, side] = g;
    if (side === GATE) { gate(g); return; }
    const length = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / length, tz = (bz - az) / length;
    const count = Math.max(1, Math.round(length / 2.5)), w = length / count, L = look(id);
    let x = ax, z = az;
    for (let i = 0; i <= count; i++) {
      const p0 = T.i.length;
      if (i || side !== 1) postAt(x, z, tx, tz, i === 0 || i === count ? L.end : L.mid);   // a continuous return starts on the last post of the street fence
      if (i === count) break;
      const u = ax + tx * w * (i + 1), v = az + tz * w * (i + 1);
      const p1 = T.i.length; bay(x, z, u, v, tx, tz, w, L);
      if (walk) addBay(COL.s.length / 6, L.kind, { solid: L.every || !!L.plinth, joined: i > 0 }); else MARKS.push(bay0 + i, p1, T.i.length, p0, p1);
      // One finite-height collision per bay follows the terrain under the posts.
      solid(x, z, u, v, 0.09, L.h, FENCE_TAG);
      x = u; z = v;
    }
    // Three paving slabs cross the opening between the corner and the first side post.
    if (side === 2) {
      const cx = ax - tx * ENTRY_WIDTH / 2, cz = az - tz * ENTRY_WIDTH / 2;
      // The grass depth grid lies 20 cm below the drawn surface (ground.js, TOP_CLEAR).
      const level = Math.max(-0.35, groundSurf(cx, cz) - terrainH(cx, cz) - 0.1);
      for (const s of [-0.64, 0, 0.64])
        box(G, cx - tz * s, cz + tx * s, tx, tz, 0.58, 0.3, BASE, level, sh(L.pave, 1 + s * 0.06));
    }
    // A letter box on the street face of one gatepost, one to a house.
    if (MAIL_AT.has(g)) {
      const paint = pick(MAIL, id, 6), o = L.end.r + 0.055;
      box(G, ax + tz * o, az - tx * o, tx, tz, 0.17, 0.06, 0.89, 1.2, paint);
      box(G, ax + tz * (o + 0.065), az - tx * (o + 0.065), tx, tz, 0.13, 0.01, 1.11, 1.14, SLOT);
      box(G, ax + tz * (o + 0.01), az - tx * (o + 0.01), tx, tz, 0.19, 0.08, 1.2, 1.23, sh(paint, 1.2));
    }
  };
  // A gate in the finish of its house between the end posts of two street runs (src/landmarks/fence-gates.mjs):
  // a pier between the gate and its wicket, and leaves of the infill of the fence (of steel sheet in a fence of
  // concrete) in a frame, shut or turned into the yard.
  function gate(g) {
    const L = look(g[0]), f = L.leaf, { tx, tz, posts, leaves } = gatePlan(g), lh = L.h + 0.04;
    for (const [x, z] of posts) { postAt(x, z, tx, tz, L.end); solid(x, z, x, z, 0.12, L.h, GATE_TAG); }   // the ways through the gate keep their width (fence-gates.mjs)
    for (const [k, [hx, hz, ex, ez, wicket]] of leaves.entries()) {
      const i0 = T.i.length;
      const len = Math.hypot(ex - hx, ez - hz), ux = (ex - hx) / len, uz = (ez - hz) / len, mx = (hx + ex) / 2, mz = (hz + ez) / 2;
      const foot = f.metal ? 0.13 : 0.1, span = Math.min(1, len / 2.5), uv = [0, f.bottom, span, f.bottom, span, f.top, 0, f.top];
      T.q([hx, foot, hz], [ex, foot, ez], [ex, lh, ez], [hx, lh, hz], [uz, 0, -ux], uv, f.colour);
      // the frame: two stiles and a rail top and bottom, flush with steel, on the yard face of boards and sheet
      const back = f.metal ? 0 : 0.035, bx = -uz * back, bz = ux * back;
      for (const s of [0.035, len - 0.035]) box(G, hx + ux * s + bx, hz + uz * s + bz, ux, uz, 0.035, 0.025, foot - 0.02, lh, f.frame);
      for (const y of f.metal ? [foot, lh - 0.05] : [0.24, lh - 0.22]) box(G, mx + bx, mz + bz, ux, uz, len / 2 - 0.03, 0.022, y, y + 0.06, f.frame);
      // the hinges on the post side and a latch or handle at the free end
      for (const y of [0.32, lh - 0.3]) box(G, hx + ux * 0.07, hz + uz * 0.07, ux, uz, 0.08, 0.035, y, y + 0.035, LATCH);
      box(G, ex - ux * 0.09, ez - uz * 0.09, ux, uz, 0.025, 0.06, wicket ? 1.0 : 1.05, wicket ? 1.12 : 1.13, LATCH);
      if (walk) addBay(COL.s.length / 6, f.kind, { gate: true }); else MARKS.push(bay0 + posts.length + k, i0, T.i.length, 0, 0);
      solid(hx, hz, ex, ez, 0.06, lh, GATE_TAG);
    }
  }
  // the load: the walk of every fence, the fence noted in its tile; drawn later (fencesLod)
  T = SINK_T; G = SINK_G;
  for (const g of window.FENCES) {
    if (due()) await pause();
    const [id, ax, az, , , side] = g;
    if (side !== GATE && !side && !mailed.has(id) && rnd(id, 5) < 0.65) { mailed.add(id); MAIL_AT.add(g); }
    tileOf(ax, az).recs.push([g, COL.s.length / 6]); draw(g);
  }
  walk = false;
  const mat = lmStd({ map: panels(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.82 }, 'garden-fences');
  lmSpeck(mat, true);   // a car breaks them
  buildTile = function* (t) {   // (lazy-tiles.js)
    const b = new LMB(), g = plain(b), marks = [], take = () => { const m = b.take(mat); if (m) { m.name = 'fences'; bayMarks(m, marks); } marks.length = 0; return m; };
    for (const [r, id] of t.recs) {
      T = b; G = g; bay0 = id; MARKS = marks; try { draw(r); } finally { T = SINK_T; G = SINK_G; }
      yield; if (b.size > PIECE) yield take();
    }
    yield take();
  };
}

export { ENTRY_WIDTH, FENCE_TAG, GATE_TAG, fencesLod, lmFences };
