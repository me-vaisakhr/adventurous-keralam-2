import { LAND } from './land.js';
import type { Gait } from './stamina.js';

const DEGREES = Math.PI / 180;

/**
 * Running down a steep stretch, a foot can go: a short stagger that spills
 * what is carried. The server rolls it; everyone sees the stagger. Slice B's
 * slip off a bund reuses it. Brief: art/records/m8-midland-terrain-paddy.md.
 */
export const STUMBLE = {
  /** Steeper downhill than this (rise over run) and running can stumble. */
  from: Math.tan(20 * DEGREES),
  /** The chance a second at the steepest walkable slope. */
  perSecond: 0.25,
  /** Carrying water, this many times as likely. */
  withWater: 1.6,
  /** A stumble staggers this long, without steering (s). */
  seconds: 0.6,
  /** A carried bucket loses up to this share of its water. */
  bucketLoss: 1 / 3,
} as const;

/** The chance of a stumble over `seconds` at this gait and grade (downhill is negative). */
export function stumbleChance(
  gait: Gait,
  grade: number,
  carryingWater: boolean,
  seconds: number,
): number {
  if (gait !== 'run' || -grade <= STUMBLE.from) return 0;
  const share = Math.min(
    1,
    (-grade - STUMBLE.from) / (LAND.steepest - STUMBLE.from),
  );
  return Math.min(
    1,
    STUMBLE.perSecond *
      share *
      (carryingWater ? STUMBLE.withWater : 1) *
      seconds,
  );
}
