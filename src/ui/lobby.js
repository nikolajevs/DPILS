import * as THREE from 'three';
import { drawSpawnMap } from './map.js';
import { CHARS, CHAR_KEYS, hasChar, loadAvatar, loadChar, makeAvatar, parseChar, ready as gunsReady } from '../game/avatar.js';
import { akReady, loadAK } from '../game/viewmodel.js';
import { prop } from '../game/props.js';
import { compileShadows, whenReady } from '../render/programs.js';
import { worldSpace } from '../render/world-space.js';
import { onBack } from '../core/away.js';
import { lastServer, serverHttp, serverPick, setServerPick } from '../game/server.js';
import { STATE } from '../core/state.js';
import { $, reduceMotion } from '../core/env.js';
import { TOUCH } from '../render/device.js';
import { countMemory } from '../render/vram.js';

/* ---------- the online lobby ----------
   The settings of the fight stand beside a live preview of the chosen character: the same ready model the game
   draws (makeAvatar of src/game/avatar.js), idle on a lit pedestal in its own small WebGL scene — a second renderer
   over the city's, created only when the lobby first opens and paused whenever the card is away. The figure turns
   by itself, the pointer turns it by hand, the wheel brings it closer. The characters are chosen on cards under
   the stage; each card carries a portrait of its model (a 2× supersampled shot of the same scene), so the choice is a
   face, not a name in a list. The portraits are ready pictures (models/portraits), taken beforehand by the code below
   (tools/portraits.mjs): the models of most characters come only when they are chosen. The cards update #mpChar, which mp.js reads on join.
   There are no sides to choose: everybody
   fights for himself (the only allies are the own team of the players), so the pedestal ring and the chip in the
   header are amber, the colour of the free-for-all.
   Every material here is worldSpace: the page lifts all shaders by the terrain height (world/terrain.js), and the
   lobby scene stands at its own origin, not in the city. If the models or WebGL cannot come, the cards and the
   settings still work; a silhouette stands in for the figure.
   The lobby opens once the city is built (src/ui/start.js), and its stage is made ready before that, as the last step
   of the loading (warmLobby): the renderer, the pedestal and the chosen figure compiled and drawn once into the hidden
   canvas, so the first open shows them at once. The figure waits for as little as it can: it comes with its own file
   and the AK (not with every model of the game), its shaders compile beside the page, and the portraits are taken
   after it, one at a time (see showChar and portraits). */

const LORE = {
  soldier: { role: 'Штурмовик', desc: 'Оператор спецназа: тяжёлая броня, шлем и автомат наизготовку.' },
  spartan: { role: 'Тяжёлая броня', desc: 'Суперсолдат программы MKV: силовая броня и спокойствие танка.' },
  alien: { role: 'Разведчик', desc: 'Гость с другой планеты: лёгкий, быстрый и совершенно нездешний.' },
  '2b': { role: 'Андроид', desc: 'Боевой андроид YoRHa: точные движения и холодный расчёт.' },
  stalker: { role: 'Следопыт', desc: 'Бывалый ходок по Зоне: респиратор, рюкзак и привычка смотреть под ноги.' },
  gunslinger: { role: 'Ковбой', desc: 'Гость с Дикого Запада: шляпа, шейный платок и твёрдая рука.' },
  ninja: { role: 'Лазутчик', desc: 'Мастер теней: лицо под маской, татуировки и бесшумный шаг.' },
  striker: { role: 'Налётчик', desc: 'Чёрный комбинезон с оранжевыми полосами, кепка и маска: лица никто не видел.' },
  fox: { role: 'Наёмник', desc: 'Белый лис в зимнем камуфляже: разгрузка, очки и пушистый хвост.' },
};
const IDLE = { speed: 0, yaw: 0, pitch: 0, h: 1.7, air: false, dead: false };
const SIL = '<svg viewBox="0 0 64 96" aria-hidden="true"><circle cx="32" cy="15" r="11"/><path d="M21 29h22l7 31h-8l-3 33h-7l-2-25h-4l-2 25h-7l-3-33h-8z"/></svg>';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let open = false;
let renderer = null, scene = null, camera = null, spin = null, ring = null, glow = null;
let av = null, avKey = '', want = 0, yaw = Math.PI, dist = 4.35, raf = 0, lastT = 0;
let dragging = false, lastX = 0, idleAt = 0, cardsBuilt = false, shots = null;   // shots: the promise of the portraits, once begun
const cards = {}, figs = {};   // figs: key → the promise of its figure (null if it cannot be made), each built once

