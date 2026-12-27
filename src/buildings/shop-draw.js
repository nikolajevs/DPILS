import { GB } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { bbox, hb, pip, triangulate } from '../core/util.js';
import { quad } from '../fortress/hall-mesh.js';
import { PIECE, SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { LITE } from '../render/device.js';
import { OPEN_R, std } from '../render/materials.js';
import { addHouse } from '../render/openings.mjs';
import { scene } from '../render/renderer.js';
import { TERR, terrainH } from '../world/terrain.js';
import { glazing } from './house-draw.js';
import { windowPane } from './house-windows.js';
import { wallSegment } from './roofs.js';
import { KIND } from './shop-layout.mjs';
import { SCALE, mapShops } from './shop-map.js';
import { LINES, SHOP, shopMaterial } from './shop-material.js';
import { DRAW, K, Pen, reg } from './shop-things.js';
import { dressWalls } from './shop-walls.js';
import { shopRamps } from './shops-plan.mjs';
import { WALL_T, rect, whOpen } from './warehouses.mjs';
import { floorAdd } from './wh-floor.js';

/* ---------- the shops from their inside (the plan: shops-plan.mjs, what stands there: shop-layout.mjs, shop-things.js) ----------
   The generic generator or a landmark draws the outside of a store; here stands all the rest: the inner faces of the walls,
   open at the doors and the windows, the reveals, the floor, the ceiling with its lines of lamps, the ramps before the
   doors, the glass of the front and the things of the shop. It is built near the eye only (lazy-tiles.js). From farther than
   OPEN_R the openings are shut by dark sheets (FAR) and by the glass of the landmark itself (src/landmarks/carve.js).
   openShop sets up the walk and the bullets for a store, tenantShop for a shop within a house. */
const NEAR = 150, EARLY = 70, KEEP = 160, TILES = [], FAR = new GB(false), SHOPS = new Map();   // SHOPS: the plans, by the number of the house
const LOOK = {
  rimi: { floor: '#a8a196', wall: '#e2e0da', band: '#c8222c', accent: '#c8222c' }, maxima: { floor: '#a3a4a2', wall: '#e1e2e2', band: '#1d3d8f', accent: '#1d3d8f' }, mego: { floor: '#aca497', wall: '#e4e0d6', band: '#23408e', accent: '#23408e' }, lidl: { floor: '#94979a', wall: '#dcdddd', band: '#0a50a8', accent: '#0a50a8' },
  beta: { floor: '#ab9f8d', wall: '#e4ded2', band: '#d88a1c', accent: '#2445b8' }, top: { floor: '#a09e99', wall: '#e0dfdd', band: '#d8262c', accent: '#d8262c' }, jysk: { floor: '#988f82', wall: '#e2e1df', band: '#174b91', accent: '#174b91' }, depo: { floor: '#a5a6a4', wall: '#e4e5e4', band: '#c8222c', accent: '#c8222c' }, ksenukai: { floor: '#a3a5a6', wall: '#e3e5e6', band: '#1c3a9a', accent: '#1c3a9a' }, fixprice: { floor: '#a2a2a0', wall: '#e1e1df', band: '#1f62b8', accent: '#1f62b8' }, mall: { floor: '#b3aa9b', wall: '#e2dfd8', band: '#b9a98f', accent: '#8a6f4a' },
};
const WOODEN = new Set(['fashion', 'home', 'books', 'cafe', 'shoes']), ROOM_FLOOR = { fashion: '#b9966a', home: '#c2a279', books: '#8a6444', cafe: '#7c5a40', shoes: '#ad8a62', tech: '#8f959a', phones: '#b9bbbc', sport: '#6f757a', beauty: '#c2b0ae', toys: '#b3a884', pharmacy: '#b9c0ba', pets: '#b9b8a8', market: '#a8a196' };
const FRAME = K('#2f3439', SHOP.paint, 0.4), ALU = K('#b9bdc0', SHOP.metal, 0.34), CONCRETE = K('#8d8c88', SHOP.rough, 1), HAZARD = K('#e8b81c', SHOP.stripe), LED = K('#fffaf0', SHOP.lamp, 0.85), HOUSING = K('#e6e8e9', SHOP.paint, 0.5), DUCT = K('#b4babd', SHOP.metal, 0.42), PIPE = K('#a8221e', SHOP.paint, 0.45), MAT_ = K('#26282a', SHOP.cloth), SHUTTER = K('#a5abaf', SHOP.metal, 0.5);
let MAT = null;

const byte = v => Math.max(0, Math.min(255, Math.round(v))), turn16 = a => Math.round((a / (2 * Math.PI) + 2) * 65536) % 65536;
/* How the light stands in a shop (shop-material.js): the lines of lamps along the lane from the entrance, the day through the
   side with the most glass. → { o: a point under a lamp, la, lb: along the lines and across, pitch, H: the lamps over the floor } */
function lightOf(plan, fa) {
  const d = plan.doors[0], l = plan.lanes?.[0], v = l && l.length > 1 ? [l[1][0] - l[0][0], l[1][1] - l[0][1]] : [-d.nx, -d.nz], m = Math.hypot(...v) || 1, la = [v[0] / m, v[1] / m], big = plan.ceil > 3.9, H = plan.ceil - (big ? 0.55 : 0.03), pitch = plan.mall ? 4.2 : big ? 3.35 : 2.4;
  const sides = new Map(); for (const w of plan.wins || []) { const k = Math.round(Math.atan2(w.nz, w.nx) * 8), q = sides.get(k) || { a: 0, w }; q.a += (w.s1 - w.s0) * (w.y1 - w.y0); sides.set(k, q); }
  const S = [...sides.values()].sort((a, b) => b.a - a.a)[0], n = S ? S.w : d, area = (S ? S.a : 0) + d.w * d.ht, x = S ? S.w.x1 : d.x, z = S ? S.w.z1 : d.z, away = (x - d.x) * n.nx + (z - d.z) * n.nz;
  return { o: [d.x, fa, d.z], la, lb: [-la[1], la[0]], pitch, H, mode: plan.mall || !big ? LINES.panels : LINES.lines, day: [Math.atan2(n.nz, n.nx), away, Math.min(1, area / 42)] };
}
function setLight(B, L) { const t = turn16(Math.atan2(L.la[1], L.la[0])); B.L.set(L.o); B.A.set([t >> 8, t & 255, byte(L.pitch * 20), byte(L.H * 40), byte((L.day[0] / (2 * Math.PI) + 1) % 1 * 256) % 256, byte(L.day[1] + 128), byte(L.day[2] * 255), L.mode]); }
const lift = gb => { if (!TERR.on) return null; let x0 = NaN, z0 = 0, t = 0; return (x, y, z) => { if (x !== x0 || z !== z0) { x0 = x; z0 = z; t = terrainH(x, z); } return gb - t; }; };

// what an edge { x1, z1, tx, tz, nx, nz, L } of a ring is open for: [{ s0, s1, y0, y1 }], heights over the floor
function holesOn(e, plan, up) {
  const out = [], put = (x, z, q, s0, s1, y0, y1, w) => { if (q.nx * e.nx + q.nz * e.nz < 0.98) return; const off = (x - e.x1) * e.nx + (z - e.z1) * e.nz; if (Math.abs(off - (w.t ?? WALL_T)) > 0.3) return; const s = (x - e.x1) * e.tx + (z - e.z1) * e.tz, a = Math.max(0, s + s0), b = Math.min(e.L, s + s1); if (b - a > 0.05) out.push({ s0: a, s1: b, y0, y1, w }); };
  for (const d of plan.doors) put(d.x, d.z, d, -d.w / 2, d.w / 2, 0, d.ht, d);
  for (const w of plan.wins || []) { const q = (w.x1 - e.x1) * e.tx + (w.z1 - e.z1) * e.tz; if (q > -40) put(w.x1, w.z1, w, w.s0 * (w.tx * e.tx + w.tz * e.tz), w.s1 * (w.tx * e.tx + w.tz * e.tz), Math.max(0, w.y0 - up), Math.min(plan.ceil, w.y1 - up), w); }
  return out;
}
// the rectangle [0, L] × [y0, y1] less the holes, in upright strips
function* solid(L, y0, y1, holes) {
  const S = [...new Set([0, L, ...holes.flatMap(h => [h.s0, h.s1])])].filter(s => s >= 0 && s <= L).sort((a, b) => a - b);
  for (let i = 0; i + 1 < S.length; i++) { const a = S[i], b = S[i + 1], m = (a + b) / 2; if (b - a < 0.004) continue; let y = y0; for (const h of holes.filter(h => h.s0 < m && h.s1 > m).sort((p, q) => p.y0 - q.y0)) { if (h.y0 > y + 0.004) yield [a, b, y, Math.min(h.y0, y1)]; y = Math.max(y, h.y1); if (y >= y1) break; } if (y < y1 - 0.004) yield [a, b, y, y1]; }
}
const edgesOf = r => { const n = r.length >> 1, E = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], dx = r[2 * j] - x1, dz = r[2 * j + 1] - z1, L = Math.hypot(dx, dz); if (L > 0.02) E.push({ x1, z1, tx: dx / L, tz: dz / L, nx: dz / L, nz: -dx / L, L }); } return E; };

