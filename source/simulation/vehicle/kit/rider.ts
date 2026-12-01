import {
  startDip,
  stepAutoClutch,
  type AutoClutch,
  type AutoClutchInput,
} from '../auto-clutch.js';
import { RPM, pushOnce } from '../units.js';
import type {
  KitInput,
  KitVehicle,
  StageBefore,
  VehicleTypes,
} from './definition.js';

/**
 * The driver's hand (or foot) on the gear and the clutch lever, for a vehicle whose gear is the driver's own in its
 * input (a twist grip, a foot lever) rather than the shared powertrain's: the gear recorded and the automatic clutch
 * dipped through a change (`riderShift`), the lever the driver's or worked by the shared automatic clutch
 * (`riderClutch`), and water at the intake stopping the engine (`drownEngine`). Shared by the Chetak, the Bullet and the
 * autorickshaw (moved from kit/two-wheeler.ts when the autorickshaw took them; unchanged).
 */

/** What a driver's gear and clutch need of a vehicle: its gear, its engine, the automatic clutch and what it last said. */
export interface RiderWorked<G extends string> extends KitVehicle {
  gear: G;
  engine: string;
  engineSpin: number;
  wheelSpin: number;
  auto: AutoClutch;
  autoReason: string;
}

/** The driver's hands on the gear and clutch, as the input has them. */
export interface RiderHands<G extends string> extends KitInput {
  gear: G;
  manualClutch: boolean;
  clutch: number;
  throttle: number;
}

/**
 * `shift`: the gear the rider has selected (their hand or foot, kept in the input) recorded; a change with the
 * automatic clutch, the engine running and into a gear, dips the clutch through it (auto-clutch.ts).
 */
export function riderShift<
  G extends string,
  T extends VehicleTypes & {
    vehicle: Pick<RiderWorked<G>, 'gear' | 'engine' | 'auto' | 'events'>;
    input: RiderHands<G>;
  },
>(neutral: G): StageBefore<T> {
  return ({ car, next, input }) => {
    next.gear = input.gear;
    if (
      input.gear !== car.gear &&
      input.driver &&
      !input.manualClutch &&
      car.engine === 'running' &&
      input.gear !== neutral
    )
      startDip(next.auto);
  };
}

/**
 * A clutch lever for a vehicle's engine half, each substep: the rider's own (`manualClutch`; nobody on it, nobody
 * pulls it), or worked for them by the shared automatic clutch (auto-clutch.ts), slipping it away from `launch` rpm and
 * telling them once each time it acts for a new reason. Its scratch is made once (vehicles step one at a time).
 */
export function riderClutch(
  idle: number,
  launch: number,
): <G extends string>(
  next: RiderWorked<G>,
  input: RiderHands<G>,
  rpm: number,
  ratio: number,
  dt: number,
) => number {
  const pedalFor = autoClutchPedal(idle, launch);
  return (next, input, rpm, ratio, dt) =>
    pedalFor(next, input, rpm, next.wheelSpin * ratio * RPM, ratio === 0, dt);
}

/** What the automatic clutch keeps on a vehicle: its state and what it last said. */
export type AutoClutched = Pick<
  RiderWorked<string>,
  'auto' | 'autoReason' | 'events'
>;

/**
 * `riderClutch` for any driveline: the pedal each substep from the engine's rpm and the rpm the driven wheels would
 * turn it at in this gear (`lockedRpm`), in neutral or not: the driver's own (`manualClutch`; nobody in the seat,
 * nobody presses it), or the shared automatic clutch's, said once each time it acts for a new reason.
 */
export function autoClutchPedal(
  idle: number,
  launch: number,
): (
  next: AutoClutched,
  input: Pick<
    RiderHands<string>,
    'manualClutch' | 'driver' | 'clutch' | 'throttle'
  >,
  rpm: number,
  lockedRpm: number,
  neutral: boolean,
  dt: number,
) => number {
  const scratch: AutoClutchInput = {
    throttle: 0,
    rpm: 0,
    lockedRpm: 0,
    idle,
    launch,
    neutral: true,
  };
  return (next, input, rpm, lockedRpm, neutral, dt) => {
    if (input.manualClutch || !input.driver) {
      next.autoReason = '';
      return input.driver || input.manualClutch ? input.clutch : 0;
    }
    scratch.throttle = input.throttle;
    scratch.rpm = rpm;
    scratch.lockedRpm = lockedRpm;
    scratch.neutral = neutral;
    const pedal = stepAutoClutch(next.auto, scratch, dt);
    const reason = next.auto.reason ?? '';
    if (reason !== next.autoReason && reason !== '')
      pushOnce(next.events, `auto-clutch:${reason}`);
    next.autoReason = reason;
    return pedal;
  };
}

/** Water at its intake (an engine half's `drowned`): a running engine stops dead, said once. */
export function drownEngine(
  next: Pick<RiderWorked<string>, 'engine' | 'engineSpin' | 'events'>,
): void {
  if (next.engine !== 'running') return;
  next.engine = 'stopped';
  next.engineSpin = 0;
  pushOnce(next.events, 'drowned');
}
