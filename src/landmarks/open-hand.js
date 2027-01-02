import { openLedus } from '../ledus/house.js';
import { openSpw } from '../speedway/house.js';
import { openPetera } from '../petera/house.js';
import { openUnity } from '../unity/house.js';
import { openDU } from './du-in.js';
import { lmW } from './frame.mjs';
import { openLatgola } from './latgola-in.js';

// who opens the inside of a landmark on the page, by the key of its plan (hand-plans.mjs): fn(plan, b), b its entry in BLD
const zoned = (...at) => (plan, b) => openDU(plan, b, at.map(([u, v]) => lmW(plan.f, u, v)));   // the parts of a big building, drawn one by one
const OPEN = {
  unity: openUnity, petera: openPetera, ledus: openLedus, standA: openSpw, standB: openSpw, spwHut: openSpw, latgola: openLatgola,
  du: zoned([5, 19], [5, 58], [25, 8], [25, 69], [20, 38]), p1: zoned([21, 88], [30, 36], [85, 25], [40, 66], [66, 56], [92, 84])
};
const openLandmark = (plan, b) => { b.shut = false; OPEN[plan.key](plan, b); };

export { openLandmark };
