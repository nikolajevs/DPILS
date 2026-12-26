/* A shot out of a car on the move, as each page draws it (mp.js, impacts.js; tools/net-test.mjs checks it).
   The server flies the bullet from the seat as the passenger's own page showed it at the click (server/game.mjs shoot):
   his aim is judged by what he saw. By the time the shot comes to another page the car has gone on there: to a bystander
   by the way of the shot over the network, to the driver, whose own car is the first of all, by both their pings and the
   delay a passenger sees it with — five metres at 60 km/h and a ping of 80. Drawn from the server's place, the bullets of the one
   beside him came out of the road behind the car. So the streak alone is moved: it leaves the seat where the page has it
   now and comes onto the true way within MEET metres; the walls, the bodies and the marks stay where the server has them. */
export const MEET = 40, STALE = 40;   // m; farther than STALE the car on this page is not the one of the shot (its place has not come yet)

// from the place of the shot o to the seat as it is drawn: [dx, dy, dz]
export function rideShift(o, seat) {
  const off = seat.map((v, i) => v - o[i]);
  return Math.hypot(...off) > STALE ? [0, 0, 0] : off;
}
// the point p of the true way, s metres from the muzzle, as the streak passes it; meet: where it is on that way
export function rideAt(p, off, s, meet) {
  const k = s < meet ? 1 - s / meet : 0;
  return [p[0] + off[0] * k, p[1] + off[1] * k, p[2] + off[2] * k];
}
// the car has already passed the place where the bullet of the way d ends: a streak would fly backwards
export const ridePast = (off, d, meet) => off[0] * d[0] + off[1] * d[1] + off[2] * d[2] >= meet;
