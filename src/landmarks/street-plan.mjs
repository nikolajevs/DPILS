/* ---- the plan of a street ----
   What the plans of streets are written with (src/landmarks/kandavas-street.mjs, src/landmarks/cietoksna-street.mjs). A place on a
   street is (s, d): s metres along its axis, d metres off it, + to the right of the way it runs. Numbers only: no drawing and no
   imports, so that the streets (src/world/streets.js), the trees, the server and the tests read the same. */
function axis(P) {
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const mid = s => { let k = 0; while (k < P.length - 2 && s > S[k + 1]) k++; const a = P[k], b = P[k + 1], L = S[k + 1] - S[k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = s - S[k]; return [a[0] + ux * t, a[1] + uz * t, ux, uz]; };
  const at = (s, d) => { const m = mid(s); return [m[0] - m[3] * d, m[1] + m[2] * d]; };
  const along = (x, z) => {   // (x, z) → [s, d]
    let best = null;
    for (let k = 0; k + 1 < P.length; k++) {
      const a = P[k], b = P[k + 1], L = S[k + 1] - S[k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = (x - a[0]) * ux + (z - a[1]) * uz, d = (z - a[1]) * ux - (x - a[0]) * uz, e = Math.abs(d) + Math.max(0, k ? -t : 0, k + 2 < P.length ? t - L : 0);
      if (!best || e < best[0]) best = [e, S[k] + t, d];
    }
    return [best[1], best[2]];
  };
  /* a line given by places [s, d] with those of its own bends between them, so that it does not cut the corners of the street */
  const way = pts => pts.flatMap(([s, d], i) => {
    if (!i) return [[s, d]]; const [s0, d0] = pts[i - 1], K = S.filter(k => (k - s0) * (k - s) < 0 && Math.abs(k - s0) > 0.3 && Math.abs(k - s) > 0.3); if (s < s0) K.reverse();
    return [...K.map(k => [k, d0 + (d - d0) * (k - s0) / (s - s0)]), [s, d]];
  });
  return { mid, at, along, way, length: S[S.length - 1] };
}
// the points of a line p (flat x, z pairs) with their place on the axis: [x, z, s, d]
const pieces = (p, along) => { const Q = []; for (let i = 0; i < p.length; i += 2) Q.push([p[i], p[i + 1], ...along(p[i], p[i + 1])]); return Q; };
// the points of a line p with more of them at the places s of want, none nearer than gap to one that is there: a piece of a few millimetres has no direction
function cutAt(p, along, want, gap) {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const a = along(p[i - 2], p[i - 1])[0], b = along(p[i], p[i + 1])[0], g = gap / (Math.abs(b - a) || 1), T = want.map(s => (s - a) / (b - a)).filter(t => t > g && t < 1 - g).sort((u, v) => u - v).filter((t, k, all) => !k || t - all[k - 1] > g);
    for (const t of T) out.push(p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t);
    out.push(p[i], p[i + 1]);
  }
  return out;
}
// the value of a table of rows [s, v, …] at s, straight between them; i: which value of a row
function table(T, s, i = 1) { let k = 0; while (k < T.length - 2 && s > T[k + 1][0]) k++; const a = T[k], b = T[k + 1] || a, t = b[0] === a[0] ? 0 : Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))); return a[i] + (b[i] - a[i]) * t; }

/* A single carriageway between kerbs that come and go (the tag road of src/world/street-tags.js).
   edges: rows [s, the d of the left kerb, of the right one];
   strips: [side, from s, to s, how wide]: paving inside the kerb where the asphalt stops short of it;
   walks: { side, look, from, to, edge: rows [s, how far off the axis the walk ends], grass: [from s, to s, how wide] behind the kerb,
     begin: rows [s, how far off the axis it begins], where it does not begin at the kerb };
   cross: [s, how far from there, side (none: both)]: at the streets that cross it the walk is no wider than NARROW, so that theirs goes on;
   lamps: [s, d, which way its arm reaches: 1 to +d, −1 to −d] */
