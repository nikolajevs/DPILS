import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { due, pause } from '../core/pause.js';
import { LITE } from '../render/device.js';
import { U } from '../render/renderer.js';
import { BGRID, BLD, buildingAt } from './data.js';
import { terrainH } from './terrain.js';
import { BROKEN_ROWS, bindBroken } from '../render/broken-glass.js';

/* ---------- the light of the lamps ----------
   Every lit material (standard, lambert, phong — everything that runs three's lighting loop) takes the light of the
   lamps near the point it shades, the way it takes the sun: the asphalt, the walls, the trees, the cars and the players
   are lit by the same lamps, each by its own normal, colour and gloss. 10 000 point lights cannot be three.js lights,
   so the lamps live in one integer data texture (tLamp, RGBA32UI: one sampler, as the facades already use most of the
   16 a GPU gives a shader) and the shader finds its own (a 2-D "clustered" lookup). Its sections, in texels:
   - the lamps: per lamp its head in the world (terrain included, float bits) and its kind (bits 0–1), which way its
     arm points (x and z, 8 signed bits each: 2–9, 10–17), its height over what it stands on (18–26) and whether no
     house wall stands round it (27), so that the walls are not asked; bits 28–31 — the slot + 1 of its depth map, if
     it is one of the nearest lamps that have one (src/render/lamp-shadows.js; set by lampSlot);
   - the walls: per lamp 32 directions round it, each the distance to the first house wall that way and how far the top
     of that wall lies under the lamp (8 bits each); a number holds a direction and the next one, the two a point lies
     between, so a point reads one texel (4 numbers). A point behind the wall is in the shadow of the
     house unless the ray from the lamp passes over the roof, so a courtyard behind a row of houses stays dark while a
     low shed, its roof and the wall facing the lamp are lit. Passages and canopies on posts let the light through.
     The nearest lamps have a real depth map instead, with the trees, the poles and what moves (lamp-shadows.js);
   - the lists: per cell the lamps that reach it, nearest to the cell first (4 indices per texel);
   - the cells: a grid of 24 m cells over the city, each where its list starts and how long it is (4 per texel);
   - in rows of its own at the end, the broken windows (src/render/broken-glass.js): they need a table too.
   The kinds: 0 — a street lamp on its arm (8 m, the light thrown down and wide along the road, cut off at the horizon,
   a little more towards the road than back to the houses); 1 — a park or square globe (4 m, all round, less up);
   2 — a small light (a canopy downlight, a lantern on a wall). The shader also adds a small share of each lamp as
   bounced light, so the side of a wall that faces away is not black next to a bright pool.

   On the light page (a phone, Intel's built-in graphics) the same light for less. At night the lamps took a third of a
   phone's frame (31 ms of 95 on a Mali-G76, 36 of 150 on an Adreno 610, 2026-12-27): a point went through 2.2 lamps, read
   each in two steps from two places of the table, and half of them did not reach it. So there
   - a cell is 12 m wide, and a street lamp is left out of a cell that stands wholly behind a house taller than it (hides);
   - a list holds the lamps themselves, a texel each (packed): the next lamp is the next texel. It says too where no wall
     stands between the lamp and any point of the cell, so the walls are asked at the edge of a shadow only;
   - a plain material answers all its lamps with one short sum (PLAIN): the terms of the point stand before the loop, those
     of the lamp follow from three dot products. It is the sum of three's RE_Direct, not another one. */
const ND = 32, ROCC = 32, TW = 4096, CS = LITE ? 12 : 24, MAXC = LITE ? 16 : 31;
/* A lamp as it lies in a list of the light page, four numbers: x and z from the corner of its cell (16 bits each); its height
   (16) and the arm (2 × 8); the foot (bits 0–8), no wall before this cell (9), the kind (10–11), the lamp (12–27), the slot of
   its depth map + 1 (28–31); one over the square of its reach. */
const XZ0 = 32, XZ = 80 / 65535, Y0 = 100, YS = 0.005;   // metres: where the 16 bits start and what one of them is
const REACH = [30, 18, 10];   // metres, per kind: where the light of a lamp ends (the shader has the same numbers)
const L = [], LS = 6;   // per light: x, y (in the geometry, before the terrain lifts it), z, kind, the angle of its arm, foot
const STAT = { lights: 0, cells: 0, entries: 0, behind: 0, maxPerCell: 0, ms: 0 };   // behind: lamps left out of a cell for the houses before it

/* A light at a point of the geometry being built now: the height compensation of the builder (STATE.GBC) is applied
   as to the vertices, the terrain is added when the lights are put together. dir: the angle of the arm (x towards
   +x, turning towards +z), kind 0 only. foot: how high the light is over what its post stands on (the ground, a
   bridge deck, a roof): a few metres below that it gives no light — the deck of a bridge does not let it down onto
   the piers and the ground underneath. By default the height given, which is the height over the ground. */
