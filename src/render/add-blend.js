import * as THREE from 'three';

/* Light added to the picture, for a material that glows: { ...ADD } in place of blending: THREE.AdditiveBlending. That one
   adds to the alpha of the scene too, and there the ground says how high it lies and a blade of grass that it is one
   (src/render/post.js, onGround): the shade passes took the land under a beam for something else and drew a dark spot
   round the light, seen best by day. Here the alpha stays as it was. */
export const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
