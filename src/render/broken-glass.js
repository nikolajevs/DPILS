import * as THREE from 'three';
import { FRACTURE_GLSL } from './fracture.mjs';

/* ---------- broken windows ----------
   The panes of the facades are not meshes: a shader draws them from the glass of a mask atlas (src/render/materials.js,
   src/buildings/series.js), those of the homes near the eye from one quad a window (src/buildings/house-windows.js), those
   of the landmarks from their own atlas (src/landmarks/index.js). A broken pane is therefore a record every one of these
   shaders can find: the rectangle of the pane in its wall, the point it was struck at, the pattern of its cracks
   (src/render/fracture.mjs) and which pieces of it are gone. src/game/glass.js decides what breaks and drops the pieces.
   The records lie at the end of the table of the lamps (tLamp, an integer texture every lit material reads already —
   src/world/lamp-light.js; the facades have none of the 16 samplers left for one of their own):
   - the cells: the world in cubes of 1 m, hashed into CELLS lists of SLOTS panes (4 in a texel, 0 ends the list);
   - the panes, 4 texels each: xyz the point struck and the pattern (bits 0–7 its seed, 8–15 its scale × 32, 16 broken
     through, 17 a bullet's hole at the point); the rectangle from that point (left, right along the wall, down, up);
     the pieces gone (two words of bits), how far the cracks reach; two more bullet holes.
   A fragment of glass looks into the one list of its cube, so a thousand broken panes cost it no more than one. The oldest
   gives its place to the newest. */
const TW = 4096, CELLS = 2048, SLOTS = 16, PANES = 1024;
const BROKEN_ROWS = (CELLS * SLOTS / 4 + PANES * 4) / TW;   // whole rows of the table
const BRK = { uBrk: { value: new THREE.Vector4(0, 0, 0, 0) } };   // the first texel of the cells and of the panes, how many are broken
let T = null, F = null, tex = null, base = 0, next = 1;
const live = new Array(PANES).fill(null);   // id → its record (what addPane was given) with the cells it stands in
// the table is built (lamp-light.js): texel0 the first of our rows
function bindBroken(t, texel0) { T = t.image.data; F = new Float32Array(T.buffer, T.byteOffset, T.length); tex = t; base = texel0; BRK.uBrk.value.set(base, base + CELLS * SLOTS / 4, 0, 0); }
function touch(texel, n = 1) { if (tex.userData.sent) tex.addUpdateRange(texel * 4, n * 4); tex.needsUpdate = true; }   // sent: lamp-light.js

const cellHash = (x, y, z) => { const h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0; return (h ^ (h >>> 13)) & (CELLS - 1); };
// the cubes a pane passes: its rectangle, a hand thick each way (the facade and the inner sash of one window stand apart)
function cellsOf(p) {
  const [u0, u1, v0, v1] = p.rect, tx = -p.nz, tz = p.nx, out = new Set(), M = 0.12;
  const xs = [u0, u1].flatMap(u => [-M, M].map(n => p.x + tx * u + p.nx * n)), zs = [u0, u1].flatMap(u => [-M, M].map(n => p.z + tz * u + p.nz * n));
  for (let i = Math.floor(Math.min(...xs)); i <= Math.floor(Math.max(...xs)); i++) for (let k = Math.floor(Math.min(...zs)); k <= Math.floor(Math.max(...zs)); k++) {
    if (Math.abs((i + 0.5 - p.x) * p.nx + (k + 0.5 - p.z) * p.nz) > 0.71 + M) continue;   // the cube misses the plane of the pane
    for (let j = Math.floor(p.y + v0 - 0.02); j <= Math.floor(p.y + v1 + 0.02); j++) out.add(cellHash(i, j, k));
  }
  return [...out];
}
function drop(id) {
  const p = live[id]; if (!p) return; live[id] = null; BRK.uBrk.value.z--;
  for (const c of p.cells) {
    const o = 4 * base + c * SLOTS; let n = 0;
    for (let i = 0; i < SLOTS; i++) { const v = T[o + i]; if (v !== id) T[o + n++] = v; }
    for (; n < SLOTS; n++) T[o + n] = 0;
    touch(base + c * SLOTS / 4, SLOTS / 4);
  }
  if (p.onDrop) p.onDrop();
}
/* A pane breaks. p: { x, y, z the point struck (world), nx, nz the outward normal of its wall, rect [u0, u1, v0, v1] round
   that point, seed, sc, bullet }, onDrop: its record was taken for a newer one (the pane is whole again). → its id */
