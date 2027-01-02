import { hb, sh } from '../core/util.js';
import { lmW } from '../landmarks/core.js';
import { place } from '../petera/shapes.js';
import { addLight } from '../world/lamp-light.js';
import { SD, T4, clad, far, flight, jambs, level, of, ord, railing, ribs, slat, upright, word } from './brush.js';
import { A, AU, AV, B, BAY, BOARDS, BU, CABINS, CUT_B, F, FL, GLASS, HALL, JURY, LID, POSTS, ROOF, ST, TALK, TOP, TOP_B, VIP, VOM_A, Y, rampLine, valley, vault } from './plan.mjs';
import { RAIL, SLAB, without } from './stand-kit.mjs';

/* ---------- the two stands, drawn by their plan (plan.mjs) ----------
   By Mapillary (Jelgavas iela 2020–2023, the car park behind stand B 2019) and the photographs of the club: rows of pale
   concrete on raking beams, open from below; stand A with rooms in yellow render under the rows, yellow ribbed sheet over them
   and along its top, a vaulted roof of pale sheet on lattice girders of dark blue steel, held by white posts on the ends of the
   beams; the blue cabin of the judges, the yellow ones of the guests and the commentators; stand B with yellow boards along its
   back, tall advertising boards and flags over them. */
const CONC = hb('#bdb8ac'), TREAD = hb('#c4bda9'), STEP = hb('#d9c9a0'), UNDER = hb('#a5a299'), BEAM = hb('#b4b1a7'), RENDER = hb('#e3cc97'), YEL = hb('#e2ae24'), BLUE = hb('#254f94'), NAVY = hb('#2b466f'), IRON = hb('#262b31'), WHITE = hb('#e9eae8'), STEEL = hb('#a8adaf'), FLOOR = hb('#a39f95');
const SHEETS = [hb('#dfe8ea'), hb('#cfdadd')];

