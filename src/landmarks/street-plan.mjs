/* ---- A street with a plan of its own ----
   What the plans of the streets are put together from (src/landmarks/kandavas-street.mjs, src/landmarks/viestura-street.mjs, src/landmarks/cietoksna-street.mjs): the axis,
   along which a place is (s, d), the pair of carriageways with grass between, the single carriageway between two kerbs, the
   slabs of the walks. Numbers only: no drawing and no imports from the city. */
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

/* What a street with a plan asks for (src/world/streets.js, src/world/street-tags.js: plan for a carriageway of a pair, road for a
   single one). walks: [side, from s, to s, where it begins off the axis (0: at the kerb), where it ends, the look, the same two at its
   other end]; the look: ASPH asphalt, else the pattern of its pavers (LAY of src/core/paving.js) */
const ASPH = -1, BRICK = 1, SLAB = 3, SETT = 6, FLAT = 8, FIELD = 9;
const LAP = 0.12, HALF = 3.6, CORNER = 1.2;   // half a carriageway of the boulevard; the grass between has square ends, their corners rounded
const pieces = (p, along) => { const Q = []; for (let i = 0; i < p.length; i += 2) Q.push([p[i], p[i + 1], ...along(p[i], p[i + 1])]); return Q; };
// the points of a line p (flat x, z pairs) with more of them at the places s of want, none nearer than gap to one that is there: a piece of a few millimetres has no direction
function cutAt(p, along, want, gap) {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const a = along(p[i - 2], p[i - 1])[0], b = along(p[i], p[i + 1])[0], g = gap / (Math.abs(b - a) || 1), T = want.map(s => (s - a) / (b - a)).filter(t => t > g && t < 1 - g).sort((u, v) => u - v).filter((t, k, all) => !k || t - all[k - 1] > g);
    for (const t of T) out.push(p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t);
    out.push(p[i], p[i + 1]);
  }
  return out;
}
/* the slabs of the walks on the sides given along a line p: [{ p, A, B, look }], a piece of the line and how far off it, to its own
   right, the slab begins and ends; kerb(side, s, d) how far the kerb is from the line, which lies d off the axis */
function slabsOf(X, walks, sides, p, kerb) {
  const Q = pieces(p, X.along), g = Q[Q.length - 1][2] > Q[0][2] ? 1 : -1, out = []; if (g < 0) Q.reverse();
  for (const [side, s0, s1, a0, b0, look, a1 = a0, b1 = b0] of walks) {
    if (!sides.includes(side)) continue; const lo = Math.max(s0, Q[0][2]), hi = Math.min(s1, Q[Q.length - 1][2]); if (hi - lo < 0.5) continue;
    const pick = s => { let k = 0; while (k < Q.length - 2 && Q[k + 1][2] < s) k++; const a = Q[k], b = Q[k + 1], t = (s - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, s, a[3] + (b[3] - a[3]) * t]; };
    const P = [pick(lo), ...Q.filter(q => q[2] > lo + 0.05 && q[2] < hi - 0.05), pick(hi)];
    const on = (i, k) => { const a = P[i], b = P[k], L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; P[i] = [a[0] + (a[0] - b[0]) / L * LAP, a[1] + (a[1] - b[1]) / L * LAP, a[2], a[3]]; };   // over the end of a slab that goes on along the next line
    if (s0 < lo - 0.5) on(0, 1); if (s1 > hi + 0.5) on(P.length - 1, P.length - 2);
    if (g < 0) P.reverse();   // the way the line itself runs
    const A = [], B = [];
    for (const [, , s, d] of P) { const t = (s - s0) / (s1 - s0), a = a0 + (a1 - a0) * t, b = b0 + (b1 - b0) * t, u = g * (a0 ? side * a - d : side * (kerb(side, s, d) + 0.1)), v = g * (side * b - d); A.push(Math.min(u, v)); B.push(Math.max(u, v)); }
    out.push({ p: P.flatMap(q => [q[0], q[1]]), A, B, look });
  }
  return out;
}
// a pair of carriageways. split: the d between them; islands: the grass or the paving between, from s to s; bays: [side, from s, to s at its full depth, how deep, over how many metres the kerb runs out to it]
function pair(X, { split, islands, bays = [], walks, lamps }) {
  const outer = (side, s) => HALF + bays.reduce((w, [g, a, b, deep, run]) => g === side ? Math.max(w, deep * Math.max(0, Math.min(1, (s - a) / run + 1, (b - s) / run + 1))) : w, 0);
  const inner = (s, gap) => {   // how far the inner kerb is off the middle of a carriageway, gap between the two middles: null where their asphalt meets
    const I = islands.find(([a, b]) => s >= a - 1e-6 && s <= b + 1e-6); if (!I) return null;
    const u = Math.min(s - I[0], I[1] - s), full = gap / 2 - 0.02; if (u < 0.03) return full; return u >= CORNER ? HALF : Math.min(full, HALF + CORNER - Math.sqrt(CORNER * CORNER - (CORNER - u) * (CORNER - u)));
  };
  const want = []; for (const [, a, b, , run] of bays) want.push(a - run, a, b, b + run);
  for (const I of islands) for (const [e, g] of [[I[0], 1], [I[1], -1]]) for (const u of [-0.02, 0, 0.05, 0.2, 0.5, 0.85, CORNER]) want.push(e + g * u);
  for (const [, a, b] of walks) want.push(a, b);
  const sideOf = d => d < split ? -1 : 1;
  return { half: HALF, along: X.along, cut: p => cutAt(p, X.along, want, 0.015), inner, outer, sideOf, slabs: (p, side) => slabsOf(X, walks, [side], p, outer),
    lamps: () => lamps.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; }) };
}
// a single carriageway between kerbs: edges [s, the d of the left kerb, of the right one]
function road(X, { edges, walks, lamps }) {
  const kerbAt = (side, s) => { let k = 0; while (k < edges.length - 2 && s > edges[k + 1][0]) k++; const a = edges[k], b = edges[k + 1], t = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))), i = side < 0 ? 1 : 2; return a[i] + (b[i] - a[i]) * t; };
  const outer = (side, s, d) => side * (kerbAt(side, s) - d), want = [...edges.map(e => e[0]), ...walks.flatMap(w => [w[1], w[2]])];
  return { along: X.along, cut: p => cutAt(p, X.along, want, 0.3), kerbAt, outer, slabs: p => slabsOf(X, walks, [-1, 1], p, outer), lamps: () => lamps.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; }) };
}

