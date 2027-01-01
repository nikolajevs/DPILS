/* Combat geometry: the rules, the weapons and the hitboxes. The hitboxes (HIT, rayHit) are shared with the page
   (src/game/mp.js imports them); the weapons table is kept in step with the copy there by hand. */
export const RULES = {
  maxPlayers: 64, hp: 100, bodyDmg: 22, headDmg: 130, range: 160, fireGapMs: 85, respawnMs: 3000, protectMs: 2500,
  runSpeed: 11, tickHz: 15,
};
// the health comes back by itself, to people and bots alike: delayMs after the last damage of any kind (a bullet, a fall, the
// fire, the storm outside the circle) it grows up to RULES.hp; new damage stops it and the wait starts again. The worse
// the wound the faster it closes: `fast` hp a second near zero, evenly down to `slow` at the full (regenRate) — from 40
// hp it is 19 s to 70 and 55 s to 100. Much slower than a med kit (50 hp at once), so the kit still decides a fight; the
// wait is longer than the longest pause of the page's auto kit (autoHealDelay, 5 s), or that kit would never be spent
export const REGEN = { delayMs: 6000, fast: 3, slow: 0.5 };
export const regenRate = hp => REGEN.slow + (REGEN.fast - REGEN.slow) * (1 - Math.max(0, Math.min(RULES.hp, hp)) / RULES.hp);
// the check of the video card on a player's page (quiet, server/game.mjs): protected for ms at most, once in againMs, if he neither fought nor was hurt for calmMs; a step of so many metres ends it; afterMs: what is left of it at a proper end
export const QUIET = { ms: 120000, againMs: 180000, calmMs: 5000, step: 1.5, afterMs: 3000 };
// where somebody appears (spawnPick in server/game.mjs), metres. human: a fresh body keeps this far from a living foe
// when a human is in the pair (a bot from the player, the player from a bot); gap: two bots keep this far apart;
// far: past it every spot is as good — the pick among them is random, so the bots spread rather than heap in the one
// farthest corner; seen: a foe within this with a clear line to the spot would watch the body come up — such a spot
// is the last choice (looks: how many of the best spots get the costly line check); clear: a player who appears
// sends the idle bots within this elsewhere; zone: the radius of a base of an arena — its share of the arena radius,
// at least zone[1], at most zone[2]; baseBonus: a spot at a base beats one in the open arena by this much
export const SPAWN = { human: 70, gap: 30, far: 140, seen: 160, looks: 6, jitter: 25, clear: 60, zone: [0.1, 8, 40], baseBonus: 25, tries: 32 };
// the open city of the server (hubs): the bots come up farther from the people than in an arena and are moved farther off the
// spot where one appears; place: and that far from the places of the map the people choose to appear at (src/ui/places.mjs)
export const SPAWN_CITY = { human: 120, clear: 100, place: 110, seen: 200 };
/* the bots nobody can meet: farther than `away` metres from every human, out of any fight and any event, a bot thinks every
   `every`-th tick only, for the whole time at once (game.mjs stepBots). They were most of the bots and most of the load */
