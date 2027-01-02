import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { FALL, JUMP, P, SWIM, flyStep, keys } from './player.js';
import { boots, footSplash, soleAt, stepSide } from './foot-splash.mjs';
import { bulletSplash } from './bullet-splash.mjs';
import { streetPaved, puddleUnder } from './street-surface.js';
import { bootRipple, shotRipple, stir } from '../render/puddles.js';
import { REACH, STREET_ON } from '../render/street-mirror.js';
import { wheelGround } from '../world/road-surface.js';
import { wetBlot, wetPrint } from './wet-tracks.js';
import { followFoot, footAim } from './foot-camera.mjs';
import { spawnSpot } from './spawn-spot.js';
import { WB, wet } from '../world/water-body.js';
import { PLACES } from '../ui/places.mjs';
import { floorSurface } from './acoustics.mjs';
import { headroom, wallBottom, wallTop } from '../buildings/roofs.js';
import { COL, POLE_DOWN, buildingAt, waterAt } from '../world/data.js';
import { walkLift } from '../world/terrain.js';
import { netSample } from './perf.js';
import { NET } from './net-clock.mjs';
import { tableAfter } from '../../server/wire.mjs';
import { worldSpace } from '../render/world-space.js';
import { addMover, lampRush, moverSample } from '../render/lamp-shadows.js';
import { unseen } from '../render/out-of-view.js';
import { REC } from '../render/parts.js';
import { rainCoverTick } from '../render/rain-cover.js';
import { ALL_CHARS, CHARS, CHAR_KEYS, dropMaterials, gunModel, gunSource, hasChar, loadAvatar, loadFar, makeAvatar, parseChar } from './avatar.js';
import { wear, wearable, worn } from './wardrobe.js';
import { farLevel, farSamples } from './far-models.js';
import { drawOver, loadAK, makeViewmodel } from './viewmodel.js';
import { onProps, prop } from './props.js';
import { FLASH_SIZE, makeFlash } from './muzzle.js';
import { SET, crossLook, keyName, onChange, rgba, save } from './settings.js';
import { AIM, FIRE, PAD, ctl, padKey, padName, padOk } from './pad-hint.js';
import { firstGames } from './help.js';
import { requireAccount } from '../ui/auth.js';
import { withNick } from '../ui/nick.js';
import { comeBack, gameUrl, lastServer, noteLeft, noteServer, pageId, serverPick, serverUrl } from './server.js';
import { onAway, onBack } from '../core/away.js';
import { speaker, wakeSound } from './speaker.js';
import { hideOver, showLost, showOver } from '../ui/over-panel.js';
import { resumeGame } from './pointer-lock.js';
import { addNade, dudNade, addZone, endZone, douseFire, burnBodies, quench, fireNow, blastGlow, boomNade, clearBlasts, clearNades, nadeSamples, tickNades, onNadeBounce, setNadeBodies, syncNade, liveNades, liveZones, smokeCores, smokeHides, NADE_THROW, wheelSpray, showNadePreview, hideNadePreview, nadeStart, waterSplash } from './nades.js';
import { pickupName, slotSvg, itemName, bindInv, setItems, clearItems, itemBack, itemTook, ringSample, tickItems, renderInv, invTick, invOpen, closeInv, toggleInv, addBag, setBags, bagEnd, itemsLine } from './inventory.js';
import { cargoDrop, cargoLand, cargoTook, cargoEnd, cargoSelf, cargoTick, cargoMap, cargoClock, cargoSample, clearCargo } from './cargo.js';
import { setHoly, clearHoly, holyBell, holyWin, holyTick, holyMap, holyMe, holyReloadMul, holySpeedMul, holyState, holyAudio, holyEnlist, holyEnlisted, holySample } from './holy.js';
import { domeSample } from './siege-dome.js';
import { quietNet } from './quiet.js';
import { setSiege, siegeSample, siegeYou, siegeOut, siegeWin, clearSiege, siegeTick, siegeMap, siegeNet, siegeAudio, domeHit } from './siege.js';
import { setDrones, dronesSnap, droneGone, clearDrones, dronesTick, dronesMap, dronesSample, dronesAudio } from './drones.js';
import { camera, canvas, renderer, scene } from '../render/renderer.js';
import { GFX, setCycle } from '../render/lighting.js';
import { big, closeMap, drawMini, mapTick } from '../ui/map.js';
import { CH, addLine, openChat } from './chat.js';
import { createVoice } from './voice.js';
import { showRadio, showSpeakers } from './voice-hud.js';
import { hushButton, hushNet, hushed, onHush } from './hush.js';
import { blastAt } from './sound-scene.mjs';
import { soundOcclusion } from './occlusion.mjs';
import { ambQuiet, ambReport, ambRoom, ambStart, ambTick } from './ambience.js';
import { statEvent } from './stats.js';
import { playerKey, account } from './identity.js';
import { initLeaders } from './leaders.js';
import { rest } from '../core/pause.js';
import { $, hide, reduceMotion } from '../core/env.js';
import { MUSKET_CUES, hearReload, motionCue, passEnvelope, reloadStage, strideGear } from './combat-audio.mjs';
import { hitCue, kitSound, gameLimiter, glassSound, arcCrackle, bellSound, boomSound, splashSound, burnSound, crackSound, domeDownSound, domeHitSound, domeHum, domeUpSound, droneBuzz, fireBed, fireSound, handSound, hitSound, loadSounds, nadeBounce, breathSound, ricoSound, rungSound, setRoom, shellTink, shotSound, sirenSound, smokeHiss, steamHiss, stepSound, wetStepSound, stormBed, stormZap, swingSound, thunderSound, waterSound } from './sfx.js';
import { ladderOn } from '../buildings/ladders.js';
import { clearStorm, setStorm, stormSample, stormAudio, stormMapOverlay, stormState, stormTick } from './storm.js';
import { edgeClear, edgeMap, edgeSet, edgeTick } from './border.js';
import { carAt, carPath as carOnly } from '../world/car-hit.js';
import { trunkPath } from './solids.js';
import { vehPast } from './veh-col.js';
import { MEET, rideShift } from './ride-shot.mjs';
import { holdBlow, knifeSeen, knifeTick, knifeView, letBlow, seenBlow, takeKnife } from './knife.js';
import { torchBegin, torchClear, torchEnd, torchFlag, torchOf, torchOn, torchSet } from './torch.js';
// a bullet's way to the first car or tree trunk: the server does not know them, the shooter's page tells it (fire, ray[3])
const carPath = (o, d, len, v, k) => trunkPath(o, d, carOnly(o, d, len, v, k), v, k);
import { fuelMap } from './petrol.js';
import { serviceMap } from './breakdown.js';
import { carInit, carGas, carWear, carHello, carFence, carHorn, carHorned, carKnock, carBump, carMsg, carRiders, carGone, carDent, carSnap, carCorrect, carDied, carClear, carSpawned, carOwned, carUse, carSeat, carView, carDsc, carRescue, carState, carTick, driving, atWheel, armed, rideAim, rideSpeed, carSeatOf, carSelf, carSeal, carShake, carSample } from './vehicles.js';
import { seatGroup, seatPose } from './car-crew.js';
import { raiseHedges } from '../landmarks/hedges.js';
import { lazyLeft, lookAhead } from '../landmarks/lazy-tiles.js';
import { breakBay, mendFences } from '../world/fence-fall.js';
import { TX, transitHit } from '../transit/transit.js';   // the timetable's trams, buses and trains knock the bodies down (transitTick)
import { setWhere } from './social.js';
import { carGlassBlast } from './car-glass.js';
import { glassBlast, glassUnder, onGlass } from './glass.js';
import { bladeImpact, bodyImpact, fxSamples, tracerShot, bindTracer, hitTracer, tickFx, clearFx, dmgFloat, ejectShell, onShellBounce, onFencePass, onRico, onPuddleHit, WALL_MAT, hardGround, fenceSight, fenceStop, muzzleSmoke, powderSmoke } from './impacts.js';
import { WEAPONS as WSRV, RULES, RELOAD_MS, AMMO_BOX, AMMO_NAME, DRONE_KINDS, F_LIGHT, GL, MUSKET, NAPALM, PACK, REGEN, SMOKE, W_BUS, W_CAR, W_CRASH, W_DRONE, W_EDGE, W_TRAIN, W_TRAM, ammoKey, armOf, bulletAt, bulletDrop, bulletSpeed, flightTime, isKnife, rayHit } from '../../server/combat.mjs';   // the server's own ballistics: the muzzle velocities, the drag and the bullet's fall
import { applyCombatRules, DECAY, FEED, GUN, byRound, coneOf, farSight, kickOf, magMost, reloadAll, reloadMs, sightOf } from '../../server/gunplay.mjs';   // the sights, the scatter, the kick and the reload: one table with the server
import { rideSpread, seatOf } from '../../server/vehicles.mjs';
import { makePhysics } from '../../server/physics.mjs';   // the server's own shot scan: the page predicts the punched walls by the same code
import { groundH } from '../fortress/ground-height.js';
import { carrierLight } from './cargo-light.js';

/* ---------- online shooter: deathmatch on the city map ----------
   The server (server/index.mjs) owns health, kills and respawns. This module: the connection, the other players
   (simple procedural figures, drawn a little in the past between two snapshots: net-clock.mjs), the gun in hand, shooting with the
   line of fire checked against terrain and buildings, and the game panels. The bullet really flies on the server
   (server/game.mjs, at the weapon's vel from server/combat.mjs): the page draws the tracer to the wall and the server's
   'bhit' cuts it at the body when the bullet arrives — the damage, the hit marker and the blood all land together. */
// the weapons (keep server/combat.mjs in step; the server has the damage): the rifle fires bursts, the shotgun
// throws eight pellets in a cone, one shot per click. The scatter, the kick and the sights are in server/gunplay.mjs
const WEAPONS = [
  { name: 'Автомат', mag: 30, reloadMs: 1800, gapMs: 100, range: 160, pellets: 1, auto: true },
  { name: 'Дробовик', mag: 6, reloadMs: 2600, gapMs: 800, range: 45, pellets: 8, auto: false },
  { name: 'Снайперская', mag: 5, reloadMs: 2800, gapMs: 1300, range: 400, pellets: 1, auto: false, scope: true },   // right mouse button: the scope
  { name: 'Пистолет', mag: 12, reloadMs: 1400, gapMs: 170, range: 90, pellets: 1, auto: false, vol: 0.25, hear: 150 },
  { name: 'Пулемёт', mag: 100, reloadMs: 4500, gapMs: 65, range: 140, pellets: 1, auto: true, vol: 0.45, hear: 260 },
  { name: 'M4A1', mag: 30, reloadMs: 1700, gapMs: 90, range: 170, pellets: 1, auto: true, vol: 0.35, hear: 220 },
  { name: 'SCAR-L', mag: 30, reloadMs: 2000, gapMs: 110, range: 180, pellets: 1, auto: true, vol: 0.42, hear: 240 },
  { name: 'AR-15', mag: 30, reloadMs: 1800, gapMs: 105, range: 200, pellets: 1, auto: true, vol: 0.33, hear: 230 },
  // the RG-6 hand grenade launcher: the trigger held fires the drum round by round; each is a grenade the server flies
  // (combat.mjs GL), not a bullet — range is only the inventory's bar (its sight is graduated to 350 m)
  { name: 'РГ-6', mag: 6, reloadMs: 3600, gapMs: 320, range: 350, pellets: 1, auto: true, launcher: true, vol: 0.5, hear: 220 },
];
// what the weapons of the table do not say themselves: how loud, how far it is heard, the size of the gun in your hands
const FEEL = { vol: 0.35, hear: 220, vm: 0.55 };
const MUZZLE = 0.6;   // the barrel this far along the ray from the eye (keep server/game.mjs in step): the tracer leaves the gun, not the face
// Preserve the client's small trigger margin over the server's shot interval.
const gapMargin = WEAPONS.map((w, i) => w.gapMs - WSRV[i].gapMs);
function tune(rules) {
  applyCombatRules(rules);
  WEAPONS.forEach((w, i) => {
    w.gapMs = WSRV[i].gapMs + gapMargin[i]; w.mag = WSRV[i].mag; w.reloadMs = RELOAD_MS[i];
  });
}
let sequence = 0;
const gamePacket = m => JSON.stringify({ ...m, seq: ++sequence });
const MP = { storm: false, on: false, ws: null, id: 0, name: '', clan: '', tag: '', side: '', backPick: '', hp: 100, dead: false, deadAt: 0, weapon: 0, nades: 2, smokes: 1, napalms: 1, lastNade: 0, burnAt: 0, lastBurnSnd: 0, spec: 0, specMode: 0, scope: false, zoom: 0, opticMag: 8, dotBoost: 0, dotBoostAt: 0, dotBoostCd: 0, ammo: [30, 6, 5, 12, 100, 30, 30, 30, 6], reserve: [90, 24, 15, 36, 200, 90, 90, 90, 18], meds: 0, lastMed: 0, noAmmoAt: 0, dryT: 0, reloadAt: 0, reloadW: 0, reloadMs: 1, reloadNext: 0, reloadDry: false, lastShot: 0, drawT: 0, firing: false, burst: 0, shotN: 0, heat: 0, supp: 0, rtt: 0, rtts: [], pingT: 0, server: '', kills: 0, deaths: 0, board: [], win: 30, spawn: 0, kick: 0, sendT: 0, sights: { sight: 0, optic: 0 }, attach: [null, null, null, null, null, null, null, null, null], loadout: [0, 3], pack: [1, 2, 4, 5, 6, 7, 8, ...Array(23).fill(null)], glAim: false };   // two equipped guns + the ten-cell backpack (server/combat.mjs LOADOUT/PACK): a cell holds a gun index or a stored item ('sight', 'optic', 'med', 'nade'); sights: loose in the pack, attach: mounted per weapon
// the pockets (keep server/combat.mjs in step: RESERVE and INV): the server owns them, the page only shows and predicts
const RESERVE = [90, 24, 15, 36, 200, 90, 90, 90, 18], NADE_MAX = 2, MED_MAX = 3;
// the rounds a gun has besides its magazine: the reserve and the boxes of its rounds in the pack (the server opens them
// into the reserve when a reload needs them, game.mjs openAmmo)
const boxesOf = w => MP.pack.filter(k => k === ammoKey(w)).length;
const spare = w => MP.reserve[w] + boxesOf(w) * AMMO_BOX[w];   // the ready belt caps: the surplus rides in the pack and refills the belt as it is spent
// the aimed grenade throw: G takes the grenade in hand, the mouse aims it, the left button held down charges the power
const NAIM = { on: false, charging: false, t0: 0, power: 0, full: false, at: 0 };
const NTHROW = { at: 0, pw: 0, gone: false, kind: 'nade' };   // the throw just made: the arm follows through, then the weapon comes back up; gone: its grenade is in the air
const nadeCount = k => k === 'smoke' ? MP.smokes : k === 'napalm' ? MP.napalms : MP.nades;   // the ready belt of each kind
// the grenade menu (G): the three kinds in the order of the menu and of the wheel; nadeSel is the kind G takes next
// (the last one taken, while there is one of it), the HUD chip lights it
const NADE_KINDS = ['nade', 'smoke', 'napalm'], NADE_BOX = { nade: 'mpNadesBox', smoke: 'mpSmokeBox', napalm: 'mpNapalmBox' };
let nadeSel = 'nade';
const nadeNext = () => (nadeCount(nadeSel) > 0 ? nadeSel : NADE_KINDS.find(k => nadeCount(k) > 0) || nadeSel);   // what G takes now
// the dead man's camera: 0 — from the eyes of the watched player (the default), 1 — from behind the back, 2 — a free
// flight over the city; F cycles the three, the choice is remembered (the old two-view choice dpils.specfp migrates)
try { const s = localStorage.getItem('dpils.specmode'); MP.specMode = s === '1' ? 1 : s === '2' ? 2 : localStorage.getItem('dpils.specfp') === '0' ? 1 : 0; } catch (e) {}
bindInv({ useMed, switchWeapon,
  gunBlocked: (w, lent) => {   // lent: the gun on the ground was lent to the fallen, it cannot make the own lent one his
    if (MP.loadout.includes(w) || MP.pack.includes(w)) return MP.issued['g' + w] && !lent ? '' : 'уже есть';
    return MP.pack.includes(null) ? '' : 'рюкзак полон';
  },
  // a gun from the backpack into a chosen equipped slot (the inventory's drag): the slot in hand is the same as taking it in hand
  swap: (w, slot) => {
    if (MP.dead || !MP.ws || MP.ws.readyState !== 1 || slot < 0 || slot >= MP.loadout.length) return;
    if (MP.loadout[slot] === MP.weapon) { switchWeapon(w); return; }
    const pi = MP.pack.indexOf(w); if (pi < 0 || MP.loadout.includes(w)) return;
    MP.pack[pi] = MP.loadout[slot]; MP.loadout[slot] = w;   // predicted; the server's 'inv' confirms
    MP.ws.send(gamePacket({ t: 'swap', w, slot })); if (isKnife(w)) kit('knifeOut'); else hand('draw', 0.4, w); slotsT = performance.now() + 1600; updatePanel();
  },
  nade: kind => { closeInv(); nadePrep(kind); },   // a grenade clicked in the inventory: as its key, to the hand
  ready: kind => {
    if (MP.dead || !MP.ws || MP.ws.readyState !== 1) return;
    MP.ws.send(gamePacket({ t: 'ready', kind })); kit('pick');
  },
  attach: (w, kind) => {
    if (MP.dead || !MP.ws || MP.ws.readyState !== 1) return;
    MP.ws.send(gamePacket({ t: 'attach', w, kind })); kit(kind ? 'attach' : 'detach');
  },
  beep: kind => { if (kind !== 'med') kit(kind === 'pick' ? 'pick' : 'empty'); },   // a kit sounds once, on 'heal'
  clank: (x, y, z) => { const s = spot(x, y, z); if (s.d < 35) try { nadeBounce(ac(), actx.master, 'ground', 0.55 * (1 - s.d / 35), s.d, s.pan); } catch (e) {} },   // the gun of a fallen meets the ground
});
// the mounted sights of every weapon onto the arms in hand (and back, when a weapon is swapped or a sight taken off)
function syncVm() { if (vm) MP.attach.forEach((k, w) => vm.attach(w, k)); }
function useMed() {
  const now = performance.now();
  if (MP.dead || MP.meds <= 0 || MP.hp >= RULES.hp || now - MP.lastMed < 800 || !MP.ws || MP.ws.readyState !== 1) return false;
  MP.lastMed = now; MP.ws.send(gamePacket({ t: 'use', kind: 'med' })); return true;
}
/* the med kit by itself (Настройки → Игра → Автоаптечка): when the health falls to the threshold and a kit is at hand,
   it is spent as if the key were pressed — the server judges it the same way. The pause waits that long after the last
   damage (out of the fire first); "keep the last" leaves one kit, on the belt or in the pack, for the hand. While the
   answer of a kit is on its way no second one is asked, so a slow connection does not burn two kits for one wound. */
let lastHurtAt = 0, autoMedAt = 0;
function autoHealTick(now) {
  if (!SET.autoHeal || MP.dead || MP.hp >= RULES.hp || MP.hp > Math.min(SET.autoHealAt, RULES.hp - 1) || MP.meds <= 0) return;
  if (SET.autoHealKeep && MP.meds + MP.pack.filter(x => x === 'med').length <= 1) return;
  if (now - lastHurtAt < SET.autoHealDelay * 1000 || now - autoMedAt < 1500) return;
  if (useMed()) autoMedAt = now;
}
// the health bar glows green while the health comes back by itself (REGEN, server/combat.mjs): the server sends every
// point of it, the last ones 1000 / REGEN.slow ms apart; it goes out at the full and at the next damage
let regenOff = 0;
function regenMark(on) { const s = el('mpStat'); clearTimeout(regenOff); if (!on) { delete s.dataset.regen; return; } s.dataset.regen = 1; regenOff = setTimeout(regenMark, 1000 / Math.max(0.1, REGEN.slow) + 600); }
// the HUD's med kit chip carries a small «авто» while the kit is spent by itself
function medsBadge() { const b = el('mpMedsBox'); if (!b) return; b.dataset.auto = SET.autoHeal ? 1 : 0; b.title = 'Аптечки (' + keyName(SET.keys.med) + ')' + (SET.autoHeal ? ' · автоаптечка при ≤ ' + SET.autoHealAt + ' HP' : ''); }
STATE.mp = false;
initLeaders(() => (MP.on ? MP.url : serverUrl()));   // the leaderboard needs no city: its buttons work from the first frame, while the town still loads
let voice = null;
const remotes = new Map();   // id → { name, group, buf: [{ t, x, y, z, yaw, pitch }], tag }
const marks = new Map();   // id → until: the cargo carriers marked for everyone (server/game.mjs, 'marked'/'unmark')

/* ---------- geometry ---------- */
// the server's shot scan over the page's own city data: fire() predicts the wall (and the walls punched through by the
// weapon's budget) by exactly the code the server flies — the tracer and the hit agree on thin sheds and corner clips
const cityPhys = makePhysics(buildingAt, (x, z, y) => groundH(x, z, y));
// how far the shot flies before the ground or a roof line stops it (sight lines, sound, the near-wall muzzle check);
// the scan starts at 0.3 m (a wall the shooter leans on stops the shot too) and is bisected to ~3 mm (the same
// refinement impacts.js uses for the mark), so the tracer stops at the wall, not up to 1.5 m inside it. The barrel
// stands MUZZLE along the ray: fire/otherShot start the tracer there, and a wall nearer than the barrel rests the muzzle
// on it (a zero-length flight, the mark at the face).
// v (m/s) and k (drag) bend the scan down by the bullet's gravity — the same arc the server flies (combat.mjs bulletDrop)
function freePath(o, d, len, cars = false, v = 0, k = 0) {   // cars: parked and standing cars stop it too (shots only; sight lines look over them)
  const wall = wallPath(o, d, len, v, k);
  return cars ? carPath(o, d, wall, v, k) : wall;
}
function wallPath(o, d, len, v, k = 0) {
  const block = t => {
    const x = o[0] + d[0] * t, y = o[1] + d[1] * t - (v ? bulletDrop(t, v, k) : 0), z = o[2] + d[2] * t, g = groundH(x, z, y);
    if (y < g) return true;
    const b = buildingAt(x, z, y); return !!(b && y < (b.y ?? g + (b.top || 12)));   // the height matters: an open canopy does not muffle sound
  };
  if (block(0)) return 0;
  for (let t = 0.3, step = 0.5; t < len; t += step) {
    if (!block(t)) { if (t >= 3) step = 1.5; continue; }
    let lo = Math.max(0, t - step), hi = t;
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (block(m)) hi = m; else lo = m; }
    return hi;
  }
  return len;
}
// the tracer's origin: MUZZLE along the ray from the eye, or the wall face when the barrel rests on it
function muzzleAt(eye, d, wallEye) {
  const mz = Math.min(MUZZLE, wallEye);
  return { o: [eye[0] + d[0] * mz, eye[1] + d[1] * mz, eye[2] + d[2] * mz], mz };
}
const aim = (yaw = P.yaw, pitch = P.pitch) => { const cp = Math.cos(pitch); return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp]; };
// how wide the shots scatter now: a little always, more when walking or running, more after each shot of a burst
const MOVE = () => [SET.keys.forward, SET.keys.back, SET.keys.left, SET.keys.right];
const aimMode = () => sightOf(MP.weapon, MP.attach[MP.weapon]);   // what the right button brings to the eye (gunplay.mjs); null: the arc of the RG-6
function spreadNow() {
  const ride = rideSpeed(), v = Math.hypot(P.vx, P.vz);   // the real speed: the brake slide still counts as moving (the inertia, player.js MOVE)
  const moving = ride == null && (MOVE().some(k => keys.has(k)) || v > 0.5), run = !P.steady && (keys.has(SET.keys.run) || keys.has('ShiftRight')) || v > 7;
  return coneOf(MP.weapon, { mode: MP.zoom > 0.9 ? aimMode() : null, bloom: MP.burst, move: !moving ? 0 : run ? 2 : 1, crouch: ride == null && P.crouch, air: ride == null && P.up > 0.02 }) + (ride == null ? 0 : rideSpread(ride));   // a passenger's aim is shaken by the car
}

/* ---------- figures of the other players ---------- */
const GEO = { box: new THREE.BoxGeometry(1, 1, 1), head: new THREE.SphereGeometry(0.17, 12, 8) };
function makeFigure(hue) {
  const col = new THREE.Color().setHSL(hue, 0.65, 0.42), dark = new THREE.Color().setHSL(hue, 0.5, 0.2);
  const mc = worldSpace(new THREE.MeshLambertMaterial({ color: col })), md = worldSpace(new THREE.MeshLambertMaterial({ color: dark })), ms = worldSpace(new THREE.MeshLambertMaterial({ color: 0xe0b890 })), mg = worldSpace(new THREE.MeshLambertMaterial({ color: 0x25272b }));
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; const part = (m, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(GEO.box, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); g.add(o); return o; };
  part(md, 0.2, 0.8, 0.22, -0.12, 0.4, 0); part(md, 0.2, 0.8, 0.22, 0.12, 0.4, 0);   // legs
  part(mc, 0.46, 0.6, 0.26, 0, 1.1, 0);   // torso
  part(mc, 0.13, 0.55, 0.13, -0.3, 1.12, 0); const arm = part(mc, 0.13, 0.13, 0.55, 0.28, 1.2, -0.25);   // arms: the right one holds the gun forward
  part(mg, 0.07, 0.1, 0.62, 0.28, 1.2, -0.45);   // the gun
  const head = new THREE.Mesh(GEO.head, ms); head.position.set(0, 1.58, 0); g.add(head);
  g.userData.head = head; g.userData.arm = arm; return g;
}
function addRemote(id, name, char) {   // no sides: every player wears a hue of his own (the golden-ratio walk over the ids)
  if (remotes.has(id) || id === MP.id) return remotes.get(id);
  const hue = (id * 0.381966) % 1, group = makeFigure(hue), tag = document.createElement('div'), nm = document.createElement('span'), mk = document.createElement('i'); tag.className = 'mp-tag'; nm.className = 'nm'; nm.textContent = name || '…'; mk.className = 'mk'; tag.append(nm, mk); tag.hidden = true; group.visible = false; group.userData.noProbe = true; group.userData.tall = 2.6; scene.add(group); addMover(group); $('mpTags').append(tag);
  group.userData.puddleWalker = true;   // players and bots share the same reflected pose
  const r = { id, name, hue, group, buf: [], tag, nm, tagCls: '', aimT: 0, char: parseChar(char), figHead: group.userData.head, figArm: group.userData.arm }; remotes.set(id, r); attachAvatar(r); return r;
}
/* ---------- the models of the game, loaded with the city ----------
   The arms with the AK (viewmodel.js, their file also has the AK of the others), the soldier and the guns
   (avatar.js) and the items of the map (props.js) are loaded while the city is built
   (src/main.js), and the arms are put on the camera. One player with every gun, one of each item and one
   of each mark of a firefight join the scene for the warm-up of the city's shaders (render/post.js warmUp), their
   textures sent to the GPU. So a game starts with the
   ready models from its first frame, without a pause at the first player or the first shot. The samples leave the
   scene after the first hidden frame; their materials are not disposed, so the programs stay compiled for the players
   to come. The boxes of makeFigure and of the gun in hand remain for a file that did not come. */
let modelsP = null, modelsDone = false, samples = null, farP = null, warmed = null;   // warmed: the characters among the samples
// the character chosen on an earlier visit (initUi puts it in #mpChar later): its file is asked for first (avatar.js loadAvatar)
const savedChar = () => { try { return parseChar(JSON.parse(localStorage.getItem('dpils.mp') || '{}').char); } catch (e) { return ''; } };
// onPart(f): the share of the files that have come (the loading bar)
function loadModels(onPart) {
  if (modelsP) return modelsP;
  onPuddleHit(puddleImpact);
  const files = [loadAK(), loadAvatar(savedChar()), new Promise(r => onProps(r))]; let n = 0;
  if (onPart) for (const f of files) f.then(() => onPart(++n / files.length));
  modelsP = Promise.all(files).then(([k, a]) => {
    if (k) upgradeAK(); if (a) upgradeViewmodels();
    samples = new THREE.Group(); samples.visible = false;
    samples.userData.chars = ALL_CHARS.filter(hasChar);   // the bots' figures too: their shaders and textures warm with the rest
    for (const key of samples.userData.chars) { const av = makeAvatar(key, { fight: true, every: true }); if (av) samples.add(av.root); }
    for (const o of [...fxSamples(), ...nadeSamples(), vm && vm.handSamples(), prop('ammo'), prop('med'), prop('sight'), prop('mro'), prop('optic'), cargoSample(), carrierLight(), dronesSample(), ringSample()]) if (o) samples.add(o);
    farP = loadFar().then(() => { const av = samples && makeAvatar('bw', { fight: true }); if (av) { av.setFar(1); samples.add(av.root); } });   // worked out beside the page; the load does not wait for them
  }).catch(e => console.error(e)).finally(() => { modelsDone = true; });
  return modelsP;
}
let extras = null, cars = null;   // the altars, the dome, the storm and the cars: compiled and drawn with the samples
/* For their shaders, asked for before they join the scene. The altars, the dome and the storm wait for no file; how the pictures of
   the cars are packed is known once a model has come (src/render/pack.js packing) */