const curKey = () => parseChar($('mpChar').value) || 'soldier';

/* ---------- the stage: its own renderer, lights and pedestal ---------- */
function ensureRenderer() {
  if (renderer) return;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('lobbyView'), antialias: true, alpha: true }); }
  catch (e) { renderer = null; fallback('3D-предпросмотр недоступен в этом браузере.'); return; }
  countMemory(renderer.getContext());   // src/render/vram.js
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOUCH ? 1 : 1.75));   // a touch screen: one pixel per CSS pixel, as the city («низкая»)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;   // the soft one is gone from three (r18x), it fell back to this with a warning
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  scene.add(new THREE.HemisphereLight(0xc3deff, 0x615141, 1.05));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4);
  key.position.set(2.6, 4.5, 3.4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera; sc.left = -2.2; sc.right = 2.2; sc.top = 2.6; sc.bottom = -1; sc.near = 1; sc.far = 12;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffbf79, 4.2); rim.position.set(-3.2, 2.6, -3.0); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 1.2); fill.position.set(-2, 1.2, 2.6); scene.add(fill);
  // the pedestal: a dark metal disc with a team-coloured ring and a soft glow on the floor
  const ped = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 0.055, 80), worldSpace(new THREE.MeshLambertMaterial({ color: 0x0c1820, toneMapped: false })));
  base.position.y = 0.0725; base.receiveShadow = true; ped.add(base);
  // Paint the graduations once, on the top itself. No separate meshes or textures to download.
  const dial = document.createElement('canvas'); dial.width = dial.height = 512;
  const face = dial.getContext('2d');
  face.translate(256, 256);
  face.fillStyle = '#192c38'; face.fillRect(-256, -256, 512, 512);
  face.strokeStyle = '#486171'; face.lineWidth = 2;
  face.beginPath(); face.arc(0, 0, 211, 0, Math.PI * 2); face.stroke();
  for (let i = 0; i < 72; i++) {
    face.fillStyle = i % 6 ? '#527080' : '#f0b429';
    face.fillRect(-2, 222, 4, i % 6 ? 10 : 24);
    face.rotate(Math.PI / 36);
  }
  const map = new THREE.CanvasTexture(dial); map.colorSpace = THREE.SRGBColorSpace;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.03, 80), worldSpace(new THREE.MeshLambertMaterial({ map, toneMapped: false })));
  top.position.y = 0.115; top.receiveShadow = true; ped.add(top);
  ring = new THREE.Mesh(new THREE.TorusGeometry(0.763, 0.009, 8, 80), worldSpace(new THREE.MeshBasicMaterial({ color: 0xf0b429, toneMapped: false })));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.105; ped.add(ring);
  const gc = document.createElement('canvas'); gc.width = gc.height = 256;
  const g = gc.getContext('2d'), grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,.85)'); grad.addColorStop(0.4, 'rgba(255,255,255,.28)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  glow = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), worldSpace(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xf0b429 })));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.002; ped.add(glow);
  scene.add(ped);
  spin = new THREE.Group(); spin.position.y = 0.13; scene.add(spin);   // the figure stands on the pedestal's top
  resize();
  new ResizeObserver(resize).observe($('lobbyStageView'));
  bindStageInput();
}
function resize() {
  if (!renderer) return;
  const box = $('lobbyStageView').getBoundingClientRect();
  const w = Math.max(1, box.width), h = Math.max(1, box.height);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Keep the platform inside a narrow column on portrait tablets.
  camera.zoom = Math.min(1, camera.aspect / .7);
  camera.updateProjectionMatrix();
}
function setDistance(d) {
  dist = clamp(d, 2.25, 6.4);
  $('lobbyZoom').setAttribute('aria-pressed', String(dist < 4));
  idleAt = performance.now();
}
function bindStageInput() {
  $('lobbyZoom').onclick = () => setDistance(dist < 4 ? 4.35 : 2.25);
  $('lobbyReset').onclick = () => { yaw = Math.PI + .96; setDistance(4.35); };
  const cv = $('lobbyView');
  cv.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; cv.setPointerCapture(e.pointerId); cv.classList.add('grabbing'); $('lobbyDragHint').classList.add('dragged'); });
  cv.addEventListener('pointermove', e => { if (!dragging) return; yaw += (e.clientX - lastX) * 0.008; lastX = e.clientX; idleAt = performance.now(); });
  const end = e => { dragging = false; idleAt = performance.now(); cv.classList.remove('grabbing'); try { cv.releasePointerCapture(e.pointerId); } catch (err) {} };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => { e.preventDefault(); setDistance(dist + e.deltaY * .0025); }, { passive: false });
}
function fallback(note) { $('lobbyFallback').hidden = false; $('lobbyFallbackNote').textContent = note; }