/* ---- what both are made of ---- */
function rowsOf(P, K, from) {
  const { s, n, rise, drop } = K, side = [K.u0, K.u1];
  for (const [a, b, i] of K.rows) {
    const d0 = K.dOf(i), d1 = i < n - 1 ? K.dOf(i + 1) : K.BACK, h = K.hOf(i), V = K.across(d0, d1), v0 = K.D(d0), v1 = K.D(d1);
    for (const [p, q] of without(a, b, K.aisles)) { level(P, p, q, ...V, Y(h), i % 2 ? sh(TREAD, 0.97) : TREAD); upright(P, 'v', v0, p, q, Y(h - rise), Y(h), -s, sh(CONC, 0.9)); }
    for (const [p, q] of K.aisles) { const x = Math.max(a, p), y = Math.min(b, q); if (y - x < 0.1) continue; level(P, x, y, ...V, Y(h), STEP); upright(P, 'v', v0, x, y, Y(h - rise), Y(h), -s, sh(STEP, 0.88)); }
    if (d1 > from) { level(P, a, b, ...V, Y(h - drop), UNDER, false); upright(P, 'v', v1, a, b, Y(h - drop), i < n - 1 ? Y(h - SLAB) : Y(h), s, sh(UNDER, 0.94)); }
    for (const [u, k] of [[a, -1], [b, 1]]) if (side.includes(u) || i < K.cut) upright(P, 'u', u, ...V, Y(h - drop), Y(h), k, CONC);
  }
  for (const [a, b, i] of K.steps) { if (i < K.cut && K.voms.some(([p, q]) => a >= p - 0.01 && b <= q + 0.01)) continue; const d = K.dOf(i), h = K.hOf(i), c = d - (i ? K.pitch / 2 : 0.36); level(P, a, b, ...K.across(c, d), Y(h - rise / 2), STEP); upright(P, 'v', K.D(c), a, b, Y(h - rise), Y(h - rise / 2), -s, sh(STEP, 0.86)); for (const [u, k] of [[a, -1], [b, 1]]) upright(P, 'u', u, ...K.across(c, d), Y(h - rise), Y(h - rise / 2), k, sh(STEP, 0.8)); }
}
function frame(P, K) {
  const { s } = K;
  for (const b of K.beams) {   // a raking beam with the level end that carries the walk along the top
    const X = [b.u - b.w / 2, b.u + b.w / 2], L = [[b.d0, b.h0 - b.th], [b.e, b.h1 - b.th], [b.d1, b.h1 - 0.34], [b.d1, b.h1], [b.e, b.h1], [b.d0, b.h0]], at = (u, [d, h]) => [u, K.D(d), Y(h)], l = Math.hypot(b.e - b.d0, b.h1 - b.h0);
    X.forEach((u, i) => { P.face([0, 1, 4, 5].map(j => at(u, L[j])), [i ? 1 : -1, 0, 0], T4, BEAM); P.face([1, 2, 3, 4].map(j => at(u, L[j])), [i ? 1 : -1, 0, 0], T4, BEAM); });
    P.face([at(X[0], L[0]), at(X[1], L[0]), at(X[1], L[1]), at(X[0], L[1])], [0, (b.h1 - b.h0) / l * s, -(b.e - b.d0) / l], T4, sh(BEAM, 0.82)); P.face([at(X[0], L[1]), at(X[1], L[1]), at(X[1], L[2]), at(X[0], L[2])], [0, 0, -1], T4, sh(BEAM, 0.82)); P.face([at(X[0], L[2]), at(X[1], L[2]), at(X[1], L[3]), at(X[0], L[3])], [0, s, 0], T4, BEAM); P.face([at(X[0], L[4]), at(X[1], L[4]), at(X[1], L[3]), at(X[0], L[3])], [0, 0, 1], T4, BEAM);
  }
  for (const t of K.things) if (t.column) P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1 + 0.2, sh(BEAM, 0.96), 'y-');
}
// the walk along the front, its wall to the track, the ways in with their steps, the stairs at the ends, the railings
function front(P, K) {
  const { s, walkD, walkH } = K, w = Y(walkH), ends = K.ends, a = Math.min(K.u0, ...ends.map(e => e.u), ...ends.map(e => e.w)), b = Math.max(K.u1, ...ends.map(e => e.w)), v = K.D(0);
  level(P, a, b, ...K.across(0, walkD), w, FLOOR); upright(P, 'v', v, a, b, Y(-0.2), w, -s, CONC); upright(P, 'v', v - s * 0.02, a, b, w - 0.16, w, -s, sh(CONC, 1.08));
  for (const [p, q] of K.voms) {
    const S = K.D(K.foot), n = Math.round((walkH - 0.05) / 0.165); flight(P, 'v', p, q, K.D(walkD), S, w, FL, n, STEP);
    for (const [u, k] of [[p, 1], [q, -1]]) upright(P, 'u', u, ...K.across(walkD, K.dOf(K.cut)), FL, w, k, RENDER);
    level(P, p, q, ...K.across(K.foot, K.dOf(K.cut) + 6), FL + 0.002, FLOOR);
  }
  for (const t of K.things) if (t.cheek) P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, t.y1 - t.y0 > 1.8 ? RENDER : CONC, 'y-');
  for (const e of ends) {
    const [p, q] = ord(e.u, e.w), d1 = e.d + e.run; flight(P, 'v', p, q, K.D(e.d), K.D(d1), w, FL, Math.round((walkH - 0.05) / 0.16), STEP);
    const [o0, o1] = ord(e.w, e.o); P.box(o0, o1, ...K.across(0, d1 + 0.4), Y(-0.1), Y(walkH + RAIL), CONC, 'y-'); upright(P, 'u', e.u, ...K.across(e.d, K.dOf(K.cut)), Y(0), w, e.e, CONC);
  }
  of(P, 'paint', () => { for (const r of K.rails) { if (r.kind === 'ramp') continue; if (r.kind === 'rake') { const m = 5; for (let i = 0; i < m; i++) { const at = t => r.a.map((x, j) => x + (r.b[j] - x) * t); railing(P, at(i / m), at((i + 1) / m), IRON, { up: r.up, pitch: 1.5 }); } } else railing(P, r.a, r.b, IRON, { up: r.up, pitch: 1.6 }); } });
}
// the breast along the walk at the top: ribbed sheet on both faces
function breast(P, K, k, foot) { for (const t of K.things) if (t.breast) { const [va, vb] = K.s > 0 ? [t.v0, t.v1] : [t.v1, t.v0], y0 = t.y0 - foot; ribs(P, 'v', va, t.u0, t.u1, t.y1 - 1, t.y1, -K.s, k); ribs(P, 'v', vb, t.u0, t.u1, y0, t.y1, K.s, k); level(P, t.u0, t.u1, t.v0, t.v1, t.y1, sh(k, 1.05)); for (const [u, e] of [[t.u0, -1], [t.u1, 1]]) upright(P, 'u', u, t.v0, t.v1, y0, t.y1, e, k); } }

