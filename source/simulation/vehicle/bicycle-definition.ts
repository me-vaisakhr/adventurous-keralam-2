import type { ContactBody } from '../contact/world.js';
import { TYRE_SIZES } from '../tyre.js';
import { bearingWear, WHEEL_KINDS } from '../wheel.js';
import {
  BICYCLE_STRIKE,
  bicycleCrashBody,
  bicycleCrashSeats,
} from './bicycle-crash.js';
import {
  BICYCLE_WHEELS,
  bicycleBody,
  bicycleWater,
  type BicycleBodyInput,
  type BicycleBodyWorld,
  type BicyclePedals,
  type BicycleReport,
  type BicycleSetup,
  type BicycleTypes,
  type BicycleWheel,
} from './kit/bicycle.js';
import { strikeObstacles } from './kit/crash.js';
import type { VehicleDefinition, VehicleHook } from './kit/definition.js';
import { leakingTyres, wadingStage, wetBrakesStage } from './kit/stages.js';
import { spillAboard } from './kit/two-wheeler-crash.js';
import type { Obstacle } from './obstacles.js';
import {
  roadsterCentre,
  roadsterLoads,
  roadsterMass,
  type Passenger,
} from './roadster-load.js';
import {
  DEVELOPMENT,
  ROADSTER,
  ROADSTER_BODY,
  ROADSTER_FLAT,
  ROADSTER_FOOTPRINT,
  ROADSTER_WADING,
} from './specs/roadster.js';
import type { Bicycle } from '../bicycle.js';

/**
 * The roadster bicycle as a definition on the vehicle kit (kit/definition.ts; migrations plan phase 6): the bicycle
 * body (kit/bicycle.ts) worked by its rider's pedalling, its "engine half" (`ROADSTER_PEDALS`: the push through the
 * chain, seated or standing on the pedals, the rider getting off to push up a climb too steep, a worn chain skipping
 * and snapping; the dynamo's drag on the tyre and a rim out of true rubbing its blocks; the chain's, oil's and hub
 * bearings' wear, a flat tyre denting its rim, a loose cotter knocking until the crank comes off). The stages it lists:
 * `wade` (the shared wading), `brakes` (the shared wet brakes: its rims), `crash` (those on it spilt when it goes down,
 * the shared fall glue; the world's walls, trees and people struck, the kit's strike). Its own hooks: its tyres leaking
 * before it rolls (the shared `leakingTyres`, ruined ridden flat), the chain rusting wet and unoiled, the hire clock, the
 * dynamo lamp. No engine, gearbox, gauges or shake. `stepBicycle` (bicycle.ts) is the kit's pipeline over this
 * definition. Only types come from bicycle.ts (erased), so there is no import cycle with it.
 */

/** The rider's hands and feet and what it carries, as the kit's pipeline takes them. */
export interface RoadsterInput extends BicycleBodyInput {
  /** The dynamo on the tyre; the hire clock running. */
  dynamo: boolean;
  hiring: boolean;
  /** On the carrier (kg), and who else rides. */
  load: number;
  passenger: Passenger;
  /** The random source for a worn chain's skips and snaps. */
  random: () => number;
}

export interface RoadsterWorld extends BicycleBodyWorld {
  /** What it can run into (the world's walls, trees, posts and people); none when left out. */
  obstacles?: readonly Obstacle[];
  /** Its body in a contact world (contact/world.ts): Rapier resolves its knocks; by its circles when absent. */
  contact?: ContactBody | undefined;
}

export interface RoadsterTypes extends BicycleTypes {
  vehicle: Bicycle;
  input: RoadsterInput;
  world: RoadsterWorld;
  setup: BicycleSetup;
  body: BicycleReport;
}

/** The longest frame stepped at once: any (the roadster's step is one step of the whole frame; its callers substep it). */
export const ROADSTER_MAX_FRAME = Number.POSITIVE_INFINITY;
/** A bent fork pulls the bars aside this much (rad). */
const BENT_PULL = 0.04;
/** Ridden flat faster than this (m/s) a tyre is ruined (walked beside it, it is not). */
const RUIN_FROM = 2;
/** Its people come off in a fall only faster than this (m/s). */
const SPILL_ABOVE = 0.5;
/** Pulling away hard (pedalled at least this pace, turns a minute, while slower than `share` of the speed that pace
 * makes) the rider stands on the pedals to get it going. */
const LAUNCH = { cadence: 60, share: 0.4 } as const;

const ridden = (input: Pick<RoadsterInput, 'riding'>) =>
  input.riding === 'ridden' || input.riding === 'half-pedal';

/** The lamp's brightness 0–1 at `speed`: the dynamo's voltage rises with speed; a filament glows by about its cube. */
export const roadsterLamp = (speed: number): number =>
  Math.min(1, Math.max(0, speed) / ROADSTER.dynamo.full) ** 3;

