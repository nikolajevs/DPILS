import { hash } from '../core/hash.mjs';
import { fbm, mkCanvas, pen, valueNoise } from './paint.mjs';

/* ---------- the roof atlas ----------
   4 × 2 tiles of 3 m, 512 px each (≈ 6 mm a pixel, close enough for a body standing on the roof; 256 on a touch
   screen, which draws no relief and could not afford 16 MB more of pictures nor the time to draw them): 0 concrete slabs,
   1 asbestos-cement slate, 2 metal with folded seams, 3 clay pantiles, 4 bitumen shingles, 5 roll roofing, 6 glass,
   7 wooden shingles. Each tile is drawn from a height field in metres — the waves, seams, laps and grain of its
   material, tileable both ways — and gives two pictures:
   – the colour: R the grey albedo (the building's tint colours it), G the occlusion of the crevices (baked from the
     height), B where the weather takes hold: troughs, laps, joints and seams (moss, lichen, rust, dirt: roofMaterial);
   – the relief: RG the tangent-space normal (x along the eave, y up the slope), B the roughness.
   The alpha stays opaque: a canvas keeps its colour premultiplied by it and would eat the data. The pieces of a tile
   (slabs, sheets, panels, tiles, tabs, rolls, panes) lie on whole fractions of it, staggered the same way as the cells
   of ROOF_GLSL (src/render/materials.js), so the shader knows each piece and shades it its own way: the 3 m repeat
   of the atlas then never shows as a grid. Drawn tile by tile, resting between them (≈ 50 ms a tile at 512 px on a
   laptop, ≈ 0.45 s in all). The built-in Intel graphics (LITE, src/render/device.js) take the 256 px of a touch screen:
   their memory is the machine's, and the relief they do not draw either. A phone has it painted by a helper beside the page
   (src/render/atlases.js), so nothing here needs the page.
   Tile coordinates: tu along the eave, tv up the slope, both 0…1 over the 3 m; the canvas row goes down, tv up. */
let S = 512, MASK = S - 1, PX = 3 / S;   // the side of a tile: paintRoofs sets it
const sstep = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
const fr = x => x - Math.floor(x);
const cl01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const TAU = Math.PI * 2;

