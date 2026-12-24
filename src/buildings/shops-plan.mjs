/* ---------- the Maxima stores: hollow halls the game walks and shoots in ----------
   One plan for the page and for the game server, as for the warehouses (warehouses.mjs). A store with a building of
   its own (Piekrastes, Smilšu, Aveņu, Arhitektu, Maxima XX) and the mall on Strādnieku are halls: walls WALL_T thick,
   a door at the photographed entrance, gondola shelves inside. A store that is a tenant of a hollow house (Arodu,
   Kandavas) keeps that house and gets a shop door on the glazed front. Heights of the halls are the drawn ones of
   shops.js, so the page and the server agree even where the cadastre is lower. */

import { WALL_T, area2, edgeDist, footprints, insetOk, obb, offsetRing, pip, rect } from './warehouses.mjs';

const DOOR = { w: 2.8, h: 2.45 };
const STORES = [
  { a: 'Piekrastes iela 29', k: 'box', p: [-529, -1895], e: [-533.7, -1877.7], h: 5.0, gW: 5.6 },
  { a: 'Smilšu iela 98A', k: 'box', p: [824.7, -760.3], pk: [811.9, -776.6], h: 4.8, gW: 7.2 },
  { a: 'Aveņu iela 35B', k: 'box', p: [-867.7, -2435.4], e: [-865.1, -2447.6], h: 5.4, gW: 6.4 },
  { a: 'Arhitektu iela 3', k: 'box', p: [1230.9, -1012.4], e: [1257.4, -1029.1], h: 6.2, gW: 8.4 },
  { a: 'Cietokšņa iela 60', k: 'box', p: [-1183.7, 844.8], e: [-1224.4, 804.6], pk: [-1151.2, 829.1], h: 6.6, gW: null, xx: true, back: [-1187.1, 897.4] },
  { a: 'Strādnieku iela 103', k: 'mall', p: [1215.2, 153.3], e: [1204, 165.7], h: 9.3, ceil: 3.35, gW: 2.3 },
];
const TENANTS = [
  { a: 'Arodu iela 15', p: [-59.5, 576], e: [-52.0, 586.0], pk: [-5.8, 546.7], w: 2.6 },
  { a: 'Kandavas iela 5', p: [-1688, 991.4], e: [-1676.6, 999.1], pk: [-1676.6, 999.1], w: 2.4 },
];

