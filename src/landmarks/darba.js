import { STATE } from '../core/state.js';
import { C } from '../core/env.js';
import { box, polyA } from '../core/geometry.js';
import { dec, hb, rnd, sh } from '../core/util.js';
import { terrainH } from '../world/terrain.js';

/* ---------- Darba iela: the living street of the leather-works quarter (Кожзавод) ----------
   OSM way 107423189 tags it highway=living_street, surface=asphalt, sidewalk=right (asphalt): a quiet 6 m lane of
   one- and two-storey private houses, №7–18, behind fences. The generic builder draws the houses and the lane; the
   raised sidewalk is kept on the right only (street-tags walkSide). Mapillary (April 2022, sequence along the lane)
   shows what makes it a street: sandy shoulders between the asphalt and the fences, a CONTINUOUS fence line of
   corrugated steel / horizontal boards / pickets with a drive gate and a number plate per plot, a sandy drive apron
   from each gate to the road, brick or metal chimneys, and a porch/veranda on some (not all) street faces. The power
   and telecom cables are buried in Daugavpils, so there are no utility poles or overhead wires here. This module adds
   that streetscape over the cadastral houses (their bodies and collisions stay with the generic builder and the game
   server). Frame: u along the lane from its south-west end, v across it (the sidewalk, +v = OSM right).
   CPU heights are relative to the ground (the standard material adds terrainH in the shader); street furniture stands
   at GBC=null, house attachments reuse the level base the generic builder gives each house. */
const AX = 723.1, AZ = -356.1;
const DX = 126.4, DZ = 118.9, L = Math.hypot(DX, DZ);
const TX = DX / L, TZ = DZ / L, NX = -TZ, NZ = TX;
const W = (u, v) => [AX + TX * u + NX * v, AZ + TZ * u + NZ * v];
const proj = (x, z) => [(x - AX) * TX + (z - AZ) * TZ, (x - AX) * NX + (z - AZ) * NZ];

const SAND = hb('#b7a687'), SAND2 = hb('#c3b291'), DRIVE = hb('#c9b795');
const FENCE_COL = ['#8d9093', '#6d5a48', '#7a3a32', '#9a938a', '#5f6d7a', '#8a7a5f', '#7a4a3a'];
const FBRICK = hb('#c9a86a');   // the yellow-brick plinth under a dark picket top (Mapillary)
const WOOD = hb('#8a6f4d'), POST = hb('#6b5a42');
const BRICK = hb('#9a5a44'), CONC = hb('#9c9a94'), METAL = hb('#7d8083');
const WHITE = hb('#e8e6e0');

// the street-facing houses: centre within the lane corridor, big enough to be a house not a shed
function houses() {
  const out = [];
  for (let id = 0; id < C.b.length; id++) {
    const rec = C.b[id];
    if (![2, 4, 5, 7].includes(rec[0]) || rec[5] < 1) continue;
    let ring = null;
    for (let k = 7; k < rec.length; k++) { const r = dec(rec[k]); if (r.length >= 6) { ring = r; break; } }
    if (!ring) continue;
    const n = ring.length >> 1;
    let cx = 0, cz = 0, a2 = 0;
    for (let i = 0; i < n; i++) { cx += ring[2 * i]; cz += ring[2 * i + 1]; const j = (i + 1) % n; a2 += ring[2 * i] * ring[2 * j + 1] - ring[2 * j] * ring[2 * i + 1]; }
    cx /= n; cz /= n;
    if (Math.abs(a2) / 2 < 40) continue;
    const [u, v] = proj(cx, cz);
    if (u < -6 || u > L + 6 || Math.abs(v) < 6 || Math.abs(v) > 24) continue;
    let u0 = 1e9, u1 = -1e9, vf = 1e9, lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) {
      const [pu, pv] = proj(ring[2 * i], ring[2 * i + 1]);
      u0 = Math.min(u0, pu); u1 = Math.max(u1, pu); vf = Math.min(vf, Math.abs(pv));
      const t = terrainH(ring[2 * i], ring[2 * i + 1]); lo = Math.min(lo, t); hi = Math.max(hi, t);
    }
    out.push({ id, u, v, u0, u1, side: v > 0 ? 1 : -1, vf, h: rec[1] / 10, fl: rec[5], small: (rec[6] & 4) !== 0, base: Math.min(hi - 0.15, lo + 2.5) });
  }
  out.sort((a, b) => a.u - b.u);
  return out;
}

