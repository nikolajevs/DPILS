import * as THREE from 'three';
import { TOUCH } from '../render/device.js';
import { releaseData } from '../render/release.js';
import { pip } from '../core/util.js';
import { KIND } from './shop-layout.mjs';

/* ---- the shops seen from above, for the polish of their floors (shop-material.js) ----
   Two pictures hold the floors of all the shops of the city side by side, each turned to its own lines of lamps, STEP metres
   to a pixel. map: the colour of what stands there and, in alpha, how high it is (TALL metres: 1): a ray mirrored in a
   floor walks over it until it runs into a shelf or a wall. shade: how open the floor is to the light, dark round the
   foot of the things. plan.map: [u, v] of the point under the lamp the coordinates of the hall are counted from. */
const STEP = TOUCH ? 0.36 : 0.18, SIZE = TOUCH ? 1024 : 2048, TALL = 5.2, PAD = 1.2;
const SMAP = { tMap: { value: null }, tShade: { value: null } }, SCALE = 1 / (STEP * SIZE);
const TONE = { [KIND.gondola]: [120, 108, 98], [KIND.fridge]: [172, 170, 166], [KIND.freezer]: [214, 220, 224], [KIND.produce]: [170, 128, 70], [KIND.counter]: [190, 176, 164], [KIND.bakery]: [150, 104, 60], [KIND.wine]: [70, 44, 34], [KIND.shelf]: [160, 146, 130], [KIND.till]: [196, 198, 200], [KIND.self]: [206, 208, 210], [KIND.wall]: [214, 210, 202], [KIND.column]: [216, 216, 214], [KIND.pallet]: [150, 122, 88], [KIND.rack]: [150, 116, 76], [KIND.high]: [156, 122, 84], [KIND.rail]: [104, 98, 100], [KIND.sofa]: [120, 116, 112], [KIND.bed]: [190, 184, 176] };

function mapShops(list) {   // [{ plan, L: { o, la, lb }, look: { wall } }]
  const box = list.map(q => { const { plan, L } = q, r = plan.inner; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < r.length; i += 2) { const x = r[i] - L.o[0], z = r[i + 1] - L.o[2], a = x * L.la[0] + z * L.la[1], b = x * L.lb[0] + z * L.lb[1]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } return { ...q, a0: a0 - PAD, b0: b0 - PAD, w: Math.ceil((a1 - a0 + 2 * PAD) / STEP), h: Math.ceil((b1 - b0 + 2 * PAD) / STEP) }; }).sort((p, q) => q.h - p.h);
  const map = new Uint8Array(SIZE * SIZE * 4), shade = new Uint8Array(SIZE * SIZE).fill(255); let x = 0, y = 0, row = 0;
  for (const q of box) {
    if (x + q.w > SIZE) { x = 0; y += row; row = 0; } row = Math.max(row, q.h); if (y + q.h > SIZE || q.w > SIZE) { console.warn('shops: no room on the map of the floors for', q.plan.a); q.plan.map = null; continue; }
    const { plan, L, look } = q, X = x, Y = y, W = q.w, H = q.h, at = (i, j) => { const a = q.a0 + (i + 0.5) * STEP, b = q.b0 + (j + 0.5) * STEP; return [L.o[0] + L.la[0] * a + L.lb[0] * b, L.o[2] + L.la[1] * a + L.lb[1] * b]; }; x += W;
    plan.map = [(X - q.a0 / STEP) / SIZE, (Y - q.b0 / STEP) / SIZE]; const occ = new Float32Array(W * H), wall = look.wall;
    // what is not floor is wall, asked for on every second pixel
    for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) if (!pip(...at(i + 0.5, j + 0.5), plan.inner)) for (const [u, v] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) if (u < W && v < H) { const k = 4 * ((Y + v) * SIZE + X + u); map[k] = wall[0]; map[k + 1] = wall[1]; map[k + 2] = wall[2]; map[k + 3] = 255; occ[v * W + u] = 0.75; }
    for (const p of plan.props) {
      if (p.y0 > 2) continue; const c = TONE[p.kind] || [128, 122, 116], dx = p.cx - L.o[0], dz = p.cz - L.o[2], a = dx * L.la[0] + dz * L.la[1], b = dx * L.lb[0] + dz * L.lb[1], ua = p.ux * L.la[0] + p.uz * L.la[1], ub = p.ux * L.lb[0] + p.uz * L.lb[1], ra = Math.abs(ua) * p.ha + Math.abs(ub) * p.hb, rb = Math.abs(ub) * p.ha + Math.abs(ua) * p.hb, E = STEP * 0.4;
      for (let j = Math.max(0, Math.floor((b - rb - q.b0) / STEP) - 1); j <= Math.min(H - 1, Math.ceil((b + rb - q.b0) / STEP)); j++) for (let i = Math.max(0, Math.floor((a - ra - q.a0) / STEP) - 1); i <= Math.min(W - 1, Math.ceil((a + ra - q.a0) / STEP)); i++) {
        const da = q.a0 + (i + 0.5) * STEP - a, db = q.b0 + (j + 0.5) * STEP - b; if (Math.abs(da * ua + db * ub) > p.ha + E || Math.abs(da * -ub + db * ua) > p.hb + E) continue;
        const k = 4 * ((Y + j) * SIZE + X + i), v = 0.86 + 0.28 * (((i * 7919 + j * 104729) % 97) / 97); for (let n = 0; n < 3; n++) map[k + n] = Math.min(255, c[n] * v); map[k + 3] = Math.round(Math.min(1, p.ht / TALL) * 255); occ[j * W + i] = 1;
      }
    }
    for (let k = 0; k < 2; k++) blur(occ, W, H, Math.max(1, Math.round(0.3 / STEP))); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) shade[(Y + j) * SIZE + X + i] = 255 * (1 - Math.min(1, occ[j * W + i]));
  }
  const tex = (d, f) => { const t = new THREE.DataTexture(d, SIZE, SIZE, f); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return releaseData(t); };
  SMAP.tMap.value = tex(map, THREE.RGBAFormat); SMAP.tShade.value = tex(shade, THREE.RedFormat);
}
function blur(d, W, H, r) {   // the mean over 2r + 1 pixels, along and across
  const line = new Float32Array(Math.max(W, H)), run = (o, n, st) => { let s = 0; for (let i = -r; i <= r; i++) s += d[o + Math.max(0, Math.min(n - 1, i)) * st]; for (let i = 0; i < n; i++) { line[i] = s / (2 * r + 1); s += d[o + Math.min(n - 1, i + r + 1) * st] - d[o + Math.max(0, i - r) * st]; } for (let i = 0; i < n; i++) d[o + i * st] = line[i]; };
  for (let j = 0; j < H; j++) run(j * W, W, 1); for (let i = 0; i < W; i++) run(i, H, W);
}

export { SCALE, SMAP, TALL, mapShops };
