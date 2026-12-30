import { pip } from '../core/util.js';
import { A as VN } from './vienibas-street.mjs';

/* ---- the paved floor round the Vienības iela × Rīgas iela node, the geometry ----
   Mapillary panoramas of July 2021 (the newest of the place) show the tram running in paving all the way from the north
   end of Vienības laukums, past the platform of the "Vienības nams" stop, through the node and down Vienības iela in
   front of the Unity House to Saules iela: grooved rails flush in concrete pavers, no ballast, no grass strips. Vienības
   iela there is a shared paved street (OSM motor_vehicle=destination, surface=paved) from the house fronts to the
   garden of the Unity House; the stub of Rīgas iela east of the node is paved too. Asphalt is left only where Vienības
   iela from the north turns into Rīgas iela to the west, with a rounded kerb on the corner between them.
   This module holds the shapes only (no drawing, no imports from the city), so that the street layer
   (src/world/streets.js), the trees (src/world/trees.js) and the landmark that draws it all
   (src/landmarks/vienibas-rigas.js) read the same numbers. Frame: metres, x east, z south; the lines are OSM's,
   as citydata.js keeps them; VN.at(s, d) is a place in the plan of Vienības iela (src/landmarks/vienibas-street.mjs), whose carriageway
   ends here, 10 m wide. */
const NODE = [-1539.7, 1330.4];
const VN_N = [[-1599.0, 1238.6], [-1579.1, 1269.7], [-1564.7, 1288.6], [-1539.7, 1330.4]];   // Vienības iela north of the node
const VN_S = [[-1528.0, 1333.1], [-1491.5, 1394.3]];          // and south of it (its slight bend straightened)
const RG_W = [[-1539.7, 1330.4], [-1546.9, 1335.2], [-1634.0, 1386.8]];   // Rīgas iela west of the node
const FOOT = [[-1525.2, 1319.8], [-1481.2, 1391.0]];          // the footway along the garden of the Unity House
const TRK_B = [[-1565.6, 1266.0], [-1526.2, 1331.9]];         // the western track along the square (citydata.js)
const TRK_A = [[-1552.8, 1281.8], [-1480.1, 1402.3]];         // the eastern track
const HW = 3, KERB = HW + 0.08;                               // half width of the asphalt of Rīgas iela, its kerb line
const HN = 5, KN = HN + 0.08;                                 // and of Vienības iela north of the node

const unit = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
const at = (o, d, s, n, t) => [o[0] + d[0] * s + n[0] * t, o[1] + d[1] * s + n[1] * t];
// the normal of direction d that points towards ref (a direction)
const side = (d, ref) => { const n = [-d[1], d[0]]; return n[0] * ref[0] + n[1] * ref[1] >= 0 ? n : [-n[0], -n[1]]; };
// where the line a + s·da meets b + t·db
function meet(a, da, b, db) { const den = da[0] * db[1] - da[1] * db[0], t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / den; return [a[0] + da[0] * t, a[1] + da[1] * t]; }
// a polyline moved off sideways by t along normals that point towards ref, mitred at the joints
function offLine(P, t, ref) {
  const o = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    if (i === 0 || i === P.length - 1) { const d = unit(a, b), n = side(d, ref); o.push([P[i][0] + n[0] * t, P[i][1] + n[1] * t]); continue; }
    const d0 = unit(P[i - 1], P[i]), d1 = unit(P[i], P[i + 1]), n0 = side(d0, ref), n1 = side(d1, ref);
    o.push(meet([P[i][0] + n0[0] * t, P[i][1] + n0[1] * t], d0, [P[i][0] + n1[0] * t, P[i][1] + n1[1] * t], d1));
  }
  return o;
}

// the legs out of the node: direction away from it and the normals to either side
const dN = unit(NODE, VN_N[2]), dW = unit(NODE, RG_W[1]);
const eN = side(dN, [1, -0.6]);    // east of the northern leg
const wN = [-eN[0], -eN[1]];       // west of it, towards the corner with Rīgas iela
const sW = side(dW, [0.6, 1]);     // south of the western leg
const nW = [-sW[0], -sW[1]];       // north of it, towards the corner
const dS = unit(VN_S[0], VN_S[1]), eS = side(dS, [1, -0.6]);
const dF = unit(FOOT[0], FOOT[1]), eF = side(dF, [1, -0.6]);

/* The west corner: the kerb lines off both asphalt legs, rounded with radius CR. K is where the two kerb lines meet,
   T1 / T2 where the arc leaves them, CC the arc's centre. */
