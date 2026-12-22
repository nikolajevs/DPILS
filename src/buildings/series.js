import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { lr } from '../landmarks/tiles.js';
import { band, farDoor, flatRoof, gableTrim, roofFace, vband } from './walls.js';
import { OPEN_R, ROOM_LIGHT_GLSL, SAMPLE_GLSL, WEAR_GLSL, std } from '../render/materials.js';
import { bakeAO, bakeNormals, mkCanvas, toTex } from '../render/textures.js';
import { U } from '../render/renderer.js';
import { PU } from '../render/cityprobe.js';
import { GLASS_GLSL, MU, addMirrorWall, glassLights } from '../render/mirror.js';
import { BRK, BRK_GLSL, BRK_VERT } from '../render/broken-glass.js';
import { serWings } from './wings.mjs';
import { box, polyA } from '../core/geometry.js';
import { area2, hb, obb, offsetRing, pick, reversed, rnd, sh } from '../core/util.js';
import { COL, onCarriage } from '../world/data.js';
import { walkSlab } from '../world/walkgrid.js';
import { addLight } from '../world/lamp-light.js';
import { lmBar } from '../landmarks/helpers.js';
import { kimEnt, kimOf, kimType } from './houses.mjs';
import { SER, serSections, serType } from './series-axes.mjs';
import { mieraBuild, mieraOf } from './miera.js';
import { kandBuild, kandOf } from './kandavas.js';

/* ---------- typical Soviet apartment blocks of 5–9 storeys, as built (before thermal insulation) ----------
   About 570 houses in Daugavpils are standard projects; they are recognised by their outline and storeys and drawn from
   section façades instead of the generic bays. The section rhythm comes from the outlines (the 5-storey brick blocks
   10.5–12.5 m deep come in lengths of 3, 4, 5, 6 and 8 sections of 16.1 m) and the façades from photographs in the
   Commons category "Apartment buildings in Daugavpils" (Stadiona iela 4, Cietokšņa iela 55A, Andreja Pumpura iela 55,
   Krišjāņa Valdemāra iela 5, Nometņu iela 25):
   k5 — 5-storey silicate brick block: entrances with stair windows between the floors on one side, pairs of balcony
        columns or plain windows on the other, windows up one end, a low gable or a flat roof with a parapet;
   p5 — 5-storey panel block 13–17 m deep with continuous loggias along one side;
   t9 — 9-storey brick block or tower with balcony columns and lift machine rooms on the roof.
   The atlas holds one section by one storey per cell (ground, typical and top storey for each façade, and the end
   wall); the shader repeats the cells with fract(), lights windows at random at night, and the wall colour comes from
   the vertex tint. */
