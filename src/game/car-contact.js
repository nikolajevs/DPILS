import * as THREE from 'three';
import { worldSpace } from '../render/world-space.js';
import { shadeGround, shadeKind } from '../world/road-surface.js';

/* The light the car takes from the ground it stands on (the silhouette in the sun and under the lamps is the shadow
   maps'). Without it a car hangs over the road: the owner said it "floats". Three parts, one picture a kind, laid out on
   the ground round the body: under the floor (SHADE of the light gone, half of that at the edge of the body and dark
   within its own clearance), a tight fringe outside of it, and a black patch where each tyre meets the road. */
const SHADE = 0.88, FRINGE = 0.11, MARGIN = 0.42, MW = 192, MH = 96;
const masks = new Map();
function contactMask(s) {
  if (masks.has(s)) return masks.get(s);
  const rgba = new Uint8Array(MW * MH * 4), { x0, z0, L, W } = area(s), cx = (s.x0 + s.x1) / 2, hx = (s.x1 - s.x0) / 2, R = 0.22, tw = s.wheelR * 0.3;
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const x = x0 + (i + 0.5) / MW * L, z = z0 + (j + 0.5) / MH * W;
    const qx = Math.abs(x - cx) - hx + R, qz = Math.abs(z) - s.hw + R, d = R - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);   // into the body's outline, metres; below 0 outside it
    const edge = 1 - THREE.MathUtils.smoothstep(-d, MARGIN * 0.5, MARGIN);
    const floor = SHADE * (d > 0 ? 0.5 + 0.5 * d / Math.hypot(d, s.clear) : 0.5 * Math.exp(d / FRINGE) * edge);
    let tyre = 0;
    for (const wx of [s.wb / 2, -s.wb / 2]) for (const wz of [s.track / 2, -s.track / 2]) {
      const a = Math.min(Math.abs(x - wx), s.wheelR), gap = s.wheelR - Math.sqrt(s.wheelR * s.wheelR - a * a), out = Math.max(0, Math.abs(z - wz) - tw);
      tyre = Math.max(tyre, 0.95 * Math.exp(-gap / 0.045 - out / 0.05));   // the gap between the tread and the road, and the way from its side
    }
    rgba[(j * MW + i) * 4 + 3] = 255 * (1 - (1 - floor) * (1 - tyre));
  }
  const mask = new THREE.DataTexture(rgba, MW, MH);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  masks.set(s, mask); return mask;
}
const area = s => ({ x0: s.x0 - MARGIN, z0: -s.hw - MARGIN, L: s.x1 - s.x0 + 2 * MARGIN, W: 2 * (s.hw + MARGIN) });

/* The shade lies on the drawn ground (shadeGround: the asphalt, the pavements, the tops of the kerb stones) as a grid of
   cells about 35 cm across in the car's own frame (x along the car, z across). A cell whose corners differ by more than
   STEP is looked at along its edges: halving an edge five times finds a kerb or a step to a centimetre, and a jump that
   stays there is a step, not a slope. The cell is cut along the line through its two step points: each half lies on its
   own surface right up to the edge, and a strip down the face of the step joins them. Up from the asphalt that face is
   the kerb stone's, 4 cm in front of where the asphalt ends, and its top is 2 cm above the pavement: the strip and the
   upper half go out to it and up to it. Two corners joined by one flat triangle across a pavement edge made the shade
   hang 14 cm above the road on one side and sink 6 cm into the pavement on the other.
   The same grid tells where the floor of the car touches the ground: the scrape of car-belly.mjs is read off it. */
const CELL = 0.35, STEP = 0.04, BAND = 0.12, LIFT = 0.012, FACE = 0.01, KERB_FACE = 0.04, KERB_TOP = 0.02, PER_CELL = 18;
const ROAD = 1, WALK = 2, KERB = 3;

