import * as THREE from 'three';
import { buildingAt } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { walkH } from '../world/walkgrid.js';
import { scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { breakPane, brokenNear, mendPanes } from '../render/broken-glass.js';

/* ---------- windows that break ----------
   A bullet that strikes the glass of a house breaks the pane (the shader draws the hole: src/render/broken-glass.js),
   a grenade breaks the panes of the walls round it. The shards fall from the frame, tumbling and glinting, ring on the
   pavement and lie there for a while; mp.js plays the crash of the pane and the tinkle of the shards (onGlass).
   Where the glass is: the bay and storey grid of the house (BLD.win from src/buildings/buildings.js: the facade row, the
   plinth, the storey, the bay; a standard block: windows all along the storey) — a pane sits in the middle of its bay,
   from a third of the storey up. The shader then breaks only what is glass in the atlas. Every page sees the same shots
   and blasts, so every page breaks the same windows; a new round mends them (clearGlass). */
function glassAt(s) {
  const w = s.b && s.b.win; if (!w || !s.e) return false;
  const [arow, yb, fh, bay] = w, ly = s.y - terrainH(s.x, s.z) - yb; if (ly < 0.4) return false;
  const fy = (ly / fh) % 1; if (fy < 0.3 || fy > 0.88) return false;
  if (arow < 0) return true;
  if (arow === 7 || arow === 8 || arow === 11) return false;   // sheds and garages: hardly a window
  const [ax, az, ex, ez] = s.e, L = Math.hypot(ex, ez); if (L < bay * 0.55) return false;   // a blank wall
  const cw = L / Math.max(1, Math.round(L / bay)), fx = (((s.x - ax) * ex + (s.z - az) * ez) / L / cw) % 1;
  return fx > 0.2 && fx < 0.8;
}

/* the shards: thin slivers of glass, an instanced pool */
const MAX = 400, LIE = 14;
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.3, 0, 0.5, -0.4, 0, 0.05, 0.6, 0, 0.5, -0.4, 0, 0.35, 0.35, 0, 0.05, 0.6, 0], 3));
geo.computeVertexNormals();
const mat = worldSpace(new THREE.MeshStandardMaterial({ color: 0xd4e6ec, roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.72, side: THREE.DoubleSide, forceSinglePass: true }));
const mesh = new THREE.InstancedMesh(geo, mat, MAX);
mesh.count = 0; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.userData.noProbe = true; scene.add(mesh);
const shards = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), Pv = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
let glassFn = null;
const onGlass = fn => { glassFn = fn; };   // fn(kind, [x, y, z], strength): 'break' a pane gone, 'tink' a shard landing

// n shards out of a pane round (x, y, z) on a wall facing (nx, nz): spread w along the wall, h up; out: how hard they leave
function spill(x, y, z, nx, nz, n, w, h, out) {
  for (let i = 0; i < n; i++) {
    if (shards.length >= MAX) shards.shift();
    const a = rnd(-w, w), s = rnd(0.035, 0.14);
    shards.push({ x: x - nz * a + nx * 0.06, y: y + rnd(-h, h), z: z + nx * a + nz * 0.06, vx: nx * rnd(0.1, out) + rnd(-0.4, 0.4), vy: rnd(-0.6, 1.1), vz: nz * rnd(0.1, out) + rnd(-0.4, 0.4),
      rx: rnd(0, 6.28), ry: rnd(0, 6.28), rz: rnd(0, 6.28), wx: rnd(-14, 14), wy: rnd(-9, 9), wz: rnd(-14, 14), s, t: 0, down: false, rung: false });
  }
}

// a bullet met a wall (the refined hit of impacts.js: point, normal, building, edge): true when it struck the glass
function glassHit(s) {
  if (s.kind !== 'wall' || !glassAt(s)) return false;
  const [nx, , nz] = s.n;
  if (brokenNear(s.x, s.y, s.z, 0.8)) { spill(s.x, s.y, s.z, nx, nz, 3, 0.3, 0.3, 0.8); return true; }   // through the hole: the last splinters
  breakPane(s.x, s.y, s.z, rnd(0.01, 0.99));
  spill(s.x, s.y, s.z, nx, nz, 18, 0.55, 0.45, 1.6);
  if (glassFn) glassFn('break', [s.x, s.y, s.z], 0.8);
  return true;
}

// a grenade went off at (x, y, z), reach R: the panes round it break (the shader), the shards fall from the walls the
// blast faces: a ring of rays finds them, a few storeys up and down
function glassBlast(x, y, z, R) {
  breakPane(x, y, z, 10 + R);
  let any = 0;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * 6.283, dx = Math.cos(a), dz = Math.sin(a);
    for (let t = 0.5; t < R; t += 0.5) {
      const px = x + dx * t, pz = z + dz * t, b = buildingAt(px, pz); if (!b) continue;
      const w = b.win; if (!w || w[0] === 7 || w[0] === 8 || w[0] === 11) break;
      const g = terrainH(px, pz), [, yb, fh] = w, top = g + (b.top || 12);
      for (let f = 0; f < 40; f++) {
        const yy = g + yb + (f + 0.6) * fh; if (yy > top) break;
        const dy = yy - y; if (t * t + dy * dy > R * R) continue;
        spill(px - dx * 0.1, yy, pz - dz * 0.1, -dx, -dz, 5, 0.7, 0.5, 2.2); any++;
      }
      break;
    }
  }
  if (any && glassFn) glassFn('break', [x, y, z], Math.min(1.6, 0.8 + any * 0.06));
}

function tickGlass(dt) {
  if (!shards.length) { mesh.count = 0; return; }
  let n = 0;
  for (let i = 0; i < shards.length; i++) {
    const p = shards[i]; p.t += dt;
    if (p.t > LIE) continue;
    if (!p.down) {
      p.vy -= 9.81 * dt; const k = Math.max(0, 1 - 0.6 * dt); p.vx *= k; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
      const g = terrainH(p.x, p.z) + walkH(p.x, p.z) + 0.006;
      if (p.y < g) {
        p.y = g;
        if (!p.rung && glassFn && p.vy < -2.5 && Math.random() < 0.35) glassFn('tink', [p.x, p.y, p.z], Math.min(1, -p.vy / 9));
        p.rung = true;
        if (p.vy < -1.5) { p.vy *= -0.18; p.vx *= 0.4; p.vz *= 0.4; p.wx *= 0.3; p.wz *= 0.3; }
        else { p.down = true; p.rx = Math.PI / 2; p.rz = 0; }   // lies flat on the ground
      }
    }
    const s = p.s * (p.t > LIE - 1 ? LIE - p.t : 1);
    E.set(p.rx, p.ry, p.rz); Q.setFromEuler(E); S.set(s, s, s); Pv.set(p.x, p.y, p.z);
    M.compose(Pv, Q, S); mesh.setMatrixAt(n, M); shards[n++] = p;
  }
  shards.length = n; mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
}
function clearGlass() { shards.length = 0; mesh.count = 0; mendPanes(); }
const glassSamples = () => [new THREE.InstancedMesh(geo, mat, 1)];   // for the warm-up of the shaders (mp.js loadModels)

export { clearGlass, glassBlast, glassHit, glassSamples, onGlass, tickGlass };