function modelSamples() {
  if (!extras) { extras = new THREE.Group(); extras.visible = false; extras.add(holySample(), domeSample(), siegeSample(), stormSample()); }
  if (samples && !cars) extras.add(cars = carSample());
  return samples ? [samples, extras] : [extras];
}
// on: the samples into the scene just before its warm-up, their textures (and those of the arms) to the GPU, one at a
// time with a pause between them when the slice is used up (src/core/pause.js); off: out again
const bared = [];   // what the first frame draws though it is hidden: [the object, whether it was shown, whether it is left out off screen]
const bare = root => root.traverse(o => { if (o.isLight) return; bared.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
async function warmSamples(on) {
  if (!samples) return;
  rainCoverTick(on);   // the map of the roofs over the rain of a storm is drawn in the hidden frame too
  if (!on) { bared.splice(0).forEach(([o, seen, cull]) => { o.visible = seen; o.frustumCulled = cull; }); samples.removeFromParent(); samples = null; if (vm) vm.group.visible = false; if (warmed) farP.then(() => worn(warmed)); return; }
  warmed = samples.userData.chars;
  // ANGLE still builds input layouts on the first actual draw. Draw the samples and their moving shadows
  // in front of the camera in the hidden first frame, before the player connects to a server.
  samples.position.set(0, -1.7, -5); samples.visible = true; samples.userData.noProbe = true;
  camera.add(samples); addMover(samples, 3);
  if (vm) vm.group.visible = true;
  const tex = new Set();
  camera.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) for (const v of Object.values(m)) if (v && v.isTexture) tex.add(v); });
  for (const t of tex) { await rest(); renderer.initTexture(t); }
  samples.add(modelSamples()[1]);
  /* Shown and in the view is not enough: the guns not in hand, the flash of a shot, the altars, the dome and the cars were hidden,
     and the camera of the load hangs 150 m up, over the top of the map of moving shadows, so no shadow of a fighter was
     drawn. Each met the card in the middle of a fight, 30–160 ms at a driver that had not seen it (2026-12-27). Now all of
     them are drawn, out of the view or not. */
  samples.add(...farSamples(), ...moverSample());   // and the light model that throws the shadow of a fighter
  bare(samples); if (vm && !STATE.touch) bare(vm.group);
}
// the ready animated model instead of the simple figure (the chosen character; the boxes remain if the file did not come)
function attachAvatar(r) {
  if (r.av) return;
  if (!modelsDone) { loadModels().then(() => { if (!r.av && remotes.has(r.id)) attachAvatar(r); }); return; }   // only if the city was ready before the files
  const own = wearable(r.char), av = makeAvatar(own ? r.char : '', { fight: true }); if (!av) return;
  if (!own) { const key = r.char; wear(key).then(ok => { if (ok && r.char === key && r.av === av) r.fit = true; }); }   // a late character: the operator stands in, the tick puts it on
  for (const c of r.group.children) if (c !== r.markBeam) c.visible = false;
  r.group.add(av.root); r.av = av; r.group.userData.asShade = av.asShade;
  (r.attach || []).forEach((k, w) => av.setAttach(w, k));   // the sights the server says this player mounted
  if (av.root.userData.head) { r.group.userData.head = av.root.userData.head; r.group.userData.arm = av.root.userData.arm; }   // the aim turns the proxies of the person
}
function rebuildAvatar(r) {   // the character changed on the board: the old model off, the new one on
  if (r.av) {
    r.group.remove(r.av.root);
    dropMaterials(r.av.root);
    r.av = null; r.fit = false; r.gunW = -1; r.shotAt = 0; r.group.userData.asShade = null; r.group.userData.head = r.figHead; r.group.userData.arm = r.figArm;
  }
  attachAvatar(r);
}
// the gun in your own hands: the ready models in place of the boxes
function upgradeViewmodels() {
  models.forEach((m, i) => {
    if (vm && (vm.has(i) || vm.addWeapon(i, gunSource(i)))) { m.clear(); return; }   // the arms of viewmodel.js hold it: the boxes and their fists go
    const g = gunModel(i); if (!g || m.userData.ready) return; m.userData.ready = true;
    m.children.forEach(c => { if (!c.userData.keep) c.visible = false; });   // the old boxes off (the hands stay)
    const s = [0.55, 0.29, 0.46, 0.8, 0.44, 0.55, 0.55, 0.55][i] ?? FEEL.vm;   // the fp_* guns are in metres: these keep the on-screen size of the old boxes
    g.rotation.y = Math.PI; g.scale.multiplyScalar(s); g.position.set(0.05, i === 3 ? 0.07 : -0.02, i === 3 ? 0.02 : 0.12); m.add(g);
    m.userData.flashZ = g.position.z - (g.userData.muzzle || 0.5) * s; m.userData.flashY = g.position.y + (g.userData.muzzleY || 0) * s;   // the flash at the muzzle tip
    hands[i].scale.setScalar(i === 3 ? 0.6 : 1);   // the pistol is small: its fists too
    placeHands(hands[i], HAND_REAL[i]);   // the real model's grip sits a little differently than the box's
  });
}
// the AK in your own hands: the arms of the soldier with their clips (viewmodel.js) in place of the boxes. Its file
// comes before the avatars: they take their AK from it
let vm = null, vmX = 0, vmZ = 0, vmSpeed = 0;
function upgradeAK() {
  if (vm) return; vm = makeViewmodel(camera); if (!vm) return;
  models[0].clear(); MP.vm = vm; vm.setWeapon(MP.weapon); syncVm(); if (vm.has(MP.weapon) && !MP.dead) vm.equip();
}
function dropRemote(id) { const r = remotes.get(id); if (!r) return; scene.remove(r.group); r.tag.remove(); remotes.delete(id); marks.delete(id); }
function markRemote(id, on) {
  const r = remotes.get(id); if (!r) return;
  if (on && !r.markBeam) { r.markBeam = carrierLight(); r.group.add(r.markBeam); }
  else if (!on && r.markBeam) { r.group.remove(r.markBeam); r.markBeam = null; }
}
// the nick as the fight shows it: the tag of the player's team before it (server/teams.mjs) — [DVN] Nick
const label = e => (e.tag ? '[' + e.tag + '] ' : '') + e.name;
function nameOf(id) { const b = MP.board.find(e => e.id === id); return b ? label(b) : '?'; }
const labelOf = (id, name) => { const b = MP.board.find(e => e.id === id); return b ? label(b) : name; };
// a teammate (of a figure or of a row of the table): a member of the own team of the players, everybody else is a rival. The siege
// of the fortress has sides (`side` of the table while it is fought): there the own side are the mates and the other the
// foes, whatever their teams (ally in server/game.mjs)
const isMate = r => (MP.side && r.side ? r.side === MP.side : !!(MP.clan && r.clan === MP.clan));
const isFoe = r => !!(MP.side && r.side && r.side !== MP.side);
// the napalm spares the thrower's teammates (server/game.mjs ally): the page goes by the teams and the sides it knows; in the
// siege the two sides burn each other and nobody else
const fighterOf = id => (id === MP.id ? MP : remotes.get(id) || {});
const sparedBy = (by, id) => { if (by === id) return false; const a = fighterOf(by), b = fighterOf(id); return a.side && b.side ? a.side === b.side : !!(a.side || b.side) || (!!a.clan && a.clan === b.clan); };
const BODIES = [], NAPALM_CELL = NAPALM.cellR;
// the body of a killed remote: its last snapshot, the speed it had, and the throw of the killing blow —
// along the bullet's own tangent at the hit (m.bd of the server's kill), or along the blast's normal (−m.dx/dz);
// the known directions keep a tight spread, only an unknown one scatters wide, so no two falls match
function corpseOf(r, m) {
  const b = r.buf, c = { ...b[b.length - 1] }, p = b[b.length - 2] || c, dt = Math.max(0.03, (c.t - p.t) / 1000);
  c.vel = { x: (c.x - p.x) / dt, y: (c.y - p.y) / dt, z: (c.z - p.z) / dt };
  let dx, dz, spread;
  if (m.bd) { dx = m.bd[0]; dz = m.bd[2]; spread = 0.2; }   // the bullet's way: the body falls along it, into the struck zone
  else { dx = -(m.dx || 0); dz = -(m.dz || 0); spread = m.w === 9 || m.w === 8 ? 0.24 : 1.1; }   // the blast's normal (a grenade, the RG-6's round), almost exact
  if (Math.hypot(dx, dz) < 0.01) { const a = Math.random() * 6.283; dx = Math.sin(a); dz = Math.cos(a); }   // no direction known: any way
  const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * spread;
  c.fall = { x: Math.sin(a), z: Math.cos(a), y: m.bd ? m.bd[1] : 0, zone: m.zone == null ? (m.head ? 1 : 0) : m.zone, head: !!m.head, nade: m.w === 9 || m.w === 8, soft: m.w === 10 || m.w === 11, vf: m.vf == null ? 1 : m.vf, roll: (Math.random() - 0.5) * 0.5 };   // a fall crumples in place
  return c;
}
function pose(r, t) {
  const b = r.buf; if (!b.length) return null;
  while (b.length > 2 && b[1].t <= t) b.shift();
  const a = b[0], c = b[1] || a, k = c.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (c.t - a.t))) : 1, l = (u, v) => u + (v - u) * k;
  let dy = c.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  return { x: l(a.x, c.x), y: l(a.y, c.y), z: l(a.z, c.z), yaw: a.yaw + dy * k, pitch: l(a.pitch, c.pitch), h: l(a.h || 1.7, c.h || 1.7), w: c.w || 0, f: c.f || 0 };
}

/* ---------- the gun in hand, tracers, sounds ---------- */
const gun = new THREE.Group(), models = WEAPONS.map(() => new THREE.Group());
(function () {
  const m1 = worldSpace(new THREE.MeshLambertMaterial({ color: 0x2a2d31 })), m2 = worldSpace(new THREE.MeshLambertMaterial({ color: 0x6b4a2b })), m3 = worldSpace(new THREE.MeshLambertMaterial({ color: 0x555a60 }));
  const add = (g, m, sx, sy, sz, x, y, z) => { const o = new THREE.Mesh(GEO.box, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); g.add(o); };
  const [r, s, n] = models;
  add(r, m1, 0.06, 0.09, 0.52, 0, 0, 0); add(r, m1, 0.03, 0.03, 0.18, 0, 0.0, -0.33); add(r, m2, 0.055, 0.16, 0.1, 0, -0.11, 0.14); add(r, m1, 0.045, 0.13, 0.07, 0, -0.1, -0.06);   // rifle
  add(s, m3, 0.035, 0.035, 0.8, -0.022, 0.012, -0.12); add(s, m3, 0.035, 0.035, 0.8, 0.022, 0.012, -0.12); add(s, m2, 0.075, 0.06, 0.22, 0, -0.045, -0.3); add(s, m1, 0.07, 0.1, 0.3, 0, -0.01, 0.2); add(s, m2, 0.06, 0.16, 0.3, 0, -0.07, 0.38);   // shotgun: two barrels, pump, stock
  add(n, m1, 0.045, 0.07, 1.0, 0, 0, -0.2); add(n, m3, 0.02, 0.02, 0.45, 0, 0.0, -0.95); add(n, m1, 0.05, 0.05, 0.28, 0, 0.065, -0.15); add(n, m2, 0.06, 0.15, 0.4, 0, -0.06, 0.4); add(n, m1, 0.04, 0.12, 0.07, 0, -0.08, 0.02);   // sniper rifle: long barrel, scope, stock
  models.slice(3).forEach(m => add(m, m1, 0.05, 0.08, 0.4, 0, 0, -0.1));   // the simple boxes of the weapons that have no ready model yet
  models.forEach((m, k) => { m.visible = k === 0; gun.add(m); });
  gun.position.set(0.17, -0.16, -0.5); gun.scale.setScalar(0.8); gun.visible = false; camera.add(gun); camera.userData.noProbe = true; scene.add(camera);   // a touch higher so the hands on the grip show above the bottom edge
})();
// the hands that hold the gun: a fist on the grip, a supporting hand on the forend, the sleeves going off the bottom of the
// frame. They live inside each weapon model, so they switch, kick and tilt with it and hide when the scope is up.
const vmSkin = worldSpace(new THREE.MeshLambertMaterial({ color: 0xe0b890 })), vmSleeve = worldSpace(new THREE.MeshLambertMaterial({ color: 0x4b5320 }));
const HAND_BOX = [   // [right hand, left hand] on the fallback boxes of each weapon
  [[0, -0.10, 0.14], [0, -0.03, -0.20]], [[0, -0.07, 0.24], [0, -0.03, -0.30]], [[0, -0.08, 0.02], [0, -0.04, -0.30]],
  [[0, -0.05, 0.02], [-0.06, -0.07, 0.0]], [[0, -0.06, 0.05], [0, -0.03, -0.18]],
  [[0, -0.10, 0.14], [0, -0.03, -0.20]], [[0, -0.10, 0.14], [0, -0.03, -0.22]], [[0, -0.10, 0.14], [0, -0.03, -0.20]],   // M4A1, SCAR-L, AR-15: rifle-like
  [[0, -0.10, 0.12], [0, -0.06, -0.24]],   // RG-6: the pistol grip, the left hand on the fore grip ahead of the drum
];
const HAND_REAL = [   // the same on the ready models (their grip is at the holder's origin, shifted in upgradeViewmodels)
  [[0.05, -0.06, 0.12], [0.03, -0.03, -0.18]], [[0.05, -0.05, 0.13], [0.02, -0.04, 0.0]], [[0.05, -0.05, 0.12], [0.02, -0.03, -0.04]],
  [[0.05, 0.045, 0.03], [0.02, 0.025, 0.015]], [[0.05, -0.05, 0.12], [0.02, -0.03, -0.01]],
  [[0.05, -0.06, 0.12], [0.02, -0.03, -0.01]], [[0.05, -0.06, 0.12], [0.02, -0.03, -0.01]], [[0.05, -0.06, 0.12], [0.02, -0.03, -0.01]],   // M4A1, SCAR-L, AR-15
  [[0.05, -0.06, 0.12], [0.02, -0.07, -0.2]],   // RG-6
];
function makeArm(dir) {   // a fist with a wrist and a sleeve reaching toward the elbow (off the frame)
  const g = new THREE.Group(), d = new THREE.Vector3(...dir).normalize(), z = new THREE.Vector3(0, 0, 1);
  const fist = new THREE.Mesh(GEO.box, vmSkin); fist.scale.set(0.10, 0.09, 0.12); g.add(fist);
  const wrist = new THREE.Mesh(GEO.box, vmSkin); wrist.scale.set(0.08, 0.08, 0.07); wrist.position.copy(d).multiplyScalar(0.08); wrist.quaternion.setFromUnitVectors(z, d); g.add(wrist);
  const sleeve = new THREE.Mesh(GEO.box, vmSleeve); sleeve.scale.set(0.095, 0.095, 0.30); sleeve.position.copy(d).multiplyScalar(0.26); sleeve.quaternion.setFromUnitVectors(z, d); g.add(sleeve);
  return g;
}
function placeHands(hg, a) { hg.userData.R.position.set(...a[0]); hg.userData.L.position.set(...a[1]); }
const hands = models.map((m, i) => {
  const hg = new THREE.Group(); hg.userData.keep = true;
  const R = makeArm([0.16, -0.30, 0.10]), L = makeArm([-0.20, -0.30, 0.12]);   // right elbow to the bottom-right, left to the bottom-left
  hg.add(R, L); hg.userData.R = R; hg.userData.L = L; placeHands(hg, HAND_BOX[i]); m.add(hg); return hg;
});
// the grenade in hand while the gloved arms of viewmodel.js are not there (their file has not come): a fist like the
// fallback weapons hold, the sleeve off the bottom of the frame, on the camera; nadeHandTick moves it like the arms
const nadeHand = new THREE.Group(), nadeBall = new THREE.Group();
// the grenade of the kind in hand: the real model (props.js) or a stand-in until it comes — the frag a ball with
// a cap and a lever, the smoke an olive tube, the napalm a red one. setNadeHand is called on prep and when props arrive.
function setNadeHand(kind = 'nade') {
  nadeBall.clear();
  const m = prop(kind);
  if (m) { const h = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).y; m.scale.setScalar(0.5); m.position.y = -h * 0.25 + 0.017; nadeBall.add(m); return; }
  const mb = worldSpace(new THREE.MeshLambertMaterial({ color: kind === 'napalm' ? 0x8a2a22 : kind === 'smoke' ? 0x6a7a5a : 0x3d5a2a })), ml = worldSpace(new THREE.MeshLambertMaterial({ color: 0x8a8f94 }));
  if (kind === 'nade') {
    nadeBall.add(new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), mb));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 8), ml); cap.position.y = 0.038; nadeBall.add(cap);
    const lever = new THREE.Mesh(GEO.box, ml); lever.scale.set(0.007, 0.03, 0.014); lever.position.set(0.025, 0.025, 0); lever.rotation.z = -0.25; nadeBall.add(lever);
  } else {
    nadeBall.add(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.072, 12), mb));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 8), ml); cap.position.y = 0.042; nadeBall.add(cap);
    const lever = new THREE.Mesh(GEO.box, ml); lever.scale.set(0.006, 0.034, 0.012); lever.position.set(0.02, 0.028, 0); lever.rotation.z = -0.2; nadeBall.add(lever);
  }
}
nadeBall.position.set(-0.03, 0.02, -0.02); nadeHand.add(nadeBall);
const fist = makeArm([0.16, -0.30, 0.10]); fist.scale.setScalar(0.8); fist.position.set(0.01, -0.03, 0.02); nadeHand.add(fist);
nadeHand.visible = false; camera.add(nadeHand);
setNadeHand('nade');
onProps(() => setNadeHand(NAIM.on ? NAIM.kind : 'nade'));
// the flash of your own gun (muzzle.js): the AK of the arms has its own at its muzzle (viewmodel.js); this one serves
// the other guns, at the muzzle tip of the ready model (upgradeViewmodels keeps its place). Made on the first shot
let fpFlash = null;
function ownFlash() {
  if (!fpFlash) { fpFlash = makeFlash({ size: 0.9, wrap: drawOver }); fpFlash.group.rotation.y = Math.PI; gun.add(fpFlash.group); }
  const m = models[MP.weapon]?.userData || {}; fpFlash.group.position.set(0, m.flashY ?? 0, m.flashZ ?? -0.45);
  return fpFlash;
}
// One light for the flashes: of your own gun, or of a shot of someone near you, whichever is brighter now. A single
// light keeps the number of lights, and with it the shaders of the whole city, as they are. It stands in the scene itself
// (in world coordinates), not in the gun's group, and is always there, dark between the shots and in the walk: three
// counts only the lights that are shown, and a light that came and went with the gun — at the start of a game, at each
// death, with the scope up — changed the number of lights of every material, so all the shaders of the city were compiled
// again at the start of a game. The warm-up of the city (render/post.js) takes the lights among the scene's own children.
const flashLight = new THREE.PointLight(0xffb868, 0, 22, 2); scene.add(flashLight);
const near = { x: 0, y: 0, z: 0, t: 9, pow: 0 };   // the last flash of another player within 60 m
const MV = new THREE.Vector3();
// Use the visible barrel for cases, smoke, the light and the launcher's round.
// The arms on the camera are several metres behind the player in the outside view.
function avatarMuzzle(g, v) {
  if (g.userData.both) v.copy(g.userData.flashAt); else v.set(0, 0.04, g.userData.muzzle || 0.5);
  return g.localToWorld(v);
}
function ownMuzzle(v, w = MP.weapon) {
  if (MP.footCam?.gun) return avatarMuzzle(MP.footCam.gun, v);
  return vm && vm.has(w) ? vm.muzzle(v) : ownFlash().group.getWorldPosition(v);
}
function fireFlash() {
  if (vm && vm.has(MP.weapon)) vm.fire(FLASH_SIZE[MP.weapon], GUN[MP.weapon].push);
  else ownFlash().fire(1, FLASH_SIZE[MP.weapon]);
  ownMuzzle(MV);
}
const EV = new THREE.Vector3(), EQ = new THREE.Quaternion(), ER = new THREE.Vector3(), EU = new THREE.Vector3(), EB = new THREE.Vector3();   // the muzzle and the axes of another player's gun, for its spent case
let actx = null;
function ac() {   // the audio context of the game sounds, with one volume knob (the settings)
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    actx.volume = actx.createGain(); actx.volume.gain.value = SET.vol;
    actx.lim = gameLimiter(actx, speaker(actx));
    actx.volume.connect(actx.lim);
    newScene();
  }
  wakeSound(actx); return actx;
}
// A fresh input on re-entry keeps already scheduled distant reports and tails
// in the old match. The volume knob also controls ringing, past the ear filter.
function newScene() {
  actx.master = actx.createGain();
  actx.dull = actx.createBiquadFilter(); actx.dull.type = 'lowpass'; actx.dull.frequency.value = 20000; actx.dull.Q.value = -3;
  actx.master.connect(actx.dull); actx.dull.connect(actx.volume);
}
function silenceScene() {
  if (!actx) return;
  const old = actx.dull, fader = actx.master;
  fader.gain.setTargetAtTime(0, actx.currentTime, 0.012);
  setTimeout(() => old.disconnect(), 150);
  if (ringing) { ringing.stop(); ringing = null; }
  newScene();
}
onChange(() => { if (actx) actx.volume.gain.value = SET.vol; if (voice) voice.setVolume(SET.voiceVol); });
stormAudio.thunder = (vol, d, pan) => thunderSound(ac(), actx.master, vol, d, pan);   // the storm speaks through the game's own audio: one context, one volume knob
stormAudio.zap = vol => stormZap(ac(), actx.master, vol);
stormAudio.arc = (vol, pan) => arcCrackle(ac(), actx.master, vol, pan);
stormAudio.bed = () => stormBed(ac(), actx.master);
holyAudio.bell = (f0, vol, d, pan, delay) => bellSound(ac(), actx.master, f0, vol, d, pan, delay);   // the church bells of the race ring through the same audio
siegeAudio.up = (vol, d, pan) => domeUpSound(ac(), actx.master, vol, d, pan);   // the siege dome speaks through the same audio: its rise, its fall, the slap of a hit
siegeAudio.down = (vol, d, pan) => domeDownSound(ac(), actx.master, vol, d, pan);
siegeAudio.hit = (vol, pan) => domeHitSound(ac(), actx.master, vol, pan);
siegeAudio.hum = () => domeHum(ac(), actx.master);   // the field's hum while the dome stands: loud by the glass
dronesAudio.buzz = () => droneBuzz(ac(), actx.master);   // the drones of the raid whine through the same audio, the siren of its warning too
dronesAudio.siren = () => sirenSound(ac(), actx.master, 1);
quietNet.send = on => { if (MP.dead || !MP.ws || MP.ws.readyState !== 1) return false; MP.ws.send(gamePacket({ t: 'measure', on })); return true; };   // the check of the video card (gpu-test.js)
siegeNet.join = side => { if (MP.ws) MP.ws.send(gamePacket({ t: 'siegeJoin', side })); };   // the siege registration buttons send through the socket
carInit({   // the cars of the garage (vehicles.js): the socket, the living player, the arena's edge and the game's own audio
  send: m => { if (MP.ws && MP.ws.readyState === 1) MP.ws.send(gamePacket(m)); },
  me: () => MP.id, alive: () => MP.on && MP.started && !MP.dead, arena: () => MP.arena,
  audio: () => { try { return { ctx: ac(), out: actx.master }; } catch (e) { return null; } },
  spot: (x, y, z) => spot(x, y, z),
  onEnter: () => { nadeCancel(); closeInv(); MP.firing = false; MP.scope = false; MP.glAim = false; },   // the hands go to the wheel
  bodies: () => [...remotes.values()].filter(r => r.group.visible).map(r => ({ id: r.id, x: r.group.position.x, y: r.group.position.y, z: r.group.position.z })),
});
// a blast close by (k: 1 at the heart, 0 at the edge): after its bang the world goes dull and the ears ring, the closer the longer
let ringing = null;
function deafen(k, delay) {
  if (k < 0.045) return;
  try {
    ac(); const now = actx.currentTime, t0 = now + delay + 0.07, f = actx.dull.frequency;
    f.cancelScheduledValues(now); f.setValueAtTime(f.value, now);
    f.setTargetAtTime(250 + 2200 * (1 - k), t0, 0.015); f.setTargetAtTime(20000, t0 + 0.4 + 1.4 * k, 0.5 + 1.1 * k);
    if (ringing) ringing.stop();
    const o = actx.createOscillator(), g = actx.createGain();
    const pitch = 3050 + Math.random() * 480;
    o.frequency.setValueAtTime(pitch, t0); o.frequency.exponentialRampToValueAtTime(pitch * 0.96, t0 + 1.7);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.017 * k, t0 + 0.095);
    g.gain.setTargetAtTime(0, t0 + 0.23, 0.28 + 0.53 * k);
    o.connect(g); g.connect(actx.volume); o.start(t0); o.stop(t0 + 5);
    const voice = ringing = { stop() { g.gain.cancelScheduledValues(0); g.gain.setTargetAtTime(0, actx.currentTime, 0.008); o.stop(actx.currentTime + 0.06); } };
    o.onended = () => { if (ringing === voice) ringing = null; };
  } catch (e) {}
}
function bang(vol, low) {
  try {
    ac();
    const n = Math.floor(actx.sampleRate * 0.12), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, low ? 3 : 5);
    const s = actx.createBufferSource(), g = actx.createGain(), f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low ? 900 : 2400; g.gain.value = vol;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(actx.master); s.start();
  } catch (e) {}
}
// where a sound comes from: its distance (m) and side (-1 left … 1 right) for the camera
const SV = new THREE.Vector3();
// the burning smoke canisters: their hiss lasts while they burn (sfx.js smokeHiss), so its loudness and side follow
// the listener every frame (zoneSoundTick) instead of being fixed at the moment it lit. The napalm's patch roars and
// crackles while it burns (sfx.js fireBed): as loud as its cells burn (nades.js fireNow), from the heart of them, and
// gone when it is out
const zoneSnd = new Map(), ZONE_HEAR = 90, FIRE_HEAR = 75;
function zoneSound(m) {
  if (m.kind === 'fire') { try { const h = fireBed(ac(), actx.master); if (h) { h.fire = true; zoneSnd.set(m.id, h); zoneSoundTick(true); } } catch (e) {} return; }
  if (m.kind !== 'smoke') return;
  try {
    const durMs = m.durMs ?? SMOKE.durMs, age = m.left != null ? Math.max(0, durMs - m.left) / 1000 : 0, burn = (durMs - SMOKE.fadeMs) / 1000;
    if (age >= burn) return;
    const h = smokeHiss(ac(), actx.master, burn, age); if (!h) return;
    h.x = m.x; h.y = m.y + 0.2; h.z = m.z; zoneSnd.set(m.id, h); zoneSoundTick(true);
  } catch (e) {}
}
let zoneSndAt = 0;
function zoneSoundTick(now0 = false) {
  if (!zoneSnd.size || !actx) return;
  const now = performance.now(), t = actx.currentTime, dt = now0 ? 0 : Math.min(0.1, (now - zoneSndAt) / 1000); if (!now0) zoneSndAt = now;
  for (const [id, h] of zoneSnd) {
    if (h.fire) {
      const f = fireNow(id); if (!f) { h.stop(); zoneSnd.delete(id); continue; }
      const s = spot(f.x, f.y + 0.4, f.z), d = Math.max(0, 1 - s.d / FIRE_HEAR), k = Math.min(1, f.k * 1.6), v = 0.8 * d * d * k;
      h.level(v, s.pan, k);
      if (v > 0.01 && Math.random() < 14 * k * dt) h.pop(0.5 + 0.5 * d);   // the crackle, thicker the hotter it burns
      continue;
    }
    if (now > h.until) { zoneSnd.delete(id); continue; }
    const s = spot(h.x, h.y, h.z), k = Math.max(0, 1 - s.d / ZONE_HEAR), v = 0.85 * k * k;
    if (now0) { h.pos.gain.value = v; h.pan.pan.value = s.pan; } else { h.pos.gain.setTargetAtTime(v, t, 0.08); h.pan.pan.setTargetAtTime(s.pan, t, 0.08); }
  }
}
function stopZoneSounds() { for (const h of zoneSnd.values()) h.stop(); zoneSnd.clear(); }
function spot(x, y, z) {
  SV.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const d = SV.length(), r = Math.max(0.5, Math.hypot(SV.x, SV.z));
  return { d, pan: 0.85 * SV.x / r, rear: Math.max(0, SV.z / r) };
}
// the houses round the ear, for the echo of the shots (sfx.js setRoom): eight rays at the height of the head find the
// facades (and the hills) a shot slaps back from, one up a roof overhead. Four times a second, from wherever the camera is
let roomAt = 0;
function roomTick(now) {
  if (!actx || now - roomAt < 250) return; roomAt = now;
  const e = camera.matrixWorld.elements, o = [e[12], e[13], e[14]], walls = [];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, d = [Math.cos(a), 0, Math.sin(a)], r = wallPath(o, d, 90);
    if (r < 90) walls.push({ ray: i, d: r, pan: spot(o[0] + d[0] * Math.max(1, r), o[1], o[2] + d[2] * Math.max(1, r)).pan });
  }
  // A thin slab between storeys can fall between two samples of the bullet ray.
  const roof = headroom(o[0], o[2], o[1] - 0.35) < o[1] + 30 || wallPath(o, [0, 1, 0], 30) < 30;
  try { ambRoom(setRoom(actx, actx.master, walls, roof), carSeal()); } catch (err) {}
}
function occluded(x, y, z) {
  const e = camera.matrixWorld.elements;
  return soundOcclusion(e[12], e[13], e[14], x, y, z, buildingAt, groundH, headroom);
}
// the volumes of the shots, in the order of WEAPONS: measured (K-weighted loudness of the first 400 ms of your own shot,
// sfx.js shotSound, before the limiter) to stand against the AK as the guns do — the СВД 2.5 dB and the shotgun 2 dB over
// it, the Minimi 0.3 over, the SCAR-L 0.3, the M4A1 0.8, the AR-15 1.6 and the Makarov 4.5 dB under; the RG-6's dull push
// a few dB over by that measure (its energy is low, where the ear is deaf)
const SHOT_VOL = [0.55, 0.8, 0.95, 0.55, 0.7, 0.68, 0.63, 0.66, 0.55, 0.95];
// the debris of a fence's material (src/world/fence-shots.mjs INFILL)
const FENCE_SND = { conc: 'concrete', brick: 'stone', metal: 'metal', wood: 'wood' };
// a bullet stopped by a wall or the ground at distance len along d from o: the sound of the hit, if it is near enough to hear
function wallHit(o, d, len, hear = 45, v = 0, k = 0) {
  const [x, y, z] = v ? bulletAt(o, d, len, v, k) : [o[0] + d[0] * len, o[1] + d[1] * len, o[2] + d[2] * len], s = spot(x, y, z);
  if (s.d > hear) return;
  const fence = fenceStop(o, d, len, v, k);   // a fence: the ring of its sheet steel, the knock of its boards, the crack of its concrete
  if (fence) { try { hitSound(ac(), actx.master, fence === 'metal' ? 'metal' : 'wall', (fence === 'metal' ? 0.6 : 0.7) * 4 / (4 + s.d) * (1 - s.d / hear), s.d, s.pan, FENCE_SND[fence] || 'concrete'); } catch (e) {} return; }
  const car = !!carAt(x, y, z), ground = !car && y - groundH(x, z, y) < 0.5;
  if (car) { try { hitSound(ac(), actx.master, 'metal', 0.8 * 4 / (4 + s.d) * (1 - s.d / hear), s.d, s.pan); } catch (e) {} return; }
  if (ground && waterAt(x, z)) { try { waterSplash(x, groundH(x, z, y), z, 8); splashSound(ac(), actx.master, 0.55 * 4 / (4 + s.d), s.d, s.pan); } catch (e) {} return; }
  const mat = ground ? (hardGround(x, z) ? 'road' : 'grass') : (WALL_MAT[(buildingAt(x, z) || {}).kind] || 'concrete');
  try { hitSound(ac(), actx.master, ground ? 'ground' : 'wall', 0.7 * 4 / (4 + s.d) * (1 - s.d / hear), s.d, s.pan, mat); } catch (e) {}
}
/* the shooter id sits in a car, o: his eye as the server fires from it. What his streak needs (impacts.js tracerShot): the
   car c, off — how far his seat has gone on with it on this page (ride-shot.mjs), back — the eye behind the muzzle, meet —
   from there on it flies the true way. null: on foot */
function rideOf(id, o, meet = MEET) {
  const at = carSeatOf(id); return at && { c: at[0], off: rideShift(o, seatOf(...at)), back: MUZZLE, meet };
}
// a grenade of another out of a car ('nade'): where his hand (the launcher's barrel) is on this page, or null: on foot
function rideHand(m) {
  const r = rideOf(m.by, m.p); if (!r) return null;
  const l = Math.hypot(...m.v) || 1, [x, y, z] = m.p.map((v, i) => v + r.off[i] + m.v[i] / l * MUZZLE);
  return MV.set(x, m.kind === 'gl' ? y : y - 0.2, z);
}
// someone else's shot: its sound (later and duller the farther it is), the hits of its bullets near you and the crack of one
// that flies past your head
function otherShot(m, rs) {
  if (rs) rs.reloadSound = null;
  const ride = rideOf(m.id, m.o), from = ride ? m.o.map((v, i) => v + ride.off[i]) : m.o, mine = !!ride && (carSelf() || [])[0] === ride.c;   // where he is on this screen; mine: he sits in the car with you
  const wf = m.mus ? MUSKET : WEAPONS[m.w] || WEAPONS[0], vw = m.mus ? 9 : m.w, hear = m.mus ? MUSKET.hear : m.w === 2 ? 600 : (wf.hear ?? FEEL.hear), s = spot(...from);
  if (s.d < 60 && m.rays && m.rays[0]) { const d = m.rays[0]; near.x = from[0] + d[0] * 0.9; near.y = from[1] - 0.15 + d[1] * 0.9; near.z = from[2] + d[2] * 0.9; near.t = 0; near.pow = 0.8 * (1 - s.d / 60); }   // its flash lights the street
  if (s.d < hear) {
    if (s.d < 32) ambReport();
    let real = false; try { real = shotSound(ac(), actx.master, vw, (SHOT_VOL[vw] ?? 0.5) * (1 - s.d / hear) * 25 / (25 + s.d), s.d, s.pan, occluded(...from), s.rear); } catch (e) {}
    if (!real) bang((m.w === 2 ? 0.7 : m.w === 1 ? 0.5 : (wf.vol ?? FEEL.vol) * 0.85) * (1 - s.d / hear), true);
  }
  let heard = 0, close = 9, at = null;
  for (const r of m.rays) {
    // the server's length starts at the barrel; a zero length means the muzzle rested on a wall nearer than MUZZLE
    const vel = (WSRV[m.w] || WSRV[0]).vel || 560, drag = (WSRV[m.w] || WSRV[0]).drag || 0;   // the muzzle velocity and the drag live in the server's table (the page's copy above has neither)
    const mz = r[3] > 0 ? MUZZLE : Math.min(MUZZLE, wallPath(m.o, r, MUZZLE + 0.5, vel, drag));
    const o = [m.o[0] + r[0] * mz, m.o[1] + r[1] * mz, m.o[2] + r[2] * mz];
    const len = vehPast(ride && ride.c, () => (Array.isArray(r[5]) && r[5].some(w => w[2]) ? trunkPath : carPath)(o, r, r[3], vel, drag));   // a car or a trunk as this page draws it stops it too; not a car whose door the server let it through, nor his own
    const bounceKind = Array.isArray(r[6]) ? r[6] : null;
    const kind = mz + (bounceKind ? len + bounceKind[3] : len) < wf.range - 0.5 ? 'surface' : 'air';   // a body hit arrives as 'bhit' and cuts the tracer there
    const bounce = Array.isArray(r[6]) ? r[6] : null, walls = Array.isArray(r[5]) ? r[5] : null;
    const endO = bounce ? bounce[5] : o, endD = bounce ? bounce : r, endLen = bounce ? bounce[3] : len;
    const cb = kind === 'surface' && heard < 2 ? (heard++, () => wallHit(endO, endD, endLen, 45, bounce ? bounce[4] : vel, drag)) : null;   // of a shotgun's pellets, two are heard
    bindTracer(r[4], tracerShot(o, r, len, m.w, kind, 0xffb060, cb, walls, bounce, ride));
    if (MP.dead || mine) continue;
    const t = (P.x - m.o[0]) * r[0] + (P.y - m.o[1]) * r[1] + (P.z - m.o[2]) * r[2];   // the point of the bullet's path nearest to your head
    if (t < 6 || t > mz + len + 1) continue;
    const cx = m.o[0] + r[0] * t, cy = m.o[1] + r[1] * t - bulletDrop(Math.max(0, t - mz), vel, drag), cz = m.o[2] + r[2] * t, miss = Math.hypot(cx - P.x, cy - P.y, cz - P.z);
    if (miss < Math.min(close, 6)) {
      const s0 = Math.max(0, t - mz), ws = walls && walls.map(w => ({ at: w[0], f: w[1] }));
      const e = camera.matrixWorld.elements;
      close = miss;
      at = { time: flightTime(s0, vel, drag, ws), speed: bulletSpeed(s0, vel, drag, ws),
        pan: spot(cx, cy, cz).pan, across: r[0] * e[0] + r[1] * e[1] + r[2] * e[2],
        remaining: len - s0, point: [cx, cy, cz] };
    }
  }
  if (at) nearMiss(close, at, m.w);
  // the shooter's own case: out of the port of the gun in hand (the avatar holds it in the frame of the figure: +z
  // the barrel, +y the top, the right −x), or from the shoulder of the box figure while the models have not come
  if (m.mus) { const d = m.rays && m.rays[0]; if (d && s.d < 220) powderSmoke(from[0] + d[0] * 1.1, from[1] - 0.12 + d[1] * 1.1, from[2] + d[2] * 1.1, d); }   // a flintlock throws no case out
  else if (rs && !rs.fallT) {
    if (rs.av) {
      const g = rs.av.gun; avatarMuzzle(g, EV); g.getWorldQuaternion(EQ);
      ER.set(-1, 0, 0).applyQuaternion(EQ); EU.set(0, 1, 0).applyQuaternion(EQ); EB.set(0, 0, -1).applyQuaternion(EQ);
      ejectShell(m.w, [EV.x, EV.y, EV.z], [ER.x, ER.y, ER.z], [EU.x, EU.y, EU.z], [EB.x, EB.y, EB.z]);
    } else if (m.rays && m.rays[0]) {
      const d = m.rays[0], rl = Math.hypot(d[0], d[2]) || 1, rx = -d[2] / rl, rz = d[0] / rl;
      ejectShell(m.w, [m.o[0] + d[0] * 0.4 + rx * 0.12, m.o[1] - 0.12, m.o[2] + d[2] * 0.4 + rz * 0.12], [rx, 0, rz], [0, 1, 0], [-d[0], -d[1], -d[2]]);
    }
  }
}
/* A bullet past the head, when it gets there (t seconds after the shot, at v m/s): faster than sound it cracks, slower it
   only hisses by. One that passes within two metres presses you down: the view jerks, the edges of the picture darken,
   the breath behind a sight goes ragged (MP.supp, swayTick) for a couple of seconds. */
