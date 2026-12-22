/* What the houses hide from an eye, worked out from their outlines alone, apart from three and from the page: the page
   asks for it in a Web Worker (src/render/occlusion.js, occlusion-worker.mjs), tools/horizon-test.mjs checks it.

   Every house that stands shut from the ground to the eaves is a solid prism, and the city is a field of heights: what
   a prism covers it covers from the ground up. So one number a direction is enough — how high above the level of the
   eye the houses nearer than some distance reach: a horizon round the eye. A box behind them is hidden when its top
   lies under the horizon in every direction it takes up.

   One answer for a whole neighbourhood of the eye. The horizon is worked out for one point E and the houses shrunk: eps
   metres in from their walls, epsY down from their eaves. If the line from E to a point P meets a shrunk house in Q,
   then the line from any E′ within eps (and epsY in height) of E passes within eps (epsY) of Q, still inside the house as
   it stands (Wonka, Wimmer, Schmalstieg 2000: occluder shrinking). So what is hidden for E is hidden for every such E′:
   the answer stays right while the eye walks those metres, whichever way it looks, and nothing ever shows late.

   The directions: the four sides of a square round the eye (face 0: +x, 1: +z, 2: −x, 3: −z), FACE bins each. On a
   side a direction is u = v / w — w the distance along the axis of the side, v across it — and a wall that stands
   upright has 1 / w linear in u, hence the slope of its top, (top − eye) / w, as well: the least slope over a bin is at
   one of its two ends, exact. A wall counts for the bins it fills whole, a box takes every bin it touches. */
const FACE = 1024, BINS = 4 * FACE, HALF = FACE / 2;
// the horizon of the houses nearer than so many metres is kept for each of these (seenBox): for what moves and for what
// was built later than the boxes were handed over
const SLICES = [90, 125, 140, 160, 185, 215, 250, 300, 360, 440, 540, 680, 860, 1100, 1500, 2100];
const STEP = 2, REACH = 4600, STEPS = REACH / STEP;   // the sweep: from the eye out in steps of STEP metres, to REACH
const NEAR_EYE = 2;   // a house nearer to the eye than eps + this is told back (see near below)

/* The walls of the shrunk houses. H: { n, ring: Int32Array(n + 1) — the outlines of house h are ring[h] … ring[h + 1] − 1
   (the first the outer one, the others holes), at: Int32Array — the points of outline r are at[r] … at[r + 1] − 1,
   pts: Float32Array of x, z }. Each wall is moved eps in and cut where it comes nearer than eps to another wall.
   → { seg: Float32Array of x0, z0, x1, z1, own: Int32Array of the house of each } */
