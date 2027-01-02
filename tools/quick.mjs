/* What tools/warm.mjs and tools/shots.js share: the repository served to the page, the page opened without the start
   card, a picture of a view — and two ways to get it sooner where there is no video card (a cloud session).

   Still. On SwiftShader a frame of the city takes about 10 s, and a dozen of them were drawn before the first picture:
   the flight behind the start card, then frames while nobody looked. STATE.still (src/game/loop.js) leaves the frames
   undrawn: the page goes on living (the LOD, the details and the fences near the eye are built), and a picture is one
   frame, drawn when all of that stands. STILL=0 draws every frame as before (to measure the drawing), STILL=1 stops
   them on a video card too.

   Area. AREA cuts the data of the city to the places looked at before anything is built (window.__tool, read by
   src/boot.js and src/main.js), and the players, the guns, the inventory and the lobby are not loaded:
     – houses, streets, areas, trees, gardens and fences outside the places are dropped; the ground, the river, the
       railways, the bridges, the landmarks and the fortress stay, as do the streets that the code names;
     – only the shaders that the first view needs are asked for in advance (without a view: those of the first place).
   The horizon is empty then, and what is missing is not a bug of the change under test. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

// a file of the repository, three.js from node_modules instead of its CDN
function sendFile(pathname, res) {
  // no game behind this page: its /health probe (src/game/server.js) gets a plain "no", not a 404 in the console
  if (pathname === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"ok":false}'); }
  let f = decodeURIComponent(pathname);
  if (f === '/') f = '/index.html';
  const p = path.join(ROOT, f);
  if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end('nf'); }
  let data = readFileSync(p);
  if (f === '/index.html') data = Buffer.from(data.toString('utf8')
    .replace('https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js', '/node_modules/three/build/three.module.js')
    .replace('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/', '/node_modules/three/examples/jsm/'));
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  res.end(data);
}
// a server of the repository on a free port of its own: { url, close }
async function serveRepo() {
  const srv = http.createServer((req, res) => sendFile(new URL(req.url, 'http://x').pathname, res));
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/index.html`, close: () => srv.close() };
}

// 'name:x,z,h:tx,tz,th[:fov]' → { name, x, z, h, tx, tz, th, fov }
function parseView(v) {
  const num = s => (s[0] === '@' ? s : Number(s));   // '@102.3': a height over the sea, as the panel of F3 shows it
  const [name, pos, tgt, fov] = v.split(':'), [x, z, h] = pos.split(',').map(num), [tx, tz, th] = tgt.split(',').map(num);
  return { name, x, z, h, tx, tz, th, fov: +fov || 60 };
}
// the places as rectangles [x0, z0, x1, z1]: 'x,z,r;x,z,r…', or r metres round every view (the camera and its point)
const areasOf = text => text.split(';').filter(Boolean).map(a => { const [x, z, r = 350] = a.split(',').map(Number); return [x - r, z - r, x + r, z + r]; });
const areasRound = (views, r) => views.map(v => [Math.min(v.x, v.tx) - r, Math.min(v.z, v.tz) - r, Math.max(v.x, v.tx) + r, Math.max(v.z, v.tz) + r]);
// whether only the pictures are drawn: see above
const stillOn = gpu => (process.env.STILL ? process.env.STILL !== '0' : !gpu);
// a line of the console that only says that a house is outside the places
const outside = (areas, text) => !!areas && text.startsWith('shops: no building for ');
const inAreas = (areas, x, z) => areas.some(a => x >= a[0] && x <= a[2] && z >= a[1] && z <= a[3]);

/* The streets that the code of the city asks for by name (the junctions, the profiles, the tunnels): without one of
   them a landmark finds no line to stand on, and the build stops. Any name of the data that stands in src in quotes. */
function namedInCode() {
  const w = {}; new Function('window', readFileSync(path.join(ROOT, 'citydata.js'), 'utf8'))(w);
  let code = '';
  const read = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) read(p); else if (/js$/.test(p)) code += readFileSync(p, 'utf8'); } };
  read(path.join(ROOT, 'src'));
  return w.CITY.names.filter(n => n && [`'${n}'`, `"${n}"`, '`' + n + '`'].some(q => code.includes(q)));
}

