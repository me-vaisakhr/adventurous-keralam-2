import { noCrash, type CrashRecord } from './crash.js';
import { intactBody, type BodyDamage } from './dents.js';
import { TYRE_SIZES, type TyreGround } from './tyre.js';
import type { VehicleLayout } from './vehicle-fire.js';
import type { AutoClutch } from './vehicle/auto-clutch.js';
import { AUTO_CRASH_SEATS } from './vehicle/autorickshaw-crash.js';
import {
  AUTO_DEFINITION,
  AUTO_MAX_FRAME,
  autoExhaust,
  autoLampLight,
  autoLoadOf,
  autoWheelLoads,
  type AutoInput,
  type AutoWheel,
  type AutoWorld,
  type HeadLamp,
  type RainSheet,
  type SheetSide,
} from './vehicle/autorickshaw-definition.js';
import { ignitionSparks } from './vehicle/electrics.js';
import { engineFriction, engineTorque } from './vehicle/engine.js';
import { tapFeeds, type Tap } from './vehicle/fuel.js';
import { checkShift } from './vehicle/gearbox.js';
import { kickOver } from './vehicle/kick.js';
import type { RidingAssist } from './vehicle/kit/assist.js';
import { createVehicleStep } from './vehicle/kit/pipeline.js';
import {
  THREE_WHEELS,
  rightThreeWheel,
  settleThreeWheel,
  threeWheelBump,
  threeWheelTipThreshold,
  type ThreeWheelCorner,
  type ThreeWheelSpring,
  type ThreeWheelState,
} from './vehicle/kit/three-wheel.js';
import {
  AUTO,
  AUTO_BODY,
  AUTO_ENGINE,
  AUTO_GEARBOX,
  AUTO_GEARS,
  AUTO_IGNITION,
  AUTO_PULL,
  type AutoGear,
} from './vehicle/specs/autorickshaw.js';
import type { TyreState } from './vehicle/tyres.js';
import { RPM, clamp } from './vehicle/units.js';
import type { Wading } from './vehicle/wading.js';

/**
 * A 1980 Bajaj autorickshaw, the three-wheeler built from the Vespa scooter (its figures: vehicle/specs/autorickshaw.ts),
 * on the vehicle kit (migrations plan phase 4): `stepAutorickshaw` is the kit's pipeline over its definition
 * (vehicle/autorickshaw-definition.ts) on the shared three-wheel body (vehicle/kit/three-wheel.ts). It is started by a
 * pull on the starter lever (the choke out when cold; too many pulls with the choke out floods it), runs on premix,
 * idles about 1200 rpm and stalls when dragged down; four gears on the twist grip with the clutch lever, reverse by its
 * own lever. Three wheels tip far sooner than four: past the sideways pull its stability triangle allows a wheel lifts
 * and it goes over. Its rain sheets roll down each side. Every name it always had is kept here.
 */

export { AUTO, AUTO_GEARS, type AutoGear };
export {
  AUTO_CRASH_PARTS,
  AUTO_CRASH_SEATS,
  autoCircles,
  autoCrashBody,
  autoCrashSeats,
} from './vehicle/autorickshaw-crash.js';
export type { AutoWheel, HeadLamp, RainSheet, SheetSide };
export type { AutoWorld };

export const AUTO_WHEELS: readonly AutoWheel[] = THREE_WHEELS;
export type FuelTap = Tap;
export type AutoEngine = 'stopped' | 'running' | 'seized';
export type Spring = ThreeWheelSpring;
/** Its tyres: the shared tyre state (vehicle/tyres.ts), so the Workshop's jobs and the shared look apply. */
export type AutoTyre = TyreState;
export type Corner = ThreeWheelCorner;

/** Its crash damage and those hurt are crash.ts's record (spread in); its motion the three-wheel body's. */
export interface Autorickshaw extends ThreeWheelState, CrashRecord {
  engine: AutoEngine;
  /** How long it has run since it caught (s); since it last ran (s: its last turns judder); its head's heat (°C). */
  runningFor: number;
  stoppedFor: number;
  head: number;
  /** Wear 0–1: harder starting, less power, more smoke. */
  wear: number;
  /** Petrol in the tank (L), the oil's share in it, flooding 0–1, the plug's fouling 0–1. */
  fuel: number;
  mix: number;
  flooded: number;
  plug: number;
  tyres: Record<AutoWheel, AutoTyre>;
  corners: Record<AutoWheel, Corner>;
  lamp: HeadLamp;
  /** Headlamp brightness 0–1 now; the exhaust's smoke 0–1 now. */
  light: number;
  smoke: number;
  /** The gear as the last frame ended; the automatic clutch and its last notified reason. */
  gear: AutoGear;
  auto: AutoClutch;
  autoReason: string;
  /** Who rides: the driver, passengers 0–3 on the back bench, luggage (kg). */
  driver: boolean;
  passengers: number;
  luggage: number;
  /** The old right-side curtain down 0–1; the engine cover open 0–1. */
  curtain: number;
  engineCover: number;
  /** Its rain sheets each side, and how much rain they let onto the bench (0–1). */
  sheets: Record<SheetSide, RainSheet>;
  rainIn: number;
  damage: { front: number; rear: number; sides: number };
  /** Its dents and its glass (dents.ts). */
  body: BodyDamage;
  /** The engine shake's phase (rad, vibration.ts). */
  shakePhase: number;
  wading?: Wading;
}