// the value of a table of rows [s, v, …] at s, straight between them; i: which value of a row
function table(T, s, i = 1) { let k = 0; while (k < T.length - 2 && s > T[k + 1][0]) k++; const a = T[k], b = T[k + 1] || a, t = b[0] === a[0] ? 0 : Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))); return a[i] + (b[i] - a[i]) * t; }

/* A single carriageway of a street of many looks (the tag road of src/world/street-tags.js): the kerbs come and go, the asphalt stops
   short of them at strips of paving, the grass, the walks and what they reach to change from house to house.
   edges: rows [s, the d of the left kerb, of the right one];
   strips: [side, from s, to s, how wide]: paving inside the kerb where the asphalt stops short of it;
   walks: { side, look, from, to, edge: rows [s, how far off the axis the walk ends], grass: [from s, to s, how wide] behind the kerb,
     begin: rows [s, how far off the axis it begins], where it does not begin at the kerb };
   bare: [side, from s, to s, how wide]: no kerb on that side but a shoulder of gravel beside the asphalt;
   cross: [s, how far from there, side (none: both)]: at the streets that cross it the walk is no wider than NARROW, so that theirs goes on;
   lamps: [s, d, which way its arm reaches: 1 to +d, −1 to −d];
   gap: how near to a point of the line one more may be set: at 0.3 an edge of the grass beside a place where the ground bends is lost,
     and the grass runs out in a wedge */
const NARROW = 2.7, SLANT = 0.5;
function street(X, { edges, walks = [], strips = [], bare = [], cross = [], lamps = [], gap = 0.3 }) {
  const kerbAt = (side, s) => table(edges, s, side < 0 ? 1 : 2), outer = (side, s, d) => side * (kerbAt(side, s) - d);
  const strip = (side, s) => strips.reduce((w, [g, a, b, v]) => g === side && s > a - 0.01 && s < b + 0.01 ? v : w, 0);
  const shoulder = (side, s) => bare.reduce((w, [g, a, b, v]) => g === side && s > a - 1e-3 && s < b + 1e-3 ? v : w, 0);
  const steps = (a, b) => [a - SLANT, a, b, b + SLANT];
  const want = [...edges.map(e => e[0]), ...[...strips, ...bare].flatMap(([, a, b]) => [a - 0.4, a, b, b + 0.4]), ...cross.flatMap(([c, r]) => steps(c - r, c + r)), ...walks.flatMap(w => [w.from, w.to, ...w.edge.map(e => e[0]), ...(w.begin || []).map(e => e[0]), ...(w.grass || []).flatMap(([a, b]) => steps(a, b))])];
  // how far off the axis the walk w begins and ends at s; the millimetre: the points of the lines are rounded to 32 bits
  const reach = (w, s) => {
    const k = w.side * kerbAt(w.side, s), g = (w.grass || []).reduce((m, [a, b, v]) => Math.max(m, s >= a - 1e-3 && s <= b + 1e-3 ? v : 0), 0.1), a = w.begin ? table(w.begin, s) : k + g;
    const near = cross.some(([c, r, side]) => (!side || side === w.side) && Math.abs(s - c) <= r + 1e-3), b = near ? Math.min(table(w.edge, s), k + NARROW) : table(w.edge, s);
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
  return { along: X.along, cut: p => cutAt(p, X.along, want, gap), kerbAt, outer, strip, shoulder: bare.length ? shoulder : null, slabs, zones, reach, lamps: () => lamps.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; }) };
}

export { ASPH, BRICK, FIELD, FLAT, HALF, NARROW, SETT, SLAB, axis, pair, road, street, table };