const CR = 3.0;
const K = meet(at(NODE, dN, 0, wN, KN), dN, at(NODE, dW, 0, nW, KERB), dW);
const halfA = Math.acos(Math.max(-1, Math.min(1, dN[0] * dW[0] + dN[1] * dW[1]))) / 2;
const T1 = at(K, dN, CR / Math.tan(halfA), [0, 0], 0), T2 = at(K, dW, CR / Math.tan(halfA), [0, 0], 0);
const bis = unit([0, 0], [dN[0] + dW[0], dN[1] + dW[1]]), CC = at(K, bis, CR / Math.sin(halfA), [0, 0], 0);
const sT1 = (T1[0] - NODE[0]) * dN[0] + (T1[1] - NODE[1]) * dN[1], sT2 = (T2[0] - NODE[0]) * dW[0] + (T2[1] - NODE[1]) * dW[1];   // their stations along the legs
function cornerArc(r, n = 12) {
  const a0 = Math.atan2(T1[1] - CC[1], T1[0] - CC[0]), a1 = Math.atan2(T2[1] - CC[1], T2[0] - CC[0]);
  let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  const o = []; for (let k = 0; k <= n; k++) { const a = a0 + da * k / n; o.push([CC[0] + Math.cos(a) * r, CC[1] + Math.sin(a) * r]); }
  return o;
}

/* The paved floor P, one outline: from the north end of the tram corridor down the edge of the east sidewalk of
   Vienības iela (the tram platform), round the asphalt of the node along its kerb, the south side of Rīgas iela to the
   corner house (Rīgas iela 22), along that house and the fronts on Vienības iela to Saules iela, back north along the
   footway by the garden, and up the edge of the square (OSM's pedestrian area and park) to the start. */
const SPLAT = 10.5;   // station on the northern leg where the platform ends (the crossing lies 6–10 m out)
const ARC_E = (() => {   // the asphalt's outer corner east of the node: a quarter round about the node, from the one kerb line to the other
  const a0 = Math.atan2(eN[1], eN[0]), a1 = Math.atan2(sW[1], sW[0]); let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  const o = []; for (let k = 0; k <= 8; k++) { const a = a0 + da * k / 8, r = KN + (KERB - KN) * k / 8; o.push([NODE[0] + Math.cos(a) * r, NODE[1] + Math.sin(a) * r]); } return o; })();
const SAULES = [[-1486.4, 1394.6], [-1469.1, 1382.9]], dSa = unit(SAULES[0], SAULES[1]), nSa = side(dSa, [-0.5, -1]);   // the floor stops 3.2 m short of Saules iela
const cutS = at(SAULES[0], dSa, 0, nSa, HW + 0.2);
/* north of the crossing the floor lies under the platform of the tram, which reaches from the kerb to the western track (PLAT_K along the
   kerb), and past it out to the walk of the northbound carriageway */
const PLAT_K = [[539.1 + SPLAT, 5.1], [588, 5.1], [599.6, 5]].map(p => VN.at(...p));
const P_N0 = [-1558.7, 1263.8], P_N1 = [-1574.6, 1266.3];   // the north end of the floor, across both tracks
const P_RING = [
  P_N0, meet(P_N0, unit(P_N0, P_N1), VN.at(605, 7.8), dN), VN.at(599.6, 7.6),
  VN.at(588, 6), at(NODE, dN, SPLAT, eN, 6), at(NODE, dN, SPLAT, eN, KN), at(NODE, dN, 0, eN, KN),
  ...ARC_E.slice(1, -1),
  at(NODE, dW, 0, sW, KERB), at(NODE, dW, 13.8, sW, KERB), [-1545.9, 1346.5], [-1531.4, 1338.1],   // Rīgas iela 22, its north front
  meet(at(VN_S[0], dS, 0, eS, -4.6), dS, cutS, dSa), meet(at(FOOT[0], dF, 0, eF, 1.05), dF, cutS, dSa),
  meet(at(FOOT[0], dF, 0, eF, 1.05), dF, [-1523.4, 1325.0], [0.8528, -0.5223]),   // up the footway to the square's south edge
  // the straight west edge of the square (OSM's pedestrian area) taken 0.25 m into it, so that no ground shows between
  [-1523.19, 1324.87], [-1547.49, 1285.27]
];
const P_FLAT = new Float32Array(P_RING.flat());
const P_BB = [Math.min(...P_RING.map(p => p[0])), Math.min(...P_RING.map(p => p[1])), Math.max(...P_RING.map(p => p[0])), Math.max(...P_RING.map(p => p[1]))];
// whether (x, z) lies on the paved floor: the street layer lays tram rails there flush, without ballast or sleepers
function vrTramPaved(x, z) { return x >= P_BB[0] && x <= P_BB[2] && z >= P_BB[1] && z <= P_BB[3] && pip(x, z, P_FLAT); }

