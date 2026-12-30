// The inside of the submarine: rooms, walls, ladders and the places where you can do something.
// Metres in the boat's own space: x to the right, y up from the middle of the hull, z towards the stern.
export const FLOOR = [0.2, -2.7]; // upper and lower deck
export const HULL = { long: 96, r: 5, bow: -48, stern: 48, deck: 5.15, sail: { z: -14, half: 5.4, wide: 1.25, top: 11.4 }, keel: 5 };
const W0 = 3.55, W1 = 3.45;
// name, deck, from z, to z, what happens there
export const ROOMS = [
  { id: 'ward', name: 'OFFICERS', d: 0, z0: -36, z1: -27, what: 'Two cabins and a table for the officers.' },
  { id: 'sonar', name: 'SONAR ROOM', d: 0, z0: -27, z1: -21, what: 'Here the crew listens to the sea.' },
  { id: 'control', name: 'CONTROL ROOM', d: 0, z0: -21, z1: -7, what: 'Helm, diving panel, periscope, weapons and chart table.' },
  { id: 'captain', name: 'CAPTAIN AND RADIO', d: 0, z0: -7, z1: -1, what: 'Captain on the left, radio room on the right.' },
  { id: 'mess', name: 'MESS AND GALLEY', d: 0, z0: -1, z1: 10, what: 'Kitchen and tables. The way in and out is here.' },
  { id: 'engine', name: 'ENGINE ROOM', d: 0, z0: 10, z1: 23, what: 'Two diesels. They need air, so only at the surface or with the snorkel up.' },
  { id: 'motor', name: 'MOTOR ROOM', d: 0, z0: 23, z1: 35, what: 'The electric motor that turns the propeller.' },
  { id: 'torpedo', name: 'TORPEDO ROOM', d: 1, z0: -37, z1: -20, what: 'Six tubes and twelve torpedoes on racks.' },
  { id: 'bunks', name: 'CREW BUNKS', d: 1, z0: -20, z1: -5, what: 'Eighteen beds, three high.' },
  { id: 'wash', name: 'WASHROOM AND STORES', d: 1, z0: -5, z1: 1, what: 'Showers on the left, food on the right.' },
  { id: 'battery', name: 'BATTERY ROOM', d: 1, z0: 1, z1: 12, what: 'All the energy for driving under water.' },
  { id: 'pump', name: 'PUMP ROOM', d: 1, z0: 12, z1: 22, what: 'Trim pumps and the bottles of pressed air.' },
];
export const LADDERS = [
  { x: 2.75, z: -8.1, a: 0, b: 1, say: ['CLIMB DOWN TO THE BUNKS', 'CLIMB UP TO THE CONTROL ROOM'] },
  { x: -2.8, z: 8.9, a: 0, b: 1, say: ['CLIMB DOWN TO THE BATTERY ROOM', 'CLIMB UP TO THE MESS'] },
  { x: 2.8, z: -35, a: 0, b: 1, say: ['CLIMB DOWN TO THE TORPEDO ROOM', 'CLIMB UP TO THE OFFICERS'] },
];
export const HATCH = { x: 2.7, z: 0.3 }, TOWER = { x: 1.9, z: -9.6 }; // to the deck, and up the tower to the bridge
// where you stand, how close, and which panel opens
export const STATIONS = [
  { id: 'helm', d: 0, x: -1.7, z: -18.9, r: 1.25, say: 'TAKE THE HELM' },
  { id: 'dive', d: 0, x: -2.7, z: -15.2, r: 1.5, say: 'USE THE DIVING PANEL' },
  { id: 'scope', d: 0, x: 0, z: -14.2, r: 1.15, say: 'LOOK THROUGH THE PERISCOPE' },
  { id: 'fire', d: 0, x: 2.4, z: -14.2, r: 1.5, say: 'USE THE WEAPONS PANEL' },
  { id: 'sonar', d: 0, x: 2.4, z: -18.2, r: 1.5, say: 'USE THE SONAR' },
  { id: 'chart', d: 0, x: -1.5, z: -10.2, r: 1.7, say: 'USE THE SEA CHART' },
  { id: 'sonar', d: 0, x: 2.2, z: -24, r: 2.2, say: 'USE THE SONAR' },
  { id: 'learn', d: 0, x: -2.4, z: -4, r: 1.6, say: 'OPEN THE LESSONS' },
  { id: 'chart', d: 0, x: 2.4, z: -4, r: 1.6, say: 'SEE WHERE EVERYONE IS' },
  { id: 'power', d: 0, x: -2.4, z: 25.4, r: 1.8, say: 'USE THE ENGINE PANEL' },
  { id: 'power', d: 0, x: 0, z: 12, r: 1.1, say: 'USE THE ENGINE PANEL' },
  { id: 'tubes', d: 1, x: 0, z: -34.6, r: 2.2, say: 'LOAD A TORPEDO BY HAND' },
  { id: 'power', d: 1, x: 0, z: 5, r: 1.2, say: 'USE THE ENGINE PANEL' },
  { id: 'dive', d: 1, x: 0, z: 17, r: 1.6, say: 'USE THE DIVING PANEL' },
];
const bulk = (d, z, w = d ? W1 : W0) => [[d, -4.6, z - 0.12, -0.55, z + 0.12], [d, 0.55, z - 0.12, 4.6, z + 0.12]], pair = (d, x0, z0, x1, z1) => [[d, x0, z0, x1, z1], [d, -x1, z0, -x0, z1]];
// Everything you cannot walk through: deck, x0, z0, x1, z1
export const BLOCKS = [
  ...[-27, -21, -7, -1, 10, 23].flatMap((z) => bulk(0, z)), ...[-20, -5, 1, 12].flatMap((z) => bulk(1, z)),
  [0, -4.6, -37, 4.6, -36], [0, -4.6, 35, 4.6, 36], [1, -4.6, -38, 4.6, -36.6], [1, -4.6, 22, 4.6, 23],
  // officers: two cabins on the left, table on the right
  [0, -1.15, -36, -1.0, -33.6], [0, -1.15, -32.4, -1.0, -30.2], [0, -1.15, -29, -1.0, -27], [0, -4.6, -31.6, -1.0, -31.4], [0, -3.6, -36, -2.4, -33.4], [0, -3.6, -30.2, -2.4, -27.2], [0, 1.5, -32.2, 2.7, -29], 
  // sonar room consoles
  [0, 3.0, -26.6, 4.6, -21.4], [0, -4.6, -26.6, -2.8, -21.4],
  // control room: helm desk, diving panel, weapons desks, periscopes, chart table
  [0, -3.4, -21, -0.75, -19.7], [0, -4.6, -19.4, -3.25, -12.2], [0, 3.0, -20.6, 4.6, -11.6], [0, -0.24, -15.6, 0.24, -15.1], [0, -0.24, -12.4, 0.24, -11.9], [0, -3.0, -11.4, -1.9, -8.8], [0, -4.6, -11.8, -3.3, -7],
  // captain and radio
  [0, -1.0, -7, -0.88, -4.6], [0, -1.0, -3.4, -0.88, -1], [0, 0.88, -7, 1.0, -4.6], [0, 0.88, -3.4, 1.0, -1], [0, -4.6, -6.8, -2.9, -4.7], [0, -3.4, -2.2, -1.2, -1], [0, 3.0, -6.8, 4.6, -1],
  // mess: galley left, tables right
  [0, -4.6, -0.8, -2.7, 5.2], [0, -1.7, 0.6, -1.0, 4.2], [0, 1.2, 1.7, 2.6, 3.7], [0, 1.2, 5.1, 2.6, 7.1], [0, 3.3, 1.2, 4.6, 9.6],
  // two diesels, switchboards, motor and shaft
  ...pair(0, 1.0, 12.6, 3.0, 21.6), [0, -4.6, 23.4, -2.9, 27.6], [0, -1.0, 28.2, 1.0, 34.6], ...pair(0, 2.7, 28.6, 4.6, 34.6),
  // torpedo racks and tubes
  ...pair(1, 1.25, -33.2, 3.45, -21.4),
  // bunks, washroom, stores, batteries, pumps and bottles
  ...pair(1, 1.15, -18.6, 3.45, -9.4), [1, -4.6, -4.8, -1.2, 0.8], [1, 1.2, -4.8, 4.6, 0.8], [1, 1.0, 1.4, 4.6, 11.6], [1, -4.6, 1.4, -1.0, 7.4], ...pair(1, 1.5, 12.6, 4.6, 21.6),
];
const LIMIT = [W0, W1];
// Keep a person (radius 0.28) out of the furniture. p has x, z.
export function push(p, d, r = 0.28) {
  for (let n = 0; n < 2; n++) for (const [D, x0, z0, x1, z1] of BLOCKS) { if (D !== d || p.x < x0 - r || p.x > x1 + r || p.z < z0 - r || p.z > z1 + r) continue;
    const cx = Math.min(x1, Math.max(x0, p.x)), cz = Math.min(z1, Math.max(z0, p.z)), dx = p.x - cx, dz = p.z - cz, l = Math.hypot(dx, dz); if (l >= r) continue; if (l > 1e-5) { p.x = cx + dx / l * r; p.z = cz + dz / l * r; continue; }
    const e = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z], i = e.indexOf(Math.min(...e)); if (i === 0) p.x = x0 - r; else if (i === 1) p.x = x1 + r; else if (i === 2) p.z = z0 - r; else p.z = z1 + r; }
  p.x = Math.max(-LIMIT[d] + r, Math.min(LIMIT[d] - r, p.x)); return p;
}
export const blocked = (x, z, d, r = 0.05) => Math.abs(x) > LIMIT[d] || BLOCKS.some(([D, x0, z0, x1, z1]) => D === d && x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r);
export const roomAt = (d, z) => ROOMS.find((r) => r.d === d && z >= r.z0 && z < r.z1) || null;
// Walk a straight-ish way to a room when you tap it on the plan
export const doorway = (r) => ({ x: 0, z: r.id === 'motor' ? r.z0 + 1.6 : r.id === 'control' ? -17.2 : r.id === 'torpedo' ? -34.4 : r.id === 'engine' ? 11.2 : (r.z0 + r.z1) / 2, d: r.d });
