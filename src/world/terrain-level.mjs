import { hallPlan } from '../fortress/hall-plans.mjs';
import { lmL } from '../landmarks/frame.mjs';
import { spwCap } from '../landmarks/speedway-axis.mjs';
import { southApproach } from './karklu-profile.mjs';
import { CUT, JN, WALLS, WTAPER, cutH, cutLocal, initCut, wallSide } from './latgales-profile.mjs';
import { northGrade } from './vidzemes-north.mjs';

const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

/* ---------- where the page levels the ground of the lidar ----------
   The railways, the streets on dams, the fortress, the speedway and the cutting of Latgales iela: the height grid of
   terrain.js (q: decimetres) is changed in place before anything stands on it. The page does it in terrainInit
   (terrain.js), the server in loadWorld (server/world.mjs): with the raw grid there the bots of the fortress stood up to
   10 m off the ground the players saw. C: the city (citydata.js), dec: the decoder of its lines, LAND: fortress-relief.js.
   The fine detail of the lidar would stand on the levelled grid as a second relief: keep (per node of the grid) is how
   much of it stays there (detailKeep). A generator, so that the page can pause between the steps. */
function* levelGround(T, q, keep, C, dec, LAND) {
  terrainRails(T, q, keep, C, dec); yield;
  terrainDams(T, q, keep, C, dec); yield;
  if (LAND) { fortLand(q, T.nx, keep, LAND); underHall(T, q, keep); } speedwaySite(T, q, keep); yield;
  cutCarve(T, q, keep, C, dec); yield;
}
// how much of the fine detail stays at a point, for detailTiles (terrain-code.mjs)
function detailKeep(T, keep) {
  const nx = T.nx, nz = T.nz, s = T.step;
  return (x, z) => { const gx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / s)), gz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / s)), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i;
    const v = (keep[k] * (1 - fx) + keep[k + 1] * fx) * (1 - fz) + (keep[k + nx] * (1 - fx) + keep[k + nx + 1] * fx) * fz; return v > 0.999 ? 1 : v; };
}
/* Railways run at an even grade. On the old 20 m grid the terrain model put a node now on the bed, now on the slope of
   an embankment or the top of a cutting, so along a line its heights jumped by metres; the 5 m grid of the lidar holds
   the bed itself, but a node beside the rails still takes in the shoulder, the ditch or a platform edge. Each line
   (bridges left out) gets a profile — the median of the heights over ±70 m, then their mean over ±150 m, both
   narrowing towards its ends so that ways meeting at a switch meet, and no steeper than 1.2 % — and the grid takes it
   within R0 of the track (half a step, 4 m at least: 10 m on the 20 m grid, the bed on 5 m), blending back to the
   terrain by R (1.5 steps, 12 m at least): the embankment or the cutting the track runs on. */
