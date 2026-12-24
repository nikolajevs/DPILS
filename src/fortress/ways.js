import * as THREE from 'three';
import { FT } from './index.js';
import { fortPhoto } from './textures.js';
import { hook } from '../render/renderer.js';

/* ---- the ways over the works (FORTRESS.ways: OpenStreetMap, with what they are paved with) ----
   Most are no more than trodden: along the crest of the rampart, down into the moats, round the ravelins. They are drawn
   into the grass by its own shader (ground.js) from a map of how far the nearest trail is. The paved ones: paving.js. */
const KIND = 0, SURF = 1, WIDTH = 2, FLAGS = 3, PTS = 4;
const isTrail = w => w[KIND] !== 'steps' && !/[btxa]/.test(w[FLAGS]) && (w[SURF] === 'trail' || (w[SURF] === '' && w[KIND] === 'path'));

/* The map of the trails over the square LAND: 1 on the middle of a trail, 0 from REACH metres on. A cart track is two. */
const REACH = 3.2, CELL = 0.625;
function trailTex(LAND) {
  const W = Math.round(LAND.w / CELL), H = Math.round(LAND.h / CELL), D = new Uint8Array(W * H);
  const line = (p, off) => { for (let i = 0; i + 3 < p.length; i += 2) {
    let ax = p[i], az = p[i + 1]; const l = Math.hypot(p[i + 2] - ax, p[i + 3] - az); if (l < 0.01) continue; const tx = (p[i + 2] - ax) / l, tz = (p[i + 3] - az) / l; ax -= tz * off; az += tx * off; const bx = ax + tx * l, bz = az + tz * l;
    const c = (v, o) => Math.floor((v - o) / CELL), i0 = Math.max(0, c(Math.min(ax, bx) - REACH, LAND.x0)), i1 = Math.min(W - 1, c(Math.max(ax, bx) + REACH, LAND.x0)), j0 = Math.max(0, c(Math.min(az, bz) - REACH, LAND.z0)), j1 = Math.min(H - 1, c(Math.max(az, bz) + REACH, LAND.z0));
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { const x = LAND.x0 + (q + 0.5) * CELL - ax, z = LAND.z0 + (j + 0.5) * CELL - az, t = Math.max(0, Math.min(l, x * tx + z * tz)), v = 255 * (1 - Math.hypot(x - tx * t, z - tz * t) / REACH), k = j * W + q; if (v > D[k]) D[k] = v; }
  } };
  for (const w of FT.ways || []) if (isTrail(w)) { if (w[KIND] === 'track' || w[KIND] === 'street') { line(w[PTS], 0.75); line(w[PTS], -0.75); } else line(w[PTS], 0); }
  const t = new THREE.DataTexture(D, W, H, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

let COB = null;
const cobbles = () => COB || (COB = hook(new THREE.MeshStandardMaterial({ vertexColors: true, ...fortPhoto('fort_cobble'), roughness: 0.9, metalness: 0 }), 'ft-cob'));

export { REACH, cobbles, trailTex };
