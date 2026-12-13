import { wallBottomSet, wallTopSet } from '../buildings/roofs.js';
import { box, polyA } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { hb, sh } from '../core/util.js';
import { COL } from './data.js';
import { terrainH } from './terrain.js';
import { onDaugavas } from './underpass-rail.js';
import * as N from './vidzemes-north.mjs';
import * as K from './karklu-profile.mjs';
import { TX, TZ, path, railD, railH, roadH } from './vidzemes-profile.mjs';

const onVidzemes = pts => pts.length === 4 && Math.hypot(pts[0] + 1052.6, pts[1] + 388.7) < 0.1;
const concrete = hb('#aaa79c'), steel = hb('#48595b'), rim = hb('#798986'), dark = hb('#363b39');

// In the deck frame used by the track, so the underside and its collision follow the same grade.
function railUnderpass(b, B, { karklu, twin }) {
  const { L, pts } = B, end = L / 2, TX = (pts[2] - pts[0]) / L, TZ = (pts[3] - pts[1]) / L;
  const railPoint = (s, d) => [pts[0] + (s + end) * TX - d * TZ, pts[1] + (s + end) * TZ + d * TX];
  const sleepers = Math.floor((end + 1.8) / 0.6), posts = Math.round(end / 1.65), ribs = Math.floor(end / 1.48);
  const point = (s, d, y) => { const [x, z] = railPoint(s, d); return [x, y, z]; };
  function beam(s, d, length, width, lo, hi, color, bottom = false) {
    const [x, z] = railPoint(s, d);
    box(b, x, z, TX, TZ, length / 2, width / 2, lo, hi, color);
    if (bottom) {
      const a = s - length / 2, c = s + length / 2, u = d - width / 2, v = d + width / 2;
      polyA(b, [point(a, u, lo), point(c, u, lo), point(c, v, lo), point(a, v, lo)], sh(color, 0.72), 0, -1, 0);
    }
  }
  // The terrain colour pass does not write depth. Carry the solid bed beyond both seats
  // so the backs of the wings cannot show through the ballast from above.
  beam(0, 0, L + 4, twin ? 4.4 : 4.52, -0.34, -0.08, concrete, true);
  beam(0, 0, L + 4, 3.8, -0.085, -0.012, hb('#80786e'));
  for (let k = -sleepers; k <= sleepers; k++) beam(k * 0.6, 0, 0.24, 2.5, -0.015, 0.046, hb('#66574b'));
  for (const side of [-1, 1]) {
    // Riveted plate girders, with transverse stiffeners and a striped clearance board on each approach.
    const g = 1.79 * side;
    beam(0, g, L, 0.18, -1.02, -0.34, steel);
    for (const h of [-1.1, -0.43]) beam(0, g, L, 0.48, h, h + 0.09, rim, true);
    for (let k = -ribs; k <= ribs; k++) beam(k * 1.48, g, 0.085, 0.42, -1.02, -0.42, rim);
    // The two tracks run in opposite directions. Only the outside edges have parapets.
    if (twin && side < 0) continue;
    const d = 2.13 * side;
    beam(0, d, L, 0.3, -0.28, 0.16, concrete);
    for (const h of [0.47, 0.79, 1.12]) beam(0, d, L, 0.055, h, h + 0.055, steel);
    for (let k = -posts; k <= posts; k++) beam(k * (end - 0.1) / posts, d, 0.08, 0.08, 0.16, 1.12, steel);
    // The skew crossing at Kārklu needs a board over each carriageway.
    for (const center of karklu ? [(-5.4 - side * 1.1) / TZ, (6 - side * 1.1) / TZ] : [0]) {
      beam(center, 2.04 * side, 5.3, 0.06, -0.95, -0.46, dark);
      for (let k = -6; k < 6; k++) {
        const stripe = (n, y) => point(center + 0.39 * n + side * (y + 0.7), 2.08 * side, y);
        polyA(b, [stripe(k, -0.91), stripe(k + 1, -0.91), stripe(k + 1, -0.5), stripe(k, -0.5)],
          hb(k % 2 ? '#f2eee0' : '#b7412c'), -TZ * side, 0, TX * side);
      }
    }
    const id = COL.s.length / 6;
    COL.add(...railPoint(-end, d), ...railPoint(end, d), 0.15, 0);
    wallBottomSet(id, Math.min(B.H0, B.H1) - 1.1);
    wallTopSet(id, id + 1, Math.max(B.H0, B.H1) + 1.175);
  }
  for (let k = 2 - ribs; k <= ribs - 2; k++) beam(k * 1.48, 0, 0.16, 3.46, -0.87, -0.34, steel, true);
  if (twin === -1) return;   // shared abutments
  const deck = STATE.GBC;
  STATE.GBC = (x, y, z) => -terrainH(x, z);
  if (karklu) medianPier(b, railPoint, (B.H0 + B.H1) / 2);
  for (const side of [-1, 1]) {
    if (onDaugavas(pts)) wing(b, daugavasWing(side, railPoint, end, side < 0 ? B.H0 : B.H1));
    else wing(b, twin ? northWing(side) : karklu ? karkluWing(side) : vidzemesWing(side));
  }
  STATE.GBC = deck;
}