/* ---------- the figure ----------
   A figure is made as soon as its own file and the AK in its hands have come (loadChar of avatar.js asks for the
   chosen character first), not after every model of the game. Before its first frame its shaders are compiled beside
   the page where the browser can (compileAsync: KHR_parallel_shader_compile) and its textures are sent to the GPU a
   few milliseconds at a time: drawn at once, the first frame of a new figure stopped the page for over a second. Each
   figure is made once and kept, so a character chosen again is back on the next frame. While the next figure is being
   prepared the one before stays on the pedestal; while its file is still on its way, the silhouette. */
function disposeAvatar(a) {
  a.root.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); });
}
const later = () => new Promise(r => setTimeout(r, 0));
// the shaders of a model compiled for the target it will be drawn into (null: the stage; a portrait's target draws
// without the tone mapping, so its programs are other ones), then its textures sent to the GPU (~0.1 s for a figure
// and its AK), letting the build of the city go on every 50 ms: each pause hands it a slice of up to a few hundred ms
async function prepare(root, cam, target) {
  if (waking) await waking;   // the context let go during a fight is asked back first (sleepLobby, wakeLobby)
  if (!renderer || lost) return;
  renderer.setRenderTarget(target);
  const compiled = renderer.compileAsync(root, cam, scene);
  renderer.setRenderTarget(null);
  await compiled;
  const tex = new Set();
  root.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const v of Object.values(m)) if (v && v.isTexture) tex.add(v); });
  let t0 = performance.now();
  for (const t of tex) {
    if (performance.now() - t0 > 50) { await later(); t0 = performance.now(); }
    if (fighting()) return;   // the fight has begun: the rest waits for the lobby's next frame (three sends a texture at its first draw)
    renderer.initTexture(t);
  }
}
// a fight is starting or running (src/game/mp.js enterFight): the lobby's context sends nothing more to the GPU — its
// uploads and portraits beside the fight's first frames stopped them for 50–90 ms at a time
const fighting = () => !!(STATE.mp || STATE.warmView);
function figure(key) {
  // (its own file did not come: the operator stands in, once the other files are here — makeAvatar)
  return figs[key] || (figs[key] = Promise.all([loadChar(key).then(a => a || loadAvatar()), loadAK()]).then(async () => {
    const a = makeAvatar(key); if (!a) return null;
    const g = gunsReady(); if (g && g.guns) gunned.add(a);   // made with the gun models: it can hold the gun of the kit
    a.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    a.update(0.016, IDLE);
    await prepare(a.root, camera, null);
    return a;
  }).catch(e => { console.error(e); return null; }));
}
function put(a) {
  if (av === a) return;
  if (av) spin.remove(av.root);
  av = a; if (a) { spin.add(a.root); wield(a); }
}
/* the gun of the kit in the figure's hands (src/game/stash.js: the first slot as the fight will fill it, with its
   sight). Only a figure made once the gun models had come holds it — one made before has the stand-in rifles for
   the other guns, so it keeps the AK; the next figure (another character, the next visit) takes it. */
let kitGun = null;
const gunned = new WeakSet();
function wield(a) {
  if (!a) return;
  const w = kitGun && gunned.has(a) ? kitGun.gun : 0;
  a.setGun(w); a.setAttach(w, w === (kitGun && kitGun.gun) ? kitGun.attach || null : null);
}
function setLobbyKit(k) { kitGun = k && Number.isInteger(k.gun) ? k : null; wield(av); }
function showChar(key) {
  if (!renderer || key === avKey) return;
  avKey = key; const my = ++want;
  if (!figs[key] && !(hasChar(key) && akReady())) { put(null); fallback('Загружаю модель персонажа…'); }
  figure(key).then(a => {
    if (my !== want) return;   // another character was chosen meanwhile
    if (!a) { put(null); avKey = ''; fallback('Модель не загрузилась — в бою будет запасная фигура.'); return; }
    if (av !== a) { yaw = Math.PI + .96; idleAt = performance.now(); }
    put(a); $('lobbyFallback').hidden = true;
    portraits();
  });
}