function ringOf(rec, dec) {
  const r0 = rec[7]; if (!r0 || r0.length < 6) return null;
  let r = Array.from(dec(r0)); if (r.length < 6) return null;
  if (area2(r) < 0) { const n = r.length >> 1, o = []; for (let i = n - 1; i >= 0; i--) o.push(r[2 * i], r[2 * i + 1]); r = o; }
  return r;
}
function hostOf(B, dec, p) {
  for (let id = 0; id < B.length; id++) {
    const rec = B[id]; if (!rec) continue; const r = ringOf(rec, dec); if (r && pip(p[0], p[1], r)) return { id, rec, outer: r };
  }
  return null;
}
function edgesOf(r) {
  const n = r.length >> 1, E = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = r[2 * i], az = r[2 * i + 1], bx = r[2 * j], bz = r[2 * j + 1], L = Math.hypot(bx - ax, bz - az) || 1;
    E.push({ i, x1: ax, z1: az, tx: (bx - ax) / L, tz: (bz - az) / L, nx: (bz - az) / L, nz: -(bx - ax) / L, L });
  }
  return E;
}
function frontEdge(r, S) {
  const E = edgesOf(r); let best = 0, bs = 1e9;
  for (const e of E) {
    if (e.L < 6) continue;
    const mx = e.x1 + e.tx * e.L / 2, mz = e.z1 + e.tz * e.L / 2; let s;
    if (S.e) { const t = Math.max(0, Math.min(1, ((S.e[0] - e.x1) * e.tx + (S.e[1] - e.z1) * e.tz) / e.L)); s = Math.hypot(S.e[0] - e.x1 - e.tx * e.L * t, S.e[1] - e.z1 - e.tz * e.L * t); }
    else if (S.pk) { const dx = S.pk[0] - mx - e.nx * 4, dz = S.pk[1] - mz - e.nz * 4, d = Math.hypot(dx, dz) || 1; s = d - 30 * (dx * e.nx + dz * e.nz) / d - 0.25 * Math.min(e.L, 40); }
    else s = Math.hypot(S.p[0] - mx, S.p[1] - mz);
    if (s < bs) { bs = s; best = e.i; }
  }
  return best;
}
const along = (e, q) => (q[0] - e.x1) * e.tx + (q[1] - e.z1) * e.tz;
function nearestEdge(E, q) {
  let bi = 0, bd = 1e9;
  for (const e of E) {
    if (e.L < 3) continue;
    const t = Math.max(0, Math.min(1, along(e, q) / e.L)), d = Math.hypot(q[0] - e.x1 - e.tx * e.L * t, q[1] - e.z1 - e.tz * e.L * t);
    if (d < bd) { bd = d; bi = e.i; }
  }
  return { i: bi, d: bd };
}
function tryDoor(outer, inner, e, s, W, H, other, id, doors) {
  if (e.L < W + 1.2) return false;
  s = Math.max(W / 2 + 0.45, Math.min(e.L - W / 2 - 0.45, s));
  const x = e.x1 + e.tx * s, z = e.z1 + e.tz * s;
  for (const [a, d] of [[0, 0.9], [0, 2.4], [-W / 2, 1.1], [W / 2, 1.1]]) {
    const px = x + e.tx * a + e.nx * d, pz = z + e.tz * a + e.nz * d;
    if (other(id, px, pz) || pip(px, pz, outer)) return false;
  }
  for (const a of [-W / 2 - 0.15, 0, W / 2 + 0.15]) if (!pip(x + e.tx * a - e.nx * (WALL_T + 0.7), z + e.tz * a - e.nz * (WALL_T + 0.7), inner)) return false;
  if (doors.some(d => Math.hypot(d.x - x, d.z - z) < (d.w + W) / 2 + 1.4)) return false;
  doors.push({ x, z, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, w: W, ht: H, gate: false, edge: e.i, s });
  return true;
}
function placeDoor(outer, inner, E, S, W, H, other, id, doors) {
  const fi = frontEdge(outer, S), e = E[fi], q = S.e || S.pk || S.p;
  const gw = S.gW == null ? Math.min(e.L - 1.2, Math.max(6, e.L * 0.55)) : Math.min(e.L - 1.2, S.gW);
  const sc = Math.max(gw / 2 + 0.7, Math.min(e.L - gw / 2 - 0.7, along(e, q)));
  for (const ds of [0, 1.2, -1.2, 2.4, -2.4, 3.6, -3.6]) if (tryDoor(outer, inner, e, sc + ds, W, H, other, id, doors)) return true;
  for (const f of E.slice().sort((a, b) => b.L - a.L)) if (tryDoor(outer, inner, f, f.L / 2, W, H, other, id, doors)) return true;
  return false;
}
function shopProps(inner, doors, id, ceil) {
  const ob = obb(inner); if (!ob) return [];
  const props = [], ux = ob.ux, uz = ob.uz, vx = -uz, vz = ux;
  const clear = (cx, cz, ha, hb, doorGap = 2.6) => {
    const q = rect(cx, cz, ux, uz, ha + 0.7, hb + 0.7);
    for (let k = 0; k < 8; k += 2) if (!pip(q[k], q[k + 1], inner)) return false;
    if (!pip(cx, cz, inner) || edgeDist(inner, cx, cz) < Math.min(ha, hb) + 0.7) return false;
    for (const d of doors) { const ix = d.x - d.nx * (WALL_T + 1.4), iz = d.z - d.nz * (WALL_T + 1.4); if (Math.hypot(cx - ix, cz - iz) < d.w / 2 + doorGap + Math.max(ha, hb)) return false; }
    for (const p of props) if (Math.hypot(cx - p.cx, cz - p.cz) < Math.max(ha, hb) + Math.max(p.ha, p.hb) + 0.5) return false;
    return true;
  };
  const d0 = doors[0];
  if (d0) for (const along of [3.6, -3.6, 5.0, -5.0, 2.4, -2.4]) {
    const cx = d0.x - d0.nx * (WALL_T + 4.2) + d0.tx * along, cz = d0.z - d0.nz * (WALL_T + 4.2) + d0.tz * along;
    if (clear(cx, cz, 1.3, 0.45, 1.5)) { props.push({ cx, cz, ux: d0.tx, uz: d0.tz, ha: 1.3, hb: 0.45, ht: 1.05, kind: 2 }); break; }
  }
  const cap = Math.min(56, Math.max(16, Math.round(4 * ob.a * ob.b / 22)));
  const rows = Math.max(1, Math.floor((2 * ob.b - 1.2) / 3.4)), cols = Math.max(1, Math.floor((2 * ob.a - 1.6) / 4.6));
  for (let rI = 0; rI < rows && props.length < cap; rI++) {
    const v = (rI - (rows - 1) / 2) * 3.4;
    for (let cI = 0; cI < cols && props.length < cap; cI++) {
      const u = (cI - (cols - 1) / 2) * 4.6, cx = ob.cx + ux * u + vx * v, cz = ob.cz + uz * u + vz * v;
      if (clear(cx, cz, 1.7, 0.38)) props.push({ cx, cz, ux, uz, ha: 1.7, hb: 0.38, ht: Math.min(1.85, ceil - 0.7), kind: 0 });
    }
  }
  if (!props.length && clear(ob.cx, ob.cz, 0.8, 0.4)) props.push({ cx: ob.cx, cz: ob.cz, ux, uz, ha: 0.8, hb: 0.4, ht: 1.6, kind: 0 });
  return props;
}

