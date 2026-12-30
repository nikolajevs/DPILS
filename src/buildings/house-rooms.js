import { box, lathe } from '../core/geometry.js';
import { hb, rnd } from '../core/util.js';
import { flatPlain } from './walls.js';
import { WALL_T, pip } from './warehouses.mjs';
import { CAGE_W, LANDING, h12 } from './houses.mjs';
import { shopLit } from '../fortress/town-houses.mjs';

/* ---------- the rooms of a hollow house as the inside is drawn (src/buildings/house-draw.js) ----------
   The plan (src/buildings/houses.mjs) gives the rooms of each storey ({q: a rect of its frame o, f0, use, kd: what it is
   on each storey}), the stair cages and the bathrooms; here each becomes a region of its storey with what it is made of
   (the wallpaper and the parquet of a living room or a bedroom, the tiled splashback and mosaic of a kitchen, the tiles of
   a bathroom, the paint and the quarry tiles of a cage, the paint of an office), its ceiling lamp and its light:
   the window it is seen by from the street — the share of the sky it lets in,
   and at night whether the lamp is on, by the same hash the facade lights that pane with (materials.js facades,
   series.js), so a room is lit or dark as its window farther off. Every vertex drawn takes its region's values
   (src/core/geometry.js GB ext: aLamp, aRm, aRm2), the shader 'inside' of src/render/materials.js does the rest. */
const S = { plain: 0, paper: 1, wash: 2, paint: 3, tile: 4, parq: 5, lino: 6, ftile: 7, quarry: 8, terr: 9, shade: 10, door: 11, splash: 12, mosaic: 13, rosette: 14, grid: 15 };
// Matched wall, wood floor and joinery. The profile also selects the panelling and pendant.
const FINISHES = [
  ['#8aa9ac', '#c49060', '#f2e7d2', 0],   // duck egg, honey oak, ivory mouldings
  ['#e4d4b8', '#b58560', '#976644', 1],   // linen, walnut
  ['#7a9883', '#c7a579', '#64816e', 2],   // sage, pale boards
  ['#678998', '#c58955', '#eee2cc', 0],   // blue, amber parquet
  ['#e0c3ac', '#ad7351', '#916045', 1],   // pale rose, chestnut
  ['#698890', '#d1a878', '#57747b', 2]    // blue-grey, natural oak
].map(([wall, floor, trim, profile]) => ({ wall: hb(wall), floor: hb(floor), trim: hb(trim), profile }));
const KPAINT = ['#83aba0', '#85a5b7', '#ceb98d', '#a8b59b'].map(hb), OPAINT = ['#97a79c', '#9cabb2', '#c3aa90'].map(hb);
const BTILE = ['#eef0ee', '#b9d2df', '#bfd9c6', '#e6d2c4'].map(hb), BFLOOR = ['#c8c2b8', '#a8b4b8', '#d2bfae'].map(hb);
const LINO = ['#ada48e', '#a6a893', '#aa957c', '#9b9e9a'].map(hb);
const QUARRY = ['#a47757', '#a38871'].map(hb), CAGE_PAINT = ['#598778', '#66869a', '#a58c6f', '#829777', '#ab7564'].map(hb);
const IVORY = hb('#eee5d3'), BRASS = hb('#b08347'), CORD = hb('#433b32');
const CEIL = hb('#ecebe6'), SHADE = hb('#f4ecd8'), SHOP_W = hb('#e4e1d8'), SHOP_F = hb('#b9b5ab'), INDUS_W = hb('#b4b0a8'), INDUS_F = hb('#8e8b85');
const OUT = { lx: 0, ly: 0, lz: 0, seed: 0, occ: 0, tone: 0, ah: 0, al: 0, wd: 0, fl: 4, lh: 0 };