export const BOT_FAR = { away: 260, every: 4, look: 500 };
// the districts of the bots of the open city on the server (index.mjs passes them as opts.hubs): a bot is born, and
// comes back after each death, in the district that has the fewest of its share (w of the sum) and fights and roams
// within that disc. There are nearly as many districts as bots and they cover the whole city: a district holds one to
// three bots (the centre six), so they do not gather in heaps. The training of the page keeps the one field round the
// square (no hubs). The centres stand on streets and squares (most of each disc walkable); loot: the pickups of the
// district (loot.mjs), 12 unless given
export const BOT_HUBS = [
  { name: 'Центр', cx: -1487, cz: 1263, r: 450, w: 7 },
  { name: 'Крепость', cx: -2650, cz: -250, r: 420, w: 3 },
  { name: 'Химия · Дворец культуры', cx: 800, cz: -500, r: 400, w: 3 },
  { name: 'Вокзал', cx: -800, cz: 820, r: 320, w: 2 },
  { name: 'Грива', cx: -1500, cz: 2550, r: 380, w: 2 },
  { name: 'Форштадт', cx: -1250, cz: -2100, r: 420, w: 2 },
  { name: 'Спидвей · Vārpa', cx: 250, cz: 450, r: 350, w: 2 },
  { name: 'Пороховка', cx: 1100, cz: -1300, r: 380, w: 2 },
  { name: 'Олимпийский центр', cx: -1490, cz: 480, r: 300, w: 2 },
  { name: 'Центральный парк', cx: -730, cz: 1470, r: 340, w: 2 },
  { name: 'Церковная горка', cx: 56, cz: 1214, r: 380, w: 2 },
  { name: 'Региональная больница', cx: 3184, cz: -1719, r: 310, w: 1 },
  { name: 'Стропское озеро', cx: 2600, cz: -3000, r: 380, w: 1 },
  { name: 'Озеро Губищес', cx: 1380, cz: -110, r: 320, w: 2 },
  { name: 'Воздушный мост', cx: -587, cz: -1678, r: 350, w: 2 },
  { name: 'Белый лебедь', cx: -330, cz: 1650, r: 330, w: 2, loot: 8 },
  { name: 'Теплоцентраль №1', cx: -1050, cz: 1850, r: 300, w: 1, loot: 8 },
  { name: 'Локомотивное депо', cx: -450, cz: -720, r: 330, w: 1, loot: 8 },
  { name: 'Автобусный парк', cx: -1250, cz: -780, r: 360, w: 1, loot: 8 },
  { name: 'Motoru iela', cx: -2250, cz: -820, r: 340, w: 1, loot: 8 },
  { name: 'Kārklu iela', cx: -1850, cz: -60, r: 330, w: 1, loot: 8 },
  { name: 'Dīķu iela', cx: -750, cz: 200, r: 330, w: 1, loot: 8 },
  { name: 'A. Pumpura iela', cx: -150, cz: -180, r: 340, w: 2, loot: 8 },
  { name: 'Višķu iela', cx: -250, cz: -1200, r: 350, w: 1, loot: 8 },
  { name: 'Šaurā iela', cx: 380, cz: -1600, r: 340, w: 1, loot: 8 },
  { name: 'Завод химволокна', cx: 950, cz: -2050, r: 380, w: 1, loot: 8 },
  { name: 'Rēzeknes iela', cx: -400, cz: -2280, r: 360, w: 1, loot: 8 },
  { name: 'Pļavu iela', cx: -1750, cz: -2650, r: 330, w: 1, loot: 8 },
  { name: 'Mežciems', cx: -2800, cz: -3250, r: 400, w: 1, loot: 8 },
  { name: 'Cēsu iela', cx: -2650, cz: -1450, r: 380, w: 1, loot: 8 },
  { name: 'Valkas iela', cx: 1150, cz: 420, r: 330, w: 2, loot: 8 },
  { name: 'Jelgavas iela', cx: 640, cz: 880, r: 340, w: 2, loot: 8 },
  { name: 'Stiklu iela', cx: 1250, cz: 1120, r: 350, w: 1, loot: 8 },
  { name: 'Patversmes iela', cx: 560, cz: 1500, r: 340, w: 1, loot: 8 },
  { name: 'Ūdensvada iela', cx: -20, cz: 2050, r: 330, w: 1, loot: 8 },
  { name: 'Восточная промзона', cx: 1900, cz: 850, r: 400, w: 1, loot: 8 },
  { name: '4. līnija', cx: 1880, cz: -10, r: 320, w: 1, loot: 8 },
  { name: 'Stropu ciemats', cx: 2650, cz: -2150, r: 360, w: 1, loot: 8 },
  { name: 'Apšu iela', cx: 2850, cz: 1800, r: 360, w: 1, loot: 8 },
  { name: 'Гривская крепость', cx: -3030, cz: 302, r: 330, w: 1, loot: 8 },
  { name: 'Ķiršu iela', cx: -2720, cz: 1420, r: 360, w: 1, loot: 8 },
  { name: 'Raiņa iela', cx: -2400, cz: 2080, r: 400, w: 1, loot: 8 },
  { name: 'Nīderkūnes iela', cx: -950, cz: 2950, r: 380, w: 1, loot: 8 },
  { name: 'Garā iela', cx: 250, cz: 2850, r: 400, w: 1, loot: 8 },
  { name: 'Judovka', cx: 1250, cz: 2820, r: 400, w: 1, loot: 8 },
  { name: 'Nīderkūni', cx: -3200, cz: 2950, r: 380, w: 1, loot: 8 },
];
// the weapons (keep src/game/mp.js in step): pellets per shot, damage of a pellet to the body and to the head, range,
// the least time between shots, and vel — the muzzle velocity in m/s: the bullet really flies (server/game.mjs steps it),
// so the hit lands when it arrives, not at the click. The page draws its tracers at the same speeds (src/game/impacts.js
// reads vel from here).
// drag: the air brakes the bullet, v(t) = v0/(1 + drag·v0·t) — one coefficient per cartridge, the same in the server's
// flight, the page's tracer and the bots' aim. In distance it reads v(s) = v0·e^(−drag·s), and the damage goes as v²/v0²
// (the old linear falloff is gone): the shotgun keeps ~40 % at 45 m, the pistol ~70 % at 90 m, the machine gun ~75 % at
// 140 m, the rifle loses ~30 % by 160 m and the sniper ~35 % by 400 m — distance costs damage, not only arc. The speeds
// are those of the real guns; the Makarov's round alone is slower than sound (it does not crack past the ear, it hisses).
// pen: the penetration budget in metres of wall chord (physics.mjs shotPath), of ordinary wall: brick and concrete cost
// more of it, boards and sheet steel less (gunplay.mjs wallCost). A corner clip or a thin shed is punched through and the
// bullet flies on at v·(1 − cost/pen); a twelve-metre panel house stays solid. The shotgun punches nothing.
// thru: the bullet goes through a body and may hit whoever stands behind (THRU below): the rifles, not the pistol or the pellets.
// The bullet falls while it flies: BULLET_G below, the same arc on the server, in the page's tracer and in the bots' aim.
// Real gravity with the drag's longer flight time: a 7.62 (830 m/s) at 400 m is ~0.54 s in the air and sinks ~1.4 m —
// long shots need holdover, and the scope's lower marks are calibrated against exactly this arc (src/game/mp.js).
// head: a rifle bullet in the head kills — there are no helmets — while the drag still leaves it enough: the AK to
// ~110 m, the M4A1 to ~80 m, the SCAR-L to ~150 m, the AR-15 to ~140 m, the sniper anywhere in its 400 m, the pistol
// close (~25 m); the machine gun's lighter round wants two (80), a shotgun pellet takes 24 (a blast in the face kills).
// The old heads (40 for the AK, under 2× the body) left a headshot at 39 — five times the body is what makes it pay.
const GL_VEL = 76;   // the launcher's muzzle velocity (m/s), the RG-6's real one: WEAPONS[8].vel and GL.speed
export const WEAPONS = [
  { name: 'Автомат', mag: 30, gapMs: 85, pellets: 1, dmg: 22, head: 130, range: 160, vel: 715, drag: 0.0012, pen: 0.45, thru: true },
  { name: 'Дробовик', mag: 6, gapMs: 750, pellets: 8, dmg: 9, head: 24, range: 45, vel: 400, drag: 0.01, pen: 0 },
  { name: 'Снайперская', mag: 5, gapMs: 1300, pellets: 1, dmg: 79, head: 160, range: 400, vel: 830, drag: 0.00055, pen: 1.2, thru: true },
  { name: 'Пистолет', mag: 12, gapMs: 150, pellets: 1, dmg: 20, head: 110, range: 90, vel: 315, drag: 0.002, pen: 0.2 },
  { name: 'Пулемёт', mag: 100, gapMs: 60, pellets: 1, dmg: 16, head: 80, range: 140, vel: 915, drag: 0.001, pen: 0.6, thru: true },
  // the three assault rifles (models fp_m4 / fp_scar / fp_ar15, CC BY 4.0, models/README.md): the M4A1 is the quick
  // one (fast cycle, light 5.56), the SCAR-L the heavy hitter (slower, harder, punches a little more), the AR-15 the
  // flat-shooting marksman's rifle (the fastest bullet, the least drag, the longest reach of the three)
  { name: 'M4A1', mag: 30, gapMs: 75, pellets: 1, dmg: 20, head: 120, range: 170, vel: 880, drag: 0.0011, pen: 0.45, thru: true },
  { name: 'SCAR-L', mag: 30, gapMs: 95, pellets: 1, dmg: 24, head: 135, range: 180, vel: 870, drag: 0.001, pen: 0.55, thru: true },
  { name: 'AR-15', mag: 30, gapMs: 90, pellets: 1, dmg: 22, head: 125, range: 200, vel: 975, drag: 0.0008, pen: 0.4, thru: true },
  // the hand automatic grenade launcher (model fp_rg6, the RG-6 drum, CC BY 4.0, models/README.md): it fires no bullets —
  // each pull of the held trigger lobs a small grenade (GL below) that flies the grenade's own step and goes off where
  // it strikes. pellets 0: the bullet code has nothing to fly for it (game.mjs shoot hands it to launch)
  { name: 'РГ-6', mag: 6, gapMs: 300, pellets: 0, dmg: 0, head: 0, range: 0, vel: GL_VEL, drag: 0, pen: 0, launcher: true },
];   // mag: the magazine size (keep src/game/mp.js in step); the reserve and the reload time are below
// The flintlock of the fortress guard (garrison.mjs, model fp_musket, CC BY 4.0, models/README.md); no player has one. In
// the messages it goes as the sniper rifle (w: its ball flies by that one's numbers) marked mus, where the name, the sound
// or the smoke is another's. One heavy ball and a long reload; spread: how much wider than a rifle's a bot's aim is, so
// past a hundred metres it seldom hits
export const MUSKET = { w: 2, name: 'Мушкет', mag: 1, dmg: 68, head: 150, range: 220, pen: 0.3, thru: false, reloadMs: 6000, spread: 1.7, rounds: 60, hear: 450 };
// a bullet through a body: it keeps `keep` of its speed (times 0.62: ~38 % of the damage), tumbles and is spent `far`
// metres on; one slower than `minF` of its muzzle speed stays in the first body
export const THRU = { keep: 0.62, far: 25, minF: 0.45 };
// the grenade (keep src/game/nades.js in step): thrown along the aim lifted by `loft`, falls with `g`, bounces on the
// ground, off walls and off players (bodyR + r is the capsule it meets), goes off after `fuseMs`; damage falls linearly
// from `dmg` at the blast to 0 at `radius`. A bullet that meets it in the air detonates it: hitR is the radius the
// bullet judges by (a little wider than the drawn body, so the shot is possible), r is the physical radius of the body.
// The player charges the throw with the mouse held down: the speed grows from `minSpeed` to `maxSpeed`; `speed` is the
// throw of the bots and of a message without a speed.
// the number put in a kill message for a grenade (the weapons are 0 … WEAPONS.length − 1)
export const W_NADE = 9;
export const W_GL = 8;   // the grenade launcher's blast in a kill message: its own weapon index (the RG-6 of WEAPONS)
export const W_FALL = 10;   // the kill feed: a fall, not a weapon
export const W_FIRE = 11;   // the kill feed: burnt in the napalm's patch
export const W_STORM = 12;   // the kill feed: taken by the storm outside the safe circle (the «Шторм» event, storm.mjs)
export const W_CAR = 13;   // the kill feed: run over by a player's car (the cars of the garage, server/vehicles.mjs)
// the kill feed: knocked down by the public transport of the timetable — a tram, a bus (a coach too), a train
export const W_TRAM = 14, W_BUS = 15, W_TRAIN = 16;
export const W_DRONE = 17;   // the kill feed: an FPV kamikaze drone of the «Горячие небеса» raid (DRONES below) — nobody's
export const W_CRASH = 18;   // the kill feed: killed in a car by its crash (crew.mjs) — nobody's, or the driver's who rammed it
export const W_EDGE = 19;   // the kill feed: a drone of the quarantine behind the edge of the city (border.mjs)
/* The knives: weapons like the guns — bought, found, carried in one of the two slots or in the pack, dropped by the fallen —
   only without rounds and sights. Their indices, and their numbers in the kill feed, are W_KNIFE + 0…3, past the numbers
   above; their models are models/item_knife0…3.glb. slash — the left button, stab — the right one: dmg, gapMs from blow to
   blow, hitMs from the press to the blade's arrival, reach from the eyes, metres. None kills with two slashes. The blows
   are judged by server/melee.mjs, the hand is src/game/knife.js */
export const W_KNIFE = 20;
export const KNIVES = [
  { name: 'Штык-нож АКМ', about: 'ровный во всём',
    slash: { key: 'slash', dmg: 45, gapMs: 480, hitMs: 95, reach: 1.9 }, stab: { key: 'stab', dmg: 80, gapMs: 1000, hitMs: 210, reach: 1.75 } },
  { name: 'Штык-нож M9', about: 'самый длинный и тяжёлый',
    slash: { key: 'slash', dmg: 48, gapMs: 560, hitMs: 110, reach: 2 }, stab: { key: 'stab', dmg: 90, gapMs: 1100, hitMs: 225, reach: 1.85 } },
  { name: 'Финка НР-40', about: 'лёгкая, быстро колет',
    slash: { key: 'slash', dmg: 40, gapMs: 420, hitMs: 85, reach: 1.85 }, stab: { key: 'stab', dmg: 75, gapMs: 850, hitMs: 180, reach: 1.75 } },
  { name: 'Керамбит', about: 'самый быстрый и короткий',
    slash: { key: 'slash', dmg: 36, gapMs: 340, hitMs: 75, reach: 1.7 }, stab: { key: 'stab', dmg: 65, gapMs: 800, hitMs: 170, reach: 1.6 } },
];
/* back: the cosine between the blow and the way the victim looks past which it is a blow into the back, and that kills.
   lockMs: no shot so soon after a blow, no blow so soon after a shot; seen: how far the others are told of a blow */
