import { CAR_TYRE } from '../tyre.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_CENTRE_AHEAD,
  AMBASSADOR_MK4_BODY as BODY,
  AMBASSADOR_MK4_SEATS,
} from './specs/ambassador-mk4.js';
import {
  groundUnderWheels,
  placeFourWheelOnGround,
  roadSlopeSineOf,
  waterUnderWheels,
} from './kit/four-wheel.js';
import type { BodyLoad } from './suspension.js';
import type { WadingSpec } from './wading.js';
import type { Ambassador, AmbassadorWorld, WheelPlace } from './ambassador.js';

/**
 * The Ambassador and the ground it stands on: the people it carries as loads on its springs, the height of the ground
 * under each wheel, and setting the car down on uneven ground. Only types come from ambassador.ts (erased), so there
 * is no import cycle with it.
 */

/** The people aboard as loads on the body, from the centre of mass. */
export function peopleAboard(seats: readonly boolean[]): BodyLoad[] {
  const loads: BodyLoad[] = [];
  AMBASSADOR_MK4_SEATS.forEach((seat, k) => {
    if (seats[k] === true)
      loads.push({
        mass: SPEC.person,
        along: seat.along - AMBASSADOR_MK4_CENTRE_AHEAD,
        across: seat.across,
      });
  });
  return loads;
}

/**
 * The Mark 4 in water (wading.ts): its 5.90-15 tyres, the front axle leading; the underside about 0.2 m up, the
 * cabin's floor behind the sills about 0.45 m (a 0.3 m ford stays out of the cabin taken slowly); the air
 * cleaner's mouth high on the carburettor under the bonnet, about 0.8 m up (a 0.3 m ford never reaches it, even with
 * its bow wave); the drums' backing plates let water in from about 0.12 m. Rounded, unverified.
 */
export const AMBASSADOR_MK4_WADING: WadingSpec = {
  tyreWidth: CAR_TYRE.width,
  wheelRadius: SPEC.wheelRadius,
  leading: 2,
  width: SPEC.width,
  floor: 0.2,
  sills: 0.45,
  intake: 0.8,
  drums: 0.12,
  tyreCd: 0.4,
  bodyCd: 0.25,
  rolling: 0.03,
};

/** Writes the ground's height under each wheel into `out` (0 where the world has no heights). */
export function groundUnder(
  car: Pick<Ambassador, 'x' | 'z' | 'heading'>,
  world: Pick<AmbassadorWorld, 'heightAt'>,
  out: Record<WheelPlace, number>,
): void {
  groundUnderWheels(BODY, car, world, out);
}

/** Writes standing water's depth (m) at each wheel into `out` (0 where the world has no water). */
export function waterUnder(
  car: Pick<Ambassador, 'x' | 'z' | 'heading'>,
  world: Pick<AmbassadorWorld, 'waterAt'>,
  out: Record<WheelPlace, number>,
): void {
  waterUnderWheels(BODY, car, world, out);
}

/**
 * The car set down on the ground under its wheels, at rest on its springs there (kit/four-wheel.ts
 * `placeFourWheelOnGround`): lifted and tilted by the ground, still, its wheel loads worked out, so it does not kick on
 * its first step.
 */
export function placeOnGround(
  car: Ambassador,
  world: Pick<AmbassadorWorld, 'heightAt'>,
): Ambassador {
  return placeFourWheelOnGround(BODY, car, world);
}

/**
 * The sine of the ground's slope along the car, from the height under each wheel (`groundUnder`'s record): the front
 * axle's mean over the rear's across the wheelbase, + nose up.
 */
export function slopeSine(
  ground: Readonly<Record<WheelPlace, number>>,
): number {
  return roadSlopeSineOf(SPEC.wheelbase, ground);
}
