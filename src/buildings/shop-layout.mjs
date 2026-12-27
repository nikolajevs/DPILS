/* ---------- what stands in the shops ----------
   Lays out a hall of shops-plan.mjs, alike for the page (src/buildings/shop-draw.js draws it) and for the game server.
   A supermarket (layoutMarket) is laid out from its entrance inwards, the way the chains do it: the lobby with the
   trolleys, the row of tills, fruit and vegetables first, long gondolas that run away from the entrance, chests with
   frozen food, cold cabinets, the bakery and the counters round the walls, the store room behind a partition at the
   loading gate. A shopping centre (layoutMall) is laid out along its streets: shops of different trades on both sides,
   open to the street under their signs.

   Nothing stands within LANE of the line of a lane (the way a car takes through the building), nor in the way in from a door.

   A thing: { cx, cz, ux, uz, ha, hb, y0, ht, kind, c }: an upright box, ha along (ux, uz), hb across it, from y0 to ht over
   the floor; it is looked at from the side (−uz, ux), a gondola from both; c: which goods or which look (shop-draw.js).
   zones: [{ kind, c, … }] the parts of the hall with a floor, a sign or a light of their own; they stop nobody. */
import { area2, bboxOf, edgeDist, hash, pip } from './warehouses.mjs';

const LANE = 2.45;   // metres on either side of the line of a lane
const KIND = { gondola: 0, till: 2, wall: 3, header: 4, column: 5, fridge: 6, freezer: 7, produce: 8, counter: 9, bakery: 10, pallet: 11, rack: 12, shelf: 13, trolleys: 14, self: 15, rail: 16, table: 17, dummy: 18, bed: 19, sofa: 20, desk: 21, show: 22, bench: 23, plant: 24, cafe: 25, kiosk: 26, flowers: 27, gate: 28, wine: 29, stand: 30, high: 31 };
// the trades of a shopping centre: what stands in the middle, along the walls, the look (shop-draw.js SIGNS)
const TRADES = ['fashion', 'shoes', 'tech', 'home', 'toys', 'pharmacy', 'cafe', 'books', 'sport', 'beauty', 'pets', 'phones'];

const dot = (ax, az, bx, bz) => ax * bx + az * bz;
// two upright boxes seen from above, one of them g wider all round, touch
function touch(p, q, g) {
  const dx = q.cx - p.cx, dz = q.cz - p.cz, r = Math.hypot(p.ha, p.hb) + Math.hypot(q.ha, q.hb) + g * 1.5; if (dx * dx + dz * dz > r * r) return false;
  const ax = [[p.ux, p.uz], [-p.uz, p.ux], [q.ux, q.uz], [-q.uz, q.ux]];
  for (const [x, z] of ax) {
    const a = (p.ha + g) * Math.abs(dot(p.ux, p.uz, x, z)) + (p.hb + g) * Math.abs(dot(-p.uz, p.ux, x, z)), b = q.ha * Math.abs(dot(q.ux, q.uz, x, z)) + q.hb * Math.abs(dot(-q.uz, q.ux, x, z));
    if (Math.abs(dot(dx, dz, x, z)) >= a + b) return false;
  }
  return true;
}
const strip = (a, b, w) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { cx: (a[0] + b[0]) / 2, cz: (a[1] + b[1]) / 2, ux: (b[0] - a[0]) / L, uz: (b[1] - a[1]) / L, ha: L / 2, hb: w }; };

