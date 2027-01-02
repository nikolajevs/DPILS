import * as THREE from 'three';
import { LMM, lmStd } from './index.js';
import { SPW_AXIS, spwCap } from './speedway-axis.mjs';
import { lmBar, lmBoxL, lmLathe } from './helpers.js';
import { LMWHITE, lmL, lmW } from './core.js';
import { AREAS, COL, M_MARK, matPlain } from '../world/data.js';
import { groundMaterial } from '../render/materials.js';
import { detailTex, glowTex } from '../render/textures.js';
import { scene } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { nearOnly } from '../render/near.js';
import { drawBaked, standBaked } from '../world/bake.js';
import { levelled } from '../world/terrain.js';
import { STATE } from '../core/state.js';
import { GB, polyA } from '../core/geometry.js';
import { bbox, hash, hb, lin, sh, triangulate } from '../core/util.js';
import { ADD } from '../render/add-blend.js';
import { Ink } from '../petera/shapes.js';
import { spwBeside } from '../speedway/house.js';
import { FLAGS, drawStands, seats } from '../speedway/stands.js';
import { drawYard, masts } from '../speedway/yard.js';

/* ---- Speedway stadium Lokomotīve, Jelgavas iela 54 ----
   The home of the speedway club Lokomotīve: the track opened in 1963 (405 m, 373 m since 1996). Here the track itself: the outer
   edge (the raceway area of OpenStreetMap, relation 20362487), the infield grass (way 803378638), the start and finish node, the
   fence round it, the seats of the stands, the lamps. The stands with their rooms, the paddock, the small houses and the entrances
   are in src/speedway/ (plan.mjs, hut-plan.mjs, yard-plan.mjs: what the page, the server and the bots go by; stands.js, yard.js,
   rooms.js: drawn). By the club's plan of the stadium (lokomotive.lv, 2026), its photographs and Mapillary (2019–2023): the start
   line before the VIP sector, gates to the track at the apex of each bend; the track is 11.2 m wide on the straights and 16.3 m in
   the bends; white boards with advertising on white posts along the straights, yellow air fences with a blue edge in the bends.
   Frame sp: origin in the middle of the track, u along its axis towards Puškina iela (south-east), v across it towards Jelgavas
   iela and stand A (south-west). The site is levelled in terrainInit. */