export interface AutoControls {
  /** 0–1 each: the right grip twisted; the foot pedal; the front brake's lever on the right bar; the clutch lever pulled (1 fully in). */
  throttle: number;
  brake: number;
  frontLever: number;
  clutch: number;
  /**
   * The driver works the clutch lever (`clutch`) themselves; otherwise the shared automatic clutch does (auto-clutch.ts),
   * telling them when. Absent: the driver's own lever.
   */
  manualClutch?: boolean;
  parked: boolean;
  gear: AutoGear;
  /** Handlebar (rad at the front wheel), + to the left. */
  steer: number;
  choke: boolean;
  tap: FuelTap;
  lights: boolean;
  /** Ignition: the cut-out button pressed stops it. */
  kill: boolean;
  curtain: boolean;
  engineCover: boolean;
  /** Each rain sheet wanted down (0 up, 0.5 tied halfway, 1 down), and a passenger peeking round it; absent, up. */
  sheets?: Partial<Record<SheetSide, number>>;
  peek?: Partial<Record<SheetSide, boolean>>;
  /** The Riding assist (vehicle/kit/assist.ts); absent rides it as `real`. */
  assist?: RidingAssist;
}

export { RPM };
/** The clutch lever counts as pulled for a clean change from here. */
const CLUTCH_PULLED = 0.7;
/** The reverse lever goes in only at less than this (m/s). */
const REVERSE_BELOW = 0.5;

export const AUTO_IDLE: AutoControls = {
  throttle: 0,
  brake: 0,
  frontLever: 0,
  clutch: 0,
  parked: true,
  gear: 'N',
  steer: 0,
  choke: false,
  tap: 'on',
  lights: false,
  kill: false,
  curtain: false,
  engineCover: false,
};

export function newAutorickshaw(
  at: { x: number; z: number; heading: number },
  air = 28,
): Autorickshaw {
  const tyre = (): AutoTyre => ({
    kPa: TYRE_SIZES.autorickshaw.working,
    leak: 'none',
    tread: 1,
    ruined: false,
  });
  const corner = (): Corner => ({
    compression: 0,
    rate: 0,
    spring: 'good',
    wornDamper: false,
  });
  const auto: Autorickshaw = {
    ...at,
    speed: 0,
    accel: 0,
    wheelSpin: 0,
    yawRate: 0,
    sideSpeed: 0,
    sideslip: 0,
    steered: 0,
    turned: { front: 0, 'rear-left': 0, 'rear-right': 0 },
    engineSpin: 0,
    engine: 'stopped',
    runningFor: 0,
    stoppedFor: 60,
    head: air,
    wear: 0,
    fuel: 6,
    mix: AUTO.mix.right,
    flooded: 0,
    plug: 0,
    tyres: { front: tyre(), 'rear-left': tyre(), 'rear-right': tyre() },
    corners: {
      front: corner(),
      'rear-left': corner(),
      'rear-right': corner(),
    },
    roll: 0,
    pitch: 0,
    lifted: false,
    tipped: false,
    tippedTo: 0,
    lamp: 'ok',
    light: 0,
    smoke: 0,
    gear: 'N',
    auto: { dip: 0, engaged: false, moving: 0, reason: undefined },
    autoReason: '',
    driver: true,
    passengers: 0,
    luggage: 0,
    curtain: 0,
    engineCover: 0,
    sheets: { left: { down: 0, peek: 0 }, right: { down: 0, peek: 0 } },
    rainIn: 1,
    damage: { front: 0, rear: 0, sides: 0 },
    body: intactBody(),
    shakePhase: 0,
    events: [],
    odometer: 0,
    ...noCrash(AUTO_CRASH_SEATS.length),
  };
  // Settled on its springs.
  return settle(auto);
}

/** Its weight now (kg), the share on the rear wheels and its centre's height (m): passengers sit high over the rear. */
export function autoLoad(auto: Autorickshaw): {
  mass: number;
  rearShare: number;
  height: number;
} {
  return autoLoadOf(auto.driver, auto.passengers, auto.luggage);
}

/** Each wheel's static load (N). */
export function wheelLoad(auto: Autorickshaw): Record<AutoWheel, number> {
  return autoWheelLoads(auto.driver, auto.passengers, auto.luggage);
}

