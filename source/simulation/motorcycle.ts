import type { ContactBody } from './contact/world.js';
import { noCrash, type CrashRecord } from './crash.js';
import { intactBody, type BodyDamage } from './dents.js';
import { TYRE_SIZES, type TyreGround } from './tyre.js';
import type { AutoClutch } from './vehicle/auto-clutch.js';
import { BULLET_CRASH_SEATS } from './vehicle/bullet-crash.js';
import {
  BULLET_DEFINITION,
  BULLET_MAX_FRAME,
  bulletExhaust,
  bulletFrictionAt,
  bulletLampLight,
  bulletLoadOf,
  bulletWheelLoads,
  type BulletInput,
  type BulletLamp,
  type BulletOpening,
  type BulletPillion,
} from './vehicle/bullet-definition.js';
import {
  bulletSpark as coilSpark,
  kickBulletOver,
  nudgeToCompression,
  tickleCarburettor,
} from './vehicle/bullet-kick.js';
import type { IgnitionKey } from './vehicle/electrics.js';
import { engineTorque } from './vehicle/engine.js';
import type { Tap } from './vehicle/fuel.js';
import { checkShift } from './vehicle/gearbox.js';
import type { RidingAssist } from './vehicle/kit/assist.js';
import { createVehicleStep } from './vehicle/kit/pipeline.js';
import {
  pickUpTwoWheeler,
  setTwoWheelerStands,
  twoWheelerGroundLift,
  twoWheelerLeanFor,
  type TwoWheelerCorner,
  type TwoWheelerStand,
  type TwoWheelerState,
} from './vehicle/kit/two-wheeler.js';
import type { Obstacle } from './vehicle/obstacles.js';
import {
  BULLET,
  BULLET_BODY,
  BULLET_ENGINE,
  BULLET_GEARBOX,
  BULLET_LYING_LEAN,
  BULLET_PEDAL,
  type BulletGear,
} from './vehicle/specs/bullet.js';
import type { TyreState } from './vehicle/tyres.js';
import { RPM, clamp } from './vehicle/units.js';
import type { Wading } from './vehicle/wading.js';

/**
 * The 1980s Enfield India Bullet 350 (its figures: vehicle/specs/bullet.ts) on the vehicle kit (migrations plan phase
 * 3): `stepBullet` is the kit's pipeline over its definition (vehicle/bullet-definition.ts) on the shared two-wheeler
 * body (vehicle/kit/two-wheeler.ts) with its side stand and chain. Started by the ritual (vehicle/bullet-kick.ts):
 * tickle the Amal carburettor cold, find compression with a slow push of the kick lever, pull the decompressor and ease
 * it past top dead centre, then one full kick; kicked on compression without the decompressor it kicks back. Battery
 * and coil ignition (OFF / ignition / EMG to start off the alternator with a flat battery). Oil in its own tank: run
 * low and hot, it seizes. On a side stand it leans left; ridden off with the stand down, the stand digs in on a left
 * lean and throws it over. Every name it always had is kept here.
 */

export { BULLET, BULLET_LYING_LEAN, BULLET_PEDAL, type BulletGear };
export {
  BULLET_CRASH_PARTS,
  BULLET_CRASH_SEATS,
  bulletCircles,
  bulletCrashBody,
  bulletCrashSeats,
} from './vehicle/bullet-crash.js';
export type { BulletLamp, BulletPillion, BulletOpening };

export type BulletWheel = 'front' | 'rear';
export const BULLET_WHEELS: readonly BulletWheel[] = ['front', 'rear'];
export type BulletStand = TwoWheelerStand;
export type BulletIgnition = IgnitionKey;
/** Its tyres: the shared tyre state (vehicle/tyres.ts), so the Workshop's jobs and the shared look apply. */
export type BulletTyre = TyreState;
export type BulletCorner = TwoWheelerCorner;

export interface BulletBars {
  twist: number;
  left: number;
  right: number;
}