/* The stub of Rīgas iela east of the node runs on to the edge of the square, where the pedestrian Rīgas iela goes on:
   its asphalt lies under the floor, but its square end stuck out over the paving of the square. The street layer starts
   a carriageway that ends at one of these points (within 1.5 m) so many metres in from it: [x, z, metres]. */
const VR_TRIM = [[-1525.2, 1319.8, 6.0]];
// the points p (pairs x, z flat) of a carriageway, cut back at an end listed in VR_TRIM; [points, start cut, end cut]
function vrTrim(p) {
  let a = p, cut0 = false, cut1 = false;
  const back = (q, d) => {   // q with its first d metres cut off
    let s = 0;
    for (let i = 0; i + 3 < q.length; i += 2) { const l = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); if (s + l > d) { const t = (d - s) / l, o = [q[i] + (q[i + 2] - q[i]) * t, q[i + 1] + (q[i + 3] - q[i + 1]) * t]; return Float32Array.from([...o, ...q.slice(i + 2)]); } s += l; }
    return q; };
  const rev = q => { const o = new Float32Array(q.length); for (let i = 0; i < q.length; i += 2) { o[i] = q[q.length - 2 - i]; o[i + 1] = q[q.length - 1 - i]; } return o; };
  for (const [x, z, d] of VR_TRIM) {
    if (Math.hypot(a[0] - x, a[1] - z) < 1.5) { a = back(a, d); cut0 = true; }
    else if (Math.hypot(a[a.length - 2] - x, a[a.length - 1] - z) < 1.5) { a = rev(back(rev(a), d)); cut1 = true; }
  }
  return [a, cut0, cut1];
}

/* Capsules [x1, z1, x2, z2, r] where the street layer's own kerbs, raised sidewalks, gutters and markings stop: on the
   paved stub of Rīgas iela east of the node, on the south side of Rīgas iela by the corner house, at the end of the
   east sidewalk of Vienības iela (the platform ends at the crossing), and where the west corner gets its rounded kerb
   (the straight sidewalks stop at the arc's tangent points; the round end of a capsule of radius 1.5 laid along the
   middle of a 2.6 m sidewalk ends it 0.75 m past the capsule's end). */
const along = (d, n, t, s0, s1, r) => { const a = at(NODE, d, s0, n, t), b = at(NODE, d, s1, n, t); return [a[0], a[1], b[0], b[1], r]; };
const dE = unit(NODE, [-1531.1, 1323.4]);
const VR_CAPS = [
  [...at(NODE, dE, 3.2, [0, 0], 0), -1524.0, 1319.1, 6.0],
  along(dW, sW, 4.4, -1, 13.0, 1.55),
  along(dN, eN, 5.9, -2, SPLAT - 1.5, 1.5),
  along(dN, wN, 5.9, -2, sT1 - 1.5, 1.5),
  along(dW, nW, 4.4, -2, sT2 - 0.75, 1.5)
];

/* Trees by the garden of the Unity House (each [x, z, kind, crown radius, height]; kind 1 the broadleaf model of
   src/world/trees.js). The two big horse chestnuts at its north end stand where the lidar (2017) has them, but it took
   their low, dense crowns for spruces; the row of narrow columnar trees along the platform was planted with the
   paving (in 2017 one stood, 4 m high), positions from the panoramas: every 5.5 m, 3.5 m east of the footway. */
const VR_TREES = [[-1516.4, 1322.0, 1, 5.2, 13.6], [-1500.2, 1311.6, 1, 5.6, 15.8]];
for (let k = 0; k < 7; k++) { const p = at(FOOT[0], dF, 22 + k * 5.5, eF, 3.5); VR_TREES.push([p[0], p[1], 1, 1.1, 10.5 + (k % 3) * 0.6]); }

export { ARC_E, CC, CR, FOOT, HN, HW, K, KERB, KN, NODE, PLAT_K, P_RING, RG_W, SPLAT, T1, T2, TRK_A, TRK_B, VN_N, VN_S, VR_CAPS, VR_TREES, VR_TRIM, along, at, cornerArc, dF, dN, dS, dW, eF, eN, eS, meet, nW, offLine, sT1, sT2, sW, side, unit, vrTramPaved, vrTrim, wN };