function addLight(x, y, z, kind = 1, dir = 0, foot = y) {
  if (STATE.GBC) y += STATE.GBC(x, y, z);
  L.push(x, y, z, kind, dir, foot);
  return L.length / LS - 1;   // its index (lampDark)
}
const lightCount = () => L.length / LS;   // the index the next one gets

const COS = new Float32Array(ND), SIN = new Float32Array(ND);
for (let k = 0; k < ND; k++) { COS[k] = Math.cos(k * 2 * Math.PI / ND); SIN[k] = Math.sin(k * 2 * Math.PI / ND); }
// the walls round a lamp: per direction the first wall with a house behind it, and the top of that house
const HT = Array.from({ length: ND }, () => []);
let stamp = new Int32Array(0), stampN = 0;
function edgesHit(ring, x, z) {
  const n = ring.length >> 1;
  for (let e = 0; e < n; e++) {
    const f = (e + 1) % n, ax = ring[2 * e] - x, az = ring[2 * e + 1] - z, bx = ring[2 * f] - x, bz = ring[2 * f + 1] - z;
    const ex = bx - ax, ez = bz - az, ll = ex * ex + ez * ez; if (ll < 1e-8) continue;
    const s0 = Math.max(0, Math.min(1, -(ax * ex + az * ez) / ll)), cx = ax + ex * s0, cz = az + ez * s0;   // the nearest point of the edge
    if (cx * cx + cz * cz > ROCC * ROCC) continue;
    const ua = Math.atan2(az, ax) * ND / (2 * Math.PI); let du = Math.atan2(bz, bx) * ND / (2 * Math.PI) - ua;
    if (du > ND / 2) du -= ND; else if (du < -ND / 2) du += ND;
    const lo = Math.ceil(Math.min(ua, ua + du) - 1e-6), hi = Math.floor(Math.max(ua, ua + du) + 1e-6);
    for (let k = lo; k <= hi; k++) {
      const kk = ((k % ND) + ND) % ND, dx = COS[kk], dz = SIN[kk], den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = (ax * ez - az * ex) / den, s = (ax * dz - az * dx) / den;
      if (s < -1e-6 || s > 1 + 1e-6 || t <= 0.05 || t >= ROCC) continue;
      HT[kk].push(t);
    }
  }
}
function occlusion(out, o, x, z, yH) {
  for (const h of HT) h.length = 0;
  stampN++;
  const i0 = Math.floor((x - ROCC) / 60), i1 = Math.floor((x + ROCC) / 60), j0 = Math.floor((z - ROCC) / 60), j1 = Math.floor((z + ROCC) / 60);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const l = BGRID.get((i + 2000) * 4096 + j + 2000); if (!l) continue;
    for (const id of l) {
      if (stamp[id] === stampN) continue; stamp[id] = stampN;
      const b = BLD[id], bb = b.bb;
      if (bb[0] > x + ROCC || bb[2] < x - ROCC || bb[1] > z + ROCC || bb[3] < z - ROCC || (b.base || 0) > 1) continue;   // far, or a canopy on posts
      edgesHit(b.ring, x, z);
      if (b.holes) for (const h of b.holes) edgesHit(h, x, z);
    }
  }
  for (let k = 0; k < ND; k++) {
    let t = 255, d = 0; const h = HT[k];
    if (h.length) {
      h.sort((a, b) => a - b);
      for (const th of h) {   // the first wall with a house behind it (not the mouth of a passage, not a canopy)
        const px = x + COS[k] * (th + 0.4), pz = z + SIN[k] * (th + 0.4), b = buildingAt(px, pz);
        if (!b) continue;
        t = Math.min(254, Math.round(th / ROCC * 255)); d = Math.max(0, Math.min(255, Math.round((yH - terrainH(px, pz) - b.top) / 0.05)));
        break;
      }
    }
    out[o + 2 * k] = t; out[o + 2 * k + 1] = d;
  }
}

/* The walls between lamp j and a cell of the grid (its corner x, z from the lamp): 2, no light comes over them to any point of
   the cell; 1, there are none before its far end; 0, the point itself has to ask. A street lamp only: it throws nothing up,
   so what stands behind a wall as high as the lamp sees none of it (LOW: the cosine from its nadir that is as good as none). */
