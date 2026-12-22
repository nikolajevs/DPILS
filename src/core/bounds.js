import * as THREE from 'three';

/* The bounds of the big geometries of the city, millions of points at the load. three reads each point through its
   attribute (getX, getY, getZ, a vector, a call a point); here straight from the array: the same boxes and spheres in a
   fifth of the time. An interleaved or packed position goes three's way. */
const plain = p => !p.isInterleavedBufferAttribute && !p.normalized && p.itemSize === 3 && p.array instanceof Float32Array;

// the box of the points of the index from a up to b
function indexBox(g, a, b, box = new THREE.Box3()) {
  const p = g.attributes.position, ix = g.index.array;
  if (!plain(p)) { const v = new THREE.Vector3(); box.makeEmpty(); for (let j = a; j < b; j++) box.expandByPoint(v.fromBufferAttribute(p, ix[j])); return box; }
  const A = p.array; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let j = a; j < b; j++) { const k = 3 * ix[j], x = A[k], y = A[k + 1], z = A[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  box.min.set(x0, y0, z0); box.max.set(x1, y1, z1); return box;
}
// geometry.computeBoundingSphere: round the middle of the box of all its points
function boundSphere(g) {
  const p = g.attributes.position;
  if (!p || !p.count || !plain(p) || g.morphAttributes.position) { g.computeBoundingSphere(); return; }
  const A = p.array, n = 3 * p.count; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let k = 0; k < n; k += 3) { const x = A[k], y = A[k + 1], z = A[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5; let m = 0;
  for (let k = 0; k < n; k += 3) { const dx = cx - A[k], dy = cy - A[k + 1], dz = cz - A[k + 2], d = dx * dx + dy * dy + dz * dz; if (d > m) m = d; }
  if (!(m < Infinity)) { g.computeBoundingSphere(); return; }   // a broken point: three tells of it
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(m));
}

export { boundSphere, indexBox };