/* The shell of a hall: heights over its floor; fy: the floor over the level the house stands at, which the builder counts from */
function* shell(B, plan, fy, L, look) {
  const { ceil, inner } = plan, wall = K(look.wall, SHOP.paint, 0.8), band = K(look.band, SHOP.paint, 0.55), skirt = K('#565b5f', SHOP.paint, 0.5), up = fy;
  const f = [[0, 0.12, skirt], [0.12, 2.35, wall], [2.35, Math.min(3.05, ceil), ceil > 3.4 ? band : wall], [3.05, ceil, wall]];
  for (const e of edgesOf(inner)) {
    const H = holesOn(e, plan, up), P = (s, d, y) => [e.x1 + e.tx * s + e.nx * d, fy + y, e.z1 + e.tz * s + e.nz * d];
    for (const [y0, y1, k] of f) if (y1 > y0) for (const [a, b, c, d] of solid(e.L, y0, y1, H)) quad(B, [P(a, 0, c), P(b, 0, c), P(b, 0, d), P(a, 0, d)], [-e.nx, 0, -e.nz], [[-a, c], [-b, c], [-b, d], [-a, d]], k);
    for (const h of H) {   // the reveals: a door through the whole wall, a window up to its glass
      const door = h.w.ht != null, T = h.w.t ?? WALL_T, D = door ? T + 0.015 : T - 0.09, k = door ? (h.w.gate && !h.w.front ? CONCRETE : ALU) : wall, y0 = h.y0;
      for (const [s, q] of [[h.s0, 1], [h.s1, -1]]) quad(B, [P(s, 0, y0), P(s, D, y0), P(s, D, h.y1), P(s, 0, h.y1)], [e.tx * q, 0, e.tz * q], [[0, y0], [D, y0], [D, h.y1], [0, h.y1]], k);
      quad(B, [P(h.s0, 0, h.y1), P(h.s1, 0, h.y1), P(h.s1, D, h.y1), P(h.s0, D, h.y1)], [0, -1, 0], [[h.s0, 0], [h.s1, 0], [h.s1, D], [h.s0, D]], k); quad(B, [P(h.s0, 0, y0), P(h.s1, 0, y0), P(h.s1, D, y0), P(h.s0, D, y0)], [0, 1, 0], [[h.s0, 0], [h.s1, 0], [h.s1, D], [h.s0, D]], door ? CONCRETE : HOUSING);
    }
    yield;
  }
  // the floor in one net along the lane, the ceiling: panels, or the ribbed deck of a high hall
  const { flat, tris } = triangulate([inner]), n = flat.length / 2, big = ceil > 3.9, uv = i => net(L, flat[2 * i], flat[2 * i + 1]), kf = K(look.floor, SHOP.floor, 0), kc = K(big ? '#aeb2b4' : '#e4e4e2', SHOP.ceil, big ? 1 : 0);
  for (const [y, k, s] of [[fy, kf, 1], [fy + ceil, kc, -1]]) { const v0 = B.v; for (let i = 0; i < n; i++) { const [a, b] = s > 0 ? onMap(plan, L, flat[2 * i], flat[2 * i + 1]) : uv(i); B.vert(flat[2 * i], y, flat[2 * i + 1], 0, s, 0, k.c, a, b, k.i[0], k.i[1], k.i[2]); } for (let i = 0; i < tris.length; i += 3) B[s > 0 ? 'triUp' : 'triDown'](v0 + tris[i], v0 + tris[i + 1], v0 + tris[i + 2]); }
  yield;
}
// a point in the net of the lamps, metres; and its place on the map of the floors (shop-map.js)
const net = (L, x, z) => { const u = x - L.o[0], v = z - L.o[2]; return [u * L.la[0] + v * L.la[1], u * L.lb[0] + v * L.lb[1]]; };
const onMap = (plan, L, x, z) => { const [a, b] = net(L, x, z), m = plan.map || [0, 0]; return [m[0] + a * SCALE, m[1] + b * SCALE]; };
// runs of a line o + la·a inside the hall: [[a0, a1], …]
function runs(plan, x, z, dx, dz, R, m = 0.35) { const out = []; let s = null; const on = a => pip(x + dx * a, z + dz * a, plan.inner) && pip(x + dx * (a - m), z + dz * (a - m), plan.inner) && pip(x + dx * (a + m), z + dz * (a + m), plan.inner); for (let a = -R; a <= R; a += 0.5) { const q = on(a); if (q && s == null) s = a; if (!q && s != null) { if (a - 0.5 - s > 1) out.push([s, a - 0.5]); s = null; } } return out; }
/* The lamps under the ceiling: lines of light along the lane, or square ones; in a high hall the ducts and the red pipes of the
   sprinklers over them */
