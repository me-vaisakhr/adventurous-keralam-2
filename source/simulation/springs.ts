import { dailyRain } from './seasons.js';

/**
 * A spring (urava) at the foot of a laterite hill: rain soaks into the
 * porous laterite, gathers above the clay beneath it and seeps out where
 * the slope meets the valley. The hill is a slow store: its flow lags the
 * rains by weeks, is fullest in the months after the monsoon, falls
 * through the dry season and may fail in a drought year by May. Its water
 * comes out near the year's mean temperature, cool on an April afternoon
 * and warm on a December dawn. A linear store (outflow its contents over
 * its residence time, above the level of its mouth) fed by a share of
 * the daily rain and drawn on by the hill's trees; the catchment, share,
 * residence time and draw are rounded guesses (unverified).
 */

export const SPRING = {
  /** The hill area feeding it (m²), the share of rain that soaks in to it, and how long water stays (days). */
  catchment: 5000,
  recharge: 0.35,
  residence: 40,
  /** Water held below the spring's mouth (m³): the store must fill past it to flow. */
  below: 250,
  /** The hill's trees draw this much from the store every day (m³). */
  draw: 1,
  /** It comes out at about the year's mean air temperature (°C). */
  temperature: 27,
  /** Below this flow (L/min) it is only a damp seep. */
  seep: 0.3,
} as const;

export type SpringYear = 'normal' | 'drought' | 'wet';
const YEAR_RAIN: Record<SpringYear, number> = {
  normal: 1,
  drought: 0.6,
  wet: 1.3,
};

/** Litres a minute flowing out on a day of the year, after years of the same weather. */
export function springFlow(day: number, year: SpringYear = 'normal'): number {
  const share = YEAR_RAIN[year];
  const target = ((Math.round(day) - 1 + 365) % 365) + 1;
  let stored = 0;
  let flow = 0;
  // Three years from empty settle the store into its yearly round.
  for (let index = 0; index < 365 * 3 + target; index += 1) {
    const d = (index % 365) + 1;
    stored +=
      (dailyRain(d) * share * SPRING.recharge * SPRING.catchment) / 1000;
    stored = Math.max(0, stored - SPRING.draw);
    const out = Math.max(0, stored - SPRING.below) / SPRING.residence;
    stored -= out;
    flow = out;
  }
  return (flow * 1000) / 1440;
}

export type SpringState = 'running' | 'trickling' | 'seeping' | 'dry';

/** Words for a flow (L/min). */
export function springState(flow: number): SpringState {
  if (flow >= 6) return 'running';
  if (flow >= 1.5) return 'trickling';
  return flow >= SPRING.seep ? 'seeping' : 'dry';
}

/** Minutes to fill a pot of `litres` under the spout. */
export const fillMinutes = (flow: number, litres = 10) =>
  flow > 0 ? litres / flow : Infinity;

/**
 * Whether its water runs muddy: an open spring takes the rain's surface
 * run-off straight in; one walled with laterite blocks and covered stays
 * clear except in the heaviest downpours (mm/h).
 */
export const springMuddy = (rain: number, walled: boolean) =>
  rain > (walled ? 40 : 6);
