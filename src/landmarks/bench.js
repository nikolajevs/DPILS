import * as THREE from 'three';
import { GB, polyA } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { hb, rnd, sh } from '../core/util.js';
import { GRAIN, GRAIN_GLSL, LAYER, loadGrain } from '../render/grain.js';
import { std } from '../render/materials.js';
import { scene } from '../render/renderer.js';
import { BAKED } from '../render/world-space.js';
import { drawBaked, onGround } from '../world/bake.js';

/* Street benches. The seat runs along local X, the sitter looks down -Z. Keep the floor
   of the site (a platform, a raised lawn) when the landmark hands its builder back. */
const places = [], levels = [];
function bench(x, z, a, { length = 1.7, wood = '#975d34', floor = 0 } = {}) {
  const y = floor + (STATE.GBC ? STATE.GBC(x, 0.46, z) : 0);
  const m = new THREE.Matrix4().makeRotationY(-a).scale(new THREE.Vector3(length / 1.8, 1, 1)).setPosition(x, y, z);
  onGround(m.elements, 0, x, z, STATE.GBC ? 0 : 0.75);
  const stain = new THREE.Color(wood).multiplyScalar(0.84 + 0.32 * rnd(x, z));
  places.push({ x, z, m, stain });
}

// A profile [depth, height] swept along the seat. Both ends are closed, including the
// exposed end grain and the concave sides of the iron castings.
function profile(g, x, half, path, color, end = color) {
  const side = sign => path.map(([z, y]) => [x + sign * half, y, z]), l = side(-1), r = side(1);
  const p = path.map(([z, y]) => new THREE.Vector2(z, y)), dir = THREE.ShapeUtils.isClockWise(p) ? -1 : 1;
  for (let i = 0; i < path.length; i++) {
    const j = (i + 1) % path.length, ny = dir * (p[i].x - p[j].x), nz = dir * (p[j].y - p[i].y);
    polyA(g, [l[i], r[i], r[j], l[j]], color, 0, ny, nz);
  }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(p, [])) {
    polyA(g, [l[a], l[b], l[c]], end, -1, 0, 0);
    polyA(g, [r[a], r[b], r[c]], end, 1, 0, 0);
  }
}

function model(near) {
  const g = new GB(false), iron = hb('#30353a'), foot = hb('#23292e'), steel = hb('#858b8e');
  const supports = [-0.73, 0.73], tilt = 0.19;
  // Across a slat and out from its face. Chamfer the long edges and set a low domed
  // carriage bolt over each bearer. In the distance the gaps close to one board.
  function plank(z, y, angle, w, shade) {
    const c = Math.cos(angle), s = Math.sin(angle), at = (u, h) => [z + u * c - h * s, y + u * s + h * c];
    const section = near ? [[-w, -0.035], [w, -0.035], [w, -0.006], [w - 0.006, 0], [0.006 - w, 0], [-w, -0.006]]
      : [[-w, -0.035], [w, -0.035], [w, 0], [-w, 0]];
    const col = sh([230, 215, 200], shade);
    profile(g, 0, 0.9, section.map(q => at(...q)), col, sh(col, 0.77));
    if (!near) return;
    for (const x of supports) {
      const dome = (a, r, h) => { const [v, b] = at(r * Math.sin(a), h); return [x + r * Math.cos(a), b, v]; };
      const tip = dome(0, 0, 0.005);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, b = a + Math.PI / 4;
        polyA(g, [dome(a, 0.011, -0.0005), dome(b, 0.011, -0.0005), tip], steel, 0, c, -s);
      }
    }
  }
  if (near) {
    for (let i = 0; i < 4; i++) plank(-0.187 + i * 0.115, 0.46, 0, 0.051, [1.05, 0.96, 1, 0.91][i]);
    for (let i = 0; i < 3; i++) plank(0.15 + i * 0.12 * tilt, 0.58 + i * 0.12, Math.PI / 2 - Math.atan(tilt), 0.052, [0.94, 1, 1.07][i]);
  } else {
    plank(-0.0145, 0.46, 0, 0.2235, 0.97);
    plank(0.15 + 0.12 * tilt, 0.7, Math.PI / 2 - Math.atan(tilt), 0.174, 0.98);
  }
  for (const x of supports) {
    const cast = (path, half = 0.028, color = iron) => profile(g, x, half, path, color);
    // One casting from the swept legs through the bearer to the back upright.
    cast(near ? [[-0.234, -0.018], [-0.18, -0.018], [-0.171, 0.09], [-0.12, 0.29], [-0.079, 0.344],
      [0.084, 0.344], [0.122, 0.3], [0.17, 0.09], [0.18, -0.018], [0.234, -0.018], [0.22, 0.1],
      [0.191, 0.338], [0.275, 0.849], [0.238, 0.855], [0.156, 0.425], [-0.22, 0.425], [-0.22, 0.38],
      [-0.182, 0.358], [-0.22, 0.1]]
      : [[-0.23, -0.018], [-0.18, -0.018], [-0.1, 0.35], [0.1, 0.35], [0.18, -0.018], [0.23, -0.018],
        [0.19, 0.36], [0.275, 0.85], [0.238, 0.85], [0.156, 0.425], [-0.17, 0.425]]);
    if (near) {
      for (const z of [-0.2, 0.2]) cast([[z - 0.054, -0.025], [z + 0.054, -0.025], [z + 0.054, 0.015], [z + 0.032, 0.044], [z - 0.032, 0.044], [z - 0.054, 0.015]], 0.044, foot);
      cast([[-0.11, 0.46], [-0.027, 0.46], [-0.045, 0.48], [-0.092, 0.48]], 0.04);
    }
    // The arm curls forward, then returns to the seat one slat behind the nose.
    cast(near ? [[-0.092, 0.465], [-0.051, 0.465], [-0.06, 0.514], [-0.073, 0.54], [-0.125, 0.595],
      [-0.134, 0.61], [-0.133, 0.621], [-0.12, 0.634], [-0.06, 0.651], [0.066, 0.66], [0.17, 0.653],
      [0.18, 0.693], [0.06, 0.7], [-0.067, 0.69], [-0.131, 0.674], [-0.151, 0.664], [-0.166, 0.651],
      [-0.175, 0.635], [-0.178, 0.616], [-0.175, 0.597], [-0.163, 0.576], [-0.112, 0.526], [-0.1, 0.505]]
      : [[-0.1, 0.46], [-0.06, 0.46], [-0.122, 0.63], [0.17, 0.655], [0.18, 0.693], [-0.18, 0.663]], 0.031);
  }
  if (near) profile(g, 0, 0.73, [[-0.02, 0.305], [0.02, 0.305], [0.02, 0.36], [-0.02, 0.36]], foot);
  return g.mesh().geometry;
}