const LOW = 0.12;
function walls(occ, j, x, z, kind) {
  if (x < 0 && x + CS > 0 && z < 0 && z + CS > 0) return 0;   // it stands over the cell
  let a0 = Infinity, a1 = -Infinity, far = 0; const mid = Math.atan2(z + CS / 2, x + CS / 2);
  for (let c = 0; c < 4; c++) { const px = x + (c & 1) * CS, pz = z + (c >> 1) * CS; let a = Math.atan2(pz, px) - mid; if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; a0 = Math.min(a0, a); a1 = Math.max(a1, a); far = Math.max(far, Math.hypot(px, pz)); }
  const near = Math.hypot(Math.max(x, 0, -x - CS), Math.max(z, 0, -z - CS)), k0 = Math.floor((mid + a0) * ND / (2 * Math.PI) - 1e-3), k1 = Math.ceil((mid + a1) * ND / (2 * Math.PI) + 1e-3);
  let open = true, shut = kind === 0;
  for (let k = k0; k <= k1 && (open || shut); k++) {
    const o = 64 * j + 2 * (((k % ND) + ND) % ND), t = occ[o], r = t * ROCC / 255;
    if (t !== 255 && r + 0.3 < far) open = false;
    if (t === 255 || r + 0.9 > near || occ[o + 1] * 0.05 + 0.4 > LOW * r) shut = false;
  }
  return shut ? 2 : open ? 1 : 0;
}
const at16 = (v, v0, s) => Math.max(0, Math.min(65535, Math.round((v + v0) / s)));
// lamp j as the list of the cell whose corner is at (x, z) holds it, into T at o
function packed(T, F, o, x, y, z, meta, j, open) {
  const kind = meta & 3; T[o] = (at16(x, XZ0, XZ) | (at16(z, XZ0, XZ) << 16)) >>> 0; T[o + 1] = (at16(y, Y0, YS) | (((meta >>> 2) & 0xffff) << 16)) >>> 0;
  T[o + 2] = (((meta >>> 18) & 511) | (open || meta & (1 << 27) ? 512 : 0) | (kind << 10) | (j << 12)) >>> 0; F[o + 3] = 1 / (REACH[kind] * REACH[kind]);
}

/* Puts the registered lights together into the texture the shaders read; called once all the lamps of the city are
   registered (buildLamps). The walls round 10 000 lamps take a few hundred milliseconds: the work pauses now and then
   so the loading screen keeps moving (src/core/pause.js). */