function shopPlans(B, dec, holesOf, fp = footprints(B, dec)) {
  const { other } = fp, plans = new Map();
  for (const S of STORES) {
    const host = hostOf(B, dec, S.p); if (!host) continue;
    const { id, rec, outer } = host;
    if (holesOf(id, [outer]).length) continue;
    const inner = offsetRing(outer, -WALL_T); if (!insetOk(outer, inner)) continue;
    const E = edgesOf(outer), doors = [], H = Math.min(DOOR.h, (S.ceil || S.h) - 0.7);
    if (!placeDoor(outer, inner, E, S, S.k === 'mall' ? 2.4 : DOOR.w, H, other, id, doors)) continue;
    if (S.back) {
      const n = nearestEdge(E, S.back);
      if (n.d < 16 && n.i !== doors[0].edge) tryDoor(outer, inner, E[n.i], along(E[n.i], S.back), 2.4, H, other, id, doors);
    }
    if (S.k === 'mall') {
      const F0 = E[frontEdge(outer, S)];
      for (const e of E) {
        if (e.i === F0.i || e.L < 4 || e.nx * F0.nx + e.nz * F0.nz < 0.985) continue;
        tryDoor(outer, inner, e, e.L / 2, 2.2, H, other, id, doors);
      }
    }
    const ceil = S.ceil || S.h - 0.50;
    plans.set(id, { id, shop: true, mall: S.k === 'mall', outer, inner, h: S.h, ceil, doors, props: shopProps(inner, doors, id, ceil), a: S.a });
  }
  return plans;
}

function shopDoors(homes, B, dec, fp = footprints(B, dec)) {
  const { other } = fp;
  for (const S of TENANTS) {
    const host = hostOf(B, dec, S.p); if (!host) continue;
    const p = homes.get(host.id); if (!p) continue;
    const outer = p.outer, inner = p.inner, E = edgesOf(outer), fi = frontEdge(outer, S), e = E[fi];
    const q = S.e || S.pk || S.p, gw = Math.min(e.L - 1.2, S.a.startsWith('Arodu') ? 12 : 14);
    const sc = Math.max(gw / 2 + 0.5, Math.min(e.L - gw / 2 - 0.5, along(e, q)));
    const hit = p.doors.find(d => d.edge === fi && Math.abs((d.s ?? along(e, [d.x, d.z])) - sc) < (d.w + S.w) / 2 + 0.6);
    if (hit) { hit.shop = true; hit.w = Math.max(hit.w, S.w); tenantShelves(p); continue; }
    const added = [];
    const ht = Math.min(2.35, (p.fh || 2.8) - 0.35);
    for (const ds of [0, 1.1, -1.1, 2.2, -2.2, 3.4, -3.4]) {
      if (tryDoor(outer, inner, e, sc + ds, S.w, ht, other, host.id, added)) {
        const d = added[0]; d.shop = true; d.k = 0;
        p.doors.push(d); break;
      }
    }
    tenantShelves(p);
  }
}

function tenantShelves(p) {
  const d = p.doors.find(q => q.shop); if (!d || !p.furn || p.shop) return;
  const ht = Math.min(1.85, (p.fh || 2.8) - 0.85);
  const put = (cx, cz, ha, hb, h, kind) => {
    if (!pip(cx, cz, p.inner) || edgeDist(p.inner, cx, cz) < 1.2) return;
    if (p.doors.some(q => Math.hypot(q.x - cx, q.z - cz) < 2.6)) return;
    if ((p.flights || []).some(s => Math.hypot(s.cx - cx, s.cz - cz) < s.ha + 2.2)) return;
    if (p.furn.some(f => Math.hypot(f.cx - cx, f.cz - cz) < 2.2)) return;
    p.furn.push({ cx, cz, ux: d.tx, uz: d.tz, ha, hb, y0: 0, ht: h, kind });
  };
  for (let row = 0; row < 3; row++) for (const side of [-2.5, 2.5]) put(d.x - d.nx * (3.4 + row * 3.1) + d.tx * side, d.z - d.nz * (3.4 + row * 3.1) + d.tz * side, 1.35, 0.36, ht, 7);
  put(d.x - d.nx * 4.4 + d.tx * 4.6, d.z - d.nz * 4.4 + d.tz * 4.6, 1.2, 0.42, 1.05, 7);
}

export { STORES, TENANTS, shopDoors, shopPlans };
