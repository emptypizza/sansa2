import { VILLAGE_LAYOUT_OFFSET } from './river-layout.mjs';

const TAU = Math.PI * 2;
const position = (x, z) => ({ x: x + VILLAGE_LAYOUT_OFFSET.x, z: z + VILLAGE_LAYOUT_OFFSET.z });
const clamp = (number, min, max) => Math.max(min, Math.min(max, number));
const soften = (t) => t * t * (3 - 2 * t);

export const ENTRY_POND = Object.freeze({ ...position(24.5, 46.5), rx: 17, rz: 8.8, height: .06 });
export const POND_CENTER = Object.freeze({ ...position(21.5, 2.5), rx: 5.7, rz: 5.4, height: .035 });
export const POND_DESTINATION = Object.freeze(position(29.65, 2.5));
export const POND_DECK = Object.freeze({ ...position(27.9, 2.5), width: 2.8, depth: 3.2, height: .185 });
export const SHELTER_PATH = Object.freeze({ rx: 10.05, rz: 9.75, width: 1.85 });

const bridgeStart = position(28.9, 35);
const bridgeEnd = position(31.4, 56.4);
const bridgeLength = Math.hypot(bridgeEnd.x - bridgeStart.x, bridgeEnd.z - bridgeStart.z);
const ux = (bridgeEnd.x - bridgeStart.x) / bridgeLength;
const uz = (bridgeEnd.z - bridgeStart.z) / bridgeLength;
export const POND_BRIDGE = Object.freeze({ start: bridgeStart, end: bridgeEnd, length: bridgeLength, width: 2.7, yaw: Math.atan2(ux, uz) });

export const FLOATING_LAMPS = Object.freeze([
  [9.9, 41.25, .53], [13.7, 43.6, .33], [11.9, 44.7, .42], [32.7, 48.2, .48], [34.9, 49.3, .29],
  [34.3, 46.6, .37], [22.9, 41, .44], [24.6, 41.5, .31], [8.3, 40.7, .36],
].map(([x, z, size]) => ({ ...position(x, z), size })));

export const SHELTER_LAMPS = Object.freeze([
  [18.5, 4.5], [23.5, -.5], [18.5, .5], [22.5, 3.5], [24.5, 4.5], [20.5, 6.5],
].map(([x, z], index) => ({ ...position(x, z), size: .32 + .04 * (index % 3) })));

const pondRadius = [
  1.02, 1.035, 1.045, 1.015, .985, .945, .912, .880, .894, .930, .976, 1.01, .965, .925, .903, .905,
  .94, 1.04, 1.16, 1.235, 1.17, 1.09, 1.02, .977, .945, .94, .96, .99, 1.025, 1.038, 1.020, 1.014,
];

export function pondShape(pond, angle) {
  if (pond !== ENTRY_POND) return 1;
  const index = ((angle % TAU + TAU) % TAU) * pondRadius.length / TAU;
  const from = Math.floor(index);
  const t = soften(index - from);
  return pondRadius[from] * (1 - t) + pondRadius[(from + 1) % pondRadius.length] * t;
}

export function pondBoundary(pond, angle, margin = 0) {
  const radius = pondShape(pond, angle);
  return { x: pond.x + (pond.rx + margin) * radius * Math.cos(angle), z: pond.z + (pond.rz + margin) * radius * Math.sin(angle) };
}

function insideWater(pond, x, z, margin) {
  const dx = (x - pond.x) / (pond.rx + margin);
  const dz = (z - pond.z) / (pond.rz + margin);
  const radius = pondShape(pond, Math.atan2(dz, dx));
  return dx * dx + dz * dz < radius * radius;
}

export function nearPondWater(x, z, margin = 0) {
  return insideWater(POND_CENTER, x, z, margin) || insideWater(ENTRY_POND, x, z, margin);
}

export function pondBridgePosition(along, across = 0) {
  return { x: bridgeStart.x + ux * along + uz * across, z: bridgeStart.z + uz * along - ux * across };
}

export function pondBridgeHeight(along) {
  const edge = clamp(Math.min(along, bridgeLength - along) / 1.4, 0, 1);
  return (.15 + .18 * Math.sin(Math.PI * along / bridgeLength) ** 2) * soften(edge);
}

function bridgeCoordinates(x, z) {
  const dx = x - bridgeStart.x;
  const dz = z - bridgeStart.z;
  return { along: dx * ux + dz * uz, across: dx * uz - dz * ux };
}

function onViewingDeck(x, z) {
  return Math.abs(x - POND_DECK.x) <= POND_DECK.width / 2 && Math.abs(z - POND_DECK.z) <= POND_DECK.depth / 2;
}

export function pondAllowsWalking(x, z) {
  const { along, across } = bridgeCoordinates(x, z);
  if (along > 0 && along < bridgeLength) {
    const offset = Math.abs(across);
    if (offset <= 1.05) return true;
    if (offset < 1.57) return false;
  }
  return onViewingDeck(x, z) || !nearPondWater(x, z, .28);
}

export function pondFloorHeight(x, z) {
  const { along, across } = bridgeCoordinates(x, z);
  if (along >= 0 && along <= bridgeLength && Math.abs(across) <= POND_BRIDGE.width / 2) return pondBridgeHeight(along);
  if (onViewingDeck(x, z)) return POND_DECK.height;
  return null;
}

const firstPondSeat = 100;
function bench(x, z, angle, index) {
  return {
    x, z, angle,
    slots: [-.56, .56].map((offset, slot) => {
      const seat = { x: x + Math.cos(angle) * offset, z: z - Math.sin(angle) * offset, angle };
      return { ...seat, id: firstPondSeat + index * 2 + slot, approach: { x: seat.x + Math.sin(angle) * 1.25, z: seat.z + Math.cos(angle) * 1.25 } };
    }),
  };
}

export const POND_BENCHES = Object.freeze([
  [18.507, -5.44, .36], [13.132, 4.971, 1.858], [28.668, 7.347, -2.165], [28.668, -2.347, -.976],
  [23.617, 10.699, -2.889], [17.392, 9.961, 2.638], [13.704, -1.336, 1.114], [24.493, -5.44, -.36],
  [15.5, 56.2, Math.PI], [28, 56.2, Math.PI],
].map(([x, z, angle], index) => { const p = position(x, z); return bench(p.x, p.z, angle, index); }));

const pondSeats = POND_BENCHES.flatMap(({ slots }) => slots);
export const pondSeatById = (id) => pondSeats[id - firstPondSeat];
export const pondBenchForSeat = (id) => POND_BENCHES[Math.floor((id - firstPondSeat) / 2)];