const SPW = { ...SPW_AXIS, pools: null };
const SEAT_R = 80;   // metres: a seat is two pixels of a phone wide there
const spwP = (u, v, y) => { const w = lmW(SPW.f, u, v); return [w[0], y, w[1]]; };
const spwN = (nu, nv) => [nu * SPW.f[2] - nv * SPW.f[3], nu * SPW.f[3] + nv * SPW.f[2]];   // a direction of the frame in the world
// OSM in the frame: the outer edge of the track, the edge of the infield grass, the lighting masts
const SPW_OUT = [[53, 43.1], [-51, 43.4], [-59.4, 42.4], [-67.4, 39.4], [-74.4, 34.8], [-79.5, 29.3], [-83.8, 23.4], [-86.3, 18.5], [-88.8, 11], [-89.6, 4.2], [-89.5, -4.7], [-87.7, -12.9], [-84.3, -20], [-79.5, -26.4], [-74.8, -31.1], [-68.1, -36.1], [-61.7, -39.5], [-53.7, -42.6], [-46.6, -43.8], [-37.8, -43.8], [48.5, -43.9], [54.7, -42.7], [59.8, -41.1], [64.4, -38.9], [69.2, -35.8], [73.5, -32.6], [78.3, -28.3], [82, -23.4], [86.1, -16.2], [87.8, -10.4], [88.8, -3.5], [88.9, 2.6], [87.2, 10.5], [85.4, 17.3], [81.7, 23.6], [77.9, 28.6], [74, 32.3], [69.6, 36], [64.7, 38.9], [59.7, 41.2], [53, 43.1]];
const SPW_IN = [[-45.9, 31.8], [-51.4, 30], [-56.5, 27.8], [-65, 21.7], [-68.8, 17.1], [-71.8, 11.9], [-73.6, 6.5], [-74.1, 1.3], [-73.3, -5.2], [-71.8, -11.3], [-68.6, -17.3], [-64, -22.2], [-58.9, -26.5], [-52.8, -29.7], [-46.4, -31.8], [-39.7, -32.1], [44.8, -31.8], [50.1, -29.8], [55.3, -27.6], [59.7, -24.4], [63.8, -20.9], [67.4, -16.1], [70.1, -10.7], [71.6, -5.7], [72.2, -0.7], [71.3, 5.5], [69.5, 11.6], [66.7, 17.1], [63.1, 21.9], [58.7, 25.6], [53.8, 28.4], [48.5, 30.3], [42.6, 31.5], [-45.9, 31.8]];
const SPW_GATES = [[-1, 6.0], [1, -2.5]];   // gates in the fence at the apex of each bend: side of u, v
const SPW_START = -4.9;                     // the start and finish line, OSM node 7515105713
const SPW_FLAGS = [[['#9e3039', 0.4], ['#f3f1ec', 0.2], ['#9e3039', 0.4]], [['#f3f1ec', 0.5], ['#d4213d', 0.5]], { bg: '#c8102e', cross: '#f3f1ec' },
  [['#fdb913', 1 / 3], ['#006a44', 1 / 3], ['#c1272d', 1 / 3]], { bg: '#006aa7', cross: '#fecc00' }, [['#1b1b1b', 1 / 3], ['#dd0000', 1 / 3], ['#ffce00', 1 / 3]],
  [['#0072ce', 1 / 3], ['#1b1b1b', 1 / 3], ['#f3f1ec', 1 / 3]], [['#0057b7', 0.5], ['#ffd700', 0.5]]];   // LV, PL, DK, LT, SE, DE, EE, UA
function spwTrackLine(cls, pts) { if (cls !== 7) return false; for (let i = 0; i < pts.length; i += 2) if (spwCap(pts[i], pts[i + 1]) > 47) return false; return true; }
// the trees of the site are set by hand (TREES, src/speedway/yard-plan.mjs)
function spwNoTree(x, z) { const [u, v] = lmL(SPW.f, x, z); return u > -116 && u < 106 && v > -66 && v < 70; }
/* The edges of the track: both OSM rings at 1 m steps, smoothed (three passes of a 7-point mean keep the straights
   straight and round off the corners of the mapped polygon); the inner edge is resampled at 1 m, and along its outward
   normals the width of the track is taken up to the outer ring and smoothed, so that the outer edge, the fence and the
   air fences run parallel to the racing surface. */
