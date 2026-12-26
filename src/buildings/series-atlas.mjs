import { bakeAO, bakeNormals, mkCanvas, pen } from '../render/paint.mjs';
import { BRICK_GREY } from '../render/facade-atlas.mjs';
import { SER } from './series-axes.mjs';

/* The atlas of the standard blocks (src/buildings/series.js says what is in it), painted by the page or by a helper beside
   it (src/render/atlases.js) */
const SER_COLS = 2, SER_ROWS = 16, WX = 512;   // the series and their façades: series-axes.mjs (shared with the plans of houses.mjs)
// Spare cell 31. Share the digits between all the houses so a different
// flat range costs no extra material or draw call.
function entranceAtlas(g) {
  g.save(); g.translate(1024, 15 * 128);
  const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const text = (s, x, y, size, colour) => {
    g.font = 'bold ' + size + 'px Arial, sans-serif'; g.textAlign = 'center';
    g.fillStyle = colour; g.fillText(s, x, y);
  };
  fill('#1d405c', 0, 0, 1024, 128);
  for (let i = 0; i <= 10; i++) text(i === 10 ? '–' : i, 28 + i * 40, 51, 46, '#fffff4');
  text('Dz.', 50, 112, 42, '#fffff4'); text('Nr.', 146, 112, 42, '#fffff4');

  // Brushed metal intercom, speaker, display, keys and contact reader.
  const metal = g.createLinearGradient(464, 0, 520, 0);
  for (const [t, c] of [[0, '#888e90'], [0.2, '#c6c8c0'], [0.75, '#9ca09d'], [1, '#636868']]) metal.addColorStop(t, c);
  fill(metal, 460, 0, 64, 128);
  for (let y = 12; y < 31; y += 4) fill('#272b2c', 477, y, 30, 2);
  fill('#171f21', 471, 35, 42, 17); text('– – –', 492, 47, 10, '#7ff28e');
  for (let i = 0; i < 12; i++) {
    const x = 472 + i % 3 * 14, y = 55 + Math.floor(i / 3) * 11;
    fill('#24292a', x, y, 12, 10); text('123456789*0#'[i], x + 6, y + 8, 8, '#efeee8');
  }
  for (const [r, c] of [[9, '#24292a'], [6, '#d6d6d3'], [4, '#595c5e']]) {
    g.fillStyle = c; g.beginPath(); g.arc(492, 110, r, 0, 2 * Math.PI); g.fill();
  }

  // A glazed notice board with pinned, overlapping sheets.
  fill('#6d7878', 536, 0, 160, 128); fill('#313c41', 541, 6, 150, 116);
  text('PAZIŅOJUMI', 616, 23, 15, '#f3f1e4');
  for (const [x, y, w, h, a, c] of [[549, 32, 49, 69, -0.04, '#fcfaef'], [601, 36, 36, 46, 0.06, '#ecdb9d'],
    [641, 29, 42, 60, 0.03, '#e3ecee'], [578, 67, 55, 45, -0.08, '#d3e1ef'], [644, 87, 30, 26, 0.1, '#f9f8ed']]) {
    g.save(); g.translate(x, y); g.rotate(a);
    fill('#182025', 1, 2, w, h); fill(c, 0, 0, w, h); fill('#873f27', w / 2, 1, 3, 3);
    fill('#444950', 7, 7, w - 14, 3);
    for (let i = 14; i < h - 4; i += 4) fill('#858986', 4, i, w - 8 - (i % 5) * 2, 1);
    g.restore();
  }
  g.restore();
}
/* seed: where the sequence of the landmarks stands (lr, src/landmarks/tiles.js), from which the grains of the panels are
   taken: SER_DRAWS numbers of it */
