/* ---------- the shops: halls one walks, drives and shoots through ----------
   One plan for the page and for the game server, as for the warehouses (warehouses.mjs). Every store with a building of its
   own and every shopping centre of the city is a hall: walls WALL_T thick, a wide entrance in the photographed front, a
   loading gate in another wall and a lane between them, LANE metres to either side of its line, that nothing stands on: a
   body, a bullet, a bot and a car go in at one end and out at the other. The front is glass one sees and shoots through
   (wins). What stands inside is laid out by shop-layout.mjs. A store that is a tenant of a hollow house keeps that house
   and gets a shop door in the glazed front (TENANTS). The stores at the filling stations are not here (src/landmarks/fuel.js).

   A plan: { id, shop, a, brand, kind, outer, inner, h, ceil, doors, wins, lane, props, zones }
   - doors [{ x, z on the outer face, tx, tz along it, nx, nz out, w, ht, gate, edge, s }], the first is the entrance;
   - wins: panes in the outer wall { x1, z1, tx, tz, nx, nz, s0, s1, y0, y1, panes }, heights over the level the
     house stands at (gb), as the landmark lays its glass;
   - lane [[x, z], …] from the entrance to the gate;
   - props and zones: shop-layout.mjs. Heights over the floor. */
import { WALL_T, area2, bboxOf, edgeDist, floorLevel, footprints, insetOk, offsetRing, pip } from './warehouses.mjs';
import { layoutMall, layoutMarket } from './shop-layout.mjs';
import { layoutDiy, layoutKsenukai } from './shop-diy.mjs';
import { WINS } from './shop-wins.mjs';
import { FRAME, depoAt } from '../landmarks/depo-plan.mjs';
import { DOORS, KS_FRAME, ksAt } from '../landmarks/ksenukai-plan.mjs';

const FRONT = { w: 4.2, h: 2.9 }, GATE = { w: 4.6, h: 3.6 }, SIDE = { w: 2.6, h: 2.6 }, CEIL = 5.2;
/* a: the address; p: a point inside; e: the entrance, or pk: the car park the front faces; h: the height the walls are drawn
   to at least (src/landmarks/shops.js STY); glaze, gW: how much of the front is glass, as a share or in metres, gT: up to
   what height; brand: the chain, whose colours and signs hang inside; at: the entrance by hand, reach: how far before the wall the
   landmark's vestibule is cut open with the door; gate: the other end of the
   lane by hand, more: further ways in [x, z, width]; via: the turns of the lane; core: the outline without its small steps, where
   the walls cannot be drawn in along it, or the part of the house that is hollow, where its other end stands in a hill: with
   low the floor lies on the ground inside the core and not as high as the hill; lanes: the lanes by hand, for the shopping centres with a street of shops along each
   (kind 'mall'; 'diy': a builders' store, shop-diy.mjs), lw: how wide their openings, porch: no landmark draws its entrances, they get a canopy with the name of the chain, joint: those into the part next door; anchors: which shop is where */
