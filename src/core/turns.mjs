/* ---------- one large work a frame ----------
   Much of what the city needs is not done every frame: the picture of the wet street every second one, the maps of the sun some times a
   second, the map of the grass every 8 m, a side of the street cube, the levels of the details, the small map, the houses near the eye being built. Each
   alone is a few milliseconds. But each chose its frame by itself, and where three of them met in one frame it took twice or
   three times as long as its neighbours: those frames of 30 to 60 ms were the stutter of a run (tools/play.mjs run fight, 2027-01-01).

   Here they ask. turn(name, patience): whether the work may begin in this frame. The first one that asks has the frame; the others wait
   for the next, each no longer than its patience (frames), after that it goes whatever else there is. The picture of the street
   is the largest and the most frequent, so its frame is known beforehand: begin(true).
   TURNS.off = true (window.__city.turns): everybody goes at once, to compare. free: nobody sees the frames (the dark screen of a spawn) */
const TURNS = { off: false, held: 0 }, waited = new Map();
let busy = '', free = false;
function begin(street, hidden = false) { busy = street ? 'street' : ''; free = hidden; }
function turn(name, patience = 3) {
  if (TURNS.off || free) return true;
  const n = waited.get(name) || 0;
  if (busy && busy !== name && n < patience) { waited.set(name, n + 1); TURNS.held++; return false; }
  waited.delete(name); busy ||= name; return true;
}
const taken = () => !TURNS.off && !free && !!busy;   // for what can do a little or much (lazy-tiles.js)

export { TURNS, begin, taken, turn };
