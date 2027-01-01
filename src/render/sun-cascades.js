import * as THREE from 'three';
import { turn } from '../core/turns.mjs';
import { camera, renderer, sun } from './renderer.js';

/* ---------- the shadow maps of the sun ----------
   three's SunLight draws two maps side by side in one atlas: a near one at full detail and a far one for the distance.
   It fits each to a slice of what the camera looks at (a sphere round the slice), so the maps hold only while the look
   stands: a turn of three degrees, and both were drawn again. A player turns all the time. At «высокая» one redraw is
   230–340 draw calls and 3–4.7 million triangles on top of a frame of 220–320 calls: while the mouse moved, the frame
   cost nearly twice what it cost at rest (the counts of 2026-12-22, src/render/post.js updateSun).

   Here a map covers a ball of the city, not a slice of the view: the near one the ball of radius R0 about the eye, the
   far one the ball R1 about the same eye. The radii are those three's slices had, so a texel is as fine as before (at
   66° and 16:10 on «высокая» 6 cm to 123 m and 22 cm to 460 m); the look may turn as it likes, the maps stand. The
   edges of the near map no longer sweep over the walls as the eye turns, either. Straight ahead the shadows reach
   farther than the slices did (460 m, not 360), at the sides of a wide screen a little less far. The shader takes the
   map of a point by the point's place in the ball, not by its depth in the view (the patch below): what holds for the
   eye holds for the glass mirror and the city cubes too, which look from elsewhere.

   Through a sight (a field of view under WIDE) the same maps would show their texels magnified: there each map gets a
   smaller ball ahead of the eye, about its slice of the view as three had it, a little larger, so that the look may turn
   by TURN before it is fitted again. The balls about the eye hold for every field of view, so while the sight comes up
   nothing is redrawn (it was, at every degree of the zoom, a dozen times in a row); once it stands, the maps are fitted
   to it, one a frame. Back to the open view both are drawn at once.

   Each map is drawn again on its own account (updateMaps): when the eye has gone STEP of the way, when the light has
   turned by so much that the shadows would be seen to jump — the far map, its texels four times as large, four times as
   seldom — and when what stands in it has changed; no more than one a frame unless the old ones are of no use.

   The texel grid of a map turns with the light about the eye, not about the origin of the world. Each map is fitted in
   the light's frame (a rotation about the origin) and its centre snapped to the texel grid of that frame: while the
   light stands, the grid is fixed in the world, but as the light turns the grid would swing round the origin — a
   kilometre from it each redraw of the running day moved the grid under the eye by some five texels, and every edge of
   every shadow changed its stair at once: the shadows ticked with the redraws. So a map is fitted in the world shifted by
   a pivot p, and when the light turns by t the pivot turns with it about a point c near what the eye looks at: p′ = c + t(p − c).
   The grid at c stays where it was, a point d metres farther along the light moves by d × the angle. While the light stands p
   stays, so the grid stays fixed in the world as the eye walks. c is where the look meets the ground, on foot a few metres
   on, in flight up to half the ball away: about the eye itself the grid under a flight moved by half a texel a redraw, and
   the light on the crowns below flickered. t is the least turn from the one direction to the other: with the up of the world
   kept up in the maps they rolled about the light as well, and what lies to the side moved too. */
const WIDE = 57;   // degrees: the settings give 60–100, the sights 50 and less
const TURN = 0.2;   // radians
const SETTLED = 120;   // ms the field of view has stood still
const FADE = 0.9;   // from this share of a ball's radius on its map gives way to the next one, the far map to no shadow
const sh = sun.shadow, sm = renderer.shadowMap, BOTH = [0, 1];
// per map: the ball it covers (c, r), its texel (metres), where the eye stood and looked and the direction to the light when it was drawn (at: the time); q, p: the light's frame, the pivot
const maps = BOTH.map(() => ({ c: new THREE.Vector3(), r: 1, texel: 1, eye: new THREE.Vector3(), look: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Quaternion(), p: new THREE.Vector3(), at: -1e9, placed: false, stale: true, changed: false }));
const SUN_MAPS = { near: 0, far: 0, sights: 0 };   // how often each was drawn, how often fitted to a sight (window.__city)
const plan = { sight: false, fov: 66, wide: 66, aspect: 1.6, near: 0.14, far: 360, high: 1.7 };   // the view the maps are laid out for; wide: the field of view of the open view; high: the eye over the ground
let faces = BOTH, due = [], last = 1, drawing = false, foreign = true;   // foreign: the maps stand about another place than the eye (a shot of the city cubes)

