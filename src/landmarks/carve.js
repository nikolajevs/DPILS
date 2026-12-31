import { STATE } from '../core/state.js';
import { TERR, terrainH } from '../world/terrain.js';
import { unglaze } from './glazing.js';

/* ---------- openings cut through what is drawn already ----------
   The fronts of the shops are drawn in a dozen ways of their own (shops.js, latgola.js), as closed walls with glass painted
   on them. Where the plan of a shop (src/buildings/shops-plan.mjs) has an entrance, a gate or a window, everything that
   was drawn there goes: carve() takes the triangles made since mark() and cuts them along the sides of the opening — a
   box { x, z on the face of the wall, tx, tz along it, nx, nz out of it, s0, s1, y0, y1 absolute, out, deep: how far it
   reaches before and behind the face }. keep: a builder of the same kind that takes what was cut out of the builder of
   the glass (the glass of a window seen from afar, where nobody draws the inside). */
const builders = K => [K.plain, K.stone, K.globe, K.det, K.txt, ...K.walls].filter(Boolean);
const mark = list => list.map(b => (b.i ? b.i.length : b.ni));

// a corner of a triangle: x, y (absolute), z, then the other numbers of its vertex
function read(b, k, lift) {
  if (b.i) { const v = [b.p[3 * k], b.p[3 * k + 1], b.p[3 * k + 2], b.n[3 * k], b.n[3 * k + 1], b.n[3 * k + 2], b.t[2 * k], b.t[2 * k + 1], b.c[3 * k], b.c[3 * k + 1], b.c[3 * k + 2], b.l[k]]; v[1] += lift(v[0], v[2]); return v; }
  const v = [b.pos[3 * k], b.pos[3 * k + 1], b.pos[3 * k + 2], b.nrm[3 * k], b.nrm[3 * k + 1], b.nrm[3 * k + 2], b.col[3 * k], b.col[3 * k + 1], b.col[3 * k + 2]];
  if (b.tex) v.push(b.uv[2 * k], b.uv[2 * k + 1], b.inf[3 * k], b.inf[3 * k + 1], b.inf[3 * k + 2]); v[1] += lift(v[0], v[2]); return v;
}
function write(b, v, lift) {
  const y = v[1] - lift(v[0], v[2]);
  if (b.i) { b.p.push(v[0], y, v[2]); b.n.push(v[3], v[4], v[5]); b.t.push(v[6], v[7]); b.c.push(v[8], v[9], v[10]); b.l.push(v[11]); return b.p.length / 3 - 1; }
  const gbc = STATE.GBC, was = b.stuff; STATE.GBC = null; if (!b.tex) b.stuff = v[6] & 1 | (v[7] & 1) << 1 | (v[8] & 1) << 2;   // what it is made of stays (src/core/stuff.mjs)
  const k = b.vert(v[0], y, v[2], v[3] / 127, v[4] / 127, v[5] / 127, [v[6], v[7], v[8]], v[9], v[10], v[11], v[12], v[13]); STATE.GBC = gbc; b.stuff = was; return k;
}
const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
// the polygon P parted by a plane (side(v) > 0: the outer part): [the part outside, the part inside]
function part(P, side) {
  const out = [], ins = [], d = P.map(side), n = P.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; if (d[i] >= 0) out.push(P[i]); if (d[i] <= 0) ins.push(P[i]);
    if (d[i] * d[j] < 0) { const m = mix(P[i], P[j], d[i] / (d[i] - d[j])); out.push(m); ins.push(m); }
  }
  return [out.length > 2 ? out : null, ins.length > 2 ? ins : null];
}
const planes = o => { const S = v => (v[0] - o.x) * o.tx + (v[2] - o.z) * o.tz, N = v => (v[0] - o.x) * o.nx + (v[2] - o.z) * o.nz; return [v => o.s0 - S(v), v => S(v) - o.s1, v => o.y0 - v[1], v => v[1] - o.y1, v => N(v) - o.out, v => -o.deep - N(v)]; };
// the box round an opening in plan
const boxOf = o => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of [o.s0, o.s1]) for (const d of [o.out, -o.deep]) { const x = o.x + o.tx * s + o.nx * d, z = o.z + o.tz * s + o.nz * d; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0, z0, x1, z1]; };