// 0 concrete: cast slabs a metre wide with their joints filled with bitumen, pores, a few hairline cracks
function concrete(H, A, M, R) {
  const n1 = fbm(S, [4, 16, 64], 101), n2 = valueNoise(S, 128, 103), ck = valueNoise(S, 10, 105), ck2 = valueNoise(S, 5, 107);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, tu = (px + 0.5) / S, g = hash(i * 7 + 11);
    const fx = fr(tu * 3), joint = 1 - sstep(0.007, 0.013, Math.min(fx, 1 - fx));   // metres to the joint
    const crack = (1 - sstep(0.004, 0.016, Math.abs(ck[i] - 0.5))) * sstep(0.62, 0.72, ck2[i]);
    H[i] = (n1[i] - 0.5) * 0.004 + (n2[i] - 0.5) * 0.0012 + (g - 0.5) * 0.0006 - joint * 0.006 - crack * 0.0015;
    A[i] = 0.8 + (n1[i] - 0.5) * 0.16 + (n2[i] - 0.5) * 0.08 + (g - 0.5) * 0.06 - joint * 0.42 - crack * 0.16;
    M[i] = cl01(joint * 0.8 + crack * 0.6 + (0.6 - n1[i]) * 0.5);
    R[i] = 0.93 - joint * 0.3;
  }
}
// 1 asbestos-cement slate (шифер 40/150): 20 waves across the tile, sheets a metre wide and 1.5 m long (3 × 2), the
// lower edge of each lying on the sheet below and its left edge on its neighbour; the troughs carry the water, the dirt
// and the moss, and the top of each sheet, under the lap of the next, stays darker
function slate(H, A, M, R) {
  const fib = valueNoise(S, 256, 111), n1 = fbm(S, [4, 8, 32], 113), n3 = valueNoise(S, 64, 117);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, tu = (px + 0.5) / S, tv = 1 - (py + 0.5) / S, g = hash(i * 7 + 13);
    const c = Math.cos(TAU * tu * 20), trough = 0.5 - 0.5 * c;
    const fy = fr(tv * 2), fx = fr(tu * 3), edge = sstep(0, 0.012, fy), side = sstep(0, 0.012, fx);
    H[i] = 0.019 * c + 0.011 * (1 - fy) * edge + 0.004 * (1 - fx) * side + (fib[i] - 0.5) * 0.001 + (n1[i] - 0.5) * 0.002;
    const under = sstep(0.9, 1, fy);
    A[i] = 0.75 + (n1[i] - 0.5) * 0.14 + (fib[i] - 0.5) * 0.07 + (g - 0.5) * 0.04 + (n3[i] - 0.5) * 0.06 - trough * 0.09 - under * 0.12;
    M[i] = cl01(trough * 0.5 + under * 0.45 + (1 - edge) * 0.2 + (n3[i] - 0.5) * 0.4);
    R[i] = 0.9 + (fib[i] - 0.5) * 0.06;
  }
}
// 2 metal with folded seams (фальцевая кровля): four panels 0.75 m wide between standing seams, flat cross seams every
// metre staggered from one panel to the next, the sheet between them never quite flat (oil canning); rust takes the
// seams first
function metal(H, A, M, R) {
  const oil = fbm(S, [3, 6, 12], 121), br = valueNoise(S, 256, 123), n1 = fbm(S, [4, 16], 125);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, tu = (px + 0.5) / S, tv = 1 - (py + 0.5) / S;
    const sx = tu * 4, col = Math.floor(sx), fx = sx - col, ds = Math.min(fx, 1 - fx) * 0.75;   // metres to the seam
    const seam = 1 - sstep(0.005, 0.011, ds), shd = 1 - sstep(0.011, 0.035, ds);
    const fy = fr(tv * 3 + 0.5 * (col & 1)), dc = Math.min(fy, 1 - fy);
    const cross = 1 - sstep(0.003, 0.008, dc);
    H[i] = 0.02 * seam + 0.005 * shd * shd + 0.003 * cross * (1 - shd) + (oil[i] - 0.5) * 0.005 * (1 - shd) + (br[i] - 0.5) * 0.0003;
    A[i] = 0.84 + (n1[i] - 0.5) * 0.06 + (oil[i] - 0.5) * 0.04 + seam * 0.04 - cross * 0.05;
    M[i] = cl01(shd * 0.5 + (1 - sstep(0.003, 0.06, dc)) * 0.55 + (n1[i] - 0.5) * 0.5);
    R[i] = 0.42 + (br[i] - 0.5) * 0.08 + seam * 0.06;
  }
}
// 3 clay pantiles: 12 columns of 0.25 m and 9 rows of 0.33 m, each tile a barrel lapping its neighbour and lying on the
// row below, every one laid a little crooked; the valleys between the columns carry the dirt and the moss
function clay(H, A, M, R) {
  const n1 = fbm(S, [4, 16, 64], 131), gr = valueNoise(S, 256, 133);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, tu = (px + 0.5) / S, tv = 1 - (py + 0.5) / S;
    const sx = tu * 12, col = Math.floor(sx), fx = sx - col, sy = tv * 9, row = Math.floor(sy), fy = sy - row;
    const j1 = hash(col * 31 + row * 977 + 5) - 0.5, j2 = hash(col * 17 + row * 131 + 9) - 0.5;
    const s = Math.sin(Math.PI * fx), valley = 1 - sstep(0, 0.4, s), under = sstep(0.85, 1, fy);
    H[i] = Math.sqrt(s) * 0.022 + fx * 0.004 + (0.014 + j1 * 0.004) * (1 - fy) * sstep(0, 0.035, fy) + j2 * 0.002 + (gr[i] - 0.5) * 0.0008;
    A[i] = 0.82 + (n1[i] - 0.5) * 0.12 + (gr[i] - 0.5) * 0.08 + j1 * 0.05 - valley * 0.16 - under * 0.14;
    M[i] = cl01(valley * 0.6 + under * 0.5 + (n1[i] - 0.5) * 0.4);
    R[i] = 0.8 + (gr[i] - 0.5) * 0.08;
  }
}
// 4 bitumen shingles: tabs 0.33 m wide in 22 rows of 0.136 m, every other row shifted half a tab, the slots between
// the tabs showing the row below; the mineral granules give the grain
function shingles(H, A, M, R) {
  const n1 = fbm(S, [4, 16], 141);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, tu = (px + 0.5) / S, tv = 1 - (py + 0.5) / S;
    const sy = tv * 22, row = Math.floor(sy), fy = sy - row, sx = tu * 9 + 0.5 * (row & 1), fx = sx - Math.floor(sx);
    const slot = 1 - sstep(0.004, 0.009, Math.min(fx, 1 - fx) / 3), under = sstep(0.85, 1, fy);   // metres to the slot
    const g = hash(i * 13 + 3), g2 = hash((py >> 1) * S + (px >> 1) + 77);   // granules of one and of two pixels
    H[i] = 0.0035 * (1 - fy) * sstep(0, 0.04, fy) - slot * 0.0035 + (g - 0.5) * 0.0007 + (g2 - 0.5) * 0.0006;
    A[i] = 0.78 + (g - 0.5) * 0.22 + (g2 - 0.5) * 0.12 + (n1[i] - 0.5) * 0.08 - slot * 0.38 - under * 0.06;
    M[i] = cl01(slot * 0.5 + under * 0.3 + (n1[i] - 0.5) * 0.5 + 0.2);
    R[i] = 0.95;
  }
}
// 5 roll roofing (рубероид) of the flat roofs: rolls a metre wide laid along v (the long side of the house, see
// flatRoof), each lapping 10 cm over the next with a bead of bitumen pressed out at its edge, wrinkles along the
// rolls, a few blisters, the mineral grit. No end laps: in a 3 m tile they would stand in rows across a big roof
function rolls(H, A, M, R) {
  const n1 = fbm(S, [3, 6, 12], 151), wr = valueNoise(S, 32, 153), bl = valueNoise(S, 8, 155), n2 = valueNoise(S, 128, 157);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, fx = fr((px + 0.5) / S * 3);
    const lapOn = sstep(0.896, 0.904, fx), bead = Math.exp(-(((fx - 0.9) / 0.005) ** 2));   // the next roll lies on fx 0.9…1
    const w = wr[py * S + ((px * 4) & MASK)], blister = sstep(0.8, 0.93, bl[i]), g = hash(i * 7 + 5), b = bead;
    H[i] = 0.004 * lapOn + 0.0025 * b + (w - 0.5) * 0.003 + blister * 0.008 + (g - 0.5) * 0.0006 + (n1[i] - 0.5) * 0.002;
    A[i] = 0.68 + (g - 0.5) * 0.2 + (n1[i] - 0.5) * 0.12 + (n2[i] - 0.5) * 0.06 - b * 0.3 + blister * 0.04;
    M[i] = cl01(b * 0.5 + (0.55 - n1[i]) * 0.8 + (1 - blister) * 0.1);
    R[i] = 0.9 - b * 0.35;
  }
}
// 6 glass in aluminium glazing bars: panes 0.75 × 1.5 m, the dirt on the lower bar of each
function glass(H, A, M, R) {
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, tu = (px + 0.5) / S, tv = 1 - (py + 0.5) / S;
    const fx = fr(tu * 4), fy = fr(tv * 2), bar = 1 - sstep(0.018, 0.026, Math.min(Math.min(fx, 1 - fx) * 0.75, Math.min(fy, 1 - fy) * 1.5));
    H[i] = bar * 0.02;
    A[i] = 0.92 - bar * 0.3;
    M[i] = cl01((1 - sstep(0.02, 0.12, fy * 1.5)) * 0.7 + bar * 0.3);
    R[i] = 0.06 + bar * 0.4;
  }
}
// 7 wooden shingles (гонт): 30 rows of 0.1 m, each a run of shingles 8–16 cm wide with narrow gaps, the grain running
// down the slope, each shingle weathered to its own grey and lying a little crooked
function wood(H, A, M, R) {
  const fib = valueNoise(S, 32, 171), n1 = fbm(S, [4, 16], 173), ROWS = 30;
  const kOf = new Int16Array(ROWS * S), dOf = new Float32Array(ROWS * S), fOf = new Float32Array(ROWS * S);   // per row and column: the shingle, metres to its nearest cut, where across it
  for (let r = 0; r < ROWS; r++) {
    const e = [0]; while (e[e.length - 1] < 3) e.push(e[e.length - 1] + 0.08 + hash(r * 997 + e.length * 13 + 7) * 0.08);
    const k3 = 3 / e[e.length - 1], o = hash(r * 31 + 1) * 3; for (let k = 0; k < e.length; k++) e[k] *= k3;   // the row closes on itself at 3 m
    for (let px = 0; px < S; px++) {
      const x = fr(((px + 0.5) * PX - o) / 3) * 3; let k = 0; while (k < e.length - 2 && x >= e[k + 1]) k++;
      kOf[r * S + px] = k; dOf[r * S + px] = Math.min(x - e[k], e[k + 1] - x); fOf[r * S + px] = (x - e[k]) / (e[k + 1] - e[k]);
    }
  }
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px, tv = 1 - (py + 0.5) / S, sy = tv * ROWS, row = Math.floor(sy), fy = sy - row, q = row * S + px, k = kOf[q];
    const g = hash(row * 1009 + k * 17 + 3), tilt = (hash(row * 1013 + k * 19 + 5) - 0.5) * 0.004 * (fOf[q] - 0.5);
    const f = fib[py * S + ((px * 4) & MASK)], gap = 1 - sstep(0.0015, 0.004, dOf[q]), under = sstep(0.82, 1, fy);
    H[i] = 0.006 * (1 - fy) * sstep(0, 0.05, fy) - gap * 0.005 + (f - 0.5) * 0.0015 + tilt + (n1[i] - 0.5) * 0.001;
    A[i] = 0.74 + (g - 0.5) * 0.24 + (f - 0.5) * 0.14 + (n1[i] - 0.5) * 0.06 - gap * 0.35 - under * 0.15;
    M[i] = cl01(gap * 0.6 + under * 0.4 + (0.5 - g) * 0.5 + (n1[i] - 0.5) * 0.3);
    R[i] = 0.95;
  }
}
const TILES = [concrete, slate, metal, clay, shingles, rolls, glass, wood];

