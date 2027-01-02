import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { CARROAD, COL, inBuilding, matPlain } from '../world/data.js';
import { addPole, poleSpot, rangeFall } from '../world/poles.js';
import { routeAt } from './route-match.js';
import { std } from '../render/materials.js';
import { READ, mkCanvas } from '../render/textures.js';
import { ANISO, camera, scene } from '../render/renderer.js';
import { terrainH } from '../world/terrain.js';
import { walkH } from '../world/walkgrid.js';
import { GB, box, lathe } from '../core/geometry.js';
import { STUFF } from '../core/stuff.mjs';
import { hb } from '../core/util.js';
import { $, hide } from '../core/env.js';
import { P } from '../game/player.js';
import { STOPS as STOPS_STA } from '../landmarks/stacijas-street.mjs';
import { STOPS as STOPS_VNB } from '../landmarks/vienibas-street.mjs';
import { STOPS as STOPS_CIE } from '../landmarks/cietoksna-street.mjs';
import { STOPS as STOPS_SMI } from '../landmarks/smilsu-street.mjs';
import { STOPS as STOPS_KAU } from '../landmarks/kaunas-street.mjs';
import { STOPS as STOPS_JAT } from '../landmarks/jatnieku-street.mjs';
import { STOPS as STOPS_VAR } from '../landmarks/varsavas-street.mjs';
import { STOPS as STOPS_JEL } from '../landmarks/jelgavas-street.mjs';
import { STOPS as STOPS_PIE } from '../landmarks/piekrastes-street.mjs';
import { SHELTERS } from '../petera/square-plan.mjs';

/* ---------- the stops of the city's public transport ----------
   Where: by the kerb on the right of the way the vehicles go there, along it, open towards the road. For a bus the
   kerb of the road it was laid on, the shelter 2.4 m beyond it on the sidewalk; for a tram the kerb of the road its
   track runs in, or 2.5 m off a track on its own: the roof (0.88 m to either side of the middle) then clears the tram
   (1.24 m to either side of the track) by 0.38 m — 2 m off, it reached into the car and stood over the platform's edge
   (the stops by Vienības nams); moved along the kerb (up to 8 m) off a house or another carriageway, else only the
   pole. One per stop of the feed, none within 6 m of another.
   What, after the photos of Daugavpils (Mapillary 2020–2021): two kinds of shelter.
   - the new one (every tram stop, two bus stops in five): anthracite frame, glass back of three panes and one glass end,
     a thin flat roof whose front and back fascia carry the stop's name, a bench of light wooden slats on steel arms
     from the posts, the timetable sheet behind glass, a bin by the open end;
   - the old one: a maroon frame of round tubes, a smoked roof in a maroon fascia, the back glass crossed by a rail,
     a lit poster (citylight) as its far end, a bench of grey metal slats.
   Both have a lamp strip under the roof and, the old one, the poster lit at night (the vehicles' glow, TX.glow).
   The pole with its sign stands off every carriageway (moved along the kerb, or left out) and is a mesh of its own: a
   car knocks it down (src/world/poles.js). The sign is blue with a white bus, or red (the colour of the trams in
   the badges) with a white tram; under it a white plate with the stop's name.
   The names, the pictograms and the timetable sheet are one single-channel atlas (the "ink": 1 where the letter is),
   drawn in the colour that stands out on the plate's own (white on dark, near-black on light).
   Near a stop the board over it gives the next departures from it (updateStopBoard). */

