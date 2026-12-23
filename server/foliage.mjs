/* The leaves the bots look through: what of the city's greenery stands on a sight line, for the server and for the
   training game in the page (the same code, the same data files). Leaves stop no bullet — they only hide: a line of
   sight through them is given an optical depth τ, and what lies behind is seen by exp(−τ) of itself (bots.mjs: a body
   deep in a bush or behind a crown is noticed late or not at all; one stepping out of it at once).

   What hides, from the data the page draws the greenery by:
   - the trees of the lidar (lidar-trees.js, tools/lidar.js --trees): each crown an upright ellipsoid over the ground,
     as high and as wide as it was measured, from where its kind's crown starts (a spruce from the ground, a pine from
     the middle of its height) to the top; a low tree is a bush down to the ground;
   - the woods (land class 1 of citydata.js): trunks and undergrowth at eye level, the crowns above;
   - the scrub (land class 2): thickets up to 3 m;
   - the hedges of the whole city (yards.js YARDS.hedges [kind, height, points, width], tools/city-fences.js: as high
     and as thick as the street photos show them, a clipped one or a row of junipers denser than shrubs grown free),
     and the reed beds of the parks (parks.js wet: a reed bed up to 2.5 m, the sedge of other wetlands up to 1 m).
   The trees the page moves a few metres to make room (src/world/tree-room.js) are taken where the lidar found them: the
   difference is the width of a crown at most. */

// a crown by the tree's kind (0 pine, 1 broadleaf, 2 birch, 3 spruce): where it starts (a share of the height) and how
// dense it is (τ a metre through it)
const KIND = [[0.45, 0.4], [0.3, 0.6], [0.38, 0.45], [0.05, 0.9]];
const CELL = 16, ACELL = 4, HEDGE = { h: 1.05, half: 0.4, k: 1.8 }, REED_K = 0.7;
// τ a metre through a hedge of each kind (src/landmarks/hedges.js)
const HEDGE_K = { clip: 1.8, conifer: 2.0, bush: 1.5, free: 1.3 };
// the land classes: τ a metre at eye level (to 3 m over the ground) and above it up to the crowns' top
const LAND = { 1: [0.03, 0.07, 16], 2: [0.09, 0, 3] };
const pip = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const bbox = r => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return [x0, z0, x1, z1]; };
// a ring of citydata.js: deltas in decimetres → absolute metres (src/core/util.js dec)
const dec = a => { const o = new Float32Array(a.length); let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o[i] = x / 10; o[i + 1] = z / 10; } return o; };
// the bytes of base64 (atob is global in the page and in node)
const b64 = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };

/* The greenery from the data files as the page and the server read them: C — citydata.js (window.CITY), LT —
   lidar-trees.js (window.LIDAR_TREES), PK — parks.js (window.PARKS), Y — yards.js (window.YARDS, its hedges); ground(x,
   z) the height of the ground. Without the hedges of yards.js, those of the parks as they were drawn (1.05 m). */
export function foliageFromData(C, LT, PK, ground, Y) {
  const trees = LT && LT.n && LT.d ? b64(LT.d) : null;
  const areas = [];
  for (const a of (C && C.a) || []) if (LAND[a[0]]) { const rings = a.slice(1).filter(r => r && r.length >= 6).map(dec); if (rings.length) areas.push({ cls: a[0], rings, bb: bbox(rings[0]), h: 0 }); }
  for (const [, kind, pts] of (PK && PK.wet) || []) if (pts && pts.length >= 6) { const r = Float32Array.from(pts); areas.push({ cls: 3, rings: [r], bb: bbox(r), h: kind === 'reedbed' ? 2.2 : 0.7 }); }   // a reed bed hides a man, the sedge of other wetlands a crouch at most
  const hedges = Y && Y.hedges ? Y.hedges.filter(e => e[2] && e[2].length >= 4).map(([kind, h, p, w]) => ({ p, h, half: w / 2, k: HEDGE_K[kind] || HEDGE.k }))
    : ((PK && PK.fences) || []).filter(f => f[0] === 'hedge' && f[2] && f[2].length >= 4).map(f => f[2]);
  return makeFoliage({ trees, areas, hedges, ground });
}

