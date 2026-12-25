import * as THREE from 'three';
import { mkCanvas, toTex } from '../render/textures.js';

/* ---------- the signs of the filling stations ----------
   One picture for all of them: the names and the emblems cut out by their alpha, the faces of the totems, the posters, the
   screens. SG[name] = { u0, v0, u1, v1, a: width by height }, filled by fuelSigns(). The digits of the prices are tiles of
   their own: they glow by day too (fuel-material.js). The prices are only for the look. */
const SG = {}, W = 2048, H = 2048, SANS = 'Arial, "Helvetica Neue", Helvetica, sans-serif', HEAVY = `"Arial Black", ${SANS}`, DIGITS = '"Courier New", monospace';
const PRICES = { p95: '1.629', p98: '1.699', pD: '1.589', pG: '0.799' };

function fuelSigns() {
  const cv = mkCanvas(W, H), g = cv.getContext('2d'); let x = 0, y = 0, row = 0;
  const add = (name, w, h, draw) => {
    if (x + w > W) { x = 0; y += row + 6; row = 0; } if (y + h > H) console.warn('fuel signs: no room for', name);
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore();
    SG[name] = { u0: (x + 1) / W, u1: (x + w - 1) / W, v0: 1 - (y + h - 1) / H, v1: 1 - (y + 1) / H, a: w / h }; x += w + 6; row = Math.max(row, h);
  };
  const box = (c, a, b, w, h, r = 0) => { g.fillStyle = c; g.beginPath(); if (r) g.roundRect(a, b, w, h, r); else g.rect(a, b, w, h); g.fill(); };
  // a line of text no wider than w: its middle at (a, b)
  const text = (t, a, b, px, c, w = 1e4, font = SANS, wt = 900, st = '') => { g.font = `${st} ${wt} 100px ${font}`; const k = Math.min(px, 100 * w / g.measureText(t).width); g.font = `${st} ${wt} ${k}px ${font}`; g.fillStyle = c; g.fillText(t, a, b + k * 0.04); };
  const word = (name, t, w, h, c = '#fff', font = HEAVY, st = '', wt = 900) => add(name, w, h, () => text(t, w / 2, h / 2, h * 1.02, c, w * 0.96, font, wt, st));
  const disc = (c, a, b, r) => { g.fillStyle = c; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); };
  const ring = (c, a, b, r, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(a, b, r, 0, 7); g.stroke(); };
  const line = (c, w, pts, cap = 'round') => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); };
  const kay = (a, b, r) => { disc('#ffffff', a, b, r); text('K', a, b, r * 1.62, '#c4161c', 1e4, HEAVY); };
  // the emblem of Viada: the head of a deer that looks to the left, its antlers swept back
  const deer = (a, b, r, c) => {
    g.save(); g.translate(a, b); g.scale(r, r); g.strokeStyle = g.fillStyle = c; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-0.72, 0.16); g.quadraticCurveTo(-0.42, -0.16, 0.02, -0.3); g.quadraticCurveTo(0.42, -0.2, 0.56, 0.24); g.quadraticCurveTo(0.68, 0.62, 0.5, 1); g.quadraticCurveTo(0.12, 1.02, -0.06, 0.9); g.quadraticCurveTo(0.12, 0.52, -0.1, 0.28); g.quadraticCurveTo(-0.4, 0.44, -0.66, 0.36); g.closePath(); g.fill();
    for (const [w, x1, y1, x2, y2] of [[0.13, 0.0, -0.78, 0.74, -0.92], [0.13, 0.28, -0.56, 0.96, -0.5], [0.09, -0.3, -0.62, -0.1, -0.98]]) { g.lineWidth = w; g.beginPath(); g.moveTo(0.04, -0.28); g.quadraticCurveTo(x1, y1, x2, y2); g.stroke(); }
    g.restore();
  };
  const flame = (a, b, r) => { g.fillStyle = '#ee7d1a'; g.beginPath(); g.moveTo(a, b - r); g.quadraticCurveTo(a + r * 0.75, b, a, b + r * 0.6); g.quadraticCurveTo(a - r * 0.75, b, a, b - r); g.fill(); };
  const gaz = (a, b, r) => { disc('#ffffff', a, b, r); ring('#1b4aa0', a, b, r * 0.9, r * 0.1); text('iG', a, b + r * 0.12, r * 1.05, '#1b4aa0', 1e4, HEAVY, 900, 'italic'); flame(a - r * 0.3, b - r * 0.52, r * 0.24); };
  const fork = (a, b, r, c) => { line(c, r * 0.24, [[a - r * 0.9, b - r * 0.9], [a - r * 0.9, b + 0.1 * r], [a + 0.05 * r, b + 0.1 * r], [a + 0.05 * r, b - r * 0.9]], 'butt'); line(c, r * 0.24, [[a - 0.35 * r, b + 0.9 * r], [a + 0.9 * r, b + 0.9 * r], [a + 0.9 * r, b - 0.2 * r]], 'butt'); };

  // the names on the canopies
  add('ck', 760, 150, (w, h) => { text('CIRCLE', 280, h / 2, 158, '#ffffff', 540, HEAVY); kay(w - 90, h / 2, 74); });
  word('neste', 'NESTE', 430, 110); word('viada', 'VIADA', 430, 110, '#fff', SANS); word('virsi', 'VIRŠI', 380, 130);
  word('intergaz', 'INTERGAZ', 620, 100, '#fff', HEAVY, 'italic');
  add('ingrida', 700, 130, (w, h) => { fork(70, h / 2, 50, '#ffffff'); text('INGRIDA', 415, h / 2, 128, '#ffffff', 540, HEAVY); });
  add('kool', 440, 130, (w, h) => { text('KO', 112, h / 2, 140, '#ffffff', 212, HEAVY); text('OL', 328, h / 2, 140, '#27b34b', 212, HEAVY); });
  word('lpg', 'LPG AUTOGĀZE', 620, 90); word('gaze', 'GĀZE', 260, 90, '#fff', HEAVY, 'italic'); word('minimarkets', 'MINIMARKETS', 620, 90); word('degviela', 'DEGVIELA', 420, 90);
  word('stacija', 'GĀZES UZPILDES STACIJA', 900, 80); word('autogaze', 'AUTOGĀZE', 420, 90); word('wash', 'WASH & DRIVE', 560, 90); word('mazgatava', 'AUTOMAZGĀTAVA', 700, 84); word('dalas', 'AUTO DAĻAS', 480, 90); word('veikals', 'VEIKALS', 340, 80); word('kafija', 'KAFIJA', 280, 80); word('dzerieni', 'DZĒRIENI', 340, 80); word('kase', 'KASE', 200, 80); word('open', '00–24', 240, 90); word('baloni', 'GĀZES BALONI', 520, 80);
  add('gate', 400, 96, (w, h) => { box('#c4161c', 0, 0, w, h, 6); text('AUTOMAZGĀTAVAS', w / 2, h * 0.3, 40, '#fff', w * 0.92); text('IZBRAUKTUVE', w / 2, h * 0.7, 40, '#fff', w * 0.92); });
  add('gatein', 400, 96, (w, h) => { box('#c4161c', 0, 0, w, h, 6); text('AUTOMAZGĀTAVA', w / 2, h * 0.3, 40, '#fff', w * 0.92); text('IEBRAUKTUVE', w / 2, h * 0.7, 40, '#fff', w * 0.92); });
  add('miles', 300, 100, (w, h) => { box('#ee7a14', 0, 0, w, h, 8); disc('#ffffff', 46, h / 2, 20); disc('#ee7a14', 46, h / 2, 9); text('miles', 176, h / 2 - 4, 82, '#fff', 200, SANS); });
  add('plus', 200, 200, (w, h) => { box('#c4161c', 0, 0, w, h); text('miles', w / 2, 66, 64, '#fff', 170); text('PLUS', w / 2, 122, 66, '#ffb81c', 170, HEAVY); text('krāj punktus', w / 2, 172, 22, '#fff', 170, SANS, 700); });
  add('prod', 200, 200, (w, h) => { box('#0b3d91', 0, 0, w, h); text('PRO', w / 2, 60, 72, '#fff', 170, HEAVY); text('DIESEL', w / 2, 124, 60, '#9ad13b', 176, HEAVY); box('#9ad13b', 20, 164, 160, 10); });
  add('futura', 200, 200, (w, h) => { box('#0a7d3e', 0, 0, w, h); text('Futura', w / 2, 72, 62, '#fff', 176, SANS, 900, 'italic'); text('95 98', w / 2, 136, 62, '#d7ef5a', 170, HEAVY); });
  add('own', 200, 200, (w, h) => { box('#23272b', 0, 0, w, h); box('#e6b60a', 0, 0, w, 14); text('95', 52, 78, 60, '#4cc552'); text('98', 146, 78, 60, '#4cc552'); text('D', 52, 148, 60, '#fff'); text('LPG', 146, 148, 44, '#e6b60a'); });
  add('air', 120, 160, (w, h) => { box('#1f56a8', 0, 0, w, h); text('GAISS', w / 2, 34, 34, '#fff', 106); ring('#fff', w / 2, 98, 36, 7); line('#fff', 6, [[w / 2, 98], [w / 2 + 18, 78]]); });
  add('eye', 200, 100, (w, h) => { box('#20262b', 0, 0, w, h, 8); g.fillStyle = '#8fe4a0'; g.font = `700 38px ${DIGITS}`; g.fillText('42.15 €', w / 2, 32); g.fillText('25.88 L', w / 2, 70); });
  add('grades', 260, 60, (w, h) => { [['95', '#1c9a48'], ['98', '#0c6b34'], ['D', '#17191c'], ['D+', '#1a4fa3']].forEach(([t, c], i) => { box(c, i * 65 + 2, 2, 61, h - 4, 4); text(t, i * 65 + 32, h / 2, 40, '#fff', 54); }); });
  add('nofire', 90, 90, (w, h) => { box('#ffffff', 0, 0, w, h, 6); ring('#c4161c', 45, 45, 34, 9); line('#222', 9, [[24, 52], [60, 52]], 'butt'); line('#c4161c', 8, [[22, 22], [68, 68]], 'butt'); });
  add('exit', 160, 70, (w, h) => { box('#0d8a43', 0, 0, w, h, 5); text('IZEJA', w * 0.58, h / 2, 34, '#fff', 96); line('#fff', 8, [[16, 35], [44, 35]]); line('#fff', 8, [[28, 20], [14, 35], [28, 50]]); });
  add('num', 640, 80, (w, h) => { for (let i = 0; i < 8; i++) text(String(i + 1), i * 80 + 40, h / 2, 78, '#fff'); }); { const n = SG.num, d = (n.u1 - n.u0) / 8; for (let i = 0; i < 8; i++) SG['n' + (i + 1)] = { ...n, u0: n.u0 + d * i, u1: n.u0 + d * (i + 1), a: 1 }; }
  for (const [k, v] of Object.entries(PRICES)) add(k, 200, 76, (w, h) => { box('#0b0b0d', 0, 0, w, h); g.fillStyle = '#ff2a1c'; g.font = `700 66px ${DIGITS}`; g.fillText(v, w / 2, h / 2 + 4, w * 0.94); });

  /* the faces of the totems, 1.9 × 6.1 m; `rows`: where the digits go (TOTEM below) */
  const tag = (t, c, a, b, w = 62, h = 50, ink = '#fff') => { box(c, a, b - h / 2, w, h, 6); text(t, a + w / 2, b, h * 0.78, ink, w - 8); };
  const face = (name, draw) => add('t_' + name, 220, 706, draw), at = i => TOTEM.y * 706 + i * TOTEM.step * 706;
  const grades = (c, L = ['95', '98', 'D', 'LPG'], cs = ['#13924a', '#0c6b34', '#17191c', '#d79a00']) => L.forEach((t, i) => { box('#0b0b0d', 84, at(i) - 27, 130, 54); tag(t, c || cs[i], 8, at(i), 70); });
  face('ck', (w, h) => { box('#a3141b', 0, 0, w, h); kay(w / 2, 104, 84); box('#ee7a14', 0, 204, w, 12); box('#7d0d12', 0, 226, w, 268); grades(); box('#f3c98b', 0, 500, w, 206); g.fillStyle = '#f4efe6'; g.beginPath(); g.moveTo(128, 536); g.lineTo(196, 536); g.lineTo(186, 646); g.lineTo(138, 646); g.fill(); box('#23262a', 124, 524, 76, 16, 5); box('#c4161c', 131, 568, 62, 40); g.save(); g.translate(70, 590); g.rotate(-0.6); box('#c98a4b', -56, -22, 112, 44, 22); box('#9b3a1b', -64, -10, 128, 20, 10); line('#ffd83a', 5, Array.from({ length: 10 }, (_, i) => [-48 + i * 10.6, i % 2 ? 5 : -5])); g.restore(); box('#c4161c', 0, 660, w, 46); text('KAFIJA & HOT-DOG', w / 2, 684, 24, '#fff', 200); });
  face('neste', (w, h) => { box('#0b3d91', 0, 0, w, h); disc('#77b82a', w / 2, 96, 66); text('N', w / 2, 96, 92, '#fff', 90, HEAVY); text('NESTE', w / 2, 194, 52, '#fff', 200, HEAVY); grades(); box('#77b82a', 0, 508, w, 12); text('Futura', w / 2, 572, 58, '#fff', 190, SANS, 900, 'italic'); text('PRO DIESEL', w / 2, 636, 34, '#b8e36a', 190); });
  face('intergaz', (w, h) => { box('#1c4ba4', 0, 0, w, h); gaz(w / 2, 104, 88); text('MINIMARKETS', w / 2, 216, 40, '#fff', 206, HEAVY); text('00–24', w / 2, 256, 40, '#fff', 206, HEAVY); text('GĀZE', w / 2, 320, 80, '#f0452a', 206, HEAVY, 900, 'italic'); box('#0b0b0d', 84, at(2) - 27, 130, 54); tag('€', '#ffffff', 8, at(2), 70, 50, '#1c4ba4'); text('PROPĀNA–BUTĀNA', w / 2, 540, 26, '#cfdcf6', 206); text('BALONU MAIŅA', w / 2, 580, 28, '#cfdcf6', 206); });
  face('viada', (w, h) => { box('#f3f3f1', 0, 0, w, h); box('#bb161e', 0, 0, w, 214); disc('#ffffff', w / 2, 88, 66); deer(w / 2, 90, 50, '#bb161e'); text('VIADA', w / 2, 184, 44, '#fff', 190); L4(); box('#23262a', 14, 512, w - 28, 48, 24); text('food', w / 2, 534, 40, '#fff', 120, SANS, 800, 'italic'); box('#e8e8e5', 14, 578, 92, 44, 6); box('#e8e8e5', 114, 578, 92, 44, 6); text('CAFE', 60, 600, 28, '#bb161e', 80); text('WiFi', 160, 600, 28, '#bb161e', 80); box('#bb161e', 0, 690, w, 16);
    function L4() { ['95', '98', 'D', 'LPG'].forEach((t, i) => { box('#bb161e', 6, at(i) - 31, 210, 62, 31); box('#0b0b0d', 84, at(i) - 27, 122, 54, 10); disc('#ffffff', 44, at(i), 25); text(t, 44, at(i), 30, ['#13924a', '#0c6b34', '#17191c', '#b07a00'][i], 44); }); } });
  face('ingrida', (w, h) => { box('#f5c400', 0, 0, w, h); box('#d3211c', 0, 0, 10, h); box('#d3211c', w - 10, 0, 10, h); fork(w / 2, 90, 62, '#d3211c'); text('INGRIDA', w / 2, 194, 46, '#d3211c', 190, HEAVY); grades(null, ['95', '98', 'DD', 'LPG']); text('VEIKALS', w / 2, 556, 40, '#23262a', 180); text('KAFIJA', w / 2, 604, 40, '#d3211c', 180); });
  face('kool', (w, h) => { box('#141617', 0, 0, w, h); text('KO', w / 2, 66, 118, '#fff', 200, HEAVY); text('OL', w / 2, 162, 118, '#27b34b', 200, HEAVY); grades(null, ['95', '98', 'D', 'LPG']); box('#27b34b', 0, 520, w, 186); text('−7', w / 2 - 14, 592, 110, '#fff', 150, HEAVY); text('centi litrā', w / 2, 664, 30, '#fff', 190); });
  face('virsi', (w, h) => { box('#2f9b38', 0, 0, w, h); box('#0d4a9a', 0, 214, w, 296); text('VIRŠI', w / 2, 106, 84, '#fff', 196, HEAVY); grades(); text('KAFEJNĪCA', w / 2, 574, 40, '#fff', 196); text('VEIKALS', w / 2, 628, 40, '#fff', 196); });
  face('lpg', (w, h) => { box('#f4f4f1', 0, 0, w, h); g.fillStyle = '#1f9e47'; g.beginPath(); g.moveTo(0, 300); g.quadraticCurveTo(w * 0.4, 190, w, 250); g.lineTo(w, h); g.lineTo(0, h); g.fill(); text('LPG', w / 2, 90, 96, '#22262a', 190, HEAVY); text('AUTOGĀZE', w / 2, 170, 40, '#1f9e47', 196); box('#0b0b0d', 84, at(1) - 27, 130, 54); tag('LPG', '#ffffff', 8, at(1), 70, 50, '#1f9e47'); text('LATVIJAS', w / 2, 540, 32, '#fff', 196); text('PROPĀNA GĀZE', w / 2, 584, 32, '#fff', 196); });
  face('hes', (w, h) => { box('#ffffff', 0, 0, w, h); disc('#d91a2a', w / 2, 116, 92); box('#ffffff', 34, 92, 152, 50, 8); text('HESBURGER', w / 2, 117, 40, '#0a5aa8', 144, HEAVY); disc('#c78a3c', w / 2, 318, 84); box('#ffffff', 10, 326, 200, 90); box('#5c9d2f', 22, 318, 176, 16, 8); box('#6b3617', 20, 334, 180, 34, 14); box('#e9b23a', 26, 366, 168, 10); box('#c78a3c', 22, 376, 176, 36, 16); text('burgeri', w / 2, 480, 50, '#d91a2a', 180); text('kafija', w / 2, 536, 50, '#0a5aa8', 180); box('#0a5aa8', 0, 610, w, 96); text('00–24', w / 2, 660, 62, '#fff', 180, HEAVY); });

  // the posters: beside the doors, in the shops
  const poster = (name, draw) => add('p_' + name, 220, 330, draw), beans = (n, y0, h) => { for (let i = 0; i < n; i++) { const a = Math.sin(i * 12.99) * 43758.5, b = Math.sin(i * 78.23) * 12543.1, px = (a - Math.floor(a)) * 220, py = y0 + (b - Math.floor(b)) * h; g.fillStyle = i % 3 ? '#4b2512' : '#6d3a1c'; g.beginPath(); g.ellipse(px, py, 15, 10, i, 0, 7); g.fill(); line('#2b1409', 2, [[px - 8, py - 3], [px + 8, py + 3]]); } };
  poster('coffee', (w, h) => { box('#3b2318', 0, 0, w, h); beans(90, 210, 130); g.fillStyle = '#f4efe6'; g.beginPath(); g.moveTo(66, 130); g.lineTo(154, 130); g.lineTo(142, 268); g.lineTo(78, 268); g.fill(); box('#23262a', 60, 116, 100, 18, 6); box('#c4161c', 72, 170, 76, 46); text('LAIKS', w / 2, 38, 44, '#f6d9a8', 200); text('KAFIJAS PAUZEI', w / 2, 80, 30, '#fff', 200); });
  poster('hotdog', (w, h) => { box('#f6b21b', 0, 0, w, h); text('HOT-DOG', w / 2, 46, 52, '#c4161c', 200, HEAVY); g.save(); g.translate(w / 2, 176); g.rotate(-0.5); box('#d9963f', -92, -34, 184, 68, 34); box('#b4431f', -104, -16, 208, 32, 16); line('#ffd83a', 8, Array.from({ length: 12 }, (_, i) => [-80 + i * 14.5, i % 2 ? 7 : -7])); g.restore(); disc('#c4161c', 164, 274, 44); text('1.99', 164, 274, 40, '#fff', 76); text('+ kafija', 66, 286, 34, '#3a2414', 110); });
  poster('ice', (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#0d7fc4'); q.addColorStop(1, '#aee3f7'); g.fillStyle = q; g.fillRect(0, 0, w, h); text('SALDĒJUMS', w / 2, 44, 40, '#fff', 200, HEAVY); disc('#f7e7d0', 84, 150, 40); disc('#d6455c', 136, 150, 40); disc('#6b3b20', 110, 112, 40); g.fillStyle = '#d59b52'; g.beginPath(); g.moveTo(52, 176); g.lineTo(168, 176); g.lineTo(110, 308); g.fill(); });
  poster('wash', (w, h) => { box('#0f58a8', 0, 0, w, h); for (let i = 0; i < 40; i++) disc(`rgba(255,255,255,${0.1 + 0.02 * (i % 9)})`, (i * 67) % 220, 90 + (i * 41) % 200, 6 + (i * 7) % 20); text('AUTO', w / 2, 40, 50, '#fff', 200, HEAVY); text('MAZGĀŠANA', w / 2, 84, 40, '#ffd400', 206, HEAVY); box('#c4161c', 56, 190, 108, 40, 12); box('#c4161c', 78, 164, 64, 34, 12); disc('#17191c', 80, 232, 15); disc('#17191c', 140, 232, 15); text('no 5.90', w / 2, 296, 48, '#fff', 190); });
  poster('fluid', (w, h) => { box('#e9f4ec', 0, 0, w, h); text('VĒJSTIKLU', w / 2, 34, 38, '#0c6b34', 200); text('ŠĶIDRUMS −20°', w / 2, 72, 30, '#0c6b34', 200); box('#38b56b', 62, 128, 100, 150, 14); box('#1a6f3e', 88, 104, 34, 26, 5); box('#ffffff', 74, 170, 76, 70, 4); text('5 L', 112, 206, 40, '#0c6b34', 70); text('4.49', 170, 296, 40, '#c4161c', 90); });
  poster('energy', (w, h) => { box('#101316', 0, 0, w, h); for (let i = 0; i < 9; i++) line(i % 2 ? '#39d353' : '#1d7a30', 5, [[0, 60 + i * 34], [90, 40 + i * 34], [120, 70 + i * 34], [220, 30 + i * 34]]); box('#d7dbe0', 78, 110, 64, 150, 12); box('#39d353', 78, 140, 64, 84); text('MAX', 110, 182, 30, '#101316', 58); text('2 par 3 €', w / 2, 300, 42, '#fff', 200); });
  add('menu', 350, 200, (w, h) => { box('#17191c', 0, 0, w, h); [['Kafija', '1.49'], ['Kapučīno', '1.99'], ['Latte', '2.19'], ['Tēja', '0.99']].forEach(([a, b], i) => { g.textAlign = 'left'; text(a, 22, 34 + i * 44, 32, '#f3e6cf', 220, SANS, 700); g.textAlign = 'right'; text(b, 250, 34 + i * 44, 32, '#ffb84a', 90, SANS, 700); }); g.textAlign = 'center'; g.fillStyle = '#f4efe6'; g.beginPath(); g.moveTo(268, 60); g.lineTo(336, 60); g.lineTo(326, 170); g.lineTo(278, 170); g.fill(); box('#5d3520', 271, 56, 62, 14, 6); });
  add('smokes', 330, 200, (w, h) => { box('#d9dbdc', 0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = 0; i < 14; i++) { const q = (i * 7 + j * 3) % 6; box(['#ffffff', '#b81f24', '#1f4c94', '#23262a', '#d8b04a', '#3c8b58'][q], 6 + i * 23, 6 + j * 49, 20, 42); box('#f4f4f1', 6 + i * 23, 6 + j * 49 + 25, 20, 17); } });
  const t = toTex(cv, true, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// where the digits stand on the face of a totem, as shares of its height from the top; which prices a brand shows
const TOTEM = { y: 0.36, step: 0.088, x: 0.38, w: 0.6, h: 0.074, rows: { ck: ['p95', 'p98', 'pD', 'pG'], neste: ['p95', 'p98', 'pD', 'pG'], viada: ['p95', 'p98', 'pD', 'pG'], ingrida: ['p95', 'p98', 'pD', 'pG'], kool: ['p95', 'p98', 'pD', 'pG'], virsi: ['p95', 'p98', 'pD', 'pG'], intergaz: [null, null, 'pG'], lpg: [null, 'pG'], hes: [] } };

export { SG, TOTEM, fuelSigns };
