import { CAR_SPEC, inMetal, pushOut, toLocal, toWorld } from '../../server/vehicles.mjs';
import { carProbes } from '../world/car-hit.js';

/* ---------- the players' cars as the walk and the bullets meet them ----------
   src/game/vehicles.js keeps VEH: every car on the field as the page draws it now (standing or driven by another),
   not the one the player himself drives. The walker is pushed out of their bodies (player.js collide), and the
   bullets of the page stop at their metal below the beltline (carProbes: the shot's own scan, the tracers of the
   others, the sparks and the sound of metal in impacts.js) — the server stops them at the same box (game.mjs shoot).
   A module of its own, without the models: the walk (player.js) must not wait for them. */
export const VEH = [];
let skip = null;   // the car whose metal the scan of the moment passes by
const near = (c, x, z) => Math.abs(c.x - x) < 6 && Math.abs(c.z - z) < 6;
// the walker at P (radius 0.45 m, the feet at feet) out of the bodies he walked into
export function vehPush(P, feet) {
  for (const c of VEH) { if (!near(c, P.x, P.z)) continue; const o = pushOut(c, P.x, P.z, 0.45, feet); if (o) { P.x = o[0]; P.z = o[1]; } }
}
// a point in the metal of a car: the nearest point of its axis (which way the side faces) and its roof, as carAt answers
export function vehAt(x, y, z) {
  for (const c of VEH) {
    if (c === skip || !near(c, x, z) || !inMetal(c, x, y, z)) continue;
    const S = CAR_SPEC[c.kind], [lx] = toLocal(c, x, z), [px, pz] = toWorld(c, Math.max(S.x0 + S.hw, Math.min(S.x1 - S.hw, lx)), 0);
    return { px, pz, top: c.y + S.h };
  }
  return null;
}
carProbes.push(vehAt);
// scan() with the car c left out: a shot out of it does not meet its own metal (server/game.mjs shoot)
export function vehPast(c, scan) { skip = c; try { return scan(); } finally { skip = null; } }
