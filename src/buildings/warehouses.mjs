/* ---------- the warehouses: hollow halls the game walks, drives and shoots in ----------
   One plan for the page and for the game server. A one-storey industrial building of the data (style 6: the
   warehouses, workshops, depots and hangars of the cadastre and of OSM) that is tall enough and simple enough is not a
   solid box but a hall: walls WALL_T thick round an open floor, a roof over it, gates and a door cut through the walls,
   and racks, crate stacks and pallets inside for cover. The page draws it (src/buildings/warehouse-draw.js) and the
   server (server/world.mjs) asks the same plan, so a bullet, a grenade, a body and a bot pass the gate and stop at the
   wall, the ceiling and the crates alike online and in the training game.

   The physics: a hall keeps its outline in BLD (the minimap, the roof walk, the fences round it) and carries wh, the open
   parts: the room (the inner ring of the walls) open below its ceiling, the openings of the gates and doors open below
   their lintel, and the props in the room solid up to their tops. buildingAt (src/world/data.js, server/world.mjs) asks
   whAt for a point inside such an outline. Heights in wh are absolute: the level the hall stands at (groundRef) plus
   the heights of the plan. A query without a height (y == null) is a standing body on the floor. */

const WALL_T = 0.4;                         // the walls: metres of brick, concrete or sandwich panels
const GATE = { w: 4.6, h: 4.2 }, DOOR = { w: 1.4, h: 2.3 };
const CEIL = 0.35;                          // the roof's slab over the room: the room is open up to top − CEIL
// the cadastre ids a landmark draws in its own way (the page drops or claims the house): never hollowed
const SKIP = new Set([181, 266, 655, 976, 1463, 1719, 1892, 2373, 4119, 4697, 9075, 9077, 17989, 26045]);   // the fortress, landmarks, schools, shops, car services

function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
const rnd = (i, k) => hash(i * 7919 + k * 104729 + 31);
function area2(r) { let s = 0; const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) s += r[2 * j] * r[2 * i + 1] - r[2 * i] * r[2 * j + 1]; return s / 2; }
function pip(x, z, r) { let c = false; const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function edgeN(r, i) { const n = r.length >> 1, j = (i + 1) % n; const dx = r[2 * j] - r[2 * i], dz = r[2 * j + 1] - r[2 * i + 1]; const L = Math.hypot(dx, dz) || 1; return [dz / L, -dx / L, L]; }
function offsetRing(r, d) {
  const n = r.length >> 1, o = new Array(r.length);
  for (let i = 0; i < n; i++) {
    const a = edgeN(r, (i - 1 + n) % n), b = edgeN(r, i), den = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]);
    o[2 * i] = r[2 * i] + (a[0] + b[0]) * d / den; o[2 * i + 1] = r[2 * i + 1] + (a[1] + b[1]) * d / den;
  }
  return o;
}
function insetOk(r, q) {
  const n = r.length >> 1; if (Math.abs(area2(q)) < 2 || Math.sign(area2(q)) !== Math.sign(area2(r))) return false;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = r[2 * j] - r[2 * i], az = r[2 * j + 1] - r[2 * i + 1], bx = q[2 * j] - q[2 * i], bz = q[2 * j + 1] - q[2 * i + 1];
    if (ax * bx + az * bz <= 0.2 * (ax * ax + az * az)) return false;
    if (!pip(q[2 * i], q[2 * i + 1], r)) return false;
  }
  return true;
}
function obb(r) {
  const n = r.length >> 1; let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let dx = r[2 * j] - r[2 * i], dz = r[2 * j + 1] - r[2 * i + 1]; const l = Math.hypot(dx, dz); if (l < 0.4) continue; dx /= l; dz /= l;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let k = 0; k < n; k++) { const u = r[2 * k] * dx + r[2 * k + 1] * dz, v = -r[2 * k] * dz + r[2 * k + 1] * dx; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) best = { A, dx, dz, u0, u1, v0, v1 };
  }
  if (!best) return null;
  const { dx, dz, u0, u1, v0, v1 } = best, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  let a = (u1 - u0) / 2, b = (v1 - v0) / 2, ux = dx, uz = dz;
  if (b > a) { const t = a; a = b; b = t; ux = -dz; uz = dx; }
  return { cx: cu * dx - cv * dz, cz: cu * dz + cv * dx, ux, uz, a, b, fill: Math.abs(area2(r)) / best.A };
}
// the shortest way from (x, z) to the edges of r
function edgeDist(r, x, z) {
  let d = 1e9; const n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = r[2 * j], az = r[2 * j + 1], dx = r[2 * i] - ax, dz = r[2 * i + 1] - az, l2 = dx * dx + dz * dz;
    let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return d;
}
const rect = (cx, cz, ux, uz, ha, hb) => { const vx = -uz, vz = ux, o = []; for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o.push(cx + ux * su * ha + vx * sv * hb, cz + uz * su * ha + vz * sv * hb); return o; };
const bboxOf = r => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } return [x0, z0, x1, z1]; };

