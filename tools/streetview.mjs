#!/usr/bin/env node
/* Google Street View reference frames of a place in the city, for modelling a building or a landmark by eye.

   Usage: node tools/streetview.mjs <target> [<target> …] [options]
     target  x,z                    city metres (x east, z south), e.g. -777,847
             @lat,lon               a point; a Google Maps link (…/maps/@55.87,26.51,3a,75y,90h,95t…) works too, its
                                    heading (h), field of view (y) and tilt (t) are taken in --at mode
             name                   a place of src/ui/places.js or a named object of citydata.js ("Вокзал", "stacija")
   Default mode, "around": the building of citydata.js at the target (or the one a place of places.js looks at) is
   photographed from every side. Panoramas are found by the free metadata requests on two rings around it, one view
   per side (8 compass sectors, as seen from the building's centre), the newest year first, then the distance closest
   to ideal; each view is aimed at the middle of the building and framed to its width and height.
   --at                the target is the camera: one panorama at the point, headings --heading (0,90,180,270)
   --walls             a big building: along each outer wall a view square onto it every ~30 m, in order round the
                       outline (walls against a neighbouring part are skipped); the side is where the wall faces
   --name <dir>        the name of the output folder (default: from the target)
   --n 8               views per target at most          --heading 0,90,…   headings for --at
   --h <m>             height to frame (default: citydata height or floors × 3)
   --w <m>             width of a target that is not a building (20)
   --fov, --pitch      fixed field of view / pitch instead of the computed ones
   --far 90            farthest panorama from the building, m       --since <year>  skip older panoramas
   --size 640x480      image size (the API serves at most 640 px a side)
   --any               user photo spheres too (source=outdoor); default: Google's own cars only (source=google)
   --dry               metadata only (free): list the views it would take, download nothing
   --max 40            images per run at most          --paid  go past the free 10 000 images a month
   --out <dir>         output root (.claude/streetview, gitignored)
   Writes <out>/<target>/NN_<side>_<date>_<pano>.jpg, views.json (panorama, date, camera, heading, the matching
   tools/shots.js view) and sheet.jpg (all views labelled, ImageMagick montage), and prints the sheet's path: look at
   the sheet first, open single frames only when needed. A frame already on disk is not downloaded again.

   The key: env GSV_KEY, else the file gsv.token in the repository root (gitignored). It is restricted to the Street
   View Static API; it never goes into the repository, the logs or the output (curl reads the URL from stdin, so it
   is not in the process list either). Billing: metadata is free and unlimited, images are 10 000 a month free, then
   $7 per 1000; the images of a month are counted in <out>/usage.json (per machine). Google's terms allow the frames
   as a reference only: no textures, no tracing, nothing committed; files older than 30 days are deleted on each run. */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const API = 'https://maps.googleapis.com/maps/api/streetview';
const SIDES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], EYE = 2.5, KEEP_DAYS = 30, FREE = 10000;

// ---- arguments
const FLAGS = new Set(['at', 'walls', 'any', 'dry', 'paid']), opt = { n: 8, far: 90, size: '640x480', max: 40, out: path.join(ROOT, '.claude', 'streetview') }, targets = [];
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith('--')) targets.push(a); else if (FLAGS.has(a.slice(2))) opt[a.slice(2)] = true; else opt[a.slice(2)] = process.argv[++i];
}
for (const k of ['n', 'far', 'max', 'h', 'w', 'fov', 'pitch', 'since']) if (opt[k] !== undefined) opt[k] = +opt[k];
if (!targets.length) { console.error('usage: node tools/streetview.mjs <x,z | @lat,lon | name> … [--at] [--n 8] [--dry] (see the head of the file)'); process.exit(1); }
const [W, H] = opt.size.split('x').map(Number);
if (!(W > 0 && H > 0 && W <= 640 && H <= 640)) { console.error('--size: at most 640x640'); process.exit(1); }

const KEY = (process.env.GSV_KEY || (fs.existsSync(path.join(ROOT, 'gsv.token')) ? fs.readFileSync(path.join(ROOT, 'gsv.token'), 'utf8') : '')).trim();
if (!KEY) { console.error('no key: set GSV_KEY or put it into gsv.token in the repository root'); process.exit(1); }
const hide = s => String(s).split(KEY).join('***');