async function buildLampLight() {
  const t0 = performance.now(), n = L.length / LS; if (!n) return STAT;
  stamp = new Int32Array(BLD.length); stampN = 0;
  const pos = new Float32Array(n * 3), meta = new Uint32Array(n), occ = new Uint8Array(n * 64);
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let j = 0; j < n; j++) {
    const x = L[LS * j], z = L[LS * j + 2], kind = L[LS * j + 3], y = L[LS * j + 1] + terrainH(x, z), foot = Math.max(0, Math.min(511, Math.round(L[LS * j + 5] * 10)));
    const a = L[LS * j + 4], way = v => Math.round(v * 127) & 255;
    pos[3 * j] = x; pos[3 * j + 1] = y; pos[3 * j + 2] = z; meta[j] = kind | (way(Math.cos(a)) << 2) | (way(Math.sin(a)) << 10) | (foot << 18);
    if ((j & 255) === 0 && due()) await pause();
    occlusion(occ, j * 64, x, z, y);
    let open = true; for (let k = 0; k < ND && open; k++) open = occ[j * 64 + 2 * k] === 255;
    if (open) meta[j] |= 1 << 27;
    const r = REACH[kind]; x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r);
  }
  // the cells each lamp reaches, nearest first
  const nx = Math.ceil((x1 - x0) / CS), nz = Math.ceil((z1 - z0) / CS), cells = new Array(nx * nz);
  for (let j = 0; j < n; j++) {
    const x = L[LS * j], z = L[LS * j + 2], r = REACH[L[LS * j + 3]];
    const ia = Math.max(0, Math.floor((x - r - x0) / CS)), ib = Math.min(nx - 1, Math.floor((x + r - x0) / CS));
    const ja = Math.max(0, Math.floor((z - r - z0) / CS)), jb = Math.min(nz - 1, Math.floor((z + r - z0) / CS));
    for (let i = ia; i <= ib; i++) for (let k = ja; k <= jb; k++) {
      const cx = Math.max(x0 + i * CS, Math.min(x, x0 + (i + 1) * CS)), cz = Math.max(z0 + k * CS, Math.min(z, z0 + (k + 1) * CS));
      if ((cx - x) * (cx - x) + (cz - z) * (cz - z) > r * r) continue;
      const w = LITE ? walls(occ, j, x0 + i * CS - x, z0 + k * CS - z, L[LS * j + 3]) : 0; if (w === 2) { STAT.behind++; continue; }
      const c = k * nx + i; (cells[c] || (cells[c] = [])).push(w ? j + n : j);   // j + n: no wall before the cell
    }
    if (LITE && (j & 255) === 0 && due()) await pause();
  }
  let total = 0, most = 0, used = 0;
  for (let c = 0; c < cells.length; c++) { const l = cells[c]; if (!l) continue; used++;
    const mx = x0 + (c % nx + 0.5) * CS, mz = z0 + (Math.floor(c / nx) + 0.5) * CS, dd = q => (L[LS * (q % n)] - mx) ** 2 + (L[LS * (q % n) + 2] - mz) ** 2;
    l.sort((a, b) => dd(a) - dd(b)); if (l.length > MAXC) l.length = MAXC; total += l.length; most = Math.max(most, l.length); }
  // the sections of the texture, in texels
  const O0 = n, L0 = O0 + 8 * n, C0 = L0 + (LITE ? total : Math.ceil(total / 4)), size = C0 + Math.ceil(nx * nz / 4), own = Math.ceil(size / TW), rows = own + BROKEN_ROWS;
  const T = new Uint32Array(TW * rows * 4), F = new Float32Array(T.buffer);
  for (let j = 0; j < n; j++) { F[4 * j] = pos[3 * j]; F[4 * j + 1] = pos[3 * j + 1]; F[4 * j + 2] = pos[3 * j + 2]; T[4 * j + 3] = meta[j]; }
  for (let j = 0; j < n; j++) for (let k = 0; k < ND; k++) {   // a direction and the next one
    const o = 64 * j, a = o + 2 * k, b = o + 2 * ((k + 1) % ND);
    T[4 * O0 + ND * j + k] = occ[a] | (occ[a + 1] << 8) | (occ[b] << 16) | (occ[b + 1] << 24);
  }
  let at = 0;
  for (let c = 0; c < cells.length; c++) { const l = cells[c]; if (!l) continue; T[4 * C0 + c] = (at << 5) | l.length;
    if (!LITE) for (const j of l) T[4 * L0 + at++] = j;
    else for (const q of l) { const j = q % n; packed(T, F, 4 * (L0 + at++), pos[3 * j] - x0 - (c % nx) * CS, pos[3 * j + 1], pos[3 * j + 2] - z0 - Math.floor(c / nx) * CS, meta[j], j, q >= n); }
  }
  const tex = new THREE.DataTexture(T, TW, rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
  tex.internalFormat = 'RGBA32UI'; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  tex.onUpdate = () => { tex.userData.sent = true; };   // a change before the first draw goes with the whole table (put): three would send the changed numbers only, and the lamps of a page opened at night lit nothing
  U.tLamp.value = tex; TAB = { n, T, F, tex, L0, C0, x0, z0, nx, nz }; bindBroken(tex, own * TW);
  U.uLampGrid.value.set(x0, z0, 1 / CS, nx); U.uLampOn.value.z = nz; U.uLampSec.value.set(O0, L0, C0, 0);
  Object.assign(STAT, { lights: n, cells: used, entries: total, maxPerCell: most, texels: size, ms: Math.round(performance.now() - t0) });
  return STAT;
}
// strength: 0 off (by day), 1 at night; most: the most lamps a point takes (the cheaper quality levels take fewer)
function lampLight(strength) { U.uLampOn.value.x = strength; }
function lampMost(most) { U.uLampOn.value.y = most; }
/* The lamps as the shaders have them, for the shadow maps of the nearest ones (src/render/lamp-shadows.js): per lamp j
   its head in the world at F[4j…4j+2] and its kind, arm and foot in T[4j+3]; null until the city is built. */
let TAB = null;
const lampTable = () => TAB;
/* The street lamps and the globes (kinds 0, 1) near a point: f(j, dx, dz) for each within r metres of it, by cells of 40 m */
const NEAR_CELL = 40, cellKey = (i, j) => (i + 2048) * 4096 + j + 2048;
let byCell = null;
function lampsRound(x, z, r, f) {
  const { T, F, n } = TAB;
  if (!byCell) { byCell = new Map(); for (let j = 0; j < n; j++) { if ((T[4 * j + 3] & 3) > 1) continue; const k = cellKey(Math.floor(F[4 * j] / NEAR_CELL), Math.floor(F[4 * j + 2] / NEAR_CELL)), l = byCell.get(k); if (l) l.push(j); else byCell.set(k, [j]); } }
  const ci = Math.floor(x / NEAR_CELL), cj = Math.floor(z / NEAR_CELL), m = Math.ceil(r / NEAR_CELL);
  for (let i = ci - m; i <= ci + m; i++) for (let j = cj - m; j <= cj + m; j++) { const l = byCell.get(cellKey(i, j)); if (l) for (const k of l) { const dx = F[4 * k] - x, dz = F[4 * k + 2] - z; if (dx * dx + dz * dz <= r * r) f(k, dx, dz); } }
}
// number k of the table is v from now on
function put(k, v) { TAB.T[k] = v; if (TAB.tex.userData.sent) TAB.tex.addUpdateRange(k, 1); TAB.tex.needsUpdate = true; }
// the light page: f(where lamp j lies) for every list that holds it
function everyList(j, f) {
  const { T, F, L0, C0, x0, z0, nx, nz } = TAB, x = F[4 * j] - x0, z = F[4 * j + 2] - z0, r = REACH[T[4 * j + 3] & 3], to = (v, m) => Math.max(0, Math.min(m - 1, Math.floor(v / CS)));
  for (let k = to(z - r, nz); k <= to(z + r, nz); k++) for (let i = to(x - r, nx); i <= to(x + r, nx); i++) { const c = T[4 * C0 + k * nx + i]; for (let e = c >>> 5, end = e + (c & 31); e < end; e++) if (((T[4 * (L0 + e) + 2] >>> 12) & 0xffff) === j) f(4 * (L0 + e)); }
}
// lamp j draws its shadow from map slot s of the atlas (-1: from the walls alone): the top four bits of its meta
function lampSlot(j, s) {
  const { T } = TAB, slot = k => put(k, ((T[k] & 0x0fffffff) | ((s + 1) << 28)) >>> 0);
  slot(4 * j + 3); if (LITE) everyList(j, o => slot(o + 2));
}

