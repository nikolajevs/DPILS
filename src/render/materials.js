import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { U, hook } from './renderer.js';
import { PU } from './cityprobe.js';
import { GLASS_GLSL, MU, glassLights } from './mirror.js';
import { wetGround, wetUniforms } from './wet.js';
import { PAVE_GLSL, PAVING, pavingOf } from './fort-paving.js';
import { GRAIN, HASH_GLSL, loadGrain } from './grain.js';
import { GROUND_GLSL, PAVERS_GLSL } from './ground-grain.js';
import { LITE } from './device.js';
import { OWN_Y, SLOPE_ATTR } from './world-space.js';
import { ATLAS_ROWS, BRICK_GREY } from './facade-atlas.mjs';
import { macroTex } from './textures.js';
import { SUN_DIR, SUN_LINE, WALL_GLSL, WALL_NORMAL, WALL_X, linGrey, wallSun } from './wall-grain.js';
import { BRK, BRK_GLSL, BRK_POINT, BRK_VERT } from './broken-glass.js';
import { plinthGLSL } from './plinth-glsl.js';
import { TURF_NORMAL, TURF_SUN, turfOf } from './turf.js';
import { MOUTH_GLSL } from '../world/vidzemes-tunnel.mjs';

/* ---------- materials ---------- */
// vertex colours are given in sRGB: they are made linear as they are read. Since three.js r15x vColor is a vec4 and
// three-component colours take the 'vColor.rgb *= color' branch; a chunk that no longer matches is reported.
const SRGB_COLOR_VERTEX = (() => {
  const src = THREE.ShaderChunk.color_vertex, out = src
    .replace('vColor.rgb *= color;', 'vColor.rgb *= pow( color, vec3( 2.2 ) );')
    .replace('vColor *= color;', 'vColor *= vec4( pow( color.rgb, vec3( 2.2 ) ), color.a );');
  if (!out.includes('vColor.rgb *= pow( color')) console.warn('color_vertex changed: vertex colours are not made linear');
  return out;
})();
const SAMPLE_GLSL = `
#if __VERSION__ >= 300
#define ATLAS(t, uv, dx, dy) textureGrad(t, uv, dx, dy)
#else
#define ATLAS(t, uv, dx, dy) texture2D(t, uv)
#endif
${HASH_GLSL}
`;
/* The weathering of walls and roofs: a smooth value noise of the hash above (no texture unit: the facades use all 16).
   wallWear: big faded and dirtier patches a few storeys across, and rain streaks — narrow across, long down — that fade
   out where a pixel grows wider than a streak (pxm: the size of a pixel in metres along the wall). m: metres along the
   wall and up it; sd: the seed of the building, so every house is weathered its own way. */
const WEAR_GLSL = `
float wvn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 wallWear(vec3 col, vec2 m, float sd, float pxm) {
  float b = wvn(m * vec2(0.08, 0.11) + sd * 37.0) * 0.65 + wvn(m * vec2(0.25, 0.3) + sd * 11.0 + 5.0) * 0.35;
  col *= mix(vec3(1.05, 1.04, 1.02), vec3(0.83, 0.81, 0.77), smoothstep(0.3, 0.8, b));
  float amp = clamp(1.6 - pxm * 4.0, 0.0, 1.0);
  if (amp > 0.0) col *= 1.0 - 0.19 * smoothstep(0.6, 0.95, wvn(vec2(m.x * 2.2 + sd * 53.0, m.y * 0.16 + sd * 3.0))) * amp;
  return col;
}
`;
// Linear radiance of a room seen through glass. Most lamps are warm and below bloom;
// a bright uncovered room can just cross the threshold. Both seeds are constant across its panes.
const ROOM_LIGHT_GLSL = `
vec3 roomLight(float level, float tone) {
  vec3 lamp = mix(vec3(1.0, 0.53, 0.28), vec3(1.0, 0.83, 0.65), smoothstep(0.0, 0.75, tone));
  lamp = mix(lamp, vec3(0.85, 0.91, 1.0), smoothstep(0.75, 1.0, tone));
  return lamp * (0.18 + 1.65 * level * level);
}
// Light falls off across the room. A curtain drawn partway shades one side of some windows.
// x is in metres along the wall; average the detail when a pixel spans much of the window.
float roomShade(float x, float y, float footprint, float seed) {
  float across = abs(fract(x * 0.27 + seed) - 0.5) * 2.0;
  float curtain = smoothstep(0.32, 0.48, across) * smoothstep(0.42, 0.72, seed);
  float fold = abs(fract(x * 5.0 + seed) - 0.5) * 2.0;
  fold = mix(fold, 0.5, smoothstep(0.02, 0.10, footprint));
  float shade = (0.55 + 0.45 * across) * (1.0 - (0.54 + 0.27 * fold) * curtain) * (0.78 + 0.22 * y);
  return mix(shade, 0.76 - 0.26 * smoothstep(0.42, 0.72, seed), smoothstep(0.12, 0.75, footprint));
}
`;
const allMats = [];
const OPEN_R = 120;   // the glass of the homes is open this near (src/buildings/house-draw.js draws their insides within 150 m)
/* key: the name of the shader, for three to know one program from another. Materials without a patch of their own have the
   same shader whatever they are called, and so have those with one patch (patch.key): under names of their own 30 of the
   270 programs of the city were compiled twice to seven times over, one after another on a phone. The name of the
   material itself is userData.key. */