// the openings on the edge (x1, z1)–(x2, z2) of a ring: [{ s0, s1, top }] along it, sorted; in: the inner ring (the
// openings stand WALL_T in from the outer face there, or as thick as the door says: d.t)
function edgeGaps(doors, x1, z1, x2, z2, L, fy, inner = false) {
  if (!doors || L < 0.5) return null; const tx = (x2 - x1) / L, tz = (z2 - z1) / L, out = [];
  for (const d of doors) {
    const k = inner ? d.t ?? WALL_T : 0, cx = d.x - d.nx * k, cz = d.z - d.nz * k;
    if (Math.abs(tx * d.tx + tz * d.tz) < 0.98) continue;
    const s = (cx - x1) * tx + (cz - z1) * tz, off = Math.abs(-(cx - x1) * tz + (cz - z1) * tx); if (off > 0.15 || s < 0 || s > L) continue;
    out.push({ s0: Math.max(0, s - d.w / 2), s1: Math.min(L, s + d.w / 2), top: fy + d.ht });
  }
  return out.length ? out.sort((a, b) => a.s0 - b.s0) : null;
}
// the parts of [0, L] between the gaps
function solidParts(gaps, L) { const out = []; let s = 0; for (const g of gaps) { if (g.s0 > s + 0.01) out.push([s, g.s0]); s = Math.max(s, g.s1); } if (L > s + 0.01) out.push([s, L]); return out; }

/* the walls of a hall as segments [x1, z1, x2, z2]: the outer and the inner face open at the openings, and the jambs
   between them (the page's walking collision, the server's margin for the bots) */
function hallWalls(plan) {
  const out = [];
  for (const [r, inner] of [[plan.outer, false], [plan.inner, true]]) {
    const n = r.length >> 1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1], L = Math.hypot(x2 - x1, z2 - z1); if (L < 1e-3) continue;
      const g = edgeGaps(plan.doors, x1, z1, x2, z2, L, 0, inner), tx = (x2 - x1) / L, tz = (z2 - z1) / L;
      for (const [s0, s1] of g ? solidParts(g, L) : [[0, L]]) out.push([x1 + tx * s0, z1 + tz * s0, x1 + tx * s1, z1 + tz * s1]);
    }
  }
  for (const d of plan.doors) for (const s of [-1, 1]) { const x = d.x + d.tx * s * d.w / 2, z = d.z + d.tz * s * d.w / 2; out.push([x, z, x - d.nx * (d.t ?? WALL_T), z - d.nz * (d.t ?? WALL_T)]); }
  return out;
}

/* The halls of the data: id → plan { outer, inner, h, doors, props }. B: the building records of citydata.js (C.b),
   dec: their ring decoder, holesOf(id, rings): the footprint holes (passage-holes.mjs) — a house with a courtyard or a
   passage stays as it is. The outline is turned so its area is positive (edgeN then faces out), as the page turns it.
   An opening is cut only where the ground in front of it is free of other houses; props stay clear of the walls and
   of the way in from every opening. */