/** The force (N) the dynamo drags at `speed`, lit. */
export function roadsterDynamoDrag(speed: number): number {
  if (speed < 0.3) return 0;
  const watts =
    (ROADSTER.dynamo.watts * roadsterLamp(speed) ** (1 / 3)) /
    ROADSTER.dynamo.efficiency;
  return watts / speed;
}

/** Whether a rim rubs its brake blocks as it turns. */
export const rimRubs = (
  bike: Pick<Bicycle, 'runout'>,
  wheel: BicycleWheel,
): boolean => bike.runout[wheel] > ROADSTER.spoke.rubs;

/**
 * The rider and drivetrain: the rider's push at the rear wheel if the chain carries it (their power, the most torque
 * seated and standing, a child's share), its efficiency rusty; what drags on its wheels; its wear.
 */
const ROADSTER_PEDALS: BicyclePedals<RoadsterTypes> = {
  standCrank({ next, input }) {
    const drive =
      next.standDown &&
      !next.fallen &&
      ridden(input) &&
      next.chainOn &&
      !next.chainBroken &&
      !next.crankOff &&
      input.cadence > 0;
    return drive ? (input.cadence / 60) * 2 * Math.PI : 0;
  },
  pedal({ car, next, input, total }, resist, out) {
    const isRidden = ridden(input);
    const child = input.riding === 'half-pedal';
    const power =
      ROADSTER.rider.power *
      (child ? ROADSTER.child.share : 1) *
      (isRidden ? 1 : 0);
    const ratio = ROADSTER.sprocket / ROADSTER.chainwheel;
    const efficiency =
      ROADSTER.efficiency.clean +
      (ROADSTER.efficiency.rusty - ROADSTER.efficiency.clean) * next.rust;
    const target = (input.cadence / 60) * DEVELOPMENT;
    const seatedForce =
      (ROADSTER.rider.seated * (child ? ROADSTER.child.share : 1) * ratio) /
      ROADSTER.wheelRadius;
    const standingForce =
      (ROADSTER.rider.standing * (child ? ROADSTER.child.share : 1) * ratio) /
      ROADSTER.wheelRadius;
    const pedalling =
      isRidden &&
      input.cadence > 0 &&
      next.chainOn &&
      !next.chainBroken &&
      !next.crankOff &&
      next.speed <= target + 0.05;
    // Up on the pedals up a climb the seat cannot manage, or pulling away hard.
    const launching =
      input.cadence >= LAUNCH.cadence && next.speed < target * LAUNCH.share;
    next.standing =
      pedalling && (resist > seatedForce * efficiency * 0.95 || launching);
    const most = next.standing ? standingForce : seatedForce;
    let push = pedalling
      ? Math.min(most, power / Math.max(0.6, next.speed)) * efficiency
      : 0;
    // Too steep to pedal from a crawl: the rider gets off and pushes.
    // Once off and pushing, they stay off until the road eases.
    next.tooSteep =
      isRidden &&
      input.cadence > 0 &&
      (car.tooSteep || next.speed < 0.8) &&
      standingForce * efficiency < resist;
    // A worn chain skips over the sprocket's teeth when it is pushed hard.
    if (
      pedalling &&
      next.chainWear > 0.75 &&
      push > seatedForce * 0.7 &&
      input.random() < 2 * total
    ) {
      push = 0;
      next.events.push('skip');
    }
    // A worn-out chain stood on hard snaps at a link: the rider's foot drops through and it goes slack.
    if (
      pedalling &&
      next.chainWear > 0.9 &&
      next.standing &&
      input.random() < 0.3 * total
    ) {
      push = 0;
      next.chainBroken = true;
      next.events.push('snap');
    }
    out.push = push;
    out.pedalling = pedalling;
  },
  drag({ next, input }, friction) {
    let dragged = friction;
    if (input.dynamo) dragged += roadsterDynamoDrag(next.speed);
    for (const wheel of BICYCLE_WHEELS)
      if (rimRubs(next, wheel) && next.speed > 0.1)
        dragged += 6 + 400 * next.runout[wheel];
    return dragged;
  },
  after({ next, setup }, { metres, turned, pedalling, ground }) {
    // Wear: the chain stretches with distance, faster rusty and on laterite and mud; oil goes; bearings wear.
    const dusty = ground === 'laterite' ? 2 : ground === 'mud' ? 2.5 : 1;
    next.chainWear = Math.min(
      1,
      next.chainWear +
        (Math.abs(metres) * dusty * (1 + 2 * next.rust)) /
          (ROADSTER.chainLife * 1000),
    );
    next.oil = Math.max(0, next.oil - Math.abs(metres) / 300_000);
    for (const wheel of BICYCLE_WHEELS)
      next.bearings[wheel] = bearingWear(
        next.bearings[wheel],
        Math.abs(metres),
        setup.loads[wheel],
        ground,
        true,
        WHEEL_KINDS.bicycle,
      );
    // On a flat tyre the rim takes the road and dents.
    for (const wheel of BICYCLE_WHEELS)
      if (next.tyres[wheel].kPa < ROADSTER_FLAT && Math.abs(metres) > 0) {
        next.runout[wheel] = Math.min(
          0.02,
          next.runout[wheel] + Math.abs(metres) * 1e-5,
        );
        // The rim knocks on the road about every metre.
        if (
          Math.floor(next.odometer) >
          Math.floor(next.odometer - Math.abs(metres))
        )
          next.events.push(`rim:${wheel}`);
      }
    // A loose cotter pin knocks every turn, and after a while lets the crank off.
    if (next.cotterLoose !== undefined && !next.crankOff) {
      next.cotterLoose += Math.abs(metres);
      if (turned > 0 && pedalling) next.events.push('knock');
      if (next.cotterLoose > ROADSTER.cotterOff) {
        next.crankOff = true;
        next.events.push('crank-off');
      }
    }
    if ((rimRubs(next, 'front') || rimRubs(next, 'rear')) && turned > 0)
      next.events.push('rub');
  },
};

