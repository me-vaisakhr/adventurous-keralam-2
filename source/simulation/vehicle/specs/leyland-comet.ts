import { TYRE_SIZES } from '../../tyre.js';
import { BUS_LEAVES, BUS_ROLL, type BusChassis } from './bus.js';

/**
 * The Ashok Leyland Comet as KSRTC ran it in the 1980s: the Leyland O.400 six (about 6.5 L; Leyland names its engines
 * by cubic inches), about 110 hp at 2400 rpm and some 390 N·m at 1500 (the later Comet 1611's figures, Motorbazee; the
 * 1980s rating unconfirmed), five speeds, a hypoid rear axle, full air brakes, 24 V on a dynamo, 9.00-20 tyres twinned at
 * the rear. Figures rounded; most estimated (art/records/m11-bus.md marks which).
 */
const CURVE = {
  idle: 520,
  redline: 2500,
  torque: { nm: 390, rpm: 1500 },
  power: { kw: 82, rpm: 2400 },
} as const;

export const LEYLAND_COMET: BusChassis = {
  id: 'leyland-comet',
  name: 'Ashok Leyland Comet (O.400)',
  curve: CURVE,
  engine: {
    published: CURVE,
    idle: CURVE.idle,
    stall: 300,
    floorRpm: 80,
    inertia: 1.6,
    idleThrottle: 0.06,
    chokeOpening: 1,
    friction: { base: 18, perRpm: 0.012 },
    pumping: 0,
    fillSlope: 0,
    wearLoss: 0.3,
    cylinders: 6,
    strokes: 4,
    fuel: 'diesel',
    perKwh: 0.24,
    density: 0.84,
    idleBurn: 1.6,
  },
  diesel: {
    glow: { heat: 1, cool: 1, hot: 1 },
    warm: -40,
    crank: 160,
    catchShare: 0.8,
    governor: {
      idle: CURVE.idle,
      idleFuel: 0.06,
      gain: 0.0006,
      redline: CURVE.redline,
      cutoff: 120,
    },
    compression: 260,
    compressionWear: 0.5,
    starter: { torque: 420, overrun: 1.3, draw: 0.09 },
    battery: { full: 20, least: 0.3 },
  },
  gears: { R: -7.0, N: 0, '1': 7.0, '2': 4.0, '3': 2.4, '4': 1.5, '5': 1.0 },
  axle: 6.5,
  driveline: 0.85,
  clutch: 900,
  tyre: TYRE_SIZES.bus,
  twinRear: true,
  kerb: 3900,
  centre: { along: 0.4, height: 0.9 },
  // Its six on rubber mounts, felt through the long body's floor more than the lorry's cab (estimated).
  mounts: { stiffness: 2500, transmit: 0.05, cylinders: 6, strokes: 4 },
  unsprung: 320,
  wheelInertia: 9,
  springs: {
    ...BUS_LEAVES,
    bump: 0.1,
    droop: 0.08,
  },
  roll: BUS_ROLL,
  /**
   * Full air drums: the most retarding force as a share of the rated gross (sized for it, as the 1210's), worn KSRTC
   * drums at the rating 0.5 (estimated; the plan's 0.5–0.7). Empty, it locks its wheels before that.
   */
  brakes: { most: 0.5, front: 0.45, hand: 0.2 },
  /** Its rated gross weight as a bus (kg): 12.5 t, estimated (art/records/m11-bus.md). */
  ratedGross: 12500,
  lock: 0.62,
  tank: 170,
  battery: { capacity: 180, starter: 0.09, charge: 0.02 },
  volts: 24,
};
