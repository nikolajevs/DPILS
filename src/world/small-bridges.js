import * as THREE from 'three';
import { wallSegment } from '../buildings/roofs.js';
import { GB, polyA } from '../core/geometry.js';
import { maker } from '../core/made.mjs';
import { geoIn, geoOut, snapGeo } from '../core/ready.js';
import { STATE } from '../core/state.js';
import { hb, sh } from '../core/util.js';
import { lmBar } from '../landmarks/helpers.js';
import { scene } from '../render/renderer.js';
import { inWater } from './data.js';
import { bridgeLevel, bridgeOf, terrainH } from './terrain.js';

/* The small bridges of the streets and paths: every bridge line of the city data that no landmark draws (the streets over
   the Šuņupe and the moats, the footbridges beside them, the boardwalks of Purva taka).

   streets.js lays the asphalt, the sidewalks and the paving on the deck, this module gives the rest:

   - the level of the decks before anything is laid on them (smallDeck, joinDecks): a footbridge along a street bridge
     takes its level, so that the two make one deck. Each of them used to run straight between the ground at its own ends,
     up to a metre apart, with parapets of both between them;
   - a copy of the deck in the depth buffer only. The ground layers write no depth, so under the asphalt of a bridge the
     buffer held the valley: the water of the stream, drawn last, painted itself across the street, and the ambient
     occlusion drew a black band where the bank fell away under the deck;
   - the structure: edge beams, the underside, the abutments and their wings along a bank that falls away beside the
     street, piers under the long ones, railings of steel bars, planks and posts for the boardwalks. */
const SMALL = [];
const CON = hb('#a5a29a'), STEEL = hb('#6d777d'), GREEN = hb('#2c4238'), WOOD = hb('#7d6a52');
const WALK = 0.15;                    // the sidewalk over the asphalt, m (CH of streets.js)
const BESIDE = 1.3;                   // two decks closer than this are one: no railing between them, the gap closed
const PURVA = [-2245, 790, -1950, 1108];   // the raised bog with Purva taka: bridge=boardwalk, surface=wood in OSM

// the deck of a bridge line: hw is the half width of its carriageway or path, tags those of street-tags.js
function smallDeck(l, pts, hw, tags) {
  const walk = l.cls <= 3, bare = tags && (tags.noWalk || tags.rural), out = s => hw + (!walk ? 0.3 : bare || tags && tags.walkSide === -s ? 0.8 : 2.7);
  const q0 = out(-1), q1 = out(1), B = bridgeOf(pts, Math.max(q0, q1)), n = pts.length;
  const wood = l.cls === 6 && pts[0] > PURVA[0] && pts[1] > PURVA[1] && pts[n - 2] < PURVA[2] && pts[n - 1] < PURVA[3];
  B.small = { cls: l.cls, q0, q1, hw, bare: walk ? [q0 < hw + 1, q1 < hw + 1] : [false, false], wood, flat: !!tags?.deck, green: tags?.rail === 'green', hidden: !!tags?.noParapet, road: l.cls <= 5 };
  B.lean = l.cls !== 8;
  SMALL.push(B); return B;
}
// where (x, z) is by the axis of a deck: s along it, q across (+ to the right of its line), out: how far past its ends
function local(B, x, z) {
  let bd = 1e9, r = null; const p = B.pts;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L = Math.hypot(dx, dz) || 1e-6, t = ((x - p[i]) * dx + (z - p[i + 1]) * dz) / L, k = Math.max(0, Math.min(L, t));
    const px = p[i] + dx / L * k, pz = p[i + 1] + dz / L * k, d = Math.hypot(x - px, z - pz); if (d >= bd) continue;
    bd = d; r = { s: B.cum[i >> 1] + k, q: ((x - p[i]) * -dz + (z - p[i + 1]) * dx) / L, out: Math.abs(t - k), x: px, z: pz };
  }
  return r;
}
const gapTo = (B, l) => l.q > 0 ? l.q - B.small.q1 : -l.q - B.small.q0;   // from the edge of the deck out to a point, negative on the deck
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/* A boardwalk follows the bog, a step over the highest ground round it, down to the ground at an end that meets no other:
   a straight line from end to end over 144 m stood up to 2.7 m in the air */
