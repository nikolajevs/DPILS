import { C } from '../core/env.js';
import { STATE } from '../core/state.js';
import { polyA } from '../core/geometry.js';
import { dec, hb, sh } from '../core/util.js';
import { lmBar } from '../landmarks/helpers.js';
import { VB, vbLocal, vbP, vbY } from './bridge-vienibas.js';
import { COL } from './data.js';
import { terrainH } from './terrain.js';   // a cycle: used at run time only
import { streetTags } from './street-tags.js';
import { walkSlab } from './walkgrid.js';

/* ---------- Daugavas iela under the north end of Vienības tilts ----------
   At the bridge Daugavas iela splits: one carriageway climbs onto the dam to the teardrop junction at the end of the
   bridge, the other (OSM way of 306 m along the bank) runs on below and passes under the last span of the bridge in a
   concrete box, one lane wide between hatched margins, 3.9 m high (the sign on the beam). Along it gabion walls hold
   the dam on one side and the bank towards the river on the other, with grass slopes above them (Google Street View,
   April 2024). The terrain model (20 m grid) had the end of the bridge at 3.9 m over Vienības laukums, 2 m below the
   junction it leads to, and the street at the height of the deck, so the street ran into the embankment of the bridge.
   Here:
   - the bridge ends at the height of the junction, read 10 m past its end on its axis;
   - the street has its own profile: straight from one end of the way to the other, under the bridge 5 m below the
     deck (3.9 m clear under a beam of 1.1 m), no steeper than 4.5 %, the corners rounded; west of the bridge, while it
     runs beside the upper carriageway, it keeps to the ground and goes down from there at 5.5 %;
   - a fine patch of the terrain (1 m, src/world/terrain.js) lays it out: the street level across its carriageway and
     sidewalk, gabions of 1.8 m on the dam side and 0.8 m towards the river with slopes of 1 : 1.5 above them, the end of
     the bridge on a level of its own; under the bridge the box is concrete, the embankment of the bridge open over it.
   Frame of the street: s along the way from its west end, d across it (positive towards the river). */
const UP = { ok: false, L: 0, X: null, Z: null, TX: null, TZ: null, h: null, w: null, nw: null, gab: null, sc: 0, sbC: 0, gap: [0, 0], D1: 0, h0: 0, NW: 4.3, SW: 4.3, bb: [0, 0, 0, 0] };
const STEP = 2;
// the step of the fine patch of the terrain; the street's level goes on MG under the faces of the gabions and the walls,
// the gabions are TW deep under a flat top (upPatch)
const PS = 0.5, MG = 0.75, TW = 1.5;
// west of the bridge, where the street leaves the upper carriageway: its grade; the least it keeps on the side of the dam
// (its half width of 3.2 m and the kerb); from the axis of the upper one to its edge and the kerb there
const GW = 0.055, NW0 = 3.4, UPW = 5.9;
const WING = 3.5;   // how far the wall under the end of the deck runs on beside it, holding the level of the junction
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// the height of the bridge deck at s along it (above the reference, like terrainH), with the end raised to the junction
const upDeck = sb => UP.h0 + (UP.D1 - UP.h0) * Math.max(0, Math.min(1, sb / VB.L)) + vbY(sb);
// the nearest point of the street: s along it, d across (positive towards the river). A piece is STEP long, so one
// whose start lies farther than the best distance + STEP cannot be nearer: checked first, from the piece found last
// (the next point asked is mostly beside the last one), it spares the full test for nearly all of them — the patch
// asks this for each of its 225 000 nodes
let upHint = 0;
function upLocal(x, z) {
  const X = UP.X, Z = UP.Z, n = X.length;
  let bd = 1e9, bi = -1, bt = 0;
  const seg = i => { const x1 = X[i], z1 = Z[i], dx = X[i + 1] - x1, dz = Z[i + 1] - z1, l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t);
    if (d < bd || d === bd && i < bi) { bd = d; bi = i; bt = t; } };   // the first of equals, as a plain scan from the start
  seg(Math.min(upHint, n - 2));
  for (let i = 0; i < n - 1; i++) { const ex = x - X[i], ez = z - Z[i], r = bd + STEP; if (ex * ex + ez * ez > r * r) continue; seg(i); }
  upHint = bi;
  const x1 = X[bi], z1 = Z[bi], dx = X[bi + 1] - x1, dz = Z[bi + 1] - z1, px = x1 + dx * bt, pz = z1 + dz * bt;
  return [Math.min((bi + bt) * STEP, UP.L), ((x - px) * -dz + (z - pz) * dx) / (Math.sqrt(dx * dx + dz * dz) || 1e-9)];
}
const upW = s => { const k = Math.max(0, Math.min(UP.w.length - 1.001, s / STEP)), i = Math.floor(k), f = k - i; return UP.w[i] + (UP.w[Math.min(UP.w.length - 1, i + 1)] - UP.w[i]) * f; };
const upNW = s => { const k = Math.max(0, Math.min(UP.nw.length - 1.001, s / STEP)), i = Math.floor(k), f = k - i; return UP.nw[i] + (UP.nw[Math.min(UP.nw.length - 1, i + 1)] - UP.nw[i]) * f; };
const upH = s => { const k = Math.max(0, Math.min(UP.h.length - 1.001, s / STEP)), i = Math.floor(k), f = k - i; return UP.h[i] + (UP.h[Math.min(UP.h.length - 1, i + 1)] - UP.h[i]) * f; };