function* lamps(B, plan, fy, L) {
  const R = 1.5 * Math.hypot(plan.bb[2] - plan.bb[0], plan.bb[3] - plan.bb[1]), n = Math.ceil(R / L.pitch), big = plan.ceil > 3.9, H = L.H;
  for (let i = -n; i <= n; i++) {
    const x = L.o[0] + L.lb[0] * L.pitch * i, z = L.o[2] + L.lb[1] * L.pitch * i; for (const [a, b] of runs(plan, x, z, L.la[0], L.la[1], R)) {
      const q = new Pen(B, { cx: x + L.la[0] * (a + b) / 2, cz: z + L.la[1] * (a + b) / 2, ux: L.la[0], uz: L.la[1] }, fy, i + 60), h = (b - a) / 2;
      if (L.mode === LINES.lines) { q.box(-h, h, -0.06, 0.06, H, H + 0.07, HOUSING, 'fbtlr'); q.flat(-h, h, -0.045, 0.045, H - 0.003, -1, LED); for (let s = -h + 1; s < h; s += 4.2) q.box(s - 0.006, s + 0.006, -0.006, 0.006, H + 0.07, plan.ceil, DUCT, 'fblr'); }
      else for (let j = Math.ceil(a / L.pitch); j * L.pitch < b; j++) { const s = j * L.pitch - (a + b) / 2; q.box(s - 0.3, s + 0.3, -0.3, 0.3, H - 0.01, big ? H + 0.06 : H + 0.02, HOUSING, 'fblrt'); q.flat(s - 0.28, s + 0.28, -0.28, 0.28, H - 0.013, -1, LED); if (big) q.box(s - 0.006, s + 0.006, -0.006, 0.006, H + 0.06, plan.ceil, DUCT, 'fblr'); }
      if (big && i % 3 === 1 && b - a > 8) { const y = plan.ceil - 0.27; round(q, -h + 0.6, h - 0.6, L.pitch / 2, y, 0.2, DUCT, 10); for (let s = -h + 2.5; s < h - 1.5; s += 4) q.box(s - 0.2, s + 0.2, L.pitch / 2 - 0.12, L.pitch / 2 + 0.12, y - 0.235, y - 0.18, HOUSING, 'fblru'); }
      yield;
    }
    // the pipe hangs half a pitch aside: its own runs, or it comes out through a wall that steps in
    const px = x + L.lb[0] * L.pitch / 2, pz = z + L.lb[1] * L.pitch / 2; if (big && i % 3 === 0) for (const [a, b] of runs(plan, px, pz, L.la[0], L.la[1], R)) {
      if (b - a <= 5) continue; const h = (b - a) / 2, q = new Pen(B, { cx: px + L.la[0] * (a + b) / 2, cz: pz + L.la[1] * (a + b) / 2, ux: L.la[0], uz: L.la[1] }, fy, i + 60);
      round(q, -h + 0.3, h - 0.3, 0, plan.ceil - 0.16, 0.03, PIPE, 6); for (let s = -h + 1.5; s < h; s += 3) q.box(s - 0.012, s + 0.012, -0.012, 0.012, plan.ceil - 0.3, plan.ceil - 0.18, PIPE, 'fblru'); yield;
    }
  }
}
// a pipe along a at (b, y)
function round(q, a0, a1, b, y, r, k, n) { for (let i = 0; i < n; i++) { const t = 2 * Math.PI * i / n, u = 2 * Math.PI * (i + 1) / n, c = [Math.cos(t), Math.sin(t)], d = [Math.cos(u), Math.sin(u)]; quad(q.B, [q.at(a0, b + r * c[0], y + r * c[1]), q.at(a1, b + r * c[0], y + r * c[1]), q.at(a1, b + r * d[0], y + r * d[1]), q.at(a0, b + r * d[0], y + r * d[1])], [q.dir(0, ...c), q.dir(0, ...c), q.dir(0, ...d), q.dir(0, ...d)], [[a0, t * r], [a1, t * r], [a1, u * r], [a0, u * r]], k); } }