// The 4.5 m grass median takes the middle bearing. The stem runs along the road,
// with the cap skewed across it under the two girders.
function medianPier(b, railPoint, h) {
  const [x, z] = railPoint(0, 0), base = K.roadH(x), cap = h - 1.08;
  const [u, v] = railPoint(0, 1);
  box(b, x, z, 1, 0, 2.26, 0.63, base - 0.25, base + 0.38, dark);
  box(b, x, z, 1, 0, 2.1, 0.5, base + 0.38, cap - 0.4, concrete);
  box(b, x, z, u - x, v - z, 2.3, 0.68, cap - 0.48, cap, rim);
  for (const side of [-1, 1]) {
    const end = x + side * 2.11;
    box(b, end, z, 1, 0, 0.025, 0.33, base + 0.78, base + 2.54, dark);
    for (let i = 0; i < 4; i++) {
      const y = base + 0.82 + i * 0.4, a = end + side * 0.03;
      polyA(b, [[a, y, z - 0.3], [a, y + 0.3, z + 0.3], [a, y + 0.48, z + 0.3], [a, y + 0.18, z - 0.3]],
        hb('#f2dc8a'), side, 0, 0);
    }
  }
  const id = COL.s.length / 6;
  COL.add(x - 1.7, z, x + 1.7, z, 0.59, 0);
  wallTopSet(id, id + 1, cap);
}

// Cast panels follow the back of each walk around the bend. The same stations define the solid faces.
function wing(b, stations) {
  const cap = (p, dir) => polyA(b, [p.at(0, p.foot - 0.3), p.at(1.22, p.foot - 0.3),
    p.at(1.22, p.top), p.at(0, p.top)], concrete, dir * p.dx, 0, dir * p.dz);
  let prev;
  for (const [i, curr] of stations.entries()) {
    const { at, foot, top, ax, az, nx, nz } = curr;
    if (!prev) cap(curr, -1);
    if (prev) {
      const id = COL.s.length / 6;
      COL.add(prev.ax, prev.az, ax, az, 0.08, 0);
      wallTopSet(id, id + 1, Math.max(top, prev.top));
      const band = (w, lo, hi, color, dir = -1) => polyA(b, [prev.at(w, lo(prev)), at(w, lo(curr)),
        at(w, hi(curr)), prev.at(w, hi(prev))], color, dir * nx, 0, dir * nz);
      band(0, p => p.foot - 0.3, p => p.top, sh(concrete, i % 2 ? 0.93 : 0.98));
      band(1.22, p => p.foot - 0.3, p => p.top, concrete, 1);
      band(-0.02, p => p.foot, p => p.foot + 0.29, dark);
      band(-0.055, p => p.top - 0.17, p => p.top, rim);
      polyA(b, [prev.at(-0.055, prev.top), at(-0.055, top), at(1.22, top), prev.at(1.22, prev.top)], concrete, 0, 1, 0);
      if (top > foot + 0.46) box(b, ax, az, nx, nz, 0.016, 0.018, foot + 0.29, top - 0.17, steel);
    }
    prev = curr;
  }
  if (prev) cap(prev, 1);
}

// The two abutments sit behind the 11 m street and both sidewalks, against the cut in nePatch.
function daugavasWing(side, railPoint, end, deck) {
  const stations = [];
  for (let i = -10; i <= 10; i++) {
    const at = (w, y) => { const [x, z] = railPoint(side * (end - 4.6 + w), i); return [x, y, z]; };
    const [ax, , az] = at(0, 0), [bx, , bz] = at(1, 0), nx = bx - ax, nz = bz - az;
    const foot = terrainH(ax, az), top = Math.max(foot + 0.25, deck - 1.1 - Math.max(0, Math.abs(i) - 3) / 1.5);
    stations.push({ at, foot, top, ax, az, dx: -nz * side, dz: nx * side, nx, nz });
  }
  return stations;
}

function vidzemesWing(side) {
  const stations = [];
  for (let i = 1; i < path.length - 1; i++) {
    const [x, z] = path[i], dx = path[i + 1][0] - path[i - 1][0], dz = path[i + 1][1] - path[i - 1][1];
    const scale = side / Math.hypot(dx, dz), nx = dz * scale, nz = -dx * scale;
    const at = (w, y) => [x + nx * (6.72 + w), y, z + nz * (6.72 + w)];
    const [ax, , az] = at(0, 0), d = Math.abs(railD(ax, az));
    if (d > 12) continue;
    const foot = roadH(x, z), seat = railH((ax + 1049.95) * TX + (az + 398.35) * TZ);
    const top = foot + 0.32 + (seat - 0.56 - foot - 0.32) * Math.min(1, (12 - d) / 8.5);
    stations.push({ at, foot, top, ax, az, dx, dz, nx, nz });
  }
  return stations;
}

function northWing(side) {
  const stations = [];
  for (let az = -1047; az <= -1007; az++) {
    const ax = N.face(az, side), offset = N.across(ax, az);
    if (Math.abs(offset) > 15.2) continue;
    const at = (w, y) => [ax + side * w, y, az];
    const foot = N.roadH(az), top = foot + 0.46 + (N.railH(N.along(ax, az)) - foot - 0.98) * N.shoulder(offset);
    stations.push({ at, foot, top, ax, az, dx: 0, dz: 1, nx: side, nz: 0 });
  }
  return stations;
}

function karkluWing(side) {
  const stations = [];
  // Face parallel to the street, returning along the pedestrian path at the south-west corner.
  const center = side < 0 ? -1142 : -1126;
  for (let ax = center - 15; ax <= center + 15; ax++) {
    const az = K.faceZ(ax, side), d = K.railOffset(ax, az);
    if (Math.abs(d) > 12.4) continue;
    const at = (w, y) => [ax, y, az + w * side];
    const foot = K.roadH(ax), top = foot + 0.5 + (K.railH(az) - foot - 1.01) * K.fill(d);
    stations.push({ at, foot, top, ax, az, dx: 1, dz: 0, nx: 0, nz: side });
  }
  return stations;
}

export { onVidzemes, railUnderpass };