const RAIL_ENDS = [];   // x, z and the height (absolute) of the rails where a line ends (railEndH in terrain.js)
function terrainRails(T, q, keep, C, dec) {
  RAIL_ENDS.length = 0;
  const nx = T.nx, nz = T.nz, s = T.step, hm = (x, z) => { let gx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / s)), gz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / s)); const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i; return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + nx] * (1 - fx) + q[k + nx + 1] * fx) * fz) * 0.1; };
  const dmin = new Float32Array(nx * nz).fill(1e9), tgt = new Float32Array(nx * nz), R0 = Math.max(4, s / 2), R = Math.max(12, 1.5 * s), ST = 10;
  for (const l of C.l) {
    if (l[0] !== 8 || l[3]) continue;
    const p = dec(l[2]), n = p.length >> 1; let L = 0; const cum = [0]; for (let i = 1; i < n; i++) cum.push(L += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1])); if (L < 20) continue;
    const M = Math.ceil(L / ST) + 1, X = new Float32Array(M), Z = new Float32Array(M), raw = new Float32Array(M), med = new Float32Array(M), pr = new Float32Array(M);
    let sg = 0; for (let k = 0; k < M; k++) { const d = Math.min(L, k * L / (M - 1)); while (sg < n - 2 && cum[sg + 1] < d) sg++; const t = (d - cum[sg]) / Math.max(1e-6, cum[sg + 1] - cum[sg]);
      X[k] = p[2 * sg] + (p[2 * sg + 2] - p[2 * sg]) * t; Z[k] = p[2 * sg + 1] + (p[2 * sg + 3] - p[2 * sg + 1]) * t; raw[k] = hm(X[k], Z[k]); }
    for (let k = 0; k < M; k++) { const w = Math.min(7, k, M - 1 - k), a = Array.from(raw.subarray(k - w, k + w + 1)).sort((u, v) => u - v); med[k] = a[w]; }
    for (let k = 0; k < M; k++) { const w = Math.min(15, k, M - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += med[k + j]; pr[k] = t / (2 * w + 1); }
    // At Kārklu the first sample is on the lower walk. Starting the grade limiter
    // there pulled the entire 110 m approach down by 3–4 m. Tie it to the far joint.
    if (southApproach(p)) for (let k = 0; k < M; k++) pr[k] = raw[M - 1] - 0.25 * (1 - k / (M - 1));
    const g = 0.012 * L / (M - 1); for (let k = 1; k < M; k++) pr[k] = Math.max(pr[k - 1] - g, Math.min(pr[k - 1] + g, pr[k])); for (let k = M - 2; k >= 0; k--) pr[k] = Math.max(pr[k + 1] - g, Math.min(pr[k + 1] + g, pr[k]));
    northGrade(X, Z, pr, hm(-1487, 1263));
    RAIL_ENDS.push(X[0], Z[0], pr[0], X[M - 1], Z[M - 1], pr[M - 1]);
    for (let k = 0; k < M - 1; k++) {
      const x1 = X[k], z1 = Z[k], dx = X[k + 1] - x1, dz = Z[k + 1] - z1, l2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - R - T.x0) / s)), i1 = Math.min(nx - 1, Math.ceil((Math.max(x1, x1 + dx) + R - T.x0) / s)), j0 = Math.max(0, Math.floor((Math.min(z1, z1 + dz) - R - T.z0) / s)), j1 = Math.min(nz - 1, Math.ceil((Math.max(z1, z1 + dz) + R - T.z0) / s));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = T.x0 + i * s, z = T.z0 + j * s, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t), c = j * nx + i;
        if (d < R && d < dmin[c]) { dmin[c] = d; tgt[c] = pr[k] + (pr[k + 1] - pr[k]) * t; }
      }
    }
  }
  const under = roadsUnderRailBridges(hm, C, dec), U0 = 5, U1 = 9;   // under.segs: the streets near a crossing, under.at: the crossings
  for (let c = 0; c < q.length; c++) if (dmin[c] < R) {
    let w = dmin[c] < R0 ? 1 : 1 - fss((dmin[c] - R0) / (R - R0));
    const x = T.x0 + (c % nx) * s, z = T.z0 + Math.floor(c / nx) * s;
    if (under.at.some(([ax, az]) => Math.abs(ax - x) < 35 && Math.abs(az - z) < 35)) { const du = segDist(under.segs, x, z); if (du < U1 && du < dmin[c]) w *= du < U0 ? 0 : fss((du - U0) / (U1 - U0)); }
    q[c] = Math.round(q[c] * (1 - w) + tgt[c] * 10 * w); keep[c] = Math.min(keep[c], 1 - w);
  }
}
/* A street under a railway bridge keeps the ground of the lidar. The profile of terrainRails reaches 12 m from the
   track, while the bridge in OSM is often no longer than the street is wide: the rails on each side of it lifted the
   street under it to their own level — humps of 3–4 m across Kārklu iela and Vidzemes iela, which threw
   a car into the air (found by the road swarm, tools/road-swarm.mjs). The carriageways (classes 0–4, not bridges
   themselves) within 30–35 m of where they cross a railway bridge are kept out of the profile: fully within U0 of
   their axis, blending in by U1, where a node of the grid is nearer the street than the rails (the bed keeps its level up
   to the bridge). The segments as a flat list x1, z1, x2, z2. */
