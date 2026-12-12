// the bridges over the cutting (OpenStreetMap man_made=bridge ways 884947046–884947049): ends S and N, half width, kind
const JN = [
  { key: 'pk', S: [-830.1, -1286.9], N: [-798.4, -1360.1], hw: 6.7, kind: 'arch' },
  { key: 'r1', S: [-712.0, -1309.0], N: [-666.5, -1369.2], hw: 11.2, kind: 'rail' },
  { key: 'r2', S: [-594.2, -1312.6], N: [-582.4, -1368.5], hw: 10.6, kind: 'rail' },
  { key: 'fb', S: [-563.6, -1307.7], N: [-552.4, -1362.7], hw: 1.7, kind: 'foot' }
];
for (const J of JN) { const dx = J.N[0] - J.S[0], dz = J.N[1] - J.S[1]; J.L = Math.hypot(dx, dz); J.t = [dx / J.L, dz / J.L]; J.n = [-J.t[1], J.t[0]]; J.thick = J.kind === 'rail' ? 1.25 : J.kind === 'foot' ? 0.8 : 0.95; }
// the retaining walls at the foot of the slopes by the bridges (OSM barrier=retaining_wall), 17–25 m off the axis
const WALLS = [
  { id: 886209617, p: [-871.4, -1332.4, -815.9, -1340.7] },
  { id: 886209618, p: [-748.2, -1352.4, -734.1, -1354.1, -686.3, -1361.6, -655.4, -1363.6, -632.1, -1363.6, -614.6, -1362.8, -595.3, -1360.9, -571.3, -1358.8, -561.8, -1358.5] },
  { id: 886209619, p: [-568.9, -1316, -580, -1317.4, -607, -1321, -650.4, -1322.1, -680.8, -1320.6, -741.6, -1311.2] },
];

const CUT = { ok: false, ax: null, cum: null, h: null, L: 0, bb: null, FLAT: 15, SLOPE: 1 / 1.8, OUT: 40, ROAD: 12.5, BLEND: 16 };
// the nearest point of the axis: s along it, d off it, and the point itself
function cutLocal(x, z) {
  const a = CUT.ax, n = a.length >> 1; let bd = 1e9, bs = 0, bx = x, bz = z;
  for (let i = 0; i < n - 1; i++) { const x1 = a[2 * i], z1 = a[2 * i + 1], dx = a[2 * i + 2] - x1, dz = a[2 * i + 3] - z1, l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = (x - x1 - dx * t) ** 2 + (z - z1 - dz * t) ** 2;
    if (d < bd) { bd = d; bs = CUT.cum[i] + t * Math.sqrt(l2); bx = x1 + dx * t; bz = z1 + dz * t; } }
  return [bs, Math.sqrt(bd), bx, bz];
}
/* a point against the retaining walls: null if no wall stands on its side of the axis within 35 m, else the wall's
   distance off the axis there (wd), whether the point lies behind it, and how far past the wall's end it lies (over, 0
   alongside the wall; up to WTAPER = 20 m, over which the wall's level bottom tapers back to the plain cutting). The
   nearest point of the whole wall: past a bend the next stretch takes over, so a point in front of a bend still counts. */
const WTAPER = 20;
function wallSide(x, z, d, ax, az) {
  let best = null, bd = 35;
  for (const W of WALLS) { const p = W.p, n = p.length >> 1; let e = 1e9, bi = 0, bt = 0, raw = 0, wx = 0, wz = 0;
    for (let i = 0; i < n - 1; i++) { const x1 = p[2 * i], z1 = p[2 * i + 1], dx = p[2 * i + 2] - x1, dz = p[2 * i + 3] - z1, l2 = dx * dx + dz * dz || 1e-9, r = ((x - x1) * dx + (z - z1) * dz) / l2, t = Math.max(0, Math.min(1, r));
      const px = x1 + dx * t, pz = z1 + dz * t, ee = Math.hypot(x - px, z - pz); if (ee < e) { e = ee; bi = i; bt = t; raw = r; wx = px; wz = pz; } }
    if (e >= bd || (wx - ax) * (x - ax) + (wz - az) * (z - az) <= 0) continue;   // the wall on the other side of the axis
    const l = Math.hypot(p[2 * bi + 2] - p[2 * bi], p[2 * bi + 3] - p[2 * bi + 1]), over = bi === 0 && raw < 0 ? -raw * l : bi === n - 2 && raw > 1 ? (raw - 1) * l : 0;
    if (over >= WTAPER) continue;
    const wd = W.d[bi] + (W.d[bi + 1] - W.d[bi]) * bt; bd = e; best = { wd, behind: d > wd, over }; }
  return best;
}
const cutH = s => { const k = Math.max(0, Math.min(CUT.h.length - 1.001, s / 5)), i = Math.floor(k), f = k - i; return CUT.h[i] + (CUT.h[Math.min(CUT.h.length - 1, i + 1)] - CUT.h[i]) * f; };   // absolute metres

