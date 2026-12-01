import {
  BULLET,
  kickBullet,
  nudgeKick,
  setBulletStand,
  tickle,
  type Bullet,
  type BulletControls,
  type BulletWorld,
} from '../../../motorcycle.js';
import { BOT_KINDS, type BotPlan } from '../../../road/bot.js';
import {
  CHETAK,
  kickStart,
  setStand,
  type Scooter,
  type ScooterControls,
  type ScooterWorld,
} from '../../../scooter.js';
import {
  forwardGears,
  newAutoShift,
  stepAutoShift,
  type AutoShift,
  type AutoShiftSpec,
} from '../../../vehicle/auto-shift.js';
import {
  BULLET_COMPRESSION,
  BULLET_GEARBOX,
} from '../../../vehicle/specs/bullet.js';
import { CHETAK_GEARBOX } from '../../../vehicle/specs/chetak.js';
import type { BigMapGround } from '../ground.js';
import { paceAsk, pursuitSteer } from './core.js';

/**
 * Bot riders on the Bullet and the Chetak (spec 2026-11-14 §5 A2): they work the real simulations' controls as the
 * player does with Gears: Automatic and the Easy Riding assist. Off its stand and started as the machine needs (the
 * Bullet's ritual: key on, tickle cold, find compression, ease past it on the decompressor, one long kick; the Chetak:
 * the choke cold, kick); the throttle and both brakes from the pace; the gear from the shared automatic
 * (`stepAutoShift`), changed on the lever with the sim's own automatic clutch dipping through it; the bars by pure
 * pursuit on the plan's aim (the Easy assist then holds them to the tyre's grip and the rider's lean and feet). The
 * lights switched on with `lamps` (lights.ts): the Bullet's off its battery, the Chetak's off its magneto (dim at idle).
 */

/** What a bot rider keeps between calls: the automatic gears' timers, and how far the grip is open. */
export interface TwoWheelerDriver {
  shift: AutoShift;
  grip: number;
}

export const newTwoWheelerDriver = (): TwoWheelerDriver => ({
  shift: newAutoShift(),
  grip: 0,
});

/**
 * How a bot rider opens the throttle: eased open (by `EASE` throttle a second per m/s² short of the pull, shut as fast
 * over it) toward the pace's ask, pulling away no harder than the road kit's motorbike (`BOT_KINDS`, 2 m/s²), as an
 * unhurried rider in traffic does.
 */
const PULL = BOT_KINDS.motorbike.accel;
const EASE = 0.4;
/** In first a rider keeps a light hand on the grip (it pulls hardest there), so the automatic changes up early. */
const FIRST_GRIP = 0.35;
/** Air for the sims (°C): a Kerala day. */
const AIR = 30;
/** Cold below this head temperature (°C): the tickler or the choke (the kicks' own `coldBelow`). */
const COLD = 50;
/** The Bullet's float bowl tickled to this before a cold kick (two presses; it floods past 1.2). */
const PRIMED = 0.6;

const BULLET_SHIFT: AutoShiftSpec<Bullet['gear']> = {
  gearbox: BULLET_GEARBOX,
  finalDrive: 1,
  wheelRadius: BULLET.wheelRadius,
  engine: BULLET.engine.spec,
};
const CHETAK_SHIFT: AutoShiftSpec<Scooter['gear']> = {
  gearbox: CHETAK_GEARBOX,
  finalDrive: 1,
  wheelRadius: CHETAK.wheelRadius,
  engine: CHETAK.engine.spec,
};

interface Ridden {
  x: number;
  z: number;
  heading: number;
  speed: number;
  accel: number;
  wheelSpin: number;
  fallen: boolean;
  standDown: boolean;
  tipped: boolean;
  engine: 'stopped' | 'running' | 'seized';
}

interface Hands<G extends string> {
  throttle: number;
  front: number;
  rear: number;
  clutch: number;
  manualClutch?: boolean;
  gear: G;
  steer: number;
  assist?: 'easy' | 'real';
}