function nearMiss(d, at, w) {
  const { time: t, speed, pan, across, remaining, point } = at;
  if (remaining >= 0) {
    const pass = passEnvelope(d, t, speed, pan, across, remaining);
    const blocked = d > 0.6 && wallPath([P.x, P.y, P.z],
      [(point[0] - P.x) / d, (point[1] - P.y) / d, (point[2] - P.z) / d], d) < d - 0.15;
    try { crackSound(ac(), actx.master, pass, blocked); } catch (e) {}
  }
  if (d > 2) return;
  setTimeout(() => {
    if (!MP.on || MP.dead) return;
    const k = (1 - d / 2.6) * (w === 2 ? 1.6 : w === 3 ? 0.7 : 1);
    MP.supp = Math.min(1, MP.supp + 0.3 * k);
    punch.p = Math.min(0.05, punch.p + 0.006 * k * Math.random()); punch.y += (Math.random() - 0.5) * 0.01 * k; punch.r = Math.max(-0.03, Math.min(0.03, punch.r + (Math.random() - 0.5) * 0.02 * k));
  }, t * 1000);
}
// a round of the RG-6 left a barrel (server/game.mjs launch; its 'nade' message is the shot): its copy flies from the
// muzzle. Your own thump and flash were made at the click (launch); another's come now — the dull 'thoomp' later and
// duller with distance, the flash lighting the street, the recoil of the figure
function glShot(m) {
  const own = m.by === MP.id;
  if (own) ownMuzzle(MV, 8);
  const from = own ? null : rideHand(m);
  addNade(m, own ? (MP.weapon === 8 ? MV : null) : from);
  if (own) return;
  const rs = remotes.get(m.by); if (rs) { rs.reloadSound = null; rs.shotAt = performance.now(); }
  const p = from ? from.toArray() : m.p, s = spot(...p), hear = WEAPONS[8].hear;
  if (s.d < 60) { near.x = p[0]; near.y = p[1] - 0.15; near.z = p[2]; near.t = 0; near.pow = 0.9 * (1 - s.d / 60); }
  if (s.d < hear) {
    if (s.d < 32) ambReport();
    const v = (1 - s.d / hear) * 25 / (25 + s.d);
    let real = false; try { real = shotSound(ac(), actx.master, 8, SHOT_VOL[8] * v, s.d, s.pan, occluded(...p), s.rear); } catch (e) {}
    if (!real) { bang(WEAPONS[8].vol * 0.85 * (1 - s.d / hear), true); tone(120, 45, 0.18, 0.3 * v, 'sine', s.d / 340); }
  }
}
function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
  try {
    ac();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + delay; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(actx.master); o.start(t); o.stop(t + dur + 0.02);
  } catch (e) {}
}
/* ---------- shooting ---------- */
// Keep sound and muzzle flash immediate. Draw the actual spread on the server echo.
function ownShot(m) {
  const w = WSRV[m.w], ride = rideOf(m.id, m.o, Infinity);   // a passenger has gone on with the car since the click: the streak leaves his gun where it is now, straight for the point the bullet flies to
  m.rays.forEach((r, i) => {
    const { o } = muzzleAt(m.o, r, r[3] ? MUZZLE : 0), len = r[3];
    const bounce0 = Array.isArray(r[6]) ? r[6] : null;
    const kind = (bounce0 ? r[3] + bounce0[3] : r[3]) + MUZZLE < w.range - 0.5 ? 'surface' : 'air';
    const bounce = Array.isArray(r[6]) ? r[6] : null, walls = Array.isArray(r[5]) ? r[5] : null;
    const endO = bounce ? bounce[5] : o, endD = bounce ? bounce : r, endLen = bounce ? bounce[3] : len;
    const impact = kind === 'surface' && i < 2 ? () => wallHit(endO, endD, endLen, 45, bounce ? bounce[4] : w.vel, w.drag) : null;
    bindTracer(r[4], tracerShot(o, r, len, m.w, kind, 0xffe9a0, impact, walls, bounce, ride));
  });
}
const W = () => WEAPONS[MP.weapon] || armOf(MP.weapon), knifeOn = () => isKnife(MP.weapon);   // the weapon in the hands: a gun of the table above, or a knife (KNIVES of combat.mjs, knife.js)
/* ---------- the match of the server (hello.match, 'match'; server/storm.mjs) ----------
   Two hours — the day of the game; the door open for the first half hour; the «Шторм» of the last twenty minutes, then
   the victory table until the next match. The page keeps the phase and the countdowns as they came, counted on from
   the moment they came; the storm itself lives in storm.js (stormState). Without a timed match all of this
   stays empty and the kill target counts. */
const stormOn = () => stormState.on && (stormState.phase === 'play' || stormState.phase === 'sudden');   // one life: no respawn, the dead watch
const matchLeft = k => (MP.match ? Math.max(0, MP.match[k] - (performance.now() - MP.match.at)) : 0);
const span = ms => (ms >= 3600000 && ms % 3600000 === 0 ? ms / 3600000 + ' ч' : Math.round(ms / 60000) + ' мин');   // 2 ч, 30 мин, 20 мин
const hms = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss; };
// the middle of the score chip: the living in the storm, the time to it in the match, otherwise the kill target
function matchLim() {
  if (stormOn()) return 'в живых ' + stormState.alive;
  if (!MP.match) return 'до ' + MP.win;
  if (MP.match.phase === 'over') return 'новый раунд через ' + hms(matchLeft('left'));
  return '⚡ шторм через ' + hms(matchLeft('stormIn'));
}
function setMatch(m) {
  const prev = MP.match && MP.match.phase;
  MP.match = { ...m, at: performance.now() };
  document.body.classList.toggle('match-soon', m.phase === 'fight' && m.stormIn < 300000);
  if (prev && lastServer()?.n !== m.n) noteServer(serverPick(), m.n);   // the next match began with him in it: that is the one to come back to
  if (prev && prev !== m.phase && m.phase === 'fight') { banner('НОВЫЙ РАУНД', 'storm'); feed('Новый раунд: счёт обнулён, вход открыт ' + span(m.joinMs), 'sys'); }
  if (MP.started) updatePanel();
}
function fire(now) {
  const w = W();
  if (P.swim || P.vault || !rideAim()) return;   // the hands are swimming, on the top of a fence (player.js vaultTry) or on the wheel; a passenger shoots from his seat
  if (knifeOn() || MP.dead || !(STATE.locked || STATE.touch || STATE.pad) || now - MP.lastShot < w.gapMs || now < MP.drawT) return;   // drawT: the gun is still coming up; STATE.touch: the fight buttons of a phone (src/game/mobile.js); STATE.pad: a gamepad (src/game/gamepad.js), no pointer lock there
  if (MP.match && MP.match.phase === 'over') { if (now - (MP.coldMsgAt || 0) > 3000) { MP.coldMsgAt = now; feed('Раунд завершён — следующий через ' + hms(matchLeft('left')), 'sys'); } return; }   // the guns are cold after the storm, until the next match
  if (MP.reloadAt) { if (!byRound(MP.reloadW) || MP.ammo[MP.weapon] <= 0) return; MP.reloadAt = 0; }   // a gun filled round by round breaks the reload off and fires (game.mjs shoot)
  if (MP.ammo[MP.weapon] <= 0) { if (now - MP.dryT > 350) { MP.dryT = now; hand('dry', 0.5); } reload(now); return; }
  MP.shotN = now - MP.lastShot < w.gapMs * 1.6 + 60 ? MP.shotN + 1 : 0;   // which shot of the burst this is (gunplay.mjs kickOf)
  statEvent('shot'); MP.lastShot = now; MP.ammo[MP.weapon]--; MP.kick = 1; MP.heat = Math.min(1.6, MP.heat + (w.pellets > 1 ? 0.2 : 0.05));
  // The centre ray of the frame on screen already includes flinch and breath.
  const target = MP.footCam?.aim;
  const yaw0 = target?.yaw ?? P.yaw + punch.y + hold.y, pitch0 = target?.pitch ?? P.pitch + punch.p + hold.p;
  if (w.launcher) { launch(now, w, yaw0, pitch0); return; }
  const rays = Array.from({ length: w.pellets }, () => {
    const ang = Math.random() * Math.PI * 2, rad = spreadNow() * Math.sqrt(Math.random());
    return aim(yaw0 + Math.cos(ang) * rad, pitch0 + Math.sin(ang) * rad);
  });   // compatibility for servers running with DAC=off
  kickRecoil(now);
  fireFlash();
  camera.updateMatrixWorld(); const ce = camera.matrixWorld.elements;   // the case leaves the port on the right of the receiver: back from the muzzle, out to the right of the view
  ejectShell(MP.weapon, [MV.x, MV.y, MV.z], [ce[0], ce[1], ce[2]], [ce[4], ce[5], ce[6]], [ce[8], ce[9], ce[10]]);
  muzzleSmoke(MV.x, MV.y, MV.z, aim(yaw0, pitch0));
  ambReport();
  let real = false; try { real = shotSound(ac(), actx.master, MP.weapon, SHOT_VOL[MP.weapon]); } catch (e) {}
  if (!real) bang(w.pellets > 1 ? 0.6 : w.scope ? 0.8 : (w.vol ?? FEEL.vol), true);
  MP.ws.send(gamePacket({ t: 'shoot', at: NET.drawn, aim: aim(yaw0, pitch0), w: MP.weapon, rays }));
  if (MP.ammo[MP.weapon] <= 0) reload(now);
  updatePanel();
}
// the RG-6: one round along the aim (its spread already in the direction); the server flies it (game.mjs launch) and its
// 'nade' brings the copy, which starts at the muzzle drawn here. The kick is a shove, not a bullet's twitch; the drum
// turns, so no case flies out
function launch(now, w, yaw0, pitch0) {
  const sp = spreadNow(), ang = Math.random() * 6.283, rad = sp * Math.sqrt(Math.random()), d = aim(yaw0 + Math.cos(ang) * rad, pitch0 + Math.sin(ang) * rad);
  MP.ws.send(gamePacket({ t: 'shoot', at: NET.drawn, aim: aim(yaw0, pitch0), w: MP.weapon, rays: [[+d[0].toFixed(4), +d[1].toFixed(4), +d[2].toFixed(4)]] }));
  kickRecoil(now);
  fireFlash();
  muzzleSmoke(MV.x, MV.y, MV.z, d); muzzleSmoke(MV.x, MV.y, MV.z, d);   // a 40 mm round leaves a fat puff
  ambReport();
  let real = false; try { real = shotSound(ac(), actx.master, MP.weapon, SHOT_VOL[MP.weapon]); } catch (e) {}
  if (!real) { bang(w.vol, true); tone(120, 45, 0.18, 0.35, 'sine'); }
  if (MP.ammo[MP.weapon] <= 0) reload(now);
  updatePanel();
}
let slotsT = 0;   // the weapon belt stays visible until this moment: a switch (keys, wheel, inventory) or a spawn shows it, then it fades away
// take weapon i in hand: an equipped gun (a loadout slot) switches at once; a gun from the backpack is swapped into the
// active slot first (the server is told, the page predicts the swap so the gun appears without waiting for the echo)
function switchWeapon(i) {
  nadeCancel(); NTHROW.at = 0;   // a new weapon cuts the follow-through of a throw short
  if (MP.dead || !armOf(i) || i === MP.weapon) return;
  if (!MP.loadout.includes(i)) {
    const pi = MP.pack.indexOf(i);
    if (pi < 0) { feed(armOf(i).name + ' — нет в рюкзаке', 'sys'); return; }
    const slot = Math.max(0, MP.loadout.indexOf(MP.weapon));
    MP.pack[pi] = MP.loadout[slot]; MP.loadout[slot] = i;   // the old gun takes the cell the new one left
    if (MP.ws && MP.ws.readyState === 1) MP.ws.send(gamePacket({ t: 'swap', w: i, slot }));
  }
  const now = performance.now(), kn = isKnife(i), was = knifeOn();
  MP.reloadAt = 0;   // the hands leave the magazine for the other gun: the reload is off, here and on the server (game.mjs)
  MP.weapon = i; MP.firing = false; MP.scope = false; MP.glAim = false; MP.shotN = 0; MP.burst = 0; MP.drawT = kn ? 0 : now + GUN[i].raise * 1.6; MP.dotBoostAt = 0; MP.dotBoost = 0; if (!kn) crossGap = CROSS[i].ring ? 20 : CROSS[i].gap * SET.crossGap; inHand();
  if (kn) kit('knifeOut'); else { if (was) kit('knifeIn'); hand('draw', 0.4); }
  slotsT = now + 1600; updatePanel();
}
// the models follow MP.weapon
function inHand() {
  if (knifeOn()) takeKnife(performance.now());
  models.forEach((m, k) => { m.visible = k === MP.weapon; }); if (vm) { vm.setWeapon(MP.weapon); vm.equip(); }
}
/* The knife (knife.js). Its key takes the one he has, out of the pack too, and goes back to the weapon it replaced */
const knifeHands = () => !MP.dead && !NAIM.on && !NTHROW.at && !P.swim && !P.vault && !driving() && !(MP.match && MP.match.phase === 'over');
let beforeKnife = -1;
const nearKnife = () => [...MP.loadout, ...MP.pack].find(isKnife);   // the one its key takes
function knifeKey() {
  if (MP.dead) return;
  const has = w => MP.loadout.includes(w) || MP.pack.includes(w);
  if (knifeOn()) { switchWeapon(has(beforeKnife) ? beforeKnife : MP.loadout.find(w => w !== MP.weapon)); return; }
  const w = nearKnife();
  if (w == null) { feed('Ножа нет — купите в магазине склада или ищите в открытых домах', 'sys'); return; }
  beforeKnife = MP.weapon; switchWeapon(w);
}
const blowStart = k => { MP.kick = Math.max(MP.kick, 0.25); try { swingSound(ac(), actx.master, k, 0.5); } catch (e) {} };
const blowLand = k => {
  const target = MP.footCam?.aim;
  if (MP.ws && MP.ws.readyState === 1) MP.ws.send(gamePacket({ t: 'knife', w: MP.weapon, k: k === 'stab' ? 1 : 0, at: NET.drawn, aim: aim(target?.yaw ?? P.yaw + punch.y, target?.pitch ?? P.pitch + punch.p) }));
};
const knifeStep = now => knifeTick(MP.weapon, now, knifeHands() && (STATE.locked || STATE.touch || STATE.pad), blowStart, blowLand);
// a blow of anybody ('knife'): the swing of another's arm, the blood, or the scratch on what stood in the way
function knifeBlow(m) {
  const now = performance.now(), r = remotes.get(m.id), k = m.k ? 'stab' : 'slash';
  if (r) {
    seenBlow(r, m.w, !!m.k, now);
    const p = r.buf[r.buf.length - 1]; if (p) { const s = spot(p.x, p.y, p.z); if (s.d < 16) try { swingSound(ac(), actx.master, k, 0.5 * (1 - s.d / 16), s.d, s.pan); } catch (e) {} }
  }
  if (!m.at) return;
  const [x, y, z] = m.at, s = spot(x, y, z);
  if (m.v) {
    if (m.v !== MP.id) { bodyImpact(x, y, z, m.bd); const rv = remotes.get(m.v); if (rv) { const l = Math.hypot(m.bd[0], m.bd[2]) || 1; rv.flinchT = now; rv.flinchZone = m.zone; rv.flinchDX = m.bd[0] / l; rv.flinchDZ = m.bd[2] / l; } }
    if (s.d < 25) try { swingSound(ac(), actx.master, 'flesh', 0.8 * (1 - s.d / 25), s.d, s.pan); if (m.id !== MP.id && m.v !== MP.id) hitSound(ac(), actx.master, 'body', 0.5 * (1 - s.d / 25), s.d, s.pan); } catch (e) {}   // the one who struck gets 'hit', the struck 'hurt'
  } else { const o = [x - m.bd[0] * 0.8, y - m.bd[1] * 0.8, z - m.bd[2] * 0.8]; const on = bladeImpact(o, m.bd, 0.8); if (on === 'car') { if (s.d < 25) try { hitSound(ac(), actx.master, 'metal', 0.45 * (1 - s.d / 25), s.d, s.pan); } catch (e) {} } else if (!on) wallHit(o, m.bd, 0.8, 25); }
}
/* The reload as the page shows it; the server counts its own by the same table (gunplay.mjs FEED) and its 'inv' settles
   the rounds. reloadNext: when the next rounds are in the gun — all of them, or the next one of a tube or a drum. */
function reload(now) {
  if (knifeOn()) return;
  const i = MP.weapon, mag = MP.ammo[i];
  if (MP.reloadAt || mag >= magMost(i, mag) || MP.dead) return;
  if (spare(i) <= 0) { if (now - MP.noAmmoAt > 3000) { MP.noAmmoAt = now; feed(AMMO_NAME[i] + ' кончились — ищите ящик к этому стволу на карте, в рюкзаках павших или купите в магазине склада', 'sys'); } return; }
  const k = holyReloadMul();
  MP.reloadAt = now; MP.reloadW = i; MP.reloadDry = mag === 0; MP.reloadMs = reloadAll(i, mag, spare(i)) * k; MP.reloadNext = now + reloadMs(i, mag) * k;
  localReload = byRound(i) ? null : hearReload(i, MP.reloadDry, now, MP.reloadMs);
  MP.ws.send(gamePacket({ t: 'reload', w: i })); updatePanel();   // the server counts the reload and takes the rounds from the reserve
}
function reloadTick(now) {
  if (!MP.reloadAt) return;
  const i = MP.reloadW;
  if (localReload) {
    const stage = reloadStage(localReload, now, MP.weapon);
    if (stage) hand(stage, 0.55);
  }
  if (now < MP.reloadNext) return;
  if (byRound(i)) {
    if (MP.reserve[i] > 0 && MP.ammo[i] < WEAPONS[i].mag) { MP.ammo[i]++; MP.reserve[i]--; hand('shell', 0.6); }
    if (MP.ammo[i] < WEAPONS[i].mag && spare(i) > 0) MP.reloadNext += FEED[i].each * holyReloadMul();
    else { MP.reloadAt = 0; if (MP.reloadDry) hand(i === 1 ? 'rack' : 'magIn', 0.6); }
  } else {
    const k = Math.min(magMost(i, MP.ammo[i]) - MP.ammo[i], MP.reserve[i]); MP.reloadAt = 0;
    MP.ammo[i] += k; MP.reserve[i] -= k;
  }
  updatePanel();
}
let localReload = null;
// Play each remote action where the player is now, not where the reload began.
function otherReload(r, p, now) {
  const event = r.reloadSound;
  if (MP.dead || !p || r.fallT) { r.reloadSound = null; return; }
  // Position follows the interpolated avatar, cancellation uses the most recent weapon.
  const stage = reloadStage(event, now, r.buf[r.buf.length - 1].w ?? 0);
  if (event.next === event.cues.length) r.reloadSound = null;
  if (!stage) return;
  const { d, pan } = spot(p.x, p.y, p.z);
  if (d >= 22) return;
  const v = 0.5 * (1 - d / 24) ** 1.5;
  hand(stage, v, event.w, d, pan, occluded(p.x, p.y, p.z));
}
// where in the reload clip of the arms the hands are (0…1; the old magazine out at 0.21, the new one in at 0.5, the bolt
// at 0.58–0.8). A quick change hurries past the bolt; a tube takes the hand from the belt to the port again for each round
function reloadClip(now) {
  if (!MP.reloadAt || MP.reloadW !== MP.weapon) return -1;
  const i = MP.reloadW;
  if (byRound(i)) {
    const each = FEED[i].each * holyReloadMul(), left = MP.reloadNext - now, first = MP.reloadNext - MP.reloadAt <= FEED[i].first * holyReloadMul() + 1;
    if (first) return 0.5 * Math.min(1, (now - MP.reloadAt) / (MP.reloadNext - MP.reloadAt));
    const c = 1 - left / each; return 0.5 - 0.13 * Math.sin(Math.PI * Math.max(0, Math.min(1, c)));
  }
  const k = Math.min(1, (now - MP.reloadAt) / MP.reloadMs), m = MP.reloadDry || i === 4 ? 0.6 : 0.82;
  return k < m ? k / m * 0.54 : 0.54 + (k - m) / (1 - m) * 0.46;
}
// a sound of the hands on the gun (sfx.js handSound)
function hand(kind, vol, w = MP.weapon, d = 0, pan = 0, blocked = false) {
  if (MP.dead) return;
  try { handSound(ac(), actx.master, kind, vol, d, pan, w, blocked); } catch (e) {}
}
function kit(kind) { try { kitSound(ac(), actx.master, kind); } catch (e) {} }

/* ---------- panels ---------- */
const el = id => $(id);
let hitT = 0, hitDur = 180, hurtT = 0, hurtAmp = 1, hurtBloom = 0;
/* ---------- aim punch: the view flinches when a bullet lands on you ----------
   The kick grows with the damage, throws the look up and away from the shooter's side and springs back in about a
   third of a second. It is put on the camera after it is placed (aimPunch, loop.js), and fire() aims with it, so the
   bullet flies where the flinching crosshair points. The gun in hand jolts (MP.kick), the crosshair blooms (hurtBloom),
   the red vignette flares and fades (hurtAmp). */
const punch = { p: 0, y: 0, r: 0 };
/* The recoil: each shot throws the view up and aside by the gun's own measure (gunplay.mjs kickOf; the side pattern is the
   same every burst, so it can be learnt). The throw comes in over a few hundredths of a second, not in one frame, and
   stays while the burst lasts: the player holds it down himself. A little after the last shot the shoulder brings the
   view back to where the burst began — less what the player has already pulled. The state the server sees carries the
   kicked view, so the shots fly where the crosshair stands. */
const recoil = { p: 0, y: 0, inP: 0, inY: 0, until: 0, lastP: null, lastY: 0 };   // p, y: thrown and not yet back; in: still coming in
function kickRecoil(now) {
  const G = GUN[MP.weapon], k = kickOf(MP.weapon, MP.shotN, { crouch: P.crouch, mode: MP.zoom > 0.9 ? aimMode() : null }), soft = STATE.touch || PAD.on ? 0.6 : 1;   // a thumb has no mouse to pull with
  recoil.inP += k.p * soft; recoil.inY += k.y * soft; recoil.until = now + W().gapMs * 1.35 + 40;
  MP.burst = Math.min(G.cap, MP.burst + G.grow);
}
function recoilTick(dt, now) {
  if (recoil.lastP != null && (recoil.p || recoil.y)) {   // the player's own pull against the throw since the last frame
    const dp = P.pitch - recoil.lastP, dy = Math.atan2(Math.sin(P.yaw - recoil.lastY), Math.cos(P.yaw - recoil.lastY));
    if (dp < 0) recoil.p = Math.max(0, recoil.p + dp);
    if (dy * recoil.y < 0) recoil.y = Math.abs(dy) >= Math.abs(recoil.y) ? 0 : recoil.y + dy;
  }
  if (recoil.inP || recoil.inY) {
    const k = 1 - Math.exp(-dt / 0.022), dp = Math.min(recoil.inP * k, 1.5 - P.pitch), dy = recoil.inY * k;
    P.pitch += dp; P.yaw += dy; recoil.p += dp; recoil.y += dy; recoil.inP -= recoil.inP * k; recoil.inY -= dy;
    if (Math.abs(recoil.inP) < 1e-5) recoil.inP = 0; if (Math.abs(recoil.inY) < 1e-5) recoil.inY = 0;
  }
  if (now > recoil.until && (recoil.p || recoil.y)) {
    const k = 1 - Math.exp(-dt * 7), dp = recoil.p * k, dy = recoil.y * k;
    P.pitch -= dp; P.yaw -= dy; recoil.p -= dp; recoil.y -= dy;
    if (Math.abs(recoil.p) < 1e-5) recoil.p = 0; if (Math.abs(recoil.y) < 1e-5) recoil.y = 0;
  }
  recoil.lastP = P.pitch; recoil.lastY = P.yaw;
}
/* The breath: nobody holds a gun dead still. Over a sight the aim wanders slowly by a hair, through a magnifying one the
   hair shows; it is put on the camera with the flinch (aimPunch), and the shots fly by it. Crouching halves it, a long
   run and bullets close by make it worse. Shift behind a scope holds the breath for HOLD_S seconds — the picture all but
   stands; out of breath it swings wider until the chest calms down. */
const hold = { p: 0, y: 0, t: 0, air: 1, on: false, gasp: 0, tired: 0 }, HOLD_S = 5;
const SWAY = { scope: 0.0022, acog: 0.0013, dot: 0.0006, iron: 0.0006 };
function swayTick(dt) {
  const mode = MP.zoom > 0.3 && !MP.dead ? aimMode() : null, far = !!mode && farSight(mode), shift = keys.has(SET.keys.run) || keys.has('ShiftRight'), v = Math.hypot(P.vx, P.vz);
  hold.tired = Math.max(0, Math.min(1, hold.tired + (v > 8 ? dt / 7 : -dt / 5)));
  const want = far && MP.zoom > 0.8 && shift && !STATE.touch && !hold.gasp && hold.air > 0;
  if (want !== hold.on) { hold.on = want; try { breathSound(ac(), actx.master, want ? 'in' : hold.air < 0.25 ? 'gasp' : 'out', 0.5); } catch (e) {} }
  if (hold.on) { hold.air = Math.max(0, hold.air - dt / HOLD_S); if (!hold.air) hold.gasp = 1; }
  else hold.air = Math.min(1, hold.air + dt / 6);
  if (hold.gasp && hold.air > 0.4) hold.gasp = 0;
  const bar = $('mpBreath'); if (bar) { const show = far && MP.zoom > 0.8 && !STATE.touch; if (bar.hidden === show) bar.hidden = !show; if (show) { bar.firstElementChild.style.width = (hold.air * 100).toFixed(0) + '%'; bar.dataset.st = hold.gasp ? 'out' : hold.on ? 'on' : ''; } }
  hold.calm = (hold.calm ?? 1) + ((hold.on ? 0.1 : 1) - (hold.calm ?? 1)) * Math.min(1, dt * 7);
  const a = mode && !reduceMotion && rideSpeed() == null ? SWAY[mode] * MP.zoom * (P.crouch ? 0.5 : 1) * (v > 0.5 ? 1.5 : 1) * (1 + 1.3 * hold.tired) * (1 + 1.6 * MP.supp) * (hold.gasp ? 1.9 : 1) * (STATE.touch ? 0.35 : 1) * hold.calm : 0;
  hold.t += dt * (1 + 0.5 * hold.tired + 0.4 * hold.gasp); const t = hold.t;
  hold.p = a * (0.62 * Math.sin(t * 1.55) + 0.28 * Math.sin(t * 2.63 + 1.1) + 0.1 * Math.sin(t * 6.9)); hold.y = a * (0.66 * Math.sin(t * 0.83 + 2) + 0.3 * Math.sin(t * 1.97) + 0.1 * Math.sin(t * 7.7 + 0.6));
}
function aimPunch(cam) {
  if (reduceMotion) return;
  cam.rotation.x += punch.p + hold.p; cam.rotation.y += punch.y + hold.y; cam.rotation.z += punch.r;
}
function punchReset() {
  gear.running = 0; gear.loaded = false;
  motion = {}; packOpen = false; mapOpen = false; rungAcc = wasUp = ownStride = 0; ownBoots = boots();
  punch.p = punch.y = punch.r = 0; recoil.p = recoil.y = recoil.inP = recoil.inY = 0; recoil.lastP = null; MP.supp = 0; MP.heat = 0; hold.air = 1; hold.gasp = hold.tired = 0; slowed.at = 0; hurtBloom = 0; hurtT = 0; el('mpHurt').hidden = true; }
