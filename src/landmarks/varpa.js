import { STATE } from '../core/state.js';
import { lmRegisterOutline } from './tv-tower.js';
import { lmBar, lmBlock, lmBoxL, lmBoxW, lmLathe, lmLit, lmOp, lmRow, lmWF } from './helpers.js';
import { LMT, lr } from './tiles.js';
import { LMWHITE, lmW } from './core.js';
import { M_ASPH, M_PAVE } from '../world/data.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { scene } from '../render/renderer.js';
import { GB, polyA } from '../core/geometry.js';
import { area2, hb, reversed, sh, triangulate } from '../core/util.js';

/* ---- Augšdaugavas novada Kultūras centrs "Vārpa", Dobeles iela 30 (1960) ----
   The cultural centre of the Augšdaugava municipality (until 2021 Daugavpils novada kultūras centrs), a Soviet-era
   house of culture renovated with a glazed entrance foyer. OpenStreetMap maps the outline (way 1486911573) but the
   cadastre dump in citydata.js predates it, so the whole building is drawn here from the OSM plan, like the Lidl on
   18. novembra iela. Massing and façades follow photographs (kulturasdati.lv 2022, visitdaugavpils.lv 2017) and the
   LGIA 8th-cycle orthophoto: towards Dobeles iela a three-storey white-render block with a grid of dark-brown framed
   windows over a glazed foyer, a folded-plate bronze canopy zigzagging above the doors, granite steps and a ramp;
   behind it the lower auditorium hall under a grey pitched roof with skylight monitors. The entrance canopy, three
   steps, ramp, four benches and a waste basket are mapped in OSM (ways 1486911575, 1487273515–18). Frame vp: origin
   at the south corner of the entrance front, u north-east into the building, v along the front (the body lies at v<0).
   City frame: x east, z south (z = (55.8825 − lat) · 111292.73). */