/* the footprints of all the houses of the data in a 60 m grid: other(self, x, z) — the point stands in a house that is
   not self (an opening is cut only where the ground in front of it is free). Shared by the halls and the houses
   (src/buildings/houses.mjs) */
function footprints(B, dec) {
  const all = [], grid = new Map(), key = (i, j) => (i + 2000) * 4096 + j + 2000;
  for (let id = 0; id < B.length; id++) {
    const rec = B[id]; if (!rec) continue; const r0 = rec[7]; if (!r0 || r0.length < 6) continue;
    const r = Array.from(dec(r0)), bb = bboxOf(r); all[id] = { r, bb };
    for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = key(i, j); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(id); }
  }
  const other = (self, x, z) => { for (const id of grid.get(key(Math.floor(x / 60), Math.floor(z / 60))) || []) { if (id === self) continue; const o = all[id], bb = o.bb; if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, o.r)) return true; } return false; };
  return { all, other };
}
function warehousePlans(B, dec, holesOf, fp = footprints(B, dec)) {
  const { all, other } = fp;
  const plans = new Map();
  for (let id = 0; id < B.length; id++) {
    const rec = B[id]; if (!rec || rec[0] !== 6 || (rec[6] & 4) || rec[5] !== 1 || rec[2] !== 0 || SKIP.has(id)) continue;
    const h = rec[1] / 10; if (h < 4.2 || h > 20) continue;
    const rings = []; for (let k = 7; k < rec.length; k++) if (rec[k] && rec[k].length >= 6) rings.push(dec(rec[k]));
    if (rings.length !== 1 || holesOf(id, rings).length) continue;
    let outer = all[id].r.slice(); if (area2(outer) < 0) { const n = outer.length >> 1, o = []; for (let i = n - 1; i >= 0; i--) o.push(outer[2 * i], outer[2 * i + 1]); outer = o; }
    const A = area2(outer); if (A < 100 || A > 6000) continue;
    const inner = offsetRing(outer, -WALL_T); if (!insetOk(outer, inner)) continue;
    const ob = obb(inner); if (!ob || ob.b < 2.6) continue;
    // the openings: a gate in the longest wall that has room for it and free ground before it, a door (a second gate in
    // a big hall) in another wall, the farther round the better
    const n = outer.length >> 1, edges = [];
    for (let i = 0; i < n; i++) { const [nx, nz, L] = edgeN(outer, i); edges.push({ i, nx, nz, L }); }
    edges.sort((p, q) => q.L - p.L);
    const doors = [];
    const tryOpen = (e, W, H, gate, k) => {
      if (e.L < W + 2.6) return false;
      const x1 = outer[2 * e.i], z1 = outer[2 * e.i + 1], tx = -e.nz, tz = e.nx, room = e.L - W - 2.4;
      const s = e.L / 2 + (rnd(id, k) - 0.5) * room * 0.7, x = x1 + tx * s, z = z1 + tz * s;
      for (const [a, d] of [[0, 1.2], [0, 3.5], [-W / 2, 1.2], [W / 2, 1.2]]) if (other(id, x + tx * a + e.nx * d, z + tz * a + e.nz * d) || pip(x + tx * a + e.nx * d, z + tz * a + e.nz * d, outer)) return false;
      for (const a of [-W / 2 - 0.3, 0, W / 2 + 0.3]) if (!pip(x + tx * a - e.nx * (WALL_T + 0.8), z + tz * a - e.nz * (WALL_T + 0.8), inner)) return false;
      if (doors.some(d => Math.hypot(d.x - x, d.z - z) < (d.w + W) / 2 + 3)) return false;
      doors.push({ x, z, tx, tz, nx: e.nx, nz: e.nz, w: W, ht: Math.min(H, h - 1.3), gate, edge: e.i }); return true;
    };
    const gh = Math.min(GATE.h, h - 1.3);
    for (const e of edges) if (tryOpen(e, GATE.w, gh, true, 1)) break;
    if (!doors.length) for (const e of edges) if (tryOpen(e, DOOR.w, DOOR.h, false, 1)) break;
    if (!doors.length) continue;
    const d0 = doors[0], rest = edges.filter(e => e.i !== d0.edge).sort((p, q) => (p.nx * d0.nx + p.nz * d0.nz) - (q.nx * d0.nx + q.nz * d0.nz));
    const big = A > 1500;
    for (const e of rest) if (tryOpen(e, big ? GATE.w : DOOR.w, big ? gh : DOOR.h, big, 2)) break;
    // the props: rows of racks along the long side with aisles between, some slots crate stacks or pallets; none by a wall
    // or in the way in from an opening
    const props = [], ceil = h - CEIL, ux = ob.ux, uz = ob.uz, vx = -uz, vz = ux;
    const clear = (cx, cz, ha, hb) => {
      const q = rect(cx, cz, ux, uz, ha + 0.9, hb + 0.9);
      for (let k = 0; k < 8; k += 2) if (!pip(q[k], q[k + 1], inner)) return false;
      if (!pip(cx, cz, inner) || edgeDist(inner, cx, cz) < Math.min(ha, hb) + 0.9) return false;
      for (const d of doors) { const ix = d.x - d.nx * (WALL_T + 1.5), iz = d.z - d.nz * (WALL_T + 1.5); if (Math.hypot(cx - ix, cz - iz) < d.w / 2 + 3.2 + Math.max(ha, hb)) return false; }
      return true;
    };
    const rows = Math.max(1, Math.floor((2 * ob.b + 0.8) / 4.2)), cols = Math.max(1, Math.floor((2 * ob.a - 0.4) / 7.2));
    for (let rI = 0; rI < rows && props.length < 40; rI++) {
      const v = (rI - (rows - 1) / 2) * 4.2;
      for (let cI = 0; cI < cols && props.length < 40; cI++) {
        const u = (cI - (cols - 1) / 2) * 7.2;
        const r = rnd(id * 131 + rI, Math.round(u * 3) + 500), cx = ob.cx + ux * u + vx * v, cz = ob.cz + uz * u + vz * v;
        if (r < 0.55 && ceil >= 3.4) { if (clear(cx, cz, 2.4, 0.5)) props.push({ cx, cz, ux, uz, ha: 2.4, hb: 0.5, ht: Math.min(ceil - 0.6, 2.4 + rnd(id, rI + 70) * 0.8), kind: 0 }); }
        else if (r < 0.85) {   // a stack of crates, two side by side or one
          const s = 0.6 + rnd(id + rI, Math.round(u) + 90) * 0.2, ht = 1.1 + Math.floor(rnd(id + rI, Math.round(u) + 91) * 3) * 0.55;
          for (const du of r < 0.7 ? [-1.1, 1.1] : [0]) { const px = cx + ux * du, pz = cz + uz * du; if (clear(px, pz, s, s)) props.push({ cx: px, cz: pz, ux, uz, ha: s, hb: s, ht, kind: 1 }); }
        } else if (clear(cx, cz, 1.6, 0.6)) props.push({ cx, cz, ux, uz, ha: 1.6, hb: 0.6, ht: 1.1, kind: 2 });   // pallets of sacks, waist high
      }
    }
    if (!props.length && clear(ob.cx, ob.cz, 0.7, 0.7)) props.push({ cx: ob.cx, cz: ob.cz, ux, uz, ha: 0.7, hb: 0.7, ht: 1.1, kind: 1 });
    plans.set(id, { id, outer, inner, h, doors, props });
  }
  return plans;
}

