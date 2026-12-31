import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { P, keys } from './player.js';
import { walkLift } from '../world/terrain.js';
import { grassBack, grassCut } from '../world/grass.js';
import { resumeGame } from './pointer-lock.js';
import { camera, canvas, renderer, scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { addMover } from '../render/lamp-shadows.js';
import { $ } from '../core/env.js';
import { prop, onProps } from './props.js';
import { unpackLoot } from './loot-list.mjs';
import { gunModel, looseGun } from './avatar.js';
import { farLevel } from './far-models.js';
import { makePics, onPic, picUrl } from './inv-icons.js';
import { RULES, ITEMS, NADE, NAPALM, AMMO_BOX, AMMO_NAME, AMMO_SHORT, ARMS, KNIVES, SIGHT_KEYS, WEAPONS as WSRV, W_KNIFE, ammoOf, armOf, armOfKey, isDot, isKnife, isSightKey } from '../../server/combat.mjs';
import { groundH } from '../fortress/ground-height.js';
import { roofLift } from '../buildings/roofs.js';

/* ---------- the inventory ----------
   The server owns what a player carries (server/game.mjs: magazines, reserve, grenades, med kits); this module draws
   the items that lie on the map and the panel that shows the pockets (I). mp.js passes the data and the actions through
   bindInv, so there is no circle of imports. Items are picked up by walking over them; a taken item comes back after a
   while, and the server says so ('item' / 'took' messages). A death drops the own things of the fallen in a backpack
   where he fell ('bag' / 'bagEnd', server/game.mjs dropBag): it lies on the ground for a few minutes and is taken by
   walking over it too — what fits; the rest stays in it. The gun out of his hands lies beside it, a 'bag' with its
   index in gun (layGun below). The rounds are each gun's own: a crate on the map and a box in
   the pack ('a0'…'a8', AMMO_BOX of combat.mjs) fit one gun, named on the box's picture. */
const KINDS = {
  gun: { name: 'Оружие', color: 0xffc14b },
  ammo: { name: 'Патроны', color: 0x9aa85a, hint: 'коробка патронов к одному стволу' },
  nade: { name: 'Граната', color: 0x6d8a44, hint: 'до 2 готовы к броску, излишки — в рюкзак' },
  smoke: { name: 'Дымовая граната', color: 0x9fb4c4, hint: 'дымовая завеса на 15 с · до 2 готовы, излишки — в рюкзак' },
  napalm: { name: 'Напалм', color: 0xff6a2a, get hint() { return 'огонь на 8 с, ' + NAPALM.dps + ' урона/с, липнет и горит ещё 2 с, тушат вода и дым · до 2 готовы, излишки — в рюкзак'; } },
  med: { name: 'Аптечка', color: 0xf2f2f2, get hint() { return 'лечит ' + ITEMS.med.heal + ' HP · до 3 готовы, излишки — в рюкзак'; } },
  sight: { name: 'Коллиматор 510C', color: 0xff5040, hint: 'быстрый прицел с красной точкой, открытая рамка — хранится в рюкзаке, ставится на оружие' },
  mro: { name: 'Коллиматор MRO', color: 0xff5040, hint: 'быстрый прицел с красной точкой, трубка — хранится в рюкзаке, ставится на оружие' },
  optic: { name: 'Оптика 8x', color: 0x7fb2ff, hint: 'дальний зум с сеткой — хранится в рюкзаке, ставится на оружие' },
};
// the name of a stash key ('g0'…'g8' the guns, 'g20'…'g23' the knives, 'a0'…'a8' their rounds, the kinds): the bag hints, the pickup lines and
// the stash panel (stash.js)
const itemName = k => (armOfKey(k) >= 0 ? armOf(armOfKey(k)).name : ammoOf(k) >= 0 ? AMMO_NAME[ammoOf(k)] : KINDS[k] ? KINDS[k].name : k);
// { key: n } in words: the guns first, then the sights, then the kits and grenades, then the rounds — «SCAR-L, коллиматор, 2 × аптечка»
const KEY_ORDER = [...ARMS.map(w => 'g' + w), 'optic', 'sight', 'mro', 'med', 'nade', 'smoke', 'napalm', ...WSRV.map((w, i) => 'a' + i)];
const lowName = n => (/^.[a-zа-яё]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n);   // «Аптечка» → «аптечка», «M4A1» and «РГ-6» stay
const itemsLine = (it, max = 6) => {
  const keys = KEY_ORDER.filter(k => it && it[k] > 0), out = keys.slice(0, max).map(k => (it[k] > 1 ? it[k] + ' × ' : '') + lowName(itemName(k)));
  return out.join(', ') + (keys.length > max ? ' и ещё ' + (keys.length - max) : '');
};
const pickupName = it => it.kind === 'gun' ? itemName('g' + it.w) : it.kind === 'ammo' && it.w != null ? AMMO_NAME[it.w] : KINDS[it.kind].name;
const items = new Map();   // id → active pickup, with a model only near the player
let around = [], aroundAt = 0;   // of them those within reach of a model, gathered twice a second: there are thousands in the city
let cb = { useMed: () => {}, switchWeapon: () => {}, swap: () => {}, ready: () => {}, attach: () => {}, nade: () => {}, beep: () => {}, clank: () => {} };
const bindInv = f => { cb = f; };

/* ---------- the items on the map ---------- */
const GEO = { box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(0.12, 10, 8), ring: new THREE.CylinderGeometry(0.45, 0.45, 0.02, 20), tube: new THREE.CylinderGeometry(0.045, 0.045, 0.34, 14) };
const mat = c => worldSpace(new THREE.MeshLambertMaterial({ color: c }));
const gunRing = new THREE.RingGeometry(0.53, 0.56, 48).rotateX(-Math.PI / 2);
/* The ring under an item: one material for each kind, never disposed. Each item had its own, and it went with the item
   when the player was 185 m away: with the last ring its shader program went too. A respawn took all the rings of the old
   place away at once, and the first ring of the new one had its program compiled and linked anew in the very frame of
   the spawn, the page waiting for it. */
const RINGS = new Map();
function ringMat(kind) {
  let m = RINGS.get(kind);
  if (!m) { m = worldSpace(new THREE.MeshBasicMaterial({ color: KINDS[kind].color, transparent: true, opacity: kind === 'gun' ? 0.9 : 0.35, depthWrite: false })); m.userData.pooled = true; RINGS.set(kind, m); }
  return m;
}
const ringSample = () => new THREE.Mesh(gunRing, ringMat('gun'));   // for the warm-up of the shaders (mp.js loadModels)
function makeMesh(it) {
  const { kind } = it;
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.userData.body = body; g.add(body);
  fillBody(body, it);
  const ring = new THREE.Mesh(kind === 'gun' ? gunRing : GEO.ring, ringMat(kind));
  ring.position.y = 0.02; g.add(ring);
  g.userData.item = kind;
  return g;
}
/* готовая модель со Sketchfab (models/item_*.glb), а пока она едет — самодельный ящик из боксов */
function fillBody(body, { kind, w }) {
  const m = kind === 'gun' ? gunModel(w, true) : prop(kind);   // the guns on the ground share the materials of the guns in the hands
  if (m && kind === 'gun') {
    // The avatar holds the model by its grip. Centre the whole gun over the gold ring.
    if (isKnife(w)) m.scale.setScalar(1.5);
    const box = new THREE.Box3().setFromObject(m), mid = box.getCenter(new THREE.Vector3());
    m.position.set(-mid.x, 0.12 - box.min.y, -mid.z);
  }
  if (m && isDot(kind)) m.scale.setScalar(2);   // on the ground twice its true size, as the grenades: 7–8 cm would be lost on the pavement
  if (m) { body.add(m); return; }
  const box = (c, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(GEO.box, mat(c)); o.scale.set(sx, sy, sz); o.position.set(x, y, z); body.add(o); };
  if (kind === 'gun') {
    box(0x292f33, 0.32, 0.15, 0.98, 0, 0.1, 0);
    for (const z of [-0.32, 0.32]) box(0xf8af36, 0.33, 0.16, 0.045, 0, 0.1, z);
  } else if (kind === 'ammo') { box(0x4a5d23, 0.36, 0.22, 0.26, 0, 0.13, 0); box(0x3a4a1a, 0.38, 0.05, 0.28, 0, 0.265, 0); box(0xd8c34a, 0.37, 0.06, 0.05, 0, 0.15, 0.135); }
  else if (kind === 'nade') { const s = new THREE.Mesh(GEO.sph, mat(0x3d5a2a)); s.position.y = 0.16; body.add(s); box(0x777c80, 0.06, 0.08, 0.06, 0, 0.31, 0); }
  else if (kind === 'smoke' || kind === 'napalm') { const c = new THREE.Mesh(GEO.tube, mat(kind === 'napalm' ? 0x8a2a22 : 0x6a7a5a)); c.scale.set(1.6, 0.85, 1.6); c.position.y = 0.15; body.add(c); box(0x777c80, 0.07, 0.06, 0.07, 0, 0.32, 0); }
  else if (kind === 'med') { box(0xf2f2f2, 0.32, 0.2, 0.26, 0, 0.12, 0); box(0xd8392f, 0.2, 0.055, 0.02, 0, 0.14, 0.135); box(0xd8392f, 0.055, 0.16, 0.02, 0, 0.14, 0.135); }
  else if (isDot(kind)) {   // an open red dot: the base, two cheeks and a hood over a tinted window
    box(0x23262a, 0.045, 0.028, 0.08, 0, 0.014, 0); box(0x23262a, 0.006, 0.03, 0.035, -0.02, 0.042, 0.02); box(0x23262a, 0.006, 0.03, 0.035, 0.02, 0.042, 0.02); box(0x23262a, 0.045, 0.006, 0.035, 0, 0.058, 0.02);
    const lens = new THREE.Mesh(GEO.box, worldSpace(new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.35 })));
    lens.scale.set(0.036, 0.028, 0.003); lens.position.set(0, 0.041, 0.03); body.add(lens);
  } else {   // the long scope: a tube on two rings
    const tube = new THREE.Mesh(GEO.tube, mat(0x1d2023)); tube.rotation.x = Math.PI / 2; tube.position.y = 0.09; body.add(tube);
    box(0x1d2023, 0.05, 0.06, 0.06, 0, 0.03, -0.07); box(0x1d2023, 0.05, 0.06, 0.06, 0, 0.03, 0.07);
  }
}
// Thousands of things lie in the city: only the few seen from this part of town have a model. In a building (rise) one
// is seen from its rooms and through a window nearby, so from SEEN_IN on it has none.
const SEEN = 160, SEEN_IN = 50, seenTo = it => (it.rise == null ? SEEN : SEEN_IN);
function hideItem(it) {
  if (!it.group) return;
  scene.remove(it.group); if (it.rise == null) grassBack('item' + it.id);
  it.group.traverse(o => { if (o.isMesh && !o.userData.shared && !o.material.userData.pooled) o.material.dispose(); });
  it.group = null;
}
onProps(() => { for (const it of items.values()) hideItem(it); });   // replace any stand-ins on the next frame
function showItem(it) {
  const g = it.group = makeMesh(it);
  it.baseY = walkLift(it.x, it.z) + (it.rise || 0);
  g.position.set(it.x, it.baseY, it.z); g.userData.noProbe = true; g.userData.round = 2; scene.add(g); addMover(g, 0.6); if (it.rise == null) grassCut('item' + it.id, it.x, it.z, 0.9);   // the grass must not hide it
}
function setItems(list) { clearItems(); for (const it of unpackLoot(list)) itemBack(it); }   // the flat list of the server (loot-list.mjs)
function itemBack(it) { itemTook(it.id); items.set(it.id, it); aroundAt = 0; }
function itemTook(id) { const it = items.get(id); if (it) { hideItem(it); items.delete(id); } }
function clearItems() { for (const it of items.values()) hideItem(it); items.clear(); clearBags(); }

