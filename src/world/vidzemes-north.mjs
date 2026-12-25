// Vidzemes between the Kārklu and Latgales roundabouts. Two parallel tracks,
// mapped in opposite directions, share a formation and a single pair of abutments.
// East of the bridge the walk and cycle tunnel goes under the same embankment; its mouths are laid in the same patch.
import { mouthGround, mouthSkip } from './vidzemes-tunnel.mjs';

const X = -1085.68, Z = -1027.25, angle = Math.atan2(-0.418, 1);
const tx = Math.cos(angle), tz = Math.sin(angle), half = 10.25;
const along = (x, z) => (x - X) * tx + (z - Z) * tz;
const across = (x, z) => (z - Z) * tx - (x - X) * tz;
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const railH = s => 9.84 + 0.006 * s;
const roadH = z => 3.32 - 0.44 * ease((z - Z - 10) / 28);
const roadX = z => X + 0.172 * (z - Z);
const face = (z, side) => roadX(z) + side * 6.98;
const shoulder = d => 1 - ease((Math.abs(d) - 5.7) / 9.5);

// The four mapped joints were on the kerbs. Shift each joint (both incident
// ways) beyond the walk and the wing, keeping the train network connected.
function atJoint(x, z) {
  return Math.abs(Math.abs(along(x, z)) - 4.5) < 0.7 && Math.abs(Math.abs(across(x, z)) - 2.17) < 0.25;
}
function northTrack(l) {
  const p = l.pts;
  for (const i of [0, p.length - 2]) {
    const x = p[i], z = p[i + 1];
    if (!atJoint(x, z)) continue;
    const s = Math.sign(along(x, z)) * half, d = Math.sign(across(x, z)) * 2.2;
    p[i] = X + tx * s - tz * d;
    p[i + 1] = Z + tz * s + tx * d;
    if (l.bridge) l.twin = Math.sign(d);
  }
}

// On the approaches the grade limiter propagated the height of the road along
// one track of each pair. The nearest track alternates across the 5 m grid,
// giving both lines a sawtooth profile. Tie all four ends to the same grade.
function northGrade(xs, zs, profile, ref) {
  const last = xs.length - 1;
  if (!atJoint(xs[0], zs[0]) && !atJoint(xs[last], zs[last])) return;
  for (let i = 0; i <= last; i++) {
    const s = along(xs[i], zs[i]), w = ease((s + 320) / 70);
    profile[i] += (ref + railH(s) - profile[i]) * w;
  }
}

// The continuous pavements are split into three OSM ways at the bridge.
const northWalkJoint = (x, z) => Math.hypot(x + 1086.7, z + 1033.6) < 0.1 || Math.hypot(x + 1084.8, z + 1022.6) < 0.1;

function northPatch(ground) {
  const x0 = -1126, z0 = -1072, nx = 161, nz = 179, s = 0.5, d = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + s * i, z = z0 + s * j, edge = Math.abs(x - roadX(z)) - 6.98;
    const w = ease(Math.min(i, nx - 1 - i, j, nz - 1 - j) * s / 12);
    if (!w) continue;
    const h = ground(x, z), floor = roadH(z), crest = railH(along(x, z));
    const verge = floor + (h - floor) * ease(edge / 6);
    const bank = floor + (crest - floor) * ease((edge - 0.1) / 1.05);
    const g = h + w * (verge + (bank - verge) * shoulder(across(x, z)) - h);
    d[j * nx + i] = mouthGround(x, z, g) - h;
  }
  return { x0, z0, nx, nz, s, d, ds: 1, dm: 0.25, mt: 0.7, skip: mouthSkip };
}

export { across, along, face, northGrade, northPatch, northTrack, northWalkJoint, railH, roadH, shoulder };
