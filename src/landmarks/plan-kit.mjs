import { area2, offsetRing } from '../buildings/warehouses.mjs';
import { lmW } from './frame.mjs';

/* ---------- a large house planned by hand: walls, rooms, slabs, stairs ----------
   The kit the plans of the university are written with (du-main-plan.mjs, du-parades-plan.mjs): shared by the page and the
   game server, through hand-plans.mjs. A plan is written in the frame F of its landmark (u, v: metres), heights over the
   floor of the ground floor; LV: the level of each storey, slab: the thickness of the floors between them.

   A wall is a line with openings along it, at any angle. From it come the solid pieces for the bullets (parts), the
   lines that stop a body (stops: glass stops a body, not a bullet), the panes (wins) and the wall itself for those who
   draw it (walls): the facade its outer face, du-in.js the faces towards the rooms.

   An opening: { a, b: from and to along the wall, y0, y1, pass: a way through, leaf: its door, win: glass { split: into so
   many panes, tint, deep } }. */

// the solid parts of the wall [s0, s1] × [y0, y1] round the openings ops: [[s0, s1, y0, y1]]
function cut(s0, s1, y0, y1, ops, extra = []) {
  const xs = [s0, s1]; for (const o of ops) for (const s of [o.a, o.b]) if (s > s0 && s < s1) xs.push(s);
  for (const s of extra) if (s > s0 && s < s1) xs.push(s);
  xs.sort((p, q) => p - q); const out = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], b = xs[i + 1]; if (b - a < 0.005) continue; let y = y0;
    for (const o of ops.filter(o => o.a <= a + 0.003 && o.b >= b - 0.003 && o.y1 > y0 && o.y0 < y1).sort((p, q) => p.y0 - q.y0)) { if (o.y0 > y + 0.005) out.push([a, b, y, Math.min(o.y0, y1)]); y = Math.max(y, o.y1); }
    if (y1 > y + 0.005) out.push([a, b, y, y1]);
  }
  return out;
}

const box4 = (a0, a1, d0, d1) => [[a0, d0], [a1, d0], [a1, d1], [a0, d1]];