// the flinch of a body that took a hit: a sharp jolt in 45 ms, then a springy decay (mp.js puts it on the group, avatar.js on the bones)
function flinchK(now, t) { if (!t) return 0; const a = (now - t) / 1000; if (a < 0 || a > 0.42) return 0; return a < 0.045 ? a / 0.045 : Math.exp(-(a - 0.045) * 8.5); }
function updatePanel() {
  el('mpHp').style.width = Math.max(0, MP.hp * 100 / RULES.hp) + '%'; el('mpHpN').textContent = Math.max(0, Math.ceil(MP.hp)); el('mpStat').dataset.hp = MP.hp <= RULES.hp * 0.25 ? 'low' : MP.hp <= RULES.hp * 0.6 ? 'mid' : 'ok';
  // the rounds: the magazine large, the reserve small beside it; the word of the reload in their place while it runs
  const am = el('mpAmmo'), kn = knifeOn(), mag = kn ? 'нож' : String(MP.ammo[MP.weapon]), res = kn ? '' : String(spare(MP.weapon));
  el('mpWeapon').textContent = W().name; am.title = kn ? 'левая кнопка — порез, правая — укол' : 'в магазине / запас'; am.dataset.empty = !MP.reloadAt && MP.ammo[MP.weapon] === 0 ? 1 : 0; am.dataset.reload = MP.reloadAt ? 1 : 0; am.dataset.knife = kn ? 1 : 0;
  el('mpMag').textContent = MP.reloadAt ? 'перезарядка' : mag; el('mpRes').textContent = MP.reloadAt ? '' : res;
  // the grenades: one chip for the three kinds (G opens the menu, the wheel picks), the kind last taken lit; the med kits beside
  const nk = ctl('grenade'), mk = ctl('med');
  for (const k of NADE_KINDS) { const n = Math.max(0, nadeCount(k)), b = el(NADE_BOX[k]); b.querySelector('.cnt').textContent = n; b.dataset.empty = n > 0 ? 0 : 1; }
  nadeSelUi();
  el('mpNadeSet').title = 'Гранаты: ' + nk + ' — взять в руку и открыть меню, колесо — другая граната'; el('mpNadeKey').textContent = nk;
  el('mpNadeSet').dataset.empty = NADE_KINDS.some(k => nadeCount(k) > 0) ? 0 : 1;
  el('mpMeds').textContent = Math.max(0, MP.meds); el('mpMedsBox').dataset.empty = MP.meds > 0 ? 0 : 1; medsBadge(); el('mpMedKey').textContent = mk;
  if (NAIM.on) nadeMenu();
  const sl = el('mpSlots');   // the two weapons of the belt
  if (sl.dataset.sig !== MP.loadout.join()) {
    sl.dataset.sig = MP.loadout.join(); sl.textContent = '';
    for (const w of MP.loadout) { const d = document.createElement('span'); d.innerHTML = slotSvg(w); const b = document.createElement('b'); d.append(b, document.createElement('i')); sl.append(d); }
  }
  [...sl.children].forEach((d, s) => {
    const w = MP.loadout[s], k = isKnife(w); d.classList.toggle('on', w === MP.weapon); d.querySelector('b').textContent = !k ? w + 1 : w === nearKnife() ? ctl('knife') : '';
    if (k) { d.title = armOf(w).name; return; }
    d.querySelector('i').textContent = spare(w); d.title = WEAPONS[w].name + ' · запас ' + spare(w) + (boxesOf(w) ? ' (коробок: ' + boxesOf(w) + ')' : '');
  });
  const knifeInfo = i => { const K = armOf(i); return { i, name: K.name, knife: K, on: i === MP.weapon, key: i === nearKnife() ? keyName(SET.keys.knife) : '', dmg: K.slash.dmg, pellets: 1, gapMs: K.slash.gapMs, range: K.slash.reach }; };
  const gunInfo = i => isKnife(i) ? knifeInfo(i) : ({ i, name: WEAPONS[i].name, mag: MP.ammo[i], magSize: WEAPONS[i].mag, reserve: spare(i), reserveOnly: MP.reserve[i], on: i === MP.weapon, key: keyName(SET.keys['w' + (i + 1)]), dmg: WSRV[i].launcher ? GL.dmg : WSRV[i].dmg, head: WSRV[i].launcher ? GL.dmg : WSRV[i].head, pellets: WEAPONS[i].pellets, gapMs: WEAPONS[i].gapMs, range: WEAPONS[i].range, reloadMs: MP.reloadAt && MP.reloadW === i ? MP.reloadMs : WEAPONS[i].reloadMs, auto: WEAPONS[i].auto, scope: !!WEAPONS[i].scope, launcher: !!WEAPONS[i].launcher, attach: MP.attach[i] });
  renderInv({ issued: MP.issued, weapons: MP.loadout.map(gunInfo), pack: MP.pack.map(w => w == null ? null : typeof w === 'number' ? gunInfo(w) : { kind: w, name: itemName(w) }), nades: MP.nades, smokes: MP.smokes, napalms: MP.napalms, nadeMax: NADE_MAX, meds: MP.meds, medMax: MED_MAX, sights: MP.sights, hp: MP.hp, medKey: ctl('med'), nadeKey: ctl('grenade'), smokeKey: ctl('smoke'), napalmKey: keyName(SET.keys.napalm), reloadKey: ctl('reload'), reloadW: MP.reloadAt ? MP.loadout.indexOf(MP.reloadW) : -1, reloadAt: MP.reloadAt, name: MP.name, kills: MP.kills, deaths: MP.deaths });
  el('mpScore').textContent = MP.kills + ' · ' + MP.deaths;
  el('mpMeName').textContent = MP.name ? (MP.tag ? '[' + MP.tag + '] ' : '') + MP.name : 'Вы'; el('mpMeDot').className = 'dot tf';
  const tm = el('mpTeams'); tm.textContent = '';
  const lead = [...players()].sort((a, b) => b.kills - a.kills)[0], me = document.createElement('b'), ld = document.createElement('b'), lim = document.createElement('small'); me.className = 'me'; me.textContent = 'Вы ' + MP.kills; ld.className = 'lead'; ld.textContent = lead ? lead.name + ' ' + lead.kills : ''; lim.textContent = matchLim(); tm.append(me, ld, lim);
}
/* ---------- the held Tab: the live scoreboard of the round ----------
   One list with ranks — everybody for himself, the own team's rows marked; every player carries the round's kills, deaths, damage,
   accuracy and ping, the fallen are dimmed, your own row is lit. The server resends the board
   every couple of seconds, so the numbers keep moving while the key is held. Only people count towards the list and the lead. */
const players = () => MP.board.filter(e => !e.bot);
// for the panel of F3 (src/ui/debug-panel.js): the people and the bots of the round, and how many others the server shows this player now
function fighters() {
  let seen = 0; for (const r of remotes.values()) if (r.buf.length) seen++;
  const people = players().length; return { people, bots: MP.board.length - people, seen };
}
const BD_COLS = [['c-k', 'убийств'], ['c-d', 'смертей'], ['c-dmg', 'урон'], ['c-acc', 'точн.'], ['c-ping', 'пинг']];
const bdPlural = (n, one, few, many) => { const a = n % 10, b = n % 100; return n + ' ' + (a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many); };
function drawBoard() {
  const box = el('mpBoard'); if (box.hidden) return;
  box.firstElementChild.classList.add('ffa');
  el('mpBoardTitle').textContent = (stormOn() ? 'Шторм · ' : MP.match ? 'Раунд · ' : '') + 'Каждый сам за себя';
  const sub = [];
  if (MP.server) sub.push(MP.server);
  if (MP.arena) sub.push('арена: ' + MP.arena.name);
  el('mpBoardSub').textContent = sub.join(' · ');
  const sc = el('mpBoardScore'); sc.textContent = '';
  const chip = (cls, text) => { const b = document.createElement('b'); b.className = cls; b.textContent = text; sc.append(b); };
  const lim = document.createElement('small'); lim.textContent = matchLim();
  const lead = [...players()].sort((a, b) => b.kills - a.kills)[0]; if (lead) chip('lead', 'лидер: ' + lead.name + ' — ' + lead.kills); if (stormOn() && stormState.phase === 'play') chip('lead', 'этап ' + (stormState.pi + 1) + '/' + (stormState.stages || 9)); sc.append(lim);
  const cell = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  const cols = el('mpBoardCols'); cols.textContent = '';
  cols.append(cell('c-rank', '#'));
  cols.append(cell('c-name', 'игрок'));
  for (const [c, t] of BD_COLS) cols.append(cell(c, t));
  const list = el('mpBoardList'); list.textContent = '';
  const byScore = (a, b) => b.kills - a.kills || (b.dmg || 0) - (a.dmg || 0) || a.deaths - b.deaths;
  const row = (e, rank) => {
    const r = document.createElement('div');
    r.className = 'bd-row tf' + (e.id === MP.id ? ' me' : '') + (e.alive === false ? ' dead' : '') + (e.id !== MP.id && isMate(e) ? ' ally' : '');
    if (rank) r.append(cell('c-rank', rank));
    const n = document.createElement('span'); n.className = 'c-name';
    const st = document.createElement('i'); st.className = 'bd-st'; st.title = e.alive === false ? 'погиб' : 'в строю';
    const nm = document.createElement('b'); nm.textContent = e.name; nm.title = label(e);
    if (e.tag) { const tg = document.createElement('em'); tg.className = 'bd-tag'; tg.textContent = e.tag; tg.title = 'Команда игрока'; n.append(st, tg, nm); } else n.append(st, nm);
    if (e.id === MP.id) { const you = document.createElement('em'); you.className = 'bd-you'; you.textContent = 'вы'; n.append(you); }
    if (e.id !== MP.id && !e.bot) n.append(hushButton(e.name));   // his voice on the radio, off and on (hush.js)
    if (e.mark) { const mk = document.createElement('em'); mk.className = 'bd-mark'; mk.textContent = 'груз'; mk.title = 'Носитель груза — помечен для всех'; n.append(mk); }
    r.append(n);
    r.append(cell('c-k', e.kills), cell('c-d', e.deaths));
    const dmg = cell('c-dmg', e.dmg || 0); dmg.title = 'урон за раунд'; r.append(dmg);
    const acc = cell('c-acc', (e.acc || 0) + ' %'); acc.title = 'точность: доля попавших выстрелов'; r.append(acc);
    const pg = cell('c-ping', e.ping == null ? '—' : e.ping); pg.title = 'задержка до сервера, мс';
    if (e.ping != null) pg.dataset.q = e.ping < 70 ? 'ok' : e.ping < 140 ? 'mid' : 'bad';
    r.append(pg);
    return r;
  };
  const shown = players();
  [...shown].sort(byScore).forEach((e, i) => list.append(row(e, i + 1)));
  el('mpBoardCount').textContent = bdPlural(shown.length, 'игрок', 'игрока', 'игроков');
  el('mpBoardKey').textContent = ctl('board');
}
function feed(text, cls) {
  const f = el('mpFeed'), d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls; f.prepend(d); while (f.children.length > 6) f.lastChild.remove(); setTimeout(() => d.remove(), 7000);
}
// the death card (#mpDead): a small caption («Вас убил», or «Вы погибли» when nobody did), the big line (the killer, or
// what it was) and the line of how: the weapon, the head, how far. The last 'hurt' brings the death with the killer's
// name (die), the 'kill' that follows it the weapon and the distance (deadHow)
const TRANSIT_FEED = { [W_TRAM]: '  🚋 сбит трамваем', [W_BUS]: '  🚌 сбит автобусом', [W_TRAIN]: '  🚆 сбит поездом', [W_DRONE]: '  💥 FPV-дрон', [W_EDGE]: '  💥 дрон карантина' };   // the kill feed: the public transport and the drones of the raid kill nobody's
const DEATH_WHY = { edge: 'Дрон карантина', crash: 'Авария', drone: 'FPV-дрон камикадзе', tram: 'Сбит трамваем', bus: 'Сбит автобусом', train: 'Сбит поездом', fall: 'Падение с высоты', fire: 'Огонь напалма', storm: 'Шторм за кругом', nade: 'Своя граната', gl: 'Своя граната РГ-6' };
function deadCard(kick, title, how) {
  const k = el('mpDeadKick'), h = el('mpDeadHow'); k.textContent = kick; k.hidden = !kick; el('mpDeadBy').textContent = title; h.textContent = '';
  for (const [t, c] of how) { const s = document.createElement('span'); s.textContent = t; if (c) s.className = c; h.append(s); }
}
function deadHow(m) {
  if (m.killer === m.victim || m.w === 10 || m.w === 12) { const why = DEATH_WHY[{ 8: 'gl', 9: 'nade', 10: 'fall', 11: 'fire', 12: 'storm', [W_DRONE]: 'drone', [W_TRAM]: 'tram', [W_BUS]: 'bus', [W_TRAIN]: 'train', [W_CRASH]: 'crash', [W_EDGE]: 'edge' }[m.w]]; if (why) deadCard('Вы погибли', why, []); return; }
  const d = Math.hypot(m.dx || 0, m.dz || 0), how = [[m.w === W_CAR ? 'Сбит машиной' : m.w === W_CRASH ? 'Таран' : m.w === 9 ? 'Граната' : m.w === 11 ? 'Напалм' : m.mus ? MUSKET.name : (armOf(m.w) || {}).name]];
  if (m.head) how.push(['в голову', 'hd']);
  if (m.w < 8 && d >= 2) how.push([Math.round(d) + ' м']);   // the distance to the shooter, not to a grenade's blast
  deadCard('Вас убил', labelOf(m.killer, m.kn), how.filter(h => h[0]));
}
/* the public transport knocks down whom it meets (transitHit of src/transit/transit.js, transitHit of server/game.mjs):
   this page reports its own player and the bots it sees (another human's page reports him); the server hurts. One report
   for a body in 0.9 s (TRANSIT_HIT.gapMs), the body's place as this page sees it goes along for the server's check */
const transitSent = new Map();
function transitReport(id, x, z, q, now) {
  if (!q || MP.ws.readyState !== 1 || now - (transitSent.get(id) || 0) < 900) return; transitSent.set(id, now);
  MP.ws.send(gamePacket({ t: 'traffic', id, k: q.k, v: +q.v.toFixed(2), fx: +q.fx.toFixed(3), fz: +q.fz.toFixed(3), s: q.s, x: +x.toFixed(2), z: +z.toFixed(2) }));
}
function transitSelf(now) { if (!MP.dead && !driving()) transitReport(MP.id, P.x, P.z, transitHit(P.x, P.y - P.eye, P.z, P.eye + 0.1), now); }
const transitBot = (id, p, now) => transitReport(id, p.x, p.z, transitHit(p.x, p.y - p.h, p.z, p.h), now);   // p: its pose, y at the eye
function reportButtons(text, disabled = false) {
  for (const id of ['mpReport', 'stormReport']) {
    const b = el(id);
    b.hidden = !text; b.disabled = disabled; b.textContent = text || '';
  }
}
function die(byName, byId, why) {
  reportButtons();
  carDied();   // out of the seat: the car stays where it stopped
  STATE.mpDead = true; document.body.classList.add('dead'); MP.spec = remotes.has(byId) ? byId : 0;   // watch the one who killed you first
  MP.dead = true; MP.lost = {}; MP.deadAt = performance.now(); MP.firing = false; MP.scope = false; MP.glAim = false; gun.visible = false; closeInv(false); nadeCancel(); torchSet(false); punchReset();
  if (document.pointerLockElement) document.exitPointerLock();
  if (stormOn()) { el('mpDead').hidden = true; el('stormDead').hidden = false; }   // one life in the storm: the place comes with 'stormDead', no respawn — the dead watch the end
  else {
    const self = !byName || byId === MP.id, r = DEATH_WHY[why];
    deadCard(self ? (r ? 'Вы погибли' : '') : 'Вас убил', self ? r || 'Вы погибли' : byName, []);
    MP.rsKey = null; el('mpRespawn').disabled = true; MP.specLbl = ''; el('mpDead').hidden = false;   // the countdown fills the button from empty (style.css #mpRespawn:disabled::before)
    seekRespawn();   // and the place he comes back to is built meanwhile
  }
}
/* ---------- the storm's dead: the place, the way back to the lobby ----------
   The storm has no respawn: the fallen watch the end of the match (the spectator camera of the dead) and see the
   victory table; the button goes to the lobby (leaveGame) — the online card shows the match with the time to the next
   one. The next match brings the ones who stayed back on their feet. */
function stopStormAuto() {}
/* ---------- leaving the fight: back to the lobby, the page stays ----------
   «Выйти из игры» of the bar, «Выйти» of the death panel, «В лобби» of the storm's dead and of a lost connection all
   come here. They used to reload the page: the city was built again from scratch (the whole loading bar once more) and
   the card opened on its first step, the chosen door and the lobby forgotten. Now the fight is taken apart where it
   stands — the socket closed, the other players, the items,
   the grenades, the marks of the fight, the events and their sounds gone, the HUD hidden, the sky back to the lobby's
   time of day — and the start card opens in the online lobby (src/ui/start.js, 'dpils-lobby') with the
   lobby's figure, its settings and the list of servers as they were. The next fight starts on the same built city as
   the first one did. The materials of the others' figures are not disposed: their programs stay compiled for it. */
// left the match, or lost it: the lobby knows what the way back brings (src/ui/lobby.js)
const leftNow = () => { if (MP.on && MP.match) noteLeft({ body: !MP.dead, storm: stormOn() }); }, linked = () => MP.ws?.readyState === 1;
window.addEventListener('pagehide', () => { if (linked()) leftNow(); });
function leaveGame(again) {
  if (linked()) leftNow();   // a lost connection has said it already (linkLost)
  const ws = MP.ws, note = MP.note || ''; MP.ws = null; MP.note = ''; comeBack('');
  if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch (e) {} }
  if (voice) { voice.close(); voice = null; }
  CH.send = null; statEvent('leave'); setWhere('lobby');
  if (document.pointerLockElement) document.exitPointerLock();
  if (!el('mpChatIn').hidden) el('mpChatIn').blur();   // an open chat box closes without taking the mouse back (chat.js)
  nadeCancel(); torchClear(); NTHROW.at = 0; closeInv(false); punchReset(); keys.clear();
  if (!big.hidden) closeMap();
  for (const id of [...remotes.keys()]) dropRemote(id);
  carClear();   // the cars of the fight (vehicles.js)
  marks.clear(); cargoSelf(0);
  clearItems(); clearNades(); clearBlasts(); clearFx(); stopZoneSounds(); clearCargo(); clearHoly(); clearSiege(); clearStorm(); clearDrones(); edgeClear(); ambQuiet(); silenceScene();
  clearInterval(endTimer); clearTimeout(bannerT); flashLight.intensity = 0; near.pow = 0;
  el('mpChatLog').textContent = ''; el('mpFeed').textContent = '';
  Object.assign(MP, { on: false, started: false, dead: false, arena: null, match: null, board: [], id: 0, spec: 0, clan: '', tag: '', side: '', server: '', kills: 0, deaths: 0, firing: false, scope: false, zoom: 0, reloadAt: 0, kick: 0, rtt: 0, rtts: [] });
  MP.footCam = foot.aim = foot.sights = null;
  STATE.mp = false; STATE.started = false; STATE.mpDead = false; STATE.warmView = false; lampRush(false); coverOff();
  P.fly = false; P.crouch = false; P.speedMul = 1; P.steady = false; STATE.aimK = 1;
  gun.visible = false; nadeHand.visible = false; if (vm) vm.update(0, { show: false });
  if (camera.fov !== SET.fov) { camera.fov = SET.fov; camera.updateProjectionMatrix(); }
  document.body.classList.remove('mp', 'dead', 'ffa', 'storm', 'storm-out', 'match-soon');   // without 'mp' the city fades out behind the card (src/ui/startfx.js)
  $('hud').hidden = true; $('cross').hidden = true;
  for (const id of ['mpHud', 'mpDead', 'stormDead', 'mpOver', 'mpEnd', 'mpBoard', 'mpScope', 'mpScopeMag', 'mpDot', 'mpHurt', 'mpHurtDir', 'mpBurn', 'mpFlash', 'mpBanner', 'mpHit', 'nadeUi', 'nadeWarn', 'mpHints', 'mpHelp']) el(id).hidden = true;
  hideOver();
  cityChoices();   // the respawn list of the next game: not the arena's bases or the hill of this one
  setCycle();   // the city behind the card: the lobby's time of day again, not the fight's (lighting.js)
  el('goPlay').disabled = false; nextAt = null; seekNext(+el('mpSpawn').value);
  window.dispatchEvent(new CustomEvent('dpils-lobby', { detail: { note, again: again === true } }));   // again: straight into the next fight, the lobby stays asleep (rejoin)
}
let bannerT = 0;
// a blast where the server says (a grenade's 'boom', a drone's 'dboom'): the fireball and the smoke, the bang, the windows
// round it, the white of the flash and the deafness close by; K scales the reach (the RG-6's round 0.75, a drone 1.15 and by its kind)
function blastFx(m, K) {
  const surf = boomNade(m), s = spot(m.x, m.y, m.z), dd = Math.hypot(m.x - P.x, m.z - P.z);
  if (s.d < 300) {
    const occ = occluded(m.x, m.y, m.z);
    const { level, shock } = blastAt(s.d, K, occ, m.w != null);
    let real = false;
    try { real = boomSound(ac(), actx.master, 1.1 * level, s.d, s.pan, surf, occ); } catch (e) {}
    if (!real) { bang(1.1 * level, true); tone(80, 35, 0.6, 0.5 * level, 'sine'); }
    if (s.d < 48) ambReport();
    if (!MP.dead) deafen(shock, s.d / 340);
  }
  if (m.w != null) return;
  glassBlast(m.x, m.y, m.z, K < 1 ? 6 : 9 * K); carGlassBlast(m.x, m.y, m.z, 7 * K);   // the windows round it go (glass.js)
  if (dd < 14 * K && !MP.dead) {   // the white of the flash: full when you look at it, a little from the side or behind
    const look = dd < 1 ? 1 : Math.max(0, -(Math.sin(P.yaw) * (m.x - P.x) + Math.cos(P.yaw) * (m.z - P.z)) / dd);
    el('mpFlash').hidden = false; el('mpFlash').style.opacity = String(0.8 * (1 - dd / (14 * K)) * (0.3 + 0.7 * look)); setTimeout(() => { el('mpFlash').hidden = true; }, 220);
  }
}
function banner(text, cls) { const b = el('mpBanner'); b.textContent = text; b.className = 'mp-banner ' + (cls || ''); b.hidden = false; clearTimeout(bannerT); bannerT = setTimeout(() => { b.hidden = true; }, 3200); }
/* The next place is chosen before it is asked for — in the lobby, and while the player lies dead — so that its houses,
   yards and fences are built by the time he comes (lookAhead, src/landmarks/lazy-tiles.js). takeNext: the place to ask
   the server for. Where the server chooses (the base of an arena, the hill) nothing is built ahead; beside a teammate it
   is his place as he stands now. */
let nextAt = null, nextOf = null;
function seekNext(choice) {
  if (nextAt && nextOf === choice) return;
  nextOf = choice; nextAt = spawnPoint(choice); lookAhead(nextAt.x, nextAt.z);
}
function takeNext(choice) { seekNext(choice); const s = nextAt; nextAt = null; return s; }
function seekRespawn() {
  const v = el('mpRespawnAt').value; if (v === 'rand' || +v >= 0) { seekNext(v === 'rand' ? -1 : +v); return; }
  nextAt = null; const m = v === 'mate' && [...remotes.values()].find(r => isMate(r) && r.buf.length), b = m && m.buf[m.buf.length - 1];
  if (b) lookAhead(b.x, b.z); else lookAhead();
}
function spawnPoint(choice = MP.spawn) {
  const i = choice >= 0 ? choice : Math.floor(Math.random() * PLACES.length), pl = PLACES[i], a = Math.random() * 6.283, r = 3 + Math.random() * 20;
  return { x: pl[2] + Math.cos(a) * r, z: pl[3] + Math.sin(a) * r, yaw: pl[4] || 0 };
}
// ---------- the end of a round: the table of the round and the time to the next one ----------
let endTimer = 0;
/* The results took the whole screen and gave no way out: the mouse stayed in the fight, the Esc menu does not open over
   the table, and «В лобби» of the storm's dead lay under it. The mouse is free now, and the table has its own buttons:
   the lobby, or to stay — the table goes, the match waits for the next one. Esc only takes the table off: Chrome lets the
   mouse go on that key, so the menu of the fight opens instead. */
function endStay(mouse) { el('mpEnd').hidden = true; clearInterval(endTimer); if (mouse && !MP.dead && !STATE.touch) resumeGame(); }
function showSummary(m) {
  if (document.pointerLockElement) document.exitPointerLock();
  el('mpEnd').classList.toggle('storm-end', m.mode === 'storm');
  if (m.mode === 'storm') { showStormSummary(m); return; }
  const mine = m.mvp === MP.id, title = el('mpEndTitle'); title.className = 'tf';
  title.textContent = (mine ? 'Победа! Вы набрали ' : 'Победил ' + m.name + ': ') + (m.rows[0] ? m.rows[0].kills : '') + ' убийств';
  const mvp = m.rows.find(r => r.id === m.mvp); el('mpEndMvp').textContent = mvp ? '★ Лучший игрок раунда: ' + mvp.name + ' — ' + mvp.kills + ' убийств, ' + mvp.dmg + ' урона' : '';
  const t = el('mpEndTable'); t.textContent = '';
  const row = (cells, cls) => { const r = document.createElement('div'); r.className = 'end-row ' + cls; for (const c of cells) { const s = document.createElement('span'); s.textContent = c; r.append(s); } t.append(r); };
  row(['игрок', 'убийств', 'смертей', 'в голову', 'урон', 'точность'], 'head');
  for (const r of m.rows) row([(r.id === m.mvp ? '★ ' : '') + r.name, r.kills, r.deaths, r.heads, r.dmg, r.acc + ' %'], 'tf' + (r.id === MP.id ? ' me' : ''));
  el('mpEnd').hidden = false; const until = performance.now() + (m.nextMs || 10000); clearInterval(endTimer);
  const tick = () => { const left = Math.max(0, Math.ceil((until - performance.now()) / 1000)); el('mpEndNext').textContent = 'Новый раунд через ' + left + ' с'; if (!left) clearInterval(endTimer); };
  tick(); endTimer = setInterval(tick, 300);
}
// the end of the storm round: the places of the fallen and the last survivor, not the kill race
function showStormSummary(m) {
  const won = stormWon(m), my = m.rows.find(r => r.id === MP.id), title = el('mpEndTitle');
  title.className = 'tf storm-title';
  title.textContent = won ? (m.clan ? 'ПОБЕДА — ваша команда выжила последней' : 'ПОБЕДА — вы последний выживший') : 'Раунд завершён: ' + (m.clan ? 'победила команда ' : 'победил ') + m.name;
  const mvp = m.rows.find(r => r.id === m.mvp);
  el('mpEndMvp').textContent = mvp ? '★ Последний выживший: ' + mvp.name + ' — ' + mvp.kills + ' убийств, ' + mvp.dmg + ' урона' : 'Выживших нет — шторм забрал всех';
  if (my && !won) el('mpEndMvp').textContent += ' · Ваше место: ' + my.place + ' из ' + m.rows.length;
  const t = el('mpEndTable'); t.textContent = '';
  const row = (cells, cls) => { const r = document.createElement('div'); r.className = 'end-row ' + cls; for (const c of cells) { const s = document.createElement('span'); s.textContent = c; r.append(s); } t.append(r); };
  row(['место', 'игрок', 'убийств', 'урон', 'точность'], 'head');
  for (const r of m.rows) row([r.place, (r.id === m.mvp ? '★ ' : '') + r.name + (r.alive ? '' : ' †'), r.kills, r.dmg, r.acc + ' %'], 'tf' + (r.id === MP.id ? ' me' : ''));
  el('mpEnd').hidden = false; const shown = performance.now(), until = shown + (m.nextMs || 15000); clearInterval(endTimer);
  const tick = () => { const now = performance.now(), left = Math.max(0, until - now); el('mpEndNext').textContent = 'Следующий раунд через ' + hms(left) + ' · счёт за раунд — Tab'; if (!left || now - shown > 25000) { clearInterval(endTimer); el('mpEnd').hidden = true; } };   // the table steps aside after 25 s: the wait for the next match can be long, the score chip keeps counting it down
  tick(); endTimer = setInterval(tick, 300);
}
// the storm's win is mine: the last survivor, or his team of the players (the fallen members win with it)
const stormWon = m => m.mvp === MP.id || (!!m.clan && m.clan === MP.clan);
// ---------- grenades and the dead man's view ----------
// G opens the grenade menu and takes a grenade in hand (the arms bring it up and pull the pin): the kind taken last, or
// the first there is. The menu left of the crosshair lists all three kinds with their counts; the mouse wheel goes
// through those there are (the hand swaps the grenade, the pin comes out again). The mouse aims, the arc and the disc of
// the blast show where it will go, the left button held down winds the throw up and charges it (the arcs round the
// crosshair), the release throws; the right button or G again puts it away and the weapon comes back up. B and N stay
// as quick keys of the smoke and the napalm: they open the same menu on their kind.
function nadeCancel(thrown) {
  if (!NAIM.on) return;
  NAIM.on = false; NAIM.charging = false; NAIM.power = 0; NAIM.full = false;
  hideNadePreview(); el('nadeUi').hidden = true; nadeMenu();
  if (!thrown && vm && !MP.dead) vm.equip();
}
// Explicit return to the belt only. Death, loss of focus and a completed
// throw all clear the same state without a second gesture.
function stowNade() { kit('stow'); nadeCancel(); }
const nadeCold = () => MP.dead || !MP.ws || MP.ws.readyState !== 1 || (MP.match && MP.match.phase === 'over');   // the grenades are cold after the storm too
function nadeKey() {
  if (NAIM.on) { stowNade(); return; }
  if (nadeCold()) return;
  const k = nadeNext();
  if (nadeCount(k) <= 0) { feed('Гранат нет — ищите их на карте', 'sys'); kit('empty'); return; }
  nadePrep(k);
}
function nadePrep(kind = 'nade') {
  const now = performance.now();
  if (nadeCold() || P.swim || P.vault || !rideAim()) return;   // afloat the hands swim; climbing over they hold on; the driver's are on the wheel
  if (NAIM.on) { if (NAIM.kind === kind) stowNade(); else nadeSwap(kind); return; }   // the same key puts it away; another kind swaps it
  if (nadeCount(kind) <= 0) { feed(kind === 'smoke' ? 'Дымовых гранат нет — ищите их на карте' : kind === 'napalm' ? 'Напалма нет — ищите его на карте' : 'Гранат нет — ищите их на карте', 'sys'); kit('empty'); return; }
  if (now - MP.lastNade < 900) return;
  NAIM.on = true; NAIM.kind = kind; NAIM.charging = false; NAIM.power = 0; NAIM.full = false; NAIM.at = now; NTHROW.at = 0;
  MP.scope = false; MP.firing = false; closeInv();
  setNadeHand(kind); nadeSel = kind; nadeSelUi();
  el('nadeUi').hidden = false; el('nadeUi').dataset.full = '0'; el('nadeUi').dataset.kind = kind; nadeGauge(0);
  el('nadeHint').textContent = PAD.on ? FIRE() + ' — замах и сила · отпустить — бросок · ← → — другая граната · ' + AIM() + ' — убрать' : STATE.touch ? 'ОГОНЬ — замах и сила · отпустить — бросок · меню — другая граната · ПРИЦЕЛ — убрать' : 'ЛКМ — замах и сила · отпустить — бросок · колесо — другая граната · ПКМ или ' + keyName(SET.keys.grenade) + ' — убрать';
  nadeMenu(true);
  kit('grab');
  setTimeout(() => { if (NAIM.on && now === NAIM.at) kit('pin'); }, 360);   // the click of the pin coming out
}
// another kind to the hand while one is held (the wheel, B / N): not while the throw is being wound up
function nadeSwap(kind) {
  if (!NAIM.on || NAIM.charging || kind === NAIM.kind || nadeCount(kind) <= 0) return;
  const now = performance.now();
  NAIM.kind = kind; NAIM.at = now; NAIM.power = 0; NAIM.full = false;
  setNadeHand(kind); nadeSel = kind; nadeSelUi();
  const u = el('nadeUi'); u.dataset.kind = kind; u.dataset.full = '0'; nadeGauge(0);
  nadeMenu(true);
  kit('grab');
  setTimeout(() => { if (NAIM.on && now === NAIM.at) kit('pin'); }, 360);
}
// one step of the wheel: the next kind down (or up) the menu that has a grenade; the empty ones are skipped
function nadeCycle(dir) {
  if (NAIM.charging) return;
  const i = NADE_KINDS.indexOf(NAIM.kind), n = NADE_KINDS.length;
  for (let s = 1; s < n; s++) { const k = NADE_KINDS[(i + dir * s + n * n) % n]; if (nadeCount(k) > 0) { nadeSwap(k); return; } }
  nadeMenu(true); kit('empty');   // nothing else on the belt: the menu wakes, a dull tick
}
// the menu: the counts, the kind in hand lit, the empty ones dimmed; it fades to a whisper after a couple of quiet
// seconds and wakes on the wheel, so it does not stand in the view while the throw is aimed
const nmBox = el('nadeMenu'), nmRows = [...nmBox.querySelectorAll('.nm-row')];
let nmCalm = 0;
function nadeMenu(wake) {
  nmBox.hidden = !NAIM.on;
  if (!NAIM.on) { clearTimeout(nmCalm); return; }
  for (const r of nmRows) {
    const k = r.dataset.kind, n = Math.max(0, nadeCount(k)), on = k === NAIM.kind, c = r.querySelector('.nm-n');
    r.classList.toggle('on', on); r.classList.toggle('empty', n <= 0); r.setAttribute('aria-selected', String(on));
    if (c.textContent !== String(n)) c.textContent = n;
  }
  if (wake) { nmBox.classList.remove('calm'); clearTimeout(nmCalm); nmCalm = setTimeout(() => nmBox.classList.add('calm'), 2200); }
}
const nadeSelUi = () => { const s = NAIM.on ? NAIM.kind : nadeNext(); for (const k of NADE_KINDS) el(NADE_BOX[k]).classList.toggle('sel', k === s); };
let nadeWheel = 0, nadeWheelAt = 0, nadeStepAt = 0;
function throwNade(power) {
  const now = performance.now(), kind = NAIM.kind || 'nade';
  if (MP.dead || nadeCount(kind) <= 0 || now - MP.lastNade < 900) { nadeCancel(); return; }
  if (kind === 'smoke') MP.smokes--; else if (kind === 'napalm') MP.napalms--; else MP.nades--;
  MP.lastNade = now;
  const d = aim(), sp = NADE_THROW.min + (NADE_THROW.max - NADE_THROW.min) * Math.max(0, Math.min(1, power));
  MP.ws.send(gamePacket({ t: 'throw', kind, dx: +d[0].toFixed(4), dy: +d[1].toFixed(4), dz: +d[2].toFixed(4), sp: +sp.toFixed(2) }));
  kit('throw');
  NTHROW.at = now; NTHROW.pw = Math.max(0, Math.min(1, power)); NTHROW.gone = false; NTHROW.kind = kind;
  nadeCancel(true); updatePanel();
}
// what the arms do with the grenade now: { t: seconds in hand, pw: the charge, rel: seconds since the release (−1 before),
// pwRel: the charge it went with, gone: the grenade is already in the air }, or null when they hold the weapon; the end of the follow-through brings the weapon back
function nadeView(now) {
  if (MP.nadePose) return MP.nadePose;   // a pose held still, for the headless checks (tools/shot-items.mjs)
  if (NAIM.on) return { t: (now - NAIM.at) / 1000, pw: NAIM.charging ? NAIM.power : 0, rel: -1, pwRel: 0, kind: NAIM.kind || 'nade' };
  if (NTHROW.at) {
    const r = (now - NTHROW.at) / 1000;
    if (r < 0.42 && !MP.dead) return { t: 9, pw: 0, rel: r, pwRel: NTHROW.pw, gone: NTHROW.gone, kind: NTHROW.kind };
    NTHROW.at = 0; if (vm && !MP.dead) vm.equip();
  }
  return null;
}
// the power arcs round the crosshair
const nadeArcs = [...document.querySelectorAll('#nadeUi .ng-fill')];
function nadeGauge(pw) { const o = (59.34 * (1 - pw)).toFixed(2); for (const a of nadeArcs) a.style.strokeDashoffset = o; }
const NADE_FROM = new THREE.Vector3();
/* The RG-6's sight: with the right button the flight of its round is drawn — the same step the server flies it
   (nades.js showNadePreview, kind 'gl') from the muzzle along the aim — to where it strikes, and the disc of its blast
   lies there; a strike nearer than GL.arm shows no disc (a dud). The distance shows under the crosshair as for a throw. */
