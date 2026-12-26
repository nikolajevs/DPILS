/* The protection of a player whose page measures the video card (gpu-test.js): he stands still for a minute with half of
   the picture missing, and the bots shot him before the table was there. The server keeps it (quiet, server/game.mjs),
   mp.js carries the words. ask(on) → { on, why, left }: whether it is given, else why not ('hurt', 'again', 'car',
   'event') and for how many milliseconds; null where no server answers (an older one, no fight). */
const quietNet = { send: null, got: null };
const ask = on => new Promise(done => {
  if (!quietNet.send || !quietNet.send(on) || !on) { done(null); return; }
  const late = setTimeout(() => { quietNet.got = null; done(null); }, 2500);
  quietNet.got = m => { clearTimeout(late); quietNet.got = null; done(m); };
});
export { quietNet, ask };
