import * as THREE from 'three';
import { SAMPLE_GLSL, WEAR_GLSL, std } from '../render/materials.js';
import { U } from '../render/renderer.js';
import { paintGoods } from './shop-goods.js';
import { SCALE, SMAP, TALL } from './shop-map.js';

/* ---- the material of the insides of the shops (shop-draw.js) ----
   One for all that stands in them: aUv metres, aTint the colour, aInfo [the kind, how much of it, a third number].
   goods: a face of a shelf as wide as the row and as high as the shelf (much: the number of the strip in shop-goods.js,
   the third: the height of the shelf in centimetres; aTint: how deep it is, how light its back is, whether lamps burn in it):
   the eye looks past the front row of the things into the second, the third and the back of the shelf, as deep as they are.
   The light of the hall comes from its shape: aLamp a point of the floor under a lamp, aRm [the way the lines of lamps run,
   two bytes; metres between the lines × 20; the height of the ceiling × 40], aRm2 [the way out through the glass, metres to
   it + 128, how much glass there is, the kind of lamps]. The lines of lamps lie mirrored in the polished floor. */
const SHOP = { paint: 0, floor: 1, goods: 2, sign: 3, lamp: 4, ceil: 5, metal: 6, wood: 7, flat: 8, wire: 9, screen: 10, rough: 11, cloth: 12, stripe: 13, cut: 14, parquet: 15 };
const LINES = { lines: 0, panels: 1, spots: 2 };

const SURF = `
vec4 sStrip(float idx, vec2 p, vec2 gx, vec2 gy) {   // the thing of a strip at p metres: its colour times its share, its share
  vec4 r = texelFetch(tRects, ivec2(int(idx), 0), 0), m = texelFetch(tRects, ivec2(int(idx), 1), 0); if (p.y < 0.0 || p.y > m.y) return vec4(0.0);
  vec2 k = r.zw / m.xy; vec4 t = textureGrad(tGoods, vec2(r.x + fract(p.x / m.x) * r.z, r.y + clamp(p.y / m.y, 0.004, 0.996) * r.w), gx * k, gy * k); return vec4(t.rgb * t.a, t.a);
}
// the hall in the net of its lamps: metres along the lines and across them
vec2 sNet(vec3 P) { vec4 ra = floor(vRm + 0.5); float ang = (ra.x * 256.0 + ra.y) / 65536.0 * 6.2831853; vec2 la = vec2(cos(ang), sin(ang)); return vec2(dot(P.xz, la), dot(P.xz, vec2(-la.y, la.x))); }
float sBox(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
`;