/** Its crash damage and those hurt are crash.ts's record (spread in); its motion the two-wheeler body's. */
export interface Bullet extends TwoWheelerState, CrashRecord {
  /** The bars bent in a hard crash: twisted on the yokes (rad, + to its left), each end bent back and up (rad). */
  bars: BulletBars;
  /**
   * Its stands in one word, as the last frame ended (read only: the body's `standDown` and `sideStand` are what it
   * stands on; `setBulletStand` sets both).
   */
  stand: BulletStand;
  /** Its side stand down (the body's option), and how far it has rolled forward on it, unridden (m). */
  sideStand: boolean;
  standRoll: number;
  engine: 'stopped' | 'running' | 'seized';
  runningFor: number;
  /** Since the engine last ran (s): its last turns judder (the shake). */
  stoppedFor: number;
  /** Where the crank is in its four strokes (0–1): 0 just past top dead centre on compression, compression rising from 0.75. */
  crank: number;
  /** The float bowl primed by the tickler (0–1); petrol flooded into the cylinder (0–1). */
  primed: number;
  flooded: number;
  plug: number;
  wear: number;
  /** Engine oil (L); the 6 V battery's charge (0–1). */
  oil: number;
  battery: number;
  /** The cylinder head (°C); petrol in the tank (L). */
  head: number;
  fuel: number;
  /** The chain's slack (0 adjusted, 1 hanging); off its sprocket. */
  chain: number;
  chainOff: boolean;
  tyres: Record<BulletWheel, BulletTyre>;
  corners: Record<BulletWheel, BulletCorner>;
  lamp: BulletLamp;
  /** The headlamp's brightness now 0–1; the exhaust's smoke 0–1 (blue when worn, black when rich). */
  light: number;
  smoke: number;
  /** The foot lever's gear as the last frame ended; the automatic clutch and its last notified reason. */
  gear: BulletGear;
  auto: AutoClutch;
  autoReason: string;
  /** The side boxes' lids, each 0 shut – 1 open. */
  open: Record<BulletOpening, number>;
  /** The engine shake's phase (rad, vibration.ts). */
  shakePhase: number;
  rider: boolean;
  pillion: BulletPillion;
  goods: number;
  body: BodyDamage;
  damage: number;
  wading?: Wading;
}

export interface BulletControls {
  /** 0–1 each: the right grip; the front brake's lever; the rear brake's pedal (left foot); the clutch lever (1 fully in). */
  throttle: number;
  front: number;
  rear: number;
  clutch: number;
  /**
   * The rider works the clutch lever (`clutch`) themselves; otherwise the shared automatic clutch does (auto-clutch.ts),
   * telling the rider when. Absent: the rider's own lever.
   */
  manualClutch?: boolean;
  gear: BulletGear;
  /** Handlebar (rad at the front wheel, + to the left). */
  steer: number;
  choke: boolean;
  tap: Tap;
  ignition: BulletIgnition;
  /** The decompressor lever held. */
  decompressor: boolean;
  lights: boolean;
  /** Walked back by the rider's feet 0–1 (walk-back.ts). */
  walkBack: number;
  /** The side boxes wanted open; absent, shut. */
  open?: Partial<Record<BulletOpening, boolean>>;
  /** The Riding assist (vehicle/kit/assist.ts); absent rides it as `real`. */
  assist?: RidingAssist;
}

export const BULLET_IDLE: BulletControls = {
  throttle: 0,
  front: 0,
  rear: 0,
  clutch: 0,
  manualClutch: true,
  gear: 'N',
  steer: 0,
  choke: false,
  tap: 'on',
  ignition: 'off',
  decompressor: false,
  lights: false,
  walkBack: 0,
};

export interface BulletWorld {
  groundAt: (x: number, z: number) => TyreGround;
  wetness: number;
  grade: number;
  /** The air (°C). */
  air: number;
  obstacles: readonly Obstacle[];
  /** Standing water's depth (m) here (a ford), if the world has any. */
  waterAt?: (x: number, z: number) => number;
  /** Its body in a contact world (contact/world.ts): Rapier resolves its knocks; by its circles when absent. */
  contact?: ContactBody | undefined;
}

export const BULLET_RPM = RPM;
/** The clutch lever counts as pulled for a clean change from here. */
const CLUTCH_PULLED = 0.7;

