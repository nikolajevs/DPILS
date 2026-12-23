import * as THREE from 'three';

/* ---------- the bones of a figure in one pass ----------
   In a fight three nodes of five that the frame walked through were bones: 66–98 in a figure, seventeen figures in view
   (counted 2026-12-23, a server full of bots at the station). They were walked for the screen and for every shadow map,
   though nothing is drawn on them, and their world matrices were worked out up to four times a frame: before the arms
   reach for the gun, for every turn of an arm (a turn of the upper arm took the 23 bones under it along, fingers and
   all), and once more by the render.

   figureBones(root) keeps the bones under root as a list, a parent before its children, and works them out in one loop:
     pose()          all of them, from what the clips and the turns have set; the group the figure stands in must be in
                     its place already (mp.js puts it there first);
     touch()         a bone will be turned past this list: work them all out again for the render;
     limb(a, b, c)   [a, b, c] for reach (ik.js): only the joints down to c are followed while the arm bends, tip() then
                     brings the rest of the limb (the fingers) after them, once.
   The render finds them done and takes them as they are, unless the figure was moved or touched since.
   Bones that carry nothing are hidden: whatever looks for things to draw passes them by at the first one. show(o) opens
   the way to something hung on a bone later.
   The angles of a bone (o.rotation) do not follow its turn (o.quaternion) any more: three worked them out anew at every
   turn, two arc tangents and an arc sine each, and nothing but the flinch reads them (nod, avatar.js). */
const drawn = o => o.isMesh || o.isLight || o.isSprite || o.isLine || o.isPoints;
const holds = o => o.isBone || o.children.some(holds);
const none = () => {};
function bare(o) { let b = !drawn(o); for (const c of o.children) b = bare(c) && b; if (o.isBone) o.visible = !b; return b; }

function figureBones(root) {
  const list = [], up = [], end = [], side = [];   // the nodes; the place of each one's parent in the list; where what hangs below it ends; what is no bone and leads to none (the meshes)
  (function walk(o, p) { const i = list.length; list.push(o); up.push(p); for (const c of o.children) if (holds(c)) walk(c, i); else side.push(c); end[i] = list.length; })(root, -1);
  bare(root); for (const o of list) o.quaternion._onChange(none);
  const n = list.length, T = list.map(o => o.position), Q = list.map(o => o.quaternion), S = list.map(o => o.scale), W = list.map(o => o.matrixWorld.elements), seen = new Float64Array(16);
  let done = false;
  // the world matrices of the nodes from i to k: Matrix4.compose and the product with the parent's in one, the last row left out (0, 0, 0, 1)
  function place(i, k) {
    for (; i < k; i++) {
      const w = W[i], a = i ? W[up[i]] : root.parent.matrixWorld.elements, t = T[i], q = Q[i], s = S[i];
      const x = q.x, y = q.y, z = q.z, v = q.w, x2 = x + x, y2 = y + y, z2 = z + z, sx = s.x, sy = s.y, sz = s.z, tx = t.x, ty = t.y, tz = t.z;
      const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, vx = v * x2, vy = v * y2, vz = v * z2;
      const l0 = (1 - (yy + zz)) * sx, l1 = (xy + vz) * sx, l2 = (xz - vy) * sx, l4 = (xy - vz) * sy, l5 = (1 - (xx + zz)) * sy, l6 = (yz + vx) * sy, l8 = (xz + vy) * sz, l9 = (yz - vx) * sz, l10 = (1 - (xx + yy)) * sz;
      const a0 = a[0], a1 = a[1], a2 = a[2], a4 = a[4], a5 = a[5], a6 = a[6], a8 = a[8], a9 = a[9], a10 = a[10];
      w[0] = a0 * l0 + a4 * l1 + a8 * l2; w[4] = a0 * l4 + a4 * l5 + a8 * l6; w[8] = a0 * l8 + a4 * l9 + a8 * l10; w[12] = a0 * tx + a4 * ty + a8 * tz + a[12];
      w[1] = a1 * l0 + a5 * l1 + a9 * l2; w[5] = a1 * l4 + a5 * l5 + a9 * l6; w[9] = a1 * l8 + a5 * l9 + a9 * l10; w[13] = a1 * tx + a5 * ty + a9 * tz + a[13];
      w[2] = a2 * l0 + a6 * l1 + a10 * l2; w[6] = a2 * l4 + a6 * l5 + a10 * l6; w[10] = a2 * l8 + a6 * l9 + a10 * l10; w[14] = a2 * tx + a6 * ty + a10 * tz + a[14];
    }
  }
  function all() { place(0, n); seen.set(W[0]); done = true; }
  const moved = () => { const w = W[0]; for (let i = 0; i < 16; i++) if (w[i] !== seen[i]) return true; return false; };
  root.updateMatrixWorld = function () {   // as three walks the scene; what is hidden waits until it is shown
    place(0, 1); if (!done || moved()) all();
    for (const o of side) if (o.visible) o.updateMatrixWorld(true);
  };
  const skeletons = new Set(); root.traverse(o => { if (o.isSkinnedMesh) skeletons.add(o.skeleton); });
  for (const sk of skeletons) flat(sk);
  return {
    pose() { root.parent.updateWorldMatrix(true, false); all(); },
    touch() { done = false; },
    limb(a, b, c) { const i = list.indexOf(a), j = list.indexOf(b), k = list.indexOf(c) + 1; return Object.assign([a, b, c], { after: [() => place(i, k), () => place(j, k)], tip: () => place(k, end[i]) }); },
    hang(o) { side.push(o); },
    show(o) { for (; o && o !== root; o = o.parent) o.visible = true; },
  };
}