function initCut(C, dec, hm, ref) {
  // the two carriageways (one-way lines named Latgales iela) and the axis midway between them, every 5 m
  const L2 = C.l.filter(l => l[0] <= 3 && C.names[l[1]] === 'Latgales iela').map(l => dec(l[2])); if (L2.length !== 2) return;
  const [A, B] = L2, near = (p, x, z) => { let bd = 1e9, bx = x, bz = z; for (let i = 0; i < p.length - 2; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l2)), px = p[i] + dx * t, pz = p[i + 1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; bx = px; bz = pz; } } return [bx, bz, bd]; };
  const ax = [];
  for (let i = 0; i < A.length - 2; i += 2) { const l = Math.hypot(A[i + 2] - A[i], A[i + 3] - A[i + 1]); for (let s = 0; s < l; s += 5) { const t = s / l, x = A[i] + (A[i + 2] - A[i]) * t, z = A[i + 1] + (A[i + 3] - A[i + 1]) * t, [bx, bz, d] = near(B, x, z); if (d < 30) ax.push((x + bx) / 2, (z + bz) / 2); } }
  // resampled every 5 m along the axis
  const raw = ax, cum0 = [0]; for (let i = 2; i < raw.length; i += 2) cum0.push(cum0[cum0.length - 1] + Math.hypot(raw[i] - raw[i - 2], raw[i + 1] - raw[i - 1]));
  const Ltot = cum0[cum0.length - 1], M = Math.floor(Ltot / 5) + 1, P = [], cum = [];
  for (let k = 0; k < M; k++) { const sv = Math.min(Ltot, k * 5); let i = 0; while (i < cum0.length - 2 && cum0[i + 1] < sv) i++; const t = (sv - cum0[i]) / ((cum0[i + 1] - cum0[i]) || 1); P.push(raw[2 * i] + (raw[2 * i + 2] - raw[2 * i]) * t, raw[2 * i + 1] + (raw[2 * i + 3] - raw[2 * i + 1]) * t); cum.push(sv); }
  CUT.ax = P; CUT.cum = cum; CUT.L = cum[M - 1];
  // Read the rim behind the slope, clear of the last lidar cell on the bank.
  for (const J of JN) { J.h0 = hm(J.S[0], J.S[1]); J.h1 = hm(J.N[0], J.N[1]); }
  const [, west, east, foot] = JN;
  west.h0 = ref + 11; west.h1 = ref + 11.06;
  east.h0 = ref + 11.1; east.h1 = ref + 11.36;
  foot.h0 = ref + 10.85; foot.h1 = ref + 11.58;
  // upper bounds every 5 m: the smoothed ground along the axis, and under each bridge 5 m of clearance
  const g0 = P.map((_, k) => k % 2 ? 0 : hm(P[k], P[k + 1])).filter((_, k) => k % 2 === 0);
  const med = g0.map((_, k) => { const w = Math.min(8, k, M - 1 - k), a = g0.slice(k - w, k + w + 1).sort((u, v) => u - v); return a[w]; });
  const U = med.map((_, k) => { const w = Math.min(8, k, M - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += med[k + j]; return t / (2 * w + 1); });
  for (const J of JN) for (let k = 0; k < M; k++) {
    const x = P[2 * k], z = P[2 * k + 1], s = (x - J.S[0]) * J.t[0] + (z - J.S[1]) * J.t[1], v = (x - J.S[0]) * J.n[0] + (z - J.S[1]) * J.n[1];
    if (s < 0 || s > J.L || Math.abs(v) > J.hw + 3) continue;
    U[k] = Math.min(U[k], J.h0 + (J.h1 - J.h0) * s / J.L - J.thick - 5.0);
  }
  // the highest profile under those bounds no steeper than 4.5 %, then its corners rounded, still under the bounds
  const G = 0.045 * 5; let h = U.map((_, k) => { let m = 1e9; for (let j = 0; j < M; j++) m = Math.min(m, U[j] + G * Math.abs(k - j)); return m; });
  h = h.map((_, k) => { const w = Math.min(5, k, M - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += h[k + j]; return Math.min(U[k], t / (2 * w + 1)); });
  CUT.h = h;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < M; k++) { x0 = Math.min(x0, P[2 * k]); x1 = Math.max(x1, P[2 * k]); z0 = Math.min(z0, P[2 * k + 1]); z1 = Math.max(z1, P[2 * k + 1]); }
  CUT.bb = [x0 - CUT.OUT, z0 - CUT.OUT, x1 + CUT.OUT, z1 + CUT.OUT];
  for (const W of WALLS) { const p = W.p, n = p.length >> 1; W.d = []; for (let i = 0; i < n; i++) W.d.push(cutLocal(p[2 * i], p[2 * i + 1])[1]); }
  CUT.ok = true;
}