// the balls about the two slices of a view up to `far` metres, as three cuts it: [the depth of the centre, the radius]
function balls(fov, aspect, near, far) {
  const t = Math.tan(fov * Math.PI / 360), q = t * Math.sqrt(1 + aspect * aspect), mid = (near + (far - near) / 2 + near * Math.sqrt(far / near)) / 2;
  const ball = (a, b) => [(a + b) / 2, Math.hypot((b - a) / 2, q * b)];
  return [ball(near, mid), ball(mid - 0.1 * (mid - near), far)];
}
// how far the eye may go from where a map was drawn
const stepOf = i => plan.far * (plan.sight ? i ? 0.02 : 0.012 : i ? 0.06 : 0.02);

const D = new THREE.Vector3(), E = new THREE.Vector3(), L = new THREE.Vector3(), UP = new THREE.Vector3(), O = new THREE.Vector3(), V = new THREE.Vector3(), V4 = new THREE.Vector4();
const QN = new THREE.Quaternion(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), MI = new THREE.Matrix4();
/* In place of SunLightShadow's own fit: called by three's shadow renderer just before it clears and draws the maps of
   `faces`. view: the camera of the picture; another one than the eye's (a face of a city cube) gets balls about itself. */
sh.updateMatrices = function (light, view) {
  if (view === undefined) return;
  D.setFromMatrixPosition(light.matrixWorld).negate().normalize();
  UP.set(0, 1, 0); if (Math.abs(UP.dot(D)) > 0.99) UP.set(0, 0, 1);
  QN.setFromRotationMatrix(M.lookAt(O, D, UP)); D.negate();   // D: from here on towards the light
  E.setFromMatrixPosition(view.matrixWorld); L.set(0, 0, -1).transformDirection(view.matrixWorld);
  const sight = view === camera && plan.sight, far = Math.min(plan.far, view.far), now = performance.now();
  const B = balls(sight ? plan.fov : plan.wide, plan.aspect, plan.near, far);
  // two texels of each map's edge stay clear, so the filter cannot read across the tiles
  const inset = Math.min(0.25, (Math.ceil(this.radius) + 1) / this.mapSize.x), res = this.mapSize.x * (1 - 2 * inset);
  for (const i of faces) {
    const m = maps[i], c = this.getCamera(i, true), ahead = sight ? B[i][0] : 0;
    this.getViewport(i, true).set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
    m.r = B[i][1] + (sight ? ahead * TURN + stepOf(i) : 0);
    m.c.copy(E).addScaledVector(L, ahead); m.eye.copy(E); m.look.copy(L);
    if (!m.placed || m.dir.angleTo(D) > 0.02) { m.p.copy(E); m.q.copy(QN); }   // the first fit, or a jump of the light (another time, a shot of the city cubes): a grid anew
    else if (!m.dir.equals(D)) {
      Q.setFromUnitVectors(m.dir, D); m.q.premultiply(Q).normalize();
      V.copy(E); if (view === camera) V.addScaledVector(L, Math.min(0.5 * m.r, plan.high / Math.max(0.2, -L.y)));
      m.p.sub(V).applyQuaternion(Q).add(V);
    }
    m.dir.copy(D); m.placed = true; M.makeRotationFromQuaternion(m.q); MI.copy(M).transpose();
    const r = m.r / (1 - 1 / res), t = m.texel = 2 * r / res;   // half a texel more, for the snapping
    V.copy(m.c).sub(m.p).applyMatrix4(MI);
    const back = B[1][1] + far;   // the casters are drawn from this far towards the light: at sunset a house throws its shadow for hundreds of metres
    const depth = back + m.r + 2;
    V.set(Math.round(V.x / t) * t, Math.round(V.y / t) * t, V.z + back + 1).applyMatrix4(M);
    c.position.copy(V).add(m.p); c.quaternion.copy(m.q);
    c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = depth;
    c.coordinateSystem = this.camera.coordinateSystem; c._reversedDepth = this.camera.reversedDepth;
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this._updateMatrix(c, this.getMatrix(i), this.getFrustum(i, true), this.getViewport(i, true));
    this._cascadeData[i].set(m.c.x, m.c.y, m.c.z, m.r);   // for the shader below
    m.stale = m.changed = false; m.at = now; if (i) SUN_MAPS.far++; else SUN_MAPS.near++;
  }
  // A fixed depth bias of 0.0002 moved a shadow by 10–20 cm on foot and the 5 cm normal offset
  // opened another 28 cm gap on the pavement at a sun elevation of 10°. Base both on the near
  // texel in metres and shorten the normal offset at grazing light. Keep the coarser maps usable.
  const c = this.getCamera(0, true), texel = maps[0].texel;
  this.bias = -Math.min(0.0002, texel * 0.55 / (c.far - c.near));
  this.normalBias = Math.min(0.05, texel * (0.12 + 0.42 * Math.abs(D.y)));
  // three clears the whole atlas next: only the maps drawn now are cleared, of their depth
  const clear = renderer.clear, w = this.mapSize.x, h = this.mapSize.y, list = faces;
  renderer.clear = function () {
    renderer.clear = clear; const st = renderer.state;
    st.setScissorTest(true); for (const i of list) { st.scissor(V4.set(i * w, 0, w, h)); renderer.clear(false, true, false); } st.setScissorTest(false);
  };
};
// while the maps are drawn three walks those of `faces` only; to everyone else (the lights' uniforms) there are two
{
  const { getViewportCount, getViewport, getCamera, getFrustum } = sh, at = (f, all) => (drawing && !all ? faces[f] : f);
  sh.getViewportCount = function () { return drawing ? faces.length : getViewportCount.call(this); };
  sh.getViewport = function (f, all) { return getViewport.call(this, at(f, all)); };
  sh.getCamera = function (f, all) { return getCamera.call(this, at(f, all)); };
  sh.getFrustum = function (f, all) { return getFrustum.call(this, at(f, all)); };
}
/* The atlas: only its depth is read. three would give it a colour of four bytes a texel — 134 MB of video memory at
   «высокая» — and write it with every fragment; here it is one byte, as the atlas of the lamps (src/render/lamp-shadows.js),
   and no shadow pass writes it. */
