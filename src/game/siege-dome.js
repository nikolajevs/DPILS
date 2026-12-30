/* The dome of the «Штурм Динабурга» siege: the shield that stands over the fortress for the two minutes of the prep
   (src/game/siege.js runs the event on the page, server/game.mjs the rules). A whole skin of force on the low
   ellipsoid the server shares (SIEGE.domeR, SIEGE.domeSquash): no grid on it — every pattern of the field is worked
   out per pixel from the place on the shell, so nothing in it follows the triangles under it. The mesh is a Goldberg
   tiling (the dual of an icosphere, laid on the ellipsoid by the arc of its meridian so the cells keep their size from
   the foot to the crown), each cell cut into six wedges round a jittered apex, seamless while the dome stands: the
   wedges are there for the fall, when every one of them tears off as a shard of its own.

   All the motion is on the GPU, one draw per pass, a handful of uniforms per frame:
   - the rise (DOME_RISE in server/combat.mjs, the server stops bullets on the same front): a fuse of light runs round
     the foot both ways from the north, ten ribs climb the meridians and meet at the crown in a star, then the skin
     grows up from the foot behind a ragged front of light, a crawl of lightning along it; a pulse of light runs down
     from the crown when the shell closes, and the ribs fade;
   - the idle field: clear blue-tinted glass (the fortress shows through it, a thin-film rainbow and the sky by the
     silhouette, the rim held to a few pixels of it), veins of charge — the contour lines of a slowly warped noise —
     wandering over it in drifting patches, a finer set flowing the other way, a charge climbing the shell, two rivers
     of light with violet packets on slowly turning great circles, lightning crawling over the glass, a curtain of
     light at the foot, sparks thrown up from the ring, motes drifting inside, the shell lighting the fortress;
   - a hit (a bullet, a body thrown against the field): a flare at the point, a ring of light running out over the
     skin and denting it, a bolt cracking from the point, an electric slap;
   - the fall: the last charge races back up the ribs, the crown flashes, a pressure ring rolls out and a ragged
     wave of fractures runs down the glass. The wedges shear into thin glinting slivers and throw off sparks, with
     luminous trails in flight and a last splash of light when they reach the terrain.
   The shaders are compiled beside the page (compileAsync, as the race's columns in src/game/holy.js) before the dome
   is first shown. Without the HDR pipeline (POST off) the light is squeezed under 1 (LDR); on a phone (coarse
   pointer) the finer currents are left out (LITE). */
import * as THREE from 'three';
import { POST, U, camera, renderer, scene } from '../render/renderer.js';
import { groundH } from '../fortress/ground-height.js';
import { reduceMotion } from '../core/env.js';
import { DOME_RISE, SIEGE, domeFront } from '../../server/combat.mjs';
import { P } from './player.js';
import { quake } from './nades.js';
import { ADD } from '../render/add-blend.js';

export const siegeAudio = { up: null, down: null, hit: null, hum: null };   // mp.js wires it to the game's one audio context (sfx.js dome voices)
const SQ = SIEGE.domeSquash;
// the palette: electric cyan at the foot deepening into royal blue at the crown, violet in the packets of charge
const COL_A = new THREE.Color('#22d3ff'), COL_B = new THREE.Color('#2f5bff'), COL_C = new THREE.Color('#a66bff');
const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
const FREQ = coarse ? 18 : 28;   // the icosphere's frequency: ~4200 plates about 16 m across on a desktop, ~1700 on a phone
const G = 22;   // the shards fall a little faster than a stone: the rain lasts four seconds, not six
// the timeline of the rise (seconds after the dome went up) and of the fall (seconds after it began)
const RISE = { ring: 0.7, rib0: 0.35, rib1: 1.5, close: DOME_RISE.t0 + DOME_RISE.span + DOME_RISE.jit + 0.15 };
const FALL = { brk: 0.85, spread: 1.35, end: 9.5 };
const NR = 10, NPR = 44, NB = 18, NBP = 20;   // the ribs and their points; the pool of lightning bolts and their points

/* ---------- the geometry: a Goldberg dome on the ellipsoid ---------- */
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// an icosahedron with a vertex at the crown: the pentagon over it is the keystone of the dome
function icosahedron() {
  const v = [[0, 1, 0]], y = 1 / Math.sqrt(5), r = 2 / Math.sqrt(5), f = [];
  for (let k = 0; k < 5; k++) v.push([r * Math.cos(k * 1.2566371), y, r * Math.sin(k * 1.2566371)]);
  for (let k = 0; k < 5; k++) v.push([r * Math.cos((k + 0.5) * 1.2566371), -y, r * Math.sin((k + 0.5) * 1.2566371)]);
  v.push([0, -1, 0]);
  for (let k = 0; k < 5; k++) {
    const u0 = 1 + k, u1 = 1 + (k + 1) % 5, l0 = 6 + k, l1 = 6 + (k + 1) % 5;
    f.push([0, u0, u1], [u0, l0, u1], [u1, l0, l1], [11, l1, l0]);
  }
  return { v, f };
}
// the icosphere of frequency F: every face cut into F² triangles, the points on the unit sphere, shared between faces
function icosphere(F) {
  const { v, f } = icosahedron(), pts = [], seen = new Map(), tris = [];
  const put = p => {
    const q = nrm3(p), k = Math.round(q[0] * 1e4) + ',' + Math.round(q[1] * 1e4) + ',' + Math.round(q[2] * 1e4);
    let i = seen.get(k); if (i === undefined) { i = pts.length; pts.push(q); seen.set(k, i); }
    return i;
  };
  for (const [ia, ib, ic] of f) {
    const A = v[ia], B = v[ib], C = v[ic], id = [];
    for (let i = 0; i <= F; i++) { id.push([]); for (let j = 0; j <= F - i; j++) id[i].push(put([0, 1, 2].map(c => A[c] + (B[c] - A[c]) * i / F + (C[c] - A[c]) * j / F))); }
    for (let i = 0; i < F; i++) for (let j = 0; j < F - i; j++) {
      tris.push([id[i][j], id[i + 1][j], id[i][j + 1]]);
      if (j < F - i - 1) tris.push([id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]]);
    }
  }
  return { pts, tris };
}
/* The sphere onto the ellipsoid by the arc of the meridian: a point at the polar angle θ goes to the point of the
   ellipse (sin t, SQ·cos t) whose arc from the crown is θ/(π/2) of the quarter meridian. A plain squash would flatten
   the plates of the wall to a third of their height; this keeps them square within ~40 % at the foot. Below the
   equator (the foot of the shell, under the ground) the map goes on with its slope there. */
const NT = 256; let ARC = null, LQ = 0;
function arcTable() {
  ARC = new Float64Array(NT + 1); let acc = 0;
  for (let i = 1; i <= NT; i++) { const t = (i - 0.5) / NT * Math.PI / 2; acc += Math.hypot(Math.cos(t), SQ * Math.sin(t)) * Math.PI / 2 / NT; ARC[i] = acc; }
  LQ = acc;
}
function tOf(th) {
  if (!ARC) arcTable();
  if (th >= Math.PI / 2) return Math.PI / 2 + (th - Math.PI / 2) * (LQ / (Math.PI / 2)) / SQ;
  const s = th / (Math.PI / 2) * LQ;
  let lo = 0, hi = NT; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ARC[m] <= s) lo = m; else hi = m; }
  return (lo + (s - ARC[lo]) / Math.max(1e-12, ARC[hi] - ARC[lo])) / NT * Math.PI / 2;
}
function thOf(t) {   // the inverse: the ellipse parameter back to the polar angle of the sphere
  if (!ARC) arcTable();
  if (t >= Math.PI / 2) return Math.PI / 2 + (t - Math.PI / 2) * SQ / (LQ / (Math.PI / 2));
  const x = t / (Math.PI / 2) * NT, i = Math.min(NT - 1, Math.floor(x));
  return (ARC[i] + (ARC[i + 1] - ARC[i]) * (x - i)) / LQ * Math.PI / 2;
}
const toShell = (p, R, RY) => { const t = tOf(Math.acos(Math.max(-1, Math.min(1, p[1])))), ph = Math.atan2(p[2], p[0]), s = Math.sin(t); return [R * s * Math.cos(ph), RY * Math.cos(t), R * s * Math.sin(ph)]; };
const fromShell = (q, R, RY) => { const th = thOf(Math.atan2(Math.hypot(q[0], q[2]) / R, q[1] / RY)), ph = Math.atan2(q[2], q[0]), s = Math.sin(th); return [s * Math.cos(ph), Math.cos(th), s * Math.sin(ph)]; };
const shellN = (q, R, RY) => nrm3([q[0] / (R * R), q[1] / (RY * RY), q[2] / (R * R)]);
const dirAt = (h, az) => { const th = (1 - h) * Math.PI / 2; return [Math.sin(th) * Math.cos(az), Math.cos(th), Math.sin(th) * Math.sin(az)]; };

// The wave travels along the meridian (polar angle before squashing), with broad lobes that break the symmetry.
// Each vertex keeps its own time for the continuous glow. A wedge flies as a unit at its centre's time + jitter.
function breakTime(n) {
  const arc = Math.acos(n[1]) / (Math.PI / 2);
  const ripple = Math.sin(n[0] * 11 + n[2] * 7) + 0.6 * Math.sin(n[2] * 18 - n[0] * 8);
  return FALL.brk + arc * (FALL.spread + 0.075 * ripple);
}
/* Non-indexed wedges. aPiv = centre of rotation, aBase = half the edge opposite the apex (for shearing the
   triangle to a needle), aVel = launch velocity. aMisc = seed, flight time, release time, wave arrival. */
