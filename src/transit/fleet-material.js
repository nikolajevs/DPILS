/* ---------- the look of the public transport (models/transit/*.glb, tools/transit) ----------
   One program for every tram, bus and train car, and one for their panes. A vertex carries its look (_surf: roughness,
   metalness, the kind, a slot of the livery) and the moving part it belongs to (_part); an instance carries its state:
   iA — the way it has run (the wheels turn), how far its doors are open, the turn of the front wheels or of the joint, the
   livery; iB — the row of its route on the boards, its number, its lamps (1 brakes, 2 right, 4 left, 8 the white ones off: it is
   drawn along behind another, 16 the red ones off: another follows it), its seed.
   The kinds and the parts are those of tools/transit/mesh.mjs. Nothing of the city is imported here: the same patch
   dresses the models on the page and in the viewer of the tool. */
const LIVERIES = 16, ROWS = 192;   // liveries of up to four colours; rows of the boards
const HEAD = `
attribute vec4 color; attribute vec4 _surf; attribute vec4 _part; attribute vec4 iA; attribute vec4 iB;
uniform vec3 uLivery[${LIVERIES * 4}];
varying vec4 vFc; flat varying vec4 vFs; varying vec2 vFuv; flat varying vec4 vFi;
void fleetMove(inout vec3 p, inout vec3 n) {
  float t = _part.x;
  if (t < 0.5) return;
  if (t < 1.5 || t > 5.5) {                                     // a wheel: rolls about its axle, a steered one turns too
    float a = iA.x / _part.y, c = cos(a), s = sin(a); vec2 q = p.yz - _part.yz;
    p.yz = _part.yz + vec2(q.x * c - q.y * s, q.x * s + q.y * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
    if (t > 5.5) { c = cos(iA.z); s = sin(iA.z); q = p.xz - _part.wz; p.xz = _part.wz + vec2(q.x * c + q.y * s, q.y * c - q.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); }
  } else if (t < 2.5) {                                         // a leaf of a door: out of the wall, then aside
    p.x -= 0.07 * smoothstep(0.0, 0.25, iA.y); p.z += _part.y * smoothstep(0.12, 1.0, iA.y);
  } else if (t < 3.5) {                                         // a folding door
    float o = smoothstep(0.0, 1.0, iA.y); p.x += 0.1 * o * step(0.02, abs(p.z - _part.y)); p.z = _part.y + (p.z - _part.y) * (1.0 - 0.84 * o);
  } else if (t < 4.5) {                                         // the bellows: each fold a share of the turn of the joint
    float a = iA.z * _part.y, c = cos(a), s = sin(a), q = p.z - _part.z; p.xz = vec2(p.x * c + q * s, _part.z + q * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
  } else if (_part.y > 0.5) {                                   // a passenger: not in every vehicle, more of them by day
    float h = fract(sin(_part.y * 12.9898 + floor(iB.w * 997.0) * 78.233) * 43758.5453); if (h > uFull * (0.5 + fract(iB.w * 7.13))) p = vec3(0.0, 1.0, 0.0);
  }
}
`;
const FRAG = `
varying vec4 vFc; flat varying vec4 vFs; varying vec2 vFuv; flat varying vec4 vFi;
uniform float uFleetLamp; uniform float uFleetTime; uniform mediump sampler2D uBoards; uniform mediump sampler2D uDecals;
`;
const VERT_MAIN = `#include <beginnormal_vertex>
  vec3 fleetP = position; fleetMove(fleetP, objectNormal);
  vFs = _surf; vFuv = uv; vFi = iB; vFc = vec4(pow(color.rgb, vec3(2.2)), color.a);
  if (_surf.w > 0.5 && _surf.z < 7.5) vFc.rgb = pow(uLivery[int(iA.w + 0.5) * 4 + int(_surf.w + 0.5) - 1], vec3(2.2));
  if (_surf.z > 11.5 && _surf.z < 12.5) vFc.a = abs(normal.z) > 0.5 ? 0.2 : 1.0;   // a pane of the light body: at night the saloon shines through those of its sides
`;
/* the body. After the colour: what stands on the boards and the plates; before the end: what shines */
const COLOUR = `#include <map_fragment>
  float kind = vFs.z; vec3 shine = vec3(0.0); float fAO = vFc.a; diffuseColor = vec4(vFc.rgb * mix(1.0, fAO, 0.72), 1.0);
  if (kind > 7.5 && kind < 8.5) {   // a board of lamps: 160 × 16 dots, the number in the first 32; the back of a vehicle has the number alone
    vec2 d = vec2(vFuv.x * (vFs.w > 1.5 ? 32.0 : 160.0), vFuv.y * 16.0), px = fwidth(d), f = fract(d) - 0.5, uvB = (floor(d) + 0.5) / vec2(160.0, 16.0);
    float far = clamp(max(px.x, px.y) * 1.6 - 0.3, 0.0, 1.0), on = mix(step(0.4, texture2D(uBoards, vec2(uvB.x, (vFi.x + uvB.y) / ${ROWS}.0)).r), texture2D(uBoards, vec2(d.x / 160.0, (vFi.x + clamp(d.y / 16.0, 0.05, 0.95)) / ${ROWS}.0)).r, far);
    float dot_ = mix(smoothstep(0.5, 0.3, length(f)), 0.62, far); shine = vFc.rgb * on * dot_ * (1.5 + 1.2 * uFleetLamp); diffuseColor.rgb = vec3(0.006) + vec3(0.012) * dot_ * (1.0 - on);
  } else if (kind > 8.5 && kind < 10.5) {   // the number of the vehicle, a sign: ink on nothing
    float id = kind < 9.5 ? vFi.y : vFs.w; vec2 cell = kind < 9.5 ? vec2(mod(id, 16.0), floor(id / 16.0)) : vec2(mod(id, 4.0), floor(id / 4.0));
    vec2 q = kind < 9.5 ? vec2((cell.x + vFuv.x) / 16.0, 0.5 - (cell.y + 1.0 - vFuv.y) / 16.0) : vec2((cell.x + vFuv.x) / 4.0, 1.0 - (cell.y + 1.0 - vFuv.y) / 8.0);
    vec4 ink = texture2D(uDecals, q); if (ink.a < 0.45) discard; diffuseColor.rgb = pow(ink.rgb / max(ink.a, 0.01), vec3(2.2)) * vFc.rgb;
  }
  bool inside = kind > 5.5 && kind < 7.5; if (kind > 11.5 && kind < 12.5) diffuseColor.rgb = vFc.rgb;
`;
const ROUGH = `#include <roughnessmap_fragment>
  roughnessFactor = vFs.x / 255.0;`, METAL = `#include <metalnessmap_fragment>
  metalnessFactor = vFs.y / 255.0;`;