let shared = null;
function shopMaterial() {
  if (shared) return shared;
  const g = paintGoods(), n = 128, D = new Float32Array(n * 2 * 4); g.rects.forEach((r, i) => { D.set(r, 4 * i); D.set(g.sizes[i], 4 * (n + i)); });
  const rects = new THREE.DataTexture(D, n, 2, THREE.RGBAFormat, THREE.FloatType); rects.needsUpdate = true;
  const m = std({ roughness: 0.6, metalness: 0 }, 'shop-in', s => {
    Object.assign(s.uniforms, { tGoods: { value: g.goods }, tSigns: { value: g.signs }, tRects: { value: rects }, uNight: U.night }, SMAP);
    const vary = 'varying vec4 vH0; varying vec4 vH1; varying vec3 vLamp; varying vec4 vRm; varying vec4 vRm2; varying vec3 vWp;\n';
    s.vertexShader = 'attribute vec2 aUv; attribute vec3 aInfo; attribute vec3 aTint; attribute vec3 aLamp; attribute vec4 aRm; attribute vec4 aRm2;\n' + vary +
      s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWp = terrWorld.xyz; vLamp = aLamp; vRm = aRm; vRm2 = aRm2; vH0 = vec4(aUv, aInfo.xy); vH1 = vec4(aTint, aInfo.z);');
    s.fragmentShader = '#define RECEIVE_STREET_LAMPS false\nuniform sampler2D tGoods, tSigns, tMap, tShade; uniform highp sampler2D tRects; uniform float uNight;\n' + vary + SAMPLE_GLSL + WEAR_GLSL + SURF + s.fragmentShader.replace('#include <map_fragment>', `
      float kind = floor(vH0.z + 0.5), much = vH0.w / 255.0, third = vH1.w / 255.0, hRough = 0.6, hMetal = 0.0, ground = 0.0; vec2 wob = vec2(0.0), spot = vec2(0.0);
      vec2 p = vH0.xy, gx = dFdx(p), gy = dFdy(p); float fw = max(0.0004, max(length(gx), length(gy))); vec3 col = pow(vH1.rgb, vec3(2.2)), glowing = vec3(0.0);
      vec3 hN = normalize(vNormalW);
      if (kind < 0.5) hRough = max(0.08, much);
      else if (kind < 1.5 || kind > 14.5) {   // the floor, in the net of the lamps (sNet); aUv: its place on the map of the floors
        ground = 1.0; vec2 m = p; p = sNet(vWp - vLamp); gx = dFdx(p); gy = dFdy(p); fw = max(0.0004, max(length(gx), length(gy)));
        float dirt = wvn(p * 0.35) * 0.6 + wvn(p * 1.1) * 0.4;
        if (kind < 1.5) {   // porcelain tiles, 0.6 × 0.6 m
          vec2 q = p / 0.6, c = floor(q), e = min(fract(q), 1.0 - fract(q)) * 0.6; float near = 1.0 - smoothstep(0.02, 0.12, fw), j = (1.0 - smoothstep(0.001, 0.0025 + fw, min(e.x, e.y))) * near, id = h12(c);
          float cloud = wvn(p * 1.7 + id * 40.0) * 0.6 + wvn(p * 6.0 + id * 9.0) * 0.4, spark = step(0.982, h12(floor(p * 240.0))) * (1.0 - smoothstep(0.002, 0.008, fw));
          col *= (0.86 + 0.18 * cloud) * (0.95 + 0.10 * id) * (1.0 - 0.45 * j) * (1.0 - 0.12 * smoothstep(0.45, 0.8, dirt)) * (1.0 - 0.3 * spark); hRough = mix(0.10 + 0.09 * cloud + 0.14 * smoothstep(0.45, 0.85, dirt), 0.7, j) + 0.5 * much; wob = (vec2(h12(c + 3.0), h12(c + 7.0)) - 0.5) * 0.006;
        } else {   // boards
          float row = floor(p.y / 0.19), u = p.x / 2.0 + h12(vec2(row, 3.0)), id = floor(u) + row * 7.3, grain = wvn(vec2(p.x * 3.0, p.y * 60.0) + id) + 0.5 * wvn(vec2(p.x * 9.0, p.y * 170.0) + id * 3.0), e = min(min(fract(u), 1.0 - fract(u)) * 2.0, min(fract(p.y / 0.19), 1.0 - fract(p.y / 0.19)) * 0.19);
          col *= (0.84 + 0.30 * h12(vec2(id, 4.0))) * (1.0 + (grain - 0.75) * 0.3 * (1.0 - smoothstep(0.004, 0.02, fw))) * (1.0 - 0.45 * (1.0 - smoothstep(0.0008, 0.002 + fw, e)) * (1.0 - smoothstep(0.006, 0.05, fw))); hRough = 0.24 + 0.08 * grain + 0.1 * dirt; wob = (vec2(h12(vec2(id, 1.0)), h12(vec2(id, 2.0))) - 0.5) * 0.008;
        }
        spot = m; hRough = max(0.09, hRough);
      } else if (kind < 2.5) {   // a shelf of goods
        vec3 D = normalize(vWp - cameraPosition), rt = normalize(cross(vec3(0.0, 1.0, 0.0), hN)); vec3 d = vec3(dot(D, rt), D.y, max(0.12, -dot(D, hN)));
        float H = third * 2.55, deep = vH1.x, idx = floor(vH0.w + 0.5); vec2 sl = d.xy / d.z; vec3 back = vec3(0.10, 0.105, 0.11) + 0.5 * vH1.y;
        vec2 pb = p + sl * deep; float zf = sl.y < 0.0 ? p.y / -sl.y : 1e3, zt = sl.y > 0.0 ? (H - p.y) / sl.y : 1e3, z = min(deep, min(zf, zt));   // the floor of the shelf, the one above, the back
        float lit = mix(0.34, 0.95, vH1.z); col = back * lit * (z < deep ? (zf < zt ? 0.9 : 0.28) : 0.5) * (1.0 - 0.5 * z / max(deep, 0.1));
        for (int i = 2; i >= 0; i--) {
          float k = float(i), zi = 0.018 + k * min(0.13, deep * 0.36); if (zi > min(z, deep)) continue; vec2 q = p + sl * zi; if (q.y < 0.0 || q.y > H) continue;
          vec4 t = sStrip(idx, q + vec2(k * 0.011, 0.0), gx, gy); float sh = (i == 0 ? 1.0 : i == 1 ? 0.42 : 0.2) * mix(1.0, 0.62 + 0.38 * smoothstep(0.0, 0.16, H - q.y), 1.0 - vH1.z) * (0.80 + 0.2 * smoothstep(0.0, 0.05, q.y)); col = col * (1.0 - t.a) + t.rgb * sh;
        }
        glowing = col * vH1.z * (0.30 + 0.75 * smoothstep(0.0, 1.0, p.y / H)); hRough = 0.45;
      } else if (kind < 3.5) { vec4 r = texelFetch(tRects, ivec2(int(vH0.w + 0.5), 0), 0); col = textureGrad(tSigns, r.xy + clamp(p, 0.004, 0.996) * r.zw, gx * r.zw, gy * r.zw).rgb; glowing = col * third * 1.7; hRough = 0.32; }
      else if (kind < 4.5) { glowing = col * (0.6 + 3.4 * much); hRough = 0.6; }
      else if (kind < 5.5) {   // the ceiling: panels in a grid; much: an open one, of ribs, painted
        if (much < 0.5) { vec2 q = p / vec2(1.2, 0.6), e = min(fract(q), 1.0 - fract(q)) * vec2(1.2, 0.6); float g1 = 1.0 - smoothstep(0.010, 0.012 + fw, min(e.x, e.y)), near = 1.0 - smoothstep(0.03, 0.2, fw); col *= mix(1.0, 0.96 + 0.05 * wvn(p * 90.0), near) * (1.0 - 0.10 * g1 * near) * (0.98 + 0.04 * h12(floor(q))); }
        else { float r = abs(fract(p.y / 0.25) - 0.5) * 2.0; col *= mix(0.92, 0.84 + 0.22 * smoothstep(0.2, 0.8, r), 1.0 - smoothstep(0.05, 0.2, fw)); }
        hRough = 0.95;
      } else if (kind < 6.5) { hMetal = 0.75; hRough = max(0.14, much) * (0.85 + 0.3 * wvn(vec2(p.x * 2.0, p.y * 220.0))); }
      else if (kind < 7.5) { float row = floor(p.y / 0.16), u = p.x / 1.8 + h12(vec2(row, much * 9.0)), id = floor(u) + row * 7.3, grain = wvn(vec2(p.x * 3.0, p.y * 60.0) + id) + 0.5 * wvn(vec2(p.x * 9.0, p.y * 170.0) + id * 3.0), e = min(min(fract(u), 1.0 - fract(u)) * 1.8, min(fract(p.y / 0.16), 1.0 - fract(p.y / 0.16)) * 0.16); col *= (0.86 + 0.26 * h12(vec2(id, 4.0))) * (1.0 + (grain - 0.75) * 0.3 * (1.0 - smoothstep(0.004, 0.02, fw))) * (1.0 - 0.4 * (1.0 - smoothstep(0.0008, 0.002 + fw, e)) * (1.0 - smoothstep(0.006, 0.05, fw))); hRough = 0.42 + 0.3 * third; }
      else if (kind < 8.5) { vec4 r = texelFetch(tRects, ivec2(int(vH0.w + 0.5), 0), 0), mm = texelFetch(tRects, ivec2(int(vH0.w + 0.5), 1), 0); vec2 k = r.zw / mm.xy; vec4 t = textureGrad(tGoods, r.xy + (fract(p / mm.xy) * 0.992 + 0.004) * r.zw, gx * k, gy * k); col = mix(col, t.rgb, t.a); glowing = col * third * 0.8; hRough = 0.5; }
      else if (kind < 9.5) {   // a mesh of wire
        vec2 q = abs(fract(p / 0.05) - 0.5) * 0.05, w = vec2(0.0225 - 0.6 * fw); float on = step(w.x, max(q.x, q.y)); if (fw > 0.022) { if (h12(floor(gl_FragCoord.xy)) > 0.3) discard; } else if (on < 0.5) discard; hMetal = 0.8; hRough = 0.3;
      } else if (kind < 10.5) { vec2 q = p; float bar = 0.5 + 0.5 * sin(q.x * 6.0 + much * 40.0 + q.y * 3.0); glowing = mix(col, col.zxy, bar) * (0.35 + 0.65 * wvn(q * 5.0 + much * 30.0)) * 0.9; col *= 0.1; hRough = 0.12; }
      else if (kind < 11.5) { float c = 0.5 * wvn(p * 1.3) + 0.3 * wvn(p * 5.0) + 0.2 * wvn(p * 21.0), j = 1.0 - smoothstep(0.004, 0.008 + fw, min(min(fract(p.x / 3.0), 1.0 - fract(p.x / 3.0)), min(fract(p.y / 3.0), 1.0 - fract(p.y / 3.0))) * 3.0); col *= (0.72 + 0.5 * c) * (1.0 - 0.4 * j * much); hRough = 0.5 + 0.35 * c; }
      else if (kind < 12.5) { float w = wvn(p * vec2(9.0, 30.0)) * 0.5 + wvn(p * 160.0) * 0.5; col *= 0.82 + 0.34 * w; hRough = 0.95; }
      else if (kind > 13.5) { vec4 r = texelFetch(tRects, ivec2(int(vH0.w + 0.5), 0), 0), mm = texelFetch(tRects, ivec2(int(vH0.w + 0.5), 1), 0); if (p.y > mm.y) discard; vec2 k = r.zw / mm.xy; vec4 t = textureGrad(tGoods, vec2(r.x + fract(p.x / mm.x) * r.z, r.y + clamp(p.y / mm.y, 0.004, 0.996) * r.w), gx * k, gy * k); if (t.a < 0.5) discard; col = t.rgb; hRough = 0.85; }
      else { float w = fract((p.x + p.y) / 0.28); col = mix(col, vec3(0.02), smoothstep(0.5 - fw, 0.5 + fw, w)); hRough = 0.55; }
      diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = min(1.0, hRough);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hMetal;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.7;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowing;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      {
        vec4 ra = floor(vRm + 0.5), rb = floor(vRm2 + 0.5); float ang = (ra.x * 256.0 + ra.y) / 65536.0 * 6.2831853, pitch = max(0.5, ra.z * 0.05), H = ra.w / 40.0, mode = rb.w; vec2 la = vec2(cos(ang), sin(ang)), lb = vec2(-la.y, la.x);
        vec3 N = inverseTransformDirection(normal, viewMatrix), V = normalize(cameraPosition - vWp), R = reflect(-V, N), P = vWp - vLamp; float NV = max(dot(N, V), 0.0);
        // the day through the glass front
        float fa = rb.x / 256.0 * 6.2831853, away = max(0.4, rb.y - 128.0 - dot(P.xz, vec2(cos(fa), sin(fa)))), share = rb.z / 255.0; vec3 fn = vec3(cos(fa), 0.0, sin(fa)); float day = share * (0.30 + 0.70 * max(dot(N, fn), 0.0)) * 26.0 / (away * away + 26.0);
        float open = ground > 0.5 ? texture2D(tShade, spot).r : 1.0, foot = 1.0 - 0.42 * exp(-max(P.y, 0.0) / 0.22) * (1.0 - abs(N.y)), top = 1.0 - 0.18 * exp(-max(H - P.y, 0.0) / 0.35) * (1.0 - abs(N.y)), ao = foot * top * mix(0.30, 1.0, smoothstep(0.1, 0.95, open));
        vec3 ind = reflectedLight.indirectDiffuse; ind = mix(ind, vec3(dot(ind, vec3(0.3333))), 0.4);
        reflectedLight.indirectDiffuse = ind * (0.16 + 0.95 * day) * ao;
        reflectedLight.indirectSpecular *= 0.10 + 0.55 * day;
        #if !defined(USE_SHADOWMAP) || NUM_SUN_LIGHT_SHADOWS == 0
          reflectedLight.directDiffuse *= 0.03; reflectedLight.directSpecular *= 0.03;   // nothing keeps the sun out of the hall
        #endif
        vec3 tone = mode > 1.5 ? vec3(1.0, 0.90, 0.78) : vec3(1.0, 0.975, 0.94);
        float up = (N.y > 0.0 ? 0.66 + 0.40 * N.y : 0.66 + 0.24 * N.y) * mix(1.0, 0.74 + 0.26 * smoothstep(0.0, 1.9, P.y), 1.0 - abs(N.y)), a = dot(P.xz, la), b = dot(P.xz, lb), db = abs(mod(b + pitch * 0.5, pitch) - pitch * 0.5);
        float under = 1.0 + 0.20 * (exp(-db * db / (0.12 * H * H + 0.2)) - 0.45) * max(N.y, 0.25); if (kind > 4.5 && kind < 5.5) under = 0.72 + 0.6 * exp(-db * db / 0.4);
        reflectedLight.directDiffuse += tone * up * under * ao * mix(0.86, 0.62, uNight) * material.diffuseColor;
        // the lamps mirrored in what is smooth: the lines, sharp near the eye, drawn out by the roughness
        if (ground > 0.5) { N = normalize(N + vec3(wob.x, 0.0, wob.y)); R = reflect(-V, N); }
        if (R.y > 0.01 && hRough < 0.5) {
          vec2 rl = vec2(dot(R.xz, la), dot(R.xz, lb)); float t = max(H - P.y, 0.0) / R.y, w = 0.05 + hRough * hRough * 1.6 * min(t, 12.0) * 0.5, l, seen = 1.0; vec3 other = vec3(0.0);
          if (ground > 0.5) {   // the ray over the map of the floor: what stands there hides the lamps and is mirrored itself
            float s = 0.10, y0 = 0.0; for (int i = 0; i < 14; i++) { vec4 q = texture2D(tMap, spot + rl * s * ${SCALE.toFixed(8)}); float y = R.y * s, h = q.a * ${TALL.toFixed(1)}, hit = smoothstep(-0.12, 0.10, h - y); if (hit > 0.02) { float shelf = h < 2.4 ? 0.62 + 0.38 * smoothstep(0.12, 0.3, fract(y / 0.41)) : 1.0; other += seen * hit * pow(q.rgb, vec3(2.2)) * shelf * (0.35 + 0.65 * smoothstep(0.0, 0.6, y + 0.12)); seen *= 1.0 - hit; if (seen < 0.03) break; } s = s * 1.36 + 0.05; if (R.y * s > H) break; }
          }
          float d1 = abs(mod(b + rl.y * t + pitch * 0.5, pitch) - pitch * 0.5);
          if (mode < 0.5) l = clamp(0.075 / w, 0.0, 1.0) * exp(-d1 * d1 / (w * w + 0.004)); else { float d2 = abs(mod(a + rl.x * t + pitch * 0.5, pitch) - pitch * 0.5), s = mode > 1.5 ? 0.07 : 0.3; l = sBox(d1, -1.0, s, w) * sBox(d2, -1.0, s, w) * clamp(s / w, 0.0, 1.0); }
          float F = 0.045 + 0.955 * pow(1.0 - NV, 4.2); F = mix(F, 0.8, hMetal) * (1.0 - smoothstep(0.25, 0.5, hRough)); vec3 tint = mix(vec3(1.0), diffuseColor.rgb, hMetal);
          reflectedLight.directSpecular += tone * tint * F * (l * (mode > 1.5 ? 6.0 : 4.5) * seen + (0.20 * seen + other * 0.62) * mix(1.0, 0.72, uNight)); if (ground > 0.5) { reflectedLight.directDiffuse *= 1.0 - 0.7 * F; reflectedLight.indirectSpecular *= 0.25 + 0.75 * seen * day; }
        }
      }`);
    s.vertexShader = s.vertexShader.replace('varying vec3 vWp;', 'varying vec3 vWp; varying vec3 vNormalW;').replace('vWp = terrWorld.xyz;', 'vWp = terrWorld.xyz; vNormalW = normal;');
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vWp;', 'varying vec3 vWp; varying vec3 vNormalW;');
  });
  m.extensions = { derivatives: true }; return shared = m;
}

export { LINES, SHOP, shopMaterial };