// ---- curl (honours HTTPS_PROXY; the URL with the key goes in through stdin)
function curl(url, file) {
  return new Promise((res, rej) => {
    const args = ['-sS', '--max-time', '40', '--retry', '2', '-K', '-'].concat(file ? ['-o', file, '-w', '%{http_code}'] : []);
    const p = spawn('curl', args), out = [], err = [];
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => err.push(d));
    p.on('error', e => rej(new Error(hide(e.message))));
    p.on('close', code => code ? rej(new Error(hide(Buffer.concat(err).toString().trim() || 'curl exit ' + code))) : res(Buffer.concat(out).toString()));
    p.stdin.end(`url = "${url}"\n`);
  });
}
async function pool(items, k, fn) { let i = 0; const r = []; await Promise.all(Array.from({ length: Math.min(k, items.length) }, async () => { while (i < items.length) { const j = i++; r[j] = await fn(items[j]); } })); return r; }
let nMeta = 0, nImg = 0;
async function meta(lat, lon, radius) {
  const q = new URLSearchParams({ location: `${lat.toFixed(7)},${lon.toFixed(7)}`, radius: String(Math.round(radius)), source: opt.any ? 'outdoor' : 'google', key: KEY });
  nMeta++; const j = JSON.parse(await curl(`${API}/metadata?${q}`));
  if (j.status === 'OK') return j; if (j.status === 'ZERO_RESULTS' || j.status === 'NOT_FOUND') return null;
  throw new Error(hide(`metadata: ${j.status} ${j.error_message || ''}`));
}

// ---- the city: coordinates, buildings, names
const cityTxt = fs.readFileSync(path.join(ROOT, 'citydata.js'), 'utf8'), C = JSON.parse(cityTxt.slice(cityTxt.indexOf('{'), cityTxt.lastIndexOf('}') + 1));
const toXZ = (lat, lon) => [(lon - C.lon0) * C.kx, (C.lat0 - lat) * C.ky], toLL = (x, z) => [C.lat0 - z / C.ky, C.lon0 + x / C.kx];
const DEG = 180 / Math.PI, wrap = a => ((a % 360) + 540) % 360 - 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bearing = (x0, z0, x1, z1) => (Math.atan2(x1 - x0, z0 - z1) * DEG + 360) % 360;   // compass: 0 north, 90 east
const pip = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const segD = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
const polyD = (x, z, p) => { let d = 1e9; for (let i = 0; i < p.length; i++) d = Math.min(d, segD(x, z, p[i], p[(i + 1) % p.length])); return d; };
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; s += x0 * z1 - x1 * z0; } return Math.abs(s) / 2; };
const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push([x / 10, z / 10]); } return o; };
const BLD = C.b.map((r, id) => {
  const p = dec(r[7]); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, cx = 0, cz = 0;
  for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cx += x / p.length; cz += z / p.length; }
  return { id, p, bb: [x0, z0, x1, z1], cx, cz, h: r[1] / 10, fl: r[5], name: r[3] >= 0 ? C.names[r[3]] : '' };
});
const bldAt = (x, z, minA = 0) => BLD.find(b => x >= b.bb[0] && x <= b.bb[2] && z >= b.bb[1] && z <= b.bb[3] && pip(x, z, b.p) && area(b.p) >= minA);
const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[«»"'„“”]/g, '').trim();
const PLACES = new Function(fs.readFileSync(path.join(ROOT, 'src/ui/places.js'), 'utf8').replace(/export\s*\{[^}]*\};?/, '') + '\nreturn PLACES;')();