/* Called by terrainInit once the grid is final (terrainH without a patch yet): the profile and the patch, or null. */
function upPatch() {
  const N = C.names.indexOf('Daugavas iela'); if (N < 0) return null;
  // the way that passes under the end of the bridge: it crosses the axis of the bridge within 25 m of its end
  let way = null, cross = null;
  for (const l of C.l) { if (l[1] !== N || l[0] > 3 || l[3]) continue; const p = dec(l[2]), n = p.length >> 1; let cum = 0;
    for (let i = 0; i < n - 1; i++) { const [s1, d1] = vbLocal(p[2 * i], p[2 * i + 1]), [s2, d2] = vbLocal(p[2 * i + 2], p[2 * i + 3]), sl = Math.hypot(p[2 * i + 2] - p[2 * i], p[2 * i + 3] - p[2 * i + 1]);
      if (Math.sign(d1) !== Math.sign(d2)) { const t = d1 / (d1 - d2), sb = s1 + (s2 - s1) * t; if (sb > VB.L - 25 && sb < VB.L) { way = p; cross = { s: cum + t * sl, sb }; } }
      cum += sl; } }
  if (!way) return null;
  // resampled every 2 m: points and tangents
  const n = way.length >> 1, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(way[2 * i] - way[2 * i - 2], way[2 * i + 1] - way[2 * i - 1]));
  const L = cum[n - 1], M = Math.floor(L / STEP) + 1, X = new Float32Array(M), Z = new Float32Array(M), TX = new Float32Array(M), TZ = new Float32Array(M);
  let sg = 0; for (let k = 0; k < M; k++) { const sv = Math.min(L, k * STEP); while (sg < n - 2 && cum[sg + 1] < sv) sg++; const sl = Math.max(1e-6, cum[sg + 1] - cum[sg]), t = (sv - cum[sg]) / sl;
    X[k] = way[2 * sg] + (way[2 * sg + 2] - way[2 * sg]) * t; Z[k] = way[2 * sg + 1] + (way[2 * sg + 3] - way[2 * sg + 1]) * t; TX[k] = (way[2 * sg + 2] - way[2 * sg]) / sl; TZ[k] = (way[2 * sg + 3] - way[2 * sg + 1]) / sl; }
  Object.assign(UP, { L: (M - 1) * STEP, X, Z, TX, TZ, sc: cross.s, sbC: cross.sb });
  // the deck: from the Grīva end to the height of the junction 10 m past the north end; the gap under it over the street
  const [ex, , ez] = vbP(VB.L + 10, 0, 0); UP.h0 = terrainH(VB.A[0], VB.A[1]); UP.D1 = terrainH(ex, ez);
  const k0 = Math.round(UP.sc / STEP), cosA = Math.abs(VB.T[0] * -TZ[k0] + VB.T[1] * TX[k0]) || 1;   // the street's normal along the bridge axis
  UP.gap = [UP.sbC - UP.SW / cosA, UP.sbC + UP.NW / cosA];
  let Uc = 1e9; for (let sb = UP.gap[0]; sb <= UP.gap[1]; sb += 0.5) Uc = Math.min(Uc, upDeck(sb) - 5.0);
  // the profile: straight between the heights at the ends, under the deck 5 m below it, 4.5 % at most, corners rounded
  const g0 = terrainH(X[0], Z[0]), g1 = terrainH(X[M - 1], Z[M - 1]), U = [];
  for (let k = 0; k < M; k++) { const s = k * STEP; let u = g0 + (g1 - g0) * s / UP.L; if (Math.abs(s - UP.sc) <= VB.HW + 1.5) u = Math.min(u, Uc); U.push(u); }
  /* West of the bridge it keeps to the ground it runs on beside the upper carriageway and goes down only as late as GW
     lets it: the straight line lay 0.4 m under that ground from the start, and the patch dug the street down, with its
     gabion, where the two carriageways still touch */
  const kb = Math.round((UP.sc - 40) / STEP), raw = U.map((_, k) => terrainH(X[k], Z[k]));
  for (let k = 0; k < kb; k++) { const w = Math.min(4, k); let t = 0; for (let j = -w; j <= w; j++) t += raw[k + j]; U[k] = t / (2 * w + 1); }
  const G = 0.045 * STEP; let h = U.map((_, k) => { let m = 1e9; for (let j = 0; j < M; j++) m = Math.min(m, U[j] + (k < j ? GW * STEP : G) * Math.abs(k - j)); return m; });
  h = h.map((_, k) => { const w = Math.min(7, k, M - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += h[k + j]; return Math.min(U[k], t / (2 * w + 1)); });
  UP.h = Float32Array.from(h);
  /* Where the street runs beside another carriageway at about its level (near its ends it leaves Daugavas iela on the dam
     and joins it again, the two axes 6-12 m apart), the two are one paved surface: no gabion between them, the terrain
     left as it is. The patch takes hold as the other axis moves away past NW + 8 m (beyond the edge of a two-lane carriageway),
     within 6 m more, or as the street sinks below it by 1 to 2 m (west of the bridge it dives 5 m below the deck). Without this, the
     gabion on the dam side and its wall stood across the left lane of the dam carriageway for some 100 m west of the
     bridge, a strip and an invisible wall in the street. Roads well above or below (the ramps of the junction) keep it. */
  const oth = []; for (const l of C.l) { if (l[0] > 5 || l[3]) continue; const p = dec(l[2]); if (p === way || p.length === way.length && p.every((v, i) => v === way[i])) continue; oth.push(p); }
  /* West of the bridge (k < kb) the upper carriageway is the higher one by up to 2 m, and it moves away slowly. The gabion
     stands clear of it: from the edge of the upper one its top (TW), then its face, the street below keeping NW0. It begins
     where there is room for that (UP.gab); before, the slope between the two edges takes the whole drop. Its face stood
     at the edge of the upper one, the top and the slope behind it in the lane: a strip across the street, an invisible
     wall, and the asphalt over that slope up to 1 m under the ground (55.8675, 26.5117). */
  UP.w = new Float32Array(M); UP.nw = new Float32Array(M).fill(UP.NW); UP.gab = new Uint8Array(M).fill(1); const gap = new Float32Array(M).fill(1e9);
  for (let k = 0; k < M; k++) { let bd = 1e9, bx = 0, bz = 0, nw = UP.NW;
    for (const p of oth) for (let i = 0; i + 3 < p.length; i += 2) { const x1 = p[i], z1 = p[i + 1], dx = p[i + 2] - x1, dz = p[i + 3] - z1; if (Math.min(Math.abs(x1 - X[k]), Math.abs(x1 + dx - X[k])) > 60 + Math.abs(dx)) continue;
      const l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((X[k] - x1) * dx + (Z[k] - z1) * dz) / l2)), px = x1 + dx * t, pz = z1 + dz * t, d = Math.hypot(X[k] - px, Z[k] - pz); if (d < bd) { bd = d; bx = px; bz = pz; }
      /* the gabion on the dam side stands at the edge of another carriageway at the level of the street (half width
         5.5 m) where that comes nearer than NW: it stood up to 1.5 m into its lane, a strip and an invisible wall across
         the street; the lane below keeps 2.7 m. Not for the roads of the junction 5 m above, which start at the end of the
         deck 6 m from the axis: there the street lost its north edge under the bridge, and its kerb, edge line and hatching
         climbed the step to the deck (a kerb hanging down by the box, white wedges through the end of the deck) */
      if (d - 5.8 < UP.NW) nw = Math.min(nw, UP.NW - (UP.NW - Math.max(2.7, d - 5.8)) * (1 - fss(Math.abs(terrainH(px, pz) - h[k]) - 1))); }
    UP.w[k] = bd < 30 ? Math.max(fss((bd - UP.NW - 8) / 6), fss(Math.abs(terrainH(bx, bz) - h[k]) - 1)) : 1;
    UP.nw[k] = nw;
    if (k < kb) { gap[k] = bd - UPW; UP.w[k] = fss((gap[k] - 3.1) / 1.8); UP.gab[k] = gap[k] >= NW0 + TW ? 1 : 0; UP.nw[k] = Math.max(NW0, Math.min(UP.NW, gap[k] - TW)); } }
  // the carriageways round the west part: the gabion's slope does not reach under them
  // (only their pieces by the patch: with those of the whole city its nodes took 4 to 5 s, a tenth of the loading)
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < M; k++) { x0 = Math.min(x0, X[k]); x1 = Math.max(x1, X[k]); z0 = Math.min(z0, Z[k]); z1 = Math.max(z1, Z[k]); }
  x0 = Math.floor(x0 - 25); z0 = Math.floor(z0 - 25); x1 = Math.ceil(x1 + 25); z1 = Math.ceil(z1 + 25);
  const near = []; for (const p of oth) { const tg = streetTags(p), hw = tg && tg.oneway ? 3 : UPW;
    for (let i = 0; i + 3 < p.length; i += 2) if (Math.min(p[i], p[i + 2]) < x1 + hw && Math.max(p[i], p[i + 2]) > x0 - hw && Math.min(p[i + 1], p[i + 3]) < z1 + hw && Math.max(p[i + 1], p[i + 3]) > z0 - hw) near.push([p[i], p[i + 1], p[i + 2] - p[i], p[i + 3] - p[i + 1], hw]); }
  const onOther = (x, z) => { for (const [ax, az, dx, dz, hw] of near) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < hw) return true; } return false; };
  /* the patch: a 0.5 m grid over the street and 25 m round it. Between its nodes the ground is bilinear, so a step drawn
     on it is a ramp as wide as a cell is across the step: on the 1 m grid up to 1.3 m. The street kept the edge of its
     level only up to the faces of the gabions and the walls of the box, and the ground in front of them rose by half the
     step (up to 2.5 m under the end of the deck): grass in saw teeth at the foot of the walls, the kerb and the hatching
     of the street climbing them. Now the street keeps its level MG on under the faces, the gabion a flat top TW deep
     (the slope begins behind it), so the ramp of 0.7 m between them is hidden in the gabion under its top and in the
     walls of the box. */
  const nx = Math.round((x1 - x0) / PS) + 1, nz = Math.round((z1 - z0) / PS) + 1, d = new Float32Array(nx * nz); UP.bb = [x0, z0, x1, z1]; UP.ok = true;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * PS, z = z0 + j * PS, H = terrainH(x, z), [s, dd] = upLocal(x, z), [sb, db] = vbLocal(x, z), adb = Math.abs(db);
    // the end of the bridge on the level of the junction, north of the street, fading out 25 m past it and 10 m beside it
    const wp = sb >= UP.gap[1] - 0.5 && sb <= VB.L + 25 && adb <= VB.HW + 12 ? (sb <= VB.L + 6 ? 1 : 1 - fss((sb - VB.L - 6) / 19)) * (adb <= VB.HW + 3 ? 1 : 1 - fss((adb - VB.HW - 3) / 10)) : 0;
    // At the deck joint the west edge of the fork rises above the deck. Bring the high
    // side down to the same seat as the low side, fading back to the bank outside the span.
    const seat = wp && H > UP.D1 ? 1 - fss(Math.max(sb - VB.L, adb - VB.HW, 0) / 6) : wp;
    const He = H + (UP.D1 - H) * seat;
    const wE = s <= 0 || s >= UP.L ? 0 : fss(Math.min(s, UP.L - s) / 10) * upW(s), hs = upH(s), under = (sb > VB.L - 40 && sb < VB.L + 0.5 && adb <= VB.HW + 0.5) || (sb >= UP.gap[1] - 0.5 && sb <= VB.L + 15 && adb <= VB.HW + WING);
    // (the end of the bridge and the start of the ramps beyond it keep the level of the junction up to the wall of the box:
    // the gabion and its slope had cut it by up to a metre just past the end of the deck, which then stood in the air)
    let t;
    const nw = upNW(s), kn = Math.min(M - 1, Math.round(s / STEP)), gab = UP.gab[kn];
    if (dd >= -nw - (gab ? MG : 0) && dd <= UP.SW + MG) t = hs;   // the street, level across, and on under the faces of the gabions and walls
    else if (dd < 0 && !gab) t = hs + (He - hs) * Math.min(1, (-nw - dd) / Math.max(0.8, gap[kn] - nw));   // no room for a gabion yet: the slope up to the edge of the upper carriageway
    else if (dd < 0 && kn < kb && onOther(x, z)) t = He;
    else { const e = dd < 0 ? -nw - dd : dd - UP.SW; t = under ? He : Math.min(He, hs + (dd < 0 ? 1.8 : 0.8) + Math.max(0, e - TW) / 1.5);   // gabion and slope above it; under the bridge its walls
      // past the end of the wing the level of the junction comes down 1 : 1.5 to the slope over the gabion, which holds it
      // at the street: it dropped there in a cliff of 3 m, a face of grass across the slope beside the box
      if (!under && dd < 0 && wp > 0) t = Math.max(t, Math.min(He, He - (adb - VB.HW - WING) / 1.5)); }
    d[j * nx + i] = (He - H) + (t - He) * wE;
  }
  // top: the depth grid hugs the ground here too (src/world/ground.js); mt: the ground cut down to triangles of 0.5 m by
  // the steps (1.5 m in the other patches: a triangle that big ran from the street up the step in front of the faces)
  return { x0, z0, s: PS, nx, nz, d, top: true, mt: PS };
}

