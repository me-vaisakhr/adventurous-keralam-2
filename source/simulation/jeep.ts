import { noCrash, type CrashReport, type Severity } from './crash.js';
import { intactBody, type BodyDamage } from './dents.js';
import type { AutoClutch } from './vehicle/auto-clutch.js';
import { GAUGES_AT_REST, type Gauges } from './vehicle/gauges.js';
import { TYRE_SIZES } from './tyre.js';
import {
  dieselFriction,
  dieselTorque,
  type DieselKey,
} from './vehicle/diesel.js';
import {
  JEEP_DEFINITION,
  JEEP_MAX_FRAME,
  type JeepInput,
} from './vehicle/jeep-definition.js';
import { jeepLoad } from './vehicle/jeep-load.js';
import { createVehicleStep } from './vehicle/kit/pipeline.js';
import {
  AXLE_WHEELS,
  REAR_AXLE,
  axleFigures,
  axleGround,
  axleTyreSag,
  rideAxles,
  settleAxles,
  spinningAxleWheels,
  tipsPast,
  type AxleWheel,
  type AxleWheelState,
  type FourWheelDriveVehicle,
  type FourWheelDriveWorld,
} from './vehicle/kit/four-wheel-drive.js';
import type { StrikeWorld } from './vehicle/kit/crash.js';
import type { Obstacle } from './vehicle/obstacles.js';
import {
  CJ500D,
  JEEP_BODY,
  JEEP_ENGINE,
  type JeepCargo,
  type JeepGear,
} from './vehicle/specs/jeep.js';
import { clamp } from './vehicle/units.js';

/**
 * The 1980s Mahindra CJ 500 D, the short Kerala hill jeep (vehicle/specs/jeep.ts has its figures): a ladder frame, solid
 * axles on leaf springs, a diesel through a four-speed box and a part-time transfer case (2H, 4H, N, 4L) to open
 * differentials front and rear, the front hubs free-wheeling until turned to LOCK by hand. Each wheel has its own load,
 * spin and grip: on a diagonal ditch a wheel hangs in the air, its open differential lets it spin and the other on that
 * axle stops; in 4H with the hubs locked the front axle pulls too (but with no centre differential, it winds up and
 * scrubs turning on dry tar); 4L multiplies the torque to crawl and climb. Glow plugs warm it to start; the stop knob
 * cuts its fuel. It carries people on its two front seats and the short side benches, cargo in its small tub, luggage on
 * a roof rack (high: it tips sooner) and a trailer on its hitch (reversed, it can jackknife).
 *
 * On the vehicle kit (migrations plan phase 5): `stepJeep` is the kit's pipeline over `JEEP_DEFINITION`
 * (vehicle/jeep-definition.ts): the four-wheel-drive body (vehicle/kit/four-wheel-drive.ts), the diesel add-on
 * (vehicle/diesel.ts), the shared wading, its transfer case and hubs as hooks. This file keeps its state, its controls,
 * `newJeep` and every name other code uses.
 */

export {
  CJ500D,
  JEEP_CARGO,
  JEEP_CRASH_PARTS,
  JEEP_GEARS,
  TUB_FLOOR,
  WHEEL_AT,
} from './vehicle/specs/jeep.js';
export type { JeepCargo, JeepGear } from './vehicle/specs/jeep.js';
export {
  cargoFloor,
  cargoMass,
  isCargo,
  jeepLoad,
} from './vehicle/jeep-load.js';
export {
  JEEP_CRASH_SEATS,
  jeepCircles,
  jeepCrashBody,
  jeepCrashSeats,
} from './vehicle/jeep-crash.js';
export { jeepRatio } from './vehicle/jeep-definition.js';
export { wheelContact } from './vehicle/kit/four-wheel-drive.js';

