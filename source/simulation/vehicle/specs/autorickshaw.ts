import type { Footprint } from '../../contact/footprint.js';
import { TYRE_SIZES } from '../../tyre.js';
import type { AirCoolingSpec } from '../air-cooling.js';
import type { BodyRockSpec } from '../body-rock.js';
import type { Ignition } from '../electrics.js';
import type { EngineFigures } from '../engine.js';
import type { GearboxSpec } from '../gearbox.js';
import type { KickSpec } from '../kick.js';
import type { ThreeWheelSpec } from '../kit/three-wheel.js';
import type { SingleTrackFigures } from '../kit/single-track.js';
import type { TwoStrokeSpec } from '../two-stroke.js';
import type { MountSpec } from '../vibration.js';
import type { WadingSpec } from '../wading.js';
import type { WeatheringSpec } from '../weathering.js';

/**
 * A 1980 Bajaj autorickshaw, the three-wheeler built from the Vespa scooter, as a working machine. Its 145 cc two-stroke
 * single makes about 5 kW and 12 N·m (a tenth of the Ambassador's torque): it is started by a pull on the starter lever
 * (the choke out when cold; too many pulls with the choke out floods it), runs on petrol premixed with 2T oil (too
 * little oil and it seizes, too much and it smokes and fouls its plug), idles about 1200 rpm and stalls when dragged
 * down. Its four gears are changed by twisting the left grip with the clutch lever pulled; reverse has its own lever.
 * Through a final drive it turns the two rear wheels, which push only as hard as their 4.00-8 tyres grip. The single
 * front wheel steers by the handlebar; the foot pedal works all three drums, the hand lever holds it parked. Each wheel
 * has its spring and damper. Three wheels tip far sooner than four. Its flywheel magneto sparks the plug and charges
 * the battery under the driver's seat that feeds the headlamp. Rounded and unverified (to be checked against a Bajaj
 * owner's manual).
 *
 * `AUTO` is its figures as they always were (autorickshaw.ts re-exports it); the rest are the same figures in the
 * shapes the vehicle kit's shared parts take (vehicle kit design §7, phase 4).
 */
export const AUTO = {
  /** Empty (kg), with its spare and a tank of fuel; a person (kg). */
  mass: 300,
  person: 60,
  /** Length, width, height, wheelbase, the rear wheels' track (m). */
  length: 2.63,
  width: 1.3,
  height: 1.7,
  wheelbase: 2.1,
  track: 1.15,
  /** Empty, most of the weight is over the rear (engine and body); its centre's height (m). */
  rearShare: 0.72,
  centreHeight: 0.55,
  wheelRadius: TYRE_SIZES.autorickshaw.diameter / 2,
  engine: {
    cc: 145,
    idle: 1200,
    stall: 650,
    redline: 5600,
    /** Its published figures (the RE's 145 cc two-stroke: 7.6 kW at 5000 rpm, 17 N·m at 3500; later listings, unverified for the 1980s) (engine-curve.ts). */
    spec: {
      idle: 1200,
      redline: 5600,
      torque: { nm: 17, rpm: 3500 },
      power: { kw: 7.6, rpm: 5000 },
    },
    /** Flywheel magneto and crank (kg·m²): light, so it revs up and dies quickly. */
    inertia: 0.012,
    idleThrottle: 0.045,
    /** A hard pull on the starter lever spins it to about this (rpm) for a moment. */
    pull: 650,
  },
  /** Gear ratios (reverse negative) and the final drive: about 52 km/h near 5300 rpm in top (its rated top speed). */
  gears: { R: -3.0, N: 0, '1': 2.9, '2': 1.9, '3': 1.35, '4': 1.0 },
  final: 8.1,
  driveline: 0.85,
  /** The clutch's most torque (N·m). */
  clutch: 30,
  /** The rear wheels, half-shafts and differential (kg·m²). */
  wheelInertia: 0.5,
  /** Drum brakes on the foot pedal: most retarding force as a share of weight, the front's share; the hand parking lever's; the front drum's own lever on the right bar (unverified). */
  brakes: { most: 0.5, front: 0.3, hand: 0.2, lever: 0.2 },
  /** Air drag: coefficient × frontal area (m²) of a boxy cab, open at the sides (set to its 52 km/h). */
  drag: 1.0 * 1.7,
  /** Fuel tank (L) and its reserve (L); fuel per kWh of work (kg) and at idle (L/h); petrol (kg/L). */
  tank: 8,
  reserve: 1,
  perKwh: 0.5,
  idleBurn: 0.3,
  petrol: 0.74,
  /** Oil in the premix: what it should be (share), and the edges of starving and smoking. */
  mix: { right: 0.025, starves: 0.008, smokes: 0.045 },
  /** Suspension: travel (m), springs (N/m) front and each rear, damping (share of critical) good and worn. */
  suspension: {
    travel: { front: 0.07, rear: 0.08 },
    spring: { front: 28_000, rear: 36_000 },
    damping: { good: 0.3, worn: 0.06 },
  },
  /** Steering: the front wheel's most turn (rad). */
  lock: 0.7,
  /** Hire (rupees): a first kilometre and each after (unverified, 1980 Kerala). */
  fare: { first: 1.5, perKm: 1 },
} as const;

