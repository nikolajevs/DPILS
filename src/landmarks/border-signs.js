import * as THREE from 'three';
import { mkCanvas, toTex } from '../render/textures.js';
import { SG } from './fuel-signs.js';

/* ---------- the signs of the quarantine ----------
   One picture for all of them: the boards of the posts, the plates on the fence, what is painted on the vehicles, the
   containers and the walls (cut out by its alpha). The places go into SG of fuel-signs.js, so that the pen finds them; their
   names begin with b_, and only a mesh of borderMaterial may use them (border-material.js). */
const W = 2048, H = 2048, SANS = '"Arial Narrow", Arial, "Helvetica Neue", Helvetica, sans-serif', HEAVY = `"Arial Black", ${SANS}`, STENCIL = '"Stencil", "Impact", "Arial Black", sans-serif';
const YELLOW = '#e2bd17', BLACK = '#15171a', RED = '#b3211b', PALE = '#e6e3da';

function borderSigns() {
  const cv = mkCanvas(W, H), g = cv.getContext('2d'), all = [], add = (name, w, h, draw) => all.push({ name, w, h, draw });
  let seed = 1; const rnd = () => { const s = Math.sin(seed++ * 91.7) * 43758.5453; return s - Math.floor(s); };
  const box = (c, a, b, w, h, r = 0) => { g.fillStyle = c; g.beginPath(); if (r) g.roundRect(a, b, w, h, r); else g.rect(a, b, w, h); g.fill(); };
  const text = (t, a, b, px, c, w = 1e4, font = SANS, wt = 900, st = '') => { g.font = `${st} ${wt} 100px ${font}`; const k = Math.min(px, 100 * w / g.measureText(t).width); g.font = `${st} ${wt} ${k}px ${font}`; g.fillStyle = c; g.fillText(t, a, b); };
  const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.fill(); };
  const hazard = (y, w, h) => { box(YELLOW, 0, y, w, h); for (let k = -1; k < w / 48 + 1; k++) poly(BLACK, [[k * 48, y + h], [k * 48 + 24, y + h], [k * 48 + 24 + h, y], [k * 48 + h, y]]); };
  const octagon = (a, b, r) => { for (const [c, q] of [['#f1eee6', r], [RED, r * 0.92]]) poly(c, Array.from({ length: 8 }, (_, k) => { const t = Math.PI / 8 + k * Math.PI / 4; return [a + q * Math.cos(t), b + q * Math.sin(t)]; })); text('STOP', a, b + r * 0.04, r * 0.74, '#f4f2ec', r * 1.6); };
  const noEntry = (a, b, r) => { g.fillStyle = '#f1eee6'; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.arc(a, b, r * 0.92, 0, 7); g.fill(); box('#f4f2ec', a - r * 0.66, b - r * 0.17, r * 1.32, r * 0.34); };
  const bio = (a, b, r, c) => { g.strokeStyle = c; g.lineWidth = r * 0.17; for (let k = 0; k < 3; k++) { const t = -Math.PI / 2 + k * 2.0944, x = a + Math.cos(t) * r * 0.46, y = b + Math.sin(t) * r * 0.46; g.beginPath(); g.arc(x, y, r * 0.46, t + 0.62, t + 5.66); g.stroke(); } g.lineWidth = r * 0.1; g.beginPath(); g.arc(a, b, r * 0.44, 0, 7); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(a, b, r * 0.13, 0, 7); g.fill(); };
  const skull = (a, b, r, c, back) => { g.fillStyle = c; g.beginPath(); g.arc(a, b - r * 0.15, r * 0.7, 0, 7); g.fill(); box(c, a - r * 0.38, b + r * 0.3, r * 0.76, r * 0.5, r * 0.1); g.fillStyle = back; for (const q of [-1, 1]) { g.beginPath(); g.arc(a + q * r * 0.29, b - r * 0.1, r * 0.19, 0, 7); g.fill(); } poly(back, [[a, b + r * 0.12], [a + r * 0.1, b + r * 0.32], [a - r * 0.1, b + r * 0.32]]); for (const q of [-0.18, 0, 0.18]) box(back, a + q * r - r * 0.02, b + r * 0.52, r * 0.04, r * 0.28); };
  const cross = (a, b, r, c) => { box(c, a - r * 0.34, b - r, r * 0.68, r * 2); box(c, a - r, b - r * 0.34, r * 2, r * 0.68); };

  // the boards at the line, 4.4 × 1.7 m
  add('stop', 1000, 386, (w, h) => { box(YELLOW, 0, 0, w, h); hazard(0, w, 34); hazard(h - 34, w, 34); octagon(146, h / 2, 104); text('KARANTĪNA', 620, 100, 122, BLACK, 680); text('PILSĒTA SLĒGTA', 620, 200, 74, RED, 680); text('AIZ LĪNIJAS ATKLĀJ UGUNI', 620, 296, 64, BLACK, 680); });
  add('mine', 1000, 386, (w, h) => { box(RED, 0, 0, w, h); box('#f1eee6', 12, 12, w - 24, h - 24); box(RED, 24, 24, w - 48, h - 48); skull(150, h / 2, 96, '#f1eee6', RED); text('MILITĀRĀ ZONA', 620, 96, 100, '#f1eee6', 690); text('CEĻA MALAS MĪNĒTAS', 620, 196, 76, '#f0d43a', 690); text('STOP! ŠAUJAM BEZ BRĪDINĀJUMA', 620, 292, 60, '#f1eee6', 690); });
  add('med', 1000, 386, (w, h) => { box('#eceae3', 0, 0, w, h); box('#16733c', 0, 0, w, 40); box('#16733c', 0, h - 40, w, 40); cross(140, h / 2, 82, '#16733c'); text('SANITĀRAIS PUNKTS', 610, 104, 96, '#16733c', 700); text('PĀRBAUDE UN DEZINFEKCIJA', 610, 198, 66, BLACK, 700); text('NEIZKĀPT! LOGUS AIZVĒRT!', 610, 284, 66, RED, 700); });
  // 3.1 × 1.3 m
  add('army', 600, 262, (w, h) => { box('#4d5338', 0, 0, w, h); g.strokeStyle = '#dcd8c4'; g.lineWidth = 7; g.strokeRect(12, 12, w - 24, h - 24); text('KONTROLPUNKTS', w / 2, 72, 74, '#e6e2d0', w - 60, STENCIL); text('IZSLĒGT DZINĒJU', w / 2, 144, 52, '#e2bd17', w - 80, STENCIL); text('ROKAS REDZAMĀ VIETĀ', w / 2, 204, 46, '#e6e2d0', w - 80, STENCIL); });
  add('small', 600, 262, (w, h) => { box(PALE, 0, 0, w, h); box(RED, 0, 0, w, 84); text('KARANTĪNAS POSTENIS', w / 2, 44, 60, '#f4f2ec', w - 40); text('APSTĀTIES!', w / 2, 134, 78, BLACK, w - 60); text('Uzrādi dokumentus', w / 2, 214, 54, BLACK, w - 80, SANS, 700); });
  add('rail', 600, 262, (w, h) => { box('#1f3f78', 0, 0, w, h); g.strokeStyle = '#eceae3'; g.lineWidth = 7; g.strokeRect(12, 12, w - 24, h - 24); text('DZELZCEĻŠ SLĒGTS', w / 2, 74, 74, '#f1eee6', w - 60); text('KARANTĪNAS ROBEŽA', w / 2, 146, 56, '#f0d43a', w - 60); text('iet pa sliedēm aizliegts', w / 2, 208, 46, '#f1eee6', w - 80, SANS, 700); });
  // beside a street that is shut, 2 × 1.4 m
  add('shut', 440, 308, (w, h) => { box(YELLOW, 0, 0, w, h); g.strokeStyle = BLACK; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20); noEntry(100, 116, 72); text('CEĻŠ', 306, 78, 76, BLACK, 220); text('SLĒGTS', 306, 154, 76, BLACK, 230); text('KARANTĪNA', w / 2, 250, 72, RED, w - 50); });
  add('ahead', 230, 236, (w, h) => { box('#e9e7e1', 0, 0, w, h); poly(RED, [[w / 2, 10], [w - 34, 142], [34, 142]]); poly('#f3d021', [[w / 2, 42], [w - 62, 128], [62, 128]]); text('!', w / 2, 98, 64, BLACK); text('KARANTĪNA', w / 2, 170, 40, BLACK, w - 20); text('100 m', w / 2, 210, 38, BLACK); });
  // the plates on the fence, 0.8 × 0.6 m
  add('plate1', 280, 210, (w, h) => { box(YELLOW, 0, 0, w, h); g.strokeStyle = BLACK; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); text('KARANTĪNA', w / 2, 58, 48, BLACK, w - 40); text('NEŠĶĒRSOT!', w / 2, 112, 42, RED, w - 40); text('SNAIPERIS', w / 2, 164, 46, BLACK, w - 40); });
  add('plate2', 280, 210, (w, h) => { box('#efece4', 0, 0, w, h); box(RED, 0, 0, w, 54); text('BĪSTAMI', w / 2, 29, 44, '#f4f2ec', w - 40); bio(76, 130, 56, BLACK); text('INFICĒTA', 200, 106, 34, BLACK, 140); text('TERITORIJA', 200, 152, 34, BLACK, 140); });
  add('plate3', 280, 210, (w, h) => { box(RED, 0, 0, w, h); g.strokeStyle = '#f1eee6'; g.lineWidth = 7; g.strokeRect(9, 9, w - 18, h - 18); skull(76, 104, 56, '#f1eee6', RED); text('MĪNAS', 196, 82, 60, '#f1eee6', 130); text('STĀT!', 196, 144, 52, '#f0d43a', 130); });
  // the arch that sprays, the booth, the vehicles
  add('spray', 640, 92, (w, h) => { box('#16733c', 0, 0, w, h); text('DEZINFEKCIJA   ▼ 5 km/h ▼', w / 2, h / 2 + 2, 60, '#f1eee6', w - 40); });
  add('paper', 120, 160, (w, h) => { box('#efece2', 0, 0, w, h); text('PAZIŅOJUMS', w / 2, 20, 18, BLACK, w - 14); for (let k = 0; k < 11; k++) box('#5b5c5c', 12, 38 + k * 10, 60 + 34 * rnd(), 3); g.strokeStyle = '#2c4b9a'; g.lineWidth = 3; g.beginPath(); g.arc(88, 136, 14, 0, 7); g.stroke(); });
  add('police', 330, 60, (w, h) => text('POLICIJA', w / 2, h / 2 + 3, 66, '#fff', w - 8, HEAVY));
  add('medcar', 330, 60, (w, h) => text('MEDICĪNA', w / 2, h / 2 + 3, 66, '#fff', w - 8, HEAVY));
  add('cross', 120, 120, (w, h) => cross(w / 2, h / 2, 56, '#fff'));
  add('bio', 130, 130, (w, h) => { box(YELLOW, 0, 0, w, h, 8); bio(w / 2, h / 2 + 4, 52, BLACK); });
  add('plateno', 130, 30, (w, h) => { box('#eceae3', 0, 0, w, h, 3); box('#1f3f8a', 0, 0, 14, h); text('KR-1306', w / 2 + 7, h / 2 + 1, 24, BLACK, w - 24); });
  add('route', 320, 60, (w, h) => { box('#0c0d0c', 0, 0, w, h); text('DEPO', w / 2, h / 2 + 2, 50, '#f2a51c', w - 20, '"Courier New", monospace', 700); });
  add('star', 120, 120, (w, h) => poly('#fff', Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 24 : 58, t = -Math.PI / 2 + k * Math.PI / 5; return [w / 2 + r * Math.cos(t), h / 2 + r * Math.sin(t)]; })));
  // the names on the containers (invented), their numbers
  for (const [k, t, st] of [['co0', 'BALTLINE', ''], ['co1', 'Nordkrasts', 'italic'], ['co2', 'DVN CARGO', ''], ['co3', 'SELIJA', '']]) add(k, 460, 110, (w, h) => text(t, w / 2, h / 2 + 4, 104, '#fff', w - 12, HEAVY, 900, st));
  add('code', 230, 60, (w, h) => { text('DVNU 204118 4', w / 2, 18, 30, '#fff', w - 8, SANS, 700); text('22G1', w - 40, 46, 26, '#fff', 90, SANS, 700); });
  // stencilled or sprayed by hand on concrete
  add('st0', 420, 120, (w, h) => text('ATPAKAĻ!', w / 2, h / 2 + 4, 112, '#fff', w - 14, STENCIL)); add('st1', 420, 120, (w, h) => text('NAV IZEJAS', w / 2, h / 2 + 4, 112, '#fff', w - 14, STENCIL)); add('st2', 420, 120, (w, h) => text('SLĒGTS', w / 2, h / 2 + 4, 112, '#fff', w - 14, STENCIL));
  add('hand0', 460, 130, (w, h) => { g.translate(w / 2, h / 2); g.rotate(-0.05); text('izlaidiet mūs', 0, 0, 84, '#fff', w - 30, '"Comic Sans MS", "Segoe Script", cursive', 700); }); add('hand1', 460, 130, (w, h) => { g.translate(w / 2, h / 2); g.rotate(0.04); text('mēs esam dzīvi', 0, 0, 80, '#fff', w - 30, '"Comic Sans MS", "Segoe Script", cursive', 700); });
  // the number of a post: KP and its digits
  add('kp', 150, 100, (w, h) => text('KP', w / 2, h / 2 + 4, 104, '#fff', w - 8, STENCIL)); for (let n = 0; n < 10; n++) add('n' + n, 70, 100, (w, h) => text(String(n), w / 2, h / 2 + 4, 104, '#fff', w - 6, STENCIL));

  let x = 0, y = 0, row = 0;
  for (const { name, w, h, draw } of all.sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (x + w > W) { x = 0; y += row + 6; row = 0; } if (y + h > H) console.warn('border signs: no room for', name);
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); draw(w, h); g.restore();
    // a year in the open: specks of rust and scratches, only where something is painted
    if (h > 200) { g.globalCompositeOperation = 'source-atop'; for (let k = 0; k < w * h / 1400; k++) { g.globalAlpha = 0.10 + 0.14 * rnd(); g.fillStyle = k % 3 ? '#4a3620' : '#f5f0e4'; g.fillRect(w * rnd(), h * rnd(), 2 + 24 * rnd() ** 3, 1 + 12 * rnd() ** 3); } }
    g.restore(); SG['b_' + name] = { u0: (x + 1) / W, u1: (x + w - 1) / W, v0: 1 - (y + h - 1) / H, v1: 1 - (y + 1) / H, a: w / h }; x += w + 6; row = Math.max(row, h);
  }
  const t = toTex(cv, true, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

export { borderSigns };
