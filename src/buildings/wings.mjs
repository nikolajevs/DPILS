/* ---------- the wings of a block of Ķīmija: shared by the page (series.js draws them) and the plans (houses.mjs) ---------- */
/* An outline of right angles (an L, a U, a T, sections set off one from the next) cut into its wings: the outline in
   the frame of its bounding box snapped to its two axes, the grid of its corners' coordinates, then the largest
   rectangles of that grid 10.3–18.5 m deep taken one by one (the wings); what is left over is a piece where the wings
   meet (drawn as a plain block) or a strip under 2.6 m (a bay or a porch, left out). Each wing: its rectangle o, the
   ends that lie against another piece (join), and filler for the pieces. Null if a corner is not square or more than
   12 % of the outline would be left out. */
function serWings(outer, o) {
  const n = outer.length >> 1, { cx, cz, ux, uz } = o;
  let pts = []; for (let i = 0; i < n; i++) { const x = outer[2 * i] - cx, z = outer[2 * i + 1] - cz; pts.push([x * ux + z * uz, -x * uz + z * ux]); }
  pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.6; });
  const m = pts.length; if (m < 4) return null;
  const along = []; for (let i = 0; i < m; i++) { const p = pts[i], q = pts[(i + 1) % m], du = Math.abs(q[0] - p[0]), dv = Math.abs(q[1] - p[1]); if (Math.min(du, dv) > 0.2 * Math.max(du, dv)) return null; along.push(du > dv ? 'u' : 'v'); }
  // snap: an edge along u fixes v of its two ends, an edge along v fixes u
  const sn = pts.map(p => p.slice());
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (along[i] === 'u') { const v = (pts[i][1] + pts[j][1]) / 2; sn[i][1] = v; sn[j][1] = v; } else { const u = (pts[i][0] + pts[j][0]) / 2; sn[i][0] = u; sn[j][0] = u; } }
  const uniq = arr => { arr.sort((p, q) => p - q); const out = []; for (const x of arr) if (!out.length || x - out[out.length - 1] > 0.5) out.push(x); return out; };
  const Us = uniq(sn.map(p => p[0])), Vs = uniq(sn.map(p => p[1]));
  const inside = (u, v) => { let c = false; for (let i = 0, j = m - 1; i < m; j = i++) { const [ui, vi] = sn[i], [uj, vj] = sn[j]; if ((vi > v) !== (vj > v) && u < (uj - ui) * (v - vi) / (vj - vi) + ui) c = !c; } return c; };
  const NU = Us.length - 1, NV = Vs.length - 1; if (NU < 1 || NV < 1 || NU * NV > 100) return null;
  const cell = []; let total = 0;
  for (let i = 0; i < NU; i++) { cell.push([]); for (let j = 0; j < NV; j++) { const on = inside((Us[i] + Us[i + 1]) / 2, (Vs[j] + Vs[j + 1]) / 2); cell[i].push(on); if (on) total += (Us[i + 1] - Us[i]) * (Vs[j + 1] - Vs[j]); } }
  // the largest rectangle of free cells that ok(du, dv) accepts
  const take = ok => {
    let best = null;
    for (let i0 = 0; i0 < NU; i0++) for (let j0 = 0; j0 < NV; j0++) if (cell[i0][j0]) for (let i1 = i0; i1 < NU; i1++) { if (!cell[i1][j0]) break;
      for (let j1 = j0; j1 < NV; j1++) { let full = true; for (let i = i0; i <= i1 && full; i++) if (!cell[i][j1]) full = false; if (!full) break;
        const du = Us[i1 + 1] - Us[i0], dv = Vs[j1 + 1] - Vs[j0]; if (ok(du, dv) && (!best || du * dv > best.A)) best = { A: du * dv, i0, i1, j0, j1 }; } }
    if (!best) return null;
    for (let i = best.i0; i <= best.i1; i++) for (let j = best.j0; j <= best.j1; j++) cell[i][j] = false;
    return [Us[best.i0], Us[best.i1 + 1], Vs[best.j0], Vs[best.j1 + 1], best];
  };
  const wings = [], fills = []; let lost = 0;
  for (let r; (r = take((du, dv) => Math.min(du, dv) >= 10.3 && Math.min(du, dv) <= 18.5 && Math.max(du, dv) >= 8));) wings.push(r);
  for (let r; (r = take(() => true));) { const du = r[1] - r[0], dv = r[3] - r[2]; if (Math.min(du, dv) < 2.6) lost += du * dv; else fills.push(r); }
  if (!wings.length || lost > 0.12 * total) return null;
  const all = wings.concat(fills), toWorld = (u, v) => [cx + ux * u - uz * v, cz + uz * u + ux * v];
  const out = [];
  for (const [k, [u0, u1, v0, v1]] of all.entries()) {
    const du = u1 - u0, dv = v1 - v0, alongU = du >= dv, [wcx, wcz] = toWorld((u0 + u1) / 2, (v0 + v1) / 2);
    // an end (across the long axis) lies against another piece if they share more than 2 m of it
    const touch = at => all.some(([p0, p1, q0, q1], i) => i !== k && (alongU ? (Math.abs(p1 - at) < 0.01 || Math.abs(p0 - at) < 0.01) && Math.min(q1, v1) - Math.max(q0, v0) > 2 : (Math.abs(q1 - at) < 0.01 || Math.abs(q0 - at) < 0.01) && Math.min(p1, u1) - Math.max(p0, u0) > 2));
    const join = alongU ? { '-1': touch(u0), '1': touch(u1) } : { '-1': touch(v0), '1': touch(v1) };
    // the part of a joined end the other pieces cover, in the wing's own sv (−1…1): a section set off from the next
    // shares only a part of its end, and the rest of it is an outer wall (it was left open: the block looked hollow)
    const cover = at => { const out = [];
      for (const [i, [p0, p1, q0, q1]] of all.entries()) { if (i === k) continue;
        if (alongU && (Math.abs(p1 - at) < 0.01 || Math.abs(p0 - at) < 0.01)) { const a = Math.max(q0, v0), e = Math.min(q1, v1); if (e - a > 0.05) out.push([(a - (v0 + v1) / 2) / (dv / 2), (e - (v0 + v1) / 2) / (dv / 2)]); }
        if (!alongU && (Math.abs(q1 - at) < 0.01 || Math.abs(q0 - at) < 0.01)) { const a = Math.max(p0, u0), e = Math.min(p1, u1); if (e - a > 0.05) out.push([-(e - (u0 + u1) / 2) / (du / 2), -(a - (u0 + u1) / 2) / (du / 2)]); } }
      return out; };
    const cov = alongU ? { '-1': cover(u0), '1': cover(u1) } : { '-1': cover(v0), '1': cover(v1) };
    out.push({ o: alongU ? { cx: wcx, cz: wcz, ux, uz, a: du / 2, b: dv / 2 } : { cx: wcx, cz: wcz, ux: -uz, uz: ux, a: dv / 2, b: du / 2 }, join, cover: cov, filler: k >= wings.length });
  }
  out.ring = outline(all.map(r => r[4]), Us, Vs, NU, NV, toWorld); out.lost = lost;   // the outline of the pieces (world: null if not one ring), what is left out
  return out;
}

