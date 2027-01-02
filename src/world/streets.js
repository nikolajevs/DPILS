import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { maker } from '../core/made.mjs';
import { fineOf, geoIn, geoOut, snap, snapGeo } from '../core/ready.js';
import { due, pause } from '../core/pause.js';
import { CARROAD, TRAMGRID } from '../transit/transit.js';
import { fortBridgeLine, fortSkipLine, fortYardLine } from '../fortress/index.js';
import { gfSkipLine } from '../landmarks/griva-fortress.js';
import { worksLinesDone, worksSkipLine } from '../landmarks/industry.js';
import { airOnLine } from '../landmarks/air-bridge.js';
import { yardBridgeOnLine } from '../landmarks/station-bridge.js';
import { gubOnLine } from '../landmarks/gubisce.js';
import { deckOver, jnFix, jnOf } from '../landmarks/junction.js';
import { spwTrackLine } from '../landmarks/speedway.js';
import { VR_CAPS, vrTramPaved, vrTrim } from '../landmarks/vienibas-paving.js';
import { prPaths, prWalk } from '../landmarks/parades-street.mjs';
import { PAVER, dpWalk } from '../landmarks/dubrovin-plan.mjs';
import { saSplit, saWalk } from '../landmarks/saules-street.mjs';
import { CROSSINGS as CROSSINGS_LAC, lcLine, lcSplit, lcWalk } from '../landmarks/lacplesa-street.mjs';
import { vkPaths, vkWalk } from '../landmarks/valkas-street.mjs';
import { imNoLamp, imPaths, imWalk } from '../landmarks/imantas-street.mjs';
import { CROSSINGS as CROSSINGS_KVA, kvPaths, kvWalk } from '../landmarks/valdemara-street.mjs';
import { CROSSINGS as CROSSINGS_STA, stNoLamp, stPaths, stStrokes, stWalk } from '../landmarks/stacijas-street.mjs';
import { CROSSINGS as CROSSINGS_VNB, vnNoLamp, vnPaths, vnStrokes, vnWalk } from '../landmarks/vienibas-street.mjs';
import { CROSSINGS as CROSSINGS_SMI, smNoLamp, smPaths, smStrokes, smWalk } from '../landmarks/smilsu-street.mjs';
import { CROSSINGS as CROSSINGS_KAU, kuNoLamp, kuPaths, kuStrokes, kuWalk } from '../landmarks/kaunas-street.mjs';
import { CROSSINGS as CROSSINGS_JAT, jnNoLamp, jnPaths, jnStrokes, jnWalk } from '../landmarks/jatnieku-street.mjs';
import { CROSSINGS as CROSSINGS_VAR, vaNoLamp, vaPaths, vaStrokes, vaWalk } from '../landmarks/varsavas-street.mjs';
import { CROSSINGS as CROSSINGS_JEL, jeNoLamp, jePaths, jeStrokes, jeWalk } from '../landmarks/jelgavas-street.mjs';
import { CROSSINGS as CROSSINGS_PIE, pkNoLamp, pkPaths, pkStrokes, pkWalk } from '../landmarks/piekrastes-street.mjs';
import { CROSSINGS as CROSSINGS_CIE, ctNoLamp, ctPaths, ctStrokes, ctWalk } from '../landmarks/cietoksna-street.mjs';
import { CROSSINGS as CROSSINGS_SPO, spNoLamp, spPaths, spStrokes, spWalk } from '../landmarks/sporta-street.mjs';
import { CROSSINGS as CROSSINGS_KAN, kaNoLamp, kaPaths, kaStrokes, kaWalk } from '../landmarks/kandavas-street.mjs';
import { CROSSINGS as CROSSINGS_VIE, viNoLamp, viPaths, viStrokes, viWalk } from '../landmarks/viestura-street.mjs';
import { RG_CAPS, rgNear, rgNoLamp, rgPaved } from '../landmarks/rigas-street.mjs';
import { FORT_CAPS } from '../fortress/fort-circle.mjs';
import { ovComp, ovDensify, ovPrep, ovRoadHW, ovTouches } from './overpass.js';
import { smBridge, smOnLine, smRamp } from './smilsu-overpass.js';
import { VB, vbLocal, vbOnLine, vbP } from './bridge-vienibas.js';
import { onVidzemes, railUnderpass } from './rail-underpasses.js';
import { onDaugavas } from './underpass-rail.js';
import { karkluTrack } from './karklu-profile.mjs';
import { northTrack, northWalkJoint } from './vidzemes-north.mjs';
import { vidzemesWay } from './vidzemes-profile.mjs';
import { rbOnLine } from './bridge-railway.js';
import { rigasArchPath, rigasArchRoadComp } from './rigas-arch.js';
import { CROSSINGS, CROSSINGS_IMA, CROSSINGS_LAT, CROSSINGS_PAR, CROSSINGS_SAU, CROSSINGS_VAL } from './street-tags.js';
import { findRings, keepTags, ringFillet, tagsOf } from './roundabouts.js';
import { roundRoads } from './road-curves.mjs';
import { stillAxis } from './road-still.js';
import { arcBetween, arcPoints, cornerFan, crossing, pathOf } from './corner-arcs.mjs';
import { drawSmallBridges, joinDecks, lapEnds, smallDeck } from './small-bridges.js';
import { cutComp, cutTouches } from './cutting.js';
import { buildSignals } from './signals.js';
import { COL, LINES, M_ASPH, M_BALLAST, M_DIRT, M_MARK, M_PAVE, M_STREAM, M_WALK, M_WALK_ASPH, ROAD, STREAM, TRAMLINES, inWater, matPlain } from './data.js';
import { LINE } from './palette.js';
import { DUBROVIN, TERR, bridgeDeck, bridgeOf, densify, railEndH, terrainH } from './terrain.js';
import { wallSegment } from '../buildings/roofs.js';
import { WALL_TAG } from './climb-tags.mjs';
import { parkWallSkip } from './landmark-fences.mjs';
import { buildRoadSurf, roadHeightAt } from './road-surface.js';
import { SurfaceCuts } from './surface-cuts.mjs';
import { pondBridgeLine } from './olympic-pond.js';
import { groundSurf } from './ground.js';
import { WH, walkSlab as walkRing } from './walkgrid.js';
import { buildStreetWear, wearMat } from './streetwear.js';
import { roundTracks } from './track-curves.mjs';
import { layTracks } from './tracks.js';
import { KL, KerbB, PROF_N, kerbMaterial, kerbProfile, profileP } from './kerbs.js';
import { scene } from '../render/renderer.js';
import { GB, SegGrid, box, polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { area2, bbox, dec, hb, reversed, rnd, sh } from '../core/util.js';
import { C, HX, HY, NAMES, WL } from '../core/env.js';

/* ---------- streets, sidewalks, rails, bridges, walls ---------- */
/* The direction a ribbon along p (n points) runs at point i and the mitre that keeps its width there, into FR as
   [tx, tz, m]: the chord through the neighbouring points, square across the segment at the ends; at an end E gives
   (E[0] the first point, E[1] the last), the end is cut across E[k] and mitred like an inner point (a joint with the
   next line, see jointEnds in buildLines). */
const FR = [0, 0, 1];
function frame(p, i, n, E) {
  const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), e = E ? (i === 0 ? E[0] : i === n - 1 ? E[1] : null) : null;
  let tx, tz, m = 1;
  if (e) { tx = e[0]; tz = e[1]; } else { tx = p[2 * c] - p[2 * a]; tz = p[2 * c + 1] - p[2 * a + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; }
  if (e && e[2]) m = 1;   // e[2] is the stem's half-width at a fork, already measured square across it
  else if (e || (i > 0 && i < n - 1)) { const j = i > 0 ? i : 1, k = j - 1, sx = p[2 * j] - p[2 * k], sz = p[2 * j + 1] - p[2 * k + 1], sl = Math.hypot(sx, sz) || 1; m = 1 / Math.max(0.5, (sx * tx + sz * tz) / sl); }
  FR[0] = tx; FR[1] = tz; FR[2] = m; return FR;
}
/* The pattern of the paving of a street (its name) or of a path (by where it starts: the paths of a quarter are of one
   kind): the rounded stones, the bricks in courses or in herringbone, as they are met in the city */
function pavingOf(name, x, z) {
  if (NAMES[name] === 'Imantas iela') return LAY.BRICK;   // grey pavers in stretcher bond along the street (Mapillary 2020)
  const h = name >= 0 ? rnd(name, 71) : rnd(Math.floor(x / 350) * 211 + Math.floor(z / 350), 73);
  return h < 0.3 ? LAY.OLD : h < 0.62 ? LAY.BRICK : LAY.HERRING;
}
function ribbon(b, p, off, hw, col, y = 0, E = null) {
  const n = p.length >> 1; if (n < 2) return; const v0 = b.v; b.ensure(n * 2);
  const lay = b.paves === undefined ? -1 : b.paves < 0 ? pavingOf(-1, p[0], p[1]) : b.paves; let u = 0;
  for (let i = 0; i < n; i++) {
    const [tx, tz, m] = frame(p, i, n, E), nx = -tz, nz = tx;
    const a = b.vert(p[2 * i] + nx * (off - hw) * m, y, p[2 * i + 1] + nz * (off - hw) * m, 0, 1, 0, col);
    const c = b.vert(p[2 * i] + nx * (off + hw) * m, y, p[2 * i + 1] + nz * (off + hw) * m, 0, 1, 0, col);
    if (lay < 0) continue;
    if (i) u += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);   // the courses run along the path
    if (b.turned) { b.laid(a, 0, u, lay); b.laid(c, 2 * hw, u, lay); } else { b.laid(a, u, 0, lay); b.laid(c, u, 2 * hw, lay); }   // turned: across it
  }
  for (let i = 0; i < n - 1; i++) { const k = v0 + 2 * i; b.triUp(k, k + 1, k + 3); b.triUp(k, k + 3, k + 2); }
}
// like ribbon, between offsets A[i] and B[i] that change along the line
function ribbonV(b, p, A, B, col, E = null) {
  const n = p.length >> 1; if (n < 2) return; const v0 = b.v; b.ensure(n * 2);
  for (let i = 0; i < n; i++) {
    const [tx, tz, m] = frame(p, i, n, E), nx = -tz, nz = tx;
    b.vert(p[2 * i] + nx * A[i] * m, 0, p[2 * i + 1] + nz * A[i] * m, 0, 1, 0, col);
    b.vert(p[2 * i] + nx * B[i] * m, 0, p[2 * i + 1] + nz * B[i] * m, 0, 1, 0, col);
  }
  for (let i = 0; i < n - 1; i++) { const k = v0 + 2 * i; b.triUp(k, k + 1, k + 3); b.triUp(k, k + 3, k + 2); }
}
/* A way of earth or gravel: ribbon, its sides run out over the grass (sides: 1 the one at off − hw, 2 the other). Beside
   the whole part lies a strip from IN inside its edge to OUT beyond it, across which the ground shader lets the earth end
   where the noise says (GB.soft). None on a deck, where it would hang over the edge. */
const IN = 0.3, OUT = 0.55;
function earthRibbon(b, p, off, hw, col, E = null, sides = 3) {
  if (STATE.GBC) sides = 0;
  const a = off - hw + (sides & 1 ? IN : 0), e = off + hw - (sides & 2 ? IN : 0);
  ribbon(b, p, (a + e) / 2, (e - a) / 2, col, 0, E);
  if (sides & 1) runOut(b, p, a, a - IN - OUT, col, E); if (sides & 2) runOut(b, p, e, e + IN + OUT, col, E);
}
function runOut(b, p, from, to, col, E = null) {   // from, to: numbers or arrays
  const n = p.length >> 1, v0 = b.v, all = v => typeof v === 'number' ? new Array(n).fill(v) : v; ribbonV(b, p, all(from), all(to), col, E);
  for (let v = v0; v < b.v; v++) b.soft(v, (v - v0) % 2);
}
// the same along an edge that is known by its points: P where the earth is whole, Q where it is gone, one for one
function runOutTo(b, P, Q, col) {
  if (STATE.GBC) return; const v0 = b.v; b.ensure(P.length);
  for (let i = 0; i < P.length; i += 2) { b.soft(b.vert(P[i], 0, P[i + 1], 0, 1, 0, col), 0); b.soft(b.vert(Q[i], 0, Q[i + 1], 0, 1, 0, col), 1); }
  for (let k = v0; k + 3 < b.v; k += 2) { b.triUp(k, k + 1, k + 3); b.triUp(k, k + 3, k + 2); }
}
/* The asphalt of a carriageway: ribbonV (A and B numbers or arrays) with points across it too where the ground between
   its edges leaves the straight line from one to the other by more than BULGE. With the edges alone it ran under a
   crowned ground — up to 1 m under it on Daugavas iela by Vienības tilts, where another street runs lower beside it —
   with the grass through it, the lane line over it, and an invisible step across the street for the cars, whose wheels
   take the asphalt only within 0.4 m of the ground (wheelGround, src/world/road-surface.js). A deck, whose heights
   STATE.GBC gives, stays straight. Beside such a place the street gets more rows, STEP metres apart at most, and the rows
   on both sides of it have the points across as well: the pieces fan out to the two edges only from a row that lies
   straight. */
const BULGE = 0.08, ACROSS = 6, STEP = 5;
function carriage(b, p, A, B, col, E = null) {
  const n = p.length >> 1, flat = !TERR.on || STATE.GBC; if (n < 2) return;
  const lay = (ax, az, bx, bz) => { let bulge = false;   // a row from edge to edge
    if (!flat) { const h0 = terrainH(ax, az), h1 = terrainH(bx, bz);
      for (let k = 1; k < ACROSS && !bulge; k++) { const t = k / ACROSS; bulge = Math.abs(terrainH(ax + (bx - ax) * t, az + (bz - az) * t) - h0 - (h1 - h0) * t) > BULGE; } }
    return { ax, az, bx, bz, bulge, v: 0, c: 1 }; };
  const row = []; let q = null;
  for (let i = 0; i < n; i++) {
    const [tx, tz, m] = frame(p, i, n, E), x = p[2 * i], z = p[2 * i + 1], a = (typeof A === 'number' ? A : A[i]) * m, e = (typeof B === 'number' ? B : B[i]) * m;
    const r = lay(x - tz * a, z + tx * a, x - tz * e, z + tx * e);
    if (q && (q.bulge || r.bulge)) { const m = Math.ceil(Math.hypot(x - p[2 * i - 2], z - p[2 * i - 1]) / STEP);
      for (let k = 1; k < m; k++) { const t = k / m; row.push(lay(q.ax + (r.ax - q.ax) * t, q.az + (r.az - q.az) * t, q.bx + (r.bx - q.bx) * t, q.bz + (r.bz - q.bz) * t)); } }
    row.push(q = r);
  }
  row.forEach((r, i) => { const c = r.c = r.bulge || row[i - 1]?.bulge || row[i + 1]?.bulge ? ACROSS : 1; b.ensure(c + 1); r.v = b.v;
    for (let k = 0; k <= c; k++) b.vert(r.ax + (r.bx - r.ax) * k / c, 0, r.az + (r.bz - r.az) * k / c, 0, 1, 0, col); });
  for (let i = 1; i < row.length; i++) { const { v, c } = row[i - 1], { v: u, c: e } = row[i];
    for (let j = 0, k = 0; j < c || k < e;)
      if (k === e || j < c && (j + 1) / c <= (k + 1) / e) { b.triUp(v + j, v + j + 1, u + k); j++; } else { b.triUp(v + j, u + k, u + k + 1); k++; } }
}
function dashes(b, p, off, hw, on, period, col) {
  let acc = 0; const n = p.length >> 1;
  for (let i = 0; i < n - 1; i++) {
    const x1 = p[2 * i], z1 = p[2 * i + 1], x2 = p[2 * i + 2], z2 = p[2 * i + 3], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.01) continue;
    const tx = (x2 - x1) / L, tz = (z2 - z1) / L, nx = -tz, nz = tx;
    let s = -(acc % period); while (s < L) { const a = Math.max(0, s), e = Math.min(L, s + on); if (e > a + 0.05) { const P = t => [x1 + tx * t + nx * off, z1 + tz * t + nz * off]; const A = P(a), B = P(e); const v = b.v; b.vert(A[0] - nx * hw, 0, A[1] - nz * hw, 0, 1, 0, col); b.vert(A[0] + nx * hw, 0, A[1] + nz * hw, 0, 1, 0, col); b.vert(B[0] - nx * hw, 0, B[1] - nz * hw, 0, 1, 0, col); b.vert(B[0] + nx * hw, 0, B[1] + nz * hw, 0, 1, 0, col); b.triUp(v, v + 1, v + 3); b.triUp(v, v + 3, v + 2); } s += period; }
    acc += L;
  }
}
/* ---------- raised sidewalks and kerbs ----------
   The sidewalk is a slab WH above the road: a paved top with a slight fall towards the kerb, concrete skirts down
   to the ground on both edges and caps at the ends, so it reads as a slab from the street, not a painted sheet. The
   top goes into the paving group, the skirts into the plain concrete one; the strip is registered for walkH, which
   lifts the player, the lamps, the signals and the stops onto it. The kerb is a row of stones CH high along the
   road edge (src/world/kerbs.js, kerbRun), laid over the clipped runs of the markings, lowered at the zebras and
   rounded at the corners of the blocks (corners in buildLines). CH stands a little above WH so the kerb reads
   against the paving. */
const CH = 0.15;
/* The foot of a skirt: the drawn ground under the point, not the bilinear heights. The ground layers sag under those on
   a crest by up to their subTris tol (0.35 m), so a skirt standing at y = 0 ended in the air above the grass — the
   floating kerbs and sidewalks of Lielā iela in Grīva. Only downwards: where the ground stands above the heights the
   foot stays at 0 and buries itself in it. Bridges, the overpass and the cutting keep their own decks (GBC). */
const groundFoot = (x, z) => { if (!TERR.on || STATE.GBC) return 0; const f = groundSurf(x, z) - terrainH(x, z); return f < 0 ? f : 0; };
// A skirt edge can stand just outside the asphalt, so the build also probes its four neighbours.
function roadRel(x, z) {
  for (let tap = 0; tap < 5; tap++) {
    const px = x + (tap === 1 ? 0.6 : tap === 2 ? -0.6 : 0), pz = z + (tap === 3 ? 0.6 : tap === 4 ? -0.6 : 0);
    const h = roadHeightAt(px, pz);
    if (h !== null) return h - terrainH(x, z);
  }
  return null;
}
const footAt = (x, z) => { if (!TERR.on || STATE.GBC) return 0; const r = roadRel(x, z); if (r !== null && Number.isFinite(r)) return Math.min(r, 0) - 0.05; return groundFoot(x, z); };   // in a hollow the road chord stands above the heights: the foot stays under it
// a vertical skirt along the edge q (flat x,z pairs) from the ground up to y (a number or one per point); the normal
// is across each segment, to the left of it for flip (the left edge of the slab), to the right otherwise
function skirt(sk, q, y, col, flip, F = null) {
  const n = q.length >> 1; if (n < 2) return; const v0 = sk.v, s = flip ? -1 : 1; sk.ensure(n * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), h = typeof y === 'number' ? y : y[i], f = F ? F[i] : 0;
    let tx = q[2 * c] - q[2 * a], tz = q[2 * c + 1] - q[2 * a + 1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    sk.vert(q[2 * i], f, q[2 * i + 1], -tz * s, 0, tx * s, sh(col, 0.85)); sk.vert(q[2 * i], h, q[2 * i + 1], -tz * s, 0, tx * s, col);   // dirt at the foot
  }
  for (let i = 0; i < n - 1; i++) { const k = v0 + 2 * i;
    if (flip) { sk.tri(k, k + 1, k + 3); sk.tri(k, k + 3, k + 2); } else { sk.tri(k, k + 2, k + 3); sk.tri(k, k + 3, k + 1); } }
}
/* The slab stops at junctions like the kerb does: raised WH above the road, it would otherwise lie across the
   carriageway of every street that crosses, joins or runs alongside (a paved bar with skirts and end caps over the
   asphalt, city-wide). Its two edges are cut once all the carriageways are known (cutsOf: the same capsules as clipRuns,
   the arcs of the rounded corners), and where one edge is cut and the other free the piece
   narrows along the cut (slabPieces); the end caps face out of the piece, their skirts read as the corner kerb.
   Deferred into SLABS because a street laid early must still stop at a street laid after it. */
const SLABS = [];
function walkSlab(b, sk, li, p, off, hw, col, E = null, g = null) { SLABS.push({ li, p, off, hw, col, E, gbc: STATE.GBC, v: 0, g }); }
function walkSlabV(b, sk, li, p, A, B, col, E = null, g = null) { SLABS.push({ li, p, A, B, col, E, gbc: STATE.GBC, v: 1, g }); }
/* No sidewalk on a bank: where a street runs at the foot of another (Lielā iela in Grīva, Daugavas iela by Vienības tilts)
   the ground beside the upper one falls straight to the lower one, and the slab laid there by default leaned with it. The
   stretches of a slab on ground that falls across it by more than BANK are left out: its other pieces, or null where all
   of it stays. */
const BANK = 0.35;
function offBank(S) {
  if (S.gbc || S.pri) return null; const n = S.p.length >> 1, p = S.p, ok = new Uint8Array(n); let bad = 0;
  for (let i = 0; i < n; i++) { const [tx, tz, m] = frame(p, i, n, S.E), a = (S.v ? S.A[i] : S.off - S.hw) * m, b = (S.v ? S.B[i] : S.off + S.hw) * m;
    ok[i] = Math.abs(terrainH(p[2 * i] - tz * a, p[2 * i + 1] + tx * a) - terrainH(p[2 * i] - tz * b, p[2 * i + 1] + tx * b)) <= BANK * Math.abs(b - a) ? 1 : (bad++, 0); }
  if (!bad) return null; const out = [];
  for (let i = 0; i < n; i++) { if (!ok[i]) continue; let j = i; while (j + 1 < n && ok[j + 1]) j++;
    if (j > i) out.push({ ...S, p: p.slice(2 * i, 2 * j + 2), E: S.E && [i ? null : S.E[0], j < n - 1 ? null : S.E[1]], ...(S.v ? { A: S.A.slice(i, j + 1), B: S.B.slice(i, j + 1) } : {}) }); i = j; }
  return out;
}
/* a run of kerb stones along p (src/world/kerbs.js): the profile swept along it, the road to the left of p; sA < 0
   mirrors it to the other side by walking p backwards, keeping the winding. s0: where the run starts in the stones (a
   whole number of them, so each run weathers its own way); H: per point the height of the kerb (CH, less where it is
   lowered at a crossing), CH all along when absent. The ends get the profile as a cap. */
const KP = new Float32Array(PROF_N * 4), KP0 = new Float32Array(PROF_N * 4), KPP = new Float32Array(PROF_N);
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
function kerbRun(b, p, w, sA, s0, H = null, ends = null) {
  let q = p, Hq = H;
  if (sA < 0) { q = []; for (let i = (p.length >> 1) - 1; i >= 0; i--) q.push(p[2 * i], p[2 * i + 1]); if (H) Hq = H.slice().reverse(); }
  const n = q.length >> 1; if (n < 2) return; const v0 = b.v; b.ensure(n * PROF_N + 2 * PROF_N);
  profileP(kerbProfile(w, CH, KP0), KPP);   // p of the full profile, lowered or not
  const S = new Float64Array(n); S[0] = s0; for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(q[2 * i] - q[2 * i - 2], q[2 * i + 1] - q[2 * i - 1]);
  const ring = (i, nrmT) => {   // the profile at point i; nrmT: the cap's normal along the run instead of the profile's own
    const [tx, tz, m] = frame(q, i, n, ends), nx = -tz, nz = tx, x = q[2 * i], z = q[2 * i + 1], P = kerbProfile(w, Hq ? Hq[i] : CH, KP), k = b.v;
    for (let j = 0; j < PROF_N; j++) { const t = P[4 * j] * m;
      if (nrmT) b.vert(x + nx * t, P[4 * j + 1], z + nz * t, tx * nrmT, 0, tz * nrmT, S[i], KPP[j]);
      else b.vert(x + nx * t, P[4 * j + 1], z + nz * t, nx * P[4 * j + 2], P[4 * j + 3], nz * P[4 * j + 2], S[i], KPP[j]); }
    return k; };
  for (let i = 0; i < n; i++) ring(i, 0);
  for (let i = 0; i < n - 1; i++) { const k = v0 + PROF_N * i, r = k + PROF_N;
    for (let j = 0; j < PROF_N - 1; j++) { b.tri(k + j, k + j + 1, r + j); b.tri(k + j + 1, r + j + 1, r + j); } }
  // the caps: a fan over the (convex) profile, facing out along the run
  const c0 = ring(0, -1), c1 = ring(n - 1, 1);
  for (let j = 1; j < PROF_N - 1; j++) { b.tri(c0, c0 + j + 1, c0 + j); b.tri(c1, c1 + j, c1 + j + 1); }
}
/* 18. novembra iela across the overpass has four lanes (Street View, April 2024): the carriageway along the centre line
   of the corridor reaches to 0.4 m short of the guard rails. Per point of dp the half width, the ordinary one past the
   corridor, eased over 12 m either way; null for a line that does not run along the centre line. */
function ovWidths(dp, hw) {
  const m = dp.length >> 1, W = []; let on = 0;
  for (let i = 0; i < m; i++) { const w = ovRoadHW(dp[2 * i], dp[2 * i + 1]); if (w !== null) on++; W.push(w === null ? hw : Math.max(hw, w)); }
  if (on < m / 2) return null;
  return W.map((_, i) => { let a = 0, k = 0; for (let j = Math.max(0, i - 3); j <= Math.min(m - 1, i + 3); j++) { a += W[j]; k++; } return a / k; });
}
// The two one-way ramps meet the single straight end of the Vienības deck. Cutting each
// across its own OSM tangent left a triangular gap and put one corner down the abutment.
// Start side by side, perpendicular to the joint, and curve out to the first bend in the fork.
function joinVienibas(dp, ends, hw) {
  for (const end of [0, 1]) {
    if (!ends?.[end]) continue;
    const k = end ? dp.length - 2 : 0, dir = end ? -1 : 1;
    const [s, d] = vbLocal(dp[k], dp[k + 1]);
    if (Math.abs(s - VB.L) > 0.2 || Math.abs(d) > VB.HW) continue;
    const along = Array.from({ length: dp.length / 2 }, (_, i) => vbLocal(dp[i * 2], dp[i * 2 + 1])[0] - VB.L);
    let j = k / 2;
    while (along[j] < 6) j += dir;
    if (j < 0 || j >= along.length) continue;
    ends[end] = [dir * VB.T[0], dir * VB.T[1]];
    const lane = Math.sign(d) * hw, bend = vbLocal(dp[2 * j], dp[2 * j + 1])[1];
    along[k / 2] = 0;
    for (let i = k; i !== 2 * j; i += dir * 2) {
      const u = along[i / 2], t = Math.max(0, u - 1) / (along[j] - 1);
      const [x, , z] = vbP(VB.L + u, lane + (bend - lane) * t * t, 0);
      dp[i] = x; dp[i + 1] = z;
    }
    return along;
  }
  return null;
}

// the drop of a kerb at a crossing (kerbDrop and slabRamp in buildLines): KDROP over it, back to CH from KD0 to KD1 metres along the street
const KDROP = 0.02, KD0 = 2.2, KD1 = 3.7;
const zAlong = (Z, x, z) => (x - Z.x) * Z.tx + (z - Z.z) * Z.tz;
const dropZ = (Z, x, z) => { const d = Math.abs(zAlong(Z, x, z)); return d <= KD0 ? KDROP : d >= KD1 ? CH : KDROP + (CH - KDROP) * (d - KD0) / (KD1 - KD0); };
/* The walk height of a slab piece ramped down at the zebras Zs: WH, less the drop of the kerb at its road edge, which
   fades out across the slab of width w to its back edge — the surface the ramp is drawn with, so the feet go down the
   ramp to the road instead of stepping off a ledge the eye does not see. */
const rampWalk = maker('rampWalk', (Zs, w) => (x, z) => {
  let h = WH;
  for (const Z of Zs) { const c = Math.abs((x - Z.x) * -Z.tz + (z - Z.z) * Z.tx) - Z.hw, u = Z.w || w, t = c < 0 ? 0 : c > u ? 1 : c / u;
    const hz = WH - (CH - dropZ(Z, x, z)) * (1 - t); if (hz < h) h = hz; }
  return h > 0 ? h : 0; });

