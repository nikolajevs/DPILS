import { hash } from '../core/hash.mjs';

/* ---------- what the painted textures are made with ----------
   Noises, canvases, and the maps worked out from a painted height. Shared by the page (src/render/textures.js) and the helper
   that paints the atlases of a phone beside it (src/render/atlas-work.mjs), so nothing here needs the page. */
/* The context of a canvas whose pixels the build reads back (getImageData): drawn by the processor. One drawn by the video
   card answers only when that is through with all it was asked for before, and on a phone the shaders of the city stand
   there in a line (src/render/programs.js): the fortress waited so for each of its textures. */
const READ = { willReadFrequently: true };
const PAGE = typeof document !== 'undefined';
const mkCanvas = (w, h) => { if (!PAGE) return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// the context of an atlas: a helper reads all of its canvases back, the page only those it says (read)
const pen = (cv, read = false) => cv.getContext('2d', read || !PAGE ? READ : undefined);
function valueNoise(size, period, seed) { // tileable smooth noise in [0,1]
  const g = new Float32Array(period * period); for (let i = 0; i < g.length; i++) g[i] = hash(i * 131 + seed * 7919);
  const out = new Float32Array(size * size), k = period / size;
  // where each column lies in the grid, once for all the rows
  const i0 = new Int32Array(size), i1 = new Int32Array(size), S = new Float64Array(size);
  for (let x = 0; x < size; x++) { const f = x * k, i = Math.floor(f), t = f - i; i0[x] = i % period; i1[x] = (i + 1) % period; S[x] = t * t * (3 - 2 * t); }
  for (let y = 0; y < size; y++) {
    const r0 = i0[y] * period, r1 = i1[y] * period, sy = S[y], o = y * size;
    for (let x = 0; x < size; x++) { const a = g[r0 + i0[x]], c = g[r1 + i0[x]], sx = S[x]; out[o + x] = (a + (g[r0 + i1[x]] - a) * sx) * (1 - sy) + (c + (g[r1 + i1[x]] - c) * sx) * sy; }
  }
  return out;
}
function fbm(size, periods, seed) { const out = new Float32Array(size * size); let w = 0; periods.forEach((p, i) => { const n = valueNoise(size, p, seed + i), a = 1 / (i + 1); w += a; for (let k = 0; k < out.length; k++) out[k] += n[k] * a; }); for (let k = 0; k < out.length; k++) out[k] /= w; return out; }
/* Ambient occlusion from the height channel of a PBR atlas: a pixel lower than the average of its neighbourhood sits in
   a joint, a groove or a recess and takes less indirect light. Samples stay inside the cell (the neighbours across a
   cell border are another material, not a crevice). Writes the A channel; the RGB is left as drawn. */
function bakeAO(ctx, W, H, CW, CH) {
  const id = ctx.getImageData(0, 0, W, H), d = id.data, w = 4 * W;
  for (let cy = 0; cy < H; cy += CH) for (let cx = 0; cx < W; cx += CW) {   // cell by cell: none looks over its edge
    const ex = Math.min(W, cx + CW) - 1, ey = Math.min(H, cy + CH) - 1;
    for (let y = cy; y <= ey; y++) {
      const r = y * w + 2, a = Math.max(cy, y - 3) * w + 2, b = Math.min(ey, y + 3) * w + 2, a2 = Math.max(cy, y - 6) * w + 2, b2 = Math.min(ey, y + 6) * w + 2;   // the height: the third number of a pixel
      for (let x = cx; x <= ex; x++) {
        const o = 4 * x, sum = d[r + 4 * Math.max(cx, x - 3)] + d[r + 4 * Math.min(ex, x + 3)] + d[a + o] + d[b + o] + d[r + 4 * Math.max(cx, x - 6)] + d[r + 4 * Math.min(ex, x + 6)] + d[a2 + o] + d[b2 + o];
        d[r + o + 1] = Math.round((1 - Math.min(0.42, Math.max(0, (sum / 8 - d[r + o]) / 255) * 1.9)) * 255);
      }
    }
  }
  ctx.putImageData(id, 0, 0);
}
/* Tangent-space normal map baked from the height channel of a PBR atlas: a Sobel gradient of the height (mortar joints,
   panel seams, plank grooves, frames) plus the micro-grain of the material that the 8-bit height cannot carry — brick
   pores, plaster sand, wood fibres, the brush of the metal sheet. The grain is added in float before the gradient, so it
   survives the quantisation; the mask keeps it off the glass and softens it on painted trim. kindAt(col, row) picks the
   grain of the cell; strength is the slope per unit of height gradient (the old runtime relief was ≈13.5 for the bays,
   ≈10.5 for the series). RGB = n·0.5+0.5 in the wall-uv frame: x along +u, y along +v (up the canvas). */
/* The panes of an atlas: per cell of CW × CH pixels the rectangles of glass between the bars, [x0, y0, x1, y1] from the top
   left of the cell (the glass is what green the mask has). Each breaks on its own (src/game/glass.js). */
function glassPanes(ctx, W, H, CW, CH) {
  const out = [], seen = new Uint8Array(CW * CH), stack = [];
  for (let cy = 0; cy < H; cy += CH) for (let cx = 0; cx < W; cx += CW) {
    const d = ctx.getImageData(cx, cy, CW, CH).data, list = []; seen.fill(0);
    for (let k = 0; k < CW * CH; k++) {
      if (seen[k] || d[4 * k + 1] < 128) continue;
      let x0 = CW, y0 = CH, x1 = 0, y1 = 0; stack.push(k); seen[k] = 1;
      while (stack.length) {
        const q = stack.pop(), x = q % CW, y = (q - x) / CW; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const n of [x > 0 ? q - 1 : -1, x < CW - 1 ? q + 1 : -1, y > 0 ? q - CW : -1, y < CH - 1 ? q + CW : -1]) if (n >= 0 && !seen[n] && d[4 * n + 1] >= 128) { seen[n] = 1; stack.push(n); }
      }
      if (x1 - x0 > 5 && y1 - y0 > 5) list.push([x0, y0, x1 + 1, y1 + 1]);
    }
    out.push(list);
  }
  return out;
}
function bakeNormals(pctx, mctx, W, H, CW, CH, kindAt, strength) {
  const pd = pctx.getImageData(0, 0, W, H).data, md = mctx.getImageData(0, 0, W, H).data;
  const grain = valueNoise(256, 64, 77), fine = valueNoise(256, 128, 91);
  const hf = new Float32Array(W * H), nk = mkCanvas(W, H), n = pen(nk), id = n.createImageData(W, H), d = id.data;
  for (let cy = 0; cy < H; cy += CH) for (let cx = 0; cx < W; cx += CW) {   // cell by cell: one material, and no gradient over its edge
    const kind = kindAt(cx / CW, cy / CH), ex = Math.min(W, cx + CW) - 1, ey = Math.min(H, cy + CH) - 1;
    for (let y = cy; y <= ey; y++) for (let x = cx; x <= ex; x++) {
      const k = y * W + x, o = (y & 255) * 256, t = o + (x & 255);
      let g = 0;
      if (md[k * 4 + 1] < 128) {   // no grain on the glass
        if (kind === 'wood') g = (grain[o + ((x >> 2) & 255)] - 0.5) * 0.07 + (fine[t] - 0.5) * 0.014;   // fibres run along the plank
        else if (kind === 'brick') g = (fine[t] - 0.5) * 0.034 + (grain[t] - 0.5) * 0.014;          // pores and sand
        else if (kind === 'metal') g = (grain[((y >> 1) & 255) * 256 + ((x >> 3) & 255)] - 0.5) * 0.012;                    // a light brush along the sheet
        else g = (fine[t] - 0.5) * 0.022 + (grain[t] - 0.5) * 0.016;                                // plaster / concrete sand
        if (md[k * 4] < 13) g *= 0.35;   // frames, sills and trim are painted smoother than the wall
      }
      hf[k] = pd[k * 4 + 2] / 255 + g;
    }
    for (let y = cy; y <= ey; y++) {
      const r = y * W, a = y > cy ? r - W : r, b = y < ey ? r + W : r;   // the rows: this one, the one over it, the one under it
      for (let x = cx; x <= ex; x++) {
        const x0 = x > cx ? x - 1 : x, x1 = x < ex ? x + 1 : x;
        const sx = (hf[a + x1] + 2 * hf[r + x1] + hf[b + x1] - hf[a + x0] - 2 * hf[r + x0] - hf[b + x0]) / 8;
        const sy = (hf[b + x0] + 2 * hf[b + x] + hf[b + x1] - hf[a + x0] - 2 * hf[a + x] - hf[a + x1]) / 8;
        const nx = -sx * strength, ny = sy * strength, l = 1 / Math.sqrt(nx * nx + ny * ny + 1), k = (r + x) * 4;   // canvas y goes down, texture v goes up
        d[k] = (nx * l * 0.5 + 0.5) * 255; d[k + 1] = (ny * l * 0.5 + 0.5) * 255; d[k + 2] = (l * 0.5 + 0.5) * 255; d[k + 3] = 255;
      }
    }
  }
  n.putImageData(id, 0, 0);
  return nk;
}

export { READ, bakeAO, bakeNormals, fbm, glassPanes, mkCanvas, pen, valueNoise };
