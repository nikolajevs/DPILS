import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { bbox, hb, offsetRing, pip, triangulate } from '../core/util.js';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { scene } from '../render/renderer.js';
import { M_ASPH } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { openShop, record } from './fuel.js';
import { fuelMaterial } from './fuel-material.js';
import { Pen, level } from './fuel-mesh.js';
import { depoInside } from './depo-plan.mjs';
import { ksInside } from './ksenukai-plan.mjs';
import { FLAGS, LOOKS, P } from './service-looks.js';
import { hall, stand } from './service-parts.js';
import { SERVICE_DROP, serviceWorld, services } from './service-plan.mjs';
import { room, roomLod } from './service-room.js';
import { serviceSigns } from './service-signs.js';
import { spwFlag } from './speedway.js';
import { standPost } from '../world/street-posts.js';

/* ---------- the car services ----------
   What stands where: service-plan.mjs, the same for the page and the game server; how it looks: service-looks.js and
   service-parts.js; the insides: service-room.js; the names: service-signs.js. The kit is that of the filling stations
   (fuel.js). Every hall is hollow: its gates and its doors stand open to a body, a car and a bullet; a car that stops in a
   bay is mended (server/repair.mjs, src/game/vehicles.js). */
// a house of the cadastre that a service stands for (by its number in citydata.js)
const serviceDrops = id => SERVICE_DROP.has(id);
let PLOTS = null;   // where no tree grows and no car is parked
function serviceNoTree(x, z) {
  if (depoInside(x, z) || ksInside(x, z)) return true;   // the stores Depo and K SENUKAI and their yards (depo-plan.mjs, ksenukai-plan.mjs)
  PLOTS ||= services().flatMap(T => [T.plot, ...T.halls.map(p => offsetRing(Float32Array.from(p.outer), 1.8))]).map(r => ({ r, bb: bbox(r) }));
  for (const P of PLOTS) if (x >= P.bb[0] && x <= P.bb[2] && z >= P.bb[1] && z <= P.bb[3] && pip(x, z, P.r)) return true; return false;
}

/* Boards on a house that stays as the cadastre has it: the shop of tyres in the street before its workshop (18. novembra 133).
   The wall from left to right as one stands before it, the level of the ground there; [the name, its middle, y of the
   middle, the height, options]; panels: the sheets behind them, [from, to, colour] */
const BOARDS = [{ wall: [549, 684.2, 562.3, 670.1], y: [3.25, 3.95], panels: [[2.2, 7.3, '#f0c419'], [7.3, 12.7, '#1d3a86'], [12.7, 18, '#eef0ef']], signs: [['riepu', 4.75, 3.6, 0.46, { tint: '#1d2b5a', glow: 0.3 }], ['michelin', 10, 3.6, 0.6, { glow: 0.5 }], ['salons', 15.35, 3.6, 0.5, { tint: '#c3202a', glow: 0.5 }]] }];

function lmServices(K0) {
  const mat = fuelMaterial(serviceSigns(), false), world = serviceWorld(TERR.on ? terrainH : () => 0), B = new GB(true), FAR = new GB(true), asph = new GB(false);
  for (const o of world.solids) {
    record({ ring: Float32Array.from(o.ring), bb: o.bb, kind: 5, top: o.ht, y: o.y, base: 0, prop: true }); const e = Math.max(0.005, o.ha - o.hb);
    wallSegment(o.cx - o.ux * e, o.cz - o.uz * e, o.cx + o.ux * e, o.cz + o.uz * e, o.hb, o.y); if (o.k === 'tyrepile') topSet(o.ring, o.y);
  }
  STATE.GBC = null;
  for (const { plot } of world.services) {
    const t0 = triangulate([Float32Array.from(plot)]), { flat, tris } = TERR.on ? subTris(t0.flat, t0.tris, 0.25) : t0, v = asph.v, col = hb('#605f5e'); asph.ensure(flat.length / 2);
    for (let i = 0; i < flat.length; i += 2) asph.vert(flat[i], 0, flat[i + 1], 0, 1, 0, col); for (let i = 0; i < tris.length; i += 3) asph.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
  }
  for (const { S, halls, stands } of world.services) {
    for (const p of halls) { openShop(p, { shop: { wall: [LOOKS[p.key].tint] } }); level(p.floor, () => hall(B, FAR, p, (x, y, z) => addLight(x, y, z, 2))); room(p, mat); }
    for (const o of stands) level(o.base, () => {
      if (o.k === 'flag') standPost(o.cx, o.cz, { kind: 'flag', h: o.ht, r: 0.08 }, P => { stand(P.of(mat, true), o, S); spwFlag(P.plain, o.cx, o.cz, 7.9, [0.94, 0.34], FLAGS[S.k]); });
      else if (o.k === 'board') standPost(o.cx, o.cz, { kind: 'plate', h: o.ht, r: 0.06, legs: [-0.9, 0.9].map(e => [o.cx + o.ux * o.ha * e, o.cz + o.uz * o.ha * e]) }, P => stand(P.of(mat, true), o, S));
      else stand(B, o, S);
    });
  }
  for (const { wall: [x1, z1, x2, z2], y: [y0, y1], panels, signs } of BOARDS) {
    const l = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / l, uz = (z2 - z1) / l, W = new Pen(B, x1, z1, ux, uz, -uz, ux);
    level(Math.max(terrainH(x1, z1), terrainH(x2, z2)), () => { for (const [a, b, c] of panels) W.box(a, b, 0, 0.06, y0, y1, P(c, 0.4, 0.1), 'blrtd'); for (const [name, s, y, h, o] of signs) W.sign('s_' + name, s, y - h / 2, y + h / 2, 0.06, 1, o); });
  }
  STATE.GBC = null; const g = asph.mesh(M_ASPH); if (g) { g.renderOrder = -37.4; g.frustumCulled = false; g.receiveShadow = true; scene.add(g); }
  const m = B.mesh(mat); m.name = 'car services'; m.castShadow = m.receiveShadow = true; scene.add(m);
  const f = FAR.mesh(mat); if (f) { f.name = 'car services far glass'; f.receiveShadow = true; f.userData.noProbe = true; scene.add(f); }
}

export { lmServices, roomLod as serviceLod, serviceDrops, serviceNoTree };
