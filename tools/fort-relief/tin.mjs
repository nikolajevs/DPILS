/* A constrained Delaunay triangulation in whole numbers (the units of the file, 1/16 m) that can be refined: points are
   put in one by one where the surface is furthest from the lattice (Garland and Heckbert's greedy insertion). */
const NX = [1, 2, 0], PV = [2, 0, 1];

class Tin {
  constructor(x0, z0, x1, z1) {
    this.x = [x0, x1, x1, x0]; this.z = [z0, z0, z1, z1]; this.vt = [0, 0, 0, 1];
    this.tv = [0, 1, 2, 0, 2, 3]; this.tn = [-1, 1, -1, -1, -1, 0]; this.tc = [0, 0, 0, 0, 0, 0]; this.dom = [0, 0]; this.last = 0; this.touched = []; this.rnd = 1;
  }
  area(a, b, c) { const { x, z } = this; return (x[b] - x[a]) * (z[c] - z[a]) - (z[b] - z[a]) * (x[c] - x[a]); }
  areaP(a, b, px, pz) { const { x, z } = this; return (x[b] - x[a]) * (pz - z[a]) - (z[b] - z[a]) * (px - x[a]); }
  // over 0: d inside the circle through a, b, c
  inCircle(a, b, c, d) { const { x, z } = this, ax = x[a] - x[d], az = z[a] - z[d], bx = x[b] - x[d], bz = z[b] - z[d], cx = x[c] - x[d], cz = z[c] - z[d], A = ax * ax + az * az, B = bx * bx + bz * bz, C = cx * cx + cz * cz;
    const v = A * (bx * cz - bz * cx) - B * (ax * cz - az * cx) + C * (ax * bz - az * bx); return v > 1e-9 * (A + B + C) * (A + B + C) ? v : 0; }
  locate(px, pz) {
    let t = this.last; for (let n = 0; n < 1e6; n++) { let s = (this.rnd = (this.rnd * 48271) % 2147483647) % 3, go = -1; for (let k = 0; k < 3; k++) { const e = (s + k) % 3; if (this.areaP(this.tv[3 * t + NX[e]], this.tv[3 * t + PV[e]], px, pz) < 0) { go = this.tn[3 * t + e]; break; } } if (go < 0) { this.last = t; return t; } t = go; }
    throw new Error('tin: lost');
  }
  edgeTo(t, u) { return this.tn[3 * t] === u ? 0 : this.tn[3 * t + 1] === u ? 1 : 2; }
  set(t, a, b, c, na, nb, nc, ca, cb, cc) { const { tv, tn, tc, vt } = this, k = 3 * t; tv[k] = a; tv[k + 1] = b; tv[k + 2] = c; tn[k] = na; tn[k + 1] = nb; tn[k + 2] = nc; tc[k] = ca; tc[k + 1] = cb; tc[k + 2] = cc; vt[a] = vt[b] = vt[c] = t; this.touched.push(t); }
  back(n, was, now) { if (n >= 0) this.tn[3 * n + this.edgeTo(n, was)] = now; }
  flip(t, e) {
    const { tv, tn, tc } = this, u = tn[3 * t + e], f = this.edgeTo(u, t), p = tv[3 * t + e], a = tv[3 * t + NX[e]], b = tv[3 * t + PV[e]], q = tv[3 * u + f];
    const na = tn[3 * t + NX[e]], nb = tn[3 * t + PV[e]], cna = tc[3 * t + NX[e]], cnb = tc[3 * t + PV[e]], mb = tn[3 * u + NX[f]], ma = tn[3 * u + PV[f]], cmb = tc[3 * u + NX[f]], cma = tc[3 * u + PV[f]];
    // t = (p, a, b) and u = (q, b, a) across ab → (p, a, q) and (p, q, b)
    this.back(mb, u, t); this.back(na, t, u);
    this.set(t, p, a, q, mb, u, nb, cmb, 0, cnb); this.set(u, p, q, b, ma, na, t, cma, cna, 0);
  }
  // the edges opposite p in the triangles of the stack made Delaunay again
  legal(st, p) {
    while (st.length) { const t = st.pop(), e = this.tv[3 * t] === p ? 0 : this.tv[3 * t + 1] === p ? 1 : 2; if (this.tv[3 * t + e] !== p) continue; const u = this.tn[3 * t + e]; if (u < 0 || this.tc[3 * t + e]) continue;
      const q = this.tv[3 * u + this.edgeTo(u, t)]; if (this.inCircle(this.tv[3 * t], this.tv[3 * t + 1], this.tv[3 * t + 2], q) > 0) { this.flip(t, e); st.push(t, u); } }
  }
  // a point put in: its number (that of the vertex already there, if one is)
  add(px, pz) {
    const { tv, tn, tc } = this, t = this.locate(px, pz), v = [tv[3 * t], tv[3 * t + 1], tv[3 * t + 2]]; for (const q of v) if (this.x[q] === px && this.z[q] === pz) return q;
    const p = this.x.length; this.x.push(px); this.z.push(pz); this.vt.push(t);
    let e = -1; for (let k = 0; k < 3; k++) if (this.areaP(v[NX[k]], v[PV[k]], px, pz) === 0) e = k;
    if (e < 0) {
      const [a, b, c] = v, [na, nb, nc] = [tn[3 * t], tn[3 * t + 1], tn[3 * t + 2]], [ca, cb, cc] = [tc[3 * t], tc[3 * t + 1], tc[3 * t + 2]], u = tv.length / 3, w = u + 1; this.dom.push(this.dom[t], this.dom[t]);
      this.back(nb, t, u); this.back(nc, t, w);
      this.set(t, p, b, c, na, u, w, ca, 0, 0); this.set(u, p, c, a, nb, w, t, cb, 0, 0); this.set(w, p, a, b, nc, t, u, cc, 0, 0); this.legal([t, u, w], p);
    } else {
      const c = v[e], a = v[NX[e]], b = v[PV[e]], u = tn[3 * t + e], con = tc[3 * t + e]; if (u < 0) throw new Error('tin: a point on the frame');
      const f = this.edgeTo(u, t), d = tv[3 * u + f], na = tn[3 * t + NX[e]], nb = tn[3 * t + PV[e]], cna = tc[3 * t + NX[e]], cnb = tc[3 * t + PV[e]], mb = tn[3 * u + NX[f]], ma = tn[3 * u + PV[f]], cmb = tc[3 * u + NX[f]], cma = tc[3 * u + PV[f]];
      const t2 = tv.length / 3, u2 = t2 + 1; this.dom.push(this.dom[t], this.dom[u]);
      // t = (c, a, b), u = (d, b, a): (p, c, a) (p, b, c) (p, d, b) (p, a, d)
      this.back(na, t, t2); this.back(mb, u, u2);
      this.set(t, p, c, a, nb, u2, t2, cnb, con, 0); this.set(t2, p, b, c, na, t, u, cna, 0, con); this.set(u, p, d, b, ma, t2, u2, cma, con, 0); this.set(u2, p, a, d, mb, u, t, cmb, 0, con); this.legal([t, t2, u, u2], p);
    }
    return p;
  }
  // the triangles round a vertex
  around(v) { const out = []; let t = this.vt[v]; const t0 = t; do { out.push(t); const e = this.tv[3 * t] === v ? 0 : this.tv[3 * t + 1] === v ? 1 : 2; t = this.tn[3 * t + NX[e]]; } while (t >= 0 && t !== t0 && out.length < 4000);
    if (t < 0) { t = t0; for (;;) { const e = this.tv[3 * t] === v ? 0 : this.tv[3 * t + 1] === v ? 1 : 2; t = this.tn[3 * t + PV[e]]; if (t < 0) break; out.push(t); } } return out; }
  // [triangle, its edge] with the vertices a and b, or null
  edge(a, b) { for (const t of this.around(a)) for (let e = 0; e < 3; e++) { const p = this.tv[3 * t + NX[e]], q = this.tv[3 * t + PV[e]]; if ((p === a && q === b) || (p === b && q === a)) return [t, e]; } return null; }
  // the side a – b fixed: no flip takes it away
  fix(a, b, mark = 1) {
    if (a === b) return; let E = this.edge(a, b);
    if (!E) {
      const cross = []; let t = -1, l = -1, r = -1;
      for (const q of this.around(a)) { const e = this.tv[3 * q] === a ? 0 : this.tv[3 * q + 1] === a ? 1 : 2, p1 = this.tv[3 * q + NX[e]], p2 = this.tv[3 * q + PV[e]], o1 = this.area(a, p1, b), o2 = this.area(a, p2, b);
        for (const [o, p] of [[o1, p1], [o2, p2]]) if (o === 0 && (this.x[p] - this.x[a]) * (this.x[b] - this.x[a]) + (this.z[p] - this.z[a]) * (this.z[b] - this.z[a]) > 0) { this.fix(a, p, mark); this.fix(p, b, mark); return; }
        if (o1 > 0 && o2 < 0) { t = q; r = p1; l = p2; } }
      if (t < 0) throw new Error('tin: no way out of a vertex');
      for (;;) { const [q, e] = this.tv[3 * t] !== r && this.tv[3 * t] !== l ? [t, 0] : this.tv[3 * t + 1] !== r && this.tv[3 * t + 1] !== l ? [t, 1] : [t, 2]; if (this.tc[3 * q + e]) throw new Error(`tin: two fixed sides cross at ${this.x[l] / 16}, ${this.z[l] / 16}`); cross.push([l, r]); const u = this.tn[3 * q + e], d = this.tv[3 * u + this.edgeTo(u, t)]; if (d === b) break;
        const o = this.area(a, b, d); if (o === 0) { this.fix(a, d, mark); this.fix(d, b, mark); return; } if (o > 0) l = d; else r = d; t = u; }
      const fresh = []; let guard = 0;
      while (cross.length) { if (++guard > 1e5) throw new Error('tin: a side does not come free'); const [p, q] = cross.shift(), [t1, e] = this.edge(p, q), u = this.tn[3 * t1 + e], c = this.tv[3 * t1 + e], d = this.tv[3 * u + this.edgeTo(u, t1)];
        const p1 = this.tv[3 * t1 + NX[e]], q1 = this.tv[3 * t1 + PV[e]]; if (this.area(c, p1, d) <= 0 || this.area(c, d, q1) <= 0) { cross.push([p, q]); continue; }
        this.flip(t1, e); if (c === a || c === b || d === a || d === b) { if (!((c === a && d === b) || (c === b && d === a))) fresh.push([c, d]); } else { const o1 = this.area(a, b, c), o2 = this.area(a, b, d); if ((o1 > 0) !== (o2 > 0)) cross.push([c, d]); else fresh.push([c, d]); } }
      E = this.edge(a, b); this.tc[3 * E[0] + E[1]] = mark; { const u = this.tn[3 * E[0] + E[1]]; this.tc[3 * u + this.edgeTo(u, E[0])] = mark; }
      for (let it = 0, go = true; go && it < 50; it++) { go = false; for (let i = 0; i < fresh.length; i++) { const X = this.edge(...fresh[i]); if (!X || this.tc[3 * X[0] + X[1]]) continue; const [t1, e] = X, u = this.tn[3 * t1 + e]; if (u < 0) continue; const c = this.tv[3 * t1 + e], d = this.tv[3 * u + this.edgeTo(u, t1)]; if (this.inCircle(this.tv[3 * t1], this.tv[3 * t1 + 1], this.tv[3 * t1 + 2], d) > 0) { this.flip(t1, e); fresh[i] = [c, d]; go = true; } } }
      return;
    }
    const [t, e] = E, u = this.tn[3 * t + e]; this.tc[3 * t + e] = mark; if (u >= 0) this.tc[3 * u + this.edgeTo(u, t)] = mark;
  }
}