const SER_COLS = 2, SER_ROWS = 16;   // the series and their façades: series-axes.mjs (shared with the plans of houses.mjs)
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
function seriesAtlas() {
  const CW = 1024, CH = 128, cv = mkCanvas(CW * SER_COLS, CH * SER_ROWS), mk = mkCanvas(CW * SER_COLS, CH * SER_ROWS), g = cv.getContext('2d'), m = mk.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, cv.width, cv.height); m.fillStyle = '#000'; m.fillRect(0, 0, mk.width, mk.height);
  // the PBR atlas of the series: R roughness, G metalness, B height, A occlusion baked from the height (as in facadeAtlas)
  const pk = mkCanvas(CW * SER_COLS, CH * SER_ROWS), p = pk.getContext('2d', { willReadFrequently: true });
  p.fillStyle = 'rgb(230,0,128)'; p.fillRect(0, 0, pk.width, pk.height);
  const kinds = [];   // the wall material of each cell, for the grain of the baked normal map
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
    if (wall === 'brick') { const ch = 0.077 * sy, bl = 0.26 * sx;
      for (let r = 0, y = 0; y < CH; r++, y += ch) { for (let x = -((r % 2) * bl / 2); x < CW; x += bl) { const t = 205 + Math.floor(lr() * 30); g.fillStyle = `rgb(${t},${t},${t})`; g.fillRect(ox + x + 1, oy + y + 1, bl - 1.2, ch - 1);
          p.fillStyle = `rgb(217,0,${Math.max(0, Math.min(255, 148 + Math.round((t - 220) * 0.6)))})`; p.fillRect(ox + x + 1, oy + y + 1, bl - 1.2, ch - 1); }
        g.fillStyle = 'rgb(236,236,236)'; g.fillRect(ox, oy + y, CW, 0.9); p.fillStyle = 'rgb(242,0,82)'; p.fillRect(ox, oy + y, CW, 0.9); }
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
    const win = (c, w, y0, h, panes, id) => { const x0 = c - w / 2, x1 = c + w / 2; rect(x0 - 0.04, y0 - 0.04, x1 + 0.04, y0 + h + 0.03, 'rgb(118,116,112)', 'rgb(0,0,0)', { r: 0.85, m: 0, h: 0.44 });
      rect(x0, y0, x1, y0 + h, FR, 'rgb(0,0,0)'); const tr = h * 0.3, pw = (w - FRT * (panes + 1)) / panes;
      for (let q = 0; q < panes; q++) { const a = x0 + FRT + q * (pw + FRT); glass(a, y0 + FRT, a + pw, y0 + h - tr - FRT * 0.5, id); glass(a, y0 + h - tr + FRT * 0.5, a + pw, y0 + h - FRT, id); }
      rect(x0 - 0.06, y0 - 0.1, x1 + 0.06, y0 - 0.02, 'rgb(150,148,143)', 'rgb(0,0,0)', { r: 0.75, m: 0, h: 0.7 }); };
    const door = (c, w, y0, h, id) => { const x0 = c - w / 2, x1 = c + w / 2; rect(x0, y0, x1, y0 + h, FR, 'rgb(0,0,0)'); glass(x0 + FRT, y0 + h * 0.42, x1 - FRT, y0 + h - FRT, id); rect(x0 + FRT, y0 + FRT, x1 - FRT, y0 + h * 0.4, 'rgb(205,202,195)', 'rgb(0,0,0)', { r: 0.6, m: 0, h: 0.6 }); };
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
  const nk = bakeNormals(p, m, pk.width, pk.height, CW, CH, (c, r) => kinds[r * SER_COLS + c] || 'concrete', 9);
  const mkT = (c, srgb) => { const t = toTex(c, srgb, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  return [mkT(cv, true), mkT(mk, false), mkT(pk, false), mkT(nk, false)];
}
function seriesMaterial() {
  const m = std({ roughness: 0.9, metalness: 0 }, 'series', s => {
    s.uniforms.uAtlas = { value: STATE.serTex }; s.uniforms.uMask = { value: STATE.serMask }; s.uniforms.uPbr = { value: STATE.serPbr }; s.uniforms.uNrm = { value: STATE.serNrm }; s.uniforms.uNight = U.night; s.uniforms.uLit = U.lit;
    Object.assign(s.uniforms, PU, MU, BRK);   // the glass mirrors the city cubes and the wall in view, as the facades do (src/render/mirror.js)
    s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint; varying vec3 vBrkP;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCellUv = aUv; vInfo = aInfo; vTint = pow(aTint, vec3(2.2));')
        .replace('#include <project_vertex>', '#include <project_vertex>' + BRK_VERT);
    s.fragmentShader = 'uniform sampler2D uAtlas; uniform sampler2D uMask; uniform sampler2D uPbr; uniform sampler2D uNrm; uniform float uNight; uniform float uLit;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint;\n' + SAMPLE_GLSL + WEAR_GLSL + ROOM_LIGHT_GLSL + GLASS_GLSL + BRK_GLSL +
      s.fragmentShader.replace('#include <map_fragment>', `
        vec2 cell = floor(vCellUv), f = fract(vCellUv), dX = dFdx(vCellUv), dY = dFdy(vCellUv); vec3 bPx = dFdx(vBrkP), bPy = dFdy(vBrkP);
        vec3 inf = floor(vInfo + 0.5);   // interpolated constants drift by an ulp, and the hashes below would turn that into speckle
        // x the cell; y the seed (5 bits) and the flags: 1 red-brick bands, 2 the stairs glazed, 4 a hollow block (its glass
        // open near the eye: src/buildings/houses.mjs, OPEN_R of materials.js); z the storeys (5 bits) and
        // the wall: 0 as drawn in the atlas, 1 plaster (insulated), 2 concrete panels with the pebble finish
        float idx = inf.x, sd = mod(inf.y, 32.0) / 31.0, fb = floor(inf.y / 32.0 + 0.01), nf = mod(inf.z, 32.0), wm = floor(inf.z / 32.0 + 0.01);
        float sw = idx < 9.5 ? 16.1 : idx < 16.5 ? 12.9 : idx < 23.5 ? 19.0 : 25.9, pj = mod(idx + 5.0, 7.0) < 0.5 ? 4.0 : floor(sw / 3.2 + 0.5);   // the section's width and its panels (an end: 4)
        if (nf > 0.5) idx += cell.y < 0.5 ? 0.0 : (cell.y > nf - 1.5 ? 2.0 : 1.0);
        vec2 org = vec2(mod(idx, ${SER_COLS}.0), floor(idx / ${SER_COLS}.0 + 0.01)), sc = vec2(1.0 / ${SER_COLS}.0, 1.0 / ${SER_ROWS}.0);
        vec2 auv = (vec2(org.x, ${SER_ROWS - 1}.0 - org.y) + clamp(f, vec2(0.002, 0.004), vec2(0.998, 0.996))) * sc;
        vec3 tcol = pow(ATLAS(uAtlas, auv, dX * sc, dY * sc).rgb, vec3(2.2));
        vec4 fm = ATLAS(uMask, auv, dX * sc, dY * sc);
        // the window of the pane: its id is the blue of the mask, which the frame round the glass has 0 — at the edge of
        // the pane the filtering blends it with that 0, and the id read straight (a different window, lit or not) drew
        // a glowing line along the inside of the frame. The frame is 0 in green as well, so blue over green is the id of
        // the glass itself, wherever the pane takes part in the filter
        float wid = floor(fm.b / max(fm.g, 0.004) * 255.0 / 16.0 + 0.5);
        vec4 pb = ATLAS(uPbr, auv, dX * sc, dY * sc);   // R roughness, G metalness, B height, A occlusion
        float wall = step(0.5, fm.r), yv = f.y * 2.8;
        vec3 wtint = vTint;
        if (wm > 1.5) {   // pebble-finish panels: grains fading out with distance, the joints of the panels
          vec2 g = vCellUv * vec2(sw * 45.0, 126.0); float amp = clamp(1.4 - max(fwidth(g.x), fwidth(g.y)) * 0.8, 0.0, 1.0);
          float px = vCellUv.x * pj, jx = abs(fract(px + 0.5) - 0.5), jy = abs(fract(vCellUv.y + 0.5) - 0.5);
          float joint = smoothstep(0.004, 0.004 + fwidth(px), jx) * smoothstep(0.006, 0.006 + fwidth(vCellUv.y), jy);
          tcol = mix(tcol, vec3(0.6) * (0.86 + 0.28 * (h12(floor(g)) - 0.5) * amp + 0.14) * mix(0.62, 1.0, joint), wall);
          pb.r = mix(pb.r, 0.92, wall); pb.b = mix(pb.b, 0.5 + (h12(floor(g)) - 0.5) * 0.1 * amp, wall); pb.b = mix(pb.b, 0.28, (1.0 - joint) * wall);
        } else if (wm > 0.5) { tcol = mix(tcol, vec3(0.7) * (0.97 + 0.06 * h12(floor(vCellUv * vec2(4.0, 1.0)))), wall); pb.r = mix(pb.r, 0.8, wall); pb.b = mix(pb.b, 0.5, wall); }
        if (mod(fb, 2.0) > 0.5 && ((yv > 2.08 && yv < 2.36) || (yv > 0.58 && yv < 0.82))) wtint = vec3(0.33, 0.085, 0.045);   // red-brick bands
        float canOpen = 1.0;   // the sash may stand tilted open (paneTilt, src/render/mirror.js); not the glazing of the stairs
        if (mod(floor(fb * 0.5), 2.0) > 0.5 && abs(f.x - 0.5) < 0.62 / sw && !(cell.y < 0.5 && yv < 1.8)) {   // the stairs glazed from the canopy to the roof (the lintel under the canopy hides its foot)
          canOpen = 0.0;
          float mu = step(fract(yv / 0.933), 0.07) + step(0.62 / sw - 0.006, abs(f.x - 0.5));
          tcol = mix(vec3(0.07, 0.1, 0.13) * (0.8 + 0.4 * f.y), vec3(0.75), clamp(mu, 0.0, 1.0)); fm.g = 1.0 - clamp(mu, 0.0, 1.0); wall = 0.0;
          pb = mix(vec4(0.12, 0.0, 0.5, 1.0), vec4(0.5, 0.0, 0.62, 1.0), clamp(mu, 0.0, 1.0));   // the glazing and its mullions, not the brick under them
        }
        if (fb > 3.5 && fm.g > 0.5 && distance(vBrkP, cameraPosition) < ${OPEN_R}.0) discard;   // the inside is seen through it (house-draw.js)
        if (fm.g > 0.02 && uBrkN > 0) brokenLook(brokenPane(vBrkP, bPx, bPy, vCellUv, dX, dY, uMask, vec2(org.x, ${SER_ROWS - 1}.0 - org.y), sc), tcol, fm, pb);   // a pane shot or blown out (src/render/broken-glass.js)
        float hw = h12(cell * vec2(1.0, 1.7) + vec2(wid * 3.7, floor(sd * 41.0)));
        tcol = mix(tcol, tcol * (0.75 + 0.5 * hw), fm.g);
        diffuseColor.rgb = tcol * mix(vec3(1.0), wtint, wall);
        // weathered patches and rain streaks on the wall (a section is sw metres, a storey 2.8 m), not on the glass
        diffuseColor.rgb = mix(diffuseColor.rgb, wallWear(diffuseColor.rgb, vCellUv * vec2(sw, 2.8), sd, length(vec2(dX.x, dY.x)) * sw), wall * (1.0 - fm.g));
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(pb.r, 0.06, fm.g);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pb.g * (1.0 - fm.g);')
        .replace('#include <lights_fragment_maps>', glassLights('fm.g', 'paneTilt(cell * vec2(1.0, 1.7) + vec2(wid * 3.7, floor(sd * 41.0)), canOpen)'))   // each pane turned its own way
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {   // the baked tangent-space normal map (Sobel of the PBR height + brick pores / concrete sand), on a tangent
            // frame from the wall's uv; none on glass, fading out with distance (the blocks are read from farther away)
          vec3 nm = ATLAS(uNrm, auv, dX * sc, dY * sc).rgb * 2.0 - 1.0;
          vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp); vec2 du1 = dFdx(vCellUv), du2 = dFdy(vCellUv);
          vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1);
          vec3 tT = p2 * du1.x + p1 * du2.x, tB = p2 * du1.y + p1 * du2.y;
          float im = inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12));
          if (wm > 0.5) {   // insulated or pebble-finished: the wall is redrawn in the shader, the atlas relief under it is not
            nm.xy = mix(nm.xy, vec2(0.0), wall);
            vec2 gg = vCellUv * vec2(sw * 45.0, 126.0);
            float am = clamp(1.4 - max(fwidth(gg.x), fwidth(gg.y)) * 0.8, 0.0, 1.0);
            vec2 gc = floor(gg);
            float ga = wm > 1.5 ? 0.35 : 0.10;   // the pebble grains, or a faint sand of the insulation plaster
            nm.x -= (h12(gc + vec2(1.0, 0.0)) - h12(gc)) * ga * am * wall;
            nm.y -= (h12(gc + vec2(0.0, 1.0)) - h12(gc)) * ga * am * wall;
            if (wm > 1.5) {   // the panel joints of the finish: a bevel into the groove
              float px = vCellUv.x * pj, jx = abs(fract(px + 0.5) - 0.5), jy = abs(fract(vCellUv.y + 0.5) - 0.5);
              float jxs = smoothstep(0.004, 0.004 + fwidth(px), jx), jys = smoothstep(0.006, 0.006 + fwidth(vCellUv.y), jy);
              nm.x -= sign(fract(px + 0.5) - 0.5) * 4.0 * jxs * (1.0 - jxs) * 0.8 * wall;
              nm.y -= sign(fract(vCellUv.y + 0.5) - 0.5) * 4.0 * jys * (1.0 - jys) * 0.8 * wall;
            }
          }
          float bw = (1.0 - step(0.1, fm.g)) * (1.0 - smoothstep(20.0, 120.0, length(vViewPosition)));
          normal = normalize(normal + (nm.x * tT + nm.y * tB) * im * bw);
        }`)
        .replace('#include <emissivemap_fragment>', `
        // A little light bounced off the porch onto the white enamel letters.
        if (inf.x > 30.5 && f.x < 0.44) totalEmissiveRadiance += tcol * (0.075 * uNight);
        if (uNight > 0.0 && fm.g > 0.0) {
          vec3 emit;
          if (wid > 14.5 || canOpen < 0.5) {
            float hall = h12(vec2(cell.x, inf.y + 13.0));
            emit = vec3(0.94, 0.83, 0.68) * (0.13 + 0.29 * hall);
          } else {
            float occupancy = h12(cell + vec2(wid * 1.37 + 5.0, floor(sd * 13.1)));
            float lit = smoothstep(1.0 - uLit, 1.025 - uLit, occupancy);
            float tone = h12(cell + vec2(wid * 2.7 + 11.0, inf.y + 3.0));
            float shade = roomShade(vCellUv.x * sw, f.y, (abs(dX.x) + abs(dY.x)) * sw, fract(occupancy + tone));
            emit = roomLight(hw, tone) * shade * lit;
          }
          totalEmissiveRadiance += fm.g * uNight * emit;
        }
      `).replace('#include <aomap_fragment>', `
        float aoF = mix(1.0, pb.a, 0.9);
        reflectedLight.indirectDiffuse *= aoF;
        reflectedLight.directDiffuse *= 1.0 - 0.7 * fm.g;   // the sun on a pane lights the room, not the glass (as the facades, materials.js)
#if defined( USE_ENVMAP ) && defined( STANDARD )
        float dotNVao = saturate( dot( geometryNormal, geometryViewDir ) );
        reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNVao, aoF, material.roughness );
#endif
      `);
  });
  m.extensions = { derivatives: true }; return m;
}
// a vertical quad of the series façade; the winding follows the normal
function serQuad(b, x1, z1, x2, z2, y0, y1, nx, nz, tint, u0, u1, v0, v1, i0, i1, i2, mirror = true) {
  if (mirror) addMirrorWall(x1, z1, x2, z2, y0, y1, nx, nz);   // a plane the glass mirror may take (src/render/mirror.js)
  const A = b.vert(x1, y0, z1, nx, 0, nz, tint, u0, v0, i0, i1, i2), B = b.vert(x2, y0, z2, nx, 0, nz, tint, u1, v0, i0, i1, i2);
  const Cc = b.vert(x2, y1, z2, nx, 0, nz, tint, u1, v1, i0, i1, i2), D = b.vert(x1, y1, z1, nx, 0, nz, tint, u0, v1, i0, i1, i2);
  if ((z1 - z2) * nx + (x2 - x1) * nz > 0) { b.tri(A, B, Cc); b.tri(A, Cc, D); } else { b.tri(A, Cc, B); b.tri(A, D, Cc); }
}
// recognise a standard block and build it; false leaves the house to the generic builder. A block of the series gives
// back its roof as the body stands on it (src/buildings/roofs.js): see serWing; Miera iela 143 and the Kandavas yard: true
function serBuild(rec, rings, outer, T, id, seed, hall = null) {
  const K = kimOf(outer); if (K) return kimBuild(rec, outer, T, id, seed, K, hall);   // a block of Ķīmija as photographed (kimija.mjs)
  if (mieraOf(outer)) return mieraBuild(T, id, seed);   // Miera iela 143: two passages through the block (miera.js)
  const KD = kandOf(outer); if (KD) return kandBuild(rec, outer, T, id, seed, KD);   // the four-storey blocks of the Kandavas iela 4 yard (kandavas.js)
  const fl = rec[5], style = rec[0]; if (rings.length !== 1 || fl < 5 || fl > 10 || style >= 5 || rec[2] > 0) return false;
  const o = obb(outer); if (!o || o.fill < 0.93) return false;
  const type = serType(fl, 2 * o.a, 2 * o.b); if (!type) return false;
  const layout = hall?.layout, ent = hall?.ent ?? 1;
  const other = layout?.through ? 'A' : type === 'k5' && rnd(id, 52) > 0.65 ? 'C' : 'B';
  const r = serWing(T, o, fl, type, id, seed, { ent, other, layout, tint: hb(pick(SER[type].pal, id, 1)), pitched: type === 'k5' && rec[4] >= 16, hollow: !!(hall && hall.ser) });
  r.hollow = !!(hall && hall.ser); return r;
}
/* One block (or one wing of a block) on the rectangle o of the series type. opt: ent the side of the entrances (±1),
   other the façade of the other side ('B' balconies, 'C' plain), tint, endTint the colour of the ends, pitched,
   mode the wall (0 the atlas, 1 plaster, 2 pebble-finish panels), bands the red-brick bands, strip the stairs glazed,
   pil the brick pilasters, bal the colours of the balcony fronts, join {'-1': true, '1': true} the ends against another
   wing (no end wall, no parapet there), wing (short wings: one section is enough).
   Returns the roof as the body stands on it (src/buildings/roofs.js): flat with its parapet or the low gable, the top
   of the walls, the plant on it (plant: the lift machine rooms, the vent stacks) and the middle of each free end wall
   (ends: where a fire ladder goes, src/buildings/ladders.js; len: the length of the block). */
function serWing(T, o, fl, type, id, seed, opt) {
  const S = SER[type], G = T.m, Dd = T.d, { ux, uz, a, b } = o, vx = -uz, vz = ux, fh = 2.8, yb = S.yb, H = yb + fl * fh, L = 2 * a;
  const { layout } = opt, nSec = layout?.count ?? serSections(L, type, fl, opt.wing), secW = L / nSec, tint = opt.tint, join = opt.join || {}, cover = opt.cover || {};
  const P = (su, sv, y, A = a, B = b) => [o.cx + ux * su * A + vx * sv * B, y, o.cz + uz * su * A + vz * sv * B];
  const { ent, other, hollow } = opt, mode = opt.mode || 0, sd = seed % 32, op = hollow ? 4 : 0, fA = sd + 32 * ((opt.bands ? 1 : 0) + (opt.strip ? 2 : 0) + op), fB = sd + 32 * ((opt.bands ? 1 : 0) + op);
  const est = serEntStyle(type, id, yb, tint), dhw = 0.75;   // a hollow block (src/buildings/houses.mjs seriesPlan): its doors open, 1.5 m wide over the porch
  // In sections, including an offset where a neighbouring building
  // approaches the landing. The wall, plinth and steps share this axis.
  const axis = k => layout ? (layout.u[k] + a) / secW : k + 0.5;
  const jambSpace = Math.min(...S.A.map(([u, kind]) => kind === 'S' ? Infinity :
    Math.abs(u - 0.5) - (kind === 'K' ? 0.6 : 0.75) / S.W)) * secW;
  // long façades (u in sections, v in storeys) and the ends
  for (const sv of [-1, 1]) { const side = sv === ent ? 'A' : other, p0 = P(-1, sv, 0), p1 = P(1, sv, 0);
    if (!hollow || (sv !== ent && !layout?.through)) { serQuad(G.ser, p0[0], p0[2], p1[0], p1[2], yb, H, vx * sv, vz * sv, tint, 0, nSec, 0, fl, S.cells[side], sv === ent ? fA : fB, fl + 32 * mode); continue; }
    // the side of the entrances of a hollow block: the ground storey in pieces round the openings of the doors
    addMirrorWall(p0[0], p0[2], p1[0], p1[2], yb, H, vx * sv, vz * sv);
    const Qd = (u0, u1, v0, v1) => { if (u1 - u0 < 1e-4) return; const A = P(-1 + 2 * u0 / nSec, sv, 0), B = P(-1 + 2 * u1 / nSec, sv, 0); serQuad(G.ser, A[0], A[2], B[0], B[2], yb + v0 * fh, yb + v1 * fh, vx * sv, vz * sv, tint, u0, u1, v0, v1, S.cells[side], fA, fl + 32 * mode, false); };
    const hw = dhw / secW, vt = (est.hp + 2.3 - yb) / fh; let u = 0;
    Qd(0, nSec, 1, fl);
    for (let k = 0; k < nSec; k++) { const c = axis(k); Qd(u, c - hw, 0, 1); Qd(c - hw, c + hw, vt, 1); u = c + hw;
      const D = P(-1 + 2 * c / nSec, sv, 0), nx = vx * sv, nz = vz * sv; farDoor(G.fac, D[0] + nz * dhw, D[2] - nx * dhw, D[0] - nz * dhw, D[2] + nx * dhw, est.hp, est.hp + 2.3, nx, nz, seed); }
    Qd(u, nSec, 0, 1); }
  for (const su of [-1, 1]) for (const [g0, g1] of endGaps(join, cover, su)) { const p0 = P(su, g0, 0), p1 = P(su, g1, 0); serQuad(G.ser, p0[0], p0[2], p1[0], p1[2], yb, H, ux * su, uz * su, opt.endTint || tint, (g0 + 1) / 2, (g1 + 1) / 2, 0, fl, S.cells.E, fB, 32 * mode); }
  // plinth, parapet and roof
  let ring = new Float32Array([P(-1, -1, 0), P(1, -1, 0), P(1, 1, 0), P(-1, 1, 0)].flatMap(p => [p[0], p[2]])); if (area2(ring) < 0) ring = reversed(ring);
  const plinth = hb(type === 'p5' || mode === 2 ? '#8f8c86' : '#9a968f');
  if (hollow) for (const [s0, t0, s1, t1, nx, nz] of serEdges(join, cover)) {   // the plinth and its ledge open at the doors down to the porch
    const n0 = ux * nx + vx * nz, n1 = uz * nx + vz * nz, cuts = [nx === 0 ? [s0, s1, yb] : [t0, t1, yb]];   // (along a side in u, along an end in v)
    if (nx === 0 && (nz === ent || layout?.through)) { cuts.length = 0; let s = -1; for (let k = 0; k < nSec; k++) { const c = -1 + 2 * axis(k) / nSec, h = dhw / a; cuts.push([s, c - h, yb], [c - h, c + h, est.hp]); s = c + h; } cuts.push([s, 1, yb]); }
    for (const [q0, q1, y] of cuts) { const A0 = nx === 0 ? P(q0, t0, 0) : P(s0, q0, 0), A1 = nx === 0 ? P(q1, t0, 0) : P(s0, q1, 0); wallStrip(G.plain, A0, A1, 0, y, plinth, n0, n1);
      if (y === yb) polyA(G.plain, [[A0[0], yb, A0[2]], [A1[0], yb, A1[2]], [A1[0] + n0 * 0.06, yb, A1[2] + n1 * 0.06], [A0[0] + n0 * 0.06, yb, A0[2] + n1 * 0.06]], hb('#a29e97'), 0, 1, 0); }
  }
  else if (!join[-1] && !join[1]) { vband(G.plain, ring, 0, yb, plinth); band(G.plain, ring, offsetRing(ring, 0.06), yb, hb('#a29e97'), false); }
  else for (const [s0, t0, s1, t1, nx, nz] of serEdges(join, cover)) wallStrip(G.plain, P(s0, t0, 0), P(s1, t1, 0), 0, yb, plinth, ux * nx + vx * nz, uz * nx + vz * nz);
  const pitched = opt.pitched, plant = [], ends = [];
  for (const su of [-1, 1]) if (!join[su]) { const c = P(su, 0, 0); ends.push({ x: c[0], z: c[2], nx: ux * su, nz: uz * su }); }
  if (pitched) { const ov = 0.45, tp = 0.24, A = a + ov, B = b + ov, yE = H - ov * tp, yR = H + b * tp, RT = hb(pick(['#8c8f8e', '#7f8383', '#96958f', '#6f7476'], id, 3));
    for (const sv of [-1, 1]) roofFace(G.roof, [P(-1, sv, yE, A, B), P(1, sv, yE, A, B), P(1, 0, yR, A, 0), P(-1, 0, yR, A, 0)], ux, uz, RT, 1, seed);
    for (const su of [-1, 1]) polyA(G.plain, [P(su, -1, H), P(su, 1, H), P(su, 0, yR, a, 0)], sh(tint, 0.86), ux * su, 0, uz * su);
    polyA(G.plain, [P(-1, -1, yE, A, B), P(1, -1, yE, A, B), P(1, 1, yE, A, B), P(-1, 1, yE, A, B)], sh(tint, 0.5), 0, -1, 0);
    gableTrim(Dd.plain, P, ux, uz, a, A, B, yE, yR, tp, sh(RT, 0.86), sh(RT, 0.74), sh(tint, 0.5)); }
  else { const q = offsetRing(ring, -0.3), pc = sh(tint, 0.9); flatRoof(G.roof, [ring], H + 0.02, hb(pick(['#5d5f60', '#666867', '#545657'], id, 3)), 5, seed);
    if (!join[-1] && !join[1]) { vband(G.plain, ring, H, H + 0.45, pc); vband(G.plain, q, H, H + 0.45, sh(pc, 0.85), -1); band(G.plain, ring, q, H + 0.45, hb('#8e8b85'), false); }
    else for (const [s0, t0, s1, t1, nx, nz] of serEdges(join, cover)) { const n0 = ux * nx + vx * nz, n1 = uz * nx + vz * nz, A0 = P(s0, t0, 0), A1 = P(s1, t1, 0);
      wallStrip(G.plain, A0, A1, H, H + 0.45, pc, n0, n1); wallStrip(G.plain, [A0[0] - n0 * 0.3, 0, A0[2] - n1 * 0.3], [A1[0] - n0 * 0.3, 0, A1[2] - n1 * 0.3], H, H + 0.45, sh(pc, 0.85), -n0, -n1);
      polyA(G.plain, [[A0[0], H + 0.45, A0[2]], [A1[0], H + 0.45, A1[2]], [A1[0] - n0 * 0.3, H + 0.45, A1[2] - n1 * 0.3], [A0[0] - n0 * 0.3, H + 0.45, A0[2] - n1 * 0.3]], hb('#8e8b85'), 0, 1, 0); } }
  // roof plant: lift machine rooms of the 9-storey blocks, vent stacks of the 5-storey ones
  for (let k = 0; k < nSec; k++) { const t = (-a + (k + 0.5) * secW) / a, c = P(t, 0, 0);
    if (fl >= 8) { box(G.plain, c[0], c[2], ux, uz, 2.4, 1.7, H, H + 2.8, sh(tint, 0.94)); plant.push({ cx: c[0], cz: c[2], ux, uz, ha: 2.4, hb: 1.7, y1: H + 2.8 }); }
    else if (!pitched) { box(Dd.plain, c[0] + vx * 1.5, c[2] + vz * 1.5, ux, uz, 0.45, 0.35, H, H + 1.1, sh(tint, 0.85)); plant.push({ cx: c[0] + vx * 1.5, cz: c[2] + vz * 1.5, ux, uz, ha: 0.45, hb: 0.35, y1: H + 1.1 }); }
    else box(Dd.plain, c[0], c[2], ux, uz, 0.4, 0.3, H + b * 0.24 - 0.6, H + b * 0.24 + 0.9, sh(tint, 0.82)); }
  // Both doors of a through entrance have the same number.
  for (const sv of layout?.through ? [ent, -ent] : [ent]) for (let k = 0; k < nSec; k++) {
    const c = P(-1 + 2 * axis(k) / nSec, sv, 0), nx = vx * sv, nz = vz * sv;
    if (opt.doors) SER_DOORS.push(c[0], c[2], nx, nz);
    const number = (opt.first ?? 0) + (ent < 0 ? nSec - k : k + 1);
    const room = jambSpace + sv * (axis(k) - k - 0.5) * secW;
    serEntrance(Dd, c, nx, nz, est, id, k, hollow, layout?.flats[k], number, room); }
  // balconies, loggias; their fronts in one colour, or each its own of the colours photographed
  const own = opt.bal, bcol0 = hb(pick(['#e1ddd3', '#c9b48e', '#a9b4a0', '#d8d0c0', '#8a6f52', '#b9b6ae'], id, 7)), GL = hb('#8394a0');
  const bcolAt = (k, f, fallback) => own ? hb(own[Math.floor(rnd(id * 7 + k * 3, f + 11) * own.length)]) : fallback;
  const balcony = (c, nx, nz, hw, dep, y0, glazed, front) => {
    box(Dd.plain, c[0] + nx * dep / 2, c[2] + nz * dep / 2, ux, uz, hw, dep / 2, y0 - 0.12, y0, hb('#a8a59e'));
    if (glazed) { box(Dd.plain, c[0] + nx * dep / 2, c[2] + nz * dep / 2, ux, uz, hw, dep / 2, y0, y0 + 1.0, front); box(Dd.plain, c[0] + nx * dep / 2, c[2] + nz * dep / 2, ux, uz, hw, dep / 2, y0 + 1.0, y0 + 2.45, GL); }
    else { box(Dd.plain, c[0] + nx * (dep - 0.03), c[2] + nz * (dep - 0.03), ux, uz, hw, 0.03, y0, y0 + 1.05, front); for (const s of [-1, 1]) box(Dd.plain, c[0] + ux * s * (hw - 0.03) + nx * dep / 2, c[2] + uz * s * (hw - 0.03) + nz * dep / 2, ux, uz, 0.03, dep / 2, y0, y0 + 1.05, sh(front, 0.9)); } };
  const bs = -ent;   // the balcony side faces away from the entrances
  if ((type === 'k5' || type === 't9') && other === 'B') { const nx = vx * bs, nz = vz * bs, glz = rnd(id, 61), fc = bcol0;
    for (let k = 0; k < nSec; k++) for (const fr of S.bal) { const t = (-a + (k + fr) * secW) / a, c = P(t, bs, 0), kk = k * 2 + (fr > 0.5 ? 1 : 0);
      for (let f = 2; f <= fl; f++) balcony(c, nx, nz, type === 't9' ? 1.15 : 1.2, type === 't9' ? 1.05 : 0.9, yb + (f - 1) * fh, rnd(id * 13 + k * 7 + (fr > 0.5 ? 3 : 0), f) < glz * 0.45, bcolAt(kk, f, type === 't9' && rnd(id, 62) < 0.5 ? hb('#8a3b2e') : fc)); } }
  if (type === 'p5') { const nx = vx * bs, nz = vz * bs, c0 = P(0, bs, 0), fc = hb(pick(['#b5b2aa', '#a9a7a0', '#bdb8ad', '#a3927f', '#9c8a78'], id, 8)), glz = rnd(id, 63);
    for (let f = 1; f <= fl; f++) { const y0 = yb + (f - 1) * fh;
      box(Dd.plain, c0[0] + nx * 0.6, c0[2] + nz * 0.6, ux, uz, a, 0.6, y0 - 0.14, y0, hb('#a8a59e'));
      if (own) for (let k = 0; k < nSec * 2; k++) { const cm = P(-1 + (k + 0.5) / nSec, bs, 0); box(Dd.plain, cm[0] + nx * 1.17, cm[2] + nz * 1.17, ux, uz, secW / 4 - 0.06, 0.03, y0, y0 + 1.05, bcolAt(k, f, fc)); }
      else box(Dd.plain, c0[0] + nx * 1.17, c0[2] + nz * 1.17, ux, uz, a, 0.03, y0, y0 + 1.05, fc);
      for (let k = 0; k <= nSec * 2; k++) { const t = -1 + k / nSec, c = P(t, bs, 0); box(Dd.plain, c[0] + nx * 0.6, c[2] + nz * 0.6, ux, uz, 0.06, 0.6, y0, y0 + fh - 0.14, sh(tint, 0.92));
        if (k < nSec * 2 && rnd(id * 17 + k, f) < glz * 0.3) { const cm = P(-1 + (k + 0.5) / nSec, bs, 0); box(Dd.plain, cm[0] + nx * 1.15, cm[2] + nz * 1.15, ux, uz, secW / 4 - 0.08, 0.04, y0 + 1.05, y0 + fh - 0.2, GL); } } }
    box(Dd.plain, c0[0] + nx * 0.6, c0[2] + nz * 0.6, ux, uz, a, 0.6, H - 0.14, H, hb('#a8a59e')); }
  if (type === 'n9') { const nx = vx * bs, nz = vz * bs, fc = hb(pick(['#8a4a3a', '#b9b6ae', '#9b5a44', '#c4c0b6'], id, 9)), glz = rnd(id, 64), hw = 1.45, dep = 1.2;
    for (let k = 0; k < nSec; k++) for (const fr of S.lg) { const c = P((-a + (k + fr) * secW) / a, bs, 0), kk = k * 2 + (fr > 0.5 ? 1 : 0);
      for (const s of [-1, 1]) box(Dd.plain, c[0] + ux * s * (hw + 0.06) + nx * dep / 2, c[2] + uz * s * (hw + 0.06) + nz * dep / 2, ux, uz, 0.08, dep / 2, yb + fh - 0.14, H, sh(tint, 0.9));
      for (let f = 2; f <= fl; f++) { const y0 = yb + (f - 1) * fh; box(Dd.plain, c[0] + nx * dep / 2, c[2] + nz * dep / 2, ux, uz, hw, dep / 2, y0 - 0.14, y0, hb('#a8a59e'));
        box(Dd.plain, c[0] + nx * (dep - 0.04), c[2] + nz * (dep - 0.04), ux, uz, hw, 0.04, y0, y0 + 1.05, bcolAt(kk, f, fc));
        if (rnd(id * 19 + k * 5 + (fr > 0.5 ? 2 : 0), f) < glz * 0.4) box(Dd.plain, c[0] + nx * (dep - 0.05), c[2] + nz * (dep - 0.05), ux, uz, hw, 0.04, y0 + 1.05, y0 + fh - 0.2, GL); }
      box(Dd.plain, c[0] + nx * dep / 2, c[2] + nz * dep / 2, ux, uz, hw + 0.14, dep / 2, H - 0.14, H, hb('#a8a59e')); } }
  // downpipes at the joints of the sections
  if (type === 'k5') for (const sv of [-1, 1]) for (let k = 1; k < nSec; k++) { const c = P(-1 + 2 * k / nSec, sv, 0); box(Dd.plain, c[0] + vx * sv * 0.1, c[2] + vz * sv * 0.1, ux, uz, 0.05, 0.05, 0.3, H, hb('#8d9093')); }
  // brick pilasters every half section on both long sides, rising 0.5 m over the parapet, with light caps
  if (opt.pil) for (const sv of [-1, 1]) for (let k = 0; k <= nSec * 2; k++) { if ((k === 0 && join[-1]) || (k === nSec * 2 && join[1])) continue;
    const t = Math.max(-1 + 0.32 / a, Math.min(1 - 0.32 / a, -1 + k / nSec)), c = P(t, sv, 0), nx = vx * sv, nz = vz * sv;
    box(Dd.plain, c[0] + nx * 0.14, c[2] + nz * 0.14, ux, uz, 0.32, 0.16, 0.2, H + 0.95, hb('#b0573a')); box(Dd.plain, c[0] + nx * 0.14, c[2] + nz * 0.14, ux, uz, 0.36, 0.2, H + 0.95, H + 1.05, hb('#e3cf98')); }
  const roof = pitched ? { k: 1, o, tp: 0.24, y: H + b * 0.24, e: H - 0.45 * 0.24, wt: H } : { k: 0, y: H + 0.02, wt: H + (join[-1] || join[1] ? 0.02 : 0.45) };
  return { ...roof, plant, ends, len: L };
}
// the edges of a wing that do not lie against another wing: [su0, sv0, su1, sv1, normal along u, normal along v]
function serEdges(join, cover = {}) {
  const e = [[-1, -1, 1, -1, 0, -1], [-1, 1, 1, 1, 0, 1]];
  for (const su of [1, -1]) for (const [p, q] of endGaps(join, cover, su)) e.push([su, p, su, q, su, 0]);
  return e;
}
// the pieces of the end su (in sv, −1…1) that are outer wall: all of it, or what the joined pieces leave uncovered
function endGaps(join, cover, su) {
  if (!join[su]) return [[-1, 1]];
  const cv = (cover[su] || []).map(([p, q]) => [Math.max(-1, Math.min(p, q)), Math.min(1, Math.max(p, q))]).sort((p, q) => p[0] - q[0]), out = [];
  if (!cv.length) return out;   // joined, but no record of where: as before, no wall
  let s = -1; for (const [p, q] of cv) { if (p - s > 0.02) out.push([s, p]); s = Math.max(s, q); }
  if (1 - s > 0.02) out.push([s, 1]);
  return out;
}
function wallStrip(G, A, B, y0, y1, col, nx, nz) { polyA(G, [[A[0], y0, A[2]], [B[0], y0, B[2]], [B[0], y1, B[2]], [A[0], y1, A[2]]], col, nx, 0, nz); }

/* ---- the entrances (street photographs of Mapillary 2020–22, CC BY-SA 4.0: Jātnieku iela 77–79, Inženieru iela 4) ----
   A door in the middle of each section: a concrete landing two or three risers over the ground with its steps out to
   the path (more of them on the low side of a house on a slope, where the landing stands high over the ground); the
   opening 1.5 × 2.3 m in a plastered surround or between deep painted jambs that read as its reveal; a double door,
   of steel or of old wood with glass, the transom over it; over all a concrete canopy slab wrapped in sheet metal, on
   two steel posts, on steel brackets or on brick side walls; a lamp beside the door or under the canopy that lights
   the landing at night (a light of src/world/lamp-light.js; its glass glows in the landmarks' globe mesh: serLamps),
   the plate of the flat numbers on the lintel, an intercom, a handrail where the flight is long. The canopy stays
   under the stair window of the façade (2.2 m over the plinth). The body walks up the treads (walkSlab); the posts
   and the side walls stop it. */
const ENT_STEEL = ['#5a3b28', '#4b3427', '#5d6163', '#3f4f45', '#5e302a', '#44484c', '#6a4a33'], ENT_WOOD = ['#7a5232', '#6b4a2e', '#8a6a44', '#5f6b4f'];
const ENT_SHEET = ['#aab0b3', '#a1a7aa', '#b5babc', '#aab0b3', '#6d4c3a', '#4b4d4f', '#5d6b59'];
const SER_LAMPS = [];   // the glass of the lit lamps: [x, z, ux, uz, half along the wall, half out of it, y0, y1] (y as the house stands)
// the entrances of one block share their landing, canopy and frame; the doors differ
function serEntStyle(type, id, yb, tint) {
  const hp = type === 'k5' && rnd(id, 70) < 0.45 ? 0.3 : 0.45, tall = type === 'n9' || type === 't9';
  const u = rnd(id, 71), sup = tall ? (u < 0.5 ? 2 : u < 0.8 ? 0 : 1) : type === 'p5' ? (u < 0.35 ? 2 : u < 0.7 ? 0 : 1) : (u < 0.45 ? 0 : u < 0.8 ? 1 : 2);
  const frame = rnd(id, 75) < 0.5 ? 0 : 1, fw = frame ? 0.14 : 0.2, fd = frame ? 0.3 : 0.08;
  const fc = frame ? (rnd(id, 79) < 0.55 ? hb(pick(['#5a3d2b', '#4e3527', '#6b4b36'], id, 74)) : sh(tint, 0.9)) : hb(pick(['#dcd8cf', '#d2cec4', '#e3e0d8'], id, 74));
  return { hp, pw: 2.3 + rnd(id, 72) * 0.3, pd: 1.3 + rnd(id, 73) * 0.25, sup, frame, fw, fd, fc, yc: Math.min(hp + 2.5, yb + 2.02), wall: sh(tint, 0.95),
    conc: hb(pick(['#a6a29a', '#9f9b93', '#aaa69d'], id, 77)), sheet: hb(pick(ENT_SHEET, id, 76)), steel: hb(pick(['#4a3b31', '#55585a', '#3e4a40', '#2f3133'], id, 78)) };
}
// a box of the entrance in its frame: s along the wall, d out of it, y up; faces: F front, B back, L/R the ends, T top, D underside
function eBox(G, E, s0, s1, d0, d1, y0, y1, col, faces = 'FLRT') {
  const P = (s, d, y) => [E.x + E.ux * s + E.nx * d, y, E.z + E.uz * s + E.nz * d];
  for (const f of faces) {
    if (f === 'F') polyA(G, [P(s0, d1, y0), P(s1, d1, y0), P(s1, d1, y1), P(s0, d1, y1)], col, E.nx, 0, E.nz);
    else if (f === 'B') polyA(G, [P(s0, d0, y0), P(s1, d0, y0), P(s1, d0, y1), P(s0, d0, y1)], col, -E.nx, 0, -E.nz);
    else if (f === 'L') polyA(G, [P(s0, d0, y0), P(s0, d1, y0), P(s0, d1, y1), P(s0, d0, y1)], sh(col, 0.92), -E.ux, 0, -E.uz);
    else if (f === 'R') polyA(G, [P(s1, d0, y0), P(s1, d1, y0), P(s1, d1, y1), P(s1, d0, y1)], sh(col, 0.92), E.ux, 0, E.uz);
    else if (f === 'T') polyA(G, [P(s0, d0, y1), P(s1, d0, y1), P(s1, d1, y1), P(s0, d1, y1)], sh(col, 1.06), 0, 1, 0);
    else if (f === 'D') polyA(G, [P(s0, d0, y0), P(s1, d0, y0), P(s1, d1, y0), P(s0, d1, y0)], sh(col, 0.8), 0, -1, 0);
  }
}
// Read the plaque from the yard: right on the screen is (nz, -nx) on
// either side of the building. A mirrored texture would reverse each digit.
function entranceDetail(D, E, hp, top, ow, fd, dc, wood, flats, number, open, board) {
  const { x, z, nx, nz } = E, G = D.plain, dark = hb('#282d2e'), metal = hb('#989e9f');
  const face = (s, d, y, w, h, u, v, tw, th, wall = E) => {
    const X = wall.x + wall.nx * d + wall.ux * s, Z = wall.z + wall.nz * d + wall.uz * s;
    serQuad(D.ser, X - wall.ux * w / 2, Z - wall.uz * w / 2, X + wall.ux * w / 2, Z + wall.uz * w / 2,
      y - h / 2, y + h / 2, wall.nx, wall.nz, metal, u / 1024, (u + tw) / 1024, 1 - (v + th) / 128, 1 - v / 128, 31, 0, 0, false);
  };
  const known = flats && flats !== '-', label = known ? flats : String(number);
  const y = top + 0.125, width = 0.23 + label.length * 0.081, d = fd + 0.028;
  eBox(G, E, -width / 2, width / 2, fd - 0.01, d, y - 0.097, y + 0.097, hb('#d9dbce'), 'FLRTD');
  face(0, d + 0.003, y, width - 0.018, 0.174, 218, 78, 196, 44);
  face(-width / 2 + 0.112, d + 0.006, y, 0.18, 0.134, known ? 6 : 102, 69, 88, 56);
  for (let i = 0; i < label.length; i++) {
    const digit = label[i] === '-' ? 10 : Number(label[i]);
    face(-width / 2 + 0.25 + 0.081 * i, d + 0.006, y, 0.081, 0.14, 9 + digit * 40, 6, 38, 58);
  }
  const intercom = ow + 0.16;
  eBox(G, E, intercom - 0.079, intercom + 0.079, -0.07, fd + 0.055, hp + 1.19, hp + 1.53, dark);
  face(intercom, fd + 0.059, hp + 1.36, 0.146, 0.317, 464, 4, 56, 120);
  if (board) {
    eBox(G, board, -0.32, 0.32, -0.01, 0.048, hp + 1.16, hp + 1.68, dark);
    face(0, 0.052, hp + 1.42, 0.62, 0.50, 537, 2, 158, 124, board);
  }
  if (!open) return;
  // Open the two leaves out against the jambs. Keep both leaves and
  // handles clear of the stair, the threshold and the intercom.
  for (const side of [-1, 1]) {
    const leaf = { x: x + nz * side * (ow - 0.025), z: z - nx * side * (ow - 0.025),
      ux: nx, uz: nz, nx: -side * nz, nz: side * nx };
    const w = ow - side * 0.14, end = fd + w;
    eBox(G, leaf, fd, end, -0.025, 0.025, hp + 0.025, top - 0.015, dc, 'FBLRT');
    eBox(G, leaf, fd + 0.025, end - 0.025, 0.025, 0.03, hp + 0.055, hp + 0.23, metal, 'F');
    eBox(G, leaf, fd + 0.09, end - 0.09, 0.025, 0.035, hp + 1.13, top - 0.14, dark, 'F');
    eBox(G, leaf, fd + 0.11, end - 0.11, 0.035, 0.04, hp + 1.15, top - 0.16, wood ? hb('#71858b') : sh(dc, 0.80), 'F');
    if (side < 0) {
      for (const v of [0.87, 1.13]) eBox(G, leaf, end - 0.1, end - 0.07, 0.025, 0.095, hp + v, hp + v + 0.03, dark);
      eBox(G, leaf, end - 0.1, end - 0.07, 0.075, 0.105, hp + 0.87, hp + 1.16, metal, 'FBLRTD');
    }
  }
}

// For irregular blocks house-draw.js already builds the walkable steps.
function apartmentEntrance(D, plan, door) {
  const { x, z, nx, nz, w, section, flats } = door, { id, yb, layout } = plan;
  const E = { x, z, ux: nz, uz: -nx, nx, nz }, ow = w / 2, top = yb + door.ht, yc = top + 0.25;
  const G = D.plain, frame = hb('#d1cbc0'), steel = hb(pick(ENT_STEEL, id, 83)), fd = 0.14;
  for (const s of [-1, 1]) eBox(G, E, s < 0 ? -ow - 0.18 : ow, s < 0 ? -ow : ow + 0.18, -0.08, fd, yb, yc, frame, 'FLR');
  eBox(G, E, -ow, ow, -0.08, fd, top, yc, frame, 'FD');
  eBox(G, E, -ow - 0.5, ow + 0.5, -0.08, 1.2, yc, yc + 0.15, hb('#a29f98'), 'FLRTD');
  eBox(G, E, -ow - 0.53, ow + 0.53, -0.08, 1.23, yc + 0.1, yc + 0.17, steel);
  const lx = x + nx * 0.78 + nz * 0.58, lz = z + nz * 0.78 - nx * 0.58, off = STATE.GBC ? STATE.GBC(lx, yc, lz) : 0;
  SER_LAMPS.push(lx, lz, nz, -nx, 0.17, 0.075, yc + off - 0.085, yc + off);
  addLight(lx, yc - 0.24, lz, 2);
  const number = section == null ? plan.doors.indexOf(door) + 1 : layout.side < 0 ? layout.count - section : section + 1;
  entranceDetail(D, E, yb, top, ow, fd, steel, false, flats, number, true, 0);
}

// One entrance: c the centre, (nx, nz) out of the wall, St the block's serEntStyle.
function serEntrance(D, c, nx, nz, St, id, k, open, flats, number, room) {
  const G = D.plain, ux = nz, uz = -nx;
  const E = { x: c[0], z: c[2], ux, uz, nx, nz }, P = (s, d, y) => [E.x + ux * s + nx * d, y, E.z + uz * s + nz * d], key = id * 7 + k;
  const { hp, pw, pd, yc, fw, fd, fc, conc, sheet, steel } = St, ow = 0.75, oh = 2.3, fo = ow + fw;   // the half width and height of the opening, the outer edge of its frame
  // the porch stands with the house; on a slope its foot reaches down to the ground (base − terrain: g0 of buildBuildings)
  const g0 = STATE.GBC, lift = (s, d) => { const p = P(s, d, 0); return g0 ? g0(p[0], 1, p[2]) : 0; };
  const drop = Math.max(-hp, lift(0, pd + 0.5)), R = hp + drop, n = R < 0.08 ? 0 : Math.min(14, Math.max(1, Math.round(R / 0.16))), r = n ? R / n : 0, td = n > 6 ? 0.28 : 0.3;
  const ybot = -Math.max(0, drop) - 0.35, hw = pw / 2;
  // a canopy's posts would stand on a carriageway (a yard road drawn along the house): it hangs on brackets instead
  const sup = St.sup === 0 && [-1, 1].some(s => { const q = P(s * (hw - 0.12), pd - 0.12, 0); return onCarriage(q[0], q[2], 0.3); }) ? 1 : St.sup;
  if (g0) STATE.GBC = (x, y, z) => g0(x, 1, z);
  // A tread is level in world space. On a slope its offset above the terrain
  // changes across the tread, especially at the outer edge of the porch.
  const slab = (s0, s1, d0, d1, y) => {
    const ring = [P(s0, d0, 0), P(s1, d0, 0), P(s1, d1, 0), P(s0, d1, 0)].flatMap(p => [p[0], p[2]]);
    walkSlab(ring, g0 ? (x, z) => y + g0(x, 1, z) : y);
  };
  // the landing and the flight down from it; each tread is a slab the body stands on
  eBox(G, E, -hw, hw, 0, pd, ybot, hp, conc); slab(-hw, hw, 0, pd, hp);
  for (let i = 1; i < n; i++) { const d0 = pd + (i - 1) * td; eBox(G, E, -hw, hw, d0, d0 + td, ybot, hp - i * r, conc); slab(-hw, hw, d0, d0 + td, hp - i * r); }
  // the opening: dark behind the leaves, the double door (a wide and a narrow leaf, or two alike), the transom
  const wood = rnd(key, 80) < 0.2, dc = hb(wood ? pick(ENT_WOOD, key, 81) : rnd(key, 82) < 0.55 ? pick(ENT_STEEL, id, 83) : pick(ENT_STEEL, key, 83));
  const GLASS = hb('#2c3840'), xs = rnd(key, 84) < 0.4 ? 0 : rnd(key, 85) < 0.5 ? 0.18 : -0.18, y1 = hp + 2.07;
  if (!open) eBox(G, E, -ow, ow, 0, 0.03, hp, hp + oh, hb('#1d1b19'), 'F');
  if (!open) for (const [a, b] of [[-ow + 0.02, xs - 0.012], [xs + 0.012, ow - 0.02]]) { eBox(G, E, a, b, 0.03, 0.07, hp + 0.015, y1, dc, 'FLR');
    if (wood) eBox(G, E, a + 0.1, b - 0.1, 0.07, 0.074, hp + 1.15, hp + 1.9, GLASS, 'F'); }
  const main = xs <= 0 ? 1 : -1, xh = xs + main * 0.09;   // the handle on the wider leaf, by the joint
  if (!open) eBox(G, E, xh - 0.02, xh + 0.02, 0.07, 0.11, hp + 0.95, hp + 1.13, hb('#2b2b2b'), 'FLRT');
  eBox(G, E, -ow, ow, -0.02, fd, y1, hp + oh, dc, 'FBD');
  for (const s of [-1, 1]) eBox(G, E, s < 0 ? -ow + 0.045 : 0.022, s < 0 ? -0.022 : ow - 0.045, fd, fd + 0.004, y1 + 0.035, hp + oh - 0.025, GLASS, 'F');
  // the frame: two jambs and the lintel up to the canopy
  for (const s of [-1, 1]) eBox(G, E, s < 0 ? -fo : ow, s < 0 ? -ow : fo, 0, fd, hp, yc, fc, 'FLR');
  eBox(G, E, -ow, ow, 0, fd, hp + oh, yc, fc, 'FD');
  // Where a porch has side walls, hang the board inside the right wall.
  // On the facade leave a clear margin before the nearest window.
  let board;
  if (sup === 2) {
    const [x, , z] = P(hw, pd - 0.39, 0);
    board = { x, z, ux: nx, uz: nz, nx: -ux, nz: -uz };
  } else if (room >= fo + 0.75) {
    const [x, , z] = P(-fo - 0.39, 0, 0);
    board = { x, z, ux, uz, nx, nz };
  }
  entranceDetail(D, E, hp, y1, ow, fd, dc, wood, flats, number, open, board);
  // the canopy: a concrete slab wrapped in sheet metal, on posts, on brackets or on brick side walls
  const cw = sup === 2 ? hw + 0.3 : hw + 0.15, cd = pd + 0.15;
  eBox(G, E, -cw, cw, 0, cd, yc, yc + 0.15, conc, 'D'); eBox(G, E, -cw, cw, 0, cd, yc, yc + 0.15, sheet);
  eBox(G, E, -cw - 0.035, cw + 0.035, 0, cd + 0.04, yc + 0.105, yc + 0.17, sh(sheet, 0.7), 'FLRT');
  for (let i = 0; i < n; i++) {
    const edge = pd + i * td, y = hp - i * r;
    eBox(G, E, -hw + 0.03, hw - 0.03, edge - 0.055, edge + 0.005, y - 0.025, y + 0.004, sh(conc, 0.68), 'FT');
  }
  for (const s of [-1, 1]) {
    if (sup === 0) { const sp = s * (hw - 0.12), dp = pd - 0.12, q = P(sp, dp, 0); lmBar(G, P(sp, dp, hp), P(sp, dp, yc), 0.07, steel); COL.add(q[0], q[2], q[0], q[2], 0.04, 0); }
    else if (sup === 1) { const sp = s * (cw - 0.3); lmBar(G, P(sp, 0.02, yc - 0.04), P(sp, cd - 0.2, yc - 0.04), 0.06, steel); lmBar(G, P(sp, 0.02, yc - 0.85), P(sp, cd - 0.35, yc - 0.06), 0.06, steel); }
    else { eBox(G, E, s < 0 ? -hw - 0.25 : hw, s < 0 ? -hw : hw + 0.25, 0, pd, ybot, yc, St.wall, 'FLR'); const a = P(s * (hw + 0.125), 0, 0), b = P(s * (hw + 0.125), pd, 0); COL.add(a[0], a[2], b[0], b[2], 0.125, 0); }
  }
  // the lamp: on the wall beside the door, or under the canopy; most of them burn at night
  const lit = rnd(key, 90) < 0.85, ceil = sup === 2 || rnd(key, 91) < 0.35, side = rnd(key, 92) < 0.5 ? -1 : 1;
  const L = ceil ? { s: 0.58, d: cd / 2, ha: 0.13, hb: 0.13, y0: yc - 0.08, y1: yc, ld: cd / 2, ly: yc - 0.25 } : { s: side * (fo + 0.32), d: 0.07, ha: 0.11, hb: 0.05, y0: Math.min(hp + 2.15, yc - 0.2) - 0.11, y1: Math.min(hp + 2.15, yc - 0.2) + 0.11, ld: 0.4, ly: Math.min(hp + 2.05, yc - 0.3) };
  if (!ceil) eBox(G, E, L.s - 0.13, L.s + 0.13, 0, 0.02, L.y0 - 0.02, L.y1 + 0.02, hb('#3a3b3c'), 'FLRTD');
  if (lit) { const q = P(L.s, L.d, 0), off = lift(L.s, L.d); SER_LAMPS.push(q[0], q[2], ux, uz, L.ha, L.hb, L.y0 + off, L.y1 + off); const lp = P(L.s, L.ld, L.ly); addLight(lp[0], L.ly, lp[2], 2); }
  else eBox(G, E, L.s - L.ha, L.s + L.ha, L.d - L.hb, L.d + L.hb, L.y0, L.y1, hb('#d6d3ca'), ceil ? 'FBLRD' : 'FLRTD');
  // a handrail of steel pipe down a longer flight, on both sides of a long one
  if (n >= 3 && (n >= 4 || rnd(key, 95) < 0.4)) for (const s of n >= 5 ? [-1, 1] : [rnd(key, 96) < 0.5 ? -1 : 1]) {
    const sp = s * (hw - 0.06), da = sup === 2 ? pd + 0.05 : pd - 0.15, ya = sup === 2 ? hp - r : hp, db = pd + (n - 1) * td - 0.12, yb2 = hp - (n - 1) * r;
    lmBar(G, P(sp, da, ya), P(sp, da, ya + 0.9), 0.045, steel); lmBar(G, P(sp, db, yb2), P(sp, db, yb2 + 0.9), 0.045, steel); lmBar(G, P(sp, da, ya + 0.9), P(sp, db, yb2 + 0.9), 0.045, steel);
  }
  STATE.GBC = g0; SER_STAT.ent++;
}
// the glass of the lit entrance lamps, into the landmarks' glowing mesh (LMM.globe: it glows at night)
function serLamps(G) {
  const C = hb('#efeadd'), g0 = STATE.GBC; STATE.GBC = null;
  for (let i = 0; i < SER_LAMPS.length; i += 8) { const [x, z, ux, uz, ha, hb2, y0, y1] = SER_LAMPS.slice(i, i + 8); box(G, x, z, ux, uz, ha, hb2, y0, y1, C);
    const vx = -uz, vz = ux, Q = (su, sv) => [x + ux * su * ha + vx * sv * hb2, y0, z + uz * su * ha + vz * sv * hb2]; polyA(G, [Q(-1, -1), Q(1, -1), Q(1, 1), Q(-1, 1)], C, 0, -1, 0); }
  STATE.GBC = g0;
}

// a piece where wings meet: plain walls in the colour of the block, the flat roof with its parapet
function serFiller(T, o, fl, tint, id, seed) {
  const { ux, uz, a, b } = o, vx = -uz, vz = ux, H = 1.0 + fl * 2.8, P = (su, sv) => [o.cx + ux * su * a + vx * sv * b, o.cz + uz * su * a + vz * sv * b];
  let ring = new Float32Array([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)].flat()); if (area2(ring) < 0) ring = reversed(ring);
  vband(T.m.plain, ring, 0, 1.0, hb('#9a968f')); vband(T.m.plain, ring, 1.0, H, sh(tint, 0.93)); flatRoof(T.m.roof, [ring], H + 0.02, hb(pick(['#5d5f60', '#666867', '#545657'], id, 3)), 5, seed);
}
/* ---- Ķīmija: the blocks of kimija.mjs, matched by the centre of their outline ---- */
const KIM_KIND = { R: { bands: 1, strip: 1 }, S: {}, B: {}, G: { mode: 2 }, P: { mode: 2, pil: 1, re: 1 }, W: { mode: 1 }, T: { strip: 1, tall: 1 }, T5: { strip: 1 }, N: { mode: 2, tall: 1 } };
const SER_STAT = { kim: 0, wings: 0, fillers: 0, generic: [], ent: 0 }, SER_DOORS = [];   // SER_DOORS: [x, z, out x, out z] of each door of those blocks (for the benches of yards.js)   // the blocks of Ķīmija drawn from kimija.mjs (for checks: window.__city.series)
function kimBuild(rec, outer, T, id, seed, K, hall = null) {
  const kind = KIM_KIND[K.p] || {}, fl = K.fl || rec[5], o = obb(outer); if (!o) { SER_STAT.generic.push(id); return false; }
  const parts = (o.fill < 0.9 && serWings(outer, o)) || (o.fill >= 0.8 ? [{ o, join: {} }] : null);
  if (!parts) { SER_STAT.generic.push(id); return false; }   // too far from a rectangle and not cut into wings: the generic builder
  SER_STAT.kim++; if (parts.length > 1) for (const pt of parts) { if (pt.filler) SER_STAT.fillers++; else SER_STAT.wings++; }
  const hollow = !!(hall && hall.kim);   // a block planned hollow (houses.mjs kimPlan, kimWings): its doors and glass open
  let roof = null, wi = 0, first = 0;   // the roof of the block for the walk: the first wing's, the plant and the free ends (ladders) of all
  for (const pt of parts) {
    const w = pt.o;
    if (pt.filler) { serFiller(T, w, fl, hb(K.c), id, seed); continue; }
    const type = kimType(K, fl, w), ent = kimEnt(K, w, wi++) || 1;
    const tint = hb(K.c), red = hb('#a24e36');
    const r = serWing(T, w, fl, type, id, seed, { ent, other: 'B', tint, endTint: K.re || kind.re ? red : null, mode: kind.mode || 0, bands: kind.bands, strip: kind.strip, pil: kind.pil, bal: K.bal, join: pt.join, cover: pt.cover, wing: parts.length > 1, pitched: false, doors: true, hollow, first });
    first += serSections(2 * w.a, type, fl, parts.length > 1);
    if (!roof) roof = { ...r, plant: [], ends: [] };
    roof.plant.push(...r.plant); roof.ends.push(...r.ends); roof.len = Math.max(roof.len, r.len);   // the free ends of every wing
  }
  if (!roof) return true;
  roof.wt = roof.y + 0.43;   // the parapet runs round the outline (the joins are inside it)
  roof.hollow = hollow; return roof;
}

export { SER, SER_DOORS, SER_STAT, apartmentEntrance, serBuild, serFiller, serLamps, serQuad, serWing, seriesAtlas, seriesMaterial, wallStrip };
