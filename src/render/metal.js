import * as THREE from 'three';

/* The light of the sky in metal. The fill light of the city is a HemisphereLight, and three gives it to the diffuse
   colour alone. A metal has none: metallic paint, chrome and rims got only the environment, whose lower half (the ground
   as the sky shader draws it, src/world/terrain.js) is several times darker than the asphalt beside the car. In the
   shade at noon the silver VAZ was black (3, 4, 6) next to a road of (35, 45, 65). Here a marked material reflects the
   hemisphere too: its radiance along the reflected ray is the irradiance of that direction over π, taken nearer to the
   normal as the surface gets rougher, as three does with the environment. Marked are the cars, the rails, and the guns
   and the gear of the players: in their own hands (viewmodel.js), in the hands of the others (avatar.js, their far
   models in far-models.js) and on the ground (props.js) — the receiver of the AK was one black patch.
   The mark is a define, so it is in the program's key; a clone of the material does not carry it (three resets the
   defines), and see-through pieces are left alone: the cracked copies of the panes (src/game/car-damage.js) keep the
   program of the whole ones. */
THREE.ShaderChunk.lights_fragment_maps += `
#if defined( METAL_SKY ) && defined( RE_IndirectSpecular ) && NUM_HEMI_LIGHTS > 0
  { vec3 skyRay = normalize( mix( reflect( - geometryViewDir, geometryNormal ), geometryNormal, pow4( material.roughness ) ) );
    radiance += getHemisphereLightIrradiance( hemisphereLights[ 0 ], skyRay ) * RECIPROCAL_PI; }
#endif
`;
function metalSky(m) {
  for (const x of Array.isArray(m) ? m : [m]) if (x.isMeshStandardMaterial && !x.transparent) x.defines.METAL_SKY = '';
  return m;
}

export { metalSky };