function resolve(t) {
  const g = t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)((?:,[^,/?]+)*)/);
  if (g) {
    const [x, z] = toXZ(+g[1], +g[2]), r = { label: `${(+g[1]).toFixed(5)},${(+g[2]).toFixed(5)}`, x, z };
    for (const f of g[3].split(',').slice(1)) { const m = f.match(/^(-?[\d.]+)([hyt])$/); if (m) r[{ h: 'heading', y: 'fov', t: 'pitch' }[m[2]]] = m[2] === 't' ? +m[1] - 90 : +m[1]; }
    return r;
  }
  const m = t.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  if (m) return { label: `${m[1]},${m[2]}`, x: +m[1], z: +m[2] };
  const q = norm(t), hits = [];
  for (const p of PLACES) { const n = norm(p[0]); if (n === q || n.includes(q)) hits.push({ s: n === q ? 0 : 1, label: p[0], x: p[2], z: p[3], yaw: p[4] }); else if (norm(p[1]).includes(q)) hits.push({ s: 3, label: p[0], x: p[2], z: p[3], yaw: p[4] }); }
  for (const p of C.p) { const n = norm(C.names[p[0]]); if (n.includes(q)) hits.push({ s: n === q ? 0 : 2, label: C.names[p[0]], x: p[1], z: p[2] }); }
  if (!hits.length) throw new Error(`no place or name matches "${t}"`);
  hits.sort((a, b) => a.s - b.s);
  for (let i = hits.length - 1; i > 0; i--) if (hits.slice(0, i).some(h => norm(h.label) === norm(hits[i].label))) hits.splice(i, 1);
  if (hits.length > 1) console.log(`  "${t}": ${hits[0].label}; also ${hits.slice(1, 6).map(h => h.label).join(' | ')}`);
  return hits[0];
}
// the building a target stands for: the one under it, else (a place of places.js) what its view looks at: the first
// building on the line of sight, or a named object of citydata.js nearer on it (a landmark the data build left without
// an outline, as the station or the cinema Renesanse); a point target is framed as 40 × 14 m
function buildingOf(t) {
  const b = bldAt(t.x, t.z); if (b) return b;
  if (t.yaw === undefined) return null;
  const dx = -Math.sin(t.yaw), dz = -Math.cos(t.yaw); let hit = null, near = null;
  for (let s = 2; s <= 120 && !hit; s += 2) { const h = bldAt(t.x + dx * s, t.z + dz * s, 80); if (h) hit = { b: h, s }; }
  for (const p of C.p) { const ex = p[1] - t.x, ez = p[2] - t.z, d = Math.hypot(ex, ez); if (d > 4 && d < 120 && (ex * dx + ez * dz) / d > 0.9 && (!near || d < near.d)) near = { d, x: p[1], z: p[2] }; }
  if (near && (!hit || near.d < hit.s - 5)) { t.x = near.x; t.z = near.z; t.w = t.w || 40; t.h = t.h || 14; return bldAt(near.x, near.z) || null; }
  return hit ? hit.b : null;
}

// ---- framing a view of the building (or of a point) from a panorama
function frame(c, t, b) {
  const vf = hf => 2 * Math.atan(Math.tan(hf / 2 / DEG) * H / W) * DEG;
  const tall = opt.h || (b ? Math.max(b.h, b.fl * 3, 4) : t.h || 10), bc = bearing(c.x, c.z, t.cx, t.cz);
  let heading = bc, hfov;
  if (b) { let lo = 1e9, hi = -1e9; for (const [x, z] of b.p) { const o = wrap(bearing(c.x, c.z, x, z) - bc); lo = Math.min(lo, o); hi = Math.max(hi, o); } heading = (bc + (lo + hi) / 2 + 360) % 360; hfov = (hi - lo) * 1.15 + 8; }
  else hfov = 2 * Math.atan((opt.w || t.w || 20) / 2 / Math.max(c.d, 1)) * DEG * 1.3;
  const top = Math.atan2(tall * 1.05 + 1 - EYE, c.d) * DEG, bot = Math.atan2(-EYE, c.d) * DEG;
  hfov = clamp(hfov, 30, 120);
  if ((top - bot) * 1.1 > vf(hfov)) hfov = clamp(2 * Math.atan(Math.tan((top - bot) * 1.1 / 2 / DEG) * W / H) * DEG, 30, 120);
  if (opt.fov) hfov = opt.fov;
  const pitch = opt.pitch ?? clamp((top + bot) / 2, -10, 40);
  return { heading, fov: hfov, pitch };
}
// the same view in the game, for tools/shots.js (its h and th count from the ground at the target, its fov is vertical)
function shotOf(name, c, v) {
  const D = Math.max(c.d || 20, 10), hr = v.heading / DEG, tx = c.x + D * Math.sin(hr), tz = c.z - D * Math.cos(hr), th = EYE + D * Math.tan(v.pitch / DEG);
  const vfov = 2 * Math.atan(Math.tan(v.fov / 2 / DEG) * H / W) * DEG;
  return `${name}:${c.x.toFixed(1)},${c.z.toFixed(1)},${EYE}:${tx.toFixed(1)},${tz.toFixed(1)},${th.toFixed(1)}:${vfov.toFixed(0)}`;
}

