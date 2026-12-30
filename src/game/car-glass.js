/* ---------- the glass of the cars: it cracks, crumbles and falls out pane by pane ----------
   The owner, 25.12.2026: after a hard crash all the glass of a car went white at once and nobody could aim through it. Now
   every pane lives by itself, and what is between the cracks stays as clear as it was:
   - a knock (car-damage.js dentCar) reaches the panes near the place that took it, weaker the farther they are; it starts
     a web of thin cracks at the edge nearest to the knock, and the next ones make it longer;
   - the windscreen is laminated: it holds in one piece, webs and bullet holes in it, until it has taken a great deal
     (LIFE.front), and then comes out;
   - the side windows and the rear one are tempered: past LIFE.side they craze into crumbs and rain down, a patch at a
     time from the place struck, for some seconds after a crash (SLOW), faster under bullets (FAST); a few teeth stay along
     the lower edge. A window that is gone is an opening: nothing to look through at all;
   - a bullet leaves a hole in a small web, the second or third brings a side window down (impacts.js: the bullets of
     everybody, those of the passengers out of their own car too); a grenade near by takes the side windows at once.
   The bullets were never stopped by the glass (server/game.mjs): all this is what the pages draw. The knocks are the same
   for every page ('dent', also told to who joins later), the patterns come from the places struck.

   How it is drawn. The see-through pieces of a model are sorted into panes once (glassTemplate): connected pieces above
   the beltline, each with its own flat frame (u along, v up, metres) kept in the vertices (aGl: u, v, the number of the
   pane + 1), so the cracks stay on the glass whatever the dents do to it. Every car has its own copy of the material, all of one
   program, with the places struck (uGlH) and how far each pane has gone (uGlP) in its uniforms. */
import * as THREE from 'three';
import { CAR_SPEC } from '../../server/vehicles.mjs';
import { crumb, glassNoise, glassSpray } from './glass.js';

const HITS = 14, PANES = 8, SLOW = 7, FAST = 1.3, LIFE = { front: 1.5, side: 0.7 };
const SHOT = [0.55, 0.34, 0.85, 0.45, 0.5, 0.55, 0.5, 0.5, 1];   // by weapon, as the panes of the houses (glass.js DMG)
const KINDS = new Map();   // kind → its panes [{ type: 'front' | 'rear' | 'side', T, B, N, r: [u0, v0, u1, v1], tris: Float32Array, area }]
let CARS = () => [];
export const glassCars = fn => { CARS = fn; };

const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3(), D = new THREE.Vector3(), MI = new THREE.Matrix4();
const fr = v => v - Math.floor(v), hash = (a, b) => fr(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);

