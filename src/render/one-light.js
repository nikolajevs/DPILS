import * as THREE from 'three';

/* ---------- a phone lights a point with one copy of the material ----------
   three writes out the light of every lamp of the scene one after another, each with the whole answer of the material
   (RE_Direct, some 150 instructions of a Mali), and unrolls the loops: the flash of a shot, the fire, the dome over the
   city, the sun, and after them the headlights of a car (src/game/car-lights.js). Five copies in each of the 170 lit
   programs were a third of the time a phone took to compile them (Mesa's compiler for the Mali-G76: 51 → 35 s in all), and
   too many values at once for its registers: they spilled into memory at every pixel.

   Here one loop goes over all of them with one copy at its end. A lamp that is out (the flash, the fire and the dome
   nearly always) is passed over: it added nothing before either. The lines of the sun stay word for word what they were, for
   those who add their own to them (lamp-shadows.js sunMoving, wall-grain.js, grass.js, tree-material.js).
   Only where the lamps are those of the city: any point lights without shadows and one sun. The lobby and the pictures
   of the inventory have others, and are lit as before. A computer keeps the unrolled loops.
   src: the chunk of three, once lamp-shadows.js has added its line to the sun; last: the two turns of the loop after the
   sun (the car, the flashlight), which set directLight or pass on (continue). A program that is lit so has ONE_LIGHT defined. */
const LOOP = /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_SUN_LIGHTS; i \+\+ \) \{([\s\S]*?)RE_Direct\( directLight[^;]*;\s*\}\s*#pragma unroll_loop_end/;
function oneLight(src, last) {
  const from = src.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'), upto = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), old = src.slice(from, upto), sun = LOOP.exec(old);
  if (from < 0 || upto < from || !sun) throw new Error('one-light: the lights of lights_fragment_begin changed (three.js update?)');
  return `${src.slice(0, from)}
#if NUM_POINT_LIGHTS > 0 && NUM_POINT_LIGHT_SHADOWS == 0 && NUM_SPOT_LIGHTS == 0 && NUM_SUN_LIGHTS == 1 && defined( RE_Direct )
	#define ONE_LIGHT
	PointLight pointLight; SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	for ( int turn = 0; turn < NUM_POINT_LIGHTS + 3; turn ++ ) {
		if ( turn < NUM_POINT_LIGHTS ) {
			pointLight = pointLights[ turn ];
			getPointLightInfo( pointLight, geometryPosition, directLight );
			if ( ! directLight.visible ) continue;
		} else if ( turn == NUM_POINT_LIGHTS ) {${sun[1].replace(/\[ i \]/g, '[ 0 ]').replace(/UNROLLED_LOOP_INDEX/g, '0').trimEnd()}
		} else {
${last}
		}
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
#else
${old}
#endif
${src.slice(upto)}`;
}

export { oneLight };