function atlas() {
  const w = 2 * sh.mapSize.x, h = sh.mapSize.y, d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  d.name = 'sun maps'; d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, depthTexture: d, generateMipmaps: false });
}
{
  const draw = sm.render; let direct = null;
  const depthOnly = (cam, sc, geo, mat, obj, grp) => { mat.colorWrite = false; direct.call(renderer, cam, sc, geo, mat, obj, grp); };
  sm.render = function (lights, root, view) {
    if (!sm.enabled || !sm.autoUpdate && !sm.needsUpdate) return draw.call(this, lights, root, view);
    const mine = lights.includes(sun), outer = renderer.renderBufferDirect !== depthOnly;   // (the lamps' passes may lie within the sun's)
    if (mine) {
      const own = view === camera, size = 2 * sh.mapSize.x, anew = !sh.map || sh.map.width !== size;
      if (!sh.map && sm.type === THREE.PCFShadowMap && size <= renderer.capabilities.maxTextureSize) sh.map = atlas();
      faces = own && !foreign && !anew && due.length ? due : BOTH; foreign = !own; due = []; drawing = true;
    }
    if (outer) { direct = renderer.renderBufferDirect; renderer.renderBufferDirect = depthOnly; }
    try { return draw.call(this, lights, root, view); }
    finally { if (outer) { renderer.renderBufferDirect = direct; renderer.state.buffers.color.setMask(true); } if (mine) drawing = false; }
  };
}