/** The riding shared by both: pace, gears, bars. Mutates `out` and the driver's state. */
function ride<G extends string>(
  bike: Ridden,
  plan: BotPlan,
  state: TwoWheelerDriver,
  out: Hands<G>,
  seconds: number,
  spec: AutoShiftSpec<G>,
  wheelbase: number,
  lock: number,
): void {
  const running = bike.engine === 'running';
  const { throttle, brake } = paceAsk(bike.speed, running ? plan.speed : 0);
  // The grip opened toward the pace's ask, no wider than the pull it wants (lightly in first).
  const first = forwardGears(spec.gearbox)[0] === out.gear;
  state.grip = running
    ? Math.min(
        throttle,
        first ? FIRST_GRIP : 1,
        Math.max(0, state.grip + EASE * (PULL - bike.accel) * seconds),
      )
    : 0;
  out.throttle = state.grip;
  out.front = brake;
  out.rear = brake;
  out.manualClutch = false;
  out.clutch = 0;
  out.steer = pursuitSteer(bike, plan.aim, wheelbase, lock);
  out.assist = 'easy';
  if (!running) {
    // Stalled or not yet started: into neutral to kick it.
    if (Math.abs(bike.speed) < 1) out.gear = spec.gearbox.neutral;
    return;
  }
  const v = Math.abs(bike.speed);
  const picked = stepAutoShift(
    spec,
    state.shift,
    {
      gear: out.gear,
      speed: bike.speed,
      throttle: out.throttle,
      brake,
      running,
      grounded: !bike.fallen && !bike.standDown && !bike.tipped,
      spinning:
        Math.abs(bike.wheelSpin * spec.wheelRadius - bike.speed) >
        Math.max(1, 0.3 * v),
    },
    seconds,
  );
  if (picked) out.gear = picked.to;
}

/**
 * The Bullet ridden for `plan` over the next `seconds`: its controls into `out`, and the Bullet back (taken off its
 * centre stand, or a step of the starting ritual done, else as it was). `bike.rider` must be aboard.
 */
export function driveBullet(
  bike: Bullet,
  plan: BotPlan,
  state: TwoWheelerDriver,
  out: BulletControls,
  seconds: number,
  random: () => number = Math.random,
  lamps = false,
): Bullet {
  const next = bike.standDown ? setBulletStand(bike, 'up') : bike;
  ride(
    next,
    plan,
    state,
    out,
    seconds,
    BULLET_SHIFT,
    BULLET.wheelbase,
    BULLET.lock,
  );
  out.tap = 'on';
  out.ignition = 'on';
  out.lights = lamps;
  out.choke = false;
  out.decompressor = false;
  if (next.engine !== 'stopped' || next.fallen) return next;
  // One step of the ritual a call, as a rider's hands and foot go.
  const cold = next.head < COLD;
  if (cold && next.primed < PRIMED) return tickle(next, out);
  // Just past top dead centre: one long kick, with the whole swing.
  if (next.crank < BULLET_COMPRESSION.swingFrom)
    return kickBullet(next, out, random);
  // Short of compression: a slow push until it stiffens on it.
  if (next.crank < BULLET_COMPRESSION.from) return nudgeKick(next, out);
  // On compression: the decompressor held and eased past top dead centre (let go again before the kick).
  return nudgeKick(next, { ...out, decompressor: true });
}

/**
 * The Chetak ridden for `plan` over the next `seconds`: its controls into `out`, and the Chetak back (off its stand,
 * or kicked, else as it was). `scooter.rider` must be aboard.
 */
export function driveScooter(
  scooter: Scooter,
  plan: BotPlan,
  state: TwoWheelerDriver,
  out: ScooterControls,
  seconds: number,
  random: () => number = Math.random,
  lamps = false,
): Scooter {
  const next = scooter.standDown ? setStand(scooter, false) : scooter;
  ride(
    next,
    plan,
    state,
    out,
    seconds,
    CHETAK_SHIFT,
    CHETAK.wheelbase,
    CHETAK.lock,
  );
  out.tap = 'on';
  out.kill = false;
  out.lights = lamps;
  // The choke out while the head is cold, in once it warms.
  out.choke = next.head < COLD;
  if (next.engine !== 'stopped' || next.fallen) return next;
  return kickStart(next, out, random);
}

/** The Bullet's world where it is: the ground, the grade it faces, how wet; no obstacles (the road kit keeps gaps). */
export function bulletWorld(
  ground: BigMapGround,
  bike: Bullet,
  wetness: number,
): BulletWorld {
  return {
    groundAt: ground.ground,
    grade: ground.gradeAhead(bike.x, bike.z, bike.heading),
    wetness: Math.max(wetness, ground.wetAt(bike.x, bike.z)),
    air: AIR,
    obstacles: [],
  };
}

/** The Chetak's world where it is, as `bulletWorld`. */
export function scooterWorld(
  ground: BigMapGround,
  scooter: Scooter,
  wetness: number,
): ScooterWorld {
  return {
    groundAt: ground.ground,
    grade: ground.gradeAhead(scooter.x, scooter.z, scooter.heading),
    wetness: Math.max(wetness, ground.wetAt(scooter.x, scooter.z)),
    air: AIR,
    obstacles: [],
  };
}