function addPane(p) {
  if (!T) return 0;
  const id = next; next = next % (PANES - 1) + 1; drop(id);
  p.cells = cellsOf(p).filter(c => { const o = 4 * base + c * SLOTS; for (let i = 0; i < SLOTS; i++) if (!T[o + i]) { T[o + i] = id; touch(base + c * SLOTS / 4 + (i >> 2)); return true; } return false; });
  live[id] = p; BRK.uBrk.value.z++;
  const o = 4 * (base + CELLS * SLOTS / 4 + id * 4);
  F[o] = p.x; F[o + 1] = p.y; F[o + 2] = p.z; F.set(p.rect, o + 4); T.fill(0, o + 8, o + 16);
  setPane(id, { lo: 0, hi: 0, reach: 0.3, full: false, holes: [] });
  return id;
}
// its state: the pieces gone (lo, hi), how far the cracks run, broken through (every crack of the pattern shows), more holes
function setPane(id, s) {
  const p = live[id]; if (!p) return; const o = 4 * (base + CELLS * SLOTS / 4 + id * 4);
  T[o + 3] = (p.seed | Math.round(p.sc * 32) << 8 | (s.full ? 1 << 16 : 0) | (p.bullet ? 1 << 17 : 0)) >>> 0;
  T[o + 8] = s.lo; T[o + 9] = s.hi; F[o + 10] = s.reach;
  for (let i = 0; i < 2; i++) { const h = s.holes[i]; F[o + 12 + 2 * i] = h ? h[0] || 1e-4 : 0; F[o + 13 + 2 * i] = h ? h[1] : 0; }
  touch(base + CELLS * SLOTS / 4 + id * 4, 4);
}
function mendPanes() { for (let id = 1; id < PANES; id++) if (live[id]) { live[id].onDrop = null; drop(id); } next = 1; }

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
/* brokenGlass(P, N, fw): the pane at the world point P of a wall facing N (outwards), fw the size of a pixel there in metres.
   → x 1 where the glass is gone, y how much of the pixel is a crack or the edge of a piece (0…1); brkTilt, how the piece is
   turned out of the plane of the pane: every piece mirrors the street its own way, that is how a cracked window is told
   from afar. Needs lampT (src/world/lamp-light.js has it in the lit materials). */