const STORES = [
  { a: 'Šaurā iela 31', brand: 'beta', p: [384, -1289.4], pk: [402.8, -1285], h: 4.2, glaze: 0.85, gT: 2.8 },
  { a: 'Puškina iela 14', brand: 'beta', p: [-93.6, 1068], at: [-102.5, 1069.5], h: 4.2, glaze: 0.85, gT: 2.8 },
  { a: 'Inženieru iela 1', brand: 'beta', p: [1313.5, -1186.9], h: 12.6, ceil: 3.6, core: [1312.7, -1199.7, 1325.1, -1190.6, 1321.2, -1185.6, 1318.9, -1187.4, 1304.5, -1169.2, 1306.9, -1167.2, 1302.8, -1162, 1290.6, -1171.65], lanes: [[[1317.5, -1196.6], [1294.5, -1168.5]]], more: [[1309.2, -1195.4]] },
  { a: '18. novembra iela 146', brand: 'lidl', p: [800.4, 505.6], pk: [791.6, 539.9], h: 7.2, glaze: 1, gT: 4.2, low: true, core: [797.3, 482.5, 841.1, 482.5, 811.7, 512.7, 811.7, 516.7, 796.6, 532.5, 795.5, 533.5, 770.7, 509.7, 771.7, 508.6, 772.9, 507.4],
    osm: [825.4, 453.8, 847.7, 475.7, 811.7, 512.7, 811.7, 516.7, 796.6, 532.5, 795.5, 533.5, 770.7, 509.7, 771.7, 508.6, 772.9, 507.4] },
  { a: 'Cietokšņa iela 74', brand: 'lidl', p: [-1847.5, 430.6], pk: [-1890, 440], h: 7.2, glaze: 1, gT: 4.2 },
  { a: 'Piekrastes iela 29', brand: 'maxima', p: [-529, -1895], e: [-533.7, -1877.7], drop: [[-524.3, -1908.6]], h: 5.0, gW: 5.6, gT: 2.65 },
  { a: 'Smilšu iela 98A', brand: 'maxima', gate: [837.8, -760.2], p: [824.7, -760.3], pk: [811.9, -776.6], h: 4.8, gW: 7.2, gT: 2.85 },
  { a: 'Aveņu iela 35B', brand: 'maxima', p: [-867.7, -2435.4], e: [-865.1, -2447.6], h: 5.4, gW: 6.4, gT: 3.25 },
  { a: 'Arhitektu iela 3', brand: 'maxima', p: [1230.9, -1012.4], e: [1257.4, -1029.1], h: 6.2, gW: 8.4, gT: 3.45 },
  { a: 'Cietokšņa iela 60', brand: 'maximaXX', at: [-1215.4, 796.6], reach: 3.2, p: [-1183.7, 844.8], e: [-1224.4, 804.6], pk: [-1151.2, 829.1], h: 6.6 },
  { a: 'Strādnieku iela 103', brand: 'maxima', kind: 'mall', porch: true, p: [1215.2, 153.3], h: 9.3, ceil: 4.2, lanes: [[[1211, 143.7], [1232.8, 181.9]], [[1203.5, 165.5], [1218.6, 156.9]]], anchors: [{ p: [1213, 173], trade: 'market', brand: 'maxima' }] },
  { a: 'Inženieru iela 3', brand: 'mego', p: [1332.6, -1149.9], pk: [1358, -1134], h: 7.6, glaze: 0.5, gT: 3.6 },
  { a: 'Valkas iela 1A', brand: 'mego', p: [1295.4, 316.8], pk: [1280, 310.4], h: 7.6, glaze: 0.5, gT: 3.6 },
  { a: 'Aveņu iela 26', brand: 'mego', p: [-791.3, -2082.8], pk: [-823.8, -2101.3], h: 7.6, glaze: 0.5, gT: 3.6, osm: [-789.6, -2118, -792.7, -2113.4, -793.8, -2111.7, -815.2, -2080.1, -823.6, -2067.8, -821.8, -2066.5, -820.1, -2065.1, -818.5, -2063.9, -816.1, -2051, -812, -2048.4, -802.1, -2063.5, -786.7, -2053.8, -757.9, -2096.5, -781.2, -2112.2, -784.9, -2114.8, -787.3, -2116.4] },
  { a: 'Kandavas iela 19', brand: 'fixprice', p: [-1330, 775], h: 6.2, ceil: 3.6, w: 4.2, lanes: [[[-1314.8, 781.3], [-1347.7, 766.7]]] },
  { a: 'Vaļņu iela 27A', brand: 'mego', p: [-2071.9, -482.2], pk: [-2051.2, -488.9], h: 7.6, glaze: 0.5, gT: 3.6 },
  { a: 'Rīgas iela 9', brand: 'mego', kind: 'mall', p: [-1382.5, 1183.3], h: 13, lanes: [[[-1367, 1205.5], [-1400, 1140.3]], [[-1343, 1184.6], [-1379, 1177.5]]], lw: [0, 4.2], more: [[-1398.9, 1217.7, 2.4]], joint: [[-1398.9, 1217.7]] },   // joint: the way into the café of the hotel (src/landmarks/latgola-plan.mjs)
  { a: 'Raipoles iela 11A', brand: 'mego', kind: 'mall', porch: true, p: [-864.6, -1984.2], h: 6.6, low: true, core: [-851, -2006.5, -834.7, -1996, -849.5, -1977, -850.5, -1953, -861, -1945, -876, -1923, -897.5, -1937.5, -902.5, -1944, -869, -1995, -861, -2006.5],
    lanes: [[[-846, -2001], [-886.6, -1929.6]]], anchors: [{ p: [-866, -1985], trade: 'market', brand: 'mego' }] },
  { a: 'Cietokšņa iela 72A', brand: 'rimi', p: [-1687.9, 483.9], pk: [-1630, 460], h: 6.2, glaze: 0.5, gT: 3.4, drop: [[-1671.0, 520.9]], more: [[-1673.7, 516.9, 3]] },
  { a: '18. novembra iela 136', brand: 'rimi', p: [691, 622.1], e: [698.3, 594.6], h: 6.2, glaze: 0.5, gT: 3.4 },
  { a: 'Smilšu iela 92B', brand: 'rimi', p: [884.7, -488.5], e: [861.9, -482.1], h: 6.2, glaze: 0.5, gT: 3.4 },
  { a: 'Stadiona iela 3G', brand: 'jysk', kind: 'mall', p: [-1401.46, 530.05], h: 9.6, lanes: [[[-1401, 555], [-1401, 498.5]], [[-1470, 530], [-1401, 530]]], more: [[-1388, 551]], anchors: [{ p: [-1396, 520], trade: 'home', brand: 'jysk' }] },
  { a: 'Arodu iela 21', brand: 'top', p: [54, 478], h: 9.0, at: [66.7, 495.2], gate: [32, 460.5] },
  { a: 'Ditton nams', brand: 'rimi', kind: 'mall', p: [-1400, 980], h: 9, lanes: [[[-1432, 903.5], [-1341.7, 1061.5]], [[-1321, 995], [-1386.5, 1037]]], joint: [[-1321, 995]], more: [[-1357.9, 1071.8, 2.1], [-1428.8, 966, 4.2], [-1321.6, 1047.4, 4.2]], anchors: [{ p: [-1335.5, 1006.1], trade: 'market', brand: 'rimi' }] },
  { a: 'Ditton nams, Pasāža', brand: 'ditton', kind: 'mall', p: [-1290, 960], h: 9, lanes: [[[-1232.5, 929], [-1321, 995]], [[-1283, 936], [-1254.5, 979.5]]], joint: [[-1232.5, 929], [-1321, 995]] },
  { a: 'Ditton nams, Hanza', brand: 'ditton', kind: 'mall', p: [-1210, 915], h: 9, lanes: [[[-1187, 897], [-1232.5, 929]]], joint: [[-1232.5, 929]] },
  // the builders' store: in by the western door of the middle part and out into the yard, and from the loading bay in the west; flat: the height is measured, the cadastre's 14 m is not
  { a: 'Stacijas iela 129K', brand: 'depo', kind: 'diy', p: [-1935, -235], h: 9.6, flat: true, ceil: 7.2, frame: FRAME, drop: [[-1845.7, -262.7], [-1917.9, -295.7]],
    lanes: [[depoAt(101.9, -93.35), depoAt(113, -93.35), depoAt(113, 0)], [depoAt(24.1, -73.1), depoAt(24.1, 0)]], lw: [4.6, 4.6], more: [[...depoAt(150.4, -93.35), 4.2], [...depoAt(158, 0), 3]] },
  // K SENUKAI: two lanes from the gates of the front into the yard behind, the drum of the entrance with a door on either side
  { a: 'Kraujas iela 2', brand: 'ksenukai', kind: 'diy', p: [-2020, 110], h: 8.6, flat: true, ceil: 6.4, frame: KS_FRAME, drop: [[-1998.8, 75.9]],
    lanes: [[ksAt(12.3, 0), ksAt(12.3, -42), ksAt(22, -42), ksAt(22, -77.9)], [ksAt(109, 0), ksAt(109, -77.9)]], lw: [4.6, 4.6], more: [...DOORS.map(d => [...ksAt(...d), 2.6]), [...ksAt(29.7, 0), 2.6], [...ksAt(62, -77.9), 2.6]] },
];
const TENANTS = [
  { a: 'Arodu iela 15', p: [-59.5, 576], e: [-52.0, 586.0], pk: [-5.8, 546.7], w: 2.6 },
  { a: 'Kandavas iela 5', p: [-1688, 991.4], e: [-1676.6, 999.1], pk: [-1676.6, 999.1], w: 2.4 },
];

