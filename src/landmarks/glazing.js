import { STATE } from '../core/state.js';

/* ---------- the glass of the landmarks, for what breaks it (src/game/glass.js) ----------
   The windows and shop fronts of the stations, schools, shops and the other special buildings are tiles of their own
   atlases laid on the walls (helpers.js lmWall and a few like it). An atlas notes where in a tile it paints glass
   (paneMark, called by its own glass()), and a wall notes each tile it lays (glaze): together, the panes one can hit.
   The heights are kept as the builder counts them; glass.js puts the ground under them once (raise). */
let marks = null;
const paneMark = (x, y, w, h) => { if (marks) marks.push([x, y, x + w, y + h]); };   // metres from the top left of the tile
// a bar painted over the glass from edge to edge parts the pane it crosses in two
function paneBar(x, y, w, h) {
  if (!marks) return; const add = [], E = 0.03;
  for (const q of marks) {
    if (w < 0.2 && x > q[0] + E && x + w < q[2] - E && y < q[1] + E && y + h > q[3] - E) { add.push([x + w, q[1], q[2], q[3]]); q[2] = x; }
    else if (h < 0.2 && y > q[1] + E && y + h < q[3] - E && x < q[0] + E && x + w > q[2] - E) { add.push([q[0], y + h, q[2], q[3]]); q[3] = y; }
  }
  marks.push(...add);
}
// draws a tile w × h metres and gives its panes as shares of it, [x0, y0, x1, y1]; one painted inside another is no pane of its own
function tilePanes(draw, w, h) {
  marks = []; draw(); const m = marks; marks = null;
  return m.filter((q, i) => q[2] - q[0] > 0.12 && q[3] - q[1] > 0.12 && !m.some((p, k) => k !== i && p[0] <= q[0] && p[1] <= q[1] && p[2] >= q[2] && p[3] >= q[3] && (k < i || p[2] - p[0] > q[2] - q[0] || p[3] - p[1] > q[3] - q[1])))
    .map(q => [Math.max(0, q[0] / w), Math.max(0, q[1] / h), Math.min(1, q[2] / w), Math.min(1, q[3] / h)]);
}
const CELL = 20, GRID = new Map(), known = new Set(), key = (i, j) => (i + 2000) * 4096 + j + 2000;
/* The tile t lies on the plane d behind the wall F (helpers.js lmWF), from s0 to s1 along it and y0 to y1 up (as the builder
   counts heights), seen between ya and yb. A tile is laid with its left side at s1. */
function glaze(F, s0, s1, y0, y1, d, t, ya = y0, yb = y1) {
  if (!t.glass || !t.glass.length) return;
  const o = F.at(0, 0, d), m = F.at((s0 + s1) / 2, ya, d), up = STATE.GBC ? STATE.GBC(m[0], ya, m[2]) : 0;
  const id = Math.round(m[0] * 10) + ':' + Math.round((ya + up) * 10) + ':' + Math.round(m[2] * 10) + ':' + Math.round(F.nx * 3); if (known.has(id)) return; known.add(id);   // built again near the eye
  const g = { x1: o[0], z1: o[2], tx: F.tx, tz: F.tz, nx: F.nx, nz: F.nz, deep: Math.max(0, d), sill: ya + up, s0, s1, y0: y0 + up, y1: y1 + up, ya: ya + up, yb: yb + up, t, mid: [m[0], m[2]] };
  const A = F.at(s0, 0, d), B = F.at(s1, 0, d);
  for (let i = Math.floor((Math.min(A[0], B[0]) - 1.5) / CELL); i <= Math.floor((Math.max(A[0], B[0]) + 1.5) / CELL); i++) for (let j = Math.floor((Math.min(A[2], B[2]) - 1.5) / CELL); j <= Math.floor((Math.max(A[2], B[2]) + 1.5) / CELL); j++) {
    const k = key(i, j); let l = GRID.get(k); if (!l) GRID.set(k, l = []); l.push(g);
  }
}
// onto the ground it stands on: its heights absolute, as it is drawn
function raise(g, terrainH) {
  if (!g.mid) return g; const h = terrainH(g.mid[0], g.mid[1]); g.mid = null;
  g.sill += h; g.y0 += h; g.y1 += h; g.ya += h; g.yb += h; return g;
}
// its panes as [s0, s1, y0, y1], y absolute
const glazedPanes = g => g.t.glass.map(q => [g.s1 - q[2] * (g.s1 - g.s0), g.s1 - q[0] * (g.s1 - g.s0), Math.max(g.ya, g.y1 - q[3] * (g.y1 - g.y0)), Math.min(g.yb, g.y1 - q[1] * (g.y1 - g.y0))]);
const glazedAt = (x, z) => GRID.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];
function glazedRound(x, z, R) {
  const out = new Set(); for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) for (const g of GRID.get(key(i, j)) || []) out.add(g);
  return out;
}
// the tiles that lie in the openings [{ x, z, tx, tz, nx, nz, s0, s1 }] of a shop are gone: real glass stands there (src/buildings/shop-draw.js)
function unglaze(holes) {
  const gone = new Set(); for (const o of holes) for (const g of glazedRound(o.x + o.tx * (o.s0 + o.s1) / 2, o.z + o.tz * (o.s0 + o.s1) / 2, (o.s1 - o.s0) / 2 + 2)) { const m = g.mid; if (!m || g.nx * o.nx + g.nz * o.nz < 0.9) continue; const s = (m[0] - o.x) * o.tx + (m[1] - o.z) * o.tz, d = (m[0] - o.x) * o.nx + (m[1] - o.z) * o.nz; if (s > o.s0 && s < o.s1 && Math.abs(d) < 0.9) gone.add(g); }
  if (gone.size) for (const [k, l] of GRID) if (l.some(g => gone.has(g))) GRID.set(k, l.filter(g => !gone.has(g)));
}
export { glaze, glazedAt, glazedPanes, glazedRound, paneBar, paneMark, raise, tilePanes, unglaze };