const BRK_GLSL = `
uniform vec4 uBrk;
uvec4 lampT(int t);
vec2 brkTilt = vec2(0.0); float brkRoom = 0.0;
` + FRACTURE_GLSL + `
bool brkGone(uvec2 m, int id) { return ((id < 32 ? m.x >> uint(id) : m.y >> uint(id - 32)) & 1u) == 1u; }
// how much of a pixel a line of half width w covers at the distance d; a far line keeps a little more than its share
float brkLine(float d, float w, float fw) { w = max(w, 0.1 * fw); return clamp((w - d) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / fw); }
vec2 brokenGlass(vec3 P, vec3 N, float fw) {
  ivec3 c = ivec3(floor(P));
  uint h = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u ^ uint(c.z) * 83492791u;
  int at = int(uBrk.x) + int((h ^ (h >> 13)) & ${CELLS - 1}u) * ${SLOTS / 4}, rec = -1;
  vec3 T = normalize(vec3(-N.z, 0.0, N.x));
  vec2 q = vec2(0.0); vec4 R = vec4(0.0); uvec4 A = uvec4(0u), s4 = uvec4(0u);
  for (int i = 0; i < ${SLOTS}; i++) {
    if ((i & 3) == 0) s4 = lampT(at + (i >> 2));
    uint id = s4[i & 3]; if (id == 0u) break;
    int r = int(uBrk.y) + int(id) * 4;
    A = lampT(r); vec3 D = P - uintBitsToFloat(A.xyz);
    if (abs(dot(D, N)) > 0.3) continue;
    q = vec2(dot(D, T), D.y); R = uintBitsToFloat(lampT(r + 1));
    if (q.x < R.x || q.x > R.y || q.y < R.z || q.y > R.w) continue;
    rec = r; break;
  }
  if (rec < 0) return vec2(0.0);
  uvec4 S = lampT(rec + 2); vec4 B = uintBitsToFloat(lampT(rec + 3));
  uint s = A.w & 255u; float sc = float((A.w >> 8u) & 255u) / 32.0, reach = uintBitsToFloat(S.z), r = length(q);
  bool full = ((A.w >> 16u) & 1u) == 1u, bullet = ((A.w >> 17u) & 1u) == 1u;
  Frac f = fracture(q, s, sc);
  float gone = brkGone(S.xy, f.id) ? 1.0 : 0.0, line = 0.0;
  // the cracks: thin, thinner towards their ends; in a pane still whole a ray runs as far as its own share of the reach and
  // only some of the rings are there. Beside a missing piece the edge of the glass, 4 mm thick, catches the light
  for (int k = 0; k < 4; k++) {
    float d = f.d[k]; if (d > 0.02 + fw || f.nb[k] == f.id) continue;
    int lo = min(f.id, f.nb[k]); float w = 0.0009;
    bool edge = brkGone(S.xy, f.nb[k]);
    if (!full && !edge) {
      float a = fh(s, uint(144 + lo % 97)), end = reach * (k < 2 ? 0.45 + 0.9 * a : (a > 0.5 ? 0.75 : 0.0));
      w *= 1.8 * sqrt(clamp(1.0 - r / max(end, 1e-3), 0.0, 1.0)); if (w <= 0.0) continue;
    }
    line = max(line, edge ? brkLine(d, 0.0026, fw) : 0.85 * brkLine(d, w, fw));
  }
  // the bullet holes: a finger wide, the glass round them crushed white, a star of short cracks round the later ones
  for (int k = bullet ? 0 : 1; k < 3; k++) {
    vec2 v = k == 0 ? q : k == 1 ? q - B.xy : q - B.zw;
    if (k > 0 && (k == 1 ? B.x : B.z) == 0.0) continue;
    float l = length(v), a = atan(v.y, v.x) * 1.4324 + float(k) * 2.3, j = floor(a + 0.5), t = fh(s, uint(200 + k * 11 + int(mod(j, 9.0))));   // 9 rays
    if (l > 0.2) continue;
    float hole = 0.007 + 0.005 * t;
    if (k > 0) line = max(line, 0.85 * brkLine(l * abs(a - j - 0.5 * (t - 0.5)) * 0.698, 0.0012 * clamp(1.0 - l / (0.05 + 0.14 * t), 0.0, 1.0), fw) * step(l, 0.05 + 0.14 * t));
    line = max(line, 0.9 * smoothstep(hole * 2.6, hole, l) * (0.6 + 0.4 * fh(s, uint(int(a * 5.0 + 40.0) & 63) + 300u)));
    gone = max(gone, step(l, hole));
  }
  // teeth of glass stay in the rebate of the frame where a piece fell out of it
  if (gone > 0.5 && full) {
    vec2 g = min(q - R.xz, R.yw - q); float b = min(g.x, g.y), u = (g.x < g.y ? q.y : q.x) * 27.0 + float(s) + 40.0, k = floor(u), lean = 0.2 + 0.6 * fh(s, uint(int(k) & 63) + 330u), t = fract(u);
    float tooth = fh(s, uint(int(k) & 63) + 400u); tooth *= 0.03 * tooth * tooth * step(0.4, fh(s, uint(int(k / 4.0) & 63) + 470u)) * min(t / lean, (1.0 - t) / (1.0 - lean));
    if (b < tooth) { gone = 0.0; line = max(line, 0.8 * brkLine(tooth - b, 0.0016, fw)); }
  }
  float turn = full ? 0.1 : 0.03 * smoothstep(reach, reach * 0.3, r);
  brkTilt = (vec2(fh(s, uint(500 + f.id)), fh(s, uint(600 + f.id))) - 0.5) * 2.0 * turn;
  return vec2(gone, line * (1.0 - gone));
}
// the look on a facade: no glass in the hole (the room behind it, nothing mirrored), pale cracks over the glass that is
// left. brkRoom: the share of the hole, for the lamp of the room (its light is not the glass's)
void brokenLook(vec2 brk, inout vec3 tcol, inout vec4 fm, inout vec4 pb) {
  float hole = fm.g * brk.x, keep = fm.g * (1.0 - brk.x);
  tcol = mix(tcol, vec3(0.012, 0.011, 0.01), hole);
  tcol = mix(tcol, vec3(0.6, 0.67, 0.67), keep * brk.y);
  pb.r = mix(pb.r, 1.0, hole); pb.g *= 1.0 - hole;
  fm.g = keep * (1.0 - 0.85 * brk.y); brkRoom = hole;
}
`;
// the point and the size of the pixel for brokenGlass, in a lit material: at the top of its code (derivatives)
const BRK_POINT = `
vec3 brkP = cameraPosition - vViewPosition * mat3(viewMatrix);
#ifdef FLAT_SHADED
  // Three omits vNormal when preparing a landmark mesh without vertex normals.
  vec3 brkN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)) * mat3(viewMatrix));
#else
  vec3 brkN = normalize(vNormal * mat3(viewMatrix));
#endif
float brkFw = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));
`;
export { BRK, BRK_GLSL, BRK_POINT, BRK_VERT, BROKEN_ROWS, addPane, bindBroken, mendPanes, setPane };
