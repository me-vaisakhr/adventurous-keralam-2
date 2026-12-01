import { LAND } from './land.js';

/**
 * How the land's slope changes a walk: at the steepest walkable grade
 * (30°) uphill is half speed, downhill a little quicker; steeper than that
 * is a face nobody walks. Grades are rise over run along the step, on the
 * land alone (a stair or a house floor is not a slope).
 */
export const SLOPE = {
  /** Uphill, speed falls by up to this share. */
  uphill: 0.5,
  /** Downhill, speed rises by up to this share. */
  downhill: 0.15,
} as const;

/** How far up the walkable range a grade is: 0 flat or downhill, 1 at the steepest. */
export function uphillShare(grade: number): number {
  return Math.min(1, Math.max(0, grade / LAND.steepest));
}

export function slopeSpeedFactor(grade: number): number {
  if (grade >= 0) return 1 - SLOPE.uphill * uphillShare(grade);
  return 1 + SLOPE.downhill * Math.min(1, -grade / LAND.steepest);
}

export function isTooSteep(grade: number): boolean {
  return Math.abs(grade) > LAND.steepest;
}
