/* ---------- what of the inside of a house shows through its windows and doors ----------
   The rooms of the houses and the shops are drawn near the eye, and from the street almost nothing of them shows: a line of
   sight into a house goes through one of its openings. By Unity square every fifth triangle of a phone's frame belonged to
   the shelves of the shops, for 1600 points of the picture (2026-12-27).

   addHouse takes what a house is open at: its doors and windows as the plan has them (src/buildings/houses.mjs, shops-plan.mjs).
   For an eye outside, each opening that is turned to it, in its view and not hidden by other houses is a rectangle on the
   screen, and a run of triangles shows only if its own rectangle on the screen meets one of them. From within the house, or
   from right by its walls, all of it is drawn. The glass of a home is drawn shut from farther than OPEN_R (src/render/
   materials.js), and so are the windows and the doors of a shop (its dark sheets, src/buildings/shop-draw.js): the rooms do not
   show through them, only what stands in the wall itself, the reveals and the frames. The door of a home stands open.
   Used by turnRuns (src/render/culling.js), only on the light page (LITE): a computer with a video
   card of its own gained nothing by it and lost 0.4 ms of the processor (2026-12-27); tools/openings-test.mjs checks it. */
const EDGE = 0.3;         // metres: an opening is taken wider by this on every side (the reveals, a frame, the sway of the plan)
const BY = 1.5;           // metres: an eye this near to the house sees all of it
const CELL = 64, GRID = new Map(), HOUSES = [];
const cellAt = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);

/* outer, inner: the rings of its walls; at: the level the heights are counted from (absolute);
   floor, top: of the inside, over it; doors, wins, gaps: of the plan (a door from its middle, heights over the floor);
   shop: its doors are shut from afar too, as its windows are; the gaps of a wall never */
function addHouse({ outer, inner, doors = [], wins = [], gaps = [] }, at, floor, top, shop = false) {
  const O = [], put = (x, z, q, s0, s1, y0, y1, far) => O.push(x + q.tx * (s0 - EDGE), z + q.tz * (s0 - EDGE), x + q.tx * (s1 + EDGE), z + q.tz * (s1 + EDGE), at + y0 - EDGE, at + y1 + EDGE, q.nx, q.nz, far);
  for (const d of doors) put(d.x, d.z, d, -d.w / 2, d.w / 2, Math.min(0, floor, d.lo ?? 0), floor + d.ht, shop ? 0 : 1);
  for (const w of [...wins, ...gaps]) put(w.x1, w.z1, w, Math.min(w.s0, w.s1), Math.max(w.s0, w.s1), w.y0, w.y1, gaps.includes(w) ? 1 : 0);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < outer.length; i += 2) { x0 = Math.min(x0, outer[i]); x1 = Math.max(x1, outer[i]); z0 = Math.min(z0, outer[i + 1]); z1 = Math.max(z1, outer[i + 1]); }
  const h = HOUSES.push({ outer, inner, x0, z0, x1, z1, y0: at + Math.min(0, floor) - 0.5, y1: at + top + 0.1, O: Float64Array.from(O), R: new Float64Array(5 * O.length / 9), n: 0, near: 0, all: true, seen: -1 }) - 1;
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = i * 8192 + j; if (!GRID.has(k)) GRID.set(k, []); GRID.get(k).push(h); }
  return h;
}

/* The house that holds the triangles from … to of the indices ix (P: the corners, x y z in world metres): twice its number, and
   one more when some of them stand in its walls; −1: none, or not all of them. OUT: so far a sill, a frame or a threshold may
   come out of its opening; IN: what the face of a wall may lie off its ring */
const OUT = 0.1, IN = 0.01;
function houseOf(P, ix, from, to) {
  const v = 3 * ix[from], near = GRID.get(cellAt(P[v], P[v + 2])); if (!near) return -1;
  next: for (const h of near) {
    const H = HOUSES[h]; let wall = 0;
    for (let j = from; j < to; j++) { const k = 3 * ix[j], x = P[k], y = P[k + 1], z = P[k + 2]; if (y < H.y0 || y > H.y1) continue next; if (!wall && !holds(H.inner, x, z, IN)) wall = 1; if (wall && !holds(H.outer, x, z, OUT)) continue next; }
    return 2 * h + wall;
  }
  return -1;
}
function holds(r, x, z, by) {   // whether (x, z) lies in the ring r, or no farther than by out of it
  const n = r.length; let c = false;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
  if (c) return true;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], t = Math.max(0, Math.min(1, ((x - r[i]) * dx + (z - r[i + 1]) * dz) / (dx * dx + dz * dz || 1))), ex = x - r[i] - t * dx, ez = z - r[i + 1] - t * dz; if (ex * ex + ez * ez < by * by) return true; }
  return false;
}

