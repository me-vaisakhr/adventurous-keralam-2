import { CAR_TYRE, type TyreGround } from '../tyre.js';
import { groundUnder } from './ambassador-ground.js';
import {
  cornerDropsOf,
  edgeSampler,
  meanRollingOf,
  roadSlopeSineOf,
  stepWheelTyres,
  tyreLoadKg,
  tyresFromCrash as tyresFromCrashOf,
} from './kit/four-wheel.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_BODY as SPEC_BODY,
} from './specs/ambassador-mk4.js';
import type { TyreState } from './tyres.js';
import type { Ambassador, AmbassadorWorld, WheelPlace } from './ambassador.js';

/**
 * The Mark 4's tyres in its step (the shared tyre stepping is tyres.ts): how low each corner rides on its tyre (soft,
 * flat, down to the rim; a wheel off on its drum), which the springs take as the ground under that wheel; the rolling
 * drag of all four, each by its own pressure; the slope felt from the road, not from a corner sunk on a flat; each
 * tyre stepped once a frame with the edges its wheel met on the road since the last (a pothole's lip, a kerb), its
 * load, its cornering and whether it slid locked; and a crash's blow at a wheel bursting or cutting its tyre. Events
 * are `tyre-<fault>:<place>` (a TYRE_FAULTS id, or `flat`, `on-rim`). Only types come from ambassador.ts (erased), so
 * there is no import cycle with it.
 */

const PLACES: readonly WheelPlace[] = [
  'front-left',
  'front-right',
  'rear-left',
  'rear-right',
];

/**
 * How much lower (m) each corner rides than on its tyre pumped right, written into `out`: a soft or flat tyre's drop
 * under that wheel's load, down to the rim as its rubber is chewed away, or with the wheel off, its drum on the road
 * (`WHEEL_OFF.drop`). The kit's `cornerDropsOf` with the Mark 4's tyres.
 */
export function cornerDrops(
  car: Pick<Ambassador, 'tyres'> & Partial<Pick<Ambassador, 'wheelLoads'>>,
  wheels: Readonly<Record<WheelPlace, boolean>>,
  out?: Record<WheelPlace, number>,
): Record<WheelPlace, number> {
  return cornerDropsOf(SPEC_BODY, car, wheels, out);
}

/** The four tyres' mean rolling resistance on `ground`, each by its own pressure and how far it is down to its rim. */
export function meanRolling(
  ground: TyreGround,
  tyres: Readonly<Record<WheelPlace, TyreState>>,
): number {
  return meanRollingOf(CAR_TYRE, ground, tyres);
}

/**
 * The sine of the road's slope along the car, from the springs' ground under each wheel less how low each corner rides
 * (`cornerDrops`): a corner sunk on a flat tyre or its drum tilts the car, not the road, and does not roll it away.
 */
export function roadSlopeSine(
  ground: Readonly<Record<WheelPlace, number>>,
  drops: Readonly<Record<WheelPlace, number>>,
): number {
  return roadSlopeSineOf(SPEC.wheelbase, ground, drops);
}

/** The edges each wheel meets along a frame's path (kit/four-wheel.ts `edgeSampler`), the ground under the Mark 4's wheels. */
const EDGE_SAMPLER = edgeSampler<WheelPlace>(PLACES, groundUnder);

/**
 * The steepest edge each wheel met going from `from` to `to` (the frame's start and end), written into `out`: the
 * road's height under each wheel sampled along the way (none where the world has no heights).
 */
export function edgesMet(
  from: Pick<Ambassador, 'x' | 'z' | 'heading'>,
  to: Pick<Ambassador, 'x' | 'z' | 'heading'>,
  world: Pick<AmbassadorWorld, 'heightAt'>,
  out: Record<WheelPlace, number>,
): void {
  EDGE_SAMPLER.edgesMet(from, to, world, out);
}

const EDGES: Record<WheelPlace, number> = {
  'front-left': 0,
  'front-right': 0,
  'rear-left': 0,
  'rear-right': 0,
};

/**
 * The frame's tyres, once its substeps are done (`next` already moved from `car`): each fitted wheel's tyre stepped
 * (kit/four-wheel.ts `stepWheelTyres`) with its load, the edges it met, the cornering, whether its wheel slid locked
 * (the rears with the wheels stopped, the fronts when they lock), on the ground under the car; and each one's drop as
 * the springs rode it this frame (`drops`), for the look. A wheel off has no tyre on the road: its tyre is left as it
 * was.
 */
export function stepMk4Tyres(
  car: Pick<Ambassador, 'x' | 'z' | 'heading' | 'wheelLoads'>,
  next: Ambassador,
  world: AmbassadorWorld,
  wheels: Readonly<Record<WheelPlace, boolean>>,
  drops: Readonly<Record<WheelPlace, number>>,
  seconds: number,
): void {
  edgesMet(car, next, world, EDGES);
  const ground = world.groundAt(car.x, car.z);
  const moving = Math.abs(next.speed) > 1;
  const rearLocked = moving && next.wheelSpin === 0;
  stepWheelTyres<WheelPlace>(
    PLACES,
    CAR_TYRE,
    next.tyres,
    EDGES,
    {
      seconds,
      speed: next.speed,
      sideways: Math.abs(next.yawRate * next.speed),
      air: world.air,
      odometer: next.odometer,
      crashes: next.crashes,
      events: next.events,
    },
    {
      fitted: (place) => wheels[place],
      ground: () => ground,
      // The load it carried as the frame began: what it meets an edge with (the hit's own jolt is the edge's).
      loadKg: (place) => tyreLoadKg(CAR_TYRE, car.wheelLoads[place]),
      locked: (place) =>
        place.startsWith('front') ? next.frontLocked : rearLocked,
      drop: (place) => drops[place],
    },
  );
}

/** This frame's crash (if any) at a wheel: the tyre on each wheel it broke burst, cut or knocked (tyres.ts). */
export function tyresFromCrash(next: Ambassador): void {
  tyresFromCrashOf<WheelPlace>(
    PLACES,
    next.tyres,
    next.crash,
    (place) => `wheel-${place}`,
    next.events,
  );
}