/* ---------- the dropped backpacks ----------
   A soldier's pack of olive canvas lying on its back where the body fell: the bag, its flap, the front pocket and the
   two straps, with an amber ring on the ground — the colour of the free-for-all, not of any item. It does not spin and
   bob like a pickup: it lies, the ring breathes. One set of materials for all the bags. */
const BAG_MAT = { canvas: mat(0x55603a), dark: mat(0x3d4529), strap: mat(0x2b2f22) };
const BAG_RING = worldSpace(new THREE.MeshBasicMaterial({ color: 0xf0b429, transparent: true, opacity: 0.4, depthWrite: false }));
const bags = new Map();   // id → { group, ring, b: { id, x, y, z, own, name, items, left }, until, gun: the gun of a fallen (layGun) }
function bagMesh() {
  const g = new THREE.Group(), body = new THREE.Group();
  const box = (m, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(GEO.box, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; body.add(o); };
  box(BAG_MAT.canvas, 0.42, 0.2, 0.52, 0, 0.1, 0);   // the bag on its back
  box(BAG_MAT.dark, 0.44, 0.05, 0.2, 0, 0.215, -0.17);   // the flap over its top
  box(BAG_MAT.canvas, 0.3, 0.08, 0.22, 0, 0.23, 0.08);   // the front pocket
  box(BAG_MAT.strap, 0.05, 0.02, 0.5, -0.12, 0.005, 0); box(BAG_MAT.strap, 0.05, 0.02, 0.5, 0.12, 0.005, 0);   // the straps under it
  box(BAG_MAT.strap, 0.04, 0.03, 0.12, 0, 0.25, -0.27);   // the carry loop
  body.rotation.y = Math.random() * 6.283; g.add(body);
  const ring = new THREE.Mesh(GEO.ring, BAG_RING); ring.scale.setScalar(1.25); ring.position.y = 0.02; g.add(ring);
  g.userData.noProbe = true;
  return { g, ring };
}
function addBag(b, from) {   // from: the hands a gun falls out of (layGun)
  const had = bags.get(b.id);
  if (had) { had.b = b; return; }   // the same bag, emptied a little: its contents change, it stays where it lies
  if (b.gun != null) { layGun(b, from); return; }
  const { g, ring } = bagMesh(), y = Number.isFinite(b.y) ? Math.max(b.y, groundH(b.x, b.z, b.y) - 0.3) : groundH(b.x, b.z);
  g.position.set(b.x, y, b.z); g.userData.round = 2; scene.add(g); addMover(g, 0.7); grassCut('bag' + b.id, b.x, b.z, 1.1);
  bags.set(b.id, { group: g, ring, b, until: performance.now() + (b.left || 0) });
}
/* The gun of a fallen: it drops out of the hands where the body stood (from: { x, y, z, yaw }; without it, from the air
   over its place), turns over onto its side, hops once and lies along the slope, in the gold ring of the guns on the
   map. The server gives it to nobody till it lies (ECON.gunFallMs). The model is made when the player is near. */
const FALL_G = 4.905, HOP = 0.16, UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), NV = new THREE.Vector3(), Q1 = new THREE.Quaternion();
const floorAt = (x, y, z) => Math.max(walkLift(x, z, y), roofLift(x, z, y));
function layGun(b, from) {
  const y = floorAt(b.x, b.y, b.z), g = new THREE.Group(), body = new THREE.Group(), ring = new THREE.Mesh(gunRing, ringMat('gun'));
  // the slope under it; a kerb or a step within its length is none
  const e = 0.35, rise = (dx, dz) => { const h = floorAt(b.x + dx, y + 0.1, b.z + dz) - floorAt(b.x - dx, y + 0.1, b.z - dz); return Math.abs(h) < 0.4 ? h / (2 * e) : 0; };
  NV.set(-rise(e, 0), 1, -rise(0, e)).normalize();
  const tilt = new THREE.Quaternion().setFromUnitVectors(UP, NV), lie = tilt.clone().multiply(Q1.setFromAxisAngle(UP, b.id * 2.4)).multiply(Q1.setFromAxisAngle(FWD, b.id % 2 ? Math.PI / 2 : -Math.PI / 2));
  const hand = from ? { x: from.x - b.x, y: Math.max(0.3, from.y - y), z: from.z - b.z, q: new THREE.Quaternion().setFromAxisAngle(UP, from.yaw + Math.PI) } : null;
  ring.quaternion.copy(tilt); ring.position.y = 0.03; g.add(ring, body);
  g.position.set(b.x, y, b.z); g.userData.noProbe = true; g.userData.round = 2; scene.add(g); addMover(g, 0.8); grassCut('bag' + b.id, b.x, b.z, 1);
  bags.set(b.id, { group: g, ring, b, until: performance.now() + (b.left || 0), gun: { body, lie, up: NV.clone(), hand, t: hand ? 0 : Infinity, down: hand ? Math.sqrt(hand.y / FALL_G) : 0, half: 0.03, far: 0, model: null } });
}
function gunTick(r, dt, d, ppr) {   // ppr: pixels a radian, for the far model (far-models.js): whole again through a sight
  const G = r.gun, B = G.body;
  if (!G.model && d < 160 && (G.model = looseGun(r.b.gun))) { G.half = G.model.userData.half; B.add(G.model); G.set = false; }
  if (G.model && G.model.userData.far) G.model.userData.far(G.far = farLevel(ppr / Math.max(0.1, d), G.far));
  if (G.set) return;
  const t = G.t += dt, h = G.hand, k = h ? Math.min(1, t / G.down) : 1;
  if (k < 1) { B.position.set(h.x * (1 - k), h.y * (1 - k * k) + G.half, h.z * (1 - k)); B.quaternion.slerpQuaternions(h.q, G.lie, k); r.ring.visible = false; return; }
  if (!r.ring.visible) { r.ring.visible = true; cb.clank(r.b.x, r.group.position.y, r.b.z); }
  const u = h ? Math.min(1, (t - G.down) / HOP) : 1;
  B.quaternion.copy(G.lie); B.position.copy(G.up).multiplyScalar(G.half + 0.005); B.position.y += 0.2 * u * (1 - u);
  G.set = u === 1;
}
function setBags(list) { clearBags(); for (const b of list || []) addBag(b); }
function bagEnd(id) { const r = bags.get(id); if (!r) return; scene.remove(r.group); grassBack('bag' + id); bags.delete(id); }
function clearBags() { for (const [id, r] of bags) { scene.remove(r.group); grassBack('bag' + id); } bags.clear(); }
const bagOf = id => (bags.get(id) || {}).b || null;
const hint = $('mpItemHint');
function tickItems(dt, now) {
  if (!STATE.mp) { if (!hint.hidden) hint.hidden = true; return; }
  let near = null, nd = 8;
  if (now > aroundAt) { aroundAt = now + 500; around = [...items.values()].filter(r => r.group || (r.x - P.x) ** 2 + (r.z - P.z) ** 2 < (seenTo(r) + 45) ** 2); }   // 45 m: the fastest car in half a second
  for (const r of around) {
    if (items.get(r.id) !== r) continue;   // taken meanwhile
    const d2 = (r.x - P.x) ** 2 + (r.z - P.z) ** 2, far = seenTo(r);
    if (d2 > far ** 2) {
      if (r.group) { r.group.visible = false; if (d2 > (far * 1.15) ** 2) hideItem(r); }
      continue;
    }
    if (!r.group) showItem(r);
    r.group.visible = true;
    r.group.rotation.y += dt * 1.1;
    r.group.position.y = r.baseY + 0.06 + (Math.sin(now * 0.002 + r.id) * 0.5 + 0.5) * 0.08;
    if (!STATE.mpDead && d2 < nd * nd && Math.abs(P.y - P.eye - r.baseY) < 2) { nd = Math.sqrt(d2); near = r; }
  }
  let nearBag = null, bd = 8, blocked = ''; const ppr = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  for (const r of bags.values()) {
    const d = Math.hypot(r.group.position.x - P.x, r.group.position.z - P.z);
    r.group.visible = d < 200;
    if (!r.group.visible) continue;
    if (r.gun) gunTick(r, dt, d, ppr); else r.ring.scale.setScalar(1.15 + 0.15 * Math.sin(now * 0.004 + r.b.id));
    if (STATE.mpDead || d >= 8 || d >= nd || Math.abs(P.y - P.eye - r.group.position.y) > 2.5) continue;
    // a gun he cannot take gives way to anything he can
    const no = r.gun ? cb.gunBlocked(r.b.gun, r.b.lent) : ''; if (nearBag && (no && !blocked || !no === !blocked && d >= bd)) continue;
    bd = d; nearBag = r; blocked = no;
  }
  if (blocked && near) nearBag = null;
  if (nearBag && nearBag.gun) { const b = nearBag.b, t = itemName('g' + b.gun) + (b.own === STATE.mpId ? ' (ваше оружие)' : ' (' + b.name + ')') + ' · ' + Math.max(1, Math.round(bd)) + ' м — ' + (blocked || 'подойдите, чтобы забрать' + (b.lent ? ' до конца боя' : '')); if (hint.textContent !== t) hint.textContent = t; hint.hidden = false; }
  else if (nearBag) { const b = nearBag.b, t = (b.own === STATE.mpId ? 'Ваш рюкзак' : 'Рюкзак ' + b.name) + ' · ' + itemsLine(b.items, 4) + ' · ' + Math.max(1, Math.round(bd)) + ' м — подойдите, чтобы забрать'; if (hint.textContent !== t) hint.textContent = t; hint.hidden = false; }
  else if (near) {
    const reason = near.kind === 'gun' && cb.gunBlocked(near.w);
    const t = pickupName(near) + ' · ' + Math.max(1, Math.round(nd)) + ' м — ' + (reason || 'подойдите, чтобы подобрать');
    if (hint.textContent !== t) hint.textContent = t;
    hint.hidden = false;
  }
  else if (!hint.hidden) hint.hidden = true;
}