// light j out (a street lamp knocked down: src/world/poles.js) or on again: its head sunk far under the ground, out of
// every reach (and out of the choice of the depth maps, which weighs the height too)
const DARK = new Set();
function lampDark(j, dark) {
  if (!TAB || j == null || j < 0 || j >= TAB.n || DARK.has(j) === dark) return;
  if (dark) DARK.add(j); else DARK.delete(j);
  TAB.F[4 * j + 1] += dark ? -1e4 : 1e4; put(4 * j + 1, TAB.T[4 * j + 1]);
  if (LITE) { const y = dark ? 0 : at16(TAB.F[4 * j + 1], Y0, YS); everyList(j, o => put(o + 1, ((TAB.T[o + 1] & 0xffff0000) | y) >>> 0)); }   // 0: Y0 under the ground
}

U.tLamp = { value: null };
U.uLampGrid = { value: new THREE.Vector4(0, 0, 1 / CS, 0) };   // x0, z0 of the grid, 1 / the cell, cells across
U.uLampOn = { value: new THREE.Vector4(0, 16, 0, 0) };   // strength, the most lamps a point takes, cells down
U.uLampSec = { value: new THREE.Vector4(0, 0, 0, 0) };   // where the walls, the lists and the cells start

// how a shader reads the table; the lit air has it too (src/render/air.js)
const LAMP_GLSL = `
uniform highp usampler2D tLamp; uniform vec4 uLampGrid; uniform vec4 uLampOn; uniform vec4 uLampSec;
uvec4 lampT( int t ) { return texelFetch( tLamp, ivec2( t & 4095, t >> 12 ), 0 ); }
uint lampU( int e ) { uvec4 v = lampT( e >> 2 ); int c = e & 3; return c == 0 ? v.x : c == 1 ? v.y : c == 2 ? v.z : v.w; }
float lampSide( vec2 o, float hD, float dy ) {   // o: the wall that way (distance, depth of its top under the lamp)
  float r = o.x * ${(ROCC / 255).toFixed(7)}, top = - o.y * 0.05;
  float front = 1.0 - smoothstep( r + 0.3, r + 0.9, hD );   // before the wall and on it
  float over = smoothstep( top - 0.4, top + 0.4, dy * r / max( hD, 0.01 ) );   // the ray passes over its roof
  return max( front, over );
}
float lampTurn( vec2 d ) {   // atan( d.y, d.x ) in steps between the directions, 0.001 of a step at most from the true one, for less than half the work
  vec2 a = abs( d ); float hi = max( a.x, a.y ), m = min( a.x, a.y ) / max( hi, 1e-6 ), s = m * m;
  float r = ( ( ( -0.0464964749 * s + 0.15931422 ) * s - 0.327622764 ) * s + 1.0 ) * m * ${(ND / (2 * Math.PI)).toFixed(7)};
  r = a.y > a.x ? ${(ND / 4).toFixed(1)} - r : r; r = d.x < 0.0 ? ${(ND / 2).toFixed(1)} - r : r;
  return d.y < 0.0 ? - r : r;
}
float lampVis( int li, vec2 dxz, float dy ) {   // dxz, dy: from the lamp to the point
  float u = lampTurn( dxz ), k0 = floor( u ), f = u - k0; int k = int( k0 ) & ${ND - 1};
  uint w = lampT( int( uLampSec.x ) + li * ${ND / 4} + ( k >> 2 ) )[ k & 3 ];
  vec2 a = vec2( w & 255u, ( w >> 8u ) & 255u ), b = vec2( ( w >> 16u ) & 255u, w >> 24u );
  bool na = a.x == 255.0, nb = b.x == 255.0;   // no wall that way
  if ( na && nb ) return 1.0;
  // one wall: its distance and top between the two rays; the corner of a house: the shadow edge between them
  vec2 o = na ? b : nb ? a : floor( mix( a, b, f ) + 0.5 );
  return mix( 1.0, lampSide( o, length( dxz ), dy ), na ? f : nb ? 1.0 - f : 1.0 );
}
`;
THREE.ShaderChunk.lights_pars_begin += LAMP_GLSL;
/* The next lamp of the list: ld the way to it from the point, lq how far that is of its reach (squared, 1: out of it), lk its
   kind, larm its arm, lfoot its foot, lopen no wall round it, lslot its depth map */