/* ---- stand A: the wall of its rooms, the yard behind it, the ramp ---- */
const TILE = { steel: 'lhLeaf', slot: 'lhPane' };
function rooms(P, det) {
  const v = A.D(HALL);
  clad(P, A, [AU[0], v], [AU[1], v], [0, 1], FL, Y(LID), RENDER); clad(P, A, [AU[0], v], [AU[1], v], [0, 1], FL, FL + 0.28, sh(RENDER, 0.72), 0.02);
  ribs(P, 'v', v, ...AU, Y(LID), Y(A.under(HALL)) - 0.02, 1, YEL, 0.55); P.box(...AU, v, v + 0.06, Y(LID) - 0.06, Y(LID) + 0.08, BLUE);
  for (const [u, n] of [[AU[0], -1], [AU[1], 1]]) { clad(P, A, [u, A.D(A.walkD)], [u, v], [n, 0], FL, Y(LID), RENDER); const d = [A.dOf(3), HALL], h = d.map(x => Y(A.under(x))); P.face([[u, A.D(d[0]), Y(LID) - 0.15], [u, v, Y(LID) - 0.15], [u, v, h[1]], [u, A.D(d[0]), h[0]]], [n, 0, 0], T4, YEL); }
  for (const [a, b] of VOM_A) { const d = [A.dOf(A.cut), HALL]; for (const [u, n] of [[a, 1], [b, -1]]) clad(P, A, [u, A.D(d[0])], [u, A.D(d[1])], [n, 0], FL, Y(A.lintel), RENDER); level(P, a, b, ...A.across(...d), Y(A.lintel), WHITE, false); }
  for (const q of [[-60.5, 55.7, v, 63.45], [AU[1], 55.7, A.D(A.walkD), v], [-70, -60.3, AV, 57.4]]) level(P, ...q, FL, FLOOR);
  for (const w of A.wins) { const X = place(w), h = w.w / 2; jambs(P, w, X, 0, 0.06, WHITE); of(P, 'paint', () => { for (const s of SD) slat(P, X, ...ord(s * h, s * (h - 0.05)), w.y0, w.y1, WHITE); slat(P, X, -0.025, 0.025, w.y0, w.y1, WHITE); for (const y of [w.y0, w.y1 - 0.05]) slat(P, X, -h, h, y, y + 0.05, WHITE); }); far(det, w, X, 0.05, TILE.slot, 2, 1); }
  for (const d of A.doors) { const X = place({ ...d, out: 1 }), h = d.w / 2; steel(P, det, d, X, h, BLUE); }
  // the lamps over the yard, in its ceiling of concrete
  for (let u = -54.3; u < 54; u += 12.06) { of(P, 'paint', () => P.box(u - 0.6, u + 0.6, A.D(9.2), A.D(9.36), Y(4.2), Y(4.3), WHITE)); const [x, z] = lmW(F, u, A.D(9.9)); addLight(x, Y(4), z, 2); }
  // the board of welcome before the entrance, the names of the rooms
  P.box(7.2, 15.4, v + 0.06, v + 0.14, Y(3.25), Y(5.35), hb('#17181b')); of(P, 'paint', () => { word(P, 'WELCOME TO', (s, y) => [11.3 + s, v + 0.16, Y(4.62) + y], 0.34, WHITE, 0.05); word(P, 'LOKOMOTIV', (s, y) => [11.3 + s, v + 0.16, Y(3.72) + y], 0.62, WHITE, 0.11); P.box(7.5, 15.1, v + 0.14, v + 0.15, Y(3.42), Y(3.5), hb('#c9252c')); });
  for (const [u, text] of [[-56.3, 'WC'], [-48.6, 'WC'], [-27.3, 'FANU VEIKALS'], [3.2, 'KAFEJNICA'], [19, 'VIP'], [47.6, 'PRESE']]) of(P, 'paint', () => word(P, text, (s, y) => [u + s, v + 0.03, Y(2.42) + y], 0.24, BLUE, 0.045));
}
// a steel door that stands open against the wall beside it, its frame; the picture of its dark opening from afar
function steel(P, det, d, X, h, k) {
  jambs(P, d, X, 0, d.hi - d.lo, WHITE); of(P, 'paint', () => { for (const s of SD) slat(P, X, ...ord(s * h, s * (h + 0.07)), d.y0, d.y1 + 0.07, sh(k, 0.8), -0.04, 0); slat(P, X, -h, h, d.y1, d.y1 + 0.07, sh(k, 0.8), -0.04, 0); slat(P, X, h + 0.1, h + 0.1 + d.w - 0.04, d.y0 + 0.02, d.y1 - 0.02, k, -0.1, -0.05); }); far(det, d, X, 0.1, 'lhLeaf', 1, 1, 0);
}
function ramp(P) {
  const k = hb('#b0aca2');
  for (let i = 0; i + 1 < rampLine.length; i++) {
    const [[p, q, h0], [p1, q1, h1]] = [rampLine[i], rampLine[i + 1]], up = (c, h) => [...c, Y(h)], m = [(p[0] + p1[0] - q[0] - q1[0]) / 2, (p[1] + p1[1] - q[1] - q1[1]) / 2], L = Math.hypot(...m), n = [m[0] / L, m[1] / L, 0];
    P.face([up(p, h0), up(p1, h1), up(q1, h1), up(q, h0)], [0, 0, 1], T4, k); P.face([up(p, -0.1), up(p1, -0.1), up(p1, h1), up(p, h0)], n, T4, CONC); P.face([up(q, -0.1), up(q1, -0.1), up(q1, h1), up(q, h0)], n.map(x => -x), T4, CONC);
  }
  of(P, 'zinc', () => { for (const r of A.rails) if (r.kind === 'ramp') railing(P, r.a, r.b, STEEL, { up: 0.95, pitch: 1.3, gap: [0.5], w: 0.055 }); });
}

