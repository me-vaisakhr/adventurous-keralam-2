import type { ContactBody } from './contact/world.js';
import { noCrash, type CrashRecord } from './crash.js';
import { intactBody, type BodyDamage } from './dents.js';
import { TYRE_SIZES, type TyreGround } from './tyre.js';
import type { AutoClutch } from './vehicle/auto-clutch.js';
import { SCOOTER_CRASH_SEATS } from './vehicle/chetak-crash.js';
import {
  CHETAK_DEFINITION,
  CHETAK_MAX_FRAME,
  chetakLight,
  chetakLoad,
  chetakWheelLoads,
  type ChetakInput,
  type ChetakLamp,
  type ChetakOpening,
} from './vehicle/chetak-definition.js';
import { ignitionSparks } from './vehicle/electrics.js';
import { engineFriction, engineTorque } from './vehicle/engine.js';
import { tapFeeds, type Tap } from './vehicle/fuel.js';
import { checkShift } from './vehicle/gearbox.js';
import { kickOver } from './vehicle/kick.js';
import type { RidingAssist } from './vehicle/kit/assist.js';
import { createVehicleStep } from './vehicle/kit/pipeline.js';
import {
  pickUpTwoWheeler,
  setTwoWheelerStand,
  tipTwoWheeler,
  twoWheelerGroundLift,
  twoWheelerLeanFor,
  type TwoWheelerCorner,
  type TwoWheelerState,
} from './vehicle/kit/two-wheeler.js';
import type { Obstacle } from './vehicle/obstacles.js';
import {
  CHETAK,
  CHETAK_BODY,
  CHETAK_ENGINE,
  CHETAK_GEARBOX,
  CHETAK_GEARS,
  CHETAK_IGNITION,
  CHETAK_KICK,
  CHETAK_LYING_LEAN,
  CHETAK_TWO_STROKE,
  type ChetakGear,
} from './vehicle/specs/chetak.js';
import type { TyreState } from './vehicle/tyres.js';
import { twoStrokeSmoke } from './vehicle/two-stroke.js';
import { RPM, clamp } from './vehicle/units.js';
import type { Wading } from './vehicle/wading.js';

/**
 * The 1980s Bajaj Chetak, the Indian-built Vespa (its figures: vehicle/specs/chetak.ts), on the vehicle kit (migrations
 * plan phase 2): `stepScooter` is the kit's pipeline over its definition (vehicle/chetak-definition.ts) on the shared
 * two-wheeler body (vehicle/kit/two-wheeler.ts). Ridden, the rider holds it at the lean its turn needs and puts a foot
 * down to stop; left without one it stands on its centre stand or falls over. Too fast into a turn for the tyres it
 * washes out and slides down; a hard knock throws it over. A flooded engine is cleared by the old trick: tip it on its
 * side and kick. The lights run off the flywheel magneto alone (no battery): brighter with the revs, dark when stopped.
 * Every name it always had is kept here.
 */

export { CHETAK };
export {
  SCOOTER_CRASH_PARTS,
  SCOOTER_CRASH_SEATS,
  scooterCircles,
  scooterCrashBody,
  scooterCrashSeats,
} from './vehicle/chetak-crash.js';

export type ScooterGear = ChetakGear;
export const SCOOTER_GEARS: readonly ScooterGear[] = CHETAK_GEARS;
export type ScooterWheel = 'front' | 'rear';
export const SCOOTER_WHEELS: readonly ScooterWheel[] = ['front', 'rear'];
export type Pillion = 'none' | 'astride' | 'side-saddle';
export type ScooterLamp = ChetakLamp;
/** Its tyres: the shared tyre state (vehicle/tyres.ts), so the Workshop's jobs and the shared look apply. */
export type ScooterTyre = TyreState;
export type ScooterCorner = TwoWheelerCorner;

export interface ScooterBars {
  twist: number;
  left: number;
  right: number;
}

/** Its crash damage and those hurt are crash.ts's record (spread in); its motion the two-wheeler body's. */
export interface Scooter extends TwoWheelerState, CrashRecord {
  /** The bars bent in a hard crash: twisted on the column (rad, + to its left), each arm bent back and up (rad). */
  bars: ScooterBars;
  engine: 'stopped' | 'running' | 'seized';
  runningFor: number;
  /** Since the engine last ran (s): its last turns judder (the shake). */
  stoppedFor: number;
  flooded: number;
  plug: number;
  wear: number;
  mix: number;
  /** The cylinder head (°C); petrol in the tank (L). */
  head: number;
  fuel: number;
  tyres: Record<ScooterWheel, ScooterTyre>;
  corners: Record<ScooterWheel, ScooterCorner>;
  lamp: ScooterLamp;
  /** The headlamp's brightness now 0–1; the exhaust's smoke 0–1. */
  light: number;
  smoke: number;
  /** The twist grip's gear as the last frame ended; the automatic clutch and its last notified reason. */
  gear: ScooterGear;
  auto: AutoClutch;
  autoReason: string;
  /** The seat over the tank and the glovebox's lid, each 0 shut – 1 open. */
  open: Record<ChetakOpening, number>;
  /** The engine shake's phase (rad, vibration.ts). */
  shakePhase: number;
  /** Who and what it carries. */
  rider: boolean;
  pillion: Pillion;
  child: boolean;
  goods: number;
  body: BodyDamage;
  damage: number;
  wading?: Wading;
}

