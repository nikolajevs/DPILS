/* Whose turn it is to go to the video card (src/render/first-draw.js). wait: a thing → { tile: { visible }, bytes }, in the order they were built;
   left: bytes for this frame; inSight(thing): the eye looks at the place where it stands. What should be seen already goes first (shown); then what is
   hidden yet, but not where the eye would see it for a frame (going). The one that goes over the limit still goes, or a large one would never. Those
   that go are taken out of wait */
export function turns(wait, left, inSight) {
  const shown = [], going = [];
  for (const [o, w] of wait) { if (left <= 0) break; if (!w.tile.visible) continue; wait.delete(o); left -= w.bytes; shown.push([o, w]); }
  for (const [o, w] of wait) { if (left <= 0) break; if (w.tile.visible || inSight(o)) continue; wait.delete(o); left -= w.bytes; going.push(o); }
  return { shown, going };
}
