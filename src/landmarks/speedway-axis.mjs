import { lmL } from './frame.mjs';

/* The axis of the speedway track (speedway.js): its frame, u along the straights, and half their length. The terrain lies
   level round it (src/world/terrain-level.mjs), on the page and on the server */
const SPW_AXIS = { f: [379.1, 374.0, Math.cos(43.1 * Math.PI / 180), Math.sin(43.1 * Math.PI / 180)], seg: 40 };
const spwCap = (x, z) => { const [u, v] = lmL(SPW_AXIS.f, x, z); return Math.hypot(Math.max(0, Math.abs(u) - SPW_AXIS.seg), v); };   // distance from the axis

export { SPW_AXIS, spwCap };
