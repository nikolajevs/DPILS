// Local t runs from the city to the river. v follows Daugavas iela across the culvert.
const RA = { x: -1918, z: 1611.5, tx: -0.4472136, tz: 0.8944272, front: -13.55, back: 3.04, half: 8.8, open: 3.38 };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function archEase(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
function rigasArchPoint(t, v = 0) { return [RA.x + RA.tx * t - RA.tz * v, RA.z + RA.tz * t + RA.tx * v]; }
function archLocal(x, z) {
  const dx = x - RA.x, dz = z - RA.z;
  return [dx * RA.tx + dz * RA.tz, -dx * RA.tz + dz * RA.tx];
}

// Road axis and grade measured from the continuation of Daugavas iela on the lidar banks.
const archFaceT = (t, v) => t - 0.017 * v;
const archDeck = v => 2.22 - 0.019 * v;
const archSpan = t => t >= RA.front && t <= RA.back;
const archRoadBlend = v => 1 - archEase((Math.abs(v) - RA.half) / 5);
const archSpring = t => 0.16 - 0.24 * clamp((t - RA.front) / (RA.back - RA.front), 0, 1);
const ARCH_RISE = 1.65;
const ARCH_RAIL = 4, ARCH_WALL = 5;   // tags in COL, alongside the other bridge barriers

function archWallBlocks(tag, x, z, feet) {
  if (tag !== ARCH_RAIL && tag !== ARCH_WALL) return true;
  const [, v] = archLocal(x, z), deck = archDeck(v);
  return tag === ARCH_WALL ? feet < deck - 0.14 : feet >= deck - 0.42 && feet < deck + 1.07;
}

function archTraceGround(x, z, y, floor) {
  if (y == null || Math.abs(x - RA.x) > 22 || Math.abs(z - RA.z) > 22) return floor;
  const [t, v] = archLocal(x, z), u = t + 0.017 * v;
  if (!archSpan(u) || Math.abs(v) > RA.half) return floor;
  const open = Math.abs(v) < RA.open;
  const roof = open ? archSpring(u) + ARCH_RISE * Math.sqrt(1 - (v / RA.open) ** 2) : floor;
  return y >= roof ? Math.max(floor, archDeck(v)) : floor;
}

const FLOOR = [[-22, -0.33], [-19, -0.55], [RA.front, -0.73], [-7, -0.92], [0, -1.28], [RA.back, -1.58], [6, -2.14], [10, -3.2], [14, -3.86]];
function rigasArchH(t) {
  let i = 1;
  while (i < FLOOR.length - 1 && FLOOR[i][0] < t) i++;
  const [a, h0] = FLOOR[i - 1], [b, h1] = FLOOR[i];
  return h0 + (h1 - h0) * clamp((t - a) / (b - a), 0, 1);
}

// Form the open channel and the two banks with the same profile in the renderer and on the server.
function makeRigasArchPatch(ground) {
  const s = 0.5;
  const corners = [-25, 16].flatMap(t => [-12, 12].map(v => rigasArchPoint(t, v)));
  const x0 = Math.floor(Math.min(...corners.map(p => p[0]))), x1 = Math.ceil(Math.max(...corners.map(p => p[0])));
  const z0 = Math.floor(Math.min(...corners.map(p => p[1]))), z1 = Math.ceil(Math.max(...corners.map(p => p[1])));
  const nx = (x1 - x0) / s + 1, nz = (z1 - z0) / s + 1, d = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * s, z = z0 + j * s;
    const [t, v] = archLocal(x, z), side = Math.abs(v);
    const along = archEase((t + 24) / 5) * (1 - archEase((t - 9) / 6));
    const across = 1 - archEase((side - 8.7) / 2.7);
    if (along * across === 0) continue;
    const floor = rigasArchH(t);
    const end = t - archFaceT(t < -5.25 ? RA.front : RA.back, v);
    const bankTop = archDeck(v) + 0.045;
    const bank = floor + (bankTop - floor) * clamp((side - RA.open) / (7.82 - RA.open), 0, 1);
    const turnout = 1 - archEase((Math.abs(end) - 0.7) / (t < -5.25 ? 4.1 : 5.2));
    const blend = (1 - archEase((side - 3.4) / 2.5)) + archEase((side - 3.4) / 2.5) * turnout;
    const h = ground(x, z);
    d[j * nx + i] = (bank - h) * along * across * blend;
  }
  return { x0, z0, s, nx, nz, d };
}

function archPatchOffset(p, x, z) {
  const gx = (x - p.x0) / p.s, gz = (z - p.z0) / p.s;
  if (gx < 0 || gz < 0 || gx >= p.nx - 1 || gz >= p.nz - 1) return 0;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * p.nx + i;
  const { d, nx } = p;
  return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fz) + (d[k + nx] * (1 - fx) + d[k + nx + 1] * fx) * fz;
}

export { RA, ARCH_RISE, ARCH_WALL, ARCH_RAIL, archDeck, archEase, archFaceT, archLocal, archPatchOffset, archRoadBlend, archSpring, archTraceGround, archWallBlocks, makeRigasArchPatch, rigasArchH, rigasArchPoint };
