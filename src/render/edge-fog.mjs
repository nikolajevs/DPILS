/* ---------- the fog in the wood at the edge of the map ----------
   Behind the line of the quarantine (src/landmarks/border-plan.mjs) stands a bank of fog, all round the city: from FROM
   metres out of its middle on it grows thicker by K a metre squared and thins with the height over the land (HIGH metres).
   The land under the line lies between −6 and +37 m, so its level goes along with the side (LAND of border-line.mjs, a
   number every 250 m), and where a post stands farther in, the bank begins as much nearer to the city (BACK, by the place of
   the eye alone). It is no object: every fogged pixel, and the sky, adds up how much of it lies on the way from the
   eye — the integral of (d + g t) · exp(−(h + r t) / HIGH) along the ray, in closed form — so one walks into it, and from
   afar it lies between the trees. Of the four banks an eye sees two at the most, one in x and one in z: those of its own
   half of the city; from the middle, NEAR metres to each side, nothing of it is worked out but the comparisons.
   Without uniforms of its own: the numbers go into the text of the shader (src/render/renderer.js, src/world/terrain.js). */
import { BACK, LAND } from '../landmarks/border-line.mjs';

const FROM = 3447, K = 0.00105, HIGH = 15, NEAR = 1500, FULL = 1900, N = LAND.E.length, STEP = 7000 / (N - 1);
const f = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.0'; };
// the level of the land under each side: east, west, south, north, every STEP metres from −3500 on
const table = T => Array.from({ length: N }, (_, i) => `vec4(${['E', 'W', 'S', 'N'].map(k => f(T[k][i])).join(', ')})`).join(', ');
/* edgeBank: one bank: a: the eye along its axis, b: along the side, ra, rb: the direction likewise, L: how far it goes, m: which
   column of the table in the positive half and in the negative one. edgeFog: r: the direction from the eye, L: how far it
   goes → the optical depth of the banks on that way */
const EDGE_FOG = `const vec4 EF_LAND[${N}] = vec4[${N}](${table(LAND)});
const vec4 EF_BACK[${N}] = vec4[${N}](${table(BACK)});
float edgeBank(float a, float b, float ra, float rb, float ry, float L, vec4 m, vec4 n) {
  float sg = a < 0.0 ? -1.0 : 1.0, g = ra * sg, t0 = 0.0, e = clamp((b + 3500.0) / ${f(STEP)}, 0.0, ${f(N - 1.001)}); vec4 c4 = a < 0.0 ? n : m; int j = int(e);
  float d = a * sg - ${f(FROM)} + dot(mix(EF_BACK[j], EF_BACK[j + 1], fract(e)), c4);
  if (d < 0.0) { if (g < 1e-4) return 0.0; t0 = -d / g; d = 0.0; } else if (g < 0.0) L = min(L, -d / g);
  float l = L - t0; if (l <= 0.0) return 0.0;
  float k = clamp((b + rb * (t0 + min(l, 40.0) * 0.5) + 3500.0) / ${f(STEP)}, 0.0, ${f(N - 1.001)}), q = ry / ${f(HIGH)} * l; int i = int(k);
  float land = dot(mix(EF_LAND[i], EF_LAND[i + 1], fract(k)), c4), c = ry / ${f(HIGH)}; q = clamp(q, -6.0, 60.0);
  float B = exp(-clamp((cameraPosition.y + ry * t0 - land) / ${f(HIGH)}, -0.5, 40.0)), E = exp(-q), s;
  if (abs(q) < 0.05) s = l * (d * (1.0 - 0.5 * q) + g * l * (0.5 - q / 3.0)); else s = d * (1.0 - E) / c + g * (1.0 - E * (1.0 + q)) / (c * c);
  return ${f(K)} * smoothstep(${f(NEAR)}, ${f(FULL)}, a * sg) * B * max(s, 0.0);
}
float edgeFog(vec3 r, float L) {
  float w = 0.0;
  if (abs(cameraPosition.x) > ${f(NEAR)}) w = edgeBank(cameraPosition.x, cameraPosition.z, r.x, r.z, r.y, L, vec4(1, 0, 0, 0), vec4(0, 1, 0, 0));
  if (abs(cameraPosition.z) > ${f(NEAR)}) w += edgeBank(cameraPosition.z, cameraPosition.x, r.z, r.x, r.y, L, vec4(0, 0, 1, 0), vec4(0, 0, 0, 1));
  return w;
}`;

export { EDGE_FOG, FROM, HIGH };