// set the values every vertex drawn next takes: the region r (null: outside, as the plain material) and the surface
function setRoom(B, r, surf = 0) {
  if (!B.A) return; const L = B.L, A = B.A; if (!r) r = OUT;
  L[0] = r.lx; L[1] = r.ly; L[2] = r.lz;
  // Four bits each for surface and finish. Walls reuse the pattern byte for the height
  // of the cornice above 2 m (2 cm units), including on lintels over openings.
  const wall = surf === S.paper || surf === S.paint || surf === S.tile || surf === S.splash;
  A[0] = surf | (r.profile << 4); A[1] = wall ? Math.max(0, Math.min(255, Math.round((r.ch - 2) * 50))) : r.seed;
  A[2] = r.occ; A[3] = r.tone; A[4] = r.ah; A[5] = r.al; A[6] = r.wd; A[7] = r.fl | (r.lh << 4);
}
// the rect r less the rects of cut: the rects left
function rectMinus(r, cut) {
  let out = [r];
  for (const c of cut) {
    const nx = [];
    for (const p of out) {
      if (c[0] >= p[2] || c[2] <= p[0] || c[1] >= p[3] || c[3] <= p[1]) { nx.push(p); continue; }
      const u0 = Math.max(p[0], c[0]), u1 = Math.min(p[2], c[2]);
      if (c[0] > p[0]) nx.push([p[0], p[1], c[0], p[3]]);
      if (c[2] < p[2]) nx.push([c[2], p[1], p[2], p[3]]);
      if (c[1] > p[1]) nx.push([u0, p[1], u1, c[1]]);
      if (c[3] < p[3]) nx.push([u0, c[3], u1, p[3]]);
    }
    out = nx.filter(p => p[2] - p[0] > 0.01 && p[3] - p[1] > 0.01);
  }
  return out;
}
// the polygon P ([[u, v]]) clipped by the rect q
function clipRect(P, q) {
  const side = (Q, inside, cross) => { const o = []; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], ia = inside(a), ib = inside(b); if (ia) o.push(a); if (ia !== ib) o.push(cross(a, b)); } return o; };
  const atU = u => (a, b) => [u, a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])], atV = v => (a, b) => [a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]), v];
  let Q = side(P, p => p[0] >= q[0], atU(q[0]));
  if (Q.length) Q = side(Q, p => p[0] <= q[2], atU(q[2]));
  if (Q.length) Q = side(Q, p => p[1] >= q[1], atV(q[1]));
  if (Q.length) Q = side(Q, p => p[1] <= q[3], atV(q[3]));
  return Q;
}

/* The regions of the house drawn: rg.at(f, x, z) the region of a point of storey f, rg.breaks(...) where a wall crosses
   from one to the next, rg.slabs(B) the floors and the ceilings room by room, rg.fixtures(B) the lamps. */
