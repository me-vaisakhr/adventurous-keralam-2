import { airTemperature } from './heat.js';
import { dailyRain, rainBefore } from './seasons.js';

/**
 * A temple pond (kulam) dug into laterite: its level follows the ground
 * water around it, which the monsoon fills and the dry months drain, plus
 * the rain on it and the sun's evaporation; full, it spills by its outlet.
 * Warm, still, fed water greens with algae unless it is cleaned or the
 * rains flush it. Levels are metres below full; the exchange rate,
 * evaporation and water-table range are rounded guesses (unverified).
 */

export const POND = {
  /** Deepest the water table falls below the pond's full level by the end of the dry season (m). */
  lowest: 2.4,
  /** Rain in the last 120 days that brings the table up to full (mm). */
  fills: 1800,
  /** Share of the gap to the water table closed each day. */
  exchange: 0.04,
  /** Evaporation from open water (mm a day). */
  evaporation: 4.5,
  /** Depth of the pond's floor below full (m). */
  depth: 3,
} as const;

/** How far below full the water table stands on a day (m, 0 at full). */
export const waterTableBelow = (day: number) =>
  POND.lowest * (1 - Math.min(1, rainBefore(day, 120) / POND.fills));

/** The pond's level below full (m) on a day of the year, after years of the same weather. */
export function pondLevel(day: number): number {
  const target = ((Math.round(day) - 1 + 365) % 365) + 1;
  let level = -1;
  for (let index = 0; index < 365 * 2 + target; index += 1) {
    const d = (index % 365) + 1;
    const table = -waterTableBelow(d);
    level +=
      (dailyRain(d) - POND.evaporation) / 1000 +
      POND.exchange * (table - level);
    // Full, the rest spills by the outlet.
    level = Math.min(0, Math.max(-POND.depth + 0.2, level));
  }
  return Math.abs(level);
}

/**
 * How green with algae it is (0 clear to 1 a thick bloom): warm water, a
 * long time since rain flushed it, and the leaves and waste of neglect.
 */
export function algae(day: number, neglected: boolean): number {
  const warmth = Math.max(0, Math.min(1, (airTemperature(14, day) - 29) / 5));
  const still = Math.max(0, 1 - rainBefore(day, 30) / 150);
  const fed = neglected ? 1 : 0.35;
  return Math.min(1, warmth * still * fed * 1.4);
}

/** How many of the steps (each `rise` m) are out of the water when it stands `below` m under full. */
export const stepsShowing = (below: number, rise = 0.25) =>
  Math.max(0, Math.floor(below / rise));