/* ---- the roof of stand A: eleven shallow vaults on lattice girders ---- */
function roof(P, glow, lens) {
  const R = ROOF, N = 8, V = [R.v0, R.v1], at = (b, j, v, up = 0) => { const u = R.u0 + BAY * (b + j / N); return [u, v, Y(valley(v) + R.rise * 4 * (j / N) * (1 - j / N) + up)]; };
  const S = glow;
  for (let b = 0; b < R.n; b++) for (let j = 0; j < N; j++) for (const s of SD) { const e = s > 0 ? 0 : -0.05; S.face([at(b, j, V[0], e), at(b, j + 1, V[0], e), at(b, j + 1, V[1], e), at(b, j, V[1], e)], [R.rise * 4 * (1 - 2 * (j + 0.5) / N) / BAY * -s, 0, s], T4, SHEETS[s > 0 ? 0 : 1]); }
  of(P, 'paint', () => {
    for (let b = 0; b < R.n; b++) {
      // the arches at the front, in the middle and at the back, with their lower chord; the purlins between them
      for (const v of [V[0], V[0] + 4.8, V[1]]) for (let j = 0; j < N; j++) { P.bar(at(b, j, v, -0.08), at(b, j + 1, v, -0.08), 0.09, NAVY); if (v !== V[0] + 4.8) { const low = (x, y) => { const q = at(b, x, v); return [q[0], q[1], Y(valley(v)) - 0.42 + y]; }; P.bar(low(j, 0), low(j + 1, 0), 0.07, NAVY); P.bar(low(j + (j % 2), 0), at(b, j + 1 - (j % 2), v, -0.08), 0.045, NAVY); } }
      for (const j of [2, 4, 6]) P.bar(at(b, j, V[0], -0.1), at(b, j, V[1], -0.1), 0.07, NAVY);
      // the floodlights at the front edge
      const u = R.u0 + BAY * (b + 0.5), y = Y(valley(V[0])) - 0.72; for (const e of [-0.55, 0.55]) { P.box(u + e - 0.3, u + e + 0.3, V[0] - 0.16, V[0] + 0.12, y, y + 0.34, hb('#dfe2e3')); lens.push([u + e, V[0] - 0.17, y + 0.02, 0.54, 0.3]); }
    }
    for (let b = 0; b <= R.n; b++) {   // the girders in the valleys, deepest over the posts
      const u = R.u0 + BAY * b, top = v => [u, v, Y(valley(v)) - 0.1], deep = v => 0.35 + 1.15 * (v - V[0]) / (V[1] - V[0]), low = v => [u, v, Y(valley(v)) - 0.1 - deep(v)], M = 8, vs = Array.from({ length: M + 1 }, (_, i) => V[0] + (V[1] - V[0]) * i / M);
      P.bar(top(V[0]), top(V[1]), 0.13, NAVY); P.bar(low(V[0]), low(V[1]), 0.12, NAVY); vs.forEach((v, i) => { P.bar(top(v), low(v), 0.06, NAVY); if (i) P.bar(i % 2 ? top(vs[i - 1]) : low(vs[i - 1]), i % 2 ? low(v) : top(v), 0.055, NAVY); });
    }
    for (const [u, d, h0, h1] of POSTS) { P.bar([u, A.D(d), Y(h0)], [u, A.D(d), Y(h1)], 0.22, WHITE, 6); P.box(u - 0.2, u + 0.2, A.D(d) - 0.2, A.D(d) + 0.2, Y(h0), Y(h0) + 0.06, BLUE); }
  });
}