export function newBullet(x = 0, z = 0, heading = 0): Bullet {
  const tyre = (): BulletTyre => ({
    kPa: TYRE_SIZES.motorcycle.working,
    leak: 'none',
    tread: 1,
    ruined: false,
  });
  const corner = (): BulletCorner => ({
    compression: 0,
    rate: 0,
    wornDamper: false,
  });
  return settleBullet({
    x,
    z,
    heading,
    speed: 0,
    accel: 0,
    yawRate: 0,
    lean: 0,
    leanRate: 0,
    fallen: false,
    fallenTo: 0,
    bars: { twist: 0, left: 0, right: 0 },
    stand: 'centre',
    standDown: true,
    sideStand: false,
    tipped: false,
    standRoll: 0,
    engine: 'stopped',
    engineSpin: 0,
    runningFor: 0,
    stoppedFor: 60,
    crank: 0.4,
    primed: 0,
    flooded: 0,
    plug: 0,
    wear: 0,
    oil: BULLET.oil.full,
    battery: 0.9,
    head: 30,
    fuel: BULLET.tank,
    chain: 0.2,
    chainOff: false,
    wheelSpin: 0,
    turned: { front: 0, rear: 0 },
    tyres: { front: tyre(), rear: tyre() },
    corners: { front: corner(), rear: corner() },
    pitch: 0,
    lamp: 'ok',
    light: 0,
    smoke: 0,
    gear: 'N',
    auto: { dip: 0, engaged: false, moving: 0, reason: undefined },
    autoReason: '',
    open: { toolbox: 0, 'battery-box': 0 },
    shakePhase: 0,
    rider: false,
    pillion: 'none',
    goods: 0,
    body: intactBody(),
    damage: 0,
    events: [],
    odometer: 0,
    ...noCrash(BULLET_CRASH_SEATS.length),
  });
}

/** Who sits where (the kit's seats: the rider drives). */
const seatsOf = (bullet: Pick<Bullet, 'rider' | 'pillion'>) => [
  bullet.rider,
  bullet.pillion !== 'none',
];

/** Its mass (kg), the share on the rear wheel, the weight's centre height (m), how far left of the middle (m). */
export function bulletLoad(bullet: Bullet): {
  mass: number;
  rearShare: number;
  height: number;
  left: number;
} {
  return bulletLoadOf(
    seatsOf(bullet),
    bullet.goods,
    bullet.pillion === 'side-saddle',
  );
}

/** Each wheel's load (N) standing. */
export function bulletWheelLoad(bullet: Bullet): Record<BulletWheel, number> {
  return bulletWheelLoads(
    seatsOf(bullet),
    bullet.goods,
    bullet.pillion === 'side-saddle',
  );
}

/** The springs settled under the load. */
export function settleBullet(bullet: Bullet): Bullet {
  const loads = bulletWheelLoad(bullet);
  const settle = (wheel: BulletWheel) => ({
    ...bullet.corners[wheel],
    compression: Math.min(
      BULLET.suspension.travel[wheel],
      loads[wheel] / BULLET.suspension[wheel],
    ),
    rate: 0,
  });
  return {
    ...bullet,
    corners: { front: settle('front'), rear: settle('rear') },
  };
}

/** The engine's torque (N·m) at `rpm` and a throttle opening 0–1; a worn engine makes less (engine.ts). */
export const bulletTorque = (rpm: number, opening: number, wear = 0): number =>
  engineTorque(BULLET_ENGINE, rpm, opening, wear);

/** Its pumping and friction (N·m): a four-stroke's compression brakes hard off the throttle; less worn (less compression). */
export const bulletFriction = bulletFrictionAt;

/** The lean (rad) a turn needs at a speed: tan(lean) = v² tan(steer) / (wheelbase g). */
export const bulletLeanFor = (speed: number, steer: number): number =>
  twoWheelerLeanFor(BULLET_BODY, speed, steer);

/** How far (m) it must stand up off its tyres' line at a lean so nothing on its low side is below the ground. */
export const bulletGroundLift = (lean: number): number =>
  twoWheelerGroundLift(BULLET_BODY, lean);

/** How strong the coil's spark is: ignition on with the battery up (weak when low), or EMG off the alternator alone. */
export const bulletSpark = coilSpark;

/** The headlamp off the battery: steady, a little brighter charging, dimming as the battery goes flat. */
export const bulletLight = bulletLampLight;

/** The tickler pressed: the float bowl floods for a cold start; too much floods the cylinder (bullet-kick.ts). */
export const tickle = (bullet: Bullet, controls: BulletControls): Bullet =>
  tickleCarburettor(bullet, controls);

/**
 * The kick lever pushed down slowly (a nudge): the crank turns until it comes up against compression and stops there,
 * stiff; with the decompressor held, it eases on past top dead centre (the ammeter needle flicks).
 */
export const nudgeKick = (bullet: Bullet, controls: BulletControls): Bullet =>
  nudgeToCompression(bullet, controls);