/* the program: the glass as it was, plus the webs, the crumbs and the holes */
const HEAD = `varying vec3 vGl;
uniform int uGlN; uniform vec4 uGlH[ ${HITS} ]; uniform vec4 uGlP[ ${PANES} ]; uniform vec2 uGlV[ ${PANES} ];
float glRnd( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }`;
const BODY = `#include <color_fragment>
{
  float glPx = max( length( dFdx( vGl.xy ) ), length( dFdy( vGl.xy ) ) );
  if ( vGl.z > 0.5 ) {
    int glI = int( vGl.z + 0.5 ) - 1; vec4 glP = uGlP[ glI ]; float glL = 0.0, glF = 0.0;
    for ( int i = 0; i < uGlN; i ++ ) {   // the webs: rays out of the place struck, broken rings between them
      vec4 H = uGlH[ i ]; if ( abs( H.w - vGl.z ) > 0.5 ) continue;
      vec2 q = vGl.xy - H.xy; float r = length( q ), R = abs( H.z ); if ( r > R ) continue;
      if ( H.z < 0.0 && r < 0.007 ) discard;   // the hole of a bullet
      float sd = glRnd( H.xy ), n = 9.0 + floor( sd * 6.0 ), a = ( atan( q.y, q.x ) / 6.2831853 + 0.5 ) * n;
      float w = 0.0005 + 0.0006 * ( 1.0 - r / R ), ray = 0.0;
      for ( int j = 0; j < 2; j ++ ) {   // the two rays beside it, each a straight line bent at a few points of its own
        float k = mod( floor( a ) + float( j ), n ), h = glRnd( vec2( k, sd * 7.0 ) ), t = r * 11.0 + h * 9.0, t0 = floor( t );
        float bend = mix( glRnd( vec2( t0, k + sd ) ), glRnd( vec2( t0 + 1.0, k + sd ) ), t - t0 ) - 0.5;
        float da = a - floor( a ) - float( j ) - ( h - 0.5 ) * 0.4 - bend * 0.42 * smoothstep( 0.0, 0.12, r );
        ray = max( ray, step( r, R * ( 0.4 + 0.6 * h ) ) * ( 1.0 - smoothstep( w, w + glPx, abs( da ) * 6.2831853 * r / n ) ) );
      }
      // broken rings: a chord from ray to ray, not an arc
      float f = fract( a ), lr = log2( max( r, 0.004 ) / 0.02 ) * 1.5 + 0.5 * glRnd( vec2( floor( a ), sd ) ) + 0.35 * abs( f - 0.5 );
      float ring = floor( lr ), dl = abs( lr - ring - 0.5 ) / 1.5 * 0.6931 * r;
      ray = max( ray, step( 0.3 + 0.6 * r / R, glRnd( vec2( floor( a ) + ring * 17.0, sd * 3.0 ) ) ) * ( 1.0 - smoothstep( w, w + glPx, dl ) ) );
      glL = max( glL, ray * min( 1.0, 0.35 + 0.0016 / max( glPx, 0.0004 ) ) );   // far off the lines fade, they do not fill the pane
      glF = max( glF, 1.0 - smoothstep( 0.008, H.z < 0.0 ? 0.022 : 0.045, r ) );
    }
    if ( glP.x > 0.0 ) {   // crazed into crumbs, going from the place struck
      vec2 g = vGl.xy * 40.0, c = floor( g ), id = c; float f1 = 9.0, f2 = 9.0;
      for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
        vec2 o = c + vec2( x, y ), p = o + 0.15 + 0.7 * vec2( glRnd( o ), glRnd( o + 31.7 ) ); float d = length( g - p );
        if ( d < f1 ) { f2 = f1; f1 = d; id = o; } else f2 = min( f2, d );
      }
      vec2 at = id / 40.0; float hold = 0.08 + 0.62 * min( 1.0, length( at - glP.zw ) / 0.9 ) + 0.3 * glRnd( id + 5.3 );
      hold += step( at.y - uGlV[ glI ].x, 0.035 + 0.04 * glRnd( id.xx ) ) * step( 0.45, glRnd( id + 9.1 ) ) * 0.6;   // the teeth along the lower edge
      if ( glP.y > hold ) discard;
      float line = 1.0 - smoothstep( 0.03, 0.03 + glPx * 40.0, f2 - f1 ), rim = smoothstep( hold - 0.05, hold, glP.y );
      glL = max( glL, glP.x * max( line * 0.55, rim * 0.6 ) * min( 1.0, 0.25 + 0.004 / max( glPx, 0.0004 ) ) );
    }
    diffuseColor = mix( diffuseColor, vec4( 0.80, 0.86, 0.87, 0.8 ), clamp( max( glL * 0.75, glF * 0.7 ), 0.0, 1.0 ) );
  }
}`;
const NONE = () => ({ uGlN: { value: 0 }, uGlH: { value: new Float32Array(4 * HITS) }, uGlP: { value: new Float32Array(4 * PANES) }, uGlV: { value: new Float32Array(2 * PANES) } });
const isGlass = m => !!m && m.isMeshStandardMaterial && m.transparent;
const POOL = new Map();   // the material of the model → the copies no car uses now (a program lives while a material holds it)
function glassMaterial(src, uniforms) {
  const free = POOL.get(src), m = free?.pop() || src.clone();
  if (!m.userData.carGlass) {
    m.userData.carGlass = true;
    m.onBeforeCompile = function (s, r) {
      THREE.Material.prototype.onBeforeCompile.call(this, s, r);   // the page's own patch (src/world/terrain.js) stays
      Object.assign(s.uniforms, this.glassUniforms);
      s.vertexShader = 'attribute vec3 aGl;\nvarying vec3 vGl;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGl = aGl;');
      s.fragmentShader = HEAD + '\n' + s.fragmentShader.replace('#include <color_fragment>', BODY);
    };
  }
  if (!m.glassUniforms) m.glassUniforms = NONE();
  // the programs hold the uniform objects: the values are what changes hands
  for (const k in uniforms) m.glassUniforms[k].value = uniforms[k].value;
  return m;
}
// meshes for the warm-up of the shaders (vehicles.js carSample): a plane of the material src as glass
export function glassSample(geo, src) {
  if (!geo.attributes.aGl) geo.setAttribute('aGl', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
  return new THREE.Mesh(geo, glassMaterial(src, NONE()));
}

/* ---------- the panes of a model, once a kind ----------
   breathe(): between the parts of the work, so that it does not hold a frame of the fight (vehicles.js) */
export async function glassTemplate(kind, scene, breathe) {
  const S = CAR_SPEC[kind]; if (S.saddle) return;
  scene.updateMatrixWorld(true);
  const parts = [];   // the connected pieces: { o, tri: [the triangles], lo, hi, n, area }
  const sheer = []; scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && isGlass(o.material)) sheer.push(o); });
  for (const o of sheer) {
    const P = o.geometry.attributes.position, I = o.geometry.index, n = P.count, q = new Float32Array(3 * n), key = new Map(), id = new Int32Array(n), par = [];
    if (!I) continue;
    for (let i = 0; i < n; i++) {
      if (!(i & 511)) await breathe();
      V.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).toArray(q, 3 * i);
      const s = Math.round(V.x * 400) + ',' + Math.round(V.y * 400) + ',' + Math.round(V.z * 400); let k = key.get(s); if (k === undefined) { key.set(s, k = par.length); par.push(k); } id[i] = k;
    }
    const root = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    await breathe();
    for (let i = 0; i < I.count; i += 3) { const a = root(id[I.getX(i)]); par[root(id[I.getX(i + 1)])] = a; par[root(id[I.getX(i + 2)])] = root(a); }
    const at = new Map();
    for (let i = 0; i < I.count; i += 3) {
      if (!(i % 1536)) await breathe();
      const k = root(id[I.getX(i)]); let e = at.get(k); if (!e) at.set(k, e = { o, q, tri: [], lo: [9, 9, 9], hi: [-9, -9, -9], n: [0, 0, 0], area: 0 });
      const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; e.tri.push(t);
      for (const j of t) for (let c = 0; c < 3; c++) { e.lo[c] = Math.min(e.lo[c], q[3 * j + c]); e.hi[c] = Math.max(e.hi[c], q[3 * j + c]); }
      A.fromArray(q, 3 * t[0]); B.fromArray(q, 3 * t[1]).sub(A); C.fromArray(q, 3 * t[2]).sub(A); B.cross(C); const s = B.length() / 2; e.area += s;
      const side = Math.abs(B.z) > Math.max(Math.abs(B.x), Math.abs(B.y)) ? Math.sign(B.z) : Math.sign(B.y) || 1; e.n[0] += B.x * side; e.n[1] += B.y * side; e.n[2] += B.z * side;
    }
    parts.push(...at.values());
  }
  const panes = [];
  for (const e of parts.sort((a, b) => b.area - a.area)) {
    await breathe();
    if (e.area < 0.05 || e.hi[1] < S.belt + 0.12 || e.lo[1] + e.hi[1] < 2 * S.belt - 0.04) continue;   // the lamps, the dials, the mirrors
    const l = Math.hypot(...e.n) || 1, n = e.n.map(v => v / l), cx = (e.lo[0] + e.hi[0]) / 2, cz = (e.lo[2] + e.hi[2]) / 2;
    const type = Math.abs(n[2]) > 0.5 ? 'side' : cx > (S.x0 + S.x1) / 2 ? 'front' : 'rear';
    // the two faces of a thick pane are one pane
    let p = panes.find(p => p.type === type && (type !== 'side' || Math.sign(p.cz) === Math.sign(cz)) && Math.min(p.hi, e.hi[0]) - Math.max(p.lo, e.lo[0]) > 0.6 * Math.min(p.hi - p.lo, e.hi[0] - e.lo[0]));
    if (!p) {
      if (panes.length === PANES) continue;
      const N = new THREE.Vector3(...n); if (type === 'side' ? N.z * cz < 0 : N.x * (type === 'front' ? 1 : -1) < 0) N.negate();   // outwards
      const T = new THREE.Vector3(type === 'side' ? 1 : 0, 0, type === 'side' ? 0 : 1).addScaledVector(N, type === 'side' ? -N.x : -N.z).normalize(), up = new THREE.Vector3().crossVectors(N, T); if (up.y < 0) up.negate();
      panes.push(p = { type, cz, lo: e.lo[0], hi: e.hi[0], N, T, B: up, r: [9, 9, -9, -9], tris: [], area: e.area });
    }
    const num = panes.indexOf(p) + 1, g = e.o.geometry; let a = g.attributes.aGl;
    if (!a) g.setAttribute('aGl', a = new THREE.BufferAttribute(new Float32Array(3 * g.attributes.position.count), 3));
    for (const t of e.tri) for (const j of t) {
      V.fromArray(e.q, 3 * j); const u = V.dot(p.T), v = V.dot(p.B); a.setXYZ(j, u, v, num); p.tris.push(V.x, V.y, V.z);
      p.r = [Math.min(p.r[0], u), Math.min(p.r[1], v), Math.max(p.r[2], u), Math.max(p.r[3], v)];
    }
  }
  for (const p of panes) p.tris = Float32Array.from(p.tris);
  KINDS.set(kind, panes);
  scene.traverse(o => { if (o.isMesh && o.geometry.attributes.aGl) o.userData.panes = true; });
}

