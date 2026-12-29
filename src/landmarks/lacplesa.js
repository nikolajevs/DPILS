import * as THREE from 'three';
import { COL } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { wallTopSet } from '../buildings/roofs.js';
import { std } from '../render/materials.js';
import { scene } from '../render/renderer.js';
import { toTex } from '../render/textures.js';
import { hb, sh } from '../core/util.js';
import { lmBoxW, lmWF } from './helpers.js';
import { MURAL, at, lcSolids } from './lacplesa-street.mjs';

/* ---------- Lāčplēša iela ----------
   Its houses are described in src/landmarks/lacplesa-data.mjs and built with the houses of the city (src/fortress/town.js). The
   street is laid by src/world/streets.js after the plan of src/landmarks/lacplesa-street.mjs, its fences are data
   (tools/school-hand.js). Here is what is left: the wall by Stacijas iela, painted panel by panel, its piers in the three colours of
   the German flag (Mapillary, May 2020). The paintings are our own, after what is painted there. */
const PW = 256, PH = 160;   // a panel of the picture, in its pixels
const RED = hb('#a8272d'), GOLD = hb('#d9a52c'), BLACK = hb('#1f1e20'), STONE = hb('#a59f94');

/* What is painted on the panels, from the left as one looks at them from the street. g: the canvas, moved to the panel's corner; each fills
   PW × PH */
