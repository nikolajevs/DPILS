import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { LITE } from '../render/device.js';
import { scene } from '../render/renderer.js';
import { wallBottomSet } from '../buildings/roofs.js';
import { POLE_KINDS } from './pole-fall.mjs';
import { addPole, rangeFall } from './poles.js';
import { lampDark, lightCount } from './lamp-light.js';
import { terrainH } from './terrain.js';

/* ---------- what stands on one leg by the streets and in the yards, and falls when a car strikes it ----------
   The road signs, the lamps of the parks, the shores and the yards, the flagpoles, the signals of the railway. The street
   lamps, the traffic lights, the signs of the stops and of the car parks have drawings of their own (lamps.js,
   signals.js, src/transit/stops.js, src/landmarks/parking.js); the poles of the tram wires stand (tram-wires.js).

   The landmarks draw into one builder over the whole city, and its mesh goes into the batches, which let its arrays go:
   nothing in it can be turned any more. So what can be knocked down is drawn into builders of its own, by tiles of TILE
   metres, and standPost remembers which vertices it took: struck, they turn about its foot (rangeFall, poles.js). The
   materials are those of the landmarks, so a post looks as it did. The meshes are made when all the builders of the city
   are done (postMeshes, from src/main.js), are marked userData.moves (batch.js and static-world.js leave them alone) and
   are drawn as far as postsLod says. */
const TILE = 500, TILES = new Map(), STAT = { posts: 0, tiles: 0, meshes: 0, triangles: 0 };
// what a post is drawn into: plain and globe as in the K of the landmarks, of(material) — a builder for another material
class Tile {
  constructor(i, j) { this.x0 = i * TILE; this.z0 = j * TILE; this.parts = new Map(); this.seen = []; }
  of(mat, tex = false) { let p = this.parts.get(mat); if (!p) this.parts.set(mat, p = { mat, b: new GB(tex), mesh: null, was: 0 }); return p.b; }
  get plain() { return this.of('plain'); }
  get globe() { return this.of('globe'); }
}
function tileAt(x, z) {
  const i = Math.floor(x / TILE), j = Math.floor(z / TILE), key = i + ',' + j;
  let t = TILES.get(key); if (!t) TILES.set(key, t = new Tile(i, j)); return t;
}
// the vertices that draw(T) adds to the builders of the tile T: [{ p: its part, v0, v1 }]
function taken(T, draw) {
  for (const p of T.parts.values()) p.was = p.b.v;
  draw(T); const got = []; for (const p of T.parts.values()) { if (p.b.v > (p.was || 0)) got.push({ p, v0: p.was || 0, v1: p.b.v }); p.was = 0; } return got;
}
const inMeshes = got => got.filter(q => q.p.mesh).map(q => ({ geo: q.p.mesh.geometry, v0: q.v0, v1: q.v1, nrm: true, glass: q.p.mat === 'globe' }));

/* A post at (x, z), drawn by draw(P) (P: a Tile — P.plain, P.globe, P.of(material)); the lights that draw adds (addLight) go
   out with it. kind: of POLE_KINDS; h: its height (m); r: the radius a body meets (m); by: the height its foot stands at, as
   the builders take it; gbc: the level it stands on (STATE.GBC while it is drawn; left out: the one there is now); legs:
   [[x, z], …] — a board on several legs, (x, z) its middle; also: () => more parts of it for rangeFall, drawn elsewhere
   (their mesh must say userData.moves) */
function standPost(x, z, { kind, h, r = POLE_KINDS[kind].r, by = 0, gbc = STATE.GBC, legs = null, also = () => [] }, draw) {
  if (STAT.meshes) console.warn('street-posts: a post drawn after postMeshes is not seen', x, z);
  const was = STATE.GBC, l0 = lightCount(); STATE.GBC = gbc; let got, foot;
  try { foot = by + (gbc ? gbc(x, by + 0.06, z) : 0); got = taken(tileAt(x, z), draw); } finally { STATE.GBC = was; }   // 0.06: over the vertices a level buries in the ground
  const l1 = lightCount(), turn = rangeFall(kind, () => [...inMeshes(got), ...also()], x, foot, z, h);
  const id = addPole(x, z, r, { kind, h, set(pose, dark, down) {
    turn.set(pose, dark, down); for (let j = l0; j < l1; j++) lampDark(j, dark);
  } }, legs);
  if (foot > 0.1) for (let k = 0; k < (legs ? legs.length : 1); k++) wallBottomSet(id + k, terrainH(x, z) + foot);
  STAT.posts++;
}

/* All of them into the scene; mats: { plain, globe } — the materials of the landmarks (LMM). Once, after the last builder */
function postMeshes(mats) {
  for (const t of TILES.values()) {
    for (const p of t.parts.values()) {
      const m = p.mesh = p.b.mesh(typeof p.mat === 'string' ? mats[p.mat] : p.mat); if (!m) continue;
      const glow = p.mat === 'globe' || p.mat.isMeshBasicMaterial; m.name = 'posts'; m.castShadow = !glow; m.receiveShadow = true; m.userData.moves = m.userData.noProbe = true;
      STAT.meshes++; STAT.triangles += m.geometry.index.count / 3; scene.add(m); t.seen.push([m, glow ? 2 : 1]);
    }
  }
  STAT.tiles = TILES.size;
}
/* How far they are drawn: a sign of 60 cm is a pixel at 800 m. On a touch screen and the built-in graphics by the distance of the
   details (det), as the street lamps (src/render/near.js); what glows at night twice as far */
const FAR = 900;
function postsLod(x, z, y, det) {
  const far = LITE ? det * 1.6 : FAR;
  for (const t of TILES.values()) {
    const d = Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - TILE), Math.max(t.z0 - z, 0, z - t.z0 - TILE), y * 0.5);
    for (const [m, k] of t.seen) m.visible = d < far * k;
  }
}

export { STAT as POSTS_STAT, postMeshes, postsLod, standPost };
