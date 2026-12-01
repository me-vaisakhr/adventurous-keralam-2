import { GRAVITY } from '../plants.js';
import { stepHead } from './air-cooling.js';
import { BULLET_CRASH } from './bullet-crash.js';
import { bulletSpark } from './bullet-kick.js';
import type { IgnitionKey } from './electrics.js';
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
  twoWheelerStandOf,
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
import type { StrikeWorld } from './kit/crash.js';
import type { Obstacle } from './obstacles.js';
import {
  BULLET,
  BULLET_BODY,
  BULLET_CHOKE_BURN,
  BULLET_COMPRESSION_WEAR,
  BULLET_COOLING,
  BULLET_DECOMPRESSOR,
  BULLET_ENGINE,
  BULLET_FLOOD_CLEARS,
  BULLET_FRICTION_WEAR,
  BULLET_LOW_OIL_HEAT,
  BULLET_MOUNTS,
  BULLET_PLUG,
  BULLET_FOOTPRINT,
  BULLET_PRIME_DRAINS,
  BULLET_SEIZES_ABOVE,
  BULLET_WADING,
  type BulletGear,
} from './specs/bullet.js';
import { fires } from './two-stroke.js';
import { RPM, clamp } from './units.js';
import type { Bullet } from '../motorcycle.js';

/**
 * The Enfield Bullet as a definition on the vehicle kit (kit/definition.ts; migrations plan phase 3): the two-wheeler
 * body (kit/two-wheeler.ts) with its side stand, its chain and its side-saddle pillion's offset, worked by its own
 * engine half, made of the shared parts: the engine's torque, friction, throttle and burn (engine.ts), the battery and
 * coil with the EMG add-on (electrics.ts `sparkStrength`, in bullet-kick.ts's `bulletSpark`), a fouled plug's misses
 * (two-stroke.ts `fires`), the air-cooled head running hot short of oil (air-cooling.ts), the shared clutch solve and,
 * unless the rider works the lever (`manualClutch`), the shared automatic clutch (`riderClutch`), the fuel tap and its
 * reserve (fuel.ts). Its own: the decompressor easing the engine's resistance, its four-stroke plug, the oil it burns
 * and the seizure short of it, the 6 V battery charging and drained, the crank's place in its strokes. The stages it
 * lists: `shift` (the foot lever's gear, dipping the automatic clutch through a change), `wade`, `brakes` (wet drums),
 * `tyres` (ruined ridden under 30 kPa), `openings` (the toolbox, the battery box), `crash` (the shared two-wheeler
 * crash glue, bullet-crash.ts) and `shake`. Its own hooks: the crank going round, the lamps off the battery, the
 * exhaust's smoke, the stands' word. The kick, the tickler and the slow push are the rider's actions (bullet-kick.ts).
 * No gauges (a speedometer and an ammeter: the model's, read from the speed and the battery). `stepBullet`
 * (motorcycle.ts) is the kit's pipeline over this definition.
 */

export type BulletOpening = 'toolbox' | 'battery-box';
export const BULLET_OPENINGS: readonly BulletOpening[] = [
  'toolbox',
  'battery-box',
];
export type BulletLamp = 'ok' | 'dim' | 'blown';
export type BulletPillion = 'none' | 'astride' | 'side-saddle';

/** The rider's hands and feet and who is aboard, as the kit's pipeline takes them. */
export interface BulletInput extends TwoWheelerInput {
  /** The clutch lever 0–1 (1 fully in), the rider's own only with `manualClutch`; the foot lever's gear. */
  clutch: number;
  manualClutch: boolean;
  gear: BulletGear;
  choke: boolean;
  tap: Tap;
  ignition: IgnitionKey;
  /** The decompressor lever held. */
  decompressor: boolean;
  lights: boolean;
  open: Record<BulletOpening, boolean>;
  /** A pillion sitting side-saddle (off to the left); goods on the carrier (kg). */
  sideSaddle: boolean;
  goods: number;
  /** The random source for a fouled plug's misses. */
  random: () => number;
}

export interface BulletWorld extends TwoWheelerWorld, StrikeWorld {
  obstacles: readonly Obstacle[];
}

export interface BulletTypes extends TwoWheelerTypes {
  vehicle: Bullet;
  input: BulletInput;
  world: BulletWorld;
  setup: TwoWheelerSetup;
  body: TwoWheelerReport;
}