export type AutoGear = keyof typeof AUTO.gears;
export const AUTO_GEARS: readonly AutoGear[] = ['R', 'N', '1', '2', '3', '4'];

/** Its engine for the shared engine parts (engine.ts): pull-started, so no starter's figures. */
export const AUTO_ENGINE: EngineFigures = {
  published: AUTO.engine.spec,
  idle: AUTO.engine.idle,
  stall: AUTO.engine.stall,
  floorRpm: 300,
  inertia: AUTO.engine.inertia,
  idleThrottle: AUTO.engine.idleThrottle,
  chokeOpening: 1.5,
  friction: { base: 0.4, perRpm: 0.0003 },
  // A two-stroke's throttle barely brakes it: its friction alone, shut or open.
  pumping: 0,
  fillSlope: 0.6,
  wearLoss: 0.4,
  cylinders: 1,
  strokes: 2,
  fuel: 'premix',
  perKwh: AUTO.perKwh,
  density: AUTO.petrol,
  idleBurn: AUTO.idleBurn,
};

/** Choked, its carburettor burns this much more. */
export const AUTO_CHOKE_BURN = 1.3;

/**
 * The flywheel magneto (electrics.ts): its own spark once a pull spins the engine over; the cut-out shorts it. The
 * battery under the driver's seat feeds only the lamps and horn.
 */
export const AUTO_IGNITION: Ignition = { kind: 'magneto', minRpm: 300 };

/**
 * The twist grip on the left bar steps N, 1, 2, 3, 4 (gearbox.ts), the clutch lever with it; reverse is its own lever
 * beside the seat, from neutral only and stopped (autorickshaw.ts `canShiftAuto`).
 */
export const AUTO_GEARBOX: GearboxSpec<AutoGear> = {
  ratios: AUTO.gears,
  order: AUTO_GEARS,
  pattern: 'sequential',
  neutral: 'N',
  reverse: 'R',
};

/** The pull-start lever (kick.ts: a pull works as a kick does). */
export const AUTO_PULL: KickSpec = {
  rpm: AUTO.engine.pull,
  catchesAt: 0.9,
  coldBelow: 50,
  mixture: { coldChoke: 0.7, cold: 0.08, warmChoke: 0.35, warm: 0.75 },
  chokeFloods: 0.3,
  wearLoss: 0.6,
  floodedFrom: 0.6,
};

/** Its premix (two-stroke.ts). */
export const AUTO_TWO_STROKE: TwoStrokeSpec = {
  mix: AUTO.mix,
  seizeAbove: 150,
  plug: {
    oily: 0.002,
    idleBelow: 1600,
    idle: 0.0004,
    burn: 0.002,
    burnAt: 5000,
    misfireFrom: 0.5,
    misfireLess: 0.3,
  },
  floodClears: 0.05,
  smoke: {
    base: 0.12,
    load: 0.25,
    cold: 0.25,
    coldBelow: 60,
    choke: 0.2,
    wear: 0.35,
    plug: 0.2,
  },
};

/** Its fan-cooled head (air-cooling.ts): the flywheel's fan blows over the cylinder under the back seat. */
export const AUTO_COOLING: AirCoolingSpec = {
  heat: 0.004,
  cool: 0.02,
  perRpm: 0.00002,
  stoppedShare: 0.4,
  soak: 0.002,
};

/**
 * How it turns (kit/single-track.ts): its small, stiff crossply tyres' cornering stiffness per newton of each end's
 * load, the single front wheel's softer, about 2.5° of understeer a g while within their grip; each end holding past its tyres'
 * grip sideways (the front 1.2, the rear 1.35: it lifts a wheel and tips before it slides on a dry road, the front
 * letting go before the rear); its yaw inertia about its mass times 0.95 m squared (the centre of mass to each axle
 * multiplied, 1.51 × 0.59, and the cab's length). Rounded, unverified.
 */
export const AUTO_HANDLING: SingleTrackFigures = {
  cornering: { front: 7, rear: 10 },
  grip: { front: 1.2, rear: 1.35 },
  yawGyration: 0.95,
};