// ---- housekeeping: frames older than 30 days go, images of the month are counted
function prune(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f), st = fs.statSync(p);
    if (st.isDirectory()) { prune(p); if (!fs.readdirSync(p).length) fs.rmdirSync(p); }
    else if (f !== 'usage.json' && Date.now() - st.mtimeMs > KEEP_DAYS * 864e5) fs.rmSync(p);
  }
}
fs.mkdirSync(opt.out, { recursive: true }); prune(opt.out);
const usageFile = path.join(opt.out, 'usage.json'), month = new Date().toISOString().slice(0, 7);
const usage = fs.existsSync(usageFile) ? JSON.parse(fs.readFileSync(usageFile, 'utf8')) : {};
usage[month] = usage[month] || 0;

async function fetchImage(v, file) {
  if (fs.existsSync(file)) return 'cached';
  if (nImg >= opt.max) return 'skipped (--max)';
  if (usage[month] >= FREE && !opt.paid) return 'skipped (10 000 free images this month used, --paid to go on)';
  const q = new URLSearchParams({ size: opt.size, pano: v.pano, heading: v.heading.toFixed(1), fov: v.fov.toFixed(0), pitch: v.pitch.toFixed(1), return_error_code: 'true', key: KEY });
  const code = await curl(`${API}?${q}`, file); nImg++; usage[month]++;
  if (code !== '200') { fs.rmSync(file, { force: true }); return `HTTP ${code}`; }
  return 'ok';
}
function sheet(dir, views) {   // 12 frames a sheet: sheet.jpg, or sheet-1.jpg, sheet-2.jpg … for more
  const made = [];
  for (let k = 0; k < views.length; k += 12) {
    const name = views.length > 12 ? `sheet-${k / 12 + 1}.jpg` : 'sheet.jpg', args = ['-background', '#1e1e1e', '-fill', '#eeeeee', '-pointsize', '13', '-geometry', `${Math.round(W / 2)}x${Math.round(H / 2)}+3+3`, '-tile', '4x'];
    for (const v of views.slice(k, k + 12)) args.push('-label', `${v.n} ${v.side} ${v.date} ${v.d} m`, path.join(dir, v.file));
    args.push(path.join(dir, name));
    for (const [cmd, pre] of [['montage', []], ['magick', ['montage']]]) { const r = spawnSync(cmd, pre.concat(args)); if (!r.error && r.status === 0) { made.push(path.relative(ROOT, path.join(dir, name))); break; } }
  }
  return made.length ? made.join(', ') : null;
}

