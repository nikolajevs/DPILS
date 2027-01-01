import { STATE } from '../core/state.js';
import { C } from '../core/env.js';
import { box, polyA, GB } from '../core/geometry.js';
import { dec, hb, rnd, sh } from '../core/util.js';
import { terrainH } from '../world/terrain.js';
import { M_ASPH, M_PAVE } from '../world/data.js';
import { scene } from '../render/renderer.js';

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
  // the shoulders stop at the bend node: lmDarbaCorner wraps them around it
  shoulder(G, 11.6, L, 5.7, 6.3, SAND);   // from the walk of Smilšu iela
  shoulder(G, 11.6, L, -6.3, -5.7, SAND2);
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
  lmDarbaCorner(K);
}

/* ---- the bend at the lane's end (OSM node 1234650930) ----
   Way 1474327866 carries the living street on at a right angle toward Aizpilsētas iela, and an informal path leaves
   the same node across the corner. The generic builder mitres joints only under 60°, so both carriageways ended in
   square caps with a wedge of grass between and the walks stopped in square tabs — the corner read as a stamp, not a
   bend. Here it is laid as one: a rounded asphalt fill over the wedge, the raised walks wrapped around the corner
   (outside along a tangent arc, inside around the mitred inner corner), kerbs following the same lines, and the sandy
   shoulders carried round outside the walks. The patches lie a couple of centimetres proud of the slabs they overlap
   so the coplanar tops never fight; the asphalt fill uses the road's own world-mapped material, so it blends. */