/* The open parts of a hall for buildingAt: groundRef — the absolute level of its floor, h — the height of its walls
   (the page's drawn one, the server's cadastre one), top — the absolute top of the walls. The physics of a prop is a
   small building of its own (prop: no roof margin in the line of fire, server/physics.mjs). */
function whOpen(plan, groundRef, h, gb = groundRef) {   // gb: the level the walls of a shop and its glass are counted from
  const top = gb + h, rooms = [plan.inner], ceil = plan.shop ? Math.min(groundRef + plan.ceil, top - 0.45) : groundRef + (plan.ceil ?? h - CEIL), ib = bboxOf(plan.inner);
  const slot = (x, z, tx, tz, nx, nz, s0, s1, out) => { const r = []; for (const [a, b] of [[s0, 0.3], [s1, 0.3], [s1, -out], [s0, -out]]) r.push(x + tx * a + nx * b, z + tz * a + nz * b); return { r, bb: bboxOf(r) }; };
  const doors = plan.doors.map(d => ({ ...slot(d.x, d.z, d.tx, d.tz, d.nx, d.nz, -d.w / 2, d.w / 2, (d.t ?? WALL_T) + 0.3), y: groundRef + d.ht }));
  for (const w of plan.wins || []) doors.push({ ...slot(w.x1, w.z1, w.tx, w.tz, w.nx, w.nz, w.s0, w.s1, (w.t ?? WALL_T) + 0.3), y0: gb + w.y0, y: gb + w.y1 });
  const props = plan.props.map(p => { const ring = rect(p.cx, p.cz, p.ux, p.uz, p.ha, p.hb); return { ring, bb: bboxOf(ring), top: p.ht, y: groundRef + p.ht, y0: p.y0 ? groundRef + p.y0 : undefined, kind: p.kind === 0 ? 6 : 5, prop: true, base: 0 }; });
  return { inner: plan.inner, ib, rooms, ceil, doors, props, near: plan.shop && nearLists([props]), slabs: plan.shop ? [{ y0: -1e3, y: groundRef, slab: true }] : undefined, top, floor: groundRef };   // the floor of a shop is solid: a grenade lies on it, a bullet does not go in under it
}
// the things of each storey by squares of 4 m: a shopping centre holds hundreds, the arches of an arsenal are hundreds of pieces
function nearLists(pf) {
  return pf.map(list => { const m = new Map(); for (const p of list) for (let i = Math.floor(p.bb[0] / 4); i <= Math.floor(p.bb[2] / 4); i++) for (let j = Math.floor(p.bb[1] / 4); j <= Math.floor(p.bb[3] / 4); j++) { const k = i * 65536 + j; let l = m.get(k); if (!l) m.set(k, l = []); l.push(p); } return m; });
}
/* a point (x, z) inside the outline of the hall b at the height y (absolute; null: a body standing on the floor): the
   prop that stands there, the hall itself where it is solid (the walls, the roof over the room), or null where it is open */
