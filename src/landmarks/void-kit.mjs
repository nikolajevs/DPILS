import { bboxOf } from '../buildings/warehouses.mjs';
import { lmL, lmW } from './frame.mjs';

/* ---------- a landmark as a solid with rooms cut out of it ----------
   The way the plans of Vienības nams (src/unity/plan.mjs) and of the church of St Peter (src/petera/plan.mjs) are written.
   A house is a solid within an outline; a void is a prism cut out of it: a ring in the frame of the house (u, v, metres)
   between two heights; what lies in no void, under the roof over it (roofAt), is masonry. Rooms, stair wells, doors,
   windows are voids; what stands in them (columns, landings, furniture) are things, the flights are ramps. All
   heights are absolute: such a house stands level.

   A void may end in a curve instead of a level ceiling: top(u, v), the height of the vault, the dome or the round head of
   a door there, never over its y1; open: another void goes on over it (the dome over the crossing).

   voidHouse({ name, F: its frame, OUTER: its outline, COURT: a courtyard in it or null, roofAt(u, v): the top of the masonry,
   ROOFS: [[u0, u1, v0, v1, top]] where that top steps, floor: its ground floor, deep: how deep in the wall the glass
   stands, low: the lowest ground at it, high: over all its roofs }) */
const inRing = (r, u, v) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > v) !== (r[j][1] > v) && u < (r[j][0] - r[i][0]) * (v - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const boxRing = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const holds = (a, u, v) => u > a.u0 && u < a.u1 && v > a.v0 && v < a.v1 && (a.box || inRing(a.ring, u, v));
const topOf = (a, u, v) => (a.top ? Math.min(a.y1, a.top(u, v)) : a.y1);
const slopeY = (r, u, v) => { const [a, b, p] = r.ax === 'u' ? [r.u0, r.u1, u] : [r.v0, r.v1, v], t = Math.max(0, Math.min(1, (p - a) / (b - a))); return r.y0 + (r.y1 - r.y0) * (r.dir > 0 ? t : 1 - t); };
const area = r => r.reduce((s, [u, v], i) => { const q = r[(i + 1) % r.length]; return s + u * q[1] - q[0] * v; }, 0) / 2;
// every edge of a ring with the way out of it: [p, q, [nu, nv]]
const edges = ring => { const k = Math.sign(area(ring)); return ring.map((p, i) => { const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p, q, [(q[1] - p[1]) / L * k, -(q[0] - p[0]) / L * k]]; }); };
const inside1 = (a, ax, c) => (ax === 'u' ? c > a.v0 && c < a.v1 : c > a.u0 && c < a.u1);
// where the line at c across the wall crosses a ring, in order
const crossings = (R, ax, c) => { const k = ax === 'u' ? 0 : 1; return R.flatMap((p, i) => { const q = R[(i + 1) % R.length]; return (p[1 - k] > c) !== (q[1 - k] > c) ? [p[k] + (q[k] - p[k]) * (c - p[1 - k]) / (q[1 - k] - p[1 - k])] : []; }).sort((a, b) => a - b); };
const away = (a, u, v) => Math.hypot(Math.max(a.u0 - u, 0, u - a.u1), Math.max(a.v0 - v, 0, v - a.v1));
const STEP = 0.3;   // a tread of the steps before a door

