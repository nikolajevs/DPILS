import { lmBar, lmBoxL } from './helpers.js';
import { GB, polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { STATE } from '../core/state.js';
import { terrainH } from '../world/terrain.js';
import { M_ASPH } from '../world/data.js';
import { scene } from '../render/renderer.js';
import { RA, rigasArchH, rigasArchPoint } from '../world/rigas-arch.js';

/* The single arched opening below the Daugava flood dike at the old Rīgas iela landing. The broad, shallow vault,
   pale concrete spandrel, block-faced cheeks and simple rail across the crown follow the September 2011 view. */
function lmRigasArch(K) {
  const oldGBC = STATE.GBC;
  STATE.GBC = (x, y, z) => -terrainH(x, z);
  const G = K.plain, RAMP = new GB(false), F = [RA.x, RA.z, RA.tx, RA.tz], FRONT = 0.5, BACK = 5.5, HALF = 7.25, OPEN = 3.3, OUT = 3.8, TOP = 2.55;
  const CON = hb('#898782'), EDGE = hb('#7f7c76'), STONE = hb('#9a9690'), MORTAR = hb('#8c8881'), SOFFIT = hb('#706d67'), ASPH = hb('#83847f'), CRACK = hb('#454442');
  const at = (t, v, y) => { const p = rigasArchPoint(t, v); return [p[0], y, p[1]]; };
  const face = (P, c, n) => polyA(G, P, c, n[0], n[1], n[2]);
  const rampFace = (P, c) => polyA(RAMP, P, c, 0, 1, 0);
  const nFront = [-RA.tx, 0, -RA.tz], nBack = [RA.tx, 0, RA.tz], wallTop = TOP;
  const floor = t => rigasArchH(t), spring = t => floor(t) + 1.05;
  const inner = (t, a) => [OPEN * Math.cos(a), spring(t) + 1.55 * Math.sin(a)];
  const outer = (t, a) => [(OUT + 0.02) * Math.cos(a), spring(t) - 0.06 + 2.1 * Math.sin(a)];
  const wallBase = t => {
    let h = floor(t) - 0.65;
    for (const v of [-HALF, -3.5, 0, 3.5, HALF]) { const p = rigasArchPoint(t, v); h = Math.min(h, terrainH(p[0], p[1]) - 0.55); }
    return h;
  };

  // The ramp is a real heightfield cut, not a decal: the player's feet and bullets use the same path under the vault.
  const steps = 40, width = 1.65, ramp0 = -6, ramp1 = 14, pathV = -1.1;
  const rampEase = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const rampWidth = t => width * Math.min(1, rampEase((t - ramp0) / 2), rampEase((ramp1 - t) / 2));
  for (let i = 0; i < steps; i++) {
    const a = ramp0 + i * (ramp1 - ramp0) / steps, b = ramp0 + (i + 1) * (ramp1 - ramp0) / steps, w0 = Math.max(0.03, rampWidth(a)), w1 = Math.max(0.03, rampWidth(b)), h0 = floor(a) + 0.15, h1 = floor(b) + 0.15;
    const col = sh(ASPH, i % 5 === 0 ? 0.98 : 1.0);
    rampFace([at(a, pathV - w0, h0), at(b, pathV - w1, h1), at(b, pathV + w1, h1), at(a, pathV + w0, h0)], col);
  }
  const rampMesh = RAMP.mesh(M_ASPH);
  if (rampMesh) { rampMesh.renderOrder = -37; rampMesh.frustumCulled = false; rampMesh.receiveShadow = true; scene.add(rampMesh); }
  // Fine broken joints in the old asphalt, kept sparse so they read as wear from close up rather than as markings.
  for (const [t, v] of [[1.4, -0.5], [4.1, 0.4]]) {
    const y = floor(t) + 0.17;
    lmBar(G, at(t, pathV + v, y), at(t + 0.5, pathV + v + 0.42, floor(t + 0.5) + 0.17), 0.012, CRACK);
    if (t > 4 && t < 12) lmBar(G, at(t + 0.55, pathV + v + 0.45, floor(t + 0.55) + 0.17), at(t + 0.82, pathV + v + 0.23, floor(t + 0.82) + 0.17), 0.01, CRACK);
  }

  function portal(t, normal) {
    const base = wallBase(t), nSeg = 28;
    // The blockwork cheeks stop at the springing line; the arch ring and concrete spandrel make a true open profile.
    for (const sign of [-1, 1]) {
      const lo = sign < 0 ? -HALF : OUT + 0.02, hi = sign < 0 ? -OUT - 0.02 : HALF;
      const axisSide = normal[0] * RA.tx + normal[2] * RA.tz, backingT = t - axisSide * 0.035;
      face([at(backingT, lo, base), at(backingT, hi, base), at(backingT, hi, wallTop), at(backingT, lo, wallTop)], MORTAR, normal);
      for (let row = 0, y0 = base; y0 < wallTop - 0.02; row++, y0 += 0.44) {
        const y1 = Math.min(wallTop, y0 + 0.40), count = Math.ceil((hi - lo) / 0.82), w = (hi - lo) / count;
        for (let k = 0; k < count; k++) {
          const v0 = lo + k * w + (row % 2 ? w * 0.12 : 0), v1 = lo + (k + 1) * w - 0.02;
          const shade = [0.98, 1.0, 1.03, 0.96][(k + row * 3) % 4];
          face([at(t, v0, y0), at(t, v1, y0), at(t, v1, y1), at(t, v0, y1)], sh(STONE, shade), normal);
        }
      }
    }
    for (let i = 0; i < nSeg; i++) {
      const a0 = Math.PI - i * Math.PI / nSeg, a1 = Math.PI - (i + 1) * Math.PI / nSeg;
      const o0 = outer(t, a0), o1 = outer(t, a1), i0 = inner(t, a0), i1 = inner(t, a1);
      const block = sh(EDGE, i === 13 || i === 14 ? 1.035 : [0.99, 1.0, 1.01, 1.0][i % 4]);
      face([at(t, o0[0], o0[1]), at(t, o1[0], o1[1]), at(t, i1[0], i1[1]), at(t, i0[0], i0[1])], block, normal);
      const upper0 = outer(t, a0), upper1 = outer(t, a1);
      face([at(t, upper0[0], upper0[1]), at(t, upper1[0], upper1[1]), at(t, upper1[0], wallTop), at(t, upper0[0], wallTop)], CON, normal);
    }
  }

  portal(FRONT, nFront); portal(BACK, nBack);

  // The small amber diamond on the bridge face is visible in the 2011 Street View.
  const signT = FRONT - 0.045, signV = 0, signY = 2.39, signYellow = hb('#d9ad39'), signInk = hb('#292b29');
  face([at(signT, signV, signY + 0.16), at(signT, signV + 0.14, signY), at(signT, signV, signY - 0.16), at(signT, signV - 0.14, signY)], signYellow, nFront);
  face([at(signT - 0.012, signV, signY + 0.055), at(signT - 0.012, signV - 0.04, signY - 0.045), at(signT - 0.012, signV + 0.04, signY - 0.045)], signInk, nFront);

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
  // The tunnel sides are block masonry too; a flat dark strip here reads as an accidental hole in the model.
  for (const sign of [-1, 1]) {
    const v = sign * OPEN, normal = [sign * RA.tz, 0, -sign * RA.tx], cols = 5, rows = 3;
    const sideBacking = sign * (OPEN + 0.02), sideBase = floor(FRONT), sideEnd = floor(BACK) + 1.05;
    face([at(FRONT, sideBacking, sideBase), at(BACK, sideBacking, floor(BACK)), at(BACK, sideBacking, sideEnd), at(FRONT, sideBacking, sideBase + 1.05)], MORTAR, normal);
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const t0 = FRONT + col * (BACK - FRONT) / cols + (row % 2 ? 0.08 : 0), t1 = FRONT + (col + 1) * (BACK - FRONT) / cols - 0.035;
      const y0 = row * 0.48, y1 = Math.min(1.43, y0 + 0.44);
      face([at(t0, v, floor(t0) + y0), at(t1, v, floor(t1) + y0), at(t1, v, floor(t1) + y1), at(t0, v, floor(t0) + y1)], sh(STONE, [0.98, 1.0, 1.02, 0.96][(col + row * 2) % 4]), normal);
    }
  }

  // The concrete coping follows the face; the sloping bank stays earth-covered above the short barrel.
  lmBoxL(G, F, FRONT - 0.22, FRONT + 0.22, -HALF - 0.18, HALF + 0.18, TOP - 0.12, TOP + 0.16, sh(CON, 0.9));
  const railT = FRONT - 0.08, rail = hb('#59615e'), post = hb('#aaa8a2'), railBase = TOP + 0.2, railTop = TOP + 0.94;
  for (let v = -HALF - 0.1; v <= HALF + 0.1; v += 0.9) lmBar(G, at(railT, v, railBase), at(railT, v, railTop), 0.085, post);
  for (const y of [railBase, railBase + 0.36, railTop]) lmBar(G, at(railT, -HALF - 0.1, y), at(railT, HALF + 0.1, y), y === railTop ? 0.11 : 0.045, rail);

  // Faded paint on the cheeks echoes the 2011 view; freehand strokes avoid adding fabricated readable tags.
  const graffiti = hb('#4e514d'), teal = hb('#71887d'), strokes = [
    [[0, 0], [0.12, 0.72], 0.065, graffiti], [[0.12, 0.72], [0.45, 0.8], 0.055, graffiti],
    [[0.45, 0.8], [0.32, 0.34], 0.05, graffiti], [[0.7, 0.1], [0.82, 0.55], 0.045, teal],
    [[0.82, 0.55], [1.05, 0.27], 0.045, teal], [[0.08, 1.04], [0.52, 1.12], 0.045, teal],
  ];
  for (const [gT, gV, sg] of [[FRONT - 0.025, 5.2, 1], [BACK + 0.025, 5.3, 1]]) {
    const gy = floor(gT) + 0.3;
    for (const [a, b, w, c] of strokes) lmBar(G, at(gT, gV + sg * a[0], gy + a[1]), at(gT, gV + sg * b[0], gy + b[1]), w, c);
  }
  STATE.GBC = oldGBC;
}

export { lmRigasArch };
