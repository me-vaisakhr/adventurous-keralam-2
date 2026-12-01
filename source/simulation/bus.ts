import { noCrash, type CrashReport, type Severity } from './crash.js';
import { intactBody, type BodyDamage } from './dents.js';
import type { AutoClutch } from './vehicle/auto-clutch.js';
import { BUS_PLACES, busAboard } from './vehicle/bus-crash.js';
import {
  BUS_MAX_FRAME,
  busBuild,
  type BusInput,
  type BusTypes,
} from './vehicle/bus-definition.js';
import { GAUGES_AT_REST, type Gauges } from './vehicle/gauges.js';
import type { StrikeWorld } from './vehicle/kit/crash.js';
import type { DieselWorked } from './vehicle/kit/diesel-engine.js';
import {
  settleAxles,
  type AxleWheel,
  type AxleWheelState,
  type FourWheelDriveWorld,
} from './vehicle/kit/four-wheel-drive.js';
import {
  heavyIdle,
  heavyInput,
  heavyWheels,
  stepHeavy,
  type HeavyControls,
  type HeavyStepping,
} from './vehicle/kit/heavy.js';
import { payload, type Payload } from './vehicle/kit/payload.js';
import { createVehicleStep } from './vehicle/kit/pipeline.js';
import type { Obstacle } from './vehicle/obstacles.js';
import {
  BUS_BODY,
  type BusGear,
  type BusModel,
  type BusOpening,
} from './vehicle/specs/bus.js';
import { clamp } from './vehicle/units.js';

/**
 * The 1980s Kerala stage-carriage bus (vehicle/specs/bus.ts) on either chassis, the KSRTC's Leyland Comet or the private
 * operator's Tata 1210: its state, its controls, `newBus` and `stepBus`, the kit's pipeline over `busDefinition(model)`
 * (vehicle/bus-definition.ts). As the lorry (vehicle/lorry/lorry.ts) with a coach body: who is aboard (`people`, the
 * driver first) and what is on the roof (`roof`) are its weight and its weight's centre each frame (`busLoad`): full, it
 * pulls away slower, stops longer, and with a roof load tips sooner.
 */

export type BusWheelState = AxleWheelState;

export interface Bus extends DieselWorked {
  model: BusModel;
  wheels: Record<AxleWheel, BusWheelState>;
  gear: BusGear;
  auto: AutoClutch;
  autoReason: string;
  body: BodyDamage;
  /**
   * Everyone aboard: the driver and the crew (conductor, kili) among them, each as a person's weight (0 to
   * `BUS_PLACES.length`, as `busAboard` clamps it: the seats, then standing). The service sets it with the crew counted.
   */
  people: number;
  /**
   * Who is in which place (by `BUS_PLACES` index), when the service seats them where custom puts them (not the first
   * `people` places); `people` stays their count. Unset, the first `people` places are filled.
   */
  places?: readonly boolean[];
  /** On the roof carrier (kg); weighed to at most `BUS_BODY.roof.most` (`busLoad`). */
  roof: number;
  /** Its weight with all aboard, as the frame began (kit/payload.ts). */
  load: Payload;
  damage: number;
  odometer: number;
  injuries: Severity[];
  thrown: boolean[];
  crash: CrashReport | undefined;
  crashes: number;
  gauges: Gauges;
  shakePhase: number;
  /** How far each opening stands open (0 shut … 1 open), swung toward its control in about 1.2 s (`stepBus`). */
  open: Record<BusOpening, number>;
}

/** The driver's controls, and which openings he wants open (any left out are wanted shut). */
export type BusControls = HeavyControls<BusGear> & {
  open?: Partial<Record<BusOpening, boolean>>;
};

export const BUS_IDLE: BusControls = heavyIdle<BusGear>('N');

export interface BusWorld extends FourWheelDriveWorld, StrikeWorld {
  obstacles: readonly Obstacle[];
}

