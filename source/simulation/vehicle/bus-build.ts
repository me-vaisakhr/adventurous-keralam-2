import {
  axleFigures,
  type AxleFigures,
  type FourWheelDriveSpec,
} from './kit/four-wheel-drive.js';
import type { PayloadBase } from './kit/payload.js';
import {
  BUS_BODY,
  BUS_VARIANTS,
  type BusChassis,
  type BusModel,
} from './specs/bus.js';
import { busChassis } from './specs/bus-models.js';

/**
 * A bus model's chassis read once (the private one's from the lorry's figures), its four-wheel-drive body's figures
 * and its empty base: built once a model. Its own module so the crash glue (bus-crash.ts) and the definition
 * (bus-definition.ts, which uses the crash glue) both read it without an import cycle.
 */

/** The empty bus (kg, m): the chassis and the coach body at their centres, on its wheelbase, rated as its chassis. */
function base(model: BusModel, chassis: BusChassis): PayloadBase {
  const kerb = chassis.kerb + BUS_BODY.mass;
  const mix = (own: number, body: number) =>
    (chassis.kerb * own + BUS_BODY.mass * body) / kerb;
  return {
    kerb,
    centre: {
      along: mix(chassis.centre.along, BUS_BODY.centre.along),
      height: mix(chassis.centre.height, BUS_BODY.centre.height),
    },
    wheelbase: BUS_VARIANTS[model].wheelbase,
    ratedGross: chassis.ratedGross,
  };
}

/** The four-wheel-drive body's figures for a model: its chassis under the coach body (estimated handling, record). */
function body(model: BusModel, chassis: BusChassis): FourWheelDriveSpec {
  const { wheelbase, track } = BUS_VARIANTS[model];
  const empty = base(model, chassis);
  const at = (along: number, across: number) => ({ along, across });
  return {
    kerb: empty.kerb,
    centre: empty.centre,
    wheelbase,
    track,
    wheelRadius: chassis.tyre.diameter / 2,
    wheelAt: {
      FL: at(wheelbase / 2, -track / 2),
      FR: at(wheelbase / 2, track / 2),
      RL: at(-wheelbase / 2, -track / 2),
      RR: at(-wheelbase / 2, track / 2),
    },
    tyre: chassis.tyre,
    tyreSlip: 0.12,
    twinRear: chassis.twinRear,
    unsprung: chassis.unsprung,
    springs: chassis.springs,
    springTrack: chassis.roll.springTrack,
    rollCentre: chassis.roll.centre,
    gyration: { pitch: 3.0, roll: 0.9 },
    handling: {
      cornering: { front: 6, rear: 9 },
      grip: { front: 1, rear: 1.2 },
      yawGyration: 2.9,
    },
    clutch: chassis.clutch,
    driveline: chassis.driveline,
    wheelInertia: chassis.wheelInertia,
    brakes: { ...chassis.brakes, sizedFor: chassis.ratedGross },
    flat: { below: 150, grip: 0.55, rolling: 0.03 },
    ruinedGrip: 0.7,
    bentRolling: 0.02,
    towed: { moving: 0, rolling: 0 },
    scrape: 0.6,
  };
}

/** A model's chassis, its body's figures and its empty base. */
export interface BusChassisBuild {
  chassis: BusChassis;
  spec: FourWheelDriveSpec;
  base: PayloadBase;
  figures: AxleFigures;
}

const BUILDS: Partial<Record<BusModel, BusChassisBuild>> = {};

export function busChassisBuild(model: BusModel): BusChassisBuild {
  const built = BUILDS[model];
  if (built) return built;
  const chassis = busChassis(model);
  const spec = body(model, chassis);
  const build: BusChassisBuild = {
    chassis,
    spec,
    base: base(model, chassis),
    figures: axleFigures(spec),
  };
  BUILDS[model] = build;
  return build;
}