/* ---------- the panel (I) ----------
   An inventory as in an ordinary shooter: everything the player owns lies in a slot as a picture of itself (the model,
   shot once — inv-icons.js; the SVG stands in until then). On the left the equipment: the two guns on the player, each
   with a slot for its sight, and the vest — four pockets of the ready belt (frag, smoke, napalm, med kits) with the
   count of each. On the right the backpack, a grid of cells (guns and stored items), and under it the card of the thing
   under the pointer (the gun in hand while nothing is pointed at). A click (or the right button) uses the thing: a gun
   goes to the hands (from the pack it changes places with the gun in hand), a stored med kit or grenade goes to its
   pocket, a stored sight onto the gun in hand, a mounted sight back to the pack, a med kit heals, a grenade comes to the
   hand to be thrown. A drag puts it where it is dropped: a pack gun into the chosen gun slot, a sight onto the chosen
   gun, a stored grenade into its pocket. The server owns the contents (server/game.mjs); mp.js passes them and the
   actions through bindInv. The slots are built once per opening; renderInv repaints them in place on every change,
   invTick moves the reload bar every frame. */
// silhouettes in the order of WEAPONS in mp.js: the AK, the shotgun, the SVD, the pistol, the machine gun, the M4A1, the SCAR-L, the AR-15, the RG-6
const SLOT_SVG = [
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="24" y="9" width="14" height="2"/><rect x="8" y="8" width="17" height="5"/><polygon points="1,9 8,8 8,13 3,14"/><polygon points="14,13 19,13 17,19 13,19"/><polygon points="20,13 23,13 22,17 19,17"/><rect x="26" y="7" width="2" height="2"/></svg>',
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="14" y="9" width="24" height="2.5"/><rect x="18" y="11.5" width="7" height="3"/><polygon points="1,9 14,9 14,13 4,15"/><rect x="10" y="8.5" width="8" height="4"/></svg>',
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="20" y="9.5" width="18" height="1.8"/><rect x="12" y="6" width="8" height="3"/><rect x="14" y="9" width="2" height="1.5"/><rect x="8" y="9" width="14" height="4"/><polygon points="1,9 8,9 8,14 3,15"/><rect x="14" y="13" width="4" height="4"/></svg>',
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="10" y="7" width="18" height="5"/><polygon points="12,12 19,12 17,19 11,19"/><rect x="28" y="8" width="2" height="3"/></svg>',
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="6" y="8" width="20" height="6"/><rect x="26" y="9" width="12" height="2.5"/><polygon points="1,9 6,8 6,14 2,15"/><rect x="12" y="14" width="8" height="5"/><rect x="10" y="6" width="8" height="2"/><path d="M30 11l-2 7M33 11l2 7" stroke="rgba(255,255,255,.62)" stroke-width="1.4" fill="none"/></svg>',
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="25" y="9" width="13" height="2"/><rect x="9" y="8" width="17" height="5"/><rect x="4" y="9" width="6" height="2.5"/><polygon points="1,8 4,8 4,14 1,14"/><polygon points="14,13 18,13 17,19 13,19"/><polygon points="20,13 23,13 22,17 19,17"/><rect x="13" y="6" width="5" height="2"/><rect x="27" y="7" width="2" height="2"/></svg>',   // M4A1: telescoping stock, flat top with a red dot, straight magazine
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="25" y="9" width="13" height="2"/><rect x="9" y="7.5" width="17" height="5.5"/><polygon points="1,7 9,7.5 9,14 3,15"/><rect x="9" y="6" width="17" height="1.5"/><path d="M14 13h4l-1.5 6h-3z"/><polygon points="20,13 23,13 22,17 19,17"/><rect x="11" y="13" width="3" height="4"/></svg>',   // SCAR-L: the tall butt, the full-length top rail, the curved magazine
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="25" y="9" width="13" height="2"/><rect x="9" y="8" width="17" height="5"/><polygon points="1,8 9,8 9,14 2,15"/><rect x="12" y="5" width="7" height="3"/><polygon points="14,13 18,13 17,19 13,19"/><polygon points="20,13 23,13 22,17 19,17"/><rect x="27" y="7" width="2" height="2"/></svg>',   // AR-15: the fixed stock, the ACOG hump, the straight magazine
  '<svg viewBox="0 0 40 20" aria-hidden="true"><rect x="26" y="8.5" width="12" height="2.6"/><rect x="17" y="5.5" width="10" height="11" rx="2.5"/><rect x="2" y="7" width="15" height="1.8"/><rect x="1" y="5.5" width="2.2" height="7"/><rect x="9" y="8" width="8" height="3"/><polygon points="10,11 14,11 13,17 9.5,17"/><rect x="30.5" y="11" width="2" height="6"/><rect x="12" y="4" width="17" height="1.5"/></svg>',   // RG-6: the thin stock, the fat drum, the short barrel with its fore grip
];
// the knives in the order of KNIVES: the bayonet of the AKM with its clipped point, the long M9, the slim НР-40, the hooked karambit with its ring
const KNIFE_SVG = [
  'M2 9 13 8.5v4L3 13.5c-1.5 0-2-4.5-1-4.5zM14 6h2v8.5h-2zM17 8.5h12l3 1.8c2.5 0 4.5.7 6 2.2H17z',
  'M1 8.5h11v4.5H1zM12.5 6h2v9.5h-2zM15 8.3h16l1.5 1.4c3 0 5 1 6.5 3.3H15z',
  'M3 9.2c3-.8 6-.8 10 0v3.1c-4 .8-7 .8-10 .2-1.5-.6-1.5-2.7 0-3.3zM13.5 7h1.6v5.3l-1.6 2.2zM16 9.2h15c3 .2 5 1.4 6.5 3H16z',
  'M5.5 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM9 8.5l10-1.5v5L9 12.5zM20 6.5c8-1.5 14 2 17 10-5-4.5-10-5-17-4.5z',
].map(d => '<svg viewBox="0 0 40 20" aria-hidden="true"><path fill-rule="evenodd" d="' + d + '"/></svg>');
const slotSvg = w => SLOT_SVG[w] || KNIFE_SVG[w - W_KNIFE];
const ITEM_SVG = {   // stroke icons of the items (the gun silhouettes are filled)
  nade: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="14" r="7"/><path d="M10 7h4v3h-4zM14 5l3-2"/></svg>',
  smoke: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="9" width="8" height="11" rx="1.5"/><path d="M10 9V7h4v2M12 7V5"/><path d="M5 5c1-1 2-1 3 0M16 4c1-1 2-1 3 0"/></svg>',
  napalm: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="9" width="8" height="11" rx="1.5"/><path d="M10 9V7h4v2M12 7V5"/><path d="M12 12c1.6 1.4 2 2.6 0 4-2-1.4-1.6-2.6 0-4z"/></svg>',
  med: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M12 10v6M9 13h6M9 6V4h6v2"/></svg>',
  ammo: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="10" rx="1"/><path d="M3 12h18M8 9V6h8v3"/></svg>',
  sight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18h14v2H5zM6 8h2v10H6zM16 8h2v10h-2zM6 6h12v2H6z"/><circle cx="12" cy="12" r="1.6"/></svg>',
  mro: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="10" r="6.5"/><circle cx="12" cy="10" r="1.6"/><path d="M10 2h4v2h-4zM9 16h6l1.5 4h-9z"/></svg>',
  optic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="5" rx="2.5"/><rect x="6" y="14" width="3" height="5"/><rect x="15" y="14" width="3" height="5"/><rect x="10" y="6" width="4" height="3"/></svg>',
  '-sight': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5.5"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/></svg>',   // the empty sight slot
};
// what each thing does (keep server/combat.mjs NADE, SMOKE, NAPALM, INV in step)
const ABOUT = {
  get nade() { return 'Осколочная M67 наносит до ' + NADE.dmg + ' урона в радиусе 8 м, взрыв через 2,5 с. По своим урона нет, по себе — вполовину.'; },
  smoke: 'Дымовая M18: шашка ложится и дымит, завеса радиусом 6 м встаёт за 2,5 с и держится 15 с — скрывает и от игроков, и от ботов, ники врагов за ней не видны. Урона нет.',
  get napalm() { return 'Зажигательная AN-M14 создаёт огонь радиусом 4 м на 8 с, ' + NAPALM.dps + ' урона в секунду всем, кто стоит в огне.'; },
  get med() { return 'Лечит ' + ITEMS.med.heal + ' HP. Между двумя аптечками — 0,8 с.'; },
  sight: 'Красная точка: ПКМ поднимает ствол к прицелу, видно всё вокруг, целиться быстрее и точнее, чем через мушку; Shift в прицеле — короткий зум.',
  mro: 'Красная точка в круглой трубке: ПКМ поднимает ствол к прицелу, видно всё вокруг, целиться быстрее и точнее, чем через мушку; Shift в прицеле — короткий зум. Бьёт так же, как 510C.',
  optic: 'Зум 8× с сеткой: ПКМ — прицел, колесо мыши меняет кратность 4–8×; точно только стоя на месте, бег-клавиша задерживает дыхание.',
};
const SHORT = { nade: 'Граната', smoke: 'Дым', napalm: 'Напалм', med: 'Аптечка', sight: '510C', mro: 'MRO', optic: 'Оптика 8×' };
const sightName = k => lowName(KINDS[k].name);   // «коллиматор MRO» inside a sentence
// the boxes of rounds: what each holds, its short label
WSRV.forEach((w, i) => {
  ABOUT['a' + i] = (w.launcher ? AMMO_BOX[i] + ' гранат к РГ-6' : AMMO_BOX[i] + (w.pellets > 1 ? ' патронов с дробью' : ' патронов') + ' — только к стволу «' + w.name + '»') + '. Лежит в рюкзаке и сама открывается при перезарядке, когда кончается запас ствола.';
  SHORT['a' + i] = AMMO_BOX[i] + ' шт.';
});
const BELT = ['nade', 'smoke', 'napalm', 'med'];
const BELT_NAME = { nade: 'Осколочная граната', smoke: 'Дымовая граната', napalm: 'Напалм', med: 'Аптечка' };
const gunTag = w => (w.launcher ? 'граната рвётся от удара, взвод через 10 м · ПКМ — дуга' : w.pellets > 1 ? w.pellets + ' дробин за выстрел' : w.scope ? 'встроенная оптика' : w.auto ? 'автоматический огонь' : 'одиночный огонь');
const knifeTag = K => K.about + ' · порез ' + K.slash.dmg + ' (ЛКМ), укол ' + K.stab.dmg + ' (ПКМ) · в спину насмерть';
const fmt1 = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const isGun = it => !!it && typeof it.i === 'number';   // a weapon, a knife too: that one has its row of KNIVES in knife
const lent = k => !!(data && data.issued && data.issued[k] > 0);   // a thing the fight lent (the free kit): never dropped, never banked
const isSight = isSightKey;

