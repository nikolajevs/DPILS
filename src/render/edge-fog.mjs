/* ---------- the fog in the wood at the edge of the map ----------
   Behind the line of the quarantine post (src/landmarks/border-plan.mjs) stands a bank of fog: from FROM metres east on it
   grows thicker by K a metre squared, thins with the height over the land (HIGH metres), and ends at both ends of the piece
   of the edge that has its post. It is no object: every fogged pixel, and the sky, adds up how much of it lies on the way
   from the eye — the integral of (d + g t) · exp(−(h + r t) / HIGH) along the ray, in closed form — so one walks into it,
   and from afar it lies between the trees. From the rest of the city nothing of it is worked out but one comparison.
   Without uniforms of its own: the numbers go into the text of the shader (src/render/renderer.js, src/world/terrain.js). */
import { Z0, Z1 } from '../landmarks/border-plan.mjs';

const FROM = 3447, K = 0.00105, LAND = 21, HIGH = 15, NEAR = 1500, FULL = 1900, FADE = 140;
const f = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.0'; };
const MID = (Z0 + Z1) / 2, HALF = (Z1 - Z0) / 2 + 60;
// r: the direction from the eye, L: how far it goes → the optical depth of the bank on that way
const EDGE_FOG = `float edgeFog(vec3 r, float L) {
  if (cameraPosition.x < ${f(NEAR)}) return 0.0;
  float d = cameraPosition.x - ${f(FROM)}, g = r.x, t0 = 0.0;
  if (d < 0.0) { if (g < 1e-4) return 0.0; t0 = -d / g; d = 0.0; } else if (g < 0.0) L = min(L, -d / g);
  float l = L - t0; if (l <= 0.0) return 0.0;
  float z = cameraPosition.z + r.z * (t0 + min(l, 40.0) * 0.5), a = r.y / ${f(HIGH)}, q = clamp(a * l, -6.0, 60.0);
  float w = 1.0 - smoothstep(${f(HALF - FADE)}, ${f(HALF)}, abs(z - ${f(MID)})); if (w <= 0.0) return 0.0;
  float B = exp(-clamp((cameraPosition.y + r.y * t0 - ${f(LAND)}) / ${f(HIGH)}, -0.5, 40.0)), E = exp(-q), s;
  if (abs(q) < 0.05) s = l * (d * (1.0 - 0.5 * q) + g * l * (0.5 - q / 3.0)); else { a = q / l; s = d * (1.0 - E) / a + g * (1.0 - E * (1.0 + q)) / (a * a); }
  return ${f(K)} * w * smoothstep(${f(NEAR)}, ${f(FULL)}, cameraPosition.x) * B * max(s, 0.0);
}`;

export { EDGE_FOG, FADE, FROM, HIGH, LAND };
