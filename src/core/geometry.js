import * as THREE from 'three';
import { letGo } from './let-go.mjs';
import { layOut } from './paving.js';
import { SegGrid } from './seg-grid.mjs';
import { STATE } from './state.js';
import { stuffOf } from './stuff.mjs';
import { sh } from './util.js';

/* ---------- geometry builder on growable typed arrays ---------- */
// tex builders (facade/roof) carry aUv + aInfo and a tint in aTint; plain builders carry vertex colours.
// All colours are sRGB bytes; shaders convert them to linear. The lowest bits of a vertex colour say what the thing is made of (stuff, src/core/stuff.mjs).
// ext: the builder of the insides of the homes (src/buildings/house-draw.js) carries besides the light and the surface of
// each vertex: aLamp (the lamp of its room: x, the floor of its storey, z) and aRm, aRm2 (bytes: the surface, its seed,
// the room's occupancy and lamp tone; the wall of its windows, the lamp's height, flags). Every vertex takes the values of
// L and A as they are when it is made: the drawing sets them before each room, each surface.
const EDGE_MAX = 200;   // the byte of a vertex on the outer side of a soft edge (GB.soft)
class GB {
  constructor(tex, ext = false) {
    this.tex = tex; this.ext = ext; this.stuff = this.base = 0; this.v = 0; this.cap = 0; this.ni = 0; this.idx = new Uint32Array(6144);
    if (ext) { this.L = new Float32Array(3); this.A = new Uint8Array(8); }
    this.ensure(2048);
  }
  ensure(n) {
    if (this.v + n <= this.cap) return;
    const cap = Math.max(this.v + n, this.cap * 2), v = this.v;
    const g = (old, Ctor, k) => { const a = new Ctor(cap * k); if (old) { a.set(old.subarray(0, v * k)); letGo(old); } return a; };
    this.pos = g(this.pos, Float32Array, 3); this.nrm = g(this.nrm, Int8Array, 3); this.col = g(this.col, Uint8Array, 3);
    if (this.tex) { this.uv = g(this.uv, Float32Array, 2); this.inf = g(this.inf, Uint8Array, 3); }
    if (this.ext) { this.lp = g(this.lp, Float32Array, 3); this.rm = g(this.rm, Uint8Array, 8); }
    this.cap = cap;
  }
  vert(x, y, z, nx, ny, nz, c, u, v, i0, i1, i2) {
    // mesh() nulls the buffers once a builder has been turned into a mesh (finishBuildings does this to the tile
    // builders before the landmarks run). A late draw into such a builder must not crash the whole city: start a
    // fresh buffer instead. Correct code never hits this; it is a guard against stale cached modules and regressions.
    if (this.pos === null) { this.v = 0; this.ni = 0; this.cap = 0; this.idx = new Uint32Array(6144); this.lp = this.rm = null; this.ensure(2048); }
    if (STATE.GBC) y += STATE.GBC(x, y, z);
    if (this.v >= this.cap) this.ensure(1);
    const k = this.v, k3 = k * 3;
    this.pos[k3] = x; this.pos[k3 + 1] = y; this.pos[k3 + 2] = z;
    this.nrm[k3] = Math.round(nx * 127); this.nrm[k3 + 1] = Math.round(ny * 127); this.nrm[k3 + 2] = Math.round(nz * 127);
    if (this.tex) {
      this.col[k3] = c[0]; this.col[k3 + 1] = c[1]; this.col[k3 + 2] = c[2];
      this.uv[2 * k] = u; this.uv[2 * k + 1] = v; this.inf[k3] = i0; this.inf[k3 + 1] = i1; this.inf[k3 + 2] = i2;
    } else { const m = this.stuff || this.base; this.col[k3] = c[0] & 254 | m & 1; this.col[k3 + 1] = c[1] & 254 | m >> 1 & 1; this.col[k3 + 2] = c[2] & 254 | m >> 2; }
    if (this.ext) {   // one by one: a set() of three or eight elements costs more than all the rest here
      const L = this.L, A = this.A, lp = this.lp, rm = this.rm, k8 = k * 8;
      lp[k3] = L[0]; lp[k3 + 1] = L[1]; lp[k3 + 2] = L[2];
      rm[k8] = A[0]; rm[k8 + 1] = A[1]; rm[k8 + 2] = A[2]; rm[k8 + 3] = A[3]; rm[k8 + 4] = A[4]; rm[k8 + 5] = A[5]; rm[k8 + 6] = A[6]; rm[k8 + 7] = A[7];
    }
    return this.v++;
  }
  // paving: where the vertex k lies in the pattern of its pavers — metres along the course, across it, the pattern (src/core/paving.js)
  laid(k, u, v, kind) {
    if (!this.lay || this.lay.length < this.cap * 3) { const a = new Float32Array(this.cap * 3).fill(NaN); if (this.lay) a.set(this.lay); this.lay = a; }
    this.lay[3 * k] = u; this.lay[3 * k + 1] = v; this.lay[3 * k + 2] = kind;
  }
  // a ground with a soft edge: how far across it the vertex k lies, 0 (whole) … 1 (gone) (attribute aEdge; EDGE_GLSL, src/render/materials.js)
  soft(k, t) {
    if (!this.edge || this.edge.length < this.cap) { const a = new Uint8Array(this.cap); if (this.edge) a.set(this.edge); this.edge = a; }
    this.edge[k] = Math.round(t * EDGE_MAX);
  }
  tri(a, b, c) { if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); letGo(this.idx); this.idx = n; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  triUp(a, b, c) { const p = this.pos; const ax = p[3 * a], az = p[3 * a + 2]; const s = (p[3 * b + 2] - az) * (p[3 * c] - ax) - (p[3 * b] - ax) * (p[3 * c + 2] - az); if (s >= 0) this.tri(a, b, c); else this.tri(a, c, b); }
  triDown(a, b, c) { const p = this.pos; const ax = p[3 * a], az = p[3 * a + 2]; const s = (p[3 * b + 2] - az) * (p[3 * c] - ax) - (p[3 * b] - ax) * (p[3 * c + 2] - az); if (s >= 0) this.tri(a, c, b); else this.tri(a, b, c); }
  // a coloured quad with the LMB.q signature (A, B, C, D, normal, uv, colour, lit). On a plain builder the uv and
  // lit are unused — it is just polyA — so landmark code can draw simple quads into a GB without switching buffers.
  q(A, B, Cc, D, n, uv, c) { polyA(this, [A, B, Cc, D], c, n[0], n[1], n[2]); }
  mesh(mat) {
    const m = this.take(mat); if (m) letGo(this.pos, this.nrm, this.col, this.uv, this.inf, this.idx, this.lp, this.rm);
    if (m) this.pos = this.nrm = this.col = this.uv = this.inf = this.idx = this.lp = this.rm = this.lay = this.edge = null;
    return m;
  }
  // the mesh of what is drawn so far (null: nothing); the builder goes on empty, in the same buffers: what is built near
  // the eye comes in pieces (src/landmarks/lazy-tiles.js)
  take(mat) {
    if (!this.v || !this.ni) { this.v = 0; return null; }
    const v = this.v, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, v * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, v * 3), 3, true));
    if (this.tex) {
      g.setAttribute('aTint', new THREE.BufferAttribute(this.col.slice(0, v * 3), 3, true));
      g.setAttribute('aUv', new THREE.BufferAttribute(this.uv.slice(0, v * 2), 2));
      g.setAttribute('aInfo', new THREE.BufferAttribute(this.inf.slice(0, v * 3), 3));
    } else g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, v * 3), 3, true));
    if (this.ext) {
      g.setAttribute('aLamp', new THREE.BufferAttribute(this.lp.slice(0, v * 3), 3));
      const ib = new THREE.InterleavedBuffer(this.rm.slice(0, v * 8), 8);
      g.setAttribute('aRm', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aRm2', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    }
    if (mat && mat.userData.lay) { g.setAttribute('aLay', new THREE.BufferAttribute(layOut(this.pos, v, this.idx, this.ni, this.lay, this.layKind), 3)); this.lay = null; }
    if (mat && mat.userData.soft) { const a = new Uint8Array(v); if (this.edge) a.set(this.edge.subarray(0, v)); g.setAttribute('aEdge', new THREE.BufferAttribute(a, 1, true)); this.edge = null; }
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1));
    this.v = this.ni = 0;
    return new THREE.Mesh(g, mat);
  }
}
// a builder that keeps nothing (the details of a house its drawing leaves out: SINKS of src/buildings/buildings.js)
class Sink extends GB {
  constructor(tex) { super(tex); this.sink = true; }
  ensure() {}
  vert() { return this.v++; }
  tri() {}
  triUp() {}
  triDown() {}
}
// polygon (3 or 4 points) with automatic normal, turned to face direction d
function polyA(b, P, col, dx, dy, dz) {
  if (b.sink) return;
  const [A, B] = P, D = P[P.length - 1];
  let nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]);
  let ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]);
  let nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const flip = nx * dx + ny * dy + nz * dz < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const C = P[2], n = P.length, k0 = b.vert(A[0], A[1], A[2], nx, ny, nz, col), k1 = b.vert(B[0], B[1], B[2], nx, ny, nz, col), k2 = b.vert(C[0], C[1], C[2], nx, ny, nz, col), k3 = n > 3 ? b.vert(P[3][0], P[3][1], P[3][2], nx, ny, nz, col) : 0;
  for (let i = 4; i < n; i++) b.vert(P[i][0], P[i][1], P[i][2], nx, ny, nz, col);
  if (flip) { b.tri(k0, k2, k1); if (n === 4) b.tri(k0, k3, k2); }
  else { b.tri(k0, k1, k2); if (n === 4) b.tri(k0, k2, k3); }
}
// axis-aligned-in-plan box given centre, along-axis (ux,uz), half sizes
function box(b, cx, cz, ux, uz, ha, hb2, y0, y1, col, top = true) {
  if (b.sink) return;
  const was = b.stuff; b.stuff = was || stuffOf(col, 2 * ha, 2 * hb2, y1 - y0);
  const vx = -uz, vz = ux, P = (su, sv, y) => [cx + ux * su * ha + vx * sv * hb2, y, cz + uz * su * ha + vz * sv * hb2];
  polyA(b, [P(-1, -1, y0), P(1, -1, y0), P(1, -1, y1), P(-1, -1, y1)], col, -vx, 0, -vz);
  polyA(b, [P(-1, 1, y0), P(1, 1, y0), P(1, 1, y1), P(-1, 1, y1)], col, vx, 0, vz);
  polyA(b, [P(-1, -1, y0), P(-1, 1, y0), P(-1, 1, y1), P(-1, -1, y1)], sh(col, 0.92), -ux, 0, -uz);
  polyA(b, [P(1, -1, y0), P(1, 1, y0), P(1, 1, y1), P(1, -1, y1)], sh(col, 0.92), ux, 0, uz);
  if (top) polyA(b, [P(-1, -1, y1), P(1, -1, y1), P(1, 1, y1), P(-1, 1, y1)], sh(col, 1.06), 0, 1, 0);
  b.stuff = was;
}
const round = (b, prof, col) => { let r = 0, lo = Infinity, hi = -Infinity; for (const [a, h] of prof) { r = Math.max(r, a); lo = Math.min(lo, h); hi = Math.max(hi, h); } return b.stuff || stuffOf(col, 2 * r, 2 * r, hi - lo); };   // what a turned thing is made of
function lathe(b, cx, cz, y0, prof, seg, rot, col) {
  if (b.sink) return;
  const was = b.stuff; b.stuff = round(b, prof, col);
  for (let k = 0; k < prof.length - 1; k++) {
    const [r0, h0] = prof[k], [r1, h1] = prof[k + 1];
    for (let s = 0; s < seg; s++) {
      const a0 = rot + s * 2 * Math.PI / seg, a1 = rot + (s + 1) * 2 * Math.PI / seg, am = (a0 + a1) / 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const P = [[cx + r0 * c0, y0 + h0, cz + r0 * s0], [cx + r0 * c1, y0 + h0, cz + r0 * s1]];
      if (r1 > 0.001) P.push([cx + r1 * c1, y0 + h1, cz + r1 * s1], [cx + r1 * c0, y0 + h1, cz + r1 * s0]); else P.push([cx, y0 + h1, cz]);
      if (r0 < 0.001) P.splice(0, 2, [cx, y0 + h0, cz]);
      if (P.length >= 3) polyA(b, P, col, Math.cos(am), (r0 - r1) * 0.5, Math.sin(am));
    }
  }
  b.stuff = was;
}

export { EDGE_MAX, GB, SegGrid, Sink, box, lathe, polyA, round };