export const KNIFE = { back: 0.5, backDmg: 300, lockMs: 200, seen: 90 };
export const isKnife = w => Number.isInteger(w) && w >= W_KNIFE && w < W_KNIFE + KNIVES.length;
export const armOf = w => WEAPONS[w] || KNIVES[w - W_KNIFE];   // a gun or a knife by its index
export const ARMS = [...WEAPONS.keys(), ...KNIVES.map((k, i) => W_KNIFE + i)];   // the indices of both: what a slot, a cell of the pack and a key 'g<index>' of the stash can name
export const armOfKey = k => (typeof k === 'string' && /^g\d+$/.test(k) && ARMS.includes(+k.slice(1)) ? +k.slice(1) : -1);   // the index behind a key, −1: not a weapon
// what the state of a player tells of his hands besides the weapon (f in 'state', the ninth number of a row of the snapshot; none: left out)
export const F_LIGHT = 2;   // his flashlight is on
export const handFlags = f => f & F_LIGHT;   // what of a number from the page is taken
/* the public transport hits: the timetable's vehicles run on the pages (src/transit), the page that sees one meet a
   body reports it ('traffic'), the server hurts. From 1.5 m/s on: (v − 1)·30 hp — a tram pulling off at 3 m/s takes 60,
   at a walking run of 4.5 m/s and more it kills; the report's speed is capped at vMax (a train at full speed), the body
   must stand within near metres of where the page saw it, the same body once in gapMs */
export const TRANSIT_HIT = { minV: 1.5, k: 30, max: 200, vMax: 35, near: 6, gapMs: 900 };
// a fall hurts above the safe height: k hp per metre over safe (10 m costs 56, above 15 m kills); g is the player's jump
// gravity (JUMP in src/game/player.js) so the bots fall at the same rate; maxH caps the client's landing report
export const FALL = { safe: 3, k: 8, g: 21, maxH: 250 };   // maxH: over the top of the TV tower
// push: the knockback — the blast throws the living with a velocity (m/s) that fades from `push` at the centre to 0 at
// the radius, like the damage, plus a `pushUp` kick up so even a blast at chest height lifts one off the ground. The
// server sends it to the player ('push'), the client adds it to the jump and a decaying slide; a bot slides on the server.
// The flight and the touch (physics.mjs stepNade): `drag` — the air brakes the grenade by drag·v² (m/s² at v m/s: 1.4
// at the strongest throw, the arc comes down steeper than it went up); `sub` — no sub-step flies farther than this (m),
// so a full throw does not jump a corner, a shed or the edge of a roof; `bounce` / `wallBounce` — the share of the speed
// into the ground or a roof / a wall that springs back; `mu` — the grip of a touch: the skid of the contact point
// (the speed along the surface plus the spin) is gripped until the grenade rolls — a solid ball keeps 5/7 of a skid
// as roll, and a spinning one lands with the spin it took off a wall or the ground before; `scuff` — the share of the
// speed along the surface its lumpy body and the lever keep at every hit; `rest` — a touch slower than this does not
// spring, the grenade rolls; `roll` + `rollK`·v — the drag of a rolling grenade (m/s²; the ground's push sets the first,
// the grass and the grit the second), so it rolls on a few metres after it lands, stays put on ground gentler than
// about 11° and runs down a rampart at a walking pace. `water`: a grenade that comes down on a river or a pond plunges in — `keep` of its speed goes under with it —,
// sinks no faster than `sink` m/s (`lift`: the share of its weight the water carries) and lies `depth` metres under
// the surface; a frag that goes off there throws a column of water and no fragments (game.mjs explode).
export const NADE = { count: 2, speed: 15, minSpeed: 6, maxSpeed: 24, loft: 0.17, g: 18, fuseMs: 2500, radius: 8, dmg: 100, cooldownMs: 900, self: 0.5, push: 15, pushUp: 3, r: 0.1, hitR: 0.25, bodyR: 0.3,
  drag: 0.0025, sub: 0.2, bounce: 0.42, wallBounce: 0.4, mu: 0.45, scuff: 0.8, rest: 2, roll: 2.5, rollK: 1.2, water: { keep: 0.3, sink: 2.2, lift: 0.34, depth: 1.2 },
  mesh: { bounce: 0.15, keep: 0.6 }, hedge: { bounce: 0.05, keep: 0.25 } };   // a wire mesh gives, the leaves of a hedge catch (server/physics.mjs FENCE_TOUCH)
export const NADE_STEP = 1 / 30;   // the step of the flight (s): the server, the page's copy and the aim arc all fly by it, so they fly alike
/* The round of the hand grenade launcher (WEAPONS[8], the RG-6): a 40 mm grenade fired along the aim at `speed` m/s with
   no loft, falling with real gravity `g` and braked by the air (`drag`·v², the grenade's own law, NADE.drag being the
   thrown grenade's) — the same step as a thrown grenade (physics.mjs stepNade; `impact` stops it at the first touch),
   so the server, the page's copy and the sight's arc fly it alike. It goes off where it strikes — the ground, a wall,
   a roof, a body (the shooter's own body is not in its way) — but only once it has flown `arm` metres from the muzzle,
   as a real fuse arms: nearer, a touch is a dud ('dud') that only clinks. One still in the air after `maxMs` blows
   itself up (the self-destruct of the real round). Its blast is the frag's, smaller: `dmg` at the heart falling
   linearly to 0 at `radius`, the shooter takes `self` of it, the push as NADE's. In the water it plunges and dies quiet. */