/* The floor of a hall: takes a thing where there is room for it */
class Floor {
  constructor({ id, inner, doors, lanes, ceil }) {
    Object.assign(this, { id, inner, ceil, props: [], zones: [], n: 0 }); this.grid = new Map(); this.big = [];
    this.ways = lanes.flatMap(l => l.slice(1).map((b, i) => strip(l[i], b, LANE)));   // the lanes, and the way in from every door
    for (const l of lanes) for (let i = 1; i + 1 < l.length; i++) this.ways.push({ cx: l[i][0], cz: l[i][1], ux: 1, uz: 0, ha: LANE + 0.9, hb: LANE + 0.9 });   // room to turn
    this.ways.push(...doors.map(d => ({ cx: d.x - d.nx * 1.9, cz: d.z - d.nz * 1.9, ux: d.tx, uz: d.tz, ha: d.w / 2 + 0.3, hb: 1.9 })));
  }
  r(k) { return hash(this.id * 7919 + this.n * 104729 + k * 31 + 5); }
  cells(p) { const r = Math.hypot(p.ha, p.hb), out = []; for (let i = Math.floor((p.cx - r) / 8); i <= Math.floor((p.cx + r) / 8); i++) for (let j = Math.floor((p.cz - r) / 8); j <= Math.floor((p.cz + r) / 8); j++) out.push(i * 65536 + j); return out; }
  inside(p, m = 0.02) {   // all of it on the floor of the hall
    const nx = -p.uz, nz = p.ux, na = Math.max(1, Math.ceil(p.ha / 0.8));
    for (let i = -na; i <= na; i++) for (const s of [-1, 1]) { const a = (p.ha + m) * i / na, b = (p.hb + m) * s; if (!pip(p.cx + p.ux * a + nx * b, p.cz + p.uz * a + nz * b, this.inner)) return false; }
    return true;
  }
  free(p, gap, m) {
    if (!this.inside(p, m)) return false;
    for (const w of this.ways) if (touch(p, w, 0)) return false;
    const seen = new Set(); for (const k of this.cells({ ...p, ha: p.ha + gap, hb: p.hb + gap })) for (const q of this.grid.get(k) || []) if (!seen.has(q)) { seen.add(q); if (!(q.y0 > 2) && touch(p, q, gap)) return false; }
    return true;
  }
  add(p) { this.n++; this.props.push(p); for (const k of this.cells(p)) { let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(p); } return p; }
  // gap: the way left round it; m: how far it keeps from the walls
  put(cx, cz, ux, uz, ha, hb, ht, kind, c = 0, gap = 1.3, m = gap) { const p = { cx, cz, ux, uz, ha, hb, y0: 0, ht: Math.min(ht, this.ceil - 0.25), kind, c }; if (!this.free(p, gap, m)) return null; return this.add(p); }
}

/* Things in a row along the wall from A to B (the floor on the left of the way, as an edge of the inner ring goes): of the
   length len each, dep deep, as many as go in one after another; what(i, s): [kind, c, height, depth?] or null for a gap */
function alongWall(F, A, B, len, dep, what, { from = 0, to = Infinity, off = 0.03 } = {}) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, a0 = Math.max(from, 0.1), a1 = Math.min(to, L - 0.1), n = Math.floor((a1 - a0) / len); if (n < 1) return;
  const pad = (a1 - a0 - n * len) / 2; let run = null;
  const flush = () => { if (run) { const q = run; run = null; const p = { cx: A[0] + tx * (q.s0 + q.s1) / 2 - tz * (q.d / 2 + off), cz: A[1] + tz * (q.s0 + q.s1) / 2 + tx * (q.d / 2 + off), ux: tx, uz: tz, ha: (q.s1 - q.s0) / 2, hb: q.d / 2, y0: 0, ht: Math.min(q.h, F.ceil - 0.25), kind: q.k, c: q.c }; F.add(p); } };
  for (let i = 0; i < n; i++) {
    const s0 = a0 + pad + i * len, s1 = s0 + len, w = what(i, (s0 + s1) / 2, n); if (!w) { flush(); continue; }
    const d = w[3] || dep, probe = { cx: A[0] + tx * (s0 + s1) / 2 - tz * (d / 2 + off), cz: A[1] + tz * (s0 + s1) / 2 + tx * (d / 2 + off), ux: tx, uz: tz, ha: len / 2 - 0.02, hb: d / 2 };
    if (!F.free({ ...probe, cx: probe.cx - tz * 0.55, cz: probe.cz + tx * 0.55, hb: d / 2 + 0.5 }, 0, -0.05)) { flush(); continue; }   // and somebody can stand before it
    if (run && run.k === w[0] && run.c === w[1] && run.d === d && run.s1 - run.s0 + len < 8.1) run.s1 = s1; else { flush(); run = { s0, s1, k: w[0], c: w[1], h: w[2], d }; }
  }
  flush();
}
/* A row of gondolas from v0 to v1 along (ux, uz) through at(v): sections of 1.25 m, a way across after every max metres and
   wherever something stands in it */
