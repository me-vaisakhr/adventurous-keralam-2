import { crashRandom } from '../crash.js';
import { GRAVITY } from '../plants.js';
import { strike } from './ambassador-crash.js';
import { burnAmbassador } from './ambassador-fire.js';
import { frameSetup, type AmbassadorFrame } from './ambassador-frame.js';
import {
  glassEvents,
  mk4GlassAfterRoll,
  syncGlassParts,
} from './ambassador-glass.js';
import {
  AMBASSADOR_MK4_WADING as WADE,
  waterUnder,
} from './ambassador-ground.js';
import { NO_DAMAGE, damageRecord, wearWithUse } from './ambassador-parts.js';
import { stepMk4Tyres, tyresFromCrash } from './ambassador-tyres.js';
import { stepMk4Glass } from './ambassador-windows.js';
import { litresOf } from './fuel.js';
import type { VehicleDefinition, VehicleHook } from './kit/definition.js';
import {
  fourWheelBody,
  type FourWheelReport,
  type FourWheelTypes,
} from './kit/four-wheel.js';
import {
  gaugesStage,
  gearShift,
  openingsStage,
  powertrainFrame,
  powertrainShake,
  shakeStage,
  wadingStage,
  wetBrakesStage,
} from './kit/stages.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_BODY,
  AMBASSADOR_MK4_MOUNTS,
  AMBASSADOR_MK4_PARTS,
  AMBASSADOR_MK4_SEATS,
  type AmbassadorGear,
  AMBASSADOR_MK4_FOOTPRINT,
} from './specs/ambassador-mk4.js';
import { MK4_PANES } from './specs/ambassador-mk4-glass.js';
import { copyPowertrain } from './powertrain.js';
import { pushOnce } from './units.js';
import type {
  Ambassador,
  AmbassadorInput,
  AmbassadorWorld,
  Opening,
  WheelPlace,
} from './ambassador.js';

/**
 * The Ambassador Mark 4 as a definition on the vehicle kit (kit/definition.ts): the four-wheel body with its figures,
 * the shared systems it has (its powertrain, gear shift, wading, wet brakes, openings, gauges and engine shake, each
 * a kit stage), the Mark 4's own glue for the systems whose parts are its own (its tyres, parts' wear, panes, crashes
 * and fire), and one hook of its own: a hard landing's jolt on its glass. `stepAmbassador` (ambassador.ts) is the
 * kit's pipeline over this definition. Only types come from ambassador.ts (erased), so there is no import cycle with it.
 */

/** The types the Mark 4 is made of. */
export interface Mk4Types extends FourWheelTypes<AmbassadorGear> {
  vehicle: Ambassador;
  input: AmbassadorInput;
  world: AmbassadorWorld;
  setup: AmbassadorFrame;
  body: FourWheelReport;
}

export const WHEELS: readonly WheelPlace[] = [
  'front-left',
  'front-right',
  'rear-left',
  'rear-right',
];
export const OPENINGS: readonly Opening[] = [
  'door-front-left',
  'door-front-right',
  'door-rear-left',
  'door-rear-right',
  'bonnet',
  'boot',
];

/** Fast substeps a second (the clutch and tyres are stiff). */
export const FAST_STEPS = 2400;
/** Openings swing (share a second). */
const SWING = 1.6;
/** The dynamo counts as charging above this current (A). */
const CHARGING_AMPS = 0.5;
/** Below this engine oil level the pump draws air: no oil pressure, and the oil lamp lights. */
const OIL_PRESSURE_LEVEL = 0.15;
/** Rolled this far (rad) the body has gone over past its springs onto a side: the roof bears on that side's glass. */
const ROLL_TIP = 0.9;

/** Its mass (kg) with the people aboard. */
export const massOf = (seats: readonly boolean[]): number =>
  SPEC.mass + SPEC.person * seats.filter(Boolean).length;

/**
 * A hard landing racks the body's frame and jolts its glass (ambassador-glass.ts): a crazed screen falls in; past a few
 * metres a second the big panes crack or craze, the side glass less. Thrown far enough over to tip onto a side, the
 * roof's rack bears on that side's glass too.
 */
const LANDING_GLASS: VehicleHook<Mk4Types> = {
  id: 'landing-glass',
  at: 'body',
  run({ next, body }) {
    const tipped = Math.abs(next.suspension.roll) >= ROLL_TIP;
    if (body.landing <= 0 && !tipped) return;
    const before = next.damage.glass ?? NO_DAMAGE.glass;
    const glass = mk4GlassAfterRoll(
      before,
      {
        drop: body.landing,
        ...(tipped
          ? {
              side: next.suspension.roll > 0 ? (-1 as const) : (1 as const),
              speed: Math.abs(next.speed),
            }
          : {}),
      },
      crashRandom(next.crashes * 7919 + Math.round(next.odometer * 97) + 1),
    );
    if (glass !== before) {
      next.parts = syncGlassParts(next.parts, glass);
      next.damage = { ...next.damage, glass };
      for (const event of glassEvents(before, glass)) next.events.push(event);
    }
  },
};