export const GL = { speed: GL_VEL, g: 9.81, drag: 0.0005, arm: 10, maxMs: 12000, dmg: 70, radius: 6, self: 0.5, push: 10, pushUp: 2.5 };
// the two special grenades (keep src/game/nades.js and src/game/mp.js in step): they fly and bounce by the same rules
// (speed, loft, g, cooldown of NADE above), but go off into a zone instead of a blast. The smoke (M18) lays a screen
// that hides the street for `durMs` — no damage, but the bots cannot see through it; the napalm (AN-M14) bursts into a
// burning patch that costs `dps` health a second to whoever stands in it (the thrower included, teammates spared),
// judged every `tickMs` (napalmCells below: the patch is not a disc). `count` is what the ready belt holds at spawn, one of each kind; the belt cap is INV.nadeMax.
// The screen is not a ball that is there at once: it swells out of the canister over `growMs`, holds, and over the last
// `fadeMs` thins from the edge in (smokeCore below); `height` is how high its dense core stands over the surface, and a
// sight line that crosses `hide` metres of that core or more is blind (smokeDepth) — the bots, the name tags and the
// screen the page draws all go by this one shape.
export const SMOKE = { count: 1, fuseMs: 2000, radius: 6, height: 3.6, durMs: 15000, growMs: 2500, fadeMs: 3500, hide: 1.2 };
// The napalm's patch is a set of burning cells laid once where it went off (napalmCells): the filler runs out over the
// surface from the burst as far as `radius`, on a lattice `step` apart, its rim ragged — walls stop it (it flows round a
// corner and through an arch, not through the house), a step higher than `climb` stops it, and a burst on a roof stays on
// that roof. It spreads out from the burst over `spreadMs` (the farther along the way, the later a cell lights) and
// burns out over the last `dieMs` of `durMs`, the rim first and the heart last. A cell burns whoever stands within `cellR`
// of it (feet from `under` below its surface to `over` above) while its heat (fireHeat: up over `inMs`, down over
// `outMs`) is `hot` or more. A smoke screen puts the fire out: every cell its dense core covers goes out in `outMs` and
// does not light again (game.mjs stepZones) — a smoke thrown into the fire, or a napalm thrown into a smoke, fizzles.
// The napalm sticks: a body the fire caught burns on out of it for `stickMs` after its last tick in the fire, `stickDps`
// a second, unless it goes into the water or into a smoke's dense core, which put it out at once (game.mjs stepBurns).
export const NAPALM = { count: 1, fuseMs: 2000, radius: 4, durMs: 8000, dps: 30, stickMs: 2000, stickDps: 12, tickMs: 250, step: 1.25, climb: 0.9, cellR: 0.85, under: 1, over: 2.2, spreadMs: 800, dieMs: 2400, inMs: 250, outMs: 600, hot: 0.35, douseMs: 350 };
const HEX = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
// the cells of a napalm burst at (x, y, z), y the surface it went off on: [{ x, y, z, on, off }] — on and off in ms
// after the burst. world: { ground(x, z), buildingAt(x, z, y), freePath(o, d, len) } (server/world.mjs, physics.mjs).
// A flood over a hex lattice from the burst: a neighbour joins if it lies within the ragged rim, its surface (the
// ground, or the roof of the house it stands on — the same rule as the zone's own surface, game.mjs surfaceAt) is
// within `climb` of the cell it is reached from, and nothing solid stands on the line between them just over the
// higher of the two. rnd: the lattice jitter, the rim's lobes and the times (Math.random; the tests pass their own).
export function napalmCells(world, x, y, z, rnd = Math.random) {
  const N = NAPALM, R = N.radius, s = N.step, h = s * Math.sqrt(3) / 2;
  const l1 = rnd() * 6.283, l2 = rnd() * 6.283, reach = a => R * (0.84 + 0.09 * Math.sin(3 * a + l1) + 0.07 * Math.sin(5 * a + l2));
  const surf = (cx, cz, y0) => {
    const g = world.ground(cx, cz, y0), b = world.buildingAt(cx, cz, y0 + 0.3);
    const top = b && (b.y ?? g + (b.top || 12)), sy = !b ? g : y0 + 0.3 > top - 0.6 ? top : null;   // in the wall of a house: no fire there
    return sy != null && Math.abs(sy - y0) <= N.climb ? sy : null;
  };
  const cells = [{ i: 0, j: 0, x, y, z, d: 0 }], seen = new Set([0]);
  for (let q = 0; q < cells.length; q++) {
    const c = cells[q];
    for (const [di, dj] of HEX) {
      const i = c.i + di, j = c.j + dj, k = i * 64 + j; if (seen.has(k)) continue;
      const px = x + (i + j * 0.5) * s + (rnd() - 0.5) * 0.36, pz = z + j * h + (rnd() - 0.5) * 0.36, r = Math.hypot(px - x, pz - z);
      if (r > reach(Math.atan2(pz - z, px - x))) { seen.add(k); continue; }
      const sy = surf(px, pz, c.y); if (sy == null) continue;   // not seen yet: another neighbour, at another height, may reach it
      const dx = px - c.x, dz = pz - c.z, l = Math.hypot(dx, dz);
      if (l > 1e-6 && world.freePath([c.x, Math.max(sy, c.y) + 0.4, c.z], [dx / l, 0, dz / l], l) < l - 0.02) continue;   // a wall between
      seen.add(k); cells.push({ i, j, x: px, y: sy, z: pz, d: c.d + l });
    }
  }
  return cells.map(c => {
    const f = Math.min(1, c.d / R);
    const on = c.d ? Math.round(N.spreadMs * f * (0.85 + 0.3 * rnd())) : 0;
    const off = Math.round(N.durMs - N.dieMs * f * (0.65 + 0.35 * rnd()) - (c.d ? rnd() * 250 : 0));
    return { x: +c.x.toFixed(2), y: +c.y.toFixed(2), z: +c.z.toFixed(2), on, off: Math.max(on + N.inMs + N.outMs, off) };
  });
}
// how hot a cell burns ageMs after the burst, 0 to 1: it catches over inMs, burns, and dies down over the last outMs
export function fireHeat(c, ageMs) {
  if (ageMs < c.on || ageMs >= c.off) return 0;
  return Math.min(1, (ageMs - c.on) / NAPALM.inMs, (c.off - ageMs) / NAPALM.outMs);
}
// the heat of the fire under feet standing at (x, fy, z) — the hottest cell within reach, 0 out of the fire
export function fireUnder(cells, ageMs, x, fy, z, reach = NAPALM.cellR) {
  let best = 0;
  for (const c of cells) {
    if (fy < c.y - NAPALM.under || fy > c.y + NAPALM.over) continue;
    const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz >= reach * reach) continue;
    const k = fireHeat(c, ageMs); if (k > best) best = k;
  }
  return best;
}
// the dense core of a smoke screen of radius r, ageMs after it was laid, of durMs in all: half an ellipsoid standing
// on the surface, rc across and hc up, or null when it is out. It swells out of the canister — a puff of a quarter of the
// width at once, the full width by growMs — holds, and over the last fadeMs shrinks to nothing as the screen thins
export function smokeCore(r, ageMs, durMs) {
  const left = durMs - ageMs; if (ageMs < 0 || left <= 0) return null;
  const g = Math.min(1, ageMs / SMOKE.growMs), grow = 1 - (1 - g) * (1 - g), fade = Math.min(1, left / SMOKE.fadeMs);
  return { rc: r * 0.85 * (0.25 + 0.75 * grow) * fade, hc: SMOKE.height * (0.35 + 0.65 * grow) * (0.4 + 0.6 * fade) };
}
// how many metres of dense smoke the sight line from a to b goes through: its chords through the screens' cores, summed
// (cores: { x, y, z, rc, hc } — y the surface the screen lies on, the half under it is not smoke). SMOKE.hide or more
// and the far end is hidden
export function smokeDepth(cores, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
  if (L < 1e-6) return 0;
  let sum = 0;
  for (const c of cores) {
    if (!c || !(c.rc > 0) || !(c.hc > 0)) continue;
    const ox = (a[0] - c.x) / c.rc, oy = (a[1] - c.y) / c.hc, oz = (a[2] - c.z) / c.rc, ux = dx / c.rc, uy = dy / c.hc, uz = dz / c.rc;   // into the unit sphere
    const A = ux * ux + uy * uy + uz * uz, B = ox * ux + oy * uy + oz * uz, C = ox * ox + oy * oy + oz * oz - 1, D = B * B - A * C;
    if (D <= 0) continue;
    const q = Math.sqrt(D); let s0 = Math.max(0, (-B - q) / A), s1 = Math.min(1, (-B + q) / A);
    if (Math.abs(uy) > 1e-9) { const s = -oy / uy; if (uy > 0) s0 = Math.max(s0, s); else s1 = Math.min(s1, s); }   // above the surface only
    else if (oy < 0) continue;
    if (s1 > s0) sum += (s1 - s0) * L;
  }
  return sum;
}
export const NADE_KINDS = ['nade', 'smoke', 'napalm'];   // the frag, the smoke, the incendiary — the 'throw' message's kind
// the cargo event (server/game.mjs, src/game/cargo.js): a supply crate parachutes into a random open spot every few
// minutes — meds, grenades and the rare 8× optic inside, a smoke beacon marks the landing. Whoever takes the loot is
// marked for everyone for markMs: the bait is the fight around the crate. The crate waits on the ground groundMs,
// then is gone; the next drop comes gapMs after the previous one ended (taken or expired).
// The admin panel's «Ивенты» tab tunes these values live and keeps them in server/data/events.json (server/events.mjs).
export const CARGO = {
  firstMs: 75000, gapMs: 150000, alt: 130, speed: 6.5, pickR: 2.6, groundMs: 150000, markMs: 60000, beaconR: 5,
  loot: [['med', 2], ['nade', 1], ['smoke', 1], ['napalm', 1], ['optic', 1]],   // belt first, the surplus into the pack; the optic only if not already owned
  ammo: 2,   // and boxes of rounds (AMMO_BOX) for each of the two guns in the hands
};
// the «Царь горы» event (server/game.mjs, src/game/holy.js): the four temples of Church Hill (Церковная горка) —
// an Orthodox cathedral, a Catholic church, a Lutheran church and an Old Believers' church — stand within three hundred
// metres of one another. Every few minutes the hill is called: four bell-tower altars light up beside the temples and
// become capture points. Nobody is carried there — the field stays as it was, and whoever wants the prize makes his own
// way across the city to the beams over the hill. One player alone (or any one member of a team of the players) takes
// an altar by standing in its ring; the taken temple rings its bell across the whole city and grants its buff to
// whoever holds it — the player, or his whole team. The first altar a player takes enlists him in the race: after a
// death he comes back beside the hill (hill.spawn, off the rings), not across the city. Whoever holds all four for
// holdMs wins the grand prize. The bells are synthesised on the page (sfx.js bellSound), one strike note per temple —
// together they spell a chord. Part of the bots (hill.pilgrims) go to the hill too (game.mjs, bots.mjs).
// The admin panel's «Ивенты» tab tunes the timings, the prize and the buffs live (server/events.mjs); the page gets
// the changed buffs and their labels in the 'holy' message, so the picture and the prediction stay with the server.
export const HOLY = {
  firstMs: 240000, gapMs: 420000, durMs: 600000, warnMs: 60000,   // the first call, the gap after one ends, its length (the way to the hill is the players' own), the warning before
  hill: { name: 'Церковная горка', cx: 56, cz: 1214, r: 260, spawn: [60, 150], pilgrims: 0.5 },   // the hill: its middle and edge, the ring round the middle where the enlisted come back, the share of the bots sent there
  capMs: 7000, capR: 13, holdMs: 180000,   // a point takes 7 s alone in the ring (13 m); all four held 3 minutes win the prize
  prizeKills: 5,   // the grand prize: +5 kills to each winner (the holder, or every member of the holding team)
  buffs: { dmg: 1.25, regen: 3, speed: 1.2, reload: 0.7, rate: 0.85 },   // cathedral: damage; catholic: regen hp/s; lutheran: speed; old believers: reload and cycle
  buffName: { dmg: 'Урон +25%', regen: 'Реген +3 HP/с', speed: 'Скорость +20%', reload: 'Перезарядка −30% · темп +15%' },
  temples: [
    { name: 'Собор Бориса и Глеба', short: 'Собор', faith: 'Православие', x: -124, z: 1287, buff: 'dmg', bell: 174.61 },
    { name: 'Костёл Девы Марии', short: 'Костёл', faith: 'Католицизм', x: 181, z: 1266, buff: 'regen', bell: 220.0 },
    { name: 'Церковь Мартина Лютера', short: 'Лютер', faith: 'Лютеранство', x: 57, z: 1286, buff: 'speed', bell: 261.63 },
    { name: 'Ново-Строенская церковь', short: 'Ново-Строенская', faith: 'Старообрядие', x: -15, z: 1086, buff: 'reload', bell: 329.63 },
  ],
};
// the «Штурм Динабурга» event (server/game.mjs, src/game/siege.js): the reconstruction of the 1812 siege — Napoleon
// besieged the fortress and never took it. Registration opens regMs before the assault (the sides are chosen by hand,
// the balance keeps them within `balance` of each other); then the registered are teleported in — the garrison inside
// the walls, the attackers to the staging ground outside — and the protective dome goes up for prepMs: it lets nobody
// in or out and the guns are cold. Then the dome falls and the assault runs durMs. The altar is the cannon fountain
// in the fortress garden (the four barrels of src/fortress/monuments.js): the attackers hold its ring alone for holdMs
// to win; the garrison wins by holding out to the last second (the historical outcome) or by wiping the attackers.
// The fallen leave the event at once — the teleport back to the city; the survivors of the winning side take the rare
// loot (the 8× optic, the red dot, double reserve, the full belt) and prizeKills each. The dome stands over the main
// rampart (its polygon in fortress.js reaches 450 m from the centre), the fight is kept within r of the same centre.
// The admin panel's «Ивенты» tab tunes the timings and the prize live (server/events.mjs).
export const SIEGE = {
  firstMs: 480000, gapMs: 1200000, regMs: 600000, prepMs: 120000, durMs: 1500000, warnMs: 60000,   // the first call, the gap after one ends, registration 10 min, the dome 2 min, the assault 25 min
  holdMs: 60000, capR: 12, balance: 3, prizeKills: 8,   // the altar: a minute alone in the 12 m ring; the sides within 3; +8 kills to each survivor
  cx: -2817.4, cz: -218.1, domeR: 470, r: 560,   // the centre of the main rampart, the dome over it, the edge of the fight
  altar: { x: -2815.6, z: -442.5 },   // the cannon fountain in the fortress garden (FORT_FOUNTAIN, src/fortress/monuments.js)
  names: { a: 'Штурмующие', d: 'Гарнизон' },
  domeSquash: 0.38,   // the shell is a low ellipsoid over the ramparts: its height is domeR × this (the page and the bullets alike)
};
/* The «Горячие небеса» event (server/drones.mjs, src/game/drones.js): a raid of FPV kamikaze drones. warnMs before it
   everybody hears the siren and reads where they come from; then for durMs a swarm of countMin…countMax drones flies in
   by one of the plans (RAID_PLANS: drawn by the odds in `plans`, never the same twice in a row) — in wavesMin…wavesMax
   waves over the first waveShare of the raid, no more than airMax of them in the air at once (the rest wait for room).
   A wave comes in groups, each in a formation (RAID_FORMS) and sent to where a player is (a human draws them humanW
   times as much as a bot, and the first group of a wave always goes to a human). A drone cruises alt metres over the
   roofs at `speed` m/s, circles a spot and looks for a victim: a body within `see` metres with a clear line to it (the
   leaves hide: their depth, foliage.mjs). Round a house of several storeys with a man in it up to sweepMax of them go
   down and look into its windows, storey by storey; a grenade, a smoke, a napalm draws those within lureR metres to
   itself (drone-sweep.mjs). A smoke hides from them as from anybody (SMOKE.hide). A body under a roof is a victim only
   when it is seen through a window or a door, or by one of the few that fly in through a broken window (inShare) — then the drone dives either into him through that opening (throughShare of them) or
   into the window itself, near him. A body in the open it simply dives into, at diveSpeed. It goes off on touching
   anything in the dive, or within proxR of a body: dmg at the heart falling to 0 at `radius` (walls shield as from a
   grenade), a push like a grenade's. At most maxDive drones dive on one body. A bullet brings one down (hitR, its
   airframe and the warhead): it blows up where it is hit, the shooter earns ECON.drone.
   Four kinds of drones (DRONE_KINDS scales the numbers above): the plain one, the fast one, the heavy one (heavyHp of
   the bullets' damage to bring down, a big blast) and the scout, which never dives: it hangs high, and when it sees a
   body it calls the drones near by to it. mixFast, mixHeavy, mixScout: their shares of the swarm.
   The raid's end sends the drones left back where they came from. The admin panel's «Ивенты» tab tunes these live
   (server/events.mjs). */
