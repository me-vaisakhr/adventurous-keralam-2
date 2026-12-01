import { GRAVITY } from '../plants.js';
import { stepHead } from './air-cooling.js';
import { autoOverturned, autoStrike } from './autorickshaw-crash.js';
import {
  engineFriction,
  engineTorque,
  fuelBurn,
  throttleOpening,
} from './engine.js';
import { tapFeeds, type Tap } from './fuel.js';
import type {
  StageAfter,
  VehicleDefinition,
  VehicleHook,
} from './kit/definition.js';
import { drownEngine, riderClutch, riderShift } from './kit/rider.js';
import {
  leakingTyres,
  shakeStage,
  wadingStage,
  wetBrakesStage,
} from './kit/stages.js';
import {
  THREE_WHEELS,
  threeWheelBody,
  threeWheelLoads,
  threeWheelTipThreshold,
  threeWheelWater,
  type ThreeWheelEngine,
  type ThreeWheelInput,
  type ThreeWheelReport,
  type ThreeWheelSetup,
  type ThreeWheelTypes,
  type ThreeWheelWheel,
  type ThreeWheelWorld,
} from './kit/three-wheel.js';
import type { StrikeWorld } from './kit/crash.js';
import type { Obstacle } from './obstacles.js';
import {
  AUTO,
  AUTO_BODY,
  AUTO_CHOKE_BURN,
  AUTO_COOLING,
  AUTO_ENGINE,
  AUTO_FOOTPRINT,
  AUTO_MOUNTS,
  AUTO_TWO_STROKE,
  AUTO_WADING,
  type AutoGear,
} from './specs/autorickshaw.js';
import {
  clearFlood,
  fires,
  foulPlug,
  seizes,
  twoStrokeSmoke,
} from './two-stroke.js';
import { RPM, clamp } from './units.js';
import type { Autorickshaw } from '../autorickshaw.js';

/**
 * The Bajaj autorickshaw as a definition on the vehicle kit (kit/definition.ts; migrations plan phase 4): the
 * three-wheel body (kit/three-wheel.ts) worked by its own engine half, made of the shared parts: the engine's torque,
 * friction, throttle and burn (engine.ts), the magneto and the pull start (electrics.ts, kick.ts, in autorickshaw.ts's
 * `pullStart`), the premix two-stroke (two-stroke.ts), the fan-cooled head (air-cooling.ts), the shared clutch solve
 * and, unless the driver works the lever (`manualClutch`), the shared automatic clutch (kit/rider.ts), the fuel tap and
 * its reserve (fuel.ts). The stages it lists: `shift` (the twist grip's or the reverse lever's gear, dipping the
 * automatic clutch through a change), `wade`, `brakes` (wet drums), `tyres` (ruined driven under 25 kPa), `openings`
 * (its curtain and engine cover, its own), `crash` (its own glue, autorickshaw-crash.ts) and `shake`. Its own hooks:
 * the headlamp off the battery and magneto, the premix's smoke, the rain sheets (each side rolled down, tied halfway or
 * up, a passenger holding one's edge aside to peek out; how much rain they let into the cabin). No gauges (a
 * speedometer and the fare meter: the model's, read from the speed). `stepAutorickshaw` (autorickshaw.ts) is the kit's
 * pipeline over this definition. Only types come from autorickshaw.ts (erased), so there is no import cycle with it.
 */

export type AutoWheel = ThreeWheelWheel;
export type HeadLamp = 'ok' | 'dim' | 'flicker' | 'blown';
export type SheetSide = 'left' | 'right';
export const SHEET_SIDES: readonly SheetSide[] = ['left', 'right'];
/** A rain sheet: how far down (0 rolled up – 1 down), and how far a passenger holds its front edge aside (0–1). */
export interface RainSheet {
  down: number;
  peek: number;
}

/** The driver's hands and feet and who is aboard, as the kit's pipeline takes them. */
export interface AutoInput extends ThreeWheelInput {
  /** The clutch lever 0–1 (1 fully in), the driver's own only with `manualClutch`; the grip's or reverse lever's gear. */
  clutch: number;
  manualClutch: boolean;
  gear: AutoGear;
  choke: boolean;
  tap: Tap;
  /** The magneto's cut-out pressed (it stops the engine). */
  kill: boolean;
  lights: boolean;
  /** The old right-side curtain wanted down; the engine cover wanted open. */
  curtain: boolean;
  engineCover: boolean;
  /** Each rain sheet wanted down this far (0, 0.5 tied halfway, 1); a passenger peeking round it. */
  sheets: Record<SheetSide, number>;
  peek: Record<SheetSide, boolean>;
  /** Passengers 0–3 on the back bench, luggage (kg). */
  passengers: number;
  luggage: number;
  /** The random source for a fouled plug's misses and the lamp going as it tips over. */
  random: () => number;
}

