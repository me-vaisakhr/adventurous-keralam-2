import { TYRE_SIZES } from '../../tyre.js';
import type { DieselSpec } from '../diesel.js';
import type { EngineFigures } from '../engine.js';
import type { SingleTrackFigures } from '../kit/single-track.js';
import type { MountSpec } from '../vibration.js';

/**
 * The Tata (Tata-Mercedes-Benz) 1210 chassis of 1980s India, shared by the 1210 SE lorry and the private bus on the
 * same chassis: the Tata 692 DI, a direct-injection development of the Mercedes OM312 (6 cylinders, 92 × 120 mm,
 * about 4.8 L, about 110 hp at 2,800 rpm; the 5.675 L OM352/Tata 697 came on later models), a 5-speed gated gearbox with a
 * long floor lever, a heavy single-plate clutch, live axles on semi-elliptic leaf springs, drums all round, no power
 * steering, 9.00-20 tyres (twins at the rear). Sources and confidence: art/records/m11-lorry.md. Rounded, unverified
 * where the record says so. Each vehicle on it adds its own body (its kerb, centre, sizes): specs/lorry-1210se.ts.
 */
export const TATA_1210 = {
  /** The chassis with the SE's semi-forward cab (kg): an estimate; its ancestor the L 1113 weighed 3,785 kg with its drop-side body (record). */
  chassisCab: 3900,
  /** Its rated gross weight (kg). */
  ratedGross: 12000,
  engine: {
    /** The 692 DI's published figures (engine-curve.ts): power forum-grade, torque estimated from the OM312's 277 N·m (record). */
    spec: {
      idle: 600,
      redline: 2800,
      torque: { nm: 330, rpm: 1700 },
      power: { kw: 82, rpm: 2800 },
    },
    idle: 600,
    stall: 330,
    /** Flywheel and crank (kg·m²); the governor's idle fuel; the starter's cranking speed (rpm). */
    inertia: 1.3,
    /** Enough to hold its idle against its friction (the governor is proportional: with less it droops). */
    idleFuel: 0.085,
    crank: 160,
    /** Turned over slowly against its compression, stopped (N·m): what holds it parked in gear. */
    compression: 260,
  },
  /** The gearbox (reverse negative) and the rear axle's ratio: rounded, unverified (record). */
  gears: { R: -7.0, N: 0, '1': 7.2, '2': 4.4, '3': 2.6, '4': 1.6, '5': 1.0 },
  axle: 6.83,
  driveline: 0.88,
  /** The clutch's most torque (N·m); each wheel with its drum, hub and half-shaft (kg·m², one tyre's wheel). */
  clutch: 900,
  wheelInertia: 12,
  /** Each wheel's unsprung share (kg): the wheel, its drum and half its axle. */
  unsprung: 260,
  /**
   * Drums on the pedal (hydraulic with air assist in the early 1980s: record): the most retarding force as a share of the rated gross
   * weight (sized for it: `sizedFor`, a heavy vehicle's brakes), the front's share; the transmission handbrake's. Its ancestor,
   * the Mercedes L 1113, stopped at 0.71 g from 20 mph on test (Commercial Motor, 1964); worn Indian drums at the full
   * rated weight a good deal less: 0.55.
   */
  brakes: { most: 0.55, front: 0.42, hand: 0.16 },
  /** Each wheel's leaf spring (N/m), its travel up from rest at kerb and its droop (m); its shock absorber (N per m/s). */
  springs: {
    front: 260000,
    rear: 420000,
    bump: 0.11,
    droop: 0.08,
    damper: 9000,
  },
  /** The front wheels' most turn (rad): about a 14.5 m turning circle on its wheelbase (its ancestor, the L 1113: 14 m). */
  lock: 0.58,
  tyre: TYRE_SIZES.bus,
  wheelRadius: TYRE_SIZES.bus.diameter / 2,
  /** Fuel: the tank (L), diesel (kg/L), per kWh of work (kg), at idle (L/h). */
  tank: 160,
  diesel: 0.84,
  perKwh: 0.235,
  idleBurn: 1.4,
  /** The battery (12 V in the early 1980s, 24 V later; A·h): the starter's draw (A·h/s), the dynamo's charge (A·h/s). */
  battery: { capacity: 180, starter: 0.18, charge: 0.015 },
} as const;

export type Tata1210Gear = keyof typeof TATA_1210.gears;
export const TATA_1210_GEARS: readonly Tata1210Gear[] = [
  'R',
  'N',
  '1',
  '2',
  '3',
  '4',
  '5',
];

/** The six's figures as the shared engine parts take them (engine.ts): a direct-injection diesel's friction and burn. */
export const TATA_1210_ENGINE: EngineFigures = {
  published: TATA_1210.engine.spec,
  idle: TATA_1210.engine.idle,
  stall: TATA_1210.engine.stall,
  floorRpm: 80,
  inertia: TATA_1210.engine.inertia,
  idleThrottle: TATA_1210.engine.idleFuel,
  chokeOpening: 1,
  friction: { base: 14, perRpm: 0.0073 },
  pumping: 0,
  fillSlope: 0,
  wearLoss: 0.3,
  cylinders: 6,
  strokes: 4,
  fuel: 'diesel',
  perKwh: TATA_1210.perKwh,
  density: TATA_1210.diesel,
  idleBurn: TATA_1210.idleBurn,
};

/** Over how many rpm the governor cuts the fuel, ending at the redline. */
const GOVERNOR_CUT = 150;

/**
 * Its diesel's own (diesel.ts): direct injection, no glow plugs in Kerala's warm air (it fires cold: `warm` below any
 * air it meets), the governor, its compression holding it, the starter on its 12 V battery.
 */
export const TATA_1210_DIESEL: DieselSpec = {
  glow: { heat: 1, cool: 1, hot: 1 },
  warm: -40,
  crank: TATA_1210.engine.crank,
  catchShare: 0.75,
  // Its fuel cut starts 150 rpm short of the 2,800 redline and is complete at it: the six never runs past 2,800 on
  // its own fuel (the user's choice, 2026-11-08; it ran to about 2,900 free before).
  governor: {
    idle: TATA_1210.engine.idle,
    idleFuel: TATA_1210.engine.idleFuel,
    gain: 0.0004,
    redline: TATA_1210.engine.spec.redline - GOVERNOR_CUT,
    cutoff: GOVERNOR_CUT,
  },
  compression: TATA_1210.engine.compression,
  compressionWear: 0.5,
  starter: { torque: 420, overrun: 1.3, draw: TATA_1210.battery.starter },
  battery: { full: 10, least: 0.3 },
};

/**
 * How it turns (kit/single-track.ts): crossply truck tyres' cornering stiffness per newton of each axle's load, the
 * front's softer, the twin rear holding more sideways; its yaw inertia about its mass times 2 m squared. Rounded,
 * unverified.
 */
export const TATA_1210_HANDLING: SingleTrackFigures = {
  cornering: { front: 5, rear: 7 },
  grip: { front: 1, rear: 1.1 },
  yawGyration: 2,
};

/** Its six on rubber mounts (vibration.ts): smoother than a four, felt through the cab. */
export const TATA_1210_MOUNTS: MountSpec = {
  stiffness: 3000,
  transmit: 0.03,
  cylinders: 6,
  strokes: 4,
};