const AROUND = [[0, 0], [CELL / 2, 0], [-CELL / 2, 0], [0, CELL / 2], [0, -CELL / 2]];   // a sample of a look and the neighbours across
export function makeFoliage({ trees, areas = [], hedges = [], ground }) {
  // the crowns: x, z, the centre's height, the half-height, the radius, τ a metre; in the cells of CELL their box touches
  const T = [], grid = new Map(), key = (i, j) => (i + 4096) * 8192 + (j + 4096);
  const put = (g, x0, z0, x1, z1, id) => { for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = key(i, j); let l = g.get(k); if (!l) g.set(k, l = []); l.push(id); } };
  if (trees) for (let k = 0; k + 5 < trees.length; k += 6) {
    const x = (trees[k] | trees[k + 1] << 8) / 5 - 6600, z = (trees[k + 2] | trees[k + 3] << 8) / 5 - 6600, h = trees[k + 4] / 5, kind = trees[k + 5] & 15;
    if (h < 1.2 || kind > 3) continue;
    const r = Math.max((trees[k + 5] >> 4) * 0.8, h * 0.18, 0.8), [base, dk] = KIND[kind], b = h < 4 ? 0.05 : base, dens = h < 4 ? Math.max(dk, 1.1) : dk, gy = ground(x, z);   // a low one is a bush: leafy to the ground, dense
    const y0 = gy + b * h, y1 = gy + h, id = T.length / 6;
    T.push(x, z, (y0 + y1) / 2, Math.max(0.4, (y1 - y0) / 2), r, dens);
    put(grid, x - r, z - r, x + r, z + r, id);
  }
  const TR = Float32Array.from(T), stamp = new Uint32Array(TR.length / 6); let tick = 0;
  // the hedges: segments [ax, az, bx, bz, height, half width, τ a metre] in the cells their stripe touches (a hedge:
  // its points, or { p, h, half, k })
  const H = [], hgrid = new Map(), HN = 7;
  for (const hd of hedges) {
    const pts = hd.p || hd, hh = hd.h || HEDGE.h, half = hd.half || HEDGE.half, k = hd.k || HEDGE.k, pad = half + 0.6;
    for (let i = 0; i + 3 < pts.length; i += 2) { const id = H.length / HN; H.push(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], hh, half, k); put(hgrid, Math.min(pts[i], pts[i + 2]) - pad, Math.min(pts[i + 1], pts[i + 3]) - pad, Math.max(pts[i], pts[i + 2]) + pad, Math.max(pts[i + 1], pts[i + 3]) + pad, id); }
  }
  const HS = Float32Array.from(H), hstamp = new Uint32Array(HS.length / HN);
  // the land under a point: the areas in cells of 64 m, the answer kept per cell of ACELL (0 none, else the area)
  const agrid = new Map(); areas.forEach((a, id) => { const bb = a.bb; for (let i = Math.floor(bb[0] / 64); i <= Math.floor(bb[2] / 64); i++) for (let j = Math.floor(bb[1] / 64); j <= Math.floor(bb[3] / 64); j++) { const k = key(i, j); let l = agrid.get(k); if (!l) agrid.set(k, l = []); l.push(id); } });
  const memo = new Map();
  function landAt(x, z) {
    const i = Math.floor(x / ACELL), j = Math.floor(z / ACELL), k = key(i, j); let v = memo.get(k); if (v !== undefined) return v;
    v = null; const cx = (i + 0.5) * ACELL, cz = (j + 0.5) * ACELL, l = agrid.get(key(Math.floor(cx / 64), Math.floor(cz / 64)));
    if (l) for (const id of l) { const a = areas[id], bb = a.bb; if (cx < bb[0] || cx > bb[2] || cz < bb[1] || cz > bb[3] || !pip(cx, cz, a.rings[0])) continue; let hole = false; for (let r = 1; r < a.rings.length; r++) if (pip(cx, cz, a.rings[r])) { hole = true; break; } if (!hole) { v = a; if (a.cls === 3) break; } }
    if (memo.size > 400000) memo.clear(); memo.set(k, v); return v;
  }
  // τ of the leaves on the segment a → b (points [x, y, z])
  function depth(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz); if (len < 1e-3) return 0;
    let tau = 0; if (++tick > 4e9) { tick = 1; stamp.fill(0); hstamp.fill(0); }
    // the cells along the segment (a step of half a cell, the neighbours across) — crowns and hedges are listed in every
    // cell their box touches, so the cell of a sample is enough
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CELL / 2)));
    let lastK = null;
    for (let s = 0; s <= n; s++) {
      const x = a[0] + dx * s / n, z = a[2] + dz * s / n;
      for (let c = 0; c < 5; c++) {
        const k = key(Math.floor((x + AROUND[c][0]) / CELL), Math.floor((z + AROUND[c][1]) / CELL)); if (k === lastK) continue;
        const l = grid.get(k);
        if (l) for (const id of l) {
          if (stamp[id] === tick) continue; stamp[id] = tick;
          // the segment through the ellipsoid: scaled upright to a sphere of the crown's radius
          const o = id * 6, cx = TR[o], cz = TR[o + 1], cy = TR[o + 2], hy = TR[o + 3], r = TR[o + 4], sy = r / hy;
          const px = a[0] - cx, py = (a[1] - cy) * sy, pz = a[2] - cz, vx = dx, vy = dy * sy, vz = dz;
          const A = vx * vx + vy * vy + vz * vz, B = 2 * (px * vx + py * vy + pz * vz), Cc = px * px + py * py + pz * pz - r * r, D = B * B - 4 * A * Cc;
          if (D <= 0) continue;
          const sq = Math.sqrt(D), t0 = Math.max(0, (-B - sq) / (2 * A)), t1 = Math.min(1, (-B + sq) / (2 * A));
          if (t1 > t0) tau += (t1 - t0) * len * TR[o + 5];
        }
        const hl = hgrid.get(k);
        if (hl) for (const id of hl) {
          if (hstamp[id] === tick) continue; hstamp[id] = tick;
          const o = id * HN, ex = HS[o + 2] - HS[o], ez = HS[o + 3] - HS[o + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
          const half = HS[o + 5], wx = HS[o] - a[0], wz = HS[o + 1] - a[2], t = (wx * ez - wz * ex) / den, u = (wx * dz - wz * dx) / den;
          const el = Math.hypot(ex, ez), pad = half / Math.max(1e-6, el);
          if (t < 0 || t > 1 + half / Math.max(1e-6, Math.hypot(dx, dz)) || u < -pad || u > 1 + pad) continue;
          const y = a[1] + dy * Math.min(1, t), gx = a[0] + dx * Math.min(1, t), gz = a[2] + dz * Math.min(1, t);
          if (y - ground(gx, gz) > HS[o + 4]) continue;
          const sin = Math.abs(den) / (Math.hypot(dx, dz) * el), thick = Math.min(3, (2 * half) / Math.max(0.27, sin));
          tau += HS[o + 6] * thick * (t > 1 ? 0.5 : 1);   // a body standing in the hedge itself is half in it
        }
        lastK = k;
      }
    }
    // the land: samples every 2 m, each its share of the length
    if (areas.length) {
      const m = Math.max(1, Math.ceil(len / 2)), part = len / m;
      for (let s = 0; s < m; s++) {
        const t = (s + 0.5) / m, x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + dz * t, A = landAt(x, z); if (!A) continue;
        const up = y - ground(x, z);
        if (A.cls === 3) { if (up < A.h) tau += REED_K * part; continue; }
        const L = LAND[A.cls]; if (up < 3) tau += L[0] * part; else if (up < L[2]) tau += L[1] * part;
      }
    }
    return tau;
  }
  return { depth, count: TR.length / 6, hedges: HS.length / HN, areas: areas.length };
}