function row(F, at, ux, uz, v0, v1, hb, ht, c, gap, m, max = 10, across = 2.4) {
  const seg = 1.25, n = Math.floor((v1 - v0) / seg); let a = null, b = 0;
  const flush = () => { if (a != null && b - a > 1.3) { const p = at((a + b) / 2); F.add({ cx: p[0], cz: p[1], ux, uz, ha: (b - a) / 2, hb, y0: 0, ht: Math.min(ht, F.ceil - 0.6), kind: KIND.gondola, c }); } a = null; };
  for (let i = 0, v = v0 + (v1 - v0 - n * seg) / 2; v + seg <= v1 + 1e-6 && i < 200; i++) {
    const p = at(v + seg / 2), on = F.free({ cx: p[0], cz: p[1], ux, uz, ha: seg / 2 - 0.01, hb }, gap, m);
    if (on) { if (a == null) a = v; b = v + seg; } else flush();
    v += seg; if (a != null && b - a >= max - 0.1) { flush(); v += across; }
  }
  flush();
}
const edges = r => { const n = r.length >> 1, E = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; E.push([[r[2 * i], r[2 * i + 1]], [r[2 * j], r[2 * j + 1]]]); } return E; };

/* ---- a supermarket ---- */
function layoutMarket(H) {
  const F = new Floor(H), { inner, doors, lanes, ceil } = H, A = Math.abs(area2(inner)), D = doors[0], nx = -D.nx, nz = -D.nz, tx = D.tx, tz = D.tz, K = KIND;
  const at = (u, v) => [D.x + tx * u + nx * v, D.z + tz * u + nz * v], uv = (x, z) => [dot(x - D.x, z - D.z, tx, tz), dot(x - D.x, z - D.z, nx, nz)];
  let u0 = 1e9, u1 = -1e9, v1 = 0; for (let i = 0; i < inner.length; i += 2) { const [u, v] = uv(inner[i], inner[i + 1]); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v1 = Math.max(v1, v); }
  const small = A < 700, lobby = small ? 3.4 : A < 1500 ? 4.6 : 6, tillAt = lobby + 1.7, sales = tillAt + (small ? 3.2 : 4.4), gate = doors.find(d => d.gate && d !== D), side = u1 > -u0 ? 1 : -1;
  // the store room: a partition across the hall before the gate, where the gate is opposite and the hall is deep enough
  let end = v1; const deep = gate ? uv(gate.x, gate.z)[1] : v1;
  if (gate && A > 750 && dot(gate.nx, gate.nz, nx, nz) > 0.9 && deep > 30) {
    end = deep - Math.min(10, 4 + deep * 0.09); const y = Math.min(ceil, 3.4), [gu] = uv(...lanes[0].reduce((a, p) => Math.abs(uv(...p)[1] - end) < Math.abs(uv(...a)[1] - end) ? p : a)), w = 2.9;
    const run = (a, b) => { let s = null; for (let u = a; ; u += 0.25) { const on = u <= b + 1e-6 && pip(...at(u, end), inner) && edgeDist(inner, ...at(u, end)) > 0.02; if (on && s == null) s = u; if (!on && s != null) { if (u - 0.25 - s > 0.6) { const e = u - 0.25, c = at((s + e) / 2, end); F.add({ cx: c[0], cz: c[1], ux: -tx, uz: -tz, ha: (e - s) / 2 + 0.05, hb: 0.08, y0: 0, ht: ceil, kind: K.wall, c: 1 }); } s = null; } if (u > b) break; } };
    run(u0 - 1, gu - w); run(gu + w, u1 + 1); { const c = at(gu, end); if (ceil > y + 0.2) F.add({ cx: c[0], cz: c[1], ux: -tx, uz: -tz, ha: w, hb: 0.08, y0: y, ht: ceil, kind: K.header, c: 1 }); }
    F.zones.push({ kind: 'store', at: at(gu, end), v: end });
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) for (const v of deep - end > 8 ? [end + 2.0, deep - 2.4] : [(end + deep) / 2 + 0.4]) { const c = at(gu + s * (LANE + 2.4 + k * 3.9), v); F.put(c[0], c[1], tx, tz, 1.4, 0.55, F.r(k) < 0.55 ? Math.min(ceil - 0.5, 3.1) : 1.5, F.r(k + 3) < 0.6 ? K.rack : K.pallet, 0, 0.6, 0.35); }
  }
  // the lobby: trolleys along the glass, flowers, the bench
  for (const s of [-1, 1]) { const c = at(s * (D.w / 2 + 3.4), 1.15); F.put(c[0], c[1], tx, tz, small ? 1.4 : 2.2, 0.42, 1.05, K.trolleys, 0, 0.4, 0.25); }
  { const c = at(-side * (D.w / 2 + 7.6), 1.4); F.put(c[0], c[1], tx, tz, 1.3, 0.5, 1.3, K.flowers, 0, 0.7, 0.3); }
  // the tills: with the belt on the wide side, those one serves oneself at on the other
  const tills = small ? 2 : Math.min(9, 2 + Math.floor(A / 420));
  for (let k = 0; k < tills; k++) { const c = at(side * (LANE + 1.0 + k * 2.7), tillAt); F.put(c[0], c[1], nx, nz, 1.55, 0.55, 1.35, K.till, k % 9, 0.8, 0.5); }
  for (let k = 0; k < (small ? 2 : 6); k++) { const c = at(-side * (LANE + 0.7 + Math.floor(k / 2) * 2.1), tillAt + (k % 2 ? 1.1 : -1.1)); F.put(c[0], c[1], tx, tz, 0.4, 0.3, 1.55, K.self, 0, 0.6, 0.5); }
  // round the walls: cold cabinets, wine, the bakery and the counters at the far end
  const back = E => { const m = uv((E[0][0] + E[1][0]) / 2, (E[0][1] + E[1][1]) / 2), L = Math.hypot(E[1][0] - E[0][0], E[1][1] - E[0][1]) || 1, out = dot((E[1][1] - E[0][1]) / L, -(E[1][0] - E[0][0]) / L, nx, nz); return { v: m[1], u: m[0], far: out > 0.8, L }; };
  const walls = edges(inner).map(E => ({ E, ...back(E) }));
  if (end < v1) { const w = at(u1 + 1, end - 0.08), e = at(u0 - 1, end - 0.08); walls.push({ E: tx * nz - tz * nx < 0 ? [e, w] : [w, e], v: end, u: 0, far: true, L: u1 - u0 + 2 }); }
  for (const w of walls) {
    const { E, L } = w, right = w.u * side > 0;
    alongWall(F, E[0], E[1], 1.25, 0.85, (i, s, n) => {
      const x = E[0][0] + (E[1][0] - E[0][0]) * s / L, z = E[0][1] + (E[1][1] - E[0][1]) * s / L, [, v] = uv(x, z); if (v < sales - 1 || (v > end + 0.1)) return null;
      if (w.far) return i < n * 0.36 ? [K.counter, 0, 1.35, 1.15] : i < n * 0.66 ? [K.fridge, 1, 2.15] : [K.bakery, 0, 2.2, 1.0];
      return right ? [K.fridge, v < sales + (end - sales) * 0.5 ? 0 : 2, 2.15] : v < sales + (end - sales) * 0.55 ? [K.shelf, 5, 2.1, 0.6] : [K.wine, 0, 2.2, 0.6];
    });
  }
  // the sales floor: rows away from the entrance; what each holds
  const hb = 0.5, pitch = small ? 3.0 : 3.35, ht = Math.min(1.85, ceil - 0.8), last = end - (small ? 3.0 : 3.6), room = last - sales, cross = room > 22 ? 2 : room > 11 ? 1 : 0, block = (room - cross * 3) / (cross + 1);
  for (const s of [-1, 1]) for (let k = 0; k < 16; k++) {
    const u = s * (LANE + hb + 0.05 + k * pitch); if (u > u1 || u < u0) break;
    if (Math.abs(u) > (s === side ? LANE + 2.6 + tills * 2.7 : LANE + (small ? 5 : 8.5))) row(F, v => at(u, v), nx, nz, 2.6, sales - 2.4, hb, ht, (k + 3) % 10, 1.35, 1.6, 99);   // beside the tills
    for (let b = 0; b <= cross; b++) {
      const a = sales + b * (block + 3), kind = s === side && b === 0 && k < 3 ? K.produce : b === cross && s !== side && k < (A < 1500 ? 1 : 3) && !small ? K.freezer : K.gondola, L = kind === K.produce ? 1.5 : 2.5, dep = kind === K.freezer ? 0.85 : 0.75;
      const c = (k * 2 + b + (s > 0 ? 5 : 0)) % 10;
      if (kind === K.gondola) { row(F, v => at(u, v), nx, nz, a, a + block, hb, ht, c, 1.35, 1.6, 99); continue; }
      const step = L + (kind === K.produce ? 1.4 : 0.9), n = Math.floor((block + (step - L) + 1e-6) / step), pad = (block + step - L - n * step) / 2;
      for (let i = 0; i < n; i++) { const m = at(u, a + pad + i * step + L / 2); F.put(m[0], m[1], nx, nz, L / 2, dep, kind === K.freezer ? 0.92 : 1.0, kind, (k + i) % 4, 0.85, 1.3); }
    }
  }
  // the goods of the week on pallets before the rows
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const c = at(s * (LANE + 0.7 + k * pitch), sales - 1.45); F.put(c[0], c[1], tx, tz, 0.55, 0.42, 1.1, K.pallet, 1 + k % 3, 0.75, 1.2); }
  columns(F, at, u0, u1, 4, v1, hb, pitch, A);
  F.zones.push({ kind: 'market', o: [D.x, D.z], t: [tx, tz], n: [nx, nz], u: [u0, u1], till: tillAt, sales, end, side });
  return F;
}
// the columns of a wide hall, in the lines of the rows
function columns(F, at, u0, u1, v0, v1, hb, pitch, A) {
  if (A < 900) return; const m = Math.max(2, Math.round(9.5 / pitch));
  for (const s of [-1, 1]) for (let k = 1; k < 9; k++) for (let v = v0 + 5; v < v1 - 2; v += 9.6) {
    const c = at(s * (LANE + hb + 0.05 + (k * m - 1) * pitch), v), p = { cx: c[0], cz: c[1], ux: 1, uz: 0, ha: 0.21, hb: 0.21, y0: 0, ht: F.ceil, kind: KIND.column, c: 0 };
    const [a] = [at(0, 1)], b = at(0, 0), L = Math.hypot(a[0] - b[0], a[1] - b[1]); p.ux = (a[0] - b[0]) / L; p.uz = (a[1] - b[1]) / L;
    if (F.inside(p, 0.6) && !F.ways.some(w => touch(p, w, 0.1)) && !F.props.some(q => q.kind !== KIND.gondola && touch(p, q, 0.3))) F.add(p);
  }
}