function std(opts, key, patch) {
  const m = hook(new THREE.MeshStandardMaterial(opts), patch ? patch.key || key : 'std', s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', SRGB_COLOR_VERTEX); if (patch) patch(s); });
  m.userData.key = key; allMats.push(m); return m;
}

function facadeMaterial() {
  loadGrain();
  const m = std({ roughness: 0.9, metalness: 0 }, 'facade', s => {
    s.uniforms.uFac = { value: STATE.facAtlas }; s.uniforms.uWin = { value: STATE.facWins }; s.uniforms.uNight = U.night; s.uniforms.uLit = U.lit; s.uniforms.uTime = U.time;
    Object.assign(s.uniforms, PU, MU, BRK, GRAIN);   // the city cubes and the mirror of the wall in view: the glass mirrors the street, not the filtered sky
    s.vertexShader = OWN_Y + 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint; varying float vWy; varying float vWx; varying vec3 vBrkP;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCellUv = aUv; vInfo = aInfo; vTint = pow(aTint, vec3(2.2)); vWy = OWN_Y((modelMatrix * vec4(transformed, 1.0)).y);' + WALL_X)
        .replace('#include <project_vertex>', '#include <project_vertex>' + BRK_VERT);
    s.fragmentShader = `uniform mediump sampler2DArray uFac; uniform vec4 uWin[${ATLAS_ROWS * 8}]; uniform float uNight; uniform float uLit; uniform float uTime;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint; varying float vWy; varying float vWx; varying vec3 vBrkP;\n` + SAMPLE_GLSL + WEAR_GLSL + ROOM_LIGHT_GLSL + GLASS_GLSL + BRK_GLSL + WALL_GLSL + plinthGLSL(ATLAS_ROWS) +
      s.fragmentShader.replace('#include <map_fragment>', `
        vec2 dX = dFdx(vCellUv), dY = dFdy(vCellUv); ${BRK_POINT} ${SUN_DIR}
        wallAxes(normalize(vNormal), -vViewPosition, sunV);
        // interpolated constants drift by an ulp, and the hashes below (the window cell, the lit column, the stairwell,
        // the room colours, the television) would turn that into speckle: whole columns of panes flickered pixel by pixel
        // like TV static where a hash sat on its threshold (the series round them the same way)
        vec3 inf = floor(vInfo + 0.5);
        float row = inf.x, sd = inf.y / 255.0, fl = row > 11.5 ? 0.0 : inf.z;
        // fl: 1 a shop floor, 2 a blank wall, 4 the front of a shed or a garage (its door, its gates: src/buildings/buildings.js),
        // 8 a home with its inside drawn (src/buildings/houses.mjs): its glass is open near the eye; 16 the dark leaf in
        // its doorway, there only where the glass is shut (farDoor, src/buildings/walls.js)
        bool shopF = mod(fl, 2.0) > 0.5, blank = mod(floor(fl * 0.5), 2.0) > 0.5, front = mod(floor(fl * 0.25), 2.0) > 0.5, openG = fl > 7.5;
        if (fl > 15.5 && distance(vBrkP, cameraPosition) < ${OPEN_R}.0) discard;
        // the rows of the atlas (src/render/facade-atlas.mjs): 0–7 the styles, 8 board sheds, 9 log houses, 10 concrete
        // panels of the industry, 11 brick garages; from 12 on a plinth and from 20 on the openings in it (plinth-glsl.js)
        bool timber = (row > 4.5 && row < 5.5) || (row > 8.5 && row < 9.5), indus = (row > 5.5 && row < 6.5) || (row > 9.5 && row < 10.5);
        bool shed = (row > 6.5 && row < 8.5) || row > 10.5;
        vec2 cell = floor(vCellUv), f = fract(vCellUv);
        float hc = h12(cell + sd * 97.0);
        float col = 0.0;
        if (row < 1.5) col = floor(sd * 2.999);
        else if (row < 3.5) { col = hc < 0.2 + sd * 0.55 ? 2.0 : 0.0; if (row > 2.5 && sd < 0.3 && col < 1.0) col = 1.0; if (row < 2.5 && hc > 0.9) col = 1.0; }
        else if (row < 4.5) col = sd < 0.55 ? 0.0 : (sd < 0.85 ? 1.0 : 2.0);
        else if (timber) col = hc < 0.25 ? 2.0 : (sd < 0.5 ? 0.0 : 1.0);
        else if (row < 6.5) col = sd < 0.45 ? 0.0 : (sd < 0.75 ? 2.0 : 1.0);
        else if (row > 10.5) col = front && cell.y < 0.5 ? 1.0 + floor(hc * 2.999) : 0.0;   // a gate in every bay of the front, each its own colour
        else if (shed) {   // blocks or boards: plain walls with a rare small window; on the front the door in the first bay
          col = hc < 0.1 ? 1.0 : (hc < 0.55 ? 0.0 : 2.0);
          if (front && cell.y < 0.5) col = cell.x < 0.5 ? 3.0 : (hc < 0.35 ? 1.0 : col);
        }
        else col = sd < 0.5 ? 0.0 : (sd < 0.8 ? 2.0 : 1.0);   // concrete panels: a ribbon of windows, a tall window, plain
        if (cell.y < 0.5) {
          if (shopF && row < 4.5) col = 3.0;
          else if (timber && hc > 0.86) col = 3.0;
          else if (indus && hc > 0.8) col = 3.0;
        }
        vec2 sc = vec2(1.0);
        // a blank wall: the plain cell of a material laid as it is; a style with no plain cell takes a strip of wall
        if (blank && row > 4.5) col = timber ? 2.0 : (indus ? 1.0 : 0.0);
        else if (blank) { col = 0.0; f.x = 0.04 + fract(vCellUv.x * 4.0) * 0.12; sc.x = 0.48; }
        // the windows stand back in the wall (src/render/wall-grain.js): from here on f is the point of the frame, the glass or
        // the jamb seen through this one, q the same in metres along the wall and up it
        bool wall = row < 11.5, brick = (row > 0.5 && row < 2.5) || (row > 10.5 && wall) || (row > 5.5 && row < 6.5 && col > 1.5 && col < 2.5);
        vec2 q = vec2(vWx, vWy), un = unitOf(dX, dY), am = abs(un), sg = vec2(sign(un.x), 1.0); vec4 op = vec4(0.0);
        if (wall && !blank) {
          vec4 wr = uWin[(int(row) * 4 + int(col)) * 2 + (f.x > 0.5 ? 1 : 0)];
          float deep = floor(wr.x) * 0.01, kind = floor(wr.y), fade = 1.0 - smoothstep(0.05, 0.09, wPx);
          if (deep > 0.0) {
            op = vec4(fract(wr.xy), wr.zw); if (kind > 1.5) op.xz = vec2(-9.0, 10.0); op *= am.xyxy;
            if (fade > 0.0) {
              wE.xy *= sg; wL.xy *= sg; vec2 p0 = f * am, p1 = recess(p0, op, kind > 0.5 && kind < 1.5, deep * fade); wE.xy *= sg; wL.xy *= sg; rN *= sg; rSky = mix(1.0, rSky, fade);
              f = p1 / am; if (kind > 1.5) f.x = fract(f.x); p1 = (p1 - p0) * sg; q += p1 - rN * rIn * rJamb;
              brkP += vec3(-brkN.z, 0.0, brkN.x) * p1.x + vec3(0.0, p1.y, 0.0);
            }
          }
        }
        const vec2 AT = vec2(0.25, 1.0 / ${ATLAS_ROWS}.0);
        vec2 auv = (vec2(col, ${ATLAS_ROWS - 1}.0 - row) + clamp(f, 0.003, 0.997)) * AT;
        vec2 gx = dX * sc * AT, gy = dY * sc * AT;
        vec3 open = vec3(1.0);
        if (row > 19.5) open = openAt(row - 20.0, inf.z, vCellUv, dX, dY, normalize(vNormal), -vViewPosition, auv, gx, gy);
        else if (row > 11.5) plinthAt(row, vCellUv, dX, dY, sd, auv, gx, gy);
        vec3 tcol = pow(ATLAS(uFac, vec3(auv, 0.0), gx, gy).rgb, vec3(2.2));
        vec4 fm = ATLAS(uFac, vec3(auv, 1.0), gx, gy);
        if (rJamb > 0.0) {   // a jamb: of the wall itself; of a timber house, a painted board; below, the sill
          bool sill = rN.y > 0.5; tcol = mix(tcol, vec3(sill ? 0.5 : timber ? 0.78 : ${linGrey(BRICK_GREY)}), rJamb); fm = mix(fm, vec4(sill || timber ? 0.0 : 1.0, 0.0, 0.0, 1.0), rJamb);
        }
        // a home's window near the eye: no glass, the room behind it is drawn (src/buildings/house-draw.js, within its NEAR)
        if (openG && fm.g > 0.5 && distance(vBrkP, cameraPosition) < ${OPEN_R}.0) discard;
        fm.g *= open.x * open.y;
        vec4 pb = mix(ATLAS(uFac, vec3(auv, 2.0), gx, gy), vec4(0.9, 0.0, 0.5, 1.0), rJamb);   // R roughness, G metalness, B height, A occlusion (src/render/facade-atlas.mjs)
        if (fm.g > 0.02 && uBrk.z > 0.0) brokenLook(brokenGlass(brkP, brkN, brkFw), tcol, fm, pb);   // a pane shot or blown out (src/render/broken-glass.js)
        float hc2 = h12(cell * 1.7 + sd * 31.0 + 3.0);
        tcol = mix(tcol, tcol * (0.7 + 0.6 * hc2) + vec3(0.02, 0.015, 0.0) * step(0.7, hc2), fm.g);
        diffuseColor.rgb = tcol * mix(vec3(1.0), vTint, fm.r);
        if (brick) {   // the atlas tells only how light or dark it is here (BRICK_GREY: as the masonry)
          float white = row > 10.5 ? step(vTint.r, 2.0 * vTint.b) : step(1.5, row), k = smoothstep(0.5, 0.9, fm.r), sun = rSun; vec3 m = brickTone(vTint, white);
          if (k > 0.0) {
            vec2 l = vec2(f.x * am.x - 0.5 * (op.x + op.z), f.y * am.y - op.w), hw = vec2(0.5 * (op.z - op.x), 0.0); bool head = op.w > 0.0 && rJamb < 0.5 && hw.x < 4.0;
            if (white > 0.5 && head && l.y > 0.0 && l.y < 0.14 && abs(l.x) < hw.x + 0.13) m = vec3(0.36, 0.35, 0.325);   // a concrete lintel
            else if (!(white < 0.5 && head && fan(m, l, hw.x, q, wDx, wDy))) bricks(m, q, wDx, wDy, white);
            diffuseColor.rgb = mix(diffuseColor.rgb, m * tcol.g / ${linGrey(BRICK_GREY)}, k); wSlope *= k; rSun = mix(sun, rSun, k);
          }
        } else if (wall) {   // render, concrete, blocks; the grain of the boards
          vec2 g = vec2(1.0, 0.0), id = vec2(0.0);
          if (timber) { id.y = floor(f.y * (row < 6.0 ? 16.0 : 10.0)); g = fibres(q + h12(id + sd) * vec2(7.3, 3.1), wDx, wDy, 0.5, false); }
          else if (shed) { if (row > 7.5) { id.x = floor(f.x * 16.0); g = fibres(q.yx + h12(id + sd) * vec2(7.3, 3.1), wDx.yx, wDy.yx, 0.6, true); } else g = plaster(q, wDx, wDy, 0.8); }
          else if (!indus || row > 9.5) g = plaster(q, wDx, wDy, row > 2.5 ? 0.45 : 0.75);   // the panels and the new render are smoother than the old plaster
          float k = (1.0 - fm.g) * mix(0.16 * (1.0 - step(0.05, pb.g)), 1.0, fm.r); diffuseColor.rgb *= mix(1.0, g.x, k) * (1.0 + g.y * k * vec3(0.3, 0.0, -0.3)); wSlope *= k;
        }
        if (row > 15.5 && row < 17.5) { vec3 m = brickTone(vTint, row - 16.0); bricks(m, q, wDx, wDy, row - 16.0); diffuseColor.rgb = m * tcol.g / ${linGrey(BRICK_GREY)}; }   // a plinth of bricks (PLINTH, src/render/plinth-glsl.js)
        if (row > 19.5) {
          diffuseColor.rgb = mix(vTint * 0.78, mix(vTint * 0.7, diffuseColor.rgb, open.y) * open.z, open.x);
          pb = mix(vec4(0.92, 0.0, 0.5, 1.0), pb, open.x * open.y);
        } else if (row > 11.5) {
          diffuseColor.rgb = plinthLook(diffuseColor.rgb, row, vCellUv, vWy, sd, max(length(dX), length(dY))) * mix(0.85, 1.0, smoothstep(0.0, 0.5, vWy));
        } else {
        // weathered patches and rain streaks on the wall (bays ≈ 3.4 m, storeys ≈ 3 m), not on the glass
        diffuseColor.rgb = mix(diffuseColor.rgb, wallWear(diffuseColor.rgb, vCellUv * vec2(3.4, 3.0), sd, length(vec2(dX.x, dY.x)) * 3.4), fm.r * (1.0 - fm.g));
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 2.4, vWy));
        }
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(pb.r, 0.06, fm.g);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pb.g * (1.0 - fm.g);')
        // the glass: the sky, the city cubes where they reach, the houses round the eye, the mirror of the wall in view;
        // each sash of a window turned its own way, a shop window never open (src/render/mirror.js)
        .replace('#include <lights_fragment_maps>', glassLights('fm.g', 'paneTilt(cell + sd * 97.0 + vec2(step(0.5, f.x) * 0.5, 0.0), col > 2.5 ? 0.0 : 1.0) + brkTilt'))
        .replace('#include <lights_fragment_begin>', () => wallSun(THREE.ShaderChunk.lights_fragment_begin))
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {   // the baked tangent-space normal map (Sobel of the PBR height + the micro-grain of the material, see
            // bakeNormals): one fetch, laid on a tangent frame taken from the wall's uv; none on glass, fading out
            // with distance (the mip chain flattens the grain on its own as well)
          vec3 nm = ATLAS(uFac, vec3(auv, 3.0), gx, gy).rgb * 2.0 - 1.0;
          vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp); vec2 du1 = dFdx(vCellUv), du2 = dFdy(vCellUv);
          vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1);
          vec3 tT = p2 * du1.x + p1 * du2.x, tB = p2 * du1.y + p1 * du2.y;
          float im = inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12));
          float bw = (1.0 - step(0.1, fm.g)) * (blank && row < 4.5 ? 0.0 : 1.0) * open.x * open.y * (1.0 - smoothstep(15.0, 80.0, length(vViewPosition)));
          normal = normalize(normal + (nm.x * tT + nm.y * tB) * im * bw);
          ${WALL_NORMAL}
        }`).replace('#include <emissivemap_fragment>', `
        // the evening reads in columns and floors, not random cells: a column with the curtains drawn stays dark,
        // a floor gone to bed dims, the stairwell column of some houses is lit whole; uLit is the share of lit windows
        // of the time of day (it was set but never used).
        float hcol = h12(vec2(cell.x, 0.0) + sd * 57.0 + 11.0);
        float hfl = h12(vec2(0.0, cell.y) + sd * 71.0 + 23.0);
        float hw = h12(cell + sd * 13.1 + 5.0);
        float p = uLit * (hcol < 0.18 ? 0.12 : 1.0) * (hfl < 0.14 ? 0.25 : 1.0) * (shed ? 0.1 : 1.0);   // a shed or a garage is seldom lit
        float stair = step(0.86, hcol) * (shed ? 0.0 : 1.0);
        float lit = max(smoothstep(1.0 - p, 1.025 - p, hw), stair);
        float tone = h12(cell + sd * 41.0 + 17.0);
        float shade = roomShade(vCellUv.x * 3.4, f.y, (abs(dX.x) + abs(dY.x)) * 3.4, fract(hw + tone));
        vec3 lamp = mix(roomLight(hc2, tone), vec3(0.48, 0.49, 0.46), stair);
        vec3 emit = lamp * shade * lit;
        emit += vec3(0.12, 0.08, 0.05) * smoothstep(1.0 - p - 0.1, 1.0 - p, hw) * (1.0 - lit);
        // a rare television behind the curtain of a dark room: a faint cold glow breathing slowly and smoothly, each
        // window on its own phase. (the old hard 2.5 Hz hash steps on 6% of ALL cells, lit or dark, peaked above the
        // bloom threshold and read as TV static with pulsing halos across whole facades)
        float tv = step(0.985, hc2) * (1.0 - lit);
        float ft = uTime * 0.5 + cell.x * 1.7 + cell.y * 2.3;
        float f0 = h12(vec2(floor(ft), cell.x * 3.1 + cell.y * 7.7) + sd);
        float f1 = h12(vec2(floor(ft) + 1.0, cell.x * 3.1 + cell.y * 7.7) + sd);
        float flick = 0.8 + 0.25 * mix(f0, f1, smoothstep(0.0, 1.0, fract(ft)));
        emit += vec3(0.5, 0.66, 0.95) * tv * flick * 0.2;
        totalEmissiveRadiance += (fm.g + brkRoom) * uNight * emit;   // the room is lit behind a hole in its window too
      `).replace('#include <aomap_fragment>', `
        float aoF = mix(1.0, pb.a, 0.9) * rSky;   // the crevices baked from the height take less indirect light, and so does the depth of a window
        reflectedLight.indirectDiffuse *= aoF;
        // the sun on a pane lights the room behind it, not the glass: a sunlit window is hardly lighter than one in the
        // shade, and what it mirrors reads over the room (the colour of the glass in the atlas is that room)
        reflectedLight.directDiffuse *= 1.0 - 0.7 * fm.g;
#if defined( USE_ENVMAP ) && defined( STANDARD )
        float dotNVao = saturate( dot( geometryNormal, geometryViewDir ) );
        reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNVao, aoF, material.roughness );
#endif
      `);
  });
  m.userData.overGround = true;   // OWN_Y (src/render/world-space.js)
  m.extensions = { derivatives: true }; return m;
}
/* The pieces of each tile of the roof atlas (src/render/roof-atlas.mjs): how many across its 3 m along the eave and up
   the slope, and the stagger — half a piece every other row, or (negative) every other column. roofCell gives the
   piece a point lies in, numbered over the whole roof, so every sheet, panel, tile and tab gets a shade of its own
   and the 3 m repeat of the atlas never shows as a grid. The wooden shingles are uneven in the atlas itself. */
const ROOF_GLSL = `
vec3 roofCells(float mt) {
  if (mt < 0.5) return vec3(3.0, 1.0, 0.0);    // concrete slabs a metre wide
  if (mt < 1.5) return vec3(3.0, 2.0, 0.0);    // slate sheets 1 × 1.5 m
  if (mt < 2.5) return vec3(4.0, 3.0, -0.5);   // metal panels, the cross seams staggered
  if (mt < 3.5) return vec3(12.0, 9.0, 0.0);   // clay pantiles
  if (mt < 4.5) return vec3(9.0, 22.0, 0.5);   // shingle tabs
  if (mt < 5.5) return vec3(3.0, 1.0, 0.0);    // rolls a metre wide
  if (mt < 6.5) return vec3(4.0, 2.0, 0.0);    // panes
  return vec3(0.0);
}
vec2 roofCell(vec2 uv, vec3 c) {
  if (c.x < 0.5) return vec2(0.0);
  vec2 p = uv * c.xy;
  if (c.z > 0.0) { float r = floor(p.y); return vec2(floor(p.x + c.z * mod(r, 2.0)), r); }
  float k = floor(p.x); return vec2(k, floor(p.y - c.z * mod(k, 2.0)));
}
`;
/* The roofs: the atlas of the materials (colour, occlusion, where the weather takes hold; normal and roughness: see
   roof-atlas.mjs) in the building's tint, every piece shaded its own way, and the weather of each material on top —
   smooth fields in metres (rm), seeded per building (sd), nothing on a grid:
   – big lighter and darker patches and water marks on every roof, and on a slope rain streaks running down it;
   – moss in the troughs, laps and gaps of the old slate, clay and wooden roofs, more on a slope facing north (the
     world z points south), and lichen on the slate and the concrete: small spots near, an even pale cast far off;
   – rust along the seams of painted metal; galvanised (a grey tint) is a dull metal, painted sheet is not;
   – on the roll roofing of the flat roofs darker, smoother patches of repairs and the silt of dried puddles with a
     darker tide line at the rim.
   The relief: the normal map in a tangent frame taken from the roof's uv (x along the eave, y up the slope), fading
   out past 250 m where the mip chain has flattened it anyway, and under moss; a touch screen and the built-in Intel
   graphics (LITE, src/render/device.js) skip it.
   The occlusion of the crevices dims the light of the sky and, by half, the sun's. */
function roofMaterial() {
  const m = std({ roughness: 0.85, metalness: 0 }, 'roof', s => {
    s.uniforms.uAtlas = { value: STATE.roofTex }; s.uniforms.uRoofN = { value: STATE.roofNrm };
    s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCellUv = aUv; vInfo = aInfo; vTint = pow(aTint, vec3(2.2));');
    s.fragmentShader = 'uniform sampler2D uAtlas; uniform sampler2D uRoofN;\nvarying vec2 vCellUv; varying vec3 vInfo; varying vec3 vTint;\n' + SAMPLE_GLSL + WEAR_GLSL + ROOF_GLSL +
      s.fragmentShader.replace('#include <map_fragment>', `
        vec2 dX = dFdx(vCellUv), dY = dFdy(vCellUv);
        vec3 inf = floor(vInfo + 0.5);   // interpolated constants drift by an ulp: 3.9999 would take another tile
        float mt = inf.x, sd = inf.y; vec2 f = fract(vCellUv);
        vec2 auv = (vec2(mod(mt, 4.0), 1.0 - floor(mt / 4.0)) + clamp(f, 0.002, 0.998)) * vec2(0.25, 0.5);
        vec2 gx = dX * vec2(0.25, 0.5), gy = dY * vec2(0.25, 0.5);
        vec4 ra = ATLAS(uAtlas, auv, gx, gy);    // R albedo, G occlusion, B where the weather takes hold
        vec4 rn = ATLAS(uRoofN, auv, gx, gy);    // RG normal, B roughness
        float aoR = ra.g, wk = ra.b, rough = rn.b, metal = 0.0;
        vec3 tint = vTint;
        vec2 rm = vCellUv * 3.0;
        float pxm = max(length(dX), length(dY)) * 3.0;   // the size of a pixel on the roof, in metres
        vec3 wN = inverseTransformDirection(normalize(vNormal), viewMatrix);
        float slope = smoothstep(0.03, 0.15, 1.0 - wN.y), north = clamp(-wN.z * 2.5, 0.0, 1.0) * slope;
        bool isSlate = abs(mt - 1.0) < 0.5, isMetal = abs(mt - 2.0) < 0.5, isClay = abs(mt - 3.0) < 0.5;
        bool isRoll = abs(mt - 5.0) < 0.5, isWood = mt > 6.5, isConc = mt < 0.5;
        // every piece its own shade: sheets of different years, tiles of different firings, blended shingle tabs
        vec2 cl = roofCell(vCellUv, roofCells(mt));
        float hp = h12(cl + sd * 0.41 + mt * 7.0), hq = h12(cl * 1.37 + sd * 0.17 + 5.0);
        float pv = isClay ? 0.26 : abs(mt - 4.0) < 0.5 ? 0.2 : isSlate ? 0.14 : isMetal ? 0.06 : 0.08;
        tint *= 1.0 + (hp - 0.5) * pv;
        if (isClay) tint = mix(tint, tint * vec3(1.12, 0.92, 0.8), hq * 0.5) * (hp > 0.95 ? 1.18 : 1.0);   // browner or brighter, a new one here and there
        if (isSlate) tint *= mix(vec3(1.0), hq < 0.5 ? vec3(0.97, 1.0, 0.96) : vec3(1.03, 1.0, 0.95), abs(hq - 0.5) * 0.6) * (hp > 0.94 ? 1.12 : 1.0);
        vec3 col = pow(ra.r, 2.2) * tint * mix(1.0, aoR, 0.5);
        // the big patches and water marks of every roof (as before), and the streaks of rain down a slope
        float rb = wvn(rm * 0.06 + sd * 0.37) * 0.6 + wvn(rm * 0.19 + sd * 0.11 + 7.0) * 0.4;
        float stn = smoothstep(0.58, 0.88, wvn(rm * 0.33 + sd * 0.53 + 3.0));
        col *= (0.88 + 0.24 * rb) * (1.0 - 0.14 * stn);
        float near = clamp(1.6 - pxm * 5.0, 0.0, 1.0);   // a streak a third of a metre wide is gone at ≈ 0.3 m a pixel
        float streak = smoothstep(0.55, 0.95, wvn(vec2(rm.x * 3.2 + sd * 13.0, rm.y * 0.14 + sd * 5.0)));
        col *= 1.0 - (0.15 * near + 0.05) * streak * slope * (0.4 + 0.6 * wk);
        // moss and lichen on the old roofs
        float gF = wvn(rm * 0.23 + sd * 0.71 + 11.0) * 0.65 + wvn(rm * 0.9 + sd * 0.3 + 2.0) * 0.35;
        float mossK = isSlate ? 0.85 : isClay ? 0.8 : isWood ? 1.0 : abs(mt - 4.0) < 0.5 ? 0.35 : isConc ? 0.3 : 0.0;
        float moss = smoothstep(0.42, 0.7, gF + wk * 0.38 + north * 0.24 - 0.22) * mossK;
        vec3 mossC = mix(vec3(0.035, 0.05, 0.015), vec3(0.09, 0.1, 0.03), smoothstep(0.3, 0.8, rb)) * (isWood ? vec3(1.2, 1.25, 1.1) : vec3(1.0));
        col = mix(col, mossC, moss * (0.35 + 0.4 * wk));
        if (isSlate || isConc) {   // round rosettes up to 20 cm on a jittered lattice of 25 cm, as dense as the growth field
          float lA = smoothstep(0.42, 0.75, gF) * (isSlate ? 0.4 : 0.3);
          vec2 lp = rm * 4.0 + sd * 0.13, lc0 = floor(lp), lfr = fract(lp);
          vec3 lh = vec3(h12(lc0 + 3.7), h12(lc0 * 1.31 + 9.1), h12(lc0 * 0.77 + 1.9));
          float lr = 0.1 + 0.28 * lh.z, ld = length(lfr - (lr + (1.0 - 2.0 * lr) * lh.xy)) / lr;
          ld *= 0.7 + 0.6 * wvn(rm * 22.0 + lc0 * 3.3);   // a ragged rim, thinner and thicker
          float spots = (1.0 - smoothstep(0.55, 1.0, ld)) * step(h12(lc0 * 2.13 + 4.4), lA) * (0.35 + 0.65 * h12(lc0 * 0.61 + 8.2));
          vec3 lc = h12(lc0 * 5.1 + 2.0) > 0.94 ? vec3(0.34, 0.2, 0.06) : vec3(0.27, 0.28, 0.21);   // pale grey-green, now and then orange
          col = mix(col, lc, mix(lA * 0.04, spots * 0.5, clamp(1.6 - pxm * 9.0, 0.0, 1.0)));
        }
        // metal: rust along the seams of painted sheet; galvanised (a grey tint) is a dull metal
        if (isMetal) {
          float sat = (max(tint.r, max(tint.g, tint.b)) - min(tint.r, min(tint.g, tint.b))) / max(max(tint.r, max(tint.g, tint.b)), 1e-3);
          float galv = 1.0 - smoothstep(0.08, 0.3, sat);
          float rust = smoothstep(0.55, 0.8, wvn(rm * 0.7 + sd * 0.9 + 4.0) * 0.55 + wk * 0.45 + streak * 0.15 * slope) * (0.45 + 0.55 * smoothstep(0.3, 0.7, rb));
          metal = galv * 0.55 * (1.0 - rust); rough = mix(mix(rough, 0.36, galv), 0.86, rust);
          col = mix(col, mix(vec3(0.16, 0.055, 0.02), vec3(0.3, 0.12, 0.045), hq), rust * 0.85);
        }
        // roll roofing: repairs and dried puddles (on the flat, not on a slope)
        if (isRoll) {
          float onFlat = 1.0 - slope;
          float pf = wvn(rm * 0.16 + sd * 0.9 + 21.0) + (wvn(rm * 1.3 + sd) - 0.5) * 0.12;
          float rep = smoothstep(0.66, 0.672, pf);
          col = mix(col, col * 0.6, rep); rough = mix(rough, 0.72, rep);
          float pd = wvn(rm * 0.17 + sd * 0.37 + 31.0) + (wvn(rm * 1.1 + sd * 1.7) - 0.5) * 0.08;
          float silt = smoothstep(0.73, 0.76, pd) * onFlat, rim = smoothstep(0.72, 0.73, pd) * (1.0 - smoothstep(0.73, 0.742, pd)) * onFlat;
          col = mix(col, vec3(dot(col, vec3(0.333)) * 1.15 + 0.012), silt * 0.32);
          col *= 1.0 - 0.3 * rim * clamp(1.5 - pxm * 6.0, 0.0, 1.0);
        }
        rough = mix(rough, 0.95, moss);
        diffuseColor.rgb = col;
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#if ${LITE ? 0 : 1}
        {   // the relief of the atlas laid on a tangent frame taken from the roof's uv (as the facades do)
          vec3 nm; nm.xy = rn.xy * 2.0 - 1.0;
          nm.xy *= (1.0 - smoothstep(60.0, 250.0, length(vViewPosition))) * (1.0 - 0.6 * moss);
          nm.z = sqrt(max(0.0, 1.0 - dot(nm.xy, nm.xy)));
          vec3 pp = -vViewPosition, dp1 = dFdx(pp), dp2 = dFdy(pp);
          vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1);
          vec3 tT = p2 * dX.x + p1 * dY.x, tB = p2 * dX.y + p1 * dY.y;
          float im = inversesqrt(max(max(dot(tT, tT), dot(tB, tB)), 1e-12));
          normal = normalize(tT * (nm.x * im) + tB * (nm.y * im) + normal * nm.z);
        }
#endif`).replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= aoR;
#if defined( USE_ENVMAP ) && defined( STANDARD )
        float dotNVao = saturate( dot( geometryNormal, geometryViewDir ) );
        reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNVao, aoR, material.roughness );
#endif
      `);
  });
  m.extensions = { derivatives: true }; return m;
}
const RELIEF = 0.05;   // depth of the ground relief in metres at colour amount 1
const NRM_K = 1.25;    // how strongly the scanned slopes of the asphalt, the pavers and the earth tilt the light
/* The soft edge of a ground that lies on another one: the rim round the areas of the map and the lawns of the parks
   (src/world/soft-edge.mjs), along the dirt tracks (src/world/streets.js) and the sand of the banks (src/world/shore.js). t runs across it from 0, where the ground is whole, to 1; where it ends in
   between is up to the noises of the world: bays and tongues as long as the rim is wide a few times over (s metres), and
   tufts of half a metre that thin out, no line. A vertex brings t as a byte, 0…EDGE_MAX; what lies above is no edge at
   all — the stray value of a mesh that brings none (as with aGrp, below). */
const SOFT = { land: 6, dirt: 0.9, 'park-lawn': 6, 'dubrovin-lawn-base': 6, 'shore-sand': 2, 'fort-verge': 6 };   // SOFT: s by the key of the material
const EDGE_VERT = 'aEdge * 255.0 > 200.5 ? 0.0 : aEdge * 1.275';
const EDGE_GLSL = `
float softEdge(vec2 w, float t, float s, vec2 dx, vec2 dy) {
  if (t <= 0.0) return 1.0;
  float k = 1.0 / (12.0 * s); const mat2 R = mat2(0.829, 0.559, -0.559, 0.829) * 0.09;
  vec4 a = textureGrad(uMacro, w * k + 0.43, dx * k, dy * k), b = textureGrad(uMacro, R * w + 0.17, R * dx, R * dy);
  float line = 0.2 + 0.6 * mStr(mStr(a.r, a.b, 0.35), b.g, 0.2);
  return max(smoothstep(0.0, 1.0, 0.5 + (line - t) * 2.8 + (b.b - 0.5) * 1.3) * smoothstep(1.0, 0.8, t), 1.0 - t * 8.0);
}
`;
/* The macro field of the ground: one colour per area and a photograph of a few metres made every lawn, yard and forest
   one even green, the same from the eye and from the air. A field of tileable noise in world metres (macroTex, src/render/textures.js:
   four even-spread channels, read at three scales turned against each other so nothing repeats within a kilometre)
   now varies the ground the way each kind of it varies (grp):
   0 grass — dry straw-coloured stretches over tens of metres, deep green damp ones, brighter and darker clumps, a few
     bare spots of earth; 3 a yard — the same, drier, with more trodden earth; 1 forest floor — needles and leaves over
     moss; 2 fields and allotments — crops, stubble and ploughed earth in big patches; 4 industrial ground — gravel,
     oily earth, weeds; 5 sand — damp hollows; 6 a pitch — hardly anything; 7 asphalt — older lighter and newer darker
     stretches; 8 paving — weathered patches; 9 earth and gravel.
   The earth that shows through takes the luminance of the colour it replaces, so the time of day and the tint of the
   area hold. The field is smooth and organic (no grid, no tiles); a touch screen and the built-in Intel graphics (LITE)
   skip the widest scale (2 reads, not 3).
   The land of the city brings its kind per vertex (aGrp, src/world/ground.js); other materials by their key (macroOf). */
const MACRO_GLSL = `
uniform sampler2D uMacro;
// two even-spread noises mixed (w: the share of b), stretched back to about the spread of one: a mix of two is narrower
// and its thresholds would rarely be crossed
float mStr(float a, float b, float w) { return clamp((mix(a, b, w) - 0.5) * inversesqrt(w * w + (1.0 - w) * (1.0 - w)) + 0.5, 0.0, 1.0); }
float mGreen = 1.0;   // of groundMacro: the share of the ground that is overgrown (src/world/grass.js grows its blades by it)
float mOld = 0.3;   // the asphalt: how old the stretch is (its cracks show by it)
${EDGE_GLSL}vec3 groundMacro(vec3 c, vec2 w, float grp, float dt, float bareScale) {
  vec4 s1 = texture2D(uMacro, w * 0.00288);
  vec4 s2 = texture2D(uMacro, mat2(0.866, 0.5, -0.5, 0.866) * w * 0.0103 + 0.31);
#if ${LITE ? 0 : 1}
  vec4 s3 = texture2D(uMacro, mat2(0.342, 0.94, -0.94, 0.342) * w * 0.00076 + 0.7);
  float big = mStr(s1.r, s3.g, 0.45);
#else
  float big = s1.r;
#endif
  float mid = mStr(s1.g, s2.r, 0.5), small = mStr(s1.b, s2.g, 0.6), fine = mStr(s2.b, s2.a, 0.4);
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 soil = vec3(1.3, 0.98, 0.68) * L * mix(1.0, dt, 0.7);
  if (grp < 0.5 || (grp > 2.5 && grp < 3.5)) {
    float yard = step(2.5, grp);
    float dry = max(smoothstep(0.5, 0.9, mStr(big, small, 0.25)), 0.6 * smoothstep(0.62, 0.9, small));
    float lush = smoothstep(0.55, 0.92, 1.0 - mStr(big, mid, 0.4));
    c *= mix(vec3(1.0), vec3(1.36, 1.14, 0.56), dry * (0.8 + 0.2 * yard));
    c *= mix(vec3(1.0), vec3(0.74, 0.96, 0.66), lush * 0.85);
    c *= mix(vec3(1.06, 1.03, 0.86), vec3(0.94, 0.98, 1.1), mid);   // yellower and bluer greens, clump by clump
    c *= (0.8 + 0.4 * mid) * (0.86 + 0.28 * fine);
    float bare = bareScale * smoothstep(0.87 - 0.12 * yard, 0.96 - 0.09 * yard, mStr(small, fine, 0.45));
    c = mix(c, soil, bare * (0.6 + 0.3 * yard)); mGreen = 1.0 - bare;
  } else if (grp < 1.5) {
    float litter = smoothstep(0.35, 0.8, mStr(mid, fine, 0.4));
    c = mix(c * vec3(0.82, 1.03, 0.76), vec3(1.5, 1.05, 0.6) * L * mix(1.0, dt, 0.6), litter * 0.8); mGreen = 1.0 - 0.8 * litter;
    c *= 0.78 + 0.4 * big;
  } else if (grp < 2.5) {
    float st = smoothstep(0.35, 0.7, big), pl = smoothstep(0.6, 0.8, mid);
    c = mix(c * vec3(0.78, 1.06, 0.66), c * vec3(1.28, 1.1, 0.72), st);
    c = mix(c, soil * 0.85, pl * 0.75); mGreen = 1.0 - pl;
    c *= 0.86 + 0.28 * small;
  } else if (grp < 4.5) {
    float weed = smoothstep(0.55, 0.85, mStr(mid, small, 0.4)), oil = smoothstep(0.78, 0.94, mStr(small, fine, 0.5));
    c *= 0.84 + 0.32 * big;
    c = mix(c, vec3(0.72, 1.18, 0.46) * L, weed * 0.65); mGreen = weed;
    c *= 1.0 - 0.35 * oil;
  } else if (grp < 5.5) {
    c *= (0.86 + 0.26 * mid) * (1.0 - 0.18 * smoothstep(0.75, 0.92, small));
  } else if (grp < 6.5) {
    c *= 0.95 + 0.1 * small;
  } else if (grp < 7.5) {
    float pale = mStr(big, mid, 0.5); mOld = smoothstep(0.45, 0.85, pale);
    c *= (0.88 + 0.24 * pale) * (0.96 + 0.08 * fine);
  } else if (grp < 8.5) {
    c *= (0.88 + 0.22 * mid) * (1.0 - 0.12 * smoothstep(0.7, 0.92, small));
  } else {
    c *= (0.84 + 0.32 * mid) * (0.94 + 0.12 * fine);
  }
  return c;
}
`;
// the kind of ground of a material key (the land of the city: per vertex, vGrp); -1: no macro field (the markings)
const macroOf = key => key === 'land' ? 'vGrp' : /^fort/.test(key) ? -1 : /pitch/.test(key) ? 6 : /lawn|base/.test(key) ? 0 : /asph|deck/.test(key) ? 7
  : /pave|esplanade/.test(key) ? 8 : /sand/.test(key) ? 5 : /dirt|ground|track|ballast/.test(key) ? 9 : -1;
/* The ground is dry and matte: the grain of the detail varies the roughness slightly, nothing more. The damp asphalt
   patches that mirrored the lamps and the sky are gone — at eye level their sheen shimmered and hid the far players.
   Wet it is only beyond the wall of the storm, where it rains (src/render/wet.js). */
/* The map of the grass round the eye (src/world/grass.js draws it): tGrassC — the colour of the ground and the height of its
   grass, tGrassP — the height of the drawn ground, how dense the grass is, how wild; uGrassM — the eye from the middle of
   the map (x, z), 1 / its side, the zero of its heights from the eye; uGrassL — full density out to, the end of the grass,
   the least width of a blade at 1 m, the density. Under the blades the ground is in their shade (GRASS_SHADE): seen from
   above, near the eye, it shows between them. */
const GRASS_U = { tGrassC: { value: null }, tGrassP: { value: null }, uGrassM: { value: new THREE.Vector4() }, uGrassL: { value: new THREE.Vector4(0, 1, 0, 1) } };
// In the park's tended turf a dry patch still has grass, in the lawns of the city less of it. Keep its roots and ground colour in step.
const bareScale = key => /^dubrovin/.test(key) ? 0.44 : /^(land|base|park-lawn)$/.test(key) ? 0.7 : 1;
const GRASS_KEYS = /^(land|base|park-lawn|dubrovin-lawn|dubrovin-lawn-base|spw-lawn|fort-lawn|fort-verge)$/, GRASS_SHADE = `
      float gNear = length(vViewPosition) / max(uGrassL.x, 1e-3);
      if (gNear < 4.0) {
        vec2 gUv = 0.5 + (vWxz - cameraPosition.xz + uGrassM.xy) * vec2(uGrassM.z, -uGrassM.z);
        diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.02, 0.3, textureLod(tGrassC, gUv, 0.0).a) * textureLod(tGrassP, gUv, 0.0).y * (1.0 - smoothstep(0.8, 3.0, gNear));
      }`;
/* What a ground is made of near the eye. The asphalt, the pavers and the earth (tex.userData.hard, detailTex in
   src/render/textures.js) take their grain at its true size from the array of src/render/grain.js, with the slopes
   of the scan; the grass and the rest take their photograph (tex) and the bump guessed from its grey. The land of the city
   is all of them: its kind of ground comes with the vertex (vGrp). dt: how bright the grain is against its mean, dN: its
   slope in the world plane. */
const HARD_GLSL = {
  // K: how much of the grain the ground takes
  asph: K => `{ vec4 g = asphaltGrain(vWxz, gdx, gdy); dt = g.z; dN = g.xy * ${K}; diffuseColor.rgb *= mix(vec3(1.0), g.z * (1.0 + g.w * vec3(0.5, 0.0, -0.5)), ${K}); }`,
  earth: K => `{ vec4 g = earthGrain(vWxz, gdx, gdy); dt = g.z; dN = g.xy * ${K}; diffuseColor.rgb *= mix(vec3(1.0), g.z * (1.0 + g.w * vec3(0.5, 0.0, -0.5)), ${K}); }`,
  /* The paint of the markings: a film over the stones of the asphalt, grey with dust. It goes first from the tops of the
     stones and along the cracks, more on the old stretches, and the street shows through (blended: groundMaterial) */
  paint: () => `{ vec4 g = asphaltGrain(vWxz, gdx, gdy), a = texture2D(uMacro, vWxz * 0.043 + 0.21), b = texture2D(uMacro, vWxz * 0.31); dN = g.xy * 0.6;
        float worn = smoothstep(0.15, 0.95, mStr(a.r, b.g, 0.5)), near = 1.0 - smoothstep(0.012, 0.03, pixelOf(gdx, gdy)), top = smoothstep(1.2, 1.5, g.z + 0.7 * worn - 0.2);
        diffuseColor.rgb *= vec3(0.62, 0.61, 0.585) * (0.9 + 0.2 * b.b) * mix(1.0, 0.75 + 0.25 * g.z, near);
        diffuseColor.a = 1.0 - max(mix(0.04 + 0.42 * worn, top * 0.92, near), 0.8 * (1.0 - gCrack)); }`,
  // q: where the point lies in the pattern of the paving, k: the pattern
  pave: (q, k) => `{ vec2 q = ${q}, qx = dFdx(q), qy = dFdy(q); vec4 a = texture2D(uMacro, vWxz * 0.021 + 0.13), b = texture2D(uMacro, vWxz * 0.19);
        vec3 n = pavers(diffuseColor.rgb, q, ${k}, qx, qy, smoothstep(0.62, 0.85, mStr(b.b, a.b, 0.45))); dt = n.z; dN = pvTurn(n.xy, qx, qy, gdx, gdy);
        diffuseColor.rgb *= mix(1.0, streetWear(vWxz.yx + 1.7, gdx.yx, gdy.yx).x, 0.7); }`
};
/* extra: GLSL that may change diffuseColor at the world point vWxz. own: a ground with a shape and normals of its own
   (the works of the fortress, src/fortress/ground.js), which writes depth like any solid: { uniforms, attrs: its own vertex
   attributes, vert: GLSL that takes them into vars, the varyings; pars: what extra needs declared (after uDetail) };
   sheet: it lies flat on the ground after all, like the rest; over: blended over what lies under it by diffuseColor.a.
   rise: how high over the ground it lies, metres (the slabs of the sidewalks; asphalt and pavers only): the grounds write no
   depth, and the shade passes ask the alpha of the frame, 1 + rise, where the surface is (HALF_FRAG, src/render/post.js) */
function groundMaterial(tex, scale, amt, key, extra = '', own = null, rise = 0) {
  const hard = tex.userData.hard || '', land = key === 'land', turf = turfOf(key), grain = hard || !!turf, field = hard === 'pave' || hard === 'paint';
  const pv = pavingOf(key), pave = pv < 0 ? '' : `\n      diffuseColor.rgb = fortPaving(diffuseColor.rgb, vWxz, length(vViewPosition), ${pv.toFixed(1)});${grain ? ' dN *= 1.0 - pvM;' : ''}`;   // the streets, squares and walks of the fortress
  const raised = hard === 'asph' || hard === 'pave', lawn = turf && !turf.over;
  const grp = macroOf(key), mac = grp === -1 ? '' : `\n      diffuseColor.rgb = groundMacro(diffuseColor.rgb, vWxz, ${typeof grp === 'number' ? grp.toFixed(1) : grp}, min(dt, 1.5), ${bareScale(key).toFixed(2)});`;
  // the land of the city brings its kind per vertex (0…9, normalised bytes); a mesh of it without one reads 0, grass —
  // and whatever else a stray generic attribute value says is taken for grass as well. Its normal is that of the
  // terrain, so the squares carry in theirs the direction their paving lies in (src/core/paving.js)
  const inn = land ? ['attribute float aGrp; varying float vGrp; varying vec2 vLay;\n', '\nvGrp = floor(aGrp * 255.0 + 0.5); if (vGrp > 9.5) vGrp = 0.0; vLay = normal.xz;', 'varying float vGrp; varying vec2 vLay;\n']
    : hard === 'pave' ? ['attribute vec3 aLay; varying vec3 vLay;\n', '\nvLay = aLay;', 'varying vec3 vLay;\n'] : ['', '', ''];
  // soft: it may run out over what lies under it (EDGE_GLSL); the width of the rim, metres
  const soft = SOFT[key] || 0;
  const wet = wetGround(key, !!(mac || field || soft));   // the puddles lie by the noise of uMacro
  if (soft) { inn[0] += 'attribute float aEdge; varying float vEdge;\n'; inn[1] += `\nvEdge = ${EDGE_VERT};`; inn[2] += 'varying float vEdge;\n'; }
  // holes: the slopes are open at the mouths of the tunnel by Vidzemes iela, by an alpha of 0 and blending, not
  // by a discard: many a video card gives up on passing over the covered points of a shader that has one, and this ground
  // is most of what lies covered (src/render/order.js)
  const grass = GRASS_KEYS.test(key), holes = !own && (key === 'base' || land), k = Math.min(1, amt * 2).toFixed(3), crack = `\n      diffuseColor.rgb *= mix(1.0, gCrack, 0.2 + 0.8 * mOld);`;
  // the photograph once: it was laid a second time, seven times as large, to hide its repeats. groundMacro hides them, and a
  // leaf of it a metre and a half long was a dark blot on the lawn
  const photo = `diffuseColor.rgb *= mix(1.0, dt, ${amt.toFixed(3)});`;
  const detail = '\n      vec2 gdx = dFdx(vWxz), gdy = dFdy(vWxz), dN = vec2(0.0);' + (soft ? `\n      float soft = softEdge(vWxz, vEdge, ${soft.toFixed(1)}, gdx, gdy); diffuseColor.a = soft;` : '') + (holes ? '\n      if (inMouth(vWxz)) diffuseColor.a = 0.0;' : '') + (hard ? '' : `\n      float dt = texture2D(uDetail, vWxz * ${scale.toFixed(4)}).r * 2.0;`) + (turf ? '\n      ' + turf.tone : '') + (land ? `
      if (vGrp > 6.5 && vGrp < 7.5) ${HARD_GLSL.asph('0.9')}
      else if (vGrp > 7.5 && vGrp < 8.5) { vec2 d = floor(vLay * 127.0 + 0.5); d = dot(d, d) < 1.0 ? vec2(1.0, 0.0) : normalize(d); ${HARD_GLSL.pave('vec2(dot(vWxz, d), dot(vWxz, vec2(-d.y, d.x)))', '1.0')} }
      else if (vGrp > 8.5 || vGrp > 3.5 && vGrp < 4.5) ${HARD_GLSL.earth('0.8')}
      else { ${photo} ${turf.close} }` : !hard ? '\n      ' + photo + (turf ? turf.close : '') : `
      float dt = 1.0; ${hard === 'pave' ? HARD_GLSL.pave('vLay.xy', 'floor(vLay.z + 0.5)') : HARD_GLSL[hard](k)}`);
  // bump from the photograph, where the ground is no lawn (that has the slopes of its turf): its grey is the height (RELIEF metres × colour amount). The slope comes from texture
  // differences along the world axes (the ground is flat), not from screen derivatives, so it is smooth; it fades out with
  // distance, and where it is gone it is not read (from the air that is all of the ground)
  const bump = `{
        float near = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition));
        if (near > 0.0) {
          float e = 1.5 / 512.0, k = ${(RELIEF * amt * 512 * scale / 3).toFixed(4)};
          vec2 q = vWxz * ${scale.toFixed(4)}, qx = gdx * ${scale.toFixed(4)}, qy = gdy * ${scale.toFixed(4)};
          float gx = textureGrad(uDetail, q + vec2(e, 0.0), qx, qy).r - textureGrad(uDetail, q - vec2(e, 0.0), qx, qy).r;
          float gz = textureGrad(uDetail, q + vec2(0.0, e), qx, qy).r - textureGrad(uDetail, q - vec2(0.0, e), qx, qy).r;
          vec3 slope = mat3(viewMatrix) * vec3(-gx, 0.0, -gz) * k * near${pave ? ' * (1.0 - pvM)' : ''};
          normal = normalize(normal + slope);
        }
      }`;
  if (turf) { inn[0] += turf.attrs; inn[1] += turf.vert; }
  if (grain) loadGrain();
  const m = std({ vertexColors: true, roughness: 0.96, metalness: 0, depthWrite: !!own && !own.sheet }, 'ground-' + key, s => {
    if (!hard) s.uniforms.uDetail = { value: tex }; if (grain) Object.assign(s.uniforms, GRAIN); if (mac || field || soft) s.uniforms.uMacro = { value: macroTex() }; if (pave) Object.assign(s.uniforms, PAVING); if (grass || turf) Object.assign(s.uniforms, GRASS_U); if (turf) Object.assign(s.uniforms, turf.uniforms); wetUniforms(s);
    if (own) Object.assign(s.uniforms, own.uniforms);
    if (raised) s.uniforms.uRise = { value: rise };
    s.vertexShader = SLOPE_ATTR + 'varying vec2 vWxz;\n' + inn[0] + (own ? own.attrs + own.vars : '') + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxz = (modelMatrix * vec4(transformed, 1.0)).xz;' + inn[1] + (own ? own.vert : ''));
    if (!own || own.sheet) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `
