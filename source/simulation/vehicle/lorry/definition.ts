import type { VehicleDefinition, VehicleHook } from '../kit/definition.js';
import type { DieselHands } from '../kit/diesel-engine.js';
import {
  AXLE_WHEELS,
  axleFigures,
  axleWater,
  fourWheelDriveBody,
  type AxleWheel,
  type FourWheelDriveReport,
  type FourWheelDriveSetup,
  type FourWheelDriveTypes,
} from '../kit/four-wheel-drive.js';
import {
  heavyBegin,
  heavyCrashStage,
  heavyEngine,
  heavyGaugesStage,
  heavyRatio,
  heavySetup,
  heavyShakeStage,
  heavyTyresStage,
} from '../kit/heavy.js';
import type { Payload } from '../kit/payload.js';
import { riderShift } from '../kit/rider.js';
import { wadingStage, wetBrakesStage } from '../kit/stages.js';
import {
  LORRY_1210SE,
  LORRY_BODY,
  LORRY_FOOTPRINT,
  LORRY_WADING,
} from '../specs/lorry-1210se.js';
import {
  TATA_1210,
  TATA_1210_DIESEL,
  TATA_1210_ENGINE,
  TATA_1210_MOUNTS,
  type Tata1210Gear,
} from '../specs/tata-1210.js';
import { clamp } from '../units.js';
import { lorryOverturned, lorryStrike } from './crash.js';
import type { Lorry, LorryControls, LorryWorld } from './lorry.js';

/**
 * The 1210 SE lorry as a definition on the vehicle kit: the four-wheel-drive body (kit/four-wheel-drive.ts) driving
 * the rear axle on twin tyres, the shared diesel engine half (kit/diesel-engine.ts) with the 1210's six, the shared
 * automatic clutch unless the driver works the pedal, and the shared stages: `shift`, `wade`, `brakes` (wet drums),
 * `tyres`, `gauges`, `crash` (lorry/crash.ts) and `shake`. Its own hook: `soak`, an uncovered load taking up how wet
 * the world is (`world.wetness`, which lingers after rain; the load's weight grows). The glue it shares with the bus is
 * the heavy kit's (kit/heavy.ts). Only types come from lorry.ts (erased), so there is no import cycle with it.
 */

export interface LorryInput extends LorryControls, DieselHands {
  /** Its weight and where it acts with all it carries (lorry.ts `lorryPayload`). */
  load: Payload;
}

export interface LorryTypes extends FourWheelDriveTypes {
  vehicle: Lorry;
  input: LorryInput;
  world: LorryWorld;
  setup: FourWheelDriveSetup;
  body: FourWheelDriveReport;
}

export const LORRY_STEPS = 600;
export const LORRY_MAX_FRAME = 0.1;

/** An uncovered load soaks up rain over about 10 minutes and dries over about an hour (rounded). */
const SOAKS_IN = 1 / 600;
const DRIES_IN = 1 / 3600;
const FIGURES = axleFigures(LORRY_BODY);

/** The overall ratio, engine turns per wheel turn, through the gearbox and the rear axle (0 in neutral). */
export const lorryRatio = (gear: Tata1210Gear): number =>
  heavyRatio(TATA_1210, gear);

// The 1210's six, battery and tank; the cooling as the jeep's, its heat per watt scaled for a bigger radiator.
const ENGINE = heavyEngine<LorryTypes>(
  {
    engine: TATA_1210_ENGINE,
    diesel: TATA_1210_DIESEL,
    battery: TATA_1210.battery,
    launch: 1000,
  },
  lorryOverturned,
);

/**
 * Uncovered, a load soaks up toward how wet the world is (`world.wetness`, which lingers after rain, not the rain
 * itself): heavier. Covered, or already wetter than the world, it dries slowly.
 */
const SOAK: VehicleHook<LorryTypes> = {
  id: 'soak',
  at: 'end',
  run({ next, world, total }) {
    const wetting = !next.tarpaulin && world.wetness > next.soak;
    const rate = wetting ? SOAKS_IN : DRIES_IN;
    const toward = wetting ? world.wetness : 0;
    next.soak = clamp(
      next.soak + (toward - next.soak) * Math.min(1, rate * total),
      0,
      1,
    );
  },
};

export const LORRY_DEFINITION: VehicleDefinition<LorryTypes> = {
  id: 'lorry-1210se',
  body: fourWheelDriveBody<LorryTypes>(LORRY_BODY, ENGINE),
  fastSteps: LORRY_STEPS,
  maxFrame: LORRY_MAX_FRAME,
  begin: heavyBegin,
  mass: (input) => input.load.mass,
  setup: heavySetup<Tata1210Gear, LorryTypes>(TATA_1210, LORRY_1210SE.drag),
  before: {
    shift: riderShift<Tata1210Gear, LorryTypes>('N'),
    wade: wadingStage<AxleWheel, LorryTypes>(
      LORRY_WADING,
      axleWater(LORRY_BODY),
    ),
  },
  after: {
    brakes: wetBrakesStage<LorryTypes>(LORRY_WADING.drums),
    tyres: heavyTyresStage<LorryTypes>(FIGURES),
    gauges: heavyGaugesStage<LorryTypes>(TATA_1210.tank),
    crash: heavyCrashStage<LorryTypes>(lorryStrike),
    shake: heavyShakeStage<LorryTypes>(TATA_1210_MOUNTS),
  },
  hooks: [SOAK],
  describe: {
    seats: LORRY_1210SE.seats.length,
    wheels: AXLE_WHEELS,
    tyre: 'bus',
    parts: [],
    // Open doorways: the cab has no doors to open (the user's choice).
    openings: ['bonnet', 'side-left', 'side-right', 'tailgate'],
    panes: [
      'windscreen-left',
      'windscreen-right',
      'mirror-left',
      'mirror-right',
    ],
  },
  footprint: LORRY_FOOTPRINT,
};