const box = $('mpInv'), body = $('mpInvBody'), meChip = $('mpInvMe');
let open = false, wasLocked = false, escDown = false, data = null, refs = null, hov = null, drag = null, eatClick = false, cardSig = '';

// the counts of the ready belt and what the player carries
const beltN = k => Math.max(0, (k === 'nade' ? data.nades : k === 'smoke' ? data.smokes : k === 'napalm' ? data.napalms : data.meds) || 0);
const beltMax = k => (k === 'med' ? data.medMax : data.nadeMax);
const beltKey = k => (k === 'nade' ? data.nadeKey : k === 'smoke' ? data.smokeKey : k === 'napalm' ? data.napalmKey : data.medKey);
const packN = k => (data.pack || []).filter(it => it && it.kind === k).length;
const allGuns = () => data.weapons.concat((data.pack || []).filter(isGun));

/* a picture in a slot: the shot model once it is ready, the SVG until then; '' empties the slot */
function setPic(el, key) {
  const aw = ammoOf(key), src = aw >= 0 ? 'ammo' : key;   // a box of rounds is the crate's picture with the name of its gun on it
  const url = key ? picUrl(src) : null, sig = key + (url ? '+' : '');
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig; el.dataset.pic = key;
  el.classList.toggle('gun', key[0] === 'g'); el.classList.toggle('real', !!url);
  if (!key) el.textContent = '';
  else if (url) { const im = new Image(); im.alt = ''; im.draggable = false; im.decoding = 'async'; im.src = url; el.replaceChildren(im); }
  else el.innerHTML = key[0] === 'g' ? slotSvg(+key.slice(1)) : ITEM_SVG[src];
  if (aw >= 0) el.append(mk('b', 'ammo-tag', AMMO_SHORT[aw]));
}
onPic(key => { if (!refs) return; for (const el of box.querySelectorAll('.inv-pic')) if (el.dataset.pic === key || (key === 'ammo' && ammoOf(el.dataset.pic) >= 0)) setPic(el, el.dataset.pic); cardSig = ''; showCard(); });

