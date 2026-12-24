/* ---------- the bends of the tracks ----------
   OSM draws a track as straight pieces, 6–10 m long in the turns of the tram, and the rails showed every node as a corner.
   Here a point of a track is the mean of the old line over REACH metres to either side, as on the streets
   (src/world/road-curves.mjs): a row of short pieces becomes one even bend, a straight piece stays where it was, and no
   point leaves the old line by more than about half a metre. The nodes that lines share (the points, and where OSM splits a
   track) stay in place, the network of the trams and the trains hangs on them; there the lines meet along one common way.
   A bridge stays as it is. lines: [{ cls, pts (flat x, z), bridge }], changed in place. Pure: no page. */
const REACH = { 8: 12, 9: 6 }, JOIN = 6, FLAT = { 8: 0.025, 9: 0.012 };   // JOIN: how far from a shared node its line turns into the common way; FLAT: how far the pieces of a curve may cut it
const key = (x, z) => Math.round(x * 10) * 1048576 + Math.round(z * 10);

// the points of p without those that lie within flat of the line through the rest (Douglas–Peucker)
function thin(p, flat) {
  const n = p.length >> 1, keep = new Uint8Array(n), stack = [[0, n - 1]]; keep[0] = keep[n - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1], l = Math.hypot(dx, dz) || 1; let far = flat, at = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((p[2 * i] - p[2 * a]) * dz - (p[2 * i + 1] - p[2 * a + 1]) * dx) / l; if (d > far) { far = d; at = i; } }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(p[2 * i], p[2 * i + 1]); return out;
}
// one line: ends — the unit way of the line at its first and last point, or null to leave the end straight
function bend(p, reach, flat, ends) {
  const n = p.length >> 1, s = [0]; for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]));
  const L = s[n - 1]; if (L < 1) return p;
  // I: the integral of the line from its start, so that a mean takes two look-ups
  const I = [[0, 0]]; for (let i = 1; i < n; i++) { const d = s[i] - s[i - 1], q = I[i - 1]; I.push([q[0] + d * (p[2 * i] + p[2 * i - 2]) / 2, q[1] + d * (p[2 * i + 1] + p[2 * i - 1]) / 2]); }
  const seg = d => { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= d) a = m; else b = m; } return a; };
  const at = d => { const i = seg(d), t = (d - s[i]) / (s[i + 1] - s[i] || 1); return [p[2 * i] + (p[2 * i + 2] - p[2 * i]) * t, p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * t]; };
  const sum = d => { const i = seg(d), q = at(d), h = (d - s[i]) / 2; return [I[i][0] + h * (p[2 * i] + q[0]), I[i][1] + h * (p[2 * i + 1] + q[1])]; };
  const mean = d => { const a = Math.min(reach, d, L - d); if (a < 0.02) return at(d); const u = sum(d + a), v = sum(d - a); return [(u[0] - v[0]) / (2 * a), (u[1] - v[1]) / (2 * a)]; };
  const stops = new Set([0, L]), step = 0.8;
  for (let i = 1; i < n - 1; i++) for (let d = Math.max(0, s[i] - reach); d <= Math.min(L, s[i] + reach); d += step) stops.add(d);
  const J = Math.min(JOIN, L / 2); if (ends[0]) for (let d = 0; d <= J + 0.01; d += J / 6) stops.add(Math.min(L, d)); if (ends[1]) for (let d = 0; d <= J + 0.01; d += J / 6) stops.add(Math.max(0, L - d));
  const out = [];
  for (const d of [...stops].sort((a, b) => a - b)) {
    let q = mean(d);
    // near a shared node: off the line by a cubic that leaves the node along the common way and is back on the line, along it, at J
    [[ends[0], d, 1], [ends[1], L - d, -1]].forEach(([e, u, sg]) => { if (!e || u >= J) return; const o = sg > 0 ? 0 : 2 * n - 2, k = sg > 0 ? 2 : 2 * n - 4, l = Math.hypot(p[k] - p[o], p[k + 1] - p[o + 1]) || 1, f = u * (1 - u / J) ** 2; q = [q[0] + f * (sg * e[0] - (p[k] - p[o]) / l), q[1] + f * (sg * e[1] - (p[k + 1] - p[o + 1]) / l)]; });
    const m = out.length; if (!m || Math.hypot(q[0] - out[m - 2], q[1] - out[m - 1]) > 0.05) out.push(q[0], q[1]); else if (d === L) { out[m - 2] = q[0]; out[m - 1] = q[1]; }
  }
  return thin(out, flat);
}
function roundTracks(lines) {
  const T = lines.filter(l => (l.cls === 8 || l.cls === 9) && l.pts.length >= 4), at = new Map(), shared = new Set();
  for (const l of T) for (let i = 0; i < l.pts.length; i += 2) { const k = key(l.pts[i], l.pts[i + 1]); if (at.has(k)) at.get(k).push([l, i]); else at.set(k, [[l, i]]); }
  /* the common way at a shared node: that of the bridge there, or the mean of the two that turn into each other least. A
     line that branches off takes it too where it turns off by less than 25° */
  const ways = new Map();
  for (const [k, on] of at) {
    if (on.length < 2) continue; shared.add(k); const dirs = [];
    for (const [l, i] of on) for (const sg of [-2, 2]) { const j = i + sg; if (j < 0 || j >= l.pts.length) continue; const dx = l.pts[j] - l.pts[i], dz = l.pts[j + 1] - l.pts[i + 1], d = Math.hypot(dx, dz); if (d > 0.05) dirs.push([dx / d, dz / d, l.bridge]); }
    let best = null; for (let a = 0; a < dirs.length; a++) for (let b = a + 1; b < dirs.length; b++) { const c = dirs[a][0] * dirs[b][0] + dirs[a][1] * dirs[b][1]; if (c < -0.7 && (!best || c < best.c)) best = { c, a: dirs[a], b: dirs[b] }; }
    if (!best) continue; const fix = best.a[2] ? best.a : best.b[2] ? [-best.b[0], -best.b[1]] : [best.a[0] - best.b[0], best.a[1] - best.b[1]], m = Math.hypot(fix[0], fix[1]); ways.set(k, [fix[0] / m, fix[1] / m]);
  }
  const done = T.map(l => {
    if (l.bridge) return null; const p = l.pts, n = p.length, out = [p[0], p[1]]; let from = 0;
    // a line runs from one shared node to the next in a piece of its own
    for (let i = 2; i < n; i += 2) {
      if (i < n - 2 && !shared.has(key(p[i], p[i + 1]))) continue; const q = p.slice(from, i + 2);
      const end = (o, a, b) => { const w = ways.get(key(q[o], q[o + 1])); if (!w) return null; const dx = q[b] - q[a], dz = q[b + 1] - q[a + 1], c = (w[0] * dx + w[1] * dz) / (Math.hypot(dx, dz) || 1); return Math.abs(c) < 0.9 ? null : c < 0 ? [-w[0], -w[1]] : w; };
      const r = bend(q, REACH[l.cls], FLAT[l.cls], [end(0, 0, 2), end(q.length - 2, q.length - 4, q.length - 2)]); for (let j = 2; j < r.length; j++) out.push(r[j]); from = i;
    }
    return out;
  });
  T.forEach((l, i) => { if (done[i]) l.pts = done[i]; });
}

export { roundTracks };