/* A door from both its sides: the frame, the leaves of glass slid aside, the shutter of a gate rolled up over it, a mat, a sign */
function door(B, panes, plan, d, fy, look) {
  const T = d.t ?? WALL_T, back = d.gate && !d.front;   // back: the gate of the store room
  const q = new Pen(B, { cx: d.x, cz: d.z, ux: d.nz, uz: -d.nx }, fy, plan.id + 9), W = d.w / 2, H = d.ht;   // a along the wall, b out of it
  if (d.joint) return;
  for (const s of [-1, 1]) q.box(s > 0 ? W - 0.07 : -W, s > 0 ? W : -W + 0.07, -0.16, 0.03, 0, H, back ? HAZARD : FRAME, 'fblr'); q.box(-W, W, -0.16, 0.03, H - 0.08, H, FRAME, 'fbu');
  if (back) { q.box(-W - 0.1, W + 0.1, -T - 0.42, -T - 0.02, H + 0.02, H + 0.46, SHUTTER, 'fblrtu'); for (let y = H - 0.02; y > H - 0.3; y -= 0.09) q.box(-W + 0.07, W - 0.07, -T + 0.06, -T + 0.09, y - 0.08, y, SHUTTER, 'fbu'); for (const s of [-1, 1]) q.box(s > 0 ? W : -W - 0.08, s > 0 ? W + 0.08 : -W, -T - 0.1, -T - 0.01, 0, H + 0.02, SHUTTER, 'blr'); q.sign('s:out', 0, H + 0.42, 2.2, 0.035, 1, 0.2); }
  else { q.box(-W, W, -T - 0.3, -T - 0.02, H + 0.02, H + 0.26, HOUSING, 'fblrtu'); q.flat(-W + 0.1, W - 0.1, -T - 1.9, -T - 0.1, 0.007, 1, MAT_); }
  if (plan.porch && !back) {   // the canopy of an entrance nobody else draws: a slab on two posts, the name in light on its face, lamps in its underside
    const y = H + 0.18, o = 2.3, band = K(look.accent, SHOP.paint, 0.35); q.box(-W - 0.9, W + 0.9, 0, o, y, y + 0.16, HOUSING, 'lrtu'); q.box(-W - 0.95, W + 0.95, o, o + 0.08, y - 0.06, y + 0.72, band, 'fblrtu'); q.sign('s:' + plan.brand, 0, y + 0.33, 2.9, o + 0.085, 1, 0.9); q.sign('s:open', -W - 0.05, y + 0.33, 1.2, o + 0.085, 1, 0.5);
    for (const s of [-1, 1]) { q.box(s * (W + 0.7) - 0.07, s * (W + 0.7) + 0.07, o - 0.35, o - 0.21, -0.6, y, FRAME, 'fblr'); for (const b of [0.6, 1.5]) q.flat(s * W * 0.5 - 0.16, s * W * 0.5 + 0.16, b - 0.16, b + 0.16, y - 0.004, -1, LED); }
  }
  if (!back) { q.sign('s:exit', 0, H + 0.52, 1.3, -T - 0.31, -1, 0.7); const lw = Math.min(W * 0.5, 1.15); for (const s of [-1, 1]) { const a0 = s > 0 ? W - 0.02 : -W - lw + 0.02, a1 = a0 + lw, b = -T - 0.09; for (const [x0, x1, y0, y1] of [[a0, a1, 0.02, 0.1], [a0, a1, H - 0.12, H - 0.05], [a0, a0 + 0.05, 0.1, H - 0.12], [a1 - 0.05, a1, 0.1, H - 0.12]]) q.box(x0, x1, b - 0.025, b + 0.025, y0, y1, FRAME, 'fblrt'); } }
  { const [x, y, z] = q.at(0, -T - 0.05, 0); if (y !== y || x !== x || z !== z) console.warn('shops: a door without a place', plan.a); }
}
// the slab before a door: its top a hand over the ground it lies on, a striped kerb along either side
function ramp(B, r, fy, gb) {
  const { d, out, w } = r, y0 = r.y0 - gb + 0.012, y1 = fy, P = (s, v, y) => [d.x + d.tx * s + d.nx * v, y, d.z + d.tz * s + d.nz * v], Y = v => y1 + (y0 - y1) * v / out, n = Math.max(1, Math.ceil(out / 1.5)), sl = (y1 - y0) / Math.hypot(out, y1 - y0);
  for (let i = 0; i < n; i++) {
    const a = out * i / n, b = out * (i + 1) / n; quad(B, [P(-w, a, Y(a)), P(w, a, Y(a)), P(w, b, Y(b)), P(-w, b, Y(b))], [d.nx * sl, Math.sqrt(1 - sl * sl), d.nz * sl], [[-w, a], [w, a], [w, b], [-w, b]], CONCRETE);
    for (const s of [-1, 1]) { const e = s * w, o = s * (w + 0.12), t = 0.1; quad(B, [P(o, a, Y(a) - 1.2), P(o, b, Y(b) - 1.2), P(o, b, Y(b) + t), P(o, a, Y(a) + t)], [d.tx * s, 0, d.tz * s], [[a, -1.2], [b, -1.2], [b, t], [a, t]], CONCRETE); quad(B, [P(e, a, Y(a)), P(e, b, Y(b)), P(e, b, Y(b) + t), P(e, a, Y(a) + t)], [-d.tx * s, 0, -d.tz * s], [[a, 0], [b, 0], [b, t], [a, t]], HAZARD); quad(B, [P(e, a, Y(a) + t), P(e, b, Y(b) + t), P(o, b, Y(b) + t), P(o, a, Y(a) + t)], [0, 1, 0], [[a, 0], [b, 0], [b, 0.12], [a, 0.12]], HAZARD); }
  }
  quad(B, [P(-w - 0.12, out, y0 - 1.2), P(w + 0.12, out, y0 - 1.2), P(w + 0.12, out, y0), P(-w - 0.12, out, y0)], [d.nx, 0, d.nz], [[-w, 0], [w, 0], [w, 1.2], [-w, 1.2]], CONCRETE);
}
/* What the parts of the hall show for themselves: the floors of the shops along a street, the boards over the cabinets along
   the walls, the name of the chain, arrows of a darker stone down the lane */