function ringOf(rec, dec) {
  const r0 = rec[7]; if (!r0 || r0.length < 6) return null;
  return faced(Array.from(dec(r0)));
}
// the ring turned so that the normals of edgesOf face out
function faced(r) { if (r.length < 6) return null; if (area2(r) > 0) return r; const o = []; for (let i = (r.length >> 1) - 1; i >= 0; i--) o.push(r[2 * i], r[2 * i + 1]); return o; }
function hostOf(B, dec, p) {
  for (let id = 0; id < B.length; id++) {
    const rec = B[id]; if (!rec) continue; const r = ringOf(rec, dec); if (r && pip(p[0], p[1], r)) return { id, rec, outer: r };
  }
  return null;
}
function edgesOf(r) {
  const n = r.length >> 1, E = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = r[2 * i], az = r[2 * i + 1], bx = r[2 * j], bz = r[2 * j + 1], L = Math.hypot(bx - ax, bz - az) || 1;
    E.push({ i, x1: ax, z1: az, tx: (bx - ax) / L, tz: (bz - az) / L, nx: (bz - az) / L, nz: -(bx - ax) / L, L });
  }
  return E;
}
function frontEdge(r, S) {
  const E = edgesOf(r); let best = 0, bs = 1e9;
  for (const e of E) {
    if (e.L < 6) continue;
    const mx = e.x1 + e.tx * e.L / 2, mz = e.z1 + e.tz * e.L / 2; let s;
    if (S.e) { const t = Math.max(0, Math.min(1, ((S.e[0] - e.x1) * e.tx + (S.e[1] - e.z1) * e.tz) / e.L)); s = Math.hypot(S.e[0] - e.x1 - e.tx * e.L * t, S.e[1] - e.z1 - e.tz * e.L * t); }
    else if (S.pk) { const dx = S.pk[0] - mx - e.nx * 4, dz = S.pk[1] - mz - e.nz * 4, d = Math.hypot(dx, dz) || 1; s = d - 30 * (dx * e.nx + dz * e.nz) / d - 0.25 * Math.min(e.L, 40); }
    else s = Math.hypot(S.p[0] - mx, S.p[1] - mz);
    if (s < bs) { bs = s; best = e.i; }
  }
  return best;
}
const along = (e, q) => (q[0] - e.x1) * e.tx + (q[1] - e.z1) * e.tz;
const offEdge = (e, q) => { const t = Math.max(0, Math.min(e.L, along(e, q))); return Math.hypot(q[0] - e.x1 - e.tx * t, q[1] - e.z1 - e.tz * t); };
const nearestEdge = (E, q, min = 3) => E.filter(e => e.L >= min).reduce((a, e) => offEdge(e, q) < offEdge(a, q) ? e : a);