const NEXT = LITE ? {
  list: `int lst = int( uLampSec.y ) + int( lcell >> 5u )`,
  cell: `
    vec3 lcp = vec3( lwP.x - uLampGrid.x - float( lci.x ) * ${CS.toFixed(1)}, lwP.y, lwP.z - uLampGrid.y - float( lci.y ) * ${CS.toFixed(1)} ) + vec3( ${XZ0.toFixed(1)}, ${Y0.toFixed(1)}, ${XZ0.toFixed(1)} );`,
  lamp: `
      uvec4 lt = lampT( lst + i );
      vec3 ld = vec3( lt.x & 65535u, lt.y & 65535u, lt.x >> 16u ) * vec3( ${XZ.toFixed(10)}, ${YS}, ${XZ.toFixed(10)} ) - lcp; float ld2 = dot( ld, ld ), lq = ld2 * uintBitsToFloat( lt.w );`,
  kind: 'uint lk = ( lt.z >> 10u ) & 3u;', road: 'lk == 0u', globe: 'lk == 1u',
  arm: 'vec2( int( lt.y << 8u ) >> 24, int( lt.y ) >> 24 )', foot: 'float( lt.z & 511u )', slot: 'int( lt.z >> 28u ) - 1', walled: '( lt.z & 512u ) == 0u', li: 'int( ( lt.z >> 12u ) & 65535u )', head: '( lwP + ld )'
} : {
  list: 'int lst = int( lcell >> 5u )', cell: '',
  lamp: `
      int li = int( lampU( int( uLampSec.y ) * 4 + lst + i ) );
      uvec4 lt = lampT( li );
      vec3 ld = uintBitsToFloat( lt.xyz ) - lwP; float ld2 = dot( ld, ld );
      float lk = float( lt.w & 3u ), lr = lk < 0.5 ? ${REACH[0].toFixed(1)} : lk < 1.5 ? ${REACH[1].toFixed(1)} : ${REACH[2].toFixed(1)};
      float lq = ld2 / ( lr * lr );`,
  kind: '', road: 'lk < 0.5', globe: 'lk < 1.5',
  arm: 'vec2( int( lt.w << 22u ) >> 24, int( lt.w << 14u ) >> 24 )', foot: 'float( ( lt.w >> 18u ) & 511u )', slot: 'int( lt.w >> 28u ) - 1', walled: `( lt.w & ${1 << 27}u ) == 0u`, li: 'li', head: 'uintBitsToFloat( lt.xyz )'
};
// The list of lamps of the cell containing lwP, shared by surfaces and the rain.
const CELL = `
    ivec2 lci = ivec2( lcg ); uint lcell = lampU( int( uLampSec.z ) * 4 + lci.y * int( uLampGrid.w ) + lci.x );
    ${NEXT.list}, lcnt = min( int( lcell & 31u ), int( uLampOn.y ) );${NEXT.cell}`;

// Warm glints in the short reach round a lamp, per drop (render/rain.js). Only a few entries of the
// nearest-first list, the walls rather than the shadow atlas. A broken lamp is below the city in both tables.
export const RAIN_LIGHT = `${LAMP_GLSL}
float rainLight(vec3 lwP) {
  vec2 lcg = (lwP.xz - uLampGrid.xy) * uLampGrid.z;
  if (uLampOn.x <= 0.0 || lcg.x < 0.0 || lcg.y < 0.0 || lcg.x >= uLampGrid.w || lcg.y >= uLampOn.z) return 0.0;
  ${CELL}
  float sum = 0.0;
  for (int i = 0; i < ${LITE ? 3 : 6}; i++) {
    if (i >= lcnt) break;${NEXT.lamp}
    if (lq >= 0.45) continue;
    ${NEXT.kind}
    float down = ld.y * inversesqrt(max(ld2, 0.01));
    float beam = ${NEXT.globe} ? 0.55 + 0.45 * down : smoothstep(0.06, 0.55, down);
    if (${NEXT.walled}) beam *= lampVis(${NEXT.li}, -ld.xz, -ld.y);
    sum += beam * (1.0 - smoothstep(0.0, 0.45, lq)) / (1.0 + 0.05 * ld2);
  }
  return min(1.0, sum) * uLampOn.x;
}`;

