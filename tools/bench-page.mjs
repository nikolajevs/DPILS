/* What tools/bench.mjs runs in the page. Each function is sent there as its text: nothing from outside it. */

/* The frame as it is, for ms: the work of the card and of the processor, the mean without the longest eighth */
export async function frame(ms) {
  const C = window.__city, F = C.PERF, gpu = [], cpu = [], all = []; let told = F.cards, no = F.frames, seen = 0, from = 0, last = 0;
  await new Promise(done => { const step = now => {
    if (told !== F.cards) { told = F.cards; if (from) gpu.push(F.card); }
    if (no !== F.frames) { no = F.frames; if (++seen > 12) { if (from) { all.push(now - last); cpu.push(F.last); } else from = now; last = now; } }
    if (from && now - from > ms) done(); else requestAnimationFrame(step);
  }; requestAnimationFrame(step); });
  const mean = a => { a.sort((x, y) => x - y); const n = a.length - (a.length >> 3); let s = 0; for (let i = 0; i < n; i++) s += a[i]; return +(s / Math.max(1, n)).toFixed(2); };
  return { gpu: mean(gpu), cpu: mean(cpu), frame: mean(all), frames: cpu.length, longest: +Math.max(...all).toFixed(1), calls: F.calls, tris: F.tris, level: C.GFX.name, at: C.dayInfo().clock };
}

/* A run from (x, z) towards (tx, tz) at v m/s for ms, the head turning from side to side: the spread of the frames. Put the
   player at its start first (/at): the server takes back one who jumps, and the camera then stands in two places by turns */
export async function walk({ x, z, tx, tz, v = 6, ms = 20000 }) {
  const C = window.__city, P = C.P, F = C.PERF, way = Math.hypot(tx - x, tz - z) / v * 1000, head = Math.atan2(x - tx, z - tz), t0 = performance.now(), cpu = [], all = []; let last = t0, no = F.frames;
  await new Promise(done => { const step = now => {
    const t = performance.now() - t0, k = Math.min(1, t / way); if (F.frames !== no) { no = F.frames; all.push(now - last); cpu.push(F.last); last = now; }
    P.x = x + (tx - x) * k; P.z = z + (tz - z) * k; P.y = C.walkLift(P.x, P.z) + 1.7; P.yaw = head + 0.9 * Math.sin(t / 900); P.pitch = 0.05 * Math.sin(t / 700);
    if (t > Math.min(way, ms)) done(); else requestAnimationFrame(step);
  }; requestAnimationFrame(step); });
  const of = a => { a = a.slice(5).sort((p, q) => p - q); const at = p => +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1); return { mean: +(a.reduce((s, b) => s + b, 0) / a.length).toFixed(2), half: at(0.5), nine: at(0.9), hundredth: at(0.99), longest: at(1) }; };
  return { frames: all.length, cpu: of(cpu), frame: of(all), over25: all.filter(b => b > 25).length };
}

/* One instant drawn again with each of the switches that put back an older way: how many points of the scene (before the
   passes after it) differ, how many of them by more can be seen, by how much at most, and where */
export async function same() {
  const C = window.__city, R = C.renderer, T = C.PP.rt, W = C.PP.w, H = C.PP.h, half = Float32Array.from({ length: 65536 }, (_, h) => { const e = h >> 10 & 31, m = h & 1023; return (h >> 15 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24); });
  const shot = () => { C.renderFrame(); C.renderFrame(); const b = new Uint16Array(4 * W * H); R.readRenderTargetPixels(T, 0, 0, W, H, b); return b; };
  const against = (p, q) => { let n = 0, seen = 0, most = 0, x0 = W, y0 = H, x1 = 0, y1 = 0; for (let i = 0; i < p.length; i += 4) { let d = 0; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(half[p[i + k]] - half[q[i + k]])); if (d > 1e-3) n++; if (d > most) most = d; if (d > 0.02) { seen++; const x = (i >> 2) % W, y = H - 1 - Math.floor((i >> 2) / W); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } return { points: n, seen, most: +most.toFixed(3), ...(seen && { where: [x0, y0, x1, y1] }) }; };
  const S = { 'KEPT.off': v => { C.KEPT.off = v; }, 'UPLOADS.off': v => { C.UPLOADS.off = v; }, 'ORDER.apart': v => { C.ORDER.apart = v; }, 'ORDER.once': v => { C.ORDER.once = v; }, 'ORDER.off': v => { C.ORDER.off = v; }, 'UNITS.off': v => { C.UNITS.off = v; } };
  await new Promise(r => requestAnimationFrame(r)); const now = shot(), out = { 'the same again': against(now, shot()) };
  for (const k in S) { S[k](true); try { out[k] = against(now, shot()); } finally { S[k](false); } }
  return out;
}

/* The work of the card on every draw of a frame, by what is drawn: [ms a frame, draws, triangles, what], and by pass. Draws
   lie over one another on the card, so the sum is a little more than the frame. Only of the sources (not of dist/). */