#ifdef TERR_BAKED
        vec3 objectNormal = vec3(aSlope.x, sqrt(max(0.0, 1.0 - dot(aSlope, aSlope))), aSlope.y);   // worked out once: src/world/bake.js
#else
        vec2 tW = (modelMatrix * vec4(position, 1.0)).xz;   // ground lies flat in its geometry: its normal is that of the terrain
        // the smooth slope of the height grid (terrSlope: its bilinear cells would light in facets), that of the 1 m
        // detail and the fine patches over 1.5 m: ditches, banks and embankments light as slopes (src/world/terrain.js)
        // the four samples in a loop: written out, terrFine (the detail and ten patches) was inlined four times, and
        // Direct3D took a second or more over each ground shader; in a loop it is compiled once (same samples, same sums)
        vec2 e1 = vec2(0.75, 0.0), sl = terrSlope(tW); float tf[4];
        for (int j = 0; j < 4; j++) tf[j] = terrFine(tW + (j == 0 ? -e1 : j == 1 ? e1 : j == 2 ? -e1.yx : e1.yx));
        float gX = -sl.x + (tf[0] - tf[1]) / 1.5;
        float gZ = -sl.y + (tf[2] - tf[3]) / 1.5;
        vec3 objectNormal = normalize(vec3(gX, 1.0, gZ));