/* An opening W wide and H high at s along the edge e: null where a house or a fence stands before it, where the wall has no
   room for it or where another opening is too near. joint: it leads into the house next door */
function opening(X, e, s, W, H, { gate = false, joint = false, reach = 3.5 } = {}) {
  const { outer, inner, doors, blocked } = X;
  if (e.L < W + 0.9) return null; s = Math.max(W / 2 + 0.45, Math.min(e.L - W / 2 - 0.45, s));
  const x = e.x1 + e.tx * s, z = e.z1 + e.tz * s;
  if (!joint) for (const [a, d] of [[0, 0.9], [0, 2.4], [0, reach], [-W / 2, 1.1], [W / 2, 1.1], [-W / 2 + 0.4, reach], [W / 2 - 0.4, reach]]) { const px = x + e.tx * a + e.nx * d, pz = z + e.tz * a + e.nz * d; if (blocked(px, pz) || pip(px, pz, outer)) return null; }
  for (const a of [-W / 2 - 0.15, 0, W / 2 + 0.15]) if (!pip(x + e.tx * a - e.nx * (WALL_T + 0.7), z + e.tz * a - e.nz * (WALL_T + 0.7), inner)) return null;
  if (doors.some(d => Math.hypot(d.x - x, d.z - z) < (d.w + W) / 2 + 1.2)) return null;
  return { x, z, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, w: W, ht: H, gate, edge: e.i, s, joint };
}
const shifts = (n, step) => [0, ...Array.from({ length: n }, (_, k) => [(k + 1) * step, -(k + 1) * step]).flat()];
function place(X, e, s, W, H, opt, n = 8) { for (const ds of shifts(n, 0.5)) { const d = opening(X, e, s + ds, W, H, opt); if (d) return d; } return null; }

