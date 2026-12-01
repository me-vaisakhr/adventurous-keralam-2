import type { Footprint } from '../../contact/footprint.js';
import { TYRE_SIZES } from '../../tyre.js';
import type { AirCoolingSpec } from '../air-cooling.js';
import type { BodyRockSpec } from '../body-rock.js';
import type { Ignition } from '../electrics.js';
import type { EngineFigures } from '../engine.js';
import type { GearboxSpec } from '../gearbox.js';
import type { KickSpec } from '../kick.js';
import type { TwoWheelerSpec } from '../kit/two-wheeler.js';
import type { TwoStrokeSpec } from '../two-stroke.js';
import type { MountSpec } from '../vibration.js';
import type { WadingSpec } from '../wading.js';
import type { WeatheringSpec } from '../weathering.js';

/**
 * The 1980s Bajaj Chetak, the Indian-built Vespa: a 145 cc two-stroke fan-cooled single on the right, swinging with
 * the rear wheel it drives through four gears (no chain: the Vespa layout), twisted on the left grip with the clutch
 * lever; the throttle on the right grip, a front drum by the right lever and a rear drum by the floor pedal;
 * kick-started, with a choke and a fuel tap with a reserve, the tank under the seat. Two 3.50-10 tyres on split rims
 * and a third as the spare behind the seat. The lights and the spark off the flywheel magneto alone (no battery).
 * Figures rounded and unverified: check against a Chetak owner's manual and brochures.
 *
 * `CHETAK` is its figures as they always were (scooter.ts re-exports it); the rest are the same figures in the shapes
 * the vehicle kit's shared parts take (vehicle kit design §7, phase 2).
 */
export const CHETAK = {
  /** Empty with its spare and a tank (kg); an adult, a child (kg); most goods on the carrier (kg). */
  mass: 108,
  person: 60,
  child: 22,
  mostGoods: 40,
  /** Length, width, height, wheelbase (m). */
  length: 1.77,
  width: 0.67,
  height: 1.08,
  wheelbase: 1.23,
  wheelRadius: TYRE_SIZES.scooter.diameter / 2,
  /** The weight's centre height (m): the scooter alone, and ridden (the rider's mass high). */
  centre: { alone: 0.42, ridden: 0.62 },
  /** The share of the weight on the rear wheel, alone (the engine is there), and how a pillion and goods add to it. */
  rearShare: 0.62,
  engine: {
    cc: 145,
    idle: 1300,
    stall: 700,
    redline: 6200,
    /** Its published figures (net, at the crank): about 10.8 N·m at 3500, 5.6 kW (7.5 hp) at 5500 (engine-curve.ts). */
    spec: {
      idle: 1300,
      redline: 6200,
      torque: { nm: 10.8, rpm: 3500 },
      power: { kw: 5.6, rpm: 5500 },
    },
    inertia: 0.006,
    idleThrottle: 0.06,
    /** A kick spins it to about this (rpm) for a moment. */
    kick: 900,
    /** Turning it over slowly against compression, engine off (N·m): what holds it parked in gear. */
    compression: 8,
  },
  /** Overall ratios, engine turns per rear wheel turn (direct drive through the gearbox; no chain). */
  gears: { N: 0, '1': 14.6, '2': 9.6, '3': 7.0, '4': 5.6 },
  driveline: 0.9,
  /** The clutch's most torque (N·m); the rear wheel and gear train (kg·m²). */
  clutch: 25,
  wheelInertia: 0.25,
  /** Brakes: most retarding force as a share of the weight, the front lever's and the rear pedal's. */
  brakes: { front: 0.45, rear: 0.4 },
  /** Air drag: coefficient × frontal area (m²) with the rider sitting up. */
  drag: 0.62,
  /** The bars' lock (rad at the front wheel). */
  lock: 0.7,
  /** Fuel: the tank and its reserve (L); per kWh of work (kg) and at idle (L/h); petrol (kg/L). */
  tank: 6,
  reserve: 1,
  perKwh: 0.45,
  idleBurn: 0.2,
  petrol: 0.74,
  /** 2T oil in the petrol: the right share (about 40:1), and below which it starves and seizes hot. */
  mix: { right: 0.025, starves: 0.006 },
  /** The glovebox's inside (m): across, deep, high (build_scooter.py's). */
  glovebox: [0.25, 0.062, 0.24] as const,
  /** Below this speed (m/s) the rider wobbles; below `footDown` a foot goes down. */
  balanceFrom: 1.8,
  footDown: 0.3,
  /**
   * What it lies on once down, each side (m: across from the middle, up from the ground, upright):
   * the cowl's widest at the back, the legshield's foot at the front, the grip's end (build_scooter.py's).
   */
  sides: {
    cowl: [0.335, 0.32],
    legshield: [0.255, 0.25],
    grip: [0.365, 1.045],
  },
  /** The tyres' section radius (m): leaned over, they roll onto their shoulders. */
  tyreSection: 0.045,
  /** The springs: front trailing link and the swinging engine at the rear (N/m), their travel (m), damping. */
  suspension: {
    front: 9000,
    rear: 17000,
    travel: { front: 0.08, rear: 0.09 },
    damping: { good: 0.35, worn: 0.08 },
  },
} as const;