/* What of a line is read once the streets stand: the map (src/ui/map.js), the routes and the trains (src/transit), the
   bots (src/game/spawn-spot.js), Rīgas iela (src/landmarks/rigas.js). The rest, the heights of its deck and the cuts of its
   ends, goes with the build */
const lineOf = ({ cls, name, pts, bridge, bb, w, zone, side, one, ring, raw, isDual, dp }) => ({ cls, name, pts, bridge, bb, w, zone: zone || 0, side: side || 0, one: !!one, ring: !!ring, raw: !!raw, isDual: !!isDual, dp: isDual ? dp : null });

const LAMPS = [];
async function buildLines() {
  if (TERR.on) ovPrep();
  const groups = [0, 1, 2, 3, 4, 5].map(() => new GB(false)), lineCol = {}; for (const k in LINE) lineCol[k] = hb(LINE[k][1]);
  const walk = new GB(false), marks = groups[5], extra = new GB(false), skirts = new GB(false), wear = new GB(false);
  groups[1].paves = -1;   // the paths: ribbon says how their pavers lie, in the pattern of the quarter
  const vbMedian = [];   // the two inner kerbs at the nose of the island beyond the bridge
  /* an asphalt walk set back behind a grass verge (Miera iela, src/world/street-tags.js walk): its own group so the top
     takes the asphalt texture, not the paving one, and stays out of the carriageway index buildRoadSurf reads */
  const walkAsph = new GB(false), pathDepth = new GB(false);
  const PAVE = hb('#8c8881'), ASPH_WALK = hb('#83847f'), CURB = hb('#a9a69e'), WHITE = hb('#e8e6df'), GRAVEL = hb('#8b8475');
  const GUT = hb('#0a0a0a');   // the gutter shadow at the kerb foot: a transparent ribbon over the asphalt (src/world/streetwear.js)
  const sorted = C.l.map((l, id) => ({ id, cls: l[0], name: l[1], pts: dec(l[2]), bridge: !!l[3] }));
  for (const l of sorted) {
    if (l.cls === 2 && NAMES[l.name] === 'Vidzemes iela') l.pts = vidzemesWay(l.pts);
    if (l.cls === 8) { karkluTrack(l); northTrack(l); }
    prWalk(l); vkWalk(l); imWalk(l); lcLine(l); kaWalk(l); l.gone = !viWalk(l) || !kvWalk(l) || !ctWalk(l) || !spWalk(l) || !vnWalk(l) || !stWalk(l) || !smWalk(l) || !jnWalk(l) || !vaWalk(l) || !jeWalk(l) || !kuWalk(l) || !pkWalk(l) || !dpWalk(l);   // the sidewalks of Parādes, Valkas, Imantas, Krišjāņa Valdemāra, Kandavas, Cietokšņa, Viestura, Sporta, Vienības, Stacijas, Smilšu, Jātnieku, Varšavas, Jelgavas, Kauņas and Piekrastes iela, the paths of Dubrovin park
  }
  for (const p of [...prPaths(), ...vkPaths(), ...imPaths(), ...kvPaths(), ...kaPaths(), ...ctPaths(), ...viPaths(), ...spPaths(), ...vnPaths(), ...stPaths(), ...smPaths(), ...jnPaths(), ...vaPaths(), ...jePaths(), ...kuPaths(), ...pkPaths()]) sorted.push({ id: sorted.length, name: -1, bridge: false, ...p });
  for (let i = sorted.length - 1; i >= 0; i--) if (sorted[i].gone) sorted.splice(i, 1);
  /* a lane whose OSM axis runs along a wall: replaced by the given points, found by its first point. The lane behind
     Konstantīna iela 8 in the fortress ran on the back wall of the arsenal, half its carriageway inside it, and a car
     driving it hit the wall (tools/road-swarm.mjs); it now runs down the middle of the 4.3 m between the arsenal and the
     shed behind it */
  for (const [x0, z0, pts] of [[-2882, -517.7, [-2882, -517.7, -2883.71, -521.53, -2919.92, -540.75, -2923.7, -541.5]]])
    for (const l of sorted) if (l.cls <= 4 && Math.hypot(l.pts[0] - x0, l.pts[1] - z0) < 0.3) l.pts = pts;
  /* A street drawn there and back in one way (the triangle of Rasas iela where it meets Mazā Rasas iela, a turning place)
     turns by over 110° at a point: as one line its kerbs crossed there and its sidewalk lay over the asphalt. Two lines
     that meet at the point get a corner like any other two. */
  for (let i = 0; i < sorted.length; i++) { const l = sorted[i], p = l.pts; if (l.cls > 4 || l.bridge) continue;
    for (let k = 2; k + 3 < p.length; k += 2) { const ax = p[k] - p[k - 2], az = p[k + 1] - p[k - 1], bx = p[k + 2] - p[k], bz = p[k + 3] - p[k + 1];
      if (ax * bx + az * bz > -0.34 * Math.hypot(ax, az) * Math.hypot(bx, bz)) continue;
      const o = { ...l, pts: p.slice(k) }; l.pts = p.slice(0, k + 2); if (l.cls <= 3) { keepTags(o.pts, p); keepTags(l.pts, p); } sorted.push(o); break; } }   // the rest of it is looked through as a line of its own
  // the carriageways from the least to the main streets, so a main street is laid over the service roads that join it
  // (the comparator used to leave the other lines in between, which left that order to the sort and let some service roads lie over 18. novembra iela)
  const rank = l => l.cls <= 4 ? 4 - l.cls : 5;
  sorted.sort((a, b) => rank(a) - rank(b));
  /* the roundabouts (src/world/roundabouts.js): each becomes one closed circle (its first line, l.ring), the others of
     a chain leave the list, and the streets ending on it are snapped onto the circle; again in the order of the classes */
  const RINGS = findRings(sorted); sorted.sort((a, b) => rank(a) - rank(b));
  for (const _ of roundRoads(sorted, { tagsOf, keepTags, still: stillAxis(sorted) })) if (due()) await pause();   // the bends of the lines (src/world/road-curves.mjs): l.pts is the curve, l.raw the line of the data
  /* The corners a curve could not take (a house, a wall or the next corner leaves no room for the inner kerb): the street
     is cut in two there. The two inner kerbs meet as at any corner and are rounded like one, the outer side goes round
     the node (bends, below). So is a street that turns in a junction: its sidewalk folded over on the inside. BENDS: the
     two halves at such a place. */
  const BENDS = new Map(), bKey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
  for (let i = 0; i < sorted.length; i++) { const l = sorted[i], p = l.pts; if (l.cls > 3 || l.bridge || l.ring) continue; const t = tagsOf(p); if (t && (t.oneway || t.paved || t.walk || t.smRamp || t.lanes >= 4)) continue;
    for (let k = 2; k + 3 < p.length; k += 2) { const ax = p[k] - p[k - 2], az = p[k + 1] - p[k - 1], bx = p[k + 2] - p[k], bz = p[k + 3] - p[k + 1], key = bKey(p[k], p[k + 1]);
      if (ax * bx + az * bz > 0.92 * Math.hypot(ax, az) * Math.hypot(bx, bz) || BENDS.has(key)) continue;
      const o = { ...l, pts: p.slice(k), tan: l.tan && [null, l.tan[1]] }; l.pts = p.slice(0, k + 2); if (l.tan) l.tan = [l.tan[0], null]; keepTags(o.pts, p); keepTags(l.pts, p); BENDS.set(key, [l, o]); sorted.splice(i + 1, 0, o); break; } }
  roundTracks(sorted);   // those of the tracks (src/world/track-curves.mjs)
  /* Joints. OSM splits a street into ways at many nodes where nothing else meets it, and each piece was laid with square
     ends across its own last segment: where the two turn there, even by a few degrees, a wedge of ground showed between
     them from the centre line out, widest at the outer edge of the sidewalk (in the fortress by the Konstantin gate,
     where two living streets meet at 3В°). Where exactly two lines of the same class end at a node (or a closed line
     meets itself) and turn there by less than 60В°, both ends are cut across the bisector of the two, the way a ribbon
     is mitred at its inner points, so the two pieces meet edge to edge as if they were one way. Not between classes: a
     narrower piece (a footway on from a street) would leave bare the inner corner the wider one gives up; nor at a
     sharper turn or where the inner corner would draw back past the first point of either line, which would fold the
     ribbon: those keep their square ends. JOINT: the line ends at each node of the data. */
  const JOINT = new Map(), MITER = new Set(), jKey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
  sorted.forEach((l, li) => { if (!LINE[l.cls] || l.cls === 10 || l.cls === 11) return; const p = l.pts, n = p.length;
    for (const end of [0, 1]) { const k = jKey(end ? p[n - 2] : p[0], end ? p[n - 1] : p[1]); let a = JOINT.get(k); if (!a) JOINT.set(k, a = []); a.push([li, end]); } });
  /* Which pairs of lines continue one another (same street, turning by less than 60В° at a shared node): their zones do not
     cut each other's markings or slabs. A fork of the same name (VienД«bas iela at Saules iela: three ways at one node, two
     of them the same street turning by ~90В°) is a crossing, not a continuation: each branch stops at the other's
     carriageway. Pairwise, not only where exactly two ends meet, so a dual carriageway splitting off a single road keeps
     its edges through the split node where three ways meet. */
  JOINT.forEach((at, k) => { const bend = BENDS.get(k);
    for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) {
      const [li, ei] = at[a], [lj, ej] = at[b], L = sorted[li], O = sorted[lj];
      if (L.cls !== O.cls || L.name < 0 || L.name !== O.name || bend?.includes(L) && bend.includes(O)) continue;
      const dir = (l, e) => { const p = l.pts, n = p.length, x = e ? p[n - 2] : p[0], z = e ? p[n - 1] : p[1];
        const fx = (e ? p[n - 4] : p[2]) - x, fz = (e ? p[n - 3] : p[3]) - z, fl = Math.hypot(fx, fz); return fl < 1e-3 ? null : [fx / fl, fz / fl]; };
      const f = dir(L, ei), g = dir(O, ej); if (!f || !g) continue;
      if (-(f[0] * g[0] + f[1] * g[1]) < 0.5) continue;
      MITER.add(li + ':' + lj); MITER.add(lj + ':' + li);
    }
  });
  // for line li laid along dp: [first, last] the directions its ends are cut across (frame's E), null for a square end
  function jointEnds(li, dp) {
    const l = sorted[li]; if (l.cls === 9) return null;   // the tram tracks are laid in runs of their own
    const p = l.pts, n = p.length, m = dp.length, E = [null, null];
    for (const end of [0, 1]) {
      const x = end ? p[n - 2] : p[0], z = end ? p[n - 1] : p[1];
      let at = JOINT.get(jKey(x, z));
      if (!at || BENDS.get(jKey(x, z))?.includes(l)) continue;
      // An unnamed residential road often has an OSM split at a driveway. Match its two
      // halves on the far side too, so the outside of the bend has no wedge of missing kerb.
      if (at.length > 2 && l.cls === 3 && l.name < 0 && at.every(([i]) => sorted[i].cls >= 3))
        at = at.filter(([i]) => sorted[i].cls === 3 && sorted[i].name < 0);
      if (at.length > 2 && l.cls <= 3 && l.name >= 0 && !l.ring && !l.one) {
        // A footway or a side street need not break the mitre of a through street. At a fork
        // both short arms use the stem's square cross-section (e.g. Smilšu before the ring).
        const other = at.filter(([i]) => MITER.has(li + ':' + i));
        if (other.length !== 1) continue;
        const [stem, se] = other[0], L = sorted[stem], q = L.pts;
        if (L.ring || tagsOf(q)?.oneway) continue;
        if (at.some(([i]) => i !== li && MITER.has(stem + ':' + i))) {
          const k = end ? m - 2 : 0, j = se ? q.length - 4 : 2;
          const dx = x - q[j], dz = z - q[j + 1], len = (end ? -1 : 1) * Math.hypot(dx, dz);
          // Long forks already have separate axes at the node (dualOf).
          if (Math.abs(len) > 0.1 && Math.hypot(dp[k] - x, dp[k + 1] - z) < 0.01)
            E[end] = [dx / len, dz / len, tagsOf(q)?.hw || LINE[L.cls][0] / 2];
          continue;
        }
        at = [[li, end], other[0]];
      }
      if (at.length !== 2) continue;
      const [lj, ej] = at[0][0] === li && at[0][1] === end ? at[1] : at[0], q = sorted[lj].pts, nq = q.length; if (sorted[lj].cls !== l.cls) continue;
      // each line's first segment away from the node, from the data on both sides so the two lines agree on the cut
      const fx = (end ? p[n - 4] : p[2]) - x, fz = (end ? p[n - 3] : p[3]) - z, gx = (ej ? q[nq - 4] : q[2]) - x, gz = (ej ? q[nq - 3] : q[3]) - z;
      const fl = Math.hypot(fx, fz), gl = Math.hypot(gx, gz); if (fl < 1e-3 || gl < 1e-3) continue;
      const cos = -(fx * gx + fz * gz) / (fl * gl); if (cos < 0.5) continue;   // the turn, from the other line on into this one
      if (Math.abs((end ? dp[m - 2] : dp[0]) - x) > 0.01 || Math.abs((end ? dp[m - 1] : dp[1]) - z) > 0.01) continue;   // its end was moved
      const reach = (LINE[l.cls][0] / 2 + (l.cls <= 3 ? 2.7 : 0)) * Math.sqrt((1 - cos) / (1 + cos));   // how far the inner corner of the sidewalk draws back
      if (reach >= Math.min(fl, gl)) continue;
      const tx = fx / fl - gx / gl, tz = fz / fl - gz / gl, tl = (end ? -1 : 1) * Math.hypot(tx, tz);
      E[end] = [tx / tl, tz / tl];   // along the line: from the other line into this one at its start, on into it at its end
      if (l.cls === 3 && l.name < 0 && sorted[lj].name === l.name) MITER.add(li + ':' + lj);
    }
    // two ways cut apart on a bend (road-curves.mjs): both across the way the curve runs there, whatever their classes
    if (l.tan) for (const end of [0, 1]) { const k = end ? m - 2 : 0, i = end ? n - 2 : 0;
      if (l.tan[end] && !E[end]?.[2] && Math.abs(dp[k] - p[i]) < 0.01 && Math.abs(dp[k + 1] - p[i + 1]) < 0.01) E[end] = l.tan[end]; }
    return E[0] || E[1] ? E : null;
  }
  /* A street that goes on narrower in the next way (7.5 m and 6 m, a tag of its own) drew in by a step of its kerb and
     sidewalk. The wider one now draws in over its last 12 m. taperOf: its line with points every 1.5 m there and the half
     width at each, or null. */
  const TAPER = 12, wideOf = l => tagsOf(l.pts)?.hw || LINE[l.cls][0] / 2;
  function taperOf(li, dp, hw) {
    const l = sorted[li], p = l.pts, n = p.length, m = dp.length, to = [0, 0], away = (q, e) => { const k = q.length, x = q[e ? k - 4 : 2] - q[e ? k - 2 : 0], z = q[e ? k - 3 : 3] - q[e ? k - 1 : 1], d = Math.hypot(x, z) || 1; return [x / d, z / d]; };
    for (const e of [0, 1]) { const x = p[e ? n - 2 : 0], z = p[e ? n - 1 : 1], at = JOINT.get(jKey(x, z)); if (!at || Math.hypot(dp[e ? m - 2 : 0] - x, dp[e ? m - 1 : 1] - z) > 0.01) continue;
      const on = at.filter(([j, f]) => (j !== li || f !== e) && sorted[j].cls <= 3); if (on.length !== 1) continue; const o = sorted[on[0][0]], t = tagsOf(o.pts); if (o.ring || t?.oneway || t?.paved || t?.lanes >= 4) continue;
      const a = away(p, e), b = away(o.pts, on[0][1]), w = wideOf(o); if (a[0] * b[0] + a[1] * b[1] < -0.8 && w < hw - 0.1) to[e] = w; }
    if (!to[0] && !to[1]) return null;
    let L = 0; for (let i = 2; i < m; i += 2) L += Math.hypot(dp[i] - dp[i - 2], dp[i + 1] - dp[i - 1]);
    const T = Math.min(TAPER, L / (to[0] && to[1] ? 2 : 1)), q = [], H = []; let s = 0;
    const put = (x, z, s) => { let h = hw; for (const e of [0, 1]) { const u = (e ? L - s : s) / T; if (to[e] && u < 1) h = to[e] + (hw - to[e]) * u * u * (3 - 2 * u); } q.push(x, z); H.push(h); };
    for (let i = 0; i < m; i += 2) { if (i) { const dx = dp[i] - dp[i - 2], dz = dp[i + 1] - dp[i - 1], d = Math.hypot(dx, dz), k = Math.ceil(d / 1.5);
        for (let j = 1; j < k; j++) { const t = s + d * j / k; if (to[0] && t < T + 1.5 || to[1] && L - t < T + 1.5) put(dp[i - 2] + dx * j / k, dp[i - 1] + dz * j / k, t); } s += d; }
      put(dp[i], dp[i + 1], s); }
    return { dp: q, H }; }
  let lampSeq = 0; const lampGrid = new Set(), tracks = [];
  /* Dual carriageways. OSM maps many main streets as two one-way ways side by side, and the data keep neither the
     one-way flag nor the lanes, so each way was drawn as a whole two-way street 6вЂ“11 m wide. On 18. novembra iela west of
     the overpass, where the two ways run 3вЂ“10 m apart, the carriageways overlapped with their centre lines, edge lines
     and sidewalks. A road most of whose points have beside them (not ahead) another way of the same name and class
     running parallel 3вЂ“26 m away is one carriageway of a pair: a lane wide where the two run 8 m apart or less, two
     lanes from 11 m; a median under 4.5 m is painted asphalt with a double line, a wider one is left to the ground; the
     sidewalk, the kerb and the lamps go on the outer side only. */
  const PAIR = new SegGrid(40), TRK = new SegGrid(20), MED = new SegGrid(20);   // MED: the asphalt medians with tracks in them
  sorted.forEach((l, li) => { if ((l.cls <= 3 && l.name >= 0) || l.cls === 9) for (let i = 0; i < l.pts.length - 2; i += 2) (l.cls === 9 ? TRK : PAIR).add(l.pts[i], l.pts[i + 1], l.pts[i + 2], l.pts[i + 3], li, 0); });
  // the ends of the named streets: how many other lines of the same street end within 2.5 m of (x, z)
  const ENDS = []; sorted.forEach((l, li) => { if (l.cls <= 3 && l.name >= 0) { const p = l.pts, n = p.length; ENDS.push([p[0], p[1], li], [p[n - 2], p[n - 1], li]); } });
  /* One-way ramps (OSM oneway, street-tags.js) that leave the end of a two-way road together, as at both ends of the
     teardrop junction at VienД«bas tilts: OSM starts both from the road's end node, so their kerbs and edge lines crossed
     in a V. Each is laid in its half of the road it splits from (a lane's half width aside at the node), turning back to
     its own line over 30 m, and starts square across that road, like its end: cut across their own directions, the two left
     a wedge of grass over the whole street (55.8674, 26.5120). → the cuts for frame's E, null where an end is no split */
  const ONE = []; sorted.forEach((l, li) => { if (l.cls <= 3) { const t = tagsOf(l.pts); if (t && t.oneway) { const p = l.pts, n = p.length; ONE.push([p[0], p[1], li, 0], [p[n - 2], p[n - 1], li, 1]); } } });
  const dirFrom = (p, end) => { const n = p.length >> 1; let acc = 0, x = end ? p[2 * n - 2] : p[0], z = end ? p[2 * n - 1] : p[1]; const x0 = x, z0 = z;
    for (let k = 1; k < n && acc < 15; k++) { const i = end ? n - 1 - k : k; acc += Math.hypot(p[2 * i] - x, p[2 * i + 1] - z); x = p[2 * i]; z = p[2 * i + 1]; }
    const l = Math.hypot(x - x0, z - z0) || 1; return [(x - x0) / l, (z - z0) / l]; };
  function splitApart(li, pts, dp, hw) {
    const n = pts.length, m = dp.length >> 1, cut = [null, null];
    for (const end of [0, 1]) {
      const ex = end ? pts[n - 2] : pts[0], ez = end ? pts[n - 1] : pts[1], near = o => Math.abs(o[0] - ex) < 1 && Math.abs(o[1] - ez) < 1;
      const sibs = ONE.filter(o => o[2] !== li && near(o)), stem = ENDS.find(o => near(o) && !ONE.some(q => q[2] === o[2])); if (sibs.length !== 1 || !stem) continue;
      const a = dirFrom(pts, end), b = dirFrom(sorted[sibs[0][2]].pts, sibs[0][3]); let bx = a[0] + b[0], bz = a[1] + b[1]; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
      // the way the road runs on past its end, where both turn off it by less than 60°
      const q = sorted[stem[2]].pts, k = q.length, e = Math.hypot(q[k - 2] - ex, q[k - 1] - ez) < 1, sx = e ? q[k - 2] - q[k - 4] : q[0] - q[2], sz = e ? q[k - 1] - q[k - 3] : q[1] - q[3], sl = Math.hypot(sx, sz) || 1;
      if (Math.min(sx * a[0] + sz * a[1], sx * b[0] + sz * b[1]) > 0.5 * sl) { bx = sx / sl; bz = sz / sl; cut[end] = end ? [-bx, -bz, hw] : [bx, bz, hw]; }
      let px = -bz, pz = bx; if (px * a[0] + pz * a[1] < 0) { px = -px; pz = -pz; }
      const idx = Array.from({ length: m }, (_, k) => end ? m - 1 - k : k), cum = [0]; for (let k = 1; k < m; k++) cum.push(cum[k - 1] + Math.hypot(dp[2 * idx[k]] - dp[2 * idx[k - 1]], dp[2 * idx[k] + 1] - dp[2 * idx[k - 1] + 1]));
      for (let k = 0; k < m && cum[k] < 30; k++) { const t = cum[k] / 30, w = hw * (1 - t * t * (3 - 2 * t)), i = idx[k]; dp[2 * i] += px * w; dp[2 * i + 1] += pz * w; }
    }
    return cut;
  }
  const splitAt = (li, x, z) => { const me = sorted[li], seen = new Set();
    for (const [ex, ez, lj] of ENDS) if (lj !== li && Math.abs(ex - x) < 2.5 && Math.abs(ez - z) < 2.5 && sorted[lj].name === me.name && sorted[lj].cls === me.cls) seen.add(lj);
    return seen.size; };
  const partner = (li, x, z, tx, tz) => { const me = sorted[li]; let best = null;
    PAIR.near(x, z, 26, (id, d, px, pz) => { const s = PAIR.s, lj = s[id * 6 + 4], o = sorted[lj]; if (lj === li || o.cls !== me.cls || o.name !== me.name || d < 3) return;
      if (o.oneTag === undefined) { const t = tagsOf(o.pts); o.oneTag = !!t && !!t.oneway; } if (o.oneTag) return;   // a one-way ramp is no carriageway of a pair (Daugavas iela at the bridge)
      const dx = s[id * 6 + 2] - s[id * 6], dz = s[id * 6 + 3] - s[id * 6 + 1], l = Math.hypot(dx, dz) || 1; if (Math.abs((dx * tx + dz * tz) / l) < 0.9) return;
      if (Math.abs((px - x) * tx + (pz - z) * tz) > 0.3 * d) return;
      if (!best || d < best.d) best = { d, s: Math.sign((px - x) * -tz + (pz - z) * tx) || 1 }; });
    return best; };
  /* A fork: a two-way road splits into the two carriageways of a pair, and they draw apart further than the road is wide
     (Vienības iela north of the Unity House: the road 6 m wide, its carriageways 9 m apart 30 m on and 14 m by Parādes
     iela). OSM starts both from the road's end node, and each was laid there as a whole road of two lanes, its width
     taken from the distance the two settle at further on: over the first 20 m they lay on top of each other, their edge
     and lane lines crossing in the middle of the road. Now each starts in its half of the road (one lane of it) and eases
     out to its own line over FORK metres, the distance between the two and their width growing with it, so the outer
     kerbs carry on the road's and the gore between them is painted (a double line, then hatching) until it is wide
     enough for the ground. forkOf: the road's half width hS, its way r out of the node, where this carriageway's line
     starts (ox, oz), the other one and the length of the fork; straight where the two run on side by side into the road
     (the west end of the overpass bridge, where they are laid straight on instead, below); null where there is no fork. */
  const FORK = 30;
  const segDist = (x, z, q) => { let b = Infinity;
    for (let i = 0; i < q.length - 2; i += 2) { const ax = q[i], az = q[i + 1], dx = q[i + 2] - ax, dz = q[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(ax + dx * t - x, az + dz * t - z)); }
    return b; };
  const ptFrom = (p, end, s) => { const n = p.length >> 1; let acc = 0;   // the point s metres along p from its end; null past its far end
    for (let k = 1; k < n; k++) { const i = end ? n - k : k - 1, j = end ? n - 1 - k : k, l = Math.hypot(p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]);
      if (acc + l >= s) { const t = (s - acc) / (l || 1); return [p[2 * i] + (p[2 * j] - p[2 * i]) * t, p[2 * i + 1] + (p[2 * j + 1] - p[2 * i + 1]) * t]; } acc += l; }
    return null; };
  const lenOf = p => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
  // the way p leaves its end, to the point FORK metres on: two carriageways that bow out round an island leave the node almost opposite each other
  const wayOut = (p, end) => { const L = lenOf(p), n = p.length, q = ptFrom(p, end, Math.min(FORK, L - 0.01)) || [end ? p[0] : p[n - 2], end ? p[1] : p[n - 1]], x = q[0] - (end ? p[n - 2] : p[0]), z = q[1] - (end ? p[n - 1] : p[1]), l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  /* at end `end` of line li: the other carriageway (lj, its end oe at the node) and the road (o, its way b out of the
     node), when just these two of the street end there; where the street changes its name at the node, the road is the
     one that runs on straightest */
  function forkNode(li, end) {
    const me = sorted[li], p = me.pts, np = p.length, ex = end ? p[np - 2] : p[0], ez = end ? p[np - 1] : p[1], a = wayOut(p, end);
    let pair = null, road = null, k = 0; const others = [];
    for (const [x, z, lj] of ENDS) { if (lj === li || Math.abs(x - ex) > 2.5 || Math.abs(z - ez) > 2.5) continue; const o = sorted[lj], oe = x === o.pts[0] && z === o.pts[1] ? 0 : 1;
      if (o.name !== me.name || o.cls !== me.cls) { if (!o.ring) others.push({ o, oe }); continue; }
      k++; const w = wayOut(o.pts, oe), c = a[0] * w[0] + a[1] * w[1]; if (c < -0.5) road = { o, b: dirFrom(o.pts, oe) }; else if (c > 0.3) pair = { lj, oe, w }; }
    if (!pair || k !== (road ? 2 : 1)) return null;
    let mx = a[0] + pair.w[0], mz = a[1] + pair.w[1]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml; let best = -0.7;   // the way between the two
    if (road) return road.b[0] * mx + road.b[1] * mz < best ? { pair, road, ex, ez } : null;
    for (const { o, oe } of others) { const b = dirFrom(o.pts, oe), c = b[0] * mx + b[1] * mz; if (c < best) { best = c; road = { o, b }; } }
    return road ? { pair, road, ex, ez } : null;
  }
  // how long the fork at this end is: FORK m, less on a short pair, which keeps 5 m of its own line (the islands of the crossings on Cietokšņa iela, a fork at either end)
  const forkLen = (li, end) => { const L = lenOf(sorted[li].pts) - 5; return Math.min(FORK, forkNode(li, 1 - end) ? L / 2 : L); };
  // where the end of the line comes to when its last FORK m are laid straight on, the way it runs from 55 to 30 m out; null for a line too short for that
  const straightEnd = (p, end) => { const L = lenOf(p); if (L < 45) return null; const A = ptFrom(p, end, FORK), B = ptFrom(p, end, Math.min(55, L - 0.01)), l = Math.hypot(A[0] - B[0], A[1] - B[1]) || 1; return [A[0] + (A[0] - B[0]) / l * FORK, A[1] + (A[1] - B[1]) / l * FORK]; };
  // decided the same way from either carriageway of the pair, so both are laid as a fork or neither
  function forkOf(li, end) {
    const nd = forkNode(li, end); if (!nd) return null;
    const { pair, road, ex, ez } = nd, pts = sorted[li].pts, q = sorted[pair.lj].pts, t = tagsOf(road.o.pts), tq = tagsOf(q);
    if ((t && t.oneway) || (tq && tq.oneway) || !isPair(pair.lj)) return null;
    const len = Math.min(forkLen(li, end), forkLen(pair.lj, pair.oe)); if (len < 10) return null;
    const hS = t && t.lanes >= 4 ? 6.5 : t && t.hw ? t.hw : LINE[road.o.cls][0] / 2;
    const O = ptFrom(pts, end, len), Q = ptFrom(q, pair.oe, len), r = road.b, nx = -r[1], nz = r[0], across = (P, R) => (P[0] - R[0]) * nx + (P[1] - R[1]) * nz, sg = Math.sign(across(O, Q)) || 1;
    /* laid straight on instead where the two run side by side already and come out side by side within the road. By the
       fortress they still draw together 30–55 m out (the legs of a roundabout, 50 m long): laid on straight they crossed
       each other before the node, or ended beside the road in the grass */
    const d = segDist(O[0], O[1], q) + segDist(Q[0], Q[1], pts);
    if (d / 4 <= hS) { const S = straightEnd(pts, end), T = straightEnd(q, pair.oe), N = [ex, ez];
      if (S && T && sg * across(S, T) > 0.375 * d && Math.max(Math.abs(across(S, N)), Math.abs(across(T, N))) < hS) return { straight: true }; }
    return { hS, r, ox: ex + nx * sg * hS / 2, oz: ez + nz * sg * hS / 2, pair, len };
  }
  const revPairs = a => { for (let i = 0, j = a.length - 2; i < j; i += 2, j -= 2) { const x = a[i], z = a[i + 1]; a[i] = a[j]; a[i + 1] = a[j + 1]; a[j] = x; a[j + 1] = z; } };
  // dp (an array) laid from its end at the node out to its own line at f.len m (forkLen), a point every 2.5 m; the weights of its own line per new point from the end
  function layFork(dp, end, f) {
    if (end) revPairs(dp);
    const cum = [0]; for (let i = 2; i < dp.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(dp[i] - dp[i - 2], dp[i + 1] - dp[i - 1]));
    const head = [], info = [];
    for (let j = 0, m = Math.round(f.len / 2.5); j <= m; j++) { const u = j / m, s = f.len * u, O = ptFrom(dp, 0, s), w = u * u * (3 - 2 * u), tx = f.ox - f.r[0] * s, tz = f.oz - f.r[1] * s;
      head.push(tx + (O[0] - tx) * w, tz + (O[1] - tz) * w); info.push(w); }
    let k = 0; while (cum[k] <= f.len + 0.5) k++;   // the first point past the end of the fork
    dp.splice(0, 2 * k, ...head);
    if (end) revPairs(dp);
    return info;
  }
  // whether another line of the same street carries on from this end of line li ahead, the way (tx, tz)
  const runsOn = (li, end, tx, tz) => { const me = sorted[li], p = me.pts, n = p.length, x = end ? p[n - 2] : p[0], z = end ? p[n - 1] : p[1];
    return ENDS.some(([ex, ez, lj]) => { const o = sorted[lj]; if (lj === li || o.name !== me.name || o.cls !== me.cls || Math.abs(ex - x) > 2.5 || Math.abs(ez - z) > 2.5) return false;
      const d = dirFrom(o.pts, ex === o.pts[0] && ez === o.pts[1] ? 0 : 1); return d[0] * tx + d[1] * tz > 0.7; }); };
  // whether (x, z) lies on the carriageway of a street across the way (tx, tz)
  const ontoStreet = (li, x, z, tx, tz) => { let on = false;
    PAIR.near(x, z, 7, (id, d) => { const s = PAIR.s, k = id * 6, o = sorted[s[k + 4]]; if (s[k + 4] === li || d > LINE[o.cls][0] / 2) return;
      const dx = s[k + 2] - s[k], dz = s[k + 3] - s[k + 1]; if (Math.abs(dx * tx + dz * tz) < 0.7 * Math.hypot(dx, dz)) on = true; });
    return on; };
  // most of the line has another way of the same street beside it: one carriageway of a pair (memoised on the line)
  function isPair(li) {
    const l = sorted[li]; if (l.pairHit !== undefined) return l.pairHit;
    const pts = l.pts; let n = 0, hit = 0;
    for (let i = 0; i < pts.length - 2; i += 2) { const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], sl = Math.hypot(dx, dz); if (sl < 0.5) continue; const tx = dx / sl, tz = dz / sl;
      for (let s = 0; s < sl; s += 6) { n++; if (partner(li, pts[i] + tx * s, pts[i + 1] + tz * s, tx, tz)) hit++; } }
    return (l.pairHit = !!n && hit / n >= 0.5);
  }
  function dualOf(li, pts, dp, lanes, plan = null) {   // per point of dp: the distance to the other carriageway and the half width; null if not a pair
    if (!isPair(li)) return null;
    const forks = [0, 1].map(end => Array.isArray(dp) && dp !== pts ? forkOf(li, end) : null);
    // laid before the distances: it adds points. q: the other carriageway as it will be laid
    const fk = forks.map((f, end) => { if (!f || f.straight) return null; const { lj, oe } = f.pair, q = Array.from(sorted[lj].pts); MITER.delete(li + ':' + lj); MITER.delete(lj + ':' + li);   // bowed out round an island the two leave the node almost opposite each other, but neither carries on the other
      layFork(q, oe, forkOf(lj, oe)); return { hS: f.hS, info: layFork(dp, end, f), q }; });
    const m = dp.length >> 1, D = new Array(m).fill(null), S = new Array(m).fill(0);
    const inFork = fn => { for (const end of [0, 1]) if (fk[end]) fk[end].info.forEach((w, k) => fn(end ? m - 1 - k : k, w, fk[end])); };
    for (let i = 0; i < m; i++) { const a = Math.max(0, i - 1), c = Math.min(m - 1, i + 1), tx = dp[2 * c] - dp[2 * a], tz = dp[2 * c + 1] - dp[2 * a + 1], l = Math.hypot(tx, tz) || 1;
      const q = partner(li, dp[2 * i], dp[2 * i + 1], tx / l, tz / l); if (q) { D[i] = q.d; S[i] = q.s; } }
    // the side most of it has; where the other way is missing (past its ends) the nearest known distance; smoothed
    const side = Math.sign(S.reduce((a, b) => a + b, 0)) || 1; let last = null;
    for (let i = 0; i < m; i++) { if (D[i] === null || S[i] !== side) D[i] = last; else last = D[i]; }
    last = null; for (let i = m - 1; i >= 0; i--) { if (D[i] === null) D[i] = last; else last = D[i]; }
    if (D[0] === null) return null;
    /* Where the pair splits off a single road, OSM joins both carriageways to the end node of that road, so over the last
       10вЂ“20 m their centre lines run together into a point. At the west end of the overpass bridge they did, and the edge
       lines, kerbs and sidewalks of the two carriageways cut in a V across the four lanes of the bridge. There the end of
       each carriageway is laid straight on, the way it comes from 30вЂ“55 m out: the two stay apart at the distance they
       settled at, and carry on the edges of the road they split from. */
    if (dp !== pts) for (const end of [0, 1]) {
      const np = pts.length; if (fk[end] || splitAt(li, end ? pts[np - 2] : pts[0], end ? pts[np - 1] : pts[1]) < 1) continue;   // one same-name way carrying on is enough: the pair splits off it (the fortress ring approaches)
      const idx = Array.from({ length: m }, (_, k) => end ? m - 1 - k : k), cum = [0]; let acc = 0;
      for (let k = 1; k < m; k++) { const i = idx[k], j = idx[k - 1]; acc += Math.hypot(dp[2 * i] - dp[2 * j], dp[2 * i + 1] - dp[2 * j + 1]); cum.push(acc); }
      if (acc < 45) continue;
      const at = sv => { let k = 0; while (k < m - 2 && cum[k + 1] < sv) k++; const i = idx[k], j = idx[k + 1], t = Math.max(0, Math.min(1, (sv - cum[k]) / ((cum[k + 1] - cum[k]) || 1)));
        return [dp[2 * i] + (dp[2 * j] - dp[2 * i]) * t, dp[2 * i + 1] + (dp[2 * j + 1] - dp[2 * i + 1]) * t]; };
      const A = at(30), B = at(Math.min(55, acc)), tl = Math.hypot(A[0] - B[0], A[1] - B[1]) || 1, tx = (A[0] - B[0]) / tl, tz = (A[1] - B[1]) / tl;
      /* only into a road the two fit in side by side (forkOf), onto the carriageway of a street across the end of this one,
         or where the end hardly moves: elsewhere it left the road it belongs to by up to 32 m (Cietokšņa iela by the
         fortress, Kārklu iela) and stopped in the grass */
      const ex = A[0] + tx * 30, ez = A[1] + tz * 30, off = Math.hypot(ex - (end ? pts[np - 2] : pts[0]), ez - (end ? pts[np - 1] : pts[1]));
      if (off > 1.5 && !forks[end]?.straight && !(off < 12 && !runsOn(li, end, tx, tz) && ontoStreet(li, ex, ez, tx, tz))) continue;
      const kA = cum.findIndex(c => c >= 30), dRef = D[idx[kA]];
      for (let k = 0; k < kA; k++) { const i = idx[k], r = 30 - cum[k]; dp[2 * i] = A[0] + tx * r; dp[2 * i + 1] = A[1] + tz * r; if (D[i] < dRef) D[i] = dRef; }
    }
    inFork((i, w, f) => { D[i] = segDist(dp[2 * i], dp[2 * i + 1], f.q); });   // in a fork: the distance of the two as laid, half the width of the road at the node
    const Ds = D.map((_, i) => { let a = 0, k = 0; for (let j = Math.max(0, i - 2); j <= Math.min(m - 1, i + 2); j++) { a += D[j]; k++; } return a / k; });
    inFork(i => { Ds[i] = D[i]; });   // not smoothed: the double line runs in the middle between them
    /* lanes of 3.25 m where OSM gives their number (where the two carriageways run closer than their width, up to the
       middle between them); otherwise guessed from the distance */
    const H = Ds.map(d => plan ? plan.half : lanes ? Math.min(lanes * 1.625, Math.max(1.85, d / 2)) : Math.max(1.85, Math.min(3.4, 1.85 + (d - 8) * 0.5)));
    inFork((i, w, { hS }) => { H[i] = (1 - w) * hS / 2 + w * H[i]; });   // and from a lane of the road to its own width
    const trm = Ds.map((d, i) => { const a = Math.max(0, i - 1), c = Math.min(m - 1, i + 1), tx = dp[2 * c] - dp[2 * a], tz = dp[2 * c + 1] - dp[2 * a + 1], l = Math.hypot(tx, tz) || 1;
      const cx = dp[2 * i] - tz / l * side * d / 2, cz = dp[2 * i + 1] + tx / l * side * d / 2; let t = false; TRK.near(cx, cz, Math.max(0.5, d / 2 - 0.6 * H[i]), () => { t = true; }); return t; });
    /* A narrow median is asphalt: painted under 4 m, or under 4.5 m where tram tracks run in it (by the overpass bridge):
       too narrow for a track bed of its own, the rails lie flush between the lanes as on the bridge. The width is taken
       over В±30 m and runs shorter than 25 m join their neighbours: a median of 4вЂ“5 m (Latgales iela) went from painted to
       grass and back every few metres, the two carriageways each deciding for themselves. */
    const cumD = [0]; for (let i = 1; i < m; i++) cumD.push(cumD[i - 1] + Math.hypot(dp[2 * i] - dp[2 * i - 2], dp[2 * i + 1] - dp[2 * i - 1]));
    const paint = Ds.map((d, i) => { let a = 0, k = 0; for (let j = i; j >= 0 && cumD[i] - cumD[j] <= 30; j--) { a += Ds[j] - 2 * H[j]; k++; } for (let j = i + 1; j < m && cumD[j] - cumD[i] <= 30; j++) { a += Ds[j] - 2 * H[j]; k++; }
      return a / k < (trm[i] ? 4.5 : 4.0); });
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < m;) { let j = i; while (j < m && paint[j] === paint[i]) j++;
      if ((i > 0 || j < m) && (cumD[j - 1] - cumD[i]) < 25) for (let k = i; k < j; k++) paint[k] = !paint[k];
      i = j; }
    const sAt = plan && Ds.map((_, i) => plan.along(dp[2 * i], dp[2 * i + 1])[0]), inn = plan && sAt.map((s, i) => plan.inner(s, Ds[i]));   // a street with a plan of its own: grass between kerbs however narrow, asphalt where it says so
    if (plan) inn.forEach((v, i) => { paint[i] = v === null; });
    // no sidewalk on the outer side where a tram bed runs alongside instead (the ramp west of the overpass)
    const bed = H.map((h, i) => { const a = Math.max(0, i - 1), c = Math.min(m - 1, i + 1), tx = dp[2 * c] - dp[2 * a], tz = dp[2 * c + 1] - dp[2 * a + 1], l = Math.hypot(tx, tz) || 1, o = -side * (h + 1.4);
      let t = false; TRK.near(dp[2 * i] - tz / l * o, dp[2 * i + 1] + tx / l * o, 2.5, () => { t = true; }); return t; });
    return { side, D: Ds, H, paint, trm, bed, inn, out: plan && sAt.map(s => plan.outer(plan.sideOf(plan.along(dp[0], dp[1])[1]), s)) };
  }
  // the diagonal hatching of a painted median from the edge of the lane (off a) to its middle (off b), s the side of it;
  // no stripe where cut(x, z, tx, tz, ex, ez) says the middle of it (x, z) or its far end (ex, ez) lies in a junction
  function hatch(b, p, A, B, s, col, cut) {
    let acc = 0; const n = p.length >> 1;
    for (let i = 0; i < n - 1; i++) {
      const x1 = p[2 * i], z1 = p[2 * i + 1], L = Math.hypot(p[2 * i + 2] - x1, p[2 * i + 3] - z1); if (L < 0.01) continue;
      const tx = (p[2 * i + 2] - x1) / L, tz = (p[2 * i + 3] - z1) / L, nx = -tz * s, nz = tx * s, a = A[i], w = B[i] - A[i];
      for (let t = (6 - acc % 6) % 6; t < L; t += 6) {
        if (w < 1.1) continue;   // no stubs where the median is only just wider than a double line
        const v = b.v, P = (u, o, e) => [x1 + tx * (u + e) + nx * o, z1 + tz * (u + e) + nz * o], m = P(t + w / 2, a + w / 2, 0), e = P(t + w, a + w, 0);
        if (cut(m[0], m[1], tx, tz, e[0], e[1])) continue;
        const q = [P(t, a, -0.2), P(t, a, 0.2), P(t + w, a + w, -0.2), P(t + w, a + w, 0.2)]; for (const [x, z] of q) b.vert(x, 0, z, 0, 1, 0, col);
        b.triUp(v, v + 1, v + 3); b.triUp(v, v + 3, v + 2); }
      acc += L;
    }
  }
  /* Markings stop at junctions. They were drawn straight through every crossing, so the edge lines, centre dashes and
     kerbs of one street ran across the carriageway of the other (on 18. novembra iela at each of its junctions). Now the
     markings are collected while the streets are laid and painted once all of them are known, cut where they enter the
     carriageway of a street that crosses (not the next piece of the same street, nor one running alongside) or a painted
     median. The pedestrian crossings OSM maps as short footways across a main street get a zebra, and the centre and
     lane lines stop at it. */
  const ZR = new SegGrid(30), ZEB = new SegGrid(20), JOBS = [], HATCH = [], STRIPS = []; let zMax = 1;   // ZR: carriageways and painted medians
  const stopZones = new SegGrid(20);
  /* ZFL: per zone, its ends that are the ends of the line (1 the first point, 2 the last). The asphalt ends square there,
     so the capsule does too: a round cap reached past it, into the far side of the road a street ends at and into the
     kerbs and slabs of the narrower street that carries on from a wider one */
  const ZFL = [], addZone = (x1, z1, x2, z2, li, hw, fl = 0) => { ZR.add(x1, z1, x2, z2, li, hw); ZFL.push(fl); if (hw > zMax) zMax = hw; };
  // a landmark's paved floor over a junction (src/landmarks/vienibas-paving.js): every kerb, raised sidewalk, gutter and marking stops there
  const PVZ = new SegGrid(30); for (const c of [...VR_CAPS, ...RG_CAPS, ...FORT_CAPS]) PVZ.add(c[0], c[1], c[2], c[3], -1, c[4]);
  const FIL = new SegGrid(20), FILS = [];   // the rounded corners of the kerbs (corners, below): a segment from the corner to the centre of its arc
  // the polyline p moved off to the side (off: a number, or one per point), mitred at the joints like a ribbon (E as in frame)
  function offPoly(p, off, E = null) {
    const n = p.length >> 1, q = new Array(2 * n);
    for (let i = 0; i < n; i++) { const [tx, tz, m] = frame(p, i, n, E), o = (typeof off === 'number' ? off : off[i]) * m; q[2 * i] = p[2 * i] - tz * o; q[2 * i + 1] = p[2 * i + 1] + tx * o; }
    return q; }
  /* a marking of line li along p at off (a number or one per point), half width w; kind 'k' a kerb, 'e' an edge line,
     'c' a centre or lane line (these also stop at zebras); dash [on, period] for a broken line; keep: per point, where
     the marking runs (all along when absent) */
  function mark(li, p, off, w, col, kind, dash = null, keep = null) {
    const L = sorted[li], q = offPoly(p, off, L.dp === p ? L.je : null), n = q.length >> 1, job = (qq, i0) => JOBS.push({ li, p, i0, q: qq, w, col, kind, dash, gbc: STATE.GBC, sA: kind === 'k' ? Math.sign(typeof off === 'number' ? off : off[0]) : 0 });
    if (!keep) { job(q, 0); return; }
    let s = -1; for (let i = 0; i <= n; i++) { const k = i < n && keep[i]; if (k && s < 0) s = i; if (!k && s >= 0) { if (i - s >= 2) job(q.slice(2 * s, 2 * i), s); s = -1; } } }
  /* the zones near (x, z) within r that may cut a marking of line li running along (tx, tz): the carriageways of the
     streets that cross it and the painted medians (type 0), service roads (1, only the kerbs stop at them) and the zebras
     (2, only the centre and lane lines); each [x1, z1, dx, dz, |d|², radius², type, alongside, flat ends (ZFL)].
     A carriageway running alongside (within 20°: a road beside this one, a ramp or a street forking off at a shallow
     angle) cuts only the kerbs, the gutters and the slabs: the painted lines of the two carriageways of a pair run
     inside each other's capsules, but no kerb or sidewalk may lie on the asphalt of another road (they did, across the
     mouth of every slip road and along the roads that run side by side). Near the node where the two run into each other
     it cuts the lines too: alongside is 2 where the edge lines stop, 3 where the centre line does as well (joinCut). */
  // A road above Latgales cannot trim its markings or pavement, or vice versa.
  const separateLevels = (a, b) => a.junction && b.latgales || b.junction && a.latgales;
  const sameLevel = (a, b, x, z) => !separateLevels(a, b) && (a.gbc === b.gbc ||
    Math.abs((a.gbc?.(x, 0, z) ?? 0) - (b.gbc?.(x, 0, z) ?? 0)) < 0.5);
  const NOLINE = {};
  let asphalt = new SurfaceCuts((i, j, x, z) => sameLevel(sorted[i] || NOLINE, sorted[j] || NOLINE, x, z));
  // The sleepers extend 1.25 m either way, the ballast 1.30 m. Allow for the width of the stone too.
  // RLS: the tracks of the tram and of the railway, whose level crossings are cut the same way.
  const RLS = new SegGrid(20); sorted.forEach((l, li) => { if (l.cls === 8 || l.cls === 9) for (let i = 0; i + 3 < l.pts.length; i += 2) RLS.add(l.pts[i], l.pts[i + 1], l.pts[i + 2], l.pts[i + 3], li, 0); });
  const tramClear = LINE[9][0] / 2 + 0.25, trkSeen = new Int32Array(RLS.s.length / 6);
  const byTrack = (li, x, z) => { let hit = false; RLS.near(x, z, tramClear + 0.01, (id, d, px, pz) => { if (sameLevel(sorted[li], sorted[RLS.s[id * 6 + 4]], px, pz)) hit = true; }); return hit; };   // whether (x, z) lies where line li is cut at a track
  /* Where two streets run into each other at a shallow angle (a ramp, a fork, a slip road), both are laid whole up to the
     node, and their edge lines went on across each other's asphalt, crossing in an X. Near such a node the edge lines of
     both stop at the other's carriageway, and so does the centre line of the one that joins: the one that ends on the
     side of the other, or at a node the one that carries on the road there worse (another name or class, a sharper turn).
     meetOf: for line li [the other line, x, z, whether li is the one that joins] */
  const MEET = new Map(), MEET_R = 90; let met = false;
  function meetOf(li) {
    if (!met) { met = true; const G = new SegGrid(20), add = (i, j, x, z, m) => { let a = MEET.get(i); if (!a) MEET.set(i, a = []); a.push([j, x, z, m]); };
      sorted.forEach((l, i) => { if (l.cls <= 3 && !l.ring) for (let k = 0; k + 3 < l.pts.length; k += 2) G.add(l.pts[k], l.pts[k + 1], l.pts[k + 2], l.pts[k + 3], i, k); });
      const endAt = (l, x, z) => { const p = l.pts, n = p.length; return Math.hypot(p[0] - x, p[1] - z) < 1 ? 0 : Math.hypot(p[n - 2] - x, p[n - 1] - z) < 1 ? 1 : -1; };
      sorted.forEach((l, i) => { if (l.cls > 3 || l.ring) return; const p = l.pts, n = p.length;
        for (const e of [0, 1]) { const x = e ? p[n - 2] : p[0], z = e ? p[n - 1] : p[1], near = new Set(); G.near(x, z, 1, id => { const j = G.s[id * 6 + 4]; if (j !== i) near.add(j); });
          const all = [...near].map(j => ({ j, e: endAt(sorted[j], x, z) })), a = dirFrom(p, e);
          for (const o of all) { if (o.e < 0) { add(i, o.j, x, z, true); add(o.j, i, x, z, false); continue; }
            // both end here: which of them carries on the road opposite better
            const b = dirFrom(sorted[o.j].pts, o.e); if (a[0] * b[0] + a[1] * b[1] < 0) continue;
            const worse = (d, m) => { let w = Infinity; for (const r of all) { if (r.j === o.j || r.e < 0) continue; const R = sorted[r.j], c = dirFrom(R.pts, r.e), t = c[0] * d[0] + c[1] * d[1]; if (t < -0.5) w = Math.min(w, t + (R.name === m.name ? 0 : 2) + (R.cls === m.cls ? 0 : 1)); } return w; };
            const wi = worse(a, l), wj = worse(b, sorted[o.j]); add(i, o.j, x, z, wi > wj || (wi === wj && i < o.j)); } } });
      // a line that begins at the end of another close to such a node goes on with it (the carriageways of Daugavas iela where it leaves the slip road to Cietokšņa iela)
      const more = []; for (const [i, a] of MEET) { const p = sorted[i].pts, n = p.length;
        for (const e of [0, 1]) { const x = e ? p[n - 2] : p[0], z = e ? p[n - 1] : p[1], on = a.filter(m => { const d = Math.hypot(m[1] - x, m[2] - z); return d > 1 && d < 60; }); if (!on.length) continue;
          G.near(x, z, 1, id => { const j = G.s[id * 6 + 4]; if (j === i || endAt(sorted[j], x, z) < 0) return; for (const m of on) if (m[0] !== j) more.push([j, ...m], [m[0], j, m[1], m[2], !m[3]]); }); } }
      for (const [i, j, x, z, m] of more) if (!(MEET.get(i) || []).some(o => o[0] === j)) add(i, j, x, z, m); }
    return MEET.get(li) || ZNONE; }
  // the two carriageways of a pair, or two one-way ramps out of one node, have lines of their own along each other
  const siblings = (a, b) => a.isDual && b.isDual && a.name === b.name && a.cls === b.cls || a.one && b.one;
  const joinCut = (li, lj, x, z) => { if (siblings(sorted[li], sorted[lj])) return 1; let c = 1; for (const m of meetOf(li)) if (m[0] === lj && Math.hypot(m[1] - x, m[2] - z) < MEET_R) c = Math.max(c, m[3] ? 3 : 2); return c; };
  const runLen = r => { let L = 0; for (let k = 0; k < r.length - 2; k += 2) L += Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1]); return L; };
  const ZNONE = []; let zSeen = null, zStamp = 0;
  function zonesNear(li, x, z, r, tx, tz, skip = null) {   // skip(lj): the lines whose carriageways are not wanted
    const me = sorted[li], s = ZR.s, e = ZEB.s; let out = ZNONE; zStamp++;
    const put = (k, g, rr, type, al = false, fl = 0) => { const dx = g[k + 2] - g[k], dz = g[k + 3] - g[k + 1]; if (out === ZNONE) out = []; out.push([g[k], g[k + 1], dx, dz, dx * dx + dz * dz || 1e-9, rr * rr, type, al, fl]); };
    ZR.near(x, z, r + zMax, id => { if (zSeen[id] === zStamp) return; zSeen[id] = zStamp; const k = id * 6, lj = s[k + 4]; if (lj === li || (skip && lj >= 0 && skip(lj))) return; const o = sorted[lj];
      if (separateLevels(me, o)) return;
      if (o.name === me.name && o.cls === me.cls && !(me.one && o.one) && MITER.has(li + ':' + lj)) return;   // the same street continuing through a mitred joint (one-way ramps crossing in a junction do cut each other); a fork of the same name is a crossing
      const dx = s[k + 2] - s[k], dz = s[k + 3] - s[k + 1], l = Math.hypot(dx, dz) || 1;
      put(k, s, s[k + 5] + 0.15, o.cls === 4 ? 1 : 0, Math.abs((dx * tx + dz * tz) / l) > 0.94 && (lj < 0 || o.cls === 4 ? 1 : joinCut(li, lj, x, z)), ZFL[id]); });
    // At a crossing both the edge paint and centre lines stop before the rails.
    // Tracks running along this street still have the ordinary lane markings beside them.
    RLS.near(x, z, r + tramClear, (id, d, px, pz) => {
      if (trkSeen[id] === zStamp) return;
      trkSeen[id] = zStamp;
      const k = id * 6, track = sorted[RLS.s[k + 4]];
      const dx = RLS.s[k + 2] - RLS.s[k], dz = RLS.s[k + 3] - RLS.s[k + 1];
      const parallel = Math.abs(dx * tx + dz * tz) > 0.92 * Math.hypot(dx, dz);
      if (sameLevel(me, track, px, pz)) put(k, RLS.s, tramClear, parallel ? 1 : 0);
    });
    ZEB.near(x, z, r + 3, id => put(id * 6, e, e[id * 6 + 5], 2));
    stopZones.near(x, z, r + 9, id => {
      const k = id * 6, a = stopZones.s;
      put(k, a, a[k + 5], a[k + 4], false, 3);
    });
    PVZ.near(x, z, r + 6, id => put(id * 6, PVZ.s, PVZ.s[id * 6 + 5], 0));
    // the island and the carriageway of a roundabout as one disc out to the middle of the ring (its band is in ZR): no
    // kerb, gutter, sidewalk or line of another street on the island (src/world/roundabouts.js)
    for (const O of RINGS) { if (O.li === undefined || O.li === li || (skip && skip(O.li))) continue;
      const dx = x - O.cx, dz = z - O.cz, rr = O.R + r; if (dx * dx + dz * dz >= rr * rr) continue;
      if (out === ZNONE) out = []; out.push([O.cx, O.cz, 0, 0, 1e-9, O.R * O.R, 0, false, 0]); }
    return out; }
  // whether zone c applies to a marking of this kind ('s': a sidewalk slab)
  function zoneCuts(c, kind) {
    if (c[6] === 2) return kind === 'c' || kind === 'e';
    if (c[6] === 3) return kind === 'c';
    if (c[6] === 1 || c[7]) return kind === 'k' || kind === 'g' || kind === 's' || (c[7] === 2 && kind === 'e') || (c[7] === 3 && (kind === 'e' || kind === 'c'));
    return true;
  }
  function inZones(Z, kind, x, z) {
    for (let j = 0; j < Z.length; j++) { const c = Z[j]; if (!zoneCuts(c, kind)) continue;
      let t = ((x - c[0]) * c[2] + (z - c[1]) * c[3]) / c[4]; if ((t < 0 && c[8] & 1) || (t > 1 && c[8] & 2)) continue;
      t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - c[0] - c[2] * t, ez = z - c[1] - c[3] * t; if (ex * ex + ez * ez < c[5]) return true; }
    return false; }
  // the zones near segment i of the polyline p that line li is drawn along, found once for all the markings of the line
  // (by p: the arc of a sidewalk round the corner of a roundabout's approach is laid as a slab of that street, ringArms)
  const zCache = new Map();
  function segZones(li, p, i) {
    let c = zCache.get(p); if (!c) zCache.set(p, c = []);
    if (c[i] === undefined) { const ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * i + 2], bz = p[2 * i + 3], L = Math.hypot(bx - ax, bz - az) || 1e-9;
      c[i] = zonesNear(li, (ax + bx) / 2, (az + bz) / 2, L / 2 + 9, (bx - ax) / L, (bz - az) / L); }
    return c[i]; }
  // the part of the segment (ax, az) + t (dx, dz), 0 в‰¤ t в‰¤ 1, inside the capsule c (a zone): [t0, t1], or null
  function capInt(ax, az, dx, dz, c) {
    const px = c[0], pz = c[1], ex = c[2], ez = c[3], el2 = c[4], r2 = c[5], dd = dx * dx + dz * dz || 1e-12; let lo = Infinity, hi = -Infinity;
    for (const [cx, cz, fe] of [[px, pz, 1], [px + ex, pz + ez, 2]]) {   // the round ends (not where the line ends: flat there)
      if (c[8] & fe) continue;
      const fx = ax - cx, fz = az - cz, b = fx * dx + fz * dz, disc = b * b - dd * (fx * fx + fz * fz - r2); if (disc <= 0) continue;
      const sq = Math.sqrt(disc); lo = Math.min(lo, (-b - sq) / dd); hi = Math.max(hi, (-b + sq) / dd); }
    // the band between them: 0 в‰¤ along в‰¤ 1 and |across| < r, both linear in t
    const el = Math.sqrt(el2), r = Math.sqrt(r2); let t0 = -Infinity, t1 = Infinity;
    const within = (c0, c1, mn, mx) => { if (Math.abs(c1) < 1e-12) { if (c0 <= mn || c0 >= mx) t0 = Infinity; return; } let u = (mn - c0) / c1, v = (mx - c0) / c1; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); };
    within(((ax - px) * ex + (az - pz) * ez) / el2, (dx * ex + dz * ez) / el2, 0, 1);
    within(((ax - px) * ez - (az - pz) * ex) / el, (dx * ez - dz * ex) / el, -r, r);
    if (t0 < t1) { lo = Math.min(lo, t0); hi = Math.max(hi, t1); }
    return hi <= 0 || lo >= 1 || lo >= hi ? null : [Math.max(0, lo), Math.min(1, hi)];   // a capsule is convex: one interval
  }
  /* The inner line of a carriageway of a pair ends where the two come together before their node: past the middle between
     them it ran on over the other carriageway, across that one's line. overMid: whether (x, z) lies nearer to the other */
  let DUAL = null;
  const overMid = (li, x, z) => { const me = sorted[li];
    if (!DUAL) { DUAL = new SegGrid(20); sorted.forEach((l, i) => { if (l.isDual) for (let k = 0; k + 3 < l.dp.length; k += 2) DUAL.add(l.dp[k], l.dp[k + 1], l.dp[k + 2], l.dp[k + 3], i, 0); }); }
    let own = Infinity, other = Infinity;
    DUAL.near(x, z, 16, (id, d) => { const j = DUAL.s[id * 6 + 4]; if (j === li) own = Math.min(own, d); else if (sorted[j].name === me.name && sorted[j].cls === me.cls && !MITER.has(li + ':' + j)) other = Math.min(other, d); });
    return other < own - 0.05; };
  function crossedCuts(li, ax, az, dx, dz, out) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz)));
    for (let k = 0; k < n; k++) if (overMid(li, ax + dx * (k + 0.5) / n, az + dz * (k + 0.5) / n)) out.push([k / n, (k + 1) / n]); }
  // the runs of a marking outside the zones that apply to its kind
  function clipRuns(J) {
    const q = J.q, n = q.length >> 1, runs = [], kind = J.kind, raised = kind === 'k' || kind === 'g', iv = [];
    let cur = null;
    const atTrack = (x, z) => byTrack(J.li, x, z);
    const end = () => {
      if (cur && cur.length >= 4) {
        const len = runLen(cur), last = cur.length - 2;
        // Two separate track axes can leave a short isolated stone between the tracks.
        const min = raised ? 0.4 : J.dash ? 3.5 : 1.5;
        if (len > min && !(raised && len < 7 && atTrack(cur[0], cur[1]) && atTrack(cur[last], cur[last + 1]))) runs.push(cur);
      }
      cur = null;
    };
    for (let i = 0; i < n - 1; i++) {
      const ax = q[2 * i], az = q[2 * i + 1], bx = q[2 * i + 2], bz = q[2 * i + 3], dx = bx - ax, dz = bz - az; if (dx * dx + dz * dz < 1e-8) continue;
      const Z = segZones(J.li, J.p, J.i0 + i); iv.length = 0;
      for (const c of Z) { if (!zoneCuts(c, kind)) continue; const r = capInt(ax, az, dx, dz, c); if (r) iv.push(r); }
      if (raised) asphalt.cuts(J.li, ax, az, dx, dz, iv, kind === 'k');
      if (J.inner) crossedCuts(J.li, ax, az, dx, dz, iv);
      if (kind === 'g') cornerCuts(J.li, ax, az, dx, dz, iv);
      if (!iv.length) { if (!cur) cur = [ax, az]; cur.push(bx, bz); continue; }
      iv.sort((a, b) => a[0] - b[0]); let t = 0;
      for (const [u, v] of iv) { if (v <= t) continue; if (u > t + 1e-6) { if (!cur) cur = [ax + dx * t, az + dz * t]; cur.push(ax + dx * u, az + dz * u); } end(); t = v; }
      if (t < 1 - 1e-6) cur = [ax + dx * t, az + dz * t, bx, bz];
    }
    end(); return runs;
  }
  /* ---------- cutting the sidewalk slabs ----------
     Every point of a slab edge carries s, where it lies along the line: i at the point i of p, in between as the edge
     runs (a ramp's point, a cut). At one s the two edges face each other across the slab, so a cross-section of it is
     the segment between their points at that s. */
  // The slab tops cut the vertical faces of their neighbours. A triangle stores the index of its piece in sides.
  const sides = [];
  let paving = new SurfaceCuts((i, j, x, z) => sameLevel(sorted[sides[i].S.li], sorted[sides[j].S.li], x, z));
  let fSeen = new Int32Array(0), fStamp = 0;
  /* the parts of the segment (ax, az) + t (dx, dz) along segment si of the line p of street li that no slab of li may
     cover, into out as [t0, t1, F]: the carriageways of the other streets (alongside ones too), a landmark's paved floor,
     the asphalt of the rounded corners (F: the corner) */
  function cutsOf(li, p, si, ax, az, dx, dz, out) {
    for (const c of segZones(li, p, si)) { if (!zoneCuts(c, 's')) continue; const r = capInt(ax, az, dx, dz, c); if (r) out.push(r); }
    asphalt.cuts(li, ax, az, dx, dz, out, true);
    cornerCuts(li, ax, az, dx, dz, out);
  }
  function cornerCuts(li, ax, az, dx, dz, out) {
    const L = Math.hypot(dx, dz), mx = ax + dx / 2, mz = az + dz / 2;
    if (FILS.length) { if (fSeen.length < FILS.length) fSeen = new Int32Array(FILS.length); fStamp++;
      FIL.near(mx, mz, L / 2 + 9, id => { if (fSeen[id] === fStamp) return; fSeen[id] = fStamp; const F = FILS[id]; if (F.li !== undefined && !sameLevel(sorted[li], sorted[F.li], mx, mz)) return; for (const r of filInt(ax, az, dx, dz, F)) out.push([r[0], r[1], F]); }); }
  }
  // Paving is painted in world coordinates without writing depth. Trim both sides of a joint against the
  // finished tops, or even a buried cap paints over the paving. Probe just outside so a shared edge counts too.
  function exposedSkirt(piece, edge, col, flip) {
    const iv = [], q = [], y = [], feet = [];
    const flush = () => {
      if (q.length >= 4) skirt(skirts, q, y, col, flip, feet);
      q.length = y.length = feet.length = 0;
    };
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1], b = edge[i], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (len < 1e-5) continue;
      const d = (flip ? -0.02 : 0.02) / len;
      iv.length = 0;
      paving.cuts(piece, a.x - dz * d, a.z + dx * d, dx, dz, iv);
      if (rgNear(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z))) {   // the floor of Rīgas iela lies over it (src/landmarks/rigas.js)
        const n = Math.ceil(len / 0.4); for (let k = 0; k < n; k++) if (rgPaved(a.x + dx * (k + 0.5) / n, a.z + dz * (k + 0.5) / n)) iv.push([k / n, (k + 1) / n]);
      }
      const add = t => {
        const x = a.x + dx * t, z = a.z + dz * t;
        q.push(x, z); y.push(a.y + (b.y - a.y) * t); feet.push(footAt(x, z));
      };
      let t = 0;
      if (iv.length) {
        iv.sort((u, v) => u[0] - v[0]);
        for (const [lo, hi] of iv) {
          if (hi <= t) continue;
          if ((lo - t) * len > 0.02) { if (!q.length) add(t); add(lo); }
          flush(); t = hi;
        }
      }
      if ((1 - t) * len > 0.02 || !iv.length) { if (!q.length) add(t); add(1); }
    }
    flush();
  }
  // one edge of a slab ({x, z, y, si, s}), cut outside cutsOf: its runs, each point with the segment of p it lies on (i) and s
  function clipEdge(li, p, q) {
    const n = q.length, runs = [], iv = []; let cur = null;
    const end = () => { if (cur && cur.length >= 2) { let len = 0; for (let k = 0; k < cur.length - 1; k++) len += Math.hypot(cur[k + 1].x - cur[k].x, cur[k + 1].z - cur[k].z); const e = cur[cur.length - 1]; if (len > 0.2 && !(len < 7 && byTrack(li, cur[0].x, cur[0].z) && byTrack(li, e.x, e.z))) runs.push(cur); } cur = null; };   // no island of slab between two tracks
    for (let i = 0; i < n - 1; i++) {
      const a = q[i], b = q[i + 1], ax = a.x, az = a.z, dx = b.x - ax, dz = b.z - az; if (dx * dx + dz * dz < 1e-8) continue;
      const si = a.si; iv.length = 0; cutsOf(li, p, si, ax, az, dx, dz, iv);
      const pt = t => ({ x: ax + dx * t, z: az + dz * t, y: a.y + (b.y - a.y) * t, i: si, s: a.s + (b.s - a.s) * t });
      if (!iv.length) { if (!cur) cur = [pt(0)]; cur.push(pt(1)); continue; }
      iv.sort((u, v) => u[0] - v[0]); let t = 0;
      for (const [u, v] of iv) { if (v <= t) continue; if (u > t + 1e-6) { if (!cur) cur = [pt(t)]; cur.push(pt(u)); } end(); t = v; }
      if (t < 1 - 1e-6) cur = [pt(t), pt(1)];
    }
    end(); return runs;
  }
  /* The inner side of a sharp bend: an edge offset further than the bend's radius folds back on itself, a loop of slab over
     the carriageway and over the slab itself. A point of the edge that lies closer to the line than its own offset
     (o, from segments of p within reach along it) is in the fold and goes; the points either side of the fold join. */
  function unfold(q, p, ends) {
    const n = p.length >> 1; if (n < 3) return q;
    const cum = new Float64Array(n); for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
    // the turn of each vertex: a straight run of the line folds nothing, and most of the city is straight
    const bend = new Uint8Array(n); for (let i = 1; i < n - 1; i++) { const ax = p[2 * i] - p[2 * i - 2], az = p[2 * i + 1] - p[2 * i - 1], bx = p[2 * i + 2] - p[2 * i], bz = p[2 * i + 3] - p[2 * i + 1], l = Math.hypot(ax, az) * Math.hypot(bx, bz);
      if (l > 1e-9 && ((ax * bx + az * bz) / l < 0.985 || Math.abs(ax * bz - az * bx) / l > 0.06 * (Math.hypot(ax, az) + Math.hypot(bx, bz)))) bend[i] = 1; }   // a corner, or a point of a curve of under 8 m
    const segD = (x, z, j) => { const ax = p[2 * j], az = p[2 * j + 1], dx = p[2 * j + 2] - ax, dz = p[2 * j + 3] - az, l2 = dx * dx + dz * dz || 1e-12; let t = ((x - ax) * dx + (z - az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(ax + dx * t - x, az + dz * t - z); };
    const out = [];
    for (const o of q) {
      // The shared end of a fork is measured across the stem, not across the divergent arm.
      if (o.s === 0 && ends?.[0]?.[2] || o.s === n - 1 && ends?.[1]?.[2]) { out.push(o); continue; }
      const d = o.o - 0.1, si = Math.min(n - 2, o.si), reach = 4 * o.o + 2; let keep = true;
      if (d > 0.2) {
        let j0 = si, j1 = si; while (j0 > 0 && cum[si] - cum[j0] < reach) j0--; while (j1 < n - 2 && cum[j1] - cum[si + 1] < reach) j1++;
        let any = false; for (let j = j0 + 1; j <= j1; j++) if (bend[j]) { any = true; break; }
        if (any) for (let j = j0; j <= j1 && keep; j++) if (segD(o.x, o.z, j) < d) keep = false;
      }
      if (keep) out.push(o);
    }
    return out;
  }
  // the point of the edge P (points with s, ascending) at s
  function atS(P, s) {
    if (s <= P[0].s) return P[0]; const m = P.length; if (s >= P[m - 1].s) return P[m - 1];
    let lo = 0, hi = m - 1; while (hi - lo > 1) { const h = (lo + hi) >> 1; if (P[h].s <= s) lo = h; else hi = h; }
    const a = P[lo], b = P[hi], t = (s - a.s) / ((b.s - a.s) || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, s }; }
  /* Where a point q of the edges A, B of a piece of sidewalk along the line p lies in its paving: the metres along the
     middle of the piece, and out from its side by the road, square to the line — so the courses bend with the street */
  function layWalk(p, A, B) {
    const n = p.length >> 1, along = new Map(), S = new Set(); for (const q of A) S.add(q.s); for (const q of B) S.add(q.s);
    let u = 0, x0 = NaN, z0 = 0;
    for (const s of [...S].sort((a, b) => a - b)) { const a = atS(A, s), b = atS(B, s), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; if (x0 === x0) u += Math.hypot(x - x0, z - z0); along.set(s, u); x0 = x; z0 = z; }
    const out = q => { const i = 2 * Math.max(0, Math.min(n - 2, Math.floor(q.s))), dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1]; return Math.abs((q.x - p[i]) * dz - (q.z - p[i + 1]) * dx) / (Math.hypot(dx, dz) || 1); };
    let o = Infinity; for (const q of A) o = Math.min(o, out(q)); for (const q of B) o = Math.min(o, out(q));
    return q => [along.get(q.s), out(q) - o];
  }
  /* The pieces of a slab, from the runs r0, r1 of its two edges q0, q1: a piece lies wherever at least one edge is free.
     Where the other edge is cut, that side follows the first cut across from the free edge, cross-section by
     cross-section: a slab ends along the edge of the carriageway that crosses it at any angle, round the arc of a
     rounded corner, and narrows beside a road that runs alongside it. The two
     edges used to be cut each on its own and paired run by run; where the counts differed (a capsule grazing one edge, a
     fork) the slab was laid uncut with square ends on the runs of the centre line — a third of the slabs of the city,
     lying across the carriageways they met. */
  function slabPieces(li, p, q0, q1, r0, r1) {
    const n = p.length >> 1, cum = new Float64Array(n); for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]);
    const metres = s => { const i = Math.max(0, Math.min(n - 2, Math.floor(s))); return cum[i] + (cum[i + 1] - cum[i]) * (s - i); };
    const I = r => r.map(run => [run[0].s, run[run.length - 1].s]), I0 = I(r0), I1 = I(r1);
    const comps = []; for (const [a, b] of [...I0, ...I1].sort((u, v) => u[0] - v[0])) { const c = comps[comps.length - 1]; if (c && a <= c[1] + 1e-6) c[1] = Math.max(c[1], b); else comps.push([a, b]); }
    const iv = [];
    // the X side of a piece over [sa, sb], where X (the original edge qX) is cut and Y (runs rY) is free: cross-sections from Y towards X
    const narrow = (qX, rY, IY, sa, sb, out, first, last) => {
      const S = [sa, sb], m0 = metres(sa), m1 = metres(sb), step = m1 - m0 < 15 ? 0.4 : 1.5;
      for (let k = 1, K = Math.floor((m1 - m0) / step); k <= K; k++) { const mt = m0 + k * step; let lo = sa, hi = sb; for (let it = 0; it < 30; it++) { const h = (lo + hi) / 2; if (metres(h) < mt) lo = h; else hi = h; } S.push(lo); }
      for (const P of [qX, ...rY]) for (const o of P) if (o.s > sa && o.s < sb) S.push(o.s);
      S.sort((u, v) => u - v);
      for (let k = 0; k < S.length; k++) { const s = S[k]; if ((k === 0 && !first) || (k === S.length - 1 && !last) || (k > 0 && s - S[k - 1] < 1e-5)) continue;
        let ry = 0; while (ry < IY.length - 1 && IY[ry][1] < s) ry++;
        const Y = atS(rY[ry], s), X = atS(qX, s), dx = X.x - Y.x, dz = X.z - Y.z, L = Math.hypot(dx, dz), si = Math.max(0, Math.min(n - 2, Math.floor(s)));
        let t = 1; if (L > 1e-3) { iv.length = 0; cutsOf(li, p, si, Y.x, Y.z, dx, dz, iv); for (const c of iv) if (c[0] < t) t = c[0]; t = Math.max(0, t - 0.03 / L); }
        out.push({ x: Y.x + dx * t, z: Y.z + dz * t, y: Y.y + (X.y - Y.y) * t, i: si, s }); } };
    const side = (rX, IX, qX, rY, IY, ca, cb) => {
      const out = [], runs = rX.filter((_, k) => IX[k][0] >= ca - 1e-6 && IX[k][1] <= cb + 1e-6); let s = ca, prev = false;
      for (const run of runs) { if (run[0].s > s + 1e-4) narrow(qX, rY, IY, s, run[0].s, out, !prev, false); for (const o of run) out.push(o); s = run[run.length - 1].s; prev = true; }
      if (cb > s + 1e-4) narrow(qX, rY, IY, s, cb, out, !prev, true);
      return out; };
    const pieces = [];
    for (const [ca, cb] of comps) {
      // the runs of the other edge within the piece, for the cross-sections
      const sub = (r, I) => { const R = [], J = []; r.forEach((run, k) => { if (I[k][0] >= ca - 1e-6 && I[k][1] <= cb + 1e-6) { R.push(run); J.push(I[k]); } }); return [R, J]; };
      const [R0, J0] = sub(r0, I0), [R1, J1] = sub(r1, I1);
      const A = R0.length || R1.length ? side(R0, J0, q0, R1, J1, ca, cb) : [], B = side(R1, J1, q1, R0, J0, ca, cb);
      if (A.length >= 2 && B.length >= 2) pieces.push([A, B]);
    }
    return pieces;
  }
  // pedestrian crossings: a short footway (under 45 m) across the carriageway of a main street (classes 0-2) at more than 65В°
  function zebras() {
    const MAPPED = [...CROSSINGS_LAT, ...CROSSINGS_PAR, ...CROSSINGS_VAL, ...CROSSINGS_SAU, ...CROSSINGS_IMA, ...CROSSINGS_KVA, ...CROSSINGS_LAC, ...CROSSINGS_KAN, ...CROSSINGS_CIE, ...CROSSINGS_VIE, ...CROSSINGS_SPO, ...CROSSINGS_VNB, ...CROSSINGS_STA, ...CROSSINGS_SMI, ...CROSSINGS_JAT, ...CROSSINGS_VAR, ...CROSSINGS_JEL, ...CROSSINGS_KAU, ...CROSSINGS_PIE];
    const out = [], seen = new Set(), s = ZR.s;
    for (const f of sorted) { if (f.cls !== 6) continue; const p = f.pts; let len = 0; for (let i = 0; i < p.length - 2; i += 2) len += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (len > 45) continue;
      for (let i = 0; i < p.length - 2; i += 2) { const cx = p[i], cz = p[i + 1], ex = p[i + 2] - cx, ez = p[i + 3] - cz, fl = Math.hypot(ex, ez); if (fl < 0.5) continue;
        ZR.near(cx + ex / 2, cz + ez / 2, fl / 2 + 0.5, id => { const k = id * 6, lj = s[k + 4], o = sorted[lj]; if (o.cls > 2 || !o.zone) return;
          const px = s[k], pz = s[k + 1], rx = s[k + 2] - px, rz = s[k + 3] - pz, rl = Math.hypot(rx, rz); if (rl < 0.5 || (s[k + 5] !== o.zone && !o.varied)) return;   // not a median
          if (Math.abs((rx * ex + rz * ez) / (rl * fl)) > 0.42) return;
          const den = rx * ez - rz * ex; if (Math.abs(den) < 1e-9) return;
          const t = ((cx - px) * ez - (cz - pz) * ex) / den, u = ((cx - px) * rz - (cz - pz) * rx) / den; if (t < 0 || t > 1 || u < 0 || u > 1) return;
          const x = px + rx * t, z = pz + rz * t, key = lj + ':' + Math.round(x / 5) + ',' + Math.round(z / 5); if (seen.has(key)) return; seen.add(key);
          out.push({ x, z, tx: rx / rl, tz: rz / rl, hw: s[k + 5], li: lj }); }); } }
    // on 18. novembra iela the crossings OSM maps as nodes replace the guess: a zebra where marked, none where not
    if (N18 >= 0) {
      const kept = out.filter(Z => sorted[Z.li].name !== N18); out.length = 0; out.push(...kept);
      for (const [x, z, marked] of CROSSINGS) { if (!marked) continue; let best = null;
        ZR.near(x, z, 2, (id, d, px, pz) => { const k = id * 6, lj = s[k + 4], o = sorted[lj]; if (o.name !== N18 || (s[k + 5] !== o.zone && !o.varied) || (best && d >= best.d)) return;
          const rx = s[k + 2] - s[k], rz = s[k + 3] - s[k + 1], rl = Math.hypot(rx, rz) || 1; best = { d, x: px, z: pz, tx: rx / rl, tz: rz / rl, hw: s[k + 5], li: lj }; });
        if (best) out.push(best); } }
    // around Latgales iela and its roundabouts, along Parādes, Valkas and Imantas iela the same from the crossings OSM maps there, on any street drawn with a zone
    { const kept = out.filter(Z => !MAPPED.some(([x, z]) => Math.hypot(Z.x - x, Z.z - z) < 6)); out.length = 0; out.push(...kept); }
    for (const [x, z, marked] of MAPPED) { if (!marked) continue; let best = null;
      ZR.near(x, z, 2.5, (id, d, px, pz) => { const k = id * 6, lj = s[k + 4], o = sorted[lj]; if (!o.zone || (s[k + 5] !== o.zone && !o.varied) || (best && d >= best.d)) return;
        const rx = s[k + 2] - s[k], rz = s[k + 3] - s[k + 1], rl = Math.hypot(rx, rz) || 1; best = { d, x: px, z: pz, tx: rx / rl, tz: rz / rl, hw: s[k + 5], li: lj }; });
      if (best) out.push(best); }
    return out; }
  const N18 = C.names.indexOf('18. novembra iela');
  /* the bridges no landmark draws: their decks first, for a footbridge takes the level of the street beside it
     (src/world/small-bridges.js) */
  const halfOf = l => { const t = l.cls <= 3 && !l.ring ? tagsOf(l.pts) : null; return l.ring ? l.ring.hw : l.hw || (t && t.hw && !t.oneway ? t.hw : LINE[l.cls][0] / 2); };   // a narrower country road where OSM says so (src/world/street-tags.js); a roundabout by its size (src/world/roundabouts.js)
  const decks = new Map();
  for (let li = 0; li < sorted.length; li++) { const l = sorted[li], { cls, pts } = l;
    if (!l.bridge || cls > 9 || !LINE[cls] || vbOnLine(pts) || gubOnLine(pts) || airOnLine(pts) || yardBridgeOnLine(pts) || fortYardLine(cls, pts) || spwTrackLine(cls, pts) || fortBridgeLine(pts) || pondBridgeLine(pts) || smOnLine(pts) || jnOf(pts)) continue;
    if (cls === 8 ? rbOnLine(pts) || l.karklu || l.twin || onVidzemes(pts) || onDaugavas(pts) : TERR.on && ovTouches(bbox(pts))) continue;
    decks.set(li, smallDeck(l, pts, halfOf(l), tagsOf(pts))); }
  joinDecks();
  const roadLit = new Set();   // the plans of single carriageways whose lamps stand
  // a walk of the plan of a street: of asphalt, or of pavers in the pattern it says
  const planSlab = (li, w) => { const asph = w.look === -1; walkSlabV(walk, extra, li, w.p, w.A, w.B, asph ? ASPH_WALK : PAVE, null, asph ? walkAsph : null); if (!asph && w.look !== undefined) SLABS[SLABS.length - 1].lay = w.look; };
  let parkWall = null;   // the grey walls on the low walls of the parks (parkWallSkip), made at the first grey wall
  for (let li = 0; li < sorted.length; li++) {
    if (due()) await pause();
    const l = sorted[li], { cls, pts } = l; const n = pts.length >> 1;
    if (cls === 12 || cls === 13 || cls === 14) {
      if (fortSkipLine(cls, pts) || gfSkipLine(cls, pts) || worksSkipLine(cls, pts)) continue;   // the fortress draws its own walls and earthworks, industry.js the walls of the works
      if (cls === 12 && (parkWall ??= parkWallSkip(window.PARKS))(pts)) continue;   // a low wall of a park, which src/landmarks/parks.js draws (src/world/landmark-fences.mjs)
      /* an embankment is in the terrain model already (bare earth by lidar). The ridge, 3 m high and 10 m wide, came from
         before the terrain: it stood a second time on the top edge where OSM draws the line, so on the dam of Daugavas iela
         two of them walled in the street and covered its carriageway */
      if (cls === 14 && TERR.on) continue;
      const h = cls === 13 ? 5.5 : cls === 12 ? 2 : 3, hw = cls === 13 ? 1.1 : cls === 12 ? 0.2 : 5, col = hb(cls === 13 ? '#8a6e5c' : cls === 12 ? '#a39d92' : '#6b8a4d');
      for (let i = 0; i < n - 1; i++) {
        const x1 = pts[2 * i], z1 = pts[2 * i + 1], x2 = pts[2 * i + 2], z2 = pts[2 * i + 3]; const L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.2) continue;
        const nx = (z2 - z1) / L * hw, nz = -(x2 - x1) / L * hw;
        if (cls === 14) { polyA(extra, [[x1 + nx, 0, z1 + nz], [x2 + nx, 0, z2 + nz], [x2, h, z2], [x1, h, z1]], col, nx, 2, nz); polyA(extra, [[x1 - nx, 0, z1 - nz], [x2 - nx, 0, z2 - nz], [x2, h, z2], [x1, h, z1]], sh(col, 0.9), -nx, 2, -nz); }
        else {
          polyA(extra, [[x1 + nx, 0, z1 + nz], [x2 + nx, 0, z2 + nz], [x2 + nx, h, z2 + nz], [x1 + nx, h, z1 + nz]], col, nx, 0, nz);
          polyA(extra, [[x1 - nx, 0, z1 - nz], [x2 - nx, 0, z2 - nz], [x2 - nx, h, z2 - nz], [x1 - nx, h, z1 - nz]], col, -nx, 0, -nz);
          polyA(extra, [[x1 + nx, h, z1 + nz], [x2 + nx, h, z2 + nz], [x2 - nx, h, z2 - nz], [x1 - nx, h, z1 - nz]], sh(col, 1.1), 0, 1, 0);
          if (cls !== 12) { COL.add(x1, z1, x2, z2, hw, 0); continue; }
          // a grey wall is a fence the body climbs over (src/world/climb-tags.mjs): in pieces of 3 m at most, each with
          // the top of the wall over the ground under it
          const k = Math.max(1, Math.ceil(L / 3));
          for (let j = 0; j < k; j++) {
            const ax = x1 + (x2 - x1) * j / k, az = z1 + (z2 - z1) * j / k, bx = x1 + (x2 - x1) * (j + 1) / k, bz = z1 + (z2 - z1) * (j + 1) / k;
            wallSegment(ax, az, bx, bz, hw, Math.max(terrainH(ax, az), terrainH(bx, bz)) + h, -Infinity, WALL_TAG);
          }
        }
      }
      continue;
    }
    const def = LINE[cls]; if (!def) continue;
    if (cls === 10 || cls === 11) { // drop river centre lines that run inside the river polygon
      let inside = 0; for (let i = 0; i < n - 1; i++) if (inWater((pts[2 * i] + pts[2 * i + 2]) / 2, (pts[2 * i + 1] + pts[2 * i + 3]) / 2)) inside++;
      if (inside > (n - 1) * 0.3) continue;
    }
    l.bb = bbox(pts); l.w = l.lay === undefined ? def[0] : 2 * l.hw; LINES.push(l);
    if (fortYardLine(cls, pts)) continue;
    if (spwTrackLine(cls, pts)) continue;   // the speedway track: lmSpeedway lays the whole track, the line stays on the map
    const tag0 = cls <= 3 && !l.ring ? tagsOf(pts) : null, hw = halfOf(l);
    if (l.bridge && vbOnLine(pts)) {   // on VienД«bas tilts: lmVienibas draws the deck, the line still guides traffic and walking
      if (cls <= 4) for (let i = 0; i < n - 1; i++) CARROAD.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], hw, cls);
      for (let i = 0; i < n - 1; i++) ROAD.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], hw + (cls <= 3 ? 2.6 : 0), cls <= 7 ? l.name : -1);
      continue;
    }
    if (l.bridge && gubOnLine(pts)) {   // the boardwalk at GubiЕЎДЌes ezers: lmGubisce draws its deck of planks, the line still guides walking
      for (let i = 0; i < n - 1; i++) ROAD.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], hw, l.name);
      continue;
    }
    if (l.bridge && (airOnLine(pts) || yardBridgeOnLine(pts))) {   // the footbridge by the station (lmStationBridge); the air bridge to JaunДЃ ForЕЎtadte: lmAirBridge draws it and sets its heights
      for (let i = 0; i < n - 1; i++) ROAD.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], hw, l.name);
      continue;
    }
    // on the overpass of 18. novembra iela everything but the railway under it follows the corridor's own profile
    const onOv = TERR.on && cls !== 8 && cls !== 10 && cls !== 11 && ovTouches(l.bb);
    // cut where the ground bends under the middle or under the outer edges of the sidewalks (or the gravel shoulders)
    const reach = (tag0 && tag0.lanes >= 4 ? Math.max(hw, 6.5) : hw) + (cls > 3 ? 0.3 : tag0 && tag0.rural ? 1.2 : tag0 && tag0.walk ? Math.max(...[tag0.walk, tag0.walk.left, tag0.walk.right].map(w => w ? w.verge + 2 * w.hw : 0)) : 2.7);
    const onBridge = l.bridge && cls !== 10 && cls !== 11 && TERR.on && !onOv;
    const parkPath = DUBROVIN?.path(l); if (parkPath && l.lay === undefined) { l.lay = PAVER.lay; l.col = PAVER.col; }   // one paving in all of the park
    let dp = onOv ? ovDensify(densify(pts, 0.15, reach)) : onBridge && smOnLine(pts) ? ovDensify(densify(pts, 0.15, reach), 3) : decks.has(li) && cls !== 8 ? ovDensify(densify(pts, 0.15, reach), 1) : TERR.on ? densify(pts, parkPath ? 0.015 : 0.15, reach) : pts;   // on Smilšu ielas pārvads a point every 3 m: the chords of its crest sank under the slab; on a small bridge every metre, its deck leans across towards its ends
    if (decks.has(li) && cls !== 8 && dp.length >= 4) dp = lapEnds(dp, 0.06);   // over the street at its ends: the ground showed through the hair of a gap between the two
    const sm = tag0?.smRamp ? smRamp(dp, tag0.smRamp) : null;
    if (sm) dp = sm.p;
    const archPath = sm ? dp : TERR.on && cls === 4 ? rigasArchPath(pts) : pts;
    let railSpan = null, jn = false; const onSm = onBridge && smOnLine(pts);   // Smilšu ielas pārvads: its own profile, lmSmilsu draws the structure
    const onRigasArch = TERR.on && NAMES[l.name] === 'Daugavas iela'
      && l.bb[0] < -1918 && l.bb[2] > -1918 && l.bb[1] < 1608 && l.bb[3] > 1608;
    if (sm?.lift && TERR.on) STATE.GBC = sm.lift;
    else if (onRigasArch) STATE.GBC = rigasArchRoadComp;
    else if (onOv) STATE.GBC = ovComp;
    else if (onSm) { const B = smBridge(pts, hw + (cls <= 3 ? 2.7 : 0.3)); STATE.GBC = bridgeDeck(B); }
    else if (onBridge) {
      const B = decks.get(li) || bridgeOf(pts, hw + (cls <= 3 ? 2.7 : 0.3));
      // a railway bridge: its deck at the rails' own profile (the ground at the ends of a short bridge over a street is the street,
      // and so may be the end of the profile of a line that meets it there)
      if (cls === 8 && TERR.on) {   // the rails run level (1.2 % at most): no end of the deck lower than that below the higher one
        if (l.karklu || l.twin || onVidzemes(pts) || onDaugavas(pts)) railSpan = B;
        const h0 = railEndH(pts[0], pts[1]) ?? -1e9, h1 = railEndH(pts[pts.length - 2], pts[pts.length - 1]) ?? -1e9, top = Math.max(h0, h1, B.H0, B.H1), low = top - 0.012 * B.L;
        B.H0 = Math.max(B.H0, h0, low); B.H1 = Math.max(B.H1, h1, low);
      }
      jn = jnFix(B); STATE.GBC = bridgeDeck(B);
    }
    else STATE.GBC = TERR.on && cls !== 10 && cls !== 11 && cutTouches(l.bb) ? cutComp : null;   // the road of the Latgales iela cutting keeps its profile
    if (cls === 10 || cls === 11) for (let i = 0; i < n - 1; i++) STREAM.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], hw, 0);
    l.gbc = STATE.GBC;
    l.junction = jn;
    l.latgales = NAMES[l.name] === 'Latgales iela';
    l.isDual = false;
    const tags = cls <= 3 && !l.ring ? tagsOf(pts) : null, lanes4 = !!tags && tags.lanes >= 4, rural = !!tags && !!tags.rural, one = !!tags && !!tags.oneway, paved = !!tags && !!tags.paved; l.one = one;
    l.hw = hw; l.rural = rural; l.lanes4 = lanes4;   // read by the street wear (covers, patches, weeds)
    l.plain = !paved && !one && !sm && archPath === pts && !l.ring && !onOv; l.dirt = cls === 7 || rural && !!tags.gravel;   // read by the corners of the lanes
    const plan = tags && tags.plan || null, road = tags && tags.road || null; if (plan || road) dp = (plan || road).cut(dp);
    const dual = cls <= 3 && l.name >= 0 && !jn && !one && !l.ring && !tags?.way ? dualOf(li, pts, dp, tags && tags.lanes, plan) : null; l.isDual = !!dual; l.way = !!tags?.way; l.side = dual ? dual.side : l.way ? -1 : 0;   // side: where the other carriageway of a pair is (+1 right of the line, the way it runs); way: the whole carriageway goes the way of the line (Viestura iela), as one of a pair whose other is on the left
    const taper = cls <= 3 && !dual && !sm && !one && !paved && !lanes4 && !onOv && !l.ring && !tags?.walk && !road && !decks.has(li) ? taperOf(li, dp, hw) : null; if (taper) dp = taper.dp;
    let je = sm ? sm.ends : jointEnds(li, dp);
    // Close the depth between the raised lawns just under the paving. Otherwise the buried ends
    // of lamps and trees show through the paths, whose ordinary depth lies 20 cm below them.
    if (parkPath) ribbon(pathDepth, dp, 0, hw + 0.16, lineCol[cls], -0.01, je);
    if (dual && je) for (const e of [0, 1]) {
      if (je[e]?.[2]) dual.H[e ? dual.H.length - 1 : 0] = je[e][2];
    }
    l.dp = dp; l.je = je;   // after dualOf, which may move the ends of dp
    // four lanes: across the overpass from guard rail to guard rail, elsewhere 13 m where OSM says so
    const W = dual ? null : sm ? sm.widths : onOv && cls === 0 ? ovWidths(dp, lanes4 ? 6.5 : hw) : lanes4 ? new Array(dp.length >> 1).fill(6.5) : null;
    const firstTri = groups[4].ni;
    let hwC = hw;   // the half width that traffic, the tram tracks and the lamps go by
    if (dual) {   // one carriageway of a pair: s is the side of the other one
      const { side: s, D, H, paint, trm, inn, out } = dual, m = dp.length >> 1, A = [], B = [];
      // a painted median: each carriageway's asphalt reaches 0.3 m past the middle, so the two always meet
      for (let i = 0; i < m; i++) { const inner = paint[i] ? D[i] / 2 + 0.3 : inn ? inn[i] : H[i], outer = out ? out[i] : H[i]; if (s > 0) { A.push(-outer); B.push(inner); } else { A.push(-inner); B.push(outer); } }
      carriage(groups[def[2]], dp, A, B, lineCol[cls], je);
      for (let i = 0; i < m - 1; i++) if (paint[i] && paint[i + 1]) {   // a painted median cuts the markings of the streets crossing it; tracks in it lie flush
        const o = j => { const a = Math.max(0, j - 1), c = Math.min(m - 1, j + 1), tx = dp[2 * c] - dp[2 * a], tz = dp[2 * c + 1] - dp[2 * a + 1], l = Math.hypot(tx, tz) || 1; return [dp[2 * j] - tz / l * s * D[j] / 2, dp[2 * j + 1] + tx / l * s * D[j] / 2]; };
        const p0 = o(i), p1 = o(i + 1);
        addZone(p0[0], p0[1], p1[0], p1[1], li, Math.max(0.3, (D[i] + D[i + 1]) / 4 - (H[i] + H[i + 1]) / 2 + 0.05), plan ? (i && paint[i - 1] ? 0 : 1) | (i < m - 2 && paint[i + 2] ? 0 : 2) : 0);
        if (trm[i] && trm[i + 1]) MED.add(p0[0], p0[1], p1[0], p1[1], (D[i] + D[i + 1]) / 4, 0); }
      if (!plan) mark(li, dp, H.map(h => -s * (h - 0.3)), 0.07, WHITE, 'e');                                          // the outer edge line
      /* the inner line: half of the double line on a narrow median, the lane's edge where it is wider (hatched up to the
         middle) or not painted; none where tram tracks run in the median */
      const narrow = D.map((d, i) => paint[i] && d - 2 * H[i] < 1.4), off = D.map((d, i) => s * (narrow[i] ? d / 2 - 0.13 : paint[i] ? H[i] - 0.05 : H[i] - 0.3));
      // the two halves of the double line part over 15 m, not in one step to the edges of the lanes
      const cum = [0]; for (let i = 1; i < m; i++) cum.push(cum[i - 1] + Math.hypot(dp[2 * i] - dp[2 * i - 2], dp[2 * i + 1] - dp[2 * i - 1]));
      const ease = off.map((o, i) => { if (!paint[i]) return o; let a = 0, k = 0, mix = false;
        for (const dir of [-1, 1]) for (let j = dir < 0 ? i : i + 1; j >= 0 && j < m && paint[j] && Math.abs(cum[j] - cum[i]) <= 7.5; j += dir) { a += Math.abs(off[j]); k++; if (narrow[j] !== narrow[i]) mix = true; }
        return mix ? s * Math.min(a / k, D[i] / 2 - 0.13) : o; });
      const j0 = JOBS.length; if (!plan) mark(li, dp, ease, 0.065, WHITE, 'c', null, trm.map(t => !t)); for (let j = j0; j < JOBS.length; j++) JOBS[j].inner = true;
      if (!plan) HATCH.push({ li, p: dp, A: H.map((h, i) => paint[i] && !narrow[i] && !trm[i] ? Math.abs(ease[i]) + 0.15 : 0), B: D.map((d, i) => paint[i] && !narrow[i] && !trm[i] ? d / 2 : 0), s, gbc: STATE.GBC });
      hwC = H.slice().sort((a, b) => a - b)[H.length >> 1];
      mark(li, dp, 0, 0.07, WHITE, 'c', [3, 9], H.map(h => h >= 3));                                      // the line between two lanes, where there are two
      const wk = H.map((h, i) => dual.bed[i] ? h + 0.1 : h + 2.7);   // a sidewalk of no width beside a tram bed
      if (plan) for (const w of plan.slabs(dp, plan.sideOf(plan.along(dp[0], dp[1])[1]))) planSlab(li, w);
      else walkSlabV(walk, extra, li, dp, H.map((h, i) => s > 0 ? -wk[i] : h + 0.1), H.map((h, i) => s > 0 ? -(h + 0.1) : wk[i]), PAVE, je);
      if (inn) { const keep = inn.map(v => v !== null); mark(li, dp, inn.map(v => s * ((v || 1) + 0.08)), 0.06, CURB, 'k', null, keep); mark(li, dp, inn.map(v => s * ((v || 1) - 0.02)), 0.09, GUT, 'g', null, keep); }   // the kerbs of the grass between
      const HO = out || H;
      mark(li, dp, HO.map(h => -s * (h + 0.08)), 0.06, CURB, 'k');
      mark(li, dp, HO.map(h => -s * (h - 0.02)), 0.09, GUT, 'g');   // the gutter shadow at the kerb foot
    } else if (road) {   /* a single carriageway with a plan of its own (Kandavas iela by its roundabouts): how far either kerb is from the
         line at every point of it, the walks where they lie; the lines on it are strokes of the plan */
      const m = dp.length >> 1, S = Array.from({ length: m }, (_, i) => road.along(dp[2 * i], dp[2 * i + 1])), g = S[m - 1][0] > S[0][0] ? 1 : -1, H = sg => S.map(([s, d]) => road.outer(sg * g, s, d)), HR = H(1), HL = H(-1);
      const lane = (K, sg) => road.strip ? K.map((h, i) => h - road.strip(sg * g, S[i][0])) : K;   // strip: paved inside the kerb, where the asphalt stops short of it (the lines of the plan)
      carriage(groups[def[2]], dp, lane(HL, -1).map(h => -h), lane(HR, 1), lineCol[cls], je);
      for (const w of road.slabs(dp)) planSlab(li, w);
      for (const [sg, K] of [[1, HR], [-1, HL]]) {
        const B = road.shoulder && S.map(([s]) => road.shoulder(sg * g, s)), keep = B && B.some(Boolean) ? B.map(w => !w) : null;   // shoulder: gravel beside the asphalt, without a kerb (Jelgavas iela past the railway)
        mark(li, dp, K.map(h => sg * (h + 0.08)), 0.12, CURB, 'k', null, keep); mark(li, dp, K.map(h => sg * (h - 0.02)), 0.09, GUT, 'g', null, keep);
        if (keep) for (let i = 0, a = -1; i <= m; i++) { if (i < m && B[i]) { if (a < 0) a = i; continue; } if (a >= 0 && i - a > 1) { const p = dp.slice(2 * a, 2 * i), E = K.slice(a, i), e = E.map((h, j) => sg * (h + B[a + j] - IN)); ribbonV(groups[2], p, E.map(h => sg * (h - 0.05)), e, GRAVEL); runOut(groups[2], p, e, e.map(v => v + sg * (IN + OUT)), GRAVEL); } a = -1; }
      }
    } else if (W) {   // 18. novembra iela with four lanes: a double centre line, broken lines between the lanes, the trams in the inner two
      const H = W, four = H.map(h => h >= 6);
      carriage(groups[def[2]], dp, H.map(h => -h), H, lineCol[cls], je);
      const ws4 = tags && tags.walkSide;   // a sidewalk on one side only (the overpass at Smilšu iela: a walkway apart on its south side)
      if (!ws4 || ws4 > 0) walkSlabV(walk, extra, li, dp, H.map(h => h + 0.1), H.map(h => h + 2.7), PAVE, je); if (!ws4 || ws4 < 0) walkSlabV(walk, extra, li, dp, H.map(h => -h - 2.7), H.map(h => -h - 0.1), PAVE, je);
      for (const sg of [1, -1]) {
        mark(li, dp, H.map(h => sg * (h + 0.08)), 0.12, CURB, 'k');
        mark(li, dp, H.map((h, i) => sg * (sm ? sm.edges[i] : h - 0.45)), 0.07, WHITE, 'e');
        if (sm) mark(li, dp, sm.middle.map(d => sg * d), 0.06, WHITE, 'c');
        else mark(li, dp, sg * 0.12, 0.06, WHITE, 'c', null, four);
        mark(li, dp, H.map(h => sg * h / 2), 0.07, WHITE, 'c', [3, 9], four); }                           // between the lanes
      if (!sm) mark(li, dp, 0, 0.07, WHITE, 'c', [3, 9], four.map(f => !f));                               // past the overpass, two lanes again
      hwC = H.slice().sort((a, b) => a - b)[H.length >> 1];
      for (const sg of [1, -1]) mark(li, dp, H.map(h => sg * (h - 0.02)), 0.09, GUT, 'g');   // the gutter shadow at each kerb
    } else if (one) {   // a one-way ramp (OSM oneway): its lanes of 3.5 m with margins, kerbs and edge lines, no sidewalk
      const h1 = tags.hw || Math.max(2.6, tags.lanes * 1.75 + 0.85);
      const cut = sm ? null : splitApart(li, pts, dp, h1);
      if (cut) { const at = jointEnds(li, dp); l.je = je = cut[0] || cut[1] ? [cut[0] || at?.[0] || null, cut[1] || at?.[1] || null] : at; }
      const ramp = TERR.on && joinVienibas(dp, je, h1);
      const rp = dp.slice(), m0 = dp.length - 2, LAP = 0.4;   // the asphalt starts a little way on the road it splits from: their rows across lie up to BULGE apart in height, a seam of grass
      if (cut?.[0]) { rp[0] -= cut[0][0] * LAP; rp[1] -= cut[0][1] * LAP; } if (cut?.[1]) { rp[m0] += cut[1][0] * LAP; rp[m0 + 1] += cut[1][1] * LAP; }
      carriage(groups[def[2]], rp, -h1, h1, lineCol[cls], je);
      // gore: a ramp that leaves the side of another carriageway (OSM starts it on that way) has no kerb or edge line over
      // its first metres, where it still lies on the other's asphalt
      const gk = tags.gore || tags.goreEnd ? (() => { const m = dp.length >> 1, c = [0]; for (let i = 1; i < m; i++) c.push(c[i - 1] + Math.hypot(dp[2 * i] - dp[2 * i - 2], dp[2 * i + 1] - dp[2 * i - 1]));
        return c.map(a => a > (tags.gore || -1) && a < c[m - 1] - (tags.goreEnd || -1)); })() : null;   // goreEnd: the same at its end
      // Continue the bridge stripes until the ramps diverge enough for a raised median.
      const median = ramp ? ramp.map((u, i) => u >= 3 && (!gk || gk[i])) : gk;
      if (ramp) {
        const i = ramp[0] === 0 ? median.indexOf(true) : median.lastIndexOf(true);
        const q = offPoly(dp, -h1 - 0.08, je);
        if (i >= 0) vbMedian.push(vbLocal(q[2 * i], q[2 * i + 1]));
      }
      for (const sg of [1, -1]) {
        const edge = sg * (h1 - 0.35);
        const paint = ramp ? ramp.map(u => edge + ((sg > 0 ? 5.05 : 0.12) - h1 - edge) * Math.max(0, 1 - u / 3)) : edge;
        mark(li, dp, sg * (h1 + 0.08), 0.12, CURB, 'k', null, sg < 0 ? median : gk);
        mark(li, dp, paint, 0.07, WHITE, 'e', null, gk);
      }
      if (tags.lanes >= 2) mark(li, dp, 0, 0.07, WHITE, 'c', [3, 9]);
      if (tags.hatch) { const m = dp.length >> 1; HATCH.push({ li, p: dp, A: new Array(m).fill(h1 - 2.25), B: new Array(m).fill(h1 - 0.35), s: tags.hatch, gbc: STATE.GBC }); }   // the hatched margin
      hwC = h1; l.h1 = h1;
      for (const sg of [1, -1]) mark(li, dp, sg * (h1 - 0.02), 0.09, GUT, 'g', null, sg < 0 ? median : gk);   // the gutter shadow at each kerb
    } else {
      if (l.ring) {   /* a roundabout: the sidewalk, the kerb and its gutter outside only, the line between the lanes of a large
           one; the carriageway, the island and the corners of the approaches are laid once every street is known (ringArms) */
        const R = l.ring, si = R.inner; R.dp = dp; R.je = je; R.li = li;
        walkSlab(walk, extra, li, dp, -si * (hw + 1.4), 1.3, PAVE, je);
        mark(li, dp, -si * (hw + 0.08), 0.12, CURB, 'k'); JOBS[JOBS.length - 1].ro = R;
        mark(li, dp, -si * (hw - 0.02), 0.09, GUT, 'g'); JOBS[JOBS.length - 1].ro = R;
        if (R.lanes > 1) mark(li, dp, 0, 0.07, WHITE, 'c', [2, 5]);
      }
      else if (rural) { if (!tags.gravel) { earthRibbon(groups[2], dp, hw + 0.6, 0.6, GRAVEL, je, 2); earthRibbon(groups[2], dp, -hw - 0.6, 0.6, GRAVEL, je, 1); } }   // a country road: gravel shoulders, no kerb or sidewalk
      else if (paved) { /* a shared street paved wall to wall (OSM surface=paved, motor_vehicle=destination): the landmark lays the floor, no kerb, sidewalk or line */ }
      else if (cls <= 3 && !paved) { const ws = tags && tags.walkSide, wp = tags && tags.walk;   // OSM sidewalk=right/left: a raised walk and kerb on one side only; walk: an asphalt walk set back behind a grass verge (Miera iela, Mapillary)
        const lay1 = sg => { const w = wp && ((sg > 0 ? wp.right : wp.left) || wp), pav = !w || w.lay !== undefined;   // left, right: a walk of its own on that side; lay: of pavers in that pattern
          walkSlab(walk, extra, li, dp, sg * (w ? hw + w.verge + w.hw : hw + 1.4), w ? w.hw : 1.3, pav ? PAVE : ASPH_WALK, je, pav ? walk : walkAsph); if (w) SLABS[SLABS.length - 1].lay = w.lay; mark(li, dp, sg * (hw + 0.08), 0.12, CURB, 'k'); };
        if (tags && tags.noWalk) { if (tags.kerb) for (const sg of [1, -1]) mark(li, dp, taper ? taper.H.map(h => sg * (h + 0.08)) : sg * (hw + 0.08), 0.12, CURB, 'k'); }   // no sidewalk drawn on either side: OSM maps them apart as footways, or there are none; kerb: grass behind a kerb
        else if (tags && tags.walls) { const lac = tags.walls === 'lacplesa', H0 = taper ? taper.H : new Array(dp.length >> 1).fill(hw), [wp, H] = (lac ? lcSplit : saSplit)(dp, H0), m = H.length, reach = lac ? lcWalk : saWalk;   // walls: the walk goes on to the houses, as far as the plan of the street says
          for (const sg of [1, -1]) { const O = H.map((h, i) => { const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1); return Math.max(h + 0.12, reach(wp[2 * i], wp[2 * i + 1], wp[2 * b] - wp[2 * a], wp[2 * b + 1] - wp[2 * a + 1], sg, h)); });
            walkSlabV(walk, extra, li, wp, sg > 0 ? H.map(h => h + 0.1) : O.map(o => -o), sg > 0 ? O : H.map(h => -h - 0.1), sg === tags.asph ? ASPH_WALK : PAVE, je, sg === tags.asph ? walkAsph : null); if (sg !== tags.asph) SLABS[SLABS.length - 1].lay = tags.lay; mark(li, dp, H0.map(h => sg * (h + 0.08)), 0.12, CURB, 'k'); } }
        else if (taper) { const H = taper.H; for (const sg of [1, -1]) { if (ws && ws !== sg) continue;
          walkSlabV(walk, extra, li, dp, H.map(h => sg > 0 ? h + 0.1 : -h - 2.7), H.map(h => sg > 0 ? h + 2.7 : -h - 0.1), PAVE, je); mark(li, dp, H.map(h => sg * (h + 0.08)), 0.12, CURB, 'k'); } }
        else { if (!ws || ws > 0) lay1(1); if (!ws || ws < 0) lay1(-1); if (ws && tags.kerb) mark(li, dp, -ws * (hw + 0.08), 0.12, CURB, 'k'); } }   // kerb: a kerb on the side without a walk too
      if (cls === 8) { /* laid with the tram tracks, once all the roads are known (src/world/tracks.js) */ }
      else if (archPath !== pts) { if (archPath.length) ribbon(groups[def[2]], densify(archPath, 0.12, reach), 0, hw, lineCol[cls]); }
      else if (cls !== 9 && !paved && !l.ring) { const [rp, c0, c1] = cls <= 3 ? vrTrim(dp) : [dp, false, false];   // cut back where it runs out under a paved floor (src/landmarks/vienibas-paving.js)
        const re = je && (c0 || c1) ? [c0 ? null : je[0], c1 ? null : je[1]] : je, dirt = rural && tags.gravel;   // an unpaved lane (gravel): no asphalt, the gravel of a shoulder over its whole width
        const g = groups[dirt ? 2 : def[2]], col = dirt ? GRAVEL : lineCol[cls];
        if (tags?.strip) { STRIPS.push([rp, hw, re, tags.sett ? hw - tags.strip : 0]); if (!tags.sett) carriage(g, rp, tags.strip - hw, hw - tags.strip, col, re); }   // old cobbles between the kerb and the asphalt (Krišjāņa Valdemāra iela) or the setts (Lāčplēša iela)
        else if (cls <= 5) { const H = taper && rp === dp && taper.H; carriage(g, rp, H ? H.map(h => -h) : -hw, H || hw, col, re); if (dirt && !STATE.GBC) for (const s of [-1, 1]) runOut(g, rp, s * (hw - 0.05), s * (hw + OUT), col, re); }
        else if (def[2] === 2) earthRibbon(g, rp, 0, hw, col, re); else { const kept = g.paves; if (l.lay !== undefined) g.paves = l.lay; ribbon(g, rp, 0, hw, l.col ? hb(l.col) : col, 0, re); g.paves = kept; } }
      if (!l.ring && !paved && (cls <= 2 || tags?.centre) && !(tags && tags.noCentre)) mark(li, dp, 0, 0.07, WHITE, 'c', [3, 9]);   // no centre line where OSM says lane_markings=no
      if (!l.ring && cls === 0 && !(tags && tags.noEdge)) { mark(li, dp, hw - 0.45, 0.07, WHITE, 'e'); mark(li, dp, -hw + 0.45, 0.07, WHITE, 'e'); }
      if (cls <= 3 && !rural && !paved && !l.ring) { const ws = tags && tags.walkSide; for (const sg of [1, -1]) if (!ws || ws === sg) mark(li, dp, taper ? taper.H.map(h => sg * (h - 0.02)) : sg * (hw - 0.02), 0.09, GUT, 'g'); }   // the gutter shadow where a kerb stands
    }
    if (cls <= 4) { l.zone = hwC; const shut = n > 2 && pts[0] === pts[2 * n - 2] && pts[1] === pts[2 * n - 1];   // a closed line has no ends
      // Include convex paved entrances in both the visible surface and the cuts
      // for kerbs and walkable paving. Their edges end inside the joining roads.
      if (tags?.apron) {
        const g = groups[4], v = g.v;
        g.ensure(tags.apron.length);
        for (const [x, z] of tags.apron) g.vert(x, 0, z, 0, 1, 0, lineCol[cls]);
        for (let i = 2; i < tags.apron.length; i++) g.triUp(v, v + i - 1, v + i);
        if (tags.splitter) {
          // A flush painted splitter. Interpolate both ends along the sides
          // of the triangle so every hatch terminates on the outline.
          const [tip, left, right] = tags.splitter;
          const at = (p, t) => [tip[0] + (p[0] - tip[0]) * t, tip[1] + (p[1] - tip[1]) * t];
          for (const [a, b] of [[tip, left], [left, right], [right, tip]]) ribbon(marks, [...a, ...b], 0, 0.08, WHITE);
          for (let i = 1; i < 5; i++) {
            const a = i / 5 - 0.03, b = i / 5 + 0.03, k = marks.v;
            for (const [x, z] of [at(left, a), at(left, b), at(right, b), at(right, a)]) marks.vert(x, 0, z, 0, 1, 0, WHITE);
            marks.triUp(k, k + 1, k + 2); marks.triUp(k, k + 2, k + 3);
          }
        }
      }
      // A mitred bend or a split with changing lane widths can reach beyond the centre-line capsules.
      // Test raised edges against the actual asphalt as well, including on continuations of the same street.
      const { idx, pos, ni } = groups[4];
      for (let k = firstTri; k < ni; k += 3) {
        const a = 3 * idx[k], b = 3 * idx[k + 1], c = 3 * idx[k + 2];
        asphalt.add(li, pos[a], pos[a + 2], pos[b], pos[b + 2], pos[c], pos[c + 2]);
      }
      const count = archPath.length >> 1;
      if (road?.zones) { l.varied = true; road.zones(dp).forEach(([x1, z1, x2, z2, h], i, Z) => addZone(x1, z1, x2, z2, li, h, (i ? 0 : 1) | (i === Z.length - 1 ? 2 : 0))); }   // a carriageway whose width changes along it
      else for (let i = 0; i < count - 1; i++) addZone(archPath[2 * i], archPath[2 * i + 1], archPath[2 * i + 2], archPath[2 * i + 3], li, hwC, shut ? 0 : (i === 0 ? 1 : 0) | (i === count - 2 ? 2 : 0)); }
    if (cls === 8 || cls === 9) tracks.push({ li, id: l.id, cls, pts, dp, je, gbc: STATE.GBC });   // drawn once all the roads are known
    if (cls === 9) { TRAMLINES.push(pts); for (let i = 0; i < n - 1; i++) TRAMGRID.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], 0, 0); }
    if (road?.exact) for (const [x1, z1, x2, z2, h] of road.zones(dp)) CARROAD.add(x1, z1, x2, z2, h, cls);   // a plan whose kerbs part or lie off the line (Smilšu iela): from kerb to kerb, piece by piece
    else if (cls <= 4) for (let i = 0; i < n - 1; i++) CARROAD.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], hwC, cls);
    if (cls < 10 || cls === 15) for (let i = 0; i < n - 1; i++) ROAD.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], hwC + (cls <= 3 ? tags?.kerb || tags?.plan || road ? 1.2 : tags?.walls === true ? 4.4 : 2.6 : 0), cls <= 7 ? l.name : -1);   // kerb: grass behind it, and trees may stand there; walls: the walk is wide
    if (railSpan) railUnderpass(extra, railSpan, l);
    STATE.GBC = null;
    if (rural && tags.gravel) lampSeq++;   // no lamps on it, but the ones after it keep their sides
    if (cls <= 3 && (!rural || tags.lamps) && !paved && !l.ring) { // street lamps every ~32 m on one side (the outer side of a carriageway of a pair); none on a country road, unless its tag says on which side (lamps: past the shoulder and the guard rail), or a paved shared street (the landmark lights it)
      const side = dual ? -dual.side : tags && tags.lamps ? (lampSeq++, tags.lamps) : (tags && tags.walkSide) ? tags.walkSide : tags?.half ? 1 : rnd(lampSeq++, 5) < 0.5 ? 1 : -1, hw = hwC + (rural ? 1.9 : 0); let acc = 14;
      if (plan) { if (plan.sideOf(plan.along(dp[0], dp[1])[1]) > 0) for (const [x, z, nx, nz, one] of plan.lamps()) for (const g of one ? [1] : [1, -1]) LAMPS.push(x, z, Math.atan2(-nz * g, nx * g)); }   // in the grass between the two, an arm over either; one: on the walk, an arm over the street
      if (road && !roadLit.has(road)) { roadLit.add(road); for (const [x, z, nx, nz] of road.lamps()) LAMPS.push(x, z, Math.atan2(-nz, nx)); }
      const lp = plan || road ? [] : dual ? dp : pts;   // a carriageway of a pair is laid aside from its line at a fork, and its width changes along it
      for (let i = 0; i < (lp.length >> 1) - 1; i++) {
        const x1 = lp[2 * i], z1 = lp[2 * i + 1], x2 = lp[2 * i + 2], z2 = lp[2 * i + 3], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.01) continue;
        const tx = (x2 - x1) / L, tz = (z2 - z1) / L;
        while (acc < L) {
          const off = ((dual ? dual.H[i] + (dual.H[i + 1] - dual.H[i]) * acc / L : hw) + 0.6) * side, x = x1 + tx * acc - tz * off, z = z1 + tz * acc + tx * off, k = Math.round(x / 14) + ',' + Math.round(z / 14);
          let trk = false; TRK.near(x, z, 2.2, () => { trk = true; });   // not on a tram bed
          if (!trk && !jn && !(l.latgales && deckOver(x, z, 2)) && !rgNoLamp(x, z) && !imNoLamp(x, z) && !kaNoLamp(x, z) && !ctNoLamp(x, z) && !spNoLamp(x, z) && !viNoLamp(x, z) && !vnNoLamp(x, z) && !stNoLamp(x, z) && !smNoLamp(x, z) && !jnNoLamp(x, z) && !vaNoLamp(x, z) && !jeNoLamp(x, z) && !kuNoLamp(x, z) && !pkNoLamp(x, z) && !lampGrid.has(k) && Math.abs(x) < HX && Math.abs(z) < HY) { lampGrid.add(k); LAMPS.push(x, z, Math.atan2(tx * side, tz * side)); }   // the arm (local +x turned by the angle: cos a, −sin a) reaches over the carriageway
          acc += 32;
        }
        acc -= L;
      }
    }
  }
  // the cobbles of the strips under the asphalt of their streets and over the footways that lead across
  // and the setts between them, their courses across the street
  for (const [p, hw, E, sett] of STRIPS) { const g = groups[LINE[6][2]], kept = g.paves; g.paves = 9; ribbon(g, p, 0, hw, hb('#77736c'), 0, E); if (sett) { g.paves = LAY.WORN; g.turned = true; ribbon(g, p, 0, sett, hb('#736d6a'), 0, E); g.turned = false; } g.paves = kept; }
  /* The tracks (src/world/tracks.js): where one runs inside a carriageway its rails lie flush in the asphalt (on the
     overpass and along most streets), and so do those of the railway on a level crossing; on a landmark's paved floor
     (Vienības laukums and Vienības iela, src/landmarks/vienibas-paving.js) flush in the pavers, a row of grey setts along
     each rail.
     A single track segment can span a whole junction. Cut the track where the centre or either
     end of a sleeper enters the road mesh. Project the cuts onto metres along the track, so the
     inset also works across OSM vertices and two neighbouring lanes share one crossing. */
  // a roundabout's carriageway is laid after the tracks (ringArms): its band is taken by the circles (the rails stood 17 cm over the asphalt of the one on Odu iela)
  const ringCuts = (x, z, dx, dz, iv) => { const l2 = dx * dx + dz * dz; if (l2 > 1e-9) for (const O of RINGS) {
    if (O.li === undefined) continue; const ex = x - O.cx, ez = z - O.cz, b = (ex * dx + ez * dz) / l2, at = r => { const D = b * b - (ex * ex + ez * ez - r * r) / l2; return D > 0 ? [-b - Math.sqrt(D), -b + Math.sqrt(D)] : null; };
    const out = at(O.R + O.hw), hole = at(O.R - O.hw); if (!out || out[1] <= 0 || out[0] >= 1) continue;
    for (const [a, e] of hole ? [[out[0], hole[0]], [hole[1], out[1]]] : [out]) if (e > 0 && a < 1) iv.push([Math.max(0, a), Math.min(1, e)]); } };
  const flushSpans = ({ li, cls, dp: p }, s) => {
    const spans = [], iv = [], sides = [p, offPoly(p, -1.32), offPoly(p, 1.32)], total = s[s.length - 1], paved = [], more = 3;   // a level crossing takes in the sidewalks beside the carriageway
    for (let k = 0; k < p.length - 2; k += 2) {
      const start = s[k / 2], len = s[k / 2 + 1] - start, x = (p[k] + p[k + 2]) / 2, z = (p[k + 1] + p[k + 3]) / 2;
      if (cls === 9 && vrTramPaved(x, z)) { paved.push([start, start + len]); spans.push([start, start + len]); continue; }
      iv.length = 0;
      if (cls === 9) MED.near(x, z, 6, (id, d) => { if (d < MED.s[id * 6 + 4]) iv.push([0, 1]); });
      for (const q of sides) { asphalt.cuts(li, q[k], q[k + 1], q[k + 2] - q[k], q[k + 3] - q[k + 1], iv); ringCuts(q[k], q[k + 1], q[k + 2] - q[k], q[k + 3] - q[k + 1], iv); }
      for (const [a, b] of iv) spans.push([start + a * len - more, start + b * len + more]);
    }
    const merged = [], out = [];
    for (const [a, b] of spans.sort((u, v) => u[0] - v[0])) {
      const last = merged[merged.length - 1], end = b > total - 1 ? total : b;
      if (last && a < last[1] + 2) last[1] = Math.max(last[1], end);
      else merged.push([a < 1 ? 0 : a, end]);
    }
    for (let [a, b] of merged) {
      for (const [c, d] of paved) if (d > a && c < b) { if (c > a) out.push([a, c, 'road']); out.push([Math.max(a, c), d, 'setts']); a = d; }
      if (b > a) out.push([a, b, cls === 8 ? 'cross' : 'road']);
    }
    return out;
  };
  // the ground under a flush track: asphalt from side to side, also where only one of them lies in the carriageway
  const flushFloor = (run, cls) => ribbon(groups[4], run, 0, cls === 8 ? tramClear + 0.1 : 1.78, lineCol[2]);   // 1.78: two tracks of a street lie 3.5 m apart, no strip of ground is left between them
  const TSETT = hb('#77736c'), flushSetts = run => { for (const o of [0.76, -0.76]) for (const k of [1, -1]) ribbon(marks, run, o + k * 0.1, 0.1, TSETT); };
  /* A tram that turns a corner cuts the kerbs of both streets, and between its bed and the two carriageways a triangle of
     grass was left in the middle of the crossing. It is asphalt: the ground from the corner of the two kerb lines to
     where the track cuts them. */
  function tramCorners() {
    zSeen = new Int32Array(ZR.s.length / 6); const E = [], G = new SegGrid(20);
    const tram = (li, x, z) => { let hit = -1; RLS.near(x, z, tramClear + 0.4, (id, d, px, pz) => { const j = RLS.s[id * 6 + 4], o = sorted[j]; if (o.cls === 9 && sameLevel(sorted[li], o, px, pz)) hit = j; }); return hit; };
    for (const J of JOBS) { const L = sorted[J.li]; if (J.kind !== 'k' || L.ring || L.one) continue; J.runs = clipRuns(J);
      for (const r of J.runs) for (const e of [0, 1]) { const n = r.length, x = r[e ? n - 2 : 0], z = r[e ? n - 1 : 1]; const on = tram(J.li, x, z); if (on < 0) continue;
        const { p } = pathOf(r, e, 1, 1), dx = p[0] - p[2], dz = p[1] - p[3], w = (e ? 1 : -1) * J.sA; G.add(x, z, x, z, E.length, 0); E.push({ li: J.li, on, x, z, dx, dz, sx: -dz * w, sz: dx * w, used: false }); } }
    for (const A of E) { if (A.used) continue; let best = null, bs = 26;
      G.near(A.x, A.z, 22, id => { const B = E[G.s[id * 6 + 4]]; if (B === A || B.used || !sameLevel(sorted[A.li], sorted[B.li], A.x, A.z)) return;
        const cs = A.dx * B.dx + A.dz * B.dz, den = A.dx * B.dz - A.dz * B.dx; if (Math.abs(cs) > 0.9 || -(A.sx * B.dx + A.sz * B.dz) < 0.3 || -(B.sx * A.dx + B.sz * A.dz) < 0.3) return;
        const a = ((B.x - A.x) * B.dz - (B.z - A.z) * B.dx) / den, b = ((B.x - A.x) * A.dz - (B.z - A.z) * A.dx) / den; if (a < 0.3 || b < 0.3 || a > 16 || b > 16 || a + b >= bs) return;
        bs = a + b; best = [B, A.x + A.dx * a, A.z + A.dz * a]; });
      if (!best) continue; const [B, x, z] = best, g = groups[4], v = g.v, c = lineCol[Math.min(sorted[A.li].cls, sorted[B.li].cls)]; A.used = B.used = true; STATE.GBC = sorted[A.li].gbc || null;
      // a little out over both carriageways (away from the sidewalks), so no hairline is left between the sheets
      const P = [x - (A.sx + B.sx) * 0.3, z - (A.sz + B.sz) * 0.3, A.x - A.sx * 0.3, A.z - A.sz * 0.3, A.x, A.z, B.x, B.z, B.x - B.sx * 0.3, B.z - B.sz * 0.3]; g.ensure(5);
      for (let i = 0; i < 10; i += 2) g.vert(P[i], 0, P[i + 1], 0, 1, 0, c);
      for (let i = 1; i < 4; i++) { g.triUp(v, v + i, v + i + 1); asphalt.add(A.on, P[0], P[1], P[2 * i], P[2 * i + 1], P[2 * i + 2], P[2 * i + 3]); } }
    STATE.GBC = null; zCache.clear(); for (const J of JOBS) if (J.kind === 'k') J.runs = null; }   // the zones were found before the zebras are
  tramCorners();
  for (const T of layTracks(tracks, { spans: flushSpans, frame, floor: flushFloor, setts: flushSetts })) if (due()) await pause();
  // the zebras (stripes 0.5 m wide along the street, 4 m long), then the markings cut at the junctions and the zebras
  const ZB = zebras();
  for (const Z of ZB) {
    const nx = -Z.tz, nz = Z.tx, k = Math.max(1, Math.floor((2 * Z.hw - 0.7 + 0.6) / 1.1)), c0 = -(k - 1) * 1.1 / 2;
    ZEB.add(Z.x - nx * Z.hw, Z.z - nz * Z.hw, Z.x + nx * Z.hw, Z.z + nz * Z.hw, 0, 2.4);
    STATE.GBC = sorted[Z.li].gbc || null;
    for (let j = 0; j < k; j++) { const c = c0 + j * 1.1, v = marks.v;
      for (const [a, b] of [[-2, -0.25], [-2, 0.25], [2, -0.25], [2, 0.25]]) marks.vert(Z.x + Z.tx * a + nx * (c + b), 0, Z.z + Z.tz * a + nz * (c + b), 0, 1, 0, WHITE);
      marks.triUp(v, v + 1, v + 3); marks.triUp(v, v + 3, v + 2); }
  }
  /* Lowered kerbs at the pedestrian crossings: across a zebra the kerb of its street drops to a lip of KDROP and rises
     back to CH over 1.5 m either side, and the road edge of the sidewalk slab comes down with it — the ramps of the
     crossings of the city. A kerb run or a slab edge gets points where the drop starts and ends, so the stones step
     down and the slab slopes where they should (kerbDrop, slabRamp). */
  /* Where a walk comes round the corner to the street across it and a zebra of that street is by the corner, the walk comes
     down with the kerb there too: it stood up as a dark ledge over the lowered stones. The zebras of the streets across near
     the edges E of a slab of street li along the line p, and an edge brought down at them over a walk's width, ACROSS */
  const ACROSS = 2.6;
  function zebrasAcross(li, p, E) {
    let out = null;
    for (const q of E) ZEB.near(q.x, q.z, KD1 + 1, id => { const Z = ZB[id]; if (!Z || Z.li === li || out && out.has(Z)) return;
      const j = Math.min(Math.floor(q.s), (p.length >> 1) - 2), dx = p[2 * j + 2] - p[2 * j], dz = p[2 * j + 3] - p[2 * j + 1], c = Math.abs((q.x - Z.x) * -Z.tz + (q.z - Z.z) * Z.tx) - Z.hw;
      if (c > -0.5 && c < ACROSS && Math.abs(zAlong(Z, q.x, q.z)) < KD1 && Math.abs(Z.tx * dx + Z.tz * dz) < 0.5 * Math.hypot(dx, dz) && sameLevel(sorted[li], sorted[Z.li], q.x, q.z)) (out || (out = new Set())).add(Z); });
    return out ? [...out].map(({ x, z, tx, tz, hw }) => ({ x, z, tx, tz, hw, w: ACROSS })) : null; }
  // the zebras of street li near the points P ({x, z}); null where there are none
  function zebrasOf(li, P) {
    let near = null;
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1];
      ZEB.near((a.x + b.x) / 2, (a.z + b.z) / 2, Math.hypot(b.x - a.x, b.z - a.z) / 2 + KD1 + 1, id => { const Z = ZB[id]; if (Z && Z.li === li) (near || (near = new Set())).add(Z); }); }
    return near ? [...near] : null; }
  // the height of the kerb at (x, z) by the zebras Zs: KDROP across them, CH past the ramps
  function dropH(Zs, x, z) {
    let h = CH;
    for (const Z of Zs) { if (Math.abs((x - Z.x) * -Z.tz + (z - Z.z) * Z.tx) > Z.hw + 1.5) continue;
      const hz = dropZ(Z, x, z); if (hz < h) h = hz; }
    return h; }
  // the points P with points added where a drop starts and ends, made by lerp(a, b, t, i) between P[i] and P[i + 1]
  function dropSplit(Zs, P, lerp) {
    const out = [];
    for (let i = 0; i < P.length; i++) { const a = P[i]; out.push(a); if (i === P.length - 1) break;
      const b = P[i + 1], ts = [];
      for (const Z of Zs) { const da = zAlong(Z, a.x, a.z), db = zAlong(Z, b.x, b.z); if (Math.abs(db - da) < 1e-6) continue;
        for (const D of [-KD1, -KD0, KD0, KD1]) { const t = (D - da) / (db - da); if (t > 1e-4 && t < 1 - 1e-4) ts.push(t); } }
      ts.sort((u, v) => u - v); for (const t of ts) out.push(lerp(a, b, t, i)); }
    return out; }
  // the road edge q of a slab of street li ({x, z, y, si}) brought down with the kerb at the crossings
  function slabRamp(li, q) {
    const Zs = zebrasOf(li, q); if (!Zs) return q;
    const out = dropSplit(Zs, q, (a, b, t, i) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, si: a.si ?? i, s: a.s + (b.s - a.s) * t, o: a.o + (b.o - a.o) * t }));
    for (const o of out) o.y -= CH - dropH(Zs, o.x, o.z);
    return out; }
  /* ---------- rounded corners ----------
     The kerbs of two streets used to end at a junction in a sharp corner, each running on into the other's stone, and
     the sidewalk slabs met there square: every block of the city had right-angled corners of stone. A real corner is
     rounded. Where the kerb runs of two streets end within 0.9 m of each other at the corner of a block (1.7 m on a
     second pass; the sidewalk inside the angle, 15-165°), both are cut back to the tangent points of an arc — 6 m at a
     primary or secondary street, 5 m at a tertiary, 4 m between residential ones (by the smaller street), wider at a
     shallow bend, less where a run is too short, down to 0.8 m — and a kerb is laid round the arc. The arc is found
     between the two kerbs as they run, bends and all (corner-arcs.mjs). The asphalt fills the corner outside it, with
     its gutter shadow, and the sidewalk slabs of both streets are cut along the arc (clipEdge, filInt: inside the kite
     of the corner and outside the circle). In the same way: the ways into the yards (driveways), the outer side of a
     bend no curve fits into (bends), the lanes and the country roads where they meet (lanes), the ends of the kerbs at
     a roundabout (rings). Not on the real slope of an overpass or the cutting, not where a tram track on a bed of its
     own or a landmark's paved floor runs through the corner. Lamps and signal posts that stood on the corner are moved
     back onto the sidewalk (outFil). */
  const KR = [6, 6, 5, 4], kerbs = new KerbB(); let kSeq = 0;
  if (vbMedian.length === 2) {
    // Close the island with a half round kerb and pave the wedge between the two white lines.
    STATE.GBC = null;
    const [[sa, da], [sb, db]] = vbMedian, s = (sa + sb) / 2, d = (da + db) / 2, r = Math.abs(db - da) / 2;
    const point = (u, v) => { const [x, , z] = vbP(u, v, 0); return [x, z]; };
    const arc = [];
    for (let i = 0; i <= 8; i++) { const a = i * Math.PI / 8; arc.push(...point(s - r * Math.sin(a), d + r * Math.cos(a))); }
    kerbRun(kerbs, arc, 0.12, 1, 0);
    ribbon(groups[4], [...point(VB.L, 0), ...point(s - r / 2, d)], 0, r + 0.2, lineCol[0]);
  }
  const flipPairs = r => { const o = []; for (let k = r.length - 2; k >= 0; k -= 2) o.push(r[k], r[k + 1]); return o; };
  // the run r (x, z pairs) without its last (e = 1) or first (e = 0) L metres; null if it is not that long
  function cutRun(r, e, L) {
    const q = e ? r : flipPairs(r), n = q.length >> 1; let acc = 0;
    for (let i = n - 1; i > 0; i--) { const dx = q[2 * i] - q[2 * i - 2], dz = q[2 * i + 1] - q[2 * i - 1], sl = Math.hypot(dx, dz);
      if (acc + sl >= L && sl > 1e-9) { const f = (L - acc) / sl, out = q.slice(0, 2 * (i > 1 && (1 - f) * sl < 0.05 ? i - 1 : i)); out.push(q[2 * i] - dx * f, q[2 * i + 1] - dz * f); return e ? out : flipPairs(out); }
      acc += sl; }
    return null; }
  // the part of the segment (ax, az) + t (dx, dz), 0 ≤ t ≤ 1, inside the kite F.K and outside the circle (F.ox, F.oz, F.Rs): intervals [t0, t1]
  function filInt(ax, az, dx, dz, F) {
    let t0 = 0, t1 = 1; const K = F.K;
    for (let k = 0; k < 4; k++) { const p = K[k], q = K[(k + 1) & 3], nx = -(q[1] - p[1]) * F.sg, nz = (q[0] - p[0]) * F.sg;   // the inward normal of the edge
      const num = (ax - p[0]) * nx + (az - p[1]) * nz, dn = dx * nx + dz * nz;
      if (Math.abs(dn) < 1e-12) { if (num < 0) return []; continue; }
      const t = -num / dn; if (dn > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); if (t0 >= t1) return []; }
    const fx = ax - F.ox, fz = az - F.oz, a2 = dx * dx + dz * dz, b = fx * dx + fz * dz, disc = b * b - a2 * (fx * fx + fz * fz - F.Rs * F.Rs);
    if (disc <= 0) return [[t0, t1]];
    const sq = Math.sqrt(disc), d0 = (-b - sq) / a2, d1 = (-b + sq) / a2, out = [];
    if (Math.min(t1, d0) > t0 + 1e-6) out.push([t0, Math.min(t1, d0)]);
    if (t1 > Math.max(t0, d1) + 1e-6) out.push([Math.max(t0, d1), t1]);
    return out; }
  const inKite = (F, x, z) => { for (let k = 0; k < 4; k++) { const p = F.K[k], q = F.K[(k + 1) & 3]; if (((x - p[0]) * -(q[1] - p[1]) + (z - p[1]) * (q[0] - p[0])) * F.sg < 0) return false; } return true; };
  // a point that lies on the asphalt of a rounded corner (or within m of its kerb) moved back onto the sidewalk, m from the kerb
  function outFil(x, z, m) {
    if (!FILS.length) return [x, z];
    let px = x, pz = z;
    FIL.near(x, z, 10, id => { const F = FILS[id], d = Math.hypot(px - F.ox, pz - F.oz); if (d > F.Rk - m && d > 1e-6 && inKite(F, px, pz)) { const k = (F.Rk - m) / d; px = F.ox + (px - F.ox) * k; pz = F.oz + (pz - F.oz) * k; } });
    return [px, pz]; }
  function kerbDrop(li, run, li2 = -1) {   // li2: the other street of a rounded corner, whose zebras lower the arc too
    const P = []; for (let i = 0; i < run.length; i += 2) P.push({ x: run[i], z: run[i + 1] });
    const Zs = [...(zebrasOf(li, P) || []), ...(li2 >= 0 && zebrasOf(li2, P) || [])]; if (!Zs.length) return null;
    const Q = dropSplit(Zs, P, (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })), H = Q.map(o => dropH(Zs, o.x, o.z));
    return H.some(h => h < CH) ? { q: Q.flatMap(o => [o.x, o.z]), H } : null;
  }
  const kerbJoints = new WeakMap();
  function corners() {
    const cell = 2, grid = new Map(), ends = [];
    for (const J of JOBS) {
      if (J.kind !== 'k') continue; J.runs ||= clipRuns(J);
      const L = sorted[J.li]; if (L.ring || L.one) continue;
      J.runs.forEach((r, ri) => { const n = r.length >> 1; if (n < 2) return; let first = null;
        for (const e of [0, 1]) {
          const i = e ? n - 1 : 0, ex = r[2 * i], ez = r[2 * i + 1]; let k = e ? n - 2 : 1;
          while (k > 0 && k < n - 1 && Math.hypot(r[2 * k] - ex, r[2 * k + 1] - ez) < 1) k += e ? -1 : 1;   // the direction over a metre at least
          let dx = ex - r[2 * k], dz = ez - r[2 * k + 1]; const dl = Math.hypot(dx, dz); if (dl < 0.05) continue; dx /= dl; dz /= dl;
          const wx = e ? dx : -dx, wz = e ? dz : -dz;   // the way the run goes; the sidewalk lies to its right for a kerb right of the line (sA > 0)
          const E = { J, ri, e, x: ex, z: ez, dx, dz, sx: -wz * J.sA, sz: wx * J.sA, used: false, far: first };   // far: the other end of the run
          if (first) first.far = E; else first = E;
          ends.push(E); const key = Math.floor(ex / cell) + ',' + Math.floor(ez / cell); let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(E); } }); }
    // the corner of ends A and B (A, B: ends of kerb runs pointing out along their runs), or null
    const straight = (r, e, len, E) => { const n = r.length >> 1; let acc = 0;
      for (let s = 1; s < n; s++) { const i = e ? n - 1 - s : s, j = e ? i + 1 : i - 1; acc += Math.hypot(r[2 * i] - r[2 * j], r[2 * i + 1] - r[2 * j + 1]);
        if (Math.abs((r[2 * i] - E.x) * E.dz - (r[2 * i + 1] - E.z) * E.dx) > 0.15) return false; if (acc > len) break; }
      return true; };
    /* nothing that the asphalt must not cover: a tram track on a bed of its own that cuts the corner (points inside the
       corner, 0.3-0.7 of the way from the corner to the arc, within 1 m of a track; a track in the carriageway keeps
       1.25 m from its edge), a landmark's paved floor */
    function clear(F) {
      let hit = false;
      for (const f of [0, 0.15, 0.5, 0.85, 1]) { const a = F.a0 + F.da * f, ax = F.ox + Math.cos(a) * F.r, az = F.oz + Math.sin(a) * F.r;
        TRK.near(ax, az, tramClear, () => { hit = true; });
        for (const k of [0.3, 0.7]) TRK.near(F.cx + (ax - F.cx) * k, F.cz + (az - F.cz) * k, 1, () => { hit = true; }); }
      PVZ.near(F.cx, F.cz, F.r + 1, () => { hit = true; });
      return !hit; }
    // the largest arc from R down to min between the paths PA and PB (src/world/corner-arcs.mjs) that leaves reach metres of each at most
    function round(PA, PB, side, R, min, reach, capA = reach, capB = reach) {
      for (let r = R; r >= min; r *= 0.86) { const F = arcBetween(PA, PB, side, r, capA, capB); if (F && F.sa - F.ca <= reach && F.sb - F.cb <= reach && clear(F)) return F; }
      return null; }
    /* The kerb of a street goes on from run to run where its line does in the map: a corner a metre from such a joint takes
       the short run whole and goes on in the next. chain: the ends the kerb is met at, walking back from the corner. */
    function chain(E) {
      const o = [E]; let L = runLen(E.J.runs[E.ri]);
      while (L < 24 && o.length < 6) { const F = E.far; if (!F || F.used || ringEnd(F)) break;
        let next = null; neighbours(F, (G, d) => { if (d < 0.3 && G.J.w === E.J.w && G.dx * F.dx + G.dz * F.dz < -0.9 && G.sx * F.sx + G.sz * F.sz > 0.9 && !o.includes(G)) next = G; });
        if (!next) break; o.push(next); E = next; L += runLen(E.J.runs[E.ri]); }
      return o; }
    const back = E => { const r = E.J.runs[E.ri]; return E.e ? flipPairs(r) : r; }, joined = E => chain(E).flatMap(back);
    // how much of its kerb one corner may take: the other end may have a corner too
    // (not where a track cuts it off: there the corner takes what there is)
    const share = E => { const C = chain(E), L = runLen(C.flatMap(back)), far = C[C.length - 1].far; return far && byTrack(E.J.li, far.x + far.dx * 0.1, far.z + far.dz * 0.1) ? L - 0.1 : Math.max(L / 2 - 0.05, L - 9); };
    const EXT = 1.5, sideE = E => E.dz * E.sx - E.dx * E.sz > 0 ? 1 : -1;   // the sidewalk's side of the way back along the run
    function fillet(A, B) {
      const cs = A.dx * B.dx + A.dz * B.dz; if (cs > 0.966 || cs < -0.966) return null;   // 15-165°
      if (-(A.sx * B.dx + A.sz * B.dz) < 0.12 || -(B.sx * A.dx + B.sz * A.dz) < 0.12) return null;   // the sidewalk inside the angle, the roads outside
      const LA = sorted[A.J.li], LB = sorted[B.J.li], tn = Math.tan(Math.acos(cs) / 2);
      // a shallow bend takes a wide arc, a sharp nose between two streets a tight one
      const R = Math.max(KR[Math.min(3, Math.max(LA.cls, LB.cls))], Math.min(25, 3.5 * tn));
      const F = round(pathOf(joined(A), 0, EXT, 24), pathOf(joined(B), 0, EXT, 24), sideE(A), R - 0.08, 0.8, 9, share(A), share(B)); if (!F) return null;   // the kerb's line lies 0.08 m behind the road edge: its arc is that much tighter
      F.end = B; F.li = A.J.li; F.cls = Math.min(LA.cls, LB.cls); return F; }
    // the kerb cut back by s metres from its end E, or run on by as much, to (x, z)
    function trim(E, s, x, z) {
      const C = chain(E); E.used = true;
      for (const G of C) { const r = G.J.runs[G.ri], L = runLen(r); G.used = true;
        if (s < L - 0.02) { G.J.runs[G.ri] = s > 0.01 ? cutRun(r, G.e, s) : s < -0.01 ? G.e ? [...r, x, z] : [x, z, ...r] : r; break; }
        G.J.runs[G.ri] = []; s -= L; if (G.far) G.far.used = true; } }
    // the cutter of the slabs: the kite of the corner, the tangent points (pushed out towards the roads) and the centre of the arc
    const TIPS = [];   // the ends of the arcs
    function cutter(F, lap) { TIPS.push(F.tax, F.taz, F.tbx, F.tbz);
      const out = (x, z) => [x + (x - F.ox) / F.r * 0.7, z + (z - F.oz) / F.r * 0.7];
      const K = [[F.cx - F.bx * lap, F.cz - F.bz * lap], out(F.tax, F.taz), [F.ox, F.oz], out(F.tbx, F.tbz)];
      let s2 = 0; for (let k = 0; k < 4; k++) { const p = K[k], q = K[(k + 1) & 3]; s2 += p[0] * q[1] - q[0] * p[1]; }
      FIL.add(F.cx, F.cz, F.ox, F.oz, FILS.length, 0); FILS.push({ ox: F.ox, oz: F.oz, Rk: F.r, Rs: F.r - 0.02, K, sg: s2 > 0 ? 1 : -1, li: F.li }); }
    function fan(g, P, col) {
      const v0 = g.v, n = P.length / 2; g.ensure(n); for (let k = 0; k < 2 * n; k += 2) g.vert(P[k], 0, P[k + 1], 0, 1, 0, col);
      for (let k = 1; k < n - 1; k++) g.triUp(v0, v0 + k, v0 + k + 1); }
    /* The way into a yard. The kerb of the street and its sidewalk stopped square at the driveway, in two steps. Now the
       kerb turns into the yard round an arc within the depth of the sidewalk (2.6 m, less at a narrow or slanting way
       in) and goes on along the driveway to the back of the sidewalk; the asphalt of the driveway fills the corner. */
    const slabsOf = new Map(); for (const S of SLABS) { let a = slabsOf.get(S.li); if (!a) slabsOf.set(S.li, a = []); a.push(S); }
    function walkDepth(J, x, z) {   // how far behind its kerb the sidewalk of a street reaches at (x, z); 0 where it has none, or one behind a verge
      let d = 0; for (const S of slabsOf.get(J.li) || []) {
        let a = S.off, b = S.hw; if (S.v) { let bd = Infinity, k = 0; for (let i = 0; i < S.p.length; i += 2) { const q = Math.hypot(S.p[i] - x, S.p[i + 1] - z); if (q < bd) { bd = q; k = i / 2; } } a = (S.A[k] + S.B[k]) / 2; b = Math.abs(S.B[k] - S.A[k]) / 2; }
        let kerb = sorted[J.li].zone || 0; if (sorted[J.li].varied && S.v) { kerb = Infinity; for (let i = 0; i + 3 < S.p.length; i += 2) kerb = Math.min(kerb, segDist(x, z, S.p[i], S.p[i + 1], S.p[i + 2], S.p[i + 3])); }   // the kerb of a carriageway whose width changes stands where this one ends
        if (Math.sign(a) === J.sA && !S.pri && Math.abs(a) - b < kerb + 0.6) d = Math.max(d, Math.abs(a) + b - kerb - 0.08); }
      return d; }
    const LANES = new SegGrid(20); sorted.forEach((l, li) => { if ((l.cls === 4 || l.cls === 3 && l.rural) && l.plain && l.zone) for (let k = 0; k + 3 < l.dp.length; k += 2) LANES.add(l.dp[k], l.dp[k + 1], l.dp[k + 2], l.dp[k + 3], li, k); });
    // the edge of the lane li from (x, z) on the way (wx, wz) for max metres, m metres out from its asphalt on the side of (x, z)
    function laneEdge(li, k, x, z, wx, wz, m, max) {
      const p = sorted[li].dp, dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / l2)), on = dx * wx + dz * wz > 0;
      const q = [p[k] + dx * t, p[k + 1] + dz * t], side = Math.sign((dx * (z - q[1]) - dz * (x - q[0])) * (on ? 1 : -1)) || 1; let acc = 0;
      for (let i = on ? k + 2 : k; i >= 0 && i < p.length && acc < max; i += on ? 2 : -2) { const n = q.length, d = Math.hypot(p[i] - q[n - 2], p[i + 1] - q[n - 1]); if (d < 0.02) continue; acc += d; q.push(p[i], p[i + 1]); }
      return q.length < 4 ? null : offPoly(q, side * (sorted[li].zone + m)); }
    function driveways() {
      for (const E of ends) {
        if (E.used || ringEnd(E)) continue; if (E.J.runs[E.ri].length < 4) continue;
        let best = null, bd = 0.5;
        LANES.near(E.x, E.z, 4, (id, d) => { const li = LANES.s[id * 6 + 4], off = Math.abs(d - sorted[li].zone - 0.15); if (off >= bd || !sameLevel(sorted[E.J.li], sorted[li], E.x, E.z)) return;
          const s = LANES.s, k = id * 6, dx = s[k + 2] - s[k], dz = s[k + 3] - s[k + 1], l = Math.hypot(dx, dz) || 1, c = (dx * E.sx + dz * E.sz) / l; if (Math.abs(c) < 0.3) return;
          bd = off; best = [li, s[k + 5], dx * Math.sign(c), dz * Math.sign(c)]; });
        if (!best) continue;
        const [li, k, wx, wz] = best, edge = laneEdge(li, k, E.x, E.z, wx, wz, 0.08, 12); if (!edge) continue;
        const PA = pathOf(joined(E), 0, EXT, 24), PB = pathOf(edge, 0, EXT, 12), F = round(PA, PB, sideE(E), 2.6, 0.8, 4.2, share(E), PB.s[PB.s.length - 1]); if (!F) continue;
        trim(E, F.sa, F.tax, F.taz); F.li = E.J.li; STATE.GBC = E.J.gbc;
        // round the arc and on along the driveway to the back of the sidewalk
        const ka = arcPoints(F, F.r, Math.PI / 24), deep = walkDepth(E.J, E.x, E.z), full = ka.slice(); let x = F.tbx, z = F.tbz;
        const behind = (x, z) => { let d = Infinity; for (let i = 0; i + 3 < PA.p.length; i += 2) d = Math.min(d, segDist(x, z, PA.p[i], PA.p[i + 1], PA.p[i + 2], PA.p[i + 3])); return d; };
        for (let i = 0; i < PB.s.length && behind(x, z) < deep - 0.05; i++) { if (PB.s[i] <= F.sb + 0.02) continue;
          const nx = PB.p[2 * i], nz = PB.p[2 * i + 1], d0 = behind(x, z), d1 = behind(nx, nz), f = d1 > deep ? (deep - d0) / (d1 - d0) : 1; x += (nx - x) * f; z += (nz - z) * f; let rail = false; TRK.near(x, z, tramClear, () => { rail = true; }); if (rail) break; full.push(x, z); }
        const kd = kerbDrop(E.J.li, full), ks = -F.side, k0 = Math.floor(rnd(kSeq++, 13) * 4000) * KL;
        if (kd) kerbRun(kerbs, kd.q, E.J.w, ks, k0, kd.H); else kerbRun(kerbs, full, E.J.w, ks, k0);
        fan(groups[sorted[li].dirt ? 2 : 4], cornerFan(F, 0.35, 0.35, ka), sorted[li].dirt ? GRAVEL : lineCol[4]);
        ribbon(wear, arcPoints(F, F.r + 0.1), 0, 0.09, GUT);
        cutter(F, 0.08 / F.sn + 0.6);
      }
      lanes();
    }
    // the outer side of the corners of BENDS: the asphalt, the kerb and the sidewalk round the node
    function bends() {
      const through = new Set(), lanesAt = new Map();
      sorted.forEach((l, li) => { if (l.cls <= 4) for (let i = 0, n = l.pts.length; i < n; i += 2) { const k = bKey(l.pts[i], l.pts[i + 1]); if (!BENDS.has(k)) continue; if (l.cls <= 3) { if (i && i < n - 2) through.add(k); } else for (const j of [i - 2, i + 2]) if (j >= 0 && j < n) { let a = lanesAt.get(k); if (!a) lanesAt.set(k, a = []); a.push(Math.atan2(l.pts[j + 1] - l.pts[i + 1], l.pts[j] - l.pts[i])); } } });
      for (const k of BENDS.keys()) { if (through.has(k)) continue;
        const arms = JOINT.get(k).filter(([li]) => sorted[li].cls <= 3 && !sorted[li].isDual).map(([li, e]) => { const l = sorted[li], p = l.dp, n = p.length, i = e ? n - 2 : 0, j = e ? n - 4 : 2; return { l, li, x: p[i], z: p[i + 1], a: Math.atan2(p[j + 1] - p[i + 1], p[j] - p[i]) }; }).sort((u, v) => u.a - v.a);
        for (let i = 0; i < arms.length; i++) { const A = arms[i], B = arms[(i + 1) % arms.length], { x, z } = A; let gap = B.a - A.a; if (gap <= 0) gap += 2 * Math.PI; if (gap < Math.PI + 0.02 || A.l.gbc !== B.l.gbc) continue;
          // from square to A round to square to B
          const a0 = A.a + Math.PI / 2, da = gap - Math.PI, hA = A.l.zone, hB = B.l.zone, n = Math.max(3, Math.ceil(da / 0.1)), arc = (m, d = 0) => { const o = []; for (let i = 0; i <= n; i++) { const f = i / n, a = a0 - d + (da + 2 * d) * f, r = hA + (hB - hA) * f + m; o.push(x + Math.cos(a) * r, z + Math.sin(a) * r); } return o; };
          STATE.GBC = A.l.gbc || null; const P = [x, z, ...arc(0)]; fan(groups[4], P, lineCol[Math.min(A.l.cls, B.l.cls)]);
          for (let i = 2; i + 3 < P.length; i += 2) asphalt.add(sorted.length, x, z, P[i], P[i + 1], P[i + 2], P[i + 3]);   // of no street: it cuts the sidewalks of all
          if (lanesAt.get(k)?.some(a => { let d = a - a0; while (d < 0) d += 2 * Math.PI; while (d >= 2 * Math.PI) d -= 2 * Math.PI; return d < da + 0.3 || d > 2 * Math.PI - 0.3; })) continue;   // a way into a yard there
          const E = ends.find(E => E.J.li === A.li && Math.hypot(E.x - x - Math.cos(a0) * (hA + 0.08), E.z - z - Math.sin(a0) * (hA + 0.08)) < 0.3); if (!E) continue;   // no kerb on that side
          const deep = walkDepth(E.J, E.x, E.z); kerbRun(kerbs, arc(0.08), E.J.w, -1, Math.floor(rnd(kSeq++, 13) * 4000) * KL); ribbon(wear, arc(-0.02), 0, 0.09, GUT);
          if (deep > 1) SLABS.push({ li: A.li, p: arc(0.08, 0.02), A: new Array(n + 1).fill(-0.02), B: new Array(n + 1).fill(-deep), col: PAVE, E: null, gbc: STATE.GBC, v: 1, g: null, pri: -1 }); } }
    }
    /* The lanes of the yards where they meet each other, a country road or a street without a kerb: the corner between two
       edges is filled round an arc too, and where a lane goes on at an angle in another its outer side is closed. */
    function lanes() {
      const G = new Map(), kerbAt = new SegGrid(10), segs = new SegGrid(20), own = l => (l.cls <= 4 || l.cls === 7) && l.plain && !l.isDual && !l.lanes4;
      for (const E of ends) kerbAt.add(E.x, E.z, E.x, E.z, 0, 0);
      sorted.forEach((l, li) => { if (!own(l)) return; const p = l.pts, n = p.length >> 1;
        for (let i = 0; i < n; i++) { const k = bKey(p[2 * i], p[2 * i + 1]); let a = G.get(k); if (!a) G.set(k, a = []); a.push([li, i, i]); if (i) segs.add(p[2 * i - 2], p[2 * i - 1], p[2 * i], p[2 * i + 1], li, i); } });
      // a lane that ends on another between two points of it
      for (const at of G.values()) { if (at.length !== 1) continue; const [li, i] = at[0], p = sorted[li].pts, n = p.length >> 1; if (i && i < n - 1 || sorted[li].cls < 4) continue; let bd = 0.6, on = null;
        segs.near(p[2 * i], p[2 * i + 1], 0.6, (id, d, px, pz) => { const s = segs.s; if (s[id * 6 + 4] !== li && d < bd) { bd = d; on = [s[id * 6 + 4], s[id * 6 + 5] - 1, s[id * 6 + 5], px, pz]; } }); if (on) at.push(on); }
      for (const at of G.values()) {
        if (at.length < 2 || !at.some(([li]) => sorted[li].cls === 4 || sorted[li].cls === 7)) continue;
        const arms = [], x = sorted[at[0][0]].pts[2 * at[0][1]], z = sorted[at[0][0]].pts[2 * at[0][1] + 1];
        for (const [li, i, i1, px = x, pz = z] of at) { const l = sorted[li], p = l.pts, n = p.length >> 1;   // [the line, its point at the node twice, or the points before and after]
          for (const d of [-1, 1]) { const q = [px, pz]; let acc = 0;
            for (let j = i === i1 ? i + d : d < 0 ? i : i1; j >= 0 && j < n && acc < 9; j += d) { const m = q.length, s = Math.hypot(p[2 * j] - q[m - 2], p[2 * j + 1] - q[m - 1]); if (s < 0.02) continue; acc += s; q.push(p[2 * j], p[2 * j + 1]); }
            if (acc < 1.2) continue; let k = 2; while (k + 2 < q.length && Math.hypot(q[k] - q[0], q[k + 1] - q[1]) < 1.5) k += 2;
            arms.push({ l, q, a: Math.atan2(q[k + 1] - q[1], q[k] - q[0]), hw: l.zone || LINE[l.cls][0] / 2 }); } }
        if (arms.length < 2) continue; arms.sort((u, v) => u.a - v.a);
        STATE.GBC = arms[0].l.gbc || null;
        for (let i = 0; i < arms.length; i++) {
          const A = arms[i], B = arms[(i + 1) % arms.length]; let th = B.a - A.a; if (i === arms.length - 1) th += 2 * Math.PI;
          if (A.l.cls < 4 && B.l.cls < 4 || !sameLevel(A.l, B.l, A.q[0], A.q[1])) continue;
          const dirt = A.l.dirt || B.l.dirt, g = groups[dirt ? 2 : 4], D = A.l.dirt ? A.l : B.l.dirt ? B.l : A.l.cls > B.l.cls ? A.l : B.l, col = D.cls <= 4 && dirt ? GRAVEL : lineCol[D.cls];
          if (th > Math.PI * 1.06 && arms.length === 2) {   // the outside of a bend between two lanes: a sector of the asphalt
            const P = [A.q[0], A.q[1]], a0 = A.a - Math.PI / 2, a1 = B.a + Math.PI / 2 - 2 * Math.PI * (B.a > A.a ? 1 : 0), n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.2));
            const Q = []; for (let k = 0; k <= n; k++) { const f = k / n, a = a0 + (a1 - a0) * f, r = A.hw + (B.hw - A.hw) * f; P.push(P[0] + Math.cos(a) * r, P[1] + Math.sin(a) * r); Q.push(P[0] + Math.cos(a) * (r + OUT), P[1] + Math.sin(a) * (r + OUT)); }
            fan(g, P, col); if (dirt) runOutTo(g, P.slice(2), Q, col); continue; }
          if (th > 2.75 || th < 0.3) continue;
          const PA = pathOf(offPoly(A.q, A.hw), 0, 2.5, 9), PB = pathOf(offPoly(B.q, -B.hw), 0, 2.5, 9), X = crossing(PA, PB); if (!X) continue;
          let kerb = false; kerbAt.near(X[0], X[1], 1.6, () => { kerb = true; }); if (kerb) continue;
          const F = round(PA, PB, 1, Math.min(A.l.cls, B.l.cls) <= 3 ? 4.5 : 2.4, 0.6, 5.5, PA.s[PA.s.length - 1] - 0.3, PB.s[PB.s.length - 1] - 0.3); if (!F) continue;
          const arc = arcPoints(F, F.r, Math.PI / 24); fan(g, cornerFan(F, 0.35, 0.35, arc), col); if (dirt) runOutTo(g, arc, arcPoints(F, F.r - OUT, Math.PI / 24), col); } }
      STATE.GBC = null;
    }
    /* ---------- roundabouts (src/world/roundabouts.js) ----------
       The ring was laid in the main loop as its outer sidewalk, kerb and gutter. Now that every kerb run is known:
       - the corner between each approach and the ring is rounded. Where a kerb run ends at the ring's outer kerb (within
         1.5 m of the circle, running in towards it) it is cut back to the tangent point of an arc that meets the circle
         from outside (ringFillet): on the right of a street coming in (the entry) 6–12 m by the size of the ring, on its
         left (the exit) 8–15 m, smaller where the run is too short or not straight, where the arc would reach into another
         carriageway or a tram bed, or where two corners would overlap on the ring. The ring's kerb and gutter stop at the
         arc's other tangent point; the asphalt of the street fills the corner, a kerb with its gutter runs round the arc
         and a sidewalk slab follows it (where the street has a sidewalk on that side). Its ends meet the street
         and the ring radially. The slabs and the lamps stay off the asphalt of the corner (FILS).
       - the carriageway: one closed ribbon over the ends of the approaches, mitred at its seam, laid last so the ring
         reads as one circle;
       - the island: a kerb at the edge of the carriageway; on a ring large enough a truck apron of setts inside it (the
         kerb lowered to 7 cm so a lorry's rear wheels can climb it, the setts rising 2 cm, then the island's own kerb
         of full height), walked on; the gutter shadow at the foot; broken where a tram track crosses the island;
       - the lamps: every ~30 m on the outer sidewalk, the arm over the ring, none in a mouth, a corner or on a tram bed;
         those of the approaches that stood on the ring or its island go.
       The kerb run ends rounded here are marked (J.rEnd) for the corners of the blocks to leave alone. */
    function ringArms() {
      if (!RINGS.length) return;
      const ringLi = new Set(RINGS.filter(R => R.li !== undefined).map(R => R.li)), skipRing = lj => ringLi.has(lj);
      const SETT = hb('#7b746b'), wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
      /* the width of the sidewalk slab of street li on side sA of its line at its end nearest (x, z); 0 where it has none
         (the kerb of a one-way ramp or of a pair's median) */
      const walkW = (li, sA, x, z) => { let w = 0, bd = Infinity;
        for (const S of SLABS) { if (S.li !== li || S.pri || Math.sign(S.v ? S.A[0] + S.B[0] : S.off) !== sA) continue; const n = S.p.length >> 1;
          for (const i of [0, n - 1]) { const d = Math.hypot(S.p[2 * i] - x, S.p[2 * i + 1] - z); if (d < bd) { bd = d; w = S.v ? Math.abs(S.B[i] - S.A[i]) : 2 * S.hw; } } }
        return w; };
      // the runs of a polyline on the ring outside the angular spans [mid, half] (about the centre cx, cz)
      function clipAng(runs, cx, cz, spans) {
        const out = [], inside = (x, z) => { const a = Math.atan2(z - cz, x - cx); return spans.some(([m, h]) => Math.abs(wrapA(a - m)) < h); };
        for (const r of runs) {
          const n = r.length >> 1; let cur = null, pin = inside(r[0], r[1]);
          const flush = () => { if (cur && cur.length >= 4 && runLen(cur) > 0.3) out.push(cur); cur = null; };
          if (!pin) cur = [r[0], r[1]];
          for (let i = 1; i < n; i++) {
            const ax = r[2 * i - 2], az = r[2 * i - 1], bx = r[2 * i], bz = r[2 * i + 1], qin = inside(bx, bz);
            if (qin !== pin) { let lo = 0, hi = 1; for (let it = 0; it < 24; it++) { const m = (lo + hi) / 2; if (inside(ax + (bx - ax) * m, az + (bz - az) * m) === pin) lo = m; else hi = m; }
              const px = ax + (bx - ax) * lo, pz = az + (bz - az) * lo; if (!pin) { cur.push(px, pz); flush(); } else cur = [px, pz]; }
            if (!qin) cur.push(bx, bz);
            pin = qin; }
          flush(); }
        return out; }
      // a circle round (cx, cz) at radius rad as runs in the ring's direction, broken within gap m of a tram track
      function circleRuns(cx, cz, rad, gap, apron) {
        const N = Math.max(36, Math.ceil(2 * Math.PI * rad / 0.8)), P = [], hit = [];
        for (let k = 0; k <= N; k++) {
          const a = -2 * Math.PI * k / N, ux = Math.cos(a), uz = Math.sin(a), x = cx + ux * rad, z = cz + uz * rad;
          let t = false;
          TRK.near(x, z, gap, () => { t = true; });
          // A track can graze the inside of the truck apron while missing its outer kerb.
          if (apron) TRK.near(x - ux * apron, z - uz * apron, gap, () => { t = true; });
          P.push(x, z); hit.push(t);
        }
        if (!hit.some(h => h)) return [P];
        const k0 = hit.indexOf(true), runs = []; let cur = null;   // start at a gap so that no run is split by the seam
        for (let s = 1; s <= N; s++) { const k = (k0 + s) % N; if (hit[k]) { if (cur && cur.length >= 6) runs.push(cur); cur = null; } else (cur || (cur = [])).push(P[2 * k], P[2 * k + 1]); }
        if (cur && cur.length >= 6) runs.push(cur);
        return runs; }
      // the side of a run on the circle that its centre lies on, as kerbRun's sA: the road outside
      const sideOf = (r, cx, cz) => { const wx = r[2] - r[0], wz = r[3] - r[1]; return (cx - r[0]) * -wz + (cz - r[1]) * wx > 0 ? 1 : -1; };
      for (const R of RINGS) {
        if (R.li === undefined) continue;
        const L = sorted[R.li], cx = R.cx, cz = R.cz, Rk = R.R + R.hw + 0.08, Ri = R.R - R.hw;
        STATE.GBC = L.gbc || null;
        const rE = Math.max(6, Math.min(12, 0.6 * R.R)), rX = Math.max(8, Math.min(15, 0.75 * R.R));
        // the kerb runs of the approaches that end at the ring's outer kerb, running in towards it
        const cand = [];
        for (const J of JOBS) {
          if (J.kind !== 'k' || ringLi.has(J.li) || !J.runs || (J.gbc || null) !== (L.gbc || null)) continue;
          J.runs.forEach((r, ri) => { const n = r.length >> 1; if (n < 2) return;
            for (const e of [0, 1]) {
              const i = e ? n - 1 : 0, ex = r[2 * i], ez = r[2 * i + 1], dO = Math.hypot(ex - cx, ez - cz); if (dO < Rk - 1.2 || dO > Rk + 2.5) continue;
              let k = e ? n - 2 : 1; while (k > 0 && k < n - 1 && Math.hypot(r[2 * k] - ex, r[2 * k + 1] - ez) < 1) k += e ? -1 : 1;
              let dx = ex - r[2 * k], dz = ez - r[2 * k + 1]; const dl = Math.hypot(dx, dz); if (dl < 0.05) continue; dx /= dl; dz /= dl;
              if ((dx * (cx - ex) + dz * (cz - ez)) / dO < 0.15) continue;
              const wx = e ? dx : -dx, wz = e ? dz : -dz, sx = -wz * J.sA, sz = wx * J.sA;
              cand.push({ J, ri, e, x: ex, z: ez, dx, dz, sx, sz, r: (-sx * dz + sz * dx) > 0 ? rE : rX }); } });
        }
        // the arc at the candidate's radius, or null where it does not fit
        const fit = c => {
          const run = c.J.runs[c.ri], avail = runLen(run) - 0.6;
          for (; c.r >= 2.5; c.r *= 0.85) {
            const g = ringFillet(cx, cz, Rk, c.x, c.z, c.dx, c.dz, c.sx, c.sz, c.r); if (!g) return null;
            if (g.cut > avail) continue;
            if (!straight(run, c.e, g.cut + 0.2, c)) {   // an approach that bends: the arc between its kerb and the circle as they run
              const a0 = Math.atan2(c.z - cz, c.x - cx), way = Math.cos(a0) * c.sz - Math.sin(a0) * c.sx > 0 ? 1 : -1, circle = [];
              for (let k = -4; k <= 40; k++) { const a = a0 + way * k * 0.6 / Rk; circle.push(cx + Math.cos(a) * Rk, cz + Math.sin(a) * Rk); }
              const F = arcBetween(pathOf(run, c.e, EXT, 24), pathOf(circle, 0, 0, 30), sideE(c), c.r, avail, 30); if (!F) continue;
              Object.assign(g, { fx: F.ox, fz: F.oz, r: F.r, t1x: F.tax, t1z: F.taz, t2x: F.tbx, t2z: F.tbz, cx: F.cx, cz: F.cz, cut: Math.max(0, F.sa) }); }
            const a1 = Math.atan2(g.t1z - g.fz, g.t1x - g.fx), da = wrapA(Math.atan2(g.t2z - g.fz, g.t2x - g.fx) - a1);
            let hit = false;
            for (let k = 1; k <= 8 && !hit; k++) { const a = a1 + da * k / 8, x = g.fx + Math.cos(a) * g.r, z = g.fz + Math.sin(a) * g.r;
              if (inZones(zonesNear(c.J.li, x, z, 0.3, -Math.sin(a), Math.cos(a), skipRing), 'k', x, z)) hit = true;
              for (const f of [0.35, 0.7]) TRK.near(g.cx + (x - g.cx) * f, g.cz + (z - g.cz) * f, 1, () => { hit = true; }); }
            if (hit) continue;
            g.a1 = a1; g.da = da; g.span = [Math.atan2(g.t2z - cz, g.t2x - cx), Math.atan2(g.cz - cz, g.cx - cx)];
            return g; }
          return null; };
        let arcs = cand.map(c => ({ c, g: fit(c) })).filter(o => o.g);
        // two corners overlapping on the ring (two approaches side by side): both smaller, until they part or give up
        for (let it = 0; it < 10; it++) {
          let clash = false;
          for (let a = 0; a < arcs.length; a++) for (let b = a + 1; b < arcs.length; b++) {
            const A = arcs[a], B = arcs[b]; if (!A.g || !B.g) continue;
            const am = A.g.span[0] + wrapA(A.g.span[1] - A.g.span[0]) / 2, ah = Math.abs(wrapA(A.g.span[1] - A.g.span[0])) / 2 + 0.4 / Rk;
            const bm = B.g.span[0] + wrapA(B.g.span[1] - B.g.span[0]) / 2, bh = Math.abs(wrapA(B.g.span[1] - B.g.span[0])) / 2 + 0.4 / Rk;
            if (Math.abs(wrapA(am - bm)) >= ah + bh) continue;
            clash = true; for (const O of [A, B]) { O.c.r *= 0.8; O.g = O.c.r >= 2.5 ? fit(O.c) : null; } }
          arcs = arcs.filter(o => o.g); if (!clash) break;
        }
        const spans = [];
        for (const { c, g } of arcs) {
          const J = c.J, run = cutRun(J.runs[c.ri], c.e, g.cut); if (!run) continue;
          J.runs[c.ri] = run; (J.rEnd || (J.rEnd = new Set())).add(c.ri * 2 + c.e);
          const mid = g.span[0] + wrapA(g.span[1] - g.span[0]) / 2, half = Math.abs(wrapA(g.span[1] - g.span[0])) / 2;
          spans.push([mid + Math.sign(wrapA(g.span[1] - g.span[0])) * 0.3 / Rk, half + 0.3 / Rk]);   // on to the mouth a little past the corner
          const ns = Math.max(6, Math.ceil(Math.abs(g.da) / (Math.PI / 40))), arc = rad => { const o = []; for (let k = 0; k <= ns; k++) { const a = g.a1 + g.da * k / ns; o.push(g.fx + Math.cos(a) * rad, g.fz + Math.sin(a) * rad); } return o; };
          const ka = arc(g.r), ks = sideOf(ka, g.fx, g.fz), kd = kerbDrop(J.li, ka, R.li), k0 = Math.floor(rnd(kSeq++, 13) * 4000) * KL;
          if (kd) kerbRun(kerbs, kd.q, J.w, ks, k0, kd.H); else kerbRun(kerbs, ka, J.w, ks, k0);
          /* the asphalt of the street: a fan from the corner of the road edges (0.08 m off the kerbs' lines, where the street's
             and the ring's carriageways end) over the arc, from and to the road edges at the tangents: the strip the kerb
             stood on is asphalt now (the ground showed through it as a green seam) */
          const ex = c.x - c.sx * 0.08, ez = c.z - c.sz * 0.08, hx = ex - cx, hz = ez - cz, hd = hx * c.dx + hz * c.dz, dc = hd * hd - hx * hx - hz * hz + (Rk - 0.08) * (Rk - 0.08);
          const u = dc >= 0 ? -hd - Math.sqrt(dc) : 0, crx = dc >= 0 ? ex + c.dx * u : g.cx, crz = dc >= 0 ? ez + c.dz * u : g.cz;
          const outF = (x, z) => [x + (x - g.fx) / g.r * 0.08, z + (z - g.fz) / g.r * 0.08], P = [...outF(g.t1x, g.t1z), ...ka, ...outF(g.t2x, g.t2z)];
          const gr = groups[4], col = lineCol[sorted[J.li].cls], v0 = gr.v; gr.ensure(P.length / 2 + 1);
          gr.vert(crx, 0, crz, 0, 1, 0, col); for (let k = 0; k < P.length; k += 2) gr.vert(P[k], 0, P[k + 1], 0, 1, 0, col);
          for (let k = 1; k < P.length / 2; k++) gr.triUp(v0, v0 + k, v0 + k + 1);
          // the street's gutter shadow along this kerb stops where the kerb does; the arc gets its own
          for (const G of JOBS) { if (G.kind !== 'g' || G.li !== J.li) continue; if (!G.runs) G.runs = clipRuns(G);
            G.runs.forEach((r, ri) => { const n = r.length >> 1; if (n < 2) return;
              for (const e of [0, 1]) { const i = e ? n - 1 : 0; if (Math.hypot(r[2 * i] - c.x, r[2 * i + 1] - c.z) > 0.45) continue;
                const q = cutRun(r, e, g.cut); if (q) G.runs[ri] = q; else G.runs[ri] = []; return; } }); }
          ribbon(wear, arc(g.r + 0.1), 0, 0.09, GUT);
          // the cutter of the slabs: the kite of the corner, the tangent points (pushed out into the roads) and the arc's centre
          const away = (x, z, k) => { const l = Math.hypot(x - g.fx, z - g.fz) || 1; return [x + (x - g.fx) / l * k, z + (z - g.fz) / l * k]; };
          const K = [away(g.cx, g.cz, 0.6), away(g.t1x, g.t1z, 0.7), [g.fx, g.fz], away(g.t2x, g.t2z, 0.7)];
          let s2 = 0; for (let k = 0; k < 4; k++) { const p = K[k], q = K[(k + 1) & 3]; s2 += p[0] * q[1] - q[0] * p[1]; }
          FIL.add(g.cx, g.cz, g.fx, g.fz, FILS.length, 0); FILS.push({ ox: g.fx, oz: g.fz, Rk: g.r, Rs: g.r - 0.02, K, sg: s2 > 0 ? 1 : -1 });
          /* the sidewalk round the arc, between the kerb and its centre: a slab of the street, laid first, as wide as the
             street's own where it starts and as the ring's (2.6 m) where it ends, so that neither meets it with a step */
          const wA = walkW(J.li, J.sA, c.x, c.z);
          if (wA > 0.3 && g.r > 3) { const wB = Math.min(2.6, g.r - 0.4), A = [], B = [];
            for (let k = 0; k <= ns; k++) { const f = k / ns, w = Math.min(g.r - 0.4, wA + (wB - wA) * f * f * (3 - 2 * f)); A.push(ks * 0.02); B.push(ks * (0.02 + w)); }
            SLABS.push({ li: J.li, p: ka, A, B, col: PAVE, E: null, gbc: STATE.GBC, v: 1, g: null, pri: -1 }); }
        }
        // the ring's kerb and gutter stop at the corners
        for (const J of JOBS) if (J.ro === R) { if (!J.runs) J.runs = clipRuns(J); J.runs = clipAng(J.runs, cx, cz, spans); }
        // the carriageway, over the ends of the approaches
        ribbon(groups[4], R.dp, 0, R.hw, lineCol[L.cls], 0, R.je);
        // the island
        const wA = Ri >= 7 ? Math.min(2.4, Math.max(1.2, (Ri - 4) * 0.35)) : 0;
        for (const r of circleRuns(cx, cz, Ri - 0.08, 2.2, wA)) {
          const s = sideOf(r, cx, cz), k0 = Math.floor(rnd(kSeq++, 13) * 4000) * KL;
          kerbRun(kerbs, r, 0.12, s, k0, wA ? new Array(r.length >> 1).fill(0.07) : null);
          ribbon(wear, r.map((v, i) => i & 1 ? cz + (v - cz) * (Ri + 0.02) / (Ri - 0.08) : cx + (v - cx) * (Ri + 0.02) / (Ri - 0.08)), 0, 0.09, GUT);
          if (!wA) continue;
          // the apron: setts from behind the low kerb to the island's kerb, rising 2 cm inwards
          const ra = Ri - 0.18, rb = Ri - wA, n = r.length >> 1, v0 = walk.v; walk.ensure(2 * n);
          for (let i = 0; i < n; i++) { const ux = (r[2 * i] - cx) / (Ri - 0.08), uz = (r[2 * i + 1] - cz) / (Ri - 0.08);
            walk.vert(cx + ux * ra, 0.07, cz + uz * ra, 0, 1, 0, SETT); walk.vert(cx + ux * rb, 0.09, cz + uz * rb, 0, 1, 0, sh(SETT, 0.94)); }
          for (let i = 0; i < n - 1; i++) { const k = v0 + 2 * i; walk.triUp(k, k + 1, k + 3); walk.triUp(k, k + 3, k + 2); }
          for (let i = 0; i < n - 1; i += 12) { const j = Math.min(n - 1, i + 12), ring = [];
            for (let q = i; q <= j; q++) ring.push(cx + (r[2 * q] - cx) * (Ri - 0.06) / (Ri - 0.08), cz + (r[2 * q + 1] - cz) * (Ri - 0.06) / (Ri - 0.08));
            for (let q = j; q >= i; q--) ring.push(cx + (r[2 * q] - cx) * rb / (Ri - 0.08), cz + (r[2 * q + 1] - cz) * rb / (Ri - 0.08));
            walkRing(ring, 0.08); }
          const ri = r.map((v, i) => i & 1 ? cz + (v - cz) * (rb - 0.06) / (Ri - 0.08) : cx + (v - cx) * (rb - 0.06) / (Ri - 0.08));
          kerbRun(kerbs, ri, 0.1, s, Math.floor(rnd(kSeq++, 13) * 4000) * KL);
        }
        /* the lamps: those of the approaches that stood on the ring, or on the asphalt of another street in the mouths
           round it, go; the ring's own stand on its outer sidewalk, where its kerb runs (1.5 m clear of the ends) */
        const onRoad = (x, z, m) => { let hit = false; CARROAD.near(x, z, 16, (id, d) => { if (d < CARROAD.s[id * 6 + 4] + m) hit = true; }); return hit; };
        for (let i = LAMPS.length - 3; i >= 0; i -= 3) { const d = Math.hypot(LAMPS[i] - cx, LAMPS[i + 1] - cz); if (d < R.R + R.hw + 0.5 || (d < R.R + R.hw + 20 && onRoad(LAMPS[i], LAMPS[i + 1], 0.3))) LAMPS.splice(i, 3); }
        const kerbArcs = [];   // the outer kerb's runs as [start angle, length] the way the ring runs (angles falling)
        for (const J of JOBS) if (J.ro === R && J.kind === 'k') for (const r of J.runs) { const n = r.length >> 1, a0 = Math.atan2(r[1] - cz, r[0] - cx);
          let L = 0; for (let i = 1; i < n; i++) L += -wrapA(Math.atan2(r[2 * i + 1] - cz, r[2 * i] - cx) - Math.atan2(r[2 * i - 1] - cz, r[2 * i - 2] - cx));
          if (L < 0) kerbArcs.push([Math.atan2(r[2 * n - 1] - cz, r[2 * n - 2] - cx), -L]); else kerbArcs.push([a0, L]); }
        const Rl = R.R + R.hw + 0.65, K = Math.max(3, Math.round(2 * Math.PI * Rl / 30)), a0 = Math.atan2(R.dp[1] - cz, R.dp[0] - cx) + Math.PI / K, mA = 1.5 / Rl;
        for (let k = 0; k < K; k++) {
          const a = a0 - 2 * Math.PI * k / K, x = cx + Math.cos(a) * Rl, z = cz + Math.sin(a) * Rl;
          if (!kerbArcs.some(([s, L]) => { let u = s - a; while (u < 0) u += 2 * Math.PI; while (u >= 2 * Math.PI) u -= 2 * Math.PI; return u > mA && u < L - mA; })) continue;
          let bad = onRoad(x, z, 0.5); TRK.near(x, z, 2.2, () => { bad = true; });
          if (!bad) LAMPS.push(x, z, Math.PI - a);
        }
      }
      STATE.GBC = null;
    }
    ringArms();
    const ringEnd = E => E.J.rEnd && E.J.rEnd.has(E.ri * 2 + E.e);
    function neighbours(A, visit) {
      const ci = Math.floor(A.x / cell), cj = Math.floor(A.z / cell);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const B of grid.get(i + ',' + j) || []) {
        if (B === A || B.used || !sameLevel(sorted[A.J.li], sorted[B.J.li], A.x, A.z) || ringEnd(B) || (B.J === A.J && B.ri === A.ri)) continue;
        visit(B, Math.hypot(B.x - A.x, B.z - A.z));
      }
    }
    const rounded = gap => { for (const A of ends) {
      if (A.used || ringEnd(A)) continue; let best = null, bd = gap;
      neighbours(A, (B, d) => {
        if (d >= bd) return;
        const F = fillet(A, B); if (F) { bd = d; best = F; }
      });
      if (!best) continue;
      const F = best, B = F.end; trim(A, F.sa, F.tax, F.taz); trim(B, F.sb, F.tbx, F.tbz); STATE.GBC = A.J.gbc;
      const ka = arcPoints(F, F.r), kd = kerbDrop(A.J.li, ka, B.J.li), kw = Math.max(A.J.w, B.J.w), k0 = Math.floor(rnd(kSeq++, 13) * 4000) * KL, ks = -F.side;   // the road outside the circle
      if (kd) kerbRun(kerbs, kd.q, kw, ks, k0, kd.H); else kerbRun(kerbs, ka, kw, ks, k0);
      // Lap the road sheets slightly. On a slope their long chords and the fan sample different terrain
      // heights at the joint, leaving a hairline of grass visible from the driver's seat.
      fan(groups[4], cornerFan(F, 0.28, 0.28, ka), lineCol[F.cls]);
      ribbon(wear, arcPoints(F, F.r + 0.1), 0, 0.09, GUT);   // the gutter shadow round the arc
      cutter(F, 0.08 / F.sn + 0.6);
    } };
    rounded(0.9);
    // a corner further apart: a street that turns in the node leaves its kerb up to 1.7 m from that of the other
    rounded(1.7);
    bends();
    driveways();
    STATE.GBC = null;
    /* A stone or two left alone between two cuts, with no kerb at either end (in the mouth of a slip road, once the
       corners beside it are round) */
    {
      const R = [], T = new SegGrid(10), near = (r, f) => { for (const i of [0, r.length - 2]) T.near(r[i], r[i + 1], 0.35, f); };
      for (const J of JOBS) if (J.kind === 'k') J.runs.forEach((r, i) => { if (r.length >= 4) R.push({ J, i, r, len: runLen(r), seen: false }); });
      R.forEach(({ r }, k) => { for (const i of [0, r.length - 2]) T.add(r[i], r[i + 1], r[i], r[i + 1], k, 0); });
      for (let i = 0; i < TIPS.length; i += 2) T.add(TIPS[i], TIPS[i + 1], TIPS[i], TIPS[i + 1], -1, 0);
      for (const q of R) {
        if (q.seen || q.len > 1.6) continue;
        const set = [q]; let len = 0, held = false; q.seen = true;
        for (let k = 0; k < set.length; k++) { len += set[k].len; near(set[k].r, seg => { const id = T.s[seg * 6 + 4]; if (id < 0) held = true; else if (R[id].len > 1.6) held = true; else if (!R[id].seen) { R[id].seen = true; set.push(R[id]); } }); }
        if (!held && len < 2.5) for (const x of set) x.J.runs[x.i] = [];
      }
    }
    // At shallow angles there is no arc. Cut the two stones across the same bisector so neither
    // square cap sticks out into the road. kerbRun reverses runs with the pavement on the left.
    const endOf = E => E.J.sA > 0 ? E.e : 1 - E.e;
    function tangent(E, x, z) {
      const r = E.J.runs[E.ri], k = E.e ? r.length - 4 : 2;
      const dx = x - r[k], dz = z - r[k + 1], len = Math.hypot(dx, dz);
      if (len < E.J.w || dx * E.dx + dz * E.dz < 0.9 * len) return null;
      return [dx / len, dz / len];
    }
    for (const A of ends) {
      if (A.used || ringEnd(A)) continue;
      let B = null, gap = 0.18;
      neighbours(A, (other, d) => {
        if (d >= gap || A.J.w !== other.J.w || endOf(A) === endOf(other)) return;
        if (A.dx * other.dx + A.dz * other.dz < -0.82) { gap = d; B = other; }
      });
      if (!B) continue;
      const x = (A.x + B.x) / 2, z = (A.z + B.z) / 2;
      const a = tangent(A, x, z), b = tangent(B, x, z);
      if (!a || !b || a[0] * b[0] + a[1] * b[1] > -0.82) continue;
      const dx = a[0] - b[0], dz = a[1] - b[1], len = Math.hypot(dx, dz) * (endOf(A) ? 1 : -1);
      const dir = [dx / len, dz / len];
      for (const E of [A, B]) {
        const r = E.J.runs[E.ri], k = E.e ? r.length - 2 : 0;
        r[k] = x; r[k + 1] = z; E.used = true;
        if (!kerbJoints.has(r)) kerbJoints.set(r, [null, null]);
        kerbJoints.get(r)[endOf(E)] = dir;
      }
    }
    for (let i = 0; i < LAMPS.length; i += 3) { const q = outFil(LAMPS[i], LAMPS[i + 1], 0.5); LAMPS[i] = q[0]; LAMPS[i + 1] = q[1]; }
  }
  STATE.GBC = null; zSeen = new Int32Array(ZR.s.length / 6);   // clipRuns (corners) needs it before the slabs
  corners();
  snap(groups[4].pos, fineOf('position')); roadTris = groups[4].ni;
  buildRoadSurf(groups[4]);   // the carriageways the skirt feet must meet (src/world/streets.js, footAt)
  // Meet both streets at the kerb. Cutting one top against a sampled edge of the other left triangular gaps.
  if (TERR.on) for (let k = SLABS.length - 1; k >= 0; k--) { const cut = offBank(SLABS[k]); if (cut) SLABS.splice(k, 1, ...cut); }
  const order = SLABS.map((S, k) => { S.len = lenOf(S.p); return k; });
  order.sort((a, b) => (SLABS[a].pri || 0) - (SLABS[b].pri || 0) || sorted[SLABS[a].li].cls - sorted[SLABS[b].li].cls || SLABS[b].len - SLABS[a].len || a - b);
  for (const k of order) {   // the sidewalk slabs, cut at the junctions now that every carriageway is in ZR
    if (due()) await pause();
    const S = SLABS[k];
    STATE.GBC = S.gbc;
    const topG = S.g || walk;   // an asphalt verge walk draws its top into its own group (M_ASPH), the rest into the paving one
    const n = S.p.length >> 1, p = S.p; if (n < 2) continue;
    let q0 = [], q1 = [];
    for (let i = 0; i < n; i++) {
      const [tx, tz, m] = frame(p, i, n, S.E), nx = -tz, nz = tx;
      const oa = S.v ? S.A[i] : S.off - S.hw, ob = S.v ? S.B[i] : S.off + S.hw, fall = Math.abs(oa) < Math.abs(ob);
      q0.push({ x: p[2 * i] + nx * oa * m, z: p[2 * i + 1] + nz * oa * m, y: WH + (fall ? 0 : 0.02), si: Math.min(i, n - 2), s: i, o: Math.abs(oa) });
      q1.push({ x: p[2 * i] + nx * ob * m, z: p[2 * i + 1] + nz * ob * m, y: WH + (fall ? 0.02 : 0), si: Math.min(i, n - 2), s: i, o: Math.abs(ob) });
    }
    let wH = WH, own = [], ownW = 0.5;   // the walk height: WH, or a function of (x, z) down the ramps of the crossings
    { const a0 = S.v ? S.A[0] : S.off - S.hw, b0 = S.v ? S.B[0] : S.off + S.hw; ownW = Math.max(0.5, Math.abs(b0 - a0)); const fr = Math.abs(a0) < Math.abs(b0), q = fr ? q0 : q1, r = slabRamp(S.li, q);   // the ramps of the crossings on the road edge
      if (r !== q) { if (fr) q0 = r; else q1 = r; const Zs = zebrasOf(S.li, q); if (Zs) { own = Zs.map(({ x, z, tx, tz, hw }) => ({ x, z, tx, tz, hw })); wH = rampWalk(own, ownW); } } }
    q0 = unfold(q0, p, S.E); q1 = unfold(q1, p, S.E); if (q0.length < 2 || q1.length < 2) continue;
    for (const [A, B] of slabPieces(S.li, p, q0, q1, clipEdge(S.li, p, q0), clipEdge(S.li, p, q1))) {
      const across = zebrasAcross(S.li, p, [...A, ...B]);
      if (across) { const down = rampWalk(across, ACROSS); for (const E of [A, B]) E.forEach((q, k) => { const h = down(q.x, q.z); if (h < q.y) E[k] = { ...q, y: h }; }); }
      let ring = []; for (const q of A) ring.push(q.x, q.z); for (let j = B.length - 1; j >= 0; j--) ring.push(B[j].x, B[j].z);
      const ar = area2(ring); if (Math.abs(ar) < (S.pri ? 0.02 : 2 * 1.5)) continue;   // a scrap under 1.5 m² left between the cuts
      // a strip never a metre wide: a sliver left between two carriageways running side by side, or between a road and the slab of another street
      // (by the points of both edges: a straight one between two rounded corners has only its ends, where the two edges meet)
      let wMax = 0; for (const [P, Q] of [[A, B], [B, A]]) for (const a of P) { const b = atS(Q, a.s); wMax = Math.max(wMax, Math.hypot(a.x - b.x, a.z - b.z)); } if (wMax < 1) continue;
      if (ar < 0) ring = reversed(ring);
      /* The top: a ladder between the two edges, each step from a point of one to the next point of either, whichever
         comes first along the line. Earcut over the whole ring fanned a straight run from one far point: slivers up to
         450 m long that sagged metres under the ground between the points the line is cut at (densify), so the depth
         grids sank under them and the hills around showed through. */
      const na = A.length, nb = B.length, v0 = topG.v; topG.ensure(na + nb);
      for (const q of A) topG.vert(q.x, q.y, q.z, 0, 1, 0, S.col); for (const q of B) topG.vert(q.x, q.y, q.z, 0, 1, 0, S.col);
      if (topG === walk) { const lay = S.lay ?? pavingOf(sorted[S.li].name, p[0], p[1]), at = layWalk(p, A, B); A.forEach((q, k) => topG.laid(v0 + k, ...at(q), lay)); B.forEach((q, k) => topG.laid(v0 + na + k, ...at(q), lay)); }
      const tri = (a, b, c) => { topG.triUp(v0 + a, v0 + b, v0 + c); const P = j => j < na ? A[j] : B[j - na];
        const u = P(a), v = P(b), w = P(c); paving.add(sides.length, u.x, u.z, v.x, v.z, w.x, w.z); };
      for (let i = 0, j = 0; i < na - 1 || j < nb - 1;)
        if (j === nb - 1 || i < na - 1 && A[i + 1].s <= B[j + 1].s) { tri(i, i + 1, na + j); i++; }
        else { tri(i, na + j + 1, na + j); j++; }
      sides.push({ S, A, B, flip: ar > 0 });
      walkRing(ring, across ? rampWalk([...own, ...across], ownW) : wH, sorted[S.li].latgales || sorted[S.li].junction ? S.gbc : null);
    }
  }
  for (let i = 0; i < sides.length; i++) {
    if (due()) await pause();
    const { S, A, B, flip } = sides[i], col = sh(S.col, 0.72);
    STATE.GBC = S.gbc;
    exposedSkirt(i, A, col, flip);
    exposedSkirt(i, B, col, !flip);
    for (const [a, b] of [[B[0], A[0]], [A[A.length - 1], B[B.length - 1]]]) {
      if (S.E && a.s === b.s && (a.s === 0 || a.s === S.p.length / 2 - 1) && northWalkJoint(S.p[2 * a.s], S.p[2 * a.s + 1])) continue;
      if (Math.hypot(a.x - b.x, a.z - b.z) > 0.02) exposedSkirt(i, [a, b], col, flip);
    }
  }
  // The walk-height callbacks outlive the build. Release the temporary contours and triangle grids here.
  sides.length = SLABS.length = 0;
  paving = null;
  STATE.GBC = null;
  // Reserve the intersection up to each stop bar and the solid lane dividers behind it
  // before laying ordinary paint. The kerb pass cached the same segments without those cuts.
  buildSignals(sorted, ZR, ZB, marks, WHITE, N18, outFil, (a, b, half, junction) => {
    stopZones.add(a[0], a[1], b[0], b[1], junction ? 2 : 3, half);
  }, TRK);
  zCache.clear();
  for (const J of JOBS) { if (due()) await pause(); STATE.GBC = J.gbc; const tgt = J.kind === 'w' || J.kind === 'g' ? wear : marks;   // wheel polish and gutter shadow go to the transparent wear sheet
    for (const run of J.runs || clipRuns(J)) { if (run.length < 4) continue;   // the kerbs' runs were cut already, and cut back at the rounded corners (corners)
      if (J.kind === 'k') {   // the stones, each run starting at its own whole stone (src/world/kerbs.js)
        const s0 = Math.floor(rnd(kSeq++, 13) * 4000) * KL, d = kerbDrop(J.li, run);
        kerbRun(kerbs, d ? d.q : run, J.w, J.sA, s0, d?.H, kerbJoints.get(run));
        continue; }
      if (J.dash) dashes(tgt, run, 0, J.w, J.dash[0], J.dash[1], J.col); else ribbon(tgt, run, 0, J.w, J.col); } }
  asphalt = null;
  for (const { p, hw, dash } of [...kaStrokes(), ...ctStrokes(), ...viStrokes(), ...spStrokes(), ...vnStrokes(), ...stStrokes(), ...smStrokes(), ...jnStrokes(), ...vaStrokes(), ...jeStrokes(), ...kuStrokes(), ...pkStrokes()]) { const q = densify(p, 0.15, 0); if (dash) dashes(marks, q, 0, hw, ...dash, WHITE); else ribbon(marks, q, 0, hw, WHITE); }   // the lines the plans of Kandavas, Cietokšņa, Viestura, Sporta, Vienības, Stacijas, Smilšu, Jātnieku, Varšavas, Jelgavas, Kauņas and Piekrastes iela paint
  for (const Hh of HATCH) { if (due()) await pause(); STATE.GBC = Hh.gbc; hatch(marks, Hh.p, Hh.A, Hh.B, Hh.s, WHITE, (x, z, tx, tz, ex, ez) => inZones(zonesNear(Hh.li, x, z, 0.2, tx, tz), 'e', x, z) || inZones(zonesNear(Hh.li, ex, ez, 0.2, tx, tz), 'e', ex, ez) || (sorted[Hh.li].isDual && overMid(Hh.li, x, z))); }
  STATE.GBC = null;
  const drawn = b => mat => { const m = b.mesh(mat); return m && snapGeo(m.geometry); };
  [...groups, walk, walkAsph].forEach((b, k) => laySheet(k, drawn(b)));
  drawSmallBridges(extra, sorted);
  [extra, skirts, kerbs, wear, pathDepth].forEach((b, k) => laySheet(DEPTH_AT + k, drawn(b)));
  await buildStreetWear(sorted);   // covers, patches, stains and the weeds of the kerbs (src/world/streetwear.js)
  zCache.clear(); JOBS.length = HATCH.length = 0;   // the callbacks of the walk keep all of this function alive: 45 MB of what only the drawing needs
  LINES.forEach((l, i) => { LINES[i] = lineOf(l); });
  worksLinesDone();
}

