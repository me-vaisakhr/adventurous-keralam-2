import type { Footprint } from '../../contact/footprint.js';
import {
  aboard,
  crashRandom,
  overturn,
  recordCrash,
  type CrashBody,
  type CrashOutcome,
  type CrashRecord,
  type CrashSeat,
} from '../../crash.js';
import { strikeBody, type BodyDamage } from '../../dents.js';
import { GRAVITY } from '../../plants.js';
import type { DieselKey } from '../diesel.js';
import type { Gauges } from '../gauges.js';
import { RPM, clamp } from '../units.js';
import type { MountSpec } from '../vibration.js';
import {
  strikeObstacles,
  type StrikeCircle,
  type StrikeFrame,
  type StrikeSpec,
  type StrikeWorld,
} from './crash.js';
import type { StageAfter } from './definition.js';
import {
  dieselAxleEngine,
  type DieselEngineSpec,
  type DieselHands,
  type DieselWorked,
} from './diesel-engine.js';
import {
  edgeSampler,
  steeringPull,
  stepWheelTyres,
  tyreLoadKg,
  tyresFromCrash,
  type SteeringPullSpec,
} from './four-wheel.js';
import {
  AXLE_WHEELS,
  axleGround,
  axleTyreSag,
  axleWheelPlace,
  rideAxles,
  tyresOn,
  type AxleFigures,
  type AxleWheel,
  type AxleWheelState,
  type FourWheelDriveEngine,
  type FourWheelDriveReport,
  type FourWheelDriveSetup,
  type FourWheelDriveTypes,
  type FourWheelDriveWorld,
} from './four-wheel-drive.js';
import type { Payload } from './payload.js';
import type { VehicleStep } from './pipeline.js';
import { gaugesStage, shakeStage } from './stages.js';

/**
 * A heavy diesel on the four-wheel-drive body (the bus, bus-definition.ts; the lorry, lorry/definition.ts): the glue
 * they had as two copies, made factories over each one's own figures and typed by what they need. Its controls at
 * rest, its wheels new, a frame's input and stepping (a frame of no time only rides its springs); its setup (the
 * steering's pulls, its lock, the rear axle driven through the gearbox and axle, the brakes, the bent wheels); its
 * diesel's shared figures; the `tyres`, `gauges`, `crash` and `shake` stages; its crash glue (a strike, going over onto
 * its side, a blow's outcome). Each vehicle keeps its own state, its own weight and its own crash body and seats.
 */

/** What a heavy diesel's state has for the shared glue. */
export interface HeavyVehicle extends DieselWorked, CrashRecord {
  body: BodyDamage;
  /** Its weight with all aboard, as the frame began (kit/payload.ts). */
  load: Payload;
  damage: number;
  gauges: Gauges;
  shakePhase: number;
}

/** The driver's controls: a manual gearbox of gears `G`, the key and the stop knob, the handbrake, the lights. */
export interface HeavyControls<G extends string> {
  throttle: number;
  brake: number;
  clutch: number;
  manualClutch: boolean;
  gear: G;
  steer: number;
  key: DieselKey;
  stop: boolean;
  handbrake: boolean;
  lights: boolean;
}

/** The types a heavy diesel on the kit is made of (its own state and world as the vehicle's). */
export interface HeavyTypes<
  G extends string = string,
> extends FourWheelDriveTypes {
  vehicle: HeavyVehicle;
  input: HeavyControls<G> & DieselHands & { load: Payload };
  world: FourWheelDriveWorld & StrikeWorld;
  setup: FourWheelDriveSetup;
  body: FourWheelDriveReport;
}

/** Parked: the key off, in neutral (`neutral`), the handbrake on, the driver's own clutch up. */
export function heavyIdle<G extends string>(neutral: G): HeavyControls<G> {
  return {
    throttle: 0,
    brake: 0,
    clutch: 0,
    manualClutch: true,
    gear: neutral,
    steer: 0,
    key: 'off',
    stop: false,
    handbrake: true,
    lights: false,
  };
}

/** Its four wheels new, at rest, their tyres at `kPa`. */
export function heavyWheels(kPa: number): Record<AxleWheel, AxleWheelState> {
  const wheel = (): AxleWheelState => ({
    spin: 0,
    turned: 0,
    load: 0,
    compression: 0,
    hang: 0,
    kPa,
    leak: 'none',
    tread: 1,
    ruined: false,
  });
  return { FL: wheel(), FR: wheel(), RL: wheel(), RR: wheel() };
}

/** The kit's input for a frame: the controls, who is aboard (seat 0 drives), its weight now. */
export function heavyInput<C extends object>(
  controls: C,
  seats: boolean[],
  load: Payload,
): C & { seats: boolean[]; driver: boolean; load: Payload } {
  return { ...controls, seats, driver: false, load };
}

