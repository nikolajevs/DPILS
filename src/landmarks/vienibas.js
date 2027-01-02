import { polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, sh } from '../core/util.js';
import { terrainH } from '../world/terrain.js';
import { WH } from '../world/walkgrid.js';
import { lmBar, lmWF } from './helpers.js';
import { BLACK, solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { A, BAYS, BED, BINS, CABINETS, COBBLED, CONTAINERS, FLAGPOLES, ISLANDS, SIGNS, SMALL, STONE, TACTILE, VN_A, WEST, vnSolids } from './vienibas-street.mjs';

/* ---------- Vienības iela ----------
   Its houses are described in src/landmarks/vienibas-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/vienibas-street.mjs; its railings, hedges and fences are data
   (tools/school-hand.js); the stretch before the Unity House is src/landmarks/vienibas-rigas.js. Here is what lies and stands on its
   walks: the round cobbles behind the kerb and on the islands, the yellow ribbed pavers at the crossings and along the platform, the
   signs, the containers, the bins, the cabinets of the cables, the poles with banners at the corner of Rīgas iela; and the bays of house 5. */
const YELLOW = '#c2a044', PLASTER = hb('#ceb091'), FOOT = hb('#8f8a83'), LEDGE = hb('#c3a07a'), GLASS = hb('#3d4a53'), FRAME = hb('#eeece6'), IRON = hb('#2a2826');
/* A three-sided bay of two storeys on the front F, its middle s metres along it: a rough foot, a ledge between the storeys, windows in
   its three faces, a cornice and on it a balcony with an iron rail */
function bay(G, F, s, { wide, front, deep, h, foot }) {
  const [x0, , z0] = F.at(s, 0, -deep / 2), up = foot - terrainH(x0, z0), at = (v, y, o) => F.at(s + v, y + up, -o);
  const ring = e => { const k = e * 0.45; return [[-wide / 2 - e, 0], [-front / 2 - k, deep + e], [front / 2 + k, deep + e], [wide / 2 + e, 0]]; };
  const belt = (y0, y1, e, col) => { const R = ring(e); for (let i = 0; i < 3; i++) { const [a, b] = [R[i], R[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nv = (a[1] - b[1]) / l, no = (b[0] - a[0]) / l; polyA(G, [at(a[0], y0, a[1]), at(b[0], y0, b[1]), at(b[0], y1, b[1]), at(a[0], y1, a[1])], i === 1 ? col : sh(col, 0.96), F.tx * nv + F.nx * no, 0, F.tz * nv + F.nz * no); } };
  const lid = (y, e, col, n) => polyA(G, ring(e).map(([v, o]) => at(v, y, o)), col, 0, n, 0);
  belt(-1, 0.95, 0.06, FOOT); lid(0.95, 0.06, FOOT, 1); belt(0.95, h - 0.1, 0, PLASTER); belt(3.95, 4.15, 0.08, LEDGE); lid(3.95, 0.08, sh(LEDGE, 0.7), -1); lid(4.15, 0.08, LEDGE, 1); belt(h - 0.35, h, 0.16, LEDGE); lid(h - 0.35, 0.16, sh(LEDGE, 0.7), -1); lid(h, 0.16, sh(LEDGE, 0.95), 1);
  const R = ring(0);
  for (let i = 0; i < 3; i++) {
    const [a, b] = [R[i], R[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tv = (b[0] - a[0]) / l, to = (b[1] - a[1]) / l, n = [F.tx * -to + F.nx * tv, F.tz * -to + F.nz * tv], w = i === 1 ? 1.45 : 0.82;
    const pane = (u0, u1, y0, y1, d, col) => polyA(G, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]].map(([u, y]) => at(a[0] + tv * u - to * d, y, a[1] + to * u + tv * d)), col, n[0], 0, n[1]);
    for (const [y0, y1] of [[1.7, 3.45], [4.85, 6.6]]) {
      const u0 = l / 2 - w / 2, u1 = l / 2 + w / 2; pane(u0 - 0.07, u1 + 0.07, y0 - 0.07, y1 + 0.07, 0.015, FRAME);
      for (let k = 0, m = i === 1 ? 2 : 1; k < m; k++) { const p = u0 + (u1 - u0) * k / m + 0.04, q = u0 + (u1 - u0) * (k + 1) / m - 0.04; pane(p, q, y0 + 0.03, y1 - 0.5, 0.025, GLASS); pane(p, q, y1 - 0.42, y1 - 0.04, 0.025, GLASS); }
      pane(u0 - 0.14, u1 + 0.14, y0 - 0.17, y0 - 0.07, 0.05, LEDGE);
    }
  }
  const T = ring(0.06); for (let i = 0; i < 3; i++) { const [a, b] = [T[i], T[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.16), P = (k, y) => at(a[0] + (b[0] - a[0]) * k / n, h + y, a[1] + (b[1] - a[1]) * k / n); for (const y of [0.1, 0.95]) lmBar(G, P(0, y), P(n, y), 0.045, IRON); for (let k = 0; k <= n; k++) lmBar(G, P(k, 0.02), P(k, 0.95), k % n ? 0.018 : 0.05, IRON); }
}
function lmVienibasIela(K) {
  const G = K.plain, on = new Map(), of = X => on.get(X) || on.set(X, streetThings(G, X)).get(X), each = (L, what) => { for (const [X, ...q] of L) of(X)[what](...q); };
  each(SIGNS, 'sign'); each(CABINETS, 'cabinet'); each(BINS, 'bin');
  // each of these with its banner, which falls with it
  for (const [X, s, d, col] of FLAGPOLES) of(X).flagpole(s, d, G => { const [, , ux, uz] = X.mid(s), P = (u, y) => { const q = X.at(s + u, d); return [q[0], y, q[1]]; };
    for (const g of [1, -1]) polyA(G, [P(0.06, 2.6), P(0.66, 2.75), P(0.72, 7.6), P(0.06, 8.2)], sh(hb(col), g > 0 ? 1 : 0.88), -uz * g, 0, ux * g); });
  for (const [X, s, d, n, cols] of CONTAINERS) for (let i = 0; i < n; i++) {
    const { box } = of(X), u = s + (i - (n - 1) / 2) * 1.4, c = hb(cols[i % cols.length]); box(u, d, 0.6, 0.45, 0.2, 1.05, c); box(u, d, 0.66, 0.52, 1.05, 1.2, sh(c, 0.82));
    for (const q of [-0.5, 0.5]) for (const v of [-0.35, 0.35]) box(u + q, d + v, 0.05, 0.05, 0, 0.2, BLACK);
  }
  for (const [X, s0, s1, w] of SMALL) of(X).box((s0 + s1) / 2, 0, (s1 - s0) / 2, w, 0, WH, hb('#8a867e'));
  const { patch, done } = streetPatches(), kerb = s => VN_A.kerbAt(WEST, s) - 0.14;
  for (const [s0, s1] of COBBLED) for (let s = s0; s < s1 - 0.01; s += 3) { const e = Math.min(s1, s + 3); patch(A.at, s, e, kerb(s) - BED, kerb(s), STONE, LAY.FIELD, undefined, undefined, false, kerb(e) - BED, kerb(e)); }
  for (const [s0, s1, d0, d1, e0, e1] of TACTILE) patch(A.at, s0, s1, d0, d1, YELLOW, LAY.FLAT, undefined, undefined, false, e0, e1);
  for (const [X, s0, s1, d0, d1, e0, e1] of ISLANDS) patch(X.at, s0, s1, d0, d1, STONE, LAY.FIELD, WH, undefined, false, e0, e1);
  done(); solidThings(vnSolids());
  const front = lmWF(BAYS.a, BAYS.b); for (const s of BAYS.at) bay(G, front, s, BAYS);
}

export { lmVienibasIela };