/* ---------- the portraits: one supersampled shot of each model in the same scene ----------
   Only for tools/portraits.mjs, which keeps them as the files of the cards. Until 2026-12-26 every visit took the four of
   the characters that came with the city.
   Taken after the first figure stands on the pedestal, one at a time as the files come: each model prepared for the
   portrait's target beforehand, the shot itself in one task (the figure of the stage steps off the pedestal for it and
   is back before the next frame), its pixels read back without waiting for the GPU. Taken all at once before the first
   figure, they stopped the page for about three seconds. A fight that begins stops the run (none is taken under it);
   the lobby the player comes back to takes the rest (openLobby): the page is not reloaded for it any more. */
const LIVE = window.__portraits ? CHAR_KEYS : [];   // whose portraits are taken here: everybody's for the tool, nobody's in the game
const posed = new Set();   // the characters done with: the portrait on the card, or no file to take it from
let shooting = false;
function portraits() {
  if (shooting || !renderer || posed.size === LIVE.length) return shots;
  shooting = true;
  let done; shots = new Promise(r => { done = r; });
  const W = 400, H = 480, OW = 200, OH = 240;
  const rt = new THREE.WebGLRenderTarget(W, H);
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const cam = new THREE.PerspectiveCamera(30, OW / OH, 0.1, 40);
  const buf = new Uint8Array(W * H * 4);
  const big = document.createElement('canvas'); big.width = W; big.height = H;
  const bctx = big.getContext('2d');
  const out = document.createElement('canvas'); out.width = OW; out.height = OH;
  const octx = out.getContext('2d');
  const made = [];   // disposed together at the end: the models of different characters may share programs
  async function shot(key) {
    if (posed.has(key)) return;
    if (!hasChar(key)) { posed.add(key); return; }   // its file did not come: the card keeps the silhouette
    if (fighting()) return;   // the fight has begun: no portraits under it; the lobby after it takes this one
    const a = makeAvatar(key); if (!a) return;
    made.push(a);
    a.update(0.016, IDLE);
    // Frame the head and shoulders, including the taller models.
    const eye = CHARS[key].height - .12;
    cam.position.set(0, eye + .08, 1.95); cam.lookAt(0, eye, 0);
    a.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // The pedestal is drawn into the portrait target too. Its programs differ from the stage's.
    if (made.length === 1) {
      renderer.setRenderTarget(rt);
      try { renderer.compile(scene, cam); } finally { renderer.setRenderTarget(null); }
    }
    await prepare(a.root, cam, rt);
    await whenReady(null, later, 15000, renderer);
    if (fighting()) return;
    const keep = av, keepYaw = spin.rotation.y;
    if (keep) spin.remove(keep.root);
    spin.add(a.root); spin.rotation.y = Math.PI + 0.35;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
    spin.remove(a.root); spin.rotation.y = keepYaw;
    if (keep) spin.add(keep.root);
    await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W, H, buf);
    const img = bctx.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    bctx.putImageData(img, 0, 0);
    octx.clearRect(0, 0, OW, OH); octx.drawImage(big, 0, 0, OW, OH);
    const c = cards[key];
    if (c) { c.img.src = out.toDataURL('image/png'); c.img.hidden = false; c.ph.hidden = true; }
    posed.add(key);
  }
  let queue = Promise.resolve(), left = LIVE.length;
  for (const key of LIVE) Promise.all([loadChar(key), loadAK()]).then(() => {
    queue = queue.then(() => shot(key)).catch(e => console.error(e)).then(() => {
      if (--left) return;
      rt.dispose(); for (const a of made) disposeAvatar(a);
      shooting = false; done();
    });
  });
  return shots;
}