// a way LANE wide on either side from a to b keeps off the walls (not at its ends, which are openings)
function open(inner, a, b, endA, endB) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.8);
  for (let i = 0; i <= n; i++) { const t = L * i / n, x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (endA && t < 2.4 || endB && L - t < 2.4) continue; if (!pip(x, z, inner) || edgeDist(inner, x, z) < 2.1) return false; }
  return true;
}
/* The lane from the entrance D: to a gate in another wall, straight through the hall if it can be, else with one turn or two */
function gateFor(X, D, H) {
  const { E, inner } = X; let best = null; const from = [D.x, D.z], in0 = [-D.nx, -D.nz];
  const offer = (d, pts, cost) => { for (let i = 1; i < pts.length; i++) if (!open(inner, pts[i - 1], pts[i], i === 1, i === pts.length - 1)) return; const L = pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0); if (L < 6) return; cost += pts.length * 9 - Math.min(L, 60) * 0.12; if (!best || cost < best.cost) best = { cost, d, lane: pts }; };
  for (const e of E) {
    if (e.L < GATE.w + 1) continue; const c = e.nx * D.nx + e.nz * D.nz, straight = along(e, from) + (in0[0] * e.tx + in0[1] * e.tz) * ((e.x1 - from[0]) * e.nx + (e.z1 - from[1]) * e.nz) / ((in0[0] * e.nx + in0[1] * e.nz) || 1e-9);
    const S = new Set([straight]); for (let s = GATE.w / 2 + 0.5; s < e.L - GATE.w / 2; s += 1) S.add(s);
    for (const s of S) {
      const d = opening(X, e, s, GATE.w, H, { gate: true, reach: 5 }); if (!d) continue; const to = [d.x, d.z];
      if (c < -0.9) {
        const off = (to[0] - from[0]) * D.tx + (to[1] - from[1]) * D.tz, dep = (to[0] - from[0]) * in0[0] + (to[1] - from[1]) * in0[1]; if (dep < 5) continue;
        if (Math.abs(off) < 0.12 * dep) offer(d, [from, to], Math.abs(off)); else for (const f of [0.35, 0.5, 0.65]) { const a = [from[0] + in0[0] * dep * f, from[1] + in0[1] * dep * f], b = [to[0] - in0[0] * dep * (1 - f), to[1] - in0[1] * dep * (1 - f)]; offer(d, [from, a, b, to], 2 + Math.abs(off) * 0.05); }
      } else if (c < 0.6) {   // round one corner
        const k = -((from[0] - to[0]) * d.tx + (from[1] - to[1]) * d.tz) / ((in0[0] * d.tx + in0[1] * d.tz) || 1e-9); if (k < 5) continue; const m = [from[0] + in0[0] * k, from[1] + in0[1] * k];
        if ((m[0] - to[0]) * -d.nx + (m[1] - to[1]) * -d.nz > 4) offer(d, [from, m, to], 0);
      }
    }
  }
  return best;
}

/* The windows between the frames of the front: the modules the landmark lays there (storeBox in src/landmarks/shops.js),
   or, where it draws the store in its own way, the glass it lays along the walls (shop-wins.mjs) */
function windows(S, E, D, gw, sc, floorless) {
  const out = [], fi = D.edge;
  const add = (e, s0, s1, y0, y1, X) => {
    for (const d of X) if (d.edge === e.i) { const a = d.s - d.w / 2 - 0.14, b = d.s + d.w / 2 + 0.14; if (s1 <= a || s0 >= b) continue; const P = [[s0, a], [b, s1]].filter(q => q[1] - q[0] > 0.45); for (const [p, q] of P) add(e, p, q, y0, y1, X.filter(o => o !== d)); return; }
    y0 = Math.max(y0, 0.3); if (s1 - s0 > 0.4 && y1 - y0 > 0.8) out.push({ x1: e.x1, z1: e.z1, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, s0, s1, y0, y1, panes: Math.max(1, Math.min(3, Math.round((s1 - s0) / 1.0))) });
  };
  if (gw && !WINS[S.a]) { const e = E[fi], m = Math.max(1, Math.round(gw / (S.brand === 'beta' ? 4.2 : 3))), mw = gw / m, k0 = S.brand === 'beta' ? 0.45 : 0; for (let k = 0; k < m; k++) add(e, sc - gw / 2 + k * mw + k0, sc - gw / 2 + (k + 1) * mw - k0, k0 ? 0.35 : 0.1, S.gT, floorless); }
  const q = WINS[S.a] || []; for (let k = 0; k < q.length; k += 6) { const a = [q[k], q[k + 1]], b = [q[k + 2], q[k + 3]], e = nearestEdge(E, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 1), p = along(e, a), r = along(e, b); add(e, Math.min(p, r), Math.max(p, r), q[k + 4], q[k + 5], floorless); }
  return out;
}

