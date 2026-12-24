import * as THREE from 'three';

/* ---------- a sleeper near the eye ----------
   x across the track, z along it, y up from the stone; as wide as the track needs it, 2.7 m (src/world/track-material.js moves
   the ends of the long ones at the points). aS: the share of the height of the sleeper a vertex stands on, its stuff
   (0 concrete, 1 wood, 2 iron, 3 stone). full: with the plates, the bolts or spikes and the loose stones round it. */
const GAUGE = 0.76, HALF = 1.35;
function sleeperGeometry(concrete, full) {
  const P = [], N = [], C = [], S = [];
  let seed = concrete ? 77 : 1234; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // a triangle: its corners [x, y, z, share], facing away from the point m
  const tri = (a, b, c, m, col, mat) => {
    const u = [b[0] - a[0], b[1] + (b[3] - a[3]) * 0.045 - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] + (c[3] - a[3]) * 0.045 - a[1], c[2] - a[2]];   // 0.045: about the height of a sleeper over the stone
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    const out = n[0] * (a[0] - m[0]) + n[1] * (a[1] + a[3] * 0.045 - m[1]) + n[2] * (a[2] - m[2]) > 0; if (!out) n = n.map(q => -q);
    for (const p of out ? [a, b, c] : [a, c, b]) { P.push(p[0], p[1], p[2]); N.push(...n); C.push(...col); S.push(p[3], mat); }
  };
  const quad = (a, b, c, d, m, col, mat) => { tri(a, b, c, m, col, mat); tri(a, c, d, m, col, mat); };
  const block = (cx, cz, hx, hz, y0, y1, share, col, mat, top = 1) => {
    const m = [cx, (y0 + y1) / 2 + share * 0.045, cz], k = (sx, sz, y, t) => [cx + sx * hx * t, y, cz + sz * hz * t, share], R = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    R.forEach(([a, b], i) => { const [c, d] = R[(i + 1) % 4]; quad(k(a, b, y0, 1), k(c, d, y0, 1), k(c, d, y1, top), k(a, b, y1, top), m, col, mat); });
    quad(...R.map(([a, b]) => k(a, b, y1, top)), m, col, mat);
  };
  const W = [1, 1, 1];
  // the body: its cross-sections along x — half width at the foot, at the shoulder, on the top, the share of the height
  const secs = concrete
    ? [[-HALF, 0.15, 0.128, 0.105, 0.8], [-1.02, 0.15, 0.128, 0.105, 1], [-0.52, 0.148, 0.126, 0.103, 1], [-0.3, 0.135, 0.115, 0.095, 0.55], [0.3, 0.135, 0.115, 0.095, 0.55], [0.52, 0.148, 0.126, 0.103, 1], [1.02, 0.15, 0.128, 0.105, 1], [HALF, 0.15, 0.128, 0.105, 0.8]]
    : [[-HALF, 0.125, 0.125, 0.114, 0.94], [-1.02, 0.125, 0.125, 0.114, 1], [1.02, 0.125, 0.125, 0.114, 1], [HALF, 0.125, 0.125, 0.114, 0.94]];
  const mat = concrete ? 0 : 1, ring = ([x, a, b, c, h]) => [[x, 0, -a, 0], [x, 0, -b, h * 0.76], [x, 0, -c, h], [x, 0, c, h], [x, 0, b, h * 0.76], [x, 0, a, 0]];
  for (let i = 0; i < secs.length - 1; i++) { const A = ring(secs[i]), B = ring(secs[i + 1]); for (let k = 0; k < 5; k++) quad(A[k], B[k], B[k + 1], A[k + 1], [(secs[i][0] + secs[i + 1][0]) / 2, 0, 0], W, mat); }
  for (const e of [0, secs.length - 1]) { const A = ring(secs[e]); for (let k = 1; k < 5; k++) tri(A[0], A[k], A[k + 1], [0, 0, 0], W, mat); }
  if (full) {
    const IRON = [0.34, 0.25, 0.2], NUT = [0.42, 0.31, 0.24];
    for (const s of [-1, 1]) {
      const x = s * GAUGE; block(x, 0, 0.18, 0.08, -0.002, 0.013, 1, IRON, 2, 0.97);
      if (concrete) for (const q of [-1, 1]) {   // the clamp on the foot of the rail with its bolt, the bolt of the plate beside it
        block(x + q * 0.082, 0, 0.034, 0.03, 0.012, 0.034, 1, IRON, 2, 0.8); block(x + q * 0.09, 0, 0.017, 0.017, 0.034, 0.052, 1, NUT, 2, 0.9); block(x + q * 0.09, 0, 0.009, 0.009, 0.052, 0.076, 1, NUT, 2, 0.9);
        block(x + q * 0.148, 0, 0.016, 0.016, 0.012, 0.03, 1, NUT, 2, 0.85);
      } else for (const [q, z] of [[-1, 0.045], [1, -0.045], [1, 0.045], [-1.95, -0.04], [1.95, 0.04]]) block(x + q * 0.074, z, 0.013, 0.013, 0.012, 0.034, 1, NUT, 2, 1.15);
    }
    // loose stones: eight-sided lumps, most of them in the bed between this sleeper and the next, a few on it
    const TONE = [[0.62, 0.6, 0.58], [0.52, 0.51, 0.5], [0.66, 0.61, 0.54], [0.64, 0.55, 0.51], [0.74, 0.72, 0.67]];
    for (let k = 0; k < 26; k++) {
      const on = k < 3; let x = (rnd() * 2 - 1) * 1.62, z = on ? (rnd() - 0.5) * 0.16 : (rnd() < 0.5 ? -1 : 1) * (0.17 + rnd() * 0.12); if (Math.abs(Math.abs(x) - GAUGE) < (on ? 0.24 : 0.1)) x += 0.27;
      const r = 0.017 + 0.016 * rnd(), a = rnd() * 6.28, col = TONE[Math.floor(rnd() * 5)], c = [x, on ? 0.008 : 0.004, z];
      const pt = (dx, dy, dz) => { const j = 0.75 + 0.5 * rnd(), X = dx * j * r, Z = dz * j * r * 0.8; return [x + X * Math.cos(a) - Z * Math.sin(a), Math.max(0, c[1] + dy * j * r * 0.8), z + X * Math.sin(a) + Z * Math.cos(a), on ? 1 : 0]; };
      const T = pt(0.2, 1, 0.1), E = [pt(1, 0.25, 0.1), pt(0.2, 0.35, 1), pt(-1, 0.2, 0.3), pt(-0.3, 0.4, -1)], F = E.map(e => [x + (e[0] - x) * 1.05, 0, z + (e[2] - z) * 1.05, e[3]]), m = [x, c[1] + (on ? 0.045 : 0), z];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(T, E[i], E[j], m, col, 3); quad(E[i], E[j], F[j], F[i], m, col, 3); }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2));
  return g;
}

export { GAUGE, sleeperGeometry };