/* ---------- the cards and the reading under the stage ---------- */
function buildCards() {
  if (cardsBuilt) return; cardsBuilt = true;
  const box = $('lobbyChars');
  for (const key of CHAR_KEYS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'char-card'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
    b.innerHTML = `<span class="char-img"><span class="char-ph">${SIL}</span><img alt="" hidden></span><span class="char-check" aria-hidden="true">✓</span>`;
    b.title = CHARS[key].name;
    b.setAttribute('aria-label', b.title);
    b.addEventListener('click', () => select(key));
    box.append(b);
    cards[key] = { el: b, img: b.querySelector('img'), ph: b.querySelector('.char-ph') };
    if (!LIVE.length) { const c = cards[key]; c.img.onload = () => { c.img.hidden = false; c.ph.hidden = true; }; c.img.src = `models/portraits/${key}.webp`; }
  }
  new ResizeObserver(revealPortrait).observe(box);
}
// Only scroll the portrait strip, including after rotating a phone. Keep the rest of the form in place.
function revealPortrait() {
  const strip = $('lobbyChars'), card = cards[curKey()]?.el;
  if (card && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2;
}
function select(key) {
  const sel = $('mpChar');
  if (sel.value === key) return;
  sel.value = key;
  sel.dispatchEvent(new Event('change'));
}
function refresh() {
  const key = curKey(), i = CHAR_KEYS.indexOf(key);
  for (const k of CHAR_KEYS) {
    const c = cards[k]; if (!c) continue;
    const on = k === key;
    checkRadio(c.el, on);
  }
  const lore = LORE[key] || {};
  $('lobbyCharName').textContent = CHARS[key].name;
  $('lobbyCharDesc').textContent = lore.desc || '';
  $('lobbyCharMeta').textContent = `${lore.role || 'Боец'} · рост ${CHARS[key].height.toFixed(2).replace('.', ',')} м`;
  $('lobbyCount').textContent = `${String(i + 1).padStart(2, '0')} / ${String(CHAR_KEYS.length).padStart(2, '0')}`;
  revealPortrait();
  showChar(key);
}
function cycle(d) {
  const i = CHAR_KEYS.indexOf(curKey());
  select(CHAR_KEYS[(i + d + CHAR_KEYS.length) % CHAR_KEYS.length]);
}

/* ---------- the ring, the glow and the chip: the amber of the free-for-all ---------- */
function teamInfo() { return { c: 0xf0b429, css: '#f0b429', label: 'Каждый сам за себя' }; }
function updateTeam() {
  const i = teamInfo();
  if (ring) ring.material.color.setHex(i.c);
  if (glow) glow.material.color.setHex(i.c);
  const chip = $('lobbyTeamChip');
  chip.querySelector('i').style.background = i.css;
  chip.querySelector('i').style.boxShadow = `0 0 8px ${i.css}`;
  chip.querySelector('b').textContent = i.label;
}

// One Tab stop per choice. Arrow keys move the focus and select together.
function checkRadio(b, on) {
  b.tabIndex = on ? 0 : -1;
  b.setAttribute('aria-checked', String(on));
}
for (const group of $('play').querySelectorAll('[role="radiogroup"]')) {
  group.addEventListener('keydown', e => {
    const buttons = [...group.querySelectorAll('[role="radio"]')], i = buttons.indexOf(e.target);
    if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const n = buttons.length;
    const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    const b = buttons[(next + n) % n];
    b.focus(); b.click();
  });
}

$('mpChar').addEventListener('change', refresh);
$('lobbyPrev').addEventListener('click', () => cycle(-1));
$('lobbyNext').addEventListener('click', () => cycle(1));

/* ---------- the loop: only while the lobby is on screen ---------- */
function tick(t) {
  raf = requestAnimationFrame(tick);
  if (!open || !renderer || lost || waking || fighting() || document.hidden || $('start').hidden) { lastT = t; return; }
  const dt = clamp((t - lastT) / 1000 || 0.016, 0.001, 0.05); lastT = t;
  if (!dragging && !reduceMotion && t - idleAt > 2600) yaw += dt * 0.28;
  spin.rotation.y = yaw;
  if (av) av.update(dt, IDLE);
  camera.position.set(0, 1.32, dist);
  camera.lookAt(0, .97 + Math.max(0, 4 - dist) * .19, 0);
  renderer.render(scene, camera);
}

/* ---------- the list of servers and their matches: the live status on the online card ----------
   The lobby polls /health (server/index.mjs) from the first frame: the list of servers of one process — the same
   city, matches of two hours (server/storm.mjs) started 30 minutes apart — each with its phase (the fight, the storm
   of its last twenty minutes, the victory table), the door of its first half hour and the time to its next match.
   The online card lists them, a row per server picked with a click (src/game/server.js setServerPick); the status
   line under the list is the full picture of the picked one. Until the player picks, the lobby picks for him: the
   server of the match he joined last while that match runs (a reload comes back to it), else the one whose door
   stays open the longest, else the one whose next match comes first. The home door «Играть онлайн» carries a live
   badge: the best door of the list. The countdowns tick every second between the polls. Past the first half hour a
   door still lets in whoever already plays in that match (a reload), so the button stays and changes its words; the
   server answers a stranger 'closed'. «К нему» of the team panel (src/ui/team.js) picks the teammate's server. */
let matchPoll = 0, matchLast = null, matchAt = 0, userPick = false;
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss; };
const left = ms => Math.max(0, ms - (performance.now() - matchAt));   // a countdown of the last poll, counted on
const isOpen = v => v.match.phase === 'fight' && v.match.open && left(v.match.joinLeft) > 0;   // the victory table is no door, whatever the grace of a restart says
const doorOrder = (a, b) => { const d = b.match.joinLeft - a.match.joinLeft; return Math.abs(d) > 5000 ? d : b.match.stormIn - a.match.stormIn; };
const openFirst = list => list.filter(isOpen).sort(doorOrder)[0] || null;   // the door that stays open the longest; after a restart (every door open alike) the freshest match
const nextFirst = list => [...list].sort((a, b) => a.match.left - b.match.left)[0];   // the next match that comes first
async function matchStatus() {
  try {
    const r = await fetch(serverHttp() + '/health', { cache: 'no-store' });
    const j = r.ok ? await r.json() : null;
    const list = j && j.ok ? (j.servers || [{ ...j, id: 1 }]).filter(v => v.match) : [];   // an older server: itself alone
    matchLast = list.length ? list : null; matchAt = performance.now();
  } catch (e) { matchLast = null; }
  if (matchLast && !STATE.mp && (!userPick || !matchLast.some(v => v.id === serverPick()))) autoPick();   // never under a running fight: the social side tells the teammates its server
  paintMatch();
}
function autoPick() {
  const list = matchLast, last = lastServer();
  const back = last && list.find(v => v.id === last.id && v.match.n === last.n && v.match.phase !== 'over');
  setServerPick((back || openFirst(list) || nextFirst(list)).id);
}
function pickServer(id) { userPick = true; setServerPick(id); $('mpMsg').textContent = ''; if (matchLast) paintMatch(); }
// Polls keep the active match and an open picker in sync. A tick never replaces the focused row.
const picker = $('serverPicker');
const rows = new Map();
$('switchServer').onclick = () => {
  picker.showModal();
  rows.get(serverPick())?.focus();
};
$('serverClose').onclick = () => picker.close();
picker.addEventListener('click', e => { if (e.target === picker && !picker.matches(':hover')) picker.close(); });
picker.addEventListener('keydown', e => {
  e.stopPropagation();
  const buttons = [...rows.values()], i = buttons.indexOf(e.target);
  if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
  const n = buttons.length, next = { ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: n - 1 }[e.key];
  if (next != null) { e.preventDefault(); buttons[(next + n) % n].focus(); }
});