// ---- --walls: along each outer wall of a big building, a view square onto it every ~30 m (the side: where the wall faces)
async function wallViews(t, b) {
  const p = b.p, n = p.length, samples = [], S = 30;
  for (let i = 0; i < n; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 10) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L; let nx = uz, nz = -ux;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (pip(mx + nx * 0.5, mz + nz * 0.5, p)) { nx = -nx; nz = -nz; }
    if (BLD.some(o => o !== b && pip(mx + nx * 1.5, mz + nz * 1.5, o.p))) continue;   // a wall against a neighbouring part
    const k = Math.max(1, Math.round(L / S));
    for (let j = 0; j < k; j++) { const sl = (j + 0.5) * L / k, fx = ax + ux * sl, fz = az + uz * sl; samples.push({ fx, fz, ux, uz, nx, nz, half: L / k / 2, side: SIDES[Math.round(bearing(0, 0, nx, nz) / 45) % 8] }); }
  }
  const res = await pool(samples, 8, q => { const [lat, lon] = toLL(q.fx + q.nx * 16, q.fz + q.nz * 16); return meta(lat, lon, 14); }), seen = new Map();
  for (const m of res) if (m && !seen.has(m.pano_id)) { const [x, z] = toXZ(m.location.lat, m.location.lng); seen.set(m.pano_id, { pano: m.pano_id, date: m.date || '?', copyright: m.copyright, x, z }); }
  const found = [...seen.values()], tall = opt.h || Math.max(b.h, b.fl * 3, 4), views = [];
  for (const q of samples) {
    let best = null;
    for (const c of found) {
      const vx = c.x - q.fx, vz = c.z - q.fz, front = vx * q.nx + vz * q.nz, along = Math.abs(vx * q.ux + vz * q.uz), d = Math.hypot(vx, vz), year = parseInt(c.date) || 0;
      if (front < 6 || d > 50 || along > q.half + 15 || pip(c.x, c.z, b.p) || (opt.since && year < opt.since)) continue;
      const score = -year * 1000 + Math.abs(front - 18) + along * 0.5;
      if (!best || score < best.score) best = { ...c, score, d };
    }
    if (!best) continue;
    const top = Math.atan2(tall * 1.05 + 1 - EYE, best.d) * DEG, bot = Math.atan2(-EYE, best.d) * DEG;
    views.push({ ...best, side: q.side, heading: bearing(best.x, best.z, q.fx, q.fz), fov: opt.fov || clamp(2 * Math.atan((q.half + 4) / best.d) * DEG, 45, 110), pitch: opt.pitch ?? clamp((top + bot) / 2, -10, 40) });
  }
  return { views: views.filter((v, i) => !views.slice(0, i).some(u => u.pano === v.pano && Math.abs(wrap(u.heading - v.heading)) < 12)), found };
}