/* Things under the bridge: on the street in the box, not on the deck. A walker by the height it stands at (below the
   deck by 2 m or more), a vehicle by its heading (along the street); with neither, on the deck. */
function upUnder(x, z, dx = 0, dz = 0, prev = null) {
  if (!UP.ok) return false;
  // The open spans also cross dry bank between the river and the box. Keep wheels and feet
  // below the deck there, even when they have already left the water.
  const [sb, db] = vbLocal(x, z); if (sb < VB.SW[0] || sb > UP.gap[1] + 0.5 || Math.abs(db) > VB.HW + 1) return false;
  if (prev !== null) return prev < upDeck(sb) - 2;
  if (sb < UP.gap[0] - 0.5) return false;
  const l = Math.hypot(dx, dz); if (!l) return false;
  const k = Math.max(0, Math.min(UP.X.length - 1, Math.round(UP.sc / STEP))); return Math.abs((dx * UP.TX[k] + dz * UP.TZ[k]) / l) > 0.7;
}
// a walker under the open spans or by the box over the street and its wings, 2 m or more below the
// deck (feet = the height he stands at). COL walls of tag 1 (rails of the deck) do not stop him, tag 2 (the walls of the
// box) stop only him
function upLow(x, z, feet) {
  if (!UP.ok) return false;
  const [sb, db] = vbLocal(x, z); if (sb < VB.SW[0] - 3 || sb > VB.L + 3 || Math.abs(db) > VB.HW + 4) return false;
  return feet < upDeck(Math.min(sb, VB.L)) - 2;
}
// the stretch of the bridge's embankment left open over the street (lmVienibas leaves out its slopes there)
const upGap = s => UP.ok && s > UP.gap[0] && s < UP.gap[1];
// no street lamp in the box or by its mouths (a pole of 8 m stood through the deck)
const upNoLamp = (x, z) => { if (!UP.ok) return false; const [sb, db] = vbLocal(x, z); return sb > UP.gap[0] - 3 && sb < VB.L + 3 && Math.abs(db) < VB.HW + 3; };
// no tree on the street, its gabions and slopes, nor in the box
function upNoTree(x, z) { if (!UP.ok || x < UP.bb[0] || x > UP.bb[2] || z < UP.bb[1] || z > UP.bb[3]) return false; const [s, d] = upLocal(x, z); return s > 0 && s < UP.L && d > -UP.NW - 6 && d < UP.SW + 3; }

