import { wallSegment } from '../buildings/roofs.js';
import { box, polyA } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { hb, sh } from '../core/util.js';
import { GUARD_RAILS, RAIL_RADIUS, guardRailPosts } from '../world/guard-rails.mjs';
import { bridgeY, terrainH } from '../world/terrain.js';

// W-beam section in metres toward the road and above grade.
const W = [[0.12, 0.53], [0.19, 0.61], [0.14, 0.695], [0.19, 0.78], [0.12, 0.86]];
const STEEL = hb('#b4bbbe'), POST = hb('#858d92'), BRACKET = hb('#626b70');
const RED = hb('#ef392a'), WHITE = hb('#fcfaf0');

function beam(G, a, b, nx, nz) {
  for (let k = 1; k < W.length; k++) {
    const face = [a[k - 1], b[k - 1], b[k], a[k]];
    polyA(G, face, k % 2 ? sh(STEEL, 0.86) : STEEL, nx, 0, nz);
    polyA(G, face, sh(STEEL, 0.7), -nx, 0, -nz);
  }
}

// Roll the end of the sheet back around the last post, flattening the folds on the bend.
function terminal(G, section, x, z, y, nx, nz, tx, tz) {
  let prev = section;
  for (let i = 1; i <= 8; i++) {
    const angle = Math.PI * i / 8, c = Math.cos(angle), s = Math.sin(angle);
    const dx = nx * c + tx * s, dz = nz * c + tz * s;
    const next = W.map(([d, h]) => {
      const r = 0.16 + (d - 0.16) * Math.max(0, 1 - i / 3);
      return [x + dx * r, y + h, z + dz * r];
    });
    beam(G, prev, next, dx, dz);
    prev = next;
  }
}

function lmGuardRails(K) {
  const G = K.plain, saved = STATE.GBC;
  STATE.GBC = (x, y, z) => -terrainH(x, z);   // absolute heights, including the collision tops
  try {
    for (const rail of GUARD_RAILS) {
      const posts = guardRailPosts(rail), last = posts.length - 1;
      const ground = posts.map(([x, z]) => terrainH(x, z) + (rail.deck ? bridgeY(x, z) : 0));
      let prev, prevY;
      for (let i = 0; i <= last; i++) {
        const [x, z] = posts[i], a = Math.max(0, i - 1), b = Math.min(last, i + 1);
        // Share one section at every joint. The beam follows the grade without kinks at bumps in the paving.
        const dx = posts[b][0] - posts[a][0], dz = posts[b][1] - posts[a][1], len = Math.hypot(dx, dz);
        const tx = dx / len, tz = dz / len, nx = -tz * rail.f, nz = tx * rail.f;
        const y = (ground[a] + 2 * ground[i] + ground[b]) / 4;
        const section = W.map(([d, h]) => [x + nx * d, y + h, z + nz * d]);
        if (i) {
          beam(G, prev, section, nx, nz);
          wallSegment(...posts[i - 1], x, z, RAIL_RADIUS, Math.max(prevY, y) + W[W.length - 1][1]);
        }
        // The bracket connects the post to the central fold, with its bolt facing traffic.
        box(G, x, z, tx, tz, 0.055, 0.06, ground[i] - 0.08, y + 0.8, POST);
        box(G, x + nx * 0.1, z + nz * 0.1, tx, tz, 0.052, 0.055, y + 0.65, y + 0.74, BRACKET);
        box(G, x + nx * 0.16, z + nz * 0.16, tx, tz, 0.018, 0.012, y + 0.677, y + 0.713, STEEL);
        const end = i === 0 || i === last;
        if (end) terminal(G, section, x, z, y, nx, nz, i ? tx : -tx, i ? tz : -tz);
        if (end || (i % 5 === 0 && last - i > 2)) {
          // A marker on the cap. A driver sees red on the right, white on the left.
          box(G, x, z, tx, tz, 0.045, 0.055, y + 0.79, y + 0.98, BRACKET);
          for (const side of [-1, 1]) {
            const point = (d, h) => [x + nx * d + tx * side * 0.046, y + h, z + nz * d + tz * side * 0.046];
            polyA(G, [point(-0.044, 0.865), point(0.044, 0.865), point(0.044, 0.97), point(-0.044, 0.97)],
              side === rail.f ? RED : WHITE, side * tx, 0, side * tz);
          }
        }
        prev = section;
        prevY = y;
      }
    }
  } finally { STATE.GBC = saved; }
}

export { GUARD_RAILS, lmGuardRails };