/* ---------- the glass of one car: c.glass { u: its uniforms, p: [{ sev, hits, craze, gone, seed, go, fast }], live } ---------- */
export function glassModel(c, m) {
  const panes = KINDS.get(c.kind); if (!panes?.length) return;
  const g = c.glass = { u: NONE(), hits: [], mats: [], p: panes.map(() => ({ sev: 0, craze: 0, gone: 0, go: 0, seed: null, rain: 0 })), live: false };
  panes.forEach((p, i) => { g.u.uGlV.value[2 * i] = p.r[1]; g.u.uGlV.value[2 * i + 1] = p.r[3]; });
  m.traverse(o => { if (!o.isMesh || !o.userData.panes) return; const src = o.material; o.material = glassMaterial(src, g.u); g.mats.push([src, o.material]); });
  for (const d of c.dents || []) glassDent(c, d, true);
}
// a car off the field: its copies of the material wait for the next car of its kind
export function glassDrop(c) { for (const [src, m] of c.glass?.mats || []) { if (!POOL.has(src)) POOL.set(src, []); POOL.get(src).push(m); } c.glass = null; }
export function glassWhole(c) {
  const g = c.glass; if (!g) return;
  g.hits.length = 0; g.live = false; for (const p of g.p) Object.assign(p, { sev: 0, craze: 0, gone: 0, go: 0, seed: null, rain: 0 });
  write(g);
}
function write(g) {
  g.u.uGlP.value.fill(0); g.p.forEach((p, i) => { if (p.craze > 0) g.u.uGlP.value.set([p.craze, p.gone, ...p.seed], 4 * i); });
  g.hits.forEach((h, i) => g.u.uGlH.value.set(h, 4 * i));
  for (const [, m] of g.mats) m.glassUniforms.uGlN.value = g.hits.length;
}
// the pane i takes e at (u, v): a web of the radius R there (a bullet: with its hole)
function strike(c, i, u, v, e, R, bullet, done) {
  const g = c.glass, p = g.p[i], P = KINDS.get(c.kind)[i]; if (p.gone >= 1) return;
  p.sev += e;
  const near = g.hits.find(h => h[3] === i + 1 && Math.hypot(h[0] - u, h[1] - v) < (bullet ? 0.004 : 0.12) && h[2] < 0 === bullet);
  if (near) near[2] = Math.sign(near[2]) * Math.min(0.95, Math.max(Math.abs(near[2]), R) + (bullet ? 0 : 0.35 * R));   // struck there again: the same web, longer
  else { if (g.hits.length === HITS) g.hits.splice(g.hits.findIndex(h => h[2] < 0) >>> 0 < HITS ? g.hits.findIndex(h => h[2] < 0) : 0, 1); g.hits.push([u, v, bullet ? -R : R, i + 1]); }
  if (!p.go && p.sev >= LIFE[P.type === 'front' ? 'front' : 'side']) { p.seed = [u, v]; p.go = 1; p.time = bullet || p.sev > 2 ? FAST : SLOW; if (P.type === 'front') p.time *= 0.8; g.live = true; if (!done) noise(c, i, 'break', 1); }
  else if (p.go && bullet) p.time = FAST;
  if (done && p.go) { p.craze = 1; p.gone = 1.05; }
  write(g);
}
const place = (c, i, u, v) => { const P = KINDS.get(c.kind)[i], t = P.tris; let bd = 9, k = 0; for (let j = 0; j < t.length; j += 3) { const d = Math.abs(t[j] * P.T.x + t[j + 1] * P.T.y + t[j + 2] * P.T.z - u) + Math.abs(t[j] * P.B.x + t[j + 1] * P.B.y + t[j + 2] * P.B.z - v); if (d < bd) { bd = d; k = j; } }
  // from the vertex nearest to it along the plane of the pane
  return V.set(t[k], t[k + 1], t[k + 2]).addScaledVector(P.T, u - (t[k] * P.T.x + t[k + 1] * P.T.y + t[k + 2] * P.T.z)).addScaledVector(P.B, v - (t[k] * P.B.x + t[k + 1] * P.B.y + t[k + 2] * P.B.z)).applyMatrix4(c.g.matrixWorld); };
