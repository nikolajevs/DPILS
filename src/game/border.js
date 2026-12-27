import { P } from './player.js';
import { $ } from '../core/env.js';
import { LINE, Z0, Z1, bdAt } from '../landmarks/border-plan.mjs';
import { watch } from '../landmarks/border.js';

/* ---------- behind the line of the quarantine post, on the page ----------
   The server says when you crossed it and how long till the next shot ('border', server/border.mjs). Here: the panel among
   those of the events (#edgeWarn, with an arrow back to the city), the alarm, the line on the maps, and the searchlight and
   the marksman of the tower that turn to you (src/landmarks/border.js watch). */
const S = { on: false, end: 0, shots: 0, beep: 0 };
function edgeSet(m) {
  const was = S.on; S.on = !!m.on; if (!m.on) { edgeClear(); return; }
  S.end = performance.now() + (m.left || 0); S.shots = m.shots || 0; if (!was) S.beep = 0;
}
function edgeClear() { S.on = false; $('edgeWarn').hidden = true; watch(null); }

// the nearest point of the line: the way back
function back(x, z) {
  let best = LINE[0], bd = Infinity;
  for (let i = 1; i < LINE.length; i++) { const [ax, az] = LINE[i - 1], dx = LINE[i][0] - ax, dz = LINE[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), p = [ax + dx * t, az + dz * t], d = Math.hypot(x - p[0], z - p[1]); if (d < bd) { bd = d; best = p; } }
  return { p: best, d: bd };
}
const write = (e, s) => { if (e.textContent !== s) e.textContent = s; };
// every frame of the fight; tone: of mp.js, dead: nothing to warn of
function edgeTick(now, tone, dead) {
  if (!S.on) return; if (dead) { edgeClear(); return; }
  const left = Math.max(0, S.end - now), { p, d } = back(P.x, P.z), a = Math.atan2(P.x - p[0], P.z - p[1]) - P.yaw;
  $('edgeArrow').style.transform = 'rotate(' + (-a).toFixed(3) + 'rad)';
  write($('edgeTitle'), S.shots ? 'СНАЙПЕР ВЕДЁТ ОГОНЬ' : 'ЗОНА КАРАНТИНА');
  write($('edgeSub'), S.shots ? 'Назад в город: ' + Math.max(1, Math.round(d)) + ' м' : 'Вернитесь в город. Огонь через ' + Math.ceil(left / 1000) + ' с');
  $('edgeWarn').hidden = false; watch([P.x, P.y - 0.9, P.z]);
  if (now >= S.beep) { S.beep = now + (S.shots || left < 2500 ? 420 : 900); tone(760, 560, 0.2, 0.16, 'square'); }
}
// the closed line on the maps, red and dashed, and the post on the road
function edgeMap(ctx, cx, cz, ppm, w, h) {
  const X = x => w / 2 + (x - cx) * ppm, Y = z => h / 2 + (z - cz) * ppm; if (X(LINE[0][0]) > w + 60 || Y(Z0) > h || Y(Z1) < 0) return;
  ctx.save(); ctx.beginPath(); LINE.forEach(([x, z], i) => { if (i) ctx.lineTo(X(x), Y(z)); else ctx.moveTo(X(x), Y(z)); });
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(214, 48, 40, .9)'; ctx.setLineDash([7, 5]); ctx.stroke(); ctx.setLineDash([]);
  const [px, pz] = bdAt(0, 0), x = X(px), y = Y(pz); ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 6.283); ctx.fillStyle = '#d63028'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(x - 3.6, y - 1.2, 7.2, 2.4); ctx.restore();
}

export { edgeClear, edgeMap, edgeSet, edgeTick };
