import { streetTags } from './street-tags.js';

/* ---------- roundabouts ----------
   OSM draws a roundabout as a closed way or as a chain of arcs split at every approach, with 20–30 nodes that wander a
   metre or two off the circle (the one at Cietokšņa and Vienības iela is an oval). The ring was laid like any street:
   a polygon of a road with a centre line and a sidewalk on both sides, so the island had a paved band round it, every
   arc of a chain had its own square ends, and the approaches met it in sharp corners with wedges of sidewalk slab left
   between them. Here every roundabout becomes one closed circle: the circle that fits its nodes best, a point every
   ~1.2 m running the way the traffic goes (anticlockwise seen from above), its first point inside the mouth of an
   approach so that the seam of the closed line lies where the sidewalk and the kerb are cut anyway. The streets that
   end on the ring are snapped onto the circle (their last point moved radially, any point that fell inside it dropped)
   and their ends are points of the circle. streets.js lays the ring (src/world/streets.js, ringArms): the carriageway,
   a kerbed island with a truck apron of setts, a kerb and sidewalk outside only, and between each approach and the ring
   a rounded corner (ringFillet) — entry and exit radii as in the design guides for urban roundabouts.

   A ring: a closed line of classes 0–3, or a chain of 2–8 of them end to end, of 12 points or more, its fitted radius
   8–40 m, no point more than 30 % of the radius off the circle, the points all round it (no gap over 75°) and turning
   one way. The members other than the first leave the list of lines; the first keeps its index and takes the circle. */
const jKey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
// the tags of a street matched by its ends (street-tags.js) as they were before an end was snapped onto a ring
const RTAGS = new WeakMap();
const tagsOf = p => RTAGS.has(p) ? RTAGS.get(p) : streetTags(p);
// the line p drawn as q (rounded, its ends perhaps moved with a node): the same street
const keepTags = (q, p) => { RTAGS.set(q, tagsOf(p)); };

// the circle through flat points (x, z) by least squares (Kåsa): [cx, cz, R]
function fitCircle(P) {
  const n = P.length >> 1; let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += P[2 * i]; mz += P[2 * i + 1]; } mx /= n; mz /= n;
  let suu = 0, suv = 0, svv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (let i = 0; i < n; i++) { const u = P[2 * i] - mx, v = P[2 * i + 1] - mz; suu += u * u; suv += u * v; svv += v * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u; }
  const a = (suuu + suvv) / 2, b = (svvv + svuu) / 2, det = suu * svv - suv * suv; if (Math.abs(det) < 1e-9) return null;
  const uc = (a * svv - b * suv) / det, vc = (b * suu - a * suv) / det;
  return [mx + uc, mz + vc, Math.sqrt(uc * uc + vc * vc + (suu + svv) / n)];
}
// whether the loop P (flat, closed or not) is a roundabout: the fitted circle and how far its points stray, or null
function roundShape(P) {
  const n = P.length >> 1; if (n < 12) return null;
  const f = fitCircle(P); if (!f) return null; const [cx, cz, R] = f; if (R < 8 || R > 40) return null;
  let dev = 0; for (let i = 0; i < n; i++) dev = Math.max(dev, Math.abs(Math.hypot(P[2 * i] - cx, P[2 * i + 1] - cz) - R) / R);
  if (dev > 0.3) return null;
  // all round the centre, turning one way: the angle of each point from the centre advances by under 75° and never back
  let sgn = 0, sum = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = Math.atan2(P[2 * i + 1] - cz, P[2 * i] - cx); let d = Math.atan2(P[2 * j + 1] - cz, P[2 * j] - cx) - a;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (Math.abs(d) < 1e-6) continue; if (Math.abs(d) > 75 * Math.PI / 180) return null;
    if (!sgn) sgn = Math.sign(d); else if (Math.sign(d) !== sgn && Math.abs(d) > 0.05) return null; sum += d; }
  if (Math.abs(Math.abs(sum) - 2 * Math.PI) > 0.3) return null;
  return { cx, cz, R, dev };
}
// the half width of a ring's carriageway: a lane and its margins on a small one, a single wide lane, two lanes from R 21 m
const ringHW = R => R < 12 ? 3.25 : R < 21 ? 3.75 : 4.75;