let glArc = false;
function glAimTick() {
  const on = MP.glAim && W().launcher && !MP.dead && !NAIM.on && (STATE.locked || STATE.touch || STATE.pad);
  if (!on) { if (glArc) { glArc = false; hideNadePreview(); el('nadeUi').hidden = true; } return; }
  const d = aim(P.yaw + punch.y, P.pitch + punch.p);
  ownMuzzle(NADE_FROM);
  const r = showNadePreview(nadeStart([P.x, P.y, P.z], [P.x + d[0] * MUZZLE, P.y + d[1] * MUZZLE, P.z + d[2] * MUZZLE]), [d[0] * GL.speed, d[1] * GL.speed, d[2] * GL.speed], 0.5, NADE_FROM, 'gl');
  if (!glArc) { const u = el('nadeUi'); u.hidden = false; u.dataset.full = '0'; u.dataset.kind = 'gl'; nadeGauge(0); el('nadeHint').textContent = 'РГ-6: ' + FIRE() + ' — огонь · граната взводится через ' + GL.arm + ' м · отпустить ' + AIM() + ' — убрать дугу'; }
  glArc = true;
  const m = r.hit ? String(Math.round(r.dist)) : '—'; if (el('nadeDist').textContent !== m) el('nadeDist').textContent = m;
}
// every frame while the grenade is in hand: the charge grows, the arc follows the aim and the power
function nadeAimTick(now) {
  if (!NAIM.on) return;
  if (!(STATE.locked || STATE.touch || STATE.pad) || MP.dead) { nadeCancel(); return; }
  if (NAIM.charging) {
    NAIM.power = Math.min(1, (now - NAIM.t0) / NADE_THROW.chargeMs);
    if (NAIM.power >= 1 && !NAIM.full) { NAIM.full = true; kit('ready'); }
  }
  const pw = MP.nadePose ? MP.nadePose.pw : NAIM.charging ? NAIM.power : 0, d = aim(), sp = NADE_THROW.min + (NADE_THROW.max - NADE_THROW.min) * pw;
  // the arc is drawn out of the grenade in hand (it sweeps into the true flight within a couple of metres)
  if (vm && vm.canNade) vm.nadeAt(NADE_FROM); else nadeBall.getWorldPosition(NADE_FROM);
  const r = showNadePreview(nadeStart([P.x, P.y - 0.2, P.z], [P.x + d[0] * 0.6, P.y - 0.2 + d[1] * 0.6, P.z + d[2] * 0.6]), [d[0] * sp, d[1] * sp + NADE_THROW.loft * sp, d[2] * sp], pw, NADE_FROM, NAIM.kind || 'nade');   // as the server starts it: off a fence in the way
  nadeGauge(pw); el('nadeUi').dataset.full = NAIM.full ? '1' : '0';
  const m = String(Math.round(r.dist)); if (el('nadeDist').textContent !== m) el('nadeDist').textContent = m;
}
// the stand-in fist (no gloved arms): the same moves, roughly — up from below, back over the shoulder, the whip and down
function nadeHandTick(nv) {
  nadeHand.visible = !!nv && !(vm && vm.canNade);
  if (!nadeHand.visible) return;
  const e = k => k * k * (3 - 2 * k), cl = k => Math.max(0, Math.min(1, k));
  let x, y, z, rx;
  if (nv.rel < 0) { const up = 1 - (1 - cl(nv.t / 0.3)) ** 3, b = e(nv.pw); x = 0.17 + 0.05 * b; y = -0.55 + (0.42 + 0.17 * b) * up; z = -0.36 + 0.16 * b; rx = -0.9 * b; }
  else if (nv.rel < 0.09) { const k = (nv.rel / 0.09) ** 3, b = e(nv.pwRel); x = 0.17 + 0.05 * b - 0.12 * k; y = -0.13 + 0.17 * b - (0.17 * b - 0.1) * k; z = -0.36 + 0.16 * b - (0.16 * b + 0.1) * k; rx = -0.9 * b + (0.9 * b + 0.5) * k; }
  else { const k = 1 - (1 - cl((nv.rel - 0.09) / 0.3)) ** 3; x = 0.05 - 0.15 * k; y = -0.03 - 0.4 * k; z = -0.46 + 0.1 * k; rx = 0.5 + 0.5 * k; }
  nadeHand.position.set(x, y, z); nadeHand.rotation.x = rx; nadeBall.visible = nv.rel < 0.08 && !nv.gone;
}
const specAble = r => !r.fallT && r.buf.length > 0;   // alive with a fresh snapshot: the first-person view hides the body, so group.visible is not the test
const specList = () => [...remotes.entries()].filter(([, r]) => specAble(r)).sort((a, b) => isMate(b[1]) - isMate(a[1])).map(e => e[0]);
function specNext(dir) {
  const l = specList(); if (!l.length) { MP.spec = 0; return; }
  const i = l.indexOf(MP.spec); MP.spec = l[i < 0 ? 0 : (i + dir + l.length) % l.length];
}
function specSet(mode) {   // the three buttons of the death card pick a view; F cycles them (specCam)
  MP.specMode = mode;
  try { localStorage.setItem('dpils.specmode', String(MP.specMode)); } catch (e) {}
  specCamUi();
}
function specCam() { specSet((MP.specMode + 1) % 3); }   // F: the eyes → behind the back → free flight → the eyes
function specCamUi() { for (const b of el('mpSpecCam').querySelectorAll('button')) { const on = +b.dataset.m === MP.specMode; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); } }
function specLabel(lbl, who, hint) {   // the spectator's line of the death card, touched only when it changes (spectate runs every frame)
  const k = lbl + '|' + who + '|' + hint; if (MP.specLbl === k) return; MP.specLbl = k;
  el('mpSpecLbl').textContent = lbl; el('mpSpecWho').textContent = who; el('mpSpecHint').textContent = hint;
}
// dead: the camera rides a living player's eyes (first person, the default) or follows from behind — the killer first,
// then teammates — until the respawn; the third view is a free flight over the city (WASD, the mouse, E / Space up,
// Q down, Shift faster — flyStep of player.js), it starts where the last view stood and goes through walls and roofs;
// F cycles the three views, the choice is remembered for the next death
function spectate(dt, now) {
  if (!MP.dead) return;
  if (MP.specMode === 2) {   // the free camera: P.fly lifts the near plane and the shadow reach with the height (loop.js, post.js)
    P.fly = true; flyStep(dt, 10);
    specLabel('Полёт', '', PAD.on ? 'стики · ' + padKey('fire') + ' — выше · ' + padKey('aim') + ' — ниже' : 'W A S D · пробел — выше · Q — ниже');
    return;
  }
  P.fly = false;
  let r = remotes.get(MP.spec); if (!r || !specAble(r)) { specNext(1); r = remotes.get(MP.spec); }
  if (!r) { specLabel('Наблюдение', '', 'некого показывать'); return; }
  const p = pose(r, NET.view(now)); if (!p) return;
  if (MP.specMode === 0) { P.x = p.x; P.y = p.y; P.z = p.z; P.yaw = p.yaw; P.pitch = p.pitch; }   // from the eyes: the watched body is hidden in mpTick
  else { const k = carSeatOf(MP.spec) ? 2 : 1; P.yaw = p.yaw; P.pitch = -0.14; P.x = p.x + Math.sin(p.yaw) * 3.2 * k; P.z = p.z + Math.cos(p.yaw) * 3.2 * k; P.y = p.y + 0.6 * k; }   // a car is watched from farther off
  specLabel('Наблюдение', r.name + (isMate(r) ? ' · свой' : ''), PAD.on ? padName(4) + ' ' + padName(5) + ' — другой' : '← → — другой');
}
// ---------- the arena: the choices of the respawn, the edge, the ring and the bases on the maps ----------
const mateHere = () => !!MP.clan && MP.board.some(e => e.id !== MP.id && e.clan === MP.clan);   // a member of the own team is in this very fight: one in the lobby or on another server is nobody to come back beside
function backOption(v, t) { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }
function backList(list) { const rs = el('mpRespawnAt'); rs.textContent = ''; MP.backPick = ''; for (const [v, t] of list) rs.append(backOption(v, t)); mateChoice(); }
function arenaChoices() { backList([['base', 'На базе арены']]); }   // in an arena you come back on a base point (or next to a member of your team), not where you like
function cityChoices() { backList([['rand', 'Случайное место']].concat(PLACES.map((p, i) => [i, p[0]]))); }   // the open city: the chosen place, a member of your team or anywhere
function mateChoice() {   // «Рядом с товарищем» is offered only while there is somebody: every board looks again (a mate came or left, a team was joined or left in the fight)
  const rs = el('mpRespawnAt'), o = rs.querySelector('option[value=mate]'), on = mateHere();
  if (on === !!o) return;
  if (!on) { o.remove(); return; }   // it was chosen: the first of the list takes over
  rs.insertBefore(backOption('mate', 'Рядом с товарищем'), rs.querySelector('option[value=rand]'));   // before the places; in an arena after the base
  if (MP.backPick === 'mate' || (!MP.backPick && rs.value === 'rand')) rs.value = 'mate';   // the first choice of the open city, unless the player picked another himself
}
const holyUnit = () => (MP.clan ? 'c' + MP.clan : 'p' + MP.id);   // the unit of the race (unitOf in server/game.mjs): the own team, or me alone
function hillChoice(on) {   // enlisted in the «Царь горы» (the first altar taken): coming back by the hill is the first choice, and chosen
  const rs = el('mpRespawnAt'), o = rs.querySelector('option[value=hill]');
  if (!on) { if (o) o.remove(); return; }
  if (o) return;
  const n = document.createElement('option'); n.value = 'hill'; n.textContent = 'У Церковной горки (ивент)'; rs.prepend(n); rs.value = 'hill';
}
function edgeNotice() { const now = performance.now(); if (now - (MP.edgeAt || 0) > 3000) feed('Граница арены: дальше нельзя', 'sys'); MP.edgeAt = now; }
function domeNotice() { const now = performance.now(); if (now - (MP.domeAt || 0) > 3000) feed('Защитный купол: не пройти', 'sys'); MP.domeAt = now; }
function respawn() {
  if (stormOn() || !MP.dead || performance.now() - MP.deadAt < RULES.respawnMs) return;   // the storm does not respawn: one life, the dead watch the end
  const v = el('mpRespawnAt').value; if (v === 'base') { MP.ws.send(gamePacket({ t: 'respawn' })); return; }
  if (v === 'hill') { MP.ws.send(gamePacket({ t: 'respawn', hill: true, ...spawnPoint(-1) })); return; }   // by the hill while the race runs (the server checks the enlistment), else anywhere
  if (v === 'mate') { MP.ws.send(gamePacket({ t: 'respawn', mate: true })); return; }
  MP.ws.send(gamePacket({ t: 'respawn', ...takeNext(v === 'rand' ? -1 : +v) }));
}

