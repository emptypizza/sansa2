export const CHANNEL_COUNT = 20;
export const CHANNEL_LIMIT = 50;

// Outdoor coordinates use the same north/south translation as the village.
export const HALL = Object.freeze({
  x: 0,
  centerZ: -4.95,
  floor: 1.14,
  halfWidth: 7.826,
  wallHalfWidth: 6.966,
  back: -12.86,
  front: 3.135,
  stepsHalfWidth: 2.451,
  stepsEnd: 5.41,
  apronHalfWidth: 7.611,
  apronEnd: 3.59,
});

export const HALL_ENTRANCE = Object.freeze({ x: HALL.x, z: 8.15 });
export const HALL_DESTINATION = Object.freeze({ x: HALL.x, z: 1.585 });

const pierRows = [-11.95, -7.75, -3.55, 0.65, 3.1525];
export const HALL_PIERS = Object.freeze([
  ...[-7.052, 7.052].flatMap((x) => pierRows.map((z) => Object.freeze({ x, z, rx: 0.4128, rz: 0.336 }))),
  ...[-2.494, 2.494].map((x) => Object.freeze({ x, z: 3.1525, rx: 0.3268, rz: 0.266 })),
]);

// Altar and furniture Y values are measured above the hall floor.
export const HALL_ALTAR = Object.freeze({
  x: HALL.x,
  z: -11.074,
  halfWidth: 4.644,
  back: -12.316,
  front: -9.832,
  muralZ: -12.664,
  principalHeight: 3.159,
  principalBaseY: 0.567,
  principalLotusY: 0.3186,
  principalLotusScale: 0.594,
  companionX: 3.078,
  companionZ: -11.128,
  companionHeight: 2.727,
  companionBaseY: 0.4806,
  companionLotusY: 0.324,
  companionLotusScale: 0.5832,
});
export const HALL_OFFERING_BOX = Object.freeze({ x: 2.4, y: 0.65, z: -8.15 });

export function inHall(x, z) {
  return Math.abs(x - HALL.x) < HALL.halfWidth && z > HALL.back && z < HALL.front;
}

function eased(t) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

export function hallWalkHeight(x, z, exteriorY = 0) {
  if (inHall(x, z)) return HALL.floor;
  const across = Math.abs(x - HALL.x);
  if (z < HALL.front) return null;
  if (across < HALL.stepsHalfWidth && z < HALL.stepsEnd) {
    return HALL.floor + (exteriorY - HALL.floor) * eased((z - HALL.front) / (HALL.stepsEnd - HALL.front));
  }
  if (across > HALL.stepsHalfWidth && across < HALL.apronHalfWidth && z < HALL.apronEnd) {
    return exteriorY + 0.13 * eased((HALL.apronEnd - z) / 0.14) *
      eased((across - HALL.stepsHalfWidth) / 0.4) * eased((HALL.apronHalfWidth - across) / 0.3);
  }
  return null;
}

export const BOW_ACTION_DURATION = 4800;
export const BOW_REST_DURATION = 400;
export const BOW_CYCLE_DURATION = BOW_ACTION_DURATION + BOW_REST_DURATION;

export const CUSHION_SIZE = Object.freeze({ width: 1, height: 0.138, depth: 1.05, centerY: 0.081, cornerRadius: 0.055 });
export const CUSHION_COLUMNS = Object.freeze([-4.95, -3.30, -1.65, 1.65, 3.30, 4.95]);
export const CUSHION_ROWS = Object.freeze([-6.65, -4.60, -2.55, -0.50]);
export const CUSHIONS = Object.freeze(CUSHION_ROWS.flatMap((z, row) => CUSHION_COLUMNS.map((x, column) => Object.freeze({
  x, z, id: row * CUSHION_COLUMNS.length + column,
}))));

export const INCENSE_STAND = Object.freeze({
  x: HALL.x, z: -8.882, width: 2.45, depth: 0.72, topY: 0.58, supportWidth: 2.14, supportDepth: 0.28,
  blockHalfWidth: 1.14, blockBack: -9.022, blockFront: -8.742,
});
export const INCENSE_BOWL = Object.freeze({ x: 0.23, y: 0.715, z: -8.6755, radius: 0.145 });
export const INCENSE_APPROACH = Object.freeze({ x: HALL.x, z: -8.3105, angle: Math.PI });
export const INCENSE_EXIT = Object.freeze({ x: -1.25, z: -7.7105, angle: Math.PI });
export const INCENSE_SEQUENCE_DURATION = 12000;
export const INCENSE_HOLD_START = 3300;
export const INCENSE_PLANT_DELAY = 6650;
export const INCENSE_HOLD_END = 7150;
export const INCENSE_BURN_DURATION = 120000;