/* The answer of the material to a lamp, as it was: three's RE_Direct for each, its light over all of the lit surface after the
   lights of three */
const ANSWER = {
  before: `
    vec3 lampFill = vec3( 0.0 ); IncidentLight lampL; lampL.visible = true;`,
  each: `
      lampL.color = vec3( 1.0, lgr, 2.0 * lgr - 1.02 ) * ( lI * uLampOn.x );
      lampL.direction = mat3( viewMatrix ) * lw;
      RE_Direct( lampL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      lampFill += lampL.color;`,
  after: `
    reflectedLight.indirectDiffuse += lampFill * 0.05 * BRDF_Lambert( material.diffuseColor );   // bounced`
};
/* The same sum for a plain material on the light page (RE_Direct_Physical of three 0.187: GGX, Schlick, Lambert). The half
   vector is not needed, only its cosines: |l + v|² = 2 + 2 v·l. What matters most is how much a point holds on to while it
   goes through the lamps: with its registers full a phone's card puts values away into memory and takes them back, at
   every point. So the lamps come before the material is put together, with the normal and the roughness alone, and leave five
   numbers behind (the colours of the three kinds lie on one line: blue is 2 × green − 1.02 of the red). */
const PLAIN = {
  before: '',
  each: `
      lw = mat3( viewMatrix ) * lw; lI *= uLampOn.x; float lE = dot( normal, lw ); lampSum.xy += 0.05 * lI * vec2( 1.0, lgr );
      if ( lE <= 0.0 ) continue;   // a surface turned away has only the bounced light
      vec3 lv = normalize( vViewPosition ); float lnv = max( dot( normal, lv ), 0.0 ), lhh = 2.0 + 2.0 * dot( lv, lw ), lhi = inversesqrt( max( lhh, 1e-6 ) );
      float lnh = min( ( lE + lnv ) * lhi, 1.0 ), lfr = max( 1.0 - 0.5 * lhh * lhi, 0.0 ), lfq = lfr * lfr; lfr *= lfq * lfq;
      float ldn = lnh * lnh * ( lal * lal - 1.0 ) + 1.0, lS = lal / ldn; lS *= lS / max( mix( 2.0 * lE * lnv, lE + lnv, lal ), EPSILON );
      lE *= lI; lS *= lE; lampSum += vec4( lE, lE * lgr, lE * lfr, lS * lfr ); lampSpec += lS;`,
  after: ''
};
const PLAIN_TEST = '#if defined( STANDARD ) && ! ( defined( USE_CLEARCOAT ) || defined( USE_SHEEN ) || defined( USE_IRIDESCENCE ) || defined( USE_ANISOTROPY ) || defined( USE_RETROREFLECTION ) || defined( USE_DIFFUSE_ROUGHNESS ) )';
// the way of a point through the lamps of its cell; to: what is done with the light of each
const lampLoop = to => `
#ifndef RECEIVE_STREET_LAMPS
  #define RECEIVE_STREET_LAMPS true
#endif
if ( uLampOn.x > 0.0 && RECEIVE_STREET_LAMPS ) {
  vec3 lwP = cameraPosition - vViewPosition * mat3( viewMatrix );   // the point in the world
  #ifdef USE_SHADOWMAP
  vec3 lwN = inverseTransformDirection( normal, viewMatrix );   // and its normal
  #endif
  vec2 lcg = ( lwP.xz - uLampGrid.xy ) * uLampGrid.z;
  if ( lcg.x >= 0.0 && lcg.y >= 0.0 && lcg.x < uLampGrid.w && lcg.y < uLampOn.z ) {
${CELL}${to.before}
    for ( int i = 0; i < ${MAXC}; i ++ ) {
      if ( i >= lcnt ) break;${NEXT.lamp}
      if ( lq >= 1.0 ) continue;
      float ldist = sqrt( ld2 ); vec3 lw = ld / ldist;   // towards the lamp; lw.y is the cosine from its nadir
      float lI, lsoft, lgr; ${NEXT.kind}   // lgr: the green of its colour
      if ( ${NEXT.road} ) {   // a street lamp: wide along the road (batwing), cut off towards the horizon, more to the road
        vec2 larm = vec2( ${NEXT.arm} ) * ${(1 / 127).toFixed(8)};
        lI = 240.0 * ( 1.0 + 1.5 * smoothstep( 1.0, 0.45, lw.y ) ) * smoothstep( 0.06, 0.3, lw.y ) * ( 1.0 - 0.35 * dot( lw.xz, larm ) );
        lgr = 0.78; lsoft = 16.0;
      } else if ( ${NEXT.globe} ) {   // a globe: all round, less up (its crown)
        lI = 60.0 * ( 0.3 + 0.7 * smoothstep( -0.5, 0.4, lw.y ) ); lgr = 0.8; lsoft = 6.0;
      } else {
        lI = 12.0 * smoothstep( -0.2, 0.5, lw.y ); lgr = 0.84; lsoft = 2.0;
      }
      // the window to its reach; lsoft: the glass is not a point — what stands right by the lamp (the crown of a tree,
      // a wall) is not burnt out by 1/d²; the lamp's own pole and head stay out
      float lwin = 1.0 - lq * lq;
      lI *= lwin * lwin * smoothstep( 0.4, 1.6, ldist ) / ( ld2 + lsoft );
      if ( lI < 1e-3 ) continue;
      float lfoot = ${NEXT.foot} * 0.1;
      lI *= smoothstep( - lfoot - 4.0, - lfoot - 2.5, - ld.y );   // nothing far under its own deck or ground (slopes keep a margin)
      // the shadow: one of the nearest lamps has a depth map (src/render/lamp-shadows.js) — trees, poles, fences,
      // players and vehicles; elsewhere, and where the map fades out, the walls round the lamp
      float lvis = 1.0, lmap = 0.0;
      #ifdef USE_SHADOWMAP
      int lslot = ${NEXT.slot};
      if ( lslot >= 0 && receiveShadow ) lvis = lampMap( lslot, ${NEXT.head}, lwP, lwN, lfoot, lmap );
      #endif
      if ( lmap < 1.0 ) {
        float lwall = 1.0; if ( ${NEXT.walled} ) lwall = lampVis( ${NEXT.li}, - ld.xz, - ld.y );
        lvis = mix( lwall, lvis, lmap );
      }
      lI *= lvis;${to.each}
    }${to.after}
  }
}`;
if (LITE) {
  THREE.ShaderChunk.lights_physical_fragment = `
${PLAIN_TEST} && ! defined( NO_LAMPS )
#define PLAIN_LAMPS
vec4 lampSum = vec4( 0.0 ); float lampSpec = 0.0;   // the light on the surface, its green, what of it comes at a slant; what shines of that, and of all
{
  vec3 lrn = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );   // the roughness as the material will have it
  float lal = pow2( min( max( roughnessFactor, 0.045 ) + max( max( lrn.x, lrn.y ), lrn.z ), 1.0 ) );
${lampLoop(PLAIN)}
}
#endif
` + THREE.ShaderChunk.lights_physical_fragment;
  THREE.ShaderChunk.lights_fragment_begin += `
#ifdef PLAIN_LAMPS
{
  vec3 lcol = vec3( lampSum.xy, 2.0 * lampSum.y - 1.02 * lampSum.x );
  reflectedLight.directDiffuse += lcol * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - mix( material.specularColor, vec3( material.specularF90 ), lampSum.z / max( lampSum.x, 1e-6 ) ) );
  reflectedLight.directSpecular += lcol * ( 0.5 * RECIPROCAL_PI / max( lampSum.x, 1e-6 ) ) * ( ( lampSpec - lampSum.w ) * material.specularColorBlended + lampSum.w * material.specularF90 ) * material.multiScatteringCompensation;
}
#endif
`;
}
THREE.ShaderChunk.lights_fragment_begin += `
#if defined( RE_Direct ) && ! defined( NO_LAMPS ) && ! defined( PLAIN_LAMPS )${lampLoop(ANSWER)}
#endif
`;