function roadsUnderRailBridges(hm, C, dec) {
  const rb = [], out = [], pts = [], roads = [];   // roads: every carriageway segment, for the level of the street round a crossing
  for (const l of C.l) if (l[0] <= 4 && !l[3]) { const p = dec(l[2]); for (let i = 0; i + 3 < p.length; i += 2) roads.push(p[i], p[i + 1], p[i + 2], p[i + 3]); }
  // the short bridges over streets only: the railway bridge over the Daugava (src/world/bridge-railway.js) takes the height
  // of its deck from this ground, and Lielā iela under its end has a cutting of its own (src/world/underpass-rail.js)
  for (const l of C.l) if (l[0] === 8 && l[3]) { const p = dec(l[2]); let L = 0; for (let i = 0; i + 3 < p.length; i += 2) L += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (L > 120) continue; for (let i = 0; i + 3 < p.length; i += 2) rb.push(p[i], p[i + 1], p[i + 2], p[i + 3]); }
  const cross = (ax, az, bx, bz) => { for (let k = 0; k < rb.length; k += 4) { const cx = rb[k], cz = rb[k + 1], dx = rb[k + 2] - cx, dz = rb[k + 3] - cz, ex = bx - ax, ez = bz - az, den = ex * dz - ez * dx; if (Math.abs(den) < 1e-9) continue;
    const t = ((cx - ax) * dz - (cz - az) * dx) / den, u = ((cx - ax) * ez - (cz - az) * ex) / den; if (t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05) return [ax + ex * t, az + ez * t]; } return null; };
  for (const l of C.l) {
    if (l[0] > 4 || l[3]) continue; const p = dec(l[2]), n = p.length >> 1, at = [];
    for (let i = 0; i < n - 1; i++) { const c = cross(p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3]); if (c) at.push(c); }
    if (!at.length) continue;
    /* an underpass only: the streets 18–30 m off the crossing lie 2.5 m or more below the rails there. A street that
       crosses the line at the rails' own level (a bridge in OSM over a ditch beside it) keeps the profile */
    const low = at.filter(([cx, cz]) => {
      let rl = null, bd = 60; for (let i = 0; i < RAIL_ENDS.length; i += 3) { const d = Math.hypot(RAIL_ENDS[i] - cx, RAIL_ENDS[i + 1] - cz); if (d < bd) { bd = d; rl = RAIL_ENDS[i + 2]; } }
      if (rl === null) return false;
      const hs = []; for (let i = 0; i < roads.length; i += 4) { const x1 = roads[i], z1 = roads[i + 1], dx = roads[i + 2] - x1, dz = roads[i + 3] - z1, L = Math.hypot(dx, dz);
        if (Math.min(Math.hypot(x1 - cx, z1 - cz), Math.hypot(x1 + dx - cx, z1 + dz - cz)) > 30 + L) continue;
        for (let t = 0; t <= L; t += 2) { const x = x1 + dx * t / (L || 1), z = z1 + dz * t / (L || 1), d = Math.hypot(x - cx, z - cz); if (d >= 18 && d <= 30) hs.push(hm(x, z)); } }
      if (!hs.length) return false; hs.sort((a, b) => a - b);
      return hs[hs.length >> 1] < rl - 2.5; });
    if (!low.length) continue; at.length = 0; at.push(...low); pts.push(...at);
    for (let i = 0; i < n - 1; i++) { const x1 = p[2 * i], z1 = p[2 * i + 1], x2 = p[2 * i + 2], z2 = p[2 * i + 3];
      if (at.some(([x, z]) => segDist([x1, z1, x2, z2], x, z) < 30)) out.push(x1, z1, x2, z2); }
  }
  return { segs: out, at: pts };
}
function segDist(g, x, z) { let b = 1e9; for (let k = 0; k < g.length; k += 4) { const x1 = g[k], z1 = g[k + 1], dx = g[k + 2] - x1, dz = g[k + 3] - z1, l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)); b = Math.min(b, Math.hypot(x - x1 - dx * t, z - z1 - dz * t)); } return b; }
/* Streets on dams. Daugavas iela runs on the flood dam along the Daugava, between the two top edges OSM draws as
   embankments. On the old 20 m grid its nodes fell now on the crest, now on a slope: the street rose and fell by 2-3 m
   every few tens of metres and leaned by up to 2 m across. A street with an embankment line along it within 15 m on
   both sides (40 m and more from any bridge: the Vienības bridge has ramps of its own) gets the crest as its profile —
   the highest ground within 6 m across, the median over ±60 m, then the mean over ±60 m, narrowing towards the ends of
   the stretch, no steeper than 3 % — and the grid takes it within R0 of the axis (0.7 of a step, 7 m at least: 14 m on
   the 20 m grid, the carriageway on 5 m, whose nodes hold the crest itself and the slopes beside it), blending back to
   the terrain by R (1.7 steps, 16 m at least): a level crest with the slopes below. */
