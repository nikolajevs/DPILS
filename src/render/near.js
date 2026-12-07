import * as THREE from 'three';
import { LITE } from './device.js';

/* ---------- drawn only near, on a touch screen and on the built-in Intel graphics ----------
   A phone draws the city at one pixel per CSS pixel, a few hundred across: a lane line 400 m off is a quarter of a
   pixel, a lamp post a third. Yet they went out to the haze (2.4 km at «низкая») — in the middle of the city the street
   markings were ≈ 400 thousand triangles of a frame and the lamps ≈ 230 thousand, of the 3.5–4.5 million a phone was
   given (measured in phone emulation, 740×360, 2026-12-06). The built-in Intel graphics of a laptop draw at «низкая»
   too, at 0.75 of a pixel, and their frame is bound by the vertices as a phone's (LITE, src/render/device.js). There
   such pieces are drawn only as far as the detail of the houses (GFX.det, «Детали домов» in the «Графика» tab) times
   their own factor k:
   - the street markings (their material says userData.nearOnly: k; registered when the big meshes are cut into
     tiles, src/render/chunks.js — finer tiles there);
   - the lamp posts by their tiles (src/world/lamps.js; the halos of the night stay: two triangles a lamp, and the
     lights of a far street are what the eye looks for at night).
   nearLod runs with the other distances (updateLod, src/render/post.js): the distance from the eye to the box of the
   piece across the ground, height counting half as for the tiles of the houses. A computer with a video card of its own
   registers nothing. */
const NEAR = [];   // { o, b: its box in the world (x0, z0, x1, z1), k }
const BOX = new THREE.Box3();
function nearOnly(o, k = 1, box = null) {
  if (!LITE) return;
  if (!box) {
    const g = o.geometry; if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    o.updateMatrixWorld(); box = BOX.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
  }
  NEAR.push({ o, b: [box.min.x, box.min.z, box.max.x, box.max.z], k });
}
function nearLod(x, z, y, det) {
  for (const n of NEAR) {
    const b = n.b, dx = Math.max(b[0] - x, 0, x - b[2]), dz = Math.max(b[1] - z, 0, z - b[3]);
    const v = Math.hypot(dx, dz, y * 0.5) < det * n.k;
    if (n.o.visible !== v) n.o.visible = v;
  }
}

export { NEAR, nearLod, nearOnly };
