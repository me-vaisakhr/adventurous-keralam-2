import { GRAVITY } from './plants.js';

/**
 * A coir rope (kayaru): how heavy it is, dry and soaked; how strong, by its
 * age; and the pull along it where it is tied, from how steeply it leaves
 * the tie. Strung between two ties, a rope can only hold up a load by
 * pulling upward at its ends, so the flatter it is strung the harder it
 * pulls: the tension at a tie is the weight that tie carries over the sine
 * of the rope's angle there (statics). Pure, so it is unit-tested; the
 * coir figures are rounded and unverified until checked against a
 * supplier's table.
 */

export const COIR_ROPE = {
  /** Its thickness (m): a household line, a well rope. */
  diameter: 0.012,
  /** Its weight dry (kg/m): coir fibre, twisted, about 0.6 of the space filled. */
  dryMass: 0.078,
  /** Soaked, it takes up about this share of its weight again in water. */
  soak: 0.6,
  /** What a new 12 mm coir rope breaks at (N): about a third of a manila rope's. */
  breaking: 3000,
  /** Soaked coir keeps about this share of its strength. */
  wetStrength: 0.9,
  /** A rope is used up to this share of its breaking pull (a working margin of five). */
  working: 0.2,
} as const;

/** The share of its new strength a rope keeps at each stage of its life. */
export const ROPE_AGE = {
  new: 1,
  weathered: 0.8,
  frayed: 0.55,
  rotten: 0.25,
} as const;
export type RopeAge = keyof typeof ROPE_AGE;

/** Its weight (kg/m), soaked by `wetness` (0 dry – 1 soaked through). */
export function ropeMass(wetness: number): number {
  const wet = Math.min(1, Math.max(0, wetness));
  return COIR_ROPE.dryMass * (1 + COIR_ROPE.soak * wet);
}

/** What it breaks at (N) at this age and wetness. */
export function ropeStrength(age: RopeAge, wetness: number): number {
  const wet = Math.min(1, Math.max(0, wetness));
  return (
    COIR_ROPE.breaking * ROPE_AGE[age] * (1 - (1 - COIR_ROPE.wetStrength) * wet)
  );
}

/**
 * The pull along a rope at a tie (N): the tie carries `carried` kg of the
 * rope and what hangs on it, and the rope leaves it `angle` radians below
 * level. Strung nearly level, the pull grows without bound.
 */
export function tieTension(carried: number, angle: number): number {
  const sine = Math.max(1e-3, Math.abs(Math.sin(angle)));
  return (Math.max(0, carried) * GRAVITY) / sine;
}

/**
 * The sag (m) of a rope `span` m between level ties with `load` kg hung at
 * its middle, when it pulls `tension` N: from the two ends' upward pulls
 * holding up the load and the rope (a shallow-sag estimate).
 */
export function sagUnder(
  span: number,
  load: number,
  ropeKg: number,
  tension: number,
): number {
  if (!(tension > 0)) return Infinity;
  const half = span / 2;
  // Half the load and half the rope (its weight acting at a quarter span) on each end.
  return (GRAVITY * ((load / 2) * half + (ropeKg / 2) * (half / 2))) / tension;
}

/** How many times over its pull the rope could hold (its breaking pull over the pull now). */
export function ropeMargin(strength: number, tension: number): number {
  return tension > 0 ? strength / tension : Infinity;
}
