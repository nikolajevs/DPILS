/* The routes of the trams and the buses found on the network of the model (route-match.js), apart from the page, so that a
   helper beside it does it while the houses are built (src/core/helpers.js) — or the page, where it has none. */
import { buildNet, dDir, matchShape } from './route-match.js';

/* A bus keeps to the right-hand lane: half way to the kerb on a two-way road, the outer lane of one carriageway of a pair
   (driving it against its way is allowed but dear, in case the pair is misread); a tram stays on the track. */
const OPT = [{ reach: 30, maxTurn: 75 * Math.PI / 180, keepRight: true, max: 8 }, { reach: 40, maxTurn: 150 * Math.PI / 180, side: true, uturn: 40, max: 6 }];
/* The shapes of one kind (0 the trams, 1 the buses) laid on its ways. shapes: [{ pts, coach }]; bay: the buses' own
   driveway along the platform of the bus station, { x, z, way } or null: the stop there lies on it, so a coach's vertex
   there may only be laid on it (else the shortest way out north takes the other driveway, away from the platform).
   → per shape { pts, at (matchShape), way: per point the way it is reached along (-1 across a gap), place: per vertex the
   point on the network { x, z, way, dx, dz: which way the vehicle goes there }, or null } */
function* routes({ kind, ways, shapes, bay }) {
  const net = buildNet(ways, kind ? { cross: true } : {}), opt = OPT[kind];
  const wayOf = d => (d >= 0 ? net.E[d >> 1].way : -1);
  for (const { pts, coach } of shapes) {
    const m = matchShape(net, pts, coach && bay ? { ...opt, allow: (x, z, q) => Math.hypot(x - bay.x, z - bay.z) > 12 || wayOf(q.d) === bay.way } : opt);
    yield { pts: m.pts, at: m.at, way: m.de.map(wayOf), place: m.place.map(q => { if (!q) return null; const [dx, dz] = dDir(net, q.d); return { x: q.x, z: q.z, way: wayOf(q.d), dx, dz }; }) };
  }
}
const routeWork = m => [...routes(m)];

export { routeWork, routes };