function boardwalk(F) {
  const p = F.pts, n = p.length, m = Math.max(2, Math.ceil(F.L)), g = new Float32Array(m + 1), X = [], Z = []; let i = 0;
  for (let k = 0; k <= m; k++) { const s = F.L * k / m; while (i < F.cum.length - 2 && F.cum[i + 1] < s) i++; const t = (s - F.cum[i]) / Math.max(1e-6, F.cum[i + 1] - F.cum[i]);
    X[k] = p[2 * i] + (p[2 * i + 2] - p[2 * i]) * t; Z[k] = p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * t; g[k] = terrainH(X[k], Z[k]); }
  const joins = (x, z) => SMALL.some(O => { if (O === F || !O.small.wood) return false; const l = local(O, x, z); return Math.abs(l.q) < 1.5 && l.out < 1.5; }), e0 = joins(p[0], p[1]), e1 = joins(p[n - 2], p[n - 1]);
  const run = (a, r, max) => a.map((_, k) => { let v = max ? -1e9 : 0, c = 0; for (let j = Math.max(0, k - r); j <= Math.min(m, k + r); j++) { v = max ? Math.max(v, a[j]) : v + a[j]; c++; } return max ? v : v / c; });
  const h = run(run(g, 3, true), 3, false), y = h.map((v, k) => { const s = F.L * k / m, w = Math.min(e0 ? 1 : ease(s / 2.5), e1 ? 1 : ease((F.L - s) / 2.5)); return g[k] * (1 - w) + (v + 0.22) * w; });
  F.prof = bogProf(y, F.L); F.lean = false;
}
const bogProf = maker('bogProf', (y, L) => { const m = y.length - 1; return s => { const k = Math.max(0, Math.min(m - 1e-3, s / L * m)), j = Math.floor(k); return y[j] + (y[j + 1] - y[j]) * (k - j); }; });
// the point of the axis of a deck s metres along it
function axisAt(F, s) { let i = 0; while (i < F.cum.length - 2 && F.cum[i + 1] < s) i++; const t = (s - F.cum[i]) / Math.max(1e-6, F.cum[i + 1] - F.cum[i]); return [F.pts[2 * i] + (F.pts[2 * i + 2] - F.pts[2 * i]) * t, F.pts[2 * i + 1] + (F.pts[2 * i + 3] - F.pts[2 * i + 1]) * t]; }
// the profile of the deck F beside the deck R of a street, lift over it; flat: all along, else easing to its own ends
const besideProf = maker('besideProf', (F, R, lift, flat) => { const own = F.H0, own1 = F.H1, L = F.L;
  return flat ? s => { const l = local(R, ...axisAt(F, s)); return bridgeLevel(R, l.x, l.z) + lift * ease(s / 3); }
    : s => { const l = local(R, ...axisAt(F, s)), w = ease(Math.min(s, L - s) / 3); return (own + (own1 - own) * s / L) * (1 - w) + (bridgeLevel(R, l.x, l.z) + lift) * w; }; });
/* A footbridge along a street bridge, or tram tracks on it, goes at its level: the paving flush with the sidewalk, easing
   to the ground at its own ends. flat (street-tags.js deck): a walkway off the side of a street bridge, level all along */
