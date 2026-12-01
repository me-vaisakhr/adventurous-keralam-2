import { leakDown, type TyreSize } from '../../tyre.js';
import type { BodyRockInput } from '../body-rock.js';
import { startDip } from '../auto-clutch.js';
import { stepGauges, type GaugeInput, type Gauges } from '../gauges.js';
import {
  checkShift,
  targetGear,
  type GearboxSpec,
  type ShiftRequest,
} from '../gearbox.js';
import type { PowertrainHealth, PowertrainState } from '../powertrain.js';
import type { TyreState } from '../tyres.js';
import { RPM, clamp, pushOnce } from '../units.js';
import {
  advanceShakePhase,
  shakeHz,
  type MountSpec,
  type VibrationInput,
} from '../vibration.js';
import {
  DRY_WADING,
  stepBrakesWet,
  wade,
  type Wading,
  type WadingSpec,
} from '../wading.js';
import type {
  FrameAfter,
  FrameStart,
  KitInput,
  KitVehicle,
  StageAfter,
  StageBefore,
  VehicleTypes,
} from './definition.js';

/**
 * The shared systems as pipeline stages (pipeline.ts): each made once from the vehicle's own figures and typed by what
 * it needs of the vehicle, so a vehicle without the part cannot list the stage. Every one is the Mark 4's own code,
 * moved here unchanged.
 */

/** A vehicle with an engine on the shared powertrain. */
interface Powered<G extends string> extends KitVehicle {
  power: PowertrainState<G>;
  speed: number;
}

/** The input to an engined vehicle's gearbox: a gear request this frame, and the player's own clutch. */
interface Shifting<G extends string> extends KitInput {
  shift?: ShiftRequest<G>;
  manualClutch: boolean;
  clutch: number;
}

/**
 * `power`: the powertrain at the frame's start: the filler cap open as the driver or a missing cap leaves it (`capOpen`),
 * and the clutch's slip work counted afresh for the frame.
 */
export function powertrainFrame<
  T extends VehicleTypes & { vehicle: Powered<string> },
>(capOpen: (frame: FrameStart<T>) => boolean): StageBefore<T> {
  return (frame) => {
    frame.next.power.tank.capOpen = capOpen(frame);
    frame.next.power.slipWork = 0;
  };
}

/**
 * `shift`: the driver's gear request, through the shift guard: with Shift held their own clutch must be down; otherwise
 * the automatic clutch dips for the change (with the engine turning). With the clutch cable broken neither can press the
 * clutch, so every change is made with it up. Nobody in the driver's seat, nobody shifts.
 */
export function gearShift<
  G extends string,
  T extends VehicleTypes & {
    vehicle: Powered<G>;
    input: Shifting<G>;
    setup: { health: PowertrainHealth };
  },
>(box: GearboxSpec<G>): StageBefore<T> {
  return ({ next, input, setup }) => {
    if (!input.driver || input.shift === undefined) return;
    const to = targetGear(box, next.power.gear, input.shift);
    if (to === undefined) return;
    const turning =
      next.power.phase === 'running' || next.power.phase === 'cranking';
    const outcome = checkShift(box, to, {
      clutchDown: !setup.health.clutchCable
        ? false
        : input.manualClutch
          ? input.clutch >= 0.8
          : true,
      turning,
      speed: next.speed,
    });
    if (!outcome.ok) {
      next.events.push(outcome.why);
      return;
    }
    next.power.gear = outcome.gear;
    if (!input.manualClutch && turning && outcome.gear !== box.neutral)
      startDip(next.power.auto);
  };
}

/** A vehicle that can stand in water. */
interface Wader extends KitVehicle {
  speed: number;
  wading?: Wading;
}

/** How a vehicle finds the water under it: its wheels in `order` (the leading ones first) and the depth at each. */
export interface WaterSampler<P extends string, V, W> {
  order: readonly P[];
  under(car: V, world: W, out: Record<P, number>): void;
}

