import * as THREE from 'three';
import { mkCanvas, toTex } from '../render/textures.js';
import { SG } from './fuel-signs.js';

/* ---------- the signs of the car services ----------
   One picture for all of them, drawn after the photographs: the names cut out by their alpha, the boards, the faces of the
   totems, what hangs in the workshops. The pictures go into SG of fuel-signs.js, so that the pen (fuel-mesh.js) finds
   them; their names begin with s_, and only a mesh with the picture of serviceSigns() may use them (service.js). */
const W = 2048, H = 1800, SANS = 'Arial, "Helvetica Neue", Helvetica, sans-serif', HEAVY = `"Arial Black", ${SANS}`;

function serviceSigns() {
  const cv = mkCanvas(W, H), g = cv.getContext('2d'), all = [], add = (name, w, h, draw) => all.push({ name, w, h, draw });
  const box = (c, a, b, w, h, r = 0) => { g.fillStyle = c; g.beginPath(); if (r) g.roundRect(a, b, w, h, r); else g.rect(a, b, w, h); g.fill(); };
  const text = (t, a, b, px, c, w = 1e4, font = SANS, wt = 900, st = '') => { g.font = `${st} ${wt} 100px ${font}`; const k = Math.min(px, 100 * w / g.measureText(t).width); g.font = `${st} ${wt} ${k}px ${font}`; g.fillStyle = c; g.fillText(t, a, b + k * 0.04); };
  const word = (name, t, w, h, font = SANS, wt = 900, st = '') => add(name, w, h, () => text(t, w / 2, h / 2, h, '#fff', w * 0.96, font, wt, st));
  const line = (c, w, pts, shut = false) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); if (shut) g.closePath(); g.stroke(); };
  const oval = (c, a, b, rx, ry, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(a, b, rx, ry, 0, 0, 7); g.stroke(); };
  const rhomb = (a, b, r, c, w) => line(c, w, [[a, b - r], [a + r * 0.62, b], [a, b + r], [a - r * 0.62, b]], true);
  const spanner = (a, b, l, c, turn) => { g.save(); g.translate(a, b); g.rotate(turn); g.fillStyle = c; g.fillRect(-l * 0.07, -l * 0.36, l * 0.14, l * 0.72); for (const q of [-1, 1]) { g.lineWidth = l * 0.1; g.strokeStyle = c; g.beginPath(); g.arc(0, q * l * 0.45, l * 0.13, q > 0 ? 2.2 : -0.95, q > 0 ? 7.2 : 4.05); g.stroke(); } g.restore(); };
  // a car from its side, l long
  const car = (a, b, l, c, glass = '#cfe3ee') => {
    g.save(); g.translate(a, b); g.scale(l / 100, l / 100); g.fillStyle = c; g.beginPath(); g.moveTo(-50, 8); g.quadraticCurveTo(-50, -4, -38, -6); g.lineTo(-24, -9); g.quadraticCurveTo(-12, -23, 2, -23); g.quadraticCurveTo(18, -23, 28, -9); g.quadraticCurveTo(50, -7, 50, 8); g.closePath(); g.fill();
    g.fillStyle = glass; g.beginPath(); g.moveTo(-19, -9); g.quadraticCurveTo(-10, -19, 0, -19); g.lineTo(0, -9); g.closePath(); g.fill(); g.beginPath(); g.moveTo(3, -9); g.lineTo(3, -19); g.quadraticCurveTo(14, -19, 22, -9); g.closePath(); g.fill();
    for (const s of [-29, 29]) { g.fillStyle = '#17191c'; g.beginPath(); g.arc(s, 8, 9, 0, 7); g.fill(); g.fillStyle = '#c3c7ca'; g.beginPath(); g.arc(s, 8, 5, 0, 7); g.fill(); } g.restore();
  };

  // the names over the fronts, white: the pen tints them
  word('renault', 'RENAULT', 480, 100, HEAVY); word('nissan', 'NISSAN', 420, 90, SANS); word('auto', 'Autoserviss', 420, 90, SANS, 700); word('favorits', 'Autofavorīts', 520, 100, SANS);
  word('centrs', 'AUTOCENTRS', 640, 100, HEAVY); word('salons', 'AUTOSALONS', 640, 90, SANS); word('riepu', 'RIEPU CENTRS', 660, 90, SANS); word('magistr', 'Magistr', 400, 110, HEAVY, 900, 'italic'); word('skuba', 'Skuba', 330, 110, HEAVY, 900, 'italic');
  word('aspert', 'ASPERT', 340, 90, HEAVY); word('kia', 'KIA', 220, 100, HEAVY); word('autodoms', 'AUTODOMS', 560, 100, HEAVY); word('pitstop', 'PITSTOP', 480, 100, HEAVY, 900, 'italic'); word('serviss', 'AUTOSERVISS', 560, 80, SANS); word('veikals', 'VEIKALS', 340, 80); word('ieeja', 'Ieeja', 170, 70, SANS, 700); word('dalas', 'Rezerves daļas', 480, 80, SANS, 700); word('skoda', 'ŠKODA', 330, 80, SANS);
  add('mobil', 330, 100, (w, h) => { text('M', 50, h / 2, 100, '#12479d', 90, SANS); text('o', 122, h / 2, 104, '#d8232a', 70, SANS); text('bil', 212, h / 2, 100, '#12479d', 120, SANS); });
  for (const n of [1, 2, 3]) word(String(n), String(n), 70, 90, HEAVY);

  // the boards
  add('romb', 130, 170, (w, h) => { rhomb(w / 2, h / 2, 72, '#3c4146', 22); rhomb(w / 2, h / 2, 72, '#e4e7ea', 12); });
  add('toyota', 640, 100, (w, h) => { oval('#23282d', 74, h / 2, 60, 40, 9); oval('#23282d', 74, h / 2 - 12, 30, 24, 8); oval('#23282d', 74, h / 2 + 2, 15, 36, 8); text('Toyota serviss', 390, h / 2, 82, '#23282d', 480, SANS, 700); });
  add('parts', 640, 190, (w, h) => { box('#1f2742', 0, 0, w, h); spanner(92, h / 2, 130, '#e9ecef', 0.8); spanner(92, h / 2, 130, '#e9ecef', -0.8); g.textAlign = 'left'; text('Oriģinālās REZERVES DAĻAS', 190, 42, 42, '#fff', 430, SANS, 700); text('Garantijas TEHNISKĀ APKOPE', 190, 96, 42, '#fff', 430, SANS, 700); text('Profesionāls SERVISS', 190, 150, 42, '#fff', 430, SANS, 700); });
  add('opel', 420, 100, (w, h) => { box('#f3c50f', 0, 0, w, h); g.strokeStyle = '#1b1d1f'; g.lineWidth = 8; g.beginPath(); g.arc(62, h / 2, 34, 0, 7); g.stroke(); line('#1b1d1f', 9, [[22, 58], [66, 58], [58, 42], [102, 42]]); text('OPEL', 262, h / 2, 90, '#1b1d1f', 250, HEAVY); });
  add('michelin', 560, 90, (w, h) => { box('#1d3a86', 0, 0, w, h); text('MICHELIN', w / 2 + 30, h / 2, 74, '#fff', 420, SANS, 900, 'italic'); g.fillStyle = '#fff'; for (const [a, b, r] of [[50, 22, 13], [50, 44, 18], [50, 66, 16]]) { g.beginPath(); g.ellipse(a, b, r + 6, r, 0, 0, 7); g.fill(); } });
  add('tyres', 660, 120, (w, h) => { box('#f0c419', 0, 0, w, h); text('RIEPU SERVISS', w / 2, 40, 62, '#1d2b5a', 620, HEAVY); text('montāža · balansēšana · remonts', w / 2, 90, 40, '#b8141d', 620, SANS, 700); });
  add('sd', 640, 190, (w, h) => { box('#f1f3f3', 0, 0, w, h); box('#2c5fae', 0, h - 52, w, 52); text('„SD auto"', 190, 40, 46, '#4b5054', 300, SANS, 700); text('AUTOSERVISS', 200, 98, 74, '#1c2024', 370, SANS); text('Nometņu iela 29', w / 2, h - 25, 36, '#fff', 560, SANS, 700); car(505, 84, 200, '#2c5fae'); });
  add('velo', 640, 190, (w, h) => { box('#c3202a', 0, 0, w, h); text('VELOSERVISS', w / 2 + 60, 46, 70, '#fff', 450, SANS); text('velosipēdu remonts, rezerves', w / 2 + 60, 104, 38, '#fff', 450, SANS, 700); text('daļas un aksesuāri', w / 2 + 60, 150, 38, '#fff', 450, SANS, 700); for (const a of [38, 116]) { g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(a, 116, 30, 0, 7); g.stroke(); } line('#fff', 6, [[38, 116], [62, 66], [102, 66], [116, 116]]); line('#fff', 6, [[62, 66], [78, 116], [102, 66]]); line('#fff', 6, [[38, 116], [78, 116]]); line('#fff', 6, [[98, 54], [112, 50]]); });
  add('montaza', 420, 130, (w, h) => { box('#1f56a8', 0, 0, w, h); text('Riepu montāža', w / 2, 40, 54, '#fff', 390, SANS, 700); text('Riteņu ģeometrija', w / 2, 92, 54, '#fff', 390, SANS, 700); });
  add('krasa', 420, 260, (w, h) => { box('#f3efe6', 0, 0, w, h); text('AUTOKRĀSOŠANA', w / 2, 44, 60, '#d2472a', 390, HEAVY); car(w / 2, 140, 230, '#c3202a'); text('AUTOPULĒŠANA', w / 2, 220, 60, '#d2472a', 390, HEAVY); });
  add('remonts', 420, 260, (w, h) => { box('#f0c419', 0, 0, w, h); box('#1c2024', 0, 0, w, 66); text('AUTO REMONTS', w / 2, 34, 52, '#f0c419', 390, HEAVY); spanner(74, 160, 130, '#1c2024', 0.6); g.textAlign = 'left'; ['ritošā daļa', 'dzinējs', 'bremzes', 'riepas'].forEach((t, i) => text(t, 150, 96 + i * 42, 38, '#1c2024', 260, SANS, 700)); });
  add('check', 512, 64, (w, h) => { box('#f3f4f4', 0, 0, w, h); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) box('#17191c', i * 32, j * 32, 32, 32); });

  // the faces of the totems, 1.9 × 8 m
  add('t_renault', 100, 420, (w, h) => { box('#eef0f0', 0, 0, w, h); box('#f2b51d', 0, 0, w, 132); rhomb(w / 2, 66, 42, '#4a4f54', 15); rhomb(w / 2, 66, 42, '#eceff1', 8); for (let i = 1; i < 5; i++) box('#c9cdce', 0, 132 + i * 58, w, 2); });
  add('t_kia', 130, 420, (w, h) => { box('#d9dcde', 0, 0, w, h); box('#a5121d', 0, 0, w, 150); g.fillStyle = '#d9dcde'; g.beginPath(); g.moveTo(0, 168); g.lineTo(w, 118); g.lineTo(w, 170); g.lineTo(0, 170); g.fill(); oval('#fff', w / 2, 66, 50, 26, 6); text('KIA', w / 2, 66, 34, '#fff', 74, HEAVY); text('SIA Magistr', w / 2, 214, 26, '#a5121d', 110, SANS, 700); box('#a5121d', 0, h - 22, w, 22); });
  add('t_peugeot', 110, 360, (w, h) => { box('#1a2130', 0, 0, w, h); line('#d6dade', 7, [[40, 110], [52, 62], [70, 48], [62, 78], [78, 92], [60, 112]]); text('PEUGEOT', w / 2, 146, 24, '#d6dade', 96, SANS, 700); box('#3a6fb8', 0, h - 16, w, 16); });
  add('t_favorits', 130, 420, (w, h) => { box('#e9ebec', 0, 0, w, h); box('#c3202a', 0, 0, w, 96); text('Autofavorīts', w / 2, 50, 34, '#fff', 118, SANS); oval('#c3202a', w / 2, 158, 40, 27, 6); oval('#c3202a', w / 2, 150, 20, 16, 5); oval('#c3202a', w / 2, 159, 10, 24, 5); text('serviss', w / 2, 214, 30, '#23282d', 110, SANS, 700); box('#f3c50f', 0, 262, w, 60); text('OPEL', w / 2, 292, 36, '#1b1d1f', 110, HEAVY); text('daļas', w / 2, 362, 30, '#23282d', 110, SANS, 700); });
  // what a service hangs out by the road
  add('board', 300, 230, (w, h) => { box('#ffffff', 0, 0, w, h, 10); box('#1f56a8', 0, 0, w, 74, 10); text('AUTOSERVISS', w / 2, 38, 44, '#fff', 270, HEAVY); spanner(66, 152, 110, '#1f56a8', 0.7); g.textAlign = 'left'; text('P. – S.', 128, 118, 38, '#1c2024', 150, SANS, 700); text('9 – 18', 128, 166, 50, '#1c2024', 150, SANS); });

  // in the workshops: a board with the tools, a chart of oils, the way out, the calendar
  add('tools', 360, 150, (w, h) => { box('#2c5fae', 0, 0, w, h); g.fillStyle = '#23498a'; for (let i = 0; i < 24; i++) for (let j = 0; j < 10; j++) g.fillRect(6 + i * 15, 6 + j * 15, 3, 3); for (let i = 0; i < 7; i++) spanner(26 + i * 25, 72, 60 + i * 8, '#d4d8db', 0); for (let i = 0; i < 4; i++) { box(['#c3202a', '#f0c419', '#c3202a', '#17191c'][i], 206 + i * 20, 26, 11, 40, 4); box('#d4d8db', 209 + i * 20, 66, 5, 46); } box('#d4d8db', 296, 34, 48, 20, 3); box('#8a5a34', 315, 54, 10, 74); });
  add('oil', 200, 260, (w, h) => { box('#17191c', 0, 0, w, h); text('MOTOREĻĻAS', w / 2, 30, 30, '#f0c419', 184, HEAVY); [['#c3202a', '5W-30'], ['#1f56a8', '5W-40'], ['#2f8f43', '10W-40']].forEach(([c, t], i) => { box(c, 24, 62 + i * 62, 40, 50, 5); box('#e8eaeb', 30, 78 + i * 62, 28, 22); g.textAlign = 'left'; text(t, 80, 88 + i * 62, 34, '#fff', 110, SANS, 700); g.textAlign = 'center'; }); });
  add('exit', 160, 70, (w, h) => { box('#0d8a43', 0, 0, w, h, 5); text('IZEJA', w * 0.58, h / 2, 34, '#fff', 96); line('#fff', 7, [[44, 35], [16, 35], [28, 22]]); line('#fff', 7, [[16, 35], [28, 48]]); });
  add('prices', 260, 260, (w, h) => { box('#f3f4f2', 0, 0, w, h, 6); box('#1f56a8', 0, 0, w, 48); text('CENRĀDIS', w / 2, 25, 34, '#fff', 230, HEAVY); [['Dzinējs', '90'], ['Virsbūve', '70'], ['Stūre', '40'], ['Radiators', '35'], ['Bremzes', '30'], ['Bāka', '25'], ['Riepa', '12']].forEach(([a, b], i) => { g.textAlign = 'left'; text(a, 16, 68 + i * 28, 24, '#1c2024', 150, SANS, 700); g.textAlign = 'right'; text('līdz ' + b + ' Ls', w - 14, 68 + i * 28, 24, '#b8141d', 100, SANS, 700); }); });
  // side by side in rows, the tall ones first
  let x = 0, y = 0, row = 0;
  for (const { name, w, h, draw } of all.sort((a, b) => b.h - a.h)) {
    if (x + w > W) { x = 0; y += row + 6; row = 0; } if (y + h > H) console.warn('service signs: no room for', name);
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore();
    SG['s_' + name] = { u0: (x + 1) / W, u1: (x + w - 1) / W, v0: 1 - (y + h - 1) / H, v1: 1 - (y + 1) / H, a: w / h }; x += w + 6; row = Math.max(row, h);
  }
  const t = toTex(cv, true, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

export { serviceSigns };