/** Fast substeps a second. */
export const BULLET_STEPS = 1200;
/** The longest frame stepped at once (s): a longer one is clamped to it. */
export const BULLET_MAX_FRAME = 0.1;
/** Its side boxes' lids swing (share of their travel a second). */
const SWING = 3;
/** Just caught, it picks up to idle before it can stall (s). */
const SETTLE = 0.5;
/** Its bent front wheel, forks and bars pull the steering aside this much each (rad). */
const BENT_PULL = { wheel: 0.03, forks: 0.04, bars: 0.02 } as const;
/** The automatic clutch slips it away from about this (rpm): its heavy flywheel pulls from low down. */
const LAUNCH_RPM = 1600;
/** Its clutch lever: the rider's, or the shared automatic clutch. */
const CLUTCH = riderClutch(BULLET_ENGINE.idle, LAUNCH_RPM);
/** The plug fouls a second choked warm (above `chokeFoulsAbove` °C) and idling below `idleBelow` rpm; burns clean above it. */
const PLUG = {
  choked: 0.003,
  chokeFoulsAbove: 60,
  idle: 0.0002,
  idleBelow: 1100,
  burn: 0.0015,
  burnAt: 4000,
} as const;
/** Short of half its low mark of oil it seizes hot. */
const SEIZES_SHORT = 0.5;
/** Worn, it burns its oil this much faster: a base share and a share per wear. */
const OIL_BURN = { base: 0.2, worn: 4 } as const;

/**
 * Its mass (kg), the share of it on the rear wheel and its centre's height (m), and how far left of the middle its
 * weight sits (m), for who is aboard (`seats`: the rider, the pillion) and how, and the goods.
 */
export function bulletLoadOf(
  seats: readonly boolean[],
  goods: number,
  sideSaddle: boolean,
): { mass: number; rearShare: number; height: number; left: number } {
  const [riding = false, pillionOn = false] = seats;
  const rider = riding ? BULLET.person : 0;
  const pillion = pillionOn ? BULLET.person : 0;
  const mass = BULLET.mass + rider + pillion + goods;
  // The rider over the middle, the pillion and the carrier's goods over the rear wheel.
  const rearMoment =
    BULLET.mass * BULLET.rearShare + rider * 0.6 + pillion * 0.9 + goods * 1.05;
  const height =
    (BULLET.mass * BULLET.centre.alone +
      (rider + pillion) * BULLET.centre.person +
      goods * 0.95) /
    mass;
  // Side-saddle, the pillion sits off to the left.
  const left = sideSaddle && pillionOn ? (pillion * 0.2) / mass : 0;
  return {
    mass,
    rearShare: clamp(rearMoment / mass, 0.3, 0.95),
    height,
    left,
  };
}

/** Its weight on each wheel standing (N). */
export function bulletWheelLoads(
  seats: readonly boolean[],
  goods: number,
  sideSaddle: boolean,
): Record<TwoWheelerWheel, number> {
  const { mass, rearShare } = bulletLoadOf(seats, goods, sideSaddle);
  const weight = mass * GRAVITY;
  return { front: weight * (1 - rearShare), rear: weight * rearShare };
}

/**
 * Its friction and pumping (N·m) at `opening` 0–1 (wide open by default: the friction alone); less worn (less
 * compression).
 */
export const bulletFrictionAt = (rpm: number, wear = 0, opening = 1): number =>
  engineFriction(BULLET_ENGINE, rpm, opening) *
  (1 - BULLET_FRICTION_WEAR * wear);

/** The headlamp off the battery: steady, a little brighter charging, dimming as the battery goes flat. */
export function bulletLampLight(
  lamp: BulletLamp,
  battery: number,
  charging: boolean,
): number {
  if (lamp === 'blown' || battery <= 0.02) return 0;
  const volts = Math.min(1, battery * 3) * (charging ? 1 : 0.85);
  return lamp === 'dim' ? volts * 0.45 : volts;
}

/** The exhaust's smoke 0–1: a four-stroke barely smokes; blue worn, black choked or flooded. */
export function bulletExhaust(
  bullet: Pick<Bullet, 'wear' | 'plug' | 'head' | 'engine' | 'flooded'>,
  load: number,
  choke: boolean,
): number {
  if (bullet.engine !== 'running') return 0;
  return clamp(
    0.05 +
      0.12 * clamp(load, 0, 1) +
      (bullet.head < 60 ? 0.15 : 0) +
      (choke ? 0.2 : 0) +
      0.45 * bullet.wear +
      0.15 * bullet.plug +
      0.3 * bullet.flooded,
    0,
    1,
  );
}