const WALL = 0.102;   // half the thickness of a wall inside: the shots are followed in steps of 0.2 m (server/physics.mjs), a thinner one lets some through
function planKit(F, LV, slabT) {
  const P = { parts: [], stops: [], wins: [], walls: [], rooms: [], furn: [], slabs: [], flights: [], entries: [], rails: [], navs: [], posts: [], lows: [], pits: [], decks: [], trims: [], halves: [] };
  const W = p => lmW(F, p[0], p[1]), ring = pts => pts.flatMap(W);

  // the pieces of a wall whose middle runs from (x, z) along (ux, uz), t half its thickness
  function solid(w, x, z) {
    const { ux, uz, t, y0, y1, ops } = w, lo = Math.min(0, w.s0), hi = Math.max(w.L, w.s1), at = s => [x + ux * s, z + uz * s];
    for (const [a, b, p, q] of cut(lo, hi, y0, y1, ops)) { const [cx, cz] = at((a + b) / 2); P.parts.push({ cx, cz, ux, uz, ha: (b - a) / 2, hb: t, y0: p, y1: q, door: true }); }
    const stop = (a, b, p, q) => { if (b - a < 0.03) return; const e = Math.min(t, (b - a) / 2 - 0.01); P.stops.push({ r: [...at(a + e), ...at(b - e)], hb: t, y0: p, y1: q }); };
    const ways = ops.filter(o => o.pass).sort((p, q) => p.a - q.a), xs = [...new Set(ways.map(o => o.a.toFixed(3) + ':' + o.b.toFixed(3)))].map(k => k.split(':').map(Number)); let s = lo;
    for (const [a, b] of xs) {   // one door over another in a wall of several storeys: closed between them
      stop(s, a, y0, y1); s = b; let y = y0;
      for (const o of ways.filter(o => Math.abs(o.a - a) < 0.002).sort((p, q) => p.y0 - q.y0)) { if (o.y0 - y > 0.5) stop(a, b, y, o.y0 - 0.02); y = o.y1; }
      if (y1 - y > 1.2) stop(a, b, y, y1);
    }
    stop(s, hi, y0, y1);
  }
  function panes(w, x, z) {   // (x, z): the start of the face the openings are measured on
    for (const o of w.ops) if (o.win) {
      const n = o.win.split || 1, step = (o.b - o.a) / n; o.w = [];
      for (let i = 0; i < n; i++) { const m = o.a + (i + 0.5) * step; P.wins.push({ x1: x + w.ux * m, z1: z + w.uz * m, tx: w.ux, tz: w.uz, nx: w.nx, nz: w.nz, s0: -step / 2, s1: step / 2, y0: o.y0, y1: o.y1, wt: 2 * w.t, panes: 1, deep: 0.14, ...o.win }); o.w.push(P.wins[P.wins.length - 1]); }
    }
  }
  /* The outer walls round the outline pts from y0 to y1: ops(i): the openings of the side from pts[i] to pts[i + 1], measured
     from pts[i]; skip(i): no wall there. skin: how the facade draws it; foot(i): the level a side starts at */
  function shell(pts, y0, y1, { ops = () => [], skip = () => false, foot = null, t = 0.15, skin = 'white', ...more } = {}) {
    const n = pts.length, turned = area2(ring(pts)) < 0, r = ring(turned ? pts.slice().reverse() : pts), inn = offsetRing(r, -2 * t);
    for (let j = 0; j < n; j++) {
      const i = turned ? (2 * n - 2 - j) % n : j, e = (j + 1) % n; if (skip(i)) continue;
      const A = [r[2 * j], r[2 * j + 1]], dx = r[2 * e] - A[0], dz = r[2 * e + 1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, along = k => (inn[2 * k] - A[0]) * ux + (inn[2 * k + 1] - A[1]) * uz;
      const w = { ext: true, side: i, len: n, skin, ...more, A, ux, uz, nx: uz, nz: -ux, L, t, y0: foot ? foot(i) ?? y0 : y0, y1, s0: along(j), s1: along(e), ops: ops(i, L).map(o => (turned ? { ...o, a: L - o.b, b: L - o.a } : { ...o })) };
      if (w.y1 - w.y0 < 0.05) continue;
      P.walls.push(w); solid(w, A[0] - w.nx * t, A[1] - w.nz * t); panes(w, A[0], A[1]);
    }
  }
  // one outer wall from p to q by itself, the street on the side of the point o
  function face(p, q, o, y0, y1, ops = [], { t = 0.15, skin = 'white', ...more } = {}) {
    let A = W(p), B = W(q); const O = W(o), turned = (B[1] - A[1]) * (O[0] - A[0]) - (B[0] - A[0]) * (O[1] - A[1]) < 0; if (turned) [A, B] = [B, A];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, w = { ext: true, skin, ...more, A, ux, uz, nx: uz, nz: -ux, L, t, y0, y1, s0: 0, s1: L, ops: ops.map(o => (turned ? { ...o, a: L - o.b, b: L - o.a } : { ...o })) };
    P.walls.push(w); solid(w, A[0] - w.nx * t, A[1] - w.nz * t); panes(w, A[0], A[1]);
  }
  const slab = (y0, y, pts, holes = []) => P.slabs.push({ y0, y, ring: ring(pts), holes: holes.map(ring), pts });
  // a part of the ground floor that lies lower than it (y), or a yard under the open sky (y far below the ground there)
  const low = (y, pts) => { P.lows.push({ ring: ring(pts), y }); P.pits.push(ring(pts)); if (y > -3) slab(-3, y, pts); };

  /* The same by way of a map M of its own coordinates to (u, v), mirrored or not: a wing at an angle */
  function view(M = p => p) {
    const at = p => W(M(p)), pts = list => list.map(M);
    const dir = (p, q) => { const A = at(p), B = at(q), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return { A, B, L, ux: (B[0] - A[0]) / L, uz: (B[1] - A[1]) / L }; };
    // a wall inside from p to q (its middle), as thick as 2 t; k: the storey its openings are counted from
    function wall(p, q, y0, y1, ops = [], t = WALL, more = {}) {
      const { A, L, ux, uz } = dir(p, q), w = { ...more, A, ux, uz, nx: uz, nz: -ux, L, t, y0, y1, s0: 0, s1: L, ops: ops.filter(Boolean) };
      if (L < 0.05) return null; P.walls.push(w); solid(w, A[0], A[1]); panes(w, A[0] + w.nx * t, A[1] + w.nz * t); return w;
    }
    const room = (k, list, kind, o = {}) => {
      const r = { k, pts: pts(list), kind, y: LV[k], ch: (LV[k + 1] ?? LV[k] + 3) - slabT - LV[k], ...o }; r.ring = ring(r.pts);
      if (o.land) r.land = pts(o.land).map(W); if (o.well) r.well = ring(o.well); P.rooms.push(r); return r;   // land: the landing of a stair cage (its floor on the upper storeys), well: a hole in the floor, both in the plane of the town
    };
    function thing(k, kind, a0, a1, d0, d1, ht, o = {}) {
      const { ux, uz } = dir([a0, d0], [a1, d0]), [cx, cz] = at([(a0 + a1) / 2, (d0 + d1) / 2]), f = { cx, cz, ux, uz, ha: Math.abs(a1 - a0) / 2, hb: Math.abs(d1 - d0) / 2, y0: (o.y ?? LV[k]) + (o.up || 0), ht, kind, k, ...o };
      if (o.face) { const c = [(a0 + a1) / 2, (d0 + d1) / 2], q = dir(c, [c[0] + o.face[0], c[1] + o.face[1]]); f.fx = q.ux; f.fz = q.uz; }
      P.furn.push(f); return f;
    }
    // a sloping floor from the line d = foot (level y0) to d = head (level y1), between a0 and a1; th: one walks under it
    function ramp(a0, a1, foot, head, y0, y1, more = {}) {
      const { A, B, L, ux, uz } = dir([(a0 + a1) / 2, foot], [(a0 + a1) / 2, head]);
      const f = { ring: ring(pts(box4(a0, a1, foot, head))), cx: (A[0] + B[0]) / 2, cz: (A[1] + B[1]) / 2, ux, uz, ha: L / 2, hb: Math.abs(a1 - a0) / 2, y0, y1, ...more }; P.flights.push(f); return f;
    }
    // the steps before a door: down from the level y at (a, d) along (da, dd) to y0, w wide
    function steps(a, d, da, dd, w, run, y0, y = 0, more = {}) {
      const { A, B, ux, uz } = dir([a + da * run, d + dd * run], [a, d]), hb = w / 2, C = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], r = [];
      for (const [s, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) r.push(C[0] + ux * s * run / 2 - uz * e * hb, C[1] + uz * s * run / 2 + ux * e * hb);
      P.entries.push({ ring: r, cx: C[0], cz: C[1], ux, uz, ha: run / 2, hb, y0, y1: y, ...more }); P.pits.push(r);
    }
    /* Stairs of two flights a storey round a half landing, between a0 and a1: the landings of the storeys lie before the
       line d = foot, the flights go to d = head and back, the half landing from there to d = end. lv: the levels, one after
       another; first: the side of the flight that leaves a landing (1: towards a1); down: the level of a landing under
       the first half landing, a flight goes down to it (a door to the yard); open: rails at the sides, no walls stand there */
    function stairs({ a0, a1, foot, head, end, lv, first = 1, style = 'stone', down = null, open = false }) {
      const m = (a0 + a1) / 2, hi = lv[lv.length - 1], A = first > 0 ? [m + 0.05, a1] : [a0, m - 0.05], B = first > 0 ? [a0, m - 0.05] : [m + 0.05, a1], o = { th: 0.2, stair: true, style };
      for (let k = 0; k + 1 < lv.length; k++) {
        const y = (lv[k] + lv[k + 1]) / 2; slab(y - 0.2, y, pts(box4(a0, a1, head, end))); P.halves.push({ ring: ring(pts(box4(a0, a1, head, end))), y, edge: [at([a0, head]), at([a1, head])] });
        ramp(A[0], A[1], foot, head, lv[k], y, k || down == null ? o : { ...o, full: true }); ramp(B[0], B[1], head, foot, y, lv[k + 1], o);
        P.rails.push({ style, slope: [at([m, foot]), at([m, head])], ya: lv[k], yb: y }, { style, slope: [at([m, head]), at([m, foot])], ya: y, yb: lv[k + 1] });
      }
      stopAt([m, foot], [m, head], down ?? lv[0], hi + 1, 0.05); rail([A[0], foot], [A[1], foot], hi, style);
      const e = Math.sign(head - foot), half = (lv[0] + lv[1]) / 2;
      if (open) for (const a of [a0, a1]) {
        stopAt([a, foot], [a, end], lv[0], hi + 1, 0.04); const up = (a === a1) === (first > 0);   // the flight at this side: the one that leaves the landing, or the one that comes to the next
        for (let k = 0; k + 1 < lv.length; k++) { const y = (lv[k] + lv[k + 1]) / 2; P.rails.push({ style, slope: [at([a, foot]), at([a, head])], ya: up ? lv[k] : lv[k + 1], yb: y }, { style, r: [...at([a, head]), ...at([a, end])], y }); }
      }
      if (down != null) {
        const bo = first > 0 ? a0 : a1, ao = first > 0 ? a1 : a0, box = box4(a0, a1, head, end);
        low(down, pts([[bo, foot], [m, foot], [m, head], [ao, head], [ao, end], [bo, end]])); ramp(B[0], B[1], head, foot, down, lv[0], { stair: true, style });
        P.halves.push({ ring: ring(pts(box)), y: down, edge: [at([a0, head]), at([a1, head])] }); wall([m, foot], [m, head], down, lv[0], [], 0.05); wall([m, head - e * 0.05], [ao, head - e * 0.05], down, half - 0.2, [], 0.05);
        room(0, [[bo, foot], [m, foot], [m, head], [ao, head], [ao, end], [bo, end]], 'cage', { y: down, ch: lv[0] - down, bare: true });
      } else wall([B[0], foot + e * 0.06], [B[1], foot + e * 0.06], lv[0], (lv[0] + lv[1]) / 2 + 1.3, [], 0.06);   // the cupboard under the second flight
      return pts(box4(a0, a1, foot, end));   // its hole in the slabs
    }
    const stopAt = (p, q, y0, y1, hb = 0) => { const A = at(p), B = at(q); P.stops.push({ r: [...A, ...B], hb, y0, y1 }); };
    const rail = (p, q, y, style = 'steel') => { stopAt(p, q, y - 0.2, y + 1.05, 0.03); P.rails.push({ style, r: [...at(p), ...at(q)], y }); };
    const way = (a, d, da, dd, w = 2) => { const { A, ux, uz } = dir([a, d], [a + da, d + dd]); P.navs.push({ x: A[0], z: A[1], nx: ux, nz: uz, w, tight: true }); };
    // a marksman's way: path [[a, d, y] …] from outside a door, the window he stands at and where he looks
    const post = (path, look) => { const e = path[path.length - 1], { A, ux, uz } = dir([e[0], e[1]], [e[0] + look[0], e[1] + look[1]]); P.posts.push({ path: path.map(([a, d, y]) => [...at([a, d]), y]), y: e[2], spot: { x: A[0], z: A[1], yaw: Math.atan2(-ux, -uz) } }); };
    // a solid thing of any outline from y0 to y1, a body stopped at its sides
    const mass = (y0, y1, list) => { slab(y0, y1, pts(list)); list.forEach((p, i) => stopAt(p, list[(i + 1) % list.length], y0, y1)); };
    const deck = (y0, y, list, look = 'wood') => { slab(y0 > 0.5 ? y0 : -3, y, pts(list)); P.decks.push({ pts: pts(list), ring: ring(pts(list)), y0, y, look }); };   // a raised floor inside, drawn with its sides
    const trim = (p, q, y0, y1, look, w = 0.1) => P.trims.push({ r: [...at(p), ...at(q)], y0, y1, look, w });   // the edge of a floor, a beam: drawn alone
    return { M, at, pts, wall, room, thing, ramp, steps, stairs, stopAt, rail, way, post, mass, deck, trim, face: (p, q, o, y0, y1, ops, more) => face(M(p), M(q), M(o), y0, y1, ops, more), slab: (y0, y, list, holes) => slab(y0, y, pts(list), holes), low: (y, list) => low(y, pts(list)), shell: (list, y0, y1, o) => shell(pts(list), y0, y1, o) };
  }
  return { P, view, ring, W };
}

// openings: a door with its leaf, a gap in a wall, a pane; a: from, w: how wide, y: the level of the floor
const door = (a, y = 0, w = 1.1, leaf = 'plain', h = 2.12) => ({ a, b: a + w, y0: y, y1: y + h, pass: true, leaf });
const gap = (a, b, y = 0, h = 2.5) => ({ a, b, y0: y, y1: y + h, pass: true });
const pane = (a, b, y0, y1, win = {}) => ({ a, b, y0, y1, win });
const inRing = (list, x, z) => { for (const q of list) { let c = false; const r = q.ring, n = r.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; if (c) return q; } return null; };

export { WALL, box4, cut, door, gap, inRing, pane, planKit };