/* what lies in a slot: z is the zone ('w' a gun slot, 'att' its sight slot, 'belt' a pocket, 'pack' a backpack cell) */
function thing(z, i) {
  if (!data) return null;
  if (z === 'w' || z === 'att') { const w = data.weapons[i]; return w && !(z === 'att' && w.knife) ? { t: z === 'w' ? 'gun' : 'att', w, s: i, kind: w.attach, where: 'w' } : null; }
  if (z === 'belt') return BELT.includes(i) ? { t: 'belt', kind: i } : null;
  if (z === 'pack') { const it = (data.pack || [])[i]; return !it ? { t: 'empty', c: i } : isGun(it) ? { t: 'gun', w: it, c: i, where: 'pack' } : { t: 'item', kind: it.kind, c: i }; }
  return null;
}
const idx = el => (el.dataset.z === 'belt' ? el.dataset.i : +el.dataset.i);

const sightGun = () => data.weapons.find(w => w.on && !w.knife) || data.weapons.find(w => !w.knife);   // where a click puts a sight: on the gun in the hands, on the other one beside a knife
/* ---------- what a click does ---------- */
function act(z, i) {
  const x = thing(z, i); if (!x) return;
  if (x.t === 'gun') cb.switchWeapon(x.w.i);   // in hand; from the pack it changes places with the gun in hand
  else if (x.t === 'att') {
    if (x.kind) cb.attach(x.w.i, null);   // the mounted sight back to the pack
    else { const it = (data.pack || []).find(p => p && isSight(p.kind)); if (it) cb.attach(x.w.i, it.kind); }
  } else if (x.t === 'belt') {
    if (beltN(x.kind) <= 0) return;
    if (x.kind === 'med') { if (data.hp < RULES.hp) { cb.useMed(); cb.beep('med'); } }
    else cb.nade(x.kind);   // the grenade to the hand: the panel closes, the mouse aims the throw
  } else if (x.t === 'item') {
    if (isSight(x.kind)) { const held = sightGun(); if (held) cb.attach(held.i, x.kind); }
    else if (ammoOf(x.kind) < 0) cb.ready(x.kind);   // a box of rounds waits for the reload of its gun
  }
}
/* ---------- what a drop does: the action, or null where the thing cannot go ---------- */
function dropAct(src, z, i) {
  const a = thing(src.z, src.i); if (!a || (z === src.z && i === src.i)) return null;
  if (z === 'att' && a.t === 'gun') z = 'w';   // a gun dropped on the sight slot means the gun slot
  const b = thing(z, i); if (!b) return null;
  const free = (data.pack || []).includes(null);
  if (a.t === 'gun' && a.where === 'pack' && z === 'w') return () => cb.swap(a.w.i, i);
  if (a.t === 'gun' && a.where === 'w' && b.t === 'gun' && b.where === 'pack') return () => cb.swap(b.w.i, src.i);
  if (a.t === 'item' && isSight(a.kind) && (z === 'w' || z === 'att')) { const w = data.weapons[i]; return w.knife || w.attach === a.kind ? null : () => cb.attach(w.i, a.kind); }
  if (a.t === 'att' && a.kind && z === 'pack' && free) return () => cb.attach(a.w.i, null);
  if (a.t === 'att' && a.kind && (z === 'w' || z === 'att') && i !== src.i && free && !data.weapons[i].knife) { const w = data.weapons[i]; return () => { cb.attach(a.w.i, null); cb.attach(w.i, a.kind); }; }
  if (a.t === 'item' && z === 'belt' && a.kind === i && beltN(i) < beltMax(i)) return () => cb.ready(i);
  return null;
}
const canDrag = (z, i) => { const x = thing(z, i); return !!x && (x.t === 'gun' || x.t === 'item' || (x.t === 'att' && !!x.kind)); };