/**
 * Its engine half for the two-wheeler body: no spark (the key, a flat battery off EMG) or no petrol through the tap
 * stops it, as does lying on its side; the throttle and choke, a fouled plug's misses, its torque, friction and
 * compression eased by the decompressor; the clutch lever (the rider's, or the automatic one); a stall, a seizure short
 * of oil and hot; then the petrol and oil burnt, the head's heat, the plug, the tickled bowl and a flood draining, the
 * battery charged or drained.
 */
const BULLET_ENGINE_HALF: TwoWheelerEngine<BulletTypes> = {
  torque({ next, input }, dt, out) {
    const rpm = next.engineSpin * RPM;
    const fuelled = tapFeeds(input.tap, next.fuel, BULLET.reserve);
    const spark = bulletSpark(next.battery, input.ignition);
    if (next.engine === 'running' && (spark === 0 || !fuelled)) {
      next.engine = 'stopped';
      next.events.push(spark === 0 ? 'switched-off' : 'out-of-fuel');
    }
    if (next.engine === 'running' && next.fallen) {
      next.engine = 'stopped';
      next.events.push('died-on-side');
    }
    const running = next.engine === 'running';
    const opening = throttleOpening(BULLET_ENGINE, input.throttle, input.choke);
    const firing = fires(BULLET_PLUG, next.plug, input.random);
    const made = running
      ? engineTorque(BULLET_ENGINE, rpm, opening, next.wear) * firing
      : 0;
    // What the engine resists being turned with: its friction and pumping, and stopped, its compression (the
    // decompressor eases both).
    const resistance =
      (bulletFrictionAt(rpm, next.wear, opening) +
        (running
          ? 0
          : BULLET.engine.compression *
            (1 - BULLET_COMPRESSION_WEAR * next.wear))) *
      (input.decompressor ? BULLET_DECOMPRESSOR.eases : 1);
    const ratio = BULLET.gears[input.gear];
    out.running = running;
    out.made = made;
    out.resistance = resistance;
    out.friction = next.engineSpin > 0 ? resistance : 0;
    out.inertia = BULLET_ENGINE.inertia;
    out.ratio = ratio;
    out.clutch = CLUTCH(next, input, rpm, ratio, dt);
  },
  turned({ next }, out, dt) {
    if (!out.running) return;
    next.runningFor += dt;
    if (
      next.runningFor > SETTLE &&
      next.engineSpin * RPM < BULLET_ENGINE.stall
    ) {
      next.engine = 'stopped';
      next.events.push('stalled');
    }
    if (
      next.oil < BULLET.oil.low * SEIZES_SHORT &&
      next.head > BULLET_SEIZES_ABOVE
    ) {
      next.engine = 'seized';
      next.engineSpin = 0;
      next.events.push('seized');
    }
  },
  after({ next, input, world }, out, rpm, dt) {
    const running = out.running;
    const watts = running ? Math.max(0, out.made * next.engineSpin) : 0;
    const burn = fuelBurn(BULLET_ENGINE, watts, running);
    next.fuel = Math.max(
      0,
      next.fuel - burn * (input.choke ? BULLET_CHOKE_BURN : 1) * dt,
    );
    if (running)
      next.oil = Math.max(
        0,
        next.oil -
          (BULLET.oil.burnt *
            (OIL_BURN.base + OIL_BURN.worn * next.wear) *
            dt) /
            3600,
      );
    next.head = stepHead(
      BULLET_COOLING,
      next.head,
      watts,
      rpm,
      world.air,
      running,
      dt,
      next.oil < BULLET.oil.low ? BULLET_LOW_OIL_HEAT : 1,
    );
    if (running)
      next.plug = clamp(
        next.plug +
          ((input.choke && next.head > PLUG.chokeFoulsAbove ? PLUG.choked : 0) +
            (rpm < PLUG.idleBelow
              ? PLUG.idle
              : -PLUG.burn * (rpm / PLUG.burnAt))) *
            dt,
        0,
        1,
      );
    next.flooded = Math.max(0, next.flooded - BULLET_FLOOD_CLEARS * dt);
    next.primed = Math.max(0, next.primed - BULLET_PRIME_DRAINS * dt);
    const charging = running && rpm > BULLET.battery.charges;
    next.battery = clamp(
      next.battery +
        (charging ? BULLET.battery.charging : 0) * dt -
        (input.lights ? BULLET.battery.lamps : 0) * dt -
        (input.ignition === 'on' && !running ? BULLET.battery.ignition : 0) *
          dt,
      0,
      1,
    );
    next.stoppedFor = next.engine === 'running' ? 0 : next.stoppedFor + dt;
  },
  drowned: ({ next }) => drownEngine(next),
};

