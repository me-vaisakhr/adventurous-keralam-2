import type { Bus, BusControls, BusWorld } from '../bus.js';
import { busChassisBuild, type BusChassisBuild } from './bus-build.js';
import { busOverturned, busStrike } from './bus-crash.js';
import type { VehicleDefinition } from './kit/definition.js';
import type { DieselHands } from './kit/diesel-engine.js';
import {
  AXLE_WHEELS,
  axleWater,
  fourWheelDriveBody,
  type AxleWheel,
  type FourWheelDriveReport,
  type FourWheelDriveSetup,
  type FourWheelDriveTypes,
} from './kit/four-wheel-drive.js';
import {
  heavyBegin,
  heavyCrashStage,
  heavyEngine,
  heavyGaugesStage,
  heavySetup,
  heavyShakeStage,
  heavyTyresStage,
} from './kit/heavy.js';
import type { Payload } from './kit/payload.js';
import { riderShift } from './kit/rider.js';
import { openingsStage, wadingStage, wetBrakesStage } from './kit/stages.js';
import {
  BUS_BODY,
  BUS_FOOTPRINT,
  BUS_OPENINGS,
  BUS_SEAT_PLACES,
  type BusChassis,
  type BusGear,
  type BusModel,
  type BusOpening,
} from './specs/bus.js';
import type { WadingSpec } from './wading.js';

/**
 * The bus as a definition on the vehicle kit, one per chassis (the KSRTC's Comet, the private 1210): the
 * four-wheel-drive body (kit/four-wheel-drive.ts) driving the rear axle on twin tyres under the coach body, the shared
 * diesel engine half (kit/diesel-engine.ts) with its chassis' six, the shared automatic clutch unless the driver works
 * the pedal, and the shared stages: `shift`, `wade`, `brakes` (wet drums), `tyres`, `gauges`, `crash` (bus-crash.ts)
 * and `shake`. As the lorry's (lorry/definition.ts), less the deck: the glue they share is the heavy kit's
 * (kit/heavy.ts). Only types come from bus.ts (erased), so there is no import cycle with it.
 */

export interface BusInput extends Omit<BusControls, 'open'>, DieselHands {
  /** Which openings are wanted open this frame (bus.ts fills in those the controls leave out, shut). */
  open: Record<BusOpening, boolean>;
  /** Its weight and where it acts with all aboard (bus.ts `busLoad`). */
  load: Payload;
}

export interface BusTypes extends FourWheelDriveTypes {
  vehicle: Bus;
  input: BusInput;
  world: BusWorld;
  setup: FourWheelDriveSetup;
  body: FourWheelDriveReport;
}

export const BUS_STEPS = 600;
export const BUS_MAX_FRAME = 0.1;
/** Its rear door leaf, driver's door and bonnet swing their whole travel in about 1.2 s (share a second; estimated). */
const SWING = 1 / 1.2;

/**
 * How deep it wades (wading.ts): its twin 9.00-20s; above about 0.3 m the axles and frame across its width; water over
 * the cab floor (`BUS_BODY.floor`, 1.0 m) as its door sills, as the lorry's sills are its cab floor; the air cleaner's
 * mouth `BUS_BODY.wading`; the drums 0.35 m (estimated, as the lorry's).
 */
function wading(chassis: BusChassis): WadingSpec {
  return {
    tyreWidth: chassis.tyre.width * 2,
    wheelRadius: chassis.tyre.diameter / 2,
    leading: 2,
    width: BUS_BODY.width,
    floor: 0.3,
    sills: BUS_BODY.floor,
    intake: BUS_BODY.wading,
    drums: 0.35,
    tyreCd: 0.9,
    bodyCd: 1.2,
    rolling: 0.03,
  };
}

function definition(
  model: BusModel,
  { chassis, spec, figures }: BusChassisBuild,
): VehicleDefinition<BusTypes> {
  const water = wading(chassis);
  // Its chassis' six, battery and tank; the cooling as the lorry's.
  const engine = heavyEngine<BusTypes>(
    {
      engine: chassis.engine,
      diesel: chassis.diesel,
      battery: chassis.battery,
      launch: 1100,
    },
    busOverturned,
  );
  return {
    id: `bus-${model}`,
    body: fourWheelDriveBody<BusTypes>(spec, engine),
    fastSteps: BUS_STEPS,
    maxFrame: BUS_MAX_FRAME,
    // The openings' state its own, as the wheels' (the openings stage writes into it).
    begin: (bus) => ({ ...heavyBegin(bus), open: { ...bus.open } }),
    mass: (input) => input.load.mass,
    setup: heavySetup<BusGear, BusTypes>(chassis, BUS_BODY.drag),
    before: {
      shift: riderShift<BusGear, BusTypes>('N'),
      wade: wadingStage<AxleWheel, BusTypes>(water, axleWater(spec)),
    },
    after: {
      brakes: wetBrakesStage<BusTypes>(water.drums),
      tyres: heavyTyresStage<BusTypes>(figures),
      gauges: heavyGaugesStage<BusTypes>(chassis.tank),
      openings: openingsStage<BusOpening, BusTypes>(BUS_OPENINGS, SWING),
      crash: heavyCrashStage<BusTypes>(busStrike),
      // Its six on rubber mounts (its chassis'), felt through the long body's floor.
      shake: heavyShakeStage<BusTypes>(chassis.mounts),
    },
    hooks: [],
    describe: {
      seats: BUS_SEAT_PLACES.length + 1,
      wheels: AXLE_WHEELS,
      tyre: 'bus',
      parts: [],
      openings: BUS_OPENINGS,
      panes: ['windscreen', 'mirror-left', 'mirror-right'],
    },
    footprint: BUS_FOOTPRINT,
  };
}

/** A model's chassis read once (bus-build.ts), its body, empty base and definition. */
export interface BusBuild extends BusChassisBuild {
  definition: VehicleDefinition<BusTypes>;
}

const BUILDS: Partial<Record<BusModel, BusBuild>> = {};

export function busBuild(model: BusModel): BusBuild {
  const built = BUILDS[model];
  if (built) return built;
  const chassisBuild = busChassisBuild(model);
  const build: BusBuild = {
    ...chassisBuild,
    definition: definition(model, chassisBuild),
  };
  BUILDS[model] = build;
  return build;
}

/** A model's definition on the kit (built once). */
export const busDefinition = (model: BusModel): VehicleDefinition<BusTypes> =>
  busBuild(model).definition;