/* ---- a shopping centre: shops on both sides of its streets ---- */
const STREET = 4.3;   // half the width of a street, front to front
function layoutMall(H) {
  const F = new Floor(H), { inner, lanes, ceil, id, anchors = [] } = H, K = KIND, [x0, z0, x1, z1] = bboxOf(inner), NX = Math.ceil(x1 - x0) + 2, NZ = Math.ceil(z1 - z0) + 2, own = new Int16Array(NX * NZ);
  const cell = (x, z) => Math.floor(z - z0) * NX + Math.floor(x - x0), segs = lanes.flatMap(l => l.slice(1).map((b, i) => [l[i], b]));
  const head = Math.min(3.0, ceil - 0.9);   // the height of the fronts under the signs
  const near = (x, z, [a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, dot(x - a[0], z - a[1], dx, dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) if (segs.some(s => near(x0 + i + 0.5, z0 + j + 0.5, s) < STREET - 0.75)) own[j * NX + i] = -1;
  let unit = 0, big = 0;
  for (const [a, b] of segs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
    for (const s of [-1, 1]) {   // the side: n points away from the street
      const nx = -tz * s, nz = tx * s, at = (p, q) => [a[0] + tx * p + nx * q, a[1] + tz * p + nz * q];
      const ray = p => { let q = STREET; for (; q < 46; q += 0.25) { const [x, z] = at(p, q), c = own[cell(x, z)]; if (!pip(x, z, inner)) return [q - 0.25, true]; if (c && !mine.has(c)) return [q - 0.8, false]; } return [q, false]; }, mine = new Set();
      let p = 0.6; while (p < L - 3) {
        if (ray(p + 0.1)[0] < STREET + 3.2) { p += 0.5; continue; }
        let mean = 0, m = 0; for (let k = 1; k < 10; k++) { const r = ray(p + k); if (r[0] > STREET + 3) { mean += r[0] - STREET; m++; } } mean /= m || 1;
        const want = Math.max(8, Math.min(24, mean * 0.75)) * (0.85 + 0.3 * hash(id * 31 + unit * 7 + 3)); let e = p + 1; while (e < L - 0.6 && e - p < want && ray(e)[0] >= STREET + 3) e += 0.5;
        if (L - 0.6 - e < 6 && ray(Math.min(L - 0.7, e + 3))[0] >= STREET + 3) while (e < L - 0.6 && ray(e)[0] >= STREET + 3) e += 0.5;
        if (e - p < 4) { p = e + 0.5; continue; }
        mine.add(++unit); shop(p, e, unit); p = e;
      }
      function shop(p0, p1, no) {
        const W = p1 - p0, rays = []; for (let p = p0 + 0.15; p < p1; p += 0.5) rays.push([p, ...ray(p)]);
        const stop = Math.min(...rays.filter(r => !r[2]).map(r => r[1]), 46), dep = Math.min(stop, Math.max(...rays.map(r => r[1]))) - STREET;
        const wall = (A, B, k = 0) => { const s2 = strip(A, B, 0.075); if (s2.ha > 0.1) F.add({ ...s2, y0: 0, ht: ceil, kind: K.wall, c: k }); };
        const front = [[p0, -1.5], [p1, 1.5]].map(([p, d]) => [1.2, 3, 5].every(q => !pip(...at(p + d, STREET + q), inner)));   // the wall of the house itself is beside it: its windows look into the shop
        for (const [p, last] of [[p0, false], [p1, true]]) { if (front[+last]) continue; const q = Math.min(ray(p + (last ? -0.1 : 0.1))[0], stop); if (q > STREET + 0.4) { const A = at(p, STREET - 0.1), B = at(p, q); if (!F.props.some(o => o.kind === K.wall && Math.hypot(o.cx - (A[0] + B[0]) / 2, o.cz - (A[1] + B[1]) / 2) < 0.6)) wall(A, B); } }
        if (stop < 46) { const on = rays.filter(r => r[1] >= stop - 0.3); if (on.length) wall(at(on[0][0] - 0.15, stop), at(on[on.length - 1][0] + 0.35, stop)); }
        for (const r of rays) for (let q = STREET; q < Math.min(r[1], stop) + 0.3; q += 0.5) { const [x, z] = at(r[0], q), c = cell(x, z); if (!own[c]) own[c] = no; }
        const mid = at((p0 + p1) / 2, STREET - 0.02), far = Math.min(stop, ...rays.map(r => r[1])), anchor = anchors.find(o => { const u = dot(o.p[0] - a[0], o.p[1] - a[1], tx, tz), v = dot(o.p[0] - a[0], o.p[1] - a[1], nx, nz); return u > p0 && u < p1 && v > 0 && v < dep + STREET + 2; });
        const trade = anchor ? anchor.trade : dep * W > 330 ? ['home', 'sport', 'market', 'fashion', 'tech', 'toys'][(big++ + id) % 6] : TRADES[(no * 5 + id) % TRADES.length];
        F.add({ cx: mid[0], cz: mid[1], ux: tx * -s, uz: tz * -s, ha: W / 2, hb: 0.12, y0: head, ht: ceil, kind: K.header, c: 0, sign: trade, brand: anchor?.brand });   // the band with the sign, over the open front
        F.zones.push({ kind: 'shop', trade, brand: anchor?.brand, ring: [...at(p0, STREET), ...at(p1, STREET), ...at(p1, STREET + dep), ...at(p0, STREET + dep)], o: at(p0, STREET), t: [tx, tz], n: [nx, nz], w: W, d: dep, no });
        fit(at, p0, p1, STREET, STREET + dep, far, trade, tx, tz, nx, nz, s, no, front);
      }
    }
    // the street: benches, plants and stands with a poster beside the lane
    for (let p = 9, k = 0; p < L - 8; p += 7.5, k++) for (const s of [-1, 1]) {
      const c = [a[0] + tx * p - tz * s * 3.15, a[1] + tz * p + tx * s * 3.15]; if ((k + (s > 0 ? 1 : 0)) % 2) continue;
const what = [K.bench, K.stand, K.plant, K.bench, K.plant, K.stand][(k + (s > 0 ? 2 : 0)) % 6];
      if (what === K.bench) F.put(c[0], c[1], tx * -s, tz * -s, 0.95, 0.26, 0.46, K.bench, 0, 0.35, 0.3); else if (what === K.stand) F.put(c[0] - tz * s * 0.05, c[1] + tx * s * 0.05, -tz, tx, 0.55, 0.09, 2.05, K.stand, k % 6, 0.35, 0.3); else F.put(c[0], c[1], tx, tz, 0.36, 0.36, 1.7, K.plant, k % 3, 0.35, 0.3);
    }
  }
  // what stands in a shop from p0 to p1 along the street, q0 to q1 away from it
  function fit(at, p0, p1, q0, q1, far, trade, tx, tz, nx, nz, s, no, front) {
    const W = p1 - p0, D = q1 - q0, put = (p, q, along, ha, hb, ht, kind, c, gap = 0.95, m = 0.7) => { const [x, z] = at(p, q); return F.put(x, z, along ? tx * -s : nx * s, along ? tz * -s : nz * s, ha, hb, ht, kind, c, gap, m); };
    const wk = { fashion: [K.rail, 1], shoes: [K.shelf, 6], tech: [K.show, 0], home: [K.shelf, 7], toys: [K.shelf, 8], pharmacy: [K.shelf, 9], cafe: [K.counter, 1], books: [K.shelf, 10], sport: [K.rail, 2], beauty: [K.shelf, 11], pets: [K.shelf, 12], phones: [K.show, 1], market: [K.fridge, 0] }[trade];
    // the walls of the shop, the floor on the left of the way
    const side = (A, B, from, to) => alongWall(F, A, B, 1.25, trade === 'market' ? 0.85 : 0.5, () => [wk[0], wk[1], wk[0] === K.counter ? 1.2 : trade === 'tech' ? 1.9 : 2.15], { from, to, off: 0.1 });
    const P0 = at(p0, q0), P1 = at(p0, q1), Q0 = at(p1, q0), Q1 = at(p1, q1), left = s > 0;
    if (trade !== 'cafe') { if (!front[0]) left ? side(P1, P0, 0, D - 1.6) : side(P0, P1, 1.6, D); if (!front[1]) left ? side(Q0, Q1, 1.6, D) : side(Q1, Q0, 0, D - 1.6); }
    // behind the windows of the house: figures in the clothes of the shop, or its goods on stands
    for (const [i, p, d] of [[0, p0, 1], [1, p1, -1]]) if (front[i]) for (let q = q0 + 2.2; q < q1 - 1; q += 2.4) if (trade === 'cafe') put(p + d * 0.75, q, false, 0.42, 0.42, 0.76, K.cafe, no % 3, 0.6, 0.2); else if (trade === 'fashion' || trade === 'sport' || trade === 'shoes') put(p + d * 0.75, q, false, 0.75, 0.35, 1.95, K.dummy, Math.floor(q) % 4, 0.6, 0.2); else put(p + d * 0.75, q, false, 0.8, 0.35, 0.95, K.show, 2, 0.6, 0.2);
    if (left) side(Q1, P1); else side(P1, Q1);
    if (trade !== 'market') put(hash(no * 3 + id) < 0.5 ? p0 + 2.0 : p1 - 2.0, q0 + Math.min(3.2, D * 0.45), false, 0.9, 0.35, 1.1, K.desk, no % 4, 0.75, 0.6);
    const rows = Math.max(1, Math.floor((W - 3.0) / 2.9)), goods = { market: -1, toys: 10, books: 11, pets: 12 }[trade];
    for (let i = 0; i < rows; i++) {
      const p = p0 + W / 2 + (i - (rows - 1) / 2) * 2.9;
      if (goods != null) { row(F, q => at(p, q), nx, nz, q0 + 2.4, q1 - 1.7, 0.45, trade === 'books' ? 1.5 : 1.8, goods < 0 ? (i * 2 + no) % 10 : goods, 1.2, 1.2, 9); continue; }
      for (let q = q0 + 2.6, k = 0; q < q1 - 1.7; q += 2.7, k++) {
        const r = hash(id * 13 + no * 101 + i * 17 + k);
        if (trade === 'fashion' || trade === 'sport') { if (r < 0.5) put(p, q, false, 0.75, 0.3, 1.45, K.rail, trade === 'sport' ? 2 : 0); else if (r < 0.8) put(p, q, false, 0.7, 0.45, 0.85, K.table, Math.floor(r * 40) % 4); else put(p, q, true, 0.45, 0.35, 1.95, K.dummy, Math.floor(r * 50) % 4); }
        else if (trade === 'home') { if (r < 0.4) put(p, q, false, 1.05, 0.8, 0.62, K.bed, Math.floor(r * 20) % 4, 0.7); else if (r < 0.7) put(p, q, true, 0.95, 0.42, 0.85, K.sofa, Math.floor(r * 30) % 4, 0.8); else put(p, q, false, 0.8, 0.45, 0.78, K.table, 4); }
        else if (trade === 'cafe') { if (q < q1 - 3) put(p, q, false, 0.42, 0.42, 0.76, K.cafe, no % 3, 0.75); }
        else if (trade === 'shoes') put(p, q, false, 0.8, 0.35, r < 0.5 ? 0.46 : 1.1, r < 0.5 ? K.bench : K.table, r < 0.5 ? 1 : 5);
        else put(p, q, false, 0.8, 0.4, 0.95, K.show, trade === 'beauty' ? 3 : 2);
      }
    }
  }
  return F;
}

export { Floor, KIND, LANE, STREET, TRADES, layoutMall, layoutMarket, touch };
