/* ---------- the fleet: what runs in Daugavpils in 2026 ----------
   The trams by the list of the city's cars (transphoto.org, December 2026), the buses by the reports of Daugavpils
   satiksme on its projects of 2022–2023. The models themselves: tools/transit → models/transit/*.glb.
   A kind: secs — its sections from the front, [model, length, the bogies or axles in metres from the front end of the
   section (one: it hangs on the joint ahead of or behind it), the gap to the next]; steer — how far from the front the
   steered axle is; cars — [number, livery]. A livery: up to four colours, the slots of the looks in the models. */
const LIVERY = [
  ['#f2c80f', '#97141c', '#ffffff', '#1a1c1e'],   // 0  Daugavpils satiksme: yellow over carmine (71-911, EVO1)
  ['#ee5a12', '#2a6db5', '#2a6db5', '#ee5a12'],   // 1  71-623: orange with a blue mask and roof, as delivered
  ['#d8231c', '#d8231c', '#f0f0ee', '#2476b8'],   // 2  71-623: red, a white stripe, the blue roof
  ['#eceeee', '#eceeee', '#3f7fc0', '#e4e6e6'],   // 3  71-623: white
  ['#c9d420', '#c9d420', '#f2f4e8', '#b9c41c'],   // 4  71-623: lime
  ['#a83a9c', '#2fae5a', '#2fae5a', '#a83a9c'],   // 5  71-623: magenta with a green mask
  ['#ecebe7', '#c8181f', '#c8181f', '#c8181f'],   // 6  71-631: white, red below and above
  ['#1c6cb4', '#e6e8e6', '#1c6cb4', '#d9dcda'],   // 7  Tatra: blue, white above and below
  ['#d9251b', '#d9251b', '#d9251b', '#121314'],   // 8  Scania on gas: red with black
  ['#c3cf2a', '#d3d6d7', '#c3cf2a', '#121314'],   // 9  Scania on batteries: lime roof, a light skirt
  ['#e9ebec', '#2b5f9e', '#c9ced1', '#e9ebec'],   // 10 the regional coaches
  ['#f1c40c', '#1e2147', '#f0561d', '#b9bec1']    // 11 the diesel trains: yellow and dark blue, orange lines
];
const n3 = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i).padStart(3, '0'));
const FLEET = {
  t911: { secs: [['t911', 16.1, [5.0, 12.35], 0]], cars: n3(14, 21).map(n => [n, 0]) },
  t623: { secs: [['t623', 16.2, [4.35, 11.85], 0]], cars: [['001', 2], ['002', 1], ['003', 3], ['004', 1], ['005', 1], ['006', 4], ['007', 1], ['008', 5]] },
  evo1: { secs: [['evo1', 15.2, [4.9, 11.95], 0]], cars: n3(22, 25).map(n => [n, 0]) },
  t631: { secs: [['t631a', 11.2, [4.35], 0.36], ['t631b', 5.0, [2.5], 0.36], ['t631c', 10.4, [6.2], 0]], cars: n3(9, 12).map(n => [n, 6]) },
  t3: { secs: [['t3', 14.0, [3.8, 10.2], 1.05], ['t3', 14.0, [3.8, 10.2], 0]], cars: [['070', 7], ['074', 7], ['078', 7]], trail: ['071', '075', '077'] },
  scania: { secs: [['scania', 12.1, [2.75, 8.75], 0]], steer: 2.75, cars: [...n3(371, 376).map(n => [n, 8]), ...n3(391, 396).map(n => [n, 9])] },
  scaniaA: { secs: [['scaniaA', 10.95, [2.75, 8.65], 0.9], ['scaniaB', 6.25, [3.3], 0]], steer: 2.75, cars: n3(377, 390).map(n => [n, 8]) },
  coach: { secs: [['coach', 12.2, [2.7, 8.9], 0]], steer: 2.7, cars: [['', 10]] }
};
// the numbers that stand on the vehicles, in the order of their cells on the sheet of signs
const NUMBERS = [...new Set([...Object.values(FLEET).flatMap(f => [...f.cars.map(c => c[0]), ...(f.trail || [])])])].filter(Boolean);
export { FLEET, LIVERY, NUMBERS };