function* zones(B, plan, fy, L) {
  const lay = (P, y, k) => quad(B, P.map(([x, z]) => [x, fy + y, z]), [0, 1, 0], P.map(([x, z]) => onMap(plan, L, x, z)), k);
  for (const l of plan.lanes) for (let i = 0; i + 1 < l.length; i++) { const [a, b] = [l[i], l[i + 1]], m = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / m, tz = (b[1] - a[1]) / m, k = K('#77736c', SHOP.floor, 0.02); for (const s of [-1, 1]) lay([[0.4, s * 2.3 - 0.09], [m - 0.4, s * 2.3 - 0.09], [m - 0.4, s * 2.3 + 0.09], [0.4, s * 2.3 + 0.09]].map(([u, v]) => [a[0] + tx * u - tz * v, a[1] + tz * u + tx * v]), 0.006, k); }
  for (const z of plan.zones) {
    if (z.kind !== 'shop') continue; const [ox, oz] = z.o, P = (p, q) => [ox + z.t[0] * p + z.n[0] * q, oz + z.t[1] * p + z.n[1] * q], n = Math.max(1, Math.round(z.w / 1.2)), k = K(ROOM_FLOOR[z.trade] || '#cbc5b8', WOODEN.has(z.trade) ? SHOP.parquet : SHOP.floor, 0);
    for (let i = 0; i < n; i++) { const p0 = z.w * i / n, p1 = z.w * (i + 1) / n; let d = 0; while (d < z.d && [p0 + 0.02, p1 - 0.02].every(p => pip(...P(p, d + 0.3), plan.inner))) d += 0.3; d = Math.min(d, z.d); if (d > 0.3) lay([[p0, 0], [p1, 0], [p1, d], [p0, d]].map(q => P(...q)), 0.008, k); if (i % 6 === 5) yield; }
    yield;
  }
  if (plan.mall) return;
  const over = { [KIND.fridge]: ['milk', 'meat', 'milk'], [KIND.counter]: ['meat'], [KIND.bakery]: ['bread'], [KIND.wine]: ['wine'], [KIND.shelf]: ['bread'] };
  for (const p of plan.props) { const o = over[p.kind]; if (!o || p.ha < 1.2 || plan.ceil < 3.2 || p.kind === KIND.shelf && p.c !== 5) continue; new Pen(B, p, fy, plan.id).sign('s:' + o[(p.c || 0) % o.length], 0, 2.7, Math.min(2.9, 2 * p.ha), -p.hb + 0.012, 1, 0.45); }
  if (plan.ceil > 4 && reg('s:' + plan.brand)) { const d = plan.doors[0], q = new Pen(B, { cx: d.x, cz: d.z, ux: d.nz, uz: -d.nx }, fy, 1); q.sign('s:' + plan.brand, 0, Math.min(plan.ceil - 0.65, d.ht + 1.35), 3.6, -(d.t ?? WALL_T) - 0.02, -1, 0.5); }
}