function lmDarbaCorner(K) {
  const G = K.plain;
  const E = W(L, 0);                                   // the bend node (849.5, -237.2)
  const F = [902.6, -284.7];                           // way 1474327866 on to Aizpilsētas iela
  const fl = Math.hypot(F[0] - E[0], F[1] - E[1]);
  const w = [(F[0] - E[0]) / fl, (F[1] - E[1]) / fl];
  const u = [TX, TZ], n1 = [NX, NZ], n2 = [-w[1], w[0]];
  const hw = 3, WH = 0.13;
  const P = (b, o) => [E[0] + b[0] * o, E[1] + b[1] * o];
  const add = (p, q, s) => [p[0] + q[0] * s, p[1] + q[1] * s];
  const int = (p, d, q, e) => { const den = d[0] * e[1] - d[1] * e[0], t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den; return add(p, d, t); };
  const phi = Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1])));
  // the outer corner: tangent arc of radius r between the two outer asphalt edges
  const Mo = int(P(n1, hw), u, P(n2, hw), w);
  const r = 3, t = r / Math.tan(phi / 2);
  const T1 = add(Mo, u, -t), T2 = add(Mo, w, -t);
  const C = add(T1, n1, r);
  const nrm = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const a1 = Math.atan2(T1[1] - C[1], T1[0] - C[0]), a2 = Math.atan2(T2[1] - C[1], T2[0] - C[0]);
  const mo = [u[0] - w[0], u[1] - w[1]], am = Math.atan2(mo[1], mo[0]);
  let sw = nrm(a2 - a1); if (Math.abs(nrm(am - a1)) > Math.abs(sw)) sw += sw > 0 ? -2 * Math.PI : 2 * Math.PI;
  const NA = 10, arc = [], arcN = [];
  for (let i = 0; i <= NA; i++) { const a = a1 + sw * i / NA; arc.push([C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]); arcN.push([Math.cos(a), Math.sin(a)]); }
  // asphalt fill: fan from the node over the wedge, half a metre into each carriageway so no seam shows
  const ASPH = hb('#525355');
  const fill = new GB(false);
  const bound = [add(P(n1, hw), u, -1.2), T1, ...arc.slice(1, NA), T2, add(P(n2, hw), w, -1.2)];
  const v0 = fill.v; fill.ensure(bound.length + 1);
  fill.vert(E[0], 0.02, E[1], 0, 1, 0, ASPH);
  for (const p of bound) fill.vert(p[0], 0.02, p[1], 0, 1, 0, sh(ASPH, 0.97 + 0.06 * ((p[0] * 7 % 13) / 13)));
  for (let i = 0; i < bound.length; i++) fill.triUp(v0, v0 + 1 + i, v0 + 1 + (i + 1) % bound.length);
  const fm = fill.mesh(M_ASPH); if (fm) { fm.renderOrder = -33.8; fm.receiveShadow = true; fm.frustumCulled = false; scene.add(fm); }
  // a walk ribbon along a path with per-point outward normals: top at WH+0.03, skirt outside, kerb face inside,
  // square end caps; each face takes its normal from the outward direction, so the path may run either way
  const PAVE = hb('#8c8881'), CURB = hb('#a9a69e'), SC = sh(PAVE, 0.72);
  function walkWrap(pts, nrm, mit, sand) {
    const n = pts.length, b = new GB(false), v = b.v; b.ensure(n * 2);
    const inn = [], out = [];
    for (let i = 0; i < n; i++) {
      const m = mit ? mit[i] : 1, a = 0, o = 2.7 * m;
      const xi = pts[i][0] + nrm[i][0] * a, zi = pts[i][1] + nrm[i][1] * a, xo = pts[i][0] + nrm[i][0] * o, zo = pts[i][1] + nrm[i][1] * o;
      b.vert(xi, WH + 0.03, zi, 0, 1, 0, PAVE); b.vert(xo, WH + 0.03, zo, 0, 1, 0, sh(PAVE, 1.04));
      inn.push([xi, zi]); out.push([xo, zo]);
    }
    for (let i = 0; i < n - 1; i++) { const k = v + 2 * i; b.triUp(k, k + 1, k + 3); b.triUp(k, k + 3, k + 2); }
    // after the carriageways and the asphalt fill (which write no depth): a walk laid earlier would be painted over
    // by the road it meets, leaving only its kerb faces
    const wm = b.mesh(M_PAVE); if (wm) { wm.renderOrder = -33.7; wm.receiveShadow = true; wm.frustumCulled = false; scene.add(wm); }
    for (let i = 0; i < n - 1; i++) {
      const ox = (nrm[i][0] + nrm[i + 1][0]) / 2, oz = (nrm[i][1] + nrm[i + 1][1]) / 2, ol = Math.hypot(ox, oz) || 1;
      const [x0, z0] = out[i], [x1, z1] = out[i + 1];
      polyA(G, [[x0, -0.12, z0], [x1, -0.12, z1], [x1, WH + 0.03, z1], [x0, WH + 0.03, z0]], SC, ox / ol, 0, oz / ol);
      const [u0, z0i] = inn[i], [u1, z1i] = inn[i + 1];
      const c0x = u0 - nrm[i][0] * 0.06, c0z = z0i - nrm[i][1] * 0.06, c1x = u1 - nrm[i + 1][0] * 0.06, c1z = z1i - nrm[i + 1][1] * 0.06;
      polyA(G, [[c0x, 0, c0z], [c1x, 0, c1z], [c1x, WH + 0.05, c1z], [c0x, WH + 0.05, c0z]], sh(CURB, 0.88), -ox / ol, 0, -oz / ol);
      polyA(G, [[c0x, WH + 0.05, c0z], [c1x, WH + 0.05, c1z], [u1 + nrm[i + 1][0] * 0.2, WH + 0.05, z1i + nrm[i + 1][1] * 0.2], [u0 + nrm[i][0] * 0.2, WH + 0.05, z0i + nrm[i][1] * 0.2]], sh(CURB, 1.06), 0, 1, 0);
      if (sand) polyA(G, [[x0, 0.04, z0], [x1, 0.04, z1], [x1 + nrm[i + 1][0] * 0.6, 0.04, z1 + nrm[i + 1][1] * 0.6], [x0 + nrm[i][0] * 0.6, 0.04, z0 + nrm[i][1] * 0.6]], sand, 0, 1, 0);
    }
    for (const [i, sgn] of [[0, -1], [n - 1, 1]]) {
      const j = i === 0 ? 1 : n - 2, tx = (pts[j][0] - pts[i][0]) * sgn, tz = (pts[j][1] - pts[i][1]) * sgn;
      polyA(G, [[inn[i][0], -0.12, inn[i][1]], [out[i][0], -0.12, out[i][1]], [out[i][0], WH + 0.03, out[i][1]], [inn[i][0], WH + 0.03, inn[i][1]]], SC, tx, 0, tz);
    }
  }
  // outside: from the lane's raised walk, round the tangent arc, into the continuation's walk
  const op = [add(P(n1, hw), u, -4.5), T1, ...arc.slice(1, NA), T2, add(P(n2, hw), w, 4.5)];
  const on = [n1, n1, ...arcN.slice(1, NA), n2, n2];
  walkWrap(op, on, null, SAND);
  // inside: the lane has only a grass verge, so no walk comes in on its side; the continuation's inner walk is carried
  // round the mitred inner corner and closed with a metre of return along the lane's verge edge
  const Ms = int(P(n1, -hw), u, P(n2, -hw), w);
  const ip = [add(Ms, u, -1), Ms, add(P(n2, -hw), w, 2.2), add(P(n2, -hw), w, 4.5)];
  const mn = [-(n1[0] + n2[0]), -(n1[1] + n2[1])], ml = Math.hypot(mn[0], mn[1]);
  const mmit = 1 / Math.max(0.5, ml / 2);
  const in2 = [-n2[0], -n2[1]], in1 = [-n1[0], -n1[1]];
  walkWrap(ip, [in1, [mn[0] / ml, mn[1] / ml], in2, in2], [1, mmit, 1, 1], SAND2);
}

export { lmDarba };
