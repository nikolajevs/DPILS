/* The retaining walls of the fortress, moved onto the step the lidar shows.

   OpenStreetMap has them as lines drawn from the orthophotos: right to a metre or two. Each straight side is looked at
   every STEP metres: across it the ground runs up to the wall from below and on from its top, and a line laid over the
   points of either side meets the wall at the two heights (stepAt) — so a steep slope, whose two lines meet, is not taken
   for a wall. A line through the places of a side (robust: a bush or a breach pulls none of it) takes the place of the
   drawn one and neighbours meet again at their corners. The stretches where the step is there are the walls. */
const STEP = 1, MIN = 0.7, REACH = 3.6;

const med = a => { if (!a.length) return NaN; const b = a.slice().sort((p, q) => p - q), n = b.length; return n & 1 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2; };
// the ground and the masonry: the lidar has the tops of the walls and the slopes over them as class 6 or 11 in places
const solid = c => c === 2 || c === 6 || c === 11;

// height at v = 0 of the line over the points (v, h) lo … hi of the sorted list, the far ones and the stray ones counted less; [height, spread] or null
function lineAt(V, H, i0, i1, o) {
  const n = i1 - i0; if (n < 4) return null;
  let a = 0, b = 0, sg = 1e9;
  for (let it = 0; it < 4; it++) {
    let w = 0, x = 0, y = 0, xx = 0, xy = 0;
    for (let i = i0; i < i1; i++) { const v = V[i] - o, r = (H[i] - a - b * v) / sg, q = (it ? 1 / (1 + r * r * r * r) : 1) / (0.6 + Math.abs(v)); w += q; x += q * v; y += q * H[i]; xx += q * v * v; xy += q * v * H[i]; }
    const D = w * xx - x * x; if (D > 0.02 * w * w) { b = Math.max(-1.3, Math.min(1.3, (w * xy - x * y) / D)); } else b = 0; a = (y - b * x) / w;
    let s = 0, q = 0; for (let i = i0; i < i1; i++) { const v = V[i] - o, k = 1 / (0.6 + Math.abs(v)); s += k * Math.min(0.6, Math.abs(H[i] - a - b * v)); q += k; } sg = Math.max(0.06, 1.5 * s / q);
  }
  return [a, sg / 1.5];
}

/* the step across a line at (x, z): n the unit normal, t along it. [offset of the wall along n, drop (the side n points
   to is the higher one where it is over 0), height on the side of n, height on the other, score], or null */
function stepAt(pts, x, z, nx, nz, half = 1.1, reach = REACH, win = 1.5) {
  const P = pts.P, L = [];
  pts.near(x, z, Math.hypot(reach + win, half), k => { if (!solid(P[k + 3])) return; const dx = P[k] - x, dz = P[k + 1] - z, a = dx * nz - dz * nx, v = dx * nx + dz * nz; if (Math.abs(a) <= half && Math.abs(v) <= reach + win) L.push([v, P[k + 2]]); });
  if (L.length < 12) return null;
  L.sort((a, b) => a[0] - b[0]);
  const V = L.map(p => p[0]), H = L.map(p => p[1]), n = V.length; let best = null, a0 = 0, a1 = 0, b0 = 0, b1 = 0;
  for (let o = -reach; o <= reach + 1e-6; o += 0.1) {
    while (a0 < n && V[a0] < o - win) a0++; while (a1 < n && V[a1] < o - 0.06) a1++; while (b0 < n && V[b0] < o + 0.06) b0++; while (b1 < n && V[b1] < o + win) b1++;
    const lo = lineAt(V, H, a0, a1, o), hi = lineAt(V, H, b0, b1, o); if (!lo || !hi) continue;
    const drop = hi[0] - lo[0], score = Math.abs(drop) - 3 * (lo[1] + hi[1]) - 0.04 * Math.abs(o);
    if (!best || score > best[4]) best = [o, drop, hi[0], lo[0], score];
  }
  return best;
}

// a line o = a + b s through the points (s, o) that most of them follow
function fitLine(S, O) {
  const n = S.length; if (n < 3) return n ? [med(O), 0] : null;
  let best = null;
  for (let it = 0; it < 200; it++) {
    const i = (it * 7919) % n, j = (it * 104729 + 1 + (it >> 3)) % n; if (Math.abs(S[i] - S[j]) < 4) continue;
    const b = (O[j] - O[i]) / (S[j] - S[i]), a = O[i] - b * S[i]; if (Math.abs(b) > 0.08) continue;
    let q = 0; for (let k = 0; k < n; k++) q += Math.min(1, Math.abs(O[k] - a - b * S[k]) / 0.4); if (!best || q < best[2]) best = [a, b, q];
  }
  if (!best) return [med(O), 0];
  let [a, b] = best;
  for (let it = 0; it < 4; it++) { let w = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (let k = 0; k < n; k++) { const r = Math.abs(O[k] - a - b * S[k]); if (r > 0.5) continue; w++; sx += S[k]; sy += O[k]; xx += S[k] * S[k]; xy += S[k] * O[k]; }
    const D = w * xx - sx * sx; if (w < 3 || D < 1e-6) break; b = (w * xy - sx * sy) / D; a = (sy - b * sx) / w; }
  return [a, b];
}