export const AMBASSADOR_MK4_DEFINITION: VehicleDefinition<Mk4Types> = {
  id: 'ambassador-mk4',
  body: fourWheelBody<AmbassadorGear, Mk4Types>(AMBASSADOR_MK4_BODY),
  fastSteps: FAST_STEPS,
  maxFrame: 0.1,
  begin: (car) => ({
    ...car,
    power: copyPowertrain(car.power),
    tyres: {
      'front-left': { ...car.tyres['front-left'] },
      'front-right': { ...car.tyres['front-right'] },
      'rear-left': { ...car.tyres['rear-left'] },
      'rear-right': { ...car.tyres['rear-right'] },
    },
    open: { ...car.open },
    events: [],
    crash: undefined,
    suspension: { ...car.suspension, ground: { ...car.suspension.ground } },
    wheelLoads: { ...car.wheelLoads },
  }),
  mass: (input) => massOf(input.seats) + Math.max(0, input.bootLoad ?? 0),
  // What the parts leave the powertrain and the body, once a frame, with the brakes, the loads and the steering's pulls.
  setup: frameSetup,
  before: {
    // The filler cap is open as the driver left it, or because it is missing.
    power: powertrainFrame<Mk4Types>(
      ({ input, setup }) => input.capOpen || setup.body.capOpen,
    ),
    shift: gearShift<AmbassadorGear, Mk4Types>(SPEC.power.gearbox),
    wade: wadingStage<WheelPlace, Mk4Types>(WADE, {
      order: WHEELS,
      under: waterUnder,
    }),
  },
  after: {
    brakes: wetBrakesStage<Mk4Types>(WADE.drums),
    // Leaks, heat, the edges and corners that fail them, ruin and chewing driven flat, wear (ambassador-tyres.ts).
    tyres: ({ car, next, world, setup, body, total }) =>
      stepMk4Tyres(car, next, world, setup.body.wheels, body.drops, total),
    // The frame's use wears its parts and fluids: the brakes' energy, the clutch's slip, the distance, the running.
    wear: ({ car, next, body, total }) => {
      const worn = wearWithUse(next, {
        brakingFront: body.brakedFront,
        brakingRear: body.brakedRear,
        slip: next.power.slipWork,
        metres: next.odometer - car.odometer,
        seconds: total,
        running: next.power.phase === 'running',
      });
      next.parts = worn.parts;
      next.fluids = worn.fluids;
      for (const event of worn.events) pushOnce(next.events, event);
      next.damage = damageRecord(next);
    },
    openings: openingsStage<Opening, Mk4Types>(OPENINGS, SWING),
    // The windows wound or swung by hand; the rain let in through whatever stands open.
    panes: ({ next, input, world, total }) =>
      stepMk4Glass(next, input, world, total),
    // Oil pressure needs the engine running and oil in it. Its lamps and electric gauges need the battery: a dynamo
    // car without one has dead electrics.
    gauges: gaugesStage<Mk4Types>(({ next, input, setup }) => ({
      ignition: input.key !== 'off' && setup.health.battery,
      speedKmh: next.speed * 3.6,
      fuelShare: litresOf(next.power.tank.load) / SPEC.power.tank.capacity,
      coolant: next.power.coolant,
      charging: next.power.charging > CHARGING_AMPS,
      oilPressure:
        next.power.phase === 'running' &&
        next.fluids['engine-oil'] > OIL_PRESSURE_LEVEL,
      slosh: next.accel / GRAVITY,
      odometerKm: next.odometer / 1000,
    })),
    // Against walls, trees and people (ambassador-crash.ts); a blow at a wheel bursts or cuts its tyre.
    crash: ({ car, next, world, input, mass, total }) => {
      strike(next, world, input, mass, { from: car, total });
      tyresFromCrash(next);
    },
    // The fire, told what the strike broke (ambassador-fire.ts).
    fire: ({ next, beforeCrash, input, world, total }) =>
      burnAmbassador(next, (beforeCrash ?? next).parts, input, world, total),
    shake: shakeStage<Mk4Types>(AMBASSADOR_MK4_MOUNTS, powertrainShake),
  },
  hooks: [LANDING_GLASS],
  describe: {
    seats: AMBASSADOR_MK4_SEATS.length,
    wheels: WHEELS,
    tyre: 'car',
    parts: AMBASSADOR_MK4_PARTS,
    openings: OPENINGS,
    panes: MK4_PANES,
  },
  footprint: AMBASSADOR_MK4_FOOTPRINT,
};
