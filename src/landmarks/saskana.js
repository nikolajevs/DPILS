import { flatPlain, vband } from '../buildings/walls.js';
import { polyA } from '../core/geometry.js';
import { area2, hb, offsetRing, reversed } from '../core/util.js';
import { lmBar, lmBoxW, lmWF, lmWall } from './helpers.js';

/* ---------- Parādes iela 7: the primary school Saskaņas pamatskola ----------
   One outline of the cadastre (OSM way 130278828), four volumes on the street photographs (Mapillary, May 2020, only looked at):
   - the block across the street: white over a beige ground floor, its last storey a hall with tall windows, two columns of
     small stair windows at its south end;
   - the long wing beside the street, a little lower: belts of pale yellow and of light blue between its rows of windows;
   - the low yellow pavilion of the entrance before them, a wide flat canopy round it, the steps up to the door;
   - the gym and its link behind them, not seen from the street: plain walls.
   Everything is laid out from the north-west corner: a runs along the west front to the south, b from it to the east. */
const O = [-1829.4, 1277.4], A = [0.4943, 0.8692], B = [0.8692, -0.4943];
const at = (a, b) => [O[0] + A[0] * a + B[0] * b, O[1] + A[1] * a + B[1] * b];
const rect = (a0, a1, b0, b1) => { const r = [at(a0, b0), at(a0, b1), at(a1, b1), at(a1, b0)].flat(); return area2(r) < 0 ? Array.from(reversed(r)) : r; };
const WHITE = '#eceae4', BEIGE = '#e8d8b6', BLUE = '#b9cde0', SAND = '#ddd0b8', YELLOW = '#ecd690', PLINTH = '#c9c6bf', ROOF = '#3d4145', PALE = '#e6dccb';
const TALL_H = 15, WING_H = 13;

/* A wall from P to Q in belts [bottom, colour], windows cut out of it: a belt ends where a window begins, so the windows lie wholly
   inside one belt */