/* ---------- messages from the server ---------- */
function onMsg(m) {
  switch (m.t) {
    case 'tuning': tune(m.tuning); updatePanel(); break;
    case 'hello': if (m.tuning) tune(m.tuning); dayOf(m); if (m.drones) setDrones(m.drones); document.body.classList.add('ffa'); MP.match = null; if (m.match) setMatch(m.match); if (m.storm) { setStorm(m.storm); document.body.classList.toggle('storm', stormOn()); feed('Идёт шторм: одна жизнь, зона сужается — последний выживший побеждает', 'sys'); } else if (m.match) feed('Раунд ' + span(m.match.len) + ': вход открыт ' + span(m.match.joinMs) + ', последние ' + span(m.match.stormMs) + ' — шторм', 'sys'); MP.clan = m.clan ? m.clan.id : ''; MP.tag = m.clan ? m.clan.tag : ''; setWhere(stormOn() ? 'storm' : 'game'); radio(); CH.send = (text, team) => MP.ws.send(gamePacket({ t: 'chat', text, team })); MP.id = m.id; STATE.mpId = m.id; MP.name = m.name; MP.win = m.win; MP.server = m.server || ''; MP.board = m.board; mateChoice(); if (m.match) noteServer(m.srv || serverPick(), m.match.n); if (m.back) feed(m.back === 2 ? 'Вы снова в своём раунде: счёт, здоровье и место прежние' : 'Вы снова в своём раунде: счёт сохранён', 'sys'); for (const e of m.board) addRemote(e.id, e.name, e.char);
      MP.arena = m.arena || null; clearFx(); clearBlasts(); stopZoneSounds(); setItems(m.loot); setBags(m.bags); for (const z of m.zones || []) { addZone(z); zoneSound(z); }   // the screens and patches already burning when we joined, the backpacks lying on the field
      cargoClock(m.now || Date.now()); clearCargo(); for (const id of [...marks.keys()]) markRemote(id, false); marks.clear();
      if (m.cargo) { cargoDrop(m.cargo); if (m.cargo.state === 'landed') cargoLand(m.cargo); }
      for (const mk of m.marks || []) { marks.set(mk.id, mk.until); if (mk.id === MP.id) cargoSelf(mk.until); else markRemote(mk.id, true); }
      for (const [id, a] of Object.entries(m.attach || {})) { const r = remotes.get(+id); if (r && Array.isArray(a)) { r.attach = a; if (r.av) a.forEach((k, w) => r.av.setAttach(w, k)); } } clearHoly(); hillChoice(false); holyMe(holyUnit()); if (m.holy) setHoly(m.holy); P.speedMul = holySpeedMul(); clearSiege(); if (m.siege) setSiege(m.siege, m.mySide); if (MP.arena) { arenaChoices(); feed('Арена: ' + MP.arena.name, 'sys'); }
      mendFences(); for (const k of m.fences || []) breakBay(k, 0, 1, 0, 0, false);   // the fences the cars have broken (src/world/fence-fall.js)
      carHello(m);   // the cars on the field, and the own car of the garage (vehicles.js)
      break;
    case 'reportReady': reportButtons('Пожаловаться на убийство'); break;
    case 'reportAck':
      reportButtons(m.result === 'ok' ? 'Жалоба отправлена' : m.result === 'duplicate' ? 'Жалоба уже принята' : 'Время подачи жалобы истекло', true);
      break;
    case 'spawn': {
      reportButtons();
      nadeCancel(); punchReset();
      const A = MP.arena, [x, z, g] = spawnSpot(m.x, m.z, { car: !m.back && carOwned(), near: !!m.back, keep: A ? (sx, sz) => Math.hypot(sx - A.cx, sz - A.cz) < A.r - 8 : null }); P.x = x; P.z = z; P.eye = 1.7; P.up = 0; P.vy = 0; P.vx = P.vz = 0; P.vault = null; P.kx = P.kz = 0; P.fallTop = 0; P.landH = 0; P.land = 0; P.crouch = false; P.fly = false; P.y = 1.7 + g; P.yaw = m.yaw; P.pitch = 0; STATE.mapTimer = 0; STATE.lodTimer = 0;
      lookAhead(); nextAt = null;   // he is there
      if (!MP.started) { MP.started = true; MP.again = false; enterFight(); } else coverSpawn();
      MP.loadout = Array.isArray(m.loadout) ? m.loadout.slice() : [0, 3]; MP.pack = Array.isArray(m.pack) ? m.pack.slice() : PACK.slice(); MP.weapon = MP.loadout[0]; MP.scope = false; MP.dotBoostAt = 0; MP.dotBoost = 0; MP.hp = m.hp; MP.ammo = m.mag ? m.mag.slice() : WEAPONS.map(w => w.mag); MP.reserve = m.reserve ? m.reserve.slice() : RESERVE.slice(); MP.meds = m.meds ?? 0; MP.reloadAt = 0; MP.dead = false; STATE.mpDead = false; document.body.classList.remove('dead'); MP.spec = 0; MP.nades = m.nades ?? 2; MP.smokes = m.smokes ?? 1; MP.napalms = m.napalms ?? 1; MP.sights = m.sights ? { ...m.sights } : { sight: 0, optic: 0 }; MP.attach = Array.isArray(m.attach) ? m.attach.slice() : WEAPONS.map(() => null); MP.issued = m.issued || {}; el('mpDeadBag').hidden = true; syncVm(); clearNades(); gun.visible = true; inHand(); el('mpDead').hidden = true; el('stormDead').hidden = true; el('mpEnd').hidden = true; clearInterval(endTimer); stopStormAuto(); slotsT = performance.now() + 2600; updatePanel();   // the belt greets the spawn, then hides
      MP.ws.send(gamePacket({ t: 'state', x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch }));   // the server has the point as asked: tell it where the player really stands
      carSpawned();   // the car of the garage waits beside him (vehicles.js)
      if (!STATE.touch && !PAD.on && canvas.requestPointerLock) { canvas.focus(); try { const pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }   // the touch fight has no pointer lock (src/game/mobile.js)
      break;
    }
    case 'measure': quietNet.got?.(m); break;
    case 'pong': {   // the pong waits for the page's thread, so a long frame only adds to a sample: the least of the last five is the network's own delay
      const s = MP.rtts; s.push(performance.now() - m.c); if (s.length > 5) s.shift();
      MP.rtt = Math.round(Math.min(...s)); el('mpPing').textContent = 'пинг ' + MP.rtt + ' мс'; updatePanel(); if (!el('mpBoard').hidden) drawBoard(); break;
    }
    case 'correct': if (!carCorrect(m)) { P.x = m.x; P.z = m.z; if (m.vertical) { P.y = m.y; P.vy = P.vx = P.vz = P.up = 0; P.vault = P.lad = null; } } if (m.out) edgeNotice(); else if (m.dome) { domeNotice(); domeHit(m.x, (m.y ?? P.y) + 1.0, m.z, 1); } break;   // thrown against the field: a ripple spreads from the body
    case 'snap': {
      const at = performance.now(), t = m.now, seen = new Set(); NET.snap(t, at); cargoClock(NET.server(at));
      if (at - MP.toldAt > 200 && MP.ws.readyState === 1) { MP.toldAt = at; MP.ws.send(gamePacket({ t: 'ack', s: NET.count })); }   // no state has gone for a while (dead, a hidden page): the server must know that the snapshots come (server/wire.mjs)
      for (const [id, x, y, z, yaw, pitch, h, w, f] of m.p) { if (id === MP.id) continue; seen.add(id); const r = remotes.get(id) || addRemote(id, nameOf(id)); r.buf.push({ t, x, y, z, yaw, pitch, h, w, f }); if (r.buf.length > 12) r.buf.shift(); }
      for (const [id, r] of remotes) if (!seen.has(id) && !r.fallT) { r.group.visible = false; r.buf.length = 0; r.reloadSound = null; }
      carSnap(m.c, t);   // the cars on the move
      dronesSnap(m.d, t);   // the drones of the raid in the air (drones.js)
      break;
    }
    case 'shot': { const rs = remotes.get(m.id); if (rs) rs.shotAt = performance.now(); if (m.id === MP.id) ownShot(m); else otherShot(m, rs); break; }
    case 'knife': knifeBlow(m); break;   // a blow of the knife (server/melee.mjs)
    case 'border': edgeSet(m); break;   // over the line of the quarantine post, or back (border.js)
    case 'domeHit': hitTracer(m.bid, m.d, 'dome'); break;   // the server stopped the round at the shield and gives every page the exact point
    case 'nbounce': syncNade(m.id, m.p, m.v, m.s); break;   // the server bounced the grenade off a body: the copy follows its flight
    case 'nshot': {   // a bullet shot the grenade down: cut the tracer, sparks there; the blast ('boom') follows at once
      hitTracer(m.bid, m.d, 'nade');
      if (m.by === MP.id) { feed('Граната сбита', 'sys'); kit('ready'); }
      else { const s = spot(m.at[0], m.at[1], m.at[2]); if (s.d < 40) try { nadeBounce(ac(), actx.master, 'wall', 0.5 * (1 - s.d / 40), s.d, s.pan); } catch (e) {} }
      break;
    }
    case 'bhit': { const body = m.v && m.v !== MP.id; hitTracer(m.bid, m.d, body, !!m.thru);
      if (body) { const rv = remotes.get(m.v); if (rv) { rv.flinchT = performance.now(); rv.flinchZone = m.zone; const rs = remotes.get(m.by), bp = rs && rs.buf.length ? rs.buf[rs.buf.length - 1] : null; let dx = m.bd ? m.bd[0] : (bp ? m.at[0] - bp.x : Math.random() - 0.5), dz = m.bd ? m.bd[2] : (bp ? m.at[2] - bp.z : Math.random() - 0.5); const l = Math.hypot(dx, dz) || 1; rv.flinchDX = dx / l; rv.flinchDZ = dz / l; } }   // the victim jolts along the bullet's own way (bd), not merely away from the shooter
      if (body && m.by !== MP.id) { const s = spot(m.at[0], m.at[1], m.at[2]); if (s.d < 40) try { hitSound(ac(), actx.master, 'body', 0.6 * 4 / (4 + s.d) * (1 - s.d / 40), s.d, s.pan); } catch (e) {} } break; }   // the bullet reached a body: cut the tracer, bleed there; a bystander hears the impact (the shooter gets 'hit')
    case 'rl': {
      const rr = remotes.get(m.id);
      if (rr && rr.buf.length && !rr.fallT && !MP.dead) rr.reloadSound = m.mus ? hearReload(m.w, m.dry, performance.now(), MUSKET.reloadMs, MUSKET_CUES) : hearReload(m.w, m.dry, performance.now());
      break;
    }
    case 'hit': statEvent('hit', m); hitT = performance.now(); try { hitCue(ac(), actx.master, m.head, m.kill); } catch (e) {} { const r = remotes.get(m.id), g = r && r.group.visible ? r.group.position : null; if (g) { const s = spot(g.x, g.y + 1.2, g.z); try { hitSound(ac(), actx.master, m.head ? 'head' : 'body', 0.75 * 6 / (6 + s.d), s.d, s.pan); } catch (e) {} if (m.dmg > 0) dmgFloat(g.x, g.y + 1.9, g.z, String(m.dmg), m.head ? 'head' : m.kill ? 'kill' : ''); } } if (SET.crossHit) { const hm = el('mpHit'); hm.className = m.head ? 'head' : m.kill ? 'kill' : ''; hm.hidden = false; hm.style.animation = 'none'; void hm.offsetWidth; hm.style.animation = ''; hitDur = m.kill ? 260 : 180; } break;   // every hit pops the marker afresh, even in a long burst
    case 'hurt': {
      const dmg = Math.max(0, MP.hp - m.hp); regenMark(false);
      statEvent('taken', { dmg }); MP.hp = m.hp; hurtT = lastHurtAt = performance.now();
      if (m.fall) { tone(70, 32, 0.3, 0.5, 'sine'); el('mpHurtDir').hidden = true; }   // a fall: no side to point at and no aim punch, the thud of the landing already sounded
      else if (m.fire) {   // burning in the napalm: no aim punch — the orange edge of the burn and the crackle of it
        MP.burnAt = performance.now(); el('mpBurn').hidden = false; el('mpHurtDir').hidden = true;
        if (!MP.burnTip) { MP.burnTip = true; feed('Напалм липнет: потушат вода или дым', 'sys'); }   // once a session: how to put it out
        if (MP.burnAt - MP.lastBurnSnd > 450) { MP.lastBurnSnd = MP.burnAt; try { burnSound(ac(), actx.master, 0.7); } catch (e) {} }
      }
      else if (m.crash) {   // a crash of the car he sits in: the thud of the body against the belt, the camera thrown (a passenger's page has not felt the knock itself), after a heavy one the ears ring
        tone(90, 34, 0.26, 0.55, 'sine'); carShake(0.35 + dmg / 50); if (dmg >= 30) deafen(Math.min(0.75, dmg / 110), 0);
        const by = m.by !== MP.id; el('mpHurtDir').hidden = !by;   // the side is worth showing when somebody rammed him
        if (by) el('mpHurtDir').style.transform = 'rotate(' + (P.yaw - Math.atan2(-m.dx, -m.dz)) + 'rad)';
      }
      else if (m.storm) {   // the storm's burn outside the circle: the electric edge flares, no aim punch — the storm is everywhere
        MP.stormZapAt = performance.now(); el('mpHurtDir').hidden = true;
        const sh = el('stormHurt'); sh.hidden = false; sh.classList.remove('hit'); void sh.offsetWidth; sh.classList.add('hit');
        if (MP.stormZapAt - (MP.lastZapSnd || 0) > 420) { MP.lastZapSnd = MP.stormZapAt; if (stormAudio.zap) try { stormAudio.zap(0.8); } catch (e) {} }
      }
      else {
        let real = false; try { real = hitSound(ac(), actx.master, 'body', 1); } catch (e) {} if (!real) tone(160, 60, 0.18, 0.4, 'sawtooth');
        el('mpHurtDir').hidden = false;
        const a = Math.atan2(-m.dx, -m.dz) - P.yaw; el('mpHurtDir').style.transform = 'rotate(' + (-a) + 'rad)';   // the side the shot came from
        const s = Math.min(1.5, 0.3 + dmg / 35), rel = Math.atan2(Math.sin(a), Math.cos(a));   // the aim punch: up, scaled by the damage
        punch.p = Math.min(0.085, punch.p + 0.026 * s + Math.random() * 0.006);
        // the yaw kicks along the bullet's own vector (m.bd): the view turns the way the blow pushes; without bd — away from the shooter's side, as before
        const ul = m.bd ? Math.hypot(m.bd[0], m.bd[2]) : 0;
        const kick = ul > 0.05 ? (-m.bd[0] / ul * Math.cos(P.yaw) + m.bd[2] / ul * Math.sin(P.yaw)) * 0.03 : -Math.sign(rel || Math.random() - 0.5) * 0.011;
        punch.y = Math.max(-0.045, Math.min(0.045, punch.y + kick * s + (Math.random() - 0.5) * 0.008));
        punch.r = Math.max(-0.025, Math.min(0.025, punch.r + (Math.random() - 0.5) * 0.02 * s));
        MP.kick = Math.max(MP.kick, 0.45 + 0.25 * s); hurtBloom = Math.min(26, hurtBloom + 7 * s); MP.supp = Math.min(1, MP.supp + 0.25 * s);
        slowed.at = performance.now(); slowed.leg = m.z === 2;   // the blow breaks the stride, one in the leg longest (mpTick)
      }
      hurtAmp = Math.min(1, 0.5 + dmg / 70); el('mpHurt').style.opacity = String(hurtAmp);
      el('mpHurt').hidden = false; updatePanel();
      if (m.hp <= 0) die(m.fall || m.drone || m.edge ? '' : nameOf(m.by), m.by, m.fall ? 'fall' : m.storm ? 'storm' : m.fire ? 'fire' : m.drone ? 'drone' : m.crash ? 'crash' : m.edge ? 'edge' : '');
      break;
    }
    case 'push': {   // the blast throws: the server sends the velocity, the jump carries it up and the slide aside (player.js)
      if (MP.dead) break;
      P.kx += m.vx; P.kz += m.vz;
      const kl = Math.hypot(P.kx, P.kz); if (kl > 16) { P.kx *= 16 / kl; P.kz *= 16 / kl; }
      P.vy = Math.min(P.vy + m.vy, 16);
      break;
    }
    case 'kill': { feed(m.w === 12 ? labelOf(m.victim, m.vn) + '  ⚡ поглощён штормом' : m.w === W_CRASH && m.killer === m.victim ? labelOf(m.victim, m.vn) + '  🚗 авария' : TRANSIT_FEED[m.w] ? labelOf(m.victim, m.vn) + TRANSIT_FEED[m.w] : labelOf(m.killer, m.kn) + '  ➜  ' + labelOf(m.victim, m.vn) + (m.w === W_CAR ? '  (сбит машиной)' : m.w === W_CRASH ? '  (таран)' : m.w === 9 ? '  (граната)' : m.w === 8 ? '  (РГ-6)' : m.w === 11 ? '  (напалм)' : m.w === 10 ? '  (падение)' : isKnife(m.w) ? '  (' + armOf(m.w).name + ')' : m.mus ? (m.head ? '  (мушкет, в голову)' : '  (мушкет)') : m.head ? '  (в голову)' : ''), m.killer === MP.id ? 'mine' : m.victim === MP.id ? 'dead' : ''); if (m.killer === MP.id) { MP.kills++; if (m.victim !== MP.id) statEvent('kill', m); } if (m.victim === MP.id) { MP.deaths++; statEvent('death'); if (!MP.dead) die(m.w === 10 || TRANSIT_FEED[m.w] ? '' : m.kn, m.killer); if (!stormOn()) deadHow(m); } else { const rv = remotes.get(m.victim); if (rv && rv.buf.length) { rv.reloadSound = null; rv.fallT = performance.now(); rv.corpse = corpseOf(rv, m); } } updatePanel(); break; }
    case 'alive': { const r = remotes.get(m.id); if (r) { r.reloadSound = null; r.buf.length = 0; r.fallT = 0; } break; }
    case 'board': MP.board = tableAfter(MP.board, m); { const me = MP.board.find(e => e.id === MP.id); if (me) { MP.clan = me.clan || ''; MP.tag = me.tag || ''; MP.side = me.side || ''; holyMe(holyUnit()); P.speedMul = holySpeedMul(); } mateChoice(); }   // the own team first: the others' tags are read against it
      for (const e of MP.board) { const r = addRemote(e.id, e.name, e.char); if (r) { r.bot = !!e.bot; r.name = label(e); r.clan = e.clan || ''; r.side = e.side || ''; if (r.nm.textContent !== r.name) r.nm.textContent = r.name; const char = parseChar(e.char); if (char !== r.char) { r.char = char; rebuildAvatar(r); } } if (e.id === MP.id) { MP.kills = e.kills; MP.deaths = e.deaths; } } for (const id of [...remotes.keys()]) if (!MP.board.some(e => e.id === id)) dropRemote(id); drawBoard(); updatePanel(); break;
    case 'left': dropRemote(m.id); if (voice) voice.drop(m.id); break;
    case 'bump': carBump(m); break;   // the server saw his car meet another driven one
    case 'car': carMsg(m.c); break;   // a car parked, taken or let go (vehicles.js)
    case 'knock': carKnock(m); break;
    case 'horn': carHorned(m); break;
    case 'fence': carFence(m); break;   // another's car went through a fence, or fences stand again (src/world/fence-fall.js)
    case 'wear': carWear(m); break;   // the parts of a car broken or mended (src/game/breakdown.js)
    case 'gas': carGas(m); break;   // the pump fills the tank (src/game/petrol.js)
    case 'dent': carDent(m); break;   // a car dented by the page that moves it (src/game/car-damage.js)   // another's car knocked a pole down (vehicles.js, src/world/poles.js)
    case 'riders': carRiders(m); break;   // a passenger got in, out or over to another seat
    case 'carGone': carGone(m.id); break;   // its owner left the fight
    case 'dud': { dudNade(m); const s = spot(m.x, m.y, m.z); if (s.d < 50) { try { nadeBounce(ac(), actx.master, 'ground', 0.6 * (1 - s.d / 50), s.d, s.pan); } catch (e) {} } break; }   // an RG-6 round struck short of arming: a clink, no blast
    case 'nade': if (m.kind === 'gl') { glShot(m); break; } { const own = m.by === MP.id && !!NTHROW.at; addNade(m, own ? (vm && vm.canNade ? vm.nadeAt(MV) : nadeBall.getWorldPosition(MV)) : rideHand(m)); if (own) NTHROW.gone = true; } if (m.by !== MP.id) { const rt = remotes.get(m.by); if (rt) rt.throwAt = performance.now(); const dd = Math.hypot(m.p[0] - P.x, m.p[2] - P.z); if (dd < 40) tone(500, 300, 0.08, 0.1 * (1 - dd / 40), 'triangle'); } break;
    case 'zone': {   // the smoke screen or the burning patch: the grenade's copy goes into it (nades.js)
      addZone(m);
      const dd = Math.hypot(m.x - P.x, m.z - P.z), hear = 120;
      zoneSound(m);
      if (m.kind === 'fire' && dd < hear) { const v = 1 - dd / hear, s = spot(m.x, P.y, m.z); try { fireSound(ac(), actx.master, 0.9 * v, dd, s.pan); } catch (e) {} }   // the whoomp of the burst
      break;
    }
    case 'zoneEnd': endZone(m.id); break;
    case 'fireOut': {   // a smoke puts the napalm's cells out (server/game.mjs douse): steam and its hiss
      const f = fireNow(m.id); douseFire(m);
      if (f && f.k > 0) { const s = spot(f.x, f.y + 0.3, f.z), hear = 70; if (s.d < hear) { const v = 1 - s.d / hear; try { steamHiss(ac(), actx.master, Math.min(1, 0.35 + m.cells.length / 20) * v * v, s.pan); } catch (e) {} } }
      break;
    }
    case 'burnOut': {   // the napalm stuck to a body is put out (server/game.mjs stepBurns): by the water or a smoke — steam and its hiss
      const b = quench(m.id), me = m.id === MP.id;
      if (me) { MP.burnAt = 0; el('mpBurn').hidden = true; }
      const s = me ? { d: 0, pan: 0 } : b && spot(b.x, b.y + 1, b.z), hear = 40;
      if (s && s.d < hear) { const v = 1 - s.d / hear; try { steamHiss(ac(), actx.master, 0.45 * v * v, s.pan); } catch (e) {} }
      break;
    }
    case 'cargo': cargoDrop(m); tone(520, 780, 0.22, 0.28, 'triangle'); tone(780, 1040, 0.28, 0.22, 'triangle', 0.16); break;   // the event's own chime, over the chat line
    case 'cargoLand': cargoLand(m); tone(75, 34, 0.4, 0.35, 'sine'); break;   // the thud of the landing, heard across the city
    case 'cargoTook': cargoTook(m, m.to === MP.id, marks.get(m.to)); if (m.to === MP.id) { tone(660, 990, 0.12, 0.3, 'triangle'); tone(990, 1320, 0.2, 0.28, 'triangle', 0.1); } break;
    case 'cargoEnd': cargoEnd(m); break;
    case 'marked': marks.set(m.id, m.until); if (m.id === MP.id) { cargoSelf(m.until); tone(320, 150, 0.45, 0.4, 'sawtooth'); } else markRemote(m.id, true); break;
    case 'unmark': marks.delete(m.id); if (m.id === MP.id) cargoSelf(0); else markRemote(m.id, false); break;
    case 'holy': { const was = holyState.on; holyMe(holyUnit()); setHoly(m); if (m.arena) { MP.arena = m.arena; arenaChoices(); } P.speedMul = holySpeedMul(); if (!was) { banner('ЦАРЬ ГОРЫ', 'holy'); tone(523, 523, 0.3, 0.25, 'triangle'); tone(659, 659, 0.35, 0.22, 'triangle', 0.12); tone(784, 784, 0.5, 0.2, 'triangle', 0.24); } break; }   // the call to Church Hill: a rising chord
    case 'bell': holyBell(m); break;
    case 'holyIn': holyEnlist(m); if (holyEnlisted()) { hillChoice(true); feed('Вы в ивенте «Царь горы»: после гибели — возрождение у Церковной горки', 'sys'); } break;   // the first altar I took enlisted me   // a temple taken: its bell rings near the hill (holy.js sounds it and flashes the map)
    case 'holyWin': holyWin(m); banner((m.name || 'Победитель') + ' — ГЛАВНЫЙ ПРИЗ', 'holy'); break;
    case 'holyEnd': clearHoly(m); hillChoice(false); MP.arena = m.arena || null; P.speedMul = 1; if (MP.arena) arenaChoices(); else cityChoices(); break;
    case 'siege': { const r = setSiege(m);   // the siege of the fortress: the registration, the dome, the assault
      if (r && r.first) { banner('ШТУРМ ДИНАБУРГА', 'siege'); tone(392, 392, 0.3, 0.25, 'triangle'); tone(523, 523, 0.35, 0.22, 'triangle', 0.14); tone(659, 659, 0.5, 0.2, 'triangle', 0.28); }
      else if (r && r.prevPhase === 'reg' && m.phase === 'prep') { banner('КУПОЛ ПОДНЯТ — ПОДГОТОВКА', 'siege'); tone(330, 220, 0.5, 0.25, 'sine'); }
      else if (r && r.prevPhase === 'prep' && m.phase === 'assault') { banner('КУПОЛ ПАЛ — ШТУРМ!', 'siege'); tone(196, 196, 0.4, 0.3, 'sawtooth'); tone(262, 262, 0.5, 0.25, 'triangle', 0.18); }   // the collapse itself speaks from siege.js (domeDownSound): overload, fracture, thump, dying sweep, shards
      break; }
    case 'siegeYou': siegeYou(m); feed(m.side ? 'Вы записаны в ' + (m.side === 'a' ? 'штурмующие' : 'гарнизон') : 'Заявка на штурм снята', 'sys'); tone(m.side ? 660 : 440, m.side ? 880 : 330, 0.12, 0.2, 'triangle'); break;
    case 'siegeDeny': feed(m.reason === 'balance' ? 'Баланс сторон: эта сторона уже полнее — выберите другую' : 'Регистрация на штурм закрыта', 'sys'); break;
    case 'siegeOut': siegeOut(); feed('Вы выбыли из штурма — возвращение в город', 'dead'); break;
    case 'siegeWin': { siegeWin(m); banner((m.name || 'Победитель') + ' — ПОБЕДА В ШТУРМЕ', 'siege'); const ln = { optic: 'оптика 8×', sight: 'коллиматор 510C', mro: 'коллиматор MRO' }; feed('🎁 Редкий лут выжившим: ' + ((m.loot || []).map(k => ln[k] || k).join(', ') || 'полный боезапас') + ', +' + (m.prizeKills || 0) + ' очков', 'sys'); tone(523, 523, 0.25, 0.25, 'triangle'); tone(659, 659, 0.25, 0.25, 'triangle', 0.12); tone(784, 784, 0.4, 0.25, 'triangle', 0.24); tone(1047, 1047, 0.5, 0.2, 'triangle', 0.36); break; }
    case 'siegeEnd': clearSiege(); break;
    case 'drones': { const r = setDrones(m);   // the «Горячие небеса» raid: the siren and the countdown, then the drones
      if (r.changed && m.phase === 'warn') banner('ГОРЯЧИЕ НЕБЕСА', 'drones');
      else if (r.changed && m.phase === 'raid') { banner('НАЛЁТ ДРОНОВ', 'drones'); tone(220, 180, 0.5, 0.25, 'sawtooth'); }
      if (r.wave) feed('Волна ' + r.wave.i + ' из ' + r.wave.of + ': ' + r.wave.text, 'sys');
      break; }
    case 'dronesEnd': clearDrones(); break;
    case 'dshot': hitTracer(m.bid, m.d, 'nade'); if (m.by === MP.id) kit('ready'); break;   // a bullet met a drone: the tracer ends there in sparks, its blast ('dboom') comes at once
    case 'dsweep': feed('Дроны обыскивают ваш дом по этажам: в окнах вас видно. Граната, дым или напалм снаружи отвлекут их', 'dead'); tone(1100, 1500, 0.09, 0.2, 'square'); break;
    case 'din': feed('Дрон влетел в разбитое окно и облетает комнаты', 'dead'); tone(1300, 1700, 0.08, 0.2, 'square'); tone(1300, 1700, 0.08, 0.2, 'square', 0.12); break;
    case 'dpane': glassBlast(m.x, m.y, m.z, 1); break;   // a drone of the raid goes in through this window: what hangs in its frame is knocked out (server/panes.mjs)
    case 'dspot': feed('Дрон-разведчик заметил вас: сюда летят дроны', 'dead'); tone(1500, 1500, 0.07, 0.2, 'square'); tone(1500, 1500, 0.07, 0.2, 'square', 0.14); break;
    case 'dboom': { droneGone(m.id); const K = DRONE_KINDS[m.k] || DRONE_KINDS[0]; blastFx({ ...m, id: 0, size: K.radius }, 1.15 * K.radius); if (m.by) feed((m.by === MP.id ? 'Вы сбили ' : (m.bn || 'Игрок') + ' сбил ') + K.name, m.by === MP.id ? 'mine' : 'sys'); break; }   // a drone went off: the warhead's blast by its kind, the plain one's a little bigger than a grenade's; id 0: the grenades have numbers of their own
    case 'item': itemBack(m); break;
    case 'bag': {   // the backpack of a fallen, or the gun out of his hands (server/game.mjs dropBag, dropGun)
      const r = m.gun != null && remotes.get(m.own), c = r && r.fallT ? r.corpse : null;
      if (c) c.bare = true;
      addBag(m, c ? { x: c.x, y: c.y - 0.4, z: c.z, yaw: c.yaw } : m.gun != null && m.own === MP.id && MP.dead ? { x: P.x, y: P.y - 0.4, z: P.z, yaw: P.yaw } : null);
      if (m.own === MP.id && MP.dead && !m.lent) {
        for (const k in m.items) MP.lost[k] = (MP.lost[k] || 0) + m.items[k];
        const d = el('mpDeadBag'); d.textContent = 'На месте гибели осталось: ' + itemsLine(MP.lost, 5) + '. Забрать может любой — успейте первым (' + span(m.left || 300000) + ')'; d.hidden = false;
      }
      break; }
    case 'bagEnd': bagEnd(m.id); break;
    case 'bagTook': if (m.gun != null) { feed(m.had ? itemName('g' + m.gun) + ' теперь ваш: вынесете живым — останется на складе' : '+ ' + itemName('g' + m.gun) + (m.own ? ' — ваше оружие' : ' — трофей (' + m.name + ')') + ' · в рюкзак' + (m.lent ? ' до конца боя' : ''), 'sys'); kit('pick'); break; }
      feed('+ ' + itemsLine(m.items) + (m.own ? ' — из вашего рюкзака' : ' — из рюкзака ' + m.name), 'sys'); kit('bag'); break;
    case 'coins': MP.coins = m.coins; feed((m.add < 0 ? '' : '+') + m.add + ' Ls ' + ({ kill: 'за убийство', cargo: 'за груз', win: 'за победу в раунде', holy: '— приз «Царя горы»', siege: '— приз штурма', drone: 'за сбитый дрон', admin: 'от администрации', petrol: 'за бензин' }[m.why] || '') + ' · на складе ' + m.coins.toLocaleString('ru-RU') + ' Ls', 'coin'); break;   // the coins go straight into the stash of the account (server/stash.mjs)
    case 'took': itemTook(m.id); if (m.to === MP.id) { feed('+ ' + pickupName(m) + (m.where === 'pack' ? ' · в рюкзак' : ''), 'sys'); kit('pick'); } break;
    case 'inv': if (m.issued) MP.issued = m.issued; if (performance.now() - MP.lastShot > 400) MP.ammo = m.mag.slice();   // in the middle of a burst the page's own count is ahead of the message
      MP.reserve = m.reserve.slice(); MP.nades = m.nades; MP.smokes = m.smokes ?? MP.smokes; MP.napalms = m.napalms ?? MP.napalms; MP.meds = m.meds; if (m.sights) MP.sights = { ...m.sights }; if (Array.isArray(m.attach)) { MP.attach = m.attach.slice(); syncVm(); } if (Array.isArray(m.loadout)) MP.loadout = m.loadout.slice(); if (Array.isArray(m.pack)) MP.pack = m.pack.slice(); if (!MP.loadout.includes(MP.weapon)) { MP.weapon = MP.loadout[0]; inHand(); } updatePanel(); break;
    case 'attach': if (m.id === MP.id) { MP.attach = m.attach.slice(); syncVm(); updatePanel(); } else { const r = remotes.get(m.id); if (r) { r.attach = m.attach; if (r.av) m.attach.forEach((k, w) => r.av.setAttach(w, k)); } } break;
    case 'heal': { const got = m.hp - MP.hp; MP.hp = m.hp; MP.meds = m.meds; if (!m.quiet) { const auto = autoMedAt && performance.now() - autoMedAt < 2000; autoMedAt = 0; feed((auto ? 'Автоаптечка' : 'Аптечка') + ': +' + got + ' HP', 'sys'); kit('med'); } if (m.regen) regenMark(m.hp < RULES.hp); updatePanel(); break; }   // quiet: the health that comes back by itself, the race's regen and the prize top-up, no kit fanfare
    case 'boom': blastFx(m, m.k === 'gl' ? 0.75 : 1); break;   // the RG-6's round: a smaller blast — quieter, a shorter reach of the flash and the deafness
    case 'say': addLine(m, MP.id); if (m.id !== MP.id) tone(900, 700, 0.05, 0.08, 'sine'); break;
    case 'air': if (voice) voice.answer(m); break;
    case 'win': { nadeCancel(); const mine = m.mode === 'storm' ? stormWon(m) : m.mvp === MP.id, row = m.rows.find(r => r.id === MP.id); statEvent('round', { win: mine, kills: row ? row.kills : 0 }); showSummary(m); break; }
    case 'round': mendFences(); raiseHedges(); setItems(m.loot); el('mpEnd').hidden = true; el('stormDead').hidden = true; clearInterval(endTimer); stopStormAuto(); clearCargo(); clearHoly(); clearSiege(); clearDrones(); P.speedMul = 1; for (const id of [...marks.keys()]) markRemote(id, false); marks.clear(); cargoSelf(0); break;
    case 'match': setMatch(m); break;
    case 'storm': {
      if (m.phase === 'off') { clearStorm(); document.body.classList.remove('storm', 'storm-out'); setWhere('game'); updatePanel(); break; }   // the new match: the storm is gone
      const prev = stormState.on ? stormState.phase : 'off', prevKind = stormState.kind, prevPi = stormState.pi;
      setStorm(m); document.body.classList.toggle('storm', stormOn()); if (stormOn()) setWhere('storm');
      if (m.phase === 'play' && prev !== 'play') { banner('ШТОРМ НАЧАЛСЯ', 'storm'); tone(220, 440, 0.4, 0.3, 'sawtooth'); tone(440, 880, 0.5, 0.2, 'triangle', 0.15); }
      else if (m.phase === 'sudden' && prev !== 'sudden') { banner('ФИНАЛ: ЗОНА ИСЧЕЗАЕТ', 'storm'); tone(180, 90, 0.6, 0.35, 'sawtooth'); }
      else if (m.phase === 'play' && m.kind === 'shrink' && prevKind !== 'shrink') { feed('Зона сужается — бегите в круг!', 'sys'); tone(520, 260, 0.25, 0.22, 'square'); }
      else if (m.phase === 'play' && m.pi !== prevPi && m.kind === 'hold') feed('Этап ' + (m.pi + 1) + '/' + (m.stages || 9) + ': зона стабильна, следующее сжатие по таймеру', 'sys');
      break;
    }
    case 'stormDead': {
      noteLeft({ out: true });
      el('stormPlaceN').textContent = m.place; el('stormPlaceT').textContent = 'из ' + m.total;
      el('stormDeadBy').textContent = m.by === 'storm' ? 'Вас поглотил шторм за пределами круга' : m.by ? 'Вас убил ' + m.by : 'Вы погибли';
      break;
    }
    case 'maintenance': el('mpMsg').textContent = 'Администратор закрыл вход. Выберите другой сервер.'; break;
    case 'closed': el('mpMsg').textContent = (m.out ? 'Шторм уже забрал вас в этом раунде' : m.phase === 'fight' ? 'Раунд уже идёт: войти можно только в первые ' + span(m.joinMs || 1800000) : m.phase === 'storm' ? 'Раунд в шторме: вход закрыт' : 'Раунд завершён') + ' — следующий через ' + hms(m.left || 0) + '. Выберите в списке сервер с открытым входом.'; break;   // the door of the match (server/game.mjs); the list of servers has another one open (src/ui/lobby.js)
    case 'noserver': el('mpMsg').textContent = 'Такого сервера нет — выберите другой в списке.'; break;   // a server of an older list (server/index.mjs SERVERS)
    case 'chat': feed(m.text, 'sys'); break;
    case 'update': el('mpMsg').textContent = 'Обновите страницу для подключения к игре.'; break;
    case 'duplicate': el('mpMsg').textContent = 'Этот аккаунт уже в игре. Закройте другую вкладку.'; break;
    case 'full': el('mpMsg').textContent = 'На сервере нет мест.'; break;
    case 'auth-required': el('mpMsg').textContent = 'Сервер пускает только игроков с аккаунтом: войдите или зарегистрируйтесь.'; requireAccount(); break;
    case 'nick-required': el('mpMsg').textContent = 'Чтобы играть, выберите ник на главном экране.'; break;
    case 'kicked': case 'banned': {   // the admin panel put the player out (server/admin.mjs): the screen says why, in the lobby and over the fight
      const left = +m.left || 0, term = left ? ' ещё на ' + (left < 7200000 ? Math.ceil(left / 60000) + ' мин' : left < 172800000 ? Math.round(left / 3600000) + ' ч' : Math.round(left / 86400000) + ' дн') : ' навсегда';
      const text = m.t === 'kicked' ? 'Вас исключил администратор' + (m.why ? ': ' + m.why : '') + '.' : 'Аккаунт заблокирован администратором' + term + (m.why ? ': ' + m.why : '') + '.';
      el('mpMsg').textContent = text; MP.note = text;   // MP.note: the panel over the fight says it (linkLost), the lobby again after leaveGame
      break;
    }
  }
}

/* ---------- joining ---------- */
/* ---------- the place of the spawn, drawn behind the card ----------
   The first frames of a fight were its worst: the video card met the place of the spawn for the first time — the
   buffers and the near details of the place, the sun's cascades and the shadow maps of a dozen lamps round it, the
   first draws of the players' and the items' shaders and of their shadows (Direct3D builds a variant of a program at
   its first draw), the arms with each gun. All of that waited for the first frames of the fight, a second and more
   of a frozen screen while the bots could already shoot. Now the page draws the place first, with the start card
   («Готовлю место появления…») still over the city: the loop draws from the spawn although the city is hidden
   (STATE.warmView, loop.js), every lamp near it gets its map at once (lampRush), and the arms take each gun in turn.
   The models have had their first draw already, in the loading screen (warmSamples). Then the card
   goes once three frames in a row take under 45 ms, after 2.5 s at most (the spawn protection of the server is
   2.5 s), at once if a shot hits. */
const WARM_MAX = 2500, WARM_CALM = 45;
const fightNews = when => window.dispatchEvent(new CustomEvent('dpils-fight', { detail: when }));   // for the lobby (src/ui/lobby.js)
function enterFight() {
  const t0 = performance.now(), msg = el('mpMsg');
  msg.textContent = 'Готовлю место появления…';
  try { loadSounds(ac()); } catch (e) {}   // start the requests while the spawn is still covered
  STATE.warmView = true; MP.on = true;   // mpTick moves the players, the items and the arms as in the fight
  STATE.lodTimer = 0; STATE.shadowDirty = true; lampRush(true); fightNews('soon');
  let n = 0, calm = 0, last = t0;
  const tick = now => {
    const dt = now - last; last = now; n++;
    if (n === 2) { drawMini(); mapTick(100); }   // build the index and the map tiles near the spawn before the HUD appears
    if (n <= WEAPONS.length + 1) { if (vm) vm.setWeapon(n <= WEAPONS.length ? n - 1 : MP.weapon); calm = 0; }   // each gun in the hands once, then the own one
    else calm = dt < WARM_CALM && !lazyLeft(true) ? calm + 1 : 0;   // lazyLeft: what is still to be built near him
    if (calm < 3 && now - t0 < WARM_MAX && !MP.dead && hurtT < t0 && MP.ws && MP.ws.readyState === 1) { requestAnimationFrame(tick); return; }
    if (vm) vm.setWeapon(MP.weapon);
    lampRush(false); STATE.warmView = false;
    if (msg.textContent === 'Готовлю место появления…') msg.textContent = '';
    if (MP.ws && MP.ws.readyState === 1) showGame();
  };
  requestAnimationFrame(tick);
}
/* ---------- coming back in the middle of a fight ----------
   A respawn is a jump across the city, and all that the first spawn does behind the card fell into its first frames,
   seen: the buffers of the place, the shadow maps of the sun and of the lamps, the map of the grass, the houses without
   the answer of what they hide. The place is built before that, while the player lies dead (seekNext); what only its
   first frames can do goes on behind a dark screen: it lifts after two calm frames (quick, or as long as the one before:
   a weak video card) with nothing near left to build, a tenth of a second or two as a rule, COVER_MAX at most, at once if a shot hits. */
const COVER_MAX = 900, COVER_CALM = 34;
let coverT = 0, coverN = 0;
function coverSpawn() {
  const t0 = performance.now(), c = el('mpCover'), me = ++coverN; clearTimeout(coverT);
  c.classList.remove('out'); c.hidden = false;
  STATE.warmView = true; STATE.lodTimer = 0; STATE.shadowDirty = true; lampRush(true);
  let n = 0, calm = 0, last = t0, was = 0;
  const tick = now => {
    if (me !== coverN) return;   // another spawn, or he has left
    const dt = now - last, even = dt < COVER_CALM || (dt > 0.8 * was && dt < 1.25 * was); last = now; was = dt; n++;
    if (n === 2) { drawMini(); mapTick(20); }
    calm = n > 2 && even && !lazyLeft(true) ? calm + 1 : 0;
    if (calm < 2 && now - t0 < COVER_MAX && !MP.dead && hurtT < t0) { requestAnimationFrame(tick); return; }
    lampRush(false); STATE.warmView = false;
    c.classList.add('out'); coverT = setTimeout(() => { c.hidden = true; }, 300);
  };
  requestAnimationFrame(tick);
}
function coverOff() { coverN++; clearTimeout(coverT); el('mpCover').hidden = true; }
function showGame() {
  fightNews('now');
  firstGames(); try { ambStart(ac()); } catch (e) {}
  STATE.mp = true; MP.on = true; STATE.started = true; P.fly = false; document.body.classList.add('mp');
  $('start').hidden = true; $('hud').hidden = false; el('mpHud').hidden = false; $('cross').hidden = false; STATE.lodTimer = 0;
  if (STATE.touch) comeBack('Телефон закрыл игру, и она загрузилась заново. Если раунд ещё идёт, в него можно вернуться.');
  MP.pingT = 1;   // the first ping waits out the freeze of the start (the city around the spawn, the models, the shaders): it would be measured in it
}
function dayOf(m) {
  if (m.day && m.day.len > 0) setCycle(m.day.f, m.day.len);
}
/* ---------- the connection is gone ----------
   The server or the browser closed it, or the server has said nothing for QUIET seconds (it answers a ping every 2 s).
   mpTick counts them by frames, a quarter of a second at most for each: a page that froze has the messages still waiting
   for it, and is not taken for a silent server. A phone back from a call or on another network often keeps a dead
   connection that nobody closes: after a return QUIET_BACK is enough.
   In the fight the panel says what became of the round and gives the way back into it (src/ui/over-panel.js); while the
   place was still being made ready, or before the server let him in, the lobby says it. */
const QUIET = 8, QUIET_BACK = 5, JOIN_WAIT = 20000;
function closeLink() { const ws = MP.ws; if (!ws) return; ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; try { ws.close(); } catch (e) {} }
function linkLost() {
  leftNow(); closeLink(); setWhere('lobby');
  if (!MP.started) {
    const msg = el('mpMsg'); el('goPlay').disabled = false;
    if (!/^(Этот аккаунт|Обновите страницу|На сервере|Не удалось|Сервер пускает|Шторм|Раунд|Такого|Вас исключил|Аккаунт заблокирован)/.test(msg.textContent)) msg.textContent = 'Соединение закрыто.';
    if (MP.again) { MP.again = false; window.dispatchEvent(new CustomEvent('dpils-lobby', { detail: { note: msg.textContent } })); }   // the lobby slept through the way back: now it is needed
    return;
  }
  if (!STATE.mp) { MP.note = MP.note || 'Связь прервалась до начала боя. Попробуйте ещё раз.'; leaveGame(); return; }
  const out = MP.dead && stormOn(), n = MP.match ? MP.match.n : null;
  nadeCancel(); MP.firing = false; stopZoneSounds(); el('nadeWarn').hidden = true; clearStorm(); clearSiege(); clearDrones(); document.body.classList.remove('storm', 'storm-out', 'match-soon');
  el('mpDead').hidden = true; el('stormDead').hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  if (MP.note) showOver({ kick: 'Бой прерван', title: MP.note, text: '', second: { label: 'В лобби', run: leaveGame } });   // put out by the administrator: no way back to offer
  else showLost({ srv: serverPick(), n, out }, rejoin, leaveGame);
}
// straight from the panel into the fight, past the lobby: waking its stage for a second would take the phone's memory for nothing
function rejoin() {
  const again = !!account(); leaveGame(again);
  if (again) { MP.again = true; join(); }
}
window.addEventListener('dpils-picture-lost', () => {   // the page will be loaded anew (src/render/context-loss.js): the body does not stand blind in the fight meanwhile
  if (!MP.on && !(MP.ws && MP.ws.readyState < 2)) return;   // in the fight, or on the way into it
  comeBack('Город загружен заново. Если раунд ещё идёт, в него можно вернуться.'); closeLink(); setWhere('lobby');
});
function join() {
  if (!account()) { requireAccount(); return; }   // an account is mandatory for any game, the gate is already over the card
  if (!account().name) { withNick(join); return; }
  const name = el('mpName').value.trim(), url = serverUrl(), msg = el('mpMsg');
  try { localStorage.setItem('dpils.mp', JSON.stringify({ name, spawn: el('mpSpawn').value, char: el('mpChar').value })); } catch (e) {}
  try { ac(); } catch (e) {}   // the audio context opens the sound device (half a second on Windows): in the click, not in the first frame of the fight
  MP.spawn = +el('mpSpawn').value; MP.url = url; MP.match = null; loadModels(); msg.textContent = 'Подключаюсь…'; el('goPlay').disabled = true;
  let ws; try { ws = new WebSocket(gameUrl()); } catch (e) { msg.textContent = 'Неверный адрес сервера.'; el('goPlay').disabled = false; return; }
  MP.ws = ws; MP.started = false; MP.quiet = 0; MP.quietAt = performance.now(); MP.toldAt = 0; NET.reset();
  ws.onopen = () => { const s = takeNext(MP.spawn); ws.send(JSON.stringify({ t: 'join', dac: 1, net: 1, sid: pageId, name, char: el('mpChar').value || undefined, key: playerKey() || undefined, ...s })); };
  ws.binaryType = 'arraybuffer';
  ws.onmessage = e => { MP.quiet = 0; if (typeof e.data !== 'string') { netSample(e.data.byteLength, false); if (voice) voice.hear(e.data); return; } const t0 = REC.on ? performance.now() : 0; try { const m = JSON.parse(e.data); netSample(e.data.length, m.t === 'snap'); onMsg(m); } catch (err) { console.error(err); } if (t0) REC.told += performance.now() - t0; };   // REC: a record of the fight (frame-record.js)
  ws.onerror = () => { if (!MP.started) msg.textContent = 'Не удалось подключиться к ' + url; };
  ws.onclose = linkLost;
  setTimeout(() => { if (MP.ws === ws && !MP.started) { msg.textContent = 'Не удалось подключиться: сервер не отвечает.'; linkLost(); } }, JOIN_WAIT);
}
let uiReady = false;
function initUi() {   // the player fields: once, when the start card first needs them (or when the city is ready)
  if (uiReady) return; uiReady = true;
  const sel = el('mpSpawn'); sel.textContent = '';
  PLACES.forEach((p, i) => { const o = document.createElement('option'); o.value = i; o.textContent = p[0]; sel.append(o); });
  const r = document.createElement('option'); r.value = -1; r.textContent = 'Случайное место'; sel.append(r);
  const ch = el('mpChar'); ch.textContent = '';
  for (const key of CHAR_KEYS) { const o = document.createElement('option'); o.value = key; o.textContent = CHARS[key].name; ch.append(o); }
  try { const s = JSON.parse(localStorage.getItem('dpils.mp') || '{}'); if (s.name) el('mpName').value = s.name; if (s.spawn != null) sel.value = s.spawn; if (parseChar(s.char)) ch.value = s.char; } catch (e) {}
  const acc = account(); if (acc) el('mpName').value = acc.name;   // the account's nick belongs to its key on the server
  el('mpName').placeholder = 'Игрок' + (100 + Math.floor(Math.random() * 900));
  if (!el('mpName').value) el('mpName').value = el('mpName').placeholder;
  cityChoices(); el('mpRespawnAt').onchange = e => { MP.backPick = e.target.value; if (MP.dead) seekRespawn(); };
  sel.onchange = () => { if (!MP.on) seekNext(+sel.value); };
  el('goPlay').onclick = () => { MP.again = false; join(); }; el('stormLobby').onclick = leaveGame;
  for (const id of ['mpReport', 'stormReport']) el(id).onclick = () => {
    if (!MP.dead || MP.ws?.readyState !== 1) return;
    reportButtons('Отправка…', true);
    MP.ws.send(gamePacket({ t: 'report' }));
  };
  el('mpRespawn').onclick = respawn; el('mpSpecCam').onclick = e => { const b = e.target.closest('button[data-m]'); if (b) { b.blur(); specSet(+b.dataset.m); } }; specCamUi(); el('mpLeave').onclick = leaveGame;
  el('mpEndLobby').onclick = leaveGame; el('mpEndStay').onclick = () => endStay(true);
  window.addEventListener('keydown', e => { if (e.code === 'Escape' && !el('mpEnd').hidden) endStay(false); });
  el('bLeave').onclick = leaveGame;   // back to the lobby without reloading
  // the HUD chips and the weapon belt answer a click too — the touch screen takes the grenade, the med kit and the
  // weapon straight from them (src/game/mobile.js); the mouse keeps its keys and wheel, the click is a harmless extra
  el('mpSlots').addEventListener('click', e => { const d = e.target.closest('span'); if (!d || MP.dead) return; const s = [...el('mpSlots').children].indexOf(d); if (s >= 0 && s < MP.loadout.length) switchWeapon(MP.loadout[s]); });
  for (const k of NADE_KINDS) el(NADE_BOX[k]).addEventListener('click', () => { if (!MP.dead) nadePrep(k); });
  el('mpMedsBox').addEventListener('click', () => { if (!MP.dead) useMed(); });
  nmRows.forEach(r => r.addEventListener('click', () => { if (!MP.dead) nadePrep(r.dataset.kind); }));
}

/* ---------- input ---------- */
canvas.addEventListener('wheel', e => {
  if (!MP.on || MP.dead || atWheel()) return;
  if (NAIM.on) {   // a grenade in hand: the wheel goes through the grenade menu, not the weapons
    e.preventDefault();
    // one step per notch of a mouse wheel; a touchpad's stream of small deltas is summed and stepped at most every 150 ms
    const now = performance.now(), d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    if (now - nadeWheelAt > 250) nadeWheel = 0;
    nadeWheelAt = now; nadeWheel += d;
    if (Math.abs(nadeWheel) >= 40 && now - nadeStepAt > 150) { nadeStepAt = now; nadeCycle(Math.sign(nadeWheel)); nadeWheel = 0; }
    return;
  }
  if (MP.scope && MP.attach[MP.weapon] === 'optic' && !MP.reloadAt) {   // scoped through the 8×: the wheel changes the magnification (4×–8×), not the weapon
    e.preventDefault();
    const mag = Math.max(OPTIC_MIN, Math.min(OPTIC_MAX, MP.opticMag + (e.deltaY < 0 ? 1 : -1)));
    if (mag !== MP.opticMag) { kit(mag > MP.opticMag ? 'zoomIn' : 'zoomOut'); MP.opticMag = SET.opticMag = mag; save(); }   // remembered: the next aim comes up with it (Настройки → Оптика)
    return;
  }
  const s = Math.max(0, MP.loadout.indexOf(MP.weapon)); switchWeapon(MP.loadout[(s + (e.deltaY > 0 ? 1 : MP.loadout.length - 1)) % MP.loadout.length]);
}, { passive: false });
canvas.addEventListener('contextmenu', e => { if (MP.on) e.preventDefault(); });
canvas.addEventListener('mousedown', e => {
  if (MP.on && e.button === 2 && !P.swim && rideAim()) { if (NAIM.on) { stowNade(); return; } if (knifeOn()) { holdBlow('stab', performance.now()); knifeStep(performance.now()); return; } if (aimMode() && !MP.dead) MP.scope = SET.aimToggle ? !MP.scope : true; if (W().launcher && !MP.dead) MP.glAim = SET.aimToggle ? !MP.glAim : true; }   // right button: the sights of the gun in hand — its own or the mounted one (gunplay.mjs sightOf); held, or a click in and a click out (Настройки → Оптика). Pressed during a reload it brings them up when the gun is ready. The RG-6: the arc of its round (glAimTick)
  if (!MP.on || e.button !== 0) return;
  if (MP.dead) {   // the follow views: the click takes the next player; the free camera: it takes the mouse back
    if (MP.specMode === 2) { if (!STATE.touch && !STATE.locked && canvas.requestPointerLock) { try { const pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (err) {} } }
    else specNext(1);
    return;
  }
  if (NAIM.on) {   // the held left button (or the ОГОНЬ button of a phone) gathers the throw instead of firing
    if (STATE.locked || STATE.touch || STATE.pad) {
      if (!NAIM.charging) kit('windUp');
      NAIM.charging = true; NAIM.t0 = performance.now(); NAIM.power = 0; NAIM.full = false;
    }
    return;
  }
  if (knifeOn()) { holdBlow('slash', performance.now()); knifeStep(performance.now()); return; }
  MP.firing = true; if (!(STATE.locked || STATE.touch || STATE.pad) && !MP.dead) return; fire(performance.now());
});
window.addEventListener('mouseup', e => {
  if (e.button === 0) letBlow('slash'); else if (e.button === 2) letBlow('stab');
  if (e.button === 0) { MP.firing = false; if (NAIM.on && NAIM.charging) { NAIM.charging = false; if (document.hidden || ((STATE.touch || STATE.pad) && !document.hasFocus())) nadeCancel(); else throwNade(NAIM.power); } }   // the release throws with the gathered power; let go because the phone took the page away (mobile.js reset), it goes back into the pocket
  if (e.button === 2 && !SET.aimToggle) { MP.scope = false; MP.glAim = false; }
});
const SEATS = ['w1', 'w2', 'w3', 'w4', 'w5'];   // in a car: the wheel, then the passengers' seats (vehicles.js carSeat)
window.addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;   // typing in the chat box
  if (!MP.on || e.repeat) return;
  if (e.code === SET.keys.voice && voice) voice.press();
  else if (!MP.dead && (e.code === SET.keys.chat || e.code === SET.keys.teamChat || e.code === 'Enter')) { e.preventDefault(); nadeCancel(); openChat(e.code === SET.keys.teamChat && !!MP.clan); }
  else if (!MP.dead && e.code === SET.keys.use) carUse();   // a car of the garage, anybody's: in at its door, out of it (vehicles.js)
  else if (!MP.dead && e.code === SET.keys.carView) {
    if (driving()) carView();
    else { SET.thirdPerson = !SET.thirdPerson; save(); }
  }
  else if (!MP.dead && driving() && e.code === SET.keys.carSeat) carSeat();
  else if (!MP.dead && atWheel() && SEATS.some(k => SET.keys[k] === e.code)) carSeat(SEATS.findIndex(k => SET.keys[k] === e.code));   // at the wheel the keys of the guns choose the seat; a passenger has his guns on them
  else if (!MP.dead && atWheel() && e.code === SET.keys.dsc) carDsc();
  else if (!MP.dead && atWheel() && e.code === SET.keys.reload) carRescue();   // no gun to reload at the wheel: R sets the car free
  else if (!MP.dead && atWheel() && e.code === SET.keys.grenade) carHorn(true);   // nor a grenade to throw: G is the horn
  else if (!MP.dead && atWheel() && e.code !== SET.keys.inv && e.code !== SET.keys.med && e.code !== SET.keys.board) {}   // at the wheel the hands are on it: no gun, no grenade, no reload
  else if (MP.dead && MP.specMode !== 2 && (e.code === 'ArrowRight' || e.code === 'KeyE')) specNext(1);   // in the free camera E / Q are up / down
  else if (MP.dead && MP.specMode !== 2 && (e.code === 'ArrowLeft' || e.code === 'KeyQ')) specNext(-1);
  else if (MP.dead && e.code === 'KeyF') specCam();
  else if (e.code === SET.keys.inv) { if (!MP.dead) { nadeCancel(); toggleInv(); } }
  else if (e.code === SET.keys.med) useMed();
  else if (e.code === SET.keys.grenade) { closeInv(); nadeKey(); }
  else if (e.code === SET.keys.smoke) { closeInv(); nadePrep('smoke'); }
  else if (e.code === SET.keys.napalm) { closeInv(); nadePrep('napalm'); }
  else if (e.code === SET.keys.knife) { closeInv(); knifeKey(); }
  else if (e.code === SET.keys.light) { if (!MP.dead && !driving()) { torchSet(!torchOn()); kit('torch'); } }
  else if (e.code === SET.keys.reload) { closeInv(); nadeCancel(); reload(performance.now()); }
  else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { const t = performance.now(); if (MP.scope && aimMode() === 'dot' && !MP.dead && !MP.reloadAt && MP.zoom > 0.6 && !MP.dotBoostAt && t >= MP.dotBoostCd) { MP.dotBoostAt = t; kit('shoulder'); } }   // the red dot's brief extra zoom on Shift, only while aiming through it (a press starts one peek; holding does not extend it)
  else if (e.code === SET.keys.w1) switchWeapon(0); else if (e.code === SET.keys.w2) switchWeapon(1); else if (e.code === SET.keys.w3) switchWeapon(2); else if (e.code === SET.keys.w4) switchWeapon(3); else if (e.code === SET.keys.w5) switchWeapon(4); else if (e.code === SET.keys.w6) switchWeapon(5); else if (e.code === SET.keys.w7) switchWeapon(6); else if (e.code === SET.keys.w8) switchWeapon(7); else if (e.code === SET.keys.w9) switchWeapon(8);
  else if (e.code === SET.keys.board) { e.preventDefault(); el('mpBoard').hidden = false; drawBoard(); }
  else if ((e.code === 'Enter' || (e.code === 'Space' && MP.specMode !== 2)) && MP.dead) { e.preventDefault(); respawn(); }   // in the free camera Space is up, Enter respawns
});
window.addEventListener('blur', () => { carHorn(false); if (voice) voice.release(); });   // the release of a held key goes to another window: nobody stays on the air
// the page is put aside (src/core/away.js): nothing goes on by itself behind the player's back — the trigger, the grenade, the sight, the horn, the microphone
onAway(() => {
  if (!MP.on) return;
  nadeCancel(); MP.firing = false; letBlow(); carHorn(false); if (voice) voice.release(); el('mpBoard').hidden = true;
  if (!SET.aimToggle) { MP.scope = false; MP.glAim = false; }
});
onBack(() => { if (MP.on) { MP.pingT = 0; MP.quiet = Math.max(MP.quiet, QUIET - QUIET_BACK); } });
window.addEventListener('keyup', e => { if (e.code === SET.keys.grenade) carHorn(false); if (e.code === SET.keys.board) el('mpBoard').hidden = true; if (e.code === SET.keys.voice && voice) voice.release(); });