// one line of points [x, z, …] (closed: its last point is its first) → the same line on the step
function snapLine(p, pts, closed) {
  const n = (p.length >> 1) - 1, sides = [];
  for (let i = 0; i < n; i++) {
    const x1 = p[2 * i], z1 = p[2 * i + 1], x2 = p[2 * i + 2], z2 = p[2 * i + 3], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.3) continue;
    const tx = (x2 - x1) / L, tz = (z2 - z1) / L, nx = tz, nz = -tx, S = [], O = [], m = Math.max(1, Math.round(L / STEP)); let up = 0;
    const all = []; for (let k = 0; k < m; k++) { const s = (k + 0.5) * L / m, r = stepAt(pts, x1 + tx * s, z1 + tz * s, nx, nz); if (r && r[4] >= MIN) { all.push([s, r]); up += Math.sign(r[1]) * Math.min(3, Math.abs(r[1])); } }
    for (const [s, r] of all) if (r[1] * up > 0) { S.push(s); O.push(r[0]); }
    const f = S.length >= Math.max(2, 0.2 * m) ? fitLine(S, O) : null; let on = 0; if (f) for (let k = 0; k < S.length; k++) if (Math.abs(O[k] - f[0] - f[1] * S[k]) < 0.5) on++;
    sides.push({ x1, z1, tx, tz, nx, nz, L, m, up: Math.sign(up), hits: S.length, on, fit: f && on >= 0.5 * S.length ? f : null });
  }
  // a side with no wall of its own to show stays where it was drawn
  const N = sides.length, off = (sd, s) => (sd.fit ? sd.fit[0] + sd.fit[1] * s : 0), at = (sd, s) => { const o = off(sd, s); return [sd.x1 + sd.tx * s + sd.nx * o, sd.z1 + sd.tz * s + sd.nz * o]; };
  const out = [], corner = (A, B) => {
    const a = at(A, A.L), b = at(B, 0), [px, pz] = at(A, 0), [qx, qz] = at(B, B.L), d1x = a[0] - px, d1z = a[1] - pz, d2x = qx - b[0], d2z = qz - b[1], den = d1x * d2z - d1z * d2x, mid = A.fit && !B.fit ? a : B.fit && !A.fit ? b : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (Math.abs(den) < 0.17 * Math.hypot(d1x, d1z) * Math.hypot(d2x, d2z)) return mid;   // nearly straight on
    const t = ((b[0] - px) * d2z - (b[1] - pz) * d2x) / den, x = px + d1x * t, z = pz + d1z * t; return Math.hypot(x - mid[0], z - mid[1]) < 5 ? [x, z] : mid;
  };
  if (!N) return null;
  out.push(closed ? corner(sides[N - 1], sides[0]) : at(sides[0], 0));
  for (let i = 1; i < N; i++) out.push(corner(sides[i - 1], sides[i]));
  out.push(closed ? out[0].slice() : at(sides[N - 1], sides[N - 1].L));
  // where along the moved line the step is there: [side, from, to, drop …]
  const runs = [];
  for (let i = 0; i < N; i++) {
    const [ax, az] = out[i], [bx, bz] = out[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.8) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L, m = Math.max(1, Math.round(L / STEP)), D = [];
    for (let k = 0; k < m; k++) { const s = (k + 0.5) * L / m, r = stepAt(pts, ax + tx * s, az + tz * s, tz, -tx, 1.1, 0.35); D.push(r && r[4] > 0.35 ? r[1] : 0); }
    runs.push({ side: i, L, D });
  }
  return { pts: out.map(q => q.map(v => Math.round(v * 100) / 100)), hits: sides.map(s => s.hits / s.m), offs: sides.map(s => (s.fit ? Math.round((s.fit[0] + s.fit[1] * s.L / 2) * 10) / 10 : null)), runs };
}

/* The stretches where a wall stands, over all the lines (the first line that has a stretch keeps it: main line, works,
   walls, casemates, banks), as segments [x1, z1, x2, z2]. Gaps of GAP metres are closed, a stretch under RUN metres that
   touches no other is left out; ends within a step of another wall are joined to it. */