export const DRONES = {
  firstMs: 900000, gapMs: 1500000, warnMs: 60000, durMs: 300000,   // the first raid at 15 min, the next 25 min after one ends; the siren a minute ahead; five minutes of it
  countMin: 30, countMax: 60, airMax: 80, wavesMin: 3, wavesMax: 7, waveShare: 0.65, humanW: 4,   // the swarm, the most in the air at once, its waves over the first 65 % of the raid, a human draws four times a bot's share
  speed: 24, diveSpeed: 40, accel: 14, diveAccel: 45, alt: 32, see: 150, enterR: 650,   // cruise, the dive, how hard it turns (m/s²); over the roofs, sight, how far out it starts
  radius: 7, dmg: 150, push: 14, pushUp: 3, proxR: 1.7, hitR: 0.55, maxDive: 2, throughShare: 0.5,
  sweepMax: 8, lureR: 250,   // the most drones that search one house storey by storey at once (0: they only circle), how far a grenade, a smoke or a napalm draws them from (0: it does not) — drone-sweep.mjs
  inShare: 0.25,   // how many of the drones that look into a window with its glass gone fly in and go round the rooms (0: none), one in a house at a time — drone-rooms.mjs
  mixFast: 0.2, mixHeavy: 0.1, mixScout: 0.07, heavyHp: 150,
  plans: { waves: 3, growth: 2, pincer: 3, ring: 2, stream: 2, strike: 2, hunt: 2, chaos: 3 },   // the odds of each plan; 0: never
};
/* The kinds of the drones, in the order of the snapshot's number: the factors of speed (the cruise and the dive), of the
   turn, the blast (dmg, radius), the body a bullet must meet (hitR), the height, the sight and the coins; size and tint are the page's */
export const DRONE_KINDS = [
  { k: 'fpv', name: 'FPV-дрон', speed: 1, dive: 1, turn: 1, dmg: 1, radius: 1, hitR: 1, alt: 1, see: 1, coins: 1, size: 1, tint: 0xffffff },
  { k: 'fast', name: 'скоростной дрон', speed: 1.45, dive: 1.35, turn: 1.5, dmg: 0.6, radius: 0.8, hitR: 0.85, alt: 0.85, see: 0.9, coins: 1.5, size: 0.8, tint: 0xff9a5c },
  { k: 'heavy', name: 'тяжёлый дрон', speed: 0.7, dive: 0.72, turn: 0.6, dmg: 1.5, radius: 1.5, hitR: 1.7, alt: 1.15, see: 1, coins: 3, size: 1.9, tint: 0x8f9a72 },
  { k: 'scout', name: 'дрон-разведчик', speed: 1.1, dive: 1, turn: 1, dmg: 0.3, radius: 0.6, hitR: 1.1, alt: 1.6, see: 1.4, coins: 2, size: 1.1, tint: 0x9fd0ff },
];
/* The plans of a raid (planRaid, drones.mjs): the name for the chat, the panel and the admin, and what to expect of it */
export const RAID_PLANS = {
  waves: { name: 'Волны', hint: 'идут волнами с одной стороны, первая — самая большая' },
  growth: { name: 'Нарастание', hint: 'каждая волна больше прошлой' },
  pincer: { name: 'Клещи', hint: 'заходят сразу с двух сторон' },
  ring: { name: 'Кольцо', hint: 'заходят со всех сторон сразу' },
  stream: { name: 'Поток', hint: 'летят по одному и парами без передышки' },
  strike: { name: 'Единый удар', hint: 'сначала разведка, потом вся стая разом' },
  hunt: { name: 'Охота', hint: 'каждая волна идёт за одним игроком' },
  chaos: { name: 'Хаос', hint: 'откуда и сколько — неизвестно' },
};
/* The formations of a group: how many fly in one, and where the i-th of k flies in it — metres [ahead, aside, up] of the first */
export const RAID_FORMS = {
  string: { name: 'цепочкой', max: 6, at: i => [-16 * i, 0, 0] },
  pairs: { name: 'парами', max: 6, at: i => [-34 * (i >> 1), i % 2 ? 9 : -9, 0] },
  line: { name: 'шеренгой', max: 6, at: (i, k) => [0, (i - (k - 1) / 2) * 13, 0] },
  wedge: { name: 'клином', max: 7, at: i => { const r = (i + 1) >> 1; return [-10 * r, (i % 2 ? 1 : -1) * 10 * r, 0]; } },
  stack: { name: 'этажеркой', max: 5, at: i => [-7 * i, 0, 8 * i] },
  swarm: { name: 'роем', max: 8, at: i => { const a = i * 2.4, r = 9 * Math.sqrt(i); return [Math.cos(a) * r, Math.sin(a) * r, (i % 3) * 6]; } },
};
/* The rise of the siege dome, shared by the page (src/game/siege-dome.js draws it) and the server (the bullets stop on
   it): the plates of the shell lock from the foot up — the plate at the normalised height h (0 the foot, 1 the crown)
   locks t0 + span·h^0.9 seconds after the dome went up, plus up to jit seconds of its own. domeFront(ms) is the
   normalised height below which every plate has locked ms after the dome went up (−1: none yet, 1.2: the whole shell). */
