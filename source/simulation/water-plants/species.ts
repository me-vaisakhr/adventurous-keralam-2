import type { WaterPlantSpec } from './types.js';

/**
 * The four water plants. Figures are first estimates, marked Unverified in art/records/m13-water-life.md until
 * checked.
 */

/** Water lily: round floating pads on long stalks from the bed; white kind opens at night, purple by day. */
export const AMBAL: WaterPlantSpec = {
  kind: 'ambal',
  waters: ['pond', 'canal'],
  depth: [0.3, 2],
  density: 0.08,
  colony: [6, 14],
  spread: 1.2,
  size: [0.1, 0.16],
  flowering: 0.25,
};

/** Lotus: big pads and flowers held up above the water on stalks; in ponds only. */
export const THAMARA: WaterPlantSpec = {
  kind: 'thamara',
  waters: ['pond'],
  depth: [0.3, 1.5],
  density: 0.05,
  colony: [5, 10],
  spread: 1,
  size: [0.18, 0.3],
  raised: [0.15, 0.6],
  flowering: 0.2,
};

/** Water hyacinth: floating rosettes in mats, drifting with wind and current, piling at banks. */
export const KULAVAZHA: WaterPlantSpec = {
  kind: 'kulavazha',
  waters: ['canal', 'river'],
  depth: [0.2, 10],
  density: 0.12,
  colony: [8, 20],
  spread: 0.7,
  size: [0.12, 0.2],
  drifts: { windage: 1.5 },
  flowering: 0.15,
};

/** Paayal: duckweed and salvinia as floating green rafts on still water, pushed downwind. */
export const PAAYAL: WaterPlantSpec = {
  kind: 'paayal',
  waters: ['pond', 'canal'],
  depth: [0.05, 10],
  density: 0.15,
  colony: [6, 12],
  spread: 1.2,
  size: [0.2, 0.45],
  drifts: { windage: 1 },
  flowering: 0,
};

export const WATER_PLANT_SPECIES = [AMBAL, THAMARA, KULAVAZHA, PAAYAL] as const;