/** How a heavy diesel steps: its figures (for a frame of no time), its pipeline, its longest frame (s). */
export interface HeavyStepping<T extends HeavyTypes> {
  figures: AxleFigures;
  step: VehicleStep<T>;
  maxFrame: number;
}

const LEVEL = () => 0;

/** One step of `seconds` with this frame's `input`: the kit's pipeline. A frame of no time only rides its springs for none. */
export function stepHeavy<T extends HeavyTypes>(
  stepping: HeavyStepping<T>,
  vehicle: T['vehicle'],
  input: T['input'],
  seconds: number,
  world: T['world'],
): T['vehicle'] {
  const total = clamp(seconds, 0, stepping.maxFrame);
  if (!(total > 0)) {
    const { figures } = stepping;
    const next: T['vehicle'] = {
      ...vehicle,
      wheels: { ...vehicle.wheels },
      events: [],
      crash: undefined,
      load: input.load,
    };
    rideAxles(
      figures,
      next,
      input.load,
      axleGround(figures.spec, vehicle, world.heightAt ?? LEVEL),
      total,
    );
    return next;
  }
  return stepping.step({ ...vehicle, load: input.load }, input, seconds, world);
}

/** A copy for a new frame: its wheels and its automatic clutch's state (the clutch and the shift write into it) its own. */
export function heavyBegin<V extends HeavyVehicle>(vehicle: V): V {
  return {
    ...vehicle,
    auto: { ...vehicle.auto },
    wheels: {
      FL: { ...vehicle.wheels.FL },
      FR: { ...vehicle.wheels.FR },
      RL: { ...vehicle.wheels.RL },
      RR: { ...vehicle.wheels.RR },
    },
    events: [],
    crash: undefined,
  };
}

/** What the setup reads of a chassis: its gearbox's ratios, its rear axle's, the front wheels' most turn (rad). */
export interface HeavyChassis<G extends string> {
  gears: Readonly<Record<G, number>>;
  axle: number;
  lock: number;
}

/** The overall ratio, engine turns per wheel turn, through the gearbox and the rear axle (0 in neutral). */
export const heavyRatio = <G extends string>(
  chassis: Pick<HeavyChassis<G>, 'gears' | 'axle'>,
  gear: G,
): number => chassis.gears[gear] * chassis.axle;

/** The steering's pulls (kit/four-wheel.ts): a bent linkage or front wheel, a soft tyre. Its wheels stay on, its nuts tight. */
export const HEAVY_PULLS: SteeringPullSpec = {
  bentSteering: 0.04,
  bentWheel: 0.03,
  flat: 0.025,
  rearFlat: 0.005,
  flatBelow: 150,
  flatPullSpeed: 6,
  wheelOff: 0,
  looseNuts: 0,
};
const ON = {
  'front-left': true,
  'front-right': true,
  'rear-left': true,
  'rear-right': true,
} as const;
const TIGHT = {
  'front-left': 1,
  'front-right': 1,
  'rear-left': 1,
  'rear-right': 1,
} as const;

/**
 * Its frame's setup: the rear axle driven through the gear's ratio, the pedal and the handbrake, the steering with its
 * pulls within its lock (half of it with the linkage bent), its air drag `drag` (Cd × area, m²), its bent wheels.
 */
export function heavySetup<G extends string, T extends HeavyTypes<G>>(
  chassis: HeavyChassis<G>,
  drag: number,
): (car: T['vehicle'], input: T['input']) => FourWheelDriveSetup {
  return (car, input) => {
    const bent = (id: string) => car.broken.includes(id);
    const lock = bent('steering') ? chassis.lock / 2 : chassis.lock;
    const { pull } = steeringPull(
      HEAVY_PULLS,
      {
        bent: {
          'front-left': bent('wheel-FL'),
          'front-right': bent('wheel-FR'),
          steering: bent('steering'),
        },
        wheels: ON,
        nuts: TIGHT,
      },
      {
        'front-left': car.wheels.FL,
        'front-right': car.wheels.FR,
        'rear-left': car.wheels.RL,
        'rear-right': car.wheels.RR,
      },
      car.speed,
    );
    return {
      load: input.load,
      towed: 0,
      driven: 'rear',
      ratio: heavyRatio(chassis, input.gear),
      brake: input.brake,
      handbrake: input.handbrake,
      steer: clamp(input.steer + pull, -lock, lock),
      drag,
      bent: {
        FL: bent('wheel-FL'),
        FR: bent('wheel-FR'),
        RL: bent('wheel-RL'),
        RR: bent('wheel-RR'),
      },
    };
  };
}

/** The dynamo charges above this (rpm). */
export const HEAVY_CHARGES_ABOVE = 900;

