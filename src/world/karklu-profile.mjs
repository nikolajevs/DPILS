// The skew bridge on Kārklu just west of the Vidzemes roundabout. Distances are in metres.
const X = -1134, Z = -589.85, len = Math.hypot(13.8, 22.7), tx = 13.8 / len, tz = 22.7 / len;
const railOffset = (x, z) => (z - Z) * tx - (x - X) * tz;
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const southApproach = pts => Math.hypot(pts[0] + 1127.1, pts[1] + 578.5) < 0.1;

// The mapped endpoints are over the footways. Move both joints out along the track, keeping
// identical endpoints for the train graph, the steel rails and the walking surface.
function karkluTrack(l) {
  const p = l.pts, i = p.length - 2;
  const north = [X - tx * 19, Z - tz * 19], south = [X + tx * 19, Z + tz * 19];
  if (l.bridge && i === 2 && Math.hypot(p[0] + 1140.9, p[1] + 601.2) < 0.1) {
    p.set(north); p.set(south, i); l.karklu = true;
  } else if (southApproach(p)) p.set(south);
  else if (Math.hypot(p[i] + 1140.9, p[i + 1] + 601.2) < 0.1) p.set(north, i);
}

// North walk follows the westbound carriageway. The south walk bends away towards
// the feeder ramp before its junction with the eastbound carriageway.
const faceZ = (x, side) => side < 0 ? -602.9 - 0.055 * (x + 1142)
  : -576.65 - 0.017 * (x + 1126) + 0.67 * Math.max(0, -1131 - x);
const roadH = x => 0.05 + 0.014 * (x - X);
const railH = z => 5.79 + 0.004 * (z - Z);
const fill = d => 1 - ease((Math.abs(d) - 3.4) / 9);

function karkluPatch(ground) {
  const x0 = -1174, z0 = -630, nx = 161, nz = 165, s = 0.5, d = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + s * i, z = z0 + s * j, side = z < Z ? -1 : 1;
    const edge = (z - faceZ(x, side)) * side, offset = railOffset(x, z);
    const w = ease((40 - Math.abs(x - X)) / 15) * ease((13 - edge) / 8) * ease((z - z0) / 7) * ease((-548 - z) / 7);
    if (!w) continue;
    const h = ground(x, z), floor = roadH(x);
    // Keep the entire divided road at one gentle grade. The steep change is inside
    // concrete, then the grassy shoulders of the railway blend into the existing banks.
    const slope = floor + (h - floor) * ease(edge / 8);
    const bed = floor + (railH(z) - floor) * ease((edge - 0.15) / 1.05);
    d[j * nx + i] = w * (slope + (bed - slope) * fill(offset) - h);
  }
  // mt: the ground cut down to triangles of 0.5 m: one of 1.5 m over the step behind the concrete came out through the foot of the wall
  return { x0, z0, nx, nz, s, d, ds: 1, dm: 0.25, mt: 0.5 };
}

export { faceZ, fill, karkluPatch, karkluTrack, railH, railOffset, roadH, southApproach };