/* A top over the step of the patch (a gabion's, a wing's of the box) is what one stands on there, not the ground in the
   step under it: corners [x, y, z], y(x, z) the height of the top. */
const capSlab = (P, y) => walkSlab(P.flatMap(p => [p[0], p[2]]), (x, z) => y(x, z) - terrainH(x, z));

/* Draws the box under the bridge, the gabions along the street, guard rails above the drops, the clearance signs. */
function lmUnderpass(K) {
  if (!UP.ok) return;
  const G = K.plain, W2 = K.walls[2], CONC = hb('#bdb9b0'), CONC2 = hb('#a8a399'), GAB = [126, 121, 112], WIRE = hb('#6f7272'), RAIL = hb('#b9bec1'), POST = hb('#8f9497');
  STATE.GBC = (x, y, z) => -terrainH(x, z);   // heights given above the reference
  const at = (s, d, y) => { const k = Math.max(0, Math.min(UP.X.length - 1, Math.round(s / STEP))); return [UP.X[k] - UP.TZ[k] * d + UP.TX[k] * (s - k * STEP), y, UP.Z[k] + UP.TX[k] * d + UP.TZ[k] * (s - k * STEP)]; };
  const gnd = (s, d) => { const [x, , z] = at(s, d, 0); return terrainH(x, z); };
  const nrm = (s, sg) => { const k = Math.max(0, Math.min(UP.X.length - 1, Math.round(s / STEP))); return [-UP.TZ[k] * sg, 0, UP.TX[k] * sg]; };
  const inBox = (s, d) => { const [x, , z] = at(s, d, 0), [sb, db] = vbLocal(x, z); return sb > VB.L - 40 && sb < VB.L + 0.5 && Math.abs(db) <= VB.HW + (d < 0 ? WING : 0.6); };   // the wall under the end of the bridge has wings
  // ---- gabions: baskets of stones in a wire mesh, TW deep, from the street (or the ground) up to the ground (or the street)
  for (const [dE, sg] of [[s => -upNW(s), -1], [() => UP.SW, 1]]) {
    for (let s0 = 6; s0 < UP.L - 6; s0 += STEP) {
      // a piece that runs into the box ends where the box begins: the gabion takes over from the wing of its wall with no gap
      let s = s0, s2 = Math.min(UP.L - 6, s0 + STEP); const i0 = inBox(s, dE(s)), i1 = inBox(s2, dE(s2));
      if (i0 && i1) continue;
      if (i0 !== i1) { let lo = s, hi = s2; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (inBox(m, dE(m)) === i0) lo = m; else hi = m; } if (i0) s = hi; else s2 = lo; }
      if (s2 - s < 0.05) continue;
      const a = gnd(s, dE(s) - sg * 0.1), b = gnd(s2, dE(s2) - sg * 0.1);   // the street as the patch laid it
      const ga = gnd(s, dE(s) + sg * (TW + 0.1)), gb = gnd(s2, dE(s2) + sg * (TW + 0.1));   // the ground behind the top (in front of that the patch steps up)
      if (sg < 0 && !(UP.gab[Math.floor(s / STEP)] && UP.gab[Math.min(UP.gab.length - 1, Math.ceil(s2 / STEP))])) continue;
      const lo0 = Math.min(a, ga) - 0.2, lo1 = Math.min(b, gb) - 0.2, hi0 = Math.max(a, ga) + 0.1, hi1 = Math.max(b, gb) + 0.1;
      if (hi0 - lo0 < 0.55 && hi1 - lo1 < 0.55) continue;
      const fi = [at(s, dE(s), lo0), at(s2, dE(s2), lo1), at(s2, dE(s2), hi1), at(s, dE(s), hi0)], n = nrm(s, -sg);   // the face towards the street
      W2.q(fi[0], fi[1], fi[2], fi[3], n, [s / 0.9, lo0 / 0.9, s2 / 0.9, lo1 / 0.9, s2 / 0.9, hi1 / 0.9, s / 0.9, hi0 / 0.9], GAB);
      polyA(G, [at(s, dE(s), hi0), at(s2, dE(s2), hi1), at(s2, dE(s2) + sg * TW, hi1), at(s, dE(s) + sg * TW, hi0)], sh(hb('#8a857b'), 1.05), 0, 1, 0);   // the top, over the step of the patch
      capSlab([at(s, dE(s), 0), at(s2, dE(s2), 0), at(s2, dE(s2) + sg * TW, 0), at(s, dE(s) + sg * TW, 0)], (x, z) => hi0 + (hi1 - hi0) * Math.max(0, Math.min(1, (upLocal(x, z)[0] - s) / (s2 - s || 1))));
      for (const y of [1, 2]) if (lo0 + y < hi0 - 0.05) lmBar(G, at(s, dE(s) - sg * 0.02, lo0 + y), at(s2, dE(s2) - sg * 0.02, lo1 + y), 0.02, WIRE);   // the baskets, a metre high
      lmBar(G, at(s, dE(s) - sg * 0.02, lo0 + 0.2), at(s, dE(s) - sg * 0.02, hi0), 0.02, WIRE);
      const [ax, , az] = at(s, dE(s) + sg * 0.3, 0), [bx, , bz] = at(s2, dE(s2) + sg * 0.3, 0); COL.add(ax, az, bx, bz, 0.3, 0);
      // a guard rail on the street where the ground falls away beyond the gabion
      if (sg > 0 && ga < a - 0.6 && gb < b - 0.6) { const r0 = at(s, dE(s) - 0.25, 0), r1 = at(s2, dE(s2) - 0.25, 0);
        lmBar(G, [r0[0], a + 0.55, r0[2]], [r1[0], b + 0.55, r1[2]], 0.12, RAIL); lmBar(G, [r0[0], a, r0[2]], [r0[0], a + 0.6, r0[2]], 0.09, POST); }
    }
  }
  // ---- the box under the bridge: concrete walls along the street up to the beam, the soffit and the beams of the span
  const [g0, g1] = UP.gap, deckP = (sb, db, y) => vbP(sb, db, y);
  for (const [sb, sg] of [[g0, -1], [g1, 1]]) {   // g0: the wall towards the river (facing north), g1: under the end of the bridge (facing south)
    const top = sb2 => upDeck(sb2) - 1.1, n = [VB.T[0] * -sg, 0, VB.T[1] * -sg];
    const wd = VB.HW + (sg > 0 ? WING : 0.5), gnd2 = (db) => { const Q = deckP(sb + sg * (TW + 0.1), db, 0); return terrainH(Q[0], Q[2]) + 0.1; };   // under the end of the bridge with wings beside it, up to the ground behind the step of the patch
    for (let db = -wd; db < wd - 1e-6; db += 1) { const d2 = Math.min(wd, db + 1), A = deckP(sb, db, 0), B = deckP(sb, d2, 0);
      const ra = upH(upLocal(A[0], A[2])[0]) - 0.2, rb = upH(upLocal(B[0], B[2])[0]) - 0.2, ta = Math.abs(db) <= VB.HW ? top(sb) : gnd2(db), tb = Math.abs(d2) <= VB.HW ? top(sb) : gnd2(d2);
      polyA(G, [[A[0], ra, A[2]], [B[0], rb, B[2]], [B[0], Math.max(rb, tb), B[2]], [A[0], Math.max(ra, ta), A[2]]], sh(CONC, sg > 0 ? 0.97 : 1), n[0], 0, n[2]);
      COL.add(A[0], A[2], B[0], B[2], 0.2, 2); }   // tag 2: a wall under the deck, no obstacle for one walking on it
    // the wings beside the deck on the side of the junction: a top TW deep over the step of the patch behind them (a groove
    // in the grass there)
    if (sg > 0) for (const sd of [-1, 1]) for (let u = VB.HW; u < wd - 1e-6; u += 1) { const u2 = Math.min(wd, u + 1), ya = gnd2(sd * u), yb = gnd2(sd * u2), P = deckP(sb, sd * u, 0);
      if (ya < upH(upLocal(P[0], P[2])[0]) + 0.5) continue;
      polyA(G, [deckP(sb, sd * u, ya), deckP(sb, sd * u2, yb), deckP(sb + sg * TW, sd * u2, yb), deckP(sb + sg * TW, sd * u, ya)], sh(CONC, 0.93), 0, 1, 0);
      capSlab([deckP(sb, sd * u, 0), deckP(sb, sd * u2, 0), deckP(sb + sg * TW, sd * u2, 0), deckP(sb + sg * TW, sd * u, 0)], (x, z) => ya + (yb - ya) * Math.max(0, Math.min(1, (Math.abs(vbLocal(x, z)[1]) - u) / (u2 - u))));
    }
    const A = deckP(sb, -VB.HW - 0.5, 0), B = deckP(sb, VB.HW + 0.5, 0), c0 = deckP(sb - sg * 0.6, -VB.HW - 0.5, 0), c1 = deckP(sb - sg * 0.6, VB.HW + 0.5, 0), y = top(sb);   // a ledge under the beam
    polyA(G, [[A[0], y, A[2]], [B[0], y, B[2]], [c1[0], y, c1[2]], [c0[0], y, c0[2]]], CONC2, 0, -1, 0);
  }
  // the end of the bridge rests on the box: the top of its wall carries on at the level of the junction under the end of
  // the deck. The height grid cannot hold the step of 5 m at the wall, the ground under the last metre of the deck fell
  // with it, and from the junction one looked under the end of the deck into the street below ("a see-through approach")
  { const wd = VB.HW - 0.05, y0 = upDeck(g1) - 0.06, y1 = upDeck(VB.L) - 0.06;
    polyA(G, [deckP(g1, -wd, y0), deckP(g1, wd, y0), deckP(VB.L, wd, y1), deckP(VB.L, -wd, y1)], sh(CONC, 0.9), 0, 1, 0);
    polyA(G, [deckP(g1, -wd, upDeck(g1) - 1.1), deckP(g1, wd, upDeck(g1) - 1.1), deckP(g1, wd, y0), deckP(g1, -wd, y0)], sh(CONC, 0.97), -VB.T[0], 0, -VB.T[1]); }
  // the soffit 0.75 m under the deck, the face of the beam under the cornice on both sides, five precast beams between the edge beams
  for (let sb = g0; sb < g1 - 1e-6; sb += 1) { const s2 = Math.min(g1, sb + 1);
    polyA(G, [deckP(sb, -VB.HW, upDeck(sb) - 0.75), deckP(s2, -VB.HW, upDeck(s2) - 0.75), deckP(s2, VB.HW, upDeck(s2) - 0.75), deckP(sb, VB.HW, upDeck(sb) - 0.75)], sh(CONC2, 0.85), 0, -1, 0);
    for (const sg of [-1, 1]) polyA(G, [deckP(sb, sg * 7.25, upDeck(sb) - 1.1), deckP(s2, sg * 7.25, upDeck(s2) - 1.1), deckP(s2, sg * 7.25, upDeck(s2) - 0.8), deckP(sb, sg * 7.25, upDeck(sb) - 0.8)], sh(CONC, 0.92), VB.N[0] * sg, 0, VB.N[1] * sg);
    for (const db of [-4.6, -2.3, 0, 2.3, 4.6]) for (const sg of [-1, 1]) {
      const e = db + sg * 0.45; polyA(G, [deckP(sb, e, upDeck(sb) - 1.1), deckP(s2, e, upDeck(s2) - 1.1), deckP(s2, e, upDeck(s2) - 0.75), deckP(sb, e, upDeck(sb) - 0.75)], sh(CONC2, 0.8), VB.N[0] * sg, 0, VB.N[1] * sg); }
    for (const db of [-4.6, -2.3, 0, 2.3, 4.6]) polyA(G, [deckP(sb, db - 0.45, upDeck(sb) - 1.1), deckP(s2, db - 0.45, upDeck(s2) - 1.1), deckP(s2, db + 0.45, upDeck(s2) - 1.1), deckP(sb, db + 0.45, upDeck(sb) - 1.1)], sh(CONC2, 0.75), 0, -1, 0);
  }
  for (const sg of [-1, 1]) {   // the edge beams under the cornices: their underside and inner face
    polyA(G, [deckP(g0, sg * 6.6, upDeck(g0) - 1.1), deckP(g1, sg * 6.6, upDeck(g1) - 1.1), deckP(g1, sg * 7.25, upDeck(g1) - 1.1), deckP(g0, sg * 7.25, upDeck(g0) - 1.1)], CONC2, 0, -1, 0);
    polyA(G, [deckP(g0, sg * 6.6, upDeck(g0) - 1.1), deckP(g1, sg * 6.6, upDeck(g1) - 1.1), deckP(g1, sg * 6.6, upDeck(g1) - 0.75), deckP(g0, sg * 6.6, upDeck(g0) - 0.75)], sh(CONC2, 0.85), -VB.N[0] * sg, 0, -VB.N[1] * sg); }
  // ---- the clearance sign on the beam over the lane on both faces: a red ring on white, "3,9 m" in black
  const sbS = UP.sbC + 0.6;
  for (const sg of [-1, 1]) {
    const c = deckP(sbS, sg * 7.3, upDeck(sbS) - 0.55), ux = VB.T[0], uz = VB.T[1], n = [VB.N[0] * sg, 0, VB.N[1] * sg], Pt = (u, v, off = 0) => [c[0] + ux * u + n[0] * off, c[1] + v, c[2] + uz * u + n[2] * off];
    for (const [r, col, off] of [[0.34, hb('#c8202a'), 0.01], [0.26, hb('#f2f0ea'), 0.02]]) for (let k = 0; k < 16; k++) { const a0 = k / 16 * 2 * Math.PI, a1 = (k + 1) / 16 * 2 * Math.PI; polyA(G, [Pt(0, 0, off), Pt(Math.cos(a0) * r, Math.sin(a0) * r, off), Pt(Math.cos(a1) * r, Math.sin(a1) * r, off)], col, n[0], 0, n[2]); }
    const seg = (u0, v0, u1, v1) => lmBar(G, Pt(u0 * sg, v0, 0.04), Pt(u1 * sg, v1, 0.04), 0.022, hb('#1c1c1c'));
    // "3": three bars and the right side; ",": a dot; "9": a loop and the right side
    seg(-0.17, 0.09, -0.07, 0.09); seg(-0.17, 0, -0.07, 0); seg(-0.17, -0.09, -0.07, -0.09); seg(-0.07, 0.09, -0.07, -0.09);
    seg(-0.03, -0.1, -0.03, -0.07);
    seg(0.01, 0.09, 0.11, 0.09); seg(0.01, 0, 0.11, 0); seg(0.01, -0.09, 0.11, -0.09); seg(0.01, 0.09, 0.01, 0); seg(0.11, 0.09, 0.11, -0.09);
  }
  STATE.GBC = null;
}

export { UP, lmUnderpass, upDeck, upGap, upLow, upNoLamp, upNoTree, upPatch, upUnder };