#endif
`);
    s.fragmentShader = (hard ? '' : 'uniform sampler2D uDetail; ') + (raised ? 'uniform float uRise; ' : '') + 'varying vec2 vWxz;\n' + inn[2] + (own ? own.vars + own.pars : '') + SAMPLE_GLSL + (mac || field || soft ? MACRO_GLSL : '') + (grain ? GROUND_GLSL : '') + (grass || turf ? 'uniform sampler2D tGrassC; uniform sampler2D tGrassP; uniform vec4 uGrassM; uniform vec4 uGrassL;\n' : '') + (turf ? turf.pars : '') + (land || hard === 'pave' ? PAVERS_GLSL : '') + (pave ? PAVE_GLSL : '') + (holes ? MOUTH_GLSL + '\n' : '') + wet.pars +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>${detail}${extra}${mac}${mac && (land || hard === 'asph') ? crack : ''}${pave}${turf ? turf.ground : ''}${grass ? (turf ? GRASS_SHADE.replace('1.0 - 0.5 *', '1.0 - 0.28 *') : GRASS_SHADE) : ''}${wet.color}`)
      .replace('#include <opaque_fragment>', wet.shine(grain ? `dN * ${NRM_K.toFixed(3)}` : 'vec2(0.0)') + '#include <opaque_fragment>')
      .replace('#include <opaque_fragment>', raised ? '#include <opaque_fragment>\n#ifdef USE_FOG\nif (uMirFade.y <= 0.0) gl_FragColor.a += uRise;\n#endif' : '#include <opaque_fragment>')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * (0.9 + 0.1 * min(dt, 1.1));${wet.rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${grain ? `normal = normalize(normal + mat3(viewMatrix) * vec3(dN.x, 0.0, dN.y) * ${NRM_K.toFixed(3)});` : ''}
      ${hard || amt <= 0 || lawn && !land ? '' : (land ? 'if (vGrp > 4.5 && vGrp < 6.5) ' : '') + bump}${pave ? '\n      normal = normalize(normal + mat3(viewMatrix) * vec3(pvN.x, 0.0, pvN.y));' : ''}${lawn ? TURF_NORMAL : ''}${wet.normal}`);
    if (lawn) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', () => THREE.ShaderChunk.lights_fragment_begin.replaceAll(SUN_LINE, SUN_LINE + TURF_SUN))
      .replace('reflectedLight.directSpecular + reflectedLight.indirectSpecular', '(reflectedLight.directSpecular * 0.3 + reflectedLight.indirectSpecular * 0.8)');   // blades have no sheen towards a low sun
  });
  // blended over what is drawn already, among the layers of the ground: the paint over the asphalt, a soft edge over the ground it runs out on; the alpha of the frame is not its own (post.js)
  if (hard === 'paint' || soft || holes || own?.over) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
  if (!own || own.sheet) m.userData.slope = 'fine';   // its batches bring the normal of the ground (src/world/bake.js), with what is finer than the grid
  if (holes) m.userData.whole = true;   // nearly all of it covers what lies under it: src/render/order.js says so to the layers below before they are drawn
  if (soft) m.userData.soft = true;   // its geometry says how far across its soft edge every vertex lies (GB.soft)
  if (hard === 'pave') m.userData.lay = true;   // its geometry says where every vertex lies in the pattern (src/core/paving.js)
  return m;
}

/* The insides of the homes near the eye (src/buildings/house-draw.js, its builder carries aLamp, aRm, aRm2: see
   src/core/geometry.js GB). Each surface is drawn in the colour of its room and patterned here, in metres of the room
   (a floor in the axes of its walls, a wall along it and up from the floor of its storey), the detail fading out as a
   pixel grows: wallpaper over panelling, cornices and ceiling roses, glazed tiles, parquet (herringbone, boards,
   squares), linoleum, tiled kitchen floors, the small quarry tiles of the stair landings and terrazzo steps.
   The light: the sky reaches a room through its windows only — its share falls off from the wall of the windows into the
   room (a room without one keeps a little, from its doorways); the sun comes in through the windows by the shadow map
   (the insides cast shadows). At night the lamp of a room is on as the facade lights its pane (the same hash of the
   window's cell, against the share of lit windows uLit: from the street the room behind an open window is the lit or
   the dark pane farther off), and lights the room from its place under the ceiling, the shades of the fixtures glowing. */
const INSIDE_GLSL = `
// The street lamp visibility grid only resolves a facade to the nearest metre. Keep that
// lighting on the outdoor/warehouse geometry, use each room's own fixture behind the wall.
#define RECEIVE_STREET_LAMPS (iOut > 0.5)
float iNear(float size, float fw) { return 1.0 - smoothstep(size * 0.25, size * 0.7, fw); }
// a joint of half width w every unit of x (fw: a pixel in the same units), fading out when a pixel spans the joint
float iJoint(float x, float w, float fw) { float d = abs(fract(x + 0.5) - 0.5); return (1.0 - smoothstep(w - fw * 0.5, w + fw * 0.5, d)) * (1.0 - smoothstep(w * 2.0, w * 6.0, fw)); }
vec3 iLampTone(float t) { return mix(mix(vec3(1.0, 0.74, 0.5), vec3(1.0, 0.86, 0.7), smoothstep(0.0, 0.7, t)), vec3(0.88, 0.93, 1.0), smoothstep(0.86, 0.96, t)); }
// Edges in metres. A pair of bevels picks out raised rails and recessed panels without extra geometry.
float iLine(float d, float w, float fw) {
  return (1.0 - smoothstep(w - fw, w + fw, abs(d))) * iNear(w * 6.0, fw);
}
float iBead(float d, float fw) {
  return 1.0 + 0.26 * iLine(d + 0.007, 0.006, fw) - 0.37 * iLine(d - 0.006, 0.006, fw);
}
vec3 iJoinery(vec3 c, float style, vec2 p, float fw, inout float rough) {
  float y = p.y, rail = style < 0.5 ? 0.83 : style < 1.5 ? 0.91 : 1.04;
  vec3 ivory = vec3(0.87, 0.8, 0.67);
  float tooth = 0.965 + 0.07 * wvn(p * 4.5);
  vec3 wall = c * tooth, panel = ivory;
  if (style < 0.5) {
    // A diamond trellis with paired leaves, offset by half a drop on alternate rows.
    vec2 uv = p / vec2(0.34, 0.44);
    vec2 lattice = vec2(uv.x + uv.y, uv.x - uv.y);
    float seam = max(iJoint(lattice.x, 0.016, fw * 4.0), iJoint(lattice.y, 0.016, fw * 4.0));
    vec2 leaf = abs(fract(uv + 0.5) - 0.5);
    float shape = length(vec2(leaf.x - 0.06, (leaf.y - 0.07) * 0.85)) + 0.68 * abs(leaf.x - leaf.y);
    float printInk = (1.0 - smoothstep(0.066, 0.076 + fw, shape)) * iNear(0.055, fw);
    wall = mix(wall, ivory, seam * 0.10 + printInk * 0.21);
  } else if (style < 1.5) {
    // Fine double stripes above oiled oak.
    float stripe = abs(fract(p.x / 0.15) - 0.5) * 0.15;
    wall *= 1.0 - 0.085 * iLine(stripe, 0.022, fw) - 0.21 * iLine(stripe - 0.033, 0.0025, fw);
    panel = vec3(0.345, 0.154, 0.073) * (0.83 + 0.32 * wvn(p * vec2(58.0, 3.0)));
  } else {
    // Limewashed plaster over painted tongue-and-groove boards.
    wall = mix(ivory, c, 0.12) * tooth;
    panel = c * (0.88 + 0.14 * h12(vec2(floor(p.x / 0.115), 2.0)));
    panel *= iBead((fract(p.x / 0.115) - 0.5) * 0.115, fw);
  }
  if (style < 1.5) {
    float x = abs(fract(p.x / 0.84) - 0.5) * 0.84;
    float d = max(x - 0.365, abs(y - 0.5 * (rail + 0.05)) - (rail * 0.5 - 0.115));
    panel *= iBead(d, fw) * iBead(-d - 0.034, fw) * mix(0.87, 1.0, smoothstep(-0.02, 0.005, d));
  }
  float upper = smoothstep(rail - fw, rail + fw, y);
  vec3 cap = style < 1.5 && style > 0.5 ? vec3(0.29, 0.123, 0.06) : ivory;
  vec3 col = mix(panel, wall, upper);
  col = mix(col, cap, iLine(y - rail + 0.014, 0.026, fw));
  rough = mix(0.52, 0.9, upper);
  return col * iBead(rail - y + 0.013, fw) * iBead(rail - y - 0.045, fw);
}
// Wood grain and seams use the same metre footprint as the rest of the room. Dividing it by
// the slat width hid all grain and joints even a metre away.
vec3 iWood(vec3 c, float id, float u, float v, float len, float width, float fw, float sd) {
  float shade = 0.81 + 0.35 * h12(vec2(id, sd * 91.0));
  vec2 q = vec2(u * len, v * width);
  float grain = wvn(q * vec2(4.0, 52.0) + id) + 0.45 * wvn(q * vec2(11.0, 153.0) + id * 3.0);
  float d = min(min(u, 1.0 - u) * len, min(v, 1.0 - v) * width);
  // Keep the board colours legible across the room after the fine grain has faded.
  vec3 wood = c * mix(1.0, shade, iNear(2.0 * width, fw));
  return wood * (1.0 + (grain - 0.725) * 0.27 * iNear(0.045, fw)) * (1.0 - 0.46 * iLine(d, 0.0015, fw));
}
vec3 insideSurf(vec3 c, float s, float sd, float style, vec2 p, float hy, float fw, inout float rough) {
  if (s < 0.5) {
    if (style < 2.5) return c;
    vec2 q = p / vec2(0.26, 0.077); q.x += 0.5 * mod(floor(q.y), 2.0);   // facing brick (src/landmarks/du-in.js)
    float jt = max(iJoint(q.x, 0.022, fw / 0.26), iJoint(q.y, 0.075, fw / 0.077)); rough = 0.9;
    return mix(c * mix(1.0, 0.84 + 0.3 * h12(floor(q) + sd * 31.0), iNear(0.16, fw)), vec3(0.52, 0.49, 0.45), jt * 0.8);
  }
  if (s < 1.5) return iJoinery(c, style, vec2(p.x, hy), fw, rough);
  if (s < 2.5) { rough = 0.95; return c * (0.97 + 0.05 * wvn(p * 1.7 + sd * 23.0)); }
  vec3 white = vec3(0.82, 0.8, 0.74) * (0.96 + 0.06 * wvn(p * 1.9 + sd * 40.0));
  if (s < 3.5) {   // washable paint with a pinstripe and a broad contrasting band
    float up = smoothstep(1.36 - fw, 1.36 + fw, hy);
    vec3 paint = c * (0.95 + 0.08 * wvn(p * vec2(1.2, 4.0) + sd * 17.0));
    rough = mix(0.45, 0.93, up);
    vec3 col = mix(paint, white, up);
    col = mix(col, paint * 0.44, iLine(hy - 1.35, 0.026, fw));
    return mix(col, paint, iLine(hy - 1.413, 0.007, fw));
  }
  if (s < 4.5 || abs(s - 12.0) < 0.5) {
    // A kitchen has staggered glazed tiles, capped with a relief strip.
    bool kitchen = s > 11.5;
    vec2 wh = kitchen ? vec2(0.24, 0.12) : vec2(0.15);
    vec2 q = vec2(p.x, hy) / wh;
    if (kitchen) q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 e = (0.5 - abs(fract(q) - 0.5)) * wh;
    float edge = min(e.x, e.y), jt = iLine(edge, 0.0023, fw);
    vec3 t = c * (0.87 + 0.22 * h12(floor(q) + sd * 50.0));
    t *= 1.0 + sign(fract(q.y) - 0.5) * 0.22 * iLine(edge, 0.009, fw);
    float cap = kitchen ? 1.44 : 1.65, up = smoothstep(cap - fw, cap + fw, hy);
    rough = mix(mix(0.23, 0.75, jt), 0.9, up);
    vec3 wall = mix(mix(t, white, jt), white, up);
    return mix(wall, c * 0.65, iLine(hy - cap, 0.023, fw)) * iBead(cap - hy - 0.02, fw);
  }
  if (s < 5.5) {
    rough = 0.43;
    if (style < 0.5) {   // herringbone, runs parallel to the window
      vec2 q = vec2(p.x + p.y, p.y - p.x) * (0.707107 / 0.10), cl = floor(q), f = q - cl;
      float t = cl.x - cl.y, bd = floor((t + 5.0) / 10.0), T = t - bd * 10.0;
      if (T >= 0.0) return iWood(c, cl.y * 3.1 + bd * 17.0, (T + f.x) / 5.0, f.y, 0.50, 0.10, fw, sd);
      return iWood(c, cl.x * 2.3 + bd * 29.0 + 0.5, (-T - 1.0 + f.y) / 5.0, f.x, 0.50, 0.10, fw, sd);
    }
    if (style > 1.5) {
      float r = floor(p.y / 0.16), u = p.x / 1.9 + h12(vec2(r, sd * 7.0));
      return iWood(c, floor(u) + r * 7.3, fract(u), fract(p.y / 0.16), 1.9, 0.16, fw, sd);
    }
    vec2 cq = floor(p / 0.48), f = fract(p / 0.48); bool al = mod(cq.x + cq.y, 2.0) < 0.5;
    float sl = (al ? f.y : f.x) * 4.0;
    return iWood(c, floor(sl) + cq.x * 5.0 + cq.y * 37.0, al ? f.x : f.y, fract(sl), 0.48, 0.12, fw, sd);
  }
  if (s < 6.5) {   // linoleum: mottled, a quiet check, a printed parquet
    float k = fract(sd * 3.7), a = iNear(0.05, fw); rough = 0.5;
    if (k < 0.34) return c * (0.88 + 0.22 * wvn(p * 2.6 + sd * 9.0) * mix(1.0, 0.7 + 0.6 * h12(floor(p * 40.0)), a));
    if (k < 0.67) { vec2 q = floor(p / 0.3); return mix(c, c * vec3(1.18, 1.14, 1.06), mod(q.x + q.y, 2.0) * a * 0.8) * (0.96 + 0.06 * wvn(p * 3.0)); }
    vec2 q = p / 0.06, cl = floor(q); float t = cl.x - cl.y, bd = floor((t + 4.0) / 8.0); return c * (0.92 + 0.12 * h12(vec2(t < bd * 8.0 ? cl.x : cl.y, bd) * 1.7) * a);
  }
  if (s < 7.5) { vec2 q = p / 0.1; float jt = max(iJoint(q.x, 0.03, fw / 0.1), iJoint(q.y, 0.03, fw / 0.1)); rough = mix(0.22, 0.7, jt); return mix(c * (0.94 + 0.1 * h12(floor(q) + sd * 31.0)), vec3(0.42, 0.4, 0.37), jt); }   // floor tiles 10 cm
  if (s < 8.5) {   // the quarry tiles of a landing: 10 cm, a check of the brown and the buff, worn and dirty
    vec2 q = p / 0.1, cl = floor(q); float jt = max(iJoint(q.x, 0.03, fw / 0.1), iJoint(q.y, 0.03, fw / 0.1));
    vec3 t = mix(c, vec3(0.34, 0.25, 0.15), mod(cl.x + cl.y + (fract(sd * 9.0) < 0.5 ? 0.0 : floor(cl.y / 3.0)), 2.0) * iNear(0.05, fw));
    t *= (0.9 + 0.14 * h12(cl + sd * 13.0)) * (0.82 + 0.18 * wvn(p * 1.3 + 4.0));
    rough = 0.62; return mix(t, vec3(0.16, 0.15, 0.14), jt);
  }
  if (s < 9.5) {   // terrazzo steps: chips of stone, light and dark, in grey cement, smooth-edged
    float a = iNear(0.03, fw), w = 0.04 + fw * 20.0, n1 = wvn(p * 72.0 + sd * 7.0), n2 = wvn(p * 60.0 + 17.0);
    float lt = smoothstep(0.72, 0.72 + w, n1), dk = 1.0 - smoothstep(0.2 - w, 0.2, n2); rough = 0.5;
    return c * (0.92 + 0.1 * wvn(p * 3.0)) * mix(1.0, 1.0 + 0.32 * lt - 0.42 * dk, a); }
  if (s < 10.5) { rough = 0.55; return c; }   // the shade of a lamp (its glow: below)
  if (s > 14.5) { // acoustic ceiling panels
    vec2 grid = p / 0.6;
    return c * (0.97 + 0.05 * h12(floor(grid))) * (1.0 - 0.36 * max(iJoint(grid.x, 0.011, fw / 0.6), iJoint(grid.y, 0.011, fw / 0.6)));
  }
  if (s > 13.5) { // shallow plaster rose around the pendant
    float r = length(p);
    vec3 plaster = c * (0.975 + 0.04 * wvn(p * 2.7));
    if (r > 0.45) return plaster;
    return plaster * iBead(r - 0.37, fw) * iBead(r - 0.33, fw) * iBead(0.19 - r, fw) * (1.0 + 0.13 * iLine(r - 0.26, 0.05, fw));
  }
  if (s > 12.5) { // kitchen floor: octagons with small charcoal-blue diamond inserts
    vec2 q = p / 0.32;
    vec2 d = abs(fract(q + 0.5) - 0.5) * 0.32;
    float cut = d.x + d.y - 0.073;
    float seam = cut < 0.0 ? -cut : min(cut, min(d.x, d.y));
    vec3 tile = mix(vec3(0.06, 0.115, 0.135), c * (0.93 + 0.08 * h12(floor(q))), smoothstep(-fw, fw, cut));
    rough = 0.38;
    return mix(tile, vec3(0.30, 0.28, 0.25), iLine(seam, 0.0025, fw));
  }
  vec2 q = vec2(p.x + hy, p.x - hy) / 0.16; vec2 f = fract(q) - 0.5;   // a door in quilted leatherette, a button at each crossing
  float jt = max(iJoint(q.x, 0.04, fw / 0.16), iJoint(q.y, 0.04, fw / 0.16)), bt = 1.0 - smoothstep(0.05, 0.08, length(abs(f) - 0.5));
  rough = 0.38; return c * (0.9 + 0.2 * (1.0 - length(f))) * mix(1.0, 0.6, jt) * mix(1.0, 1.5, bt * iNear(0.02, fw));
}
`;
function interiorMaterial() {
  const m = std({ vertexColors: true, roughness: 0.85, metalness: 0 }, 'inside', s => {
    s.uniforms.uNight = U.night; s.uniforms.uLit = U.lit;
    s.vertexShader = 'attribute vec3 aLamp; attribute vec4 aRm; attribute vec4 aRm2;\nvarying vec3 vLamp; varying vec4 vRm; varying vec4 vRm2; varying vec3 vWp;\n' +
      s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWp = terrWorld.xyz; vLamp = aLamp; vRm = aRm; vRm2 = aRm2;');
    s.fragmentShader = 'uniform float uNight; uniform float uLit;\nvarying vec3 vLamp; varying vec4 vRm; varying vec4 vRm2; varying vec3 vWp;\n' + SAMPLE_GLSL + WEAR_GLSL + INSIDE_GLSL +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec4 rmA = floor(vRm + 0.5), rmB = floor(vRm2 + 0.5);   // interpolated constants drift by an ulp
        float iFl = mod(rmB.w, 16.0), iOut = mod(floor(iFl / 4.0), 2.0), iAng = (rmB.x * 256.0 + rmB.y) / 65536.0 * 6.2831853;
        vec2 iN = vec2(cos(iAng), sin(iAng));   // the wall of the windows: its normal into the room (or an axis of the room)
        vec3 iWn = inverseTransformDirection(normalize(vNormal), viewMatrix);
        if (!gl_FrontFacing) iWn = -iWn;
        float iHy = vWp.y - vLamp.y;   // over the floor of the storey
        float iStyle = floor(rmA.x / 16.0); rmA.x = mod(rmA.x, 16.0);
        vec2 iLocal = vWp.xz - vLamp.xz;
        vec2 iP = abs(iWn.y) > 0.7 ? vec2(dot(iLocal, iN), dot(iLocal, vec2(-iN.y, iN.x))) : vec2(dot(iLocal, normalize(vec2(-iWn.z, iWn.x) + 1e-6)), iHy);
        float iFw = max(0.0005, max(length(dFdx(iP)), length(dFdy(iP))));   // a pixel, in metres
        float iRough = roughness;
        bool iWall = rmA.x == 1.0 || rmA.x == 3.0 || rmA.x == 4.0 || rmA.x == 12.0;
        float iTop = 2.0 + 0.02 * rmA.y - iHy;
        if (iOut < 0.5) {
          diffuseColor.rgb = insideSurf(diffuseColor.rgb, rmA.x, rmA.y / 255.0, iStyle, iP, iHy, iFw, iRough);
          if (iWall) {
            // Cornice follows the actual ceiling, including over doors and windows.
            vec3 cornice = vec3(0.86, 0.82, 0.73) * iBead(iTop - 0.046, iFw) * iBead(iTop - 0.093, iFw);
            diffuseColor.rgb = mix(cornice, diffuseColor.rgb, smoothstep(0.11 - iFw, 0.11 + iFw, iTop));
            diffuseColor.rgb *= 1.0 - 0.13 * (1.0 - smoothstep(0.0, 0.13, min(iTop, iHy)));
          }
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = iRough;')
      // The short contact spiral saturates on the two adjacent planes of a room corner.
      // Retain broad occlusion and a soft contact edge, including on the skirting and cornice.
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (iOut < 0.5) gl_FragColor.a = 0.13;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (iOut < 0.5) {
          // the sky through the windows: from their wall into the room (two-sided: a room with windows on both sides)
          float iD = mod(iFl, 2.0) > 0.5 ? rmB.z * 0.1 - abs(dot(vWp.xz - vLamp.xz, iN)) : dot(vWp.xz - vLamp.xz, iN) + rmB.z * 0.1;
          float iDay = mod(floor(iFl / 2.0), 2.0) > 0.5 ? 0.32 : mix(0.4, 1.03, exp(-max(iD, 0.0) / 3.8));
          // the light that reaches a room is bounced from its floor, its walls: less of the colour of the sky and the
          // ground, and the ceiling as light as the walls
          vec3 iInd = reflectedLight.indirectDiffuse; iInd = mix(iInd, vec3(dot(iInd, vec3(0.3333))), 0.55) * (1.0 + 0.7 * max(-iWn.y, 0.0));
          // Warm diffuse bounce from the surrounding walls. Even a deep room sees some light from the sky.
          vec3 bounce = material.diffuseColor * vec3(0.19, 0.155, 0.12) * (1.0 - uNight);
          reflectedLight.indirectDiffuse = (iInd + bounce) * iDay; reflectedLight.indirectSpecular *= iDay * 0.62;
          if (iWall) {
            // Roof and slab edges shelter the cornice even when the sun map resolves only a few texels.
            float cover = smoothstep(0.11, 0.24, iTop);
            reflectedLight.directDiffuse *= cover;
            reflectedLight.directSpecular *= cover;
          }
          #if !defined(USE_SHADOWMAP) || NUM_SUN_LIGHT_SHADOWS == 0
            // Without a shadow map there is no wall test for direct sunlight.
            reflectedLight.directDiffuse *= 0.08;
            reflectedLight.directSpecular *= 0.08;
          #endif
          float iLit = iFl > 7.5 ? 0.0 : smoothstep(1.0 - uLit, 1.025 - uLit, rmA.z / 255.0) * uNight;
          if (iLit > 0.0) {   // the lamp of the room: under its ceiling; a hall (its height 0) lit evenly
            vec3 lc = iLampTone(rmA.w / 255.0) * iLit; float lh = floor(rmB.w / 16.0);
            vec3 L = vec3(vLamp.x, vLamp.y + 1.5 + 0.2 * lh, vLamp.z) - vWp; float d2 = dot(L, L);
            float ndl = max(dot(iWn, L) * inversesqrt(d2 + 1e-4), 0.0);
            vec3 irr = lh < 0.5 ? lc * 0.75 : lc * (ndl * 3.2 / (d2 + 0.4) + 0.28);
            reflectedLight.directDiffuse += irr * BRDF_Lambert(material.diffuseColor);
            if (rmA.x > 9.5 && rmA.x < 10.5) totalEmissiveRadiance += lc * 2.4;   // the shade glows
          }
        }`);
  });
  m.extensions = { derivatives: true }; return m;
}

export { EDGE_VERT, GRASS_U, MACRO_GLSL, OPEN_R, ROOM_LIGHT_GLSL, SAMPLE_GLSL, SOFT, WEAR_GLSL, allMats, bareScale, facadeMaterial, groundMaterial, interiorMaterial, roofMaterial, std };
