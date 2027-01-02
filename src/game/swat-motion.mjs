import { Euler, Quaternion, Vector3 } from 'three';

/* Soldier.glb, on foot with a gun. The run clips swing the shoulders with
   the arms. Keeping the stock at the right shoulder then puts the fore-end
   up to 40 cm beyond the reach of the left hand. Keep the left shoulder
   leading as in the rifle idle. The legs still play the original clips.
   The frame here is that of avatar.js, +z forward, +x to the left. */
const angles = new Euler(0, 0, 0, 'ZXY'), turn = new Quaternion(), inv = new Quaternion(), part = new Quaternion();
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));
const TAU = 2 * Math.PI;

export function swatMotion() {
  let time = 0, drive = 0, bank = 0;
  return {
    yaw: 0, side: 0, rise: 0, fore: 0, roll: 0,
    // The difference between current velocity and the lagged step velocity
    // carries the weight through a start, a stop or a change of direction.
    step(dt, f, r, slowF, slowR) {
      time = (time + dt) % 4;
      const k = 1 - Math.exp(-16 * dt);
      drive += (clamp(f - slowF, 4) - drive) * k;
      bank += (clamp(r - slowR, 4) - bank) * k;
    },
    reset() { drive = bank = 0; },
    pose(chain, world, st, forward, right, phase, air, landing) {
      const low = st.crouch, ground = 1 - air, weight = ground * st.moving;
      const f = clamp(forward / 6, 1), r = clamp(right / 6, 1);
      const sprint = Math.max(0, Math.min(1, (Math.hypot(forward, right) - 6) / 5)) * ground;
      const step = Math.sin(TAU * (phase + 0.06)) * weight, breath = Math.sin(TAU * time / 4) * (1 - st.moving) * ground;
      const hit = landing > 0 && landing < 0.32 ? Math.sin(Math.PI * landing / 0.32) ** 2 : 0;
      const pitch = clamp(st.pitch, 1.15);
      const lean = 0.105 + 0.25 * low + 0.16 * air + 0.19 * hit + 0.018 * breath
        + ground * (0.105 * f + 0.06 * Math.abs(r) + 0.031 * drive) + 0.12 * sprint * f - 0.53 * pitch - 0.025 * st.kick;
      const roll = ground * (0.115 * r + 0.036 * bank) - 0.036 * step;
      const yaw = -0.86 + (0.044 + 0.035 * sprint) * step;

      // Share the correction in figure space across the three spine joints.
      // world[0] is the hips, world[3] the chest sampled from this frame's clip.
      turn.setFromEuler(angles.set(lean, yaw, roll)).multiply(inv.copy(world[3]).invert());
      for (let i = 1; i <= 3; i++) {
        part.identity().slerp(turn, i / 3);
        world[i].premultiply(part);
        chain[i - 1].quaternion.copy(world[i]).premultiply(inv.copy(world[i - 1]).invert());
      }
      // Let the neck take the counter-turn, the eyes stay on the target.
      world[4].setFromEuler(angles.set(0.13 + 0.5 * lean - 0.4 * pitch, yaw * 0.48, roll * 0.5));
      chain[3].quaternion.copy(world[4]).premultiply(inv.copy(world[3]).invert());
      chain[4].quaternion.setFromEuler(angles.set(0.035 - pitch + 0.03 * hit, 0, 0.04 + roll * 0.25))
        .premultiply(inv.copy(world[4]).invert());

      // Tuck the rifle across the chest in a sprint. Cant about its own bore
      // leaves the direction of fire alone, including through the transition.
      this.side = 0.044 + 0.04 * sprint;
      this.rise = 0.066 + 0.006 * breath - 0.105 * sprint - 0.05 * air - 0.038 * hit;
      this.fore = 0.035 - 0.028 * sprint;
      this.roll = -0.17 * sprint + 0.025 * step;
    },
  };
}

const delta = new Vector3();
// The pump of a shotgun sits farther out than an AK handguard. Bring the
// weapon in until the supporting arm can reach it, with the elbow still bent.
export function fitStock(gun, wrist, shoulder, length) {
  delta.copy(wrist).applyQuaternion(gun.quaternion).add(gun.position).sub(shoulder);
  const d = delta.length();
  if (d > length) gun.position.addScaledVector(delta, length / d - 1);
}