function carve(list, from, holes, keep = null) {
  if (!holes.length) return; const lift = TERR.on ? terrainH : () => 0, H = holes.map(o => ({ o, bb: boxOf(o), planes: planes(o) }));
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const h of H) { x0 = Math.min(x0, h.bb[0]); z0 = Math.min(z0, h.bb[1]); x1 = Math.max(x1, h.bb[2]); z1 = Math.max(z1, h.bb[3]); }
  list.forEach((b, bi) => {
    const pos = b.i ? b.p : b.pos, idx = b.i ? b.i : b.idx, end = b.i ? b.i.length : b.ni, far = keep && keep.get(b); if (!pos) return;
    let w = from[bi]; const add = [];
    for (let i = from[bi]; i < end; i += 3) {
      const a = idx[i], c = idx[i + 1], e = idx[i + 2], ax = pos[3 * a], az = pos[3 * a + 2], cx = pos[3 * c], cz = pos[3 * c + 2], ex = pos[3 * e], ez = pos[3 * e + 2];
      const u0 = Math.min(ax, cx, ex), u1 = Math.max(ax, cx, ex), v0 = Math.min(az, cz, ez), v1 = Math.max(az, cz, ez); let polys = null;
      if (u1 >= x0 && u0 <= x1 && v1 >= z0 && v0 <= z1) for (const h of H) {
        const q = h.bb; if (u1 < q[0] || u0 > q[2] || v1 < q[1] || v0 > q[3]) continue;
        const was = polys || [[read(b, a, lift), read(b, c, lift), read(b, e, lift)]], next = []; let cut = false;
        for (const P of was) {
          let left = P; const outs = []; for (const side of h.planes) { const [o, n] = part(left, side); if (o) outs.push(o); left = n; if (!left) break; }
          if (!left) { next.push(P); continue; }
          cut = true; next.push(...outs); if (far && h.o.glass) { const k = left.map(v => write(far, v, lift)); for (let m = 1; m + 1 < k.length; m++) far.i.push(k[0], k[m], k[m + 1]); }
        }
        if (cut || polys) polys = next;
      }
      if (polys) add.push(...polys); else { idx[w] = a; idx[w + 1] = c; idx[w + 2] = e; w += 3; }
    }
    if (b.i) b.i.length = w; else b.ni = w;
    for (const P of add) { const k = P.map(v => write(b, v, lift)); for (let m = 1; m + 1 < k.length; m++) if (b.i) b.i.push(k[0], k[m], k[m + 1]); else b.tri(k[0], k[m], k[m + 1]); }
  });
}

/* What is cut for the plan of a shop whose floor lies at fa, its walls counted from gb: the doors and the gates to their
   heads, the panes of its front */
function shopHoles(plan, fa, gb) {
  const out = plan.doors.map(d => ({ x: d.x, z: d.z, tx: d.tx, tz: d.tz, nx: d.nx, nz: d.nz, s0: -d.w / 2, s1: d.w / 2, y0: fa - 0.015, y1: fa + d.ht, out: plan.reach || 0.7, deep: 0.8 }));
  for (const w of plan.wins) out.push({ x: w.x1, z: w.z1, tx: w.tx, tz: w.tz, nx: w.nx, nz: w.nz, s0: w.s0, s1: w.s1, y0: gb + w.y0, y1: gb + w.y1, out: 0.3, deep: 0.8, glass: true });
  return out;
}

// opens every store of plans in what the builders of list hold since from; the doors take the glass with them too, seen from afar
function openFronts(list, from, plans, keep) {
  for (const p of plans) { if (p.fa == null) continue; const holes = shopHoles(p, p.fa, p.gb); for (const h of holes) h.glass = true; carve(list, from, holes, keep); unglaze(holes); }
}

export { builders, mark, openFronts };