export const DOME_RISE = { t0: 1.2, span: 2.8, jit: 0.25 };
export function domeFront(ms) {
  const k = (ms / 1000 - DOME_RISE.t0 - DOME_RISE.jit) / DOME_RISE.span;
  return k <= 0 ? -1 : k >= 1 ? 1.2 : Math.pow(k, 1 / 0.9);
}
// the inventory (keep src/game/mp.js and src/game/inventory.js in step): the reserve each weapon starts with, the time
// of its reload, and the items that lie on the map and are picked up by walking over them
export const RESERVE = [90, 24, 15, 36, 200, 90, 90, 90, 18];
export const RELOAD_MS = [1800, 2600, 2800, 1400, 4500, 1700, 2000, 1800, 3600];   // the RG-6's drum is refilled round by round: the slowest
// the loadout (keep src/game/mp.js in step): only two weapons are equipped on the player at a time — the rifle and the
// pistol by default. The other seven and the knives ride in the backpack (PACK): 30 cells, eleven filled with them at the
// start and 19 free for loot. A weapon index lives in exactly one place — a loadout slot or a pack cell — never both. Swapping exchanges a
// pack cell with a loadout slot (server/game.mjs swapWeapon); the magazines and the reserve stay per weapon type.
// A pack cell holds a weapon index or an item kind string ('sight', 'mro', 'optic', 'med', 'nade', 'smoke', 'napalm'): the sights live in the pack
// until mounted (mounting frees the cell, taking off returns the sight to a free cell), and the med kits and grenades
// beyond the ready belt (INV.medMax / INV.nadeMax) are stored here — the belt refills from the pack as it is spent.
export const LOADOUT = [0, 3];
export const PACK = [1, 2, 4, 5, 6, 7, 8, 20, 21, 22, 23, ...Array(19).fill(null)];   // the seven guns not equipped (the three rifles and the grenade launcher among them: swap one into a slot from the inventory, I), the four knives and 19 free cells
export const ITEMS = {
  gun: { name: 'Оружие', respawnMs: 180000 },   // a long gun in an open building (LOOT)
  ammo: { name: 'Патроны', respawnMs: 25000 },   // a box of rounds for one gun (AMMO below): the crate on the map names its gun
  nade: { name: 'Граната', respawnMs: 30000 },
  smoke: { name: 'Дымовая граната', respawnMs: 35000 },
  napalm: { name: 'Напалм', respawnMs: 40000 },
  med: { name: 'Аптечка', respawnMs: 35000, heal: 50 },
  sight: { name: 'Коллиматор 510C', respawnMs: 45000 },   // the red dot: fast aim, tighter spread, on any weapon
  mro: { name: 'Коллиматор MRO', respawnMs: 45000 },   // the other red dot: a tube instead of the open frame, aims the same (isDot)
  optic: { name: 'Оптика 8x', respawnMs: 60000 },   // the long scope: strong zoom with its overlay, on any weapon
};
/* The rounds are each gun's own: a box 'a0'…'a8' (AMMO_BOX[i] rounds) fits only the gun WEAPONS[i]. A box is a thing like
   a med kit — it lies on the map (the crate names its gun), drops in the bag of the fallen, is banked, bought and sold in
   the shop and taken to the fight in the pack of the kit. In the fight it rides in a pack cell until the gun needs it:
   a reload short of rounds opens the boxes of that gun into its reserve (server/game.mjs openAmmo). The free reserve
   (RESERVE) is still lent at every spawn; the boxes are on top of it. */
export const AMMO_BOX = [60, 12, 10, 24, 100, 60, 60, 60, 6];
export const AMMO_NAME = ['Патроны к автомату', 'Патроны к дробовику', 'Патроны к снайперской', 'Патроны к пистолету', 'Патроны к пулемёту', 'Патроны к M4A1', 'Патроны к SCAR-L', 'Патроны к AR-15', 'Гранаты к РГ-6'];
export const AMMO_SHORT = ['АК', 'Дробь', 'СВД', 'Пистолет', 'Пулемёт', 'M4A1', 'SCAR-L', 'AR-15', 'РГ-6'];   // the label of a box in a cell
export const ammoKey = w => 'a' + w;
export const ammoOf = k => (typeof k === 'string' && /^a\d$/.test(k) && +k.slice(1) < WEAPONS.length ? +k.slice(1) : -1);   // the gun of a box key, −1: not a box
/* The loot of the open buildings (server/loot.mjs, loot-rooms.mjs) by their kind: a home of one or two storeys, a block of
   flats, a warehouse, a shop, a landmark (the arsenals of the fortress and the car services too). A building has slots by
   its size; fill: the chance that a slot holds a thing, gun: that the thing is a weapon; LOOT_KNIFE: that this weapon is a knife. */
export const LOOT_KNIFE = 0.2;
export const LOOT = {
  house: { fill: 0.6, gun: 0.31 }, block: { fill: 0.6, gun: 0.37 }, hall: { fill: 0.75, gun: 0.5 }, shop: { fill: 0.85, gun: 0.44 }, landmark: { fill: 0.85, gun: 0.56 },
};
export const INV = { nadeMax: 2, medMax: 3, reserveCap: 2, itemCount: 72, pickR: 1.7, medGapMs: 800, sightMax: 2, mroMax: 2, opticMax: 2, weaponSlots: 2, packSlots: 30 };   // reserveCap: reserve up to RESERVE × this; nadeMax/medMax: the ready belt (grenades of one kind / med kits) — the surplus rides in the pack and refills the belt as it is spent; sightMax/mroMax/opticMax: owned of each kind, in the pack + mounted (one for each equipped gun); weaponSlots: equipped guns; packSlots: the backpack
/* The stash and the loot (server/stash.mjs, server/game.mjs, src/game/stash.js): what a player owns lives in the stash
   of his account between the fights — the guns, the sights, the med kits and the grenades he won or bought — with the
   coins (латы, Ls). In the lobby he puts a kit together from the stash; the join takes it out of the stash into the
   fight. What he carries is at risk: a death drops all of it in a backpack where he fell, for anybody to pick up by
   walking over it (the bag lies bagMs, then is gone); leaving the fight alive puts it back into the stash — unless he
   was hurt within logoutMs (leaving in the middle of a fight drops the bag as a death would). Over the kit the fight
   lends the free kit (казённое: the rifle and the pistol in the slots the kit leaves empty, the starting grenades of
   the belt): it is spent first, never dropped and never banked. The coins come for the kills (a human, a bot, a
   headshot on top), the cargo, the storm's win and the events' prizes; the shop sells at price and buys back at
   sell × price. A fallen bot drops a bag with a chance of a little loot (botDrop: [key, chance]).
   The gun in the hands of the fallen lies beside the bag by itself (game.mjs dropGun): of a player always, of a bot when
   a human killed it. The gun of a bot and a player's own one belong to whoever picks them up; a gun the fight had lent
   to a player stays lent in the next hands too (else two friends would print rifles out of the free kit).
   Keys: 'g0'…'g8' the guns (the order of WEAPONS), 'g20'…'g23' the knives (KNIVES), 'a0'…'a8' the boxes of rounds of each gun (AMMO_BOX), 'sight',
   'mro', 'optic', 'med', 'nade', 'smoke', 'napalm'.
   The garage is a part of the stash: the cars (CARS, the models/car_*.glb of tools/car.mjs) are bought and sold in the
   same shop, one of each model, and are never at risk — the kit names the car taken to the fight (kit.car), the join
   reads it into the player (p.car, game.mjs) without taking it out of the garage: the driving of the cars hangs on it. */