// the outline of the cells the pieces cover: their outer edges chained into one ring (null if they make more than one)
function outline(rs, Us, Vs, NU, NV, toWorld) {
  const on = Array.from({ length: NU }, () => new Array(NV).fill(false));
  for (const r of rs) for (let i = r.i0; i <= r.i1; i++) for (let j = r.j0; j <= r.j1; j++) on[i][j] = true;
  const at = (i, j) => i >= 0 && j >= 0 && i < NU && j < NV && on[i][j], next = new Map();
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) if (on[i][j]) {   // each cell counter-clockwise: the sides with no cell beyond
    if (!at(i, j - 1)) next.set(i + ',' + j, [i + 1, j]); if (!at(i + 1, j)) next.set((i + 1) + ',' + j, [i + 1, j + 1]);
    if (!at(i, j + 1)) next.set((i + 1) + ',' + (j + 1), [i, j + 1]); if (!at(i - 1, j)) next.set(i + ',' + (j + 1), [i, j]);
  }
  const k0 = next.keys().next().value; if (!k0) return null;
  const loop = []; let k = k0;
  do { const [i, j] = k.split(',').map(Number); loop.push([i, j]); const nx = next.get(k); if (!nx) return null; k = nx[0] + ',' + nx[1]; } while (k !== k0 && loop.length <= next.size);
  if (loop.length !== next.size) return null;
  const ring = [];   // the corners only (not the points along a straight side)
  for (let q = 0; q < loop.length; q++) { const p = loop[(q + loop.length - 1) % loop.length], c = loop[q], n = loop[(q + 1) % loop.length];
    if ((c[0] - p[0]) * (n[1] - c[1]) - (c[1] - p[1]) * (n[0] - c[0]) !== 0) ring.push(...toWorld(Us[c[0]], Vs[c[1]])); }
  return ring;
}
export { serWings };