export async function draws(frames) {
  const C = window.__city, R = C.renderer, gl = R.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), T = ext && ext.TIME_ELAPSED_EXT, { OCC } = await import('/src/render/occlusion.js');
  if (!ext) return { error: 'this browser does not time the card' };
  const proto = Object.getPrototypeOf(gl), begin = proto.beginQuery, end = proto.endQuery, draw = R.renderBufferDirect; let mine = false, n = 0;
  gl.beginQuery = (t, q) => { begin.call(gl, t, q); if (!mine) end.call(gl, t); }; gl.endQuery = t => { if (mine) end.call(gl, t); };   // the query of the page round the whole frame: two may not lie in one another
  const free = [], wait = [], sums = new Map();
  const what = (cam, sc, mat, o) => {
    let hand = false, name = o.name; for (let p = o; p; p = p.parent) { if (p === C.camera) hand = true; name ||= p.name; }
    const pass = OCC.shadow ? 'shadow' : hand ? 'hand' : OCC.main && cam === C.camera ? 'city' : sc.children.length === 1 && mat.isShaderMaterial ? 'pass' : 'other';
    return `${pass} | ${o.isBatchedMesh ? 'batch' : o.isInstancedMesh ? 'instances' : o.isSkinnedMesh ? 'skinned' : 'mesh'} | ${mat.name || mat.type} | ${mat.isShaderMaterial ? (/\w*uniform[^;]*;/.exec(mat.fragmentShader) || [''])[0].slice(0, 40) + ' ' + (R.getRenderTarget()?.width || '') : String(mat.customProgramCacheKey?.() || '').replace(/^function[^]*/, '')} | ${(name || '').slice(0, 32)}`;
  };
  R.renderBufferDirect = function (cam, sc, geo, mat, o, g) {
    const q = free.pop() || gl.createQuery(), t = R.info.render.triangles, k = what(cam, sc, mat, o); mine = true; begin.call(gl, T, q);
    try { draw.call(this, cam, sc, geo, mat, o, g); } finally { end.call(gl, T); mine = false; } wait.push([q, k, R.info.render.triangles - t]);
  };
  const read = () => { while (wait.length && gl.getQueryParameter(wait[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, k, t] = wait.shift(), s = sums.get(k) || [0, 0, 0]; s[0] += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; s[1]++; s[2] += t; sums.set(k, s); free.push(q); } };
  try {
    await new Promise(done => { const step = () => { read(); if (++n > frames) { R.renderBufferDirect = draw; if (!wait.length) return done(); } requestAnimationFrame(step); }; requestAnimationFrame(step); });
  } finally { R.renderBufferDirect = draw; delete gl.beginQuery; delete gl.endQuery; for (const q of free) gl.deleteQuery(q); }
  const by = {}, rows = [...sums].map(([k, [ms, c, t]]) => { const p = k.split(' ')[0]; by[p] = +((by[p] || 0) + ms / frames).toFixed(2); return [+(ms / frames).toFixed(3), +(c / frames).toFixed(1), Math.round(t / frames), k]; }).sort((a, b) => b[0] - a[0]);
  return { by, rows: rows.slice(0, 50) };
}

/* Until the next call the player sprints (11 m/s) between (x, z) and (tx, tz) and looks about as in a fight: along the way with a sway, and every
   1.3 s a flick of 90 to 180° within a fifth of a second. The steps of a player (tools/bench.mjs play) go on meanwhile. Without a
   place only the head is thrown about, and the keys carry him (a respawn). null: he stops */
export function move(q) {
  const C = window.__city, P = C.P, me = window.__move = (window.__move || 0) + 1; if (!q) return;
  const { x = P.x, z = P.z, tx = x, tz = z - 1, v = 11 } = q, there = q.x != null, len = Math.hypot(tx - x, tz - z), t0 = performance.now(), head = Math.atan2(x - tx, z - tz), turns = [0, 2.2, -1.6, 3.14, 0.4, -2.6, 1.5]; let was = 0, k0 = -1, from = 0;
  const step = () => {
    if (window.__move !== me) return; requestAnimationFrame(step); if (C.STATE.mpDead) return;
    const t = (performance.now() - t0) / 1000, s = t * v % (2 * len), k = (s > len ? 2 * len - s : s) / len, n = Math.floor(t / 1.3), to = turns[n % turns.length];
    if (n !== k0) { from = was; k0 = n; } const f = Math.min(1, (t - n * 1.3) / 0.2); was = from + (to - from) * f * f * (3 - 2 * f);
    if (there) { P.x = x + (tx - x) * k; P.z = z + (tz - z) * k; P.y = C.walkLift(P.x, P.z) + 1.7; }
    P.yaw = head + was + 0.2 * Math.sin(t * 5); P.pitch = 0.08 * Math.sin(t * 3);
  }; requestAnimationFrame(step);
}

/* The frames that came late (over 40 ms) from now on, into window.__late: [the step and what lay over the city, the time since the
   frame before, the work of the page's processor in it, the programs so far, the second]. Over the city: «card» the start card,
   «dark» the dark screen of a respawn, «dead» the screen of the dead; nothing of these: the player sees every late frame */
export function late() {
  const C = window.__city, S = C.STATE, L = window.__late = { mark: '', list: [], on: true, seen: {}, t0: performance.now() }, cover = document.getElementById('mpCover'); let last = 0, was = '';
  const over = () => (!S.started ? S.warmView ? ' (card)' : ' (lobby)' : cover && !cover.hidden && !cover.classList.contains('out') ? ' (dark)' : S.mpDead ? ' (dead)' : '');
  const step = now => {
    const d = now - last, k = L.mark + was, o = over(); if (o !== was) { was = o; performance.mark('STEP ' + L.mark + o); }
    if (last) { const s = L.seen[k] ||= { frames: 0, longest: 0, ms: 0 }; s.frames++; s.ms = Math.round(s.ms + d); s.longest = Math.max(s.longest, Math.round(d)); if (d > 40) { L.list.push([k, Math.round(d), Math.round(C.PERF.last), C.renderer.info.programs.length, +((now - L.t0) / 1000).toFixed(2)]); performance.mark('LATE ' + k + ' ' + Math.round(d)); } }
    last = now; if (L.on) requestAnimationFrame(step);
  }; requestAnimationFrame(step);
}