function terrainDams(T, q, keep, C, dec) {
  const nx = T.nx, nz = T.nz, s = T.step, hm = (x, z) => { const gx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / s)), gz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / s)), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i; return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + nx] * (1 - fx) + q[k + nx + 1] * fx) * fz) * 0.1; };
  // the embankment lines and the bridges, as segments in 50 m cells
  const cells = new Map(), key = (i, j) => i * 100003 + j, put = (seg, r) => { for (let i = Math.floor((Math.min(seg[0], seg[2]) - r) / 50); i <= Math.floor((Math.max(seg[0], seg[2]) + r) / 50); i++) for (let j = Math.floor((Math.min(seg[1], seg[3]) - r) / 50); j <= Math.floor((Math.max(seg[1], seg[3]) + r) / 50); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(seg); } };
  for (const l of C.l) { const emb = l[0] === 14; if (!emb && !l[3]) continue; const p = dec(l[2]); for (let i = 0; i + 3 < p.length; i += 2) put([p[i], p[i + 1], p[i + 2], p[i + 3], emb], emb ? 16 : 40); }
  const near = (x, z, tx, tz) => {   // [an embankment along the street on the left, on the right, a bridge within 40 m]
    let L = false, R = false, B = false;
    for (const g of cells.get(key(Math.floor(x / 50), Math.floor(z / 50))) || []) {
      const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2)), ex = g[0] + dx * t - x, ez = g[1] + dz * t - z, d = Math.hypot(ex, ez);
      if (!g[4]) { if (d < 40) B = true; continue; }
      if (d > 15 || Math.abs(dx * tx + dz * tz) < 0.8 * Math.sqrt(l2)) continue;
      if (ex * tz - ez * tx > 0) L = true; else R = true;
    }
    return [L, R, B];
  };
  const dmin = new Float32Array(nx * nz).fill(1e9), tgt = new Float32Array(nx * nz), R0 = Math.max(7, 0.7 * s), R = Math.max(16, 1.7 * s), ST = 10;
  for (const l of C.l) {
    if (l[0] > 5 || l[3]) continue;
    const p = dec(l[2]), n = p.length >> 1; let Ltot = 0; const cum = [0]; for (let i = 1; i < n; i++) cum.push(Ltot += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1])); if (Ltot < 60) continue;
    const M = Math.ceil(Ltot / ST) + 1, X = new Float32Array(M), Z = new Float32Array(M), TX = new Float32Array(M), TZ = new Float32Array(M), on = new Uint8Array(M);
    let sg = 0; for (let k = 0; k < M; k++) { const d = Math.min(Ltot, k * Ltot / (M - 1)); while (sg < n - 2 && cum[sg + 1] < d) sg++; const sl = Math.max(1e-6, cum[sg + 1] - cum[sg]), t = (d - cum[sg]) / sl;
      X[k] = p[2 * sg] + (p[2 * sg + 2] - p[2 * sg]) * t; Z[k] = p[2 * sg + 1] + (p[2 * sg + 3] - p[2 * sg + 1]) * t; TX[k] = (p[2 * sg + 2] - p[2 * sg]) / sl; TZ[k] = (p[2 * sg + 3] - p[2 * sg + 1]) / sl;
      const [a, b, br] = near(X[k], Z[k], TX[k], TZ[k]); on[k] = a && b && !br ? 1 : 0; }
    for (let k = 1; k < M - 1; k++) if (!on[k]) { let a = k, b = k; while (a > 0 && !on[a - 1] && k - a < 3) a--; while (b < M - 1 && !on[b + 1] && b - k < 3) b++; if (a > 0 && b < M - 1 && on[a - 1] && on[b + 1] && b - a < 3) for (let j = a; j <= b; j++) on[j] = 2; }   // close gaps up to 30 m
    for (let k0 = 0; k0 < M;) {
      if (!on[k0]) { k0++; continue; } let k1 = k0; while (k1 + 1 < M && on[k1 + 1]) k1++;
      const m = k1 - k0 + 1; if (m >= 7) {
        const raw = new Float32Array(m), med = new Float32Array(m), pr = new Float32Array(m);
        for (let k = 0; k < m; k++) { const x = X[k0 + k], z = Z[k0 + k], ux = -TZ[k0 + k], uz = TX[k0 + k]; let h = -1e9; for (let o = -6; o <= 6; o += 2) h = Math.max(h, hm(x + ux * o, z + uz * o)); raw[k] = h; }
        for (let k = 0; k < m; k++) { const w = Math.min(6, k, m - 1 - k), a = Array.from(raw.subarray(k - w, k + w + 1)).sort((u, v) => u - v); med[k] = a[w]; }
        for (let k = 0; k < m; k++) { const w = Math.min(6, k, m - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += med[k + j]; pr[k] = t / (2 * w + 1); }
        const g = 0.03 * ST; for (let k = 1; k < m; k++) pr[k] = Math.max(pr[k - 1] - g, Math.min(pr[k - 1] + g, pr[k])); for (let k = m - 2; k >= 0; k--) pr[k] = Math.max(pr[k + 1] - g, Math.min(pr[k + 1] + g, pr[k]));
        for (let k = 0; k < m - 1; k++) {
          const x1 = X[k0 + k], z1 = Z[k0 + k], dx = X[k0 + k + 1] - x1, dz = Z[k0 + k + 1] - z1, l2 = dx * dx + dz * dz || 1;
          const i0 = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - R - T.x0) / s)), i1 = Math.min(nx - 1, Math.ceil((Math.max(x1, x1 + dx) + R - T.x0) / s)), j0 = Math.max(0, Math.floor((Math.min(z1, z1 + dz) - R - T.z0) / s)), j1 = Math.min(nz - 1, Math.ceil((Math.max(z1, z1 + dz) + R - T.z0) / s));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = T.x0 + i * s, z = T.z0 + j * s, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t), c = j * nx + i;
            if (d < R && d < dmin[c]) { dmin[c] = d; tgt[c] = pr[k] + (pr[k + 1] - pr[k]) * t; }
          }
        }
      }
      k0 = k1 + 1;
    }
  }
  for (let c = 0; c < q.length; c++) if (dmin[c] < R) { const w = dmin[c] < R0 ? 1 : 1 - fss((dmin[c] - R0) / (R - R0)); q[c] = Math.round(q[c] * (1 - w) + tgt[c] * 10 * w); keep[c] = Math.min(keep[c], 1 - w); }
}
/* The works of the fortress stand on their own triangles (src/fortress/relief.mjs, fortress-relief.js). Under them the
   grid is a smooth sheet that meets the ground round them, and the streets that run through the works lie on it: the
   nodes LAND.base lists, [row, first column, height, steps to the next ones …] (tools/fort-relief.mjs). */