// a flat ribbon on the ground between offsets va..vb along u0..u1 (the sandy shoulder / drive apron)
function shoulder(G, u0, u1, va, vb, col) {
  const step = 6;
  for (let u = u0; u < u1; u += step) {
    const e = Math.min(u1, u + step);
    const c = sh(col, 0.94 + 0.12 * (((u * 7) % 13) / 13));
    const A = W(u, va), B = W(e, va), Cc = W(e, vb), D = W(u, vb);
    polyA(G, [[A[0], 0.04, A[1]], [B[0], 0.04, B[1]], [Cc[0], 0.04, Cc[1]], [D[0], 0.04, D[1]]], c, 0, 1, 0);
  }
}

// a fence run: posts, two rails, infill of the given kind
function fenceRun(G, u0, u1, v, kind, col) {
  if (u1 - u0 < 0.4) return;
  const t = [TX, TZ];
  const at = (u, dv) => W(u, v + dv);
  const H = 1.8;
  for (let u = u0; u <= u1 + 0.01; u += 2.5) { const [x, z] = at(Math.min(u, u1), 0); box(G, x, z, t[0], t[1], 0.06, 0.06, 0, H + 0.08, POST); }
  for (const y of [0.35, 1.45]) { const [x, z] = at((u0 + u1) / 2, 0); box(G, x, z, t[0], t[1], (u1 - u0) / 2, 0.04, y, y + 0.09, sh(col, 0.85)); }
  const [mx, mz] = at((u0 + u1) / 2, 0);
  if (kind === 0) {          // corrugated steel sheet
    box(G, mx, mz, t[0], t[1], (u1 - u0) / 2, 0.025, 0.1, H, col);
    for (let u = u0 + 0.3; u < u1; u += 0.5) { const [x, z] = at(u, 0.03); box(G, x, z, t[0], t[1], 0.02, 0.012, 0.1, H, sh(col, 0.86)); }
  } else if (kind === 1) {   // horizontal boards
    for (let k = 0; k < 6; k++) { const y = 0.18 + k * 0.28; box(G, mx, mz, t[0], t[1], (u1 - u0) / 2, 0.03, y, y + 0.2, sh(col, 0.9 + 0.15 * ((k % 3) / 3))); }
  } else if (kind === 2) {   // pickets
    for (let u = u0 + 0.08; u < u1; u += 0.16) { const [x, z] = at(u, 0); box(G, x, z, t[0], t[1], 0.055, 0.025, 0.15, H - 0.05, sh(col, 0.9 + 0.18 * (((u * 11) % 7) / 7))); }
  } else {                   // yellow-brick plinth with a dark timber picket top
    box(G, mx, mz, t[0], t[1], (u1 - u0) / 2, 0.11, 0, 0.55, FBRICK);
    for (let u = u0 + 0.08; u < u1; u += 0.16) { const [x, z] = at(u, 0); box(G, x, z, t[0], t[1], 0.055, 0.03, 0.55, H, sh(hb('#4a3626'), 0.9 + 0.18 * (((u * 11) % 7) / 7))); }
  }
}

// a drive gate (two leaves) and its concrete posts, plus a number plate
function gate(G, u, v, kind, col, num) {
  const t = [TX, TZ];
  for (const s of [-1, 1]) { const [x, z] = W(u + s * 1.7, v); box(G, x, z, t[0], t[1], 0.12, 0.12, 0, 2.0, CONC); }
  for (const s of [-1, 1]) {
    const [x, z] = W(u + s * 0.82, v - 0.06);
    box(G, x, z, t[0], t[1], 0.8, 0.03, 0.15, 1.7, col);
    if (kind === 0) for (let r = -1; r <= 1; r++) { const [rx, rz] = W(u + s * 0.82 + r * 0.4, v - 0.09); box(G, rx, rz, t[0], t[1], 0.02, 0.012, 0.15, 1.7, sh(col, 0.86)); }
    else for (let k = 0; k < 5; k++) { const y = 0.25 + k * 0.3; box(G, x, z, t[0], t[1], 0.8, 0.035, y, y + 0.2, sh(col, 0.9 + 0.12 * ((k % 2)))); }
  }
  if (num) { const [x, z] = W(u + 1.7, v - 0.14); box(G, x, z, t[0], t[1], 0.16, 0.02, 1.45, 1.72, WHITE); }
}