export const ECON = {
  start: { coins: 1000, items: { g5: 1, sight: 1, med: 2, car_vaz2107: 1 }, kit: { guns: [5, null], attach: ['sight', null], pack: ['med', 'med'], car: 'car_vaz2107' } },   // a new stash: an M4A1 with a red dot and two kits, put on as the first kit, and a «семёрка» in the garage
  price: { g0: 500, g1: 450, g2: 1100, g3: 120, g4: 1300, g5: 800, g6: 950, g7: 900, g8: 1600, g20: 90, g21: 150, g22: 110, g23: 180, car_vaz2107: 2500, car_outlander: 3000, car_gaz24: 3500, car_niva: 4000, car_niva1600: 4500, car_uaz469: 5000, car_quattro: 6000, car_e39: 7000, car_impreza: 8000, car_m3: 8500, car_e60: 9000, sight: 300, mro: 300, optic: 650, med: 60, nade: 80, smoke: 70, napalm: 120,
    a0: 40, a1: 35, a2: 60, a3: 20, a4: 90, a5: 45, a6: 50, a7: 45, a8: 140 },   // a box of rounds (AMMO_BOX)
  sell: 0.4,   // the shop buys back at 40 % of the price
  kill: 25, botKill: 10, head: 10, cargo: 60, win: 500, holy: 250, siege: 300, drone: 30,   // the coins (drone: an FPV kamikaze shot down)
  bagMs: 300000, bagR: 1.9, bagMax: 60, gunMs: 120000, gunMax: 40, gunFallMs: 600, logoutMs: 10000, itemMax: 999,   // the dropped bag lies 5 minutes, walked over within 1.9 m, at most 60 on the field (the oldest goes); gunMs, gunMax: the same for the guns of the bots and the lent ones (a player's own gun lies as long as his bag), gunFallMs: till it has reached the ground nobody picks it up; at most 999 of a key in the stash
  botDrop: [['ammo', 0.5], ['med', 0.45], ['nade', 0.25], ['smoke', 0.12], ['napalm', 0.1], ['sight', 0.03], ['mro', 0.02], ['optic', 0.03]],   // 'ammo': a box for the gun the bot held
};
export const ITEM_KEYS = [...ARMS.map(w => 'g' + w), 'sight', 'mro', 'optic', 'med', 'nade', 'smoke', 'napalm', ...WEAPONS.map((w, i) => ammoKey(i))];
// the garage: the cars for the players (models/car_<model>.glb), cheapest first; at most one of each in a stash
export const CARS = [
  { key: 'car_vaz2107', name: 'ВАЗ-2107', file: 'models/car_vaz2107.glb', about: '«Семёрка»: лёгкая и юркая, четыре двери, салон на пятерых.' },
  { key: 'car_outlander', name: 'Квадроцикл Outlander', file: 'models/car_outlander.glb', about: 'Маленький и лёгкий, едет без дорог. Двое верхом, без кабины: от пуль не укрывает.' },
  { key: 'car_gaz24', name: 'Волга ГАЗ-24', file: 'models/car_gaz24.glb', about: 'Длинная и тяжёлая «Волга»: много железа между вами и пулей.' },
  { key: 'car_niva', name: 'ВАЗ-2121 «Нива»', file: 'models/car_niva.glb', about: 'Короткая и цепкая: полный привод, высокие колёса, по полю быстрее УАЗа. Салон на пятерых.' },
  { key: 'car_niva1600', name: '«Нива» 1600 4x4', file: 'models/car_niva1600.glb', about: 'Ухоженная «Нива» с полосами по бортам и зубастыми шинами. Едет как старая, выглядит дороже.' },
  { key: 'car_uaz469', name: 'УАЗ-469', file: 'models/car_uaz469.glb', about: 'Армейский вездеход под тентом: высокий, полный привод, бездорожье.' },
  { key: 'car_quattro', name: 'Audi Quattro', file: 'models/car_quattro.glb', about: 'Раллийная легенда 1981 года: пять цилиндров, турбина, полный привод. Два места.' },
  { key: 'car_e39', name: 'BMW M5 E39', file: 'models/car_e39.glb', about: 'Классика конца девяностых: V8, задний привод, салон в бежевой коже.' },
  { key: 'car_impreza', name: 'Subaru Impreza', file: 'models/car_impreza.glb', about: 'Раллийная, оппозитный мотор и полный привод: быстра и на асфальте, и на траве. Два места.' },
  { key: 'car_m3', name: 'BMW M3 E92', file: 'models/car_m3.glb', about: 'Купе с антикрылом: V8 до 8400 оборотов, механика, задний привод. Цепче всех на асфальте. Четыре места.' },
  { key: 'car_e60', name: 'BMW M5 E60', file: 'models/car_e60.glb', about: 'V10 до 8250 оборотов и семь передач: самая быстрая машина гаража.' },
];
export const CAR_KEYS = CARS.map(c => c.key);
export const STASH_KEYS = [...ITEM_KEYS, ...CAR_KEYS];   // what a stash can hold and the shop can sell
export const isCarKey = k => CAR_KEYS.includes(k);
const KIT_KEYS = new Set(ITEM_KEYS);
// the sights a gun can wear: the two red dots (the same in the fight, another body to look through) and the 8× optic
export const DOT_KEYS = ['sight', 'mro'], SIGHT_KEYS = [...DOT_KEYS, 'optic'];
export const isDot = k => DOT_KEYS.includes(k), isSightKey = k => SIGHT_KEYS.includes(k);

/* a kit from the page, cleaned: two slots (distinct weapons or empty), a sight on a slot with a gun only, the pack of known
   keys that fit its cells — a gun of the pack not one of the slots and not twice, the sights of a kind (mounted and
   stored) within INV.sightMax / mroMax / opticMax. What does not fit is dropped, so a stale page cannot store a broken kit */
export function cleanKit(k) {
  const out = { guns: [null, null], attach: [null, null], pack: [], car: null };
  if (!k || typeof k !== 'object') return out;
  if (isCarKey(k.car)) out.car = k.car;
  const guns = Array.isArray(k.guns) ? k.guns : [];
  for (let s = 0; s < 2; s++) { const w = guns[s]; if (ARMS.includes(w) && !out.guns.includes(w)) out.guns[s] = w; }
  const owned = Object.fromEntries(SIGHT_KEYS.map(a => [a, 0])), cap = kind => INV[kind + 'Max'];
  const att = Array.isArray(k.attach) ? k.attach : [];
  for (let s = 0; s < 2; s++) { const a = att[s]; if (WEAPONS[out.guns[s]] && isSightKey(a) && owned[a] < cap(a)) { out.attach[s] = a; owned[a]++; } }
  const seen = new Set(out.guns.filter(w => w != null).map(w => 'g' + w));
  for (const key of Array.isArray(k.pack) ? k.pack : []) {
    if (out.pack.length >= INV.packSlots) break;
    if (typeof key !== 'string' || !KIT_KEYS.has(key)) continue;
    if (armOfKey(key) >= 0) { if (seen.has(key)) continue; seen.add(key); }
    if (isSightKey(key)) { if (owned[key] >= cap(key)) continue; owned[key]++; }
    out.pack.push(key);
  }
  return out;
}
// how many of each key the kit names: the guns of the slots, the mounted sights and the pack
export function kitCounts(kit) {
  const c = {};
  const add = k => { c[k] = (c[k] || 0) + 1; };
  kit.guns.forEach((w, s) => { if (w != null) add('g' + w); if (kit.attach[s]) add(kit.attach[s]); });
  for (const k of kit.pack) add(k);
  return c;
}

