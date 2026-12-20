import * as THREE from 'three';

/* ---------- broken windows ----------
   The windows of the facades and of the standard blocks are not meshes: the shader draws them from the glass of a mask
   atlas (src/render/materials.js, src/buildings/series.js). A broken pane is therefore a point the shader knows: up to
   BRK_N of them in a uniform array, the oldest giving its place to the newest. xyz the world point, w what broke it:
   0…1 a bullet (the seed of its hole), 10 + R a blast of radius R m.
   A bullet breaks the pane of the cell it struck, and only if it struck the glass (the mask at the hit says so); a blast
   breaks every pane of the walls facing it whose cell centre lies within the reach (a little less for some panes).
   The fragment maps the point into the uv of its own wall with its screen derivatives (the uv of a wall is affine in
   the world, so the map is exact); the hole is a star of shards round the hit, the glass left in the frame cracked.
   src/game/glass.js decides where the panes break and throws the shards down. */
const BRK_N = 48;
const BRK = { uBrk: { value: Array.from({ length: BRK_N }, () => new THREE.Vector4()) }, uBrkN: { value: 0 } };
let next = 0;
function breakPane(x, y, z, w) {
  BRK.uBrk.value[next].set(x, y, z, w); next = (next + 1) % BRK_N; BRK.uBrkN.value = Math.min(BRK_N, BRK.uBrkN.value + 1);
}
function brokenNear(x, y, z, r) {   // a bullet hole already within r m: the pane there is gone
  for (let i = 0; i < BRK.uBrkN.value; i++) { const v = BRK.uBrk.value[i]; if (v.w < 5 && (v.x - x) ** 2 + (v.y - y) ** 2 + (v.z - z) ** 2 < r * r) return true; }
  return false;
}
function mendPanes() { BRK.uBrkN.value = 0; next = 0; }

// the vertex shader, after project_vertex: the world point of the wall, lifted by the terrain as project_vertex lifts
// it (src/world/terrain.js) — its own terrWorld, not a second terrainH (the walls are not instanced; a batch's matrix
// is the identity, src/render/batch.js)
const BRK_VERT = `
#if defined( TERR_WORLD ) && !defined( USE_INSTANCING )
vBrkP = terrWorld.xyz;
#else
vec4 brkW = modelMatrix * vec4(transformed, 1.0); vBrkP = brkW.xyz; vBrkP.y += terrainH(brkW.xz);
#endif
`;
// Both the distant opaque atlas and the close transparent panes use the same star and fracture lines.
const FRACTURE_GLSL = `
uniform vec4 uBrk[${BRK_N}]; uniform int uBrkN;
vec2 fracture(vec2 p, float size) {
  float r = length(p), a = (atan(p.y, p.x) + 3.1416) * 1.7507, sec = floor(a), nx = mod(sec + 1.0, 11.0);
  float r0 = 0.3 + h12(vec2(sec, size * 17.0 + 3.0)), r1 = 0.3 + h12(vec2(nx, size * 17.0 + 3.0));
  float reach = size * mix(r0, r1, fract(a));
  float crack = max(step(0.47, abs(fract(a) - 0.5)) * step(r, size * 2.4), step(abs(r - reach * 1.45), 0.01));
  return vec2(step(r, reach), crack);
}
`;
const BRK_GLSL = FRACTURE_GLSL + `
varying vec3 vBrkP;
#if __VERSION__ >= 300
#define BRK_LOD(t, uv) textureLod(t, uv, 0.0)
#else
#define BRK_LOD(t, uv) texture2D(t, uv)
#endif
// x 1 when broken; yz the fragment from the centre of the break in metres (along the wall, up); w the hole's reach (m)
vec4 brokenPane(vec3 P, vec3 dPx, vec3 dPy, vec2 uv, vec2 dX, vec2 dY, sampler2D mask, vec2 org, vec2 scl) {
  vec3 N = cross(dPx, dPy); float nl = length(N);
  float aa = dot(dPx, dPx), ab = dot(dPx, dPy), bb = dot(dPy, dPy), det = aa * bb - ab * ab, duv = dX.x * dY.y - dX.y * dY.x;
  if (nl < 1e-9 || det < 1e-14 || abs(duv) < 1e-14) return vec4(0.0);
  N /= nl; if (dot(N, cameraPosition - P) < 0.0) N = -N;   // the side the eye sees: the street side of the wall
  vec3 T = vec3(-N.z, 0.0, N.x); T /= max(length(T), 1e-4);
  vec2 cell = floor(uv);
  for (int i = 0; i < ${BRK_N}; i++) {
    if (i >= uBrkN) break;
    vec4 b = uBrk[i]; vec3 D = b.xyz - P;
    if (b.w < 5.0) {   // a bullet: the pane of its own cell, if it struck the glass
      if (dot(D, D) > 16.0 || abs(dot(D, N)) > 0.6) continue;
      float s = (bb * dot(dPx, D) - ab * dot(dPy, D)) / det, t = (aa * dot(dPy, D) - ab * dot(dPx, D)) / det;
      vec2 uh = uv + s * dX + t * dY;
      if (floor(uh) != cell || BRK_LOD(mask, (org + clamp(fract(uh), 0.003, 0.997)) * scl).g < 0.35) continue;
      return vec4(1.0, -dot(D, T), -D.y, 0.3 + 0.75 * b.w);
    }
    float R = b.w - 10.0;   // a blast: the panes of the walls facing it, by the centre of their cell
    if (dot(D, D) > (R + 4.0) * (R + 4.0) || dot(D, N) < 0.0) continue;
    vec2 du = cell + 0.5 - uv;
    float s = (du.x * dY.y - du.y * dY.x) / duv, t = (dX.x * du.y - dX.y * du.x) / duv;
    vec3 C = P + s * dPx + t * dPy, E = P - C;
    if (distance(C, b.xyz) > R * (0.55 + 0.45 * h12(cell * 1.31 + b.xz))) continue;
    return vec4(1.0, dot(E, T), E.y, 0.95);
  }
  return vec4(0.0);
}
// the look: no glass in the hole (the dark room behind it, nothing mirrored, no lamp), the rest of the pane cracked
void brokenLook(vec4 brk, inout vec3 tcol, inout vec4 fm, inout vec4 pb) {
  if (brk.x < 0.5) return;
  vec2 damage = fracture(brk.yz, brk.w);
  float hole = damage.x, crack = damage.y, keep = fm.g * (1.0 - hole);
  tcol = mix(tcol, vec3(0.012, 0.011, 0.01), fm.g * hole);
  tcol = mix(tcol, vec3(0.62, 0.66, 0.68), keep * crack * 0.7);
  pb.r = mix(pb.r, 1.0, fm.g * hole); pb.g *= 1.0 - fm.g * hole;   // the room in the dark: rough, not a mirror
  fm.g = keep * (1.0 - 0.5 * crack);
}
`;
export { BRK, BRK_GLSL, BRK_VERT, FRACTURE_GLSL, breakPane, brokenNear, mendPanes };