const NONE = [];
/* The storey a height h over the floor lies in: storeys of one height (w.fh), or each of its own (w.lv: the level of the
   floor of each; the hotel of src/landmarks/latgola-plan.mjs). w: a wh or a plan */
function storeyOf(w, h, n = w.lv ? w.lv.length : w.pf ? w.pf.length : w.floors) {
  let k; if (w.lv) { k = 0; while (k + 1 < n && h >= w.lv[k + 1]) k++; } else k = Math.floor(h / w.fh);
  return Math.max(0, Math.min(n - 1, k));
}
// whether the slab s lies over or under (x, z): over all the room, or its own outline (s.ring), less its holes
const slabAt = (s, x, z) => (!s.ring || x >= s.bb[0] && x <= s.bb[2] && z >= s.bb[1] && z <= s.bb[3] && pip(x, z, s.ring)) && !(s.holes && s.holes.some(h => pip(x, z, h)));
const SILL = 0.4;   // m: as high as a body steps up without a jump (STEP_UP of the page)
function whAt(b, x, z, y) {
  const w = b.wh, ib = w.ib, low = w.floor + 0.5; if (w.at) return w.at(b, x, z, y);   // a house that knows itself what is solid in it (src/unity/plan.mjs)
  if (x >= ib[0] && x <= ib[2] && z >= ib[1] && z <= ib[3] && pip(x, z, w.inner)) {
    // y0: the underside of a thing on an upper storey of a house (src/buildings/houses.mjs) — a body on the ground floor
    // (y null) is not stopped by it, nor by one no higher than SILL over the floor: the sill of a door, a step
    const st = w.pf && y != null ? storeyOf(w, y - w.floor) : 0, list = w.near ? w.near[st].get(Math.floor(x / 4) * 65536 + Math.floor(z / 4)) || NONE : w.pf ? w.pf[st] : w.props;   // a home: the things of the storey of y
    for (const p of list) { const bb = p.bb; if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && (y == null ? !(p.y0 > low) && !(p.top <= SILL) : y < p.y && !(y < p.y0)) && pip(x, z, p.ring)) return p; }
    if (w.ramps) for (const r of w.ramps) { const bb = r.bb; if (x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, r.ring)) { const ry = rampY(r, x, z); if (y == null ? !(r.y0 > low) && !r.entry : y < ry && y >= (r.th ? ry - r.th : r.y0 - 0.05)) return { ...r, y: ry }; } }   // th: a flight as thick as that, one walks under it
    if (y != null && w.slabs) for (const s of w.slabs) if (y < s.y && y >= s.y0 && slabAt(s, x, z)) return s;
    return y == null || y < w.ceil && !(w.vault && w.vault(x, z, y - w.floor)) ? null : b;   // (a hall of an arsenal: the masonry over its vault)
  }
  // the openings: a door is open below its lintel; a window (y0: its sill) only between its sill and its head, and never
  // for a body standing (y null)
  for (const d of w.doors) if ((y == null ? d.y0 == null : y < d.y && !(y < d.y0)) && (!d.bb || (x >= d.bb[0] && x <= d.bb[2] && z >= d.bb[1] && z <= d.bb[3])) && pip(x, z, d.r)) return null;
  return b;
}
// the height of the flight of stairs r at (x, z): from y0 at its foot up to y1 at its head along (ux, uz)
function rampY(r, x, z) { const t = ((x - r.cx) * r.ux + (z - r.cz) * r.uz) / (2 * r.ha) + 0.5; return r.y0 + (r.y1 - r.y0) * Math.max(0, Math.min(1, t)); }