/** What is a heavy diesel's own in its engine half's figures: its engine, its diesel, its battery, its launch (rpm). */
export type HeavyDieselOwn = Pick<
  DieselEngineSpec,
  'engine' | 'diesel' | 'battery' | 'launch'
>;

/**
 * Its engine half's figures (kit/diesel-engine.ts): its own, and the shared rest. The cooling as the jeep's, its heat
 * per watt scaled for a bigger radiator: about 85 °C working hard.
 */
export function heavyDieselSpec(own: HeavyDieselOwn): DieselEngineSpec {
  return {
    engine: own.engine,
    diesel: own.diesel,
    battery: {
      capacity: own.battery.capacity,
      charge: own.battery.charge,
    },
    chargesAbove: HEAVY_CHARGES_ABOVE,
    lightsDraw: 0.006,
    fillerLeak: 0.01,
    cooling: {
      opens: 80,
      shut: 0.3,
      opening: 0.8,
      still: 0.004,
      perSpeed: 0.0004,
      holed: 0.12,
      heat: 0.00006,
      stopped: 0.3,
      soak: 0.0008,
      seizes: 120,
    },
    launch: own.launch,
    settle: 0.5,
  };
}

/** Its engine half on those figures, going over with its weight's centre as the frame's setup has it (its crash glue). */
export function heavyEngine<T extends HeavyTypes>(
  own: HeavyDieselOwn,
  overturned: (next: T['vehicle'], side: number, height: number) => void,
): FourWheelDriveEngine<T> {
  return dieselAxleEngine<T>(heavyDieselSpec(own), ({ next, setup }, side) =>
    overturned(next, side, setup.load.height),
  );
}

/**
 * `tyres`: each tyre stepped (kit/four-wheel.ts) with the edges its wheel met along the frame's path, each tyre's share
 * of its wheel's load as the frame began, locked when held still while moving, its hub's sag on a soft tyre.
 */
export function heavyTyresStage<T extends HeavyTypes>(
  figures: AxleFigures,
): StageAfter<T> {
  const { spec } = figures;
  const edges: Record<AxleWheel, number> = { FL: 0, FR: 0, RL: 0, RR: 0 };
  const tyreEdges = edgeSampler<AxleWheel>(AXLE_WHEELS, (pose, world, out) => {
    for (const wheel of AXLE_WHEELS) {
      const at = axleWheelPlace(spec, pose, wheel);
      out[wheel] = world.heightAt?.(at.x, at.z) ?? 0;
    }
  });
  return ({ car, next, world, total }) => {
    tyreEdges.edgesMet(car, next, world, edges);
    const moving = Math.abs(next.speed) > 1;
    stepWheelTyres<AxleWheel>(
      AXLE_WHEELS,
      spec.tyre,
      next.wheels,
      edges,
      {
        seconds: total,
        speed: next.speed,
        sideways: Math.abs(next.yawRate * next.speed),
        air: world.air,
        odometer: next.odometer,
        crashes: next.crashes,
        events: next.events,
      },
      {
        fitted: () => true,
        ground: (wheel) => {
          const at = axleWheelPlace(spec, car, wheel);
          return world.groundAt(at.x, at.z);
        },
        // Each tyre's share of its wheel's load as the frame began.
        loadKg: (wheel) =>
          tyreLoadKg(spec.tyre, car.wheels[wheel].load / tyresOn(spec, wheel)),
        locked: (wheel) => moving && next.wheels[wheel].spin === 0,
        drop: (wheel) =>
          axleTyreSag(
            figures,
            next.wheels[wheel].kPa,
            next.wheels[wheel].load,
            tyresOn(spec, wheel),
          ),
      },
    );
  };
}

/** `gauges`: its dials read from its engine half, its tank of `tank` L, its speed and its odometer. */
export function heavyGaugesStage<T extends HeavyTypes>(
  tank: number,
): StageAfter<T> {
  return gaugesStage<T>(({ next, input }) => ({
    ignition: input.key !== 'off' && next.charge > 1,
    speedKmh: next.speed * 3.6,
    fuelShare: next.fuel / tank,
    coolant: next.coolant,
    charging:
      next.engine === 'running' && next.engineSpin * RPM > HEAVY_CHARGES_ABOVE,
    oilPressure: next.engine === 'running',
    slosh: next.accel / GRAVITY,
    odometerKm: next.odometer / 1000,
  }));
}

/** `crash`: its strike (its crash glue), then the tyre on each wheel the blow broke burst, cut or knocked. */
export function heavyCrashStage<T extends HeavyTypes>(
  strike: (
    next: T['vehicle'],
    world: StrikeWorld,
    frame: Omit<StrikeFrame, 'contact'>,
  ) => void,
): StageAfter<T> {
  return ({ car, next, world, total }) => {
    strike(next, world, { from: car, total });
    tyresFromCrash<AxleWheel>(
      AXLE_WHEELS,
      next.wheels,
      next.crash,
      (wheel) => `wheel-${wheel}`,
      next.events,
    );
  };
}

