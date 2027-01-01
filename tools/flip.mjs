#!/usr/bin/env node
/* Two ways of drawing held against each other while the autopilot plays: a switch of the page is turned every second, and every frame is counted for
   the way it was made by. The clock of a laptop wanders by a fifth from run to run, more than most changes are worth; here both ways have the
   same minute, the same heat and the same street.

   Run: CHROME=<folder> DIST=1 node tools/bench.mjs      (the bench stays open; tools/bench.mjs)
        node tools/flip.mjs fight 60                      the large works by turns or all at once (src/core/turns.mjs)
        node tools/flip.mjs run 45 KEPT                   another switch of window.__city that has `off`: KEPT, UPLOADS, UNITS, turns
        node tools/flip.mjs run 45 'JS for the old way' 'JS for the new way'
   Nothing else may run on the machine meanwhile. The time under the dark screen and on the screen of the dead does not count. */
const [scene = 'fight', sec = '45', a = 'turns', b] = process.argv.slice(2), PORT = process.env.BENCH_PORT || 8781, old = b ? a : `window.__city.${a}.off = true`, now = b || `window.__city.${a}.off = false`;
const post = async (what, body) => { const r = await (await fetch(`http://127.0.0.1:${PORT}/__bench/${what}`, { method: 'POST', body })).json(); if (r.error) { console.error(r.error); process.exit(1); } return r; };
await post('eval', `(() => {
  const C = window.__city, F = C.PERF, S = C.STATE, A = { old: [[], []], now: [[], []] }, set = { old() { ${old} }, now() { ${now} } }, order = ['old', 'now', 'now', 'old'];
  let i = 0, k = order[0], at = performance.now(), last = 0, no = 0, on = true; set[k]();
  const step = t => {
    if (!on) return; requestAnimationFrame(step);
    if (t - at > 1000) { at = t; k = order[++i % 4]; set[k](); last = 0; return; }
    if (no === F.frames) return; no = F.frames; if (last && t - at > 120 && !S.mpDead && !S.warmView) { A[k][0].push(t - last); A[k][1].push(F.last); } last = t;
  };
  requestAnimationFrame(step); window.__flip = () => { on = false; set.now(); return A; }; return 1;
})()`);
await post('pilot', JSON.stringify({ scene, sec: +sec, f4: false, shot: false })); const { result } = await post('eval', 'window.__flip()');
const at = (s, p) => s[Math.min(s.length - 1, Math.floor(s.length * p))], up = l => [...l].sort((p, q) => p - q), sum = l => l.reduce((s, v) => s + v, 0);
console.log(scene.padEnd(8) + ['FPS', 'worst 1%', 'mid ms', 'p95', 'p99', '>25 ms %', '>34 ms %', 'cpu mid', 'cpu p95', 'cpu p99', 'frames'].map(h => h.padStart(10)).join(''));
for (const [k, [gap, cpu]] of Object.entries(result)) {
  const g = up(gap), c = up(cpu), w = g.slice(-Math.ceil(g.length / 100)), over = v => 100 * g.filter(x => x > v).length / g.length;
  console.log(k.padEnd(8) + [g.length * 1000 / sum(g), 1000 * w.length / sum(w), at(g, 0.5), at(g, 0.95), at(g, 0.99), over(25), over(34.9), at(c, 0.5), at(c, 0.95), at(c, 0.99)].map(v => v.toFixed(1).padStart(10)).join('') + String(g.length).padStart(10));
}