function fortLand(q, nx, keep, LAND) {
  for (const [j, i, h, ...d] of LAND.base) { let k = j * nx + i, v = h; q[k] = v; keep[k] = 0; for (const e of d) { q[++k] = v += e; keep[k] = 0; } }
}
/* The lidar took the stairs in the yard of the engineers' arsenal for ground, up to a metre over the floor of its halls:
   the grid stays a hand under the floor there */
function underHall(T, q, keep) {
  const { f, floor, outer } = hallPlan('eng'), s = T.step, { nx } = T, node = (x, z) => Math.round((z - T.z0) / s) * nx + Math.round((x - T.x0) / s), top = q[node(-1487, 1263)] + 10 * (floor - 0.22);
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < outer.length; i += 2) { x0 = Math.min(x0, outer[i]); x1 = Math.max(x1, outer[i]); z0 = Math.min(z0, outer[i + 1]); z1 = Math.max(z1, outer[i + 1]); }
  for (let j = Math.floor((z0 - 8 - T.z0) / s); j <= (z1 + 8 - T.z0) / s; j++) for (let i = Math.floor((x0 - 8 - T.x0) / s); i <= (x1 + 8 - T.x0) / s; i++) {
    const [u, v] = lmL(f, T.x0 + i * s, T.z0 + j * s), k = j * nx + i; if (u < -s || u > 129 + s || v < -18.5 - s || v > s) continue;
    if (q[k] > top) { q[k] = Math.round(top); keep[k] = 0; } else if (u > 0 && u < 129 && v > -18.5 && v < 0) keep[k] = 0;
  }
}
// the speedway stadium lies level: the track, both stands and the paddock at the mean height of the track (the ground
// there falls 1.5 m towards Jelgavas iela), blending back to the terrain between 90 and 140 m from the axis of the track
function speedwaySite(T, q, keep) {
  const n = q.length, at = k => spwCap(T.x0 + (k % T.nx) * T.step, T.z0 + Math.floor(k / T.nx) * T.step);
  let s = 0, m = 0; for (let k = 0; k < n; k++) if (at(k) < 50) { s += q[k]; m++; }
  if (m) { const c = s / m; for (let k = 0; k < n; k++) { const d = at(k); if (d < 140) { const f = fss((d - 90) / 50); q[k] = Math.round(c + (q[k] - c) * f); keep[k] = Math.min(keep[k], f); } } }
}
/* Latgales iela in its cutting, deeper than the model shows it (cutting.js, latgales-profile.mjs). */
function cutCarve(T, q, keep, C, dec) {   // keep: per node of the grid, how much of the fine detail stays (none where it is dug)
  const nx = T.nx, nz = T.nz, st = T.step, hm = (x, z) => { const gx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / st)), gz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / st)), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i;
    return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + nx] * (1 - fx) + q[k + nx + 1] * fx) * fz) * 0.1; };
  initCut(C, dec, hm, hm(-1487, 1263));
  if (!CUT.ok) return;
  /* dig: the profile within 15 m of the axis, slopes up to the ground beyond. Not under the ends of the bridges: within
     22 m of an end the ground keeps its height more than 9 m off the axis (behind the guard rails at the edges of the
     road, which takes the profile itself through cutY), so the abutments and the tracks and the road leading onto a
     deck meet it. Dug there too, the slope reached under the ends on the 20 m grid and left the decks up to 3 m in
     the air. */
  const i0 = Math.max(0, Math.floor((CUT.bb[0] - T.x0) / st)), i1 = Math.min(nx - 1, Math.ceil((CUT.bb[2] - T.x0) / st)), j0 = Math.max(0, Math.floor((CUT.bb[1] - T.z0) / st)), j1 = Math.min(nz - 1, Math.ceil((CUT.bb[3] - T.z0) / st));
  const ENDS = JN.flatMap(J => [J.S, J.N]);
  /* the retaining walls (17–25 m off the axis, the sidewalks at the bottom run just before them): the grid on their
     side is not dug past 15 m, the ground there keeps its height and the wall takes the step. The height grid (5 m) can't
     stand a wall, so the ground in front of it still rises towards it: a level verge covers that and the sidewalks there take
     the profile (cutY), the wall itself reaches up to the ground behind it (src/landmarks/junction.js). Past each end of
     a wall the level bottom narrows back to 15 m over 20 m, the slope behind it wrapping round the end, so the sidewalks
     there climb out of the cutting instead of stepping up at the end. */
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = T.x0 + i * st, z = T.z0 + j * st, [s, d, ax, az] = cutLocal(x, z); if (d > CUT.OUT || s <= 0 || s >= CUT.L) continue;
    if (d > 9 && ENDS.some(e => Math.hypot(x - e[0], z - e[1]) < 22)) continue;
    const ws = d > CUT.FLAT ? wallSide(x, z, d, ax, az) : null; if (ws && !ws.over) continue;
    const flat = ws ? CUT.FLAT + Math.max(0, ws.wd - CUT.FLAT) * (1 - ws.over / WTAPER) : CUT.FLAT;
    const lim = cutH(s) + Math.max(0, d - flat) * CUT.SLOPE, k = j * nx + i; if (q[k] * 0.1 > lim) { q[k] = Math.round(lim * 10); keep[k] = 0; } }
}

/* What levelGround leaves beside the grid (the ends of the railways, the cutting of Latgales iela), as plain data for the
   finished ground of the phones (src/world/ground-ready.js), and back */
const levelOut = () => ({ rails: RAIL_ENDS, cut: CUT, joints: JN, walls: WALLS.map(W => W.d) });
function levelIn({ rails, cut, joints, walls }) {
  RAIL_ENDS.length = 0; for (const v of rails) RAIL_ENDS.push(v);
  Object.assign(CUT, cut); JN.forEach((J, i) => Object.assign(J, joints[i])); WALLS.forEach((W, i) => { if (walls[i]) W.d = walls[i]; });
}

export { RAIL_ENDS, detailKeep, levelGround, levelIn, levelOut };