const LIGHT = `#include <lights_fragment_end>
  if (inside) { reflectedLight.directDiffuse *= 0.22; reflectedLight.directSpecular *= 0.1; reflectedLight.indirectDiffuse *= 0.55 * fAO; reflectedLight.indirectSpecular *= 0.25 * fAO; }
  else { reflectedLight.indirectDiffuse *= fAO; reflectedLight.indirectSpecular *= mix(0.25, 1.0, fAO); }
`;
const SHINE = `#include <emissivemap_fragment>
  { float n = uFleetLamp, blink = step(0.5, fract(uFleetTime * 1.4)), l = vFi.z;
    if (inside) shine = kind > 6.5 ? vec3(1.0, 0.97, 0.9) * (0.12 + 1.1 * n) : vFc.rgb * vec3(1.0, 0.95, 0.86) * mix(0.3, 1.0, fAO) * (0.02 + 0.3 * n);
    else if (kind > 0.5 && kind < 1.5) shine = vec3(1.0, 0.96, 0.88) * (0.9 + 5.0 * n) * (mod(floor(l * 0.125), 2.0) > 0.5 ? 0.02 : 1.0);
    else if (kind > 1.5 && kind < 2.5) shine = vec3(1.0, 0.05, 0.03) * (l > 15.5 ? 0.02 : 0.12 + 1.3 * n);
    else if (kind > 2.5 && kind < 3.5) shine = vec3(1.0, 0.05, 0.03) * (mod(l, 2.0) > 0.5 ? 2.6 : 0.02 + 0.3 * n);
    else if (kind > 3.5 && kind < 4.5) shine = vec3(1.0, 0.42, 0.03) * (mod(floor(l * 0.5), 2.0) > 0.5 ? 3.0 * blink : 0.0);
    else if (kind > 4.5 && kind < 5.5) shine = vec3(1.0, 0.42, 0.03) * (mod(floor(l * 0.25), 2.0) > 0.5 ? 3.0 * blink : 0.0);
    else if (kind > 10.5 && kind < 11.5) shine = vec3(0.95, 0.98, 1.0) * (1.1 + 1.4 * n);
    else if (kind > 11.5 && kind < 12.5) shine = vec3(1.0, 0.86, 0.66) * 0.09 * fAO * n;
    else if (kind > 12.5) shine = vec3(0.12, 0.4, 0.55) * (0.35 + 0.4 * n);
    totalEmissiveRadiance = shine; }
`;
const uniforms = { uLivery: { value: null }, uFleetLamp: { value: 0 }, uFleetTime: { value: 0 }, uFull: { value: 0.6 }, uBoards: { value: null }, uDecals: { value: null } };
const put = (s, from, to) => { if (!s.includes(from)) console.warn('fleet: ' + from + ' is not in the shader'); return s.replace(from, to); };
function vertex(s) { s.vertexShader = 'uniform float uFull;\n' + HEAD + put(put(s.vertexShader, '#include <beginnormal_vertex>', VERT_MAIN), '#include <begin_vertex>', 'vec3 transformed = fleetP;'); Object.assign(s.uniforms, uniforms); }
function patchBody(s) {
  vertex(s); let f = s.fragmentShader;
  for (const [a, b] of [['#include <map_fragment>', COLOUR], ['#include <roughnessmap_fragment>', ROUGH], ['#include <metalnessmap_fragment>', METAL], ['#include <lights_fragment_end>', LIGHT], ['#include <emissivemap_fragment>', SHINE]]) f = put(f, a, b);
  s.fragmentShader = FRAG + f;
}
/* a pane: tinted, clearer when looked at straight and from near, a mirror of the sky at a slant; at night the lit saloon
   shows through it */
function patchGlass(s) {
  vertex(s); let f = s.fragmentShader;
  f = put(f, '#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = vFc.rgb;');
  f = put(f, '#include <opaque_fragment>', `float slant = 1.0 - abs(dot(normalize(vViewPosition), normal)); float clear_ = mix(0.42, 0.24, uFleetLamp);
  diffuseColor.a = clamp(clear_ + (1.0 - clear_) * pow(slant, 3.0) * 0.85 + dot(reflectedLight.directSpecular, vec3(0.33)), 0.0, 1.0);
  #include <opaque_fragment>`);
  s.fragmentShader = 'varying vec4 vFc; flat varying vec4 vFs; varying vec2 vFuv; flat varying vec4 vFi; uniform float uFleetLamp;\n' + f;
}
export { LIVERIES, ROWS, patchBody, patchGlass, uniforms as FLEET_U };