/* ---------- the crosshair ----------
   Four lines and a dot (a ring for the shotgun) whose gap follows the real angular spread of the shots, projected to
   screen pixels through the current field of view. The colour warns about the magazine: amber when it runs low or a
   reload is on, red when it is empty; a ring around the cross counts the reload down. */
const CROSS = [
  { gap: 5, len: 9, th: 2 },        // rifle
  { ring: true, gap: 12, th: 2 },   // shotgun: the ring is the pellet cone
  { gap: 12, len: 7, th: 1.5 },     // sniper, from the hip
  { gap: 4, len: 7, th: 2 },        // pistol
  { gap: 8, len: 10, th: 2.5 },   // machine gun
  { gap: 5, len: 9, th: 2 },        // M4A1
  { gap: 6, len: 9, th: 2.2 },      // SCAR-L
  { gap: 4.5, len: 8, th: 1.8 },    // AR-15
  { gap: 7, len: 8, th: 2.2 } ];    // RG-6
const crossEl = $('cross'), crossRe = crossEl.querySelector('.c-re circle');
const scopeMag = $('mpScopeMag'), dotHint = $('mpDotHint');   // the optic's magnification label, the red dot's Shift hint
const CROSS_KNIFE = { gap: 3, len: 4, th: 1.5 };   // no spread: a small mark of the middle
let crossGap = 6, crossKey = '';
/* the settings of the crosshair and the sights reach the fight at once: the crosshair is drawn afresh, the red dot and
   the reticle of the long scope take their colour, the 8× optic its magnification */
function applySights() {
  crossKey = '';
  const d = el('mpDot'); d.style.setProperty('--rd', SET.redCol); d.style.setProperty('--rd1', rgba(SET.redCol, 0.75)); d.style.setProperty('--rd2', rgba(SET.redCol, 0.28)); d.style.setProperty('--rds', SET.redSize + 'px');
  const sc = el('mpScope'); sc.dataset.ret = SET.scopeRet; sc.classList.toggle('nobdc', !SET.scopeBdc);
  MP.opticMag = Math.round(SET.opticMag);
  if (!SET.crossHit) el('mpHit').hidden = true;
  medsBadge();
}
onChange(applySights); applySights();
function crossTick(dt, now) {
  const kn = knifeOn(), cfg = kn ? CROSS_KNIFE : CROSS[MP.weapon], w = W();
  const show = !MP.dead && MP.zoom <= 0.5;
  const vis = show ? '' : 'hidden'; if (crossEl.style.visibility !== vis) crossEl.style.visibility = vis;
  if (show && crossEl.hidden) crossEl.hidden = false;   // whatever hid it (a lock release), the fight crosshair comes back
  if (!show) return;
  const K = window.innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));   // screen pixels per radian at this fov (not canvas.clientHeight: read here, after the HUD was written, it laid the whole page out once more every frame)
  const target = Math.min(80, (cfg.ring ? Math.max(10, spreadNow() * K) : Math.min(70, cfg.gap * SET.crossGap + (SET.crossDyn && !kn ? spreadNow() * K : 0))) + (cfg.ring || SET.crossDyn ? hurtBloom : 0));   // a hit on you blooms the crosshair too (a still one stays still)
  crossGap += (target - crossGap) * Math.min(1, dt * 14);
  hurtBloom *= Math.exp(-dt * 5); if (hurtBloom < 0.1) hurtBloom = 0;
  const mag = MP.ammo[MP.weapon];
  const col = NAIM.on || kn || !SET.crossAmmo ? SET.crossCol : MP.reloadAt ? '#ffc24d' : mag === 0 ? '#ff5a4d' : mag <= w.mag * 0.25 ? '#ffc24d' : SET.crossCol;   // the player's own colour while the grenade is aimed (the arcs round it tell the mode)
  const g = Math.round(crossGap * 2) / 2, key = (kn ? 'k' : MP.weapon) + '|' + g + '|' + col;
  if (key !== crossKey) { crossKey = key; crossLook(crossEl, cfg, g, col); }   // the shape, the lines and the outline of Настройки → Прицел
  if (MP.reloadAt && SET.crossReload) { const p = Math.min(1, (now - MP.reloadAt) / MP.reloadMs); crossRe.style.strokeDashoffset = (106.81 * (1 - p)).toFixed(1); crossEl.classList.add('reloading'); }
  else if (crossEl.classList.contains('reloading')) crossEl.classList.remove('reloading');
}

// the clink of a grenade touching down, heard from where you stand (the page flies its own copy, so every touch is known
// without a message): the impact speed and the distance set the volume, the side and the delay of the sound
onNadeBounce((p, b) => {
  if (!MP.on || MP.dead) return;
  const d = Math.hypot(p[0] - P.x, p[2] - P.z); if (d > 50) return;
  const s = spot(p[0], p[1], p[2]), vol = Math.min(1, b.sp / 12) * (1 - d / 50);
  if (b.kind === 'water') { try { splashSound(ac(), actx.master, Math.min(1, b.sp / 14) * (1 - d / 50), d, s.pan); } catch (e) {} return; }   // the plunge: always synthesised
  let real = false; try { real = nadeBounce(ac(), actx.master, b.kind, vol, d, s.pan, b.mat); } catch (e) {}
  if (!real) tone(1100, 650, 0.05, 0.16 * vol, 'triangle');
});
// the ring of a spent case touching down: the impact speed sets the volume, the distance dulls it; a burst of cases
// does not stack into a roar — one clink at a time, at most about fourteen a second
let shellSndT = 0;
onShellBounce((p, sp, kind) => {
  if (!MP.on || MP.dead) return;
  const now = performance.now(); if (now - shellSndT < 70) return;
  const d = Math.hypot(p[0] - P.x, p[2] - P.z); if (d > 28) return;
  shellSndT = now;
  const s = spot(p[0], p[1], p[2]);
  try { shellTink(ac(), actx.master, Math.min(0.22, 0.05 + sp * 0.04) * (1 - d / 28), s.d, s.pan, kind !== 'ground'); } catch (e) {}
});
// a bullet through profiled sheet or boards (impacts.js fencePass): a lighter knock of that material where it passed
onFencePass((x, y, z, mat) => {
  if (!MP.on) return;
  const s = spot(x, y, z); if (s.d > 45) return;
  try { hitSound(ac(), actx.master, 'wall', 0.4 * 4 / (4 + s.d) * (1 - s.d / 45), s.d, s.pan, FENCE_SND[mat] || 'wood'); } catch (e) {}
});
// a bullet thrown off a hard face (impacts.js): the whine of it going away
onRico((x, y, z) => {
  if (!MP.on) return;
  const s = spot(x, y, z); if (s.d > 90) return;
  try { ricoSound(ac(), actx.master, 0.5 * 12 / (12 + s.d) * (1 - s.d / 90), s.d, s.pan); } catch (e) {}
});
// a window struck (glass.js): the snap of a hole, the crash of the pane, and the tinkle of its pieces landing — a few at a time
let glassSndT = 0;
onGlass((kind, p, k) => {
  if (!MP.on || MP.dead) return;
  const far = kind === 'break' ? 140 : kind === 'crack' ? 90 : 25; if (Math.hypot(p[0] - P.x, p[2] - P.z) > far) return;
  const s = spot(p[0], p[1], p[2]), v = Math.max(0, 1 - s.d / far) * 20 / (20 + s.d);
  if (kind !== 'tink') { try { glassSound(ac(), actx.master, kind === 'crack' ? 'crack' : k > 1.2 ? 'blast' : 'break', (kind === 'crack' ? 0.5 : 0.75) * Math.min(1.3, k) * v, s.d, s.pan); } catch (e) {} return; }
  const now = performance.now(); if (now - glassSndT < 45) return; glassSndT = now;
  try { glassSound(ac(), actx.master, 'tink', 0.22 * k * v, s.d, s.pan); } catch (e) {}
});
// the bodies the flying grenade (and the aim arc) bounces off, as the server sees them: the living players, the thrower
// left out (one's own body does not stop one's own grenade); the arc of the aimed throw leaves your own body out too
setNadeBodies(n => {
  const out = [], car = n && (carSeatOf(n.preview ? MP.id : n.by) || [])[0];   // thrown out of a car, it does not touch those who sit in it
  for (const r of remotes.values()) {
    if (r.fallT || !r.buf.length || (n && n.by === r.id) || (car && (carSeatOf(r.id) || [])[0] === car)) continue;
    const b = r.buf[r.buf.length - 1];
    out.push({ x: b.x, y: b.y, z: b.z, eye: b.h || 1.7 });
  }
  if (!MP.dead && !(n && (n.preview || n.by === MP.id)) && !(car && (carSelf() || [])[0] === car)) out.push({ x: P.x, y: P.y, z: P.z, eye: P.eye });
  return out;
});
// the danger indicator: a live enemy grenade near you is marked on the screen, or at its edge with a pointer when it is
// off to the side or behind; it pulses faster as the fuse runs out, so you know to move before it goes off
const NW = new THREE.Vector3();
function nadeWarnTick() {
  const w = el('nadeWarn');
  let best = null, bd = 1e9;
  for (const n of liveNades()) {
    if (n.by === MP.id || n.kind === 'smoke' || n.kind === 'gl' || (n.wet && n.kind === 'nade')) continue;   // gl: the RG-6's round is there before any warning could help   // the smoke is cover, not a threat; a frag under water hurts nobody
    const r = remotes.get(n.by); if (r && isMate(r)) continue;   // the own team's grenades spare us
    const d = Math.hypot(n.p[0] - P.x, n.p[1] - P.y, n.p[2] - P.z);
    if (d < 12 && d < bd) { bd = d; best = n; }
  }
  if (!best || MP.dead) { hide(w); return; }
  hide(w, false); w.dataset.kind = best.kind || 'nade';
  const fuse = best.kind === 'nade' ? 2.5 : 2, left = Math.max(0, fuse - best.age), pulse = 0.55 + 0.45 * Math.sin(performance.now() / 1000 * (6 + (fuse - left) * 7));
  w.style.opacity = ((0.4 + 0.6 * (1 - bd / 12)) * pulse).toFixed(2);
  NW.set(best.p[0], best.p[1], best.p[2]).project(camera);
  const W = innerWidth, H = innerHeight, m = 52, cx = W / 2, cy = H / 2;
  let x = (NW.x * 0.5 + 0.5) * W, y = (-NW.y * 0.5 + 0.5) * H;
  const behind = NW.z > 1; if (behind) { x = W - x; y = H - y; }
  const on = !behind && x > m && x < W - m && y > m && y < H - m;
  if (!on) {
    const ang = Math.atan2(y - cy, x - cx), hw = cx - m, hh = cy - m;
    const t = Math.min(hw / Math.max(1e-6, Math.abs(Math.cos(ang))), hh / Math.max(1e-6, Math.abs(Math.sin(ang))));
    x = cx + Math.cos(ang) * t; y = cy + Math.sin(ang) * t;
    w.dataset.edge = '1'; w.style.setProperty('--ang', ang + 'rad');
  } else w.dataset.edge = '0';
  w.style.left = x + 'px'; w.style.top = y + 'px';
}

// the mounted 8× optic: the wheel changes its magnification while scoped (4×–8×). The red dot's Shift peek is a brief
// extra zoom (~3×) that ends on its own, then a short cooldown before the next press — it cannot be held indefinitely.
const OPTIC_MIN = 4, OPTIC_MAX = 8, DOT_BOOST_MS = 1300, DOT_BOOST_CD = 700, DOT_BOOST_FOV = 26, IRON_FOV = 54, ACOG_MAG = 3;
// the stride broken by a hit: for a third of a second, a leg for longer and more (P.speedMul)
const handsTold = () => (driving() ? 0 : torchFlag()) || undefined;   // f of the 'state': what is in the hands beside the weapon (server/combat.mjs handFlags)
const slowed = { at: 0, leg: false };
function slowedK(now) { const t = (now - slowed.at) / (slowed.leg ? 1100 : 380); return !slowed.at || t >= 1 ? 1 : 1 - (slowed.leg ? 0.5 : 0.3) * (1 - t * t); }
// Leave space for the corners of the near plane (loop.js). Thin fences and
// interior partitions can fall between two samples of the building footprint.
const foot = {}, CLEARANCE = 0.26;
function cameraBlocked(x, y, z) {
  const floor = groundH(x, z, y), deck = walkLift(x, z);
  if (y < floor + CLEARANCE || (deck > floor + 2.5 && deck > P.y + 0.6 && y > deck - 1.85)) return true;
  if (y > P.y && y + CLEARANCE > headroom(x, z, P.y - 0.35)) return true;
  const b = buildingAt(x, z, y);
  if (b && y < (b.y ?? floor + (b.top || 12))) return true;
  let wall = false;
  COL.near(x, z, CLEARANCE, id => {
    if (COL.s[id * 6 + 5] !== POLE_DOWN && y - CLEARANCE < wallTop(id) && y + CLEARANCE > wallBottom(id)) wall = true;
  });
  return wall;
}
function footView(dt, grenade) {
  const outside = SET.thirdPerson && STATE.started && !MP.dead && !P.fly && !driving() && !P.swim && hasChar('soldier');
  const sights = MP.zoom || MP.scope || MP.glAim || grenade;
  // Carry the point under the reticle into first-person sights. Undo only
  // this change on lowering the gun, preserving the player's mouse movement.
  if (!outside) foot.sights = null;
  else if (sights && MP.footCam?.aim) {
    foot.sights = { yaw: foot.deltaYaw, pitch: foot.deltaPitch };
    P.yaw += foot.sights.yaw; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch + foot.sights.pitch));
    recoil.lastP = null;
  } else if (!sights && foot.sights) {
    P.yaw -= foot.sights.yaw; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - foot.sights.pitch));
    foot.sights = null; recoil.lastP = null;
  }
  if (!outside || sights) {
    foot.distance = undefined; foot.outside = false; foot.gun = null;
    foot.aim = null;
    return null;
  }
  const view = followFoot(foot, P, dt, SET, cameraBlocked, carPath);
  if (!view) foot.aim = null;
  return view;
}

/* ---------- every frame ---------- */
function mpTick(dt) {
  if (!MP.on) return;
  const now = performance.now(), t = NET.view(now);   // t: the moment of the fight on the screen, by the server's clock
  if (voice) voice.update(); ambTick(dt, camera.matrixWorld.elements, TX.solid, stormOn() ? stormState.disp : null); statEvent('tick', { dt }); if (stormState.on) stormTick(dt, now); edgeTick(now, tone, MP.dead);
  reloadTick(now); recoilTick(dt, now); swayTick(dt); MP.supp = Math.max(0, MP.supp - dt / 2.4);
  P.steady = MP.scope && !MP.dead && !MP.reloadAt && !!aimMode();   // the sights are coming up or at the eye: no sprint (player.js step)
  { const dim = $('mpSupp'), k = MP.supp > 0.04 && !MP.dead ? MP.supp : 0; if (dim.hidden === k > 0) dim.hidden = !k; if (k) dim.style.opacity = (0.85 * k).toFixed(2); }
  P.speedMul = holySpeedMul() * (knifeOn() ? 1 : 1 - (1 - GUN[MP.weapon].walk) * MP.zoom) * slowedK(now);   // slower over the sights and for a moment after a hit; the Lutheran bell hastens the holding side (the server judges the same speed)
  if (MP.arena && !MP.dead) { const A = MP.arena, dx = P.x - A.cx, dz = P.z - A.cz, d = Math.hypot(dx, dz); if (d > A.r - 1) { P.x = A.cx + dx / d * (A.r - 1); P.z = A.cz + dz / d * (A.r - 1); edgeNotice(); } }   // the edge of the arena
  if ((MP.fpsT = (MP.fpsT || 0) - dt) <= 0) { MP.fpsT = 1; updatePanel(); }
  el('mpReloadFill').style.width = (MP.reloadAt ? Math.min(1, (now - MP.reloadAt) / MP.reloadMs) * 100 : 0).toFixed(1) + '%';   // the reload bar under the rounds, every frame (the crosshair ring keeps its own)
  invTick(now);   // the reload bar of the inventory panel, if it is open
  if (!MP.dead && MP.started) {
    // Watch the panels themselves, including taps, Escape and the close buttons.
    const pack = invOpen(), map = !big.hidden;
    if (packOpen !== pack) { packOpen = pack; kit(pack ? 'unzip' : 'zip'); }
    if (mapOpen !== map) { mapOpen = map; kit(map ? 'unfold' : 'fold'); }
  }
  if (!el('mpBurn').hidden && now - MP.burnAt > 700) el('mpBurn').hidden = true;   // the orange edge of the burn fades once out of the fire
  el('mpSlots').classList.toggle('show', now < slotsT);   // the belt of weapons: shown by a switch or the wheel, hidden once the choice settles
  const nv = nadeView(now);   // the arms with the grenade, or null
  const stowed = nv || P.swim || driving();
  if (knifeOn()) { if (stowed) takeKnife(now); else knifeStep(now); }   // out of the hands it is drawn anew
  const kv = stowed ? null : knifeView(MP.weapon, now);   // the arms with the knife, or null
  // the sights: the gun comes up to the eye (viewmodel.js) and the picture closes in. The mounted 8× optic zooms by its magnification
  // (the wheel changes it, 4×–8×); the red dot holds ~1.5× and Shift gives it a brief extra peek (~3×) that fades back.
  { const mode = aimMode(), G = GUN[MP.weapon] || GUN[3], red = mode === 'dot', far = !!mode && farSight(mode), long = mode === 'scope';
    const want = MP.scope && mode && !MP.dead && !MP.reloadAt && now >= MP.drawT ? 1 : 0;
    if (want && MP.zoom === 0 && dt > 0) kit('shoulder');
    if (!want && MP.zoom === 1 && dt > 0 && !MP.dead && !MP.reloadAt && !nv && !P.swim && armed() && now >= MP.drawT) kit('lower');
    MP.zoom = want ? Math.min(1, MP.zoom + dt * 1000 / G.raise) : Math.max(0, MP.zoom - dt * 1000 / (G.raise * 0.75));   // a heavy gun comes up slower (gunplay.mjs raise)
    const dotAim = red && want === 1;
    if (!dotAim) MP.dotBoostAt = 0;
    if (MP.dotBoostAt && now - MP.dotBoostAt >= DOT_BOOST_MS) { MP.dotBoostAt = 0; MP.dotBoostCd = now + DOT_BOOST_CD; }   // the peek ends on its own, then a cooldown before the next press
    const boostWant = dotAim && MP.dotBoostAt ? 1 : 0;
    MP.dotBoost += (boostWant - MP.dotBoost) * Math.min(1, dt * (boostWant ? 16 : 10)); if (Math.abs(MP.dotBoost - boostWant) < 0.01) MP.dotBoost = boostWant;
    const mag = x => 2 * Math.atan(Math.tan(SET.fov * Math.PI / 360) / x) * 180 / Math.PI;   // the field of view of a true optical magnification x
    const own = long && !MP.attach[MP.weapon];   // the СВД's own scope, ~3.5×; the mounted 8× goes by the wheel
    const fovT = red ? 50 - (50 - DOT_BOOST_FOV) * MP.dotBoost : mode === 'iron' ? Math.min(SET.fov, IRON_FOV) : mode === 'acog' ? mag(ACOG_MAG) : own ? 20 : mag(MP.opticMag);
    const e = MP.zoom * MP.zoom * (3 - 2 * MP.zoom), fov = SET.fov - (SET.fov - fovT) * e; if (Math.abs(camera.fov - fov) > 0.05 || (camera.fov !== fov && (e === 0 || e === 1))) { camera.fov = fov; camera.updateProjectionMatrix(); }
    STATE.aimK = 1 + (SET.adsSens - 1) * MP.zoom;   // the mouse while aiming (input.js look), on top of the slowing by the zoom
    const dot = red && MP.zoom > 0.85, scoped = far && MP.zoom > 0.8;   // the gun has come to the eye: the dot lights in its window, the picture of the scope takes the screen
    if (el('mpDot').hidden === dot) el('mpDot').hidden = !dot;   // the red dot of the collimator; the crosshair hides itself in crossTick
    if (el('mpScope').hidden === scoped) el('mpScope').hidden = !scoped;
    if (scoped) { scopeBdc(fov); const lbl = own ? '' : (long ? MP.opticMag : ACOG_MAG) + '×'; scopeMag.hidden = !lbl; if (scopeMag.textContent !== lbl) scopeMag.textContent = lbl; }
    if (dot) { dotHint.hidden = !!MP.dotBoostAt; dotHint.classList.toggle('cd', !MP.dotBoostAt && now < MP.dotBoostCd); }   // the hint dims while the peek recharges
    gun.visible = !MP.dead && !nv && armed() && !P.swim && !scoped; }   // the grenade in hand (and the throw) replaces the gun; the picture of a long sight hides the arms
  if (P.swim && !swimSaid) { swimSaid = true; feed('Вы плывёте: оружие убрано, ' + (PAD.on ? padKey('run') : 'Shift') + ' — быстрее. На берег — где он пологий, на набережную — по ступеням', 'sys'); }   // once a game
  if (P.swim && (NAIM.on || MP.scope || MP.glAim)) { if (NAIM.on) nadeCancel(); MP.scope = false; MP.glAim = false; }   // into the water: the grenade put away, the sight down
  if (!armed() && (NAIM.on || MP.scope || MP.glAim)) { if (NAIM.on) nadeCancel(); MP.scope = false; MP.glAim = false; }   // a passenger looks at the car from outside: no sight, no grenade there
  carTick(dt); tickNades(dt); zoneSoundTick(); roomTick(now); nadeWarnTick(); tickItems(dt, now); cargoTick(dt); holyTick(dt); siegeTick(dt); dronesTick(dt); spectate(dt, now); nadeAimTick(now); glAimTick(); nadeHandTick(nv);
  if (P.landH > 0) { const h = P.landH; P.landH = 0; if (h > FALL.safe && !MP.dead && MP.ws.readyState === 1) MP.ws.send(gamePacket({ t: 'fall', h: +h.toFixed(2) })); }   // a hard landing: the height goes to the server, which owns the damage
  MP.burst = Math.max(0, MP.burst - dt * DECAY); heatTick(dt, now); crossTick(dt, now); autoHealTick(now);
  { const pk = Math.exp(-dt * 8); punch.p *= pk; punch.y *= pk; punch.r *= pk; if (punch.p < 1e-4) punch.p = 0; if (Math.abs(punch.y) < 1e-4) punch.y = 0; if (Math.abs(punch.r) < 1e-4) punch.r = 0; }   // the aim punch springs back
  if ((MP.pingT -= dt) <= 0 && MP.ws.readyState === 1) { MP.pingT = MP.rtts.length < 5 ? 0.5 : 2; MP.ws.send(gamePacket({ t: 'ping', c: performance.now(), rtt: MP.rtt })); }   // the first five come fast, to fill the window
  MP.quiet += Math.min(0.25, (now - MP.quietAt) / 1000); MP.quietAt = now; if (MP.quiet > QUIET && MP.ws.readyState === 1) { linkLost(); return; }
  if (MP.firing && W().auto) fire(now);
  if (MP.dead) {   // the respawn button: the seconds left while it fills, then the key (in the free camera Space flies up: Enter)
    const left = Math.max(0, (RULES.respawnMs - now + MP.deadAt) / 1000), k = left > 0 ? Math.ceil(left) : PAD.on ? padName(padOk()) : MP.specMode === 2 ? 'Enter' : 'Пробел';
    if (MP.rsKey !== k) { MP.rsKey = k; el('mpRespawn').disabled = left > 0; el('mpRespawnN').textContent = left > 0 ? k : ''; el('mpRespawnK').textContent = left > 0 ? '' : k; }
  }
  else if ((MP.sendT -= dt) <= dt / 2 && MP.ws.readyState === 1) {
    const { yaw, pitch } = MP.footCam?.aim ?? P;
    MP.sendT = 0.05; MP.toldAt = now;
    MP.ws.send(gamePacket({ t: 'state', n: Math.round(now), s: NET.count, ads: MP.zoom > 0.9, x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3), h: +P.eye.toFixed(2), w: MP.weapon, f: handsTold(), c: carState() }));
  }   // the frame nearest to 50 ms; n: when it was made, by this page's clock (server/even.mjs); c: the car at the wheel (vehicles.js)
  torchBegin(dt, !MP.dead && !driving(), vmSpeed);
  let nb = 0;   // the living bodies, for the napalm's fire to catch (nades.js burnBodies)
  const PPR = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)), far = (r, p) => r.av.setFar(farLevel(PPR / Math.max(0.1, camera.position.distanceTo(p)), r.av.far));   // pixels a radian: how large a metre of the figure is on the screen
  for (const r of remotes.values()) {
    const g = r.group;
    g.userData.puddleSeat = null;
    // The carrier's light has to show when a building hides the figure (src/render/out-of-view.js).
    g.userData.round = r.markBeam ? undefined : r.fallT ? 30 : 2;
    if (r.fallT) {   // the killed fall by physics (ragdoll.js) and lie for three seconds
      const age = now - r.fallT; if (age > 3000) { r.fallT = 0; g.visible = false; g.rotation.order = 'XYZ'; g.rotation.set(0, 0, 0); r.buf.length = 0; continue; }
      if (r.av) { const c = r.corpse; g.visible = true; g.scale.y = 1; g.rotation.set(0, c.yaw, 0); g.position.set(c.x, c.y - (c.h || 1.7), c.z); far(r, g.position); r.av.update(dt, { speed: 0, air: false, dead: true, bare: c.bare, fall: c.fall, vel: c.vel }); continue; }
      const c = r.corpse, k = Math.min(1, age / 350); g.visible = true; g.scale.y = 1;   // the simple figure topples towards the blow, not always backwards
      g.position.set(c.x, c.y - (c.h || 1.7) + 0.18 * k, c.z);
      g.rotation.order = 'YXZ'; g.rotation.y = c.fall ? Math.atan2(c.fall.x, c.fall.z) : c.yaw + Math.PI; g.rotation.x = 1.5 * k * (2 - k); g.rotation.z = (c.fall ? c.fall.roll : 0) * k; continue;
    }
    if (r.fit) rebuildAvatar(r);   // its own figure is ready (wardrobe.js); not while it lies dead: it would fall again
    const p = pose(r, t);
    if (r.reloadSound) otherReload(r, p, now);
    if (!p) { g.visible = false; r.sx = undefined; continue; }
    const inCar = carSeatOf(r.id);
    if (inCar) {   // in a car: the figure sits in it (car-crew.js); the figure of boxes is not drawn there
      r.sx = undefined;
      const [c, i] = inCar;
      if (!r.av || !c.g.visible || (MP.dead && MP.specMode === 0 && r.id === MP.spec)) { g.visible = false; continue; }
      g.userData.puddleSeat = c.g;   // the glass, body and crew share a depth buffer in the water
      const fk = flinchK(now, r.flinchT); seatGroup(g, c, i); far(r, p); if (r.gunW !== p.w) { r.gunW = p.w; r.av.setGun(p.w); }
      seatPose(r.av, g, c, i, dt, { yaw: p.yaw, pitch: p.pitch, shotAt: r.shotAt, throwAt: r.throwAt, flinch: fk ? { k: fk, zone: r.flinchZone, side: (r.flinchDX || 0) * Math.cos(p.yaw) - (r.flinchDZ || 0) * Math.sin(p.yaw) } : null });
      continue;
    }
    if (p.f & F_LIGHT) torchOf(p, MP.dead && MP.specMode === 0 && r.id === MP.spec);
    if (r.bot) transitBot(r.id, p, now);   // a tram, a bus or a train in its way (also the bot watched through its eyes, left out of BODIES)
    const moved = remoteSteps(r, p, now);
    const fk = flinchK(now, r.flinchT), side = fk ? (r.flinchDX || 0) * Math.cos(p.yaw) - (r.flinchDZ || 0) * Math.sin(p.yaw) : 0;   // the body jolts away from the bullet's path
    const cl = r.climb, cv = cl ? Math.abs(r.vy || 0) : 0;   // on a fire ladder: facing the wall, the legs stepping as fast as he climbs (src/buildings/ladders.js)
    // the group into its place first, the pose after it: the bones are worked out there once, and the render takes them as they are (bones.js)
    g.visible = true; g.position.set(p.x, p.y - p.h - 0.05 * fk * (r.flinchZone === 2 ? 1 : 0.3), p.z); g.scale.y = r.av ? 1 : p.h / 1.7;   // the model crouches by its pose (avatar.js), only the simple figure is squashed
    g.rotation.y = cl ? Math.atan2(cl.nx, cl.nz) : p.yaw; g.rotation.x = 0.075 * fk * (r.flinchZone === 1 ? 1.35 : r.flinchZone === 2 ? 0.55 : 1); g.rotation.z = -side * 0.07 * fk;   // the flinch: the torso snaps back, a leg hit buckles the knees
    if (r.av) { far(r, p); if (r.gunW !== p.w) { r.gunW = p.w; r.av.setGun(p.w); } r.av.update(dt, { unseen: unseen(g), speed: cl ? cv : r.speed || 0, vx: cl ? -cl.nx * cv : r.vx || 0, vz: cl ? -cl.nz * cv : r.vz || 0, yaw: cl ? Math.atan2(cl.nx, cl.nz) : p.yaw, pitch: p.pitch, h: p.h, air: !!r.air, vy: r.vy || 0, dead: false, knife: knifeSeen(r, p.w, now), shotAt: r.shotAt || 0, throwAt: r.throwAt || 0, flinch: fk ? { k: fk, zone: r.flinchZone, side } : null, lod: Math.hypot(p.x - P.x, p.z - P.z) > 70 }); }
    if (moved != null) streetStep(r.boots, p, r.vx, r.vz, moved, r.speed > 8, p.h < 1.5, r.landing, r.av, now, r);
    g.userData.head.rotation.x = p.pitch; g.userData.arm.rotation.x = p.pitch * 0.6;
    if (!r.av && r.figHead) r.figHead.rotation.x = p.pitch - 0.35 * fk;   // the simple figure's head snaps back too
    if (MP.dead && MP.specMode === 0 && r.id === MP.spec) g.visible = false;   // the first-person spectate: the watched body must not cover the eye
    else { const b = BODIES[nb] || (BODIES[nb] = { id: 0, x: 0, y: 0, z: 0, h: 1.7 }); b.id = r.id; b.x = p.x; b.y = p.y - p.h; b.z = p.z; b.h = p.h; nb++; }
  }
  torchEnd();
  BODIES.length = nb; burnBodies(BODIES, dt, sparedBy); transitSelf(now);
  tickFx(dt);
  MP.footCam = footView(dt, nv);
  if (MP.footCam) gun.visible = false;
  MP.kick = Math.max(0, MP.kick - dt * 9); gun.position.z = -0.45 + MP.kick * 0.05; gun.rotation.x = MP.kick * 0.06; gun.rotation.z = punch.r * 1.6;   // the gun tilts with the flinch of the view
  if (MP.reloadAt) gun.rotation.x = -0.5 * Math.sin(Math.min(1, (now - MP.reloadAt) / MP.reloadMs) * Math.PI);
  if (vm) {   // the arms with the weapon in hand: your speed over the ground chooses the clip of the steps; the reload follows its progress
    vmSpeed += (Math.hypot(P.x - vmX, P.z - vmZ) / Math.max(dt, 1e-3) - vmSpeed) * Math.min(1, dt * 8); vmX = P.x; vmZ = P.z; if (vmSpeed > 40 || driving()) vmSpeed = 0;
    vm.update(dt, { show: gun.visible && (knifeOn() ? !!kv : vm.has(MP.weapon)), nade: nv, knife: MP.footCam ? null : kv, speed: vmSpeed, reload: reloadClip(now), yaw: P.yaw, pitch: P.pitch, kick: MP.kick, climb: P.vault ? 1 : 0, ads: MP.zoom });
  }
  flashLit(dt);
  if (hitT && now - hitT > hitDur) { hitT = 0; el('mpHit').hidden = true; }
  if (hurtT) { const ha = now - hurtT; if (ha > 600) { hurtT = 0; el('mpHurt').hidden = true; } else el('mpHurt').style.opacity = (hurtAmp * (1 - ha / 600)).toFixed(3); }   // the red vignette flares, then fades
}
// a barrel fired hot smokes on after the burst: thin wisps from the muzzle while the gun hangs still in the hands
let heatT = 0;
function heatTick(dt, now) {
  MP.heat = Math.max(0, MP.heat - dt * 0.22);
  if (MP.heat < 0.45 || now - MP.lastShot < 120 || !gun.visible || knifeOn() || (heatT -= dt) > 0) return;
  heatT = 0.09; ownMuzzle(MV);
  muzzleSmoke(MV.x, MV.y, MV.z, null, Math.min(1, MP.heat));
}
/* ---------- the BDC ladder of the long scope ----------
   The three lower marks are holdover hashes calibrated against the bullet's real fall (BULLET_G, the weapon's vel):
   half, three quarters and the full range of the weapon in hand. The holdover angle at L metres is drop(L)/L radians;
   the view maps the vertical fov onto the screen height, so the hash sits drop(L)/L · (h/2)/tan(fov/2) pixels below the
   centre. The end hashes carry their distance in metres (200 and 400 for the sniper); aim with the hash on the target.
   Recomputed only when the weapon, the zoom or the window changes. */
