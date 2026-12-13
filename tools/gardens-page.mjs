/* The yards of the private houses, planned in the page from the built city (tools/gardens.mjs runs it in
   tools/warm.mjs). Each house of the private sector gets the land nearer to it than to any other house (a Voronoi
   cell of the outlines, cut by the streets, the sidewalks, the parks and the front fences of fences.js), and on that
   land a vegetable garden of beds, a greenhouse, a woodpile by the shed, a clothesline, a rain barrel, a dog kennel,
   a compost box and a gravel drive through the gap of its front fence, each where it fits with room to walk round.
   Items: [kind, x, z, heading in tenths of a degree, a, b] — a half-length along the heading, b a half-width across:
   0 garden, 1 greenhouse, 2 woodpile (its back to the wall, the heading along it), 3 clothesline (a: half the span),
   4 rain barrel (a: radius), 5 kennel (heading: where its door looks), 6 compost box, 7 gravel drive. */
export async function planYards({ box = null } = {}) {
  const C = window.CITY;
  const { area2, bbox, dec, obb, pip, rnd } = await import('/src/core/util.js');
  const { SegGrid } = await import('/src/core/geometry.js');
  const { AREAS, COL, ROAD, inBuilding, wetTree } = await import('/src/world/data.js');
  const { walkH } = await import('/src/world/walkgrid.js');
  const { treeTiles } = await import('/src/world/trees.js');
  const { inParking } = await import('/src/landmarks/parking.js');
  const { FENCE_TAG } = await import('/src/landmarks/fences.js');
  const { YARD_TAG } = await import('/src/landmarks/gardens.js');
  const { fortIn } = await import('/src/fortress/index.js');

  // ---- every building in a grid; the small ones (sheds, garages, greenhouses, canopies) claim no land
  const GC = 30, grid = new Map(), B = [];
  const gk = (i, j) => (i + 2000) * 4096 + j + 2000;
  for (const [id, rec] of C.b.entries()) {
    const r = dec(rec[7]), bb = bbox(r);
    const b = { id, r, bb, rec, small: !!(rec[6] & 4) || rec[0] === 7 || rec[0] === 12 || rec[0] === 14 };
    B.push(b);
    for (let i = Math.floor(bb[0] / GC); i <= Math.floor(bb[2] / GC); i++) for (let j = Math.floor(bb[1] / GC); j <= Math.floor(bb[3] / GC); j++) {
      const k = gk(i, j); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b);
    }
  }
  const around = (x0, z0, x1, z1) => {
    const out = new Set();
    for (let i = Math.floor(x0 / GC); i <= Math.floor(x1 / GC); i++) for (let j = Math.floor(z0 / GC); j <= Math.floor(z1 / GC); j++)
      for (const b of grid.get(gk(i, j)) || []) if (b.bb[0] <= x1 && b.bb[2] >= x0 && b.bb[1] <= z1 && b.bb[3] >= z0) out.add(b);
    return [...out];
  };
  function ringDist(x, z, r) {
    let m = Infinity; const n = r.length >> 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = r[2 * j], az = r[2 * j + 1], dx = r[2 * i] - ax, dz = r[2 * i + 1] - az, l2 = dx * dx + dz * dz;
      let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - ax - t * dx, z - az - t * dz); if (d < m) m = d;
    }
    return m;
  }
  const boxDist = (x, z, bb) => Math.hypot(Math.max(bb[0] - x, 0, x - bb[2]), Math.max(bb[1] - z, 0, z - bb[3]));

  // ---- land that is nobody's yard: parks, school grounds, the yards of the blocks, pitches, cemeteries, water
  const NOGO = new Set([0, 4, 5, 9, 10, 12, 13]), agrid = new Map(), AC = 100;
  const lands = [...AREAS.filter(a => NOGO.has(a.cls)).map(a => ({ r: a.rings[0], bb: a.bb })),
    ...[...window.PARKS.parks.map(p => p[2]), ...window.SCHOOLS.schools.flatMap(s => s[2]), ...window.YARDS.areas.map(a => a[2])].map(r => ({ r, bb: bbox(r) }))];
  for (const a of lands) for (let i = Math.floor(a.bb[0] / AC); i <= Math.floor(a.bb[2] / AC); i++) for (let j = Math.floor(a.bb[1] / AC); j <= Math.floor(a.bb[3] / AC); j++) {
    const k = gk(i, j); let l = agrid.get(k); if (!l) agrid.set(k, l = []); l.push(a);
  }
  const noLand = (x, z) => (agrid.get(gk(Math.floor(x / AC), Math.floor(z / AC))) || []).some(a => x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(x, z, a.r));
  const industrial = AREAS.filter(a => a.cls === 9);
  const inIndustry = (x, z) => industrial.some(a => x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(x, z, a.rings[0]));

  // tree trunks (their crowns shade a bed: keep the beds out from under them)
  const trunks = new SegGrid(10);
  for (const { list } of treeTiles.values()) for (let i = 0; i < list.length; i += 6) trunks.add(list[i], list[i + 1], list[i], list[i + 1], list[i + 3], 0);
  // the front fences of the houses (fences.js), by house
  const fenceOf = new Map(); for (const f of window.FENCES) fenceOf.set(f[0], f);
  // nearest collision (a wall, a fence, a pole) from (x, z), less its radius; skip: segments of one ring (a house's own walls)
  function colDist(x, z, r, skip = null) {
    let m = r;
    COL.near(x, z, r, (i, d) => {
      const s = COL.s, o = i * 6; if (s[o + 5] === YARD_TAG) return;
      if (skip && onRing(s[o], s[o + 1], skip) && onRing(s[o + 2], s[o + 3], skip)) return;
      const v = d - s[o + 4]; if (v < m) m = v;
    });
    return m;
  }
  const onRing = (x, z, r) => { for (let i = 0; i < r.length; i += 2) if (Math.abs(r[i] - x) < 0.03 && Math.abs(r[i + 1] - z) < 0.03) return true; return false; };
  const sidewalk = (x, z, m) => walkH(x, z) || walkH(x + m, z) || walkH(x - m, z) || walkH(x, z + m) || walkH(x, z - m);
  function roadGap(x, z) { let m = 99; ROAD.near(x, z, 14, (i, d) => { const v = d - ROAD.s[i * 6 + 4]; if (v < m) m = v; }); return m; }

  const items = [], stats = { houses: 0, plots: 0 };
  const deg = (ux, uz) => Math.round(((Math.atan2(uz, ux) * 180 / Math.PI) + 360) % 360 * 10);
  const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
  const put = (kind, x, z, ux, uz, a, b) => items.push([kind, r2(x), r2(z), deg(ux, uz), r2(a), r2(b)]);

  for (const h of B) {
    const rec = h.rec;
    if (h.small || rec[0] > 5 || rec[3] >= 0 || !(rec[4] & 16) || rec[5] > 2 || (rec[6] & 6) || rec.length !== 8) continue;
    const A = Math.abs(area2(h.r)); if (A < 40 || A > 260) continue;
    const ob = obb(h.r); if (!ob) continue;
    const cx = ob.cx, cz = ob.cz;
    if (box && (cx < box[0] || cx > box[2] || cz < box[1] || cz > box[3])) continue;
    if (fortIn(cx, cz) || noLand(cx, cz) || inIndustry(cx, cz)) continue;
    stats.houses++;
    // the frame of the plot: along the nearest street and away from it (or the house's own axes)
    let best = 40, tx = ob.ux, tz = ob.uz;
    ROAD.near(cx, cz, 40, (i, d) => { if (d < best) { best = d; const s = ROAD.s, o = i * 6, dx = s[o + 2] - s[o], dz = s[o + 3] - s[o + 1], l = Math.hypot(dx, dz); if (l > 1) { tx = dx / l; tz = dz / l; } } });
    let nx = -tz, nz = tx;
    if (best < 40) {   // n points from the street to the house
      let px = 0, pz = 0; ROAD.near(cx, cz, best + 0.01, (i, d, qx, qz) => { if (d <= best + 0.005) { px = qx; pz = qz; } });
      if ((cx - px) * nx + (cz - pz) * nz < 0) { nx = -nx; nz = -nz; }
    }
    let s0 = Infinity, s1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (let i = 0; i < h.r.length; i += 2) {
      const s = (h.r[i] - cx) * tx + (h.r[i + 1] - cz) * tz, w = (h.r[i] - cx) * nx + (h.r[i + 1] - cz) * nz;
      s0 = Math.min(s0, s); s1 = Math.max(s1, s); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
    }
    const S0 = Math.floor(s0 - 13), W0 = Math.floor(w0 - 8), NI = Math.ceil(s1 + 13) - S0, NJ = Math.ceil(w1 + 18) - W0, N = NI * NJ;
    const at = (s, w) => [cx + tx * s + nx * w, cz + tz * s + nz * w];
    const others = around(...(() => { const [x, z] = at(0, 0), R = Math.max(NI, NJ) + 6; return [x - R, z - R, x + R, z + R]; })()).filter(b => b !== h);
    const fence = fenceOf.get(h.id);
    const fside = fence ? Math.sign((fence[3] - fence[1]) * (cz - fence[2]) - (fence[4] - fence[2]) * (cx - fence[1])) : 0;
    // ---- the cells of the plot (1 m): ok = own and free land; the distances to walls, sheds, other houses, trunks
    const ok = new Uint8Array(N), dOwn = new Float32Array(N), dSmall = new Float32Array(N).fill(9), dMain = new Float32Array(N).fill(99), dCol = new Float32Array(N), dTree = new Float32Array(N).fill(9);
    const shedsIn = new Set();
    let owned = 0;
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      const c = j * NI + i, s = S0 + i + 0.5, w = W0 + j + 0.5, [x, z] = at(s, w);
      if (pip(x, z, h.r)) continue;
      const d = ringDist(x, z, h.r); dOwn[c] = d; if (d > 18) continue;
      let mine = true, inside = false;
      for (const o of others) {
        const bd = boxDist(x, z, o.bb);
        if (o.small) { if (bd > 9) continue; } else if (bd >= Math.min(d, dMain[c])) continue;
        const v = pip(x, z, o.r) ? 0 : ringDist(x, z, o.r);
        if (v === 0) inside = true;
        if (o.small) { if (v < dSmall[c]) dSmall[c] = v; if (v === 0) shedsIn.add(o); }
        else { if (v < dMain[c]) dMain[c] = v; if (v < d) { mine = false; break; } }
      }
      if (!mine || inside) { if (mine) owned++; continue; }
      owned++;
      if (Math.abs(x) > C.hx - 5 || Math.abs(z) > C.hy - 5 || roadGap(x, z) < 4.6 || sidewalk(x, z, 0.8) || inParking(x, z) || wetTree(x, z) || noLand(x, z) || fortIn(x, z)) continue;
      if (fence) {   // behind the front fence, a metre from it
        const fx = fence[3] - fence[1], fz = fence[4] - fence[2], fl = Math.hypot(fx, fz), side = (fx * (z - fence[2]) - fz * (x - fence[1])) / fl;
        if (side * fside < 1) continue;
      }
      dCol[c] = colDist(x, z, 2.5);
      if (dCol[c] < 0.35) continue;
      trunks.near(x, z, 6, (k, dd) => { const v = dd - 0.35 * trunks.s[k * 6 + 4]; if (v < dTree[c]) dTree[c] = v; });
      ok[c] = 1;
    }
    let free = 0; for (let c = 0; c < N; c++) free += ok[c];
    if (free < 25) continue;
    stats.plots++;
    const used = new Uint8Array(N);
    const sid = h.id;
    const S = (c) => S0 + (c % NI) + 0.5, W = (c) => W0 + Math.floor(c / NI) + 0.5;
    // a mask → its prefix sums: any rectangle of cells tested at once
    function sums(test) {
      const P = new Int32Array((NI + 1) * (NJ + 1));
      for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) P[(j + 1) * (NI + 1) + i + 1] = (test(j * NI + i) ? 1 : 0) + P[j * (NI + 1) + i + 1] + P[(j + 1) * (NI + 1) + i] - P[j * (NI + 1) + i];
      return (i0, j0, i1, j1) => i0 >= 0 && j0 >= 0 && i1 <= NI && j1 <= NJ && P[j1 * (NI + 1) + i1] - P[j0 * (NI + 1) + i1] - P[j1 * (NI + 1) + i0] + P[j0 * (NI + 1) + i0] === (i1 - i0) * (j1 - j0);
    }
    const mark = (i0, j0, i1, j1, m = 1) => { for (let j = Math.max(0, j0 - m); j < Math.min(NJ, j1 + m); j++) for (let i = Math.max(0, i0 - m); i < Math.min(NI, i1 + m); i++) used[j * NI + i] = 1; };

    // ---- the vegetable garden: the biggest rectangle of open land beside or behind the house, the back preferred
    let garden = null;
    if (rnd(sid, 11) < 0.82) {
      const g = c => ok[c] && !used[c] && dOwn[c] >= 1.8 && dSmall[c] >= 1.3 && dMain[c] >= 1.6 && dCol[c] >= 0.9 && dTree[c] >= 1.6 && W(c) >= w0 + 0.5;
      const ht = new Int32Array(NI); let top = null;
      for (let j = 0; j < NJ; j++) {
        for (let i = 0; i < NI; i++) ht[i] = g(j * NI + i) ? ht[i] + 1 : 0;
        const st = [];
        for (let i = 0; i <= NI; i++) {
          const hh = i < NI ? ht[i] : 0; let left = i;
          while (st.length && st[st.length - 1][1] >= hh) {
            const [l, sh] = st.pop(); left = l;
            // the rectangle [l, i) × [j - sh + 1, j]: cap it at 9 × 14 m, keep its back end
            let i0 = l, i1 = i, j1 = j + 1, j0 = j1 - sh;
            if (i1 - i0 > 9) { const m = Math.floor((i0 + i1 - 9) / 2); i0 = m; i1 = m + 9; }
            if (j1 - j0 > 14) j0 = j1 - 14;
            const wd = i1 - i0, ln = j1 - j0; if (Math.min(wd, ln) < 3 || wd * ln < 10) continue;
            const back = W0 + (j0 + j1) / 2 - w1, score = Math.min(wd * ln, 110) + 1.5 * Math.max(-4, Math.min(back, 8)) - 0.6 * Math.abs(wd - ln * 0.7);
            if (!top || score > top.score) top = { i0, j0, i1, j1, score };
          }
          st.push([left, hh]);
        }
      }
      if (top) {
        const { i0, j0, i1, j1 } = top, ss = S0 + (i0 + i1) / 2, ww = W0 + (j0 + j1) / 2, hs = (i1 - i0) / 2 - 0.3, hw = (j1 - j0) / 2 - 0.3, [x, z] = at(ss, ww);
        if (hw >= hs) put(0, x, z, nx, nz, hw, hs); else put(0, x, z, tx, tz, hs, hw);
        garden = { i0, j0, i1, j1, x, z };
        mark(i0, j0, i1, j1, 1);
      }
    }
    // ---- a greenhouse: 3 × 4 or 3 × 6 m, a metre of room round it, by the garden or at the back
    const hasHouse = [...shedsIn].some(o => o.rec[0] === 14);
    if (!hasHouse && rnd(sid, 12) < (garden ? 0.62 : 0.3)) {
      const fit = sums(c => ok[c] && !used[c] && dCol[c] >= 0.45 && dTree[c] >= 1.0 && dOwn[c] >= 1.0);
      const L = rnd(sid, 13) < 0.55 ? 6 : 4;
      let top = null;
      for (const [wi, wj] of [[5, L + 2], [L + 2, 5]]) for (let j = 0; j + wj <= NJ; j++) for (let i = 0; i + wi <= NI; i++) {
        if (!fit(i, j, i + wi, j + wj)) continue;
        const ss = S0 + i + wi / 2, ww = W0 + j + wj / 2;
        const score = garden ? -Math.hypot(ss - (S0 + (garden.i0 + garden.i1) / 2), ww - (W0 + (garden.j0 + garden.j1) / 2)) : ww - w1;
        if (!top || score > top.score) top = { i, j, wi, wj, ss, ww, score };
      }
      if (top) {
        const [x, z] = at(top.ss, top.ww), along = top.wj > top.wi;
        if (along) put(1, x, z, nx, nz, L / 2, 1.5); else put(1, x, z, tx, tz, L / 2, 1.5);
        mark(top.i, top.j, top.i + top.wi, top.j + top.wj, 0);
      }
    }
    // ---- a woodpile along a shed's long wall, on the side towards the house; else along the house's back wall
    if (rnd(sid, 14) < 0.72) {
      const walls = [];
      for (const o of shedsIn) { if (o.rec[0] === 14) continue; const q = obb(o.r); if (q && q.a > 1.1) walls.push({ q, r: o.r, pri: 0 }); }
      if (!walls.length) walls.push({ q: ob, r: h.r, pri: 1 });
      let done = false;
      for (const { q, r } of walls) {
        if (done) break;
        const vx = -q.uz, vz = q.ux, sides = [1, -1].sort((p, m) => ((h.r === r ? -1 : 1) * (Math.hypot(q.cx + vx * q.b * p - cx, q.cz + vz * q.b * p - cz) - Math.hypot(q.cx + vx * q.b * m - cx, q.cz + vz * q.b * m - cz))));
        for (const sg of sides) {
          const half = Math.min(q.a - 0.3, 1 + 1.4 * rnd(sid, 15)), dep = 0.35, off = q.b + 0.08 + dep;
          const px = q.cx + vx * off * sg, pz = q.cz + vz * off * sg;
          // the pile itself on open, unused ground; a free strip of 0.9 m before it
          let good = half > 0.7;
          for (let k = -1; good && k <= 1; k += 0.25) for (const e of [0, dep, dep + 0.5, dep + 1.0]) {
            const x = px + q.ux * half * k + vx * sg * e, z = pz + q.uz * half * k + vz * sg * e;
            const si = (x - cx) * tx + (z - cz) * tz - S0, wj = (x - cx) * nx + (z - cz) * nz - W0;
            if (si < 0 || wj < 0 || si >= NI || wj >= NJ) { good = false; break; }
            const c = Math.floor(wj) * NI + Math.floor(si);
            if (!ok[c] && !(e <= dep && dOwn[c] > 0) || used[c] || inBuilding(x, z) || sidewalk(x, z, 0.3) || colDist(x, z, 1, r) < (e > dep ? 0.4 : 0.05)) good = false;
          }
          if (!good) continue;
          trunks.near(px, pz, half + 1, (k, dd) => { if (dd < 0.6) good = false; });
          if (!good) continue;
          put(2, px, pz, q.ux * sg, q.uz * sg, half, dep);
          for (let k = -1; k <= 1; k += 0.5) { const x = px + q.ux * half * k, z = pz + q.uz * half * k, si = Math.floor((x - cx) * tx + (z - cz) * tz - S0), wj = Math.floor((x - cx) * nx + (z - cz) * nz - W0); if (si >= 0 && wj >= 0 && si < NI && wj < NJ) used[wj * NI + si] = 1; }
          done = true; break;
        }
      }
    }
    // ---- a clothesline: two posts 4.4–5.2 m apart, a clear strip 2.6 m wide under it, near the house
    if (rnd(sid, 16) < 0.42) {
      const fit = sums(c => ok[c] && !used[c] && dTree[c] >= 0.6 && dCol[c] >= 0.5);
      let top = null;
      for (const [wi, wj] of [[6, 3], [3, 6]]) for (let j = 0; j + wj <= NJ; j++) for (let i = 0; i + wi <= NI; i++) {
        if (!fit(i, j, i + wi, j + wj)) continue;
        const ss = S0 + i + wi / 2, ww = W0 + j + wj / 2, [x, z] = at(ss, ww), dh = ringDist(x, z, h.r);
        if (dh < 2.5) continue;
        const score = -Math.abs(dh - 5) + (ww > w0 ? 2 : 0);
        if (!top || score > top.score) top = { i, j, wi, wj, ss, ww, score };
      }
      if (top) {
        const [x, z] = at(top.ss, top.ww), half = 2.2 + 0.4 * rnd(sid, 17);
        if (top.wi > top.wj) put(3, x, z, tx, tz, half, 0); else put(3, x, z, nx, nz, half, 0);
        mark(top.i, top.j, top.i + top.wi, top.j + top.wj, 0);
      }
    }
    // ---- a rain barrel by a corner of the house, the back corners first
    if (rnd(sid, 18) < 0.55) {
      const n = h.r.length >> 1, corners = [];
      for (let k = 0; k < n; k++) {
        const p = (k + n - 1) % n, q = (k + 1) % n, x = h.r[2 * k], z = h.r[2 * k + 1];
        const ax = x - h.r[2 * p], az = z - h.r[2 * p + 1], bx = h.r[2 * q] - x, bz = h.r[2 * q + 1] - z, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (la < 1.5 || lb < 1.5) continue;
        // the outward bisector of a convex corner
        let ox = ax / la - bx / lb, oz = az / la - bz / lb; const lo = Math.hypot(ox, oz); if (lo < 0.5) continue; ox /= lo; oz /= lo;
        const bx2 = x + ox * 0.62, bz2 = z + oz * 0.62;
        if (pip(bx2, bz2, h.r)) continue;
        corners.push({ x: bx2, z: bz2, w: (x - cx) * nx + (z - cz) * nz });
      }
      corners.sort((p, q) => q.w - p.w);
      for (const k of corners) {
        if (inBuilding(k.x, k.z) || sidewalk(k.x, k.z, 0.4) || roadGap(k.x, k.z) < 4 || colDist(k.x, k.z, 1.5, h.r) < 0.95 || inParking(k.x, k.z)) continue;
        const si = Math.floor((k.x - cx) * tx + (k.z - cz) * tz - S0), wj = Math.floor((k.x - cx) * nx + (k.z - cz) * nz - W0);
        if (si < 0 || wj < 0 || si >= NI || wj >= NJ || used[wj * NI + si] || dMain[wj * NI + si] < 1.5) continue;
        if (fence && ((fence[3] - fence[1]) * (k.z - fence[2]) - (fence[4] - fence[2]) * (k.x - fence[1])) * fside < 0) continue;
        let tree = false; trunks.near(k.x, k.z, 1.2, () => { tree = true; }); if (tree) continue;
        put(4, k.x, k.z, 1, 0, 0.3, 0.3); used[wj * NI + si] = 1; break;
      }
    }
    // ---- a dog kennel near the house, its door towards the street
    if (rnd(sid, 19) < 0.22) {
      const fit = sums(c => ok[c] && !used[c] && dCol[c] >= 0.6 && dTree[c] >= 0.5 && dOwn[c] >= 1.4 && dOwn[c] <= 6);
      let top = null;
      for (let j = 0; j + 2 <= NJ; j++) for (let i = 0; i + 2 <= NI; i++) {
        if (!fit(i, j, i + 2, j + 2)) continue;
        const ww = W0 + j + 1, score = -Math.abs(ww - (w0 + w1) / 2) + rnd(sid * 31 + i, j);
        if (!top || score > top.score) top = { i, j, score };
      }
      if (top) { const [x, z] = at(S0 + top.i + 1, W0 + top.j + 1); put(5, x, z, -nx, -nz, 0.5, 0.42); mark(top.i, top.j, top.i + 2, top.j + 2, 0); }
    }
    // ---- a compost box at the far end of the garden
    if (garden && rnd(sid, 20) < 0.4) {
      const { i0, j0, i1, j1 } = garden, im = Math.floor((i0 + i1) / 2) - 1;
      for (const [i, j] of [[im, j1 + 1], [i1 + 1, j1 - 2], [i0 - 3, j1 - 2]]) {
        if (i < 0 || j < 0 || i + 2 > NI || j + 2 > NJ) continue;
        let good = true; for (let b = j; b < j + 2; b++) for (let a = i; a < i + 2; a++) { const c = b * NI + a; if (!ok[c] || (used[c] && !(a >= i0 - 1 && a < i1 + 1 && b >= j0 - 1 && b < j1 + 1)) || dCol[c] < 0.55 || dTree[c] < 0.4) good = false; }
        if (!good) continue;
        const [x, z] = at(S0 + i + 1, W0 + j + 1); put(6, x, z, tx, tz, 0.55, 0.55); mark(i, j, i + 2, j + 2, 0); break;
      }
    }
    // ---- a gravel drive in from the gap at one end of the front fence
    if (fence && rnd(sid, 21) < 0.7) {
      const ax = fence[1], az = fence[2], bx = fence[3], bz = fence[4], fl = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / fl, uz = (bz - az) / fl;
      let ix = -uz * fside, iz = ux * fside;   // into the plot
      let top = null;
      for (const [ex, ez, sg] of [[ax, az, -1], [bx, bz, 1]]) {
        const mx = ex + ux * sg * 2.4, mz = ez + uz * sg * 2.4;
        // from the edge of the carriageway, over the verge and the gap, into the yard
        let back = 0; for (let k = 0; k < 12; k++) { const x = mx - ix * k * 0.5, z = mz - iz * k * 0.5; if (roadGap(x, z) < 0.2) break; back = k * 0.5; }
        let len = 0;
        for (let k = 1; k <= 24; k++) {
          const d = k * 0.5, x = mx + ix * d, z = mz + iz * d;
          let stop = false;
          for (const e of [-1.2, 0, 1.2]) { const qx = x + ux * e, qz = z + uz * e; if (inBuilding(qx, qz) || colDist(qx, qz, 1, null) < 0.15 || inParking(qx, qz)) stop = true; }
          if (stop || ringDist(x, z, h.r) < 0.8) break;
          len = d;
        }
        if (len >= 4 && (!top || len > top.len)) top = { mx, mz, back, len };
      }
      if (top) {
        const L = top.len + top.back, x = top.mx + ix * (top.len - top.back) / 2, z = top.mz + iz * (top.len - top.back) / 2;
        put(7, x, z, ix, iz, L / 2, 1.3);
      }
    }
  }
  return { items, stats };
}