function paintList(list) {
  const box = $('srvList');
  if (list.map(v => v.id).join() !== [...rows.keys()].join()) {
    box.replaceChildren(); rows.clear();
    for (const v of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'srv-row';
      b.innerHTML = '<i aria-hidden="true"></i><b></b><small></small><span></span>';
      b.onclick = () => { pickServer(v.id); picker.close(); };
      box.append(b); rows.set(v.id, b);
    }
  }
  for (const v of list) {
    const b = rows.get(v.id), m = v.match, open = isOpen(v);
    const state = open ? 'Вход открыт' : m.phase === 'storm' ? 'Шторм' : m.phase === 'over' ? 'Итоги' : 'Вход закрыт';
    b.querySelector('b').textContent = v.name;
    b.querySelector('small').textContent = 'Игроки ' + v.players + ' · Боты ' + (v.bots || 0);
    b.querySelector('span').textContent = state + ' · ' + clock(left(open ? m.joinLeft : m.left));
    b.dataset.phase = open ? 'open' : m.phase;
    b.setAttribute('aria-current', String(v.id === serverPick()));
  }
}

function paintMatch() {
  const badge = $('chOnlineBadge'), box = $('matchStatus'), txt = $('matchStatusText');
  const list = matchLast, alt = $('pickOpen'), change = $('switchServer');
  change.hidden = !list || list.length < 2;
  if (change.hidden && picker.open) picker.close();
  $('matchPop').hidden = !list;
  if (!list) {
    badge.hidden = alt.hidden = $('matchTimers').hidden = true;
    box.dataset.phase = '';
    $('matchName').textContent = 'Даугавпилс';
    txt.textContent = 'Нет ответа от сервера';
    $('matchNote').hidden = false;
    $('matchRule').textContent = 'Проверим снова через несколько секунд.';
    $('goLabel').textContent = 'В бой'; $('goServer').textContent = '';
    return;
  }
  if (!change.hidden) paintList(list);
  const j = list.find(v => v.id === serverPick()) || list[0];
  const m = j.match, next = clock(left(m.left)), open = isOpen(j);
  const over = m.phase === 'over', inStorm = m.phase === 'storm';
  box.dataset.phase = open ? 'open' : m.phase;
  txt.textContent = open ? 'Вход открыт ещё ' + clock(left(m.joinLeft))
    : over ? 'Раунд завершён' : inStorm ? 'Шторм · вход закрыт' : 'Вход закрыт';
  $('matchName').textContent = j.name || 'Даугавпилс';
  $('matchPlayers').textContent = j.players;
  $('matchBots').textContent = j.bots || 0;
  $('matchTimers').hidden = over;
  $('stormLabel').textContent = inStorm ? 'В живых' : 'До шторма';
  $('stormTime').textContent = inStorm ? (j.storm?.alive ?? '—') : clock(left(m.stormIn));
  $('roundLabel').textContent = open ? 'До конца раунда' : 'Новый раунд';
  $('roundTime').textContent = next;
  const best = openFirst(list), storm = list.find(v => v.match.phase === 'storm'), soon = nextFirst(list);
  alt.hidden = open || !best;
  $('matchNote').hidden = open || (over && !best);
  $('matchRule').textContent = over ? 'Можно войти в другой раунд' : 'Вернуться могут только участники раунда';
  if (!alt.hidden) {
    alt.textContent = 'Выбрать «' + best.name + '»';
    alt.onclick = () => { pickServer(best.id); change.focus({ preventScroll: true }); };
  }
  badge.hidden = false;
  badge.textContent = best ? 'вход ещё ' + clock(left(best.match.joinLeft)) : storm ? 'шторм' : 'раунд через ' + clock(left(soon.match.left));
  badge.dataset.phase = best ? 'open' : storm ? 'play' : 'wait';
  $('goLabel').textContent = open ? 'В бой' : 'Вернуться в раунд';
  $('goServer').textContent = open ? (j.name || 'Даугавпилс') : '';
  if (over) $('roundWait').textContent = 'Новый раунд через ' + next;
}
window.addEventListener('dpils-ready', () => { if (matchLast) paintMatch(); });
window.addEventListener('dpils-server', e => { if (!STATE.mp) pickServer(+e.detail); });   // «К нему»: the teammate's server
matchStatus(); matchPoll = setInterval(matchStatus, 10000); onBack(matchStatus);   // the poll lives from the first frame: the home door's badge must not wait for the lobby to open
setInterval(() => { if (matchLast && !$('start').hidden) paintMatch(); }, 1000);   // the countdowns tick between the polls

