import { terrainH } from './terrain.js';

/* The passage below the Daugava flood dike at the old Rīgas iela landing. The axis follows the existing footpath from
   the city side down to the river; the transverse direction follows the dike. This small height patch carries a walkable
   ramp through the lidar ridge and keeps the model, feet and shots on the same ground. */
const RA = { x: -1918.0, z: 1611.5, tx: -0.4472136, tz: 0.8944272, t0: -14, t1: 27, h: null };
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function rigasArchPoint(t, v = 0) { return [RA.x + RA.tx * t - RA.tz * v, RA.z + RA.tz * t + RA.tx * v]; }
function baseAt(t) { const [x, z] = rigasArchPoint(t); return terrainH(x, z); }
function lerpKeys(keys, t) {
  let i = 0; while (i + 1 < keys.length - 1 && keys[i + 1][0] < t) i++;
  const a = keys[i], b = keys[i + 1], f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * f;
}
function rigasArchH(t) {
  if (!RA.h) return baseAt(t);
  const q = Math.max(0, Math.min(RA.h.length - 1.001, t - RA.t0)), i = Math.floor(q), f = q - i;
  return RA.h[i] + (RA.h[i + 1] - RA.h[i]) * f;
}

function rigasArchPatch() {
  const keys = [
    [RA.t0, baseAt(RA.t0)], [-12, baseAt(-12)], [-8, baseAt(-8)], [-6, baseAt(-6)], [-4, 0.35], [0, -0.8],
    [3, -1.45], [5.5, -2.0], [8, baseAt(8)], [14, baseAt(14)], [20, baseAt(20)], [RA.t1, baseAt(RA.t1)],
  ];
  const h = new Float32Array(RA.t1 - RA.t0 + 1);
  for (let i = 0; i < h.length; i++) h[i] = lerpKeys(keys, RA.t0 + i);
  // Soften the joins and keep the path grade continuous where the lidar ridge drops away.
  const raw = h.slice();
  for (let i = 1; i < h.length - 1; i++) h[i] = raw[i - 1] * 0.2 + raw[i] * 0.6 + raw[i + 1] * 0.2;
  for (let i = 1; i < h.length; i++) h[i] = Math.max(h[i - 1] - 0.28, Math.min(h[i - 1] + 0.28, h[i]));
  for (let i = h.length - 2; i >= 0; i--) h[i] = Math.max(h[i + 1] - 0.28, Math.min(h[i + 1] + 0.28, h[i]));
  RA.h = h;

  const cut0 = -6, cut1 = 14, cutV = 8.5, corners = [];
  for (const t of [cut0, cut1]) for (const v of [-cutV, cutV]) corners.push(rigasArchPoint(t, v));
  const x0 = Math.floor(Math.min(...corners.map(p => p[0]))), x1 = Math.ceil(Math.max(...corners.map(p => p[0])));
  const z0 = Math.floor(Math.min(...corners.map(p => p[1]))), z1 = Math.ceil(Math.max(...corners.map(p => p[1])));
  const nx = x1 - x0 + 1, nz = z1 - z0 + 1, d = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i, z = z0 + j, dx = x - RA.x, dz = z - RA.z;
    const t = dx * RA.tx + dz * RA.tz, v = -dx * RA.tz + dz * RA.tx;
    if (t <= cut0 || t >= cut1 || Math.abs(v) >= cutV) continue;
    const H = terrainH(x, z), side = Math.abs(v), channel = rigasArchH(t) + Math.max(0, side - 4.15) * 0.65;
    const w = side <= 4.2 ? 1 : 1 - smooth((side - 4.2) / (cutV - 4.2));
    d[j * nx + i] = (channel - H) * w;
  }
  return { x0, z0, s: 1, nx, nz, d };
}

export { RA, rigasArchH, rigasArchPatch, rigasArchPoint };