function voidHouse({ name, F, OUTER, COURT = null, roofAt, ROOFS = [], floor, deep, low = -4, high = 24 }) {
  const voids = [], things = [], ramps = [], rooms = new Map(), doors = [], wins = [], porches = [], walks = [];   // walks: walls for the body alone [u0, v0, u1, v1, y0, y1]
  const indoors = (u, v) => inRing(OUTER, u, v) && !(COURT && inRing(COURT, u, v)), world = ring => ring.flatMap(([u, v]) => lmW(F, u, v));
  function hollow(ring, y0, y1, o) {
    const us = ring.map(p => p[0]), vs = ring.map(p => p[1]), a = { ring, box: ring.length === 4 && new Set(us).size === 2 && new Set(vs).size === 2, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), y0, y1, ...o };
    voids.push(a); return a;
  }
  // a room of one or more boxes that touch (or a ring)
  function room(id, look, boxes, y0, y1, o = {}) {
    const r = { id, look, y0, y1, ...o, parts: boxes.map(b => hollow(b.length === 4 && typeof b[0] === 'number' ? boxRing(...b) : b, y0, y1, { kind: 'room', room: id, look })) };
    rooms.set(id, r); return r;
  }
  /* A thing in the house: a ring, from y0 to y1. low: one steps onto it; plate: nothing stops the body at its edges; soft: no
     obstacle at all (a curtain); kind: what a bullet strikes (6 stone, 5 wood) */
  function thing(ring, y0, y1, o = {}) { const us = ring.map(p => p[0]), vs = ring.map(p => p[1]), t = { ring, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), y0, y1, kind: 6, ...o }; things.push(t); return t; }
  const block = (u0, u1, v0, v1, y0, y1, o) => thing(boxRing(u0, u1, v0, v1), y0, y1, o);
  const post = (u, v, r, y0, y1, o) => thing(Array.from({ length: 10 }, (_, i) => [u + r * Math.cos(i * Math.PI / 5), v + r * Math.sin(i * Math.PI / 5)]), y0, y1, { round: [u, v, r], ...o });
  // a slope from the height y0 at its foot to y1 at its head along the axis ax ('u' or 'v'), dir its way up; th: how thick it is (none: solid down to the floor)
  function slope(u0, u1, v0, v1, ax, dir, y0, y1, o = {}) { const r = { u0, u1, v0, v1, ax, dir, y0, y1, kind: 6, ...o }; ramps.push(r); return r; }
  /* A stair well: from the floor landing at a (L0 long) along ax the way dir, a run, the landing halfway (L1). The flight up
     goes on the side of c0, the next one back on that of c1; levels: the floors it serves; top: the ceiling over it */
  function stairs(id, ax, dir, a, L0, run, L1, c0, c1, levels, top, look = 'stairs') {
    const at = s => a + dir * s, box = (s0, s1, p, q) => { const [m, n] = [at(s0), at(s1)].sort((x, y) => x - y); return ax === 'u' ? [m, n, p, q] : [p, q, m, n]; };
    const S = L0 + run + L1, w = (c1 - c0 - 0.16) / 2, mid = (c0 + c1) / 2, last = levels.length - 1, line = (s0, p, s1, q, y0, y1) => walks.push(ax === 'u' ? [at(s0), p, at(s1), q, y0, y1] : [p, at(s0), q, at(s1), y0, y1]);
    const R = room(id, look, [box(0, S, c0, c1)], levels[0], top, { stairs: { ax, dir, a, L0, run, L1, c0, c1, w, levels } });
    for (let k = 0; k < last; k++) {
      const y0 = levels[k], y1 = levels[k + 1], ym = (y0 + y1) / 2, n = Math.round((ym - y0) / 0.165);
      block(...box(L0 + run, S, c0, c1), ym - 0.22, ym, { plate: true, land: id }); block(...box(0, L0, c0, c1), y1 - 0.22, y1, { plate: true, land: id });
      slope(...box(L0, L0 + run, c0, c0 + w), ax, dir, y0, ym, { th: 0.3, steps: n, stair: id }); slope(...box(L0, L0 + run, c1 - w, c1), ax, -dir, ym, y1, { th: 0.3, steps: n, stair: id });
    }
    block(...box(L0, L0 + 0.1, mid - 0.08, c1), levels[0], levels[1] - 0.34, { panel: id });   // the closet under the first flight back
    line(L0 + 0.05, mid, L0 + run - 0.05, mid, levels[0], levels[last] + 1); line(L0, c0, L0, mid, levels[last] - 0.1, levels[last] + 1);
    return R;
  }

  /* ---------- the doors ----------
     door(ax, at, c, w, y0, h): through the wall that crosses the axis ax at about at, c along the wall; it finds the faces of
     the rooms, or of the house, on either side itself */
  function facesAt(ax, at, c, y, reach) {
    let lo = -1e9, hi = 1e9, outLo = false, outHi = false;
    for (const a of voids) {
      if (a.kind === 'door' || a.kind === 'win' || !(y > a.y0 && y < a.y1) || !inside1(a, ax, c)) continue;
      const X = crossings(a.ring, ax, c); for (let i = 0; i + 1 < X.length; i += 2) { if (X[i + 1] <= at + 0.02 && X[i + 1] > lo) lo = X[i + 1]; if (X[i] >= at - 0.02 && X[i] < hi) hi = X[i]; }
    }
    for (const R of COURT ? [OUTER, COURT] : [OUTER]) for (const s of crossings(R, ax, c)) { if (s <= at + 0.02 && s > lo) { lo = s; outLo = true; } if (s >= at - 0.02 && s < hi) { hi = s; outHi = true; } }
    if (hi - lo > reach || hi - lo < 0.05) throw new Error(`${name}: no wall at ${ax} ${at}, ${c}, ${y}: ${lo} … ${hi}`);
    return { lo, hi, out: outLo ? -1 : outHi ? 1 : 0 };
  }
  // the round head of an opening at c in a wall across the axis ax: half an ellipse w wide that rises by arch up to y1
  const headOf = (ax, c, w, y1, arch) => (u, v) => y1 - arch + arch * Math.sqrt(Math.max(0, 1 - (((ax === 'u' ? v : u) - c) / (w / 2)) ** 2));
  // o.arch: how much its round head rises, up to y0 + h (none: level); o.reach: the thickest wall it goes through
  function door(ax, at, c, w, y0 = floor, h = 2.25, o = {}) {
    const { lo, hi, out } = o.span || facesAt(ax, at, c, y0 + 1, o.reach || 2.2), box = ax === 'u' ? [lo, hi, c - w / 2, c + w / 2] : [c - w / 2, c + w / 2, lo, hi], d = { ax, lo, hi, c, w, y0, y1: y0 + h, out, leaf: 'wood', ...o };
    hollow(boxRing(...box), y0, y0 + h, { kind: 'door', door: d, top: o.arch && headOf(ax, c, w, y0 + h, o.arch) }); doors.push(d);
    if (out && o.g != null) porches.push({ d, n: Math.max(0, Math.ceil((y0 - o.g) / 0.17 - 1e-6) - 1), g: o.g });
    return d;
  }

  /* ---------- the windows ----------
     win(ax, at, n, c, w, y0, y1): in the outer face at of a wall that crosses the axis ax, its outside towards n; look: how it
     is glazed, [columns, rows] of panes in bars of steel; o.arch: its round head, as a door's. Where no room lies behind it, it is only a picture (blind) */
  function win(ax, at, n, c, w, y0, y1, look, grid, o = {}) {
    let q = null; if (!o.blind) for (const a of voids) {
      if (a.kind !== 'room' || y0 < a.y0 || y1 > a.y1 || !inside1(a, ax, c - w / 2) || !inside1(a, ax, c + w / 2)) continue;
      const p = ax === 'u' ? (n > 0 ? a.u1 : a.u0) : n > 0 ? a.v1 : a.v0, d = (at - p) * n; if (d > 0.2 && d < 2.2 && (!q || d < q.d)) q = { d, a };
    }
    const W = { ax, at, n, c, w, y0, y1, look, grid, deep, t: q ? q.d : 0, room: q && q.a.room, u: ax === 'u' ? at : c, v: ax === 'u' ? c : at, nu: ax === 'u' ? n : 0, nv: ax === 'u' ? 0 : n, ...o };
    if (!q && !o.blind) throw new Error(`${name}: a window onto no room at ${ax} ${at}, ${c}, ${y0}`);
    if (q) { const [p, r] = [at, at - n * q.d].sort((x, y) => x - y); hollow(ax === 'u' ? boxRing(p, r, c - w / 2, c + w / 2) : boxRing(c - w / 2, c + w / 2, p, r), y0, y1, { kind: 'win', win: W, top: o.arch && headOf(ax, c, w, y1, o.arch) }); }
    wins.push(W); return W;
  }

  /* ---------- the index: the voids, things and slopes of every two metres; made at the first question ---------- */
  const CELL = 2, KEY = (i, j) => (i + 64) * 256 + j + 64; let CELLS = null;
  function fill() {
    CELLS = new Map();
    const index = (list, what, m) => { for (const a of list) for (let i = Math.floor((a.u0 - m) / CELL); i <= Math.floor((a.u1 + m) / CELL); i++) for (let j = Math.floor((a.v0 - m) / CELL); j <= Math.floor((a.v1 + m) / CELL); j++) {
      const k = KEY(i, j); let c = CELLS.get(k); if (!c) CELLS.set(k, c = { voids: [], near: [], things: [], ramps: [] }); c[what].push(a);
    } };
    index(voids, 'voids', 0); index(voids, 'near', 1.2); index(things.filter(t => !t.soft), 'things', 0); index(ramps, 'ramps', 0);
    for (const a of voids) a.hit = { ring: world(a.ring), kind: 1, prop: true, base: 0, y: high };
    for (const t of things) { t.hit = { ring: world(t.ring), kind: t.kind, prop: true, base: 0, y0: t.y0, y: t.y1 }; t.hit.bb = bboxOf(t.hit.ring); }
  }
  const cellAt = (u, v) => { if (!CELLS) fill(); return CELLS.get(KEY(Math.floor(u / CELL), Math.floor(v / CELL))); };
  const isOpen = (u, v, y, wins = true) => { if (!indoors(u, v) || y >= roofAt(u, v)) return true; const c = cellAt(u, v); return !!c && c.voids.some(a => (wins || a.kind !== 'win') && y > a.y0 && y < a.y1 && holds(a, u, v) && (!a.top || y < a.top(u, v))); };

  /* ---------- the faces of the masonry ----------
     The edge p → q of a ring, the solid beyond it (out: the side towards which the wall lies): [{ s0, s1, y0, y1 }] of what is
     wall there between lo and hi; wins: a window is an opening */
  function faces(p, q, out, lo, hi, wins = true) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], S = [0, L], Y = [lo, hi], m = 0.06, res = [];
    const u0 = Math.min(p[0], q[0]) - m, u1 = Math.max(p[0], q[0]) + m, v0 = Math.min(p[1], q[1]) - m, v1 = Math.max(p[1], q[1]) + m;
    for (const a of voids) {
      if (a.u0 > u1 || a.u1 < u0 || a.v0 > v1 || a.v1 < v0 || a.y0 >= hi || a.y1 <= lo || !wins && a.kind === 'win') continue;
      let on = false; for (const [u, v] of a.ring) { const s = (u - p[0]) * t[0] + (v - p[1]) * t[1], d = Math.abs((u - p[0]) * t[1] - (v - p[1]) * t[0]); if (d < m) { on = true; if (s > 0.005 && s < L - 0.005) S.push(s); } }
      if (on) for (const y of [a.y0, a.y1]) if (y > lo + 0.005 && y < hi - 0.005) Y.push(y);
    }
    for (const r of ROOFS) { for (const [k, c] of [[0, r[0]], [0, r[1]], [1, r[2]], [1, r[3]]]) if (Math.abs(t[k]) > 0.9) { const s = (c - p[k]) / t[k]; if (s > 0.02 && s < L - 0.02) S.push(s); } if (r[4] > lo + 0.01 && r[4] < hi - 0.01) Y.push(r[4]); }
    const uniq = l => l.sort((a, b) => a - b).filter((x, i) => !i || x - l[i - 1] > 0.004), ss = uniq(S), ys = uniq(Y);
    let last = null;
    for (let i = 0; i + 1 < ss.length; i++) {
      const c = (ss[i] + ss[i + 1]) / 2, u = p[0] + t[0] * c + out[0] * 0.04, v = p[1] + t[1] * c + out[1] * 0.04, col = [];
      for (let j = 0; j + 1 < ys.length; j++) if (!isOpen(u, v, (ys[j] + ys[j + 1]) / 2, wins)) { const b = col[col.length - 1]; if (b && Math.abs(b.y1 - ys[j]) < 1e-6) b.y1 = ys[j + 1]; else col.push({ s0: ss[i], s1: ss[i + 1], y0: ys[j], y1: ys[j + 1] }); }
      if (last && last.length === col.length && col.every((b, k) => b.y0 === last[k].y0 && b.y1 === last[k].y1)) last.forEach(b => { b.s1 = ss[i + 1]; }); else { res.push(...col); last = col; }
    }
    return res;
  }

  /* ---------- what stops the body: [ax, az, bx, bz, r, top, bottom] ---------- */
  let STOPS = null;
  function stops() {
    if (STOPS) return STOPS; STOPS = [];
    const put = (p, q, y0, y1, r = 0) => STOPS.push([...lmW(F, ...p), ...lmW(F, ...q), r, y1, y0]), along = ([p, q], a) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), P = s => [p[0] + (q[0] - p[0]) * s / L, p[1] + (q[1] - p[1]) * s / L]; return [P(a.s0), P(a.s1)]; };
    for (const a of voids) if (a.kind !== 'win') for (const e of edges(a.ring)) for (const f of faces(e[0], e[1], e[2], a.y0, a.y1, false)) put(...along(e, f), f.y0, f.y1);
    // the outer walls, from the street and from the courtyard: the ways in left open; over the roof nothing stops it
    for (const [R, k] of COURT ? [[OUTER, -1], [COURT, 1]] : [[OUTER, -1]]) for (const [p, q, n] of edges(R)) for (const f of faces(p, q, [n[0] * k, n[1] * k], low, high, false)) put(...along([p, q], f), f.y0 < low + 0.1 ? -Infinity : f.y0, f.y1 <= floor + 0.01 ? f.y1 - 0.42 : f.y1);   // (the plinth under a door is a step up for the body at the foot of it, no wall)
    for (const t of things) {
      if (t.soft || t.low || t.plate) continue; if (t.round) { put([t.round[0], t.round[1]], [t.round[0], t.round[1]], t.y0, t.y1, t.round[2]); continue; }
      if (t.line) { put(...t.line, t.y0, t.y1); continue; } for (const [p, q] of edges(t.ring)) put(p, q, t.y0, t.panel ? t.y1 - 0.42 : t.y1);   // (over the wall under a landing the last treads lead)
    }
    for (const [u0, v0, u1, v1, y0, y1] of walks) put([u0, v0], [u1, v1], y0, y1);
    return STOPS;
  }

  /* ---------- the ways up to the doors: steps of granite ----------
     d: its door, n: how many steps under the floor, g: the ground there. → the treads as rings with their heights, the way for a bot */
  function approaches() {
    const treads = [], ways = [], tread = (d, a, b, m, y) => { const p = d.out > 0 ? [d.hi + a, d.hi + b] : [d.lo - b, d.lo - a], c = [d.c - d.w / 2 - m, d.c + d.w / 2 + m]; treads.push({ ring: d.ax === 'u' ? boxRing(...p, ...c) : boxRing(...c, ...p), y, d }); };
    for (const { d, n, g } of porches) {
      const h = (d.y0 - g) / (n + 1), lead = 0.9; if (!n) continue; tread(d, 0, lead, 0.5, d.y0); for (let i = 1; i <= n; i++) tread(d, lead + STEP * (i - 1), lead + STEP * i, 0.5, d.y0 - h * i);
      ways.push({ d, a: lead, b: lead + STEP * (n + 0.5), y0: g, y1: d.y0 }); ways.push({ d, a: 0, b: lead, y0: d.y0, y1: d.y0 });
    }
    return { treads, ways };
  }
  const wayRamp = ({ d, a, b, y0, y1 }) => { const s = d.out > 0 ? 1 : -1, face = s > 0 ? d.hi : d.lo, m = face + s * (a + b) / 2, c = d.ax === 'u' ? [m, d.c] : [d.c, m], q = d.ax === 'u' ? [-s, 0] : [0, -s]; return rampRec(c, q, (b - a) / 2, d.w / 2 + 0.5, y0, y1); };
  function rampRec([u, v], [qu, qv], ha, hb, y0, y1) { const [cx, cz] = lmW(F, u, v), o = lmW(F, 0, 0), e = lmW(F, qu, qv), ring = [[-ha, -hb], [ha, -hb], [ha, hb], [-ha, hb]].flatMap(([a, b]) => lmW(F, u + qu * a - qv * b, v + qv * a + qu * b)); return { ring, bb: bboxOf(ring), cx, cz, ux: e[0] - o[0], uz: e[1] - o[1], ha, y0, y1, entry: true, prop: true, kind: 6, base: 0 }; }

  /* ---------- the house for the shots, the looks, the body ----------
     at(b, x, z, y): what is solid at a point of its outline (src/buildings/warehouses.mjs whAt): a thing, a flight, a floor, the
     wall (as the ring of the room one looks from: its nearest edge is the face struck), or null where it is open. y null: for a body standing on
     the ground floor. stand: the highest floor under (x, z) not over lim; over: the lowest ceiling over the feet */
  function solid(c, u, v, y) {   // the masonry at (u, v, y)
    let lo = -1e9, hi = 1e9, best = null, bd = 1e9;
    for (const a of c.near) {
      if (holds(a, u, v)) { const t = topOf(a, u, v); if (t <= y && t > lo) lo = t; if (a.y0 >= y && a.y0 < hi) hi = a.y0; }
      if (y > a.y0 - 0.02 && y < a.y1 + 0.02) { const d = away(a, u, v); if (d > 0 && d < bd) { bd = d; best = a; } }
    }
    const up = hi - y, down = y - lo; if (Math.min(up, down) < bd) return { slab: true, y0: lo > -1e8 ? lo : hi - 0.4, y: hi < 1e8 ? hi : roofAt(u, v), base: 0, prop: true, kind: 6 };
    if (best) return best.hit; const top = roofAt(u, v); return { slab: true, y0: top - 1, y: top, base: 0, prop: true, kind: 6 };
  }
  function at(b, x, z, y) {
    const [u, v] = lmL(F, x, z), c = cellAt(u, v), h = y == null ? floor + 1 : y; if (h >= roofAt(u, v) || COURT && inRing(COURT, u, v)) return null; if (!c) return { slab: true, y0: -9, y: roofAt(u, v), base: 0, prop: true, kind: 6 };
    for (const t of c.things) if (u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && (y == null ? !t.low && !t.plate && t.y0 < floor + 1.6 && t.y1 > floor + 0.5 : h >= t.y0 && h < t.y1) && (t.ring.length === 4 && !t.askew || inRing(t.ring, u, v))) return t.hit;
    for (const r of c.ramps) if (u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1) { const ry = slopeY(r, u, v); if (y == null ? r.th && r.y0 < floor + 1.6 : h < ry && (r.th ? h >= ry - r.th : h > r.y0 - 0.1)) return { ring: r.ring ||= world(boxRing(r.u0, r.u1, r.v0, r.v1)), y0: ry - (r.th || 1), y: ry, prop: true, base: 0, kind: 6 }; }
    for (const a of c.voids) if ((y != null || a.kind !== 'win') && h >= a.y0 && h < a.y1 && holds(a, u, v) && (!a.top || h < a.top(u, v))) return null;
    return solid(c, u, v, h);
  }
  function stand(x, z, lim) {
    const [u, v] = lmL(F, x, z); let best = -Infinity; if (!indoors(u, v)) return best;
    const c = cellAt(u, v), put = y => { if (y <= lim && y > best) best = y; }; put(roofAt(u, v)); if (!c) return best;
    for (const a of c.voids) if (a.y0 <= lim && a.y0 > best && holds(a, u, v)) best = a.y0;
    for (const t of c.things) if (t.y1 <= lim && t.y1 > best && u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && (t.ring.length === 4 && !t.askew || inRing(t.ring, u, v))) best = t.y1;
    for (const r of c.ramps) if (u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1) put(slopeY(r, u, v));
    return best;
  }
  function over(x, z, feet) {
    const [u, v] = lmL(F, x, z), c = cellAt(u, v); let best = Infinity; if (!c || !indoors(u, v)) return best;
    for (let up = feet + 0.5, k = 0; k < 3; k++) {   // from a void that opens into another over it (the crossing into the dome) on to that one
      let low1 = null; best = Infinity; for (const a of c.voids) if (a.kind !== 'win' && up > a.y0 && up < a.y1 && holds(a, u, v)) { const t = topOf(a, u, v); if (t > up && t < best) { best = t; low1 = a; } }
      if (!low1?.open) break; up = best + 0.01;
    }
    for (const t of c.things) if (t.y0 > feet + 0.5 && t.y0 < best && u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && (t.ring.length === 4 && !t.askew || inRing(t.ring, u, v))) best = t.y0;
    return best;
  }
  const roof = (x, z) => roofAt(...lmL(F, x, z));

  /* ---------- for the plan as the city takes it (hand-plans.mjs) ---------- */
  const dir = (a, b) => { const o = lmW(F, 0, 0), p = lmW(F, a, b); return [p[0] - o[0], p[1] - o[1]]; };
  // a window for the glass (src/game/glass.js): the frame of its wall, the panes between its bars; heights absolute
  function pane(w) {
    const [nx, nz] = dir(w.nu, w.nv), [x1, z1] = lmW(F, w.u, w.v), tx = -nz, tz = nx, s0 = -w.w / 2, s1 = w.w / 2, [n, m] = w.grid, e = 0.05, b = 0.02, sash = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const cw = (w.w - 2 * e) / n, ch = (w.y1 - w.y0 - 2 * e) / m; sash.push([s0 + e + cw * i + (i ? b : 0), s0 + e + cw * (i + 1) - (i < n - 1 ? b : 0), w.y0 + e + ch * j + (j ? b : 0), w.y0 + e + ch * (j + 1) - (j < m - 1 ? b : 0)]); }
    return { x1, z1, tx, tz, nx, nz, s0, s1, y0: w.y0, y1: w.y1, wt: w.t, deep: w.deep, panes: 1, rail: 0, bar: 2, sash, w };
  }
  const rec = d => { const m = (d.lo + d.hi) / 2, s = d.out || 1, face = s > 0 ? d.hi : d.lo, [u, v] = d.ax === 'u' ? [d.out ? face : m, d.c] : [d.c, d.out ? face : m], [nx, nz] = d.ax === 'u' ? dir(s, 0) : dir(0, s), [x, z] = lmW(F, u, v); return { x, z, nx, nz, tx: -nz, tz: nx, w: d.w, tight: true, t: d.hi - d.lo, ht: d.y1 - d.y0, d }; };
  // the way of a marksman of the bots (server/world.mjs stairPosts) by the points [u, v, over the ground floor] to where he looks towards (nu, nv)
  const upTo = (pts, [nu, nv]) => { const [nx, nz] = dir(nu, nv), [u, v, y] = pts[pts.length - 1], [x, z] = lmW(F, u, v); return { path: pts.map(([a, b, h]) => [...lmW(F, a, b), h]), y, spot: { x, z, yaw: Math.atan2(-nx, -nz) } }; };
  const botWalls = () => stops().filter(w => w[6] < floor + 1.6 && w[5] > floor + 0.45).map(w => w.slice(0, 4));

  return { voids, things, ramps, rooms, doors, wins, walks, indoors, world, hollow, room, thing, block, post, slope, stairs, door, win, isOpen, faces, stops, approaches, wayRamp, rampRec, at, stand, over, roof, dir, pane, rec, upTo, botWalls };
}

export { STEP, boxRing, edges, holds, inRing, slopeY, topOf, voidHouse };