let bdcKey = '';
function scopeBdc(fov) {
  const w = MP.weapon, vel = WSRV[w].vel || 560, range = WSRV[w].range;
  const key = w + ':' + fov.toFixed(2) + ':' + window.innerHeight;
  if (key === bdcKey) return; bdcKey = key;
  const pxPerRad = (window.innerHeight / 2) / Math.tan(fov * Math.PI / 360);
  el('mpScope').classList.toggle('tight', bulletDrop(range, vel, WSRV[w].drag || 0) / range * pxPerRad < 26);   // a flat shot over a short range: the marks would lie on the cross
  const marks = el('mpScope').querySelectorAll('s.b1, s.b2, s.b3');
  [0.5, 0.75, 1].forEach((k, i) => {
    const L = range * k, px = bulletDrop(L, vel, WSRV[w].drag || 0) / L * pxPerRad;
    marks[i].style.top = 'calc(50% + ' + px.toFixed(1) + 'px)';
    marks[i].dataset.m = String(Math.round(L));
  });
}
const V = new THREE.Vector3(), BLAST_AT = new THREE.Vector3(), BLAST_COL = new THREE.Color();
// the light of the flashes: at the muzzle in your hands while your flash shines, else at the shot of someone near; a grenade's
// blast outshines both for a few tenths of a second (white, then the orange flicker of its fire) and reaches farther
function flashLit(dt) {
  const own = Math.max(fpFlash ? fpFlash.tick(dt) : 0, vm ? vm.glow : 0);
  near.t += dt; const other = near.pow * Math.max(0, 1 - near.t / 0.06) ** 2;
  const boom = blastGlow(BLAST_AT, BLAST_COL);
  if (boom > 4.5 * Math.max(own, other)) { flashLight.position.copy(BLAST_AT); flashLight.color.copy(BLAST_COL); flashLight.distance = 45; flashLight.intensity = boom; return; }
  flashLight.color.setHex(0xffb868); flashLight.distance = 22;
  gun.updateWorldMatrix(true, false);
  if (own >= other) { if (own > 0) { ownMuzzle(MV); const L = gun.worldToLocal(flashLight.position.copy(MV)); L.z -= 0.8; gun.localToWorld(L); } }   // a little ahead of the muzzle (along the gun): it lights the street and tints the hands, it does not burn them white
  else flashLight.position.set(near.x, near.y, near.z);
  flashLight.intensity = 4.5 * Math.max(own, other);
}
// ---------- footsteps ----------
let noise = null;
function stepAt(at) {
  if (!at) return 'concrete';
  const b = buildingAt(at.x, at.z, null, true);
  if (b) return floorSurface(b.wh, at.x, at.y, at.z);
  return hardGround(at.x, at.z) ? 'concrete' : 'grass';
}
function footstep(vol, pan, low, at, run = false, d = 0, behind = 0, rear = 0) {   // at: whose step, for the broken glass under it (glass.js)
  try {
    ac();
    const glass = at ? glassUnder(at.x, at.y, at.z) : 0; if (glass > 0) glassSound(actx, actx.master, 'step', vol * (2.5 + 3.5 * glass), d, pan, behind);
    const surf = stepAt(at);
    if (stepSound(actx, actx.master, surf, vol * 2, pan, low, run, d, behind, rear)) return;
    if (!noise) { const n = Math.floor(actx.sampleRate * 0.09); noise = actx.createBuffer(1, n, actx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(), p = actx.createStereoPanner();
    s.buffer = noise; s.playbackRate.value = (low ? 0.55 : 0.85) + Math.random() * 0.3; f.type = 'lowpass'; f.frequency.value = (behind ? 430 : surf === 'grass' ? 850 : 2300) * (0.85 + Math.random() * 0.3) * (low ? 0.6 : 1); g.gain.value = vol; p.pan.value = Math.max(-1, Math.min(1, pan));
    s.connect(f); f.connect(g); g.connect(p); p.connect(actx.master); s.start();
  } catch (e) {}
}
let street;
function splashStreet() {
  return {
    ground: (x, z, y) => buildingAt(x, z, null, true) ? -Infinity : wheelGround(x, z, y),
    pool: puddleUnder, paved: streetPaved, ripple: bootRipple, shotRipple, stir, spray: wheelSpray, blot: wetBlot, print: wetPrint, calm: reduceMotion, reach: REACH
  };
}
// Every pellet displaces water. Only the ones with a sound callback play
// the muted tap on the road under it and the splash.
function puddleImpact(hit, dir, speed, pellet, audible) {
  if (!STREET_ON || !GFX.mirror) return false;
  const { d, pan, rear } = spot(hit.x, hit.y, hit.z);
  const k = bulletSplash(street ??= splashStreet(), hit, dir, speed, pellet, d);
  if (!k) return false;
  if (audible && d < 45) try {
    const gain = 4 / (4 + d) * (1 - d / 45);
    hitSound(ac(), actx.master, 'ground', 0.28 * gain, d, pan, 'road');
    wetStepSound(actx, actx.master, 0.46 * gain, k, d, pan, 0, rear);
  } catch (e) {}
  return true;
}
// One contact for both the heel and its splash. Other people's footsteps
// retain their range and muffling.
function streetStep(b, p, vx, vz, moved, run, low, fall, av, now, remote = null) {
  const side = fall ? 0 : stepSide(b, moved, run, low, av?.plant);
  if (!fall && !side && !b.beat) return;
  const { d, pan, rear } = remote ? spot(p.x, p.y, p.z) : { d: 0, pan: 0, rear: 0 };
  if (d >= 40) return;
  let splash = 0;
  if (STREET_ON && (side || fall)) {
    const sole = s => soleAt(p, s, vx, vz, fall, fall || av?.plant ? av : null);
    splash = footSplash(street ??= splashStreet(), b, { sole, side, vx, vz, low, fall }, now);
  }
  if (fall) b.stride = 0;
  const sound = fall ? !remote : b.beat;
  if ((low && !fall) || (!splash && !sound)) return;
  if (remote && (remote.losT == null || now - remote.losT > 240)) {
    remote.losT = now;
    remote.muffled = occluded(p.x, p.y - p.h + 0.24, p.z);
  }
  const behind = remote ? remote.muffled : 0;
  const vol = remote ? 0.3 * (1 - d / 40) ** 2 * (run ? 1.5 : 1) * (1 - 0.6 * behind)
    : fall ? 0.16 + Math.min(0.45, fall * 0.035) : run ? 0.1 : 0.05;
  if (sound) footstep(vol * (1 - 0.45 * b.wet), pan, !!fall, p, run, d, behind, rear);
  if (splash > 0) try { wetStepSound(ac(), actx.master, vol, splash, d, remote ? pan : 0.09 * side, behind, rear); } catch (e) {}
}
// your own steps (one per two metres walking, three running; crouching is silent) and the thud of a landing
const gear = { running: 0, loaded: false };
let motion = {}, packOpen = false, mapOpen = false;
let ownX = 0, ownZ = 0, ownStride = 0, wasUp = 0, ownY = 0, rungAcc = 0, swimIdle = 0, swimSaid = false;
let ownBoots = boots();
function ownSteps(dt, av) {
  if (driving() || MP.dead || P.fly) {
    if (motion) ownBoots = boots();
    gear.running = 0; gear.loaded = false; motion = null;
    ownX = P.x; ownZ = P.z; wasUp = 0; return;
  }
  if (!motion) motion = {};
  const grab = P.lad && P.lad !== motion.lad;
  const cue = motionCue(motion, P, keys.has(SET.keys.jump));
  if (cue) kit(cue);
  const travel = Math.hypot(P.x - ownX, P.z - ownZ);
  if (P.lad || P.swim || P.vault || P.crouch || travel > 2) { gear.running = 0; gear.loaded = false; }
  else if (P.up <= 0.02 && dt > 0) {
    const gesture = strideGear(gear, travel / dt, dt);
    if (gesture) kit(gesture);
  }
  if (P.lad) {   // on a fire ladder: a ring of a rung every 0.6 m climbed (every other rung), none while going over the parapet
    if (grab) { ownY = P.y; rungAcc = 0; }
    const dy = Math.abs(P.y - ownY); ownY = P.y; ownX = P.x; ownZ = P.z; wasUp = 0;
    if (!P.mantle && (rungAcc += dy) >= 0.6) { rungAcc = 0; try { ac(); rungSound(actx, actx.master, 0.09); } catch (e) {} }
    return;
  }
  if (P.vault) {   // over or onto an obstacle (player.js vaultTry): the hands on it, the feet down with a thud after
    // motionCue times the grip and the pull over the top.
    ownX = P.x; ownZ = P.z; ownY = P.y; wasUp = Math.max(wasUp, 0.3); return;
  }
  ownY = P.y;
  const moved = travel; ownX = P.x; ownZ = P.z;
  if (P.splash) { try { ac(); splashSound(actx, actx.master, Math.min(1, 0.35 + P.splash / 16)); waterSound(actx, actx.master, 0.25, 0, 0, true); } catch (e) {} P.splash = 0; }   // into the water from a height
  const run = keys.has(SET.keys.run) || keys.has('ShiftRight');
  if (P.swim) {   // afloat: a stroke of the arms every 1.6 m (the crawl 2.2), the water lapping now and then when treading it
    wasUp = 0; ownStride += moved; swimIdle += dt;
    if (moved > 2) return;
    if (ownStride >= (run ? 2.2 : 1.6) || swimIdle > 2.6) { ownStride = 0; swimIdle = 0; try { ac(); waterSound(actx, actx.master, run ? 0.16 : 0.11, 0, 0, true); } catch (e) {} }
    return;
  }
  if (moved > 2) { wasUp = 0; ownBoots = boots(); return; }
  if (P.up > 0.02) { wasUp = Math.max(wasUp, P.up); return; }
  const fall = wasUp > 0.05 ? wasUp : 0; wasUp = 0;
  if (P.wade > 0.15) {   // in the shallows a slosh instead of the step
    if (!fall && (P.crouch || (ownStride += moved) < (run ? 3 : 2.1))) return;
    ownStride = 0;
    try { ac(); waterSound(actx, actx.master, fall ? 0.2 + Math.min(0.4, fall * 0.04) : run ? 0.14 : 0.09, 0, 0, false, Math.min(1, P.wade / SWIM.sub)); } catch (e) {}
    return;
  }
  streetStep(ownBoots, P, P.vx, P.vz, moved, run, P.crouch, fall, av, performance.now());
}
// the steps of the others, by the distance they walk: heard up to 40 m (muffled behind a house), quiet when they crouch
function remoteSteps(r, p, now) {
  if (r.sx === undefined) {
    r.sx = p.x; r.sz = p.z; r.stride = 0; r.st = now; r.fy = p.y - p.h;
    r.boots = boots(); r.drop = r.vy = r.vx = r.vz = r.speed = 0; r.air = false; r.climb = null; return;
  }
  const moved = Math.hypot(p.x - r.sx, p.z - r.sz), secs = Math.max(0.001, (now - r.st) / 1000), mx = p.x - r.sx, mz = p.z - r.sz; r.sx = p.x; r.sz = p.z; r.st = now;
  // for the animation of the model: the velocity over the ground (its direction picks the steps: forward, aside, back)
  // and the vertical speed of the feet (the eyes drop 0.6 m in a crouch: that is not a fall), smoothed over ~0.08 s
  const inst = moved / secs, k = 1 - Math.exp(-secs / 0.08), feet = p.y - (p.h || 1.7), warp = inst > 25;
  r.speed = warp ? 0 : (r.speed || 0) + (inst - (r.speed || 0)) * 0.35;
  r.vx = warp ? 0 : (r.vx || 0) + (mx / secs - (r.vx || 0)) * k; r.vz = warp ? 0 : (r.vz || 0) + (mz / secs - (r.vz || 0)) * k;
  const vy = r.fy === undefined || warp ? 0 : (feet - r.fy) / secs; r.fy = feet;
  r.vy = (r.vy || 0) + (vy - (r.vy || 0)) * k; r.air = Math.abs(r.vy) > 2;
  if (warp) { r.boots = boots(); r.drop = r.vy = 0; r.air = false; }
  r.climb = warp ? null : ladderOn(p.x, p.z, feet);   // on a fire ladder: no flight, a ring of the rungs every 0.6 m
  if (r.climb) { r.air = false; r.cy = (r.cy || 0) + Math.abs(feet - (r.ly ?? feet)); r.ly = feet; r.drop = 0;
    if (r.cy >= 0.6) {
      r.cy = 0;
      const { d, pan } = spot(p.x, feet, p.z);
      if (d < 35) try { rungSound(ac(), actx.master, 0.22 * Math.pow(1 - d / 35, 2), d, pan, occluded(p.x, p.y, p.z)); } catch (e) {}
    }
    return; }
  r.ly = feet;
  // in the water: the others' strokes and sloshes instead of their steps, a splash where one comes down into it
  const inW = !warp && wet(p.x, p.z) && feet < WB.surf - 0.15, wd = inW ? WB.surf - feet : 0, wasIn = r.inW; r.inW = inW;
  if (inW) {
    const { d, pan: right } = spot(p.x, WB.surf, p.z);
    if (!wasIn && wasIn !== undefined && r.vy < -3 && d < 60) { try { ac(); splashSound(actx, actx.master, Math.min(1, 0.35 - r.vy / 16) * Math.pow(1 - d / 60, 2), d, right); } catch (e) {} }
    r.drop = 0; r.stride += moved; const swim = wd > SWIM.sub - 0.1;
    if (moved / secs > 20 || r.stride < (swim ? 1.6 : 2.1)) return; r.stride = 0;
    if (d < 35) { try { ac(); waterSound(actx, actx.master, 0.22 * Math.pow(1 - d / 35, 2), d, right, swim, Math.min(1, wd / SWIM.sub)); } catch (e) {} }
    return;
  }
  if (inst > 20) return;
  // The wire has no jump flag. Remember descent, including a vertical jump
  // with no horizontal travel. Check the actual surface under each foot later.
  if (r.air) { if (r.vy < -2.5) r.drop = Math.max(r.drop, r.vy * r.vy / (2 * JUMP.g)); return; }
  r.landing = r.drop; r.drop = 0;
  if (moved >= 0.002 || r.landing) return moved;
}
// the markers over the players, as shooters do it: a green chevron over a teammate (through walls, up to 250 m), a red one
// over an enemy (only in the line of sight, up to 90 m); the nick only under the crosshair, or over a teammate within 30 m.
// In the siege the green ones too are seen only in the line of sight, the nicks near you are of the own team alone (a side
// is a crowd), and a bystander has no marker: red is the other side only
const FV = new THREE.Vector3(), AIM_LINGER = 600;
// nothing stands between the eye and him but for the last SIGHT_GAP m: a wall, a solid fence, a smoke screen (the bots' own rule: sightPath,
// nades.js smokeHides). The coarse look goes first, it ends most of them; its step of 1.5 m jumps over the 0.4 m walls of the
// hollow houses, so what it lets through is looked at again by the 0.2 m step of the bullets (physics.mjs)
const SIGHT_GAP = 0.3;
function inSight(g, cores) {
  const o = [P.x, P.y, P.z], dx = g.position.x - P.x, dy = g.position.y + 1.6 - P.y, dz = g.position.z - P.z, l = Math.hypot(dx, dy, dz) || 1, dir = [dx / l, dy / l, dz / l], m = l - SIGHT_GAP;
  return !(freePath(o, dir, l) < m || cityPhys.freePath(o, dir, l) < m || fenceSight(o, dir, m) < m || (cores.length && smokeHides(o, [g.position.x, g.position.y + 1.3, g.position.z], cores)));
}
// Only a body actually intersected by the centre ray changes the depth.
function footRange(o, d, cores) {
  let range = carPath(o, d, fenceSight(o, d, cityPhys.freePath(o, d, W().range || 60)));
  for (const b of BODIES) {
    const dx = b.x - o[0], dz = b.z - o[2];
    if (dx * dx + dz * dz > (range + 1) ** 2 || Math.abs(dx * d[2] - dz * d[0]) > 0.7) continue;
    const g = remotes.get(b.id).group;
    const hit = rayHit(o, d, range, { x: b.x, y: b.y + b.h, z: b.z, eye: b.h, yaw: g.rotation.y, pitch: g.userData.head.rotation.x });
    if (hit && !(cores.length && smokeHides(o, [b.x, b.y + b.h, b.z], cores))) range = hit.t;
  }
  return range;
}
function mpLabels() {
  if (!MP.on) return;
  const w = window.innerWidth, h = window.innerHeight, cores = smokeCores(), now = performance.now(), fpx = camera.projectionMatrix.elements[5] * h / 2;
  const cx = w / 2, cy = h / 2;
  if (MP.footCam) {
    const e = camera.matrixWorld.elements;
    foot.aim = footAim(P, camera.position, [-e[8], -e[9], -e[10]], (o, d) => footRange(o, d, cores));
    const dy = foot.aim.yaw - camera.rotation.y;
    foot.deltaYaw = Math.atan2(Math.sin(dy), Math.cos(dy));
    foot.deltaPitch = foot.aim.pitch - camera.rotation.x + foot.pitch - P.pitch;
  }
  for (const r of remotes.values()) {
    const g = r.group, ic = carSeatOf(r.id); if (!g.visible || (ic && (carSelf() || [])[0] === ic[0])) { hide(r.tag); continue; }   // those who ride with you need no marker
    V.set(g.position.x, g.position.y + (ic ? 1.6 : 2.0), g.position.z).project(camera);   // over the roof of a car
    const d = Math.hypot(g.position.x - P.x, g.position.z - P.z), mate = isMate(r), marked = marks.has(r.id), team = mate && (!MP.side || (!!MP.clan && r.clan === MP.clan));
    if (V.z > 1 || Math.abs(V.x) > 1.1 || d > (marked ? 600 : mate ? 250 : 90) || MP.dead || r.fallT || (MP.side && !r.side && !mate && !marked)) { hide(r.tag); continue; }   // the cargo mark is for everyone
    if (!marked && (!mate || MP.side)) {   // an enemy's marker (in the siege a mate's too) only in the line of sight
      if (now > (r.sightAt || 0)) { r.sightAt = now + 80 + Math.random() * 40; r.sight = inSight(g, cores); }   // ten times a second: a look along the way there takes longer than all the rest of a marker
      if (!r.sight) { hide(r.tag); continue; }
    }
    const x = (V.x + 1) / 2 * w, y = (1 - V.y) / 2 * h;
    FV.set(g.position.x, g.position.y, g.position.z).project(camera); const feet = (1 - FV.y) / 2 * h;
    if (Math.abs(x - cx) < Math.max(10, 0.45 * fpx / Math.max(d, 1)) && cy > y - 4 && cy < feet + 4) r.aimT = now;   // the crosshair on the body
    const named = now - r.aimT < AIM_LINGER || (team && d < 30) || marked;
    const cls = 'mp-tag' + (mate ? ' mate' : '') + (named ? ' named' : '') + (marked ? ' marked' : '') + (r.speaking ? ' speaking' : '');
    if (cls !== r.tagCls) { r.tagCls = cls; r.tag.className = cls; }
    const k = Math.max(marked ? 0.8 : 0.6, 1 - Math.max(0, d - 15) / 200);   // keep the carrier's crate legible at range
    hide(r.tag, false); r.tag.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px) translate(-50%,-100%) scale(' + k.toFixed(2) + ')';
  }
}
// the radio of this fight (voice.js): it lives in its socket
function radio() {
  if (voice) voice.close(); const ws = MP.ws, me = voice = createVoice({
    audio: ac, send: b => { if (ws.readyState === 1) ws.send(b); }, jam: () => ws.bufferedAmount, muted: id => { const b = MP.board.find(e => e.id === id); return !!b && hushed(b.name); },
    onState: s => { showRadio(s, me.mates.map(nameOf)); if (s === 'air') tone(1500, 1500, 0.05, 0.07); },   // the beep: talk
    onSpeaking: ids => { showSpeakers(ids.map(nameOf)); for (const [id, r] of remotes) r.speaking = ids.includes(id); } });   // mpLabels shows it
  voice.setVolume(SET.voiceVol);
}
hushNet.players = () => (MP.on ? MP.board.filter(e => !e.bot && e.id !== MP.id).map(e => e.name) : []);
onHush((nick, on) => { if (on && voice) for (const e of MP.board) if (e.name === nick) voice.drop(e.id); drawBoard(); });
// teammates on the maps; an enemy shows for two seconds after it fires (red in the siege, where he is of the other side)
STATE.mapOverlay = (ctx, cx, cz, ppm, w, h, showStops) => {
  if (!MP.on) return; const now = performance.now();
  stormMapOverlay(ctx, cx, cz, ppm, w, h);   // the circles of the storm under the players (nothing while there is no storm)
  edgeMap(ctx, cx, cz, ppm, w, h);
  if (MP.arena) {   // the ring of the arena and its base points (everybody's spawns)
    const A = MP.arena; ctx.save(); ctx.beginPath(); ctx.arc(w / 2 + (A.cx - cx) * ppm, h / 2 + (A.cz - cz) * ppm, A.r * ppm, 0, 6.283); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200, 40, 40, .75)'; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
    A.bases.forEach(b => { for (const [bx, bz] of b) { const x = w / 2 + (bx - cx) * ppm, y = h / 2 + (bz - cz) * ppm; if (x < 4 || y < 4 || x > w - 4 || y > h - 4) continue; ctx.fillStyle = '#e8a317'; ctx.fillRect(x - 5, y - 5, 10, 10); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 5, y - 5, 10, 10); } });
    ctx.restore();
  }
  for (const z of liveZones()) {   // the smoke screens (grey, as wide as they stand now) and the burning patches; the cargo's beacon has its own mark
    if (z.kind === 'beacon' || !(z.r > 0.3)) continue;
    const x = w / 2 + (z.x - cx) * ppm, y = h / 2 + (z.z - cz) * ppm, r = Math.max(3, z.r * ppm); if (x < -r || y < -r || x > w + r || y > h + r) continue;
    if (z.cells && z.r * ppm > 6) {   // the napalm's patch as it burns now: its lit cells (round a wall it lies on one side)
      if (!z.cells.length) continue;
      const cr = Math.max(1.5, NAPALM_CELL * ppm); ctx.beginPath();
      for (const c of z.cells) { const u = w / 2 + (c.x - cx) * ppm, v = h / 2 + (c.z - cz) * ppm; ctx.moveTo(u + cr, v); ctx.arc(u, v, cr, 0, 6.283); }
      ctx.fillStyle = 'rgba(255, 110, 30, .55)'; ctx.fill(); continue;
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = z.kind === 'smoke' ? 'rgba(225, 230, 235, .62)' : 'rgba(255, 110, 30, .5)'; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = z.kind === 'smoke' ? 'rgba(120, 130, 140, .8)' : 'rgba(200, 60, 10, .8)'; ctx.stroke();
  }
  for (const r of remotes.values()) {
    const p = r.buf[r.buf.length - 1]; if (!p || !r.group.visible || r.fallT) continue;
    const marked = marks.has(r.id);
    if (!isMate(r) && !marked && now - (r.shotAt || 0) > 2000) continue;   // the cargo carrier is on the map for everyone
    const x = w / 2 + (p.x - cx) * ppm, y = h / 2 + (p.z - cz) * ppm; if (x < 4 || y < 4 || x > w - 4 || y > h - 4) continue;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.3); ctx.fillStyle = marked || isFoe(r) ? '#ff3b2a' : isMate(r) ? '#4fc26a' : '#e8a317'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
    if (marked) { ctx.beginPath(); ctx.arc(x, y, 8 + 2.5 * Math.sin(now * 0.006), 0, 6.3); ctx.strokeStyle = 'rgba(255, 59, 42, .85)'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  if (showStops !== false) {   // omitted on the minimap, where the driver's warnings are always active
    const car = atWheel() ? carSelf()[0] : null;
    serviceMap(ctx, cx, cz, ppm, w, h, car, !!showStops);
    fuelMap(ctx, cx, cz, ppm, w, h, car, !!showStops);
  }
  cargoMap(ctx, cx, cz, ppm, w, h);
  holyMap(ctx, cx, cz, ppm, w, h);   // the four temples of the race: their owners, the capture arcs and the bell flashes
  siegeMap(ctx, cx, cz, ppm, w, h);   // the siege: the dome of the prep and the altar of the assault
  dronesMap(ctx, cx, cz, ppm, w, h);   // the raid: the drones heard round you, red in the dive
};
function enablePlay() { initUi(); el('goPlay').disabled = false; seekNext(+el('mpSpawn').value); window.dispatchEvent(new Event('dpils-ready')); }   // the lobby's match card repaints its door

export { MP, fighters, initUi as prepareUi, enablePlay, loadModels, modelSamples, mpLabels, mpTick, ownSteps, warmSamples, aimPunch };