/* ---------- made ready while the city loads (src/main.js) ----------
   The stage and the chosen figure, before the doors open: the figure prepared as showChar does (its shaders beside the
   page, its textures a few at a time), the pedestal's programs compiled beside the page, then one frame drawn into the
   hidden canvas — the shadow map's programs and the last uploads, which the first frame of an open lobby did at once
   (0.4–1 s). The portraits, begun by showChar once the figure stands, are waited for too: taken after the doors had
   opened, their first draws stopped the start card for up to 0.8 s at a time, right when it is clicked. */
async function warmLobby() {
  buildCards(); ensureRenderer(); if (!renderer) return;
  refresh(); updateTeam();
  const key = curKey();
  await figure(key);
  if (!renderer || fighting()) return;
  // The account's kit arrives on opening the lobby. Its extra materials must be ready for the stage
  // (with tone mapping) even though they have already been drawn by the city's separate WebGL context.
  const extras = new THREE.Group();
  for (const k of ['sight', 'mro', 'optic']) { const o = prop(k); if (o) extras.add(o); }
  const depthTarget = new THREE.WebGLRenderTarget(1, 1);
  renderer.setRenderTarget(depthTarget);
  try { compileShadows(renderer, scene, camera); }
  finally { renderer.setRenderTarget(null); depthTarget.dispose(); }
  renderer.compile(scene, camera);
  await prepare(extras, camera, null);
  await whenReady(null, later, 15000, renderer);
  if (fighting()) return;
  if (av) av.update(0.016, IDLE);
  spin.rotation.y = yaw; camera.position.set(0, 1.32, dist); camera.lookAt(0, .97, 0);
  renderer.render(scene, camera);
  await shots;
}

/* ---------- asleep while the fight runs ----------
   The lobby's context keeps its own copy of everything it has drawn: the figures and the AK with their textures (the
   same pictures the fight draws, uploaded a second time), their programs, the shadow map of the pedestal. A fight never
   shows the lobby, so once the fight is on screen (the body gets the class mp, src/game/mp.js showGame) the context is
   let go (WEBGL_lose_context: the browser frees what it held — on a computer the second copy of the characters' maps,
   ~0.4 GB of video memory). The scene stays as it was, its geometry and pictures in the page. Back in the lobby
   (openLobby) the context is asked back: three starts its state anew, and while the programs compile beside the page and
   the figure's textures are sent the stage shows «Готовлю лобби…»; the figure turns again once it is ready, as on the
   first open, and the portraits a fight cut short are taken after it. What is under way when the fight begins (a figure
   being prepared, a portrait) stops at its next check of fighting() and is waited for (3 s at most): a compile left on
   a lost context would wait till the context came back. */