function lmDarba(K) {
  const G = K.plain;
  const HS = houses();
  // right: the raised sidewalk spans 3.1..5.7, sand between its outer edge and the fence; left: grass verge with dirt at the fence base
  shoulder(G, -4, L + 4, 5.7, 6.3, SAND);
  shoulder(G, -4, L + 4, -6.3, -5.7, SAND2);
  // per plot: fence with a drive gate, a sandy apron to the road, number plate; porch / chimney on the house
  HS.forEach((h, i) => {
    h.kind = i % 4; h.col = hb(FENCE_COL[i % FENCE_COL.length]);
    const v = h.side * 6.3;
    const gu = h.u0 + 2.2;
    h.f0 = h.u0 - 1.4; h.f1 = h.u1 + 1.4;
    fenceRun(G, h.f0, gu - 1.75, v, h.kind, h.col);
    fenceRun(G, gu + 1.75, h.f1, v, h.kind, h.col);
    gate(G, gu, v, h.kind, sh(h.col, 0.9), true);
    shoulder(G, gu - 1.7, gu + 1.7, h.side > 0 ? 5.7 : -6.3, h.side > 0 ? 6.3 : -3.05, DRIVE);   // sandy drive from gate to road
    const prev = STATE.GBC;
    STATE.GBC = (x, y, z) => h.base - terrainH(x, z);
    if (rnd(h.id, 11) < 0.5) {   // a porch / veranda on the street face of some houses (Mapillary)
      const [px, pz] = W(h.u, h.side * (h.vf - 0.9));
      box(G, px, pz, TX, TZ, 1.3, 0.8, 0, 0.18, CONC);                       // platform
      for (const s of [-1, 1]) { const [qx, qz] = W(h.u + s * 1.2, h.side * (h.vf - 1.6)); box(G, qx, qz, TX, TZ, 0.06, 0.06, 0.18, 2.3, WOOD); }
      const [rx, rz] = W(h.u, h.side * (h.vf - 1.0)); box(G, rx, rz, TX, TZ, 1.45, 1.0, 2.3, 2.42, sh(WOOD, 0.8));   // porch roof
      const [sx, sz] = W(h.u, h.side * (h.vf - 2.0)); box(G, sx, sz, TX, TZ, 0.7, 0.3, 0, 0.1, CONC);   // step
    }
    const [cx2, cz2] = W(h.u + (h.u1 - h.u0) * 0.22, h.v);
    if (h.small && h.h >= 3) {   // brick chimney with a cap (the generic builder already adds chimneys to the non-small houses)
      box(G, cx2, cz2, TX, TZ, 0.26, 0.26, h.h - 0.4, h.h + 1.0, BRICK);
      box(G, cx2, cz2, TX, TZ, 0.34, 0.34, h.h + 1.0, h.h + 1.12, CONC);
    } else if (h.small && rnd(h.id, 12) < 0.6) {   // a metal flue pipe on the single-storey roofs
      box(G, cx2, cz2, TX, TZ, 0.09, 0.09, h.h - 0.3, h.h + 0.9, METAL);
      box(G, cx2, cz2, TX, TZ, 0.14, 0.14, h.h + 0.9, h.h + 0.98, sh(METAL, 0.8));
    }
    STATE.GBC = prev;
  });
  // the fence line is continuous: close the gaps between neighbouring plots on the same side
  for (const side of [1, -1]) {
    const row = HS.filter(h => h.side === side);
    for (let i = 0; i + 1 < row.length; i++) {
      const a = row[i], b = row[i + 1];
      if (b.f0 - a.f1 > 0.4) fenceRun(G, a.f1, b.f0, side * 6.3, b.kind, b.col);
    }
  }
}

export { lmDarba };