const LEVEL = () => 0;
const ROOF = {
  along: (BUS_BODY.roof.from + BUS_BODY.roof.to) / 2,
  across: 0,
  height: BUS_BODY.roof.height + 0.3,
};

/**
 * Its weight and where it acts: the chassis and body, the driver, the seated, the standing, the roof load (at most what
 * the carrier takes, `BUS_BODY.roof.most`: more than that is not weighed).
 */
export function busLoad(
  bus: Pick<Bus, 'model' | 'people' | 'places' | 'thrown' | 'roof'>,
): Payload {
  const filled = busAboard(bus);
  const people = BUS_PLACES.filter((_, k) => filled[k]).map((place) => ({
    kg: BUS_BODY.person,
    ...place,
  }));
  return payload(busBuild(bus.model).base, [
    ...people,
    { kg: clamp(bus.roof, 0, BUS_BODY.roof.most), ...ROOF },
  ]);
}

export function newBus(model: BusModel, x = 0, z = 0, heading = 0): Bus {
  const { chassis } = busBuild(model);
  const empty = { model, people: 1, roof: 0, thrown: [] };
  const load = busLoad(empty);
  const bus: Bus = {
    x,
    z,
    heading,
    speed: 0,
    accel: 0,
    yawRate: 0,
    lateral: 0,
    sideSpeed: 0,
    sideslip: 0,
    steered: 0,
    heave: 0,
    pitch: 0,
    roll: 0,
    heaveRate: 0,
    pitchRate: 0,
    rollRate: 0,
    rolled: 0,
    model,
    wheels: heavyWheels(chassis.tyre.working),
    engine: 'stopped',
    engineSpin: 0,
    runningFor: 0,
    stoppedFor: 60,
    glow: 0,
    coolant: 30,
    fuel: chassis.tank,
    charge: chassis.battery.capacity * 0.9,
    wear: 0,
    airlocked: false,
    gear: 'N',
    auto: { dip: 0, engaged: false, moving: 0, reason: undefined },
    autoReason: '',
    body: intactBody(),
    people: empty.people,
    roof: empty.roof,
    load,
    damage: 0,
    events: [],
    odometer: 0,
    ...noCrash(BUS_PLACES.length),
    gauges: { ...GAUGES_AT_REST },
    shakePhase: 0,
    open: shut(0),
  };
  return settleBus(bus);
}

/** Settled on its springs over the ground under each wheel, with the weight it holds (`load`). */
function settleBus(
  bus: Bus,
  ground: (wheel: AxleWheel) => number = LEVEL,
): Bus {
  const next: Bus = { ...bus, wheels: { ...bus.wheels } };
  settleAxles(busBuild(bus.model).figures, next, next.load, ground);
  return next;
}

const STEPPINGS: Partial<Record<BusModel, HeavyStepping<BusTypes>>> = {};
function stepping(model: BusModel): HeavyStepping<BusTypes> {
  const made = STEPPINGS[model] ?? {
    figures: busBuild(model).figures,
    step: createVehicleStep(busBuild(model).definition),
    maxFrame: BUS_MAX_FRAME,
  };
  STEPPINGS[model] = made;
  return made;
}

/** Every opening at `value` (0 shut; false, wanted shut). */
const shut = <V>(value: V): Record<BusOpening, V> => ({
  'rear-door': value,
  'driver-door': value,
  bonnet: value,
});

/** The kit's input for a frame: the controls (the openings not asked for wanted shut), who is aboard, its weight now. */
function busInput(bus: Bus, controls: BusControls): BusInput {
  return heavyInput(
    { ...controls, open: { ...shut(false), ...controls.open } },
    busAboard(bus),
    busLoad(bus),
  );
}

/** One step of `seconds`: the controls in, the bus out. A frame of no time only rides its springs for none. */
export function stepBus(
  bus: Bus,
  controls: BusControls,
  seconds: number,
  world: BusWorld,
): Bus {
  return stepHeavy(
    stepping(bus.model),
    bus,
    busInput(bus, controls),
    seconds,
    world,
  );
}
