import { peopleAboard } from './ambassador-ground.js';
import {
  NUTS,
  bodyHealth,
  powertrainHealth,
  type BodyHealth,
} from './ambassador-parts.js';
import { brakeForces } from './brakes.js';
import type { Load } from './electrics.js';
import {
  loadsDrawn,
  steeringPull,
  type SteeringPullSpec,
} from './kit/four-wheel.js';
import type { PowertrainHealth, PowertrainSpec } from './powertrain.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_CENTRE_AHEAD,
  AMBASSADOR_MK4_WHEEL_OFF,
  AMBASSADOR_MK4_WOBBLE,
  type AmbassadorGear,
} from './specs/ambassador-mk4.js';
import type { BodyLoad } from './suspension.js';
import type { Ambassador, AmbassadorInput } from './ambassador.js';

/**
 * What `stepAmbassador` works out once a frame, before its substeps, from the Ambassador's parts and the driver's
 * input: the health of its powertrain and body (ambassador-parts.ts), the brakes' asks, the loads its fuses and lamps
 * let draw, the body loads, and the steering's lock and pulls. Everything the stepping reads of a bent wheel or
 * linkage comes from the parts (`BodyHealth.bent`); the crash record (`broken`) is history for the visuals only. Only
 * types come from ambassador.ts (erased), so there is no import cycle with it.
 */

/**
 * The steering's lock with the linkage bent (rad), half the spec's, and the steady pulls on it (rad of wheel angle,
 * + left, as in car.ts): bent linkage pulls the car to the left a little; a bent front wheel pulls it towards its own
 * side by its own amount, and a flat front tyre (below `FLAT_BELOW` kPa) by the same slight angle, a flat rear one by
 * a third of it (its drag on that side), each twice as hard once it runs on its rim and gentler at speed
 * (`FLAT_PULL_SPEED`). A wheel off pulls harder to its side, its drum dragging.
 */
const BENT_LOCK = SPEC.lock / 2;
const BENT_STEERING_PULL = 0.04;
const BENT_WHEEL_PULL = 0.03;
const FLAT_PULL = 0.03;
const REAR_FLAT_PULL = 0.01;
const FLAT_BELOW = 60;
/**
 * A flat's pull is its drag on that side and its slack cornering, which the steering feels as a steady tug: past this
 * speed (m/s) it turns the car no harder sideways (its angle falls with the square of the speed), so on its own it
 * pulls the car off its line, not round in a hard turn.
 */
const FLAT_PULL_SPEED = 6;
const WHEEL_OFF_PULL = 0.08;
/** A wheel off: its drum sits this much lower (m) and scrapes the road at this share of the corner's load. */
export const WHEEL_OFF = AMBASSADOR_MK4_WHEEL_OFF;
/** Loose nuts (below `NUTS.loose`) wobble the steering by `amount × sin(odometer × perMetre)` (rad). */
export const WOBBLE = AMBASSADOR_MK4_WOBBLE;
/** The boot's load sits this far behind the car's middle (m), on its centre line. */
const BOOT_ALONG = -1.9;

/**
 * The powertrain with one headlamp left: it draws half the headlamps' current (the loads are switched whole, so the
 * spec carries the half). Built once.
 */
const ONE_HEADLAMP: PowertrainSpec<AmbassadorGear> = {
  ...SPEC.power,
  electrics: {
    ...SPEC.power.electrics,
    loads: {
      ...SPEC.power.electrics.loads,
      headlamps: SPEC.power.electrics.loads.headlamps / 2,
    },
  },
};

/** What `stepAmbassador` works with for a whole frame, gathered once before its substeps. */
export interface AmbassadorFrame {
  health: PowertrainHealth;
  body: BodyHealth;
  /** The powertrain's spec (with one headlamp left, its half-draw copy). */
  power: PowertrainSpec<AmbassadorGear>;
  /** The brakes' asks at the front and rear wheels (N): the pedal only with fluid, both ends by their shoes. */
  brakes: { front: number; rear: number };
  /** The loads switched on that their fuses and lamps let draw. */
  switched: Partial<Record<Load, boolean>>;
  /** The people and the boot's load on the body, from the centre of mass. */
  aboard: BodyLoad[];
  /** The steering's lock and the steady pull on it (rad, + left): bent, flat, wheels off. */
  lock: number;
  pull: number;
  /** Loose nuts wobble the steering; a wheel is off. */
  wobble: boolean;
  wheelOff: boolean;
}

/** The steering's pulls (kit/four-wheel.ts `steeringPull`) with the Mark 4's figures. */
const PULLS: SteeringPullSpec = {
  bentSteering: BENT_STEERING_PULL,
  bentWheel: BENT_WHEEL_PULL,
  flat: FLAT_PULL,
  rearFlat: REAR_FLAT_PULL,
  flatBelow: FLAT_BELOW,
  flatPullSpeed: FLAT_PULL_SPEED,
  wheelOff: WHEEL_OFF_PULL,
  looseNuts: NUTS.loose,
};

/**
 * The frame's setup from the car as it starts the frame (parts, fluids, tyres) and the input (its `driver` already
 * the seat's): the health of the powertrain and body, the brakes, the electrical loads, the body loads and the
 * steering's lock and pulls. `weight` (N) is the car's with everything aboard.
 */
export function frameSetup(
  car: Pick<Ambassador, 'parts' | 'fluids' | 'tyres'> &
    Partial<Pick<Ambassador, 'speed'>>,
  input: AmbassadorInput,
  weight: number,
): AmbassadorFrame {
  const health = powertrainHealth(car);
  const body = bodyHealth(car);
  // The foot brake needs a driver and fluid; the handbrake is mechanical and stays as it was left. Both are only as
  // good as their shoes.
  const foot = brakeForces(
    SPEC.brakes,
    weight,
    input.driver && body.footBrake ? input.brake : 0,
    false,
  );
  const hand = brakeForces(SPEC.brakes, weight, 0, input.handbrake).rear;
  const people = peopleAboard(input.seats);
  const bootLoad = Math.max(0, input.bootLoad ?? 0);
  if (bootLoad > 0)
    people.push({
      mass: bootLoad,
      along: BOOT_ALONG - AMBASSADOR_MK4_CENTRE_AHEAD,
      across: 0,
    });
  return {
    health,
    body,
    power: body.headlamps === 1 ? ONE_HEADLAMP : SPEC.power,
    brakes: {
      front: foot.front * body.brakeFront,
      rear: (foot.rear + hand) * body.brakeRear,
    },
    // The loads switched on that its fuses and lamps let draw (the brake lamps follow the pedal).
    switched: loadsDrawn(input.loads, input.driver && input.brake > 0.05, body),
    aboard: people,
    lock: body.bent.steering ? BENT_LOCK : SPEC.lock,
    ...steeringPull(PULLS, body, car.tyres, car.speed),
  };
}