const ON = 0.6, GAP = 4, RUN = 3;
function stretches(l) {
  const out = [];
  for (const { side, L, D } of l.runs) {
    const m = D.length, on = D.map(v => Math.abs(v) >= ON), [a, b] = [l.pts[side], l.pts[side + 1]], P = s => [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L];
    let i = 0; while (i < m) { if (!on[i]) { i++; continue; } let j = i, e = i; while (j < m && j - e <= GAP) { if (on[j]) e = j; j++; }
      let s0 = i * L / m, s1 = (e + 1) * L / m; if (s0 < 1.6) s0 = 0; if (s1 > L - 1.6) s1 = L; out.push({ P: P(s0), Q: P(s1), len: s1 - s0, c0: s0 === 0, c1: s1 === L, D: med(D.slice(i, e + 1).map(Math.abs)) }); i = e + 1; }
  }
  return out;
}
function wallSegments(lines, faces) {
  const S = faces.map(w => [[w[0], w[1]], [w[2], w[3]]]), fixed = S.length, d2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const cover = (x, z, tx, tz) => S.some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, t = ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L); if (t < -0.02 || t > 1.02 || Math.abs(dx * tx + dz * tz) < 0.85 * L) return false; return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < 1.1; });
  for (const l of lines) {
    const add = [], st = stretches(l);
    st.forEach((r, k) => {
      const joined = (r.c0 && st.some((q, i) => i !== k && q.c1 && d2(q.Q, r.P) < 0.01)) || (r.c1 && st.some((q, i) => i !== k && q.c0 && d2(q.P, r.Q) < 0.01));
      if (r.len < RUN && !joined) return;
      const n = Math.max(1, Math.ceil(r.len / 0.5)), tx = (r.Q[0] - r.P[0]) / r.len, tz = (r.Q[1] - r.P[1]) / r.len; let a = -1;
      for (let i = 0; i <= n; i++) { const s = (i + 0.5) * r.len / n, free = i < n && !cover(r.P[0] + tx * s, r.P[1] + tz * s, tx, tz); if (free && a < 0) a = i; if (!free && a >= 0) { const s0 = a * r.len / n, s1 = i * r.len / n; if (s1 - s0 >= Math.min(2, r.len)) add.push([[r.P[0] + tx * s0, r.P[1] + tz * s0], [r.P[0] + tx * s1, r.P[1] + tz * s1]]); a = -1; } }
    });
    S.push(...add);
  }
  // ends near another end or another wall are drawn onto it
  const ends = []; S.forEach((s, i) => ends.push([i, 0], [i, 1]));
  for (const [i, e] of ends) { if (i < fixed) continue; const p = S[i][e]; let best = 1.6, to = null; for (const [j, f] of ends) if (j !== i) { const d = d2(p, S[j][f]); if (d > 1e-6 && d < best) { best = d; to = S[j][f]; } }
    if (!to) S.forEach(([a, b], j) => { if (j === i) return; const dx = b[0] - a[0], dz = b[1] - a[1], t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1); if (t < 0 || t > 1) return; const q = [a[0] + dx * t, a[1] + dz * t], d = d2(p, q); if (d < best) { best = d; to = q; } });
    if (to) S[i][e] = to.slice(); }
  // the face of a gate and the wall that goes on from it: a gap of up to 4 m along the wall is closed
  const near = (p, q) => d2(p, q) < 0.02, n0 = S.length; for (let i = 0; i < fixed; i++) for (const e of [0, 1]) { const p = S[i][e], o = S[i][1 - e]; if (S.some((s, j) => j !== i && (near(s[0], p) || near(s[1], p)))) continue; const L = d2(p, o), tx = (p[0] - o[0]) / L, tz = (p[1] - o[1]) / L; let best = 4, to = null;
    for (let j = fixed; j < n0; j++) for (const q of S[j]) { const d = d2(p, q), t = (q[0] - p[0]) * tx + (q[1] - p[1]) * tz; if (d < best && t > 0.93 * d && S.every((s, k) => k === j || !(near(s[0], q) || near(s[1], q)))) { best = d; to = q; } }
    if (to) S.push([p.slice(), to.slice()]); }
  return S.filter(([a, b]) => d2(a, b) > 0.5).map(([a, b]) => [a[0], a[1], b[0], b[1]]);
}

/* FT: fortress.js; faces: walls whose place is known [x1, z1, x2, z2]; more: outlines of the casemates and the like
   [name, points], looked at after the walls of FT */
function snapWalls(FT, faces, more, pts, say) {
  const lines = [], add = (name, p, closed) => { let far = 0; for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] + 2790, p[i + 1] + 390) > 660) far++; if (far) return; const r = snapLine(p, pts, closed); if (r) lines.push({ name, closed, ...r }); };
  add('main', FT.main, false);
  FT.rings.forEach(([k, nm, p], i) => add(`ring ${i} ${nm || k}`, p, true));
  FT.walls.forEach((p, i) => add('wall ' + i, p, false));
  for (const [name, p] of more) add(name, p, true);
  FT.banks.forEach(([, p], i) => add('bank ' + i, p, false));
  const segs = wallSegments(lines, faces); say(`${lines.length} lines looked at, ${segs.length} walls, ${Math.round(segs.reduce((s, w) => s + Math.hypot(w[2] - w[0], w[3] - w[1]), 0))} m`);
  return { lines, segs };
}

export { lineAt, med, snapWalls, solid, stepAt };
