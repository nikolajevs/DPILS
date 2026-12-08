import { lmBar, lmBoxL } from './helpers.js';
import { lmW } from './core.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { terrainH } from '../world/terrain.js';
import { RA, rigasArchH, rigasArchPoint } from '../world/rigas-arch.js';

/* The single arched opening below the Daugava flood dike at the old Rīgas iela landing. The broad, shallow vault,
   pale concrete spandrel, block-faced cheeks and simple rail across the crown follow the September 2011 view. */
function lmRigasArch(K) {
  const oldGBC = STATE.GBC;
  STATE.GBC = (x, y, z) => -terrainH(x, z);
  const G = K.plain, F = [RA.x, RA.z, RA.tx, RA.tz], FRONT = 0.5, BACK = 5.5, HALF = 6.4, OPEN = 3.65, OUT = 4.15, TOP = 2.55;
  const CON = hb('#9c9a94'), EDGE = hb('#858179'), STONE = hb('#938b82'), SOFFIT = hb('#625e58'), ASPH = hb('#514e4a'), CRACK = hb('#353331');
  const at = (t, v, y) => { const p = rigasArchPoint(t, v); return [p[0], y, p[1]]; };
  const face = (P, c, n) => polyA(G, P, c, n[0], n[1], n[2]);
  const nFront = [-RA.tx, 0, -RA.tz], nBack = [RA.tx, 0, RA.tz], wallTop = TOP;
  const floor = t => rigasArchH(t), spring = t => floor(t) + 1.48;
  const inner = (t, a) => [OPEN * Math.cos(a), spring(t) + 1.84 * Math.sin(a)];
  const outer = (t, a) => [(OUT + 0.02) * Math.cos(a), spring(t) - 0.06 + 2.04 * Math.sin(a)];
  const wallBase = t => {
    let h = floor(t) - 0.65;
    for (const v of [-HALF, -3.5, 0, 3.5, HALF]) { const p = rigasArchPoint(t, v); h = Math.min(h, terrainH(p[0], p[1]) - 0.55); }
    return h;
  };

  // The ramp is a real heightfield cut, not a decal: the player's feet and bullets use the same path under the vault.
  const steps = 18, width = 2.12;
  for (let i = 0; i < steps; i++) {
    const a = FRONT - 1.5 + i * (BACK - FRONT + 3) / steps, b = FRONT - 1.5 + (i + 1) * (BACK - FRONT + 3) / steps, h0 = floor(a) + 0.055, h1 = floor(b) + 0.055;
    const col = sh(ASPH, i % 5 === 0 ? 0.94 : 1.0);
    face([at(a, -width, h0), at(b, -width, h1), at(b, width, h1), at(a, width, h0)], col, [0, 1, 0]);
  }
  // Fine broken joints in the old asphalt, kept sparse so they read as wear from close up rather than as markings.
  for (const [t, v] of [[1.4, -1.5], [4.1, 0.2]]) {
    const y = floor(t) + 0.1;
    lmBar(G, at(t, v, y), at(t + 0.75, v + 0.7, floor(t + 0.75) + 0.1), 0.035, CRACK);
    if (t > 4 && t < 12) lmBar(G, at(t + 0.55, v + 0.45, floor(t + 0.55) + 0.11), at(t + 0.95, v + 0.15, floor(t + 0.95) + 0.11), 0.025, CRACK);
  }

  function portal(t, normal) {
    const base = wallBase(t), nSeg = 28;
    // The blockwork cheeks stop at the springing line; the arch ring and concrete spandrel make a true open profile.
    for (const sign of [-1, 1]) {
      const lo = sign < 0 ? -HALF : OUT + 0.02, hi = sign < 0 ? -OUT - 0.02 : HALF;
      for (let row = 0, y0 = base; y0 < wallTop - 0.02; row++, y0 += 0.62) {
        const y1 = Math.min(wallTop, y0 + 0.58), count = Math.ceil((hi - lo) / 1.12), w = (hi - lo) / count;
        for (let k = 0; k < count; k++) {
          const v0 = lo + k * w + (row % 2 ? w * 0.12 : 0), v1 = lo + (k + 1) * w - 0.035;
          const shade = [0.91, 0.97, 1.03, 0.94][(k + row * 3) % 4];
          face([at(t, v0, y0), at(t, v1, y0), at(t, v1, y1), at(t, v0, y1)], sh(STONE, shade), normal);
        }
      }
    }
    for (let i = 0; i < nSeg; i++) {
      const a0 = Math.PI - i * Math.PI / nSeg, a1 = Math.PI - (i + 1) * Math.PI / nSeg;
      const o0 = outer(t, a0), o1 = outer(t, a1), i0 = inner(t, a0), i1 = inner(t, a1);
      const block = i === 13 || i === 14 ? hb('#c6c2ba') : sh(EDGE, i % 2 ? 0.96 : 1.04);
      face([at(t, o0[0], o0[1]), at(t, o1[0], o1[1]), at(t, i1[0], i1[1]), at(t, i0[0], i0[1])], block, normal);
      const upper0 = outer(t, a0), upper1 = outer(t, a1);
      face([at(t, upper0[0], upper0[1]), at(t, upper1[0], upper1[1]), at(t, upper1[0], wallTop), at(t, upper0[0], wallTop)], sh(CON, 0.98 + (i % 3) * 0.025), normal);
    }
  }

  portal(FRONT, nFront); portal(BACK, nBack);

  // The barrel is a short sloping concrete vault: arch soffit, spring walls and the dark, recessed inner surface.
  const nSeg = 28;
  for (let i = 0; i < nSeg; i++) {
    const a0 = Math.PI - i * Math.PI / nSeg, a1 = Math.PI - (i + 1) * Math.PI / nSeg, p0 = inner(FRONT, a0), p1 = inner(FRONT, a1), q0 = inner(BACK, a0), q1 = inner(BACK, a1);
    face([at(FRONT, p0[0], p0[1]), at(FRONT, p1[0], p1[1]), at(BACK, q1[0], q1[1]), at(BACK, q0[0], q0[1])], sh(SOFFIT, i % 4 === 0 ? 1.08 : 1), [-RA.tz * Math.cos((a0 + a1) / 2), -Math.sin((a0 + a1) / 2), RA.tx * Math.cos((a0 + a1) / 2)]);
  }
  for (const sign of [-1, 1]) {
    const v = sign * OPEN, s0 = spring(FRONT), s1 = spring(BACK), f0 = floor(FRONT), f1 = floor(BACK);
    face([at(FRONT, v, f0), at(BACK, v, f1), at(BACK, v, s1), at(FRONT, v, s0)], SOFFIT, [sign * RA.tz, 0, -sign * RA.tx]);
  }
  // Close the masonry cheeks through the full depth, while leaving the arched opening unobstructed.
  for (const sign of [-1, 1]) {
    const v0 = sign < 0 ? -HALF : HALF - 0.38, v1 = sign < 0 ? -HALF + 0.38 : HALF;
    lmBoxL(G, F, FRONT, BACK, v0, v1, wallBase(FRONT), wallTop, sh(EDGE, 0.86));
  }

  // The concrete coping follows the face; the sloping bank stays earth-covered above the short barrel.
  lmBoxL(G, F, FRONT - 0.22, FRONT + 0.22, -HALF - 0.18, HALF + 0.18, TOP - 0.12, TOP + 0.16, sh(CON, 0.9));
  const railT = FRONT - 0.08, rail = hb('#59615e'), post = hb('#aaa8a2'), railBase = TOP + 0.2, railTop = TOP + 0.94;
  for (let v = -HALF - 0.1; v <= HALF + 0.1; v += 0.9) lmBar(G, at(railT, v, railBase), at(railT, v, railTop), 0.085, post);
  for (const y of [railBase, railBase + 0.36, railTop]) lmBar(G, at(railT, -HALF - 0.1, y), at(railT, HALF + 0.1, y), y === railTop ? 0.11 : 0.045, rail);

  // A few faded spray-paint strokes on the river-side pier echo the 2011 photo without adding readable tags.
  const graffiti = hb('#4e514d'), teal = hb('#71887d'), gT = BACK + 0.025, gV = 5.3, gy = floor(BACK) + 0.3;
  for (const [a, b, w, c] of [
    [[0, 0], [0.12, 0.72], 0.065, graffiti], [[0.12, 0.72], [0.45, 0.8], 0.055, graffiti],
    [[0.45, 0.8], [0.32, 0.34], 0.05, graffiti], [[0.7, 0.1], [0.82, 0.55], 0.045, teal],
    [[0.82, 0.55], [1.05, 0.27], 0.045, teal], [[0.08, 1.04], [0.52, 1.12], 0.045, teal],
  ]) lmBar(G, at(gT, gV + a[0], gy + a[1]), at(gT, gV + b[0], gy + b[1]), w, c);
  STATE.GBC = oldGBC;
}

export { lmRigasArch };
