/* The circle round the Dinaburg fortress (src/fortress/index.js FORT): its works lie within R of the centre. The page
   draws its own walls and earthworks there, so a grey OSM wall within R + 40 m is not drawn (fortSkipLine) and the
   bullets do not meet it (src/world/fence-shots.mjs). */
const FORT_CIRCLE = { cx: -2790, cz: -390, R: 560 };

export { FORT_CIRCLE };