/** The crank's place in its four strokes goes round as it turns (it settles where it stops: the kick finds it there). */
const CRANK: VehicleHook<BulletTypes> = {
  id: 'crank',
  at: 'body',
  run({ next, total }) {
    const rpm = next.engineSpin * RPM;
    const at = next.crank + (rpm / 120) * total;
    next.crank = at - Math.floor(at);
  },
};

/** The headlamp off the 6 V battery: dims as it goes flat, a little brighter charging. */
const BATTERY_LAMPS: VehicleHook<BulletTypes> = {
  id: 'battery-lamps',
  at: 'body',
  run({ next, input }) {
    const rpm = next.engineSpin * RPM;
    next.light = input.lights
      ? bulletLampLight(
          next.lamp,
          next.battery,
          next.engine === 'running' && rpm > BULLET.battery.charges,
        )
      : 0;
  },
};

/** A four-stroke's faint exhaust: blue worn, black choked or flooded. */
const EXHAUST: VehicleHook<BulletTypes> = {
  id: 'exhaust',
  at: 'body',
  run({ next, input }) {
    const rpm = next.engineSpin * RPM;
    next.smoke = bulletExhaust(
      next,
      next.engine === 'running'
        ? (input.throttle * rpm) / BULLET.engine.redline
        : 0,
      input.choke,
    );
  },
};

/** Its stands in one word as the frame ends (the side stand folds under it creeping downhill). */
const STANDS: VehicleHook<BulletTypes> = {
  id: 'stands',
  at: 'end',
  run({ next }) {
    next.stand = twoWheelerStandOf(next);
  },
};

export const BULLET_DEFINITION: VehicleDefinition<BulletTypes> = {
  id: 'bullet',
  body: twoWheelerBody<BulletTypes>(BULLET_BODY, BULLET_ENGINE_HALF),
  fastSteps: BULLET_STEPS,
  maxFrame: BULLET_MAX_FRAME,
  begin: (bullet) => ({
    ...bullet,
    turned: { ...bullet.turned },
    tyres: {
      front: { ...bullet.tyres.front },
      rear: { ...bullet.tyres.rear },
    },
    corners: {
      front: { ...bullet.corners.front },
      rear: { ...bullet.corners.rear },
    },
    auto: { ...bullet.auto },
    open: { ...bullet.open },
    events: [],
    crash: undefined,
  }),
  mass: (input) =>
    bulletLoadOf(input.seats, input.goods, input.sideSaddle).mass,
  setup: (bullet, input) => {
    const { rearShare, height, left } = bulletLoadOf(
      input.seats,
      input.goods,
      input.sideSaddle,
    );
    // Forks, a wheel or the bars bent in a crash pull it aside.
    const pull =
      (bullet.broken.includes('wheel-front') ? BENT_PULL.wheel : 0) +
      (bullet.broken.includes('forks') ? BENT_PULL.forks : 0) +
      (bullet.broken.includes('handlebar') ? BENT_PULL.bars : 0);
    // Against a side-saddle pillion's weight off to the left, the rider holds it leant the other way.
    return { rearShare, height, pull, leanOffset: Math.atan(left / height) };
  },
  before: {
    // The foot lever's gear: a change with the automatic clutch dips it through the change.
    shift: riderShift<BulletGear, BulletTypes>('N'),
    wade: wadingStage<TwoWheelerWheel, BulletTypes>(
      BULLET_WADING,
      twoWheelerWater(BULLET_BODY),
    ),
  },
  after: {
    brakes: wetBrakesStage<BulletTypes>(BULLET_WADING.drums),
    tyres: twoWheelerTyres<BulletTypes>(BULLET_BODY.tyre, 30, 3),
    openings: openingsStage<BulletOpening, BulletTypes>(BULLET_OPENINGS, SWING),
    crash: twoWheelerCrash<BulletTypes>(BULLET_CRASH),
    shake: shakeStage<BulletTypes>(BULLET_MOUNTS, (bullet) => ({
      phase: bullet.engine,
      rpm: bullet.engineSpin * RPM,
      stoppedFor: bullet.stoppedFor,
    })),
  },
  hooks: [CRANK, BATTERY_LAMPS, EXHAUST, STANDS],
  describe: {
    seats: 2,
    wheels: TWO_WHEELS,
    tyre: 'motorcycle',
    parts: [],
    openings: BULLET_OPENINGS,
    panes: [],
  },
  footprint: BULLET_FOOTPRINT,
};