function shrink(H, eps) {
  const seg = [], own = [], E = [], C0 = [], C1 = [], P = H.pts, off = eps + 1e-3;
  for (let h = 0; h < H.n; h++) {
    E.length = 0; let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
    for (let r = H.ring[h]; r < H.ring[h + 1]; r++) for (let a = H.at[r], b = H.at[r + 1], i = a, j = b - 1; i < b; j = i++) {
      const x = P[2 * i], z = P[2 * i + 1]; E.push(P[2 * j], P[2 * j + 1], x, z);
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (z < bz0) bz0 = z; if (z > bz1) bz1 = z;
    }
    if (Math.min(bx1 - bx0, bz1 - bz0) < 2 * eps + 0.5) continue;
    const n = E.length, no = 4 * (H.at[H.ring[h] + 1] - H.at[H.ring[h]]);
    for (let e = 0; e < n; e += 4) {
      const ax = E[e], az = E[e + 1], dx = E[e + 2] - ax, dz = E[e + 3] - az, L = Math.hypot(dx, dz); if (L < 0.5) continue;
      const ux = dx / L, uz = dz / L;
      for (let s = -off; s <= off; s += 2 * off) {   // either side of the wall
        const ox = ax - uz * s, oz = az + ux * s; let c = 0;
        for (let f = 0; f < n; f += 4) {
          if (!nearer(ox, oz, ux, uz, L, E[f], E[f + 1], E[f + 2], E[f + 3], eps)) continue;
          let k = c++; while (k > 0 && C0[k - 1] > near0) { C0[k] = C0[k - 1]; C1[k] = C1[k - 1]; k--; } C0[k] = near0; C1[k] = near1;   // in order
        }
        for (let k = 0, t = 0; k <= c; k++) {
          const to = k < c ? C0[k] : L;
          if (to - t >= 0.5) { const m = (t + to) / 2; if (within(E, no, ox + ux * m, oz + uz * m)) { seg.push(ox + ux * t, oz + uz * t, ox + ux * to, oz + uz * to); own.push(h); } }
          if (k < c && C1[k] > t) t = C1[k];
        }
      }
    }
  }
  return { seg: Float32Array.from(seg), own: Int32Array.from(own) };
}
// the piece near0 … near1 of the line o + t u, 0 ≤ t ≤ L, that lies nearer than r to the wall AB; false: none. A disc at
// each end of the wall and a strip between them make one convex shape, so the piece is one
let near0 = 0, near1 = 0;
function nearer(ox, oz, ux, uz, L, ax, az, bx, bz, r) {
  const ex = ox + ux * L, ez = oz + uz * L;
  if (Math.max(ox, ex) < Math.min(ax, bx) - r || Math.min(ox, ex) > Math.max(ax, bx) + r || Math.max(oz, ez) < Math.min(az, bz) - r || Math.min(oz, ez) > Math.max(az, bz) + r) return false;
  let t0 = Infinity, t1 = -Infinity;
  for (let k = 0; k < 2; k++) {
    const wx = ox - (k ? bx : ax), wz = oz - (k ? bz : az), b = wx * ux + wz * uz, q = b * b - (wx * wx + wz * wz - r * r);
    if (q > 0) { const s = Math.sqrt(q); if (-b - s < t0) t0 = -b - s; if (-b + s > t1) t1 = -b + s; }
  }
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
  if (l > 1e-6) {   // along the wall 0 … l, across it −r … r
    const vx = dx / l, vz = dz / l, wx = ox - ax, wz = oz - az; let lo = -Infinity, hi = Infinity;
    for (let k = 0; k < 2; k++) {
      const p = k ? wz * vx - wx * vz : wx * vx + wz * vz, d = k ? uz * vx - ux * vz : ux * vx + uz * vz, a = k ? -r : 0, b = k ? r : l;
      if (Math.abs(d) < 1e-12) { if (p <= a || p >= b) hi = -Infinity; continue; }
      const p0 = (a - p) / d, p1 = (b - p) / d; lo = Math.max(lo, Math.min(p0, p1)); hi = Math.min(hi, Math.max(p0, p1));
    }
    if (hi > lo) { if (lo < t0) t0 = lo; if (hi > t1) t1 = hi; }
  }
  near0 = Math.max(0, t0); near1 = Math.min(L, t1); return near1 > near0;
}
// inside the outline (the first no numbers of E) and in none of the holes
function within(E, no, x, z) {
  let c = false, d = false;
  for (let e = 0; e < E.length; e += 4) { const az = E[e + 1], bz = E[e + 3]; if ((az > z) !== (bz > z) && x < (E[e + 2] - E[e]) * (z - az) / (bz - az) + E[e]) { if (e < no) c = !c; else d = !d; } }
  return c && !d;
}

/* The houses of the city and the boxes that never move, for any number of eyes.
   houses: as for shrink, and top: Float32Array — the eaves, absolute; open: Float32Array — nearer than so many metres
   the house can be seen through (its windows and doors open near the eye), 0: never.
   boxes: Float32Array of x0, y0, z0, x1, y1, z1 (absolute). margins: the pairs [eps, epsY] an eye may be asked for. */