function findRings(sorted) {
  const found = [], used = new Set();
  // closed ways
  sorted.forEach((l, li) => { if (l.cls > 3) return; const p = l.pts, n = p.length >> 1;
    if (n < 13 || Math.hypot(p[0] - p[2 * n - 2], p[1] - p[2 * n - 1]) > 0.05) return;
    const s = roundShape(p.subarray ? p.subarray(0, 2 * n - 2) : p.slice(0, 2 * n - 2)); if (!s) return;
    found.push({ ...s, members: [li] }); used.add(li); });
  // chains of arcs: from each line, every way on through its end nodes that turns by under 70° (the ring runs on along
  // its tangent, an approach leaves it at a sharp angle), depth first, the roundest loop back to the start
  const ends = new Map(), LEN = sorted.map(l => { const p = l.pts; let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; });
  const closed = p => Math.hypot(p[0] - p[p.length - 2], p[1] - p[p.length - 1]) < 0.05;
  sorted.forEach((l, li) => { if (l.cls > 3 || used.has(li) || closed(l.pts) || LEN[li] > 260) return; const p = l.pts, n = p.length;
    for (const e of [0, 1]) { const k = jKey(e ? p[n - 2] : p[0], e ? p[n - 1] : p[1]); let a = ends.get(k); if (!a) ends.set(k, a = []); a.push([li, e]); } });
  sorted.forEach((l, li) => {
    if (used.has(li) || l.cls > 3 || closed(l.pts) || LEN[li] > 260) return; const p0 = l.pts, n0 = p0.length;
    const sx = p0[0], sz = p0[1], startK = jKey(sx, sz), chain = [[li, 0]]; let best = null;
    // the chain ends at (ex, ez), arriving along (ix, iz), len metres long; never longer than the largest ring, never wider
    const go = (ex, ez, ix, iz, len, depth) => {
      if (jKey(ex, ez) === startK) {
        if (chain.length < 2) return; const pts = Array.from(p0);
        for (let c = 1; c < chain.length; c++) { const [lj, ej] = chain[c], q = sorted[lj].pts, nq = q.length; if (ej === 0) for (let i = 2; i < nq; i += 2) pts.push(q[i], q[i + 1]); else for (let i = nq - 4; i >= 0; i -= 2) pts.push(q[i], q[i + 1]); }
        const s = roundShape(pts.slice(0, pts.length - 2)); if (s && (!best || s.dev < best.dev)) best = { ...s, members: chain.map(c => c[0]) }; return; }
      if (depth >= 8) return;
      const il = Math.hypot(ix, iz) || 1;
      for (const [lj, ej] of ends.get(jKey(ex, ez)) || []) {
        if (used.has(lj) || chain.some(c => c[0] === lj) || len + LEN[lj] > 260) continue; const q = sorted[lj].pts, nq = q.length;
        const ux = (ej ? q[nq - 4] : q[2]) - (ej ? q[nq - 2] : q[0]), uz = (ej ? q[nq - 3] : q[3]) - (ej ? q[nq - 1] : q[1]), d = (ix * ux + iz * uz) / (il * (Math.hypot(ux, uz) || 1));
        if (d < 0.34) continue;
        const fx = ej ? q[0] : q[nq - 2], fz = ej ? q[1] : q[nq - 1]; if (Math.hypot(fx - sx, fz - sz) > 85) continue;
        chain.push([lj, ej]); go(fx, fz, ej ? q[0] - q[2] : q[nq - 2] - q[nq - 4], ej ? q[1] - q[3] : q[nq - 1] - q[nq - 3], len + LEN[lj], depth + 1); chain.pop(); } };
    go(p0[n0 - 2], p0[n0 - 1], p0[n0 - 2] - p0[n0 - 4], p0[n0 - 1] - p0[n0 - 3], LEN[li], 1);
    if (best) { found.push(best); best.members.forEach(m => used.add(m)); }
  });
  // the rings: circle, approaches, the lines snapped
  const rings = [];
  for (const g of found) {
    const lead = sorted[g.members[0]], mem = g.members.map(m => sorted[m]), memSet = new Set(mem);
    const { cx, cz, R } = g, hw = ringHW(R), cls = Math.min(...mem.map(m => m.cls));
    const keys = new Set(); for (const m of mem) for (let i = 0; i < m.pts.length; i += 2) keys.add(jKey(m.pts[i], m.pts[i + 1]));
    const ring = { cx, cz, R, hw, cls, lanes: R >= 21 ? 2 : 1, inner: 0, lead, members: mem, approaches: [] };
    // the lines ending on it (on one of its nodes, or within 0.6 m of it where the data lost the node): snapped radially
    sorted.forEach(l => {
      if (memSet.has(l) || l.cls === 8 || l.cls === 9 || l.cls >= 10) return; let p = l.pts, n = p.length >> 1; if (n < 2) return;
      for (const e of [0, 1]) {
        const i0 = e ? n - 1 : 0, x = p[2 * i0], z = p[2 * i0 + 1], d = Math.hypot(x - cx, z - cz); if (Math.abs(d - R) > Math.max(4, 0.32 * R)) continue;
        let on = keys.has(jKey(x, z));
        if (!on) for (const m of mem) { const q = m.pts; for (let i = 0; i + 3 < q.length && !on; i += 2) { const ax = q[i], az = q[i + 1], dx = q[i + 2] - ax, dz = q[i + 3] - az, l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
          if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.6) on = true; } }
        if (!on) continue;
        if (!RTAGS.has(p)) RTAGS.set(p, streetTags(p));
        // drop the points next to the end that lie inside the circle (or within half a metre outside it): the line comes in from outside
        let k = 1; while (k < n - 1) { const j = e ? n - 1 - k : k; if (Math.hypot(p[2 * j] - cx, p[2 * j + 1] - cz) > R + 0.5) break; k++; }
        if (k > 1) { const tg = RTAGS.get(p), q = []; for (let i = 0; i < n; i++) { const f = e ? n - 1 - i : i; if (f >= 1 && f < k) continue; q.push(p[2 * i], p[2 * i + 1]); }
          p = Float32Array.from(q); RTAGS.set(p, tg); l.pts = p; n = p.length >> 1; }
        const j = e ? n - 1 : 0, ux = p[2 * j] - cx, uz = p[2 * j + 1] - cz, ul = Math.hypot(ux, uz) || 1;
        p[2 * j] = cx + ux / ul * R; p[2 * j + 1] = cz + uz / ul * R;
        ring.approaches.push({ l, e, a: Math.atan2(uz, ux) });
      }
    });
    // the circle, anticlockwise seen from above (x east, z south: the angle falls), every ~1.2 m and through the ends of the approaches;
    // it starts a metre on from the end of the first approach, inside that approach's mouth
    const N = Math.max(48, Math.round(2 * Math.PI * R / 1.2)), step = 2 * Math.PI / N, a0 = (ring.approaches.length ? ring.approaches[0].a : 0) - 1 / R;
    const wrap = u => { u %= 2 * Math.PI; return u < 0 ? u + 2 * Math.PI : u; };
    const U = ring.approaches.map(A => wrap(a0 - A.a)), all = U.slice();
    for (let k = 0; k < N; k++) { const u = k * step; if (k === 0 || !U.some(v => Math.min(Math.abs(v - u), 2 * Math.PI - Math.abs(v - u)) < 0.35 * step)) all.push(u); }
    all.sort((a, b) => a - b); const C = [];
    for (let k = 0; k < all.length; k++) { if (k && all[k] - all[k - 1] < 1e-4) continue; const a = a0 - all[k]; C.push(cx + Math.cos(a) * R, cz + Math.sin(a) * R); }
    C.push(C[0], C[1]);
    lead.pts = Float32Array.from(C); lead.cls = cls; lead.ring = ring;
    // which side of the line the island lies: the frame normal of streets.js (−tz, tx) is the right of the way it runs
    const tx = C[2] - C[0], tz = C[3] - C[1]; ring.inner = Math.sign(-tz * (cx - C[0]) + tx * (cz - C[1])) || 1;
    rings.push(ring); RING_AREAS.push([cx, cz, R + ring.hw + 25]);
  }
  // the other members leave the list: the first one draws the whole ring
  const drop = new Set(); for (const r of rings) for (const m of r.members) if (m !== r.lead) drop.add(m);
  for (let i = sorted.length - 1; i >= 0; i--) if (drop.has(sorted[i])) sorted.splice(i, 1);
  return rings;
}