/* The meshes of the streets over the whole city, in the order they join the scene, whether they were drawn just now or come
   finished (src/world/streets-ready.js): the material, the place in the order of drawing, casts and gets a shadow, culled.
   The ground layers have no depth writes. Parking lots must not paint over a raised walk, leaving just its vertical faces
   across the driveway: the walks lie at −34.2, over the lots, flat paths below them.
   The sides of the slabs (skirts) cast no shadow: the one towards a house, its back to the sun, stood right at the foot of
   the wall and of the steps, and the soft edge of the shadow map laid a dirty band on them over the paving. */
const SHEETS = [
  [() => M_STREAM, -37.5], [() => M_PAVE, -37], [() => M_DIRT, -36], [() => M_BALLAST, -35], [() => M_ASPH, -34], [() => M_MARK, -33],
  [() => M_WALK, -34.2], [() => M_WALK_ASPH, -34.2],
  [() => matPlain, 0, true, true], [() => matPlain, 0, false, true], [() => kerbMaterial(), 0, true, true], [() => wearMat(), -33.6],   // extra, skirts, the kerb stones (src/world/kerbs.js), the wear
  [() => new THREE.MeshBasicMaterial({ colorWrite: false }), -30]];   // pathDepth
const DEPTH_AT = 8;   // the small bridges lay their copy in the depth buffer before this one
let laid = [], roadTris = 0;   // the geometries laid, till the streets stand; the indices of the carriageways when their surface was read
function laySheet(k, geo) {   // geo(the material): its geometry, null: nothing drawn
  const [mat, order, casts, culled] = SHEETS[k], M = mat(), g = laid[k] = geo(M); if (!g) return;
  const m = new THREE.Mesh(g, M); m.renderOrder = order; m.frustumCulled = !!culled; m.castShadow = !!casts; m.receiveShadow = true; m.userData.sheet = true; scene.add(m);
}
const sheetsReady = {
  out: () => ({ geos: laid.map(g => g && geoOut(g)), roadTris, LAMPS }),
  lay(v, decks) {
    LAMPS.push(...v.LAMPS); roadTris = v.roadTris;
    v.geos.forEach((o, k) => { if (k === DEPTH_AT) decks(); laySheet(k, () => o && geoIn(o)); });
    const a = laid[4]; if (a) buildRoadSurf({ ni: roadTris, pos: a.attributes.position.array, idx: a.index.array });
  },
  done() { laid = []; },
};
export { LAMPS, buildLines, ribbon, sheetsReady };