export type JeepWheel = AxleWheel;
export const JEEP_WHEELS: readonly JeepWheel[] = AXLE_WHEELS;
export type Transfer = '2H' | '4H' | 'N' | '4L';
export const TRANSFERS: readonly Transfer[] = ['2H', '4H', 'N', '4L'];
export type Hubs = 'free' | 'locked';
export type JeepKey = DieselKey;
export type JeepTop = 'full' | 'curtains-up' | 'frame' | 'off';

/** A wheel: its spin, its load and spring, its tyre (the shared tyre state). */
export type JeepWheelState = AxleWheelState;

export interface JeepTrailer {
  /** Its load (kg); its heading (rad, as the jeep's). */
  load: number;
  heading: number;
}

export interface Jeep extends FourWheelDriveVehicle {
  x: number;
  z: number;
  /** Heading (rad, 0 along +x, + toward -z); speed along it (m/s); acceleration; turn rate; lateral acceleration (m/s², + left). */
  heading: number;
  speed: number;
  accel: number;
  yawRate: number;
  lateral: number;
  /** Rolled over onto a side (-1 left, +1 right); 0 on its wheels. */
  rolled: number;
  wheels: Record<JeepWheel, JeepWheelState>;
  engine: 'stopped' | 'cranking' | 'running' | 'seized';
  engineSpin: number;
  runningFor: number;
  /** Since it stopped (s): the shake settling. */
  stoppedFor: number;
  /** The glow plugs' heat (0–1); the coolant (°C); diesel (L); the battery (A·h); wear (0–1). */
  glow: number;
  coolant: number;
  fuel: number;
  charge: number;
  wear: number;
  /** Run dry while running: air in the injection pump's lines; it will not fire until bled (`bleedJeep`). */
  airlocked: boolean;
  transfer: Transfer;
  hubs: Hubs;
  /** The gear the driver has in (kept from the controls); the shared automatic clutch and what it last said. */
  gear: JeepGear;
  auto: AutoClutch;
  autoReason: string;
  /** People aboard, the driver among them; cargo in the tub; luggage on the roof rack (kg). */
  people: number;
  cargo: Partial<Record<JeepCargo, number>>;
  roof: number;
  top: JeepTop;
  windscreen: 'up' | 'folded';
  trailer: JeepTrailer | undefined;
  /** A trailer folded hard against the jeep (reversing). */
  jackknifed: boolean;
  body: BodyDamage;
  damage: number;
  events: string[];
  odometer: number;
  /** Crash damage (crash.ts's record): the parts broken; each seat's person hurt and whether they were thrown out;
   * the last impact (on the step it happened); how many it has had (seeding each one's chances). */
  broken: string[];
  injuries: Severity[];
  thrown: boolean[];
  crash: JeepCrash | undefined;
  crashes: number;
  /** The dashboard (gauges.ts): the speedometer, the fuel and temperature gauges, the oil and charge lamps. */
  gauges: Gauges;
  /** The engine shake's phase (vibration.ts), for the model. */
  shakePhase: number;
}

export type JeepCrash = CrashReport;

export interface JeepControls {
  /** 0–1: the accelerator, the brake pedal, the clutch pedal (1 down). */
  throttle: number;
  brake: number;
  clutch: number;
  /** The driver works the clutch pedal (Shift); otherwise the shared automatic clutch does (vehicle/auto-clutch.ts). */
  manualClutch: boolean;
  gear: JeepGear;
  /** The front wheels' turn (rad, + left). */
  steer: number;
  key: JeepKey;
  /** The stop knob pulled: no fuel. */
  stop: boolean;
  handbrake: boolean;
  lights: boolean;
}

export const JEEP_IDLE: JeepControls = {
  throttle: 0,
  brake: 0,
  clutch: 0,
  manualClutch: true,
  gear: 'N',
  steer: 0,
  key: 'off',
  stop: false,
  handbrake: true,
  lights: false,
};

export interface JeepWorld extends FourWheelDriveWorld, StrikeWorld {
  obstacles: readonly Obstacle[];
}

