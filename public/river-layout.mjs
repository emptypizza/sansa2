export const VILLAGE_LAYOUT_OFFSET = Object.freeze({ x: 1.2, z: -20.95 });

// Longitudinal stations in the reference world's coordinates. Widths are half widths.
const stations = [
  [-74, -15, 1.15, 5.2], [-66, -10, 1.65, 4.7], [-59, -2, 2.1, 2.55],
  [-53, 5, 2.15, 0.75], [-50, 14, 2.4, 0.24], [-44, 22, 2.15, -0.1],
  [-34, 25, 1.95, -0.11], [-24, 27, 2.4, -0.12], [-14, 31, 2.65, -0.13],
  [-4, 36, 2.65, -0.14], [6, 40, 2.5, -0.15], [17, 44, 2.25, -0.16],
  [24, 45, 2.35, -0.16], [33, 43, 2.55, -0.16], [39, 40.2, 2.65, -0.16],
  [43, 37.8, 2.8, 0.055], [45, 36.5, 2.4, 0.055],
];

export const RIVER_START_Z = stations[0][0] + VILLAGE_LAYOUT_OFFSET.z;
export const RIVER_END_Z = stations.at(-1)[0] + VILLAGE_LAYOUT_OFFSET.z;
export const RIVER_BANK_WIDTH = 1.65;
export const RIVER_ACTOR_PADDING = 0.28;

const bankClearance = 0.52;
const railThickness = 0.10;
const railInsetEnd = 0.55;
const deckRise = 0.47;
const landingClearance = 0.75;

const unit = (n) => Math.max(0, Math.min(1, n));
const smooth = (n) => n * n * (3 - 2 * n);

const centerSlopes = stations.map((station, i) => {
  const previous = stations[Math.max(0, i - 1)];
  const next = stations[Math.min(stations.length - 1, i + 1)];
  return (next[1] - previous[1]) / (next[0] - previous[0]);
});

export function riverSection(z) {
  const sourceZ = Math.max(stations[0][0], Math.min(stations.at(-1)[0], z - VILLAGE_LAYOUT_OFFSET.z));
  let index = 0;
  while (index < stations.length - 2 && sourceZ > stations[index + 1][0]) index++;
  const [startZ, startX, startWidth, startWater] = stations[index];
  const [endZ, endX, endWidth, endWater] = stations[index + 1];
  const span = endZ - startZ;
  const t = (sourceZ - startZ) / span;
  const t2 = t * t;
  const t3 = t2 * t;
  const x = (2 * t3 - 3 * t2 + 1) * startX + (t3 - 2 * t2 + t) * span * centerSlopes[index] +
    (-2 * t3 + 3 * t2) * endX + (t3 - t2) * span * centerSlopes[index + 1] + VILLAGE_LAYOUT_OFFSET.x;
  const halfWidth = startWidth + (endWidth - startWidth) * smooth(t) +
    0.12 * Math.sin(sourceZ * 0.49) + 0.075 * Math.sin(sourceZ * 1.31);
  return { x, halfWidth, width: 2 * halfWidth, waterY: startWater + (endWater - startWater) * t };
}

export const riverCenterX = (z) => riverSection(z).x;
export const riverHalfWidth = (z) => riverSection(z).halfWidth;
export const riverWidth = (z) => riverSection(z).width;

export const RIVER_BRIDGES = Object.freeze([
  ['north', -52], ['middle', -25], ['south', 25],
].map(([id, sourceZ]) => {
  const z = sourceZ + VILLAGE_LAYOUT_OFFSET.z;
  const { x, halfWidth: waterHalfWidth } = riverSection(z);
  const halfLength = waterHalfWidth + 3.5;
  const halfWidth = 1.58;
  const west = Object.freeze({ x: x - halfLength - landingClearance, z });
  const east = Object.freeze({ x: x + halfLength + landingClearance, z });
  return Object.freeze({ id, x, z, halfLength, halfWidth, width: 2 * halfWidth, west, east });
}));

export const RIVER_APPROACH = RIVER_BRIDGES.at(-1).east;