/** Its tyres leak by their holes before it rolls; ridden flat they are ruined (the shared `leakingTyres`). */
const LEAKING_TYRES: VehicleHook<RoadsterTypes> = {
  id: 'tyres',
  at: 'setup',
  run: leakingTyres<BicycleWheel, RoadsterTypes>(
    BICYCLE_WHEELS,
    TYRE_SIZES.bicycle,
    ROADSTER_FLAT,
    RUIN_FROM,
  ),
};

/** Wet and unoiled the chain rusts. */
const CHAIN_RUST: VehicleHook<RoadsterTypes> = {
  id: 'chain-rust',
  at: 'setup',
  run({ next, world, total }) {
    next.rust = Math.min(
      1,
      next.rust + (world.wetness * (1 - next.oil) * total) / ROADSTER.rustsIn,
    );
  },
};

/** Hired from the cycle shop, the clock runs. */
const HIRE: VehicleHook<RoadsterTypes> = {
  id: 'hire',
  at: 'setup',
  run({ next, input, total }) {
    if (input.hiring) next.hired += total;
  },
};

/** The dynamo on the tyre lights the lamp by the speed (dark stood still). */
const DYNAMO_LAMP: VehicleHook<RoadsterTypes> = {
  id: 'dynamo-lamp',
  at: 'end',
  run({ next, input }) {
    next.lamp = input.dynamo ? roadsterLamp(next.speed) : 0;
  },
};

export const ROADSTER_DEFINITION: VehicleDefinition<RoadsterTypes> = {
  id: 'roadster',
  body: bicycleBody<RoadsterTypes>(ROADSTER_BODY, ROADSTER_PEDALS),
  // One step of the whole frame (a frame of any length is one step: the step's own callers substep it).
  fastSteps: 0,
  maxFrame: ROADSTER_MAX_FRAME,
  begin: (bike) => ({
    ...bike,
    tyres: { front: { ...bike.tyres.front }, rear: { ...bike.tyres.rear } },
    spokes: { ...bike.spokes },
    runout: { ...bike.runout },
    rodSlack: { ...bike.rodSlack },
    blocks: { ...bike.blocks },
    bearings: { ...bike.bearings },
    crash: undefined,
    events: [],
    clicks: 0,
  }),
  mass: (input) => roadsterMass(input, input.riding),
  setup: (bike, input) => ({
    loads: roadsterLoads(input, input.riding),
    height: roadsterCentre(input.riding),
    pull: bike.forkBent ? BENT_PULL : 0,
    leanOffset: input.riding === 'half-pedal' ? ROADSTER.child.lean : 0,
  }),
  before: {
    wade: wadingStage<BicycleWheel, RoadsterTypes>(
      ROADSTER_WADING,
      bicycleWater(ROADSTER_BODY),
    ),
  },
  after: {
    brakes: wetBrakesStage<RoadsterTypes>(ROADSTER_WADING.drums),
    // Down with its people on it they come off onto the road, hurt by how fast it was going; then what it runs into
    // (through the contact world when it has one).
    crash({ car, next, input, world, total }) {
      if (next.events.includes('fall'))
        spillAboard(
          next,
          () => bicycleCrashBody(next, input.riding),
          bicycleCrashSeats(next, input.riding),
          car.speed,
          next.lean > 0 ? -1 : 1,
          SPILL_ABOVE,
        );
      if (world.obstacles)
        strikeObstacles(BICYCLE_STRIKE, next, world.obstacles, input.riding, {
          contact: world.contact,
          from: car,
          total,
        });
    },
  },
  hooks: [LEAKING_TYRES, CHAIN_RUST, HIRE, DYNAMO_LAMP],
  describe: {
    seats: 2,
    wheels: BICYCLE_WHEELS,
    tyre: 'bicycle',
    parts: [],
    openings: [],
    panes: [],
  },
  footprint: ROADSTER_FOOTPRINT,
};