/** The springs pressed in by its load, at rest. */
export const settle = (auto: Autorickshaw): Autorickshaw =>
  settleThreeWheel(AUTO_BODY, auto, wheelLoad(auto));

/**
 * The sideways pull (as a share of g) at which it tips: its centre's distance in from the line joining the front
 * wheel's contact to the outer rear wheel's, over its height. Loaded high at the back it tips sooner.
 */
export function tipThreshold(auto: Autorickshaw): number {
  const { rearShare, height } = autoLoad(auto);
  return threeWheelTipThreshold(AUTO_BODY, rearShare, height);
}

/** Engine torque (N·m) at `rpm` and `opening` 0–1, before friction: a two-stroke's narrow, peaky curve (engine.ts). */
export const autoTorque = (rpm: number, opening: number, wear = 0): number =>
  engineTorque(AUTO_ENGINE, rpm, opening, wear);

/** The engine's own friction and pumping (N·m). */
export const autoFriction = (rpm: number): number =>
  engineFriction(AUTO_ENGINE, rpm, 1);

/** The headlamp's brightness 0–1 off the battery and the magneto (autorickshaw-definition.ts). */
export const lampLight = autoLampLight;

/** The exhaust's smoke 0–1 (two-stroke.ts). */
export const exhaustSmoke = autoExhaust;

/**
 * A pull on the starter lever (kick.ts: a pull works as a kick): it spins the engine and may catch. It needs fuel
 * through the tap, the magneto's spark (not cut out), a clean enough plug, and a mixture rich enough for its warmth
 * (the choke out cold); choked when warm it floods.
 */
export function pullStart(
  auto: Autorickshaw,
  controls: AutoControls,
  random: () => number = Math.random,
): Autorickshaw {
  const next = { ...auto, events: [...auto.events] };
  if (next.engine === 'seized') {
    next.events.push('seized-pull');
    return next;
  }
  if (next.engine === 'running') return next;
  kickOver(
    AUTO_PULL,
    AUTO_ENGINE.idle,
    next,
    {
      fuelled: tapFeeds(controls.tap, next.fuel, AUTO.reserve),
      choke: controls.choke,
      spark: !controls.kill && ignitionSparks(AUTO_IGNITION, 0, AUTO_PULL.rpm),
    },
    random,
    'pulled',
  );
  return next;
}

/**
 * Whether a gear change is clean: on the twist grip (gearbox.ts) with the engine running, the clutch lever in; the
 * reverse lever its own: only stopped, and only from neutral.
 */
export function canShiftAuto(
  auto: Autorickshaw,
  controls: AutoControls,
  to: AutoGear,
): { ok: boolean; why?: string } {
  if (to === controls.gear) return { ok: true };
  const outcome = checkShift(AUTO_GEARBOX, to, {
    clutchDown: controls.clutch >= CLUTCH_PULLED,
    turning: auto.engine === 'running',
    speed: 0,
  });
  if (!outcome.ok) return { ok: false, why: 'crunch: clutch lever not pulled' };
  return reverseLever(auto, controls, to);
}

/** The reverse lever beside the seat: only stopped, and only from neutral. */
function reverseLever(
  auto: Pick<Autorickshaw, 'speed'>,
  controls: Pick<AutoControls, 'gear'>,
  to: AutoGear,
): { ok: boolean; why?: string } {
  if (to === 'R' && Math.abs(auto.speed) > REVERSE_BELOW)
    return { ok: false, why: 'stop before reverse' };
  if (to === 'R' && controls.gear !== 'N')
    return { ok: false, why: 'reverse only from neutral' };
  return { ok: true };
}

/** The road's height under a wheel `metres` along: small waves, rougher on laterite and mud. */
export const bumpAt = (
  ground: TyreGround,
  metres: number,
  phase: number,
): number => threeWheelBump(AUTO_BODY.rough[ground], metres, phase);

const step = createVehicleStep(AUTO_DEFINITION);

/** Who sits where (the kit's seats: the driver, then the bench filled from its middle out, as crash.ts seats them). */
const seatsOf = (auto: Pick<Autorickshaw, 'driver' | 'passengers'>) => [
  auto.driver,
  auto.passengers >= 2,
  auto.passengers >= 1,
  auto.passengers >= 3,
];