// ---- one target
async function run(arg) {
  const t = resolve(arg), slug = norm(opt.name || t.label).replace(/[^\p{L}\p{N}.]+/gu, '-').replace(/^-|-$/g, '') || 'view', dir = path.join(opt.out, slug);
  let views = [], found = [];
  if (opt.walls) {
    const b = buildingOf(t); if (!b) throw new Error(`--walls: no building of citydata.js at ${t.label}`);
    ({ views, found } = await wallViews(t, b)); t.building = { id: b.id, name: b.name, h: b.h, floors: b.fl };
  } else if (opt.at) {
    const [lat, lon] = toLL(t.x, t.z), m = await meta(lat, lon, 30);
    if (!m) throw new Error(`no panorama within 30 m of ${t.label}`);
    const [x, z] = toXZ(m.location.lat, m.location.lng), c = { pano: m.pano_id, date: m.date || '?', copyright: m.copyright, x, z, d: 20 };
    const hs = opt.heading !== undefined ? String(opt.heading).split(',').map(Number) : t.heading !== undefined ? [t.heading] : [0, 90, 180, 270];
    views = hs.map(h => ({ ...c, side: SIDES[Math.round(h / 45) % 8], heading: h, fov: opt.fov || t.fov || 90, pitch: opt.pitch ?? t.pitch ?? 0 }));
    found = [c];
  } else {
    const b = buildingOf(t); t.cx = b ? b.cx : t.x; t.cz = b ? b.cz : t.z;
    const rb = b ? Math.max(...b.p.map(([x, z]) => Math.hypot(x - t.cx, z - t.cz))) : (opt.w || t.w || 20) / 2;
    const probes = [[t.cx, t.cz, Math.max(30, rb + 10)]];
    for (const R of [rb + 15, rb + 40]) { const k = clamp(Math.round(2 * Math.PI * R / 25), 6, 16); for (let i = 0; i < k; i++) { const a = 2 * Math.PI * i / k; probes.push([t.cx + R * Math.sin(a), t.cz - R * Math.cos(a), 20]); } }
    const res = await pool(probes, 8, ([x, z, r]) => { const [lat, lon] = toLL(x, z); return meta(lat, lon, r); }), seen = new Map();
    for (const m of res) if (m && !seen.has(m.pano_id)) { const [x, z] = toXZ(m.location.lat, m.location.lng); seen.set(m.pano_id, { pano: m.pano_id, date: m.date || '?', copyright: m.copyright, x, z }); }
    found = [...seen.values()];
    const ideal = clamp(rb * 1.2, 20, 60), best = new Map();
    for (const c of found) {
      if (b && pip(c.x, c.z, b.p)) continue;
      c.d = b ? polyD(c.x, c.z, b.p) : Math.hypot(c.x - t.cx, c.z - t.cz);
      const year = parseInt(c.date) || 0;
      if (c.d < 8 || c.d > opt.far || (opt.since && year < opt.since)) continue;
      c.side = SIDES[Math.round(bearing(t.cx, t.cz, c.x, c.z) / 45) % 8]; c.score = -year * 1000 + Math.abs(c.d - ideal);
      if (!best.has(c.side) || c.score < best.get(c.side).score) best.set(c.side, c);
    }
    views = [...best.values()].sort((a, b) => a.score - b.score).slice(0, opt.n).sort((a, b) => SIDES.indexOf(a.side) - SIDES.indexOf(b.side)).map(c => ({ ...c, ...frame(c, t, b) }));
    t.building = b ? { id: b.id, name: b.name, h: b.h, floors: b.fl } : null;
  }
  const years = {}; for (const c of found) { const y = c.date.slice(0, 4); years[y] = (years[y] || 0) + 1; }
  console.log(`${t.label}: ${t.building ? `building #${t.building.id}${t.building.name ? ' ' + t.building.name : ''} (${t.building.h} m, ${t.building.floors} fl.)` : opt.at ? 'camera' : 'point'}; ${found.length} panoramas (${Object.entries(years).sort().map(([y, n]) => y + ': ' + n).join(', ')}) → ${views.length} views`);
  if (!views.length) return;
  fs.mkdirSync(dir, { recursive: true });
  views.forEach((v, i) => { v.n = i + 1; v.d = Math.round(v.d); v.file = `${String(v.n).padStart(2, '0')}_${v.side}_${v.date}_${v.pano.replace(/[^\w-]/g, '').slice(0, 10)}_h${Math.round(v.heading)}.jpg`; });
  for (const v of views) {
    const st = opt.dry ? 'dry' : await fetchImage(v, path.join(dir, v.file)), [lat, lon] = toLL(v.x, v.z);
    v.shot = shotOf(`${slug}-${v.n}`, v, v); v.lat = +lat.toFixed(7); v.lon = +lon.toFixed(7);
    console.log(`  ${v.n} ${v.side.padEnd(2)} ${v.date} ${String(v.d).padStart(3)} m  heading ${v.heading.toFixed(0)} fov ${v.fov.toFixed(0)} pitch ${v.pitch.toFixed(0)}  ${st}`);
  }
  if (opt.dry) return;
  const out = views.filter(v => fs.existsSync(path.join(dir, v.file)));
  fs.writeFileSync(path.join(dir, 'views.json'), JSON.stringify({ target: { label: t.label, x: +t.x.toFixed(1), z: +t.z.toFixed(1), building: t.building || null }, made: new Date().toISOString(),
    views: out.map(v => ({ file: v.file, pano: v.pano, date: v.date, copyright: v.copyright, side: v.side, x: +v.x.toFixed(1), z: +v.z.toFixed(1), lat: v.lat, lon: v.lon, d: v.d, heading: +v.heading.toFixed(1), fov: +v.fov.toFixed(0), pitch: +v.pitch.toFixed(1), shot: v.shot })) }, null, 1));
  fs.writeFileSync(path.join(dir, 'shots.txt'), `VW=${W} VH=${H} node tools/shots.js ${path.relative(ROOT, dir).split(path.sep).join('/')}/game 0 ${out.map(v => v.shot).join(' ')}\n`);
  const sh = out.length ? sheet(dir, out) : null;
  console.log(`  ${sh ? 'sheet ' + sh : 'no sheet (needs ImageMagick montage)'}; the same views in the game: ${path.relative(ROOT, path.join(dir, 'shots.txt'))}`);
}

let failed = 0;
for (const t of targets) { try { await run(t); } catch (e) { failed++; console.error(`${t}: ${hide(e.message)}`); } }
fs.writeFileSync(usageFile, JSON.stringify(usage, null, 1));
console.log(`${nMeta} metadata requests (free), ${nImg} images (${usage[month]} this month on this machine, ${FREE} free)`);
process.exit(failed ? 1 : 0);
