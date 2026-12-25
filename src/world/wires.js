import * as THREE from 'three';
import { area2, rnd } from '../core/util.js';
import { LITE } from '../render/device.js';
import { U, hook, noCity, scene } from '../render/renderer.js';
import { NO_LIFT } from '../render/world-space.js';
import { BLD, inBuilding } from './data.js';
import { terrainH } from './terrain.js';

/* ---------- the wires of the side streets ----------
   The concrete posts of the side streets (src/world/lamps.js kindOf) carry the power to the houses, as in the quarters of
   private houses of the real city: a black bundle of insulated cables from post to post along the street, on some streets
   the thinner line of the telephone below it, and from the posts a cable to the wall of each house with a pitched roof
   within reach, under its eaves.
   A wire is an instance of one ribbon of SEG parts: its two ends, its sag and its radius; the vertex shader hangs it as a
   parabola and turns it to the eye. It is never thinner than a pixel, what is missing to a pixel goes to its alpha: a
   wire far away is a faint line, not a row of dashes. Only the wires round the eye are in the buffers (wiresNear):
   one draw call. When a car knocks a post down, the ends of its wires go down with it (wireMoved) and lie on the ground. */
const REACH = LITE ? 120 : 240, CAP = LITE ? 500 : 1400, STEP = 16, CELL = 64, SEG = 8;
const TOP = 6.86, PHONE = 5.95, DROP = 6.72, OUT = 0.13;   // the heights on a post, and how far off its axis they hang
const POSTS = [], AT = new Map();   // AT: lamp → its post
const S = { n: 0, a: null, b: null, own: null, cells: new Map() };   // the wires: a — x, y, z of one end, the sag; b — the other end, the radius; own — their posts (−1: a house)
const NEAR = { mesh: null, x: NaN, z: NaN, slot: new Map() };
const STAT = { posts: 0, spans: 0, drops: 0 };

// a concrete post of a lamp: i — the lamp, a — the angle of its arm, y — the height of its foot
function wirePost(i, x, z, a, y) { const p = { i, x, z, a, y, w: [], chain: -1 }; POSTS.push(p); AT.set(i, p); }

function material(uH) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  return hook(m, 'wire' + NO_LIFT, s => {
    s.uniforms.uTime = U.time; s.uniforms.uH = uH;
    s.vertexShader = `attribute vec4 iA; attribute vec4 iB; uniform float uTime; uniform float uH; varying float vA;\n` + s.vertexShader.replace('#include <begin_vertex>', `
      float t = position.x, k = 4.0 * t * (1.0 - t); vec3 dir = iB.xyz - iA.xyz; float len = length(dir);
      vec3 transformed = iA.xyz + dir * t; transformed.y -= iA.w * k;
      transformed.xz += vec2(-dir.z, dir.x) / max(len, 0.1) * (sin(uTime * 0.9 + iA.x * 0.7 + iA.z * 0.3) * 0.0016 * len * k);   // it sways a little
      transformed.y = max(transformed.y, terrainH(transformed.xz) + 0.03);   // of a post that was knocked down
      dir.y -= 4.0 * iA.w * (1.0 - 2.0 * t);
      vec3 e = transformed - cameraPosition; float d = length(e), w = max(iB.w, 1.1 * d / (projectionMatrix[1][1] * uH));   // half a pixel to each side
      transformed += normalize(cross(dir, e)) * (position.y * w);
      vA = min(1.0, iB.w / w) * (1.0 - smoothstep(${(REACH * 0.7).toFixed(1)}, ${(REACH - STEP).toFixed(1)}, d));`);
    noCity(s, 'NO_TERRAIN');   // its ends are true heights already
    s.fragmentShader = 'varying float vA;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = vA;');
  });
}