/* ---- the cabins ---- */
const SKIN = { jury: [BLUE, BLUE, hb('#2f62b4')], vip: [YEL, BLUE, hb('#c8981f')], talk: [YEL, YEL, hb('#c8981f')] };   // the long walls, the short ones, the lid
function cabins(P) {
  for (const c of CABINS) {
    const [front, end, lid] = SKIN[c.key], over = 0.18, [v0, v1] = A.across(c.d0, c.d1);
    for (const t of A.things) {
      if (t.cabin !== c.key) continue;
      if (t.lid) { of(P, 'paint', () => P.box(t.u0 - over, t.u1 + over, t.v0 - over, t.v1 + over, t.y0 + 0.06, t.y1, lid)); level(P, t.u0, t.u1, t.v0, t.v1, t.y0, WHITE, false); continue; }
      const along = t.u1 - t.u0 > t.v1 - t.v0, n = along ? (t.v0 < (v0 + v1) / 2 ? -1 : 1) : t.u0 < (c.u0 + c.u1) / 2 ? -1 : 1, k = along ? front : end, foot = Math.abs(t.y0 - Y(c.h)) < 0.01 ? 0.35 : 0;
      if (along) { ribs(P, 'v', n > 0 ? t.v1 : t.v0, t.u0, t.u1, t.y0 - foot, t.y1, n, k, 0.45); upright(P, 'v', n > 0 ? t.v0 : t.v1, t.u0, t.u1, t.y0, t.y1, -n, WHITE); } else { ribs(P, 'u', n > 0 ? t.u1 : t.u0, t.v0, t.v1, t.y0 - foot, t.y1, n, k, 0.45); upright(P, 'u', n > 0 ? t.u0 : t.u1, t.v0, t.v1, t.y0, t.y1, -n, WHITE); }
      level(P, t.u0, t.u1, t.v0, t.v1, t.y1, WHITE); level(P, t.u0, t.u1, t.v0, t.v1, t.y0 - foot, k, false); if (along) for (const [u, e] of [[t.u0, -1], [t.u1, 1]]) upright(P, 'u', u, t.v0, t.v1, t.y0, t.y1, e, WHITE); else for (const [v, e] of [[t.v0, -1], [t.v1, 1]]) upright(P, 'v', v, t.u0, t.u1, t.y0, t.y1, e, WHITE);
    }
    // the bars of the windows
    of(P, 'paint', () => { for (const [side, parts] of c.sides) for (const [a, b, what] of parts) { if (what !== 'glass') continue; const ax = side[0], lo = side[1] === '-', m = ax === 'u' ? (lo ? c.u0 + 0.1 : c.u1 - 0.1) : A.D(lo ? c.d0 + 0.1 : c.d1 - 0.1), n = Math.max(1, Math.round((b - a) / 1.5)), y0 = Y(c.h + GLASS[0]), y1 = Y(c.h + GLASS[1]); for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; const p = ax === 'u' ? [m, A.D(t)] : [t, m]; P.bar([...p, y0], [...p, y1], 0.06, WHITE); } for (const y of [y0 + 0.03, y1 - 0.03]) P.bar(ax === 'u' ? [m, A.D(a), y] : [a, m, y], ax === 'u' ? [m, A.D(b), y] : [b, m, y], 0.06, WHITE); } });
  }
  for (const t of A.things) if (t.deck) P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, FLOOR); else if (t.talk) P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, NAVY, 'y-');
  flight(P, 'u', ...A.across(ST.d0, ST.d1), ST.a, ST.b, Y(TALK.h), Y(TOP), 10, STEEL, { open: true }); for (const d of [ST.d0, ST.d1]) of(P, 'paint', () => P.bar([ST.a, A.D(d), Y(TALK.h) - 0.12], [ST.b, A.D(d), Y(TOP) - 0.02], 0.16, NAVY));
  // the plates that say what they are
  of(P, 'paint', () => { word(P, 'SPONSORS VIP', (s, y) => [6 + s, A.D(VIP.d1) + 0.04, Y(10.35) + y], 0.62, BLUE, 0.1); word(P, 'JURY', (s, y) => [43.75 - s, A.D(JURY.d0) - 0.03, Y(11.38) + y], 0.34, WHITE, 0.06); });
}

