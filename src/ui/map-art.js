import { HX, HY } from '../core/env.js';
import { distance, fitPoint } from './map-nav.mjs';

const FONT = '"Golos Text", system-ui, sans-serif', INK = '#09202f', GOLD = '#ffc462';
const pinFont = '600 13px ' + FONT;
function pinText(ctx, name, w) {
  if (!name) return null;
  ctx.font = pinFont;
  let text = name;
  const max = Math.min(260, w - 80);
  if (ctx.measureText(text).width > max) {
    while (text.length && ctx.measureText(text + '…').width > max) text = text.slice(0, -1);
    text += '…';
  }
  return { text, width: ctx.measureText(text).width + 20 };
}
const pinLeft = (x, w, width) => Math.max(6, Math.min(w - width - 6, x - width / 2));
function plate(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(7, 24, 37, .92)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
}

// A north-up kilometre grid. The letters and numbers stay at the edge as
// the player zooms in, so even part of a square still has an address.
function drawGrid(ctx, { w, h, cx, cz, ppm }, on, night) {
  const x = w / 2 - (HX + cx) * ppm, y = h / 2 - (HY + cz) * ppm;
  const dx = HX * 2 * ppm, dy = HY * 2 * ppm, step = 1000 * ppm;
  ctx.save();
  ctx.lineWidth = 1;
  if (x > 0 || y > 0 || x + dx < w || y + dy < h) {
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(x, y, dx, dy);
    ctx.fillStyle = '#0e2332'; ctx.fill('evenodd');
    ctx.save(); ctx.clip('evenodd');
    ctx.strokeStyle = '#203849'; ctx.beginPath();
    for (let i = -h; i < w; i += 18) { ctx.moveTo(i, h); ctx.lineTo(i + h, 0); }
    ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#577383'; ctx.strokeRect(x, y, dx, dy);
  }
  if (on) {
    ctx.beginPath();
    for (let a = x + step; a < x + dx - 1; a += step) { ctx.moveTo(a, y); ctx.lineTo(a, y + dy); }
    for (let b = y + step; b < y + dy - 1; b += step) { ctx.moveTo(x, b); ctx.lineTo(x + dx, b); }
    ctx.strokeStyle = night ? '#d2f3ff60' : '#173d5375'; ctx.setLineDash([5, 5]); ctx.stroke();
    ctx.font = '600 11px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = (u, v, t) => {
      if (u < 10 || v < 9 || u > w - 10 || v > h - 9) return;
      if (u < x || v < y) ctx.fillStyle = '#bdd5e3';
      else { plate(ctx, u - 10, v - 9, 20, 18); ctx.fillStyle = '#e2f5fc'; }
      ctx.fillText(t, u, v);
    };
    for (let i = 0; i < 2 * HX / 1000; i++) {
      const a = x + step * i;
      if (Math.min(w, a + step) - Math.max(0, a) > 24)
        label((Math.max(0, a) + Math.min(w, a + step)) / 2, Math.max(13, y - 14), String.fromCharCode(65 + i));
    }
    for (let i = 0; i < 2 * HY / 1000; i++) {
      const b = y + step * i;
      if (Math.min(h, b + step) - Math.max(0, b) > 22)
        label(Math.max(14, x - 15), (Math.max(0, b) + Math.min(h, b + step)) / 2, String(i + 1));
    }
  }
  ctx.restore();
}

function scaleBar(ctx, { w, h, ppm }) {
  let m = 5;
  for (const step of [10, 20, 50, 100, 200, 500, 1000, 2000, 5000]) if (step * ppm <= Math.min(114, w / 4)) m = step;
  const len = m * ppm, x = 21, y = h - 21, text = distance(m).replace(',0 ', ' ');
  ctx.save(); ctx.font = '500 11px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  plate(ctx, x - 9, y - 12, len + ctx.measureText(text).width + 26, 24);
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3); ctx.lineTo(x + len, y + 3); ctx.lineTo(x + len, y - 3); ctx.stroke();
  ctx.fillText(text, x + len + 8, y); ctx.restore();
}

function playerArrow(ctx, x, y, yaw, size) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw); ctx.scale(size, size);
  ctx.fillStyle = '#06253977'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 2 * Math.PI); ctx.fill();
  ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke(); ctx.fillStyle = '#5de5ff'; ctx.fill();
  ctx.strokeStyle = 'white'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
}

// The dashed bearing goes under the live combat symbols. The marker itself
// stays visible above them. The minimap reserves its outer rim for the compass.
function waypoint(ctx, target, player, view, mini, line) {
  if (!target) return;
  const { w, h, ppm, cx, cz } = view;
  const X = x => w / 2 + (x - cx) * ppm, Y = z => h / 2 + (z - cz) * ppm;
  ctx.save();
  if (line) {
    ctx.setLineDash([5, 5]); ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(X(player.x), Y(player.z)); ctx.lineTo(X(target.x), Y(target.z));
    ctx.strokeStyle = '#35220dc9'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8; ctx.stroke();
  } else {
    const { x, y, edge, angle } = fitPoint(X(target.x), Y(target.z), w, h, mini ? 24 : 16, X(player.x), Y(player.z));
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = GOLD; ctx.strokeStyle = '#432803'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    if (edge) {
      ctx.rotate(angle); ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -7); ctx.lineTo(-3, 0); ctx.lineTo(-6, 7); ctx.closePath();
    } else {
      if (mini) ctx.scale(.75, .75);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-3, -5, -10, -10, -10, -16);
      ctx.arc(0, -16, 10, Math.PI, 2 * Math.PI); ctx.bezierCurveTo(10, -10, 3, -5, 0, 0);
    }
    ctx.fill(); ctx.stroke();
    if (!edge) { ctx.fillStyle = '#432803'; ctx.beginPath(); ctx.arc(0, -16, 4, 0, 2 * Math.PI); ctx.fill(); }
    ctx.restore();
    if (!mini && !edge && y > 65 && target.label) {
      ctx.font = pinFont; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const { text, width } = target.label, left = pinLeft(x, w, width);
      plate(ctx, left, y - 56, width, 25); ctx.fillStyle = GOLD; ctx.fillText(text, left + width / 2, y - 43);
    } else if (mini) {
      const text = distance(Math.hypot(target.x - player.x, target.z - player.z));
      ctx.font = '600 11px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const width = ctx.measureText(text).width + 10, top = y > h / 2 ? 17 : h - 33;
      plate(ctx, (w - width) / 2, top, width, 16); ctx.fillStyle = GOLD; ctx.fillText(text, w / 2, top + 8);
    }
  }
  ctx.restore();
}

export { drawGrid, pinLeft, pinText, playerArrow, scaleBar, waypoint };
