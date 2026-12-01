import { airTemperature } from '../heat.js';
import { POND, pondLevel } from '../ponds.js';
import { rainBefore } from '../seasons.js';
import type { WaterPlant, WaterPlantSpec } from './types.js';

/** A flower opens and closes over this long (h). */
const RAMP = 1;

/** Hours each flower is open, as [opens, closes]; a close past 24 runs into the next morning. */
export const BLOOM_HOURS = {
  /** White water lily (Nymphaea pubescens †): opens in the evening, closes mid-morning. */
  ambalWhite: [19, 34],
  /** Purple water lily (N. nouchali †): opens in the morning, closes in the afternoon. */
  ambalPurple: [8, 15],
  /** Lotus †: opens at dawn, closes in the afternoon. */
  thamara: [6, 15],
} as const;

/** How open a plant's flower is at an hour (0 a closed bud – 1 fully open). Hyacinth flowers stay open. */
export function bloomOpen(plant: WaterPlant, hour: number): number {
  const kind = plant.spec.kind;
  if (kind === 'kulavazha') return 1;
  if (kind === 'paayal') return 0;
  const [opens, closes] =
    kind === 'thamara'
      ? BLOOM_HOURS.thamara
      : plant.variant === 0
        ? BLOOM_HOURS.ambalWhite
        : BLOOM_HOURS.ambalPurple;
  const h = hour < opens - RAMP && closes > 24 ? hour + 24 : hour;
  const rising = Math.min(1, Math.max(0, (h - opens) / RAMP + 1));
  const falling = Math.min(1, Math.max(0, (closes - h) / RAMP));
  return Math.min(rising, falling);
}

/**
 * How much of a plant's growth shows on a day of the year (0–1): lotus and lily thin as the pond falls in the dry
 * season; paayal thickens in warm still weeks and is flushed out by the monsoon; hyacinth spreads with the floods.
 */
export function coverOf(spec: WaterPlantSpec, day: number): number {
  switch (spec.kind) {
    case 'thamara':
    case 'ambal': {
      const low = Math.min(1, pondLevel(day) / POND.lowest);
      return spec.kind === 'thamara' ? 1 - 0.6 * low : 1 - 0.3 * low;
    }
    case 'paayal': {
      const warm = Math.max(0, Math.min(1, (airTemperature(14, day) - 27) / 6));
      const still = Math.max(0, 1 - rainBefore(day, 20) / 120);
      return 0.15 + 0.85 * warm * still;
    }
    case 'kulavazha':
      return 0.5 + 0.5 * Math.min(1, rainBefore(day, 60) / 600);
  }
}