export function riverDistance(x, z) {
  if (z < RIVER_START_Z || z > RIVER_END_Z) return Infinity;
  const section = riverSection(z);
  return Math.abs(x - section.x) - section.halfWidth;
}

export const isRiverWater = (x, z) => riverDistance(x, z) <= 0;

export function riverBridgeAt(x, z, inset = 0) {
  return RIVER_BRIDGES.find((bridge) => Math.abs(x - bridge.x) <= bridge.halfLength + 1e-7 &&
    Math.abs(z - bridge.z) < bridge.halfWidth - inset);
}

export function isRiverBlocked(x, z, padding = RIVER_ACTOR_PADDING) {
  if (riverDistance(x, z) < bankClearance + padding && !riverBridgeAt(x, z, padding + railThickness)) return true;
  return RIVER_BRIDGES.some((bridge) => Math.abs(x - bridge.x) < bridge.halfLength - railInsetEnd + padding &&
    Math.abs(Math.abs(z - bridge.z) - bridge.halfWidth) < railThickness + padding);
}

// Carve a shallow bed. On the elevated north reach, blend the shore into the surrounding local terrain.
export function riverTerrainHeight(x, z, baseHeight = 0) {
  if (z < RIVER_START_Z || z > RIVER_END_Z) return baseHeight;
  const section = riverSection(z);
  const distance = Math.abs(x - section.x) - section.halfWidth;
  const shoulder = 6;
  if (distance >= shoulder) return baseHeight;
  const bankY = Math.max(baseHeight, section.waterY + 0.28);
  const bank = baseHeight + (bankY - baseHeight) * smooth(unit((shoulder - distance) / (shoulder - RIVER_BANK_WIDTH)));
  const depth = 1 - smooth(unit((distance + 0.60) / (RIVER_BANK_WIDTH + 0.60)));
  return bank + (Math.min(bank, section.waterY - 0.73) - bank) * depth;
}

export function riverBridgeHeight(bridge, x, z = bridge.z, bankHeight = riverTerrainHeight) {
  const west = bridge.x - bridge.halfLength;
  const east = bridge.x + bridge.halfLength;
  const t = unit((x - west) / (east - west));
  const section = riverSection(z);
  const bankOffset = section.halfWidth + RIVER_BANK_WIDTH;
  const westY = bankHeight(Math.min(west, section.x - bankOffset), z);
  const eastY = bankHeight(Math.max(east, section.x + bankOffset), z);
  return westY + (eastY - westY) * t + deckRise * Math.sin(Math.PI * t) ** 2;
}

export function riverWalkHeight(x, z, bankHeight) {
  const bridge = riverBridgeAt(x, z);
  return bridge ? riverBridgeHeight(bridge, x, z, bankHeight) : null;
}

// Centerline bridge landings guide the world's obstacle-aware router across the water.
export function riverCrossingWaypoints(from, to) {
  if (Math.max(from.z, to.z) < RIVER_START_Z || Math.min(from.z, to.z) > RIVER_END_Z) return [];
  const fromBank = from.x < riverCenterX(from.z) ? 'west' : 'east';
  const toBank = to.x < riverCenterX(to.z) ? 'west' : 'east';
  if (fromBank === toBank) return [];

  const fromBridge = riverBridgeAt(from.x, from.z, RIVER_ACTOR_PADDING);
  const toBridge = riverBridgeAt(to.x, to.z, RIVER_ACTOR_PADDING);
  if (fromBridge && fromBridge === toBridge) return [];
  if (fromBridge) return [fromBridge[toBank]];
  if (toBridge) return [toBridge[fromBank]];

  let best = RIVER_BRIDGES[0];
  let bestDistance = Infinity;
  for (const bridge of RIVER_BRIDGES) {
    const entry = bridge[fromBank];
    const exit = bridge[toBank];
    const distance = Math.hypot(from.x - entry.x, from.z - entry.z) +
      Math.abs(exit.x - entry.x) + Math.hypot(to.x - exit.x, to.z - exit.z);
    if (distance >= bestDistance) continue;
    bestDistance = distance;
    best = bridge;
  }
  return [best[fromBank], best[toBank]];
}
