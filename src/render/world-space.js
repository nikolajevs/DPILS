import * as THREE from 'three';

/* A material of an object placed in true world coordinates (a player, a shot, a grenade, the gun in hand): the page
   lifts the vertices of every material by the height of the terrain, which is right for the city built level and wrong
   for what is positioned by the camera's own height (that already has the terrain in it). The mark takes the lift off
   (see Material.prototype.onBeforeCompile in world/terrain.js).
   Every material of the model files (players, guns, items, the arms) comes through here, so it is also where glass of
   the transmission kind (KHR_materials_transmission) becomes plain see-through glass: with such a material in view
   three draws every opaque object of the scene once more into a texture for the glass to bend — the whole city again,
   ≈700 draw calls — before the frame itself. The lenses of the operator's goggles (Soldier.glb, the default character:
   the bots, the players and you in the glass of the walls) cost a fight a quarter of its frame (measured 2026-11-22). */
function worldSpace(m) {
  for (const x of Array.isArray(m) ? m : [m]) {
    x.userData.noTerr = true;
    if (x.transmission > 0) { x.transmission = 0; x.transparent = true; x.opacity = Math.min(x.opacity, 0.35); x.depthWrite = false; }
  }
  return m;
}
/* See-through glass seen from both sides, drawn at one go. three draws such a mesh twice, the back faces and then the
   front ones, and each time it changes the side of the material it works out its program anew — a dozen times a frame
   for a car and a few sights in view. The panes here are thin and of one colour: the order of their faces does not show. */
function onePass(m) {
  for (const x of Array.isArray(m) ? m : [m]) if (x.transparent && x.side === 2) x.forceSinglePass = true;   // 2: THREE.DoubleSide
  return m;
}
// the mark on the program cache key of a material without the lift: its program leaves the lift out (src/world/terrain.js)
const NO_LIFT = '|NO_TERRAIN';
/* The still city with the heights already in it (BAKED). The shaders worked out the height of the ground under every vertex of the city every frame, the same numbers each time;
   there it is added to the vertices once, when they go into the batches (src/world/bake.js, ./batch.js), and the
   programs of the batches leave the lift out (TERR_BAKED, src/world/terrain.js). A vertex shader that asks for more than
   the place of its vertex takes one of these before anything else of its own:
   OWN_Y: OWN_Y(y) → y as the geometry had it, metres over the ground (a material with userData.overGround);
   SLOPE_ATTR: aSlope, x and z of the normal of the ground (a material with userData.slope).
   localStorage 'dpils-nobake' set to 1 leaves the lift in the shaders, as it was (to compare). */
let BAKED = true; try { if (localStorage.getItem('dpils-nobake') === '1') BAKED = false; } catch (e) {}
const BAKED_GLSL = BAKED ? '#if defined( USE_BATCHING ) && !defined( TERR_BAKED )\n#define TERR_BAKED\n#endif\n' : '';
const OWN_Y = BAKED_GLSL + '#ifdef TERR_BAKED\nattribute float aLift;\n#define OWN_Y(y) ((y) - aLift)\n#else\n#define OWN_Y(y) (y)\n#endif\n';
const SLOPE_ATTR = BAKED_GLSL + '#ifdef TERR_BAKED\nattribute vec2 aSlope;\n#endif\n';

/* A material under another number. Some materials of the city draw both batches and meshes of their own. three keeps one
   program per material: at every change from the one to the other and back it worked the program out anew, a score of
   times a frame. The twin reads everything from its material, so a change of colour or light reaches both, and three keeps
   the program of each. The version is counted on the material itself, whichever of the two is asked for a new program.

   It reads through getters, one set for all the twins of a kind of material (kindOf), and has the same few fields of its own
   as any other twin. A twin made of its material (Object.create(m)) is simpler, but then every twin and every such
   material is an object of a shape of its own for the browser, and three, which reads a hundred fields of the material at
   every draw, has to look each of them up: with two hundred twins that was 1 ms of the 6 a frame takes the processor
   (2026-12-27). The getters are written out by name for the same reason; where a page may not do that they look the name up. */