const ATW = 2048, ATH = 1024, CW = 256, CH = 32;   // the atlas; a name cell 256 × 32 (8 : 1)
const NAME_ROW0 = 4;   // rows 0–3 (128 px): the bus, the tram, the timetable sheet
function inkAtlas(names) {
  const cv = mkCanvas(ATW, ATH), g = cv.getContext('2d', READ);
  g.fillStyle = '#000'; g.fillRect(0, 0, ATW, ATH); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };
  const hole = (x, y, w, h, r = 3) => { g.save(); g.globalCompositeOperation = 'destination-out'; rr(x, y, w, h, r); g.restore(); };
  // the bus: side view, windows, two wheels (cell 0, 0)
  rr(14, 34, 100, 54, 9); hole(22, 42, 16, 18); hole(42, 42, 16, 18); hole(62, 42, 16, 18); hole(82, 42, 24, 22, 4);
  g.globalCompositeOperation = 'destination-out'; for (const x of [36, 92]) { g.beginPath(); g.arc(x, 88, 12, 0, 6.3); g.fill(); } g.globalCompositeOperation = 'source-over';
  for (const x of [36, 92]) { g.beginPath(); g.arc(x, 90, 9, 0, 6.3); g.fill(); }
  // the tram: the body on the rail, the pantograph to the wire (cell 128, 0)
  g.save(); g.translate(128, 0);
  rr(10, 44, 108, 48, 8); for (let k = 0; k < 4; k++) hole(18 + k * 24, 52, 18, 18);
  g.fillRect(6, 100, 116, 4); for (const x of [30, 98]) { g.beginPath(); g.arc(x, 94, 6, 0, 6.3); g.fill(); }
  g.lineWidth = 4; g.beginPath(); g.moveTo(50, 44); g.lineTo(72, 28); g.lineTo(52, 16); g.stroke(); g.fillRect(36, 12, 40, 4);
  g.restore();
  // the timetable sheet: a heading, two columns of times (cell 256, 0); drawn in ink on white
  g.save(); g.translate(256, 0);
  g.fillRect(8, 8, 112, 14); g.fillRect(8, 26, 60, 5);
  for (let k = 0; k < 11; k++) { const y = 38 + k * 8; g.fillRect(8, y, 12, 4); g.fillRect(26, y, 30 + (k * 37 % 20), 3); g.fillRect(68, y, 12, 4); g.fillRect(86, y, 22 + (k * 53 % 14), 3); }
  g.restore();
  // the names
  const cell = new Map();
  g.textBaseline = 'middle'; g.textAlign = 'center';
  names.forEach((n, i) => {
    const col = i % (ATW / CW), row = NAME_ROW0 + Math.floor(i / (ATW / CW)); if (row * CH >= ATH) return;
    g.font = '600 22px "Golos Text", "Segoe UI", Arial, sans-serif';
    const w = g.measureText(n).width, sc = Math.min(1, (CW - 14) / w);
    g.save(); g.translate(col * CW + CW / 2, row * CH + CH / 2 + 1); g.scale(sc, 1); g.fillText(n, 0, 0); g.restore();
    cell.set(n, [col * CW / ATW, row * CH / ATH, (col + 1) * CW / ATW, (row + 1) * CH / ATH]);
  });
  // one channel: 2 MB instead of 8
  const px = g.getImageData(0, 0, ATW, ATH).data, red = new Uint8Array(ATW * ATH);
  for (let i = 0; i < red.length; i++) red[i] = px[i * 4];
  const t = new THREE.DataTexture(red, ATW, ATH, THREE.RedFormat, THREE.UnsignedByteType);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = ANISO; t.needsUpdate = true;
  const cells = { bus: [0, 0, 128 / ATW, 128 / ATH], tram: [128 / ATW, 0, 256 / ATW, 128 / ATH], sheet: [256 / ATW, 0, 384 / ATW, 128 / ATH] };
  return { tex: t, cell, cells };
}
function inkMaterial(tex) {
  return std({ vertexColors: true, roughness: 0.55, metalness: 0 }, 'stop-ink', s => {
    s.uniforms.uInk = { value: tex };
    s.vertexShader = 'attribute vec2 aUv; varying vec2 vInkUv;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvInkUv = aUv;');
    s.fragmentShader = 'uniform sampler2D uInk; varying vec2 vInkUv;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float ink = texture2D(uInk, vInkUv).r, l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, l > 0.2 ? vec3(0.012) : vec3(0.86), ink); }`);
  });
}
/* the plates: quads with the plate's colour and a cell of the atlas; normals as bytes (rangeFall turns them so) */
class InkB {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.i = []; this.v = 0; }
  // a plate w × h facing (nx, nz), its middle at (x, y, z); uv the cell [u0, v0 (top), u1, v1]
  quad(x, y, z, nx, nz, w, h, uv, col) {
    const ex = nz * w / 2, ez = -nx * w / 2, lift = STATE.GBC ? STATE.GBC(x, y, z) : 0; x += nx * 0.004; z += nz * 0.004; y += lift;
    const k = this.v, [u0, v0, u1, v1] = uv;
    for (const [sx, sy, u, v] of [[-1, -1, u0, v1], [1, -1, u1, v1], [1, 1, u1, v0], [-1, 1, u0, v0]]) {
      this.p.push(x + ex * sx, y + sy * h / 2, z + ez * sx); this.n.push(Math.round(nx * 127), 0, Math.round(nz * 127)); this.c.push(col[0], col[1], col[2]); this.t.push(u, v);
    }
    // (B − A) × (D − A) along the normal: (ex, 0, ez) × (0, h, 0) = (−ez h, 0, ex h)
    if (-ez * nx + ex * nz >= 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
    this.v += 4;
  }
  mesh(mat) {
    if (!this.v) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 3, true));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.t, 2)); g.setIndex(this.i);
    return new THREE.Mesh(g, mat);
  }
}