export type ChetakGear = 'N' | '1' | '2' | '3' | '4';
export const CHETAK_GEARS: readonly ChetakGear[] = ['N', '1', '2', '3', '4'];

/**
 * The lean (rad) it comes to rest at, down on its side: where its cowl at the back and its legshield's foot at the
 * front both touch (it rests on them, its weight inside them; the grip's end stays up in the air).
 */
export const CHETAK_LYING_LEAN = Math.max(
  Math.atan2(CHETAK.sides.cowl[1], CHETAK.sides.cowl[0]),
  Math.atan2(CHETAK.sides.legshield[1], CHETAK.sides.legshield[0]),
);

/** Its engine for the shared engine parts (engine.ts): kick-started, so no starter's figures. */
export const CHETAK_ENGINE: EngineFigures = {
  published: CHETAK.engine.spec,
  idle: CHETAK.engine.idle,
  stall: CHETAK.engine.stall,
  floorRpm: 300,
  inertia: CHETAK.engine.inertia,
  idleThrottle: CHETAK.engine.idleThrottle,
  chokeOpening: 1.5,
  friction: { base: 0.3, perRpm: 0.00025 },
  // A two-stroke's throttle barely brakes it: its friction alone, shut or open.
  pumping: 0,
  fillSlope: 0.6,
  wearLoss: 0.4,
  cylinders: 1,
  strokes: 2,
  fuel: 'premix',
  perKwh: CHETAK.perKwh,
  density: CHETAK.petrol,
  idleBurn: CHETAK.idleBurn,
};

/** Choked, its carburettor burns this much more. */
export const CHETAK_CHOKE_BURN = 1.3;

/**
 * The flywheel magneto (electrics.ts): its own spark once the engine turns over at a kick's speed, no battery; the
 * cut-out shorts it. The lamps run off its lighting coil (`scooterLight`).
 */
export const CHETAK_IGNITION: Ignition = { kind: 'magneto', minRpm: 300 };

/** The twist grip on the left bar: N, 1, 2, 3, 4 in order (gearbox.ts), the clutch lever with it. */
export const CHETAK_GEARBOX: GearboxSpec<ChetakGear> = {
  ratios: CHETAK.gears,
  order: CHETAK_GEARS,
  pattern: 'sequential',
  neutral: 'N',
};

/** The kick-start lever (kick.ts). */
export const CHETAK_KICK: KickSpec = {
  rpm: CHETAK.engine.kick,
  catchesAt: 0.9,
  coldBelow: 50,
  mixture: { coldChoke: 0.6, cold: 0.08, warmChoke: 0.3, warm: 0.7 },
  chokeFloods: 0.3,
  wearLoss: 0.6,
  floodedFrom: 0.6,
};