const NARROW = 2.7, SLANT = 0.5;
function street(X, { edges, walks = [], strips = [], cross = [], lamps = [] }) {
  const kerbAt = (side, s) => table(edges, s, side < 0 ? 1 : 2), outer = (side, s, d) => side * (kerbAt(side, s) - d);
  const strip = (side, s) => strips.reduce((w, [g, a, b, v]) => g === side && s > a - 0.01 && s < b + 0.01 ? v : w, 0);
  const steps = (a, b) => [a - SLANT, a, b, b + SLANT];
  const want = [...edges.map(e => e[0]), ...strips.flatMap(([, a, b]) => [a - 0.4, a, b, b + 0.4]), ...cross.flatMap(([c, r]) => steps(c - r, c + r)), ...walks.flatMap(w => [w.from, w.to, ...w.edge.map(e => e[0]), ...(w.begin || []).map(e => e[0]), ...(w.grass || []).flatMap(([a, b]) => steps(a, b))])];
  // how far off the axis the walk w begins and ends at s
  const reach = (w, s) => {
    const k = w.side * kerbAt(w.side, s), g = (w.grass || []).reduce((m, [a, b, v]) => Math.max(m, s >= a - 1e-6 && s <= b + 1e-6 ? v : 0), 0.1), a = w.begin ? table(w.begin, s) : k + g;
    const near = cross.some(([c, r, side]) => (!side || side === w.side) && Math.abs(s - c) <= r + 1e-6), b = near ? Math.min(table(w.edge, s), k + NARROW) : table(w.edge, s);
    return [a, Math.max(a + 0.02, b)];
  };
  // the slabs of the walks beside a line p of the street: a piece of the line and how far off it, to its own right, the slab begins and ends
  function slabs(p) {
    const Q = pieces(p, X.along), g = Q[Q.length - 1][2] > Q[0][2] ? 1 : -1, out = []; if (g < 0) Q.reverse();
    for (const w of walks) {
      const lo = Math.max(w.from, Q[0][2]), hi = Math.min(w.to, Q[Q.length - 1][2]); if (hi - lo < 0.5) continue;
      const pick = s => { let k = 0; while (k < Q.length - 2 && Q[k + 1][2] < s) k++; const a = Q[k], b = Q[k + 1], t = (s - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, s, a[3] + (b[3] - a[3]) * t]; };
      const P = [pick(lo), ...Q.filter(q => q[2] > lo + 0.05 && q[2] < hi - 0.05), pick(hi)]; if (g < 0) P.reverse();   // the way the line itself runs
      const A = [], B = [];
      for (const [, , s, d] of P) { const [a, b] = reach(w, s), u = g * (w.side * a - d), v = g * (w.side * b - d); A.push(Math.min(u, v)); B.push(Math.max(u, v)); }
      out.push({ p: P.flatMap(q => [q[0], q[1]]), A, B, look: w.look });
    }
    return out;
  }
  /* what the streets that cross it stop at: along a line dp of it the middle of its carriageway and half its width, piece by piece */
  const zones = dp => { const Q = pieces(dp, X.along), out = []; for (let i = 0; i + 1 < Q.length; i++) { const E = [Q[i], Q[i + 1]].map(q => { const l = kerbAt(-1, q[2]), r = kerbAt(1, q[2]); return [...X.at(q[2], (l + r) / 2), (r - l) / 2]; }); out.push([E[0][0], E[0][1], E[1][0], E[1][1], (E[0][2] + E[1][2]) / 2]); } return out; };
  return { along: X.along, cut: p => cutAt(p, X.along, want, 0.3), kerbAt, outer, strip, slabs, zones, reach, lamps: () => lamps.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; }) };
}

export { NARROW, axis, cutAt, pieces, street, table };