export const JEEP_RPM = 60 / (2 * Math.PI);
/** Its body's figures worked out once (the springs' rest, the tyre's stiffness). */
const FIGURES = axleFigures(JEEP_BODY);
const LEVEL = () => 0;

export function newJeep(x = 0, z = 0, heading = 0): Jeep {
  const wheel = (): JeepWheelState => ({
    spin: 0,
    turned: 0,
    load: 0,
    compression: 0,
    hang: 0,
    kPa: TYRE_SIZES.jeep.working,
    leak: 'none',
    tread: 1,
    ruined: false,
  });
  return settleJeep({
    x,
    z,
    heading,
    speed: 0,
    accel: 0,
    yawRate: 0,
    lateral: 0,
    sideSpeed: 0,
    sideslip: 0,
    steered: 0,
    heave: 0,
    pitch: 0,
    roll: 0,
    heaveRate: 0,
    pitchRate: 0,
    rollRate: 0,
    rolled: 0,
    wheels: { FL: wheel(), FR: wheel(), RL: wheel(), RR: wheel() },
    engine: 'stopped',
    engineSpin: 0,
    runningFor: 0,
    stoppedFor: 60,
    glow: 0,
    coolant: 30,
    fuel: CJ500D.tank,
    charge: CJ500D.battery.capacity * 0.9,
    wear: 0,
    airlocked: false,
    transfer: '2H',
    hubs: 'free',
    gear: 'N',
    auto: { dip: 0, engaged: false, moving: 0, reason: undefined },
    autoReason: '',
    people: 1,
    cargo: {},
    roof: 0,
    top: 'off',
    windscreen: 'up',
    trailer: undefined,
    jackknifed: false,
    body: intactBody(),
    damage: 0,
    events: [],
    odometer: 0,
    ...noCrash(CJ500D.seats),
    gauges: { ...GAUGES_AT_REST },
    shakePhase: 0,
  });
}

/**
 * The body settled on its four springs over the ground (each wheel's height from `ground`), with the load's weight and
 * the turn's and the acceleration's transfer: a solved heave, pitch and roll, each wheel's load. A wheel past its
 * spring's droop hangs (no load): on a diagonal ditch one front and the opposite rear wheel can lift.
 */
export function settleJeep(
  jeep: Jeep,
  ground: (wheel: JeepWheel) => number = LEVEL,
): Jeep {
  const next: Jeep = { ...jeep };
  settleAxles(FIGURES, next, jeepLoad(jeep), ground);
  return next;
}

/**
 * The body riding its springs and shock absorbers for `seconds` over the ground under each wheel: heave, pitch and
 * roll with its mass and inertia, pushed by each spring (and its damper while it carries), against its weight and the
 * turn's and the acceleration's transfer.
 */
export function rideJeep(
  jeep: Jeep,
  ground: (wheel: JeepWheel) => number,
  seconds: number,
): Jeep {
  const next: Jeep = { ...jeep };
  rideAxles(FIGURES, next, jeepLoad(jeep), ground, seconds);
  return next;
}

/** The diesel's torque (N·m) at `rpm` and its fuel 0–1 (the governor's rack); a worn engine makes less. */
export const jeepTorque = (rpm: number, fuel: number, wear = 0): number =>
  dieselTorque(JEEP_ENGINE, rpm, fuel, wear);

/** Its pumping and friction (N·m): a diesel's compression brakes it hard off the fuel. */
export const jeepFriction = (rpm: number): number =>
  dieselFriction(JEEP_ENGINE, rpm);

/** The wheels the engine drives: always the rear; the front too in 4H or 4L with the hubs locked. */
export function drivenWheels(
  transfer: Transfer,
  hubs: Hubs,
): readonly JeepWheel[] {
  if (transfer === 'N') return [];
  if ((transfer === '4H' || transfer === '4L') && hubs === 'locked')
    return JEEP_WHEELS;
  return REAR_AXLE;
}

