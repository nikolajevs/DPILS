import * as THREE from 'three';
import { bench } from './bench.js';
import { band, flatPlain, vband } from '../buildings/walls.js';
import { COL } from '../world/data.js';
import { hook } from '../render/renderer.js';
import { box, lathe } from '../core/geometry.js';
import { area2, hb, offsetRing, reversed } from '../core/util.js';
import { addLight } from '../world/lamp-light.js';
import { RAIL_TOP, railTop } from '../world/tracks.js';
import { standPost } from '../world/street-posts.js';

/* ---- the railway station round its tracks (trains.js, from OpenStreetMap; the main platform is lmStation's, the footbridge
   over the tracks lmStationBridge's) ----
   - the island platforms: low (0.35 m, as the main one), asphalt with a white edge, lamp posts every 30 m and benches;
   - the pedestrian crossings over the tracks: rubber panels between and beside the rails; the level crossings
     (their slabs: src/world/tracks.js): a striped half barrier standing up at each side and a pair of red lamps;
   - the signals, as mapped (which way they face, on which side): the exit signals on 5 m masts with three lamps, red lit;
     the shunting signals low by the track, blue lit. Their lamps are lit day and night;
   - the buffer stops at the ends of the sidings, facing along the track. */
function lmStationYard(K) {
  const S = window.TRAINS && window.TRAINS.S; if (!S) return;
  const G = K.plain, LIT = hook(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.4, 1.4, 1.4), toneMapped: true }), 'yard-lamp');
  const ASPH = hb('#727375'), EDGE = hb('#8c8b87'), WHITE = hb('#e8e6df'), STEEL = hb('#5c6266'), DARK = hb('#2a2d30'), RUBBER = hb('#3a3b3d'), RED = hb('#c8312a'), YEL = hb('#e2c13c');
  const ringOf = a => { let r = Float32Array.from(a); if (area2(r) < 0) r = reversed(r); return r; };
  // the platforms
  for (const a of S.platforms) {
    const r = ringOf(a); flatPlain(G, [r], 0.35, ASPH, false); vband(G, r, 0, 0.35, EDGE);
    const q = offsetRing(r, -0.35); if (q) band(G, r, q, 0.36, WHITE, false);
    // along its long axis: the lamp posts and benches down the middle
    let bx = 0, bz = 0, n = r.length >> 1; for (let i = 0; i < n; i++) { bx += r[2 * i] / n; bz += r[2 * i + 1] / n; }
    let L = 0, ux = 1, uz = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[2 * j] - r[2 * i], dz = r[2 * j + 1] - r[2 * i + 1], l = Math.hypot(dx, dz); if (l > L) { L = l; ux = dx / l; uz = dz / l; } }
    for (let s = -L / 2 + 10; s <= L / 2 - 10; s += 30) { const x = bx + ux * s, z = bz + uz * s;
      standPost(x, z, { kind: 'park', h: 4.2, r: 0.12, by: 0.35 }, ({ plain: G, globe }) => { lathe(G, x, z, 0.35, [[0.09, 0], [0.07, 0.3], [0.05, 4.2]], 6, 0, STEEL); box(G, x + ux * 0.4, z + uz * 0.4, ux, uz, 0.5, 0.12, 4.15, 4.3, DARK);
        box(globe, x + ux * 0.75, z + uz * 0.75, ux, uz, 0.16, 0.08, 4.05, 4.15, WHITE, false); addLight(x + ux * 0.75, 4.0, z + uz * 0.75, 1); });
      bench(x + ux * 8, z + uz * 8, Math.atan2(uz, ux), { length: 1.8, wood: '#8b6446', floor: 0.35 });
    }
  }
  // crossings over the tracks: between and beside the rails, at the height of their heads
  for (const [x, z, dx, dz] of S.crossings) { const y = railTop(x, z, 8) || RAIL_TOP; if (y > 0.1) box(G, x, z, -dz, dx, 1.35, 1.5, y - 0.05, y + 0.02, RUBBER); }   // lower ones lie in the asphalt of a level crossing
  for (const [x, z, dx, dz] of S.level) {
    for (const s of [-1, 1]) { const px = x - dz * s * 4.2 + dx * s * 4.2, pz = z + dx * s * 4.2 + dz * s * 4.2;   // a half barrier standing up on the right of the road
      standPost(px, pz, { kind: 'signal', h: 5.25, r: 0.15 }, ({ plain: G }) => { lathe(G, px, pz, 0, [[0.11, 0], [0.09, 1.1]], 8, 0, WHITE); box(G, px, pz, dx, dz, 0.18, 0.18, 0.9, 1.25, DARK);
      for (let k = 0; k < 8; k++) box(G, px, pz, dx, dz, 0.05, 0.05, 1.25 + k * 0.5, 1.75 + k * 0.5, k % 2 ? WHITE : RED); });
      const lx = px - dz * s * 0.8, lz = pz + dx * s * 0.8; standPost(lx, lz, { kind: 'sign', h: 2.75 }, P => { const G = P.plain, LAMP = P.of(LIT); lathe(G, lx, lz, 0, [[0.06, 0], [0.06, 2.6]], 6, 0, STEEL); box(G, lx, lz, dx, dz, 0.55, 0.05, 2.3, 2.75, DARK);
      for (const o of [-0.3, 0.3]) box(LAMP, lx + dx * o - dz * s * 0.06, lz + dz * o + dx * s * 0.06, dx, dz, 0.1, 0.02, 2.45, 2.6, hb('#ff3a22'), false); }); }
  }
  // the signals: facing the trains they stand for, on the side mapped, 2.4 m off the track
  for (const [x, z, dx, dz, side, kind] of S.signals) {
    const rx = -dz * side, rz = dx * side, px = x + rx * 2.4, pz = z + rz * 2.4, fx = -dx, fz = -dz;   // the face looks back along the track
    if (kind === 0) standPost(px, pz, { kind: 'signal', h: 5.25, r: 0.12 }, P => { const G = P.plain, LAMP = P.of(LIT); lathe(G, px, pz, 0, [[0.12, 0], [0.09, 0.4], [0.07, 5.0]], 8, 0, STEEL); box(G, px, pz, dx, dz, 0.12, 0.3, 3.7, 5.2, DARK);
      for (const [y, c] of [[4.85, hb('#ff2a18')], [4.45, hb('#2c3a30')], [4.05, hb('#3a3424')]]) box(LAMP, px + fx * 0.13, pz + fz * 0.13, dx, dz, 0.01, 0.1, y - 0.1, y + 0.1, c, false);
      box(G, px + fx * 0.06, pz + fz * 0.06, dx, dz, 0.02, 0.4, 3.65, 5.25, hb('#e8e6df')); });
    else standPost(px, pz, { kind: 'stub', h: 1.05, r: 0.18 }, P => { const G = P.plain, LAMP = P.of(LIT); box(G, px, pz, dx, dz, 0.15, 0.2, 0, 0.5, STEEL); box(G, px, pz, dx, dz, 0.12, 0.25, 0.5, 1.05, DARK);
      for (const [y, c] of [[0.88, hb('#3a6cff')], [0.66, hb('#3a3d44')]]) box(LAMP, px + fx * 0.13, pz + fz * 0.13, dx, dz, 0.01, 0.08, y - 0.08, y + 0.08, c, false); });
  }
  // the buffer stops: a steel frame with two buffers, facing along the track, its back at the end of the rails
  for (const [x, z, dx, dz] of S.buffers) { const cx = x - dx * 1.2, cz = z - dz * 1.2;
    box(G, cx, cz, dx, dz, 0.9, 1.3, 0, 1.15, STEEL); box(G, cx - dx * 0.95, cz - dz * 0.95, dx, dz, 0.08, 1.45, 0.75, 1.35, RED);
    for (const s of [-0.85, 0.85]) box(G, cx - dx * 1.15 - dz * s, cz - dz * 1.15 + dx * s, dx, dz, 0.18, 0.2, 0.85, 1.25, YEL);
    COL.add(cx - dz * 1.3, cz + dx * 1.3, cx + dz * 1.3, cz - dx * 1.3, 0.3, 0); }
}

export { lmStationYard };