const OSM_ID = 1e6;   // the plans of the stores the cadastre does not know are numbered from here
function shopPlans(B, dec, holesOf, fp = footprints(B, dec), obstacles = null) {
  const plans = new Map();
  STORES.forEach((S, no) => {
    const host = S.osm ? { id: OSM_ID + no, rec: null, outer: faced(S.osm.slice()) } : hostOf(B, dec, S.p); if (!host) return;
    const { id, rec, outer } = host; if (!S.osm && holesOf(id, [outer]).length) return;
    const inner = innerRing(S.core || outer); if (!inner) return;
    // the canopies of the data a store draws itself: neither the page nor the server keeps them
    const drop = []; if (S.osm || S.drop) fp.all.forEach((b, k) => { if (k === id || !b) return; const c = mid(b.r); if (S.osm ? pip(c[0], c[1], outer) : S.drop.some(q => pip(q[0], q[1], b.r))) drop.push(k); });
    const blocked = (x, z) => { let hit = fp.other(id, x, z) && !drop.some(k => pip(x, z, fp.all[k].r)); if (!hit && obstacles) obstacles.fences.near(x, z, 0.5, () => { hit = true; }); return hit; };
    const h = S.flat ? S.h : Math.max(rec ? rec[1] / 10 : 0, S.h), ceil = S.ceil || Math.min(CEIL, h - 0.5), E = edgesOf(outer), X = { outer, inner, E, doors: [], blocked }, gh = Math.min(GATE.h, ceil - 0.5), fh = Math.min(S.gT ? S.gT - 0.3 : FRONT.h, FRONT.h, ceil - 0.45);
    let lanes = [], gw = 0, sc = 0;
    const joints = (x, z) => (S.joint || []).some(j => Math.hypot(j[0] - x, j[1] - z) < 1);
    const end = (q, i, w) => { const e = nearestEdge(E, q), d = offEdge(e, q) < 3 && place(X, e, along(e, q), w || S.w || (i ? GATE.w : 5), Math.min(3.4, ceil - 0.5), { gate: true, joint: joints(q[0], q[1]) }); if (d) X.doors.push(d); return d ? [d.x, d.z] : q; };
    if (S.lanes) lanes = S.lanes.map((l, k) => l.map((q, i) => i === 0 || i === l.length - 1 ? end(q, i, S.lw?.[k]) : q));
    else {
      const e = E[S.at ? nearestEdge(E, S.at).i : frontEdge(outer, S)];
      if (S.glaze || S.gW) { gw = S.glaze === 1 ? e.L - 1.4 : Math.min(e.L - 1.2, S.gW || Math.max(6, e.L * S.glaze)); sc = Math.max(gw / 2 + 0.7, Math.min(e.L - gw / 2 - 0.7, S.glaze === 1 ? e.L / 2 : along(e, S.e || S.pk || S.p))); }
      const m = Math.max(1, Math.round(gw / (S.brand === 'beta' ? 4.2 : 3))), s = S.at ? along(e, S.at) : gw ? sc - gw / 2 + (Math.floor(m / 2) + 0.5) * gw / m : along(e, S.e || S.pk || S.p), D = place(X, e, s, Math.min(S.w || FRONT.w, e.L - 1.2), fh, {}, 12); if (!D) return;
      X.doors.push(D); const g = S.gate ? (() => { const f = nearestEdge(E, S.gate), d = place(X, f, along(f, S.gate), GATE.w, gh, { gate: true }); return d && { d, lane: [[D.x, D.z], ...(S.via || []), [d.x, d.z]] }; })() : gateFor(X, D, gh);
      if (g) { X.doors.push(g.d); lanes = [g.lane]; } else lanes = [[[D.x, D.z], [D.x - D.nx * 6, D.z - D.nz * 6]]];
    }
    for (const [x, z, w] of S.more || []) { const e = nearestEdge(E, [x, z]), d = place(X, e, along(e, [x, z]), w || SIDE.w, Math.min(SIDE.h, ceil - 0.5), { joint: joints(x, z) }); if (d) X.doors.push(d); }
    if (!X.doors.length) return; if (S.lanes) X.doors.forEach((d, k) => { d.front = S.kind === 'mall' ? !d.joint : k === 0 && S.brand !== 'ksenukai'; });   // front: a gate the visitors go in by, a glass door
    const F = (S.kind === 'mall' ? layoutMall : S.brand === 'ksenukai' ? layoutKsenukai : S.kind === 'diy' ? layoutDiy : layoutMarket)({ id, inner, doors: X.doors, lanes, ceil, anchors: S.anchors, frame: S.frame });
    const wins = windows(S, E, X.doors[0], gw, sc, X.doors);
    // t: how thick the wall is at an opening, where the hall is drawn in from the outline or a step of it was left out
    for (const d of X.doors) d.t = thick(inner, d.x, d.z, d); for (const w of wins) { const s = (w.s0 + w.s1) / 2; w.t = thick(inner, w.x1 + w.tx * s, w.z1 + w.tz * s, w); }
    plans.set(id, { id, shop: true, mall: S.kind === 'mall', diy: S.kind === 'diy', a: S.a, brand: S.brand, outer, inner, h, ceil, doors: X.doors, wins, lanes, props: F.props, zones: F.zones, drop, osm: !!S.osm, low: !!S.low, reach: S.reach, porch: S.porch,
      navs: lanes.flatMap(l => l.slice(1).flatMap((b, i) => { const a = l[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), out = []; for (let s = 9; s < L - 7; s += 9) out.push({ x: a[0] + (b[0] - a[0]) * s / L, z: a[1] + (b[1] - a[1]) * s / L, nx: (b[0] - a[0]) / L, nz: (b[1] - a[1]) / L, w: 4 }); return out; })) });
  });
  return plans;
}
// from (x, z) on the outer face along −n to the inner one
function thick(inner, x, z, { nx, nz }) {
  let best = Infinity; const n = inner.length >> 1;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = inner[2 * i] - x, az = inner[2 * i + 1] - z, dx = inner[2 * j] - x - ax, dz = inner[2 * j + 1] - z - az, k = dx * nz - dz * nx; if (Math.abs(k) < 1e-9) continue; const u = (az * nx - ax * nz) / k, t = -((ax + dx * u) * nx + (az + dz * u) * nz); if (u >= 0 && u <= 1 && t > 0) best = Math.min(best, t); }
  return best < 3 ? best : WALL_T;
}
// the inner faces of the walls: the outline drawn in by WALL_T, its small steps (a drainpipe's, a pier's) left out where they do not fit
function innerRing(outer) {
  let r = outer; for (let k = 0; k < 30; k++) {
    const q = offsetRing(r, -WALL_T); if (insetOk(r, q)) { let ok = true; for (let i = 0; i < q.length; i += 2) if (!pip(q[i], q[i + 1], outer) || edgeDist(outer, q[i], q[i + 1]) < 0.12) ok = false; if (ok) return q; }
    const n = r.length >> 1; let bi = -1, bl = 2.6; for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(r[2 * j] - r[2 * i], r[2 * j + 1] - r[2 * i + 1]); if (L < bl) { bl = L; bi = i; } } if (bi < 0 || n < 5) return null;
    // a short edge goes: of its two ends the one that leaves the ring inside the outline
    const cut = i => { const o = []; for (let k = 0; k < n; k++) if (k !== i % n) o.push(r[2 * k], r[2 * k + 1]); return o; }, a = cut(bi), b = cut(bi + 1); r = Math.abs(area2(a)) < Math.abs(area2(b)) ? a : b;
  }
  return null;
}
// the level a store stands at, its walls and its glass counted from there: gb as of any house, but one the page builds by
// itself on the slope of a hill (osm, low) goes down to its floor fa
const shopBase = (plan, gb, fa) => plan.osm && plan.low ? fa - 0.1 : gb;
/* The ramps before the openings: where the ground outside lies lower than the floor fa, one no steeper than a car takes.
   A door into the part of the centre next door goes down to the floor there. plans: all of them
   → [{ d, out: how far it runs, w: half its width, y0: the ground at its foot, y1, … }] */