/* Runs in the page before its own scripts. A: { areas, named, view, still, lite }; areas null: the whole city; view: the
   first view, null when it is not known yet (tools/warm.mjs). */
function pageSide(A) {
  try {
    // the city loads only after a successful auth (src/boot.js waits for src/ui/auth.js authReady): the tools' camera
    // needs no server behind it
    localStorage.setItem('dpils.account', JSON.stringify({ name: 'Тест', url: 'local', key: '0123456789abcdef0123456789abcdef' }));
    if (A.lite === '0' || A.lite === '1') localStorage.setItem('dpils-lite', A.lite);
    const own = localStorage.getItem('dpils-tool-areas'); if (own) A.areas = JSON.parse(own);   // the reload of tools/warm.mjs with other places
  } catch (e) {}
  const tool = window.__tool = {}, areas = A.areas, mid = areas && [(areas[0][0] + areas[0][2]) / 2, (areas[0][1] + areas[0][3]) / 2];
  const v = A.view || (mid && { x: mid[0], z: mid[1] + 1, h: 20, tx: mid[0], tz: mid[1], th: 20, fov: 60 });
  let cam = null;
  if (A.still || areas) tool.look = ({ P, STATE, camera, terrainH, scene }) => {
    if (A.still) { STATE.still = true; STATE.warmView = true; }
    if (areas) for (const o of scene.children) if (o.name === 'speck') o.visible = false;   // deep under the ground, drawn only to have its shader ready
    if (!v) return;
    P.x = v.x; P.z = v.z; P.y = terrainH(v.tx, v.tz) + v.h; P.fly = true;
    camera.position.set(P.x, P.y, P.z);
    camera.rotation.set(Math.atan2(v.th - v.h, Math.hypot(v.tx - v.x, v.tz - v.z)), Math.atan2(v.x - v.tx, v.z - v.tz), 0);
    camera.fov = v.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); cam = camera;
  };
  if (!areas) return;
  tool.lean = true;

  // the bounding sphere of an object against the cone of the first view (or all round its place), out to a kilometre
  tool.sees = o => {
    if (o.name === 'speck' || (o.isInstancedMesh && !o.count)) return false;   // a speck: src/landmarks/lazy-tiles.js
    for (let q = o; q; q = q.parent) if (!q.visible) return false;
    if (!cam || o.frustumCulled === false) return true;
    const own = 'boundingSphere' in o ? o : o.geometry; if (!own) return false;
    if (!own.boundingSphere) own.computeBoundingSphere();
    const s = own.boundingSphere; if (!s || !(s.radius > 0)) return true;
    const c = s.center.clone().applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse), r = s.radius;
    const t = Math.tan(cam.fov * Math.PI / 360), w = t * cam.aspect;
    return c.length() < r + 1000 && (!A.view || c.z < r && Math.abs(c.x) < -c.z * w + r * Math.hypot(1, w) && Math.abs(c.y) < -c.z * t + r * Math.hypot(1, t));
  };

  const near = (x0, z0, x1, z1, m) => areas.some(a => x1 > a[0] - m && x0 < a[2] + m && z1 > a[1] - m && z0 < a[3] + m);
  const ringNear = (d, m) => {   // a line of the data: steps from point to point, in decimetres
    let x = 0, z = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i + 1 < d.length; i += 2) { x += d[i]; z += d[i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return near(x0 / 10, z0 / 10, x1 / 10, z1 / 10, m);
  };
  tool.crop = () => {
    const C = window.CITY, named = new Set(A.named);
    // the number of a house is its place in the list, and its first corner the key of its lidar roof: both stay
    C.b = C.b.map(b => (!b[7] || ringNear(b[7], 0) ? b : [...b.slice(0, 7), b[7].slice(0, 2)]));
    C.a = C.a.filter(a => ringNear(a[1], 100));
    // railways (8, 9), embankments and walls (14, 15) and bridges shape the ground for others: they stay everywhere
    C.l = C.l.filter(l => l[3] || [8, 9, 14, 15].includes(l[0]) || named.has(C.names[l[1]]) || ringNear(l[2], 200));
    window.GARDENS = window.GARDENS.filter(g => near(g[1], g[2], g[1], g[2], 20));
    window.FENCES = window.FENCES.filter(f => near(Math.min(f[1], f[3]), Math.min(f[2], f[4]), Math.max(f[1], f[3]), Math.max(f[2], f[4]), 20));
    const T = window.LIDAR_TREES, s = atob(T.d), keep = [], at = k => (s.charCodeAt(k) | s.charCodeAt(k + 1) << 8) / 5 - 6600;
    for (let k = 0; k < s.length; k += 6) if (near(at(k), at(k + 2), at(k), at(k + 2), 10)) keep.push(s.slice(k, k + 6));
    T.n = keep.length; T.d = btoa(keep.join(''));
  };
}