/* the places of the rings drawn ([x, z, radius]: the ring with its mouths), for the depth grid of the ground
   (src/world/ground.js groundDepth: the circle runs where the ground was not laid out for a street) */
const RING_AREAS = [];

/* The rounded corner between a kerb running into a roundabout and the ring's outer kerb: an arc of radius r tangent to
   the kerb line and to the circle (O, Rk) from outside, on the side s of the kerb line (the sidewalk, or an island).
   A: the end of the kerb run, d: the unit direction it runs out of that end (towards the ring), s: the unit side of the
   solid ground. Returns the centre F, the tangent points T1 on the kerb line (cut = how far back from A) and T2 on the
   circle, and the corner C where the kerb line meets the circle; null where there is no such arc (the kerb line passes
   the circle, or the arc would start ahead of A). */
function ringFillet(ox, oz, Rk, ax, az, dx, dz, sx, sz, r) {
  const gx = ax + sx * r - ox, gz = az + sz * r - oz, gd = gx * dx + gz * dz, disc = gd * gd - (gx * gx + gz * gz) + (Rk + r) * (Rk + r);
  if (disc < 0) return null;
  const t = gd + Math.sqrt(disc); if (t < -0.3) return null;
  const fx = ax + sx * r - dx * t, fz = az + sz * r - dz * t, fl = Math.hypot(fx - ox, fz - oz);
  const hx = ax - ox, hz = az - oz, hd = hx * dx + hz * dz, dc = hd * hd - (hx * hx + hz * hz) + Rk * Rk; if (dc < 0) return null;
  const u = -hd - Math.sqrt(dc);   // the first meeting of the kerb line with the circle, ahead of A (u > 0) or behind it
  return { fx, fz, r, cut: t, t1x: ax - dx * t, t1z: az - dz * t, t2x: ox + (fx - ox) * Rk / fl, t2z: oz + (fz - oz) * Rk / fl, cx: ax + dx * u, cz: az + dz * u };
}

export { RING_AREAS, findRings, keepTags, ringFillet, ringHW, tagsOf };
