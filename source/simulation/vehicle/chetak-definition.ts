import { GRAVITY } from '../plants.js';
import { stepHead } from './air-cooling.js';
import { CHETAK_CRASH } from './chetak-crash.js';
import {
  engineFriction,
  engineTorque,
  fuelBurn,
  throttleOpening,
} from './engine.js';
import { tapFeeds, type Tap } from './fuel.js';
import type { VehicleDefinition, VehicleHook } from './kit/definition.js';
import {
  openingsStage,
  shakeStage,
  wadingStage,
  wetBrakesStage,
} from './kit/stages.js';
import { drownEngine, riderClutch, riderShift } from './kit/rider.js';
import { twoWheelerCrash } from './kit/two-wheeler-crash.js';
import {
  TWO_WHEELS,
  twoWheelerBody,
  twoWheelerTyres,
  twoWheelerWater,
  type TwoWheelerEngine,
  type TwoWheelerInput,
  type TwoWheelerReport,
  type TwoWheelerSetup,
  type TwoWheelerTypes,
  type TwoWheelerWheel,
  type TwoWheelerWorld,
} from './kit/two-wheeler.js';
import {
  CHETAK,
  CHETAK_BODY,
  CHETAK_CHOKE_BURN,
  CHETAK_COOLING,
  CHETAK_ENGINE,
  CHETAK_FOOTPRINT,
  CHETAK_MOUNTS,
  CHETAK_TWO_STROKE,
  CHETAK_WADING,
  type ChetakGear,
} from './specs/chetak.js';
import {
  clearFlood,
  fires,
  foulPlug,
  seizes,
  twoStrokeSmoke,
} from './two-stroke.js';
import { RPM, clamp } from './units.js';
import type { StrikeWorld } from './kit/crash.js';
import type { Obstacle } from './obstacles.js';
import type { Scooter } from '../scooter.js';

/**
 * The Bajaj Chetak as a definition on the vehicle kit (kit/definition.ts; migrations plan phase 2): the two-wheeler
 * body (kit/two-wheeler.ts) worked by its own engine half, made of the shared parts: the engine's torque, friction,
 * throttle and burn (engine.ts), the magneto and the kick (electrics.ts, kick.ts, in scooter.ts's `kickStart`), the
 * premix two-stroke (two-stroke.ts), the fan-cooled head (air-cooling.ts), the shared clutch solve and, unless the
 * rider works the lever (`manualClutch`), the shared automatic clutch (auto-clutch.ts), the fuel tap and its reserve
 * (fuel.ts). The stages it lists: `shift` (the twist grip's gear, dipping the automatic clutch through a change),
 * `wade`, `brakes` (wet drums), `tyres`, `openings` (the seat over the tank, the glovebox), `crash` (its own glue,
 * chetak-crash.ts) and `shake`. Its own hooks: the lamps off the magneto, the premix's smoke. No gauges (a speedometer
 * only: the model's dial reads the speed). `stepScooter` (scooter.ts) is the kit's pipeline over this definition. Only
 * types come from scooter.ts (erased), so there is no import cycle with it.
 */

export type ChetakOpening = 'seat' | 'glovebox';
export const CHETAK_OPENINGS: readonly ChetakOpening[] = ['seat', 'glovebox'];
export type ChetakLamp = 'ok' | 'dim' | 'blown';

/** The rider's hands and feet and who is aboard, as the kit's pipeline takes them. */
export interface ChetakInput extends TwoWheelerInput {
  /** The clutch lever 0–1 (1 fully in), the rider's own only with `manualClutch`; the twist grip's gear. */
  clutch: number;
  manualClutch: boolean;
  gear: ChetakGear;
  choke: boolean;
  tap: Tap;
  /** The magneto's cut-out pressed (it stops the engine). */
  kill: boolean;
  lights: boolean;
  open: Record<ChetakOpening, boolean>;
  /** Goods on the carrier (kg). */
  goods: number;
  /** The random source for a fouled plug's misses. */
  random: () => number;
}

export interface ChetakWorld extends TwoWheelerWorld, StrikeWorld {
  obstacles: readonly Obstacle[];
}

export interface ChetakTypes extends TwoWheelerTypes {
  vehicle: Scooter;
  input: ChetakInput;
  world: ChetakWorld;
  setup: TwoWheelerSetup;
  body: TwoWheelerReport;
}

/** Fast substeps a second. */
export const CHETAK_STEPS = 1200;
/** The longest frame stepped at once (s): a longer one is clamped to it. */
export const CHETAK_MAX_FRAME = 0.1;
/** Its seat and glovebox lid swing (share of their travel a second). */
const SWING = 2.5;
/** Just caught, it picks up to idle before it can stall (s). */
const SETTLE = 0.5;
/** A worn engine's compression holds it parked this share less. */
const COMPRESSION_WEAR = 0.6;
/** Its bent front wheel or bars pull the steering aside this much each (rad). */
const BENT_PULL = 0.03;

