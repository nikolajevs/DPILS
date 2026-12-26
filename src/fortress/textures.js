import * as THREE from 'three';

import { READ, loadInto, mkCanvas, toTex } from '../render/textures.js';

/* ---- textures of the fortress, drawn: granite dressings (1), sandstone (2), planks (3), steel roofs (4), render (5, 6);
   the fieldstone (0) is a photograph (fortPhoto) ---- */
function fortTex(kind) {
  const S = 512, cv = mkCanvas(S, S), g = cv.getContext('2d', READ);
  let seed = 911 + kind * 77; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === 1 || kind === 2) {              // dressed granite (1, grey, 2 m per tile) or sandstone (2, beige, 3 m)
    const base = kind === 1 ? [184, 182, 176] : [206, 184, 140], bh = kind === 1 ? 64 : 85;
    g.fillStyle = kind === 1 ? '#8f8d88' : '#9c8a68'; g.fillRect(0, 0, S, S);
    for (let y = 0, row = 0; y < S; y += bh, row++) { let x = row % 2 ? -bh * 0.8 : 0;
      while (x < S) { const w = bh * (1.3 + rr() * 1.1), f = 0.9 + rr() * 0.16;
        for (const ox of [0, S]) { g.fillStyle = `rgb(${base[0] * f | 0},${base[1] * f | 0},${base[2] * f | 0})`; g.fillRect(x + 1.5 - ox, y + 1.5, w - 3, bh - 3); }
        x += w; } }
  } else if (kind === 4) {                            // standing-seam steel roof, seams along the slope every 0.55 m, 2.2 m per tile
    g.fillStyle = '#9a9fa3'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 4; k++) { const x = k * S / 4, f = 0.94 + rr() * 0.1; g.fillStyle = `rgb(${154 * f | 0},${159 * f | 0},${163 * f | 0})`; g.fillRect(x + 6, 0, S / 4 - 6, S);
      g.fillStyle = '#c3c7ca'; g.fillRect(x, 0, 3, S); g.fillStyle = '#6f7478'; g.fillRect(x + 3, 0, 3, S); }
  } else if (kind === 5) {                            // render scored into rustication: a groove every 0.5 m, 4 m per tile
    g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 8; k++) { const y = k * S / 8; g.fillStyle = 'rgba(70,60,40,0.55)'; g.fillRect(0, y, S, 3); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, y + 3, S, 2); }
  } else if (kind === 6) {                            // weathered render over rubble: grey, stained, fallen off in patches, 4 m per tile
    g.fillStyle = '#b4b1aa'; g.fillRect(0, 0, S, S);
    const wrap = (x, y, r, fn) => { for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) if (x + ox + r > 0 && x + ox - r < S && y + oy + r > 0 && y + oy - r < S) fn(x + ox, y + oy); };
    for (let k = 0; k < 70; k++) {                    // stains and paler washes
      const x = rr() * S, y = rr() * S, r = 20 + rr() * 70, c = rr() < 0.6 ? `rgba(70,68,62,${(0.08 + rr() * 0.12).toFixed(3)})` : `rgba(255,255,250,${(0.06 + rr() * 0.1).toFixed(3)})`;
      wrap(x, y, r, (X, Y) => { const gr = g.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(X - r, Y - r, 2 * r, 2 * r); });
    }
    for (let k = 0; k < 3; k++) {                     // where the render has fallen off: the rubble and a few bricks behind it
      const x = rr() * S, y = rr() * S, R = 34 + rr() * 40, rim = [], stones = [];
      for (let a = 0; a < 14; a++) rim.push(R * (0.45 + rr() * 0.65));
      for (let q = 0; q < 30; q++) stones.push([(rr() - 0.5) * 2 * R, (rr() - 0.5) * 1.4 * R, 7 + rr() * 12, 5 + rr() * 8, ['#8e877d', '#6f685f', '#9a8f82', '#a0645a'][Math.floor(rr() * 4)]]);
      wrap(x, y, R * 1.2, (X, Y) => {
        g.save(); g.beginPath(); rim.forEach((rad, a) => { const t = a / rim.length * Math.PI * 2; g.lineTo(X + Math.cos(t) * rad, Y + Math.sin(t) * rad * 0.7); }); g.closePath();
        g.fillStyle = '#7d766d'; g.fill(); g.strokeStyle = 'rgba(230,228,220,0.6)'; g.lineWidth = 2; g.stroke(); g.clip();
        for (const [dx, dy, rx, ry, c] of stones) { g.fillStyle = c; g.beginPath(); g.ellipse(X + dx, Y + dy, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
        g.restore();
      });
    }
    for (let k = 0; k < 10; k++) {                    // rain streaks
      const x = rr() * S, y = rr() * S, w = 6 + rr() * 14, h = 80 + rr() * 220, c = `rgba(60,58,52,${(0.04 + rr() * 0.05).toFixed(3)})`;
      g.fillStyle = c; for (const oy of [0, -S]) g.fillRect(x, y + oy, w, h); if (x + w > S) for (const oy of [0, -S]) g.fillRect(x - S, y + oy, w, h);
    }
  } else {                                            // planks along u, 2 m per tile
    for (let y = 0; y < S; y += 36) { const f = 0.88 + rr() * 0.2; g.fillStyle = `rgb(${170 * f | 0},${132 * f | 0},${88 * f | 0})`; g.fillRect(0, y, S, 34); g.fillStyle = 'rgba(60,40,20,0.55)'; g.fillRect(0, y + 34, S, 2);
      for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(90,60,30,${0.15 + rr() * 0.2})`; g.lineWidth = 1; g.beginPath(); const yy = y + 4 + rr() * 26; g.moveTo(0, yy); g.bezierCurveTo(S * 0.3, yy + rr() * 6 - 3, S * 0.7, yy + rr() * 6 - 3, S, yy); g.stroke(); } }
  }
  const id = g.getImageData(0, 0, S, S), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = 1 + (Math.random() - 0.5) * (kind === 1 ? 0.22 : 0.12); d[i] = Math.min(255, d[i] * n); d[i + 1] = Math.min(255, d[i + 1] * n); d[i + 2] = Math.min(255, d[i + 2] * n); }
  g.putImageData(id, 0, 0); const t = toTex(cv, true, true); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const FTS = [2.6, 2, 3, 2, 2.2, 4, 4];   // metres per tile: fieldstone (fortStone: the photograph is two tiles wide), granite, sandstone, planks, roof steel, rusticated render, weathered render; brick uses LMWS[3]

/* details: an opaque atlas (doors and windows, plates, the winged wheel) and a cut-out one (eagles, axes,
   lettering) — drawn like the landmark atlas, in metres from the top-left of each tile */
const FTT = {};
function fortAtlas() {
  const PX = 64, W = 1024, cv = mkCanvas(W, W), g = cv.getContext('2d'), cc = mkCanvas(W, 512), c = cc.getContext('2d');
  g.fillStyle = '#777'; g.fillRect(0, 0, W, W);
  let X = 2, Y = 2, rowH = 0;
  const tile = (name, w, h, draw, ctx = g, AW = W, AH = W) => {
    const pw = Math.ceil(w * PX), ph = Math.ceil(h * PX);
    if (X + pw > AW - 2) { X = 2; Y += rowH + 4; rowH = 0; }
    ctx.save(); ctx.translate(X, Y); ctx.scale(PX, PX); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); draw(ctx); ctx.restore();
    FTT[name] = { u0: (X + 0.5) / AW, u1: (X + pw - 0.5) / AW, v0: 1 - (Y + ph - 0.5) / AH, v1: 1 - (Y + 0.5) / AH };
    X += pw + 4; rowH = Math.max(rowH, ph);
  };
  const lw = (ctx, w) => { ctx.lineWidth = w; };
  // door of the Nicholas gate: oak leaves with planks laid in lozenges
  tile('door', 2.6, 3.6, x => { x.fillStyle = '#8a6036'; x.fillRect(0, 0, 2.6, 3.6); x.strokeStyle = '#5a3c20'; lw(x, 0.07);
    for (let k = -8; k < 12; k++) { x.beginPath(); x.moveTo(k * 0.5, 0); x.lineTo(k * 0.5 + 3.6, 3.6); x.stroke(); x.beginPath(); x.moveTo(k * 0.5, 3.6); x.lineTo(k * 0.5 + 3.6, 0); x.stroke(); }
    x.strokeStyle = '#3a2814'; lw(x, 0.12); x.strokeRect(0.06, 0.06, 2.48, 3.48); x.fillStyle = '#2b2b2b'; x.fillRect(0.1, 2.0, 2.0, 0.08); });
  tile('winged', 4.4, 1.2, x => { x.fillStyle = '#bab8b2'; x.fillRect(0, 0, 4.4, 1.2); x.strokeStyle = '#7e7c77'; lw(x, 0.05); x.beginPath(); x.arc(2.2, 0.6, 0.28, 0, 6.3); x.stroke();
    for (const s of [-1, 1]) { for (let k = 0; k < 7; k++) { x.beginPath(); x.moveTo(2.2 + s * 0.3, 0.45 + k * 0.05); x.quadraticCurveTo(2.2 + s * 1.2, 0.2 + k * 0.08, 2.2 + s * (1.95 - k * 0.12), 0.25 + k * 0.1); x.stroke(); }
      x.beginPath(); x.moveTo(2.2 + s * 0.25, 0.85); x.bezierCurveTo(2.2 + s * 0.5, 1.1, 2.2 + s * 0.7, 0.75, 2.2 + s * 0.9, 1.0); x.stroke(); } });
  // the arsenals: a tall window with small panes, a glazed double door, a frieze of dentils
  tile('awin', 1.0, 3.2, x => { x.fillStyle = '#3b2f27'; x.fillRect(0, 0, 1, 3.2); const gr = x.createLinearGradient(0, 0, 1, 3.2); gr.addColorStop(0, '#5d6d78'); gr.addColorStop(0.5, '#33404a'); gr.addColorStop(1, '#4b5862'); x.fillStyle = gr; x.fillRect(0.08, 0.08, 0.84, 3.04);
    x.fillStyle = '#3b2f27'; x.fillRect(0.46, 0.08, 0.08, 3.04); for (let k = 1; k < 5; k++) x.fillRect(0.08, 0.08 + k * 0.608 - 0.03, 0.84, 0.06); x.fillStyle = '#efe9dd'; x.fillRect(0, 3.12, 1, 0.08); });
  tile('adoor', 2.0, 3.0, x => { x.fillStyle = '#2f2c2a'; x.fillRect(0, 0, 2, 3); const gr = x.createLinearGradient(0, 0, 2, 3); gr.addColorStop(0, '#6f7f8a'); gr.addColorStop(1, '#2e3a44'); x.fillStyle = gr; x.fillRect(0.08, 0.08, 0.86, 2.84); x.fillRect(1.06, 0.08, 0.86, 2.84);
    x.fillStyle = '#2f2c2a'; x.fillRect(0.08, 0.7, 1.84, 0.06); x.fillStyle = '#c9c4ba'; x.fillRect(0.8, 1.5, 0.05, 0.5); x.fillRect(1.15, 1.5, 0.05, 0.5); });
  tile('dent', 4.0, 0.6, x => { x.fillStyle = '#efebe2'; x.fillRect(0, 0, 4, 0.6); x.fillStyle = '#c9c3b6'; x.fillRect(0, 0.42, 4, 0.04); for (let k = 0; k < 16; k++) { x.fillStyle = '#d8d2c6'; x.fillRect(k * 0.25 + 0.05, 0.12, 0.15, 0.22); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(k * 0.25 + 0.05, 0.34, 0.15, 0.04); } });
  tile('cwin', 1.2, 2.2, x => { x.fillStyle = '#f1eee7'; x.fillRect(0, 0, 1.2, 2.2); const gr = x.createLinearGradient(0, 0, 1.2, 2.2); gr.addColorStop(0, '#6c7c88'); gr.addColorStop(0.55, '#34414b'); gr.addColorStop(1, '#4e5c67'); x.fillStyle = gr;
    for (const [px, py, w, hh] of [[0.09, 0.09, 0.47, 0.5], [0.64, 0.09, 0.47, 0.5], [0.09, 0.67, 0.47, 0.68], [0.64, 0.67, 0.47, 0.68], [0.09, 1.43, 0.47, 0.68], [0.64, 1.43, 0.47, 0.68]]) x.fillRect(px, py, w, hh); });
  tile('polplate', 0.6, 0.8, x => { x.fillStyle = '#1d3f7a'; x.fillRect(0, 0, 0.6, 0.8); x.strokeStyle = '#d9b44a'; lw(x, 0.015); x.strokeRect(0.03, 0.03, 0.54, 0.74);
    x.fillStyle = '#d9b44a'; x.beginPath(); x.moveTo(0.22, 0.1); x.lineTo(0.38, 0.1); x.lineTo(0.38, 0.26); x.quadraticCurveTo(0.3, 0.34, 0.22, 0.26); x.closePath(); x.fill();
    x.fillStyle = '#f4f4f0'; x.font = '700 0.07px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('VALSTS', 0.3, 0.44); x.fillText('POLICIJA', 0.3, 0.53); x.font = '400 0.042px Arial, sans-serif'; x.fillText('Latgales reģiona', 0.3, 0.63); x.fillText('pārvalde', 0.3, 0.69); });
  tile('engsign', 2.8, 0.44, x => { x.fillStyle = '#f2efe8'; x.fillRect(0, 0, 2.8, 0.44); x.strokeStyle = '#c8c2b6'; lw(x, 0.03); x.strokeRect(0.03, 0.03, 2.74, 0.38); x.fillStyle = '#26231f'; x.font = '700 0.2px "Times New Roman", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ИНЖЕНЕРНЫЙ АРСЕНАЛЪ', 1.4, 0.23); });
  tile('ramparch', 3.2, 2.2, x => { x.fillStyle = '#2b2a28'; x.fillRect(0, 0, 3.2, 2.2); const gr = x.createLinearGradient(0, 0, 0, 2.2); gr.addColorStop(0, '#1d1c1a'); gr.addColorStop(1, '#55524c'); x.fillStyle = gr; x.fillRect(0.2, 0.3, 2.8, 1.9); });
  // cut-outs: double-headed eagle, the name of the gate, an iron halberd
  X = 2; Y = 2; rowH = 0;
  /* the double-headed eagle of the Nicholas gate, wings spread over cannon, balls and flags: black iron, its feathers
     picked out by the light (8 x 3 units, drawn larger than the rest) */
  tile('eagle', 8, 3, x => {
    const IR = '#24272a', ED = '#6f767c', q = (P, fill = IR, w = 0) => { x.beginPath(); P.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = fill; x.fill(); if (w) { x.strokeStyle = ED; lw(x, w); x.stroke(); } };
    // the trophies along the foot: barrels, wheels, balls, folds of flags
    for (const s of [-1, 1]) { for (const [a, b, c, d, w] of [[0.5, 2.86, 3.5, 2.72, 0.2], [1.1, 2.55, 2.9, 2.86, 0.15], [2.1, 2.42, 3.6, 2.8, 0.12]]) { x.strokeStyle = IR; lw(x, w); x.beginPath(); x.moveTo(4 + s * a, b); x.lineTo(4 + s * c, d); x.stroke(); x.strokeStyle = ED; lw(x, 0.025); x.beginPath(); x.moveTo(4 + s * a, b - w * 0.3); x.lineTo(4 + s * c, d - w * 0.3); x.stroke(); }
      for (const [a, b, r] of [[1.0, 2.8, 0.16], [1.75, 2.82, 0.17], [2.05, 2.84, 0.13], [3.3, 2.84, 0.15], [3.05, 2.6, 0.12]]) { x.beginPath(); x.arc(4 + s * a, b, r, 0, 6.3); x.fillStyle = IR; x.fill(); x.strokeStyle = ED; lw(x, 0.025); x.beginPath(); x.arc(4 + s * a, b, r * 0.8, 3.6, 5.6); x.stroke(); } }
    x.fillStyle = IR; x.fillRect(0.6, 2.84, 6.8, 0.16);
    // the wings: the bone of each, feathers hanging from it that turn outwards towards its end
    const B = [[0.28, 1.02], [0.75, 0.62], [1.5, 0.42], [2.4, 0.55], [3.3, 0.98], [3.8, 1.3]], at = t => { const u = Math.min(4.999, t * 5), i = Math.floor(u), f = u - i; return [B[i][0] + (B[i + 1][0] - B[i][0]) * f, B[i][1] + (B[i + 1][1] - B[i][1]) * f]; };
    for (const s of [-1, 1]) {
      for (const [n, L0, L1, w] of [[13, 1.25, 0.55, 0.15], [11, 0.72, 0.36, 0.13], [9, 0.4, 0.24, 0.12]]) for (let k = 0; k < n; k++) { const t = 0.04 + 0.95 * k / (n - 1), [a, b] = at(t), g2 = 0.12 + 1.02 * t, L = L0 + (L1 - L0) * t * t + 0.22 * Math.sin(Math.PI * t), dx = Math.sin(g2), dy = Math.cos(g2), P = (l, o) => [4 + s * (a + dx * l + dy * o), b + dy * l - dx * o]; q([P(0, -w), P(L * 0.85, -w), P(L, 0), P(L * 0.85, w), P(0, w)], IR, 0.022); }
      x.strokeStyle = IR; lw(x, 0.24); x.lineJoin = x.lineCap = 'round'; x.beginPath(); B.forEach(([a, b], k) => (k ? x.lineTo(4 + s * a, b) : x.moveTo(4 + s * a, b))); x.stroke(); x.strokeStyle = ED; lw(x, 0.03); x.beginPath(); B.forEach(([a, b], k) => (k ? x.lineTo(4 + s * a, b - 0.07) : x.moveTo(4 + s * a, b - 0.07))); x.stroke();
      // the leg, the tail, the neck and the head with its beak
      x.strokeStyle = IR; lw(x, 0.2); x.beginPath(); x.moveTo(4 + s * 0.25, 1.95); x.lineTo(4 + s * 0.75, 2.55); x.stroke(); for (let k = 0; k < 4; k++) q([[4 + s * 0.02, 1.9], [4 + s * (0.1 + k * 0.17), 2.72 - k * 0.07], [4 + s * (0.28 + k * 0.17), 2.66 - k * 0.09], [4 + s * 0.22, 1.9]], IR, 0.02);
      x.strokeStyle = IR; lw(x, 0.24); x.beginPath(); x.moveTo(4 + s * 0.12, 1.1); x.quadraticCurveTo(4 + s * 0.2, 0.62, 4 + s * 0.42, 0.55); x.stroke(); x.fillStyle = IR; x.beginPath(); x.ellipse(4 + s * 0.45, 0.52, 0.17, 0.14, 0, 0, 6.3); x.fill(); q([[4 + s * 0.55, 0.42], [4 + s * 0.85, 0.56], [4 + s * 0.76, 0.66], [4 + s * 0.56, 0.62]]); q([[4 + s * 0.3, 0.42], [4 + s * 0.28, 0.2], [4 + s * 0.42, 0.29], [4 + s * 0.52, 0.18], [4 + s * 0.56, 0.42]]); }
    x.fillStyle = IR; x.beginPath(); x.ellipse(4, 1.52, 0.42, 0.68, 0, 0, 6.3); x.fill(); q([[3.62, 1.1], [4.38, 1.1], [4.34, 1.62], [4, 1.98], [3.66, 1.62]], '#3a4045', 0.04); q([[3.78, 0.3], [3.72, 0.02], [3.9, 0.12], [4, 0], [4.1, 0.12], [4.28, 0.02], [4.22, 0.3]], IR, 0.02);
    for (let r = 0; r < 4; r++) for (let k = -2; k < 3; k++) { x.strokeStyle = ED; lw(x, 0.018); x.beginPath(); x.arc(4 + k * 0.14 + (r % 2) * 0.07, 1.2 + r * 0.14, 0.06, 0.2, 2.9); x.stroke(); }
  }, c, W, 512);
  // lunette window of the arsenals: a half disc of small panes in a dark frame
  tile('lunette', 4.4, 2.2, x => { x.save(); x.beginPath(); x.moveTo(0, 2.2); x.arc(2.2, 2.2, 2.2, Math.PI, 0); x.closePath(); x.clip();
    x.fillStyle = '#2e2924'; x.fillRect(0, 0, 4.4, 2.2); const gr = x.createLinearGradient(0, 0, 4.4, 2.2); gr.addColorStop(0, '#6a7b87'); gr.addColorStop(0.6, '#36434d'); gr.addColorStop(1, '#4d5b66'); x.fillStyle = gr;
    x.beginPath(); x.moveTo(0.12, 2.2); x.arc(2.2, 2.2, 2.08, Math.PI, 0); x.closePath(); x.fill(); x.fillStyle = '#2e2924';
    for (let k = 1; k < 11; k++) x.fillRect(k * 0.4 - 0.03, 0, 0.06, 2.2); for (let k = 1; k < 5; k++) x.fillRect(0, 2.2 - k * 0.45 - 0.03, 4.4, 0.06); x.fillRect(0, 2.08, 4.4, 0.12); x.restore(); }, c, W, 512);
  // the axe of the lictors: a spear head over two crescents on a long shaft
  tile('halberd', 1.0, 2.6, x => { const IR = '#26292b', ED = '#6a7177'; x.fillStyle = IR; x.fillRect(0.455, 0.3, 0.09, 2.2); x.beginPath(); x.ellipse(0.5, 2.5, 0.08, 0.08, 0, 0, 6.3); x.fill();
    x.beginPath(); x.moveTo(0.5, 0); x.lineTo(0.585, 0.24); x.lineTo(0.545, 0.42); x.lineTo(0.455, 0.42); x.lineTo(0.415, 0.24); x.closePath(); x.fill();
    for (const s of [-1, 1]) { const X = v => 0.5 + s * v; x.fillStyle = IR; x.beginPath(); x.moveTo(X(0.03), 0.62); x.quadraticCurveTo(X(0.2), 0.62, X(0.27), 0.42); x.quadraticCurveTo(X(0.46), 0.74, X(0.27), 1.08); x.quadraticCurveTo(X(0.2), 0.88, X(0.03), 0.88); x.closePath(); x.fill(); x.strokeStyle = ED; lw(x, 0.022); x.beginPath(); x.moveTo(X(0.27), 0.44); x.quadraticCurveTo(X(0.445), 0.74, X(0.27), 1.06); x.stroke(); }
    for (const y of [0.5, 0.56, 0.95, 1.02, 2.4]) { x.fillStyle = IR; x.fillRect(0.42, y, 0.16, 0.035); } }, c, W, 512);
  tile('policija', 10.9, 0.58, x => { x.fillStyle = '#2a2b2c'; x.font = '700 0.5px Arial, "Helvetica Neue", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('VALSTS POLICIJA', 5.45, 0.31); }, c, W, 512);
  tile('nikname', 6.0, 0.5, x => { x.fillStyle = '#2e2c29'; x.font = '700 0.4px "Times New Roman", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Николаевскія', 3.0, 0.27); }, c, W, 512);
  const t1 = toTex(cv, true, false), t2 = toTex(cc, true, false); t1.minFilter = t2.minFilter = THREE.LinearMipmapLinearFilter; return [t1, t2];
}

/* The materials from photographs (tools/gen-fort-textures.py): the picture and its normal map; wide: a picture two tiles
   wide. The tiles in metres: PHOTO_M. */
const PHOTOS = {}, PHOTO_M = { fort_stone: 2.6, fort_cobble: 2.4, fort_ashlar: 2, fort_brick: 3, fort_planks: 2, fort_plaster: 3.2 };
const MEANS = { fort_stone: '#a2968c', fort_cobble: '#877b70', fort_ashlar: '#918c85', fort_brick: '#ac705c', fort_planks: '#5c4a3e', fort_plaster: 'rgb(128,128,128)' };
function fortPhoto(name, wide = true) {
  if (PHOTOS[name]) return PHOTOS[name];
  const one = (file, colour, srgb) => { const cv = mkCanvas(4, 4), g = cv.getContext('2d'); g.fillStyle = colour; g.fillRect(0, 0, 4, 4); const t = toTex(cv, srgb, true); t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; if (wide) t.repeat.set(0.5, 1); return loadInto(file, t); };
  return (PHOTOS[name] = { map: one(`textures/${name}.webp`, MEANS[name], name !== 'fort_plaster'), normalMap: one(`textures/${name}_n.webp`, 'rgb(128,128,255)', false) });
}
/* The single blocks in the picture of the granite, without their joints: [u0, v0, u1, v1] in tiles (the courses from the
   top and the joints in them: BLOCKS of tools/gen-fort-textures.py) */
const ASHLAR = []; [[0, 0.203, [0.137, 0.47, 0.775]], [0.203, 0.403, [0.045, 0.28, 0.6625, 0.845]], [0.403, 0.611, [0.025, 0.375, 0.575]], [0.611, 0.81, [0.31, 0.7475, 0.955]], [0.81, 1, [0.1875, 0.52, 0.645]]].forEach(([a, b, J]) =>
  J.forEach((j, i) => { const e = i + 1 < J.length ? J[i + 1] : J[0] + 1; for (const k of [0, 1]) ASHLAR.push([j + k + 0.014, 1 - b + 0.014, e + k - 0.014, 1 - a - 0.014]); }));

export { ASHLAR, FTS, FTT, PHOTO_M, fortAtlas, fortPhoto, fortTex };