/**
 * `wade`: standing water under the wheels (wading.ts), once a frame, before the body: its drag and rolling resistance,
 * the bow wave, wet tyres and wet brakes, and the engine drowned if it reaches the intake. Only stepped in a world with
 * water, or for a vehicle that has been in it.
 */
export function wadingStage<
  P extends string,
  T extends VehicleTypes & {
    vehicle: Wader;
    world: { waterAt?(x: number, z: number): number };
  },
>(
  spec: WadingSpec,
  water: WaterSampler<P, T['vehicle'], T['world']>,
): StageBefore<T> {
  // Scratch for the depth at each wheel, made once: filled for every wheel in `order` on the next line, before any read.
  const atWheel = {} as Record<P, number>;
  for (const place of water.order) atWheel[place] = 0;
  const depths = water.order.map(() => 0);
  return (frame) => {
    const { car, next, world } = frame;
    if (world.waterAt === undefined && car.wading === undefined) return;
    water.under(car, world, atWheel);
    water.order.forEach((place, k) => {
      depths[k] = atWheel[place];
    });
    const wading = wade(
      spec,
      car.wading ?? DRY_WADING,
      depths,
      car.speed,
      frame.weight,
    );
    frame.wading = wading;
    next.wading = wading;
    if (wading.overFloor && car.wading?.overFloor !== true)
      pushOnce(next.events, 'water-over-floor');
  };
}

/** `brakes`: wet brakes soak in the water and dry with time and with use (the brakes' energy this frame, J). */
export function wetBrakesStage<
  T extends VehicleTypes & {
    vehicle: Wader;
    body: { brakedFront: number; brakedRear: number };
  },
>(drums: number): StageAfter<T> {
  return ({ next, body, total }) => {
    if (next.wading)
      next.wading = {
        ...next.wading,
        brakesWet: stepBrakesWet(
          next.wading.brakesWet,
          next.wading.depth,
          drums,
          body.brakedFront + body.brakedRear,
          total,
        ),
      };
  };
}

/** `openings`: doors, lids and covers swing toward where they are wanted, at `swing` of their travel a second. */
export function openingsStage<
  O extends string,
  T extends VehicleTypes & {
    vehicle: { open: Record<O, number> } & KitVehicle;
    input: { open: Record<O, boolean> } & KitInput;
  },
>(openings: readonly O[], swing: number): StageAfter<T> {
  return ({ next, input, total }) => {
    for (const opening of openings) {
      const want = input.open[opening] ? 1 : 0;
      const now = next.open[opening];
      next.open[opening] =
        now + clamp(want - now, -swing * total, swing * total);
    }
  };
}

/** `gauges`: the dashboard, once a frame (its needles lag far longer than a frame), from what `read` gives it. */
export function gaugesStage<
  T extends VehicleTypes & { vehicle: { gauges: Gauges } & KitVehicle },
>(read: (frame: FrameAfter<T>) => GaugeInput): StageAfter<T> {
  return (frame) => {
    frame.next.gauges = stepGauges(frame.car.gauges, read(frame), frame.total);
  };
}

/** What the shake stage reads of a vehicle's engine as the frame ends (vibration.ts `shakeHz`). */
export type ShakeReading = Pick<VibrationInput, 'phase' | 'rpm' | 'stoppedFor'>;

/** The shake reading of an engine on the shared powertrain. */
export const powertrainShake = (vehicle: Powered<string>): ShakeReading => ({
  phase: vehicle.power.phase,
  rpm: vehicle.power.engineSpin * RPM,
  stoppedFor: vehicle.power.stoppedFor,
});

/**
 * A kit vehicle's own engine as its body's rock and shake read it (a two-wheeler's, the autorickshaw's, the jeep's: not
 * on the shared powertrain): what it is doing, how fast it turns, the shake's phase, and since it caught or stopped.
 */
export interface TurningEngine {
  engine: VibrationInput['phase'];
  engineSpin: number;
  shakePhase: number;
  runningFor: number;
  stoppedFor: number;
}