/* ---------- the structure: built once per opening ---------- */
function build() {
  body.textContent = '';
  const R = { w: [], belt: {}, pack: [] };
  const sec = (title, note) => {
    const s = mk('section', 'inv-sec'), h = mk('div', 'inv-head');
    h.append(mk('h3', '', title)); if (note) h.append(note); s.append(h); return s;
  };
  const slot = (tag, cls, z, i) => { const e = mk(tag, 'inv-slot ' + cls); e.dataset.z = z; e.dataset.i = i; return e; };
  // the left: the two guns on the player with their sight slots, and the ready belt
  const left = mk('div', 'inv-col inv-eq');
  const wsec = sec('Оружие', mk('small', '', 'на игроке')), ws = mk('div', 'inv-ws');
  for (let s = 0; s < 2; s++) {
    const c = slot('div', 'inv-w', 'w', s); c.setAttribute('role', 'button'); c.tabIndex = 0;
    const key = mk('kbd', 'inv-key'), hand = mk('b', 'inv-hand', 'в руках'), pic = mk('span', 'inv-pic');
    const nm = mk('b', 'inv-w-name'), ammo = mk('span', 'inv-w-ammo'), line = mk('span', 'inv-w-line'); line.append(nm, ammo);
    const mag = mk('span', 'inv-w-mag'), magF = mk('i'), rlF = mk('i', 'rl'); mag.append(magF, rlF);
    const att = slot('button', 'inv-att', 'att', s); att.type = 'button';
    const attPic = mk('span', 'inv-pic'); att.append(attPic);
    c.append(key, hand, pic, line, att, mag);
    ws.append(c);
    R.w.push({ c, key, pic, nm, ammo, magF, rlF, att, attPic });
  }
  wsec.append(ws);
  const bsec = sec('Разгрузка', mk('small', '', 'готово к бою'));
  const belt = mk('div', 'inv-belt');
  for (const k of BELT) {
    const c = slot('div', 'inv-b', 'belt', k); c.setAttribute('role', 'button'); c.tabIndex = 0; c.dataset.kind = k;
    const key = mk('kbd', 'inv-key'), pic = mk('span', 'inv-pic'), cnt = mk('b', 'inv-cnt');
    c.append(key, pic, cnt); belt.append(c);
    R.belt[k] = { c, key, pic, cnt };
  }
  bsec.append(belt);
  left.append(wsec, bsec);
  // the right: the backpack and the card of the thing under the pointer
  const right = mk('div', 'inv-col inv-bag');
  const fill = mk('small', 'inv-fill');
  const psec = sec('Рюкзак', fill);
  const grid = mk('div', 'inv-pack');
  grid.style.setProperty('--cols', Math.max(1, Math.ceil((data.pack || []).length / 3)));   // three rows: 30 cells are ten to a row
  for (let n = 0; n < (data.pack || []).length; n++) {
    const c = slot('div', 'inv-c', 'pack', n);
    const key = mk('kbd', 'inv-key'), pic = mk('span', 'inv-pic'), lbl = mk('small', 'inv-lbl');
    c.append(key, pic, lbl); grid.append(c);
    R.pack.push({ c, key, pic, lbl });
  }
  psec.append(grid);
  R.card = mk('div', 'inv-card'); R.card.setAttribute('aria-live', 'polite');
  R.fill = fill;
  right.append(psec, R.card);
  R.help = mk('div', 'inv-help');
  body.append(left, right, R.help);
  // the header: who, the score and the health
  meChip.textContent = '';
  R.dot = mk('i', 'dot'); R.name = mk('b', 'inv-nick'); R.kd = mk('span', 'kd');
  R.hp = mk('span', 'inv-hp'); R.hpN = mk('b'); const hpBar = mk('span', 'inv-hpbar'); R.hpF = mk('i'); hpBar.append(R.hpF);
  R.hp.append(mk('small', '', 'HP'), R.hpN, hpBar);
  meChip.append(R.dot, R.name, R.kd, R.hp);
  refs = R; cardSig = '';
}

/* ---------- the values, repainted in place ---------- */
function paint() {
  if (!data || !refs) return;
  const R = refs, pk = data.pack || [];
  if (R.pack.length !== pk.length) { build(); return paint(); }
  data.weapons.forEach((w, s) => {
    const r = R.w[s]; if (!r) return;
    const reloading = data.reloadW === s;
    r.c.classList.toggle('on', w.on); r.c.classList.toggle('reloading', reloading); r.c.classList.toggle('lent', lent('g' + w.i));
    r.c.setAttribute('aria-pressed', w.on ? 'true' : 'false');
    r.c.setAttribute('aria-label', w.name + (w.on ? ', в руках' : ', взять в руки' + (w.key && ' — ' + w.key)));
    r.key.textContent = w.key;
    setPic(r.pic, 'g' + w.i);
    r.nm.textContent = w.name;
    r.att.hidden = r.magF.parentElement.hidden = !!w.knife;
    if (w.knife) { r.ammo.textContent = ''; r.ammo.dataset.st = ''; setPic(r.attPic, ''); return; }
    r.ammo.textContent = reloading ? 'перезарядка' : w.mag + ' / ' + w.reserve;
    r.ammo.dataset.st = reloading ? 'rl' : w.mag === 0 ? 'empty' : w.mag <= w.magSize * 0.25 ? 'low' : '';
    r.magF.style.width = (w.mag / w.magSize * 100).toFixed(1) + '%';
    if (!reloading) r.rlF.style.width = '0';
    r.att.classList.toggle('filled', !!w.attach);
    setPic(r.attPic, w.attach || '-sight');
    r.att.setAttribute('aria-label', w.attach ? KINDS[w.attach].name + ' на оружии — снять в рюкзак' : 'Слот прицела — пуст');
  });
  for (const k of BELT) {
    const r = R.belt[k], n = beltN(k);
    r.key.textContent = beltKey(k);
    r.cnt.textContent = '×' + n;
    r.c.classList.toggle('empty', n <= 0);
    r.c.setAttribute('aria-label', BELT_NAME[k] + ': ' + n + ' из ' + beltMax(k));
    setPic(r.pic, k);
  }
  R.pack.forEach((r, n) => {
    const it = pk[n];
    r.c.classList.toggle('filled', !!it); r.c.classList.toggle('empty', !it);
    r.c.dataset.kind = !it ? '' : isGun(it) ? 'gun' : it.kind;
    r.c.classList.toggle('lent', isGun(it) && lent('g' + it.i));
    if (it) { r.c.setAttribute('role', 'button'); r.c.tabIndex = 0; r.c.setAttribute('aria-label', it.name); }
    else { r.c.removeAttribute('role'); r.c.tabIndex = -1; r.c.removeAttribute('aria-label'); }
    setPic(r.pic, !it ? '' : isGun(it) ? 'g' + it.i : it.kind);
    r.key.textContent = isGun(it) ? it.key : '';
    r.lbl.textContent = !it ? '' : it.knife ? 'нож' : isGun(it) ? it.mag + '/' + it.reserve : SHORT[it.kind];
  });
  R.fill.textContent = pk.filter(Boolean).length + ' / ' + pk.length;
  R.dot.className = 'dot tf';
  R.name.textContent = data.name || 'Вы';
  R.kd.textContent = data.kills + ' · ' + data.deaths; R.kd.title = 'убийства · смерти';
  const hp = Math.max(0, Math.ceil(data.hp));
  R.hpN.textContent = hp; R.hpF.style.width = Math.max(0, Math.min(100, data.hp * 100 / RULES.hp)) + '%';
  R.hp.dataset.hp = data.hp <= RULES.hp * 0.25 ? 'low' : data.hp <= RULES.hp * 0.6 ? 'mid' : 'ok';
  const help = 'Щелчок — взять или использовать · перетащите вещь в нужный слот · ' + data.reloadKey + ' — перезарядка · Esc — закрыть';
  if (R.help.textContent !== help) R.help.textContent = help;
  showCard();
}