/* The light of the lamps at a point in the air, all the sides of it together, as the shader reckons it for a surface but
   without the walls: for what is lit as a whole, a smoke screen (src/game/nades.js). */
function lampsAt(x, y, z) {
  if (!TAB || !(U.uLampOn.value.x > 0)) return 0;
  const S = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }; let sum = 0;
  for (let j = 0, o = 0; j < TAB.n; j++, o += 4) {
    const dx = TAB.F[o] - x, dz = TAB.F[o + 2] - z, k = TAB.T[o + 3] & 3, r = REACH[k], h2 = dx * dx + dz * dz; if (h2 >= r * r) continue;
    const dy = TAB.F[o + 1] - y, d2 = h2 + dy * dy, q = d2 / (r * r); if (q >= 1) continue;
    const c = dy / Math.sqrt(d2), I = k === 0 ? 240 * (1 + 1.5 * S(1, 0.45, c)) * S(0.06, 0.3, c) : k === 1 ? 60 * (0.3 + 0.7 * S(-0.5, 0.4, c)) : 12 * S(-0.2, 0.5, c);
    sum += I * (1 - q * q) ** 2 / (d2 + (k === 0 ? 16 : k === 1 ? 6 : 2));
  }
  return sum * U.uLampOn.value.x;
}

export { LAMP_GLSL, STAT as LAMP_LIGHT, REACH as LAMP_REACH, addLight, buildLampLight, lampDark, lightCount, lampLight, lampMost, lampSlot, lampTable, lampsAt, lampsRound };
