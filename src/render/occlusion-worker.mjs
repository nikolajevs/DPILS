/* Beside the page: what the houses hide from the eye (src/render/horizon.mjs), for src/render/occlusion.js. The first
   message brings the houses, the boxes and the margins; every other one is an eye { x, y, z, m, hidden, slices }, sent
   back with its answer in the two arrays. */
import { Horizon } from './horizon.mjs';

let hz = null;
self.onmessage = ({ data: m }) => {
  if (m.houses) { hz = new Horizon(m.houses, m.boxes, m.margins); self.postMessage({ ready: true }); return; }
  m.near = hz.look(m.x, m.y, m.z, m.m, m.hidden, m.slices);
  self.postMessage(m, [m.hidden.buffer, m.slices.buffer]);
};