const SER_DRAWS = Object.values(SER).filter(s => s.wall !== 'brick').reduce((n, s) => n + 1 + 3 * ['A', 'B', 'C'].filter(k => s[k] && s.cells[k] !== undefined).length, 0) * 2000 * 5;
function paintSeries(seed) {
  const lr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const CW = 1024, CH = 128, cv = mkCanvas(CW * SER_COLS, CH * SER_ROWS), mk = mkCanvas(CW * SER_COLS, CH * SER_ROWS), g = pen(cv), m = pen(mk);
  g.fillStyle = '#808080'; g.fillRect(0, 0, cv.width, cv.height); m.fillStyle = '#000'; m.fillRect(0, 0, mk.width, mk.height);
  // the PBR atlas of the series: R roughness, G metalness, B height, A occlusion baked from the height (as in facadeAtlas)
  const pk = mkCanvas(CW * SER_COLS, CH * SER_ROWS), p = pen(pk, true);
  p.fillStyle = 'rgb(230,0,128)'; p.fillRect(0, 0, pk.width, pk.height);
  const kinds = [];   // the wall material of each cell, for the grain of the baked normal map
  /* The windows of each cell for the shader (recess, src/render/wall-grain.js): over every texel along the storey the
     opening that covers it, [left, bottom, right, top] in cells, apart for the lower half of the storey and the upper (the
     landings have two over each other); nothing: right = 0. + 1 to the left: the wall of the cell is of brick */
  const wins = new Float32Array(WX * SER_COLS * SER_ROWS * 2 * 4);
  const opening = (k, x0, y0, x1, y1) => { for (let h = 0; h < 2; h++) if (y0 < (h + 1) / 2 && y1 > h / 2) for (let i = Math.max(0, Math.floor(x0 * WX)); i <= Math.min(WX - 1, Math.floor(x1 * WX)); i++) wins.set([Math.max(0, x0), y0, x1, y1], ((k * 2 + h) * WX + i) * 4); };
  const cell = (k, Wm, Hm, wall, draw, pj = 4) => {
    kinds[k] = wall === 'brick' ? 'brick' : 'concrete';
    const ox = (k % SER_COLS) * CW, oy = Math.floor(k / SER_COLS) * CH, sx = CW / Wm, sy = CH / Hm;
    const X = x => ox + x * sx, Yp = y => oy + (Hm - y) * sy;
    const WM = wall === 'brick' ? { r: 0.85, m: 0, h: 0.58 } : { r: 0.9, m: 0, h: 0.55 }, TM = { r: 0.55, m: 0, h: 0.66 }, GLASSP = { r: 0.06, m: 0, h: 0.5 };
    const pset = (a, b, w, h, o) => { p.fillStyle = `rgb(${Math.round(o.r * 255)},${Math.round(o.m * 255)},${Math.round(o.h * 255)})`; p.fillRect(a, b, w, h); };
    const rect = (x0, y0, x1, y1, col, msk, po) => { const a = X(x0), b = Yp(y1), w = X(x1) - a, h = Yp(y0) - b; g.fillStyle = col; g.fillRect(a, b, w, h); if (msk) { m.fillStyle = msk; m.fillRect(a, b, w, h); } pset(a, b, w, h, po || (msk === 'rgb(255,0,0)' ? WM : TM)); };
    g.save(); m.save(); p.save(); for (const c of [g, m, p]) { c.beginPath(); c.rect(ox, oy, CW, CH); c.clip(); }
    // the wall: silicate brick in stretcher courses, or concrete panels with their joints; red in the mask takes the tint
    m.fillStyle = 'rgb(255,0,0)'; m.fillRect(ox, oy, CW, CH);
    if (wall === 'brick') { g.fillStyle = BRICK_GREY; g.fillRect(ox, oy, CW, CH); pset(ox, oy, CW, CH, { r: 0.86, m: 0, h: 0.5 });   // the shader lays the bricks (src/render/wall-grain.js)
    } else { g.fillStyle = 'rgb(214,214,214)'; g.fillRect(ox, oy, CW, CH); pset(ox, oy, CW, CH, WM);
      for (let i = 0; i < 2000; i++) { const t = 195 + Math.floor(lr() * 40), px = lr() * CW, py = lr() * CH, pw = 2 + lr() * 6, phh = 1 + lr() * 3;
        g.fillStyle = `rgba(${t},${t},${t},0.5)`; g.fillRect(ox + px, oy + py, pw, phh);
        p.fillStyle = `rgb(230,0,${Math.max(0, Math.min(255, 140 + Math.round((t - 215) * 0.6)))})`; p.fillRect(ox + px, oy + py, pw, phh); }
      for (let x = 0; x <= Wm + 0.01; x += Wm / pj) rect(x - 0.02, 0, x + 0.02, Hm, 'rgb(150,150,150)', null, { r: 0.92, m: 0, h: 0.24 }); rect(0, Hm - 0.03, Wm, Hm, 'rgb(150,150,150)', null, { r: 0.92, m: 0, h: 0.24 }); }
    let wid = 0;
    const glass = (x0, y0, x1, y1, id) => { const a = X(x0), b = Yp(y1), w = X(x1) - a, h = Yp(y0) - b, gr = g.createLinearGradient(0, b, 0, b + h);
      gr.addColorStop(0, '#34424d'); gr.addColorStop(0.45, '#5c6e7c'); gr.addColorStop(0.5, '#3e4d59'); gr.addColorStop(1, '#2b353d'); g.fillStyle = gr; g.fillRect(a, b, w, h);
      m.fillStyle = `rgb(0,255,${id * 16})`; m.fillRect(a, b, w, h); pset(a, b, w, h, GLASSP); };
    const FR = 'rgb(236,233,226)', FRT = 0.055;
    const win = (c, w, y0, h, panes, id) => { const x0 = c - w / 2, x1 = c + w / 2; opening(k, x0 / Wm, y0 / Hm, x1 / Wm, (y0 + h) / Hm);
      rect(x0, y0, x1, y0 + h, FR, 'rgb(0,0,0)'); const tr = h * 0.3, pw = (w - FRT * (panes + 1)) / panes;
      for (let q = 0; q < panes; q++) { const a = x0 + FRT + q * (pw + FRT); glass(a, y0 + FRT, a + pw, y0 + h - tr - FRT * 0.5, id); glass(a, y0 + h - tr + FRT * 0.5, a + pw, y0 + h - FRT, id); }
      rect(x0 - 0.06, y0 - 0.1, x1 + 0.06, y0 - 0.02, 'rgb(150,148,143)', 'rgb(0,0,0)', { r: 0.75, m: 0, h: 0.7 }); };
    const door = (c, w, y0, h, id) => { const x0 = c - w / 2, x1 = c + w / 2; opening(k, x0 / Wm, y0 / Hm, x1 / Wm, (y0 + h) / Hm); rect(x0, y0, x1, y0 + h, FR, 'rgb(0,0,0)'); glass(x0 + FRT, y0 + h * 0.42, x1 - FRT, y0 + h - FRT, id); rect(x0 + FRT, y0 + FRT, x1 - FRT, y0 + h * 0.4, 'rgb(205,202,195)', 'rgb(0,0,0)', { r: 0.6, m: 0, h: 0.6 }); };
    draw({ Wm, Hm, rect, win, door, glass, id: () => ++wid % 16 });
    g.restore(); m.restore(); p.restore();
  };
  // draw one storey of a façade from its axes; v: 0 ground, 1 typical, 2 top
  const storey = (k, spec, axes, v) => cell(k, spec.W, 2.8, spec.wall, d => {
    for (const [f, kind] of axes) { const c = f * d.Wm, id = d.id();
      if (kind === 'S') { if (v === 0) { d.rect(c - 0.62, 0, c + 0.62, 1.35, 'rgb(74,62,52)', 'rgb(0,0,0)', { r: 0.7, m: 0, h: 0.5 }); d.rect(c - 0.56, 0, c + 0.56, 1.29, 'rgb(96,82,70)', 'rgb(0,0,0)', { r: 0.6, m: 0, h: 0.58 }); }
        // The two halves of a landing window lie in adjacent storey tiles. Reserve glass ID 15 for both.
        else d.win(c, 1.0, -0.6, 1.2, 2, 15);
        if (v < 2) d.win(c, 1.0, d.Hm - 0.6, 1.2, 2, 15); continue; }
      if (kind === 'B' && v > 0) { const dl = f > 0.5 ? 1 : -1; d.door(c - dl * 0.68, 0.72, 0.02, 2.2, id); d.win(c + dl * 0.38, 1.2, 0.85, 1.45, 2, id); continue; }
      const w = kind === 'L' ? 1.8 : kind === 'R' || kind === 'B' ? 1.5 : 1.2; d.win(c, w, 0.85, 1.45, kind === 'L' ? 3 : 2, id); } }, spec.pj);
  for (const [key, spec] of Object.entries(SER)) {
    for (const side of ['A', 'B', 'C']) if (spec[side] && spec.cells[side] !== undefined) for (let v = 0; v < 3; v++) storey(spec.cells[side] + v, spec, spec[side], v);
    cell(spec.cells.E, 12, 2.8, spec.wall, d => { for (const [f] of spec.end) d.win(f * d.Wm, 1.2, 0.85, 1.45, 2, d.id()); }, 4);
  }
  entranceAtlas(g);
  bakeAO(p, pk.width, pk.height, CW, CH);
  const nk = bakeNormals(p, m, pk.width, pk.height, CW, CH, () => 'concrete', 9);
  kinds.forEach((w, k) => { if (w === 'brick') for (let i = k * 2 * WX * 4; i < (k + 1) * 2 * WX * 4; i += 4) wins[i]++; });
  return { layers: [cv, mk, pk, nk], wins };
}

export { SER_COLS, SER_DRAWS, SER_ROWS, WX, paintSeries };
