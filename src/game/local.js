import { createGame } from '../../server/game.mjs';
import { makePhysics } from '../../server/physics.mjs';
import { ARENAS } from '../../server/arenas.mjs';
import { DAY_MS } from '../../server/daycycle.mjs';
import { buildingAt } from '../world/data.js';
import { terrainH, walkLift } from '../world/terrain.js';
import { C } from '../core/env.js';
import { LAD } from '../buildings/ladders.js';
import { foliageFromData } from '../../server/foliage.mjs';
import { archTraceGround } from '../world/rigas-arch-profile.mjs';
import { nadeWater } from './nade-water.js';
import { depthAt } from '../world/water-body.js';

/* ---------- the game against bots, with no server ----------
   The rules of the game are the ones of the server (server/game.mjs: the same code runs here, in the page): the page
   gets a connection that looks like a WebSocket but leads to a game in the page itself, with the bots in it. The city for
   the game is the one already built: its houses and its ground. */
// the game stands on the same ground as the walk: walkLift carries the sidewalks, the platforms and steps, the
// fortress ramparts, the speedway and the bridge decks (prev = the query height less an eye, so a deck is taken only
// by one already on it). Bullets, grenades and bots therefore meet the city the body stands in, not the raw lidar grid.
const ground = (x, z, y = null) => walkLift(x, z, y == null ? null : y - 1.7);
// the bots also look through the greenery (server/foliage.mjs, from the same data files as the server, built once at the
// first training) and climb the page's own fire ladders (src/buildings/ladders.js: the very ones drawn)
let leaves = null;
const world = { ...makePhysics(buildingAt, (x, z, y) => archTraceGround(x, z, y, ground(x, z, y)), nadeWater), buildingAt, ground, ladders: () => LAD, water: nadeWater, waterDepth: depthAt,   // water: the surface a car left in it settles under; waterDepth: the bed a drowned car lies on (game.mjs 'park')
  get foliage() { return leaves || (leaves = foliageFromData(C, window.LIDAR_TREES, window.PARKS, terrainH)); } };
// opts: { bots, level: easy | normal | hard, arena: center | fortress | station | '', time: auto | 0 | 1 | 2 }
// time 'auto': the game keeps the clock of the server's day (server/daycycle.mjs); a fixed time of day needs no clock
class LocalSocket {
  constructor(opts) {
    this.readyState = 0; this.closed = false;
    void world.foliage;   // the greenery for the bots' eyes, built before the bots look
    // the light the bots see by: the server's day for «авто», else the fixed time of day (0 day, 1 evening, 2 night)
    this.game = createGame({ world, arena: ARENAS[opts.arena] || null, level: opts.level, name: 'Тренировка с ботами', maxPlayers: 64, day: opts.time === 'auto' ? { len: DAY_MS } : null, light: opts.time === 'auto' ? null : [1, 0.75, 0.45][+opts.time] ?? 1 });
    this.h = this.game.attach({ send: s => this.deliver(s), close: () => this.close() });
    for (let i = 0; i < Math.max(0, Math.min(63, opts.bots | 0)); i++) this.game.addBot(opts.level);   // 63 bots + you = the 64 places
    setTimeout(() => { if (this.closed) return; this.readyState = 1; if (this.onopen) this.onopen(); }, 0);
  }
  deliver(s) { setTimeout(() => { if (!this.closed && this.onmessage) this.onmessage({ data: s }); }, 0); }   // later, as a network would
  send(s) { if (!this.closed) this.h.message(s); }
  close() { if (this.closed) return; this.closed = true; this.readyState = 3; this.h.close(); this.game.stop(); if (this.onclose) this.onclose(); }
}
export const openLocal = opts => new LocalSocket(opts);