const VP = [197.6, 511.2, 0.676, -0.737];
const vpWin = () => ({ d: 0.18, lit: lmLit(0.35) });
// a tile of the detail atlas on the plane d behind the wall F, between s0..s1 and y0..y1
function vpPane(K, F, s0, s1, y0, y1, d, tile, lit) {
  const t = LMT[tile], a = F.at;
  K.det.q(a(s0, y0, d), a(s1, y0, d), a(s1, y1, d), a(s0, y1, d), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, lit ? 1 : 0);
}
function lmVarpa(K) {
  const f = VP, G = K.plain, at = (u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; };
  const WHITE = hb('#e8e4da'), PEBBLE = hb('#b3aca0'), BASE = hb('#6f6a63'), BRONZE = hb('#5a4632'), BRONZE_D = hb('#3a3228');
  const ROOF = hb('#5b5e61'), GRANITE = hb('#4a4c4e'), RAIL = hb('#8a8d90'), SOFFIT = hb('#2a2622');
  const stW = { tex: 1, col: WHITE, plinth: 0.45, pcol: BASE }, stP = { tex: 1, col: PEBBLE, plinth: 0.45, pcol: BASE };
  const coping = top => [[top - 0.12, top + 0.05, 0.07, hb('#cfcbc2')]];
  // the real OSM outline (way 1486911573) in the local frame — registered for collisions and the map below
  const OUT = [[0.29, -26.57], [0.27, -22.63], [0.19, -8.78], [0, 0], [10.94, 0.25], [10.98, -2.75], [42.59, -2.29],
    [42.95, -27.0], [10.97, -27.46], [11.0, -29.43], [-1.81, -29.62], [-1.86, -28.24], [-1.88, -26.58]];
  if (TERR.on) { let lo = 1e9, hi = -1e9; for (const [u, v] of OUT) { const [x, z] = lmW(f, u, v), t = terrainH(x, z); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    const base = Math.min(hi - 0.15, lo + 2.5); STATE.GBC = (x, y, z) => { const t = terrainH(x, z); return y <= 0.05 ? Math.min(base, t) - 0.25 - t - y : base - t; }; }

  // ---- the three-storey entrance block: white render, brown windows, a glazed ground-floor foyer ----
  const ops = [];
  for (const [y0, y1] of [[4.8, 6.3], [8.0, 9.5]]) lmRow(ops, 0, -2.0, 0, -27.0, 8, 2.4, y0, y1, 'vpWin3', vpWin());   // front upper windows
  for (const vv of [0, -29]) for (const [y0, y1] of [[4.8, 6.3], [8.0, 9.5]]) lmRow(ops, 2.0, vv, 9.0, vv, 3, 1.8, y0, y1, 'vpWin', vpWin());   // sides
  lmOp(ops, 5.5, 0, 1.2, 0.45, 2.6, 'vpSide', { d: 0.12, lit: lmLit(0.3) });   // service door on the car-park side
  lmOp(ops, 0, -14.5, 27.0, 0.45, 3.8, null, { d: 0.3 });   // the ground floor of the front, glazed below
  lmBlock(K, f, { poly: [[0, 0], [11, 0], [11, -29], [0, -29]], top: 11.0, st: stW, cornice: coping(11.0), roof: ROOF, roofY: 11.0 }, ops);
  // the foyer curtain wall: tall bronze-framed glazing with slim columns, the doors banded with frosted glass.
  // F runs from the south corner (v=0) toward the west corner, so s grows with -v.
  { const F = lmWF(lmW(f, 0, 0), lmW(f, 0, -29)), D = 0.3, lit = lmLit(0.7);
    for (let s = 1.0; s < 28.0; s += 1.5) { if (s > 20.6 && s < 24.2) continue; vpPane(K, F, s, Math.min(s + 1.5, 28.0), 0.45, 3.8, D, 'vpGlass', lit); }
    vpPane(K, F, 21.4, 23.8, 0.45, 3.25, D, 'vpDoor', true); vpPane(K, F, 21.4, 23.8, 3.25, 3.8, D, 'vpGlass', lit);
    for (let s = 1.0; s <= 28.0; s += 1.5) lmBoxW(G, F, s - 0.07, s + 0.07, 0.45, 3.8, D - 0.05, D + 0.06, BRONZE_D, false);
    lmBoxW(G, F, 1.0, 28.0, 3.8, 3.92, D - 0.05, D + 0.06, BRONZE_D, false);
    lmBoxW(G, F, 1.0, 28.0, 0.45, 0.6, D - 0.05, D + 0.06, BASE, false); }
  { const F = lmWF(lmW(f, 0, 0), lmW(f, 0, -29)); vpPane(K, F, 20.1, 25.1, 3.95, 5.15, -0.03, 'vpSign', true); }   // the name above the doors

  // ---- the folded-plate bronze canopy: a slab over the foyer whose fascia zigzags like a crown ----
  { const s0 = 0.6, s1 = 28.4, y0 = 3.82, y1 = 4.12;   // s along the front (F), d<0 projects in front of the wall
    const F = lmWF(lmW(f, 0, 0), lmW(f, 0, -29));
    lmBoxW(G, F, s0, s1, y0, y1, -1.9, 0.0, BRONZE);   // the slab projecting 1.9 m in front of the wall
    polyA(G, [F.at(s0, y0 - 0.01, -1.85), F.at(s1, y0 - 0.01, -1.85), F.at(s1, y0 - 0.01, -0.05), F.at(s0, y0 - 0.01, -0.05)], SOFFIT, 0, -1, 0);
    for (let s = s0 + 0.4; s < s1; s += 0.5) lmBar(G, F.at(s, y0 - 0.03, -1.8), F.at(s, y0 - 0.03, -0.1), 0.03, hb('#1f1c18'));
    const n = 18, per = (s1 - s0) / n, N = [F.nx, 0, F.nz];
    for (let k = 0; k < n; k++) { const a = s0 + k * per, b = a + per, m = (a + b) / 2;
      polyA(G, [F.at(a, y0, -1.9), F.at(m, y0, -1.9), F.at(m, 4.62, -1.9), F.at(a, 4.12, -1.9)], sh(BRONZE, 1.05), N[0], N[1], N[2]);
      polyA(G, [F.at(m, y0, -1.9), F.at(b, y0, -1.9), F.at(b, 4.12, -1.9), F.at(m, 4.62, -1.9)], sh(BRONZE, 0.9), N[0], N[1], N[2]); }
    lmBoxW(G, F, s0, s1, y1, y1 + 0.06, -1.96, -1.84, hb('#7a5c40'));   // the salmon-pink cap
  }

  // ---- granite steps and the ramp at the doors (s ≈ 22.6 along the front), stainless railings ----
  { const F = lmWF(lmW(f, 0, 0), lmW(f, 0, -29)), sc = 22.6;
    for (let k = 0; k < 3; k++) lmBoxW(G, F, sc - 1.7, sc + 1.7, 0, 0.45 - k * 0.15, -(k + 1) * 0.34, -k * 0.34, GRANITE);
    const va = sc + 2.0, vb = sc + 3.6;   // the ramp beside the doors
    polyA(G, [F.at(va, 0, -4.6), F.at(va, 0.45, -0.05), F.at(vb, 0.45, -0.05), F.at(vb, 0, -4.6)], sh(GRANITE, 1.05), 0, 1, 0);
    for (const vv of [va, vb]) { lmBar(G, F.at(vv, 0.9, -4.6), F.at(vv, 1.35, -0.05), 0.05, RAIL);
      for (const t of [0, 0.5, 1]) { const d = -4.6 + (-0.05 + 4.6) * t, y = 0.45 * t; lmBar(G, F.at(vv, y, d), F.at(vv, y + 0.9, d), 0.04, RAIL); } }
    lmBoxW(G, F, sc - 1.9, sc - 1.7, 0, 0.5, -1.6, -0.05, GRANITE);
  }

  // ---- four benches (no backrest, as mapped) and a waste basket on the plaza ----
  { const bench = (u, v) => { lmBoxL(G, f, u - 0.9, u + 0.9, v - 0.22, v + 0.22, 0.42, 0.5, hb('#8a6a48'));
      lmBoxL(G, f, u - 0.75, u - 0.6, v - 0.18, v + 0.18, 0, 0.42, hb('#4a4c4e')); lmBoxL(G, f, u + 0.6, u + 0.75, v - 0.18, v + 0.18, 0, 0.42, hb('#4a4c4e')); };
    bench(-4.2, -6.0); bench(-4.2, -11.0); bench(-4.2, -16.0); bench(-4.2, -27.0);
    const [bx, bz] = lmW(f, -4.0, -19.0); lmLathe(G, bx, bz, 0, [[0.22, 0], [0.26, 0.05], [0.24, 0.7], [0.26, 0.74], [0.2, 0.78]], 10, hb('#3f4245'));
  }

  // ---- the auditorium hall behind: a lower pebble-dash volume under a grey pitched roof ----
  { const o = [];
    for (const vv of [-2.5, -27]) lmRow(o, 13.0, vv, 41.0, vv, 9, 1.0, 2.6, 3.8, 'vpSide', vpWin());
    lmRow(o, 43, -5.0, 43, -24.0, 5, 1.0, 2.6, 3.8, 'vpSide', vpWin());
    lmOp(o, 43, -14.5, 1.6, 0.45, 2.6, 'vpSide', { d: 0.12, lit: lmLit(0.3) });
    lmBlock(K, f, { poly: [[11.05, -2.5], [43, -2.5], [43, -27], [11.05, -27]], top: 7.0, st: stP, cornice: coping(7.0) }, o);
    const u0 = 11.05, u1 = 43.2, v0 = -2.3, v1 = -27.2, vm = (v0 + v1) / 2, ye = 7.05, yr = 8.9, ev = [-f[3], f[2]], k = 1.85 / Math.hypot(1.85, (v0 - v1) / 2);
    polyA(G, [at(u0, v0, ye), at(u1, v0, ye), at(u1, vm, yr), at(u0, vm, yr)], sh(ROOF, 0.96), -ev[0] * k, 0.97, -ev[1] * k);
    polyA(G, [at(u1, v1, ye), at(u0, v1, ye), at(u0, vm, yr), at(u1, vm, yr)], sh(ROOF, 1.04), ev[0] * k, 0.97, ev[1] * k);
    polyA(G, [at(u0, v0, ye), at(u0, v1, ye), at(u0, vm, yr)], PEBBLE, -f[2], 0, -f[3]); polyA(G, [at(u1, v1, ye), at(u1, v0, ye), at(u1, vm, yr)], PEBBLE, f[2], 0, f[3]);
    lmBar(G, at(u0, vm, yr), at(u1, vm, yr), 0.12, hb('#4a4d50'));
    for (let u = 15; u < 41; u += 5.2) { const a = u, b = u + 2.6, w0 = vm + 2.2, w1 = vm - 2.2, y0 = 8.2, y1 = 9.5;
      lmBoxL(G, f, a, b, w1, w0, y0, y0 + 0.5, hb('#9a9d9f'), false);
      polyA(G, [at(a, w0, y0 + 0.5), at(b, w0, y0 + 0.5), at(b, vm, y1), at(a, vm, y1)], hb('#86a9ba'), -ev[0] * 0.6, 0.8, -ev[1] * 0.6);
      polyA(G, [at(b, w1, y0 + 0.5), at(a, w1, y0 + 0.5), at(a, vm, y1), at(b, vm, y1)], hb('#7fa2b3'), ev[0] * 0.6, 0.8, ev[1] * 0.6); }
  }

  // ---- the entrance block roof: a thin metal railing round the parapet ----
  { const y = 11.05; for (const [a, b] of [[[0.2, -0.2], [10.8, -0.2]], [[10.8, -0.2], [10.8, -28.8]], [[10.8, -28.8], [0.2, -28.8]], [[0.2, -28.8], [0.2, -0.2]]]) {
      const P = lmW(f, a[0], a[1]), Q = lmW(f, b[0], b[1]), L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), n = Math.max(2, Math.round(L / 1.6));
      lmBar(G, [P[0], y + 0.95, P[1]], [Q[0], y + 0.95, Q[1]], 0.05, RAIL);
      for (let i = 0; i <= n; i++) { const t = i / n, x = P[0] + (Q[0] - P[0]) * t, z = P[1] + (Q[1] - P[1]) * t; lmBar(G, [x, y, z], [x, y + 0.95, z], 0.04, RAIL); } }
    for (const [u, v] of [[3, -4], [7, -24], [9, -12]]) lmBoxL(G, f, u - 0.4, u + 0.4, v - 0.4, v + 0.4, 11.0, 11.6, hb('#a9acae'), false);
  }

  lmRegisterOutline(f, OUT);
  STATE.GBC = null;

  // ---- the site: paved plaza in front, lawn and trees, the car park on the south-east side ----
  const ground = (pts, mat, col, order) => {
    let r = []; for (const [x, z] of pts) r.push(x, z); r = new Float32Array(r); if (area2(r) < 0) r = reversed(r);
    const t0 = triangulate([r]), { flat, tris } = TERR.on ? subTris(t0.flat, t0.tris, 0.25) : t0, b = new GB(false); b.ensure(flat.length / 2); const v = b.v;
    for (let i = 0; i < flat.length; i += 2) b.vert(flat[i], 0, flat[i + 1], 0, 1, 0, col);
    for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
    const m = b.mesh(mat); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); } };
  const W = (u, v) => lmW(f, u, v);
  ground([W(-9, 1), W(0.2, 1), W(0.2, -30), W(-9, -30)], M_PAVE, hb('#a39e95'), -36.9);   // the entrance plaza
  ground([W(11, 8), W(44, 8), W(44, -2.4), W(11, -2.4)], M_ASPH, hb('#5a5b5c'), -34.4);   // the car park
  for (let u = 13; u < 42; u += 2.6) { const A = W(u, 7.2), B = W(u, 2.6); polyA(G, [[A[0], 0.02, A[1]], [B[0], 0.02, B[1]], [B[0] + 0.12, 0.02, B[1]], [A[0] + 0.12, 0.02, A[1]]], hb('#c9c9c4'), 0, 1, 0); }
  ground([W(-9, -30), W(2, -30), W(2, -33), W(-9, -33)], M_PAVE, hb('#7f9b52'), -37.2);   // lawn strips
  ground([W(-12, 1), W(-9, 1), W(-9, -33), W(-12, -33)], M_PAVE, hb('#7f9b52'), -37.2);
  const tree = (u, v, s) => { const [x, z] = W(u, v); lmLathe(G, x, z, 0, [[0.12 * s, 0], [0.1 * s, 1.6 * s], [0.06 * s, 2.4 * s]], 6, hb('#5a4632'));
    lmLathe(G, x, z, 2.2 * s, [[0, 0], [1.5 * s, 0.5 * s], [1.9 * s, 1.3 * s], [1.4 * s, 2.2 * s], [0, 2.8 * s]], 8, hb('#4f6b34')); };
  tree(-10.5, -4, 1.0); tree(-10.5, -14, 1.1); tree(-10.5, -24, 0.95); tree(-3, -31.5, 1.0); tree(0.5, -31.5, 0.9);
  for (const [u, v] of [[-2.5, -3.5], [-2.5, -20], [-6, -28]]) { const [x, z] = W(u, v); lmLathe(G, x, z, 0, [[0.5, 0], [0.62, 0.12], [0.55, 0.5], [0.4, 0.62], [0, 0.7]], 8, hb('#5f7a3a')); }
}

export { lmVarpa };