export interface AutoWorld extends ThreeWheelWorld, StrikeWorld {
  obstacles: readonly Obstacle[];
}

export interface AutoTypes extends ThreeWheelTypes {
  vehicle: Autorickshaw;
  input: AutoInput;
  world: AutoWorld;
  setup: ThreeWheelSetup;
  body: ThreeWheelReport;
}

/** Fast substeps a second. */
export const AUTO_STEPS = 2400;
/** The longest frame stepped at once (s): a longer one is clamped to it. */
export const AUTO_MAX_FRAME = 0.1;
/** Just caught, it picks up to idle before it can stall (s). */
const SETTLE = 0.5;
/** Its bent front wheel or bars pull the steering aside this much each (rad); a bent bar gets this share of its lock. */
const BENT_PULL = 0.04;
const BENT_LOCK = 0.5;
/** The curtain and the engine cover go toward where they are wanted at these rates (a second). */
const SWING = { curtain: 2, cover: 3 } as const;
/**
 * The rain sheets: each rolled down or up by hand in about a second; held aside to peek in about a third, once it is
 * down past this; held aside, half its opening is open to the rain.
 */
const SHEET = { roll: 1, peek: 3, peekFrom: 0.3, peekOpens: 0.5 } as const;
/** The automatic clutch slips it away from about this (rpm), as a driver feeding the lever out does. */
const LAUNCH_RPM = 2400;
/** Its clutch lever: the driver's, or the shared automatic clutch (kit/rider.ts `riderClutch`). */
const CLUTCH = riderClutch(AUTO_ENGINE.idle, LAUNCH_RPM);

/**
 * Its weight (kg), the share on the rear wheels and its centre's height (m), for the driver, passengers 0–3 on the
 * back bench and luggage (kg): passengers sit high over the rear.
 */
export function autoLoadOf(
  driverAboard: boolean,
  passengers: number,
  luggage: number,
): { mass: number; rearShare: number; height: number } {
  const driver = driverAboard ? AUTO.person : 0;
  const back = passengers * AUTO.person + luggage;
  const mass = AUTO.mass + driver + back;
  // The driver sits about 0.35 of the way back from the front wheel; the bench and the luggage over the rear axle.
  const rear = AUTO.mass * AUTO.rearShare + driver * 0.35 + back * 0.85;
  const height = (AUTO.mass * AUTO.centreHeight + (driver + back) * 0.8) / mass;
  return { mass, rearShare: rear / mass, height };
}

/** Each wheel's standing load (N) for who is aboard. */
export function autoWheelLoads(
  driverAboard: boolean,
  passengers: number,
  luggage: number,
): Record<AutoWheel, number> {
  const { mass, rearShare } = autoLoadOf(driverAboard, passengers, luggage);
  return threeWheelLoads(mass * GRAVITY, rearShare);
}

/**
 * The headlamp's brightness 0–1. The battery under the driver's seat keeps it at a steady glow, engine running or not;
 * the flywheel magneto's charge brightens it as the revs rise (rounded, unverified). A flat battery leaves only the
 * magneto: dark at a standstill, dim at idle. A loose wire (`flicker`) flickers it with `t`.
 */
export function autoLampLight(
  lamp: HeadLamp,
  rpm: number,
  running: boolean,
  t = 0,
  battery = true,
): number {
  if (lamp === 'blown') return 0;
  const volts = running ? clamp((rpm - 700) / 2600, 0, 1) : 0;
  const charged = battery ? 0.62 + 0.38 * volts ** 1.2 : volts ** 1.6;
  if (lamp === 'dim') return charged * 0.45;
  if (lamp === 'flicker') return charged * (Math.sin(t * 37) > 0.2 ? 1 : 0.1);
  return charged;
}

/**
 * The exhaust's smoke 0–1 (two-stroke.ts): a two-stroke burns its oil, so some always; more worked hard, cold or
 * choked, over-oiled, worn, or with a fouled plug.
 */
export function autoExhaust(
  auto: Pick<Autorickshaw, 'mix' | 'wear' | 'plug' | 'head' | 'engine'>,
  load: number,
  choke: boolean,
): number {
  return twoStrokeSmoke(
    AUTO_TWO_STROKE,
    auto,
    auto.engine === 'running',
    load,
    choke,
  );
}

/**
 * How much of the rain reaches the back bench (0 every sheet down – 1 none): each side's opening by how far its sheet
 * is down, less what a peeking passenger holds aside.
 */
