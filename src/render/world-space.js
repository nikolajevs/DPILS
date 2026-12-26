import { LITE } from './device.js';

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
/* The still city with the heights already in it (BAKED: a phone and Intel's built-in graphics, LITE in ./device.js). The
   shaders worked out the height of the ground under every vertex of the city every frame, the same numbers each time;
   there it is added to the vertices once, when they go into the batches (src/world/bake.js, ./batch.js), and the
   programs of the batches leave the lift out (TERR_BAKED, src/world/terrain.js). A vertex shader that asks for more than
   the place of its vertex takes one of these before anything else of its own:
   OWN_Y: OWN_Y(y) → y as the geometry had it, metres over the ground (a material with userData.overGround);
   SLOPE_ATTR: aSlope, x and z of the normal of the ground (a material with userData.slope).
   localStorage 'dpils-nobake' set to 1 leaves the lift in the shaders, as on any other computer (to compare). */
let BAKED = LITE; try { if (localStorage.getItem('dpils-nobake') === '1') BAKED = false; } catch (e) {}
const BAKED_GLSL = BAKED ? '#if defined( USE_BATCHING ) && !defined( TERR_BAKED )\n#define TERR_BAKED\n#endif\n' : '';
const OWN_Y = BAKED_GLSL + '#ifdef TERR_BAKED\nattribute float aLift;\n#define OWN_Y(y) ((y) - aLift)\n#else\n#define OWN_Y(y) (y)\n#endif\n';
const SLOPE_ATTR = BAKED_GLSL + '#ifdef TERR_BAKED\nattribute vec2 aSlope;\n#endif\n';
export { BAKED, BAKED_GLSL, NO_LIFT, OWN_Y, SLOPE_ATTR, onePass, worldSpace };