// Subdivide the floor and both banks at 1 m. Keep the low path in front of each
// wall flat, letting the bank reach the formation only behind the concrete.
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function latgalesPatch(ground, ref) {
  const x0 = -1056, z0 = -1390, nx = 671, nz = 161, data = new Float32Array(nx * nz);
  if (CUT.ok) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const x = x0 + i, z = z0 + j, [s, d, ax, az] = cutLocal(x, z);
    if (d >= 43 || s <= 0 || s >= CUT.L) continue;
    const floor = cutH(s) - ref, base = ground(x, z);
    let h = floor;
    if (d > CUT.FLAT) {
      const wall = wallSide(x, z, d, ax, az), dx = (x - ax) / d, dz = (z - az) / d;
      const rim = ground(ax + dx * 31, az + dz * 31);
      const crest = Math.max(floor, rim);
      // Rounded toe and shoulder. Continue the level foot behind the coping,
      // easing the height of the retaining step out beyond each end.
      const rise = smooth((d - CUT.FLAT) / 16);
      let fill = rise;
      if (wall) {
        const run = smooth(wall.over / WTAPER);
        const toe = wall.wd + 0.45 + (CUT.FLAT - wall.wd - 0.45) * run;
        const t = smooth((d - toe) / (1.7 + 14.3 * run));
        fill = t * (1 - run) + rise * run;
      }
      h += (crest - floor) * fill;
      h += (base - h) * smooth((d - 26) / 10);
      // Seats are skew to the road. Carry each deck into the formation,
      // including the path on the west edge of the first rail bridge.
      for (const J of JN) {
        const u = (x - J.S[0]) * J.t[0] + (z - J.S[1]) * J.t[1];
        const v = (x - J.S[0]) * J.n[0] + (z - J.S[1]) * J.n[1];
        if (Math.abs(v) > J.hw + 6) continue;
        const skew = J.key === 'r1' ? v : 0;
        const end = Math.min(u - skew, J.L - u + skew);
        const seat = smooth((J.hw + 6 - Math.abs(v)) / 5) * smooth((end + 12) / 9);
        const bed = J.h0 - ref + (J.h1 - J.h0) * Math.max(0, Math.min(1, u / J.L));
        h += (bed - h) * seat * smooth((5 - end) / 5) * smooth((d - 17) / 4);
      }
    }
    const w = smooth(Math.min(i, nx - 1 - i, j, nz - 1 - j) / 18) * smooth((43 - d) / 5);
    data[j * nx + i] = (h - base) * w;
  }
  return { x0, z0, nx, nz, s: 1, d: data, ds: 2, dm: 0.35 };
}

export { CUT, JN, WALLS, WTAPER, cutH, cutLocal, initCut, latgalesPatch, wallSide };