export function rainIn(sheets: Readonly<Record<SheetSide, RainSheet>>): number {
  let open = 0;
  for (const side of SHEET_SIDES) {
    const { down, peek } = sheets[side];
    open += 1 - clamp(down, 0, 1) * (1 - SHEET.peekOpens * clamp(peek, 0, 1));
  }
  return open / SHEET_SIDES.length;
}

/**
 * Its engine half for the three-wheel body: the cut-out and the tap, the throttle and choke, a fouled plug's misses,
 * its torque (none on its side) and friction; the gear and the clutch lever (the driver's, or the automatic one); a
 * stall, a seizure; then the petrol burnt, the head's heat, the plug and a flood clearing; going over, its own crash.
 */
const AUTO_ENGINE_HALF: ThreeWheelEngine<AutoTypes> = {
  torque({ next, input }, dt, out) {
    const rpm = next.engineSpin * RPM;
    const fuelled = tapFeeds(input.tap, next.fuel, AUTO.reserve);
    if (next.engine === 'running' && (input.kill || !fuelled)) {
      next.engine = 'stopped';
      next.events.push(input.kill ? 'switched-off' : 'out-of-fuel');
    }
    const running = next.engine === 'running';
    // The throttle grip on top of the idle opening; the choke a fast idle; a fouled plug misfires.
    const opening = throttleOpening(AUTO_ENGINE, input.throttle, input.choke);
    const firing = fires(AUTO_TWO_STROKE, next.plug, input.random);
    const made = running
      ? engineTorque(AUTO_ENGINE, rpm, opening, next.wear) *
        firing *
        (next.tipped ? 0 : 1)
      : 0;
    const friction =
      next.engineSpin > 0 ? engineFriction(AUTO_ENGINE, rpm, opening) : 0;
    const ratio = AUTO.gears[input.gear] * AUTO.final;
    out.running = running;
    out.made = made;
    out.friction = friction;
    out.resistance = friction;
    out.inertia = AUTO_ENGINE.inertia;
    out.ratio = ratio;
    // The clutch lever: the driver's own, or worked for them (auto-clutch.ts).
    out.clutch = CLUTCH(next, input, rpm, ratio, dt);
  },
  turned({ next }, out, dt) {
    if (!out.running) return;
    next.runningFor += dt;
    if (next.runningFor > SETTLE && next.engineSpin * RPM < AUTO_ENGINE.stall) {
      next.engine = 'stopped';
      next.events.push('stalled');
    }
    // Starved of oil and worked hot, it seizes.
    if (seizes(AUTO_TWO_STROKE, next.mix, next.head)) {
      next.engine = 'seized';
      next.engineSpin = 0;
      next.events.push('seized');
    }
  },
  after({ next, input, world }, out, rpm, dt) {
    const watts = out.running ? Math.max(0, out.made * next.engineSpin) : 0;
    const burn = fuelBurn(AUTO_ENGINE, watts, out.running);
    next.fuel = Math.max(
      0,
      next.fuel - burn * (input.choke ? AUTO_CHOKE_BURN : 1) * dt,
    );
    // An air-cooled head: its fan cools it with the revs; working hard heats it.
    next.head = stepHead(
      AUTO_COOLING,
      next.head,
      watts,
      rpm,
      world.air,
      out.running,
      dt,
    );
    // An oily mixture and long idling foul the plug; a fast run burns it clean.
    if (out.running)
      next.plug = foulPlug(AUTO_TWO_STROKE, next.plug, next.mix, rpm, dt);
    next.flooded = clearFlood(AUTO_TWO_STROKE, next.flooded, dt);
    next.stoppedFor = next.engine === 'running' ? 0 : next.stoppedFor + dt;
  },
  drowned: ({ next }) => drownEngine(next),
  overturned: ({ next, input }, falls) =>
    autoOverturned(next, falls, input.random),
};

/** The headlamp off the battery under the driver's seat, brighter with the magneto's charge. */
const LAMPS: VehicleHook<AutoTypes> = {
  id: 'battery-lamps',
  at: 'body',
  run({ next, input }) {
    const rpm = next.engineSpin * RPM;
    next.light = input.lights
      ? autoLampLight(
          next.lamp,
          rpm,
          next.engine === 'running',
          next.odometer + rpm,
        )
      : 0;
  },
};

/** The premix's blue smoke out of the tailpipe. */
const PREMIX_SMOKE: VehicleHook<AutoTypes> = {
  id: 'premix-smoke',
  at: 'body',
  run({ next, input }) {
    const rpm = next.engineSpin * RPM;
    next.smoke = autoExhaust(
      next,
      next.engine === 'running'
        ? (input.throttle * rpm) / AUTO.engine.redline
        : 0,
      input.choke,
    );
  },
};