function noise(c, i, kind, k) { const P = KINDS.get(c.kind)[i], q = place(c, i, (P.r[0] + P.r[2]) / 2, (P.r[1] + P.r[3]) / 2); glassNoise(kind, [q.x, q.y, q.z], k); }

/* a knock of the body [the point along, to its left, the normal, the speed] (car-damage.js): the panes near it crack at the
   edge nearest to it. done: a knock of before, told to who has just come: how it ended */
export function glassDent(c, [pu, pq, , , k, up], done = false) {
  const g = c.glass; if (!g || !(k > 6)) return;
  const S = CAR_SPEC[c.kind], hard = Math.min(1.4, (k - 6) / 12); let loud = 0, li = 0;
  KINDS.get(c.kind).forEach((P, i) => {
    const t = P.tris; let bd = 1e9, b = 0;
    for (let j = 0; j < t.length; j += 3) { const d = (t[j] - pu) ** 2 + (t[j + 1] - Math.max(S.belt, up || 0)) ** 2 + (t[j + 2] + pq) ** 2; if (d < bd) { bd = d; b = j; } }
    const e = hard * Math.exp(-Math.max(0, Math.sqrt(bd) - 0.3) / 1.1); if (e < 0.05) return;
    // where it starts: near that corner, a hand's breadth into the pane
    const h = hash(pu * 10 + i, pq * 10 + k), u0 = t[b] * P.T.x + t[b + 1] * P.T.y + t[b + 2] * P.T.z, v0 = t[b] * P.B.x + t[b + 1] * P.B.y + t[b + 2] * P.B.z;
    const u = u0 + ((P.r[0] + P.r[2]) / 2 - u0) * (0.1 + 0.3 * h), v = v0 + ((P.r[1] + P.r[3]) / 2 - v0) * (0.1 + 0.5 * fr(h * 7.3));
    strike(c, i, u, v, e, 0.1 + 0.75 * Math.min(1, e), false, done); if (e > loud) { loud = e; li = i; }
  });
  if (loud > 0.05 && !done) noise(c, li, 'crack', Math.min(1.2, 0.4 + loud));
}
/* a bullet from way along d (unit) for far metres: the panes it crosses, [{ t, c, i, u, v }] by the distance. ride: the
   shooter sits in the car ride.c — its own panes are met from his seat as it is drawn now (ride.off from the way of the
   bullet, ride-shot.mjs), his eye ride.back metres behind the muzzle: the glass before him is between them */
