import { polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { hb, sh } from '../core/util.js';
import { walkH } from '../world/walkgrid.js';
import { bench } from './bench.js';
import { lmBoxW, lmWF } from './helpers.js';
import { solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { A, ARCADE, BENCHES, BINS, CABINETS, PIT, PIT_AT, SIGNS, TACTILE, ctSolids } from './cietoksna-street.mjs';

/* ---------- Cietokšņa iela ----------
   Its houses are described in src/landmarks/cietoksna-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/cietoksna-street.mjs; its fences and low walls are data
   (tools/school-hand.js). Here is what lies and stands on its walks: the squares of earth round the trees, the yellow ribbed pavers
   along the platform, the signs, the bins, the cabinets of the cables, the benches, the arcade by the gymnasium. */
const YELLOW = '#c2a044', PLASTER = hb('#d6d3cb'), FOOT = hb('#85888a');
/* The arcade of the gymnasium: round arches on piers with a dark foot, a cap along the top. Its face looks to the street */
function arcade(G, { a, b, n, pier, deep, h }) {
  const F = lmWF(A.at(...b), A.at(...a)), far = v => { const q = F.at(v, 0, deep); return [q[0], q[2]]; }, R = lmWF(far(F.L), far(0));   // R: the same wall from the yard
  const block = (s0, s1, y0, y1, o, col) => { lmBoxW(G, F, s0, s1, y0, y1, -o, deep + o, col); lmBoxW(G, R, F.L - s1, F.L - s0, y0, y1, -o, deep + o, col); };
  const w = F.L / n, r = w / 2 - pier, spring = h - 1.05 - r, N = 14;
  for (let i = 0; i <= n; i++) { const c = Math.max(pier, Math.min(F.L - pier, i * w)); block(c - pier, c + pier, 0.95, spring, 0, PLASTER); block(c - pier - 0.03, c + pier + 0.03, -0.3, 0.95, 0.03, FOOT); block(c - pier - 0.06, c + pier + 0.06, spring - 0.14, spring, 0.06, sh(PLASTER, 1.05)); }
  block(0, F.L, h - 0.14, h, 0.08, sh(PLASTER, 0.96));
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * w, P = Array.from({ length: N + 1 }, (_, k) => { const t = Math.PI * k / N; return [c - r * Math.cos(t), spring + r * Math.sin(t)]; }), top = h - 0.14;
    const wall = (s0, y0, s1, y1) => { for (const [d, g] of [[0, 1], [deep, -1]]) polyA(G, [F.at(s0, y0, d), F.at(s1, y1, d), F.at(s1, top, d), F.at(s0, top, d)], PLASTER, F.nx * g, 0, F.nz * g); };
    wall(i ? c - w / 2 : 0, spring, c - r, spring); wall(c + r, spring, i < n - 1 ? c + w / 2 : F.L, spring);
    for (let k = 0; k < N; k++) {
      const [s0, y0] = P[k], [s1, y1] = P[k + 1]; wall(s0, y0, s1, y1); const m = Math.PI * (k + 0.5) / N, ns = Math.cos(m), ny = -Math.sin(m);
      polyA(G, [F.at(s0, y0, 0), F.at(s1, y1, 0), F.at(s1, y1, deep), F.at(s0, y0, deep)], sh(PLASTER, 0.86), F.tx * ns, ny, F.tz * ns);
      const o = ([s, y]) => [c + (s - c) * 1.1, spring + (y - spring) * 1.1], [u0, v0] = o(P[k]), [u1, v1] = o(P[k + 1]);   // the moulding round it
      polyA(G, [F.at(s0, y0, -0.05), F.at(s1, y1, -0.05), F.at(u1, v1, -0.05), F.at(u0, v0, -0.05)], sh(PLASTER, 1.04), F.nx, 0, F.nz);
    }
  }
}
function lmCietoksna(K) {
  const G = K.plain, on = new Map(), of = X => on.get(X) || on.set(X, streetThings(G, X)).get(X);
  for (const [X, ...q] of SIGNS) of(X).sign(...q);
  for (const [X, ...q] of CABINETS) of(X).cabinet(...q);
  for (const [X, ...q] of BINS) of(X).bin(...q);
  for (const [X, s, d, look] of BENCHES) { const [x, z] = X.at(s, d), [, , ux, uz] = X.mid(s); bench(x, z, Math.atan2(-uz * look, -ux * look), { length: 1.8, floor: walkH(x, z) }); }
  const { patch, pit, done } = streetPatches();
  for (const [s, d] of PIT_AT) pit(A.at, s, d, ...PIT);
  for (const [s0, s1, d0, d1, e0, e1] of TACTILE) patch(A.at, s0, s1, d0, d1, YELLOW, LAY.FLAT, undefined, undefined, false, e0, e1);
  done(); arcade(G, ARCADE); solidThings(ctSolids());
}

export { lmCietoksna };
