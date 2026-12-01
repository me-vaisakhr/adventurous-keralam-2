import type { BicycleRiding, BicycleWheel } from './kit/bicycle.js';
import { ROADSTER } from './specs/roadster.js';

/**
 * What the roadster carries (moved unchanged from bicycle.ts, migrations plan phase 6): its rider (a grown rider, or a
 * child half pedalling through the frame), a passenger on the carrier or a child on the crossbar, and a load on the
 * carrier, as its rolling mass and the weight on each tyre.
 */

export type Passenger = 'none' | 'carrier' | 'crossbar';

/** What the load reads of the bicycle. */
export interface RoadsterLoading {
  /** On the carrier (kg), and who else rides. */
  load: number;
  passenger: Passenger;
}

/** Everything that rolls (kg): the bicycle, who rides it, and the carrier's load. */
export function roadsterMass(
  bike: RoadsterLoading,
  riding: BicycleRiding,
): number {
  const rider =
    riding === 'ridden'
      ? ROADSTER.rider.mass
      : riding === 'half-pedal'
        ? ROADSTER.child.mass
        : 0;
  const passenger =
    bike.passenger === 'carrier' ? 50 : bike.passenger === 'crossbar' ? 25 : 0;
  return ROADSTER.mass + rider + (rider > 0 ? passenger : 0) + bike.load;
}

/** The load (kg) on each tyre: the carrier's load and its passenger sit over the rear. */
export function roadsterLoads(
  bike: RoadsterLoading,
  riding: BicycleRiding,
): Record<BicycleWheel, number> {
  const total = roadsterMass(bike, riding);
  const overRear =
    bike.load + (bike.passenger === 'carrier' && riding !== 'pushed' ? 50 : 0);
  const rest = total - overRear;
  return {
    front: rest * (1 - ROADSTER.rearShare),
    rear: rest * ROADSTER.rearShare + overRear,
  };
}

/** The centre of mass's height (m): a rider's weight sits high. */
export const roadsterCentre = (riding: BicycleRiding): number =>
  riding === 'ridden' || riding === 'half-pedal'
    ? ROADSTER.centre.ridden
    : ROADSTER.centre.alone;