export function carGlassEvents(way, d, far, ride = null) {
  const out = [];
  for (const c of CARS()) {
    const g = c.glass; if (!g || !c.g.visible) continue;
    const own = ride?.c === c, back = own ? ride.back : 0, len = far + back, o = own ? way.map((v, i) => v + ride.off[i] - d[i] * back) : way;
    const wx = c.x - o[0], wz = c.z - o[2], s = Math.max(0, Math.min(len, wx * d[0] + wz * d[2])); if (Math.hypot(wx - d[0] * s, wz - d[2] * s) > 3.2) continue;
    MI.copy(c.g.matrixWorld).invert(); O.set(o[0], o[1], o[2]).applyMatrix4(MI); D.set(d[0], d[1], d[2]).transformDirection(MI);
    KINDS.get(c.kind).forEach((P, i) => {
      const t = P.tris; let best = 1e9;
      for (let j = 0; j < t.length; j += 9) {   // Möller–Trumbore, both faces
        const ax = t[j], ay = t[j + 1], az = t[j + 2], e1x = t[j + 3] - ax, e1y = t[j + 4] - ay, e1z = t[j + 5] - az, e2x = t[j + 6] - ax, e2y = t[j + 7] - ay, e2z = t[j + 8] - az;
        const px = D.y * e2z - D.z * e2y, py = D.z * e2x - D.x * e2z, pz = D.x * e2y - D.y * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
        const f = 1 / det, sx = O.x - ax, sy = O.y - ay, sz = O.z - az, u = f * (sx * px + sy * py + sz * pz); if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (D.x * qx + D.y * qy + D.z * qz); if (v < 0 || u + v > 1) continue;
        const w = f * (e2x * qx + e2y * qy + e2z * qz); if (w > 0 && w < best) best = w;
      }
      if (best > len) return; V.copy(O).addScaledVector(D, best); out.push({ t: best - back, c, i, u: V.dot(P.T), v: V.dot(P.B) });
    });
  }
  return out.sort((a, b) => a.t - b.t);
}
// a bullet of the weapon w passed the panes of ev up to the distance h (impacts.js); d: its way
export function passCarGlass(ev, h, w, d, len) {
  while (ev.length && ev[0].t <= h) {
    const e = ev.shift(), c = e.c, p = c.glass?.p[e.i]; if (!p || p.gone >= 0.9 || e.t > len + 0.05) continue;
    const k = SHOT[w] ?? 0.5, front = KINDS.get(c.kind)[e.i].type === 'front', q = place(c, e.i, e.u, e.v);
    glassNoise('crack', [q.x, q.y, q.z], 0.8); glassSpray([q.x, q.y, q.z], d, 5);
    strike(c, e.i, e.u, e.v, k * (front ? 0.12 : 0.8), front ? 0.1 + 0.1 * k : 0.2 + 0.25 * k, true, false);
  }
}
// a blast at (x, y, z) that breaks windows within R metres
export function carGlassBlast(x, y, z, R) {
  for (const c of CARS()) {
    if (!c.glass || Math.abs(c.x - x) > R + 3 || Math.abs(c.z - z) > R + 3) continue;
    KINDS.get(c.kind).forEach((P, i) => {
      const u = (P.r[0] + P.r[2]) / 2, v = (P.r[1] + P.r[3]) / 2, q = place(c, i, u, v), d = Math.hypot(q.x - x, q.y - y, q.z - z); if (d > R) return;
      strike(c, i, u, v, 1.6 * (1 - d / R) + 0.1, 0.15 + 0.6 * (1 - d / R), false, false);
    });
  }
}
// each frame: the crazed panes crumble, the crumbs rain
export function tickCarGlass(c, dt) {
  const g = c.glass; if (!g?.live) return;
  let live = false; const panes = KINDS.get(c.kind);
  g.p.forEach((p, i) => {
    if (!p.go || p.gone >= 1.05) return; live = true;
    p.craze = Math.min(1, p.craze + dt / (p.time > 2 ? 0.7 : 0.12)); if (p.craze > 0.6) p.gone = Math.min(1.05, p.gone + dt * 1.05 / p.time);
    if (!c.g.visible) return;
    p.rain += dt * 1.05 / p.time * 70 * Math.min(1.6, panes[i].area);
    for (const P = panes[i]; p.rain >= 1 && p.gone > 0.05; p.rain--) {
      // where the edge of the hole is now
      const a = Math.random() * 6.283, r = 0.9 * Math.max(0.05, (p.gone - 0.15) / 0.62) * (0.7 + 0.5 * Math.random()), u = p.seed[0] + Math.cos(a) * r, v = p.seed[1] + Math.sin(a) * r;
      if (u < P.r[0] || u > P.r[2] || v < P.r[1] || v > P.r[3]) continue;
      const q = place(c, i, u, v), x = q.x, y = q.y, z = q.z, side = P.type === 'side' || Math.random() < 0.5 ? 1 : -0.4; V.copy(P.N).transformDirection(c.g.matrixWorld);
      const fx = -Math.sin(c.yaw) * (c.v || 0), fz = -Math.cos(c.yaw) * (c.v || 0), o = 0.35 + 0.7 * Math.random();
      crumb(x + V.x * 0.04, y, z + V.z * 0.04, fx * 0.8 + V.x * o * side, 0.2 * Math.random(), fz * 0.8 + V.z * o * side, 0.008 + 0.018 * Math.random() ** 2);
    }
  });
  g.live = live; write(g);
}
// for checks: the state of the panes
export const glassNow = c => c.glass && { hits: c.glass.hits.length, p: c.glass.p.map((p, i) => [KINDS.get(c.kind)[i].type, +p.sev.toFixed(2), +p.craze.toFixed(2), +p.gone.toFixed(2)]) };
