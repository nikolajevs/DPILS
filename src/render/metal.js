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
   defines), and see-through pieces are left alone: the panes have a program of their own (src/game/car-glass.js). */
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

/* The bodies of the cars. The tight shade of the post pass (contact, src/render/post.js) looks for whatever stands within
   35 cm in front of a pixel: right for a wall on the ground, but a car is all folds of that size, and the spoiler, the
   sills and the pillars of the white Impreza got black blots. So a body asks for a little of it, through the spare alpha
   the pass reads as its strength, as the rooms do (interiorMaterial, src/render/materials.js); the wide shade and the
   ground under the car stay as they were. Panes keep their alpha: it is their opacity. In the glass mirror (uMirFade,
   src/render/mirror.js) alpha is how much of the glass the image covers, so there a body stays whole. */
THREE.ShaderChunk.opaque_fragment += `
#if defined( CAR_BODY ) && defined( USE_FOG )
  if ( uMirFade.y <= 0.0 ) gl_FragColor.a = 0.2;
#endif
`;
/* The colour of a car (src/game/car-paint.js). The file of a car says what of it is paint: the red channel of the picture its
   metal and roughness come from (tools/car-paint.mjs). A copy of its material in another colour has that colour as its own
   (diffuse: over the paint of the model) and the metal of it; both are for the paint alone, the rest — the bumpers, the
   seats, the rust — stays as in the picture. The model's own material is white and goes past it. No program of its own. */
THREE.ShaderChunk.metalnessmap_fragment += `
#if defined( CAR_BODY ) && defined( USE_MAP ) && defined( USE_METALNESSMAP )
  if ( diffuse != vec3( 1.0 ) ) {
    diffuseColor.rgb = mix( diffuseColor.rgb / diffuse, min( diffuseColor.rgb, vec3( 1.0 ) ), texelMetalness.r );
    metalnessFactor = texelMetalness.b * mix( 1.0, metalness, texelMetalness.r );
  }
#endif
`;
function carBody(m) {
  metalSky(m);
  for (const x of Array.isArray(m) ? m : [m]) if (x.isMeshStandardMaterial && !x.transparent) x.defines.CAR_BODY = '';
  return m;
}

export { carBody, metalSky };