const KINDS = new WeakMap(), MINE = new Set(['id', '_listeners']), LATE = ['version', 'onBeforeCompile', 'customProgramCacheKey'];   // a kind: the prototype of a material → that of its twins; LATE: what a material may get after its twin was made
const through = k => {
  try { return { get: new Function(`return this._of.${k}`), set: new Function('v', `this._of.${k} = v`) }; } catch (e) { return { get() { return this._of[k]; }, set(v) { this._of[k] = v; } }; }
};
function kindOf(m) {
  if (m._of) return Object.getPrototypeOf(m);   // a twin of a twin
  const base = Object.getPrototypeOf(m); let kind = KINDS.get(base);
  if (!kind) KINDS.set(base, kind = Object.create(base, { uuid: { get() { return this._uuid || this._of.uuid; } }, defines: { get() { return this._defines || this._of.defines; } }, baked: { get() { return this._baked || this._of.baked; } } }));
  for (const k of [...LATE, ...Object.getOwnPropertyNames(m)]) if (!MINE.has(k) && !Object.hasOwn(kind, k)) Object.defineProperty(kind, k, through(k));
  return kind;
}
function twin(m, uuid = null, defines = null, baked = false) {
  // not listed among its keys: what walks through all the page holds (tools/ready.mjs) meets the material itself
  const own = { _of: m, id: new THREE.Material().id, _uuid: uuid, _defines: defines, _baked: baked, _listeners: undefined };
  return Object.create(kindOf(m), Object.fromEntries(Object.entries(own).map(([k, value]) => [k, { value, writable: true, configurable: true }])));
}
/* The twin that draws meshes with the heights in them, for what no batch draws (src/world/bake.js bakeMesh); baked tells
   the boxes (src/render/culling.js) that nothing lifts it. Its uuid is its own: the programs are asked for by it (./programs.js). */
const TWINS = new WeakMap();
function bakedTwin(m) {
  let t = TWINS.get(m); if (!t) TWINS.set(m, t = twin(m, THREE.MathUtils.generateUUID(), { ...m.defines, TERR_BAKED: '' }, true));
  return t;
}
/* What draws such a mesh into the shadow maps. three's own depth material is one for everything, and lifts; where a
   material has holes three makes one for it, so here too. */
const plainDepth = new THREE.MeshDepthMaterial(), holed = new WeakMap();
function bakedDepth(m, own) {
  if (own) return bakedTwin(own); if (!(m.alphaTest > 0 || m.alphaMap || m.alphaToCoverage)) return bakedTwin(plainDepth);
  let d = holed.get(m); if (!d) holed.set(m, d = new THREE.MeshDepthMaterial()); return bakedTwin(d);
}
/* The material of a batch where the heights are in the vertices (BAKED). A batch gives every piece the identity matrix
   (./batch.js), so but for the word USE_BATCHING its shaders are those of a mesh with the heights in it, and the video
   card of a phone compiled each of the longest programs of the city twice. three writes that word, and asks for another
   program, only of an object whose isBatchedMesh is true to the letter (three 0.187, WebGLPrograms getParameters); it
   draws the ranges of any that is not false. So such a batch says 1 (AS_BATCH), and its material keeps the note of three
   that it is a batch's: without it three would work the program out anew at every draw. tools/batch-program-test.mjs. */
const AS_BATCH = 1;
function batchTwin(m, lifted, renderer) {   // lifted: with the heights in it, as bakedTwin
  const t = twin(m, THREE.MathUtils.generateUUID(), lifted ? { ...m.defines, TERR_BAKED: '' } : null);
  Object.defineProperty(renderer.properties.get(t), 'batching', { get: () => true, set() {}, configurable: true }); return t;
}
const batchDepths = new WeakMap();
function batchDepth(m, own, renderer) { const d = bakedDepth(m, own); let t = batchDepths.get(d); if (!t) batchDepths.set(d, t = batchTwin(d, false, renderer)); return t; }
export { AS_BATCH, BAKED, BAKED_GLSL, NO_LIFT, OWN_Y, SLOPE_ATTR, bakedDepth, bakedTwin, batchDepth, batchTwin, onePass, twin, worldSpace };
