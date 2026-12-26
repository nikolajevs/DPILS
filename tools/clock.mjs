/* A clock for the tests of what the game does by its own timers (setInterval, setTimeout, Date.now): from the import on
   they stand still, and wait(ms) runs them ahead as fast as the machine can. Twelve seconds of a fight take one, and a slow
   machine cannot be late for a check. Import it before a game is made; performance.now and setImmediate stay real.
   (Node 22 warns that MockTimers is experimental; it is stable from Node 23.) */
import { mock } from 'node:test';

const STEP = 5;   // ms: finer than any timer of the game
mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: Date.now() });
export async function wait(ms) {
  for (let left = ms; left > 0; left -= STEP) { mock.timers.tick(Math.min(STEP, left)); await new Promise(setImmediate); }   // setImmediate: what the timers set going (promises, files) goes on in between
}