// cast: the walls and the ceiling keep the sun out of the hall; what stands in it is lit by the lamps and throws no shadow into the map of the sun
const inShop = (B, cast = false) => { const m = B.take(MAT ||= shopMaterial()); if (m) { m.name = 'shop-in'; m.castShadow = cast; m.receiveShadow = true; m.userData.noProbe = m.userData.rooms = true; } return m; };
const NAMES = Object.entries(KIND).reduce((o, [n, k]) => { o[k] = n; return o; }, []);
function* build(t) {
  const B = new GB(true, true), { plan, fy, gb, fa } = t, L = lightOf(plan, fa), look = LOOK[plan.mall ? 'mall' : plan.brand] || LOOK.mall, gbc = lift(gb), panes = new GB(true, true), LK = { ceil: plan.ceil, accent: K(look.accent, SHOP.paint, 0.4) }; MAT ||= shopMaterial();
  // runs a generator with the heights counted from the level of the house, whatever else is drawn between two of its steps
  const run = function* (it, cast) { let done = false; while (!done) { const was = STATE.GBC; STATE.GBC = gbc; setLight(B, L); try { done = it.next().done; } finally { STATE.GBC = was; } yield B.v > PIECE ? inShop(B, cast) : undefined; } };
  if (!t.only) {
    yield* run(shell(B, plan, fy, L, look), true); { const m = inShop(B, true); if (m) yield m; }
    yield* run(lamps(B, plan, fy, L)); yield* run(zones(B, plan, fy, L)); yield* run(dressWalls(B, plan, fy, edgesOf(plan.inner), e => holesOn(e, plan, fy)));
    yield* run((function* () { for (const d of plan.doors) { door(B, panes, plan, d, fy, look); yield; } for (const r of t.ramps) { ramp(B, r, fy, gb); yield; } for (const w of plan.wins) mullions(B, w, gb); })());
    yield* run((function* () { for (const w of plan.wins) windowPane(panes, plan, w, null); yield; })()); { const m = glazing(panes); if (m) yield m; }
  }
  yield* run((function* () { for (const p of t.props) { const f = DRAW[NAMES[p.kind]]; if (f) f(new Pen(B, p, fy, plan.id * 31 + p.no), p, LK); yield; } })());
  yield inShop(B);
}
// the bars of a wide pane, behind its glass
function mullions(B, w) { const n = Math.max(1, w.panes || 1), W = w.s1 - w.s0, P = (s, d, y) => [w.x1 + w.tx * s - w.nx * d, y, w.z1 + w.tz * s - w.nz * d], bar = (a, b, y0, y1) => { for (const [d, q] of [[0.05, 1], [0.14, -1]]) quad(B, [P(a, d, y0), P(b, d, y0), P(b, d, y1), P(a, d, y1)], [w.nx * q, 0, w.nz * q], [[a, y0], [b, y0], [b, y1], [a, y1]], FRAME); for (const [s, q] of [[a, -1], [b, 1]]) quad(B, [P(s, 0.05, y0), P(s, 0.14, y0), P(s, 0.14, y1), P(s, 0.05, y1)], [w.tx * q, 0, w.tz * q], [[0, y0], [0.09, y0], [0.09, y1], [0, y1]], FRAME); };
  for (let i = 0; i <= n; i++) { const s = w.s0 + W * i / n; bar(Math.max(w.s0, s - 0.03), Math.min(w.s1, s + 0.03), w.y0, w.y1); } bar(w.s0, w.s1, w.y0, w.y0 + 0.06); bar(w.s0, w.s1, w.y1 - 0.06, w.y1); }

