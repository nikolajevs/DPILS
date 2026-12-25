import { openUnity } from '../unity/house.js';

// who opens the inside of a landmark on the page, by the key of its plan (hand-plans.mjs): fn(plan, b), b its entry in BLD
const OPEN = { unity: openUnity };
const openLandmark = (plan, b) => { b.shut = false; OPEN[plan.key](plan, b); };

export { openLandmark };
