import {
  aboard,
  type CrashBody,
  type CrashOutcome,
  type CrashPart,
  type CrashSeat,
} from '../crash.js';
import { lyingFootprint } from '../contact/footprint.js';
import type { StrikeCircle, StrikeSpec } from './kit/crash.js';
import type { BicycleRiding } from './kit/bicycle.js';
import { roadsterMass, type RoadsterLoading } from './roadster-load.js';
import { ROADSTER, ROADSTER_FOOTPRINT } from './specs/roadster.js';
import type { Bicycle } from '../bicycle.js';

/**
 * The roadster's crashes (moved from bicycle.ts, migrations plan phase 6): a steel frame that barely crushes, open, no
 * engine (`none`: nothing stalls; it was `under`, and its crash report said its engine stalled); its lamp, front wheel
 * (it buckles) and fork (it bends back); the rider astride, a passenger on the carrier or the crossbar. Its `crash`
 * stage (bicycle-definition.ts) spills those on it when it goes down (the shared fall glue, kit/two-wheeler-crash.ts
 * `spillAboard`) and strikes the world's walls, trees and people (kit/crash.ts `strikeObstacles`, its fifth user);
 * `crashBicycle` is the same blow head on. Only types come from bicycle.ts (erased), so there is no import cycle with
 * it.
 */

export const BICYCLE_CRASH_PARTS: readonly CrashPart[] = [
  { id: 'lamp', along: 0.72, across: 0, height: 0.85, reach: 0.06, breaks: 3 },
  {
    id: 'wheel-front',
    along: 0.6,
    across: 0,
    height: 0.35,
    reach: 0.35,
    breaks: 5,
  },
  {
    id: 'fork',
    along: 0.55,
    across: 0,
    height: 0.55,
    reach: 0.38,
    breaks: 6.6,
  },
];
export const BICYCLE_CRASH_SEATS: readonly CrashSeat[] = [
  { along: -0.15, across: 0, height: 1.0, facing: 'astride', holding: true },
  { along: -0.5, across: 0, height: 0.85, facing: 'astride', holding: true },
];

export function bicycleCrashBody(
  bike: RoadsterLoading,
  riding: BicycleRiding,
): CrashBody {
  return {
    mass: roadsterMass(bike, riding),
    stiffness: { front: 0.12e6, rear: 0.12e6, side: 0.08e6 },
    open: true,
    engine: 'none',
    parts: BICYCLE_CRASH_PARTS,
  };
}

/** Those on it, the thrown ones gone: the rider (when ridden) and a passenger (carrier or crossbar). */
export function bicycleCrashSeats(
  bike: Pick<Bicycle, 'passenger' | 'thrown'>,
  riding: BicycleRiding,
): { seats: CrashSeat[]; index: number[] } {
  const ridden = riding === 'ridden' || riding === 'half-pedal';
  return aboard(
    bike,
    [ridden, ridden && bike.passenger !== 'none'],
    BICYCLE_CRASH_SEATS,
  );
}

/** What a blow did to it: down if it was going faster than this (m/s). */
const FALLS_FROM = 2;
/** Its front wheel buckled throws the rim at least this far out of true (m). */
const BUCKLED_RUNOUT = 0.03;
/** Struck, it lies at this lean (rad). */
const STRUCK_LEAN = 1.35;

/** What it takes of a blow struck at `speed` (m/s), its outcome already on its crash record: stopped, the wheel and fork, down. */
export function takeBlow(
  next: Pick<
    Bicycle,
    'speed' | 'fallen' | 'lean' | 'buckled' | 'forkBent' | 'runout'
  >,
  outcome: CrashOutcome,
  speed: number,
): { fell: boolean; buckled: boolean; forkBent: boolean } {
  const buckled = next.buckled || outcome.broken.includes('wheel-front');
  const forkBent = next.forkBent || outcome.broken.includes('fork');
  const fell = speed > FALLS_FROM;
  next.speed = 0;
  next.fallen = next.fallen || fell;
  next.lean = fell ? STRUCK_LEAN : next.lean;
  next.buckled = buckled;
  next.forkBent = forkBent;
  next.runout = {
    ...next.runout,
    front: buckled
      ? Math.max(next.runout.front, BUCKLED_RUNOUT)
      : next.runout.front,
  };
  return { fell, buckled, forkBent };
}

/** Its circles for knocks (m; people, and everything with no contact world): the front wheel and the rear. */
export function bicycleCircles(
  bike: Pick<Bicycle, 'x' | 'z' | 'heading'>,
): StrikeCircle[] {
  const along = ROADSTER.wheelbase / 2;
  const c = Math.cos(bike.heading);
  const s = Math.sin(bike.heading);
  return [
    { x: bike.x + c * along, z: bike.z - s * along, r: 0.35, end: 'front' },
    { x: bike.x - c * along, z: bike.z + s * along, r: 0.35, end: 'rear' },
  ];
}

/**
 * Its strike (kit/crash.ts): head on at the front tyre's hub height (a person at the knee), no dents; the blow stops
 * it (`takeBlow`), with no rebound by its circles.
 */
export const BICYCLE_STRIKE: StrikeSpec<Bicycle, BicycleRiding> = {
  circles: bicycleCircles,
  // Down, a low box lying on the side it leans to (+ its left).
  footprint: (bike) =>
    bike.fallen
      ? lyingFootprint(ROADSTER_FOOTPRINT, bike.lean > 0 ? -1 : 1)
      : ROADSTER_FOOTPRINT,
  height: { person: 0.35, other: 0.35 },
  body: (bike, riding) => bicycleCrashBody(bike, riding),
  seats: (bike, riding) => bicycleCrashSeats(bike, riding),
  struck(bike, outcome, { into }) {
    takeBlow(bike, outcome, into);
  },
  rebound: 0,
  rolled() {},
};