let lost = false, sleeping = null, waking = null, calm = false;
/* To let the context go takes the page a tenth of a second and more, and it came right after the card had gone: the
   first thing of a fight was a frozen picture. So the lobby is told of the fight twice (enterFight and showGame in
   src/game/mp.js): 'soon', while the place of the spawn is made ready behind the card — what is under way stops, calm —
   and 'now', in the very task that takes the card off, where the wait is not seen. */
window.addEventListener('dpils-fight', e => {
  if (e.detail === 'now') { if (calm && renderer && !lost && !waking && !sleeping) { renderer.forceContextLoss(); lost = true; } calm = false; return; }
  calm = false; Promise.allSettled([shots, ...Object.values(figs)].filter(Boolean)).then(() => { calm = fighting(); });
});
function sleepLobby() {
  if (!renderer || lost || sleeping) return;
  sleeping = (async () => {
    const busy = [shots, ...Object.values(figs)].filter(Boolean);
    await Promise.race([Promise.allSettled(busy), new Promise(r => setTimeout(r, 3000))]);
    if (fighting() && renderer && !waking) { renderer.forceContextLoss(); lost = true; }
    sleeping = null;
  })();
}
function wakeLobby() {
  if (waking) return waking;
  waking = (async () => {
    if (sleeping) await sleeping;
    if (!lost) return;
    const cv = renderer.domElement;
    fallback('Готовлю лобби…'); $('lobbyStageView').classList.add('waking');
    const back = new Promise(r => cv.addEventListener('webglcontextrestored', r, { once: true }));
    renderer.forceContextRestore();
    await Promise.race([back, new Promise(r => setTimeout(r, 5000))]);
    lost = false;
    await renderer.compileAsync(scene, camera);   // the pedestal, the lights and the figure, beside the page
    const tex = new Set();
    scene.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const v of Object.values(m)) if (v && v.isTexture) tex.add(v); });
    let t0 = performance.now();
    for (const t of tex) { if (performance.now() - t0 > 50) { await later(); t0 = performance.now(); } renderer.initTexture(t); }
    if (av) av.update(0.016, IDLE);
    spin.rotation.y = yaw; camera.position.set(0, 1.32, dist); camera.lookAt(0, .97, 0);
    renderer.render(scene, camera);
  })().catch(e => console.error(e)).finally(() => {
    waking = null; $('lobbyStageView').classList.remove('waking');
    if (av) $('lobbyFallback').hidden = true; else if (avKey) fallback('Загружаю модель персонажа…');
  });
  return waking;
}
new MutationObserver(() => { if (document.body.classList.contains('mp') && fighting()) sleepLobby(); })
  .observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* ---------- open / close (src/ui/start.js) ---------- */
function previewSpawn() { drawSpawnMap($('spawnMap'), $('mpSpawn').value); }
$('mpSpawn').addEventListener('change', previewSpawn);
function openLobby() {
  previewSpawn();
  open = true;
  idleAt = performance.now();
  buildCards(); ensureRenderer(); refresh(); updateTeam();   // the renderer first: the ring takes its colour, refresh asks for the figure
  if (lost || sleeping) wakeLobby().then(() => { if (av) portraits(); });   // back from a fight: the context first, then the rest of the portraits
  else if (av) portraits();   // back from a fight that cut them short: the rest of the portraits (the same figure asks for nothing)
  if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick); }
  if (!matchPoll) { matchStatus(); matchPoll = setInterval(matchStatus, 10000); }
}
// the card is up for a moment, on the way back into a fight: the stage stays asleep and says so
function lobbyAside(note) { if (!lost && !sleeping) return; fallback(note); $('lobbyStageView').classList.add('waking'); }   // wakeLobby takes it off
function closeLobby() {
  if (picker.open) picker.close();
  open = false;
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
}

const lobbyState = () => ({ renderer: !!renderer, lost, sleeping: !!sleeping, waking: !!waking });   // for the tools (window.__city.lobby)

export { openLobby, closeLobby, lobbyAside, lobbyState, setLobbyKit, warmLobby };