/**
 * Its rain sheets, buttoned to the posts each side of the cab: rolled down, tied halfway or up by hand as the input
 * wants; a passenger holding a sheet's front edge aside to peek out (only a sheet that is down); and how much rain they
 * let in on the bench.
 */
const RAIN_SHEETS: VehicleHook<AutoTypes> = {
  id: 'rain-sheets',
  at: 'end',
  run({ next, input, total }) {
    const sheets = {
      left: { ...next.sheets.left },
      right: { ...next.sheets.right },
    };
    for (const side of SHEET_SIDES) {
      const sheet = sheets[side];
      sheet.down += clamp(
        input.sheets[side] - sheet.down,
        -SHEET.roll * total,
        SHEET.roll * total,
      );
      const holding = input.peek[side] && sheet.down > SHEET.peekFrom;
      sheet.peek += clamp(
        (holding ? 1 : 0) - sheet.peek,
        -SHEET.peek * total,
        SHEET.peek * total,
      );
    }
    next.sheets = sheets;
    next.rainIn = rainIn(sheets);
  },
};

/** Its own openings: the old right-side curtain and the engine cover, each eased toward where it is wanted. */
const OPENINGS: StageAfter<AutoTypes> = ({ next, input, total }) => {
  next.curtain = clamp(
    next.curtain +
      ((input.curtain ? 1 : 0) - next.curtain) * total * SWING.curtain,
    0,
    1,
  );
  next.engineCover = clamp(
    next.engineCover +
      ((input.engineCover ? 1 : 0) - next.engineCover) * total * SWING.cover,
    0,
    1,
  );
};

export const AUTO_DEFINITION: VehicleDefinition<AutoTypes> = {
  id: 'autorickshaw',
  body: threeWheelBody<AutoTypes>(AUTO_BODY, AUTO_ENGINE_HALF),
  fastSteps: AUTO_STEPS,
  maxFrame: AUTO_MAX_FRAME,
  begin: (auto) => ({
    ...auto,
    turned: { ...auto.turned },
    tyres: {
      front: { ...auto.tyres.front },
      'rear-left': { ...auto.tyres['rear-left'] },
      'rear-right': { ...auto.tyres['rear-right'] },
    },
    corners: {
      front: { ...auto.corners.front },
      'rear-left': { ...auto.corners['rear-left'] },
      'rear-right': { ...auto.corners['rear-right'] },
    },
    damage: { ...auto.damage },
    auto: { ...auto.auto },
    events: [],
    crash: undefined,
  }),
  mass: (input) =>
    autoLoadOf(input.driver, input.passengers, input.luggage).mass,
  setup: (auto, input, weight) => {
    const { rearShare, height } = autoLoadOf(
      input.driver,
      input.passengers,
      input.luggage,
    );
    // The front wheel or the handlebar bent in a crash: it pulls, and the bent bar gets half its lock.
    const bent =
      (auto.broken.includes('wheel-front') ? BENT_PULL : 0) +
      (auto.broken.includes('handlebar') ? BENT_PULL : 0);
    return {
      rearShare,
      height,
      threshold: threeWheelTipThreshold(AUTO_BODY, rearShare, height),
      loads: threeWheelLoads(weight, rearShare),
      bent,
      lock: auto.broken.includes('handlebar')
        ? AUTO.lock * BENT_LOCK
        : AUTO.lock,
    };
  },
  before: {
    // The grip's or the reverse lever's gear (the driver's hand): a change with the automatic clutch dips it.
    shift: riderShift<AutoGear, AutoTypes>('N'),
    wade: wadingStage<AutoWheel, AutoTypes>(
      AUTO_WADING,
      threeWheelWater(AUTO_BODY),
    ),
  },
  after: {
    brakes: wetBrakesStage<AutoTypes>(AUTO_WADING.drums),
    tyres: leakingTyres<AutoWheel, AutoTypes>(
      THREE_WHEELS,
      AUTO_BODY.tyre,
      25,
      3,
    ),
    openings: OPENINGS,
    crash: ({ car, next, world, total }) =>
      autoStrike(next, world, { from: car, total }),
    shake: shakeStage<AutoTypes>(AUTO_MOUNTS, (auto) => ({
      phase: auto.engine,
      rpm: auto.engineSpin * RPM,
      stoppedFor: auto.stoppedFor,
    })),
  },
  hooks: [LAMPS, PREMIX_SMOKE, RAIN_SHEETS],
  describe: {
    seats: 4,
    wheels: THREE_WHEELS,
    tyre: 'autorickshaw',
    parts: [],
    openings: ['curtain', 'engine-cover'],
    panes: ['windscreen', 'rear-window', 'mirror-left', 'mirror-right'],
  },
  footprint: AUTO_FOOTPRINT,
};
