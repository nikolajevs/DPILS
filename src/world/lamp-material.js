import * as THREE from 'three';
import { SAMPLE_GLSL, WEAR_GLSL, std } from '../render/materials.js';
import { hook } from '../render/renderer.js';

/* ---------- the material of the street lamps ----------
   One for the whole lamp (src/world/lamp-models.js). aRL of a vertex: its roughness, whether it glows at night, its material
   (0 plain, 0.5 concrete, 1 bare metal) and the kind of lamp it belongs to (0 both, 0.5 steel, 1 concrete); iKind of an
   instance: its kind (0 steel, 1 concrete) and, in the fraction, its shade. The far geometry holds both kinds: the parts
   of the other one are folded into a point, here and in the shadow maps. */
const FOLD = `
#ifdef USE_INSTANCING
if ( aRL.w > 0.25 && abs( aRL.w - ( iKind < 1.0 ? 0.5 : 1.0 ) ) > 0.2 ) transformed = vec3( 0.0 );
#endif`;
const ATTR = 'attribute vec4 aRL;\n#ifdef USE_INSTANCING\nattribute float iKind;\n#endif\n';
function lampMaterial() {
  return std({ vertexColors: true, roughness: 1, metalness: 0, emissive: new THREE.Color(1.0, 0.8, 0.55), emissiveIntensity: 0 }, 'lamp', s => {
    // a knocked lamp (src/world/poles.js) is tilted: its glass is dark (the instance's up no longer up)
    s.vertexShader = ATTR + 'varying vec3 vRL; varying vec4 vLp;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRL = aRL.xyz; vLp = vec4( position, 0.5 );
      #ifdef USE_INSTANCING
      vRL.y *= step( 0.95, instanceMatrix[ 1 ][ 1 ] ); vLp.w = fract( iKind );
      #endif` + FOLD);
    s.fragmentShader = 'varying vec3 vRL; varying vec4 vLp;\n' + SAMPLE_GLSL + WEAR_GLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 0.84 + 0.3 * vLp.w;
      if ( vRL.z > 0.25 ) {   // concrete: stains run down it; bare zinc: dull patches, both near the eye only
        float far = clamp( length( vViewPosition ) / 60.0, 0.0, 1.0 ), a = atan( vLp.z, vLp.x ) * 2.0;
        float n = wvn( vec2( a * 3.0, vLp.y * 0.7 + vLp.w * 40.0 ) ) * 0.6 + wvn( vec2( a * 9.0, vLp.y * 4.0 + vLp.w * 90.0 ) ) * 0.4;
        diffuseColor.rgb *= mix( mix( 0.72, 1.18, n ), 0.95, far * far ) ;
        if ( vRL.z < 0.75 ) diffuseColor.rgb *= 0.93 + 0.14 * h12( floor( vec3( vLp.xyz * 90.0 ).xy + vLp.z * 71.0 ) ) * ( 1.0 - far );
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRL.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.6 * step( 0.75, vRL.z );')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vRL.y;');
  });
}
// into the shadow maps: without the parts of the other kind
function lampDepth() {
  return hook(new THREE.MeshDepthMaterial(), 'lamp-depth', s => { s.vertexShader = ATTR + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + FOLD); });
}

export { lampDepth, lampMaterial };
