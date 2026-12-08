import { terrainH } from './terrain.js';
import { RA, archDeck, archFaceT, archLocal, archRoadBlend, makeRigasArchPatch, rigasArchPoint } from './rigas-arch-profile.mjs';

const rigasArchPatch = () => makeRigasArchPatch(terrainH);

function rigasArchRoadComp(x, y, z) {
  const [, v] = archLocal(x, z);
  const w = archRoadBlend(v);
  return w ? (archDeck(v) - terrainH(x, z)) * w : 0;
}

// Restore the road level only for actors already on the deck or following Daugavas iela.
function rigasArchRoadLift(x, z, dx, dz, prev) {
  if (Math.abs(x - RA.x) > 24 || Math.abs(z - RA.z) > 24) return null;
  const [t, v] = archLocal(x, z), center = archFaceT(-5.258, v);
  if (Math.abs(t - center) > 8.32 || !archRoadBlend(v)) return null;
  const length = Math.hypot(dx, dz);
  if (length && Math.abs(dx * RA.tx + dz * RA.tz) > 0.45 * length) return null;
  const lift = rigasArchRoadComp(x, 0, z);
  if (prev !== null && Math.abs(terrainH(x, z) + lift - prev) > 1.2) return null;
  return lift;
}

// Remove only the two mapped stubs laid over the bespoke lower ramp. Their original lines still guide traffic.
const ARCH_RIVER_JOIN = 12;
function rigasArchPath(pts) {
  if (pts.length !== 4 || Math.abs(pts[0] - RA.x) > 24 || Math.abs(pts[1] - RA.z) > 36) return pts;
  const [a, u] = archLocal(pts[0], pts[1]), [b, v] = archLocal(pts[2], pts[3]);
  if (Math.max(Math.abs(u), Math.abs(v)) > 2.2) return pts;
  if (Math.min(a, b) < -15 && Math.min(a, b) > -17 && Math.max(a, b) > -10 && Math.max(a, b) < -8) return [];
  if (Math.min(a, b) < 3 && Math.min(a, b) > 2 && Math.max(a, b) > 30 && Math.max(a, b) < 33) {
    const point = t => rigasArchPoint(t, u + (v - u) * (t - a) / (b - a));
    const join = point(ARCH_RIVER_JOIN), shore = point(28.3);
    return a < b ? [...join, ...shore] : [...shore, ...join];
  }
  return pts;
}

export { ARCH_RIVER_JOIN, rigasArchPatch, rigasArchPath, rigasArchRoadComp, rigasArchRoadLift };
