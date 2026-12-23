/* ---------- the fences a body climbs over ----------
   The COL tags of the fences of the city: the front fences of the private houses (src/landmarks/fences.js) and their
   gates, the fences of the works, the school grounds and the city (src/landmarks/industry.js), the hedges
   (src/landmarks/hedges.js) and WALL_TAG, the other fences and walls drawn as such: the grey walls of OpenStreetMap
   (src/world/streets.js), the fence round the tanks of a filling station (src/landmarks/fuel.js), the screen round the
   containers of a yard (src/landmarks/yards.js), the railing of the police before the Commandant's house in the fortress
   (src/fortress/arsenals.js), the low stone walls of the parks (src/landmarks/parks.js) and the railing before the
   Olympic centre (src/landmarks/olympic-center.js). The vault (src/game/player.js vaultTry) takes a body over any of them
   up to VAULT.fence — the tallest fence of the city is 3 m — and over any other obstacle up to VAULT.max (the owner,
   22.12.2026: the body climbs over every fence). */
const FENCE_TAG = 8, GATE_TAG = 9, WORKS_TAG = 14, HEDGE_TAG = 15, WALL_TAG = 16;
const CLIMB_TAGS = new Set([FENCE_TAG, GATE_TAG, WORKS_TAG, HEDGE_TAG, WALL_TAG]);

export { CLIMB_TAGS, FENCE_TAG, GATE_TAG, HEDGE_TAG, WALL_TAG, WORKS_TAG };
