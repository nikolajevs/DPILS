import { Euler, Quaternion, Vector3 } from 'three';

/* Soldier.glb, on foot with a gun. The run clips swing the shoulders with
   the arms. Keeping the stock at the right shoulder then puts the fore-end
   up to 40 cm beyond the reach of the left hand. Keep the left shoulder
   leading as in the rifle idle. The legs still play the original clips.
   The frame here is that of avatar.js, +z forward, +x to the left. */
const angles = new Euler(0, 0, 0, 'ZXY'), turn = new Quaternion(), inv = new Quaternion(), part = new Quaternion();
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));
const TAU = 2 * Math.PI;

export function swatMotion(body, bone, toes) {
  const chain = body.chain, fingers = side => ['middle', 'index', 'pinky'].map(n => bone(n + '_01_' + side));
  const L = fingers('l'), R = fingers('r');
  if (!body.legs || !['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].every((name, i) => chain[i]?.name === name) ||
      ![...L, ...R, ...toes, bone('LowerArmL'), bone('FistL')].every(Boolean)) return null;
  const reach = 0.96 * (bone('LowerArmL').position.length() + bone('FistL').position.length()) * body.S;
  let time = 0, drive = 0, bank = 0;
  return {
    grip: { L, R, reach }, toes, knees: [new Vector3(), new Vector3()],
    yaw: 0, side: 0, rise: 0, fore: 0, roll: 0,
    // The difference between current velocity and the lagged step velocity
    // carries the weight through a start, a stop or a change of direction.
    step(dt, f, r, slowF, slowR, phase, weight, air, landing) {
      time = (time + dt) % 4;
      const k = 1 - Math.exp(-16 * dt);
      drive += (clamp(f - slowF, 4) - drive) * k;
      bank += (clamp(r - slowR, 4) - bank) * k;
      this.forward = slowF; this.right = slowR;
      this.phase = phase; this.weight = weight; this.air = air; this.landing = landing;
    },
    reset() { drive = bank = 0; },
    pose(world, st) {
      const { forward, right, phase, weight, air, landing } = this;
      const low = st.crouch, ground = 1 - air;
      const f = clamp(forward / 6, 1), r = clamp(right / 6, 1);
      const sprint = Math.max(0, Math.min(1, (Math.hypot(forward, right) - 6) / 5)) * ground;
      const step = Math.sin(TAU * (phase + 0.06)) * weight, breath = Math.sin(TAU * time / 4) * (1 - st.moving) * ground;
      const hit = landing > 0 && landing < 0.32 ? Math.sin(Math.PI * landing / 0.32) ** 2 : 0;
      const pitch = clamp(st.pitch, 1.15);
      const brace = 0.38 * low + 0.16 * air + 0.19 * hit
        + ground * (0.085 * f + 0.06 * Math.abs(r) + 0.031 * drive) + 0.09 * sprint * f;
      const lean = 0.105 + brace + 0.018 * breath - 0.53 * pitch - 0.025 * st.kick;
      const roll = ground * (0.115 * r + 0.036 * bank) - 0.036 * step;
      const yaw = -0.93 + (0.042 + 0.026 * sprint) * step;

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
      this.side = 0.033 + 0.012 * sprint;
      this.rise = 0.038 + 0.006 * breath - 0.09 * sprint - 0.17 * brace;
      this.fore = 0.084 + 0.035 * sprint;
      this.roll = -0.17 * sprint + 0.025 * step;
    },
  };
}

const delta = new Vector3();
// Keep a slight bend in each elbow, even with the pistol at arm's length
// or when looking straight up. Only translate, preserving the bore axis.
export function fitStock(gun, wrist, shoulder, length) {
  delta.copy(wrist).applyQuaternion(gun.quaternion).add(gun.position).sub(shoulder);
  const d = delta.length();
  if (d > length) gun.position.addScaledVector(delta, length / d - 1);
}

// Soldier has short forearms. Take the rear of a long handguard so that
// reaching for its front can't drag the stock through the shoulder.
export function swatGrip(hands) {
  if (!hands?.L || hands.L.w.z <= 0.53) return hands;
  const back = hands.L.w.z - 0.53, L = {};
  for (const [k, point] of Object.entries(hands.L)) {
    L[k] = point.clone();
    L[k].z -= back;
  }
  return { R: hands.R, L };
}

const pole = new Vector3();
// The knee of a long crouched stride can slip behind the hip–ankle line
// as the hips sink. Guide it out to its own side. Fade from the clip's
// bend plane so the leg doesn't snap sideways on entering the crouch.
export function swatKnee(side, twist, drop, hip, knee, foot) {
  const c = Math.cos(twist), s = Math.sin(twist);
  const behind = (hip.x - foot.x) * s + (hip.z - foot.z) * c;
  const x = (side ? -1 : 1) * (0.34 + Math.max(0, Math.min(0.52, behind * 2.4)));
  pole.set(x * c + s, 0.25, c - x * s);
  const t = Math.min(1, drop / 0.18) * Math.max(0, Math.min(1, (0.48 - foot.y) / 0.22));
  return knee.sub(hip.lerp(foot, 0.5)).normalize().lerp(pole, t * t * (3 - 2 * t));
}
