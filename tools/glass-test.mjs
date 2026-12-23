/* The pattern a pane of glass breaks in (src/render/fracture.mjs): its pieces must cover the pane with no gap and no overlap,
   and the piece found at a point must be the one cut there — the shader leaves out exactly what falls. Run by npm test. */
import { areaOf, pieceAt, piecePoly, pieces } from '../src/render/fracture.mjs';
import { glassTakes } from '../src/game/glass-sound.mjs';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.error('FAIL ' + m); } };
const PANES = [[1, [-0.3, 0.25, -0.6, 0.4]], [1, [-0.02, 0.5, -0.9, 0.05]], [2.4, [-1.2, 1.1, -1.5, 1.2]], [0.55, [-0.2, 0.2, -0.15, 0.15]]];
for (let s = 0; s < 256; s++) for (const [sc, r] of PANES) {
  let area = 0, wrong = 0, corners = 0;
  for (let k = 0; k < pieces(s); k++) {
    const p = piecePoly(s, sc, r, k); if (!p) continue;
    area += areaOf(p); corners = Math.max(corners, p.length);
    if (pieceAt(s, sc, p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length) !== k) wrong++;
  }
  ok(Math.abs(area / ((r[1] - r[0]) * (r[3] - r[2])) - 1) < 1e-3, `pattern ${s} × ${sc}: the pieces cover ${area}`);
  ok(!wrong, `pattern ${s} × ${sc}: ${wrong} pieces not found at their middle`);
  ok(corners <= 6 && pieces(s) <= 64, `pattern ${s}: ${corners} corners, ${pieces(s)} pieces`);   // a shard has six corners, a pane two words of bits
}
for (const [name, [, make]] of Object.entries(glassTakes)) { const d = make(24000); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); ok(m > 0.8 && m < 0.95 && d.every(Number.isFinite), `${name}: peak ${m}`); }
console.log(bad ? `glass: ${bad} of ${n} failed` : `glass: ${n} checks passed`); process.exit(bad ? 1 : 0);
