// Vidzemes iela at the skew rail crossing. s points up the track, d towards 1. Pasažieru iela.
const X = -1049.95, Z = -398.35, L = Math.hypot(5.3, 19.3), TX = 5.3 / L, TZ = -19.3 / L;
const railD = (x, z) => (z - Z) * TX - (x - X) * TZ;
const railPoint = (s, d) => [X + s * TX - d * TZ, Z + s * TZ + d * TX];
const railH = s => 6.265 - 0.0065 * s;   // measured at the two ends of the approach tracks
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// Round the two corners between the three mapped ways. Keep their order, junctions and lamp spacing.
const path = [[-1070.5, -484.7], [-1062.8, -424], [-1062.16, -419]];
function bend(a, b, c, n) {
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    path.push(a.map((x, j) => x * u * u + 2 * b[j] * u * t + c[j] * t * t));
  }
}
bend([-1061.5, -413.75], [-1060.16, -402.75], [-1051, -398.35], 12);
bend([-1047.6, -396.72], [-1036.8, -391.53], [-1030.7, -385.2], 12);
function vidzemesWay(pts) {
  const part = (a, b) => new Float32Array(path.slice(a, b).reverse().flat());
  const starts = (x, z) => Math.hypot(pts[0] - x, pts[1] - z) < 0.1;
  if (starts(-1056.1, -400.8)) return new Float32Array([...part(0, 12), ...pts.slice(8)]);
  if (starts(-1043.4, -394.7)) return part(11, 20);
  if (starts(-1030.7, -385.2)) return part(19);
  return pts;
}

function roadDistance(x, z) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = path[i - 1], dx = path[i][0] - a, dz = path[i][1] - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2);
  }
  return Math.sqrt(best);
}

// Level across the asphalt and both 2.7 m walks. Rise gently to the junction on the east.
function roadH(x, z) {
  const east = railD(x, z) > 0;
  return 0.94 + (east ? 0.98 : 0.68) * ease((Math.hypot(x - X, z - Z) - 3) / (east ? 19 : 30));
}

function vidzemesPatch(ground) {
  const x0 = -1085, z0 = -488, s = 0.5, nx = 141, nz = 241, d = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * s, z = z0 + j * s, r = roadDistance(x, z);
    if (r >= 13) continue;
    const w = ease((z + 483) / 14) * ease((-373 - z) / 9) * ease((-1016 - x) / 10) * ease((x + 1085) / 5);
    if (!w) continue;
    const h = ground(x, z), dr = Math.abs(railD(x, z)), floor = roadH(x, z);
    // Behind the abutments keep the track bed at rail level. Past the wing walls the
    // grassy banks flare out, meeting the untouched lidar (including the next railway).
    const seat = 1 - ease((dr - 3) / 9);
    const crest = railH((x - X) * TX + (z - Z) * TZ);
    const bank = floor + (crest - floor) * ease((r - 6.96) / 0.94);
    const slope = floor + (h - floor) * ease((r - 6.9) / 6.1);
    const bed = bank + (h - bank) * ease((r - 10.5) / 2.5);
    d[j * nx + i] = w * (slope + (bed - slope) * seat - h);
  }
  return { x0, z0, s, nx, nz, d };
}

export { L, TX, TZ, path, railD, railPoint, railH, roadH, vidzemesPatch, vidzemesWay };
