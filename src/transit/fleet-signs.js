import { LIVERIES, ROWS } from './fleet-material.js';
import { LIVERY, NUMBERS } from './fleet.mjs';

/* ---------- what is written on the public transport ----------
   Two sheets. The boards of lamps: a row of 160 × 16 dots for every route and its last stop, one byte a dot — the shader
   shows each as a lamp. The signs: the marks of the city transport and of the makers (a grid of 4 × 4 cells, 256 × 64),
   below them the numbers of the vehicles (16 × 8 cells, 64 × 32). */
const DECAL = { ds: 0, scania: 1, citywide: 2, icons: 3, plate: 4, lily: 5, evo: 6, tver: 7, rvr: 8, ukvz: 9, vivi: 10, coach: 11, cng: 12, train: 13, plate2: 14, dsw: 15 };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// one row: the number in the first 32 dots, then where it goes, narrowed when long
function boardRow(g, i, num, dest) {
  g.save(); g.beginPath(); g.rect(0, i * 16, 160, 16); g.clip(); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  const put = (t, x, w, px, mid) => { g.font = `700 ${px}px "Arial Narrow", Arial, "Liberation Sans Narrow", sans-serif`; const m = g.measureText(t).width, k = Math.min(1, w / m); g.save(); g.translate(x + (mid ? (w - m * k) / 2 : 0), i * 16 + 13); g.scale(k, 1); g.fillText(t, 0, 0); g.restore(); };
  if (num) put(num, 1, 29, 15, true); if (dest) put(dest, 34, 125, 13, true); g.restore();
}
function boardSheet(rows) { const c = canvas(160, 16 * ROWS), g = c.getContext('2d', { willReadFrequently: true }); rows.slice(0, ROWS).forEach(([n, d], i) => boardRow(g, i, n, d)); const p = g.getImageData(0, 0, 160, 16 * ROWS).data, out = new Uint8Array(160 * 16 * ROWS); for (let y = 0; y < 16 * ROWS; y++) for (let x = 0; x < 160; x++) { const row = y >> 4, up = 15 - (y & 15); out[(row * 16 + up) * 160 + x] = p[4 * (y * 160 + x) + 3]; } return out; }
function signSheet() {
  const c = canvas(1024, 512), g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const cell = (id, fn) => { g.save(); g.translate(id % 4 * 256, (id >> 2) * 64); g.beginPath(); g.rect(1, 1, 254, 62); g.clip(); fn(); g.restore(); };
  const word = (t, col, px, { x = 128, y = 33, w = 244, font = 'Arial', weight = 700, sp = 0 } = {}) => { g.font = `${weight} ${px}px ${font}, sans-serif`; try { g.letterSpacing = sp + 'px'; } catch (e) { /* as it comes */ } g.fillStyle = col; g.fillText(t, x + sp / 2, y, w); try { g.letterSpacing = '0px'; } catch (e) { /* same */ } };
  const snake = col => { g.strokeStyle = col; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); g.moveTo(10, 12); g.lineTo(34, 12); g.quadraticCurveTo(46, 12, 46, 31); g.quadraticCurveTo(46, 52, 34, 52); g.lineTo(14, 52); g.lineTo(14, 26); g.moveTo(88, 12); g.lineTo(64, 12); g.quadraticCurveTo(55, 12, 55, 21); g.quadraticCurveTo(55, 30, 64, 31); g.lineTo(76, 32); g.quadraticCurveTo(85, 33, 85, 42); g.quadraticCurveTo(85, 52, 76, 52); g.lineTo(52, 52); g.stroke(); g.textAlign = 'left'; word('DAUGAVPILS', col, 25, { x: 98, y: 21, w: 152 }); word('SATIKSME', col, 25, { x: 98, y: 46, w: 152 }); g.textAlign = 'center'; };
  cell(DECAL.ds, () => snake('#f0c419')); cell(DECAL.dsw, () => snake('#f4f5f5'));
  cell(DECAL.scania, () => word('SCANIA', '#cfd4d7', 54, { sp: 5, w: 250 })); cell(DECAL.citywide, () => word('SCANIA CITYWIDE', '#c6cbce', 24, { sp: 5, w: 250, weight: 400 }));
  cell(DECAL.icons, () => { for (const [i, t] of [[0, '♿'], [1, ''], [2, '']]) { const x = 42 + i * 82; g.fillStyle = '#1f7fd0'; g.beginPath(); g.arc(x, 32, 29, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 4; if (i === 0) { g.beginPath(); g.arc(x - 1, 38, 12, 0.2, 3.9); g.stroke(); g.beginPath(); g.arc(x - 2, 13, 4.5, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 2, 19); g.lineTo(x - 1, 34); g.lineTo(x + 10, 34); g.lineTo(x + 15, 47); g.stroke(); } else if (i === 1) { g.beginPath(); g.moveTo(x - 15, 16); g.lineTo(x - 9, 30); g.lineTo(x + 14, 30); g.arc(x + 1, 28, 13, 0, -1.6, true); g.moveTo(x - 8, 30); g.lineTo(x - 2, 40); g.lineTo(x + 8, 40); g.stroke(); for (const d of [-5, 9]) { g.beginPath(); g.arc(x + d, 47, 4.5, 0, 7); g.stroke(); } } else { g.beginPath(); g.arc(x, 13, 4.5, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 34); g.lineTo(x - 7, 51); g.moveTo(x, 34); g.lineTo(x + 7, 51); g.moveTo(x - 9, 32); g.lineTo(x, 22); g.lineTo(x + 9, 32); g.stroke(); } void t; } });
  for (const [id, t] of [[DECAL.plate, 'NF·6950'], [DECAL.plate2, 'LT·4087']]) cell(id, () => { g.fillStyle = '#f3f4f2'; g.fillRect(4, 6, 248, 52); g.strokeStyle = '#1b1b1b'; g.lineWidth = 3; g.strokeRect(5, 7, 246, 50); g.fillStyle = '#1d3f94'; g.fillRect(7, 9, 24, 46); word(t, '#15171a', 44, { x: 142, y: 34, w: 208 }); });
  cell(DECAL.lily, () => { g.translate(128, 32); g.fillStyle = '#e9c21a'; for (const s of [-1, 0, 1]) { g.save(); g.scale(s || 1, 1); g.beginPath(); if (!s) { g.moveTo(0, -30); g.quadraticCurveTo(11, -14, 5, 6); g.lineTo(-5, 6); g.quadraticCurveTo(-11, -14, 0, -30); } else { g.moveTo(6, 6); g.quadraticCurveTo(9, -22, 22, -20); g.quadraticCurveTo(34, -16, 27, -3); g.quadraticCurveTo(25, -12, 19, -9); g.quadraticCurveTo(14, -4, 13, 6); } g.fill(); g.restore(); } g.fillRect(-16, 7, 32, 5); g.beginPath(); g.moveTo(-5, 13); g.lineTo(5, 13); g.lineTo(2, 30); g.lineTo(-2, 30); g.moveTo(7, 13); g.lineTo(13, 13); g.quadraticCurveTo(15, 24, 21, 24); g.lineTo(12, 27); g.moveTo(-7, 13); g.lineTo(-13, 13); g.quadraticCurveTo(-15, 24, -21, 24); g.lineTo(-12, 27); g.fill(); });
  cell(DECAL.evo, () => { word('EVO', '#c9ced1', 40, { sp: 16, y: 35, weight: 400 }); });
  cell(DECAL.tver, () => { g.strokeStyle = '#b9bfc3'; g.lineWidth = 4; g.beginPath(); g.ellipse(128, 32, 44, 27, 0, 0, 7); g.moveTo(84, 32); g.lineTo(172, 32); g.moveTo(128, 5); g.lineTo(128, 59); g.stroke(); g.beginPath(); g.ellipse(128, 32, 22, 27, 0, 0, 7); g.stroke(); });
  cell(DECAL.rvr, () => word('RVR', '#d5d9db', 56, { sp: 10, weight: 900 }));
  cell(DECAL.ukvz, () => { g.fillStyle = '#d3d8db'; g.beginPath(); g.moveTo(70, 12); g.lineTo(120, 24); g.lineTo(128, 14); g.lineTo(136, 24); g.lineTo(186, 12); g.lineTo(140, 52); g.lineTo(116, 52); g.fill(); });
  cell(DECAL.vivi, () => word('vivi', '#1e2147', 60, { weight: 900 })); cell(DECAL.train, () => word('DR1AM - 254', '#16181b', 36, { w: 246 }));
  cell(DECAL.coach, () => word('LATVIJAS REĢIONI', '#2b5f9e', 28, { w: 246 })); cell(DECAL.cng, () => { g.fillStyle = '#1e8f5a'; g.beginPath(); g.moveTo(128, 4); g.lineTo(188, 32); g.lineTo(128, 60); g.lineTo(68, 32); g.fill(); word('CNG', '#fff', 24, { y: 33 }); });
  NUMBERS.forEach((t, i) => { g.save(); g.translate(i % 16 * 64 + 32, 256 + (i >> 4) * 32 + 17); g.font = '700 31px "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#fff'; g.fillText(t, 0, 0, 60); g.restore(); });
  return c;
}
// the sheets and the liveries into the uniforms of the material
function paintSigns(U, THREE, rows = [['3', 'Stropi'], ['1', 'Butļerova iela'], ['8', 'Esplanāde – Cietoksnis']]) {
  const b = new THREE.DataTexture(boardSheet(rows), 160, 16 * ROWS, THREE.RedFormat); b.minFilter = THREE.LinearFilter; b.magFilter = THREE.LinearFilter; b.needsUpdate = true;
  const d = new THREE.CanvasTexture(signSheet()); d.anisotropy = 4; d.generateMipmaps = true; d.minFilter = THREE.LinearMipmapLinearFilter;
  U.uBoards.value = b; U.uDecals.value = d; U.uLivery.value = Array.from({ length: LIVERIES * 4 }, (_, i) => { const n = parseInt((LIVERY[i >> 2] ? LIVERY[i >> 2][i & 3] : '#888888').slice(1), 16); return new THREE.Vector3(n >> 16, n >> 8 & 255, n & 255).divideScalar(255); });   // as written: the shader makes them linear
}
export { DECAL, paintSigns };