/* ---------- the card: what the thing under the pointer is and what a click does with it ---------- */
function showCard() {
  if (!data || !refs) return;
  let x = hov && thing(hov.z, hov.i);
  if (!x) x = thing('w', Math.max(0, data.weapons.findIndex(w => w.on)));
  if (!x) return;
  const sig = JSON.stringify([x, x.t === 'belt' || x.t === 'item' || x.t === 'att' ? [beltN(x.kind || 'med'), packN(x.kind), data.hp >= RULES.hp, data.sights] : 0, data.reloadKey, data.issued]);
  if (sig === cardSig) return;
  cardSig = sig;
  const card = refs.card; card.textContent = ''; card.dataset.t = x.t;
  const pic = mk('span', 'inv-pic inv-card-pic'), txt = mk('div', 'inv-card-txt'), head = mk('div', 'inv-card-head');
  const title = mk('b', 'inv-card-name'), tag = mk('small', 'inv-card-tag');
  head.append(title, tag); txt.append(head);
  const p = t => { const e = mk('p', 'inv-card-p', t); txt.append(e); return e; };
  const hint = mk('div', 'inv-card-hint');
  if (x.t === 'gun') {
    const w = x.w, guns = allGuns(), click = 'Щелчок' + (w.key && ' или ' + w.key);
    setPic(pic, 'g' + w.i); pic.classList.add('wide');
    title.textContent = w.name;
    tag.textContent = x.where === 'pack' ? 'в рюкзаке' : w.on ? 'в руках' : 'на игроке';
    tag.dataset.on = w.on ? 1 : 0;
    const stats = mk('div', 'inv-stats');
    const maxDmg = Math.max(...guns.map(g => g.dmg * g.pellets)), maxRate = Math.max(...guns.map(g => 60000 / g.gapMs)), maxRange = Math.max(...guns.map(g => g.range));
    const stat = (label, val, frac, tip) => {
      const bar = mk('span', 'inv-bar'), bf = mk('i'); bf.style.width = Math.round(frac * 100) + '%'; bar.append(bf);
      const r = mk('span', 'inv-st'); if (tip) r.title = tip; r.append(mk('small', '', label), bar, mk('b', '', val)); stats.append(r);
    };
    stat('урон', w.pellets > 1 ? w.dmg + '×' + w.pellets : String(w.dmg), w.dmg * w.pellets / maxDmg, w.knife ? 'порез, левая кнопка' : w.launcher ? 'взрыв: ' + w.dmg + ' в центре, к краю радиуса — ноль' : 'в тело ' + w.dmg + ' · в голову ' + w.head + (w.pellets > 1 ? ' — за одну дробину' : ''));
    stat('темп', Math.round(60000 / w.gapMs) + '/мин', (60000 / w.gapMs) / maxRate);
    stat('дальность', fmt1(w.range) + ' м', w.range / maxRange);
    txt.append(stats);
    p(w.knife ? knifeTag(w.knife) : gunTag(w) + (w.launcher ? ' · барабан ' : ' · магазин ') + w.magSize + ' · перезарядка ' + fmt1(w.reloadMs / 1000) + ' с · прицел: ' + (w.attach ? sightName(w.attach) : 'нет'));
    if (lent('g' + w.i)) p('Казённое: выдано на бой, на склад не уходит. После гибели ствол из рук достаётся другому только до конца боя.').classList.add('inv-card-lent');
    hint.textContent = x.where === 'pack' ? click + ' — поменять с оружием в руках · или перетащите на любой слот оружия'
      : w.on ? 'В руках · ' + (w.knife ? '' : data.reloadKey + ' — перезарядка · ') + 'колесо мыши — второе оружие' : click + ' — взять в руки';
  } else if (x.t === 'att') {
    const w = x.w;
    if (x.kind) {
      setPic(pic, x.kind); title.textContent = KINDS[x.kind].name; tag.textContent = 'на оружии';
      p(ABOUT[x.kind]); p('Стоит на: ' + w.name + '.');
      hint.textContent = 'Щелчок — снять в рюкзак · перетащите на другое оружие';
    } else {
      setPic(pic, '-sight'); title.textContent = 'Слот прицела'; tag.textContent = w.name;
      const loose = SIGHT_KEYS.filter(k => packN(k) > 0).map(sightName);
      p(loose.length ? 'В рюкзаке: ' + loose.join(', ') + '.' : 'Прицелов нет. Коллиматоры и оптика 8× лежат на карте — подберите, они лягут в рюкзак.');
      hint.textContent = loose.length ? 'Щелчок — поставить прицел из рюкзака · или перетащите его сюда' : 'Пусто';
    }
  } else if (x.t === 'belt') {
    const k = x.kind, n = beltN(k), more = packN(k);
    setPic(pic, k); title.textContent = BELT_NAME[k]; tag.textContent = 'разгрузка';
    p(ABOUT[k]);
    p('Готово: ' + n + ' из ' + beltMax(k) + (more ? ' · в рюкзаке ещё ' + more + ' — сами пополнят разгрузку' : ' · излишки ложатся в рюкзак'));
    const ln = Math.min(n, (data.issued && data.issued[k]) || 0);
    if (ln > 0) p('Из них казённых ' + ln + ' — тратятся первыми, после гибели не выпадают.').classList.add('inv-card-lent');
    hint.textContent = n <= 0 ? 'Нет — ищите на карте' : k === 'med' ? (data.hp >= RULES.hp ? 'Здоровье полное · ' + beltKey(k) + ' — использовать' : 'Щелчок или ' + beltKey(k) + ' — использовать')
      : 'Щелчок или ' + beltKey(k) + ' — взять в руку · зажатая ЛКМ — сила броска';
  } else if (x.t === 'item') {
    const k = x.kind, aw = ammoOf(k);
    setPic(pic, k); title.textContent = itemName(k); tag.textContent = 'в рюкзаке';
    p(ABOUT[k]);
    if (aw >= 0) {
      const g = allGuns().find(w => w.i === aw), boxes = (data.pack || []).filter(it => it && it.kind === k).length;
      p(g ? 'У «' + g.name + '» ' + g.mag + ' в магазине и ' + g.reserveOnly + ' в запасе' + (boxes > 1 ? ' · коробок в рюкзаке: ' + boxes : '') + '.' : 'Ствола «' + WSRV[aw].name + '» с собой нет: коробку можно отнести на склад и продать.');
      hint.textContent = g ? 'Откроется сама, когда перезарядке не хватит запаса' : 'Не подходит ни к одному стволу при себе';
    } else if (isSight(k)) {
      const held = sightGun();
      hint.textContent = held ? 'Щелчок — поставить на ' + held.name.toLowerCase() + ' · перетащите на нужное оружие' : 'На нож прицел не ставится';
    } else {
      const full = beltN(k) >= beltMax(k);
      p('В разгрузке ' + beltN(k) + ' из ' + beltMax(k) + '.');
      hint.textContent = full ? 'Разгрузка полна — предмет сам переложится, когда освободится место' : 'Щелчок — переложить в разгрузку · или перетащите в карман';
    }
  } else {
    pic.classList.add('none'); title.textContent = 'Свободный слот'; tag.textContent = 'рюкзак';
    p('Подбирайте вещи на карте и из рюкзаков павших — просто пройдите мимо. Патроны у каждого ствола свои: ящик на карте подписан, к какому он стволу, и ложится в рюкзак коробкой.');
    hint.textContent = (data.pack || []).filter(it => !it).length + ' свободно из ' + (data.pack || []).length;
  }
  card.append(pic, txt, hint);
}

