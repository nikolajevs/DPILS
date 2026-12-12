import { C } from '../core/env.js';
import { dec } from '../core/util.js';
import { TERR, terrainH } from './terrain.js';

import { CUT, JN, WALLS, WTAPER, cutH, cutLocal, initCut, wallSide } from './latgales-profile.mjs';

// the steel guard rails (OSM barrier=guard_rail): the one in the median (two ways on the same nodes, so beams on both
// sides) and those along the outer edges of the road; flat x, z
const RAILS = [
  { id: 133296819, both: true, p: [-334.7, -1201.8, -349.8, -1229.2, -361.3, -1245.4, -373.6, -1258.4, -384.4, -1267.6, -398.1, -1276.7, -412.3, -1283.9, -501.1, -1316.1, -532.8, -1326.1, -563.4, -1334.9, -577.4, -1336.9, -599.6, -1340.1, -602.9, -1340.3, -634.4, -1341.8, -647.1, -1341.7, -668, -1340.7, -677, -1339.9, -704.9, -1336.3, -710.9, -1334.9, -722, -1332.2, -917.9, -1302, -955.5, -1296.4, -1000.1, -1287.5, -1037.5, -1277.8, -1069.7, -1267.1] },
  { id: 886209614, p: [-1072.6, -1276.9, -1038.2, -1288.1, -1006.9, -1296.5, -983.2, -1301.8, -936.1, -1310, -794, -1331.6, -706.7, -1345.5, -693.7, -1347.1, -666.4, -1350.2, -662.2, -1350.7, -635.7, -1351.3, -605.4, -1350, -597.2, -1349, -576.1, -1346.5, -567.6, -1345.5, -545.4, -1341, -511.9, -1330.9, -412.3, -1296.2, -398.6, -1290.4, -382, -1279.8, -369.7, -1270.1, -359.3, -1260.2, -353.3, -1254, -343.1, -1239.9, -336.5, -1228.6, -325, -1206.8] },
  { id: 886209615, p: [-344.2, -1197.1, -360.3, -1224.9, -368.7, -1236.3, -377.6, -1246.9, -391.2, -1258.5, -401.7, -1265.8] },
  { id: 886209616, p: [-500.9, -1304.9, -515.2, -1309.7, -523.4, -1312.4, -556.6, -1320.8, -566.7, -1322.8, -578.6, -1324.9, -603.3, -1328.1, -610.3, -1328.7, -640.1, -1329.7, -663, -1329, -683.4, -1326.9, -686.4, -1326.5, -714.8, -1322.5, -726.3, -1320.8, -812.2, -1308.3, -843.1, -1303.3, -938.4, -1288.9, -965.5, -1284.4, -1002.5, -1276.7, -1039.4, -1266.7, -1056.2, -1261.4, -1066.5, -1256.6] },
];
/* Called by terrainInit on the raw grid (decimetres) before it becomes the height texture. */
function cutCarve(T, q, keep) {   // keep: per node of the grid, how much of the fine detail stays (none where it is dug)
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
    const lim = cutH(s) + Math.max(0, d - flat) * CUT.SLOPE, k = j * nx + i; if (q[k] * 0.1 > lim) { q[k] = Math.round(lim * 10); if (keep) keep[k] = 0; } }
}
// how far the profile of the cutting is from the ground at a point on its road (negative: lower), 0 off it; in front of
// a retaining wall all the way to the wall, behind it 0; past a wall's end the level bottom narrows back over 20 m
function cutY(x, z) {
  if (!CUT.ok || x < CUT.bb[0] || x > CUT.bb[2] || z < CUT.bb[1] || z > CUT.bb[3]) return 0;
  const [s, d, ax, az] = cutLocal(x, z); if (s <= 0 || s >= CUT.L) return 0;
  let w = 1;
  if (d > CUT.ROAD) { const R = CUT.BLEND - CUT.ROAD, ws = d < 30 ? wallSide(x, z, d, ax, az) : null;
    w = d >= CUT.BLEND ? 0 : (CUT.BLEND - d) / R;
    if (ws && !ws.over) w = ws.behind ? 0 : 1;
    else if (ws) { const bw = CUT.ROAD + Math.max(0, ws.wd - CUT.ROAD) * (1 - ws.over / WTAPER); w = Math.max(w, Math.min(1, (bw + R - d) / R)); }
    if (w <= 0) return 0; }
  return w * (cutH(s) - TERR.ref - terrainH(x, z));
}
// past the ends of a retaining wall: the outer edge of the level bottom (off the axis) at (x, z), or 0 off that taper
function cutBottom(x, z) {
  if (!CUT.ok) return 0; const [s, d, ax, az] = cutLocal(x, z); if (s <= 0 || s >= CUT.L) return 0;
  const ws = wallSide(x, z, Math.max(d, CUT.FLAT + 0.01), ax, az); return ws ? CUT.ROAD + Math.max(0, ws.wd - CUT.ROAD) * (1 - ws.over / WTAPER) : 0;
}
/* for the depth grid of the ground (src/world/ground.js): beside a retaining wall the ground drawn there lies on the
   profile in front of the wall while the grid rises to the ground behind it; there the depth grid keeps under the
   profile (absolute metres), elsewhere Infinity */
function cutFloor(x, z) {
  if (!CUT.ok || x < CUT.bb[0] || x > CUT.bb[2] || z < CUT.bb[1] || z > CUT.bb[3]) return Infinity;
  const [s, d, ax, az] = cutLocal(x, z); if (s <= 0 || s >= CUT.L || d <= CUT.FLAT - 5) return Infinity;
  return wallSide(x, z, d, ax, az) ? cutH(s) : Infinity;
}
const cutComp = (x, y, z) => cutY(x, z);   // GBC for what lies on the road in the cutting
const cutTouches = bb => CUT.ok && bb[2] >= CUT.bb[0] && bb[0] <= CUT.bb[2] && bb[3] >= CUT.bb[1] && bb[1] <= CUT.bb[3];
// the height of a junction bridge's deck at s along it (above the reference, like terrainH)
const jnDeck = (J, s) => { const f = Math.max(0, Math.min(1, s / J.L)); return J.h0 === undefined ? terrainH(J.S[0], J.S[1]) + (terrainH(J.N[0], J.N[1]) - terrainH(J.S[0], J.S[1])) * f : J.h0 + (J.h1 - J.h0) * f - TERR.ref; };

// the height of the profile of the cutting at the axis point nearest (x, z), above the reference like terrainH
function cutProfile(x, z) { if (!CUT.ok) return terrainH(x, z); return cutH(cutLocal(x, z)[0]) - TERR.ref; }
// the unit vector from (x, z) towards the axis, and the distance to it
function cutInward(x, z) { const [, d, ax, az] = cutLocal(x, z); return d > 1e-6 ? [(ax - x) / d, (az - z) / d, d] : [0, 0, 0]; }

export { CUT, JN, RAILS, WALLS, WTAPER, cutBottom, cutCarve, cutComp, cutFloor, cutInward, cutProfile, cutTouches, cutY, jnDeck };