function joinDecks() {
  for (const F of SMALL) if (F.small.wood) boardwalk(F);
  for (const F of SMALL) {
    const f = F.small; if (f.wood || f.cls <= 4 || f.cls === 8) continue;
    const at = s => axisAt(F, s);
    let R = null, best = 0; const m = Math.max(4, Math.ceil(F.L));
    for (const O of SMALL) { if (O.small.cls > 4) continue; let k = 0, on = 0;
      for (let j = 0; j <= m; j++) { const [x, z] = at(F.L * j / m), l = local(O, x, z), g = gapTo(O, l); if (l.out < 2 && g < f.q1 + 2.5) k++; if (g < 0) on++; }
      if (k > best && k > (f.flat ? 0 : 0.6 * m)) { best = k; R = O; f.up = f.cls === 9 ? 0 : WALK; } }
    if (!R) continue;
    // a footway drawn on the deck of the street: the street has the edges and the railings
    if (!f.flat && f.cls !== 9) { let all = true; for (let j = 0; j <= m && all; j++) { const [x, z] = at(F.L * j / m), l = local(R, x, z); all = l.out > 0.5 || gapTo(R, l) + f.q1 < 0.3; } if (all) f.hidden = true; }
    F.prof = besideProf(F, R, f.flat ? WALK : f.up, f.flat);
    f.of = R; if (f.flat) F.lean = false;
  }
}

// ---- drawing: every height absolute, turned into one over the ground at each point (P)
const P = (x, z, y) => [x, y - terrainH(x, z), z];
function stations(B) {   // the points of the axis at most a metre apart, with the way across at each
  const p = B.pts, n = p.length >> 1, S = [];
  for (let i = 0; i < n - 1; i++) { const L = B.cum[i + 1] - B.cum[i]; if (L < 1e-3) continue; const m = Math.max(1, Math.ceil(L)), tx = (p[2 * i + 2] - p[2 * i]) / L, tz = (p[2 * i + 3] - p[2 * i + 1]) / L;
    for (let k = S.length ? 1 : 0; k <= m; k++) S.push({ s: B.cum[i] + L * k / m, x: p[2 * i] + tx * L * k / m, z: p[2 * i + 1] + tz * L * k / m, tx, tz, w: 1 });
    if (i < n - 2) { const e = S[S.length - 1], K = Math.max(1e-3, B.cum[i + 2] - B.cum[i + 1]), ux = (p[2 * i + 4] - p[2 * i + 2]) / K, uz = (p[2 * i + 5] - p[2 * i + 3]) / K, l = Math.hypot(tx + ux, tz + uz);
      if (l > 0.3) { e.tx = (tx + ux) / l; e.tz = (tz + uz) / l; e.w = Math.min(1.6, 1 / Math.max(0.5, e.tx * tx + e.tz * tz)); } } }   // mitred at a bend
  return S;
}
const pt = (e, q) => [e.x - e.tz * q * e.w, e.z + e.tx * q * e.w];