/* ---------- the pointer: hover shows the card, a click acts, a drag moves ---------- */
const sameSlot = (a, b) => (a && b ? a.z === b.z && a.i === b.i : a === b);
function point(el) {
  if (drag && drag.on) return;
  const h = el ? { z: el.dataset.z, i: idx(el) } : null;
  if (!h || sameSlot(h, hov)) return;   // between the slots the card keeps the last thing
  hov = h; showCard();
}
body.addEventListener('mouseover', e => point(e.target.closest('[data-z]')));
body.addEventListener('focusin', e => point(e.target.closest('[data-z]')));
body.addEventListener('mouseleave', () => { if (hov && !(drag && drag.on)) { hov = null; showCard(); } });
body.addEventListener('click', e => {
  if (eatClick) { eatClick = false; return; }   // the click that ends a drag
  if (e.detail > 1) return;   // a double click acts once (a pack gun clicked twice would come back)
  const el = e.target.closest('[data-z]'); if (el) act(el.dataset.z, idx(el));
});
body.addEventListener('contextmenu', e => { e.preventDefault(); const el = e.target.closest('[data-z]'); if (el) act(el.dataset.z, idx(el)); });
body.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest('[data-z]'); if (!el || el.tagName === 'BUTTON') return;   // a button clicks by itself
  e.preventDefault(); e.stopPropagation(); act(el.dataset.z, idx(el));   // not the chat that Enter opens in the fight
});
let ghost = null;
body.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.pointerType === 'touch') return;   // a touch screen taps; a drag there scrolls the panel
  const el = e.target.closest('[data-z]'); if (!el || !canDrag(el.dataset.z, idx(el))) return;
  drag = { z: el.dataset.z, i: idx(el), el, x0: e.clientX, y0: e.clientY, on: false, over: null, act: null };
});
function startDrag() {
  drag.on = true;
  ghost = mk('div', 'inv-ghost');
  const pic = drag.el.querySelector('.inv-pic'); if (pic) ghost.append(pic.cloneNode(true));
  document.body.append(ghost);
  drag.el.classList.add('dragging'); box.classList.add('dragging');
  for (const el of body.querySelectorAll('[data-z]')) if (dropAct(drag, el.dataset.z, idx(el))) el.classList.add('drop-can');
}
function overSlot(e) {
  const t = document.elementFromPoint(e.clientX, e.clientY), el = t && t.closest ? t.closest('[data-z]') : null;
  return el && body.contains(el) ? el : null;
}
window.addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.on) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return; startDrag(); }
  ghost.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
  const el = overSlot(e);
  if (el === drag.over) return;
  if (drag.over) drag.over.classList.remove('drop-ok', 'drop-no');
  drag.over = el; drag.act = el ? dropAct(drag, el.dataset.z, idx(el)) : null;
  if (el && el !== drag.el) el.classList.add(drag.act ? 'drop-ok' : 'drop-no');
});
function endDrag() {
  if (!drag) return;
  if (ghost) { ghost.remove(); ghost = null; }
  for (const el of body.querySelectorAll('.drop-can, .drop-ok, .drop-no, .dragging')) el.classList.remove('drop-can', 'drop-ok', 'drop-no', 'dragging');
  box.classList.remove('dragging');
  drag = null;
}
window.addEventListener('pointerup', () => {
  if (!drag) return;
  const d = drag; endDrag();
  if (!d.on) return;
  eatClick = true; setTimeout(() => { eatClick = false; }, 0);
  if (d.act) d.act();
});
window.addEventListener('pointercancel', endDrag);

let warm = false;
function renderInv(d) {
  data = d;
  if (!warm) { warm = true; setTimeout(makePics, 5000); }   // the pictures ready before the first opening (what has not come yet is shot then)
  if (!open) return;
  paint();
}
// the reload bar of the gun that is reloading, every frame while the panel is open
function invTick(now) {
  if (!open || !data || !refs || data.reloadW < 0) return;
  const r = refs.w[data.reloadW], w = data.weapons[data.reloadW];
  if (!r || !w) return;
  r.rlF.style.width = (Math.min(1, Math.max(0, (now - data.reloadAt) / w.reloadMs)) * 100).toFixed(1) + '%';
}
function openInv() {
  if (open || !data) return;
  open = true; hov = null;
  wasLocked = document.pointerLockElement === canvas;
  if (wasLocked) document.exitPointerLock();
  keys.clear();
  build(); paint();
  box.hidden = false;
  body.focus({ preventScroll: true });   // the panel takes the keys: wheel, touch and the arrows scroll it where it is taller than the screen
  makePics();   // the models shot as pictures, once (inv-icons.js); the SVG stands in meanwhile
}
function closeInv(resume = true) {
  if (!open) return;
  open = false; escDown = false; endDrag(); box.hidden = true;
  // Restore the mouse only if this panel released it and no other window needs it.
  if (resume && wasLocked && !document.querySelector('.mp-settings:not([hidden]), .mp-dead:not([hidden]), .mp-end:not([hidden]), .mp-chat.open')) resumeGame();
}
/* A copy of the panel with a thing in every kind of slot, for the interface that is painted while the city loads (src/ui/warm-hud.js):
   built by the code of the real one, its first opening stopped the game for 0.2–0.6 s. Before the first fight only */
function invSample() {
  if (data) return null;
  const gun = (i, on) => ({ i, name: WSRV[i].name, mag: 10, magSize: 30, reserve: 90, reserveOnly: 90, on, key: String(i + 1), dmg: 30, head: 90, pellets: 1, gapMs: 100, range: 200, reloadMs: 2000, auto: true, attach: on ? 'sight' : null });
  data = { issued: { g0: 1 }, weapons: [gun(0, true), gun(3, false)], pack: [gun(1), gun(2), { kind: 'med', name: 'Аптечка' }, { kind: 'optic', name: 'Оптика' }, ...Array(26).fill(null)], nades: 2, smokes: 1, napalms: 0, nadeMax: 2, meds: 0, medMax: 3,
    sights: { sight: 1, optic: 1 }, hp: 63, medKey: 'H', nadeKey: 'G', smokeKey: 'B', napalmKey: 'N', reloadKey: 'R', reloadW: -1, reloadAt: 0, name: 'Игрок', kills: 3, deaths: 1 };
  try { build(); paint(); return box.cloneNode(true); } finally { data = refs = null; body.textContent = meChip.textContent = ''; }
}
const toggleInv = () => (open ? closeInv() : openInv());
const invOpen = () => open;
// Chrome releases pointer lock on Escape keyup, even if the game only reclaimed it
// on keydown. Keep the panel open until release so the same key cannot open the menu.
window.addEventListener('keydown', e => {
  if (e.code !== 'Escape' || !open) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!e.repeat) escDown = true;
}, true);
window.addEventListener('keyup', e => {
  if (e.code !== 'Escape' || !escDown) return;
  e.preventDefault(); e.stopImmediatePropagation();
  closeInv();
}, true);
window.addEventListener('blur', () => { escDown = false; });
$('mpInvClose').onclick = () => closeInv();
box.addEventListener('click', e => { if (e.target === box) closeInv(); });

export { KINDS, pickupName, slotSvg, ITEM_SVG, ABOUT, SHORT, KEY_ORDER, gunTag, knifeTag, setPic, itemName, sightName, itemsLine, bindInv, setItems, itemBack, itemTook, clearItems, ringSample, tickItems, renderInv, invSample, invTick, openInv, closeInv, toggleInv, invOpen, addBag, setBags, bagEnd, bagOf, clearBags };