function shopRamps(plan, fa, ground, plans) {
  const out = [];
  for (const d of plan.doors) {
    const next = d.joint ? floorAt(plans, ground, d.x + d.nx * 1.5, d.z + d.nz * 1.5) : null; if (d.joint && next == null) continue;
    const g = next != null ? () => next : v => { let y = 1e9; for (const s of [-0.4, 0, 0.4]) y = Math.min(y, ground(d.x + d.nx * v + d.tx * d.w * s, d.z + d.nz * v + d.tz * d.w * s)); return y; };
    if (fa - g(0.35) < 0.07) continue; let v = 0.5; while (v < 16 && fa - g(v) > v * (d.gate || d.w > 4 ? 0.19 : 0.24)) v += 0.25;
    // for rampY of warehouses.mjs: its foot away from the wall, its head at it; the ring goes on through the doorway
    const w = d.w / 2 + 0.3, ring = []; for (const [a, b] of [[-w, v], [w, v], [w, 0], [d.w / 2, 0], [d.w / 2, -d.t - 0.05], [-d.w / 2, -d.t - 0.05], [-d.w / 2, 0], [-w, 0]]) ring.push(d.x + d.tx * a + d.nx * b, d.z + d.tz * a + d.nz * b);
    out.push({ d, shop: true, out: v, w, y0: Math.min(fa, g(v)), y1: fa, ring, bb: bboxOf(ring), cx: d.x + d.nx * v / 2, cz: d.z + d.nz * v / 2, ux: -d.nx, uz: -d.nz, ha: v / 2 });
  }
  return out;
}
// the floor of the hall over (x, z), null outside them all: as the page and the server lay it (floorLevel over the level of the house)
function floorAt(plans, ground, x, z) {
  for (const p of plans.values()) {
    if (!p.shop || !pip(x, z, p.inner)) continue; let lo = 1e9, hi = -1e9; for (let i = 0; i < p.outer.length; i += 2) { const t = ground(p.outer[i], p.outer[i + 1]); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    return floorLevel(p, Math.min(hi - 0.15, lo + 2.5), ground);
  }
  return null;
}
const mid = r => { let x = 0, z = 0; const n = r.length >> 1; for (let i = 0; i < n; i++) { x += r[2 * i] / n; z += r[2 * i + 1] / n; } return [x, z]; };

function tryDoor(outer, inner, e, s, W, H, other, id, doors) {
  if (e.L < W + 1.2) return false;
  s = Math.max(W / 2 + 0.45, Math.min(e.L - W / 2 - 0.45, s));
  const x = e.x1 + e.tx * s, z = e.z1 + e.tz * s;
  for (const [a, d] of [[0, 0.9], [0, 2.4], [-W / 2, 1.1], [W / 2, 1.1]]) {
    const px = x + e.tx * a + e.nx * d, pz = z + e.tz * a + e.nz * d;
    if (other(id, px, pz) || pip(px, pz, outer)) return false;
  }
  for (const a of [-W / 2 - 0.15, 0, W / 2 + 0.15]) if (!pip(x + e.tx * a - e.nx * (WALL_T + 0.7), z + e.tz * a - e.nz * (WALL_T + 0.7), inner)) return false;
  if (doors.some(d => Math.hypot(d.x - x, d.z - z) < (d.w + W) / 2 + 1.4)) return false;
  doors.push({ x, z, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, w: W, ht: H, gate: false, edge: e.i, s });
  return true;
}
function shopDoors(homes, B, dec, fp = footprints(B, dec)) {
  const { other } = fp;
  for (const S of TENANTS) {
    const host = hostOf(B, dec, S.p); if (!host) continue;
    const p = homes.get(host.id); if (!p) continue;
    const outer = p.outer, inner = p.inner, E = edgesOf(outer), fi = frontEdge(outer, S), e = E[fi];
    const q = S.e || S.pk || S.p, gw = Math.min(e.L - 1.2, S.a.startsWith('Arodu') ? 12 : 14);
    const sc = Math.max(gw / 2 + 0.5, Math.min(e.L - gw / 2 - 0.5, along(e, q)));
    const hit = p.doors.find(d => d.edge === fi && Math.abs((d.s ?? along(e, [d.x, d.z])) - sc) < (d.w + S.w) / 2 + 0.6);
    if (hit) { hit.shop = true; hit.w = Math.max(hit.w, S.w); tenantShelves(p); continue; }
    const added = [];
    const ht = Math.min(2.35, (p.fh || 2.8) - 0.35);
    for (const ds of [0, 1.1, -1.1, 2.2, -2.2, 3.4, -3.4]) {
      if (tryDoor(outer, inner, e, sc + ds, S.w, ht, other, host.id, added)) {
        const d = added[0]; d.shop = true; d.k = 0;
        p.doors.push(d); break;
      }
    }
    tenantShelves(p);
  }
}

function tenantShelves(p) {
  const d = p.doors.find(q => q.shop); if (!d || !p.furn || p.shop) return;
  const ht = Math.min(1.85, (p.fh || 2.8) - 0.85);
  const put = (cx, cz, ha, hb, h, kind) => {
    if (!pip(cx, cz, p.inner) || edgeDist(p.inner, cx, cz) < 1.2) return;
    if (p.doors.some(q => Math.hypot(q.x - cx, q.z - cz) < 2.6)) return;
    if ((p.flights || []).some(s => Math.hypot(s.cx - cx, s.cz - cz) < s.ha + 2.2)) return;
    if (p.furn.some(f => Math.hypot(f.cx - cx, f.cz - cz) < 2.2)) return;
    p.furn.push({ cx, cz, ux: d.tx, uz: d.tz, ha, hb, y0: 0, ht: h, kind });
  };
  for (let row = 0; row < 3; row++) for (const side of [-2.5, 2.5]) put(d.x - d.nx * (3.4 + row * 3.1) + d.tx * side, d.z - d.nz * (3.4 + row * 3.1) + d.tz * side, 1.35, 0.36, ht, 7);
  put(d.x - d.nx * 4.4 + d.tx * 4.6, d.z - d.nz * 4.4 + d.tz * 4.6, 1.2, 0.42, 1.05, 7);
}

export { OSM_ID, STORES, TENANTS, shopBase, shopDoors, shopPlans, shopRamps };