/** One step of `seconds`: the controls in, the autorickshaw out (a frame of no time only clears its events). */
export function stepAutorickshaw(
  auto: Autorickshaw,
  controls: AutoControls,
  seconds: number,
  world: AutoWorld,
  random: () => number = Math.random,
): Autorickshaw {
  if (!(clamp(seconds, 0, AUTO_MAX_FRAME) > 0))
    return AUTO_DEFINITION.begin(auto);
  const input: AutoInput = {
    ...controls,
    manualClutch: controls.manualClutch ?? true,
    sheets: {
      left: controls.sheets?.left ?? 0,
      right: controls.sheets?.right ?? 0,
    },
    peek: {
      left: controls.peek?.left ?? false,
      right: controls.peek?.right ?? false,
    },
    seats: seatsOf(auto),
    driver: auto.driver,
    passengers: auto.passengers,
    luggage: auto.luggage,
    random,
  };
  return step(auto, input, seconds, world);
}

/**
 * A rain sheet let down and buttoned to the posts, in the air going past
 * (the auto's speed and the wind, m/s): stiff rexine, it bellies in by the
 * air's pressure against its stiffness and flutters faster and wider the
 * faster the air. Its belly and flutter (m) at the sheet's middle, and the
 * flutter's rate (Hz).
 */
export function sheetFlap(airflow: number): {
  belly: number;
  amplitude: number;
  hertz: number;
} {
  const v = Math.max(0, airflow);
  const pressure = 0.5 * 1.2 * v * v;
  // A stiff sheet held at its edges: about 2.5 kN/m² of pressure for each metre it bows.
  const belly = Math.min(0.06, pressure / 2500);
  const amplitude = Math.min(0.03, 0.00025 * v * v);
  return { belly, amplitude, hertz: v < 0.2 ? 0 : 0.8 + 0.3 * v };
}

/**
 * The single cylinder's shake on its rubber mounts, felt through the whole
 * auto: it fires every turn (a two-stroke), so the body jogs at the
 * firing rate, hardest at a lumpy idle and easing as the revs rise and the
 * flywheel smooths it; a worn engine shakes more, and a fouled plug's
 * missed beats give a jolt. Rounded, unverified amplitudes (about 1.5 mm
 * and a quarter of a degree at idle). At `t` seconds; none when it is not
 * running or lies on its side.
 */
export function engineShake(
  rpm: number,
  running: boolean,
  wear: number,
  plug: number,
  t: number,
): { amount: number; lift: number; roll: number; pitch: number } {
  if (!running || rpm < AUTO.engine.stall) {
    return { amount: 0, lift: 0, roll: 0, pitch: 0 };
  }
  const smooth = clamp((3500 - rpm) / (3500 - AUTO.engine.idle), 0, 1);
  let amount = (0.35 + 0.65 * smooth) * (1 + 0.6 * clamp(wear, 0, 1));
  const beat = (rpm / 60) * t;
  // A missed beat (a fouled plug): the next one lands harder.
  if (plug > 0.5) {
    const n = Math.floor(beat);
    const missed =
      Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1 < plug - 0.4;
    if (missed) amount *= 2.2;
  }
  const phase = 2 * Math.PI * beat;
  return {
    amount,
    lift: 0.0015 * amount * Math.sin(phase),
    roll: 0.004 * amount * Math.sin(phase + 1.1),
    pitch: 0.002 * amount * Math.sin(phase + 2.3),
  };
}

/**
 * Where its burnable things sit for vehicle-fire.ts, in its own frame (m;
 * from build_autorickshaw.py): the 8 L tank at the rear right beside the engine, the
 * two benches, the rexine hood, the three tyres (taken together), the
 * engine and its exhaust at the back; the paint's zones; the masses
 * (rounded, unverified).
 */
export const AUTO_FIRE_LAYOUT: VehicleLayout = {
  // The tank at the rear right, over the right wheel beside the engine (Bajaj's RE).
  tank: { along: -0.91, across: 0.45, height: 0.74 },
  engine: { along: -1.05, across: 0, height: 0.35 },
  // The driver's bench over the tank, and the back bench over the engine.
  seats: [
    { along: 0.37, across: 0, height: 0.72 },
    { along: -0.36, across: 0, height: 0.69 },
  ],
  hood: { along: -0.1, across: 0, height: 1.6 },
  tyres: [
    { along: 1.05, across: 0, height: 0.2 },
    { along: -1.05, across: -0.575, height: 0.2 },
    { along: -1.05, across: 0.575, height: 0.2 },
  ],
  zones: {
    front: { along: 1.1, across: 0, height: 0.8 },
    sides: { along: 0, across: 0.62, height: 0.7 },
    rear: { along: -1.25, across: 0, height: 0.7 },
  },
  masses: { seats: 12, hood: 6, tyres: 9 },
};

/** Righted after tipping over (pushed back onto its wheels by a few people). */
export const rightAuto = (auto: Autorickshaw): Autorickshaw =>
  settle(rightThreeWheel(auto));

/** The fare (rupees) for `metres` (unverified). */
export const autoFare = (metres: number): number =>
  metres <= 0
    ? 0
    : AUTO.fare.first +
      Math.max(0, Math.ceil(metres / 1000 - 1)) * AUTO.fare.perKm;
