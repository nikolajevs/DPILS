import { STATE } from '../core/state.js';
import { lmW } from '../landmarks/frame.mjs';
import { terrainH } from '../world/terrain.js';

/* What is modelled by hand stands level on ground that is not. While build draws, a height over the floor of the model is
   turned into one over the height grid (STATE.GBC, src/world/terrain.js); what stands at its feet (up to 5 cm over the
   floor) goes down into the ground. base: the floor over the zero of the page */
function standing(base, build, feet = true) {
  const was = STATE.GBC; STATE.GBC = (x, y, z) => { const t = terrainH(x, z); return feet && y <= 0.05 ? Math.min(base, t) - 0.3 - t - y : base - t; };
  try { return build(); } finally { STATE.GBC = was; }
}
// the floor of a building of houses.mjs: the highest ground beside its walls, a little lower, so that its doors stay clear
function floorOf(B) {
  if (B.y !== undefined) return B.y;
  let hi = -Infinity; const ring = P => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); for (let k = 0; k < n; k++) hi = Math.max(hi, terrainH(...lmW(B.f, a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n))); } };
  if (B.outline) ring(B.outline); for (const [u0, u1, v0, v1] of B.wings) ring([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  return hi - 0.1;
}

export { floorOf, standing };