/** `shake`: its six on its mounts (`mounts`), felt through its floor. */
export function heavyShakeStage<T extends HeavyTypes>(
  mounts: MountSpec,
): StageAfter<T> {
  return shakeStage<T>(mounts, (vehicle) => ({
    phase: vehicle.engine,
    rpm: vehicle.engineSpin * RPM,
    stoppedFor: vehicle.stoppedFor,
  }));
}

/** A blow's outcome on it: worn by it, stalled if it stalls the engine, and the `crash` event. */
export function heavyTakeOutcome(
  next: Pick<HeavyVehicle, 'damage' | 'engine' | 'events'>,
  outcome: CrashOutcome,
): void {
  next.damage = Math.min(
    1,
    next.damage + Math.min(0.6, (outcome.deltaV / 14) ** 1.5),
  );
  if (outcome.stalls && next.engine === 'running') {
    next.engine = 'stopped';
    next.events.push('stalled');
  }
  next.events.push('crash');
}

/** Its crash seats now (crash.ts): those aboard by `aboardOf`, the thrown gone, at their `places`. */
export function heavyCrashSeats<V extends Pick<CrashRecord, 'thrown'>>(
  aboardOf: (vehicle: V) => readonly boolean[],
  places: readonly CrashSeat[],
): (vehicle: V) => { seats: CrashSeat[]; index: number[] } {
  return (vehicle) => aboard(vehicle, aboardOf(vehicle), places);
}

/** What its crash glue reads of a heavy diesel: its circles and footprint, its crash body and seats, its wheels' radius. */
export interface HeavyCrashSpec<V extends HeavyVehicle> {
  circles(vehicle: V): readonly StrikeCircle[];
  footprint: Footprint;
  /** Its crash body (crash.ts) at its loaded mass (kg). */
  crashBody(mass: number): CrashBody;
  seats(vehicle: V): { seats: CrashSeat[]; index: number[] };
  wheelRadius(vehicle: V): number;
  /** Over on its side: its width (m), the height it strikes the ground at (m), its crash chances' own seed. */
  side: { width: number; height: number; seed: number };
}

export interface HeavyCrash<V extends HeavyVehicle> {
  /** Against walls, trees and people (kit/crash.ts). */
  strike: (
    next: V,
    world: StrikeWorld,
    frame: Omit<StrikeFrame, 'contact'>,
  ) => void;
  /** Over on its side (-1 left, +1 right) with its weight's centre `height` up: dented, worn, its people hurt or thrown. */
  overturned: (next: V, side: number, height: number) => void;
}

/** Its crash glue: its strike through the kit (its footprint, else its circles), and going over onto its side. */
export function heavyCrash<V extends HeavyVehicle>(
  spec: HeavyCrashSpec<V>,
): HeavyCrash<V> {
  const strikes: StrikeSpec<V, undefined> = {
    circles: spec.circles,
    footprint: () => spec.footprint,
    centreAhead: (vehicle) => vehicle.load.along,
    height: { person: 0.9, other: 0.8 },
    dents: (vehicle) => vehicle,
    body: (vehicle) => spec.crashBody(vehicle.load.mass),
    seats: spec.seats,
    struck: heavyTakeOutcome,
    rebound: 0.4,
    rolled(next) {
      const radius = spec.wheelRadius(next);
      for (const wheel of AXLE_WHEELS)
        next.wheels[wheel].spin = next.speed / radius;
    },
  };
  return {
    strike(next, world, frame) {
      strikeObstacles(strikes, next, world.obstacles, undefined, {
        ...frame,
        contact: world.contact,
      });
    },
    overturned(next, side, height) {
      next.body = strikeBody(next.body, {
        speed: Math.max(3, Math.abs(next.speed)),
        along: 0,
        across: side * (spec.side.width / 2),
        height: spec.side.height,
        end: 'sides',
        what: 'ground',
      });
      next.damage = Math.min(1, next.damage + 0.4);
      const people = spec.seats(next);
      const outcome = overturn(
        spec.crashBody(next.load.mass),
        side > 0 ? 1 : -1,
        Math.abs(next.speed),
        height,
        people.seats,
        crashRandom(next.crashes * 7919 + spec.side.seed),
      );
      const record: CrashRecord = next;
      recordCrash(record, outcome, {
        with: 'ground',
        kmh: Math.abs(next.speed) * 3.6,
        into: { along: 0, across: side > 0 ? -1 : 1 },
        seats: people.index,
      });
      heavyTakeOutcome(next, outcome);
    },
  };
}
