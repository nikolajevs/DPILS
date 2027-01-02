import { COL } from '../world/data.js';
import { standPost } from '../world/street-posts.js';
import { terrainH } from '../world/terrain.js';
import { wallTopSet } from '../buildings/roofs.js';
import { polyA } from '../core/geometry.js';
import { STUFF, stuffOf } from '../core/stuff.mjs';
import { hb, sh } from '../core/util.js';
import { lmLathe } from './helpers.js';

/* ---------- the small things on the walks of a street with a plan of its own ----------
   Krišjāņa Valdemāra iela (src/landmarks/valdemara.js), Kandavas iela (src/landmarks/kandavas.js), Cietokšņa iela (src/landmarks/cietoksna.js) and Viestura iela (src/landmarks/viestura.js): the road signs, the bins, the
   cabinets of the cables, the flagpoles. A place is (s, d) of the axis of the street { at, mid }: s metres along it, d metres off it. */
const STEEL = hb('#8d9192'), WHITE = hb('#eceae4'), RED = hb('#c3202b'), BLUE = hb('#1f58b0'), BLACK = hb('#22262a'), CONCRETE = hb('#8d8a82'), YELLOW = hb('#e8b92c');
const disc = r => Array.from({ length: 24 }, (_, i) => [r * Math.cos(i * Math.PI / 12), r * Math.sin(i * Math.PI / 12)]), quad = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]], tri = r => [[0, -r], [r * 0.87, r / 2], [-r * 0.87, r / 2]];
const turned = (pts, a) => pts.map(([v, h]) => [v * Math.cos(a) - h * Math.sin(a), v * Math.sin(a) + h * Math.cos(a)]);
const diamond = r => [[0, -r], [r, 0], [0, r], [-r, 0]], ARROW = [[[-0.035, -0.2], [0.035, -0.2], [0.035, 0.06], [-0.035, 0.06]], [[-0.13, 0.05], [0.13, 0.05], [0, 0.2]]];
/* What is on the plate of a sign, from its back to its front: [out of the plate, the shape, the colour]; the first is its edge */
const FACES = {
  no: [[disc(0.32), RED], [quad(0.24, 0.055), WHITE]],                                       // no entry
  yield: [[tri(0.42), RED], [tri(0.27), WHITE]],                                             // the triangle on its point
  one: [[quad(0.31, 0.31), WHITE], [quad(0.29, 0.29), BLUE], [quad(0.045, 0.2), WHITE], [[[-0.15, 0.06], [0.15, 0.06], [0, 0.25]], WHITE]],   // a one-way street
  walk: [[quad(0.31, 0.31), WHITE], [quad(0.29, 0.29), BLUE], [[[-0.22, -0.2], [0.22, -0.2], [0, 0.22]], WHITE], [[[-0.03, -0.14], [0.05, -0.14], [0.035, 0.03], [-0.03, 0.03]], BLACK], [disc(0.035).map(([v, h]) => [v, h + 0.075]), BLACK]],   // a crossing
  main: [[diamond(0.36), WHITE], [diamond(0.27), YELLOW]],                                   // the main road
  keep: [[disc(0.32), WHITE], [disc(0.3), BLUE], ...ARROW.map(p => [turned(p, -2.36), WHITE])],   // keep to the right of it: the arrow points down to the right
  ring: [[disc(0.32), WHITE], [disc(0.3), BLUE], ...[0.5, 2.6, 4.7].flatMap(a => ARROW.map(p => [turned(p.map(([v, h]) => [v * 0.8 - 0.14, h * 0.62]), a), WHITE]))],   // a roundabout: three arrows one after another
  park: [[quad(0.31, 0.31), WHITE], [quad(0.29, 0.29), BLUE], [quad(0.035, 0.2).map(([v, h]) => [v - 0.09, h]), WHITE], [quad(0.09, 0.035).map(([v, h]) => [v, h + 0.165]), WHITE], [quad(0.09, 0.035).map(([v, h]) => [v, h - 0.015]), WHITE], [quad(0.035, 0.125).map(([v, h]) => [v + 0.09, h + 0.075]), WHITE]],
  nostop: [[disc(0.32), RED], [disc(0.26), BLUE], ...[1, -1].map(g => [turned(quad(0.27, 0.035), g * Math.PI / 4), RED])],   // no stopping
  bus: [[quad(0.31, 0.45), WHITE], [quad(0.29, 0.43), BLUE], [quad(0.22, 0.22), WHITE], [quad(0.15, 0.13), BLACK], [quad(0.115, 0.05).map(([v, h]) => [v, h + 0.05]), WHITE]],   // a bus stop
  lanes: [[quad(0.48, 0.31), WHITE], [quad(0.46, 0.29), BLUE], ...[-0.23, 0.23].flatMap(e => ARROW.map(p => [p.map(([v, h]) => [v + e, h * 1.1]), WHITE])), [[[-0.4, -0.02], [-0.24, -0.1], [-0.24, -0.03], [-0.33, 0.03]], WHITE], [[[-0.44, -0.07], [-0.3, 0.02], [-0.42, 0.12]], WHITE]],   // the ways the lanes lead: left and ahead, ahead
  thirty: [[disc(0.32), RED], [disc(0.25), WHITE], ...[0.1, 0, -0.1].map(h => [quad(0.055, 0.016).map(([v, y]) => [v - 0.085, y + h]), BLACK]), [quad(0.016, 0.116).map(([v, y]) => [v - 0.04, y]), BLACK], ...[0.1, -0.1].map(h => [quad(0.06, 0.016).map(([v, y]) => [v + 0.085, y + h]), BLACK]), ...[0.04, 0.13].map(e => [quad(0.016, 0.116).map(([v, y]) => [v + e, y]), BLACK])],   // no faster than 30
  kids: [[tri(0.42).map(([v, h]) => [v, -h]), RED], [tri(0.27).map(([v, h]) => [v, -h]), WHITE], ...[-0.07, 0.06].flatMap(e => [[quad(0.022, 0.07).map(([v, h]) => [v + e, h - 0.03]), BLACK], [disc(0.028).map(([v, h]) => [v + e, h + 0.075]), BLACK]])],   // children
  path: [[disc(0.32), WHITE], [disc(0.3), BLUE], [disc(0.032).map(([v, h]) => [v, h + 0.2]), WHITE], [[[-0.045, 0.02], [0.045, 0.02], [0.03, 0.16], [-0.03, 0.16]], WHITE], ...[-0.11, 0.11].flatMap(e => [[0.075, WHITE], [0.05, BLUE]].map(([r, c]) => [disc(r).map(([v, h]) => [v + e, h - 0.13]), c])), [[[-0.11, -0.14], [-0.11, -0.12], [0.05, -0.035], [0.05, -0.055]], WHITE], [[[0.1, -0.13], [0.12, -0.13], [0.06, -0.03], [0.04, -0.03]], WHITE]],   // a way for walkers and bicycles
  rail: [[tri(0.42).map(([v, h]) => [v, -h]), RED], [tri(0.27).map(([v, h]) => [v, -h]), WHITE], ...[-0.1, 0, 0.1].map(e => [quad(0.016, 0.07).map(([v, h]) => [v + e, h - 0.06]), BLACK]), ...[-0.03, -0.1].map(h => [quad(0.135, 0.014).map(([v, y]) => [v, y + h]), BLACK])],   // a level crossing with a barrier
  stop: [[disc(0.36).filter((_, i) => i % 3 === 1), RED], [quad(0.24, 0.07), WHITE]],
};
function streetThings(G, { at, mid }) {
  // a box standing on the ground, its long side along the street: the middle, half its sides along and across, from y0 to y1
  function box(s, d, a, b, y0, y1, col) {
    const p = (u, v, y) => { const q = at(s + u, d + v); return [q[0], y, q[1]]; }, [, , ux, uz] = mid(s), was = G.stuff; G.stuff = was || stuffOf(col, 2 * a, 2 * b, y1 - y0);
    for (const w of [-1, 1]) {
      polyA(G, [p(-a, w * b, y0), p(a, w * b, y0), p(a, w * b, y1), p(-a, w * b, y1)], col, -uz * w, 0, ux * w);
      polyA(G, [p(w * a, -b, y0), p(w * a, b, y0), p(w * a, b, y1), p(w * a, -b, y1)], sh(col, 0.94), ux * w, 0, uz * w);
    }
    polyA(G, [p(-a, -b, y1), p(a, -b, y1), p(a, b, y1), p(-a, b, y1)], sh(col, 1.07), 0, 1, 0); G.stuff = was;
  }
  /* A post with the signs of whats (one name or several, from the top down). look: where their faces look, degrees from the north; their backs are grey */
  function sign(s, d, whats, look) {
    const [x, z] = at(s, d), W = [whats].flat(), H = 2.75 + 0.75 * (W.length - 1), a = look * Math.PI / 180, nx = Math.sin(a), nz = -Math.cos(a);
    standPost(x, z, { kind: 'plate', h: H }, ({ plain: G }) => { lmLathe(G, x, z, 0, [[0.035, 0], [0.035, H], [0, H]], 8, STEEL); G.stuff = STUFF.paint; W.forEach((what, k) => {
        const y0 = H - 0.36 - 0.75 * k;
        // a flat shape o before the post, [to the right of the one who reads it, up]; n −1 the back
        const face = (o, pts, col, n = 1) => { const P = pts.map(([v, h]) => [x + nx * o + nz * v, y0 + h, z + nz * o - nx * v]); for (let i = 1; i + 1 < P.length; i++) polyA(G, [P[0], P[i], P[i + 1]], col, nx * n, 0, nz * n); };
        const F = FACES[what]; face(0.045, F[0][0], sh(STEEL, 0.8), -1); F.forEach(([pts, col], i) => face(0.055 + 0.005 * i, pts, col));
      }); G.stuff = 0; });
    }
    const cabinet = (s, d, w, h) => { G.stuff = STUFF.paint; box(s, d, w, 0.22, 0, h, hb('#7b807f')); box(s, d, w + 0.04, 0.26, h, h + 0.05, hb('#5f6463')); G.stuff = STUFF.stone; };
    const bin = (s, d) => { box(s, d, 0.26, 0.26, 0, 0.62, CONCRETE); box(s, d, 0.2, 0.2, 0.62, 0.63, BLACK); };
    const flagpole = (s, d, cloth = null) => { const [x, z] = at(s, d); standPost(x, z, { kind: 'flag', h: 8.55, r: 0.12 }, ({ plain: P }) => { lmLathe(P, x, z, 0, [[0.16, 0], [0.16, 0.25], [0.06, 0.3], [0.04, 8.4], [0.06, 8.45], [0, 8.55]], 10, WHITE); cloth?.(P, x, z); }); };
    // a flag on its pole, hanging in a light wind: three pieces of cloth, each turned a little from the one before
    const flag = (s, d, c) => flagpole(s, d, (G, x, z) => {
      const col = hb(c); let px = x, pz = z, top = 8.3;
      for (let i = 0; i < 3; i++) {
        const a = 0.5 + 0.55 * i, qx = px + 0.5 * Math.cos(a), qz = pz + 0.5 * Math.sin(a), y = top - 0.16;
        for (const n of [1, -1]) polyA(G, [[px, top, pz], [qx, y, qz], [qx, y - 1, qz], [px, top - 1, pz]], i % 2 ? sh(col, 0.9) : col, -Math.sin(a) * n, 0, Math.cos(a) * n);
        px = qx; pz = qz; top = y;
      }
  });
  return { box, sign, cabinet, bin, flagpole, flag };
}
// what of it stops a body: walls from (ax, az) to (bx, bz), half their thickness, their height
function solidThings(L) { for (const [ax, az, bx, bz, r, h] of L) { const k = COL.s.length / 6; COL.add(ax, az, bx, bz, r, 0); wallTopSet(k, k + 1, terrainH((ax + bx) / 2, (az + bz) / 2) + h); } }

export { BLACK, CONCRETE, WHITE, solidThings, streetThings };
