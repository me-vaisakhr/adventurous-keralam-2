import { clamp } from './units.js';

/** Brakes: the most the foot brake retards as a share of weight, the share on the front, and the handbrake's (rear). */
export interface BrakeSpec {
  most: number;
  front: number;
  hand: number;
}

/** The retarding forces (N) the brakes ask of the front and rear wheels (the tyres may give less: they lock). */
export function brakeForces(
  spec: BrakeSpec,
  weight: number,
  pedal: number,
  handbrake: boolean,
): { front: number; rear: number } {
  const foot = weight * spec.most * clamp(pedal, 0, 1);
  return {
    front: foot * spec.front,
    rear: foot * (1 - spec.front) + (handbrake ? weight * spec.hand : 0),
  };
}
