/* The kinds of material the models of the cars are made of (models/car_*.glb), by what their pictures say: map — the colour,
   mr — metal and roughness, nrm — the relief, ao — the shade in the folds, em — what glows; a 1 after it: laid by the second
   set of places in the picture (TEXCOORD_1); one: drawn from one side only. Each is a shader program of its own. carSample
   (src/game/vehicles.js) has them all made and drawn once while the city loads: seven of the fourteen were there, and a car of another
   make that came up beside the player stopped the game for 0.5–0.9 s (an M5 E60, a UAZ; RTX 3050, 2026-12-27).
   tools/car-looks-test.mjs holds the lists against the files: a new model may need a new line. */
const BODY = ['', 'map', 'mr', 'map mr', 'map nrm', 'map nrm one', 'map mr nrm', 'map1 mr1 nrm', 'map em', 'mr nrm ao', 'map mr nrm ao'];
const SHEER = ['', 'map', 'map mr'];   // the glass and whatever else lets the light through
// the kind of a material of a GLB file (its JSON)
function lookOf(m) {
  const p = m.pbrMetallicRoughness || {}, at = (t, name) => (t ? name + (t.texCoord || '') : ''), sheer = m.alphaMode === 'BLEND';
  return { sheer, look: [at(p.baseColorTexture, 'map'), at(p.metallicRoughnessTexture, 'mr'), at(m.normalTexture, 'nrm'), at(m.occlusionTexture, 'ao'), at(m.emissiveTexture, 'em'), m.doubleSided ? '' : 'one', m.alphaMode === 'MASK' ? 'mask' : ''].filter(Boolean).join(' ') };
}

export { BODY, SHEER, lookOf };