/** Its premix (two-stroke.ts). */
export const CHETAK_TWO_STROKE: TwoStrokeSpec = {
  mix: CHETAK.mix,
  seizeAbove: 150,
  plug: {
    oily: 0.002,
    idleBelow: 1700,
    idle: 0.0004,
    burn: 0.002,
    burnAt: 5500,
    misfireFrom: 0.5,
    misfireLess: 0.3,
  },
  floodClears: 0.04,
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

/** Its fan-cooled head (air-cooling.ts): the flywheel's fan blows over the cylinder under the right cowl. */
export const CHETAK_COOLING: AirCoolingSpec = {
  heat: 0.005,
  cool: 0.025,
  perRpm: 0.00002,
  stoppedShare: 0.4,
  soak: 0.002,
};

/** Its body for the vehicle kit's two-wheeler (kit/two-wheeler.ts). */
export const CHETAK_BODY: TwoWheelerSpec = {
  wheelbase: CHETAK.wheelbase,
  wheelRadius: CHETAK.wheelRadius,
  wheelInertia: CHETAK.wheelInertia,
  clutch: CHETAK.clutch,
  driveline: CHETAK.driveline,
  tyre: TYRE_SIZES.scooter,
  tyreSlip: 0.12,
  flat: { below: 40, grip: 0.55, drag: 0.025 },
  brakes: CHETAK.brakes,
  drag: CHETAK.drag,
  lock: CHETAK.lock,
  balance: {
    from: CHETAK.balanceFrom,
    footDown: CHETAK.footDown,
    footLean: 0.08,
    wobble: 0.1,
    wobblePerMetre: 3.3,
    most: 0.8,
    follow: 5,
  },
  sides: CHETAK.sides,
  tyreSection: CHETAK.tyreSection,
  lyingLean: CHETAK_LYING_LEAN,
  suspension: CHETAK.suspension,
  rough: { tar: 0.003, laterite: 0.014, grass: 0.01, mud: 0.025 },
};

/**
 * Wading (wading.ts): its 3.50-10 tyres; the legshield's flat face meeting the water ahead; the floorboard about
 * 0.22 m up (water over it wets the rider's feet); the carburettor's air intake under the right cowl about 0.4 m up
 * (the engine, low on the swinging arm, drowns before a car's would); the drums' backing plates take water from about
 * 0.1 m. Rounded, unverified.
 */
export const CHETAK_WADING: WadingSpec = {
  tyreWidth: TYRE_SIZES.scooter.width,
  wheelRadius: CHETAK.wheelRadius,
  leading: 1,
  width: 0.45,
  floor: 0.22,
  sills: 0.22,
  intake: 0.4,
  drums: 0.1,
  tyreCd: 0.4,
  bodyCd: 0.3,
  rolling: 0.03,
};

/**
 * How the Chetak weathers (weathering.ts), an open scooter: its small wheels sit close under the legshield and the
 * cowls, so the front mudguard and the legshield's back, the floorboard and the cowls' undersides take the mud first,
 * and the riders' feet and legs with them; no roof, no glass. Rain falls on all of it, the riders most. Rounded, set
 * against the renders.
 */
export const CHETAK_WEATHERING: WeatheringSpec = {
  mud: {
    front: 0.04,
    sides: 0.04,
    rear: 0.06,
    roof: 0,
    lower: 0.12,
    wheels: 0.3,
    riders: 0.03,
  },
  dust: {
    front: 0.004,
    sides: 0.006,
    rear: 0.012,
    roof: 0,
    lower: 0.012,
    wheels: 0.02,
    riders: 0.004,
  },
  rain: {
    front: 0.9,
    sides: 0.8,
    rear: 0.7,
    roof: 0,
    lower: 0.4,
    wheels: 0.5,
    riders: 1,
  },
  panes: { screen: false, rear: false, sides: false },
  screenDust: 0,
  wipers: false,
};

/** Its engine on its rubber-bushed swinging arm (vibration.ts): a single two-stroke, felt through the floor and bars. */
export const CHETAK_MOUNTS: MountSpec = {
  stiffness: 600,
  transmit: 0.05,
  cylinders: 1,
  strokes: 2,
};

/**
 * The start and stop lurch (body-rock.ts), the crank lying across the frame, so the rock is a pitch (+ nose up): the
 * swinging engine unit (about 30 kg, some 3 kg·m² about its pivot) turns on the rear spring (about 20 kN/m at 0.48 m:
 * some 4600 N·m/rad), lightly damped, against the scooter and rider pitching on both springs (about 180 kg, some
 * 36 kg·m², some 12 kN·m/rad, damped about a third of critical). Kicked, the crank's turn twitches the unit and with
 * it the rear; its compression against the crank about 8 N·m (CHETAK.engine.compression); its little flywheel
 * (0.006 kg·m²); a short stop, its last compressions over a quarter of a second. Its fast firing (about 22 Hz at idle)
 * is the shake's (vibration.ts), not the rock's. Rounded, unverified.
 */
export const CHETAK_ROCK: BodyRockSpec = {
  body: { inertia: 36, stiffness: 12000, damping: 400 },
  engine: { inertia: 3, stiffness: 4600, damping: 30 },
  rotating: CHETAK.engine.inertia,
  compression: CHETAK.engine.compression,
  bottomed: 3,
  kicked: true,
  stop: { lasts: 0.25, grows: 0.04 },
};

/** The Chetak seen from above (its apron, its bars, its round body), measured from its model, no mirrors (contact/footprint.ts). */
export const CHETAK_FOOTPRINT: Footprint = {
  outline: [
    [-0.98, -0.09],
    [-0.89, -0.25],
    [-0.71, -0.36],
    [0.28, -0.37],
    [0.86, -0.08],
    [0.86, 0.08],
    [0.28, 0.37],
    [-0.71, 0.36],
    [-0.92, 0.22],
  ],
  bands: { bumper: 0.45, body: 0.75, roof: 1.15 },
};