const SB = { list: [], ctx: null, board: null, key: '', at: 0, near: -1 };
// the posters of the old shelters: [paper, band, spot, the spot's side (−1…1), and the three lit by night]
const POSTERS = [
  ['#ddd6c6', '#2a6db0', '#e0782b', -1, '#57524a', '#1a3150', '#5a3216'],
  ['#f1e3b0', '#b8322f', '#2f7d4f', 1, '#5c5641', '#4a1614', '#163a25'],
  ['#c9dde6', '#253746', '#f2c230', 0, '#48535a', '#0f171e', '#5e4c14'],
  ['#e8d0d8', '#6b3a78', '#ffffff', -1, '#5a4d52', '#2a1730', '#5a5a5a'],
].map(p => p.map(c => (typeof c === 'string' ? hb(c) : c)));
const hash = i => { let h = (i + 1) * 2654435761 >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
/* ctx: { TR, TX, glow (the list the vehicles' glow meshes go in), departures (si, extra) } */
function buildStops(ctx) {
  const { TR, TX } = ctx; SB.ctx = ctx;
  const b = new GB(false), bp = new GB(false), gl = new GB(false), gw = new GB(false), ink = new InkB(), inkP = new InkB(), poles = []; b.base = bp.base = STUFF.paint;   // steel, but for the slats of the benches (src/core/stuff.mjs)
  const POSTC = hb('#4b5054'), SIGNB = hb('#1d5ca6'), SIGNT = hb('#c0262d'), WHITE = hb('#eef0ee');
  const ANTH = hb('#33383c'), ANTH_U = hb('#7c8389'), WOOD = hb('#b98a5a'), STEEL = hb('#55595c'), GLASS = hb('#b9cfd6'), SMOKE = hb('#5d6a70');
  const MAROON = hb('#6e2a2c'), MAROON_U = hb('#8c7f78'), SLAT = hb('#8d9396'), BIN = hb('#3d4245');
  const LAMP = hb('#8e897a'), LIT_T = hb('#6a6a64');
  const names = [], seen = new Set();
  for (let si = 0; si < TR.cityStops; si++) { const n = TR.stops[si][0]; if (n && !seen.has(n)) { seen.add(n); names.push(n); } }
  const AT = inkAtlas(names);
  const placed = [], s6 = CARROAD.s;
  const onCarriage = (x, z, r = 0.4) => { let on = false; CARROAD.near(x, z, 12, (id, d) => { if (d < s6[id * 6 + 4] + r) on = true; }); return on; };
  TR.stops.forEach((st, si) => {
    if (si >= TR.cityStops) return;   // the regional buses stop at the city's stops; the bus station has its platform (lmAutoosta)
    if (!st[0]) return;   // a stop with no name is where a run crosses the edge of the map (tools/crop-city.js): nothing stands there
    let ref = TX.stopRefs[si][0];
    if (!ref) { for (let pi = 0; pi < TX.pats.length && !ref; pi++) { const k = TX.pats[pi].stops.indexOf(si); if (k >= 0) ref = [pi, k]; } }
    if (!ref) return;
    const pat = TX.pats[ref[0]], sh = TX.shapes[pat.shape], sx = st[1] / 10, sz = st[2] / 10;
    // the vertex of the shape at the stop, and where it lies on the network
    let vi = -1, vd = 1e9; for (let i = 0; i < sh.pts.length; i += 2) { const d = Math.hypot(sh.pts[i] - sx, sh.pts[i + 1] - sz); if (d < vd) { vd = d; vi = i >> 1; } }
    const q = vi >= 0 && vd < 5 ? TX.stopAt[pat.shape][vi] : null;
    let cx, cz, tx, tz;
    if (q) { tx = q.dx; tz = q.dz; let bx = q.x, bz = q.z, hw = q.hw, own = false;
      if (pat.kind === 0) { own = true; let best = 1e9; CARROAD.near(q.x, q.z, 14, (id, d, px, pz) => { const k = id * 6, ex = s6[k + 2] - s6[k], ez = s6[k + 3] - s6[k + 1], l = Math.hypot(ex, ez) || 1;
          if (d < s6[k + 4] && Math.abs((ex * tx + ez * tz) / l) > 0.9 && d < best) { best = d; bx = px; bz = pz; hw = s6[k + 4]; own = false; } }); }
      const off = own ? 2.5 : hw + 2.4; cx = bx - tz * off; cz = bz + tx * off; }
    else { const o = routeAt(TX.routes[pat.shape], pat.alongU[ref[1]], [0, 0, 0, 0]); tx = o[2]; tz = o[3]; cx = o[0] - tz * 3.2; cz = o[1] + tx * 3.2; }
    const rx = -tz, rz = tx, tram = pat.kind === 0, sign = tram ? SIGNT : SIGNB, name = st[0];
    const mine = [SHELTERS, ...STOPS_CIE, ...STOPS_VNB, ...STOPS_STA, ...STOPS_SMI, ...STOPS_JAT, ...STOPS_VAR, ...STOPS_JEL, ...STOPS_KAU, ...STOPS_PIE].find(({ stop: [x, z] }) => Math.hypot(sx - x, sz - z) < 5); if (mine) [cx, cz] = mine.pole || mine.at[0];
    if (placed.some(([x, z]) => Math.hypot(x - cx, z - cz) < 6)) return;
    // which shelter: every tram stop and two bus stops in five the new one
    const own = mine?.at, kind = !own && (tram || hash(si) < 0.4) ? 0 : 1, half = kind ? 1.8 : 2.1;
    // off a house or another carriageway: along the kerb (its ends and its back clear of the houses)
    const free = (x, z) => !inBuilding(x, z) && !inBuilding(x + rx * 0.8, z + rz * 0.8) && !inBuilding(x + tx * (half + 0.2) + rx * 0.7, z + tz * (half + 0.2) + rz * 0.7) && !inBuilding(x - tx * (half + 0.2) + rx * 0.7, z - tz * (half + 0.2) + rz * 0.7) && !onCarriage(x, z);
    // none of it on the asphalt: ten stood with an end or the back up to a metre into a side street or a drive behind (tools/road-swarm.mjs). Where there is no such place, only its middle is off it
    const whole = (x, z) => free(x, z) && [-half, 0, half].every(u => [-0.72, 0.7].every(v => !onCarriage(x + tx * u + rx * v, z + tz * u + rz * v, 0)));
    let ok = !!own; if (own) [cx, cz] = own[0]; else if (!mine) for (const fits of [whole, free]) for (const sft of [0, 2, -2, 4, -4, 6, -6, 8, -8]) { const x = cx + tx * sft, z = cz + tz * sft; if (!ok && fits(x, z)) { cx = x; cz = z; ok = true; } }
    placed.push([cx, cz]);
    let lift = walkH(cx, cz); STATE.GBC = () => lift;   // the shelter and its pole stand on the raised sidewalk
    // the others of the feed at the same place (the regional buses' own stops): their departures on the same board
    const extra = []; for (let sj = TR.cityStops; sj < TR.stops.length; sj++) { const s2 = TR.stops[sj]; if (Math.hypot(s2[1] / 10 - sx, s2[2] / 10 - sz) < 25 && s2[0] === name) extra.push(sj); }
    SB.list.push({ si, extra, name, x: cx, z: cz, y: lift, tram, kind: ok ? kind : -1, h: ok ? 2.5 : 3 });
    const at = (u, v) => [cx + tx * u + rx * v, cz + tz * u + rz * v];
    const pole = (x0, z0) => { const p = poleSpot(x0, z0, 0.045, tx, tz, (x, z) => !inBuilding(x, z), 6); if (!p) return; const [x, z] = p, v0 = bp.v, i0 = inkP.v;
      lathe(bp, x, z, 0, [[0.045, 0], [0.045, 2.95]], 6, 0, POSTC);
      box(bp, x, z, tx, tz, 0.018, 0.26, 2.4, 2.92, sign); box(bp, x, z, tx, tz, 0.012, 0.33, 2.2, 2.34, WHITE);
      box(bp, x - rx * 0.07, z - rz * 0.07, rx, rz, 0.05, 0.16, 1.25, 1.65, WHITE);   // the timetable box on the pole, on its road side
      const pic = tram ? AT.cells.tram : AT.cells.bus, nc = AT.cell.get(name);
      for (const s of [1, -1]) { inkP.quad(x + tx * s * 0.018, 2.66, z + tz * s * 0.018, tx * s, tz * s, 0.46, 0.46, pic, sign);
        if (nc) inkP.quad(x + tx * s * 0.012, 2.27, z + tz * s * 0.012, tx * s, tz * s, 0.64, 0.08, nc, WHITE); }
      inkP.quad(x - rx * 0.12, 1.45, z - rz * 0.12, -rx, -rz, 0.28, 0.28, AT.cells.sheet, WHITE);
      poles.push([x, z, lift, v0, bp.v, i0, inkP.v]); };
    if (!ok) { if (mine) pole(cx, cz); else pole(cx - rx * 1.2, cz - rz * 1.2); return; }   // mine.pole: a stop with a sign and no shelter (Smilšu iela)
    const B = (u, v, ux, uz, ha, hb2, y0, y1, col, top) => { const [x, z] = at(u, v); box(b, x, z, ux, uz, ha, hb2, y0, y1, col, top); };
    const G = (u, v, ux, uz, ha, hb2, y0, y1, col) => { const [x, z] = at(u, v); box(gl, x, z, ux, uz, ha, hb2, y0, y1, col); };
    const nc = AT.cell.get(name);
    for (const p of own || [[cx, cz]]) { [cx, cz] = p; lift = walkH(cx, cz);   // at the squares by the church of St Peter and on Cietokšņa iela two and three of them
      if (kind === 0) {
        // the frame: four posts along the back, two at the front ends; the roof a thin slab with a deep fascia
        for (const u of [-2.05, -0.7, 0.7, 2.05]) B(u, 0.7, tx, tz, 0.04, 0.04, 0, 2.34, ANTH);
        for (const u of [-2.05, 2.05]) B(u, -0.72, tx, tz, 0.04, 0.04, 0, 2.34, ANTH);
        B(0, 0.7, tx, tz, 2.05, 0.03, 0.08, 0.14, ANTH); B(-2.05, -0.01, rx, rz, 0.7, 0.03, 0.08, 0.14, ANTH);   // the bottom rails of the glass
        B(0, -0.04, tx, tz, 2.2, 0.92, 2.34, 2.52, ANTH);
        B(0, -0.04, tx, tz, 2.16, 0.88, 2.32, 2.34, ANTH_U, false);   // the light underside
        for (const [u0, u1] of [[-2.01, -0.74], [-0.66, 0.66], [0.74, 2.01]]) G((u0 + u1) / 2, 0.7, tx, tz, (u1 - u0) / 2, 0.008, 0.14, 2.32, GLASS);
        G(-2.05, -0.01, rx, rz, 0.67, 0.008, 0.14, 2.32, GLASS);
        // the bench: wooden slats on two steel arms from the middle posts
        for (const u of [-0.7, 0.7]) { B(u, 0.46, rx, rz, 0.22, 0.025, 0.38, 0.43, STEEL); B(u, 0.66, tx, tz, 0.025, 0.02, 0.43, 0.86, STEEL); }
        for (let k = 0; k < 4; k++) B(0, 0.3 + k * 0.1, tx, tz, 1.0, 0.04, 0.43, 0.46, WOOD);
        for (const y of [0.58, 0.74]) B(0, 0.635, tx, tz, 1.0, 0.012, y, y + 0.1, WOOD);
        // the timetable behind the glass at the open end, the bin by it
        B(1.4, 0.68, tx, tz, 0.32, 0.012, 1.05, 1.85, ANTH);
        const [ax, az] = at(1.4, 0.667); ink.quad(ax, 1.43, az, -rx, -rz, 0.56, 0.68, AT.cells.sheet, WHITE);
        const [bx, bz] = at(2.45, -0.35); if (!inBuilding(bx, bz)) { lathe(b, bx, bz, 0, [[0.2, 0], [0.2, 0.78], [0.23, 0.78], [0.23, 0.84], [0, 0.84]], 10, 0, BIN); }
        if (nc) for (const s of [1, -1]) { const [x, z] = at(0, -0.04 - s * 0.92); ink.quad(x, 2.43, z, -rx * s, -rz * s, 1.36, 0.17, nc, ANTH); }
        const [lx, lz] = at(0, -0.1); box(gw, lx, lz, tx, tz, 1.4, 0.05, 2.3, 2.315, LAMP);
        COL.add(...at(-2.05, 0.7), ...at(2.05, 0.7), 0.06, 0); COL.add(...at(-2.05, 0.7), ...at(-2.05, -0.72), 0.06, 0);
      } else {
        // the frame of round tubes, the smoked roof in its fascia
        for (const [u, v] of [[-1.75, 0.66], [0, 0.66], [1.75, 0.66], [-1.75, -0.66], [1.75, -0.66]]) { const [x, z] = at(u, v); lathe(b, x, z, 0, [[0.045, 0], [0.045, 2.26]], 8, 0, MAROON); }
        B(0, 0.66, tx, tz, 1.75, 0.03, 0.15, 0.2, MAROON); B(0, 0.66, tx, tz, 1.75, 0.03, 1.0, 1.06, MAROON);
        for (const s of [1, -1]) B(0, s * 0.8, tx, tz, 1.92, 0.04, 2.24, 2.42, MAROON);
        for (const s of [1, -1]) B(s * 1.9, 0, rx, rz, 0.76, 0.04, 2.24, 2.42, MAROON);
        G(0, 0, tx, tz, 1.88, 0.76, 2.3, 2.32, SMOKE);
        B(0, 0, tx, tz, 1.88, 0.76, 2.28, 2.3, MAROON_U, false);
        for (const [u0, u1] of [[-1.71, -0.04], [0.04, 1.71]]) { G((u0 + u1) / 2, 0.66, tx, tz, (u1 - u0) / 2, 0.008, 0.2, 1.0, GLASS); G((u0 + u1) / 2, 0.66, tx, tz, (u1 - u0) / 2, 0.008, 1.06, 2.24, GLASS); }
        // the poster: a box at the far end, its two faces lit at night
        B(1.75, 0, rx, rz, 0.62, 0.07, 0.22, 2.06, MAROON);
        // one of four posters: the picture (a block and a spot on it), the band under it with lines of white text; by
        // night the same colours, dimmed (TX.glow reads far brighter than its bytes)
        const PP = POSTERS[Math.floor(hash(si + 7) * POSTERS.length)]; b.stuff = STUFF.gloss;   // behind glass
        for (const s of [1, -1]) {
          const lay = (d, v, hv, y0, y1, c, w = b) => { const [x, z] = at(1.75 + s * d, v); box(w, x, z, rx, rz, hv, 0.002, y0, y1, c); };
          lay(0.072, 0, 0.54, 0.32, 1.96, PP[0]); lay(0.075, 0, 0.54, 0.32, 0.78, PP[1]); lay(0.075, PP[3] * 0.2, 0.2, 1.08, 1.6, PP[2]);
          for (const [v, hv, y] of [[-0.1, 0.4, 0.62], [-0.18, 0.32, 0.5], [0.3, 0.16, 0.4]]) { lay(0.078, v, hv, y, y + 0.05, WHITE); lay(0.088, v, hv, y, y + 0.05, LIT_T, gw); }
          lay(0.082, 0, 0.54, 0.78, 1.96, PP[4], gw); lay(0.082, 0, 0.54, 0.32, 0.78, PP[5], gw); lay(0.085, PP[3] * 0.2, 0.2, 1.08, 1.6, PP[6], gw);
        }
        b.stuff = STUFF.stone;
        // the bench of metal slats on two legs
        for (const u of [-1.0, 0.6]) B(u, 0.42, tx, tz, 0.03, 0.18, 0, 0.42, MAROON);
        for (let k = 0; k < 3; k++) B(-0.2, 0.28 + k * 0.12, tx, tz, 1.1, 0.045, 0.42, 0.45, SLAT);
        if (nc) { const [x, z] = at(-0.6, -0.8); ink.quad(x, 2.33, z, -rx, -rz, 1.2, 0.15, nc, MAROON); }
        const [lx, lz] = at(-0.3, 0); box(gw, lx, lz, tx, tz, 1.1, 0.04, 2.26, 2.275, LAMP);
        COL.add(...at(-1.75, 0.66), ...at(1.75, 0.66), 0.06, 0); COL.add(...at(1.75, 0.6), ...at(1.75, -0.6), 0.09, 0);
      }
    }
    pole(cx - tx * (half + 0.65) - rx * 0.5, cz - tz * (half + 0.65) - rz * 0.5);
  });
  STATE.GBC = null;
  const add = (m, shadow = true) => { if (!m) return null; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; };
  add(b.mesh(matPlain));
  const im = inkMaterial(AT.tex); add(ink.mesh(im));
  const gm = gl.mesh(std({ vertexColors: true, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }, 'stop-glass'));
  if (gm) { gm.renderOrder = 2; add(gm, false); }
  const wm = gw.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.15, 1.15, 1.15), toneMapped: true }));
  if (wm) { scene.add(wm); ctx.glow.push(wm); }
  const pm = bp.mesh(matPlain); if (!pm) return;   // the poles keep their own geometry (not batched), so a knocked one turns its vertices
  add(pm); pm.userData.moves = true;
  const pi = add(inkP.mesh(im)); if (pi) pi.userData.moves = true;
  for (const [x, z, y0, v0, v1, i0, i1] of poles) {
    const parts = [{ geo: pm.geometry, v0, v1, nrm: true }]; if (pi && i1 > i0) parts.push({ geo: pi.geometry, v0: i0, v1: i1, nrm: true });
    addPole(x, z, 0.08, rangeFall('sign', parts, x, y0, z, 2.95));
  }
}

