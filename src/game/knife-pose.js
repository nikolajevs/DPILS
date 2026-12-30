import * as THREE from 'three';
import { KNIVES } from '../../server/combat.mjs';

/* The knife in the hand, seen from the eyes (viewmodel.js): where the middle of its grip is, where the blade points and
   where its edge looks, by the moment of the blow. Metres and ways in the frame of the arms (+x left, +y up, +z ahead)
   from the eye. The arm winds up, the blade arrives at hitMs of the blow (the page tells the server then), follows
   through and comes back by gapMs. Two slashes take turns: down across from the right, and the back of the hand. */
const at = (p, to, edge) => {
  const z = new THREE.Vector3(...to).normalize(), y = new THREE.Vector3(...edge).addScaledVector(z, -z.dot(new THREE.Vector3(...edge))).normalize().negate(), x = new THREE.Vector3().crossVectors(y, z);
  return { p: new THREE.Vector3(...p), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)) };
};
export const KP = {
  at,
  down: at([-0.2, -0.46, 0.2], [0.1, 0.9, 0.3], [0, -0.3, 1]),
  ready: at([-0.13, -0.148, 0.36], [0.5, 0.72, 0.5], [0.1, -0.5, 0.85]),
  slash: [
    { wind: at([-0.25, -0.02, 0.3], [-0.15, 0.95, 0.15], [0.6, 0, 0.8]), hit: at([-0.075, -0.095, 0.43], [0.2, 0.72, 0.66], [0.75, -0.65, 0.2]), past: at([0.11, -0.2, 0.34], [0.86, 0.3, 0.4], [0.2, -0.85, -0.4]) },
    { wind: at([0.06, -0.09, 0.3], [0.85, 0.45, 0.25], [-0.25, -0.2, 0.95]), hit: at([-0.075, -0.1, 0.42], [0.2, 0.74, 0.64], [-0.85, 0.05, 0.5]), past: at([-0.27, -0.15, 0.34], [-0.45, 0.75, 0.45], [-0.75, -0.55, 0.1]) },
  ],
stab: { wind: at([-0.2, -0.2, 0.22], [0.25, 0.5, 0.83], [0.1, -0.8, 0.5]), hit: at([-0.09, -0.175, 0.47], [0.3, 0.42, 0.86], [0.15, -0.88, 0.4]), past: at([-0.08, -0.17, 0.485], [0.3, 0.38, 0.88], [0.3, -0.88, 0.35]) },
  // the left hand: a loose guard under the view, drawn back as the right one goes out
  left: { down: new THREE.Vector3(0.24, -0.48, 0.2), ready: new THREE.Vector3(0.21, -0.42, 0.24), blow: new THREE.Vector3(0.24, -0.45, 0.18) },
};
const cl = k => (k < 0 ? 0 : k > 1 ? 1 : k), smooth = k => k * k * (3 - 2 * k), out3 = k => 1 - (1 - k) ** 3, in2 = k => k * k;
const mix = (o, a, b, k) => { o.p.copy(a.p).lerp(b.p, k); o.q.copy(a.q).slerp(b.q, k); return o; };
export const poseOut = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), fast: false, blow: 0 });
/* st: { kind: which of KNIVES, t: seconds since the knife was taken, k: the blow — 'slash', 'stab' or '' —, side: which of the two slashes,
   ms: since the press }; o (poseOut) is filled; fast: the arm is in the blow, no smoothing over it */
export function bladePose(st, o) {
  const B = st.k && KNIVES[st.kind][st.k];
  o.fast = false; o.blow = 0;
  if (!B || st.ms >= B.gapMs) return mix(o, KP.down, KP.ready, out3(cl(st.t / 0.28)));
  const S = st.k === 'stab' ? KP.stab : KP.slash[st.side ? 1 : 0], H = B.hitMs, w = H * 0.5, end = H + (st.k === 'stab' ? 130 : 95);
  o.fast = true; o.blow = Math.sin(Math.PI * cl(st.ms / B.gapMs));
  if (st.ms < w) return mix(o, KP.ready, S.wind, out3(cl(st.ms / w)));
  if (st.ms < H) return mix(o, S.wind, S.hit, in2(cl((st.ms - w) / (H - w))));
  if (st.ms < end) return mix(o, S.hit, S.past, out3(cl((st.ms - H) / (end - H))));
  return mix(o, S.past, KP.ready, smooth(cl((st.ms - end) / (B.gapMs - end))));
}
/* How the knife lies in the right fist: its frame (x, the back of it, the blade) in the frame of the hands of viewmodel.js
   at rest. h: the wrist w and the knuckles m, i, k (middle, index, little); the blade comes out over the index finger,
   its edge to the knuckles, the grip where a pistol grip would be */
export function inFist(h, palm) {
  const up = h.i.clone().sub(h.k).normalize(), fw = h.m.clone().sub(h.w).normalize(), y = fw.addScaledVector(up, -fw.dot(up)).normalize().negate(), x = new THREE.Vector3().crossVectors(y, up);
  return new THREE.Matrix4().makeBasis(x, y, up).setPosition(palm.clone().addScaledVector(x, -0.03).addScaledVector(y, -0.012));
}