// a box blur of radius r over a tile that wraps both ways (two passes of running sums)
function blurWrap(src, r) {
  const tmp = new Float32Array(S * S), out = new Float32Array(S * S), n = 2 * r + 1;
  for (let y = 0; y < S; y++) {
    let s = 0; for (let k = -r; k <= r; k++) s += src[y * S + (k & MASK)];
    for (let x = 0; x < S; x++) { tmp[y * S + x] = s / n; s += src[y * S + ((x + r + 1) & MASK)] - src[y * S + ((x - r) & MASK)]; }
  }
  for (let x = 0; x < S; x++) {
    let s = 0; for (let k = -r; k <= r; k++) s += tmp[(k & MASK) * S + x];
    for (let y = 0; y < S; y++) { out[y * S + x] = s / n; s += tmp[((y + r + 1) & MASK) * S + x] - tmp[((y - r) & MASK) * S + x]; }
  }
  return out;
}

// size: the side of a tile, pixels; rest: what to wait for between the tiles → the canvases of the colour and of the relief
async function paintRoofs(size, rest) {
  S = size; MASK = S - 1; PX = 3 / S;
  const cv = mkCanvas(S * 4, S * 2), nv = mkCanvas(S * 4, S * 2), g = pen(cv), gn = pen(nv);
  const H = new Float32Array(S * S), A = new Float32Array(S * S), M = new Float32Array(S * S), R = new Float32Array(S * S);
  for (let t = 0; t < TILES.length; t++) {
    TILES[t](H, A, M, R);
    // the occlusion: how far a pixel lies below the average round it, at a joint's width and at a wave's
    const b1 = blurWrap(H, Math.max(1, S >> 7)), b2 = blurWrap(H, Math.max(2, (S * 3) >> 7));
    const ci = g.createImageData(S, S), ni = gn.createImageData(S, S), c = ci.data, nd = ni.data;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const i = py * S + px, k = i * 4, xm = (px - 1) & MASK, xp = (px + 1) & MASK, ym = ((py - 1) & MASK) * S, yp = ((py + 1) & MASK) * S, y0 = py * S;
      // Sobel: the rise of the height per pixel along +u and along the canvas row (−v), made a slope in metres
      const su = (H[ym + xp] + 2 * H[y0 + xp] + H[yp + xp] - H[ym + xm] - 2 * H[y0 + xm] - H[yp + xm]) / 8 / PX;
      const sv = -(H[yp + xm] + 2 * H[yp + px] + H[yp + xp] - H[ym + xm] - 2 * H[ym + px] - H[ym + xp]) / 8 / PX;
      const l = Math.sqrt(su * su + sv * sv + 1), cav = Math.max(0, 0.6 * (b1[i] - H[i]) + 0.4 * (b2[i] - H[i]));
      c[k] = Math.round(cl01(A[i]) * 255); c[k + 1] = Math.round((1 - Math.min(0.5, cav * 30)) * 255); c[k + 2] = Math.round(M[i] * 255); c[k + 3] = 255;
      nd[k] = Math.round((-su / l * 0.5 + 0.5) * 255); nd[k + 1] = Math.round((-sv / l * 0.5 + 0.5) * 255); nd[k + 2] = Math.round(cl01(R[i]) * 255); nd[k + 3] = 255;
    }
    g.putImageData(ci, (t & 3) * S, (t >> 2) * S); gn.putImageData(ni, (t & 3) * S, (t >> 2) * S);
    await rest();
  }
  return [cv, nv];
}

export { paintRoofs };