function roomsOf(plan, fy, fa, seed) {
  const o = plan.o, fh = plan.fh, F = plan.floors, id = plan.id, byF = [];
  const toUV = (x, z) => [(x - o.cx) * o.ux + (z - o.cz) * o.uz, -(x - o.cx) * o.uz + (z - o.cz) * o.ux];
  const toXZ = (u, v) => [o.cx + o.ux * u - o.uz * v, o.cz + o.uz * u + o.ux * v];
  for (let f = 0; f < F; f++) byF.push([]);
  const ceilOf = f => (f === F - 1 ? plan.ceil : (f + 1) * fh - plan.slab) - f * fh;   // the height of storey f's ceiling over its floor
  const add = (f, q, pri, kind, src) => { const r = { q, pri, kind, f, src, wins: [] }; byF[f].push(r); return r; };
  let lowest = F;
  for (const r of plan.rooms || []) for (let f = r.f0; f < (r.f1 || F); f++) {
    const kind = r.use === 'hall' ? (plan.indus ? 'indus' : 'shop') : r.use === 'kitchen' ? 'kitchen' : (r.kd && r.kd[f]) || (r.use === 'flat' || r.use === 'home' ? 'living' : r.use);
    add(f, r.q, 1, kind, r); if (r.use !== 'hall') lowest = Math.min(lowest, f);
    if (r.bath) add(f, r.bath, 4, 'bath', r);
  }
  if (plan.cor && plan.cor[0] !== plan.cor[1]) for (let f = lowest; f < F; f++) add(f, [-o.a - 1, plan.cor[0], o.a + 1, plan.cor[1]], 2, 'cor', null);
  const W = CAGE_W + 0.06;
  for (const c of plan.cages || []) for (let f = c.f0; f < F; f++) add(f, c.q || [c.du - W, c.v0, c.du + W, c.v1], 3, 'cage', c);   // q, lp: a cage of a wing (houses.mjs kimWings), in the frame of the block
  for (const L of byF) L.sort((p, q) => q.pri - p.pri);
  // the region of (u, v) on storey f: the first of the highest rank holding it, else the nearest
  const look = (f, u, v) => {
    const L = byF[Math.max(0, Math.min(F - 1, f))]; let best = null, bd = 1e9;
    for (const r of L) { const q = r.q, d = Math.max(q[0] - u, 0, u - q[2]) + Math.max(q[1] - v, 0, v - q[3]); if (d < 0.005) return r; if (d < bd) { bd = d; best = r; } }
    return best;
  };
  const at = (f, x, z) => { const [u, v] = toUV(x, z); return look(f, u, v); };
  // the windows: each to the room behind it, on the storey of its sill
  for (const w of plan.wins) {
    const f = Math.max(0, Math.min(F - 1, Math.floor((w.y0 - fy) / fh + 0.01))), s = (w.s0 + w.s1) / 2;
    const r = at(f, w.x1 + w.tx * s - w.nx * (WALL_T + 0.35), w.z1 + w.tz * s - w.nz * (WALL_T + 0.35)); if (r) r.wins.push(w);
  }
  // how a window of the facade is lit: the hash of its cell as the shader of the facade (series.js; materials.js houses)
  const sd5 = seed % 32, sdS = sd5 / 31, sdH = seed / 255;
  const lightOf = w => {
    if (w.bar === 2) return [shopLit(id) ? 0.99 : 0, 0.3 + 0.5 * rnd(id, 742)];   // the front of a shop
    if (w.ck == null) return [rnd(id, 700 + w.s0 * 3.1 + w.y0 * 7.3), rnd(id, 720 + w.s0)];
    if (plan.ser) {
      if (w.cw === 15) return [1, 0.5];
      return [h12(w.ck + w.cw * 1.37 + 5, w.cf + Math.floor(sdS * 13.1)), h12(w.ck + w.cw * 2.7 + 11, w.cf + sd5 + 128 + 3)];
    }
    const hcol = h12(w.ck + sdH * 57 + 11, sdH * 57 + 11), hfl = h12(sdH * 71 + 23, w.cf + sdH * 71 + 23), hw = h12(w.ck + sdH * 13.1 + 5, w.cf + sdH * 13.1 + 5);
    if (hcol >= 0.86) return [1, 0.5];
    const m = (hcol < 0.18 ? 0.12 : 1) * (hfl < 0.14 ? 0.25 : 1);
    return [Math.max(0, 1 - (1 - hw) / m), h12(w.ck + sdH * 41 + 17, w.cf + sdH * 41 + 17)];
  };
  const pick = (A, k) => A[Math.floor(rnd(id, k) * A.length) % A.length];
  const cagePaint = pick(CAGE_PAINT, 6), innUV = []; for (let i = 0; i < plan.inner.length; i += 2) innUV.push(toUV(plan.inner[i], plan.inner[i + 1]));
  for (let f = 0; f < F; f++) for (const r of byF[f]) {
    const [u0, v0] = r.q, key = 900 + f * 131 + Math.round(u0 * 7) * 3 + Math.round(v0 * 13) * 5, ch = ceilOf(f);
    // what shows of it: less the cages, the bathroom, the corridor over it (a room's lamp hangs in the room, not in the cage)
    const vis = rectMinus(r.q, byF[f].filter(o => o.pri > r.pri).map(o => o.q)).sort((p, q) => (q[2] - q[0]) * (q[3] - q[1]) - (p[2] - p[0]) * (p[3] - p[1]))[0] || r.q;
    const cq = clipRect(innUV, vis), cm = cq.length >= 3 ? cq.reduce((m, p) => [m[0] + p[0] / cq.length, m[1] + p[1] / cq.length], [0, 0]) : null;   // the part of it inside the outline
    let [lx, lz] = cm ? toXZ(cm[0], cm[1]) : toXZ((vis[0] + vis[2]) / 2, (vis[1] + vis[3]) / 2), fix = 'plaf';
    const k = r.kind;
    if (k === 'cage') { const c = r.src, sg = Math.sign(c.vf - c.vn) || 1; [lx, lz] = c.lp || toXZ(c.du, c.vf - sg * LANDING * 0.5); }
    r.seed = Math.floor(rnd(id, key + 2) * 255);
    if (plan.indus && k !== 'cage' && k !== 'cor') {
      r.wall = [S.paint, INDUS_W]; r.floor = [S.terr, INDUS_F]; fix = k === 'indus' ? null : 'strip';
    } else if (k === 'living' || k === 'bed' || k === 'study' || k === 'one' || k === 'hall') {
      const design = FINISHES[Math.floor(r.seed * FINISHES.length / 255)];
      r.profile = design.profile; r.trim = design.trim;
      r.wall = [S.paper, design.wall]; r.floor = [S.parq, design.floor]; fix = 'pend';
    }
    else if (k === 'kitchen') { r.wall = [S.splash, pick(KPAINT, key)]; r.floor = [S.mosaic, IVORY]; r.trim = IVORY; fix = 'pend'; }
    else if (k === 'bath') { r.wall = [S.tile, pick(BTILE, key)]; r.floor = [S.ftile, pick(BFLOOR, key + 1)]; }
    else if (k === 'cage') { r.wall = [S.paint, cagePaint]; r.floor = [S.quarry, pick(QUARRY, 7)]; }
    else if (k === 'shop') { r.wall = [S.paint, SHOP_W]; r.floor = [S.ftile, SHOP_F]; fix = null; }
    else { r.wall = [S.paint, pick(OPAINT, key)]; r.floor = [S.lino, pick(LINO, key + 1)]; fix = 'strip'; }
    r.ceil = [fix === 'pend' ? S.rosette : (fix === 'strip' || k === 'shop') && !plan.indus ? S.grid : S.wash, CEIL]; r.fix = fix;
    // its lamp: under the ceiling (a pendant lower), a hall lit evenly; its light: the biggest of its windows
    const lamp = fix === 'pend' ? ch - 0.5 : ch - 0.12;
    r.lx = lx; r.lz = lz; r.ly = fa + f * fh; r.lh = fix ? Math.max(1, Math.min(15, Math.round((lamp - 1.5) / 0.2))) : 0; r.ch = ch;
    let fl = 0, ang, occ, tone, wd = 0;
    const w = r.wins.slice().sort((p, q) => (q.s1 - q.s0) * (q.y1 - q.y0) - (p.s1 - p.s0) * (p.y1 - p.y0))[0];
    if (w) {
      const nx = -w.nx, nz = -w.nz, ix = w.x1 - w.nx * WALL_T, iz = w.z1 - w.nz * WALL_T;
      ang = Math.atan2(nz, nx); wd = Math.max(0, Math.min(25.5, (lx - ix) * nx + (lz - iz) * nz));
      if (r.wins.some(q => q.nx * w.nx + q.nz * w.nz < -0.5)) fl |= 1;
      [occ, tone] = lightOf(w);
    } else { fl |= 2; ang = Math.atan2(o.uz, o.ux); occ = rnd(id, key + 3); tone = rnd(id, key + 4); }
    if (k === 'cage') occ = 1;
    const a = Math.round(((ang / (2 * Math.PI)) % 1 + 1) % 1 * 65536) % 65536;
    r.ah = a >> 8; r.al = a & 255; r.wd = Math.round(wd * 10); r.occ = Math.round(Math.max(0, Math.min(1, occ)) * 255); r.tone = Math.round(tone * 255); r.fl = fl;
  }
  // where the line from (x, z) along (tx, tz) for L metres passes from one region of storey f to the next
  const breaks = (f, x, z, tx, tz, L) => {
    const [pu, pv] = toUV(x, z), du = tx * o.ux + tz * o.uz, dv = -tx * o.uz + tz * o.ux, out = [];
    for (const r of byF[Math.max(0, Math.min(F - 1, f))]) {
      const q = r.q; let t0 = 0, t1 = L;
      for (const [p, d, lo, hi] of [[pu, du, q[0], q[2]], [pv, dv, q[1], q[3]]]) {
        if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { t0 = 1; t1 = 0; } continue; }
        let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      }
      if (t1 <= t0) continue;
      if (t0 > 0.01) out.push(t0); if (t1 < L - 0.01) out.push(t1);
    }
    return out;
  };
  const rectOf = ring => { let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (let i = 0; i < ring.length; i += 2) { const [u, v] = toUV(ring[i], ring[i + 1]); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } return [u0, v0, u1, v1]; };
  const inn = [], n = plan.inner.length >> 1; for (let i = 0; i < n; i++) inn.push(toUV(plan.inner[2 * i], plan.inner[2 * i + 1]));
  // the floor and the ceiling of each storey, region by region (less those of a higher rank and the holes of the stairs);
  // under them, where the rooms leave a gap (a wing out of the frame), the whole floor, the whole ceiling a little farther
  // in the largest room's colours
  const area = Q => { let A = 0; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; A += a[0] * b[1] - b[0] * a[1]; } return Math.abs(A) / 2; };
  const innA = area(inn);
  function* slabs(B, band) {   // a room at a time
    for (let f = 0; f < F; f++) {
      const yF = fy + f * fh, yC = band(f)[1], rF = f === 0 ? plan.pits || [] : plan.holes[f], rC = f + 1 < F ? plan.holes[f + 1] : [], hF = rF.map(rectOf), hC = rC.map(rectOf), done = [];
      const pcs = [[], []], cov = [0, 0], holeA = hs => hs.reduce((A, q) => A + area(clipRect(inn, q)), 0);
      for (const r of byF[f]) {
        [hF, hC].forEach((hs, k) => { for (const p of rectMinus(r.q, [...done, ...hs])) { const Q = clipRect(inn, p); if (Q.length < 3) continue; cov[k] += area(Q); pcs[k].push([r, Q]); } });
        done.push(r.q);
      }
      const big = byF[f].reduce((m, r) => !m || (r.q[2] - r.q[0]) * (r.q[3] - r.q[1]) > (m.q[2] - m.q[0]) * (m.q[3] - m.q[1]) ? r : m, null);
      if (big && cov[0] < innA - holeA(hF) - 0.05) { setRoom(B, big, big.floor[0]); flatPlain(B, [plan.inner, ...rF], yF - 0.012, big.floor[1], false); }
      if (big && cov[1] < innA - holeA(hC) - 0.05) { setRoom(B, big, S.wash); flatPlain(B, [plan.inner, ...rC], yC + 0.012, CEIL, true); }
      for (const [k, y, down] of [[0, yF, false], [1, yC, true]]) for (const [r, Q] of pcs[k]) {
        const [s, c] = down ? r.ceil : r.floor; setRoom(B, r, s);
        const ring = []; for (const [u, v] of Q) ring.push(...toXZ(u, v));
        flatPlain(B, [ring], y, c, down); yield;
      }
    }
  }
  // the lamps: a shade on a cord over a living room, a bedroom, a kitchen; a dome on the ceiling of a hall, a bathroom, a
  // cage; a strip light in an office. Their shades glow when the room is lit
  function* fixtures(B) {
    for (let f = 0; f < F; f++) for (const r of byF[f]) {
      // (a room of the frame out past the outline of an L, a U, a staggered block: no lamp in the air)
      if (!r.fix || !pip(r.lx, r.lz, plan.inner)) continue; setRoom(B, r, S.shade); const yc = fy + f * fh + r.ch;
      if (r.fix === 'pend') {
        const y0 = yc - Math.min(0.62, r.ch - 1.98);
        const shade = r.profile === 2 ? [[0, 0], [0.16, 0], [0.24, 0.09], [0.06, 0.20]]
          : r.profile === 1 ? [[0, 0], [0.24, 0.01], [0.18, 0.19], [0.06, 0.20]]
            : [[0, 0], [0.16, 0.025], [0.21, 0.11], [0.17, 0.17], [0.06, 0.20]];
        lathe(B, r.lx, r.lz, y0, shade, 10, 0.4, SHADE);
        setRoom(B, r, S.plain);
        lathe(B, r.lx, r.lz, y0, [[0.065, 0.196], [0.064, 0.227], [0.012, 0.25]], 8, 0, BRASS);
        box(B, r.lx, r.lz, 1, 0, 0.006, 0.006, y0 + 0.24, yc, CORD, false);
        lathe(B, r.lx, r.lz, yc, [[0, -0.045], [0.086, -0.025], [0.09, 0]], 8, 0, BRASS);
      } else if (r.fix === 'plaf') lathe(B, r.lx, r.lz, yc - 0.1, [[0, 0], [0.13, 0.015], [0.17, 0.1]], 6, 0.4, SHADE);
      else { const vx = -o.uz, vz = o.ux; box(B, r.lx, r.lz, o.ux, o.uz, 0.6, 0.07, yc - 0.07, yc, SHADE); if ((r.q[2] - r.q[0]) > 5) for (const e of [-1, 1]) box(B, r.lx + o.ux * e * 2.2 + vx * 0, r.lz + o.uz * e * 2.2 + vz * 0, o.ux, o.uz, 0.6, 0.07, yc - 0.07, yc, SHADE); }
      yield;
    }
  }
  return { at, breaks, slabs, fixtures, byF };
}

export { S as SURF, rectMinus, roomsOf, setRoom };
