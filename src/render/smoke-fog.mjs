/* The body of the smoke screens (src/game/nades.js): thick smoke that takes the light by the metre, worked out along the
   sight line instead of drawn. The puffs of a screen are pictures with holes between them, and a body two metres into the
   smoke showed through as a dark figure. Here every surface of the city goes into the colour of the smoke by how much of
   it lies in front (fog_fragment, src/render/renderer.js), before the puffs are laid over it, so nothing is left to be
   seen through a hole. The passes of the post chain that darken the corners (post.js) read the depth of what stands
   behind the smoke and painted its outline on top of the white: they let go by the same measure.
   The shape is that of the server (smokeCore, server/combat.mjs), WIDE as large, with a density that falls off to nothing
   at the rim (1 − r²) and a rim that wanders in and out (WAVE, smokeWave): a smooth dome would show as a dome. Where the server's rule says «not seen» (SMOKE.hide metres
   of the core) 3–4 % of the light comes through on average, the puffs cover the rest: tools/combat-test.mjs holds the two together.
   uSmoke: [0] the lit colour, how many screens; [1] the colour of the shaded side, the time in seconds; [2] the way to the sun (not every
   material has it); then two for each screen — x, y, z and
   1 / radius; 1 / height, the density, the level under which there is no smoke, the light of the street lamps in it (LAMP is its colour). */
const MOST = 4, WIDE = 1.2, THICK = 9, WAVE = 0.42, UNDER = 0.3;   // THICK: per metre in the middle; UNDER: metres under the surface it lies on
const f = v => v.toFixed(3);
const smokeTable = () => new Float32Array(12 + 8 * MOST);
// the screens cores ({ x, y, z, rc, hc }) into the table t; near ones first when there are more than MOST. True if anything changed
function smokeFill(t, cores, eye) {
  let n = 0;
  if (cores.length > MOST) cores = cores.slice().sort((a, b) => (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 - (b.x - eye.x) ** 2 - (b.z - eye.z) ** 2);
  for (const c of cores) {
    if (n === MOST) break; if (!(c.rc > 0.05) || !(c.hc > 0.05)) continue;
    const o = 12 + 8 * n++;
    t[o] = c.x; t[o + 1] = c.y; t[o + 2] = c.z; t[o + 3] = 1 / (c.rc * WIDE); t[o + 4] = 1 / (c.hc * WIDE); t[o + 5] = THICK; t[o + 6] = c.y - UNDER; t[o + 7] = c.lamp || 0;
  }
  t[3] = n;
}
// how much smoke lies on L metres of the ray r (a unit vector) from the eye: 0 none, 4 — 2 % of the light comes through
const SMOKE_GLSL = `uniform vec4 uSmoke[${3 + 2 * MOST}]; float smokeLamp;
// 0 … 1, lobes a metre or two wide that roll slowly upwards
float smokeWave(vec3 p) { float t = uSmoke[1].w; return 0.5 + 0.27 * sin(p.x * 2.2 + 1.4 * sin(p.z * 1.5 + p.y - t * 0.3)) + 0.23 * sin(p.z * 2.5 + p.y * 1.9 - t * 0.4 + 1.2 * sin(p.x * 1.7 + p.y * 0.8)); }
float smokeLay(vec3 eye, vec3 r, float L) {
  float q = 0.0; smokeLamp = 0.0; int n = int(uSmoke[0].w);
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= n) break;
    vec4 s = uSmoke[3 + 2 * i], e = uSmoke[4 + 2 * i]; vec3 k = vec3(s.w, e.x, s.w), o = (eye - s.xyz) * k, u = r * k;
    float A = dot(u, u), B = dot(o, u) / A, h = 1.0 - dot(o, o) + A * B * B;
    if (h <= 0.0) continue;
    h -= ${f(WAVE)} * smokeWave(eye + r * clamp(-B, 0.0, L)); if (h <= 0.0) continue;
    float w = sqrt(h / A), a = max(0.0, -B - w), b = min(L, w - B);
    if (r.y > 1e-4) a = max(a, (e.z - eye.y) / r.y); else if (r.y < -1e-4) b = min(b, (e.z - eye.y) / r.y); else if (eye.y < e.z) continue;
    if (b <= a) continue;
    a += B; b += B; float d = e.y * (h * (b - a) - A * (b * b * b - a * a * a) / 3.0); q += d; smokeLamp += d * e.w;
  }
  if (q > 0.0) smokeLamp /= q; return q;
}
// after smokeLay: its colour as the puffs of it have it (particleMat, src/game/nades.js): by the side the sun is on, glowing through against the sun
vec3 smokeCol(vec3 r) { float s = dot(r, uSmoke[2].xyz); return mix(uSmoke[1].rgb, uSmoke[0].rgb, 0.5 - 0.5 * s) + uSmoke[0].rgb * (0.6 * pow(max(s, 0.0), 5.0)) + vec3(1.0, 0.78, 0.54) * smokeLamp; }`;
// the same on the processor, for the check against the rule of the server
function smokeWave(t, x, y, z) { return 0.5 + 0.27 * Math.sin(x * 2.2 + 1.4 * Math.sin(z * 1.5 + y - t * 0.3)) + 0.23 * Math.sin(z * 2.5 + y * 1.9 - t * 0.4 + 1.2 * Math.sin(x * 1.7 + y * 0.8)); }
function smokeLay(t, eye, r, L) {
  let q = 0;
  for (let i = 0; i < t[3]; i++) {
    const o = 12 + 8 * i, kx = t[o + 3], ky = t[o + 4], ox = (eye[0] - t[o]) * kx, oy = (eye[1] - t[o + 1]) * ky, oz = (eye[2] - t[o + 2]) * kx, ux = r[0] * kx, uy = r[1] * ky, uz = r[2] * kx;
    const A = ux * ux + uy * uy + uz * uz, B = (ox * ux + oy * uy + oz * uz) / A; let h = 1 - ox * ox - oy * oy - oz * oz + A * B * B; if (h <= 0) continue;
    const m = Math.max(0, Math.min(L, -B)); h -= WAVE * smokeWave(t[7], eye[0] + r[0] * m, eye[1] + r[1] * m, eye[2] + r[2] * m); if (h <= 0) continue;
    const w = Math.sqrt(h / A), fl = t[o + 6]; let a = Math.max(0, -B - w), b = Math.min(L, w - B);
    if (r[1] > 1e-4) a = Math.max(a, (fl - eye[1]) / r[1]); else if (r[1] < -1e-4) b = Math.min(b, (fl - eye[1]) / r[1]); else if (eye[1] < fl) continue;
    if (b <= a) continue;
    a += B; b += B; q += t[o + 5] * (h * (b - a) - A * (b ** 3 - a ** 3) / 3);
  }
  return q;
}
export { SMOKE_GLSL, smokeFill, smokeLay, smokeTable };