/**
 * A full kick: from just past top dead centre it swings the crank through the next compression with the most speed,
 * and it may catch (bullet-kick.ts). Kicked from on compression without the decompressor it will not go over, and with
 * a spark it may kick back.
 */
export function kickBullet(
  bullet: Bullet,
  controls: BulletControls,
  random: () => number = Math.random,
): Bullet {
  return kickBulletOver(bullet, controls, random);
}

/** Whether a gear change is clean (gearbox.ts): the clutch lever in, or into neutral, which needs none. */
export function canShiftBullet(
  bullet: Bullet,
  controls: BulletControls,
  to: BulletGear,
): { ok: boolean; why?: string } {
  if (to === controls.gear) return { ok: true };
  const outcome = checkShift(BULLET_GEARBOX, to, {
    clutchDown: controls.clutch >= CLUTCH_PULLED,
    turning: bullet.engine === 'running',
    speed: Math.max(0, bullet.speed),
  });
  return outcome.ok
    ? { ok: true }
    : { ok: false, why: 'crunch: clutch lever not pulled' };
}

/**
 * The gear lever (right foot): `down` presses toward fourth, `up` lifts toward first. A full press from first goes
 * straight through neutral to second, and a full lift from second to first; neutral is found from first or second by
 * a half press (`half`) or the neutral finder.
 */
export function pedalGear(
  gear: BulletGear,
  direction: 'up' | 'down',
  half = false,
): BulletGear {
  const at = BULLET_PEDAL.indexOf(gear);
  if (half && (gear === '1' || gear === '2')) return 'N';
  if (direction === 'down') {
    if (gear === '1') return '2';
    return BULLET_PEDAL[Math.min(BULLET_PEDAL.length - 1, at + 1)] ?? gear;
  }
  if (gear === '2') return '1';
  return BULLET_PEDAL[Math.max(0, at - 1)] ?? gear;
}

/**
 * A gear higher (`step` 1) or lower (−1) whatever the pedal's direction (the common keys' E and Q): up from neutral is
 * a lift into first, up from first a full press through neutral to second, higher gears a press; down to first is a
 * lift, down from first a half press into neutral. None past the ends.
 */
export function bulletGearStep(
  gear: BulletGear,
  step: 1 | -1,
): BulletGear | undefined {
  if (step === 1) {
    if (gear === '4') return undefined;
    return pedalGear(gear, gear === 'N' ? 'up' : 'down');
  }
  if (gear === 'N') return undefined;
  return gear === '1' ? pedalGear(gear, 'down', true) : pedalGear(gear, 'up');
}

/** The neutral finder: pressed stopped (or nearly), it drops it into neutral from any gear. */
export function neutralFinder(
  bullet: Bullet,
  gear: BulletGear,
): { gear: BulletGear; ok: boolean } {
  if (Math.abs(bullet.speed) > 1) return { gear, ok: false };
  return { gear: 'N', ok: true };
}

/** A stand down (the centre one only stopped; it is heaved up), the side one (it leans onto it), or both up. */
export function setBulletStand(bullet: Bullet, stand: BulletStand): Bullet {
  const set = setTwoWheelerStands(bullet, BULLET.sideStand, stand);
  return set === bullet ? bullet : { ...set, stand };
}

/** Picked up after falling over: upright on its wheels. */
export const pickUpBullet = (bullet: Bullet): Bullet =>
  pickUpTwoWheeler(bullet);

/** The exhaust's smoke 0–1: a four-stroke barely smokes; blue worn, black choked or flooded. */
export const bulletSmoke = bulletExhaust;

const step = createVehicleStep(BULLET_DEFINITION);

/** One step of `seconds`: the controls in, the Bullet out (a frame of no time only clears its events). */
export function stepBullet(
  bullet: Bullet,
  controls: BulletControls,
  seconds: number,
  world: BulletWorld,
  random: () => number = Math.random,
): Bullet {
  if (!(clamp(seconds, 0, BULLET_MAX_FRAME) > 0))
    return BULLET_DEFINITION.begin(bullet);
  const input: BulletInput = {
    ...controls,
    manualClutch: controls.manualClutch ?? true,
    open: {
      toolbox: controls.open?.toolbox ?? false,
      'battery-box': controls.open?.['battery-box'] ?? false,
    },
    seats: seatsOf(bullet),
    driver: bullet.rider,
    sideSaddle: bullet.pillion === 'side-saddle',
    goods: bullet.goods,
    random,
  };
  return step(bullet, input, seconds, world);
}