/* The eye of a frame: its place, the matrix of the screen (projection × view, column by column), the near plane and how far
   the openings are open; hidden(x0, z0, x1, z1, y1): whether other houses hide a box; whole: all is drawn (to compare). */
const E = { x: 0, y: 0, z: 0, m: null, near: 0.1, reach: 0, hidden: null, whole: false, no: 0 };
function look(x, y, z, m, near, reach, hidden, whole = false) { E.whole = whole; E.x = x; E.y = y; E.z = z; E.m = m; E.near = near; E.reach = reach; E.hidden = hidden; E.no++; }

const Q = new Float64Array(4);   // the last rectangle: x0, y0, x1, y1 on the screen, −1 … 1
// the rectangle round the corners (xs, zs) × (y0, y1) → 0 all of it behind the eye, 1 in Q
function flat(xs, zs, y0, y1) {
  const m = E.m; let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity, back = 0, n = 0;
  for (let i = 0; i < xs.length; i++) for (let k = 0; k < 2; k++) {
    const x = xs[i], z = zs[i], y = k ? y1 : y0, w = m[3] * x + m[7] * y + m[11] * z + m[15]; n++;
    if (w <= E.near) { back++; continue; }
    const u = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, v = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    if (u < ax) ax = u; if (u > bx) bx = u; if (v < ay) ay = v; if (v > by) by = v;
  }
  if (back === n) return 0; if (back) { ax = ay = -1; bx = by = 1; }
  Q[0] = ax; Q[1] = ay; Q[2] = bx; Q[3] = by; return 1;
}
const X2 = [0, 0], Z2 = [0, 0], X4 = [0, 0, 0, 0], Z4 = [0, 0, 0, 0];
// what the eye sees of the openings of house h: H.all, or H.n rectangles in H.R
function open(H) {
  H.seen = E.no; H.n = H.near = 0; H.all = E.whole || E.x > H.x0 - BY && E.x < H.x1 + BY && E.z > H.z0 - BY && E.z < H.z1 + BY; if (H.all) return;
  const O = H.O, R = H.R;
  for (let o = 0; o < O.length; o += 9) {
    const x0 = O[o], z0 = O[o + 1], x1 = O[o + 2], z1 = O[o + 3], y0 = O[o + 4], y1 = O[o + 5]; if ((E.x - x0) * O[o + 6] + (E.z - z0) * O[o + 7] < -EDGE) continue;
    const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((E.x - x0) * dx + (E.z - z0) * dz) / (dx * dx + dz * dz || 1))), dy = Math.max(0, y0 - E.y, E.y - y1); const near = O[o + 8] || Math.hypot(x0 + dx * t - E.x, z0 + dz * t - E.z, dy) <= E.reach ? 1 : 0;
    X2[0] = x0; X2[1] = x1; Z2[0] = z0; Z2[1] = z1; if (!flat(X2, Z2, y0, y1) || Q[0] > 1 || Q[1] > 1 || Q[2] < -1 || Q[3] < -1) continue;
    if (E.hidden && E.hidden(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y1)) continue;
    const k = 5 * H.n++; H.near += near; R[k + 4] = near; R[k] = Q[0]; R[k + 1] = Q[1]; R[k + 2] = Q[2]; R[k + 3] = Q[3];
  }
}
// home: what houseOf gave. Whether anything there shows at all
function opens(home) { const H = HOUSES[home >> 1]; if (H.seen !== E.no) open(H); return H.all || (home & 1 ? H.n : H.near) > 0; }
// whether the box at o of B does
function shows(home, B, o) {
  if (!opens(home)) return false; const H = HOUSES[home >> 1], wall = home & 1; if (H.all) return true;
  X4[0] = X4[3] = B[o]; X4[1] = X4[2] = B[o + 3]; Z4[0] = Z4[1] = B[o + 2]; Z4[2] = Z4[3] = B[o + 5];
  if (!flat(X4, Z4, B[o + 1], B[o + 4])) return false;
  const R = H.R; for (let k = 0; k < 5 * H.n; k += 5) if ((wall || R[k + 4]) && Q[0] <= R[k + 2] && Q[2] >= R[k] && Q[1] <= R[k + 3] && Q[3] >= R[k + 1]) return true;
  return false;
}

export { addHouse, houseOf, look, opens, shows };
