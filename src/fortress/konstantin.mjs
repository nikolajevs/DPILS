import { lmL, lmW } from '../landmarks/frame.mjs';

/* ---------- the Konstantin gate: what is left of it ----------
   The gate block over the passage was pulled down (the fortress map of visitdaugavpils.lv: "Konstantīna vārti
   (nojaukti)"). What stands is the cut through the rampart at its north-west corner: two retaining walls along the
   passage, rendered rubble below and red brick above, and on the town side two curved wing walls holding the inner slope
   (Mapillary, 2020). Frame: u along the passage from the field (north-west) into the town, v across it; side +1 (v > 0) is
   the south-west wall, side −1 the north-east one. The numbers are the lidar's in this frame: the earth stands right up to
   the walls, 5 m over the street at their ends and 6.5 m in the middle of the rampart. */
const KF = [-3083.07, -634.55, 0.7082, 0.706];
const KON = {
  f: KF, pw: 3.1,
  // uo, ui: the outer and the inner end of a wall; wing: the line of its wing from there, points (u, |v|)
  sides: [
    { sg: 1, uo: -7.9, ui: 12.4, wing: [[12.4, 3.1], [12.6, 5], [13, 6.3], [13.8, 7.3], [15, 8], [16.5, 8.2], [18.5, 8.6]] },
    { sg: -1, uo: -8.6, ui: 12.2, wing: [[12.2, 3.1], [12.3, 5.5], [12.7, 7.3], [13.4, 8.6], [14.5, 9.5], [16, 9.8], [17, 9.9]] }
  ]
};
// the cut itself, [x, z, …] of its four corners
const konCut = () => { const [A, B] = KON.sides; return [[B.uo, -KON.pw], [B.ui, -KON.pw], [A.ui, KON.pw], [A.uo, KON.pw]].flatMap(([u, v]) => lmW(KF, u, v)); };
// how far along the wing of which side a point is, within 0.7 m of its line; null elsewhere: { P, t }, t from 0 to 1
function konWing(x, z) {
  const [u, v] = lmL(KF, x, z); if (u < 11 || u > 20 || Math.abs(v) > 12) return null;
  const P = KON.sides[v >= 0 ? 0 : 1], s = Math.abs(v), w = P.wing; let L = 0, best = null;
  for (let i = 0; i + 1 < w.length; i++) { const du = w[i + 1][0] - w[i][0], ds = w[i + 1][1] - w[i][1], l = Math.hypot(du, ds), q = Math.max(0, Math.min(1, ((u - w[i][0]) * du + (s - w[i][1]) * ds) / (l * l))), d = Math.hypot(u - w[i][0] - du * q, s - w[i][1] - ds * q); if (!best || d < best.d) best = { d, at: L + l * q }; L += l; }
  return best.d < 0.7 ? { P, t: best.at / L } : null;
}
// the walls themselves: the two buildings of OpenStreetMap that stand for them are not drawn as houses
const konCore = (x, z) => { const [u, v] = lmL(KF, x, z); return u > -11.8 && u < 12 && Math.abs(v) < 8.4; };
// the ground kept clear of trees
const konZone = (x, z) => { const [u, v] = lmL(KF, x, z); return u > -13 && u < 20 && Math.abs(v) < 5; };

export { KON, konCore, konCut, konWing, konZone };
