/* The circle round the Dinaburg fortress (src/fortress/index.js FORT): its works lie within R of the centre. The page
   draws its own walls and earthworks there, so a grey OSM wall within R + 40 m is not drawn (fortSkipLine) and the
   bullets do not meet it (src/world/fence-shots.mjs). */
const FORT_CIRCLE = { cx: -2790, cz: -390, R: 560 };

// the town inside the ramparts: its streets have lamps of their own (src/world/lamps.js)
const FORT_TOWN = [-3153, -457, -3084, -583, -2932, -693, -2694, -648, -2511, -541, -2426, -417, -2419, -386, -2423, -354, -2437, -249, -2578, -109, -2753, -118, -2809, -124, -2980, -219, -3119, -358];

// the square before the artillery arsenal is level from wall to wall: no kerb and no raised sidewalk of the street that
// comes out on it within r of the line, [x1, z1, x2, z2, r] each (src/world/streets.js)
const FORT_CAPS = [[-2717, -179, -2736, -145, 9]];

export { FORT_CAPS, FORT_CIRCLE, FORT_TOWN };