/**
 * The transfer lever moved: 2H and 4H change rolling slowly (clutch in);
 * N and 4L only stopped. In 4H or 4L with the hubs free, nothing drives the
 * front: it goes on as in 2H.
 */
export function shiftTransfer(
  jeep: Jeep,
  to: Transfer,
): { jeep: Jeep; ok: boolean; why?: string } {
  if (to === jeep.transfer) return { jeep, ok: true };
  const moving = Math.abs(jeep.speed) > 0.3;
  if ((to === '4L' || to === 'N' || jeep.transfer === '4L') && moving)
    return { jeep, ok: false, why: 'stop first for low range or neutral' };
  if (Math.abs(jeep.speed) > 8)
    return { jeep, ok: false, why: 'too fast to shift the transfer' };
  return { jeep: { ...jeep, transfer: to }, ok: true };
}

/** Its fuel system bled of air (the Workshop): with diesel in the tank, it can fire again. */
export function bleedJeep(jeep: Jeep): {
  jeep: Jeep;
  ok: boolean;
  why?: string;
} {
  if (jeep.fuel <= 0)
    return { jeep, ok: false, why: 'no diesel in the tank to bleed it with' };
  return { jeep: { ...jeep, airlocked: false }, ok: true };
}

/** Both front hubs turned by hand (out of the jeep, stopped). */
export function turnHubs(
  jeep: Jeep,
  to: Hubs,
): { jeep: Jeep; ok: boolean; why?: string } {
  if (Math.abs(jeep.speed) > 0.2)
    return { jeep, ok: false, why: 'stop to get out and turn the hubs' };
  return { jeep: { ...jeep, hubs: to }, ok: true };
}

/**
 * How much lower than when pumped its hub sits on a tyre at `kPa` carrying `load` (N): flat, it sits down on the
 * folded rubber (wheel-visual.ts squashes the tyre to match; the body settles with it in `rideJeep`).
 */
export const tyreSag = (kPa: number, load: number): number =>
  axleTyreSag(FIGURES, kPa, load);

/**
 * The lateral acceleration (m/s²) past which it tips: the track's half over its weight's height, less what the body's
 * lean on its springs (rad) has carried the weight out toward the outer wheels.
 */
export const tippingLateral = (height: number, roll = 0): number =>
  tipsPast(CJ500D.track, height, roll);

/** A wheel spinning while its ground goes by far slower: what spins (for the readout and the mud). */
export const spinning = (jeep: Jeep): JeepWheel[] =>
  spinningAxleWheels(JEEP_BODY, jeep);

const STEP = createVehicleStep(JEEP_DEFINITION);

/** The kit's input for a frame: the controls, who is aboard (seat 0 drives), its load and what it tows. */
function jeepInput(jeep: Jeep, controls: JeepControls): JeepInput {
  const people = Math.min(jeep.people, CJ500D.seats);
  return {
    ...controls,
    seats: Array.from(
      { length: CJ500D.seats },
      (_, k) => k < people && !jeep.thrown[k],
    ),
    driver: false,
    load: jeepLoad(jeep),
    towed: jeep.trailer ? CJ500D.trailer.mass + jeep.trailer.load : 0,
  };
}

/** One step of `seconds`: the controls in, the jeep out. A frame of no time only rides its springs for none. */
export function stepJeep(
  jeep: Jeep,
  controls: JeepControls,
  seconds: number,
  world: JeepWorld,
): Jeep {
  const total = clamp(seconds, 0, JEEP_MAX_FRAME);
  if (!(total > 0)) {
    const next: Jeep = {
      ...jeep,
      wheels: { ...jeep.wheels },
      events: [],
      crash: undefined,
    };
    rideAxles(
      FIGURES,
      next,
      jeepLoad(jeep),
      axleGround(JEEP_BODY, jeep, world.heightAt ?? LEVEL),
      total,
    );
    return next;
  }
  return STEP(jeep, jeepInput(jeep, controls), seconds, world);
}