/* The page of the city made ready to load. areas: see above, null for the whole city; view: the first view; still:
   nothing drawn but the pictures. */
async function preparePage(page, { areas = null, view = null, still = false } = {}) {
  await page.addInitScript(pageSide, { areas, named: namedInCode(), view, still, lite: process.env.LITE });
}
// until the city stands; throws when its build fails
async function waitCity(page) {
  await page.waitForFunction(() => window.__city || /^Ошибка/.test(document.getElementById('progress')?.textContent || ''), null, { timeout: 600000, polling: 250 });
  const err = await page.evaluate(() => (window.__city ? '' : document.getElementById('progress').textContent)); if (err) throw new Error(err);
}
// the free camera of the tools: P.fly, no game (the walk mode was removed)
const enterView = page => page.evaluate(() => {
  document.getElementById('start').hidden = true; document.getElementById('auth').hidden = true; document.getElementById('hud').hidden = true;
  const c = window.__city; c.STATE.started = true; c.P.fly = true;
  // the city shown at once: outside a fight src/ui/startfx.js fades it out, its observer runs after the card is hidden
  return new Promise(r => setTimeout(() => { const v = document.getElementById('view'); v.style.transition = 'none'; v.classList.add('shown'); r(); }));
});
// the picture of a view at the time t ('0', '1', '2' or 'h<hour>'), a JPEG
async function takeShot(page, t, view) {
  await page.evaluate(async ([t, { x, z, h, tx, tz, th, fov }]) => {
    const c = window.__city, P = c.P, S = c.STATE, g = c.terrainH(tx, tz), up = v => (String(v)[0] === '@' ? +String(v).slice(1) : g + +v), tick = () => new Promise(r => requestAnimationFrame(r));
    c.showTime(t); P.x = x; P.z = z; P.y = up(h); P.fly = true;
    P.yaw = Math.atan2(x - tx, z - tz); P.pitch = Math.atan2(up(th) - P.y, Math.hypot(tx - x, tz - z));
    c.camera.fov = fov; c.camera.updateProjectionMatrix();
    const three = async () => { for (let k = 0; k < 3; k++) await tick(); };
    if (!S.still) return three();
    // the details and the fences round the eye are built a few milliseconds a frame: all of them, then one frame (two
    // where the water mirrors the city: it shows what the frame before it found, src/world/water.js MET)
    const [lazy, loop] = await Promise.all([import('/src/landmarks/lazy-tiles.js'), import('/src/game/loop.js')]).catch(() => []);
    if (!loop) { S.still = false; await three(); S.still = true; return; }   // a built page (dist/) has no modules to ask
    const { lazyLeft } = lazy, { frame } = loop;
    S.lodTimer = 0;
    for (let calm = 0, until = performance.now() + 30000; calm < 8 && performance.now() < until;) { await tick(); calm = lazyLeft() ? 0 : calm + 1; }
    S.lodTimer = 0; S.shadowDirty = true; S.still = false;
    try { if (c.GFX.ssr) frame(performance.now(), false); frame(performance.now(), false); } finally { S.still = true; }
  }, [t, view]);
  return page.screenshot({ type: 'jpeg', quality: 84, timeout: 600000 });
}

export { areasOf, areasRound, enterView, inAreas, outside, parseView, preparePage, sendFile, serveRepo, stillOn, takeShot, waitCity };