/* The matrices of a skeleton for the video card, the same way: the world matrix of each bone times the inverse of its
   bind matrix, without the last row. */
function flat(sk) {
  const n = sk.bones.length, W = sk.bones.map(b => b.matrixWorld.elements), I = sk.boneInverses.map(m => m.elements);
  if (I.some(e => e[3] || e[7] || e[11] || e[15] !== 1)) return;
  sk.update = function () {
    const M = this.boneMatrices;
    for (let i = 0, o = 0; i < n; i++, o += 16) {
      const a = W[i], b = I[i], b0 = b[0], b1 = b[1], b2 = b[2], b4 = b[4], b5 = b[5], b6 = b[6], b8 = b[8], b9 = b[9], b10 = b[10], b12 = b[12], b13 = b[13], b14 = b[14];
      let p = a[0], q = a[4], r = a[8]; M[o] = p * b0 + q * b1 + r * b2; M[o + 4] = p * b4 + q * b5 + r * b6; M[o + 8] = p * b8 + q * b9 + r * b10; M[o + 12] = p * b12 + q * b13 + r * b14 + a[12];
      p = a[1]; q = a[5]; r = a[9]; M[o + 1] = p * b0 + q * b1 + r * b2; M[o + 5] = p * b4 + q * b5 + r * b6; M[o + 9] = p * b8 + q * b9 + r * b10; M[o + 13] = p * b12 + q * b13 + r * b14 + a[13];
      p = a[2]; q = a[6]; r = a[10]; M[o + 2] = p * b0 + q * b1 + r * b2; M[o + 6] = p * b4 + q * b5 + r * b6; M[o + 10] = p * b8 + q * b9 + r * b10; M[o + 14] = p * b12 + q * b13 + r * b14 + a[14];
      M[o + 3] = M[o + 7] = M[o + 11] = 0; M[o + 15] = 1;
    }
    if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
  };
}

/* A thing that is only there at times (a gun not in hand, a whole gun behind its far model) works out no matrices while
   it is hidden: three's walk does it for what is hidden too. */
const { updateMatrixWorld } = THREE.Object3D.prototype;
function whenSeen(o) { o.updateMatrixWorld = function (force) { if (this.visible) updateMatrixWorld.call(this, force); }; return o; }

export { figureBones, whenSeen };