/** Its body for the vehicle kit's three-wheeler (kit/three-wheel.ts). */
export const AUTO_BODY: ThreeWheelSpec = {
  wheelbase: AUTO.wheelbase,
  track: AUTO.track,
  wheelRadius: AUTO.wheelRadius,
  wheelInertia: AUTO.wheelInertia,
  clutch: AUTO.clutch,
  driveline: AUTO.driveline,
  tyre: TYRE_SIZES.autorickshaw,
  tyreSlip: 0.15,
  flat: { below: 40, grip: 0.6, drag: 0.02, pull: 0.02 },
  ruinedGrip: 0.7,
  brakes: AUTO.brakes,
  drag: AUTO.drag,
  lock: AUTO.lock,
  rearLoad: { least: 0.3, most: 0.95 },
  handling: AUTO_HANDLING,
  tip: { lifts: 1, settles: 0.92, over: 1.12, liftRoll: 0.08 },
  scrape: 0.6,
  suspension: AUTO.suspension,
  springs: { sagged: 0.7, broken: 0.15 },
  rough: { tar: 0.003, laterite: 0.014, grass: 0.01, mud: 0.025 },
};

/**
 * Wading (wading.ts): its 4.00-8 tyres; the front wheel alone leading, the cab's flat nose meeting the water ahead;
 * the floor pan about 0.3 m up (water over it wets the passengers' feet), the engine's underside under the back seat
 * about 0.25 m; the carburettor's air intake behind the back seat about 0.5 m up; the drums' backing plates take water
 * from about 0.1 m. Rounded, unverified.
 */
export const AUTO_WADING: WadingSpec = {
  tyreWidth: TYRE_SIZES.autorickshaw.width,
  wheelRadius: AUTO.wheelRadius,
  leading: 1,
  width: AUTO.width,
  floor: 0.25,
  sills: 0.3,
  intake: 0.5,
  drums: 0.1,
  tyreCd: 0.4,
  bodyCd: 0.5,
  rolling: 0.03,
};

/**
 * How the autorickshaw weathers (weathering.ts): small wheels under short mudguards throw the road's mud up its open
 * sides and its rear apron, the lower body most; the rexine hood takes dust and the rain, the windscreen dust (its one
 * wiper sweeps it); the passengers on the open-sided bench take some of the rain and mud (the rain sheets keep most
 * out). Rounded, set against the renders.
 */
export const AUTO_WEATHERING: WeatheringSpec = {
  mud: {
    front: 0.025,
    sides: 0.04,
    rear: 0.06,
    roof: 0,
    lower: 0.11,
    wheels: 0.3,
    riders: 0.01,
  },
  dust: {
    front: 0.003,
    sides: 0.006,
    rear: 0.012,
    roof: 0.004,
    lower: 0.012,
    wheels: 0.02,
    riders: 0.002,
  },
  rain: {
    front: 0.9,
    sides: 0.7,
    rear: 0.6,
    roof: 1,
    lower: 0.35,
    wheels: 0.4,
    riders: 0.3,
  },
  panes: { screen: true, rear: true, sides: false },
  screenDust: 0.004,
  wipers: true,
};

/** Its engine on rubber mounts under the back seat (vibration.ts): a single two-stroke, felt through the whole cab. */
export const AUTO_MOUNTS: MountSpec = {
  stiffness: 700,
  transmit: 0.05,
  cylinders: 1,
  strokes: 2,
};

/**
 * The start and stop lurch (body-rock.ts), the crank across the frame, so the rock is a pitch (+ nose up): the engine
 * and gearbox under the back seat (about 45 kg, some 1.5 kg·m²) on soft rubber mounts (AUTO_MOUNTS, 700 N·m/rad),
 * tuned near the cab's own pitch on its three springs (about 370 kg laden with the driver, some 130 kg·m², some
 * 50 kN·m/rad, damped about a quarter of critical), so the pull's throw and the stop shake the whole cab. Its flywheel
 * 0.012 kg·m²; its compression about 12 N·m; the stop a lurch over 0.4 s. Its fast firing (about 20 Hz) is the shake's.
 * Rounded, unverified.
 */
export const AUTO_ROCK: BodyRockSpec = {
  body: { inertia: 130, stiffness: 50000, damping: 1300 },
  engine: { inertia: 1.5, stiffness: 2500, damping: 12 },
  rotating: AUTO.engine.inertia,
  compression: 30,
  bottomed: 3,
  kicked: true,
  stop: { lasts: 0.4, grows: 0.06 },
};

/** The autorickshaw seen from above (the nose, the cab, the tail), measured from its model, no rain sheets (contact/footprint.ts). */
export const AUTO_FOOTPRINT: Footprint = {
  outline: [
    [-1.38, 0.37],
    [-1.35, -0.66],
    [1.25, -0.63],
    [1.3, 0.04],
    [1.25, 0.63],
    [-1.35, 0.66],
  ],
  bands: { bumper: 0.55, body: 0.95, roof: 1.8 },
};