/** Its mass (kg), the share of it on the rear wheel and its centre's height (m), for who is aboard and the goods. */
export function chetakLoad(
  seats: readonly boolean[],
  goods: number,
): { mass: number; rearShare: number; height: number } {
  const [rider = false, pillion = false, child = false] = seats;
  const riders =
    (rider ? CHETAK.person : 0) +
    (pillion ? CHETAK.person : 0) +
    (child ? CHETAK.child : 0);
  const mass = CHETAK.mass + riders + goods;
  // The rider sits over the middle, the pillion and the carrier's goods behind, the child ahead on the floor.
  const rearMoment =
    CHETAK.mass * CHETAK.rearShare +
    (rider ? CHETAK.person * 0.55 : 0) +
    (pillion ? CHETAK.person * 0.85 : 0) +
    (child ? CHETAK.child * 0.3 : 0) +
    goods * 1.0;
  const height =
    riders > 0
      ? (CHETAK.mass * CHETAK.centre.alone + riders * 0.85 + goods * 0.8) / mass
      : (CHETAK.mass * CHETAK.centre.alone + goods * 0.8) / mass;
  return { mass, rearShare: clamp(rearMoment / mass, 0.3, 0.95), height };
}

/** The headlamp off the flywheel magneto alone (no battery): dark stopped, dim at idle, bright with the revs. */
export function chetakLight(
  lamp: ChetakLamp,
  rpm: number,
  running: boolean,
): number {
  if (lamp === 'blown' || !running) return 0;
  const volts = clamp((rpm - 800) / 3200, 0, 1) ** 1.4;
  return lamp === 'dim' ? volts * 0.45 : volts;
}

/** The automatic clutch slips it away from about this (rpm), as a rider feeding the lever out does. */
const LAUNCH_RPM = 2600;
/** Its clutch lever: the rider's, or the shared automatic clutch (kit/rider.ts `riderClutch`). */
const CLUTCH = riderClutch(CHETAK_ENGINE.idle, LAUNCH_RPM);

/**
 * Its engine half for the two-wheeler body: the cut-out and the tap, starving on its side, the throttle and choke, a
 * fouled plug's misses, its torque, friction and compression; the clutch lever (the rider's, or the automatic one);
 * a stall, a seizure; then the petrol burnt, the head's heat, the plug and a flood clearing.
 */
const CHETAK_ENGINE_HALF: TwoWheelerEngine<ChetakTypes> = {
  torque({ next, input }, dt, out) {
    const rpm = next.engineSpin * RPM;
    const fuelled = tapFeeds(input.tap, next.fuel, CHETAK.reserve);
    if (next.engine === 'running' && (input.kill || !fuelled)) {
      next.engine = 'stopped';
      next.events.push(input.kill ? 'switched-off' : 'out-of-fuel');
    }
    // On its side, the engine starves and dies.
    if (next.engine === 'running' && next.fallen) {
      next.engine = 'stopped';
      next.events.push('died-on-side');
    }
    const running = next.engine === 'running';
    const opening = throttleOpening(CHETAK_ENGINE, input.throttle, input.choke);
    const firing = fires(CHETAK_TWO_STROKE, next.plug, input.random);
    const made = running
      ? engineTorque(CHETAK_ENGINE, rpm, opening, next.wear) * firing
      : 0;
    // What the engine resists being turned with: its friction, and stopped, its compression.
    const resistance =
      engineFriction(CHETAK_ENGINE, rpm, opening) +
      (running
        ? 0
        : CHETAK.engine.compression * (1 - COMPRESSION_WEAR * next.wear));
    const ratio = CHETAK.gears[input.gear];
    out.running = running;
    out.made = made;
    out.resistance = resistance;
    out.friction = next.engineSpin > 0 ? resistance : 0;
    out.inertia = CHETAK_ENGINE.inertia;
    out.ratio = ratio;
    // The clutch lever: the rider's own, or worked for them (auto-clutch.ts); nobody on it, nobody pulls it.
    out.clutch = CLUTCH(next, input, rpm, ratio, dt);
  },
  turned({ next }, out, dt) {
    if (!out.running) return;
    next.runningFor += dt;
    if (
      next.runningFor > SETTLE &&
      next.engineSpin * RPM < CHETAK_ENGINE.stall
    ) {
      next.engine = 'stopped';
      next.events.push('stalled');
    }
    if (seizes(CHETAK_TWO_STROKE, next.mix, next.head)) {
      next.engine = 'seized';
      next.engineSpin = 0;
      next.events.push('seized');
    }
  },
  after({ next, input, world }, out, rpm, dt) {
    const watts = out.running ? Math.max(0, out.made * next.engineSpin) : 0;
    const burn = fuelBurn(CHETAK_ENGINE, watts, out.running);
    next.fuel = Math.max(
      0,
      next.fuel - burn * (input.choke ? CHETAK_CHOKE_BURN : 1) * dt,
    );
    next.head = stepHead(
      CHETAK_COOLING,
      next.head,
      watts,
      rpm,
      world.air,
      out.running,
      dt,
    );
    if (out.running)
      next.plug = foulPlug(CHETAK_TWO_STROKE, next.plug, next.mix, rpm, dt);
    next.flooded = clearFlood(CHETAK_TWO_STROKE, next.flooded, dt);
    next.stoppedFor = next.engine === 'running' ? 0 : next.stoppedFor + dt;
  },
  drowned: ({ next }) => drownEngine(next),
};