function spwRings() {
  const prep = r => { const p = r.slice(0, -1); let q = [];
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let k = 0; k < m; k++) q.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]); }
    for (let it = 0; it < 3; it++) { const N = q.length; q = q.map((_, i) => { let x = 0, z = 0; for (let k = -3; k <= 3; k++) { const c = q[(i + k + N) % N]; x += c[0]; z += c[1]; } return [x / 7, z / 7]; }); }
    return q; };
  const Iq = prep(SPW_IN), Oq = prep(SPW_OUT), cum = [0];
  for (let i = 1; i <= Iq.length; i++) { const a = Iq[i - 1], b = Iq[i % Iq.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[Iq.length], n = Math.round(L), I = [];
  for (let k = 0, j = 0; k < n; k++) { const s = k * L / n; while (cum[j + 1] < s) j++; const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = Iq[j], b = Iq[(j + 1) % Iq.length]; I.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  const N = I.map((p, i) => { const a = I[(i + n - 1) % n], b = I[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nu = (b[1] - a[1]) / l, nv = -(b[0] - a[0]) / l; if (nu * p[0] + nv * p[1] < 0) { nu = -nu; nv = -nv; } return [nu, nv]; });
  let W = I.map((p, i) => { const d = N[i]; let best = 1e9;
    for (let j = 0; j < Oq.length; j++) { const a = Oq[j], b = Oq[(j + 1) % Oq.length], eu = b[0] - a[0], ev = b[1] - a[1], den = d[0] * ev - d[1] * eu; if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - p[0]) * ev - (a[1] - p[1]) * eu) / den, s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den; if (t > 0 && s >= 0 && s <= 1 && t < best) best = t; }
    return best < 30 ? best : 11.6; });
  for (let it = 0; it < 3; it++) W = W.map((_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += W[(i + k + n) % n]; return s / 9; });
  return { I, N, W, O: I.map((p, i) => [p[0] + N[i][0] * W[i], p[1] + N[i][1] * W[i]]), n };
}
// a flag at world (x, z) hanging from yt, flying along the world direction dir: stripes from the top [colour, share], or a Nordic cross
function spwFlag(G, x, z, yt, dir, F) {
  const L = 1.8, H = 1.2, nx = -dir[1], nz = dir[0];
  const quad = (s0, s1, h0, h1, col) => { const p = (s, h) => [x + dir[0] * s * L, yt - h * H - s * 0.1, z + dir[1] * s * L], Q = [p(s0, h1), p(s1, h1), p(s1, h0), p(s0, h0)], c = hb(col); polyA(G, Q, c, nx, 0, nz); polyA(G, Q, c, -nx, 0, -nz); };
  if (Array.isArray(F)) { let h = 0; for (const [c, t] of F) { quad(0, 1, h, h + t, c); h += t; } }
  else { const xs = [0, 0.33, 0.47, 1], ys = [0, 0.43, 0.57, 1]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) quad(xs[i], xs[i + 1], ys[j], ys[j + 1], i === 1 || j === 1 ? F.cross : F.bg); }
}
function lmSpeedway(K) {
  const f = SPW.f, G = K.plain, T = spwRings(), n = T.n, P = spwP, W2 = (u, v) => lmW(f, u, v), L = new GB(false), pools = [];
  const WHITE = hb('#ecebe6'), IRON = hb('#2a2e32');
  LMM.spwLamp = lmStd({ vertexColors: true, roughness: 0.3, metalness: 0, emissive: new THREE.Color(0.86, 0.93, 1), emissiveIntensity: 0 }, 'spw-lamp');
  const spwCol = (a, b) => { const A = W2(a[0], a[1]), B = W2(b[0], b[1]); COL.add(A[0], A[1], B[0], B[1], 0, 0); };
  const ground = (b, mat, order) => { const m = b.mesh(mat); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); } };
  const rect = (b, u0, u1, v0, v1, col) => { const k = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const w = W2(u, v); return b.vert(w[0], 0, w[1], 0, 1, 0, col); }); b.triUp(k[0], k[1], k[2]); b.triUp(k[0], k[2], k[3]); };

  // ---- the ground: the infield lawn mown in stripes across the track; the granite track, darker on the racing line by the inside
  // and lighter where the loose shale is thrown out towards the fence (the paved yards: src/speedway/yard.js; the car park south of
  // the stands, OSM way 803378639, is lmParking's, with its cars)
  const mk = new GB(false);
  const inW = []; for (const p of T.I) inW.push(...W2(p[0], p[1]));
  { const stripes = `\n      diffuseColor.rgb *= 1.0 + 0.07 * clamp(sin(dot(vWxz, vec2(${f[2].toFixed(5)}, ${f[3].toFixed(5)})) * 0.62832) * 5.0, -1.0, 1.0);`;
    const { flat, tris } = triangulate([inW]), b = new GB(false), c = hb('#58783a'); b.ensure(flat.length / 2);
    for (let i = 0; i < flat.length; i += 2) b.vert(flat[i], 0, flat[i + 1], 0, 1, 0, c); for (let i = 0; i < tris.length; i += 3) b.triUp(tris[i], tris[i + 1], tris[i + 2]);
    ground(b, groundMaterial(detailTex(0), 1 / 5, 0.45, 'spw-lawn', stripes), -32.7); }
  { const cols = [[0, '#8d8170'], [0.06, '#85796a'], [0.2, '#8e8271'], [0.38, '#9b8e7b'], [0.62, '#a59885'], [0.84, '#afa28d'], [0.95, '#b6a991'], [1, '#aa9d87']].map(([t, c]) => [t, hb(c)]), NC = cols.length, b = new GB(false);
    for (let i = 0; i <= n; i++) { const k = i % n, I = T.I[k], N = T.N[k], w = T.W[k], g = 0.96 + 0.05 * Math.sin(k * 0.11) * Math.sin(k * 0.037 + 2);
      for (const [t, c] of cols) { const [x, z] = W2(I[0] + N[0] * w * t, I[1] + N[1] * w * t); b.vert(x, 0, z, 0, 1, 0, sh(c, g)); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < NC - 1; j++) { const a = i * NC + j; b.triUp(a, a + NC, a + 1); b.triUp(a + 1, a + NC, a + NC + 1); }
    ground(b, groundMaterial(detailTex(3), 1 / 1.3, 0.28, 'spw-track'), -32.6); }
  { const out = []; for (const p of T.O) out.push(...W2(p[0], p[1])); const rings = [new Float32Array(out), new Float32Array(inW)]; AREAS.push({ cls: 6, rings, bb: bbox(rings[0]) }); }   // the track on the map

  // ---- the white kerb along the inside
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = T.I[i], b = T.I[j], na = T.N[i], nb = T.N[j], nw = spwN(na[0], na[1]), A = P(a[0], a[1], 0.1), B = P(b[0], b[1], 0.1);
    polyA(G, [A, B, P(b[0] - nb[0] * 0.3, b[1] - nb[1] * 0.3, 0.1), P(a[0] - na[0] * 0.3, a[1] - na[1] * 0.3, 0.1)], WHITE, 0, 1, 0); polyA(G, [P(a[0], a[1], 0), P(b[0], b[1], 0), B, A], sh(WHITE, 0.9), nw[0], 0, nw[1]); }

  // ---- the fence: boards on white posts, white with advertising along the straights, yellow air fences in the bends, open
  // gates at the apex of each bend (from the paddock and for the ambulance)
  const FB = hb('#394045'), POST = hb('#e2e2de'), ADS = ['#c42230', '#f0efea', '#1e4f9b', '#f0c21c', '#16804a', '#ea6b1f', '#202124'].map(hb), ORG = hb('#e0a62b'), AIRW = hb('#2a57a5');
  const AIR = [[0.02, 0], [0.9, 0.02], [1.0, 0.38], [0.94, 0.86], [0.72, 1.2], [0.36, 1.37], [0.04, 1.4]];
  const gates = SPW_GATES.map(([sg, gv]) => { let best = 0, bd = 1e9; T.O.forEach((p, i) => { if (Math.sign(p[0]) === sg && Math.abs(p[1] - gv) < bd) { bd = Math.abs(p[1] - gv); best = i; } }); return T.O[best]; });
  const inGate = p => gates.some(g => Math.hypot(p[0] - g[0], p[1] - g[1]) < 2.1), airH = s => 1 - 0.16 * Math.pow(1 - Math.abs(Math.sin(Math.PI * s / 5)), 6);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = T.O[i], b = T.O[j], na = T.N[i], nb = T.N[j], seg = Math.hypot(b[0] - a[0], b[1] - a[1]), nw = spwN(na[0], na[1]); s += seg;
    if (inGate(a) || inGate(b)) {
      if (inGate(a) !== inGate(b)) { const h = inGate(a) ? b : a, nh = inGate(a) ? nb : na, e = [h[0] + nh[0] * 2.0, h[1] + nh[1] * 2.0], ew = spwN(-nh[1], nh[0]);   // a leaf swung out
        for (const sg of [1, -1]) polyA(G, [P(h[0], h[1], 0.05), P(e[0], e[1], 0.05), P(e[0], e[1], 1.15), P(h[0], h[1], 1.15)], FB, ew[0] * sg, 0, ew[1] * sg);
        lmBar(G, P(h[0], h[1], 1.2), P(e[0], e[1], 1.2), 0.06, POST); lmBar(G, P(h[0], h[1], 0), P(h[0], h[1], 1.3), 0.12, POST); lmBar(G, P(e[0], e[1], 0), P(e[0], e[1], 1.2), 0.06, POST); }
      continue;
    }
    const front = Math.abs(a[0]) < 57 && Math.abs(a[1]) > 40, bend = Math.abs(a[0]) > 47 && Math.abs(b[0]) > 47;
    const q = (o, y0, y1, col, sg) => polyA(G, [P(a[0] + na[0] * o, a[1] + na[1] * o, y0), P(b[0] + nb[0] * o, b[1] + nb[1] * o, y0), P(b[0] + nb[0] * o, b[1] + nb[1] * o, y1), P(a[0] + na[0] * o, a[1] + na[1] * o, y1)], col, nw[0] * sg, 0, nw[1] * sg);
    if (front) {   // a board of 3.2 m in one colour with a block of another in its middle, like a logo
      const pi = Math.floor(s / 3.2), c = hash(pi * 31 + 7) < 0.66 ? ADS[1] : ADS[Math.floor(hash(pi * 31 + 9) * ADS.length)], pos = s - pi * 3.2, h = hash(pi * 17 + 3);
      const logo = c[0] + c[1] + c[2] > 440 ? ADS[[0, 2, 4, 6][Math.floor(h * 4)]] : ADS[h < 0.6 ? 1 : 3];
      if (pos > 0.8 && pos < 2.5) { q(0, 0.05, 0.34, c, -1); q(0, 0.34, 0.86, logo, -1); q(0, 0.86, 1.15, c, -1); } else q(0, 0.05, 1.15, c, -1);
    } else q(0, 0.05, 1.15, FB, -1);
    q(0.04, 0.05, 1.15, sh(FB, 0.85), 1);
    lmBar(G, P(a[0] + na[0] * 0.02, a[1] + na[1] * 0.02, 1.2), P(b[0] + nb[0] * 0.02, b[1] + nb[1] * 0.02, 1.2), 0.07, POST);
    if (Math.floor(s / 2.5) !== Math.floor((s - seg) / 2.5)) lmBar(G, P(a[0] + na[0] * 0.09, a[1] + na[1] * 0.09, 0), P(a[0] + na[0] * 0.09, a[1] + na[1] * 0.09, 1.25), 0.09, POST);
    if (bend) {
      const hA = airH(s - seg), hB = airH(s), sec = Math.floor(s / 5) % 2, pa = (o, y) => P(a[0] - na[0] * o, a[1] - na[1] * o, y * hA), pb = (o, y) => P(b[0] - nb[0] * o, b[1] - nb[1] * o, y * hB);
      for (let k = 0; k < AIR.length - 1; k++) { const [a0, y0] = AIR[k], [a1, y1] = AIR[k + 1], am = (a0 + a1) / 2 - 0.5, ym = (y0 + y1) / 2 - 0.6;
        polyA(G, [pa(a0, y0), pb(a0, y0), pb(a1, y1), pa(a1, y1)], k > 4 || k === 1 && sec ? AIRW : sh(ORG, 0.9 + 0.1 * k / 6), -nw[0] * am, ym, -nw[1] * am); }
      spwCol([a[0] - na[0], a[1] - na[1]], [b[0] - nb[0], b[1] - nb[1]]);
    } else spwCol(a, b);
  }

  // ---- the start: the line and the four gates in chalk, the tapes between a post on the infield and one by the fence,
  // chequered boards on the fence and on the infield
  { let k0 = 0, bd = 1e9; T.I.forEach((p, i) => { if (p[1] > 0 && Math.abs(p[0] - SPW_START) < bd) { bd = Math.abs(p[0] - SPW_START); k0 = i; } });
    const U = SPW_START, vi = T.I[k0][1], vo = vi + T.W[k0], RED = hb('#c62a2a');
    rect(mk, U - 0.06, U + 0.06, vi, vo, WHITE); rect(mk, U - 1.66, U - 1.54, vi, vo, WHITE);
    for (let g = 1; g < 4; g++) { const v = vi + (vo - vi) * g / 4; rect(mk, U - 1.6, U, v - 0.04, v + 0.04, WHITE); }
    for (const [v0, v1] of [[vi - 0.75, vi - 0.35], [vo - 0.55, vo - 0.15]]) { lmBoxL(G, f, U - 0.2, U + 0.2, v0, v1, 0, 1.25, WHITE); lmBoxL(G, f, U - 0.21, U + 0.21, v0 - 0.01, v1 + 0.01, 0.6, 0.85, RED); lmBoxL(G, f, U - 0.28, U + 0.28, v0 - 0.08, v1 + 0.08, 1.25, 1.4, hb('#3b3f44')); }
    for (const y of [0.55, 0.8, 1.05]) lmBar(G, P(U, vi - 0.35, y), P(U, vo - 0.55, y), 0.03, WHITE);
    const chequer = (v, face, y0, w, h, nc, nr) => { const nw = spwN(0, face); for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) { const ua = U + 0.6 - w / 2 + w * i / nc, ub = ua + w / nc, ya = y0 + h * j / nr, yb = ya + h / nr;
      polyA(G, [P(ua, v, ya), P(ub, v, ya), P(ub, v, yb), P(ua, v, yb)], (i + j) % 2 ? hb('#151618') : hb('#f4f4f0'), nw[0], 0, nw[1]); } };
    chequer(vo - 0.03, -1, 0.15, 1.2, 0.9, 6, 4);
    lmBar(G, P(U + 0.6, vi - 1.32, 0), P(U + 0.6, vi - 1.32, 1.65), 0.08, WHITE); lmBoxL(G, f, U + 0.2, U + 1.0, vi - 1.3, vi - 1.26, 0.95, 1.55, hb('#6d7276')); chequer(vi - 1.25, 1, 0.95, 0.8, 0.6, 4, 3); }
  ground(mk, M_MARK, -32.3);

  // ---- the stands, the paddock, the houses, the entrances, the masts: by their plans, their heights absolute
  spwBeside(); LMM.spwSheet = lmStd({ vertexColors: true, roughness: 0.55, metalness: 0, emissive: new THREE.Color(0.9, 0.95, 1), emissiveIntensity: 0.32 }, 'spw-sheet');   // the sheets of the roof let the daylight through (lmNight dims them at night)
  const LENS = hb('#fbfbf6'), SH = new GB(false), was = STATE.GBC; let SEATS; STATE.GBC = levelled(0);
  try {
    const I = new Ink(G, f), glass = new Ink(L, f), lens = []; drawStands(I, K, new Ink(SH, f), lens); drawYard(I, K); masts(K, I, glass, pools, spwN, SPW.seg); SEATS = seats();
    for (const [u, v, y, w, h] of lens) glass.face([[u - w / 2, v, y], [u + w / 2, v, y], [u + w / 2, v - 0.05, y + h], [u - w / 2, v - 0.05, y + h]], [0, -1, -0.15], [[0, 0], [1, 0], [1, 1], [0, 1]], LENS);
  } finally { STATE.GBC = was; }
  { const m = SH.mesh(LMM.spwSheet); m.castShadow = m.receiveShadow = true; scene.add(m); }
  for (let u = -38; u < 48; u += 17) pools.push([...W2(u, 37.5), 10]);
  { const wind = spwN(0.94, 0.34); FLAGS.forEach(([u, v, h], i) => { const [x, z] = W2(u, v); lmBar(G, [x, 0, z], [x, h, z], 0.09, hb('#d9d9d6')); lmLathe(G, x, z, h, [[0, 0], [0.08, 0.05], [0.06, 0.13], [0, 0.18]], 8, hb('#c9a24a')); spwFlag(G, x, z, h - 0.1, wind, SPW_FLAGS[i % SPW_FLAGS.length]); }); }

  // ---- the seats: blue, yellow, cream by the sectors
  { const sg = new GB(false), I0 = [0, 0, 1, 0];
    lmBoxL(sg, I0, -0.22, 0.22, 0.1, 0.5, 0.34, 0.43, LMWHITE, true); lmBoxL(sg, I0, -0.22, 0.22, 0.03, 0.09, 0.43, 0.84, LMWHITE, true);
    const geo = sg.mesh(matPlain).geometry, cnt = SEATS.length / 5, mat = lmStd({ roughness: 0.45, metalness: 0 }, 'spw-seat'), im = new THREE.InstancedMesh(geo, mat, cnt);
    const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), V3 = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UPY = new THREE.Vector3(0, 1, 0), C3 = new THREE.Color(), TONES = ['#4c6cae', '#dcb136', '#d6cdb0'].map(lin), LEVEL = levelled(0);
    for (let i = 0; i < cnt; i++) { Q4.setFromAxisAngle(UPY, SEATS[5 * i + 3]); M4.compose(V3.set(SEATS[5 * i], SEATS[5 * i + 1] + LEVEL(SEATS[5 * i], 0, SEATS[5 * i + 2]), SEATS[5 * i + 2]), Q4, S1); im.setMatrixAt(i, M4);
      im.setColorAt(i, C3.copy(TONES[SEATS[5 * i + 4]]).multiplyScalar(0.88 + hash(i * 13 + 5) * 0.18)); }
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.receiveShadow = true;
    // culled by the sphere of all the seats, grown as src/main.js grows the city's for the terrain the shader adds
    // (unculled, its ≈ 6 000 seats were ≈ 150 thousand triangles of every frame anywhere in the city)
    standBaked(im); im.computeBoundingSphere(); im.boundingSphere.radius += 70; scene.add(im);
    // a phone from SEAT_R metres on: the top of the seat and the two faces of its back, 6 triangles for 24 in the same places
    if (LITE) {
      const lg = new GB(false), E = 0.22; polyA(lg, [[-E, 0.43, 0.1], [E, 0.43, 0.1], [E, 0.43, 0.5], [-E, 0.43, 0.5]], sh(LMWHITE, 1.06), 0, 1, 0);
      for (const [z, s] of [[0.03, -1], [0.09, 1]]) polyA(lg, [[-E, 0.43, z], [E, 0.43, z], [E, 0.84, z], [-E, 0.84, z]], LMWHITE, 0, 0, s);
      const far = new THREE.InstancedMesh(lg.mesh(matPlain).geometry, mat, 0); far.instanceMatrix = im.instanceMatrix; far.instanceColor = im.instanceColor; far.count = cnt;
      drawBaked(far); far.boundingSphere = im.boundingSphere; far.receiveShadow = true; scene.add(far); nearOnly(im, Infinity, null, far, SEAT_R);
    } }

  // ---- the lamps: lenses that glow in the evening and at night, pools of light on the track
  { const m = L.mesh(LMM.spwLamp); if (m) scene.add(m); }
  { const pos = [], uv = [], idx = []; for (const [x, z, h] of pools) { const k = pos.length / 3; pos.push(x - h, 0.07, z - h, x + h, 0.07, z - h, x + h, 0.07, z + h, x - h, 0.07, z + h); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(0.7, 0.78, 0.95), transparent: true, opacity: 0.2, ...ADD, depthWrite: false, fog: false }));
    m.renderOrder = 5; m.frustumCulled = false; m.visible = false; scene.add(m); SPW.pools = m; }
}

export { SPW, lmSpeedway, spwFlag, spwNoTree, spwTrackLine };