function railing(G, run, col, wood) {   // run: [x, z, y of its foot]
  const cum = [0]; for (let i = 1; i < run.length; i++) cum.push(cum[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
  const L = cum[cum.length - 1]; if (L < 0.4) return;
  const at = s => { let i = 0; while (i < run.length - 2 && cum[i + 1] < s) i++; const t = (s - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]), a = run[i], b = run[i + 1]; return [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t); };
  const V = (a, h) => P(a[0], a[1], a[2] + h), m = Math.max(1, Math.round(L / 2)), pw = wood ? 0.09 : 0.06;
  for (let k = 0; k <= m; k++) { const a = at(L * k / m); lmBar(G, V(a, -0.05), V(a, 1.1), pw, col);
    if (k === m) break; const b = at(L * (k + 1) / m);
    lmBar(G, V(a, 1.08), V(b, 1.08), wood ? 0.08 : 0.055, col);
    if (wood) lmBar(G, V(a, 0.55), V(b, 0.55), 0.06, col);
    else { lmBar(G, V(a, 0.12), V(b, 0.12), 0.04, col); const c = Math.max(2, Math.round(L / m / 0.14)); for (let j = 1; j < c; j++) { const e = at(L * (k + j / c) / m); lmBar(G, V(e, 0.12), V(e, 1.06), 0.02, col); } }
    wallSegment(a[0], a[1], b[0], b[1], 0.06, Math.max(a[2], b[2]) + 1.1, Math.min(a[2], b[2]) - 0.6); }
}

function drawDeck(G, B, id, lines) {
  const b = B.small, S = stations(B), N = S.length, lvl = (x, z) => bridgeLevel(B, x, z), road = b.road, T = b.wood ? 0.16 : road ? 0.9 : B.L > 30 ? 0.8 : 0.45;
  const lip = b.wood ? 0 : b.cls <= 3 ? WALK + 0.05 : 0.12, E = b.wood ? 0.1 : 0.35, qe = sd => sd > 0 ? b.q1 : b.q0;
  const quad = (a, c, d, e, col, n) => polyA(G, [a, c, d, e], col, n[0], n[1], n[2]);
  // what lies beyond an edge point: (nx, nz) outwards: null: nothing; else the gap to the deck there (0: on it) and that deck
  const beyond = (x, z, nx, nz) => { let r = null; for (let k = 0; k < SMALL.length; k++) { const O = SMALL[k]; if (O === B || O.small.hidden || O.small.cls === 8) continue; const l = local(O, x, z); if (l.out > (b.flat && O === b.of ? 4 : 0.6)) continue; const g = Math.max(0, gapTo(O, l)); if (g > 0 && gapTo(O, local(O, x + nx, z + nz)) > g) continue; if (g < BESIDE && (!r || g < r.g) && Math.abs(bridgeLevel(O, l.x, l.z) - lvl(x, z)) < 0.8) r = { g, k }; } return r; };
  const sides = [-1, 1].map(sd => S.map(e => beyond(...pt(e, sd * qe(sd)), -e.tz * sd * 0.2, e.tx * sd * 0.2)));
  for (let i = 0; i < N - 1; i++) {
    const e = S[i], f = S[i + 1], L = f.s - e.s, dn = [0, -1, 0], up = [0, 1, 0];
    const a0 = pt(e, -b.q0 + E), a1 = pt(e, b.q1 - E), c0 = pt(f, -b.q0 + E), c1 = pt(f, b.q1 - E);
    quad(P(...a0, lvl(...a0) - T), P(...c0, lvl(...c0) - T), P(...c1, lvl(...c1) - T), P(...a1, lvl(...a1) - T), sh(b.wood ? WOOD : CON, 0.7), dn);
    for (const sd of [-1, 1]) {
      const o = sides[sd > 0 ? 1 : 0], A = o[i], C = o[i + 1], q = sd * qe(sd), nrm = [-e.tz * sd, 0, e.tx * sd], inn = [e.tz * sd, 0, -e.tx * sd];
      const at = (g, d, h) => { const p = pt(g, d); return P(...p, lvl(...pt(g, q)) + h); };
      if (A && C) {   // another deck beside: the gap between them closed, once
        if ((A.g > 0.02 || C.g > 0.02) && id < A.k) { const w = sd * 0.06; quad(at(e, q, lip - 0.05), at(f, q, lip - 0.05), at(f, q + sd * C.g + w, lip - 0.05), at(e, q + sd * A.g + w, lip - 0.05), sh(CON, 0.95), up); quad(at(e, q, -0.3), at(f, q, -0.3), at(f, q + sd * C.g + w, -0.3), at(e, q + sd * A.g + w, -0.3), sh(CON, 0.7), dn); }
        continue; }
      if (b.bare[sd > 0 ? 1 : 0]) quad(at(e, sd * b.hw, 0.01), at(f, sd * b.hw, 0.01), at(f, q - sd * E, 0.01), at(e, q - sd * E, 0.01), sh(CON, 0.8), up);   // no sidewalk on this side: the deck beside the asphalt
      const r = q - sd * E, h = b.wood ? 0.02 : lip, bot = b.wood ? -T : -0.35;   // the edge beam over a girder set back under it
      quad(at(e, q, bot), at(f, q, bot), at(f, q, h), at(e, q, h), b.wood ? WOOD : CON, nrm);
      if (!b.wood) { quad(at(e, q, h), at(f, q, h), at(f, r, h), at(e, r, h), sh(CON, 1.07), up); quad(at(e, r, -0.02), at(f, r, -0.02), at(f, r, h), at(e, r, h), CON, inn);
        quad(at(e, q, bot), at(f, q, bot), at(f, r, bot), at(e, r, bot), sh(CON, 0.72), dn); quad(at(e, r, -T), at(f, r, -T), at(f, r, bot), at(e, r, bot), sh(CON, 0.86), nrm); }
    }
    if (b.wood) { const m = Math.max(1, Math.round(L / 0.24)); for (let k = 0; k < m; k++) { const g = t => [-1, 1].map(sd => { const u = pt(e, sd * qe(sd)), v = pt(f, sd * qe(sd)), x = u[0] + (v[0] - u[0]) * t, z = u[1] + (v[1] - u[1]) * t; return P(x, z, lvl(x, z) + 0.035); }), [p, q] = g((k + 0.04) / m), [r, s] = g((k + 0.96) / m);
        const v = Math.sin((e.s + k * 0.24) * 91.7 + id) * 4375.5; quad(p, r, s, q, sh(WOOD, 0.86 + 0.26 * (v - Math.floor(v))), up); } }
  }
  // ---- the ends: a wing along the bank as far as the ground beside the street lies lower than it, an abutment under the deck
  const wing = [[0, 0], [0, 0]];
  if (!b.wood) for (const end of [0, 1]) {
    const e = S[end ? N - 1 : 0], dir = end ? 1 : -1, off = (q, a) => { const p = pt(e, q); return [p[0] + e.tx * dir * a, p[1] + e.tz * dir * a]; };
    const foot = b.flat && end ? null : (q, a) => terrainH(...off(q, a));
    for (const sd of [-1, 1]) { if (!foot || sides[sd > 0 ? 1 : 0][end ? N - 1 : 0]) continue; const q = sd * qe(sd); let a = 0;
      while (a < 7 && foot(q - sd * 0.5, a) - foot(q + sd * 0.9, a) > 0.6) a++;
      wing[end][sd > 0 ? 1 : 0] = a; const W = Math.max(0.6, a), m = Math.ceil(W + 0.8), nrm = [-e.tz * sd, 0, e.tx * sd], y1 = k => k > 0 ? foot(q - sd * 0.5, k) + lip * Math.max(0.4, 1 - k / 3) : lvl(...pt(e, q)) + (k < 0 ? -0.05 : lip);
      for (let k = 0; k < m; k++) { const u = -0.8 + (W + 0.8) * k / m, v = -0.8 + (W + 0.8) * (k + 1) / m, g = (a, d, y) => P(...off(d, a), y), low = a => Math.min(foot(q + sd * 0.4, a), foot(q, a)) - 0.5, r = q - sd * 0.3;
        quad(g(u, q, low(u)), g(v, q, low(v)), g(v, q, y1(v)), g(u, q, y1(u)), sh(CON, 0.93), nrm); quad(g(u, q, y1(u)), g(v, q, y1(v)), g(v, r, y1(v)), g(u, r, y1(u)), sh(CON, 1.05), [0, 1, 0]); quad(g(u, r, y1(u) - 0.4), g(v, r, y1(v) - 0.4), g(v, r, y1(v)), g(u, r, y1(u)), CON, [-nrm[0], 0, -nrm[2]]);
        if (k === m - 1) quad(g(v, q, low(v)), g(v, r, low(v)), g(v, r, y1(v)), g(v, q, y1(v)), CON, [e.tx * dir, 0, e.tz * dir]); } }
    if (foot) { const m = Math.ceil((b.q0 + b.q1) / 2); for (let k = 0; k < m; k++) { const qa = -b.q0 + (b.q0 + b.q1) * k / m, qc = -b.q0 + (b.q0 + b.q1) * (k + 1) / m, g = (q, y) => P(...off(q, -0.7), y), y = q => lvl(...off(q, -0.7)) - 0.3, low = q => Math.min(y(q), foot(q, -1.4) - 0.4);
      quad(g(qa, low(qa)), g(qc, low(qc)), g(qc, y(qc)), g(qa, y(qa)), sh(CON, 0.88), [-e.tx * dir, 0, -e.tz * dir]); } }
  }
  // ---- piers under the long ones, clear of what passes under the bridge; the posts of a boardwalk
  if (b.wood) { for (let i = 2; i < N; i += 3) for (const sd of [-1, 1]) { const p = pt(S[i], sd * (qe(sd) - 0.1)), y = lvl(...p); if (y - terrainH(...p) > 0.25) lmBar(G, [p[0], -0.2, p[1]], P(...p, y - 0.02), 0.12, sh(WOOD, 0.8)); } }
  else if (B.L > 24) { const m = Math.round(B.L / 15); for (let k = 1; k < m; k++) { const e = S[Math.round((N - 1) * k / m)], y = lvl(e.x, e.z) - T; if (y - terrainH(e.x, e.z) < 1.2 || lines.some(([x, z, u, v, w]) => { const dx = u - x, dz = v - z, t = Math.max(0, Math.min(1, ((e.x - x) * dx + (e.z - z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(e.x - x - dx * t, e.z - z - dz * t) < w + 1.2; })) continue;
    const mid = (b.q1 - b.q0) / 2, half = (b.q0 + b.q1) / 2 - 0.5, bar = (q, w, y0) => { const p = pt(e, q); lmBar(G, P(...p, y0), P(...p, y - 0.4), w, sh(CON, 0.9)); };
    const c0 = pt(e, mid - half), c1 = pt(e, mid + half); lmBar(G, P(...c0, y - 0.3), P(...c1, y - 0.3), 0.6, sh(CON, 0.92));
    for (const q of road ? [mid - half * 0.6, mid + half * 0.6] : [mid]) { const p = pt(e, q); bar(q, road ? 0.7 : 0.5, terrainH(...p) - 1); wallSegment(p[0], p[1], p[0], p[1], 0.35, y); } } }
  /* ---- the railings: all along a street bridge and its wings; on a path where one can fall off it (0.6 m or water), on
     a short bridge from end to end as soon as that is anywhere on it */
  const fall = sd => S.map(e => { const p = pt(e, sd * (qe(sd) + 0.6)); return inWater(...p) || lvl(...pt(e, sd * qe(sd))) - terrainH(...p) > 0.6; });
  const F = [fall(-1), fall(1)], all = b.cls <= 5 || !b.wood && B.L < 90 && F.some(a => a.some(x => x));
  for (const sd of [-1, 1]) {
    const k = sd > 0 ? 1 : 0, o = sides[k], q = sd * (qe(sd) - (b.wood ? 0.08 : 0.17)); let run = [];
    const near = i => { for (let j = Math.max(0, i - 2); j <= Math.min(N - 1, i + 2); j++) if (F[k][j]) return true; return false; };
    const wingPts = end => { const e = S[end ? N - 1 : 0], dir = end ? 1 : -1, r = []; for (let a = 1; a <= wing[end][k]; a++) { const p = pt(e, q), x = p[0] + e.tx * dir * a, z = p[1] + e.tz * dir * a; r.push([x, z, terrainH(x - (-e.tz) * sd * 0.4, z - e.tx * sd * 0.4) + lip * Math.max(0.4, 1 - a / 3)]); } return r; };
    const done = () => { if (run.length > 1) railing(G, run, b.wood ? WOOD : b.green ? GREEN : STEEL, b.wood || b.cls === 8); run = []; };
    for (let i = 0; i < N; i++) {
      if (o[i] || !(all || near(i))) { done(); continue; }
      const p = pt(S[i], q); if (i === 0) run = wingPts(0).reverse();
      run.push([p[0], p[1], lvl(...pt(S[i], sd * qe(sd))) + (b.wood ? 0.03 : lip)]); if (i === N - 1) run.push(...wingPts(1));
    }
    done();
  }
}
/* the decks again, in the depth buffer only: 3 cm under the asphalt, sinking away past the ends to where the depth grid of
   the ground lies (src/world/ground.js), so that no step in depth is left there for the ambient occlusion to shade */
function depthDeck(D, B) {
  const under = (x, z) => 0.03 + (B.small.of && gapTo(B.small.of, local(B.small.of, x, z)) < 0 ? 0.2 : 0);   // on the deck of the street beside it that one's holds
  const b = B.small, S = stations(B), N = S.length, lvl = (x, z) => bridgeLevel(B, x, z), v0 = D.v; if (b.wood) return;
  // across, a street is straight from edge to edge (carriage in streets.js), and so is its copy
  const Q = b.cls <= 4 ? [-b.q0, -b.hw, b.hw, b.q1] : [-b.q0, b.q1], m = Q.length - 1;
  const row = f => { for (const q of Q) { const [x, y, z] = f(q); D.vert(x, y, z, 0, 1, 0, CON); } };
  /* Beyond the ends the copy goes on under the street: by the water the ground has no depth of its own (touchesWater in
     ground.js), and the end of the copy would be a step there, shaded dark across the asphalt. So it sinks, under the
     ground all the way, to the grid that lies TOP_CLEAR under it further out. At the end itself it is lower than along
     the deck: the asphalt goes over to the ground there and sags a little */
  const OUT = 10, open = !b.flat, past = (e, dir, a) => q => { const p = pt(e, q); return [p[0] + e.tx * dir * a, -0.18 - 0.17 * a / OUT, p[1] + e.tz * dir * a]; };
  const rows = S.map((e, i) => q => { const p = pt(e, q); return P(...p, lvl(...p) - under(...p) - (open && (i === 0 || i === N - 1) ? 0.1 : 0)); });
  if (open) for (let a = 1; a <= OUT; a++) { rows.unshift(past(S[0], -1, a)); rows.push(past(S[N - 1], 1, a)); }
  D.ensure((m + 1) * rows.length); rows.forEach(row);
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < m; k++) { const a = v0 + i * (m + 1) + k, c = a + m + 1; D.triUp(a, a + 1, c + 1); D.triUp(a, c + 1, c); }
}
// a line longer by d at both its ends
function lapEnds(p, d) {
  const q = Array.from(p), n = q.length, end = (i, j) => { const x = q[i] - q[j], z = q[i + 1] - q[j + 1], l = Math.hypot(x, z) || 1; q[i] += x / l * d; q[i + 1] += z / l * d; };
  end(0, 2); end(n - 2, n - 4); return q;
}
// everything over the decks of streets.js, once all the lines are known
function drawSmallBridges(G, sorted) {
  const gbc = STATE.GBC; STATE.GBC = null;
  const lines = []; for (const l of sorted) if (!l.bridge && l.cls <= 9) for (let i = 0; i + 3 < l.pts.length; i += 2) if (SMALL.some(B => B.L > 24 && !B.small.wood && Math.hypot(l.pts[i] - B.pts[0], l.pts[i + 1] - B.pts[1]) < 250)) lines.push([l.pts[i], l.pts[i + 1], l.pts[i + 2], l.pts[i + 3], l.cls === 8 || l.cls === 9 ? 2 : l.hw || 2]);
  const D = new GB(false);
  SMALL.forEach((B, id) => { if (B.small.hidden) return; drawDeck(G, B, id, lines); depthDeck(D, B); });
  const m = D.mesh(null); depthMesh = m && layDepth(snapGeo(m.geometry));
  STATE.GBC = gbc;
}
let depthMesh = null;
function layDepth(g) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false })); m.renderOrder = -36; m.frustumCulled = false; scene.add(m); return m; }
// for the finished streets (src/world/streets-ready.js): the decks are the entries of BRIDGES
const smallReady = { out: () => ({ SMALL, depth: depthMesh && geoOut(depthMesh.geometry) }), decks(v) { SMALL.push(...v.SMALL); }, draw(v) { if (v.depth) depthMesh = layDepth(geoIn(v.depth)); } };

export { SMALL, drawSmallBridges, joinDecks, lapEnds, smallDeck, smallReady };
