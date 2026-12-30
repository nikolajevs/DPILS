// The lidar measures the crown. At these bends the asphalt reaches past the road segments
// used by treeRoom. Start the trunk on the verge, or at the centre of its parking island.
// Key by the measured (x, z) on the 20 cm lidar grid, independent of the order of the trees.
const key = (x, z) => Math.round(x * 5) * 100000 + Math.round(z * 5);
const sites = new Map([
  [key(2692, -369.2), { x: 2692, z: -366.8 }],         // fork west of Vasarnīcu
  [key(-1487.4, 1014), { x: -1486.4, z: 1014.8 }],    // yard by Kandavas
  [key(-980.8, 1305.6), { x: -980.45, z: 1306.8 }],  // parking exit by Viestura
  [key(-2767, -2205.6), { x: -2767.4, z: -2204.2 }],  // Cēsu
]);

export const trunkSite = (x, z) => sites.get(key(x, z));