class Horizon {
  constructor(houses, boxes, margins) {
    this.H = houses; this.boxes = boxes; this.nb = boxes.length / 6; this.margins = margins;
    this.walls = margins.map(([eps]) => shrink(houses, eps));
    const n = houses.n, bb = this.bb = new Float32Array(4 * n), P = houses.pts;
    for (let h = 0; h < n; h++) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; const r = houses.ring[h];
      for (let i = houses.at[r]; i < houses.at[r + 1]; i++) { const x = P[2 * i], z = P[2 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      bb[4 * h] = x0; bb[4 * h + 1] = z0; bb[4 * h + 2] = x1; bb[4 * h + 3] = z1;
    }
    const ns = Math.max(1, ...this.walls.map(w => w.own.length));
    this.use = new Uint8Array(n); this.sb = new Int32Array(ns); this.so = new Int32Array(ns); this.sat = new Int32Array(STEPS + 2);
    this.bbk = new Int32Array(this.nb); this.bo = new Int32Array(this.nb); this.bat = new Int32Array(STEPS + 2); this.bn = new Float32Array(this.nb);
    this.hz = new Float32Array(BINS);
  }
  /* The eye (x, y, z) with the margins number m. hidden: Uint8Array of a byte a box, filled; slices: Float32Array of
     SLICES.length × BINS or null, filled with the horizons. → the houses beside the eye that hide something: the answer
     does not hold for an eye inside one of them (through its walls, that have no back, it would see the city). */
  look(x, y, z, m, hidden, slices) {
    const { H, bb, use, sb, so, sat, boxes, bbk, bo, bat, bn, hz, nb } = this, [eps, epsY] = this.margins[m], { seg, own } = this.walls[m], ns = own.length, near = [];
    // the houses that hide, and their walls by the step of their far end
    for (let h = 0; h < H.n; h++) {
      const dx = Math.max(bb[4 * h] - x, 0, x - bb[4 * h + 2]), dz = Math.max(bb[4 * h + 1] - z, 0, z - bb[4 * h + 3]), d2 = dx * dx + dz * dz, o = H.open[h];
      use[h] = 0; if (o > 0 && d2 <= (o + eps) * (o + eps)) continue;
      if (d2 < (eps + NEAR_EYE) * (eps + NEAR_EYE)) { if (this.inside(h, x, z, 0.25)) continue; near.push(h); }
      use[h] = 1;
    }
    sat.fill(0); let n = 0;
    for (let i = 0, k = 0; i < ns; i++, k += 4) {
      sb[i] = -1; if (!use[own[i]]) continue;
      const ax = seg[k] - x, az = seg[k + 1] - z, bx = seg[k + 2] - x, bz = seg[k + 3] - z, b = Math.ceil(Math.sqrt(Math.max(ax * ax + az * az, bx * bx + bz * bz)) / STEP);
      if (b < STEPS) { sb[i] = b; sat[b + 1]++; n++; }
    }
    for (let k = 1; k <= STEPS + 1; k++) sat[k] += sat[k - 1];
    for (let i = 0; i < ns; i++) if (sb[i] >= 0) so[sat[sb[i]]++] = i;
    // the boxes by the step of their near side
    bat.fill(0);
    for (let i = 0, k = 0; i < nb; i++, k += 6) {
      const dx = Math.max(boxes[k] - x, 0, x - boxes[k + 3]), dz = Math.max(boxes[k + 2] - z, 0, z - boxes[k + 5]), d = Math.sqrt(dx * dx + dz * dz), b = Math.min(STEPS - 1, Math.floor(d / STEP));
      bn[i] = d; bbk[i] = b; bat[b + 1]++; hidden[i] = 0;
    }
    for (let k = 1; k <= STEPS + 1; k++) bat[k] += bat[k - 1];
    for (let i = 0; i < nb; i++) bo[bat[bbk[i]]++] = i;
    // the sweep. After the two loops above sat[b] and bat[b] are the ends of step b
    hz.fill(-Infinity); let s = 0, q = 0, c = 0;
    for (let b = 0; b < STEPS; b++) {
      for (; s < sat[b]; s++) { const i = so[s]; wall(hz, seg[4 * i] - x, seg[4 * i + 1] - z, seg[4 * i + 2] - x, seg[4 * i + 3] - z, H.top[own[i]] - epsY - y); }
      if (slices) while (c < SLICES.length && SLICES[c] < (b + 1) * STEP) slices.set(hz, c++ * BINS);
      for (; q < bat[b]; q++) { const i = bo[q], k = 6 * i; if (bn[i] >= 1 && under(hz, 0, boxes[k] - x, boxes[k + 2] - z, boxes[k + 3] - x, boxes[k + 5] - z, boxes[k + 4] - y)) hidden[i] = 1; }
    }
    return near;
  }
  // whether (x, z) lies inside house h or nearer than r to its walls
  inside(h, x, z, r) {
    const { H } = this, P = H.pts, r0 = H.ring[h]; let c = false, o = false;
    for (let k = r0; k < H.ring[h + 1]; k++) for (let a = H.at[k], b = H.at[k + 1], i = a, j = b - 1; i < b; j = i++) {
      const ax = P[2 * j], az = P[2 * j + 1], bx = P[2 * i], bz = P[2 * i + 1], dx = bx - ax, dz = bz - az;
      if ((az > z) !== (bz > z) && x < dx * (z - az) / dz + ax) { if (k === r0) c = !c; else o = !o; }
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ex = x - ax - t * dx, ez = z - az - t * dz;
      if (ex * ex + ez * ez < r * r) return true;
    }
    return c && !o;
  }
}

/* A wall from (ax, az) to (bx, bz), t over the eye (all from the eye), raises the horizon in the bins it fills. */
function wall(hz, ax, az, bx, bz, t) {
  for (let f = 0; f < 4; f++) {
    // w along the axis of the side, v across it; the piece of the wall in the quarter |v| ≤ w
    const wa = f === 0 ? ax : f === 1 ? az : f === 2 ? -ax : -az, va = f === 0 ? az : f === 1 ? -ax : f === 2 ? -az : ax;
    const wb = f === 0 ? bx : f === 1 ? bz : f === 2 ? -bx : -bz, vb = f === 0 ? bz : f === 1 ? -bx : f === 2 ? -bz : bx;
    let s0 = 0, s1 = 1; const p0 = wa - va, p1 = wb - vb, q0 = wa + va, q1 = wb + vb;
    if (p0 < 0 && p1 < 0 || q0 < 0 && q1 < 0) continue;
    if (p0 < 0) s0 = Math.max(s0, p0 / (p0 - p1)); else if (p1 < 0) s1 = Math.min(s1, p0 / (p0 - p1));
    if (q0 < 0) s0 = Math.max(s0, q0 / (q0 - q1)); else if (q1 < 0) s1 = Math.min(s1, q0 / (q0 - q1));
    if (s1 <= s0) continue;
    const w0 = wa + (wb - wa) * s0, w1 = wa + (wb - wa) * s1; if (w0 < 1e-3 || w1 < 1e-3) continue;
    let u0 = (va + (vb - va) * s0) / w0, u1 = (va + (vb - va) * s1) / w1, i0 = t / w0, i1 = t / w1;
    if (u0 > u1) { let k = u0; u0 = u1; u1 = k; k = i0; i0 = i1; i1 = k; }
    const k0 = Math.max(0, Math.ceil((u0 + 1) * HALF - 1e-7)), k1 = Math.min(FACE, Math.floor((u1 + 1) * HALF + 1e-7)); if (k1 <= k0) continue;
    // the slope at the edge of bin k0, and its step a bin
    const g = (i1 - i0) / ((u1 - u0) * HALF), o = f * FACE; let a = i0 + (k0 - (u0 + 1) * HALF) * g;
    for (let k = k0; k < k1; k++) { const e = i0 + (k + 1 - (u0 + 1) * HALF) * g, l = a < e ? a : e; if (l > hz[o + k]) hz[o + k] = l; a = e; }
  }
}
/* Whether the box x0 … x1, z0 … z1 with its top t over the eye (all from the eye) lies under the horizon hz (from the
   place at). The slope of its top is greatest at its near side when it reaches over the eye, at its far side below. */
function under(hz, at, x0, z0, x1, z1, t) {
  for (let f = 0; f < 4; f++) {
    const w0 = f === 0 ? x0 : f === 1 ? z0 : f === 2 ? -x1 : -z1, w1 = f === 0 ? x1 : f === 1 ? z1 : f === 2 ? -x0 : -z0;
    const v0 = f === 0 ? z0 : f === 1 ? -x1 : f === 2 ? -z1 : x0, v1 = f === 0 ? z1 : f === 1 ? -x0 : f === 2 ? -z0 : x1;
    const m = v0 > 0 ? v0 : v1 < 0 ? -v1 : 0; if (w1 <= 0 || w1 < m) continue;   // none of it on this side
    const lo = Math.max(w0, m); if (lo <= 0) return false;   // round the eye
    const w = Math.max(w0, 1e-6), u0 = Math.max(-1, v0 >= 0 ? v0 / w1 : v0 / w), u1 = Math.min(1, v1 >= 0 ? v1 / w : v1 / w1), e = t > 0 ? t / lo : t / w1;
    const k0 = Math.max(0, Math.floor((u0 + 1) * HALF - 1e-7)), k1 = Math.min(FACE - 1, Math.floor((u1 + 1) * HALF + 1e-7)), o = at + f * FACE;
    for (let k = k0; k <= k1; k++) if (!(hz[o + k] > e)) return false;
  }
  return true;
}
// whether an eye at (x, y, z) or anywhere within the margins the slices were made for may see the box (absolute)
function seenBox(slices, x, y, z, x0, z0, x1, z1, y1) {
  const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1), d2 = dx * dx + dz * dz; if (d2 < SLICES[0] * SLICES[0]) return true;
  let c = 1; while (c < SLICES.length && SLICES[c] * SLICES[c] <= d2) c++;
  return !under(slices, (c - 1) * BINS, x0 - x, z0 - z, x1 - x, z1 - z, y1 - y);
}

export { BINS, Horizon, NEAR_EYE, SLICES, seenBox, shrink };