// A canopy on posts (style 12) of height h whose drawing stands at the level gb: its plate, y0 … y (absolute). buildingAt
// (src/world/data.js, server/world.mjs) leaves everything under y0 open; base: its underside over its own ground.
// CANOPY_SKIP: the canopies a landmark draws in its own way (those of the filling stations: FUEL_DROP of
// src/landmarks/fuel-plan.mjs): the page has no plate there, nor the server.
const CANOPY_SKIP = new Set([4668, 7157]);
const canopyPlate = (h, gb) => ({ base: h - 0.25, y0: gb + h - 0.25, y: gb + h });

// Level a walkable interior above the highest ground on the ring and a 3 m
// grid inside. A house stands on its plinth, a warehouse on a thin slab.
function floorLevel(plan, gb, ground) {
  if (plan.floor != null) return plan.floor;   // measured (src/fortress/hall-plans.mjs)
  const floor = plan.low && ground ? -Infinity : gb + (plan.yb ?? 0.06);   // low: on the ground inside, however high the hill behind the house
  if (!ground || plan.ser) return floor;
  const r = plan.inner, [x0, z0, x1, z1] = bboxOf(r);
  let hi = -Infinity;
  for (let i = 0; i < r.length; i += 2) hi = Math.max(hi, ground(r[i], r[i + 1]));
  for (let x = x0 + 1.5; x < x1; x += 3) for (let z = z0 + 1.5; z < z1; z += 3) if (pip(x, z, r)) hi = Math.max(hi, ground(x, z));
  return Math.max(hi + 0.03, floor);
}

export { CANOPY_SKIP, CEIL, WALL_T, area2, bboxOf, canopyPlate, edgeDist, edgeGaps, edgeN, floorLevel, footprints, hallWalls, hash, insetOk, nearLists, obb, offsetRing, pip, rampY, rect, slabAt, solidParts, storeyOf, warehousePlans, whAt, whOpen };