function shopLod(x, z, y) { if (TILES.length) lazyLod(TILES, x, z, y, NEAR, build, { soon: OPEN_R, margin: EARLY, keep: KEEP, reach: 0 }); }
// the walk stops at what stands there; a band over the way does not
function stop(props, fa) {
  props.forEach((p, i) => { p.no = i; if (p.y0 > 2) return; const c = rect(p.cx, p.cz, p.ux, p.uz, p.ha, p.hb), thin = p.hb < 0.1 && p.ha > 0.5; for (let q = 0; q < 4; q++) { if (thin && q % 2) continue; const j = (q + 1) % 4; wallSegment(c[2 * q], c[2 * q + 1], c[2 * j], c[2 * j + 1], 0, fa + p.ht, p.y0 ? fa + p.y0 : -Infinity); } });
}
const cell = p => Math.floor(p.cx / 24) * 4096 + Math.floor(p.cz / 24);
function tile(o, r) { const bb = bbox(r); TILES.push({ x0: bb[0], z0: bb[1], s: Math.max(bb[2] - bb[0], bb[3] - bb[1]), m: null, ...o }); }

/* A store: b its BLD entry, gb the level its walls and its glass are counted from, fa its floor (absolute), plans: all of them */
function openShop(plan, b, gb, fa, plans) {
  plan.fa = fa; plan.gb = gb;
  const fy = fa - gb, ground = TERR.on ? terrainH : () => 0, ramps = shopRamps(plan, fa, ground, plans), tint = hb('#30353a'); plan.bb = bbox(plan.inner); plan.ceil = Math.min(plan.ceil, gb + plan.h - 0.45 - fa);
  for (const w of plan.wins) { w.tint = tint; w.deep = 0.1; }
  b.wh = Object.assign(whOpen(plan, fa, plan.h, gb), { wins: plan.wins, gb, ser: true, deep: 0.1, shop: true }); b.top = plan.h; b.shut = false;
  floorAdd(plan.inner, fa, plan.doors, fy, gb, ramps, []); stop(plan.props, fa); if (LITE) addHouse(plan, gb, fy, fy + plan.ceil + 0.3, true);
  tile({ plan, fy, gb, fa, ramps, props: plan.props.slice().sort((p, q) => cell(p) - cell(q)) }, plan.outer);
  const was = STATE.GBC; STATE.GBC = lift(gb);   // shut from afar: a sheet within the wall of every door
  for (const d of plan.doors) { const P = (s, y) => [d.x + d.tx * s - d.nx * 0.12, y, d.z + d.tz * s - d.nz * 0.12], c = d.gate && !d.front ? [96, 102, 106] : [30, 35, 40]; const v = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([s, y]) => { const p = P(s * (d.w / 2 + 0.03), fy + y * d.ht); return FAR.vert(p[0], p[1], p[2], d.nx, 0, d.nz, c); }); FAR.tri(v[0], v[1], v[2]); FAR.tri(v[0], v[2], v[3]); }
  STATE.GBC = was;
}
// with the load: a speck of the material, so that its programs are there before the first shop, and what shuts the openings from afar
function finishShops() {
  mapShops([...SHOPS.values()].filter(p => p.fa != null || p.osm).map(plan => ({ plan, L: lightOf(plan, 0), look: { wall: hb(LOOK.mall.wall) } })));
  const was = STATE.GBC; STATE.GBC = null; MAT ||= shopMaterial(); const B = new GB(true, true); setLight(B, { o: [0, 0, 0], la: [1, 0], pitch: 3, H: 3, mode: 0, day: [0, 0, 0] }); quad(B, SPECK, [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], HOUSING); speck(inShop(B)); STATE.GBC = was;
  const m = FAR.take(farMaterial({ roughness: 0.3, metalness: 0, side: 2 }, 'shop-far')); if (m) { m.name = 'shop-far'; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
}
// a material that shows only from farther than the insides are open
const farPatch = s => { s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `if (length(vViewPosition) < ${OPEN_R}.0) discard;\n#include <clipping_planes_fragment>`); };
const farMaterial = (opts, key) => std({ vertexColors: true, ...opts }, key, farPatch);