/* ---- stand B: the boards and the flags along its back ---- */
const ADS = [['#f4f4f2', '#1f5aa6', 'DAUGAVPILS'], ['#16804a', '#f4f4f2', 'LATVIJA'], ['#f0c21c', '#1b1c1f', 'LOKOMOTIVE'], ['#c42230', '#f4f4f2', 'SPEEDWAY'], ['#f4f4f2', '#c42230', 'LOKOMOTIVE']];
function boards(P) {
  BOARDS.forEach(([a, b], i) => {
    const t = B.things.filter(x => x.board)[i], [bg, ink, text] = ADS[i % ADS.length], H = 1.05, v = t.v1;
    of(P, 'paint', () => { P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, hb(bg)); word(P, text, (s, y) => [(a + b) / 2 + s, v + 0.03, (t.y0 + t.y1) / 2 - H / 2 + y], H, hb(ink), 0.16); });
  });
  of(P, 'paint', () => { for (const t of B.things) if (t.post) P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, IRON, 'y-'); for (const [p, q] of without(...BU, BOARDS.map(([a, b]) => [a, b]))) railing(P, [p, B.D(B.BACK + 0.1), Y(TOP_B + 1)], [q, B.D(B.BACK + 0.1), Y(TOP_B + 1)], BLUE, { up: 0.95, pitch: 2, gap: [0.48] }); });
}
// where the flags stand: [u, v, the height of the pole]
const FLAGS = Array.from({ length: 11 }, (_, i) => [-53 + 10.6 * i, B.D(15.65), 15.6]);

/* ---- the seats: [x, y, z, the way they look, the colour] for the mesh of them all (src/landmarks/speedway.js) ---- */
const CREAM = [[-58.5, -52], [-36.9, -34.3], [-28.9, -26.5], [-7.3, -4.7], [1.2, 3.5], [22.6, 25.2], [31.2, 33.5], [48.6, 53.5]];
function seats() {
  const out = [], put = (K, tone) => { const w = lmW(F, 0, 0), e = lmW(F, 0, -K.s), ang = Math.atan2(e[0] - w[0], e[1] - w[1]); for (const [a, b, i] of K.seats) { const n = Math.floor((b - a - 0.16) / 0.5), st = (a + b) / 2 - (n - 1) * 0.25; for (let j = 0; j < n; j++) { const u = st + j * 0.5, [x, z] = lmW(F, u, K.D(K.dOf(i) + K.pitch - 0.03)); out.push(x, Y(K.hOf(i)), z, ang, tone(u, i)); } } };
  put(A, (u, i) => (i > 6 && i % 2 && u > -30.2 && u < 24 ? 1 : 0)); put(B, u => (CREAM.some(([a, b]) => u > a && u < b) ? 2 : 0)); return out;
}

function drawStands(P, K, glow, lens) {
  rowsOf(P, A, HALL - 0.2); frame(P, A); front(P, A); breast(P, A, YEL, 0.25); rooms(P, K.far); ramp(P); roof(P, glow, lens); cabins(P);
  rowsOf(P, B, CUT_B); frame(P, B); front(P, B); breast(P, B, YEL, 0.1); boards(P);
  { const v = B.D(CUT_B); clad(P, B, [BU[0], v], [BU[1], v], [0, -1], FL, Y(B.walkH), CONC); for (const t of B.things) if (t.shut) upright(P, 'v', t.v0, t.u0, t.u1, Y(B.walkH), Y(B.lintel), -1, CONC); for (const q of [[-60.2, BU[0], -64.2, B.D(B.walkD)], [...BU, -64.2, v], [BU[1], 57.2, -64.2, B.D(B.walkD)]]) level(P, ...q, FL, sh(FLOOR, 0.9)); }
  for (let u = -50; u < 55; u += 16) { const [x, z] = lmW(F, u, B.D(9.5)); addLight(x, Y(3.8), z, 2); }
}

export { FLAGS, drawStands, seats };