function belted(K, P, Q, belts, top, ops) {
  belts.forEach(([y0, c], i) => { const y1 = belts[i + 1]?.[0] ?? top; lmWall(K, P, Q, y0, y1, ops.filter(o => o.y0 >= y0 - 1e-3 && o.y1 <= y1 + 1e-3), { tex: 1, col: hb(c) }); });
}
// a flat roof with a dark deck standing out over the walls
function deck(G, ring, y, out, fascia) {
  const e = offsetRing(ring, out); flatPlain(G, [e], y + fascia, hb('#55585b'), false); flatPlain(G, [e], y, hb('#6f6c66'), true); vband(G, e, y, y + fascia, hb(ROOF));
}
/* T: the atlas of the school windows (schools.js), det the geometry they go to, lit how many of them burn at night */
function lmSaskana(K, { T, det, lit }) {
  const G = K.plain, SILL = hb('#d7d6d1'), sides = r => Array.from({ length: r.length >> 1 }, (_, i) => { const j = (i + 1) % (r.length >> 1); return [[r[2 * i], r[2 * i + 1]], [r[2 * j], r[2 * j + 1]]]; });
  const win = (s, w, y0, y1, tile = T.cls) => ({ s0: s - w / 2, s1: s + w / 2, y0, y1, d: 0.16, tile, det, lit: lit(0.1), sill: SILL });
  // which wall of a rectangle it is, and s of a place along it: n = 'w', 'e' (along a), 'n', 's' (along b)
  const facing = ([P, Q]) => { const F = lmWF(P, Q), a = F.nx * A[0] + F.nz * A[1], b = F.nx * B[0] + F.nz * B[1]; return Math.abs(a) > Math.abs(b) ? (a > 0 ? 's' : 'n') : b > 0 ? 'e' : 'w'; };
  const along = ([P, Q], a, b) => { const F = lmWF(P, Q), p = at(a, b); return (p[0] - P[0]) * F.tx + (p[1] - P[1]) * F.tz; };

  // the block across the street
  const tall = rect(0, 37.5, 0, 18.6), TB = [[0, PLINTH], [0.3, BEIGE], [3.35, WHITE]];
  for (const w of sides(tall)) {
    const f = facing(w), ops = [];
    if (f === 'w') {
      for (const u of [2.9, 7, 11.25, 15.4, 19.8, 24, 28.2]) { const s = along(w, u, 0); ops.push(win(s, 1.9, 0.75, 2.1, T.gr || T.stair), win(s, 2.4, 3.65, 5.2), win(s, 2.4, 6.95, 8.5), win(s, 1.8, 10.1, 13.7, T.schoolTall)); }
      for (const u of [32.2, 34.9]) for (let k = 0; k < 8; k++) ops.push(win(along(w, u, 0), 1.6, k ? 2.1 + 1.6 * k : 0.55, k ? 3.2 + 1.6 * k : 1.7, T.service));
    } else if (f === 'e') for (let u = 10; u < 30; u += 4.1) { const s = along(w, u, 18.6); ops.push(win(s, 2.4, 3.65, 5.2), win(s, 2.4, 6.95, 8.5), win(s, 1.8, 10.1, 13.7, T.schoolTall)); }
    else if (f === 's') for (const y of [5.6, 8.9]) ops.push(win(along(w, 37.5, 9.7), 1.5, y, y + 2.1, T.stair));   // beside the wing
    else for (const b of [4, 9.5]) for (const y of [3.65, 6.95, 10.4]) ops.push(win(along(w, 0, b), 2.4, y, y + 1.55));
    belted(K, w[0], w[1], TB, TALL_H, ops);
    const F = lmWF(...w); if (f === 'w') for (const u of [0.4, 27.1]) { const s = along(w, u, 0); lmBar(G, F.at(s, 0.3, -0.1), F.at(s, TALL_H, -0.1), 0.11, hb(ROOF)); }
    // the flat piers between the stair windows
    if (f === 'w') for (const u of [30.9, 33.55, 36.3]) { const s = along(w, u, 0); lmBoxW(G, F, s - 0.3, s + 0.3, 0.3, TALL_H - 0.02, -0.18, 0, hb(WHITE)); }
  }
  deck(G, tall, TALL_H, 0.7, 0.4);

  // the wing beside the street
  const wing = rect(31.2, 44.1, 11.4, 71.9), LONG = [[0, PLINTH], [0.3, PALE], [2.15, BEIGE], [3.4, WHITE], [5.4, BLUE], [6.7, WHITE], [8.65, SAND], [9.95, WHITE]], END = [[0, PLINTH], [0.3, PALE], [2.15, BEIGE], [3.4, WHITE], [8.65, SAND], [9.95, WHITE]];
  for (const w of sides(wing)) {
    const f = facing(w), F = lmWF(...w), ops = [], n = 16;
    if (f === 's' || f === 'n') {
      for (let k = 0; k < n; k++) { const b = 11.4 + 60.5 * (k + 0.5) / n, s = along(w, 0, b); if (f === 'n' && b < 19.8) continue; ops.push(win(s, 1.7, 0.75, 1.95, T.service), win(s, 2.35, 3.55, 5.1), win(s, 2.35, 6.85, 8.4), win(s, 2.35, 10.1, 11.65)); }
      for (const b of [11.8, 26.5, 41.7, 56.8, 71.4]) { const s = along(w, 0, b); lmBar(G, F.at(s, 0.3, -0.1), F.at(s, WING_H, -0.1), 0.11, hb(ROOF)); }
    } else if (f === 'e') for (const y of [3.55, 6.85, 10.1]) ops.push(win(F.L / 2, 1.5, y, y + 1.6, T.stair));
    belted(K, w[0], w[1], f === 's' || f === 'n' ? LONG : END, WING_H, ops);
  }
  deck(G, wing, WING_H, 0.75, 0.4);

  // the gym and its link
  for (const [r, h, big] of [[rect(-14.7, 8, 24.5, 55), 8.6, true], [rect(-5.9, 7.7, 13.9, 24.6), 7.2, false], [rect(27.8, 31.3, 59, 71.9), 7.2, false]]) {
    for (const w of sides(r)) {
      const F = lmWF(...w), ops = [], n = Math.round(F.L / 4); if (F.L > 10) for (let k = 0; k < n; k++) { const s = (k + 0.5) * F.L / n; if (big) ops.push(win(s, 3, 5.3, 7.4, T.gym)); else for (const y of [1.2, 4.4]) ops.push(win(s, 2.4, y, y + 1.6)); }
      belted(K, w[0], w[1], [[0, PLINTH], [0.4, WHITE]], h, ops);
    }
    deck(G, r, h, 0.35, 0.3);
  }

  // the pavilion of the entrance: a floor 1.1 m up, a canopy all round it, the steps at its east side before the wing
  const pav = rect(37.5, 48.55, 0, 11.4), UP = 1.1, ROOFY = 4.1;
  for (const w of sides(pav)) {
    const f = facing(w), F = lmWF(...w), ops = [], L = F.L;
    if (f === 'n') continue;
    if (f === 's') { for (const s of [2.6, 5.7, 8.8]) ops.push(win(s, 2.8, UP + 0.35, 3.55, T.big || T.schoolTall)); }
    else if (f === 'w') { ops.push(win(L / 2 - 1.6, 1.75, UP + 0.05, 3.5, T.schoolTall), win(L / 2 + 0.4, 1.75, UP + 0.05, 3.5, T.schoolTall)); }
    else { ops.push({ s0: along(w, 47.2, 11.4) - 1, s1: along(w, 47.2, 11.4) + 1, y0: UP, y1: UP + 2.5, d: 0.2, tile: T.door, det, lit: lit(0.5) }, win(along(w, 45.2, 11.4), 1.5, UP + 0.05, 3.55, T.schoolTall)); }
    belted(K, w[0], w[1], [[0, '#c9b98a'], [0.35, YELLOW]], 5.05, ops);
  }
  flatPlain(G, [pav], 5.05, hb('#5b5e61'), false); vband(G, offsetRing(pav, 0.06), 4.9, 5.08, hb('#767c82'));
  const can = rect(37.6, 50.9, -2, 14.6); flatPlain(G, [can], ROOFY, hb('#8b8f93'), false); flatPlain(G, [can], ROOFY - 0.22, hb('#d8c795'), true); vband(G, can, ROOFY - 0.22, ROOFY + 0.03, hb('#767c82'));
  const top = (a0, a1, b0, b1, y, c) => polyA(G, [at(a0, b0), at(a0, b1), at(a1, b1), at(a1, b0)].map(([x, z]) => [x, y, z]), hb(c), 0, 1, 0);
  // the landing before the door, the wide steps down from it to the south and to the east
  const GREY = '#b3aca2', n = 6; for (let i = 0; i < n; i++) {
    const y = UP * (1 - i / n), a1 = 48.5 + 0.32 * i, b1 = 14 + 0.32 * i, r = rect(44.15, a1, 11.42, b1); top(44.15, a1, 11.42, b1, y, GREY); vband(G, r, y - UP / n, y, hb('#a09a90'));
  }
  // the ramp's rail along the south wall
  for (const h of [0.55, 0.95]) lmBar(G, [...[at(50, 0.5)].flatMap(([x, z]) => [x, UP * 0.2 + h, z])], [...[at(50, 10.6)].flatMap(([x, z]) => [x, UP * 0.9 + h, z])], 0.045, hb('#a9aeb1'));
  for (let k = 0; k <= 6; k++) { const [x, z] = at(50, 0.5 + 10.1 * k / 6), y = UP * (0.2 + 0.7 * k / 6); lmBar(G, [x, 0, z], [x, y + 0.95, z], 0.045, hb('#a9aeb1')); }
  const ramp = [at(48.6, 0.5), at(50, 0.5), at(50, 10.6), at(48.6, 10.6)], RY = [0.12, 0.12, UP * 0.92, UP * 0.92]; polyA(G, ramp.map(([x, z], i) => [x, RY[i], z]), hb(GREY), 0, 1, 0); polyA(G, [[...ramp[1]], [...ramp[2]]].flatMap(([x, z], i) => (i ? [[x, RY[2], z], [x, 0, z]] : [[x, 0, z], [x, RY[1], z]])), hb('#d9c78f'), A[0], 0, A[1]);
}

export { lmSaskana };