export function makeCarContact(s) {
  const { x0, z0, L, W } = area(s), nx = Math.ceil(L / CELL), nz = Math.ceil(W / CELL);
  const verts = nx * nz * PER_CELL, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(verts * 2), 2).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(verts * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + L / 2, 0, 0), Math.hypot(L / 2, W / 2, 2));
  const mat = worldSpace(new THREE.MeshBasicMaterial({
    map: contactMask(s), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    side: THREE.DoubleSide, forceSinglePass: true,   // the strips down the steps face either way; one layer: no second pass for the back faces
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'car-contact';
  mesh.userData.noProbe = true;
  const n = (nx + 1) * (nz + 1);
  mesh.userData.grid = {
    nx, nz, x0, z0, L, W, lip: KERB_TOP, h: new Float32Array(n), kind: new Uint8Array(n),
    // the step found on each edge, kept for the two cells that share it: [t, h at its start, h at its end, kerb] or null
    across: new Array(nx * (nz + 1)), along: new Array((nx + 1) * nz),
  };
  mesh.visible = false;
  return mesh;
}

export function placeCarContact(mesh, c, near) {
  if (!near || !c.parts) { mesh.visible = false; return; }
  const angle = c.yaw + Math.PI / 2;
  const cache = mesh.userData;
  if (mesh.position.x !== c.x || mesh.position.z !== c.z || mesh.position.y !== c.y || mesh.rotation.y !== angle || cache.pitch !== c.pitch || cache.roll !== c.roll) {
    cache.contact = layShade(mesh.geometry, cache.grid, c, angle);
    mesh.position.set(c.x, c.y, c.z);
    mesh.rotation.y = angle;
    cache.pitch = c.pitch; cache.roll = c.roll;
  }
  mesh.visible = cache.contact;
}

function layShade(geo, g, c, angle) {
  const { nx, nz, x0, z0, L, W, h: H, kind: K, across, along } = g;
  const cos = Math.cos(angle), sin = Math.sin(angle), pitch = Math.tan(c.pitch), roll = Math.tan(c.roll), y0 = c.y;
  const ground = (x, z) => shadeGround(c.x + cos * x + sin * z, c.z - sin * x + cos * z, y0);
  const gx = i => x0 + i * L / nx, gz = j => z0 + j * W / nz, gh = (i, j) => H[j * (nx + 1) + i];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i; H[k] = ground(gx(i), gz(j)); K[k] = shadeKind; }
  across.fill(undefined); along.fill(undefined);
  // the step between two grid points, or null where the ground between them is smooth
  const stepOn = (ax, az, bx, bz, ha, hb, ka, kb) => {
    if (Math.abs(hb - ha) < STEP) return null;
    let t0 = 0, t1 = 1, h0 = ha, h1 = hb;
    for (let k = 0; k < 5; k++) {
      const t = (t0 + t1) / 2, hm = ground(ax + (bx - ax) * t, az + (bz - az) * t);
      if (Math.abs(hm - h0) > Math.abs(h1 - hm)) { t1 = t; h1 = hm; } else { t0 = t; h0 = hm; }
      if (k === 1 && Math.abs(h1 - h0) < 0.4 * Math.abs(hb - ha)) return null;   // a quarter of the way, a quarter of the rise: a slope
    }
    // the levels a hand's width either side, past any narrow strip at the foot or the top of the step
    const w = BAND / Math.hypot(bx - ax, bz - az);
    if (t0 > w) { h0 = ground(ax + (bx - ax) * (t0 - w), az + (bz - az) * (t0 - w)); ka = shadeKind; } else h0 = ha;
    if (t1 < 1 - w) { h1 = ground(ax + (bx - ax) * (t1 + w), az + (bz - az) * (t1 + w)); kb = shadeKind; } else h1 = hb;
    if (Math.abs(h1 - h0) < 0.7 * Math.abs(hb - ha)) return null;
    const [lo, hi] = h0 < h1 ? [ka, kb] : [kb, ka];
    return [(t0 + t1) / 2, h0, h1, lo === ROAD && (hi === WALK || hi === KERB) && Math.abs(h1 - h0) < 0.35];
  };
  const kindAt = (i, j) => K[j * (nx + 1) + i];
  const acrossAt = (i, j) => {   // the edge (i, j)–(i + 1, j)
    const k = j * nx + i;
    if (across[k] === undefined) across[k] = stepOn(gx(i), gz(j), gx(i + 1), gz(j), gh(i, j), gh(i + 1, j), kindAt(i, j), kindAt(i + 1, j));
    return across[k];
  };
  const alongAt = (i, j) => {   // the edge (i, j)–(i, j + 1)
    const k = j * (nx + 1) + i;
    if (along[k] === undefined) along[k] = stepOn(gx(i), gz(j), gx(i), gz(j + 1), gh(i, j), gh(i, j + 1), kindAt(i, j), kindAt(i, j + 1));
    return along[k];
  };

  const pos = geo.attributes.position.array, uv = geo.attributes.uv.array, rgba = geo.attributes.color.array;
  let n = 0, visible = false;
  const put = (x, z, h, face = 1) => {
    pos[3 * n] = x; pos[3 * n + 1] = h - y0 + LIFT; pos[3 * n + 2] = z;
    uv[2 * n] = (x - x0) / L; uv[2 * n + 1] = (z - z0) / W;
    const shade = 1 - THREE.MathUtils.smoothstep(y0 + x * pitch + z * roll - h, 0.18, 0.65);
    rgba[4 * n + 3] = shade * face;   // fade the lifted end while the other axle still casts contact shade
    if (shade > 0.02) visible = true;
    n++;
  };
  const fan = p => { for (let k = 1; k + 1 < p.length; k++) { put(...p[0]); put(...p[k]); put(...p[k + 1]); } };
  const ring = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c4 = [gh(i, j), gh(i + 1, j), gh(i + 1, j + 1), gh(i, j + 1)];
    if (Math.max(...c4) - Math.min(...c4) < STEP) { fan([[gx(i), gz(j), c4[0]], [gx(i + 1), gz(j), c4[1]], [gx(i + 1), gz(j + 1), c4[2]], [gx(i), gz(j + 1), c4[3]]]); continue; }
    // the cell's border in order: its corners, and the steps on its edges with the heights on their two sides
    const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    ring.length = 0;
    let cuts = 0, kerb = false;
    for (let k = 0; k < 4; k++) {
      const [ci, cj] = corners[k], [di, dj] = corners[(k + 1) % 4];
      ring.push([gx(ci), gz(cj), c4[k]]);
      const e = k === 0 ? acrossAt(i, j) : k === 1 ? alongAt(i + 1, j) : k === 2 ? acrossAt(i, j + 1) : alongAt(i, j);
      if (!e) continue;
      const fwd = k < 2, t = fwd ? e[0] : 1 - e[0];
      ring.push([gx(ci) + (gx(di) - gx(ci)) * t, gz(cj) + (gz(dj) - gz(cj)) * t, fwd ? e[1] : e[2], fwd ? e[2] : e[1]]);
      cuts++; kerb ||= e[3];
    }
    if (cuts !== 2) { fan(ring.filter(p => p.length === 3)); continue; }   // a step that ends inside the cell: two flat triangles
    const a = ring.findIndex(p => p.length === 4), b = ring.findIndex((p, k) => k > a && p.length === 4), A = ring[a], B = ring[b];
    // one side: the step at a (its far height), the corners between, the step at b (its near height); the other: the rest
    const one = [[A[0], A[1], A[3]], ...ring.slice(a + 1, b), [B[0], B[1], B[2]]];
    const two = [[B[0], B[1], B[3]], ...ring.slice(b + 1), ...ring.slice(0, a), [A[0], A[1], A[2]]];
    const lowOne = A[3] + B[2] < A[2] + B[3], low = lowOne ? one : two, high = lowOne ? two : one;
    // out of the step towards the low side
    const ex = B[0] - A[0], ez = B[1] - A[1], el = Math.hypot(ex, ez) || 1;
    let ox = 0, oz = 0;
    for (let k = 1; k < low.length - 1; k++) { ox += low[k][0] - A[0]; oz += low[k][1] - A[1]; }
    const dot = (ox * ex + oz * ez) / el; ox -= dot * ex / el; oz -= dot * ez / el;
    const ol = Math.hypot(ox, oz) || 1, out = kerb ? KERB_FACE : FACE, top = kerb ? KERB_TOP : 0;
    ox *= out / ol; oz *= out / ol;
    // the upper side reaches out to the face and over the top of the kerb; its ends are the first and the last point
    const hs = high.length - 1;
    high[0] = [high[0][0] + ox, high[0][1] + oz, high[0][2] + top]; high[hs] = [high[hs][0] + ox, high[hs][1] + oz, high[hs][2] + top];
    fan(low); fan(high);
    const [p, q] = lowOne ? [high[hs], high[0]] : [high[0], high[hs]];   // the upper ends at A and at B
    const pl = lowOne ? low[0] : low[low.length - 1], ql = lowOne ? low[low.length - 1] : low[0];
    // half as dark: it stands in front of the lower shade, and the two together drew a black line along a low step
    put(p[0], p[1], p[2], 0.5); put(q[0], q[1], q[2], 0.5); put(q[0], q[1], ql[2], 0.5);
    put(p[0], p[1], p[2], 0.5); put(q[0], q[1], ql[2], 0.5); put(p[0], p[1], pl[2], 0.5);
  }
  geo.setDrawRange(0, n);
  geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = geo.attributes.color.needsUpdate = true;
  return visible;
}