/** What the body's rock (body-rock.ts) reads of a kit vehicle's engine; its mounts' condition 0–1 (1 new). */
export const engineRockReading = (
  vehicle: TurningEngine,
  mounts = 1,
): BodyRockInput => ({
  phase: vehicle.engine,
  engineSpin: vehicle.engineSpin,
  shakePhase: vehicle.shakePhase,
  stoppedFor: vehicle.stoppedFor,
  mounts,
});

/**
 * What the engine's shake (vibration.ts `engineShake`) reads of a kit vehicle's engine: how rough it runs and how
 * badly it misfires (0–1) are the vehicle's own (its wear, a fouled plug); its lean on its mounts is not kept (none).
 */
export const engineShakeReading = (
  vehicle: TurningEngine,
  roughness: number,
  misfire: number,
): VibrationInput => ({
  phase: vehicle.engine,
  rpm: vehicle.engineSpin * RPM,
  runningFor: vehicle.runningFor,
  stoppedFor: vehicle.stoppedFor,
  netTorque: 0,
  roughness,
  misfire,
});

/**
 * `shake`: the engine shake's phase, once a frame at the frequency it shakes at as the frame ends (a crash may have
 * stalled it), on its mounts (vibration.ts); `read` says what its engine is doing (`powertrainShake` for an engine on
 * the shared powertrain, the vehicle's own for a two-wheeler's).
 */
export function shakeStage<
  T extends VehicleTypes & {
    vehicle: KitVehicle & { shakePhase: number };
  },
>(
  mounts: MountSpec,
  read: (vehicle: T['vehicle']) => ShakeReading,
): StageAfter<T> {
  return ({ car, next, total }) => {
    next.shakePhase = advanceShakePhase(
      car.shakePhase,
      shakeHz(mounts, read(next)),
      total,
    );
  };
}

/** What `leakingTyres` reads and changes of a tyre: the shared tyre state has these (a bicycle's may lack its ruin yet). */
export interface LeakingTyre extends Pick<TyreState, 'kPa' | 'leak'> {
  ruined?: boolean;
}

/**
 * `tyres`: each of `wheels`' tyres leaks by its hole over the frame (tyre.ts); driven flat (below `ruinBelow` kPa,
 * faster than `ruinFrom` m/s) it is ruined. For a vehicle whose tyres are the shared tyre state (the two-wheelers', the
 * autorickshaw's, the bicycle's). It reads only the frame's start, so a vehicle whose tyres leak before it rolls (the
 * bicycle) runs it as a `setup` hook.
 */
export function leakingTyres<
  P extends string,
  T extends VehicleTypes & {
    vehicle: KitVehicle & { speed: number; tyres: Record<P, LeakingTyre> };
  },
>(
  wheels: readonly P[],
  size: TyreSize,
  ruinBelow: number,
  ruinFrom: number,
): (frame: FrameStart<T>) => void {
  return leakingTyresOf<P, T>(
    wheels,
    size,
    ruinBelow,
    ruinFrom,
    (vehicle) => vehicle.tyres,
  );
}

/** `leakingTyres` for tyres kept elsewhere on the vehicle (the jeep's on its wheels): `tyresOf` finds them. */
export function leakingTyresOf<
  P extends string,
  T extends VehicleTypes & { vehicle: KitVehicle & { speed: number } },
>(
  wheels: readonly P[],
  size: TyreSize,
  ruinBelow: number,
  ruinFrom: number,
  tyresOf: (vehicle: T['vehicle']) => Record<P, LeakingTyre>,
): (frame: FrameStart<T>) => void {
  return ({ next, total }) => {
    const tyres = tyresOf(next);
    for (const wheel of wheels) {
      const tyre = tyres[wheel];
      tyre.kPa = leakDown(tyre.kPa, total, tyre.leak, size);
      if (tyre.kPa < ruinBelow && Math.abs(next.speed) > ruinFrom)
        tyre.ruined = true;
    }
  };
}