// Only the warm vertices are timber. The instance colour stains those, leaving the
// iron and the bolt heads neutral. The city's wood scan runs along the local X axis.
function finish(s) {
  Object.assign(s.uniforms, GRAIN);
  const vary = 'varying vec3 vBoard; varying vec3 vAlong;\n';
  s.vertexShader = vary + s.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    bool wood = color.r > color.b;
    if (!wood) vColor.rgb = pow(color, vec3(2.2));
    vAlong = normalize(mat3(modelViewMatrix) * instanceMatrix[0].xyz);
    vec2 board = abs(normal.y) > 0.7 ? position.xz : position.xy;
    vBoard = vec3(board * vec2(0.78, 1.25) + fract(instanceMatrix[3].xz), wood ? 1.0 : 0.0);
  `);
  s.fragmentShader = vary + GRAIN_GLSL + s.fragmentShader
    .replace('#include <color_fragment>', `
      #include <color_fragment>
      vec4 grain = grainOf(texture(uGrain, vec3(vBoard.xy, ${LAYER.wood}.0)));
      diffuseColor.rgb *= mix(1.0, clamp(grain.z, 0.35, 1.8), vBoard.z);
    `)
    .replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 across = cross(vAlong, normal);
      normal = normalize(normal + (grain.x * vAlong + grain.y * across) * vBoard.z * 0.65);
      roughnessFactor = mix(0.52, 0.79, vBoard.z);
    `);
}

// Two draws for the city. Compact the instances only on a change of membership,
// as for the park flowers. Never move a bench between levels during a render pass.
function buildBenches() {
  if (!places.length) return;
  loadGrain();
  const mat = std({ vertexColors: true, roughness: 0.72 }, 'bench', finish);
  for (const near of [true, false]) {
    const mesh = new THREE.InstancedMesh(model(near), mat, places.length);
    mesh.setColorAt(0, places[0].stain);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.count = 0;
    if (BAKED) drawBaked(mesh);
    scene.add(mesh);
    levels.push({ mesh, ids: new Int32Array(places.length).fill(-1) });
  }
}

function benchLod(x, z, h, range) {
  if (!levels.length) return;
  const far = Math.max(180, range), h2 = h * h * 0.25;
  for (const level of levels) { level.n = 0; level.changed = false; }
  for (let i = 0; i < places.length; i++) {
    const p = places[i], d2 = (p.x - x) ** 2 + (p.z - z) ** 2 + h2;
    if (d2 > far * far) continue;
    const level = levels[d2 < 38 * 38 ? 0 : 1], k = level.n++;
    if (level.ids[k] === i) continue;
    level.ids[k] = i;
    level.mesh.setMatrixAt(k, p.m);
    level.mesh.setColorAt(k, p.stain);
    level.changed = true;
  }
  for (const { mesh, n, changed } of levels) {
    if (changed) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    if (changed || mesh.count !== n) mesh.boundingSphere = null;
    mesh.count = n;
    mesh.visible = n > 0;
  }
}

export { bench, benchLod, buildBenches };