export interface ScooterControls {
  /** 0–1 each: the right grip; the front brake's lever; the rear brake's pedal; the clutch lever (1 fully in). */
  throttle: number;
  front: number;
  rear: number;
  clutch: number;
  /**
   * The rider works the clutch lever (`clutch`) themselves; otherwise the shared automatic clutch does (auto-clutch.ts),
   * telling the rider when. Absent: the rider's own lever.
   */
  manualClutch?: boolean;
  gear: ScooterGear;
  /** Handlebar (rad at the front wheel, + to the left). */
  steer: number;
  choke: boolean;
  tap: Tap;
  kill: boolean;
  lights: boolean;
  /** Walked back by the rider's feet 0–1 (walk-back.ts). */
  walkBack: number;
  /** The seat (over the tank) and the glovebox wanted open; absent, shut. */
  open?: Partial<Record<ChetakOpening, boolean>>;
  /** The Riding assist (vehicle/kit/assist.ts); absent rides it as `real`. */
  assist?: RidingAssist;
}

export const SCOOTER_IDLE: ScooterControls = {
  throttle: 0,
  front: 0,
  rear: 0,
  clutch: 0,
  manualClutch: true,
  gear: 'N',
  steer: 0,
  choke: false,
  tap: 'on',
  kill: false,
  lights: false,
  walkBack: 0,
};