/* Which maps to draw anew for the frame to come. far: how far from the eye the slices of the view reach; high: how high it is over the ground; light: the
   direction to the sun; turns: whether its turning counts (it shines); all: everything has changed (a jump in time, a
   spawn, another quality level).
   The step of the light between redraws: the shadow of an edge h metres above the ground moves on the ground by up to
   h × angle / sin² of the light's height, so a light 44° up (noon) moves it twice the angle, one 10° up thirty times.
   The step is texel × sin² / 100 — the shadow of an edge 25 m up moves by under a quarter of a texel at a time, and the
   shadows creep with the sun instead of stepping. The step was one for all heights (texel/200): at noon fine, but in
   the morning and the evening a house's shadow jumped by a few texels three times a second — the shadows ticked. The
   redraws are at most 20 a second: on foot at «высокая» (texel ≈ 6 cm) the near map about 3 a second at noon, 6 with
   the sun 30° up and 20 below ~16°. */
let fov = 0, fovAt = 0;
function updateMaps(far, high, light, turns, all) {
  plan.high = high;
  const now = performance.now(), f = camera.fov;
  if (Math.abs(f - fov) > 0.3) { fov = f; fovAt = now; }
  const still = now - fovAt > SETTLED, wide = f >= WIDE;
  let both = all || foreign;   // at once: the old ones are of no use
  const lay = sight => {
    Object.assign(plan, { sight, far, aspect: camera.aspect, near: camera.near });
    if (sight) { plan.fov = f; SUN_MAPS.sights++; last = 0; } else if (wide) plan.wide = f;   // last: the far map first, a sight looks far
    for (const m of maps) m.stale = true;
  };
  if (plan.far !== far || plan.aspect !== camera.aspect) { both = true; lay(plan.sight && !wide); }
  else if (plan.sight ? wide || f > plan.fov * 1.01 : wide && still && Math.abs(f - plan.wide) > 0.5) { both = true; lay(false); }   // out of the sight; another setting of the open view
  else if (still && !wide && (!plan.sight || f < plan.fov * 0.9)) lay(true);   // the sight is up, or closer
  E.copy(camera.position); L.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const s = Math.max(0.05, light.y);
  for (const i of BOTH) {
    const m = maps[i], d = stepOf(i);
    m.stale ||= both || m.changed && now - m.at >= 200 || m.eye.distanceToSquared(E) > d * d || plan.sight && m.look.dot(L) < Math.cos(0.8 * TURN) ||
      turns && now - m.at >= 50 && light.angleTo(m.dir) > Math.min(0.0026, m.texel * s * s / 100);
  }
  if (!maps[0].stale && !maps[1].stale || !both && !turn('sun', 2)) return;
  if (both) due = BOTH; else { last = maps[0].stale && maps[1].stale ? 1 - last : maps[0].stale ? 0 : 1; due = [last]; }   // both waiting: by turns
  sm.needsUpdate = true;
}
// something that throws shadows has come or gone (the details of the city are shown near the eye only): d metres from
// the eye, its shadow reaching so far. It comes a few hundred metres away, tile after tile: five times a second will do
function shadowsChanged(d, reach = 60) { for (const m of maps) if (d < m.r + reach) m.changed = true; }

{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, put = (s, a, b) => { if (!s.includes(a)) throw new Error('Sun shadow shader changed (three.js update?)'); return s.replace(a, b); };
  let s = put(src, 'float viewDepth = vSunShadowWorldPosition.w;', '#define SUN_BALL( c ) ( distance( vSunShadowWorldPosition.xyz, ( c ).xyz ) / ( c ).w )');
  s = put(s, 'if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {', `float ball = SUN_BALL( cascade );
				if ( ball < 1.0 && ( i == 0 || SUN_BALL( sunShadowCascade[ cascadeOffset ] ) > ${FADE.toFixed(2)} ) ) {`);
  s = put(s, 'smoothstep( cascade.z, cascade.y, viewDepth )', `smoothstep( ${FADE.toFixed(2)}, 1.0, ball )`);
  THREE.ShaderChunk.shadowmap_pars_fragment = s;
}

// how far from the eye the shadows go: the edge of the ball of the far map
function sunReach() { const [d, r] = balls(plan.sight ? plan.fov : plan.wide, plan.aspect, plan.near, plan.far)[1]; return plan.sight ? d * (1 + TURN) + r + stepOf(1) : r; }

export { SUN_MAPS, shadowsChanged, sunReach, updateMaps };
