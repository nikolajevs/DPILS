/* The yards of the private houses, planned in the page from the built city (tools/gardens.mjs runs it in
   tools/warm.mjs). Each house of the private sector gets the land nearer to it than to any other house (a Voronoi
   cell of the outlines), behind its front fence and between the lines of its side fences (fences.js, carried on to the
   back of the plot), off the streets, the sidewalks, the parks and the yards of the blocks. On that land it gets what
   such a yard holds, each where it fits with room to walk round: a vegetable garden of beds beside or behind the house,
   a greenhouse by the garden, a woodpile on the yard side of a shed (or on the back wall of the house), a clothesline,
   a rain barrel at a corner, a dog kennel, a compost box at the end of the garden, and a gravel drive up the gap at one
   end of the front fence. The paved entrance of fences.js stays clear.
   Items: [kind, x, z, heading in tenths of a degree, a, b] — a: half-length along the heading, b: half-width across:
   0 garden (beds along the heading), 1 greenhouse, 2 woodpile (heading along the wall, the wall behind it at -b, the log ends out at +b),
   3 clothesline (a: half the span), 4 rain barrel (a: radius), 5 kennel (heading: where its door looks), 6 compost box,
   7 gravel drive (heading: into the yard). */
export async function planYards({ box = null } = {}) {
  const C = window.CITY;
  const { area2, bbox, dec, obb, pip, rnd } = await import('/src/core/util.js');
  const { SegGrid } = await import('/src/core/geometry.js');
  const { AREAS, COL, ROAD, inBuilding, wetTree } = await import('/src/world/data.js');
  const { walkH } = await import('/src/world/walkgrid.js');
  const { kuStrip } = await import('/src/landmarks/kaunas-street.mjs');
  const { treeTiles } = await import('/src/world/trees.js');
  const { inParking } = await import('/src/landmarks/parking.js');
  const { ENTRY_WIDTH, GATE_TAG } = await import('/src/landmarks/fences.js');
  const { GATE, gatePlan } = await import('/src/landmarks/fence-gates.mjs');
  const { YARD_TAG } = await import('/src/landmarks/gardens.js');
  if (!YARD_TAG || !ENTRY_WIDTH || !GATE_TAG) throw Error('Reload the city in tools/warm.mjs first');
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

  // ---- land that is nobody's yard: water, parks, cemeteries, industry, pitches, squares, playgrounds, the grounds of
  // the parks and the schools and the yards of the blocks (each drawn by its own module), and the grounds of
  // OpenStreetMap that are nobody's home with a house in them (a works, a shop, a hospital, a church…:
  // tools/private-grounds.json of tools/city-fences.js)
  const NOGO = new Set([0, 4, 5, 9, 10, 12, 13]), agrid = new Map(), AC = 100;
  const homeless = (await (await fetch('/tools/private-grounds.json')).json()).map(g => g[1]);
  const lands = [...AREAS.filter(a => NOGO.has(a.cls)).map(a => ({ r: a.rings[0], bb: a.bb })),
    ...[...window.PARKS.parks.map(p => p[2]), ...window.SCHOOLS.schools.flatMap(s => s[2]), ...window.YARDS.areas.map(a => a[2]), ...homeless].map(r => ({ r, bb: bbox(r) }))];
  for (const a of lands) for (let i = Math.floor(a.bb[0] / AC); i <= Math.floor(a.bb[2] / AC); i++) for (let j = Math.floor(a.bb[1] / AC); j <= Math.floor(a.bb[3] / AC); j++) {
    const k = gk(i, j); let l = agrid.get(k); if (!l) agrid.set(k, l = []); l.push(a);
  }
  const noLand = (x, z) => (agrid.get(gk(Math.floor(x / AC), Math.floor(z / AC))) || []).some(a => x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(x, z, a.r));

  // the tree trunks with their crowns (sc: the width of the model; a bed does not go under a crown)
  const trunks = new SegGrid(10);
  for (const { list } of treeTiles.values()) for (let i = 0; i < list.length; i += 6) trunks.add(list[i], list[i + 1], list[i], list[i + 1], list[i + 3], 0);
  const crown = (x, z, k) => { let m = 9; trunks.near(x, z, 7, (i, d) => { const v = d - k * trunks.s[i * 6 + 4]; if (v < m) m = v; }); return m; };
  // the fences of the gardens (fences.js) by house: the street fronts (two beside a house on the street line, the
  // longest first), and the sides that turn into the yard. The gates between the neighbours bound no plot.
  const frontOf = new Map(), sidesOf = new Map();
  const flen = f => Math.hypot(f[3] - f[1], f[4] - f[2]);
  for (const f of window.FENCES) {
    if (f[5] === GATE) continue;
    const m = f[5] ? sidesOf : frontOf;
    let l = m.get(f[0]); if (!l) m.set(f[0], l = []); l.push(f);
  }
  for (const l of frontOf.values()) l.sort((a, b) => flen(b) - flen(a));
  // the gates between the neighbours (src/landmarks/fence-gates.mjs): a drive runs up through the middle of the gate,
  // and the ways through the gate and its wicket stay clear of the things of the yards
  const gates = window.FENCES.filter(f => f[5] === GATE).map(g => {
    const { tx, tz, a, b, mid, wicket } = gatePlan(g), at = s => [g[1] + tx * s, g[2] + tz * s];
    return { ends: [[g[1], g[2]], [g[3], g[4]]], mid: at(mid), half: (b - a) / 2, ways: [at(mid), ...(wicket === null ? [] : [at(wicket)])] };
  });
  // a point on the outline (a corner, or a cut in a wall: the walls of a hollow house end at its doors and windows)
  const onRing = (x, z, r) => {
    for (let i = 0, n = r.length; i < n; i += 2) {
      const ax = r[i], az = r[i + 1], bx = r[(i + 2) % n], bz = r[(i + 3) % n], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.03) return true;
    }
    return false;
  };
  // the nearest collision (a wall, a fence, a pole) from (x, z), less its radius; skip: the walls of one ring;
  // gates: a drive runs through a gate, shut or open
  function colDist(x, z, r, skip = null, gates = false) {
    let m = r;
    COL.near(x, z, r + 0.3, (i, d) => {
      const s = COL.s, o = i * 6; if (s[o + 5] === YARD_TAG || gates && s[o + 5] === GATE_TAG) return;
      if (skip && onRing(s[o], s[o + 1], skip) && onRing(s[o + 2], s[o + 3], skip)) return;
      const v = d - s[o + 4]; if (v < m) m = v;
    });
    return m;
  }
  const sidewalk = (x, z, m) => kuStrip(x, z) || walkH(x, z) || walkH(x + m, z) || walkH(x - m, z) || walkH(x, z + m) || walkH(x, z - m);
  function roadGap(x, z) { let m = 99; ROAD.near(x, z, 14, (i, d) => { const v = d - ROAD.s[i * 6 + 4]; if (v < m) m = v; }); return m; }

  const items = [], drives = [], stats = { houses: 0, plots: 0 };
  const deg = (ux, uz) => Math.round(((Math.atan2(uz, ux) * 180 / Math.PI) + 360) % 360 * 10) % 3600;
  const r2 = v => Math.round(v * 100) / 100;
  // the things already placed, by 4 m cell: a drive runs on past its own plot, and no plot puts a thing on another's
  const PG = 4, placed = new Map();
  const put = (kind, x, z, ux, uz, a, b) => {
    items.push([kind, r2(x), r2(z), deg(ux, uz), r2(a), r2(b)]);
    const t = { x, z, ux, uz, a, b }, r = Math.hypot(a, b) + 1;
    for (let i = Math.floor((x - r) / PG); i <= Math.floor((x + r) / PG); i++) for (let j = Math.floor((z - r) / PG); j <= Math.floor((z + r) / PG); j++) {
      let l = placed.get(gk(i, j)); if (!l) placed.set(gk(i, j), l = []); l.push(t);
    }
  };
  const onItem = (x, z, m) => (placed.get(gk(Math.floor(x / PG), Math.floor(z / PG))) || []).some(t => {
    const dx = x - t.x, dz = z - t.z;
    return Math.abs(dx * t.ux + dz * t.uz) < t.a + m && Math.abs(dz * t.ux - dx * t.uz) < t.b + m;
  });

  for (const h of B) {
    const rec = h.rec;
    if (h.small || rec[0] > 5 || rec[3] >= 0 || !(rec[4] & 16) || rec[5] > 2 || (rec[6] & 6) || rec.length !== 8) continue;
    const A = Math.abs(area2(h.r)); if (A < 40 || A > 260) continue;
    const ob = obb(h.r); if (!ob) continue;
    const cx = ob.cx, cz = ob.cz;
    if (box && (cx < box[0] || cx > box[2] || cz < box[1] || cz > box[3])) continue;
    if (fortIn(cx, cz) || noLand(cx, cz)) continue;
    stats.houses++;
    // the frame of the plot: along the nearest street and away from it (or the house's own axes)
    let best = 40, tx = ob.ux, tz = ob.uz, px = cx, pz = cz;
    ROAD.near(cx, cz, 40, (i, d, qx, qz) => {
      if (d >= best) return;
      const s = ROAD.s, o = i * 6, dx = s[o + 2] - s[o], dz = s[o + 3] - s[o + 1], l = Math.hypot(dx, dz);
      if (l > 1) { best = d; tx = dx / l; tz = dz / l; px = qx; pz = qz; }
    });
    let nx = -tz, nz = tx;
    if (best < 40 && (cx - px) * nx + (cz - pz) * nz < 0) { nx = -nx; nz = -nz; }
    let s0 = Infinity, s1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (let i = 0; i < h.r.length; i += 2) {
      const s = (h.r[i] - cx) * tx + (h.r[i + 1] - cz) * tz, w = (h.r[i] - cx) * nx + (h.r[i + 1] - cz) * nz;
      s0 = Math.min(s0, s); s1 = Math.max(s1, s); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
    }
    const S0 = Math.floor(s0 - 13), W0 = Math.floor(w0 - 8), NI = Math.ceil(s1 + 13) - S0, NJ = Math.ceil(w1 + 18) - W0, N = NI * NJ;
    const at = (s, w) => [cx + tx * s + nx * w, cz + tz * s + nz * w];
    const cell = (x, z) => { const i = Math.floor((x - cx) * tx + (z - cz) * tz - S0), j = Math.floor((x - cx) * nx + (z - cz) * nz - W0); return i < 0 || j < 0 || i >= NI || j >= NJ ? -1 : j * NI + i; };
    const R = Math.max(NI, NJ) + 6, others = around(cx - R, cz - R, cx + R, cz + R).filter(b => b !== h);
    // the fence lines: the street front, the sides carried on to the back (each with the side the house is on)
    const lines = [], fronts = frontOf.get(h.id) || [], front = fronts[0];
    for (const f of [...fronts, ...(sidesOf.get(h.id) || [])]) {
      const fx = f[3] - f[1], fz = f[4] - f[2], fl = Math.hypot(fx, fz);
      lines.push({ f, ux: fx / fl, uz: fz / fl, len: fl, sg: Math.sign(fx * (cz - f[2]) - fz * (cx - f[1])), side: f[5] || 0 });
    }
    const beyond = (x, z, m) => lines.some(({ f, ux, uz, len, sg, side }) => {
      const across = (ux * (z - f[2]) - uz * (x - f[1])) * sg, along = (x - f[1]) * ux + (z - f[2]) * uz;
      // a side runs inwards from the street: its line bounds the plot from the street to the back
      return across < m && (side ? along > -1 - (side === 2 ? ENTRY_WIDTH : 0) : along > -2 && along < len + 2);
    });
    // the paved entrance of a two-sided garden (fences.js): its opening and the way in stay clear
    const entries = (sidesOf.get(h.id) || []).filter(f => f[5] === 2).map(f => {
      const fl = Math.hypot(f[3] - f[1], f[4] - f[2]), ux = (f[3] - f[1]) / fl, uz = (f[4] - f[2]) / fl;
      return [f[1] - ux * ENTRY_WIDTH / 2, f[2] - uz * ENTRY_WIDTH / 2];
    });
    const ways = gates.flatMap(g => g.ways).filter(([x, z]) => Math.abs(x - cx) < R && Math.abs(z - cz) < R);
    // ---- the cells of the plot (1 m). own: the house's land; ok: its free land. The distances: to this house, a shed,
    // another house, any collision, a crown
    const own = new Uint8Array(N), ok = new Uint8Array(N), dOwn = new Float32Array(N), dSmall = new Float32Array(N).fill(9),
      dMain = new Float32Array(N).fill(99), dCol = new Float32Array(N), dTree = new Float32Array(N).fill(9), used = new Uint8Array(N);
    const sheds = new Set();
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      const c = j * NI + i, [x, z] = at(S0 + i + 0.5, W0 + j + 0.5);
      if (pip(x, z, h.r)) continue;
      const d = ringDist(x, z, h.r); dOwn[c] = d; if (d > 18) continue;
      let mine = true, inside = false;
      for (const o of others) {
        const bd = boxDist(x, z, o.bb);
        if (o.small) { if (bd > 9) continue; } else if (bd >= Math.min(d, dMain[c])) continue;
        const v = pip(x, z, o.r) ? 0 : ringDist(x, z, o.r);
        if (v === 0) inside = true;
        if (o.small) { if (v < dSmall[c]) dSmall[c] = v; if (v === 0) sheds.add(o); }
        else if (v < dMain[c]) { dMain[c] = v; if (v < d) { mine = false; break; } }
      }
      if (!mine || inside || beyond(x, z, 0.8)) continue;
      if (Math.abs(x) > C.hx - 5 || Math.abs(z) > C.hy - 5 || roadGap(x, z) < 4.6 || sidewalk(x, z, 0.8) || inParking(x, z) || wetTree(x, z) || noLand(x, z) || fortIn(x, z)) continue;
      own[c] = 1;
      // the ways through the gates and the things of the other plots (a drive from next door): nothing goes there
      if (ways.some(([wx, wz]) => Math.hypot(x - wx, z - wz) < 2.2) || onItem(x, z, 0.5)) { used[c] = 1; continue; }
      if (entries.some(([ex, ez]) => Math.hypot(x - ex, z - ez) < 2.6)) continue;
      dCol[c] = colDist(x, z, 2.5);
      if (dCol[c] < 0.35) continue;
      dTree[c] = crown(x, z, 0.3);
      ok[c] = 1;
    }
    let free = 0; for (let c = 0; c < N; c++) free += ok[c];
    if (free < 25) continue;
    stats.plots++;
    const sid = h.id;
    // a mask → its prefix sums: any rectangle of cells tested at once
    function sums(test) {
      const P = new Int32Array((NI + 1) * (NJ + 1)), W = NI + 1;
      for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) P[(j + 1) * W + i + 1] = (test(j * NI + i) ? 1 : 0) + P[j * W + i + 1] + P[(j + 1) * W + i] - P[j * W + i];
      return (i0, j0, i1, j1) => i0 >= 0 && j0 >= 0 && i1 <= NI && j1 <= NJ && P[j1 * W + i1] - P[j0 * W + i1] - P[j1 * W + i0] + P[j0 * W + i0] === (i1 - i0) * (j1 - j0);
    }
    const mark = (i0, j0, i1, j1, m = 1) => { for (let j = Math.max(0, j0 - m); j < Math.min(NJ, j1 + m); j++) for (let i = Math.max(0, i0 - m); i < Math.min(NI, i1 + m); i++) used[j * NI + i] = 1; };

    // ---- a gravel drive up the gap at one end of the front fence (once per gap: the neighbours share it)
    if (front && rnd(sid, 21) < 0.75) {
      const { f, ux, uz, sg } = lines[0], ix = -uz * sg, iz = ux * sg;   // ix: into the plot
      let top = null;
      for (const [ex, ez, e] of [[f[1], f[2], -1], [f[3], f[4], 1]]) {
        // through the middle of a gate in the gap, or 2.4 m from the end of the fence
        const g = gates.find(g => g.ends.some(([x, z]) => Math.abs(x - ex) < 0.02 && Math.abs(z - ez) < 0.02));
        const [mx, mz] = g ? g.mid : [ex + ux * e * 2.4, ez + uz * e * 2.4], half = g ? Math.min(1.3, g.half - 0.1) : 1.3;
        if (drives.some(([x, z]) => Math.hypot(x - mx, z - mz) < 3)) continue;
        // out over the verge to the edge of the carriageway, in past the gap into the yard
        let back = 0;
        for (let k = 1; k <= 16; k++) { const x = mx - ix * k * 0.5, z = mz - iz * k * 0.5; if (roadGap(x, z) < 0.1 || inBuilding(x, z)) break; back = k * 0.5; }
        let len = 0;
        for (let k = 0; k <= 26; k++) {
          const d = k * 0.5, x = mx + ix * d, z = mz + iz * d;
          let stop = ringDist(x, z, h.r) < 0.9;
          for (const q of [0.05 - half, 0, half - 0.05]) { const qx = x + ux * q, qz = z + uz * q; if (inBuilding(qx, qz) || colDist(qx, qz, 1, null, true) < 0.1 || inParking(qx, qz) || onItem(qx, qz, 0.2) || roadGap(qx, qz) < 0.5) stop = true; }   // nor over a street (a corner plot: the yard side may face the cross street)
          if (stop) break;
          len = d;
        }
        if (len >= 4 && back <= 7.5 && (!top || len > top.len)) top = { mx, mz, back, len, half };
      }
      if (top) {
        const L = top.len + top.back, x = top.mx + ix * (top.len - top.back) / 2, z = top.mz + iz * (top.len - top.back) / 2;
        put(7, x, z, ix, iz, L / 2, top.half); drives.push([top.mx, top.mz]);
        for (let d = 0; d <= top.len; d += 0.5) for (const q of [-1.6, 0, 1.6]) { const c = cell(top.mx + ix * d + ux * q, top.mz + iz * d + uz * q); if (c >= 0) used[c] = 1; }
      }
    }
    // ---- the vegetable garden: the biggest rectangle of open land beside or behind the house, the back preferred
    let garden = null;
    if (rnd(sid, 11) < 0.82) {
      const g = c => ok[c] && !used[c] && dOwn[c] >= 1.8 && dSmall[c] >= 1.3 && dMain[c] >= 1.6 && dCol[c] >= 0.9 && dTree[c] >= 0.6 && W0 + Math.floor(c / NI) + 0.5 >= w0 + 0.5;
      const ht = new Int32Array(NI); let top = null;
      for (let j = 0; j < NJ; j++) {
        for (let i = 0; i < NI; i++) ht[i] = g(j * NI + i) ? ht[i] + 1 : 0;
        const st = [];
        for (let i = 0; i <= NI; i++) {
          const hh = i < NI ? ht[i] : 0; let left = i;
          while (st.length && st[st.length - 1][1] >= hh) {
            const [l, sh] = st.pop(); left = l;
            // the rectangle [l, i) × [j - sh + 1, j]: at most 9 × 14 m, its back end kept
            let i0 = l, i1 = i; const j1 = j + 1; let j0 = j1 - sh;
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
        const { i0, j0, i1, j1 } = top, hs = (i1 - i0) / 2 - 0.3, hw = (j1 - j0) / 2 - 0.3, [x, z] = at(S0 + (i0 + i1) / 2, W0 + (j0 + j1) / 2);
        if (hw >= hs) put(0, x, z, nx, nz, hw, hs); else put(0, x, z, tx, tz, hs, hw);
        garden = { i0, j0, i1, j1 };
        mark(i0, j0, i1, j1, 1);
      }
    }
    // ---- a greenhouse, 3 × 4 or 3 × 6 m with a metre of room round it, by the garden or at the back (none where the
    // cadastre already has one)
    if (![...sheds].some(o => o.rec[0] === 14) && rnd(sid, 12) < (garden ? 0.62 : 0.3)) {
      const fit = sums(c => ok[c] && !used[c] && dCol[c] >= 0.45 && dTree[c] >= 0.3 && dOwn[c] >= 1.0);
      const L = rnd(sid, 13) < 0.55 ? 6 : 4, gs = garden && S0 + (garden.i0 + garden.i1) / 2, gw = garden && W0 + (garden.j0 + garden.j1) / 2;
      let top = null;
      for (const [wi, wj] of [[5, L + 2], [L + 2, 5]]) for (let j = 0; j + wj <= NJ; j++) for (let i = 0; i + wi <= NI; i++) {
        if (!fit(i, j, i + wi, j + wj)) continue;
        const ss = S0 + i + wi / 2, ww = W0 + j + wj / 2, score = garden ? -Math.hypot(ss - gs, ww - gw) : ww - w1;
        if (!top || score > top.score) top = { i, j, wi, wj, ss, ww, score };
      }
      if (top) {
        const [x, z] = at(top.ss, top.ww);
        if (top.wj > top.wi) put(1, x, z, nx, nz, L / 2, 1.5); else put(1, x, z, tx, tz, L / 2, 1.5);
        mark(top.i, top.j, top.i + top.wi, top.j + top.wj, 0);
      }
    }
    // ---- a woodpile along the long wall of a shed, on its side towards the house; else on the back wall of the house
    if (rnd(sid, 14) < 0.72) {
      const walls = [];
      for (const o of sheds) { if (o.rec[0] === 14 || o.rec[0] === 12) continue; const q = obb(o.r); if (q && q.a > 1.1) walls.push({ q, r: o.r }); }
      walls.push({ q: ob, r: h.r });
      let done = false;
      for (const { q, r } of walls) {
        if (done) break;
        const vx = -q.uz, vz = q.ux, mine = r === h.r;
        // the side of the shed that looks at the house; the back of the house (away from the street)
        const sides = [1, -1].map(sg => ({ sg, k: mine ? -(vx * nx + vz * nz) * sg : Math.hypot(q.cx + vx * q.b * sg - cx, q.cz + vz * q.b * sg - cz) })).sort((p, m) => p.k - m.k);
        for (const { sg } of sides) {
          const half = Math.min(q.a - 0.4, 1 + 1.4 * rnd(sid, 15)), dep = 0.35, off = q.b + 0.06 + dep;
          if (half < 0.8) break;
          const ox = q.cx + vx * off * sg, oz = q.cz + vz * off * sg;
          // the pile on the house's open land, a strip of 0.9 m clear before it
          let good = crown(ox, oz, 0) > half + 0.6 || crown(ox, oz, 0) > 0.8;
          for (let k = -1; good && k <= 1; k += 0.25) for (const e of [-dep * 0.6, dep * 0.6, dep + 0.5, dep + 0.9]) {
            const x = ox + q.ux * half * k + vx * sg * e, z = oz + q.uz * half * k + vz * sg * e, c = cell(x, z);
            if (c < 0 || !own[c] || used[c] || inBuilding(x, z) || sidewalk(x, z, 0.3) || colDist(x, z, 1, r) < (e > dep ? 0.45 : 0.08)) { good = false; break; }
          }
          if (!good) continue;
          put(2, ox, oz, q.ux * sg, q.uz * sg, half, dep);
          for (let k = -1; k <= 1; k += 0.25) for (const e of [0, dep + 0.6]) { const c = cell(ox + q.ux * half * k + vx * sg * e, oz + q.uz * half * k + vz * sg * e); if (c >= 0) used[c] = 1; }
          done = true; break;
        }
      }
    }
    // ---- a clothesline: two posts 4.4–5.2 m apart, a clear strip under it, a few metres from the house
    if (rnd(sid, 16) < 0.42) {
      const fit = sums(c => ok[c] && !used[c] && dTree[c] >= 0 && dCol[c] >= 0.5);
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
    // ---- a rain barrel at a corner of the house, the back corners first
    if (rnd(sid, 18) < 0.55) {
      const n = h.r.length >> 1, corners = [];
      for (let k = 0; k < n; k++) {
        const p = (k + n - 1) % n, q = (k + 1) % n, x = h.r[2 * k], z = h.r[2 * k + 1];
        const ax = x - h.r[2 * p], az = z - h.r[2 * p + 1], bx = h.r[2 * q] - x, bz = h.r[2 * q + 1] - z, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (la < 1.5 || lb < 1.5) continue;
        let ox = ax / la - bx / lb, oz = az / la - bz / lb; const lo = Math.hypot(ox, oz); if (lo < 0.5) continue; ox /= lo; oz /= lo;   // the outward bisector
        const x2 = x + ox * 0.62, z2 = z + oz * 0.62;
        if (!pip(x2, z2, h.r)) corners.push({ x: x2, z: z2, w: (x - cx) * nx + (z - cz) * nz });
      }
      corners.sort((p, q) => q.w - p.w);
      for (const k of corners) {
        const c = cell(k.x, k.z);
        if (c < 0 || !own[c] || used[c] || dMain[c] < 1.5 || inBuilding(k.x, k.z) || sidewalk(k.x, k.z, 0.4) || colDist(k.x, k.z, 1.5, h.r) < 0.95 || crown(k.x, k.z, 0) < 0.8) continue;
        if (entries.some(([ex, ez]) => Math.hypot(k.x - ex, k.z - ez) < 2.6)) continue;
        put(4, k.x, k.z, 1, 0, 0.3, 0.3); used[c] = 1; break;
      }
    }
    // ---- a dog kennel near the house, its door towards the street
    if (rnd(sid, 19) < 0.22) {
      const fit = sums(c => ok[c] && !used[c] && dCol[c] >= 0.6 && dOwn[c] >= 1.4 && dOwn[c] <= 6);
      let top = null;
      for (let j = 0; j + 2 <= NJ; j++) for (let i = 0; i + 2 <= NI; i++) {
        if (!fit(i, j, i + 2, j + 2)) continue;
        const score = -Math.abs(W0 + j + 1 - (w0 + w1) / 2) + 2 * rnd(sid * 31 + i, j);
        if (!top || score > top.score) top = { i, j, score };
      }
      if (top) { const [x, z] = at(S0 + top.i + 1, W0 + top.j + 1); put(5, x, z, -nx, -nz, 0.5, 0.42); mark(top.i, top.j, top.i + 2, top.j + 2, 0); }
    }
    // ---- a compost box at the far end of the garden
    if (garden && rnd(sid, 20) < 0.4) {
      const { i0, j0, i1, j1 } = garden, im = Math.floor((i0 + i1) / 2) - 1;
      for (const [i, j] of [[im, j1 + 1], [i1 + 1, j1 - 2], [i0 - 3, j1 - 2]]) {
        if (i < 0 || j < 0 || i + 2 > NI || j + 2 > NJ) continue;
        let good = true;
        for (let b = j; b < j + 2; b++) for (let a = i; a < i + 2; a++) {
          const c = b * NI + a, margin = a >= i0 - 1 && a < i1 + 1 && b >= j0 - 1 && b < j1 + 1;   // the garden's own margin is fine
          if (!ok[c] || (used[c] && !margin) || dCol[c] < 0.55) good = false;
        }
        if (!good) continue;
        const [x, z] = at(S0 + i + 1, W0 + j + 1); put(6, x, z, tx, tz, 0.55, 0.55); mark(i, j, i + 2, j + 2, 0); break;
      }
    }
  }
  return { items, stats };
}