export interface ScooterWorld {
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

export const SCOOTER_RPM = RPM;
/** The clutch lever counts as pulled for a clean change from here. */
const CLUTCH_PULLED = 0.7;

export function newScooter(x = 0, z = 0, heading = 0): Scooter {
  const tyre = (): ScooterTyre => ({
    kPa: TYRE_SIZES.scooter.working,
    leak: 'none',
    tread: 1,
    ruined: false,
  });
  const corner = (): ScooterCorner => ({
    compression: 0,
    rate: 0,
    wornDamper: false,
  });
  return settleScooter({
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
    standDown: true,
    tipped: false,
    engine: 'stopped',
    engineSpin: 0,
    runningFor: 0,
    stoppedFor: 60,
    flooded: 0,
    plug: 0,
    wear: 0,
    mix: CHETAK.mix.right,
    head: 30,
    fuel: CHETAK.tank,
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
    open: { seat: 0, glovebox: 0 },
    shakePhase: 0,
    rider: false,
    pillion: 'none',
    child: false,
    goods: 0,
    body: intactBody(),
    damage: 0,
    events: [],
    odometer: 0,
    ...noCrash(SCOOTER_CRASH_SEATS.length),
  });
}

/** Who sits where (the kit's seats: the rider drives). */
const seatsOf = (scooter: Pick<Scooter, 'rider' | 'pillion' | 'child'>) => [
  scooter.rider,
  scooter.pillion !== 'none',
  scooter.child,
];

/** Its mass (kg), the share of it on the rear wheel, the weight's centre height (m). */
export function scooterLoad(scooter: Scooter): {
  mass: number;
  rearShare: number;
  height: number;
} {
  return chetakLoad(seatsOf(scooter), scooter.goods);
}

/** Each wheel's load (N) standing. */
export function scooterWheelLoad(
  scooter: Scooter,
): Record<ScooterWheel, number> {
  return chetakWheelLoads(seatsOf(scooter), scooter.goods);
}

/** The springs settled under the load. */
export function settleScooter(scooter: Scooter): Scooter {
  const loads = scooterWheelLoad(scooter);
  return {
    ...scooter,
    corners: {
      front: {
        ...scooter.corners.front,
        compression: Math.min(
          CHETAK.suspension.travel.front,
          loads.front / CHETAK.suspension.front,
        ),
        rate: 0,
      },
      rear: {
        ...scooter.corners.rear,
        compression: Math.min(
          CHETAK.suspension.travel.rear,
          loads.rear / CHETAK.suspension.rear,
        ),
        rate: 0,
      },
    },
  };
}

/** The engine's torque (N·m) at `rpm` and a throttle opening 0–1; a worn engine makes less (engine.ts). */
export const scooterTorque = (rpm: number, opening: number, wear = 0): number =>
  engineTorque(CHETAK_ENGINE, rpm, opening, wear);

/** Its friction (N·m) at `rpm` (a two-stroke's: the throttle barely brakes it). */
export const scooterFriction = (rpm: number): number =>
  engineFriction(CHETAK_ENGINE, rpm, 1);

/** The lean (rad) a turn needs at a speed: tan(lean) = v² tan(steer) / (wheelbase g). */
export const leanFor = (speed: number, steer: number): number =>
  twoWheelerLeanFor(CHETAK_BODY, speed, steer);

/**
 * The lean (rad) it comes to rest at, down on its side: where its cowl at the back and its legshield's foot
 * at the front both touch (it rests on them, its weight inside them; the grip's end stays up in the air).
 */
export const SCOOTER_LYING_LEAN = CHETAK_LYING_LEAN;

/** How far (m) it must stand up off its tyres' line at a lean so nothing on its low side is below the ground. */
export const scooterGroundLift = (lean: number): number =>
  twoWheelerGroundLift(CHETAK_BODY, lean);

/** The headlamp off the flywheel magneto alone (no battery): dark stopped, dim at idle, bright with the revs. */
export const scooterLight = chetakLight;

/**
 * A kick on the kick-start lever (kick.ts): it spins the engine and may catch. It needs fuel through the tap, the
 * magneto's spark (not cut out), a clean enough plug, the choke out cold (and in warm, or it floods), and not flooded.
 * Tipped on its side, a kick clears the flooded crankcase and the float bowl refills: the old trick.
 */
export function kickStart(
  scooter: Scooter,
  controls: ScooterControls,
  random: () => number = Math.random,
): Scooter {
  const next = { ...scooter, events: [...scooter.events] };
  if (next.engine === 'seized') {
    next.events.push('seized-kick');
    return next;
  }
  if (next.engine === 'running' || next.fallen) return next;
  if (next.tipped) {
    // Tipped over, the kick blows the flooded charge out; righted, it starts clean.
    next.engineSpin = CHETAK_KICK.rpm / RPM;
    next.flooded = Math.max(0, next.flooded - 0.5);
    next.events.push('cleared');
    return next;
  }
  kickOver(
    CHETAK_KICK,
    CHETAK_ENGINE.idle,
    next,
    {
      fuelled: tapFeeds(controls.tap, next.fuel, CHETAK.reserve),
      choke: controls.choke,
      spark:
        !controls.kill && ignitionSparks(CHETAK_IGNITION, 0, CHETAK_KICK.rpm),
    },
    random,
  );
  return next;
}

/**
 * Whether a gear change on the twist grip is clean (gearbox.ts): with the engine running, the clutch lever in. Its
 * constant-mesh box takes a gear rolling back with the lever in, so only the crunch is guarded.
 */
export function canShiftScooter(
  scooter: Scooter,
  controls: ScooterControls,
  to: ScooterGear,
): { ok: boolean; why?: string } {
  if (to === controls.gear) return { ok: true };
  const outcome = checkShift(CHETAK_GEARBOX, to, {
    clutchDown: controls.clutch >= CLUTCH_PULLED,
    turning: scooter.engine === 'running',
    speed: Math.max(0, scooter.speed),
  });
  return outcome.ok
    ? { ok: true }
    : { ok: false, why: 'crunch: clutch lever not pulled' };
}

/** Down onto the centre stand (stopped only) or off it (rocked forward). */
export const setStand = (scooter: Scooter, down: boolean): Scooter =>
  setTwoWheelerStand(scooter, down);

/** Tipped onto its left side by hand (the starting trick), or set upright again. */
export const tipOver = (scooter: Scooter, tipped: boolean): Scooter =>
  tipTwoWheeler(scooter, tipped);

/** Picked up after falling over: upright on its wheels. */
export const pickUpScooter = (scooter: Scooter): Scooter =>
  pickUpTwoWheeler(scooter);

/** The exhaust's smoke 0–1: a two-stroke always smokes a little; more worked hard, cold, choked, over-oiled, worn, fouled. */
export function scooterSmoke(
  scooter: Pick<Scooter, 'mix' | 'wear' | 'plug' | 'head' | 'engine'>,
  load: number,
  choke: boolean,
): number {
  return twoStrokeSmoke(
    CHETAK_TWO_STROKE,
    scooter,
    scooter.engine === 'running',
    load,
    choke,
  );
}

const step = createVehicleStep(CHETAK_DEFINITION);

/** One step of `seconds`: the controls in, the scooter out (a frame of no time only clears its events). */
export function stepScooter(
  scooter: Scooter,
  controls: ScooterControls,
  seconds: number,
  world: ScooterWorld,
  random: () => number = Math.random,
): Scooter {
  if (!(clamp(seconds, 0, CHETAK_MAX_FRAME) > 0))
    return CHETAK_DEFINITION.begin(scooter);
  const input: ChetakInput = {
    ...controls,
    manualClutch: controls.manualClutch ?? true,
    open: {
      seat: controls.open?.seat ?? false,
      glovebox: controls.open?.glovebox ?? false,
    },
    seats: seatsOf(scooter),
    driver: scooter.rider,
    goods: scooter.goods,
    random,
  };
  return step(scooter, input, seconds, world);
}
