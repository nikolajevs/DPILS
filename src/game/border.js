import { P } from './player.js';
import { $ } from '../core/env.js';
import { EDGE, POSTS, RING, back } from '../landmarks/border-plan.mjs';
import { watch } from '../landmarks/border.js';

/* ---------- behind the line of the quarantine, on the page ----------
   The server says when you crossed it, how long till the drones may dive and how many of them are over you ('border',
   server/border.mjs). Here: the panel among those of the events (#edgeWarn, with an arrow back to the city), the alarm, the
   line on the maps, and the searchlight and the sentry of the nearest tower that turn to you (src/landmarks/border.js
   watch). The drones themselves are drawn as those of the raid (drones.js). */
const S = { on: false, end: 0, n: 0, beep: 0 };
function edgeSet(m) {
  const was = S.on; S.on = !!m.on; if (!m.on) { edgeClear(); return; }
  S.end = performance.now() + (m.left || 0); S.n = m.n || 0; if (!was) S.beep = 0;
}
function edgeClear() { S.on = false; $('edgeWarn').hidden = true; watch(null); }

const write = (e, s) => { if (e.textContent !== s) e.textContent = s; };
// every frame of the fight; tone: of mp.js, dead: nothing to warn of
function edgeTick(now, tone, dead) {
  if (!S.on) return; if (dead) { edgeClear(); return; }
  const left = Math.max(0, S.end - now), { p, d } = back(P.x, P.z), a = Math.atan2(P.x - p[0], P.z - p[1]) - P.yaw;
  $('edgeArrow').style.transform = 'rotate(' + (-a).toFixed(3) + 'rad)';
  write($('edgeTitle'), left ? 'ЗОНА КАРАНТИНА' : 'ДРОНЫ АТАКУЮТ');
  write($('edgeSub'), left ? 'Вернитесь в город. Дроны атакуют через ' + Math.ceil(left / 1000) + ' с' : 'Назад в город: ' + Math.max(1, Math.round(d)) + ' м' + (S.n ? ' · дронов над вами: ' + S.n : ''));
  $('edgeWarn').hidden = false; watch([P.x, P.y - 0.9, P.z]);
  if (now >= S.beep) { S.beep = now + (left < 2500 ? 420 : 900); tone(760, 560, 0.2, 0.16, 'square'); }
}
/* On the maps: the land behind the line in a red shade, the line itself red and dashed, the posts on the roads: a round sign with
   a bar where one drives through to the booms, a short bar across a street that is shut for good (only from ppm 0.12 on: the
   whole city in one picture keeps the round ones) */
function edgeMap(ctx, cx, cz, ppm, w, h) {
  const X = x => w / 2 + (x - cx) * ppm, Y = z => h / 2 + (z - cz) * ppm, r = Math.hypot(w, h) / 2 / ppm; if (Math.max(Math.abs(cx), Math.abs(cz)) + r < EDGE - 160) return;
  const ring = () => { RING.forEach(([x, z], i) => { if (i) ctx.lineTo(X(x), Y(z)); else ctx.moveTo(X(x), Y(z)); }); ctx.closePath(); };
  ctx.save(); ctx.beginPath(); ctx.rect(X(-EDGE), Y(-EDGE), 2 * EDGE * ppm, 2 * EDGE * ppm); ring(); ctx.fillStyle = 'rgba(150, 20, 16, .2)'; ctx.fill('evenodd');
  ctx.beginPath(); ring(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(214, 48, 40, .9)'; ctx.setLineDash([7, 5]); ctx.stroke(); ctx.setLineDash([]);
  for (const p of POSTS) {
    const x = X(p.O[0]), y = Y(p.O[1]); if (x < -12 || y < -12 || x > w + 12 || y > h + 12) continue; const big = p.boom || p.kind === 'live'; if (!big && ppm < 0.12) continue;
    if (big) { const k = ppm < 0.12 ? 4.5 : 6.5; ctx.beginPath(); ctx.arc(x, y, k, 0, 6.283); ctx.fillStyle = '#d63028'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(x - k * 0.55, y - k * 0.18, k * 1.1, k * 0.36); continue; }
    const k = 5; ctx.beginPath(); ctx.moveTo(x - p.V[0] * k, y - p.V[1] * k); ctx.lineTo(x + p.V[0] * k, y + p.V[1] * k); ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#d63028'; ctx.stroke();
  }
  ctx.restore();
}

export { edgeClear, edgeMap, edgeSet, edgeTick };