/* A shop within a hollow house (Maxima on Arodu and Kandavas, Beta on Ventspils): its things in the room behind its door */
function drawTenantShop(plan, gb, fa) {
  if (plan.shop) return; const d = plan.doors.find(q => q.shop); if (!d || !plan.inner) return;
  const ceil = (plan.fh || 2.8) - 0.12, ht = Math.min(1.85, ceil - 0.85), props = [], at = (s, v) => [d.x - d.nx * v + d.tx * s, d.z - d.nz * v + d.tz * s];
  const put = (s, v, along, ha, hw, h, kind, c) => { const [cx, cz] = at(s, v), ux = along ? d.nz : d.nx, uz = along ? -d.nx : d.nz, p = { cx, cz, ux, uz, ha, hb: hw, y0: 0, ht: h, kind, c }, r = rect(cx, cz, ux, uz, ha + 0.1, hw + 0.1); for (let i = 0; i < 8; i += 2) if (!pip(r[i], r[i + 1], plan.inner)) return; if (plan.walls?.some?.(w => w.length === 4 && nearSeg(r, w))) return; props.push(p); };
  for (let k = 0; k < 3; k++) for (const s of [-2.5, 2.5]) put(s, 3.4 + k * 3.1, true, 1.35, 0.4, ht, KIND.gondola, (k * 2 + (s > 0 ? 1 : 0) + 7) % 10);
  put(4.6, 4.4, false, 1.4, 0.5, 1.3, KIND.till, 0); put(-4.6, 2.2, true, 0.9, 0.42, 1.05, KIND.trolleys, 0); put(-4.9, 5.2, false, 0.75, 0.7, 0.98, KIND.produce, 1);
  if (!props.length) return; stop(props, fa);
  tile({ only: true, plan: { id: plan.id || 7, a: 'tenant', brand: 'maxima', doors: [d], ceil, inner: plan.inner, lanes: null, wins: [] }, fy: fa - gb, gb, fa, ramps: [], props }, rect(d.x - d.nx * 6, d.z - d.nz * 6, d.tx, d.tz, 7, 7));
}
const nearSeg = (r, [ax, az, bx, bz]) => { for (let i = 0; i < 8; i += 2) { const j = (i + 2) % 8, d = (x, z) => (bx - ax) * (z - az) - (bz - az) * (x - ax), e = (x, z) => (r[j] - r[i]) * (z - r[i + 1]) - (r[j + 1] - r[i + 1]) * (x - r[i]); if (d(r[i], r[i + 1]) * d(r[j], r[j + 1]) < 0 && e(ax, az) * e(bx, bz) < 0) return true; } return false; };

export { SHOPS, drawTenantShop, farMaterial, farPatch, finishShops, openShop, shopLod };