function shellGeometry(R, ox, oy, oz) {
  const RY = R * SQ, { pts, tris } = icosphere(FREQ);
  const cen = tris.map(([a, b, c]) => nrm3(add3(add3(pts[a], pts[b]), pts[c])));
  const adj = pts.map(() => []);
  tris.forEach((t, i) => { adj[t[0]].push(i); adj[t[1]].push(i); adj[t[2]].push(i); });
  const cells = []; let nw = 0;
  for (let i = 0; i < pts.length; i++) if (pts[i][1] > -0.07) { cells.push(i); nw += adj[i].length; }
  const NV = nw * 3, pos = new Float32Array(NV * 3), piv = new Float32Array(NV * 3), base = new Float32Array(NV * 3), vel = new Float32Array(NV * 3), msc = new Float32Array(NV * 4);
  let v = 0;
  const vert = (p, pv, half, vv, ws, tl, release, wave) => {
    pos.set(p, v * 3); piv.set(pv, v * 3); base.set(half, v * 3); vel.set(vv, v * 3); msc.set([ws, tl, release, wave], v * 4); v++;
  };
  for (const i of cells) {
    const n = pts[i], t1 = nrm3(Math.abs(n[1]) < 0.95 ? cross3(n, [0, 1, 0]) : cross3(n, [1, 0, 0])), t2 = cross3(n, t1);
    const ring = adj[i].map(ti => cen[ti]).sort((a, b) => Math.atan2(dot3(a, t2), dot3(a, t1)) - Math.atan2(dot3(b, t2), dot3(b, t1)));
    const cc = toShell(n, R, RY), cn = shellN(cc, R, RY), wave = breakTime(n), h = Math.max(0, cc[1] / RY);
    const k = ring.map(c => toShell(c, R, RY)), times = ring.map(breakTime);   // no seam between the plates: the skin is whole until it breaks
    // the apex off the centre: the six wedges are six different shards, not slices of a pie
    const j0 = Math.floor(Math.random() * k.length), j1 = (j0 + 2) % k.length, r1 = (Math.random() * 2 - 1) * 0.24, r2 = (Math.random() * 2 - 1) * 0.14;
    const ap = [0, 1, 2].map(c => cc[c] + (k[j0][c] - cc[c]) * r1 + (k[j1][c] - cc[c]) * r2);
    for (let w = 0; w < k.length; w++) {
      let a = w, b = (w + 1) % k.length;
      if (dot3(cross3(sub3(k[a], ap), sub3(k[b], ap)), cn) < 0) [a, b] = [b, a];   // the front face looks out
      const A = k[a], B = k[b], half = sub3(A, B).map(x => x * 0.5);
      const pv = [(A[0] + B[0] + ap[0]) / 3, (A[1] + B[1] + ap[1]) / 3, (A[2] + B[2] + ap[2]) / 3], ws = Math.random();
      // The crest kicks pieces both ways, so some sparks peel away from the silhouette, others rain inside it.
      const sp = (Math.random() * 34 - 11) * (0.65 + 0.5 * h), scatter = () => (Math.random() - 0.5) * 22;
      const vv = [cn[0] * sp + scatter(), cn[1] * sp + 4 + 10 * Math.random(), cn[2] * sp + scatter()];
      let tl = 0;
      for (let it = 0; it < 3; it++) {   // when its centre comes down to the ground where it will land
        const gl = groundH(ox + pv[0] + vv[0] * tl, oz + pv[2] + vv[2] * tl) - oy + 0.35, dy = pv[1] - gl;
        tl = dy <= 0 ? 0 : (vv[1] + Math.sqrt(vv[1] * vv[1] + 2 * G * dy)) / G;
      }
      const release = (wave + times[a] + times[b]) / 3 + ws * 0.13;
      vert(ap, pv, half, vv, ws, tl, release, wave);
      vert(A, pv, half, vv, ws, tl, release, times[a]);
      vert(B, pv, half, vv, ws, tl, release, times[b]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPiv', new THREE.BufferAttribute(piv, 3));
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  g.setAttribute('aMisc', new THREE.BufferAttribute(msc, 4));
  return { geo: g, plates: cells.length, wedges: nw };
}
// aG = kind, azimuth and distance across the effect. The ring at the foot (0), the curtain of light (1),
// the wave over the terrain (2) and the pressure ring expanding above the crown (3) share a draw.
function groundGeometry(R, RY, ox, oy, oz) {
  const pos = [], ag = [], idx = [];
  const grid = (cols, rows, at) => {
    const b = pos.length / 3;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const [p, a] = at(i, j); pos.push(...p); ag.push(...a); }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const q = b + j * cols + i; idx.push(q, q + cols, q + 1, q + 1, q + cols, q + cols + 1); }
  };
  const SEG = 361, foot = az => {   // where the shell meets the ground at this azimuth
    const c = Math.cos(az), s = Math.sin(az), gl = groundH(ox + c * R, oz + s * R) - oy;
    return R * Math.sqrt(Math.max(0, 1 - (gl / RY) * (gl / RY)));
  };
  const feet = Array.from({ length: SEG }, (_, i) => foot(i / (SEG - 1) * Math.PI * 2));
  const RM = [-26, -12, -5, -1.5, -0.5, 0, 0.5, 1.5, 5, 12, 26, 44];
  grid(SEG, RM.length, (i, j) => {
    const az = i / (SEG - 1) * Math.PI * 2, r = feet[i] + RM[j], x = Math.cos(az) * r, z = Math.sin(az) * r;
    return [[x, groundH(ox + x, oz + z) - oy + 0.3, z], [0, i / (SEG - 1), RM[j]]];
  });
  const HC = 26, CR = [0, 0.15, 0.4, 0.7, 1];
  grid(SEG, CR.length, (i, j) => {
    const az = i / (SEG - 1) * Math.PI * 2, g0 = groundH(ox + Math.cos(az) * feet[i], oz + Math.sin(az) * feet[i]) - oy - 1, y = g0 + CR[j] * HC;
    const r = R * Math.sqrt(Math.max(0, 1 - (y / RY) * (y / RY))) + 0.8;
    return [[Math.cos(az) * r, y, Math.sin(az) * r], [1, i / (SEG - 1), CR[j]]];
  });
  grid(145, 38, (i, j) => {
    const az = i / 144 * Math.PI * 2, f = j / 37, r = R * 1.45 * f, x = Math.cos(az) * r, z = Math.sin(az) * r;
    return [[x, groundH(ox + x, oz + z) - oy + 0.9, z], [2, i / 144, f]];
  });
  grid(SEG, 5, (i, j) => {
    const az = i / (SEG - 1) * Math.PI * 2;
    return [[Math.cos(az), RY, Math.sin(az)], [3, i / (SEG - 1), j * 0.5 - 1]];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aG', new THREE.Float32BufferAttribute(ag, 3));
  g.setIndex(idx);
  return g;
}
// the lines of light: the ten ribs of the rise (static) and the pool of lightning bolts (rewritten when one is struck).
// Each polyline is a ribbon two vertices wide, turned to the camera in the vertex shader. aL: the side (−1, 1), the
// share along the line, the kind (0 rib, 1 bolt), a seed; aB: a bolt's birth and life on the dome's clock
function linesGeometry(R, RY) {
  const NV = (NR * NPR + NB * NBP) * 2, pos = new Float32Array(NV * 3), dir = new Float32Array(NV * 3), al = new Float32Array(NV * 4), ab = new Float32Array(NV * 2), idx = [];
  const strip = (base, n) => { for (let i = 0; i < n - 1; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } };
  for (let k = 0; k < NR; k++) {
    const az = (k + 0.5) / NR * Math.PI * 2, pts = [];
    for (let i = 0; i < NPR; i++) { const q = toShell(dirAt(i / (NPR - 1), az), R, RY), n = shellN(q, R, RY); pts.push(add3(q, n.map(x => x * 1.1))); }
    writeLine(pos, dir, al, ab, k * NPR * 2, pts, 0, k / NR, 0, 0);
    strip(k * NPR * 2, NPR);
  }
  for (let b = 0; b < NB; b++) { const base = (NR * NPR + b * NBP) * 2; strip(base, NBP); for (let i = 0; i < NBP * 2; i++) ab.set([-99, 0.1], (base + i) * 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  g.setAttribute('aL', new THREE.BufferAttribute(al, 4));
  g.setAttribute('aB', new THREE.BufferAttribute(ab, 2));
  g.setIndex(idx);
  return g;
}
function writeLine(pos, dir, al, ab, base, pts, kind, seed, birth, life) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const d = nrm3(sub3(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), u = i / (n - 1);
    for (let s = 0; s < 2; s++) { const v = base + i * 2 + s; pos.set(pts[i], v * 3); dir.set(d, v * 3); al.set([s ? 1 : -1, u, kind, seed], v * 4); ab.set([birth, life], v * 2); }
  }
}
// the points: motes drifting up under the shell (kind 0), the star over the crown (kind 1), sparks thrown up from the
// ring at the foot (kind 2). aP: the kind, a seed, a mote's ceiling, a spark's phase
function pointsGeometry(R, RY, ox, oy, oz) {
  const NM = coarse ? 120 : 260, NS = coarse ? 160 : 420, pos = [], ap = [];
  for (let i = 0; i < NM; i++) {
    const a = Math.random() * Math.PI * 2, rr = R * 0.94 * Math.sqrt(Math.random()), top = RY * Math.sqrt(Math.max(0, 1 - (rr / R) * (rr / R))) * 0.9;
    pos.push(Math.cos(a) * rr, Math.random() * top, Math.sin(a) * rr); ap.push(0, Math.random(), Math.max(12, top), 0);
  }
  pos.push(0, RY + 2, 0); ap.push(1, 0, 0, 0);
  for (let i = 0; i < NS; i++) {
    const a = Math.random() * Math.PI * 2, x = Math.cos(a) * (R + 0.5), z = Math.sin(a) * (R + 0.5);
    pos.push(x, groundH(ox + x, oz + z) - oy + 0.4, z); ap.push(2, Math.random(), 0, Math.random());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aP', new THREE.Float32BufferAttribute(ap, 4));
  return g;
}

/* ---------- the shaders ---------- */
// Both the glass and the spray read the same shell buffers. Vertex order in each triangle is apex, A, B.
const FLIGHT = `
#define G ${G.toFixed(1)}
uniform float uFallT; uniform float uMotion;
attribute vec3 aPiv; attribute vec3 aVel; attribute vec4 aMisc;
float hash(float x) { return fract(x * (x * 53.71 + 17.13)); }
float life(float seed) { return min(aMisc.y + 0.42, 0.55 + 6.0 * pow(hash(seed), 2.4)); }
vec3 flight(float t) { return aPiv + aVel * t - vec3(0.0, 0.5 * G * t * t, 0.0); }
`;
const PLATE_VS = FLIGHT + `
uniform float uTime; uniform float uR; uniform float uRy; uniform vec4 uHits[8];
attribute vec3 aBase;
varying vec3 vW; varying vec3 vL; varying vec3 vN; varying vec3 vEdge; varying vec4 vF; varying float vDist;
vec3 rotAx(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
void main() {
  vec3 p = position;
  vec3 n = normalize(vec3(p.x / (uR * uR), p.y / (uRy * uRy), p.z / (uR * uR)));
  int corner = gl_VertexID % 3;
  vEdge = vec3(corner == 0, corner == 1, corner == 2);
  float t = uFallT - aMisc.z, ws = aMisc.x;
  vF = vec4(t, 0.0, ws, uFallT - aMisc.w);
  if (t > 0.0) {
    vF.y = life(ws);
    if (t >= vF.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float tt = min(t, aMisc.y);
    // The base pinches first, then the length gives. Slivers turn at different speeds about their own pivots.
    float split = smoothstep(0.0, 0.075 + ws * 0.14, t);
    vec3 o = p - aPiv - aBase * (vEdge.y - vEdge.z) * split * (0.50 + 0.43 * hash(ws + 2.2));
    o *= mix(1.0, 0.13 + 0.46 * ws * ws, smoothstep(0.0, 0.15 + ws * 0.16, t));
    vec3 axis = normalize(vec3(hash(ws + 0.4), hash(ws + 1.2), hash(ws + 3.8)) - 0.5);
    float angle = (2.0 + 5.0 * hash(ws + 1.9)) * tt * uMotion;
    vec3 launchNormal = n;
    o = rotAx(o, axis, angle); n = rotAx(n, axis, angle);
    o.y *= 1.0 - smoothstep(aMisc.y, aMisc.y + 0.14, t);
    // Carry the last bulge of the wave through release, even at the foot where the camera may be close.
    float kick = 1.65 * exp(-abs(aMisc.z - aMisc.w) * 7.0) * (1.0 - smoothstep(0.0, min(0.3, aMisc.y + 0.001), t));
    p = flight(tt) + o + launchNormal * kick * uMotion;
  } else {
    // a hit dents the field: a ring running out from the point pushes the glass in — by the vertex, not by the plate,
    // so the shell bends as one skin
    float push = 0.0;
    for (int i = 0; i < 8; i++) {
      vec4 hh = uHits[i]; float age = uTime - hh.w;
      if (age > 0.0 && age < 1.6) {
        float d = distance(p, hh.xyz), q = (d - age * 110.0) * 0.06;
        push += exp(-q * q) * (1.0 - age / 1.6) * 1.8 + exp(-d * 0.06) * exp(-age * 5.0) * 2.5;
      }
    }
    p -= n * push * uMotion;
    if (uFallT >= 0.0) {
      float crest = exp(-abs(vF.w) * 7.0);
      p += n * (crest * 1.65 + sin(uFallT * 28.0 + dot(position, vec3(0.09, 0.13, 0.07))) * 0.24 * smoothstep(0.0, 0.8, uFallT)) * uMotion;
    }
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vW = wp.xyz; vL = position; vN = n; vDist = distance(cameraPosition, wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
// premultiplied: the glass dims what is behind it by its own alpha and adds its reflection, the light of the field is
// added on top whatever the alpha (CustomBlending ONE, ONE_MINUS_SRC_ALPHA). Every pattern is worked out per pixel
// from the place on the shell (vL), so nothing in the field follows the plates
const PLATE_FS = `
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uNight; uniform float uMotion; uniform float uFallT;
uniform float uTime; uniform float uOutside; uniform float uRiseT; uniform float uR; uniform float uRy; uniform vec3 uRise; uniform vec4 uHits[8];
varying vec3 vW; varying vec3 vL; varying vec3 vN; varying vec3 vEdge; varying vec4 vF; varying float vDist;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
// Hash integer cell coordinates so adjacent fragments agree even when the GPU fuses multiply-adds.
vec2 site(ivec2 cell) {
  uvec2 n = uvec2(cell) * uvec2(1597334677u, 3812015801u);
  n = (n.x ^ n.y) * uvec2(2246822519u, 3266489917u);
  n ^= n >> 16u;
  return vec2(n & 65535u) / 65535.0;
}
// Warped Voronoi ridges across the whole dome. The stereographic map stays continuous over the crown and
// down the wall. Neither the crack paths nor their thickness follow the triangles of the mesh.
float fissure(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  float first = 5.0, second = 5.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), id = cell + g;
    vec2 d = g + 0.08 + 0.84 * site(ivec2(id)) - f;
    float r = dot(d, d);
    second = min(second, max(r, first)); first = min(first, r);
  }
  return sqrt(second) - sqrt(first);
}
vec4 splinter(vec3 viewDir) {
  float t = vF.x, seed = vF.z, last = vF.y - t;
  // Cut the tips and chip the sides in local coordinates so the luminous edge stays attached as the glass spins.
  float erosion = 1.0 - smoothstep(0.0, min(0.48, vF.y * 0.55), last);
  float grain = vnoise(vL * 1.7);
  vec3 bevel = 0.49 + 0.34 * fract(seed * vec3(13.7, 27.1, 37.6)) - vEdge;
  vec3 chipped = min(vEdge, bevel);
  float edge = min(chipped.x, min(chipped.y, chipped.z));
  edge -= (0.5 - grain) * 0.11 + erosion * 0.44;
  float aa = min(0.12, fwidth(edge) * 0.6);
  float rim = 1.0 - smoothstep(0.0, 0.045 + aa, abs(edge));
  float fade = smoothstep(2.0, 24.0, vDist) * smoothstep(0.0, 0.14, last) * smoothstep(-aa - 0.001, aa + 0.001, edge);
  vec3 n = normalize(vN), refl = reflect(-viewDir, n);
  float fresnel = pow(1.0 - min(1.0, abs(dot(n, viewDir))), 3.0);
  float shine = pow(max(dot(refl, uSunDir), 0.0), 90.0);
  float hot = exp(-t * 6.5);
  vec3 ice = mix(uColB, uColA, fract(seed * 4.7));
  ice = mix(ice, uColC, smoothstep(0.72, 1.0, seed) * 0.75);
  vec3 light = ice * (0.06 + 0.23 * fresnel + 0.18 * hot + rim * (0.38 + hot + erosion));
  light += vec3(0.81, 0.96, 1.0) * (rim * (0.09 + 0.52 * fresnel + 0.5 * erosion) + shine * 3.0);
  // Brief blue corona on separation, before the cooler glass and its reflections take over.
  light += ice * (0.32 + grain * 0.44) * exp(-t * 13.0);
  float alpha = 0.12 + fresnel * 0.32 + 0.14 * rim;
  light *= mix(1.0, 0.5, uNight);
#ifdef LDR
  light = 1.0 - exp(-light);
#endif
  return vec4(light, alpha) * fade;
}
void main() {
  vec3 V = normalize(cameraPosition - vW);
  if (vF.x > 0.0) { gl_FragColor = splinter(V); return; }
  vec3 un = normalize(vL / vec3(uR, uRy, uR));
  float h = clamp(vL.y / uRy, 0.0, 1.0), t = uTime;
  // the hits: a ring of light running out over the skin from the point, a flare at the point itself
  float ring = 0.0, core = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 hh = uHits[i]; float age = t - hh.w;
    if (age > 0.0 && age < 1.6) {
      float d = distance(vL, hh.xyz), q = (d - age * 110.0) / (4.0 + age * 10.0), k = 1.0 - age / 1.6;
      ring += exp(-q * q) * k * k; core += exp(-d * 0.045) * exp(-age * 4.0);
    }
  }
  // the currents of the field: the contour lines of a slowly warped noise — veins of charge that wander over the
  // glass, gather, part and fade, never the same twice; a finer set flows the other way under them, and the whole
  // net of them breathes in drifting patches. Worked out before any discard (fwidth keeps the lines a pixel or two wide)
  vec3 wq = un * 2.2 + vec3(0.0, -t * 0.045, t * 0.03);
#ifdef LITE
  vec3 warp = vec3(vnoise(wq) - 0.5, 0.0, 0.0);
#else
  vec3 warp = vec3(vnoise(wq), vnoise(wq + 17.3), vnoise(wq + 41.7)) - 0.5;
#endif
  float n1 = vnoise(un * 3.4 + warp * 1.7 + vec3(t * 0.02, -t * 0.05, 0.0) + ring * 0.07);
  float d1 = abs(n1 - 0.5), w1 = fwidth(n1) + 0.003;
  float vein = 1.0 - smoothstep(0.0, w1 * 1.5, d1), veinGlow = exp(-d1 * 38.0);
#ifdef LITE
  float fine = 0.0;
#else
  float n2 = vnoise(un * 8.5 - warp * 0.9 + vec3(0.0, t * 0.08, -t * 0.03));
  float d2 = abs(n2 - 0.5), fine = (1.0 - smoothstep(0.0, (fwidth(n2) + 0.003) * 1.2, d2)) * 0.45 + exp(-d2 * 28.0) * 0.1;
#endif
  // the view: the rim of the field is held to the silhouette in pixels (ndv over its own screen derivative), not by a
  // power of the fresnel term — the dome is low, and from the ground nearly all of it is seen at a grazing look
  vec3 N = normalize(vN);
#ifdef BACK
  N = -N;   // the inner face (three.js draws a BackSide material with the winding flipped: gl_FrontFacing says nothing here)
#endif
  float ndv = clamp(dot(N, V), 0.0, 1.0), f1 = 1.0 - ndv, f2 = f1 * f1;
  float px = ndv / max(fwidth(ndv), 1e-5);
  // the rise: the skin grows up from the foot behind a ragged front of light (the server stops bullets on the same
  // front, domeFront in server/combat.mjs: it lags this one by the jitter, so no bullet stops on empty air)
  float alpha = 1.0, front = 0.0;
  if (uRiseT < ${(RISE.close + 0.5).toFixed(2)}) {
    float jit = vnoise(un * 9.0) * 0.7 + vnoise(un * 27.0) * 0.3;
    float e = uRiseT - (uRise.x + uRise.y * pow(max(h, 1e-4), 0.9) + jit * uRise.z);
    if (e < 0.0) discard;
    front = exp(-e * 4.0) * 1.6 + (1.0 - smoothstep(0.0, 0.07, e)) * 7.0;
    alpha = smoothstep(0.0, 0.6, e);
  }
  float far = smoothstep(900.0, 2600.0, vDist);
  float zone = smoothstep(0.28, 0.72, vnoise(un * 1.3 + vec3(t * 0.03, -t * 0.06, 0.0)));
  float energy = (vein * (0.5 + 1.6 * zone) + veinGlow * (0.08 + 0.4 * zone) + fine * zone) * (1.0 - 0.75 * far);
  // the charge climbing the shell: a soft band rising from the foot, rippled by the currents
  float bp = fract(h * 0.85 - t * 0.11 + (n1 - 0.5) * 0.1);
  float band = smoothstep(0.0, 0.035, bp) * (1.0 - smoothstep(0.035, 0.22, bp));
  energy += band * (0.25 + 1.3 * veinGlow);
  // two rivers of light streaming round the shell on slowly turning great circles, packets of charge running along
  float riv = 0.0;
  for (int r = 0; r < 2; r++) {
    float fr = float(r);
    vec3 pl = normalize(vec3(sin(t * 0.05 + fr * 2.1), 0.55 + 0.3 * fr, cos(t * 0.04 + fr * 1.7)));
    vec3 e1 = normalize(cross(pl, vec3(0.001, 1.0, 0.0))), e2 = cross(pl, e1);
    float dd = dot(un, pl) + (n1 - 0.5) * 0.025, ang = atan(dot(un, e2), dot(un, e1));
    float pk = 0.5 + 0.5 * sin(ang * 5.0 - t * (1.6 + fr * 0.7)); pk *= pk; pk *= pk; pk *= pk;
    float lane = exp(-dd * dd * 1400.0);
    energy += lane * (0.2 + 0.9 * pk); riv += lane * pk;
  }
  // the light running over it: the ring of a hit, the front of the rise, the pulse down from the crown as the shell closes
  float flash = ring * 2.4 + core * 4.0 + front;
  float pu = uRiseT - ${RISE.close.toFixed(2)};
  if (pu > 0.0 && pu < 1.5) { float q = (h - 1.0 + pu / 1.15) * 6.0; flash += 1.8 * exp(-q * q); }
  vec3 field = mix(uColA, uColB, smoothstep(0.05, 0.95, h));
  // the glass: nearly clear face-on (the fortress shows through), the sky in it at a grazing look, coloured by a thin
  // film — a soap bubble's rainbow running with the angle of view and the slow swirl of the currents — and the sun's glint
  vec3 Rf = reflect(-V, N);
  float up = clamp(Rf.y, 0.0, 1.0);
  vec3 sky = mix(mix(vec3(0.55, 0.66, 0.8), vec3(0.04, 0.05, 0.1), uNight), mix(vec3(0.1, 0.24, 0.6), vec3(0.006, 0.01, 0.03), uNight), sqrt(up));
  sky = mix(sky, vec3(0.06, 0.07, 0.06) * (1.0 - uNight * 0.8), step(Rf.y, 0.0) * 0.7);
  vec3 iri = 0.5 + 0.5 * cos(6.2832 * (ndv * 1.5 + h * 0.4 + warp.x * 1.6 + vec3(0.0, 0.33, 0.67)));
  float sp = max(dot(Rf, uSunDir), 0.0);
  vec3 glint = uSunCol * (pow(sp, 900.0) * 30.0 + pow(sp, 60.0) * 0.2) * mix(1.0, 0.25, uNight);
  // The light behind is not washed out by a haze of light added over it (the day sky is brighter than any glow):
  // the glass tints it — what shows through is drawn a seventh of the way towards the colour of the field — and
  // gives back the sky in a band by the silhouette
  float sil = exp(-px / 45.0), aBody = (0.14 + 0.25 * sil) * alpha;
  vec3 tint = field * mix(0.42, 0.05, uNight) + vec3(0.0, 0.006, 0.02);
  vec3 glass = mix(tint, sky * mix(field * 0.9 + 0.25, iri * 1.3, 0.45), 0.08 + 0.6 * sil);
  // the light of the field: the silhouette where the skin is seen edge-on, the currents, the magenta of the packets
  float rimGlow = exp(-px / 5.0) * 2.6 + sil * 0.7;
  // Brief glints where the slower packets of charge cross a vein.
  float knot = vein * riv * zone;
  float em = 0.02 + rimGlow + energy * (0.9 + 0.3 * f2) + flash * (0.5 + 1.8 * vein + 0.6 * veinGlow);
  vec3 emi = field * em + vec3(0.75, 0.92, 1.0) * (vein * zone * 0.35 + front * 0.6 + core * 0.8 + ring * 0.5) + uColC * riv * (0.8 + 1.5 * vein);
  emi += vec3(0.52, 0.86, 1.0) * knot * knot * 3.5;
  emi *= mix(1.0, 0.65, uNight);
  if (uFallT >= 0.0) {
    // The field drains towards the crown. For a beat the glass goes deep blue behind a spreading lace of light.
    float wave = vF.w, charge = smoothstep(0.0, ${FALL.brk.toFixed(2)}, uFallT);
    float pulse = exp(-abs(wave + 0.04) * 10.0);
    float dark = charge * (1.0 - 0.54 * pulse);
    aBody = mix(aBody, 0.55, dark * uMotion);
    glass = mix(glass, vec3(0.008, 0.023, 0.088), dark);
    emi *= 1.0 - 0.83 * dark;
    vec2 uv = un.xz / (1.0 + un.y) * 13.0;
    vec2 jitter = vec2(vnoise(vL * 0.13), vnoise(vL * 0.28 + 43.8)) - 0.5;
    float seam = fissure(uv + jitter * 0.095);
    float width = clamp(fwidth(seam), 0.004, 0.09);
    float thread = 1.0 - smoothstep(0.003, 0.012 + width, seam);
    float bloom = exp(-seam * 14.0);
#ifndef LITE
    // Fine subsidiary fractures appear only in the wake of a larger crack.
    float hair = fissure(uv * 3.4 + jitter * 0.24);
    float branch = (1.0 - smoothstep(0.0, 0.023 + min(0.12, fwidth(hair)), hair)) * exp(-seam * 5.0);
    thread += branch * (0.18 + 0.56 * pulse) * (1.0 - smoothstep(180.0, 620.0, vDist));
#endif
    float lit = smoothstep(-0.74, -0.24, wave + (n1 - 0.5) * 0.5);
    vec3 electric = mix(uColB, uColA, n1);
    emi += (electric * bloom * (0.85 + 2.6 * pulse) + vec3(0.68, 0.9, 1.0) * thread * (1.2 + pulse * 3.0)) * lit;
    emi += (electric * (0.34 + 1.7 * veinGlow) + uColC * fine) * pulse;
    emi *= mix(0.6, 1.0, uMotion) * mix(1.0, 0.75, uNight);
  }
  // the far side of the shell seen through the near one is dimmer (it only deepens the field); from inside, where
  // every face is the inner one, the field is a veil and the city stays readable
#ifdef BACK
  float side = mix(0.55, 0.38, uOutside);
#else
  float side = 1.0;
#endif
  vec3 col = (glass * aBody + glint * alpha + emi * alpha) * side;
#ifdef LDR
  col = 1.0 - exp(-col);
#endif
  gl_FragColor = vec4(col, aBody * side);
}`;
const GROUND_VS = `
attribute vec3 aG; uniform float uFallT; uniform float uR; varying vec3 vG;
void main() {
  vec3 p = position;
  float dt = uFallT - ${FALL.brk.toFixed(2)};
  if (aG.x > 2.5) {
    // The lip races ahead of the break, the lower, softer wake rolls up behind it.
    float k = clamp(dt / 1.65, 0.0, 1.0), m = aG.z;
    p.xz *= uR * k * (2.1 - 0.62 * k) * (1.0 + 0.16 * m);
    p.y += 5.0 + k * (32.0 - 92.0 * k) + k * (14.0 * m - 12.0 * m * m);
    if (k <= 0.0 || k >= 1.0) p = vec3(0.0);
  } else if (aG.x > 1.5 && (dt < 0.0 || dt > 2.6)) p = vec3(0.0);
  vG = aG;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const GROUND_FS = `
uniform vec3 uColA; uniform vec3 uColB; uniform float uTime; uniform float uRiseT; uniform float uFallT; uniform float uNight; uniform float uHot; uniform float uMotion;
varying vec3 vG;
void main() {
  float kind = vG.x, az = vG.y, m = vG.z, I = 0.0;
  vec3 col;
  if (kind > 2.5) {
    float k = clamp((uFallT - ${FALL.brk.toFixed(2)}) / 1.65, 0.0, 1.0);
    float phi = az * 6.2831853;
    float ripple = sin(phi * 23.0 + k * 7.0) + 0.5 * sin(phi * 59.0 - k * 13.0);
    float d = m + 0.018 * ripple;
    float rim = exp(-abs(d) * 29.0), echo = exp(-abs(d + 0.32 + ripple * 0.057) * 14.0);
    float wake = exp(-abs(d) * 4.5) * (0.78 + 0.22 * sin(phi * 91.0 + ripple + m * 4.0));
    I = (rim * 4.8 + wake * 0.9 + echo * 0.54) * (1.0 - smoothstep(0.17, 1.0, k)) * uMotion;
    col = mix(mix(uColB, uColA, 0.6), vec3(0.85, 0.97, 1.0), rim);
  } else if (kind > 1.5) {   // the shockwave of the fall running out over the ramparts
    float tw = clamp((uFallT - ${FALL.brk.toFixed(2)}) / 2.6, 0.0, 1.0), q = (m - tw) * 16.0;
    float trail = smoothstep(tw - 0.35, tw, m) * (1.0 - step(tw, m)) * 0.25, fade = (1.0 - tw) * (1.0 - tw);
    I = (exp(-q * q) * 1.7 + trail) * fade * uMotion;
    col = mix(vec3(1.0, 0.95, 0.85), mix(uColA, uColB, m), clamp(m * 1.2, 0.0, 1.0));
  } else {
    // the fuse of the rise: two fronts run round the foot from the north and meet in the south
    float dn = abs(fract(az - 0.25) - 0.5) * 2.0, ig = clamp(uRiseT / ${RISE.ring.toFixed(2)}, 0.0, 1.0);
    float lit = 1.0 - smoothstep(ig - 0.004, ig + 0.004, dn), hd = (dn - ig) * 30.0, head = exp(-hd * hd) * (1.0 - step(1.0, ig));
    if (kind < 0.5) {   // the ring where the shell meets the ground: a white-hot line, dashes and comets running round
      float core = exp(-m * m * 0.6), glow = exp(-abs(m) * 0.1);
      float dash = smoothstep(0.35, 0.95, sin(az * 6.2832 * 240.0 - uTime * 2.4));
      float comet = fract(az * 4.0 - uTime * 0.09); comet *= comet; comet *= comet;
      I = lit * (core * (2.6 + 2.0 * comet) + glow * (0.18 + 0.2 * dash + 0.45 * comet) * mix(0.45, 1.0, uNight)) + head * (core * 14.0 + glow * 3.0);
      col = mix(uColA, vec3(0.85, 0.95, 1.0), clamp(core * 0.45 + head, 0.0, 1.0));
    } else {   // the curtain of light standing at the foot of the wall, streaked and flickering
      float fade = (1.0 - m) * (1.0 - m) * smoothstep(0.0, 0.04, m);
      float st = 0.5 + 0.5 * sin(az * 6.2832 * 600.0 + 3.0 * sin(az * 6.2832 * 70.0 + uTime * 0.8) + uTime * 1.3); st *= st; st *= st;
      I = (lit * (0.16 + 0.7 * st) * (0.8 + 0.2 * sin(uTime * 9.0 + az * 400.0)) * mix(0.6, 1.0, uNight) + head * 4.0) * fade;
      col = mix(uColA, uColB, m * 0.8) * (1.0 + st * 0.3);
    }
    // The foot discharges as the wave reaches it.
    if (uFallT >= 0.0) {
      float arrival = uFallT - ${(FALL.brk + FALL.spread).toFixed(2)} + sin(az * 62.832) * 0.072;
      I *= ((1.0 + uHot) * (1.0 - smoothstep(0.0, 0.24, arrival)) + 2.0 * exp(-abs(arrival) * 8.0)) * uMotion;
    }
  }
  vec3 o = col * I;
#ifdef LDR
  o = 1.0 - exp(-o);
#endif
  gl_FragColor = vec4(o, 1.0);
}`;
const LINE_VS = `
attribute vec3 aDir; attribute vec4 aL; attribute vec2 aB; uniform float uTime;
varying vec4 vL; varying vec2 vB;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  float dist = distance(cameraPosition, wp), rib = 1.0 - step(0.5, aL.z);
  vec3 sd = cross(aDir, normalize(cameraPosition - wp)); float sl = length(sd); sd = sl > 1e-5 ? sd / sl : vec3(0.0, 1.0, 0.0);
  float w = mix(0.35 + dist * 0.0012, 1.0 + dist * 0.0017, rib);
  if (rib < 0.5 && (uTime - aB.x > aB.y || uTime < aB.x)) wp = vec3(0.0);   // a bolt not alive: collapsed
  else wp += sd * aL.x * w;
  vL = aL; vB = aB;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const LINE_FS = `
uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC; uniform float uTime; uniform float uRiseT; uniform float uFallT; uniform float uMotion;
varying vec4 vL; varying vec2 vB;
void main() {
  float x = vL.x, u = vL.y, core = exp(-x * x * 16.0), halo = exp(-x * x * 3.0) * 0.4, I;
  vec3 col;
  if (vL.z < 0.5) {   // a rib: its head climbs the meridian, then it stays a faint conduit with charge running up it
    float hk = clamp((uRiseT - ${RISE.rib0.toFixed(2)}) / ${(RISE.rib1 - RISE.rib0).toFixed(2)}, 0.0, 1.0); hk = hk * hk * (3.0 - 2.0 * hk);
    float hd = (u - hk) * 26.0, head = exp(-hd * hd) * (1.0 - step(1.0, hk)), shown = 1.0 - step(hk, u);
    float pk = 0.5 + 0.5 * sin(u * 16.0 - uTime * 2.6 + vL.w * 30.0); pk *= pk; pk *= pk; pk *= pk;
    float done = smoothstep(${(RISE.close - 0.3).toFixed(2)}, ${(RISE.close + 1.2).toFixed(2)}, uRiseT);
    I = shown * (1.6 + 1.2 * pk) * (1.0 - done) + head * 7.0;
    if (uFallT >= 0.0) {
      float charge = uFallT / ${FALL.brk.toFixed(2)};
      float delta = charge - u;
      I = (7.0 * exp(-abs(delta) * 26.0) + 1.6 * exp(-abs(delta) * 5.0)) * (1.0 - smoothstep(1.0, 1.14, charge));
    }
    I *= core * 2.0 + halo;
    col = mix(mix(uColA, uColB, u), vec3(0.95, 0.95, 1.0), clamp(core * 0.5 + head, 0.0, 1.0));
  } else {   // a bolt: it crawls from its start in the first quarter of its life, flickers and dies
    float age = uTime - vB.x, k = age / vB.y;
    float shown = 1.0 - step(clamp(k * 4.0, 0.0, 1.0) + 0.001, u);
    I = shown * (1.0 - k) * (0.55 + 0.45 * sin(age * 95.0 + vL.w * 30.0)) * (core * 6.0 + halo * 1.5);
    col = mix(mix(uColB, uColC, vL.w), vec3(0.95, 0.92, 1.0), core);
  }
  if (uFallT >= 0.0) I *= uMotion;
  if (I < 0.003) discard;
  vec3 o = col * I;
#ifdef LDR
  o = 1.0 - exp(-o);
#endif
  gl_FragColor = vec4(o, 1.0);
}`;
const POINT_VS = `
attribute vec4 aP; uniform float uTime; uniform float uRiseT; uniform float uFallT; uniform float uFlare; uniform float uPx;
varying float vA; varying float vK; varying float vS;
void main() {
  vec3 p = position; float kind = aP.x, s = aP.y, a = 0.0, size = 2.0;
  vec4 mv;
  if (kind < 0.5) {   // a mote drifting up under the shell
    p.y = mod(p.y + uTime * (2.0 + s * 4.0), aP.z);
    p.x += sin(uTime * 0.3 + s * 40.0) * 3.0; p.z += cos(uTime * 0.23 + s * 55.0) * 3.0;
    a = smoothstep(0.0, 8.0, p.y) * (1.0 - smoothstep(aP.z - 20.0, aP.z, p.y)) * smoothstep(1.5, 3.0, uRiseT) * (uFallT < 0.0 ? 1.0 : max(0.0, 1.0 - uFallT));
    mv = modelViewMatrix * vec4(p, 1.0);
    size = clamp((1.6 + s * 2.4) * (240.0 / -mv.z), 0.5, 7.0);
  } else if (kind < 1.5) {   // the star over the crown
    mv = modelViewMatrix * vec4(p, 1.0);
    a = uFlare;
    size = clamp(uFlare * 150000.0 / max(1.0, -mv.z), 0.0, 900.0) * uPx;
  } else {   // a spark thrown up from the ring at the foot
    float life = 0.9 + s * 0.8, tt = mod(uTime * (0.7 + 0.5 * fract(s * 3.7)) + aP.w * 13.0, life + 0.6 + s * 2.4);
    vec3 ow = normalize(vec3(p.x, 0.0, p.z));
    p += (ow * (2.0 + 5.0 * s) + vec3(0.0, 8.0 + 12.0 * fract(s * 7.3), 0.0)) * tt + vec3(0.0, -11.0 * tt * tt, 0.0);
    a = (1.0 - step(life, tt)) * (1.0 - tt / life) * clamp(uRiseT / ${RISE.ring.toFixed(2)}, 0.0, 1.0) * (1.0 - step(0.0, uFallT));
    mv = modelViewMatrix * vec4(p, 1.0);
    size = clamp((1.2 + s * 1.6) * (260.0 / -mv.z), 0.6, 5.0);
  }
  vA = a; vK = kind; vS = s;
  gl_PointSize = size;
  gl_Position = a > 0.001 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const POINT_FS = `
uniform vec3 uColA; uniform vec3 uColB; varying float vA; varying float vK; varying float vS;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q), I;
  vec3 col;
  if (vK < 0.5) { I = (1.0 - smoothstep(0.1, 1.0, r)) * vA * 0.8; col = mix(uColA, uColB, vS) + 0.25; }
  else if (vK < 1.5) {   // the star: a white-hot core, a halo, a long horizontal streak, a short vertical one, faint diagonals
    float core = exp(-r * r * 70.0), halo = exp(-r * 5.5) * 0.45;
    float sx = exp(-abs(q.y) * 120.0) * exp(-abs(q.x) * 1.8), sy = exp(-abs(q.x) * 140.0) * exp(-abs(q.y) * 3.5);
    vec2 d = vec2(q.x + q.y, q.x - q.y) * 0.7071;
    float sd = (exp(-abs(d.y) * 160.0) * exp(-abs(d.x) * 5.0) + exp(-abs(d.x) * 160.0) * exp(-abs(d.y) * 5.0)) * 0.35;
    float rr = (r - 0.5) * (r - 0.5), ring = exp(-rr * 500.0) * 0.12;
    I = (core * 10.0 + halo + sx * 3.0 + sy * 1.4 + sd + ring) * vA * (1.0 - smoothstep(0.85, 1.0, r));
    col = mix(mix(uColB, uColA, sx), vec3(1.0, 0.97, 1.0), clamp(core + sx * 0.4, 0.0, 1.0));
  } else { I = (1.0 - smoothstep(0.0, 1.0, r)) * vA * 3.0; col = mix(vec3(0.75, 0.95, 1.0), mix(uColA, uColB, 0.5) + 0.3, vS); }
  if (I < 0.003) discard;
  vec3 o = col * I;
#ifdef LDR
  o = 1.0 - exp(-o);
#endif
  gl_FragColor = vec4(o, 1.0);
}`;

// A second view of the same three vertices, as points only during the fall. One follows the sliver, one
// sprays off the advancing fracture, the last flares where the sliver dissolves or touches down.
const SPRAY_VS = FLIGHT + `
uniform float uPx; uniform float uNight;
varying vec3 vTrail; varying vec3 vTint;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0;
  float t = uFallT - aMisc.z, seed = aMisc.x;
  if (t <= 0.0) return;
  int kind = gl_VertexID % 3;
  float end = min(life(seed), aMisc.y);
  float s = hash(seed + float(kind) * 1.37), rnd = hash(s + 2.8);
  vec3 p, velocity;
  float power, width, trail;
  if (kind == 0) {
    if (t > end) return;
    p = flight(t);
    velocity = aVel - vec3(0.0, G * t, 0.0);
    float bright = smoothstep(0.87, 1.0, rnd);
    float twinkle = pow(0.5 + 0.5 * sin(t * (6.0 + s * 7.0) + seed * 177.0), 6.0);
    power = (0.07 + bright * 1.55 + twinkle * 0.61) * smoothstep(0.0, 0.2, end - t);
    width = 0.13 + bright * 0.56;
    trail = (0.035 + bright * 0.22) * smoothstep(0.0, 0.3, t);
  } else if (kind == 1) {
    // A fan of fast sparks loses momentum to drag, then drifts up like a veil above the broken glass.
    float plume = sin(aPiv.x * 0.034 + aPiv.z * 0.056) + sin(aPiv.z * 0.024 - aPiv.y * 0.12);
    float jet = smoothstep(-1.4, 1.8, plume);
    float duration = 0.38 + (0.5 + 1.6 * jet) * s;
    if (t > duration) return;
    vec3 outDir = normalize(aPiv * vec3(1.0, 5.0, 1.0));
    vec3 kick = outDir * (24.0 + jet * 120.0 * rnd) + (position - aPiv) * 9.0;
    float drag = exp(-t * 2.6);
    vec3 drift = vec3(6.0, 7.0 + rnd * 10.0, -4.0);
    p = position + kick * ((1.0 - drag) / 2.6) + drift * t;
    velocity = kick * drag + drift;
    power = (0.3 + jet * 0.7) * (0.22 + 1.1 * rnd * rnd + 1.2 * drag) * (1.0 - smoothstep(0.0, duration, t));
    width = 0.10 + 0.34 * rnd;
    trail = (0.055 + 0.16 * s) * smoothstep(0.0, 0.19, t);
  } else {
    float age = t - end, duration = 0.36 + s * 0.6;
    if (age < 0.0 || age > duration) return;
    vec3 kick = (position - aPiv) * 1.8;
    kick.y = abs(kick.y) + 2.0;
    p = flight(end) + kick * age;
    velocity = kick;
    power = (1.0 - age / duration) * (0.4 + rnd + 2.0 * exp(-age * 15.0));
    width = 0.18 + 1.1 * exp(-age * 12.0);
    trail = 0.06;
  }
  vec3 mv = (modelViewMatrix * vec4(p, 1.0)).xyz;
  if (mv.z > -2.0) return;
  // Project the velocity into the image plane, including foreshortening. Keep even a distant glint visible.
  vec3 vel = mat3(modelViewMatrix) * velocity;
  vec2 dir = (vel.xy - mv.xy * (vel.z / mv.z)) * vec2(1.0, -1.0);
  float speed = length(dir);
  float px = projectionMatrix[1][1] * 450.0 / -mv.z;
  float radius = clamp(width * px, 0.59 + width * 0.75, 4.0);
  float streak = min(32.0, speed * trail * px) * uMotion;
  float size = radius * 4.0 + streak;
  gl_Position = projectionMatrix * vec4(mv, 1.0);
  gl_PointSize = size * uPx;
  vTrail = vec3(speed > 0.001 ? dir / speed : vec2(0.0, 1.0), streak / size);
  float fade = smoothstep(3.0, 17.0, -mv.z) * (1.0 - smoothstep(650.0, 1600.0, -mv.z));
  vec3 ice = mix(vec3(0.035, 0.16, 1.0), vec3(0.04, 0.81, 1.0), rnd);
  if (s > 0.9) ice = vec3(0.38, 0.15, 1.0);
  vTint = ice * (power * fade * mix(1.0, 0.42, uNight) * uMotion);
}`;
const SPRAY_FS = `
varying vec3 vTrail; varying vec3 vTint;
void main() {
  vec2 q = gl_PointCoord - 0.5, dir = vTrail.xy;
  float len = vTrail.z, span = 1.0 - len;
  float x = dot(q, dir) - len * 0.5, y = dot(q, vec2(-dir.y, dir.x));
  float along = smoothstep(-len - span * 0.3, 0.0, x);
  float d = length(vec2(max(x, 0.0), y)) / (span * (0.35 + 0.65 * along));
  float body = exp(-d * d * 56.0) * along;
  float halo = exp(-d * d * 12.0) * along;
  vec3 col = vTint * (halo * 0.7 + body * 1.7) + vec3(vTint.b * body * along * 0.63);
#ifdef LDR
  col = 1.0 - exp(-col);
#endif
  gl_FragColor = vec4(col, 1.0);
}`;

/* ---------- the materials (made once, shared by every dome) ---------- */
const DU = {
  uTime: { value: 0 }, uRiseT: { value: 99 }, uFallT: { value: -1 }, uR: { value: SIEGE.domeR }, uRy: { value: SIEGE.domeR * SQ },
  uRise: { value: new THREE.Vector3(DOME_RISE.t0, DOME_RISE.span, DOME_RISE.jit) }, uHits: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, -99)) },
  uMotion: { value: reduceMotion ? 0.3 : 1 }, uColA: { value: COL_A.clone() }, uColB: { value: COL_B.clone() }, uColC: { value: COL_C.clone() },
  uSunDir: U.sunDir, uSunCol: U.sunCol, uNight: U.night, uOutside: { value: 1 }, uHot: { value: 0 }, uFlare: { value: 0 }, uPx: { value: 1 },
};
let M = null;
function mats() {
  if (M) return M;
  const defines = POST ? {} : { LDR: 1 }, pd = coarse ? { ...defines, LITE: 1 } : defines;
  const plate = side => new THREE.ShaderMaterial({ uniforms: DU, vertexShader: PLATE_VS, fragmentShader: PLATE_FS, defines: side === THREE.BackSide ? { ...pd, BACK: 1 } : pd, transparent: true, depthWrite: false, side, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const light = (vs, fs, side) => new THREE.ShaderMaterial({ uniforms: DU, vertexShader: vs, fragmentShader: fs, defines, transparent: true, depthWrite: false, side, ...ADD });
  M = { back: plate(THREE.BackSide), front: plate(THREE.FrontSide), ground: light(GROUND_VS, GROUND_FS, THREE.DoubleSide), lines: light(LINE_VS, LINE_FS, THREE.DoubleSide), points: light(POINT_VS, POINT_FS, THREE.FrontSide), spray: light(SPRAY_VS, SPRAY_FS, THREE.FrontSide) };
  return M;
}
// When joining during preparation the dome is already up. Its four geometries all have positions and
// no normals. One vertex is enough to compile the real materials without building the shell.
export function domeSample() {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const { back, front, ground, lines, points, spray } = mats();
  return new THREE.Group().add(...[back, front, ground, lines].map(m => new THREE.Mesh(geo, m)), new THREE.Points(geo, points), new THREE.Points(geo, spray));
}
// the shaders compile beside the page before the dome is first drawn (KHR_parallel_shader_compile), into a float
// target as the scene is drawn with the HDR pipeline (straight to the screen without it)
let probe = null;
function reveal(root) {
  root.visible = false;
  let done;
  try {
    if (POST && !probe) probe = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(POST ? probe : null);
    try { done = renderer.compileAsync(root, camera, scene); } finally { renderer.setRenderTarget(prev); }
  } catch (e) { done = Promise.resolve(); }
  done.catch(() => {}).then(() => { if (D && D.root === root) root.visible = true; });
}

/* ---------- the dome on screen ---------- */
let D = null;
// the light of the shell: in the scene from the start (intensity 0, parked under the ground) — a light added mid-fight
// changes the light count and recompiles every shader of the city (mp.js flashLight and the fire of nades.js live so)
const domeLight = new THREE.PointLight(0x8fa8ff, 0, 1300, 1.3);
domeLight.position.set(0, -500, 0); scene.add(domeLight);
const LIGHT_IDLE = new THREE.Color(0x8fa8ff), LIGHT_HOT = new THREE.Color(0xfff1dc), LIGHT_EMBER = new THREE.Color(0x6fbfff);
const panOf = (x, z) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); return d > 0.01 ? Math.max(-1, Math.min(1, (Math.cos(P.yaw) * dx - Math.sin(P.yaw) * dz) / d)) : 0; };
export function domeShow(d) {
  domeClear();
  const R = d.r, RY = R * SQ, gy = groundH(d.cx, d.cz), oy = gy - 3, m = mats();
  DU.uR.value = R; DU.uRy.value = RY; DU.uFallT.value = -1; DU.uHot.value = 0; DU.uFlare.value = 0; DU.uTime.value = 0;
  for (const h of DU.uHits.value) h.set(0, 0, 0, -99);
  const root = new THREE.Group(); root.position.set(d.cx, oy, d.cz); root.userData.noProbe = true;
  const shell = shellGeometry(R, d.cx, oy, d.cz), groundGeo = groundGeometry(R, RY, d.cx, oy, d.cz), lineGeo = linesGeometry(R, RY), pointGeo = pointsGeometry(R, RY, d.cx, oy, d.cz);
  const back = new THREE.Mesh(shell.geo, m.back), front = new THREE.Mesh(shell.geo, m.front), ground = new THREE.Mesh(groundGeo, m.ground);
  const lines = new THREE.Mesh(lineGeo, m.lines), points = new THREE.Points(pointGeo, m.points), spray = new THREE.Points(shell.geo, m.spray);
  // the far side of the shell first, then the near: a convex shell drawn so needs no sorting of its plates
  ground.renderOrder = 12; back.renderOrder = 14; front.renderOrder = 15; lines.renderOrder = 16; points.renderOrder = 17; spray.renderOrder = 18;
  for (const o of [ground, back, front, lines, points, spray]) { o.frustumCulled = false; o.userData.noProbe = true; root.add(o); }
  scene.add(root);
  const now = performance.now();
  D = { d: { ...d }, R, RY, oy, gy, root, spray, geos: [shell.geo, groundGeo, lineGeo, pointGeo], lineGeo, t0: now, start: now - (d.age || 0), fall: 0, hitIdx: 0, bolt: 0, nextBolt: 0, flare: 0, quaked: false, hum: null, lastHitSnd: 0 };
  reveal(root);
  spray.visible = false;
  domeLight.position.set(d.cx, oy + RY * 0.55, d.cz); domeLight.distance = R * 2.6; domeLight.color.copy(LIGHT_IDLE);
  if ((d.age || 0) < 1500 && siegeAudio.up) siegeAudio.up(0.9, Math.hypot(d.cx - P.x, d.cz - P.z), panOf(d.cx, d.cz));
  try { if (siegeAudio.hum) D.hum = siegeAudio.hum(); } catch (e) { D.hum = null; }
  return { plates: shell.plates, shards: shell.wedges };
}
export function domeFall() {
  if (!D || D.fall) return;
  D.fall = performance.now();
  DU.uFallT.value = 0;
  // Inside the field the entire shell speaks at once. Only the gap beyond the wall delays the break.
  if (siegeAudio.down) {
    const dist = Math.hypot(D.d.cx - P.x, D.d.cz - P.z);
    siegeAudio.down(0.9, Math.max(0, dist - D.R), panOf(D.d.cx, D.d.cz) * Math.min(1, dist / D.R));
  }
}
export function domeClear() {
  if (!D) return;
  scene.remove(D.root);
  for (const g of D.geos) g.dispose();   // the materials stay: they are shared and their programs compiled
  if (D.hum) D.hum.stop();
  domeLight.intensity = 0; domeLight.position.set(0, -500, 0);
  D = null;
}
export const domeUp = () => !!D && !D.fall;
export const domeFallAge = () => (D && D.fall ? (performance.now() - D.fall) / 1000 : -1);
export const domeInfo = () => (D ? { plates: D.geos[0].attributes.position.count / 3, root: D.root, riseT: DU.uRiseT.value, fallT: DU.uFallT.value } : null);
// for the headless checks (a frame of the rise or the fall is caught by setting the dome's clock): rise — seconds since
// the dome went up, fall — seconds since it began to fall (the fall starts if it has not)
export function domeClock(rise, fall) {
  if (!D) return false;
  const now = performance.now();
  if (rise != null) D.start = now - rise * 1000;
  if (fall != null) { if (!D.fall) domeFall(); D.fall = now - fall * 1000; D.quaked = fall > FALL.brk; }
  return true;
}

/* ---------- lightning: bolts crawling over the shell ---------- */
// a bolt from a to b (directions on the unit sphere, mapped onto the shell), jagged by a random walk across its path,
// a little off the glass. life in seconds on the dome's clock
function bolt(a, b, life) {
  const { R, RY, lineGeo } = D, slot = D.bolt++ % NB, base = (NR * NPR + slot * NBP) * 2;
  const ax = nrm3(cross3(a, b)), span = Math.acos(Math.max(-1, Math.min(1, dot3(a, b)))), pts = [];
  let wander = 0;
  for (let i = 0; i < NBP; i++) {
    const u = i / (NBP - 1);
    wander += (Math.random() - 0.5) * span * 0.35;
    const off = wander * Math.sin(Math.PI * u) + (Math.random() - 0.5) * span * 0.06 * Math.sin(Math.PI * u);
    const dir = nrm3([a[0] + (b[0] - a[0]) * u + ax[0] * off, a[1] + (b[1] - a[1]) * u + ax[1] * off, a[2] + (b[2] - a[2]) * u + ax[2] * off]);
    if (dir[1] < -0.02) dir[1] = -0.02;
    const q = toShell(nrm3(dir), R, RY), n = shellN(q, R, RY);
    pts.push(add3(q, n.map(x => x * 1.4)));
  }
  const A = lineGeo.attributes;
  writeLine(A.position.array, A.aDir.array, A.aL.array, A.aB.array, base, pts, 1, Math.random(), DU.uTime.value, life);
  for (const k of ['position', 'aDir', 'aL', 'aB']) A[k].needsUpdate = true;
}
const rndDir = (h0, h1) => dirAt(h0 + Math.random() * (h1 - h0), Math.random() * Math.PI * 2);
function near(a, ang) {   // a direction about ang radians from a, any way round
  const t1 = nrm3(Math.abs(a[1]) < 0.95 ? cross3(a, [0, 1, 0]) : cross3(a, [1, 0, 0])), t2 = cross3(a, t1), r = Math.random() * Math.PI * 2;
  return nrm3([a[0] + (t1[0] * Math.cos(r) + t2[0] * Math.sin(r)) * ang, a[1] + (t1[1] * Math.cos(r) + t2[1] * Math.sin(r)) * ang, a[2] + (t1[2] * Math.cos(r) + t2[2] * Math.sin(r)) * ang]);
}

/* ---------- hits and the bullets' crossing ---------- */
// a hit on the field (a bullet crossing it, a body thrown against it): a ripple runs out from the point, a bolt cracks
// from it, and a short electric slap with the ring of the plate is heard nearby. The ring buffer keeps the last eight;
// the sound is rate-limited so a burst of pellets does not machine-gun the ear.
export function domeHit(x, y, z, strength = 1) {
  if (!D || D.fall) return;
  const q = [x - D.d.cx, y - D.oy, z - D.d.cz];
  DU.uHits.value[D.hitIdx++ % 8].set(q[0], q[1], q[2], DU.uTime.value);
  const a = fromShell(q, D.R, D.RY);
  for (let i = 0; i < 2; i++) bolt(a, near(a, 0.03 + Math.random() * 0.05), 0.14 + Math.random() * 0.1);
  const now = performance.now();
  if (now - D.lastHitSnd > 90 && siegeAudio.hit) {
    const d = Math.hypot(x - P.x, z - P.z);
    if (d < 420) { D.lastHitSnd = now; siegeAudio.hit(Math.min(1, strength * (1 - d / 450)), panOf(x, z)); }
  }
}
// where a segment crosses the shell (the ellipsoid), or null: impacts.js asks for every tracer step, so a bystander's
// bullet splashes on the field exactly where it passes it — only where the plates have locked (domeFront, as the server)
export function domeCross(ax, ay, az, bx, by, bz) {
  if (!D || D.fall) return null;
  const { d, oy, R, RY } = D;
  const px = (ax - d.cx) / R, py = (ay - oy) / RY, pz = (az - d.cz) / R;
  const dx = (bx - ax) / R, dy = (by - ay) / RY, dz = (bz - az) / R;
  const A = dx * dx + dy * dy + dz * dz; if (A < 1e-12) return null;
  const B = 2 * (px * dx + py * dy + pz * dz), C = px * px + py * py + pz * pz - 1;
  const disc = B * B - 4 * A * C; if (disc < 0) return null;
  const sq = Math.sqrt(disc), front = domeFront(performance.now() - D.start);
  for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
    if (t < 0 || t > 1) continue;
    const y = py + dy * t;
    if (y < 0 || y > front) continue;
    return [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
  }
  return null;
}

/* ---------- the frame ---------- */
const flarePeak = (t, at, k = 1, decay = 2.2) => (t >= at ? k * Math.exp(-(t - at) * decay) : 0);
export function domeTick(dt) {
  if (!D) return;
  const now = performance.now(), T = (now - D.t0) / 1000, RT = (now - D.start) / 1000, { d, R, RY } = D;
  DU.uTime.value = T; DU.uRiseT.value = RT;
  DU.uPx.value = Math.max(0.5, Math.min(2, renderer.domElement.height / 900));
  const ex = camera.position.x - d.cx, ey = camera.position.y - D.oy, ez = camera.position.z - d.cz;
  const e = Math.sqrt((ex / R) * (ex / R) + (ey / RY) * (ey / RY) + (ez / R) * (ez / R));   // the camera's place against the shell: < 1 inside
  DU.uOutside.value = Math.max(0, Math.min(1, (e - 0.995) / 0.02));
  const night = U.night.value || 0;
  let flare = 0.06 + flarePeak(RT, RISE.rib1, 1.1, 1.8) + flarePeak(RT, RISE.close, 1.3, 1.5);
  let li = (220 + 520 * night) * Math.min(1, Math.max(0, (RT - RISE.ring) / 2));   // the shell lights the fortress, more by night
  li += flarePeak(RT, RISE.rib1, 1600, 3) + flarePeak(RT, RISE.close, 2600, 2.5);
  if (D.fall) {
    const age = (now - D.fall) / 1000, ov = Math.min(1, age / FALL.brk);
    D.spray.visible = age >= FALL.brk;
    DU.uFallT.value = age; DU.uHot.value = age < FALL.brk ? ov * ov : Math.exp(-(age - FALL.brk) * 7);
    const strength = reduceMotion ? 0.36 : 1;
    if (age < FALL.brk) {
      li *= 1 - ov * 0.85;
      flare = 0.06 + ov ** 4 * 0.62 * strength;
    } else {
      const k = age - FALL.brk;
      li = (12000 * Math.exp(-k * 4) + 1300 * Math.exp(-k * 0.65)) * strength;
      domeLight.color.copy(LIGHT_HOT).lerp(LIGHT_EMBER, Math.min(1, k * 0.8));
      domeLight.position.y = D.oy + Math.max(8, RY * 0.55 - k * 40);
      flare = flarePeak(age, FALL.brk, 2.8 * strength, 2.7);
      if (!D.quaked && !reduceMotion) { D.quaked = true; const dd = Math.hypot(d.cx - P.x, d.cz - P.z); quake(d.cx, D.gy + 40, d.cz, Math.pow(Math.max(0, 1 - dd / (R * 1.7)), 1.4) * 0.85); }
    }
    if (age > FALL.end) { domeClear(); return; }
  }
  DU.uFlare.value = flare;
  domeLight.intensity = li;
  // the lightning: now and then a bolt somewhere on the glass; a crawl of it along the front of the rise; a storm of
  // it over the whole shell in the overload
  if (T >= D.nextBolt) {
    const fallAge = D.fall ? (now - D.fall) / 1000 : -1;
    if (fallAge >= 0 && fallAge < FALL.brk + 0.2) {
      for (let i = 0; i < 3; i++) { const a = rndDir(0.02, 0.98); bolt(a, near(a, 0.1 + Math.random() * 0.3), 0.08 + Math.random() * 0.12); }
      D.nextBolt = T + 0.03;
    } else if (fallAge >= FALL.brk && fallAge < FALL.brk + FALL.spread) {
      const h = 1 - (fallAge - FALL.brk) / FALL.spread;
      for (let i = 0; i < 3; i++) {
        const az = Math.random() * Math.PI * 2;
        bolt(dirAt(h, az), dirAt(Math.max(0, h - 0.12 - 0.18 * Math.random()), az + (Math.random() - 0.5) * 0.38), 0.22);
      }
      D.nextBolt = T + 0.045;
    } else if (fallAge < 0 && RT > DOME_RISE.t0 - 0.4 && RT < RISE.close) {
      const hf = Math.min(1, Math.pow(Math.max(0, (RT - DOME_RISE.t0 + 0.2) / DOME_RISE.span), 1 / 0.9));
      for (let i = 0; i < 2; i++) { const az = Math.random() * Math.PI * 2, a = dirAt(Math.max(0.01, hf - 0.03 + Math.random() * 0.06), az); bolt(a, dirAt(Math.max(0.01, hf + (Math.random() - 0.5) * 0.06), az + (0.04 + Math.random() * 0.1) * (Math.random() < 0.5 ? -1 : 1)), 0.1 + Math.random() * 0.12); }
      D.nextBolt = T + 0.07;
    } else if (fallAge < 0 && RT >= RISE.close) {
      const a = rndDir(0.03, 0.97); bolt(a, near(a, 0.04 + Math.random() * 0.1), 0.16 + Math.random() * 0.18);
      D.nextBolt = T + 0.35 + Math.random() * 0.9;
    } else D.nextBolt = T + 0.1;
  }
  // the hum of the field: loud by the glass, faint across the fortress, gone a few hundred metres out
  if (D.hum) {
    const gap = Math.abs(e - 1) * R;
    const fallK = D.fall ? Math.max(0, 1 - (now - D.fall) / 1000 / FALL.brk) * 1.6 : 1;
    D.hum.set(Math.max(0, Math.min(1, (RT - RISE.ring) / 2)) * (0.05 + 0.3 * Math.exp(-gap / 60)) * fallK, e < 1 ? 0 : panOf(d.cx, d.cz) * 0.6, D.fall ? Math.min(1, (now - D.fall) / 1000 / FALL.brk) : 0);
  }
}
