export const CHANNEL_COUNT = 20;
export const CHANNEL_LIMIT = 50;

export const BOW_ACTION_DURATION = 4800;
export const BOW_REST_DURATION = 400;
export const BOW_CYCLE_DURATION = BOW_ACTION_DURATION + BOW_REST_DURATION;

export const CUSHION_COLUMNS = [-4.95, -3.30, -1.65, 1.65, 3.30, 4.95];
export const CUSHION_ROWS = [-3.33, -1.48, 0.37, 2.22];
export const CUSHIONS = CUSHION_ROWS.flatMap((z, row) => CUSHION_COLUMNS.map((x, column) => ({
  x, z, id: row * CUSHION_COLUMNS.length + column,
})));

export const INCENSE_APPROACH = Object.freeze({ x: 0, z: -4.2285, angle: Math.PI });
export const INCENSE_EXIT = Object.freeze({ x: -0.78, z: -3.6285, angle: Math.PI });
export const INCENSE_SEQUENCE_DURATION = 12000;
export const INCENSE_HOLD_START = 3300;
export const INCENSE_PLANT_DELAY = 6650;
export const INCENSE_HOLD_END = 7150;
export const INCENSE_BURN_DURATION = 120000;