const text = (g, t, x, y, size, fill, line) => { g.font = `900 ${size}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size / 5; g.strokeStyle = line; g.strokeText(t, x, y); g.fillStyle = fill; g.fillText(t, x, y); };
const dot = (g, x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const poly = (g, fill, ...p) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
const box = (g, fill, x, y, w, h) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
const sky = (g, a, b) => { const q = g.createLinearGradient(0, 0, 0, PH); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, PW, PH); };
const PANELS = [
  g => { sky(g, '#1d5f86', '#0f2f4a'); for (let i = 0; i < 9; i++) dot(g, 20 + i * 27, 24 + (i * 37) % 60, 5 + i % 4, '#6fb6cf'); dot(g, 92, 92, 40, '#f1efe9'); dot(g, 132, 70, 30, '#f1efe9'); dot(g, 120, 118, 34, '#f1efe9'); box(g, '#a4232c', 40, 130, 140, 30); for (let i = 0; i < 4; i++) box(g, '#1f1e20', 40, 134 + i * 7, 140, 3); },   // a big white glove
  g => { sky(g, '#6b5a86', '#3f2f58'); for (let r = 0; r < 5; r++) for (let i = 0; i < 9; i++) box(g, (r + i) % 3 ? '#a4553a' : '#8a4330', i * 30 - (r % 2) * 15, 100 + r * 13, 28, 11); dot(g, 128, 78, 30, '#e9c7a4'); poly(g, '#e0862a', 92, 66, 100, 36, 128, 26, 156, 36, 164, 66); box(g, '#e0862a', 84, 62, 90, 8); dot(g, 118, 78, 4, '#1f1e20'); dot(g, 140, 78, 4, '#1f1e20'); for (const [i, c] of ['#1f1e20', '#a8272d', '#d9a52c'].entries()) box(g, c, 24, 34 + i * 10, 34, 10); },   // a builder in his helmet
  g => { sky(g, '#7cc4de', '#e4eef0'); box(g, '#5d8f45', 0, 122, PW, 38); poly(g, '#8a5a44', 78, 122, 78, 62, 178, 62, 178, 122); poly(g, '#5a4a60', 68, 62, 128, 34, 188, 62); for (const x of [92, 164]) { box(g, '#d9cdb4', x - 9, 34, 18, 88); poly(g, '#4c6a58', x - 12, 34, x, 6, x + 12, 34); } for (let i = 0; i < 4; i++) box(g, '#33404f', 106 + i * 12, 78, 6, 20); },   // a church with two towers
  g => { sky(g, '#2f7a4f', '#1f5a3c'); text(g, 'HELLO', 128, 48, 58, '#f3efe4', '#1f1e20'); text(g, 'GERMANY', 128, 112, 54, '#d9a52c', '#a8272d'); },
  g => { sky(g, '#c9d6da', '#8fa6ae'); box(g, '#4c8a46', 0, 116, PW, 44); dot(g, 122, 38, 13, '#e2b793'); box(g, '#f3f1ec', 106, 52, 34, 40); box(g, '#1f1e20', 106, 90, 34, 16); poly(g, '#e2b793', 108, 106, 120, 106, 108, 142, 98, 142); poly(g, '#e2b793', 128, 106, 140, 106, 174, 128, 168, 136); poly(g, '#e2b793', 106, 54, 84, 78, 90, 84, 108, 68); poly(g, '#e2b793', 140, 54, 164, 74, 160, 82, 138, 68); dot(g, 196, 132, 14, '#f3f1ec'); dot(g, 196, 132, 5, '#1f1e20'); text(g, '10', 123, 72, 22, '#1f1e20', '#f3f1ec'); },   // the footballer
  g => { sky(g, '#e2a23a', '#c4552c'); text(g, 'BRÜDER', 128, 46, 52, '#2b2f5a', '#f3efe4'); text(g, 'GRIMM', 128, 110, 62, '#2b2f5a', '#f3efe4'); },
  g => { sky(g, '#3a4f7a', '#8a6f9a'); box(g, '#35603c', 0, 120, PW, 40); dot(g, 206, 34, 16, '#efe6bf'); poly(g, '#6f7f5a', 96, 132, 96, 108, 164, 108, 164, 132); poly(g, '#8b8f94', 104, 108, 110, 84, 156, 84, 160, 108); poly(g, '#c7a26a', 112, 84, 118, 66, 150, 66, 152, 84); poly(g, '#c0392f', 122, 66, 126, 52, 146, 52, 148, 66); },   // the four musicians, one on the other
  g => { sky(g, '#dfe5e1', '#a9c2bd'); box(g, '#6d6f72', 0, 126, PW, 34); poly(g, '#3e7fb0', 60, 118, 66, 90, 98, 62, 150, 62, 180, 88, 204, 96, 208, 118); poly(g, '#dff0f4', 100, 86, 108, 70, 124, 70, 124, 86); poly(g, '#dff0f4', 130, 86, 130, 70, 148, 70, 162, 86); for (const x of [92, 176]) { dot(g, x, 120, 17, '#1f1e20'); dot(g, x, 120, 8, '#c9ccce'); } },   // a small round car
  g => { sky(g, '#86c3b4', '#3f8a78'); for (let i = 0; i < 7; i++) { const x = 18 + i * 37; box(g, '#6a4a34', x - 3, 92, 6, 44); poly(g, i % 2 ? '#2c5a3a' : '#3f7a46', x - 20, 100, x, 30 + (i * 13) % 26, x + 20, 100); } box(g, '#d8b04a', 0, 136, PW, 24); poly(g, '#a8272d', 150, 136, 144, 112, 156, 98, 168, 112, 162, 136); dot(g, 156, 100, 8, '#e9c7a4'); },   // the girl in red in the wood
  g => { sky(g, '#23365a', '#4f6f9a'); for (const [i, c] of ['#1f1e20', '#a8272d', '#d9a52c'].entries()) box(g, c, 26, 40 + i * 22, 92, 22); box(g, '#8f2a3a', 138, 40, 92, 26); box(g, '#f1efe9', 138, 66, 92, 14); box(g, '#8f2a3a', 138, 80, 92, 26); dot(g, 128, 126, 16, '#e24a4a'); poly(g, '#e24a4a', 113, 131, 143, 131, 128, 152); },   // the two flags
  g => { sky(g, '#8a2f6a', '#e07a3a'); for (let i = 0; i < 6; i++) poly(g, ['#f0c33c', '#3fa0a0', '#f1efe9'][i % 3], 128, 80, 128 + 170 * Math.cos(i * 1.05), 80 + 170 * Math.sin(i * 1.05), 128 + 170 * Math.cos(i * 1.05 + 0.5), 80 + 170 * Math.sin(i * 1.05 + 0.5)); text(g, 'STREET', 128, 56, 44, '#f3efe4', '#1f1e20'); text(g, 'ART', 128, 108, 56, '#f3efe4', '#1f1e20'); },
  g => { sky(g, '#a9d3e4', '#d9e6df'); box(g, '#7a9a55', 0, 130, PW, 30); for (const [x, h, c] of [[26, 70, '#c98a4a'], [72, 86, '#d9d0b8'], [118, 64, '#b5523c'], [164, 92, '#8fa3b0'], [210, 74, '#d8b46a']]) { box(g, c, x - 20, 130 - h, 40, h); poly(g, '#7a3f32', x - 24, 130 - h, x, 106 - h, x + 24, 130 - h); for (let r = 0; r < 3; r++) for (const q of [-9, 9]) box(g, '#3a4048', x + q - 5, 138 - h + r * 20, 10, 12); } },   // a street of old houses
];
function paint() {
  const c = document.createElement('canvas'); c.width = PW * 4; c.height = PH * 3; const g = c.getContext('2d');
  PANELS.forEach((p, i) => { g.save(); g.beginPath(); g.rect(i % 4 * PW, (i / 4 | 0) * PH, PW, PH); g.clip(); g.translate(i % 4 * PW, (i / 4 | 0) * PH); p(g); g.restore(); });
  // the paint flakes off: spots of bare plaster, more of them low down
  let q = 7; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) { const x = rnd() * c.width, k = i % 3, y = (k + 1 - rnd() ** 2 * 0.9) * PH, r = 0.6 + rnd() ** 4 * 4; g.fillStyle = rnd() < 0.5 ? '#c9c2b4' : '#b3aa9a'; g.beginPath(); g.ellipse(x, y, r * (1 + rnd()), r, rnd() * 3, 0, 7); g.fill(); }
  const t = toTex(c, true, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function lmLacplesa(K) {
  const { s0, s1, d, half, h, n } = MURAL, G = K.plain, pos = [], uv = [], nrm = [], idx = [];
  for (let i = 0; i < n; i++) {
    const a = at(s0 + (s1 - s0) * i / n, d - half), b = at(s0 + (s1 - s0) * (i + 1) / n, d - half); let F = lmWF(a, b);
    const m = at((s0 + s1) / 2, 0); if ((m[0] - a[0]) * F.nx + (m[1] - a[1]) * F.nz < 0) F = lmWF(b, a);   // its face looks to the street
    const p = 0.21, y0 = 0.36, y1 = h - 0.16;
    lmBoxW(G, F, 0, F.L, -0.5, y1, 0, 2 * half, STONE); lmBoxW(G, F, 0, F.L, y1, h - 0.06, -0.06, 2 * half + 0.06, sh(STONE, 1.1));
    // the pier at each end of the panel, half of it here, on a foot of bare stone: one striped black, red and gold, one red, one gold
    for (const [u, w, j, c0, c1] of [[0, 1, i, RED, GOLD], [F.L, -1, i + 1, RED, BLACK]]) {
      const k = j % 3, on = (q0, q1, y0, y1, o, c) => lmBoxW(G, F, Math.min(u + w * q0, u + w * q1), Math.max(u + w * q0, u + w * q1), y0, y1, -o, 2 * half + o, c);
      on(0, p, -0.5, 0.4, 0.12, sh(STONE, 0.9)); on(0, k ? p : p / 3, 0.4, h, 0.12, k === 2 ? GOLD : c0); if (!k) on(p / 3, p, 0.4, h, 0.12, c1);
      on(0, p + 0.05, h, h + 0.12, 0.18, sh(k === 2 ? GOLD : RED, 0.9));
    }
    const k = pos.length / 3, c = i % 4, r = i / 4 | 0, e = 0.004;
    // the first point lies on the right as one looks at the wall from the street
    for (const [s, q, u, v] of [[p, y0, 1 - e, e], [F.L - p, y0, e, e], [F.L - p, y1, e, 1 - e], [p, y1, 1 - e, 1 - e]]) { const [x, , z] = F.at(s, 0, -0.015); pos.push(x, q, z); nrm.push(F.nx, 0, F.nz); uv.push((c + u) / 4, 1 - (r + 1 - v) / 3); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, std({ map: paint(), roughness: 0.88, metalness: 0, side: THREE.DoubleSide }, 'lm-lac-mural')); m.receiveShadow = true; scene.add(m);
  for (const [ax, az, bx, bz, r, top] of lcSolids()) { const k = COL.s.length / 6; COL.add(ax, az, bx, bz, r, 0); wallTopSet(k, k + 1, Math.min(terrainH(ax, az), terrainH(bx, bz)) + top); }
}

export { lmLacplesa };