// ---- the ballistics of a flying bullet: gravity and air drag. The path is parameterised by the distance s along the
// initial (unit) direction d. The drag v(t) = v0/(1 + k·v0·t) integrates to s(t) = ln(1 + k·v0·t)/k, so in distance the
// speed reads v(s) = v0·e^(−k·s) and the time to reach s is t(s) = (e^(k·s) − 1)/(k·v0); the bullet sinks ½·g·t(s)²
// below the straight line. k = 0 gives the old no-drag arc (s/v seconds, ½·g·(s/v)²). The server steps the hit along
// this arc (game.mjs), the page draws its tracer and its impact marks on the same one (impacts.js), and the bots aim
// above the target by the same drop (bots.mjs) — one formula, three places. The damage goes as v(s)²/v0² = e^(−2k·s).
export const BULLET_G = 9.81;
export const dragTime = (s, v, k) => (k > 0 ? (Math.exp(k * s) - 1) / (k * v) : s / v);   // seconds to fly s metres
export const dragDist = (t, v, k) => (k > 0 ? Math.log(1 + k * v * t) / k : v * t);   // metres flown in t seconds
export const dragVel = (s, v, k) => v * Math.exp(-k * s);   // the speed left after s metres
// walls: the punched faces [{ at, f }] from shotPath, at in metres from the same origin as s, f the speed factor left
// after that face (relative to the muzzle law). A punched wall slows the bullet, so the rest of the flight takes longer
// and the drop grows. Without walls the old closed forms stay bit for bit.
const wallFactor = (s, walls) => { let f = 1; if (walls) for (const w of walls) { if (w.at <= s + 1e-9) f = w.f; else break; } return f; };
export function flightTime(s, v, k, walls) {
  if (!(s > 0)) return 0;
  if (!walls || !walls.length) return dragTime(s, v, k);
  let t = 0, prev = 0, f = 1;
  for (const w of walls) {
    if (w.at >= s - 1e-12) break;
    const span = w.at - prev;
    if (span > 0) t += dragTime(span, v * Math.exp(-k * prev) * f, k);
    prev = w.at; f = w.f;
  }
  const span = s - prev;
  if (span > 0) t += dragTime(span, v * Math.exp(-k * prev) * f, k);
  return t;
}
export function flightDist(t, v, k, walls) {
  if (!(t > 0)) return 0;
  if (!walls || !walls.length) return dragDist(t, v, k);
  let s = 0, rem = t, f = 1, i = 0;
  while (rem > 1e-12) {
    const w = walls[i], lim = w ? w.at : Infinity;
    const va = v * Math.exp(-k * s) * f, dc = dragDist(rem, va, k);
    if (s + dc <= lim) return s + dc;
    rem -= dragTime(Math.max(0, lim - s), va, k);
    s = lim; f = w.f; i++;
  }
  return s;
}
export const bulletSpeed = (s, v, k, walls) => v * Math.exp(-k * s) * wallFactor(s, walls);
export const bulletDrop = (s, v, k = 0, walls) => { const t = flightTime(s, v, k, walls); return 0.5 * BULLET_G * t * t; };
// the point of the arc s metres along d from o (out, when given, is filled and returned)
export function bulletAt(o, d, s, v, k = 0, out = [0, 0, 0], walls) {
  out[0] = o[0] + d[0] * s; out[1] = o[1] + d[1] * s - bulletDrop(s, v, k, walls); out[2] = o[2] + d[2] * s; return out;
}
// the unit tangent of the arc at s: the initial direction bent down by g·t(s)/v(s) (the way the bullet is going there)
export function bulletDir(d, s, v, k = 0, out = [0, 0, 0], walls) {
  const spd = Math.max(1e-3, bulletSpeed(s, v, k, walls));
  const x = d[0], y = d[1] - BULLET_G * flightTime(s, v, k, walls) / spd, z = d[2], l = Math.hypot(x, y, z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l; return out;
}
// ricochet off a hard face: the shot must arrive fast and glance (the angle off the surface under ~18°). One bounce.
// keep: the share of the speed that leaves with the bullet; rest: the share of the normal speed that springs back.
export const RICO = { minV: 200, glance: 0.32, keep: 0.58, rest: 0.38 };
export function ricochetDir(dir, n, out = [0, 0, 0]) {
  const vn = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2];
  let x = dir[0] - (1 + RICO.rest) * vn * n[0], y = dir[1] - (1 + RICO.rest) * vn * n[1], z = dir[2] - (1 + RICO.rest) * vn * n[2];
  const l = Math.hypot(x, y, z) || 1; out[0] = x / l; out[1] = y / l; out[2] = z / l; return out;
}
export function canRicochet(dir, n, speed) {
  if (!(speed >= RICO.minV)) return false;
  const vn = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2];
  return vn < 0 && -vn <= RICO.glance;
}
// closest distance between the ray (o + t·d, 0 ≤ t ≤ len, |d| = 1) and the segment a–b; returns { dist, t }
export function rayToSegment(o, d, len, a, b) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = o[0] - a[0], wy = o[1] - a[1], wz = o[2] - a[2];
  const A = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], B = d[0] * ux + d[1] * uy + d[2] * uz, C = ux * ux + uy * uy + uz * uz;
  const D = d[0] * wx + d[1] * wy + d[2] * wz, E = ux * wx + uy * wy + uz * wz, den = A * C - B * B;
  let t = den > 1e-9 ? (B * E - C * D) / den : 0, s = den > 1e-9 ? (A * E - B * D) / den : 0;
  t = Math.max(0, Math.min(len, t)); s = C > 0 ? Math.max(0, Math.min(1, (B * t + E) / C)) : 0;
  t = Math.max(0, Math.min(len, (B * s - D) / A));
  const px = o[0] + d[0] * t, py = o[1] + d[1] * t, pz = o[2] + d[2] * t, qx = a[0] + ux * s, qy = a[1] + uy * s, qz = a[2] + uz * s;
  return { dist: Math.hypot(px - qx, py - qy, pz - qz), t };
}
// closest points of two segments a–b and c–d: { dist, pa, pb }, pa on a–b, pb on c–d. The grenade's bounce off a
// player reads the normal from pa − pb (the body's capsule is the second segment).
export function segToSegment(a, b, c, d) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
  const wx = a[0] - c[0], wy = a[1] - c[1], wz = a[2] - c[2];
  const A = ux * ux + uy * uy + uz * uz, B = ux * vx + uy * vy + uz * vz, C = vx * vx + vy * vy + vz * vz;
  const D = ux * wx + uy * wy + uz * wz, E = vx * wx + vy * wy + vz * wz, den = A * C - B * B;
  let s = den > 1e-9 ? Math.max(0, Math.min(1, (B * E - C * D) / den)) : 0;
  let t = C > 1e-9 ? Math.max(0, Math.min(1, (B * s + E) / C)) : 0;
  s = A > 1e-9 ? Math.max(0, Math.min(1, (B * t - D) / A)) : 0;
  const pa = [a[0] + ux * s, a[1] + uy * s, a[2] + uz * s], pb = [c[0] + vx * t, c[1] + vy * t, c[2] + vz * t];
  return { dist: Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]), pa, pb };
}
// the hitboxes of a person (the server judges by them; tools/combat-test.mjs checks them), in metres, measured on the
// figures of src/game/avatar.js (the SWAT operator, 1.8 m, and the two bots' soldiers; tools: their skinned vertices by
// bone): every shape is set in the person's own frame — x to the right, y up from the eye, z forward along the heading.
// The pose p = { x, y, z, eye, yaw, pitch } carries the eye height: crouching (eye 1.1 instead of 1.7) brings the hips
// down and compresses the legs, the head and the shoulders keep their place under the eye.
// - the head (zone 1): a sphere of headR, headDrop under the eye and headFwd ahead of it — the skull and the helmet of
//   the model (the soldier's head spans 1.48–1.80 m, ±0.12 m wide); the old 0.18 m ball was half as wide again as the
//   head and took the shoulders into it.
// - the torso (zone 0): a capsule of elliptic section, torsoW to the sides and torsoD front to back (a chest is not as
//   deep as it is wide), from neck under the eye down to the hips (hip of the eye height over the soles); its rounded
//   top meets the shoulders, and a ray beside the neck passes.
// - the arms (zone 3): two capsules of armR each, shoulder → elbow → hand, where the arms of the AK file hold the rifle
//   (src/game/avatar.js hold puts every gun there): the right hand on the grip under the right shoulder, the left on
//   the handguard half a metre ahead; the aim's pitch swings them about the right shoulder as the gun swings. A hit on
//   an arm takes armMul of the body damage.
// - the legs (zone 2): two capsules of legR, legOff to each side, so a ray between them misses; legMul of the body.
// The head wins over everything else where they overlap (the neck); among the rest the nearest along the ray wins.
export const HIT = {
  headR: 0.13, headDrop: 0.06, headFwd: 0.04,
  neck: 0.36, hip: 0.5, torsoW: 0.21, torsoD: 0.15,
  armR: 0.065, armMul: 0.8, arms: [[[0.18, -0.25, 0], [0.28, -0.5, 0.1], [0.18, -0.3, 0.17]], [[-0.18, -0.25, 0], [-0.11, -0.33, 0.36], [0.05, -0.24, 0.5]]],
  legR: 0.11, legOff: 0.13, legMul: 0.75,
  grace: 0.05,
};
export const Z_TORSO = 0, Z_HEAD = 1, Z_LEGS = 2, Z_ARMS = 3;
// the damage of one pellet of weapon W to a zone, before the drag and the walls take their share
export const zoneDmg = (W, zone) => zone === Z_HEAD ? W.head : zone === Z_LEGS ? W.dmg * HIT.legMul : zone === Z_ARMS ? W.dmg * HIT.armMul : W.dmg;
// the nearest hit of the ray (o + t·d, 0 ≤ t ≤ len, |d| = 1) on the pose p: { t, zone } or null
export function rayHit(o, d, len, p) {
  const e = p.eye || 1.7, c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), ox = o[0] - p.x, oz = o[2] - p.z;
  // the ray in the person's frame (right = (cos, 0, −sin), forward = (−sin, 0, −cos) of the yaw): a turn keeps t
  const lo = [ox * c - oz * s, o[1] - p.y, -ox * s - oz * c], ld = [d[0] * c - d[2] * s, d[1], -d[0] * s - d[2] * c];
  const hc = [0, -HIT.headDrop, HIT.headFwd], head = rayToSegment(lo, ld, len, hc, hc);
  if (head.dist <= HIT.headR) return { t: head.t, zone: Z_HEAD };
  let best = null;
  const take = (h, r, zone) => { if (h.dist <= r && (!best || h.t < best.t)) best = { t: h.t, zone }; };
  const foot = -e, hip = foot + HIT.hip * e, top = Math.max(hip, -HIT.neck), k = HIT.torsoW / HIT.torsoD;
  // the torso's depth stretched to its width: the ellipse becomes a circle, the ray keeps its t
  take(rayToSegment([lo[0], lo[1], lo[2] * k], [ld[0], ld[1], ld[2] * k], len, [0, top, 0], [0, hip, 0]), HIT.torsoW, Z_TORSO);
  for (const side of [1, -1]) take(rayToSegment(lo, ld, len, [side * HIT.legOff, hip, 0], [side * HIT.legOff, foot + 0.05, 0]), HIT.legR, Z_LEGS);
  const pc = Math.cos(p.pitch || 0), ps = Math.sin(p.pitch || 0), S = HIT.arms[0][0];
  const aim = q => { const u = q[1] - S[1], w = q[2] - S[2]; return [q[0], S[1] + u * pc + w * ps, S[2] + w * pc - u * ps]; };   // the gun's swing about the right shoulder
  for (const arm of HIT.arms) {
    const [a, b, h] = arm.map(aim);
    take(rayToSegment(lo, ld, len, a, b), HIT.armR, Z_ARMS);
    take(rayToSegment(lo, ld, len, b, h), HIT.armR, Z_ARMS);
  }
  return best;
}