/** The headlamp off the magneto's lighting coil: brighter with the revs, dark stopped. */
const MAGNETO_LAMPS: VehicleHook<ChetakTypes> = {
  id: 'magneto-lamps',
  at: 'body',
  run({ next, input }) {
    const rpm = next.engineSpin * RPM;
    next.light = input.lights
      ? chetakLight(next.lamp, rpm, next.engine === 'running')
      : 0;
  },
};

/** The premix's blue smoke out of the silencer: always some, more worked hard, cold, choked, over-oiled, worn, fouled. */
const PREMIX_SMOKE: VehicleHook<ChetakTypes> = {
  id: 'premix-smoke',
  at: 'body',
  run({ next, input }) {
    const rpm = next.engineSpin * RPM;
    const running = next.engine === 'running';
    next.smoke = twoStrokeSmoke(
      CHETAK_TWO_STROKE,
      next,
      running,
      running ? (input.throttle * rpm) / CHETAK.engine.redline : 0,
      input.choke,
    );
  },
};

export const CHETAK_DEFINITION: VehicleDefinition<ChetakTypes> = {
  id: 'chetak',
  body: twoWheelerBody<ChetakTypes>(CHETAK_BODY, CHETAK_ENGINE_HALF),
  fastSteps: CHETAK_STEPS,
  maxFrame: CHETAK_MAX_FRAME,
  begin: (scooter) => ({
    ...scooter,
    turned: { ...scooter.turned },
    tyres: {
      front: { ...scooter.tyres.front },
      rear: { ...scooter.tyres.rear },
    },
    corners: {
      front: { ...scooter.corners.front },
      rear: { ...scooter.corners.rear },
    },
    auto: { ...scooter.auto },
    open: { ...scooter.open },
    events: [],
    crash: undefined,
  }),
  mass: (input) => chetakLoad(input.seats, input.goods).mass,
  setup: (scooter, input) => {
    const { rearShare, height } = chetakLoad(input.seats, input.goods);
    // A front wheel or a handlebar bent in a crash pulls it aside.
    const pull =
      (scooter.broken.includes('wheel-front') ? BENT_PULL : 0) +
      (scooter.broken.includes('handlebar') ? BENT_PULL : 0);
    return { rearShare, height, pull, leanOffset: 0 };
  },
  before: {
    // The twist grip's gear (the rider's hand): a change with the automatic clutch dips it through the change.
    shift: riderShift<ChetakGear, ChetakTypes>('N'),
    wade: wadingStage<TwoWheelerWheel, ChetakTypes>(
      CHETAK_WADING,
      twoWheelerWater(CHETAK_BODY),
    ),
  },
  after: {
    brakes: wetBrakesStage<ChetakTypes>(CHETAK_WADING.drums),
    tyres: twoWheelerTyres<ChetakTypes>(CHETAK_BODY.tyre, 25, 3),
    openings: openingsStage<ChetakOpening, ChetakTypes>(CHETAK_OPENINGS, SWING),
    crash: twoWheelerCrash<ChetakTypes>(CHETAK_CRASH),
    shake: shakeStage<ChetakTypes>(CHETAK_MOUNTS, (scooter) => ({
      phase: scooter.engine,
      rpm: scooter.engineSpin * RPM,
      stoppedFor: scooter.stoppedFor,
    })),
  },
  hooks: [MAGNETO_LAMPS, PREMIX_SMOKE],
  describe: {
    seats: 3,
    wheels: TWO_WHEELS,
    tyre: 'scooter',
    parts: [],
    openings: CHETAK_OPENINGS,
    panes: [],
  },
  footprint: CHETAK_FOOTPRINT,
};

/** Its weight on each wheel standing (N). */
export function chetakWheelLoads(
  seats: readonly boolean[],
  goods: number,
): Record<TwoWheelerWheel, number> {
  const { mass, rearShare } = chetakLoad(seats, goods);
  const weight = mass * GRAVITY;
  return { front: weight * (1 - rearShare), rear: weight * rearShare };
}
