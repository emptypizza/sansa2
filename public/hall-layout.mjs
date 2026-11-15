export const CHANNEL_COUNT = 20;
export const CHANNEL_LIMIT = 50;

export const CUSHION_COLUMNS = [-8.36, -6.78, -5.2, -3.62, -2.04, 2.04, 3.62, 5.2, 6.78, 8.36];
export const CUSHION_ROWS = [-5.55, -3.89, -2.23, -0.57, 1.09];
export const CUSHIONS = CUSHION_ROWS.flatMap((z, row) => CUSHION_COLUMNS.map((x, column) => ({
  x, z, id: row * CUSHION_COLUMNS.length + column,
})));
