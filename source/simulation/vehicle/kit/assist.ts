import { GRAVITY } from '../../plants.js';

/**
 * The Riding assist (one setting for the two-wheelers, the bicycle and the autorickshaw): `real` rides them as they are,
 * every lean, wash-out and tip their bodies work out; `easy`, the rider is helped as a steady hand would help them.
 *
 * - The bars are held to what the front tyre grips at the speed (a three-wheeler's, to what lifts a rear wheel): the
 *   turn's sideways pull (v² tan(steer) / wheelbase) kept within a share of it, so a held key or a full slider at speed
 *   turns as hard as is safe there and no harder, and slowly the full lock is there to turn tight.
 * - The rider holds the lean the turn needs (the bodies' own balance), puts a foot down sooner as it slows and wobbles
 *   less; ridden off with a side stand down, they flick it up rather than dig it in.
 *
 * What still puts it down: a crash, a blow, a bent bar pulling it past its grip. Absent (`undefined`) is `real`, so a
 * caller that never sets it rides exactly as before.
 */
export type RidingAssist = 'easy' | 'real';

export const RIDING_ASSISTS: readonly RidingAssist[] = ['easy', 'real'];

/**
 * Easy's figures: the player's full ask turns it at most `turn` g at speed (the bars a client scales the ask into,
 * `easyBars`); the turn's sideways pull at most `grip` of what the front tyre grips (a single-track machine washes out
 * at 0.95 of it), or `tip` of the pull that lifts a three-wheeler's inner rear wheel (it goes over at 1.12); a foot
 * down below `footDown` m/s; the slow wobble at `wobble` of its size.
 */
export const EASY_ASSIST = {
  turn: 0.4,
  grip: 0.7,
  tip: 0.9,
  footDown: 0.8,
  wobble: 0.4,
} as const;

/** Whether the input asks for the Easy assist. */
export const easyAssist = (input: { assist?: RidingAssist }): boolean =>
  input.assist === 'easy';

/**
 * The most bars (rad at the front wheel, never past `lock`) a turn at `speed` (m/s) may have for its sideways pull
 * (v² tan(steer) / wheelbase) to stay within `pull` (m/s²).
 */
export function barsWithin(
  wheelbase: number,
  speed: number,
  pull: number,
  lock: number,
): number {
  const v2 = speed * speed;
  if (v2 * Math.tan(lock) <= pull * wheelbase) return lock;
  return Math.atan((pull * wheelbase) / v2);
}

/** The bars (rad, never past `lock`) the player's full ask means at `speed` (m/s) in Easy: a turn of `EASY_ASSIST.turn` g. */
export const easyBars = (
  wheelbase: number,
  speed: number,
  lock: number,
): number => barsWithin(wheelbase, speed, EASY_ASSIST.turn * GRAVITY, lock);

/** Easy's bars for a tyre gripping `grip` (share of g): within `EASY_ASSIST.grip` of it. */
export const easyGripBars = (
  wheelbase: number,
  speed: number,
  grip: number,
  lock: number,
): number =>
  barsWithin(wheelbase, speed, EASY_ASSIST.grip * grip * GRAVITY, lock);

/** Holds `steer` (rad) to ±`most`. */
export const holdBars = (steer: number, most: number): number =>
  Math.max(-most, Math.min(most, steer));
