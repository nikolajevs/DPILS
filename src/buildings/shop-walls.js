import { pip, rnd } from '../core/util.js';
import { KIND, touch } from './shop-layout.mjs';
import { SHOP } from './shop-material.js';
import { FRONTS, K, Pen, reg } from './shop-things.js';

/* ---------- what hangs on the walls of the shops and over their streets (src/buildings/shop-draw.js) ----------
   A wall over the shelves is painted in the colour of the shop before it, with a line of light under the paint and the
   name of the shop on a long one; where nothing stands before a wall, a poster in a frame hangs on it; over the street
   of a centre posters hang on wires, high enough for a van. Nothing here stops anybody. */
const FRAME = K('#2f3439', SHOP.paint, 0.35), STEEL = K('#c9cdd0', SHOP.metal, 0.32), LED = K('#fffaf0', SHOP.lamp, 0.6), LOW = 2.32, HIGH = 3.06, STEP = 0.5;

/* the walls seen from the room: { x, z: the left end, ux, uz along, vx, vz out of it, L, H: its holes } */
function lines(plan, edges, holes) {
  const out = edges.map(e => ({ x: e.x1, z: e.z1, ux: e.tx, uz: e.tz, vx: -e.nx, vz: -e.nz, L: e.L, H: holes(e) }));
  for (const p of plan.props) if (p.kind === KIND.wall && !p.c && p.ha > 0.6) for (const s of [-1, 1]) { const ux = p.ux * s, uz = p.uz * s, vx = -uz, vz = ux; out.push({ x: p.cx - ux * p.ha + vx * p.hb, z: p.cz - uz * p.ha + vz * p.hb, ux, uz, vx, vz, L: 2 * p.ha, H: [], own: p }); }
  return out;
}
function* dressWalls(B, plan, fy, edges, holes) {
  const shops = plan.zones.filter(z => z.kind === 'shop'), store = plan.zones.find(z => z.kind === 'store'), door = plan.doors[0], things = plan.props.filter(p => !(p.y0 > 2)); let no = 0;
  let work = 0; const pause = n => { work += n; if (work < 24) return false; work = 0; return true; };   // a step of a few milliseconds on a phone, not a whole wall
  for (const l of lines(plan, edges, holes)) {
    const at = (s, d) => [l.x + l.ux * s + l.vx * d, l.z + l.uz * s + l.vz * d], pen = s => { const [cx, cz] = at(s, 0); return new Pen(B, { cx, cz, ux: l.ux, uz: l.uz }, fy, plan.id + ++no); };
    const zone = s => { const [x, z] = at(s, 0.5); return pip(x, z, plan.inner) ? shops.find(z2 => pip(x, z, z2.ring)) || null : undefined; };
    // the paint over the shelves, shop by shop
    if (plan.ceil > HIGH + 0.3) for (let a = 0.02, z = zone(0.3), s = STEP; a < l.L; s += STEP) {
      const end = s >= l.L - 0.02, q = end ? null : zone(Math.min(s + 0.1, l.L - 0.1)); if (!end && q === z) continue; const b = end ? l.L - 0.02 : s;
      if (z && b - a > 0.6) for (const [c, d] of between(a, b, l.H.filter(h => h.y1 > LOW && h.y0 < HIGH))) {
        const p = pen((c + d) / 2), w = (d - c) / 2; p.face(-w, w, LOW, HIGH, 0.012, 1, K(FRONTS[z.trade] || '#2a2f36', SHOP.paint, 0.5)); p.box(-w, w, 0.012, 0.03, LOW - 0.03, LOW, LED, 'fut');
        if (w > 1.9) p.sign('s:' + (reg('s:' + (z.brand || z.trade)) ? z.brand || z.trade : 'sale'), 0, (LOW + HIGH) / 2, 2.6, 0.02, 1, 0.35);
      }
      a = b; z = q; if (end) break; if (pause(6)) yield;
    }
    // the posters (of food and clothes: none in a builders' store)
    for (let s = 1.5; !plan.diy && s < l.L - 1.4;) {
      const [cx, cz] = at(s, 0.5), [ix, iz] = at(s, 0.6), wide = rnd(plan.id + 3, no + Math.round(s * 7)) < 0.6, w = wide ? 1.05 : 0.62, me = { cx, cz, ux: l.ux, uz: l.uz, ha: w + 0.12, hb: 0.42 };
      const back = store && (cx - door.x) * -door.nx + (cz - door.z) * -door.nz > store.v;
      if (back || !pip(ix, iz, plan.inner) || l.H.some(h => h.s1 > s - w - 0.2 && h.s0 < s + w + 0.2) || things.some(q => q !== l.own && touch(me, q, 0))) { s += 0.6; if (pause(1)) yield; continue; }
      const p = pen(s), y = 1.62, r = rnd(plan.id + 5, no), n = wide ? 'ad' : 'light', h = w * reg(n, r).h; p.box(-w - 0.04, w + 0.04, 0, 0.05, y - h - 0.04, y + h + 0.04, FRAME, 'fblrtu'); p.sign(n, 0, y, 2 * w, 0.054, 1, wide ? 0.12 : 0.5, r); s += wide ? 3.6 : 2.4; if (pause(6)) yield;
    }
    yield;
  }
  if (!plan.mall || plan.ceil < 4.6) return;
  for (const l of plan.lanes) for (let i = 0; i + 1 < l.length; i++) {   // over the street, one on either side of it by turns
    const [a, b] = [l[i], l[i + 1]], m = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / m, tz = (b[1] - a[1]) / m;
    for (let s = 10, k = 0; s < m - 8; s += 12, k++) { const o = k % 2 ? 1.75 : -1.75, p = new Pen(B, { cx: a[0] + tx * s - tz * o, cz: a[1] + tz * s + tx * o, ux: -tz, uz: tx }, fy, plan.id + k), n = k % 3 === 2 ? 'ad' : 'light', w = n === 'ad' ? 1.35 : 0.98, r = p.r(1), h = w * reg(n, r).h, y = plan.ceil - 0.55 - h / 2; if (!pip(p.p.cx, p.p.cz, plan.inner)) continue; p.box(-w / 2 - 0.02, w / 2 + 0.02, -0.012, 0.012, y - h / 2 - 0.03, y + h / 2 + 0.03, STEEL, 'fblrtu'); for (const e of [-1, 1]) { p.sign(n, 0, y, w, e * 0.016, e, 0.22, r); p.box(e * w * 0.42 - 0.005, e * w * 0.42 + 0.005, -0.005, 0.005, y + h / 2, plan.ceil, STEEL, 'fblr'); } }
    yield;
  }
}
// [a, b] less the holes: [[c, d], …]
function between(a, b, H) { const out = []; let x = a; for (const h of H.slice().sort((p, q) => p.s0 - q.s0)) { if (h.s1 < x || h.s0 > b) continue; if (h.s0 - 0.05 > x + 0.3) out.push([x, h.s0 - 0.05]); x = Math.max(x, h.s1 + 0.05); } if (b > x + 0.3) out.push([x, b]); return out; }

export { dressWalls };