// the end of a wire on a post at the height h: standing, or turned th off the upright towards (fx, fz), its foot moved by (ox, oy, oz)
const STILL = { th: 0, fx: 0, fz: 0, ox: 0, oy: 0, oz: 0 };
function onPost(p, h, o, k, { th, fx, fz, ox, oy, oz } = STILL) {
  const c = Math.cos(th), q = Math.sin(th) * h;
  o[k] = p.x + Math.cos(p.a) * OUT * c + fx * q + ox; o[k + 1] = p.y + h * c + oy; o[k + 2] = p.z - Math.sin(p.a) * OUT * c + fz * q + oz;
}
function buildWires() {
  const grid = new Map(), key = (x, z) => Math.floor(x / 60) * 4096 + Math.floor(z / 60);
  for (const p of POSTS) { const k = key(p.x, p.z); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
  const round = function* (x, z) { const i = Math.floor(x / 60), j = Math.floor(z / 60); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) yield* grid.get((i + a) * 4096 + j + b) || []; };
  // the next post of p along its street, forward (1) or back (−1): 12 to 58 m off, at most 20° aside
  const next = (p, sg) => { let best = null, bd = 58; for (const q of round(p.x, p.z)) { const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < 12 || d >= bd || (dx * Math.sin(p.a) + dz * Math.cos(p.a)) * sg < 0.94 * d) continue; bd = d; best = q; } return best; };
  const clear = (ax, az, bx, bz, m) => { const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5)); for (let k = m; k <= n - m; k++) if (inBuilding(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  const list = [];   // [post, height, post or null, height or the point on the wall, sag, radius]
  const pairs = [];
  for (const p of POSTS) for (const sg of [1, -1]) {
    const q = next(p, sg); if (!q || q.i <= p.i) continue;
    const c = Math.sign((p.x - q.x) * Math.sin(q.a) + (p.z - q.z) * Math.cos(q.a)); if (next(q, c) !== p || !clear(p.x, p.z, q.x, q.z, 1)) continue;
    pairs.push([p, q]);
  }
  // a street of posts is one chain: with the telephone or without it
  const nb = new Map(); for (const [p, q] of pairs) for (const [a, b] of [[p, q], [q, p]]) (nb.get(a) || nb.set(a, []).get(a)).push(b);
  for (const p of nb.keys()) if (p.chain < 0) { const st = [p]; p.chain = p.i; while (st.length) for (const q of nb.get(st.pop())) if (q.chain < 0) { q.chain = p.i; st.push(q); } }
  for (const [p, q] of pairs) {
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    list.push([p, TOP, q, TOP, Math.max(0.12, d * d / 2300), 0.019]);
    if (rnd(p.chain, 311) < 0.45) list.push([p, PHONE, q, PHONE, Math.max(0.12, d * d / 2100), 0.007]);
  }
  STAT.posts = POSTS.length; STAT.spans = list.length;
  // the houses: from the nearest post a wall of theirs looks at
  const drops = new Map();
  for (const b of BLD) {
    if (b.eave === undefined) continue;
    const r = b.ring, n = r.length >> 1, sg = area2(r) > 0 ? 1 : -1; let best = null, bd = 28;
    for (const p of round((b.bb[0] + b.bb[2]) / 2, (b.bb[1] + b.bb[3]) / 2)) {
      if (!nb.has(p) || (drops.get(p) || 0) > 3) continue;
      for (let k = 0; k < n; k++) {
        const q = (k + 1) % n, ax = r[2 * k], az = r[2 * k + 1], ex = r[2 * q] - ax, ez = r[2 * q + 1] - az, l = Math.hypot(ex, ez); if (l < 1.5) continue;
        const nx = ez / l * sg, nz = -ex / l * sg, t = Math.max(0.6 / l, Math.min(1 - 0.6 / l, ((p.x - ax) * ex + (p.z - az) * ez) / (l * l)));
        const x = ax + ex * t, z = az + ez * t, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
        if (d < bd && d > 3 && dx * nx + dz * nz > 0.4 * d && clear(x + nx * 0.4, z + nz * 0.4, p.x, p.z, 0)) { bd = d; best = [p, x + nx * 0.03, z + nz * 0.03]; }
      }
    }
    if (!best) continue;
    const [p, x, z] = best; drops.set(p, (drops.get(p) || 0) + 1);
    list.push([p, DROP, null, [x, Math.min(b.eave - 0.38, p.y + DROP + 0.4), z], 0.1 + 0.011 * bd, 0.009]); STAT.drops++;
  }
  S.n = list.length; S.a = new Float32Array(4 * S.n); S.b = new Float32Array(4 * S.n); S.own = new Int32Array(2 * S.n);
  list.forEach(([p, h, q, e, sag, r], k) => {
    onPost(p, h, S.a, 4 * k); S.a[4 * k + 3] = sag; if (q) onPost(q, e, S.b, 4 * k); else S.b.set(e, 4 * k); S.b[4 * k + 3] = r;
    p.w.push([k, 0, h]); if (q) q.w.push([k, 1, e]);
    const c = Math.floor((S.a[4 * k] + S.b[4 * k]) / 2 / CELL) * 4096 + Math.floor((S.a[4 * k + 2] + S.b[4 * k + 2]) / 2 / CELL); (S.cells.get(c) || S.cells.set(c, []).get(c)).push(k);
  });
  if (!S.n) return;
  const g = new THREE.InstancedBufferGeometry(), P = [], I = [];
  for (let k = 0; k <= SEG; k++) { P.push(k / SEG, -1, 0, k / SEG, 1, 0); if (k < SEG) I.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  for (const a of ['iA', 'iB']) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(4 * CAP), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  const uH = { value: 1080 }, m = NEAR.mesh = new THREE.Mesh(g, material(uH));
  m.name = 'wires'; m.frustumCulled = false; m.renderOrder = 4; m.visible = false; m.userData.moves = m.userData.noProbe = true;   // not for a batch, a box or a city cube (src/render/batch.js, culling.js, cityprobe.js)
  m.onBeforeRender = r => { uH.value = (r.getRenderTarget() || r.domElement).height; m.material.color.copy(U.sunCol.value).multiplyScalar(0.013); };   // black rubber in the light of the hour
  scene.add(m);
}
/* the wires round the eye, nearest first, when it has moved a few metres (from updateLod in src/render/post.js) */
function wiresNear(x, z, y = 0) {
  const m = NEAR.mesh; if (!m || Math.hypot(x - NEAR.x, z - NEAR.z) < STEP) return;
  NEAR.x = x; NEAR.z = z; NEAR.slot.clear();
  const R = REACH + 30, pick = [];
  if (y < REACH) for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) for (const k of S.cells.get(i * 4096 + j) || []) {
    const d = Math.min(Math.hypot(S.a[4 * k] - x, S.a[4 * k + 2] - z), Math.hypot(S.b[4 * k] - x, S.b[4 * k + 2] - z)); if (d < REACH) pick.push([d, k]);
  }
  pick.sort((p, q) => p[0] - q[0]); if (pick.length > CAP) pick.length = CAP;
  const A = m.geometry.attributes.iA, B = m.geometry.attributes.iB;
  pick.forEach(([, k], j) => { A.array.set(S.a.subarray(4 * k, 4 * k + 4), 4 * j); B.array.set(S.b.subarray(4 * k, 4 * k + 4), 4 * j); NEAR.slot.set(k, j); });
  for (const a of [A, B]) { a.clearUpdateRanges(); a.addUpdateRange(0, 4 * pick.length); a.needsUpdate = true; }
  m.geometry.instanceCount = pick.length; m.visible = pick.length > 0;
}
/* the post of lamp i struck or standing up (src/world/lamps.js lampFall): at its pose of src/world/poles.js */
function wireMoved(i, pose) {
  const p = AT.get(i); if (!p || !NEAR.mesh) return;
  for (const [k, end, h] of p.w) {
    const o = end ? S.b : S.a, at = NEAR.slot.get(k); onPost(p, h, o, 4 * k, pose);
    if (at === undefined) continue;
    const a = NEAR.mesh.geometry.attributes[end ? 'iB' : 'iA']; a.array.set(o.subarray(4 * k, 4 * k + 4), 4 * at); a.addUpdateRange(4 * at, 4); a.needsUpdate = true;
  }
}

export { STAT as WIRES, buildWires, wireMoved, wirePost, wiresNear };