/* segments [x1, z1, x2, z2, mark] in whole numbers cut where they cross or touch one another, none left twice */
function split(segs) {
  const n = segs.length, cuts = segs.map(() => []), CELL = 160, grid = new Map(), key = (i, j) => i * 65536 + j;
  segs.forEach((s, k) => { for (let i = Math.floor(Math.min(s[0], s[2]) / CELL); i <= Math.floor(Math.max(s[0], s[2]) / CELL); i++) for (let j = Math.floor(Math.min(s[1], s[3]) / CELL); j <= Math.floor(Math.max(s[1], s[3]) / CELL); j++) { const c = key(i, j); if (!grid.has(c)) grid.set(c, []); grid.get(c).push(k); } });
  const seen = new Set(), on = (s, x, z) => { const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1, t = ((x - s[0]) * dx + (z - s[1]) * dz) / l2; return t > 0 && t < 1 && Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z) < 1.5 ? t : -1; };
  for (const list of grid.values()) for (let p = 0; p < list.length; p++) for (let q = p + 1; q < list.length; q++) {
    const i = Math.min(list[p], list[q]), j = Math.max(list[p], list[q]), id = i * n + j; if (seen.has(id)) continue; seen.add(id); const A = segs[i], B = segs[j];
    for (const [k, s, o] of [[i, A, B], [j, B, A]]) for (const [x, z] of [[o[0], o[1]], [o[2], o[3]]]) if (on(s, x, z) > 0) cuts[k].push([x, z]);
    const ax = A[2] - A[0], az = A[3] - A[1], bx = B[2] - B[0], bz = B[3] - B[1], den = ax * bz - az * bx; if (!den) continue;
    const t = ((B[0] - A[0]) * bz - (B[1] - A[1]) * bx) / den, u = ((B[0] - A[0]) * az - (B[1] - A[1]) * ax) / den; if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
    const x = Math.round(A[0] + ax * t), z = Math.round(A[1] + az * t); cuts[i].push([x, z]); cuts[j].push([x, z]);
  }
  const out = [], have = new Set();
  segs.forEach((s, k) => { const dx = s[2] - s[0], dz = s[3] - s[1], P = [[s[0], s[1]], ...cuts[k].sort((a, b) => (a[0] - b[0]) * dx + (a[1] - b[1]) * dz), [s[2], s[3]]];
    for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]]; if (a[0] === b[0] && a[1] === b[1]) continue; const id = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a},${b}` : `${b},${a}`; if (have.has(id)) continue; have.add(id); out.push([...a, ...b, s[4]]); } });
  return [out, out.length !== segs.length];
}

/* the surface refined: cand(i, j) the height of a node of the lattice or NaN, steep(k) how much of a difference in height
   counts at node k (the cosine of its slope: what is off is measured square to the ground), corner(t, e) the height of a
   corner of a triangle; step: units between nodes, ox, oz: the units of node (0, 0). Points go in until no node is over
   tol off; one within `apart` units of a corner of its triangle only where it is three times as far off */
function refine(T, { W, H, step, ox, oz, cand, steep, corner, tol, apart, max }) {
  const best = [], heap = [], ver = [];   // best: node per triangle; heap: [error, triangle, version]
  const up = i => { const v = heap[i]; while (i) { const p = (i - 1) >> 1; if (heap[p][0] >= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
  const pop = () => { const v = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] > heap[c][0]) c++; if (heap[c][0] <= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return v; };
  const scan = t => {
    ver[t] = (ver[t] || 0) + 1; if (!T.dom[t]) return; const a = T.tv[3 * t], b = T.tv[3 * t + 1], c = T.tv[3 * t + 2], ax = T.x[a], az = T.z[a], bx = T.x[b], bz = T.z[b], cx = T.x[c], cz = T.z[c], ha = corner(t, 0), hb = corner(t, 1), hc = corner(t, 2);
    const A = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), gx = ((hb - ha) * (cz - az) - (hc - ha) * (bz - az)) / A, gz = ((hc - ha) * (bx - ax) - (hb - ha) * (cx - ax)) / A;
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - oz) / step)), j1 = Math.min(H - 1, Math.floor((Math.max(az, bz, cz) - oz) / step)); let be = 0, bn = -1;
    for (let j = j0; j <= j1; j++) { const z = oz + j * step; let x0 = 1e9, x1 = -1e9; for (const [px, pz, qx, qz] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) { if ((pz <= z) === (qz <= z) && pz !== z && qz !== z) continue; if (pz === qz) { x0 = Math.min(x0, px, qx); x1 = Math.max(x1, px, qx); continue; } const u = (z - pz) / (qz - pz); if (u < 0 || u > 1) continue; const x = px + (qx - px) * u; if (x < x0) x0 = x; if (x > x1) x1 = x; }
      for (let i = Math.max(0, Math.ceil((x0 - ox) / step + 1e-6)); i <= Math.min(W - 1, Math.floor((x1 - ox) / step - 1e-6)); i++) { const h = cand(i, j); if (h !== h) continue; const x = ox + i * step; let d = Math.abs(ha + gx * (x - ax) + gz * (z - az) - h) * steep(j * W + i); if (d <= be || d <= tol) continue;
        if (Math.min((x - ax) ** 2 + (z - az) ** 2, (x - bx) ** 2 + (z - bz) ** 2, (x - cx) ** 2 + (z - cz) ** 2) < apart * apart) d /= 3; if (d > be) { be = d; bn = j * W + i; } } }
    best[t] = bn; if (bn >= 0 && be > tol) { heap.push([be, t, ver[t]]); up(heap.length - 1); }
  };
  const n0 = T.dom.length; for (let t = 0; t < n0; t++) scan(t);
  const node = new Map(); let left = 0;
  while (heap.length) { const [e, t, v] = pop(); if (v !== ver[t]) continue; if (T.dom.length >= max) { left = e; break; } const k = best[t]; T.touched.length = 0; T.last = t; const p = T.add(ox + (k % W) * step, oz + ((k / W) | 0) * step); node.set(p, k); for (const q of new Set(T.touched)) scan(q); }
  return { node, left };
}

export { NX, PV, Tin, refine, split };