/* the board over the stop nearest the eye (within 28 m, not behind a house): its name and the next departures from it
   (ctx.departures: route, kind, destination, seconds to go), every second */
const BAND = ['', ' tram', ' coach'];
function updateStopBoard(show) {
  let e = SB.board;
  if (!show || !SB.list.length) { if (e) hide(e); return; }
  const cx = camera.position.x, cz = camera.position.z; let best = null, bd = 28;
  for (const s of SB.list) { const d = Math.hypot(s.x - cx, s.z - cz); if (d < bd && !(P.fly && P.y > 30)) { bd = d; best = s; } }
  if (best) { const n = Math.floor((bd - 3) / 2.5); for (let i = 1; i <= n; i++) { const f = i * 2.5 / bd; if (inBuilding(cx + (best.x - cx) * f, cz + (best.z - cz) * f)) { best = null; break; } } }
  if (!best) { if (e) hide(e); return; }
  const V = updateStopBoard.v || (updateStopBoard.v = new THREE.Vector3());
  V.set(best.x, terrainH(best.x, best.z) + best.y + best.h + 0.5, best.z).project(camera);
  if (V.z > 1 || V.z < -1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05) { if (e) hide(e); return; }
  if (!e) { e = SB.board = document.createElement('div'); e.className = 'stag'; $('tags').append(e); }
  const now = performance.now();
  if (SB.near !== best.si || now - SB.at > 1000) {
    SB.near = best.si; SB.at = now;
    const deps = SB.ctx.departures(best.si, best.extra), esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
    const rows = deps.map(d => `<div class="dep"><span class="rt${BAND[d.kind]}">${esc(d.route)}</span><span class="to">${esc(d.dest)}</span><span class="in">${d.sec < 60 ? 'сейчас' : Math.floor(d.sec / 60) + ' мин'}</span></div>`).join('');
    const html = `<div class="nm"><span class="ic${best.tram ? ' tram' : ''}"></span>${esc(best.name)}</div>` + (rows || '<div class="dep none">рейсов в ближайший час нет</div>');
    if (html !== SB.key) { SB.key = html; e.innerHTML = html; }
  }
  hide(e, false); e.style.opacity = String(Math.max(0.45, 1 - bd / 32));
  e.style.transform = `translate(${((V.x + 1) / 2 * window.innerWidth).toFixed(1)}px, ${((1 - V.y) / 2 * window.innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
}

export { SB as STOPS, buildStops, updateStopBoard };
