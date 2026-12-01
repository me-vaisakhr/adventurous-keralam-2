import type { Footprint } from '../../contact/footprint.js';
import { TYRE_SIZES } from '../../tyre.js';
import type { AirCoolingSpec } from '../air-cooling.js';
import type { BodyRockSpec } from '../body-rock.js';
import type { CoilIgnition, EmgSpec } from '../electrics.js';
import type { EngineFigures } from '../engine.js';
import type { GearboxSpec } from '../gearbox.js';
import type { KickSpec } from '../kick.js';
import type { TwoWheelerSpec } from '../kit/two-wheeler.js';
import type { MisfireSpec } from '../two-stroke.js';
import type { MountSpec } from '../vibration.js';
import type { WadingSpec } from '../wading.js';
import { RPM } from '../units.js';
import type { WeatheringSpec } from '../weathering.js';

/**
 * The 1980s Enfield India Bullet 350: a 346 cc pushrod four-stroke single with a cast-iron barrel and a heavy flywheel
 * (the slow thump at idle), a separate four-speed gearbox shifted by the right foot (first up, then second, third,
 * fourth down; neutral between first and second, found stopped by the neutral finder), a chain on the right to the
 * rear wheel; the clutch on the left lever, the front drum on the right lever and the rear drum on the left foot
 * pedal. Started by the ritual: tickle the Amal carburettor (cold), find compression with a slow push of the kick
 * lever, pull the decompressor and ease it past top dead centre, then one full kick; kicked on compression without the
 * decompressor it kicks back. Battery and coil ignition (6 V, OFF / ignition / EMG to start off the alternator with a
 * flat battery); the lamps and horn off the battery, charged as it runs. Oil in its own tank: run low and hot, it
 * seizes. On a side stand it leans left; ridden off with the stand down, the stand digs in on a left lean and throws
 * it over. Falls, washouts and bent bars as the scooter's. Figures rounded and unverified: check against a Bullet
 * owner's manual.
 *
 * `BULLET` is its figures as they always were (motorcycle.ts re-exports it); the rest are the same figures in the
 * shapes the vehicle kit's shared parts take (vehicle kit design §7, phase 3).
 */
export const BULLET = {
  /** With fuel and oil (kg); an adult (kg); most goods on the carrier (kg). */
  mass: 180,
  person: 60,
  mostGoods: 30,
  /** Length, width across the bars, height, wheelbase (m). */
  length: 2.12,
  width: 0.76,
  height: 1.07,
  wheelbase: 1.37,
  wheelRadius: TYRE_SIZES.motorcycle.diameter / 2,
  /** The weight's centre height (m), alone; a person's centre on the seat (m). */
  centre: { alone: 0.55, person: 0.95 },
  /** The share of its own weight on the rear wheel. */
  rearShare: 0.52,
  engine: {
    cc: 346,
    idle: 800,
    stall: 430,
    redline: 5800,
    /** Its published figures (the 346 cc's: 18 hp at 5000 rpm, 32 N·m at 3000; a dealer's listing, unverified) (engine-curve.ts). */
    spec: {
      idle: 800,
      redline: 5600,
      torque: { nm: 32, rpm: 3000 },
      power: { kw: 13.4, rpm: 5000 },
    },
    /** The heavy flywheel (kg·m²). */
    inertia: 0.03,
    idleThrottle: 0.07,
    /** A full kick spins it to about this (rpm). */
    kick: 350,
    /** Turning it over slowly against compression, engine off (N·m): what holds it parked in gear. */
    compression: 25,
  },
  /** Overall ratios, engine turns per rear wheel turn (primary chain, gearbox, final chain). */
  gears: { N: 0, '1': 15.5, '2': 10.3, '3': 7.4, '4': 5.8 },
  driveline: 0.88,
  /** The clutch's most torque (N·m); the rear wheel, chain and gearbox (kg·m²). */
  clutch: 60,
  wheelInertia: 0.5,
  /** Brakes: most retarding force as a share of the weight, the front lever's and the rear pedal's. */
  brakes: { front: 0.5, rear: 0.35 },
  /** Air drag: coefficient × frontal area (m²) with the rider sitting up. */
  drag: 0.55,
  /** The bars' lock (rad at the front wheel). */
  lock: 0.65,
  /** Fuel: the tank and its reserve (L); per kWh of work (kg) and at idle (L/h); petrol (kg/L). */
  tank: 14.5,
  reserve: 2,
  perKwh: 0.38,
  idleBurn: 0.3,
  petrol: 0.74,
  /** Engine oil (L): its tank full, below which it runs short; burnt per hour worked, worn (L/h). */
  oil: { full: 2.25, low: 0.6, burnt: 0.02 },
  /** The 6 V battery's charge per second (share): the lamps' draw, the ignition's, the charging above `charges` rpm. */
  battery: {
    lamps: 1 / 3600,
    ignition: 1 / 14400,
    charging: 1 / 1800,
    charges: 1500,
  },
  /**
   * The side stand: the lean it rests at (rad, to its left); the lean past which, ridden off with it down, it digs
   * in; how far (m) it may roll forward on it before the stand swings back and folds (parked facing downhill).
   */
  sideStand: { lean: 0.2, digs: 0.32, folds: 0.15 },
  /** The side boxes' insides (m): the toolbox on the left, the battery box's room beside the battery on the right. */
  toolbox: [0.2, 0.079, 0.21] as const,
  batteryBox: [0.09, 0.079, 0.2] as const,
  /** Below this speed (m/s) the rider wobbles; below `footDown` a foot goes down. */
  balanceFrom: 2,
  footDown: 0.3,
  /**
   * What it lies on once down, each side (m: across from the middle, up from the ground, upright): the engine
   * guard bars' widest at the front, the footrest, the grip's end (build_motorcycle.py's).
   */
  sides: {
    guard: [0.36, 0.42],
    footrest: [0.27, 0.3],
    grip: [0.38, 1.06],
  },
  /** The tyres' section radius (m). */
  tyreSection: 0.045,
  /** The fork's springs and the twin shock absorbers (N/m together), their travel (m), damping. */
  suspension: {
    front: 22000,
    rear: 32000,
    travel: { front: 0.13, rear: 0.08 },
    damping: { good: 0.35, worn: 0.08 },
  },
  /** The chain: slack grows per km; past `jumps` it jumps the sprocket under power. */
  chain: { perKm: 1 / 3000, jumps: 0.95 },
} as const;

export type BulletGear = 'N' | '1' | '2' | '3' | '4';
/** The gears along the pedal: first up from neutral, the rest down ("one up, three down"). */
export const BULLET_PEDAL: readonly BulletGear[] = ['1', 'N', '2', '3', '4'];

/** The lean (rad) it comes to rest at, down: on the first of the engine guard bars and the footrest to touch. */
export const BULLET_LYING_LEAN = Math.min(
  Math.atan2(BULLET.sides.guard[1], BULLET.sides.guard[0]),
  Math.atan2(BULLET.sides.footrest[1], BULLET.sides.footrest[0]),
);

/**
 * Its engine for the shared engine parts (engine.ts): kick-started (no starter's figures); less compression worn
 * (`BULLET_FRICTION_WEAR`). Drawing against its nearly shut slide brakes it (the pumping term, as the Mark 4's): with
 * its idle opening that holds a warm idle at about 800 rpm and a fast idle about 1200 on the choke (it is choked
 * cold), and a shut throttle slows it. Without the pumping, only its light friction held the idle opening back and it
 * free-revved to about 4300 rpm (5250 choked).
 */
export const BULLET_ENGINE: EngineFigures = {
  published: BULLET.engine.spec,
  idle: BULLET.engine.idle,
  stall: BULLET.engine.stall,
  floorRpm: 200,
  inertia: BULLET.engine.inertia,
  idleThrottle: BULLET.engine.idleThrottle,
  chokeOpening: 1.4,
  friction: { base: 0.5, perRpm: 0.0004 },
  pumping: 0.0019,
  fillSlope: 0.6,
  wearLoss: 0.35,
  cylinders: 1,
  strokes: 4,
  fuel: 'petrol',
  perKwh: BULLET.perKwh,
  density: BULLET.petrol,
  idleBurn: BULLET.idleBurn,
};

/** A worn engine's friction (less compression to pump against) is this share less, and its compression this share less. */
export const BULLET_FRICTION_WEAR = 0.3;
export const BULLET_COMPRESSION_WEAR = 0.6;
/** Choked, its carburettor burns this much more. */
export const BULLET_CHOKE_BURN = 1.3;

/**
 * The 6 V battery's volts at a charge (0–1): about 5.7 flat to 6.3 full at rest. The coil reads them (`BULLET_IGNITION`).
 */
export const bulletVolts = (charge: number): number => 5.7 + 0.6 * charge;

/**
 * Battery and coil (electrics.ts): a spark from a tenth of the battery's charge up, weak below a quarter (a kick may
 * not catch on it); the `emg` key position feeds the coil off the alternator alone, so a kicked engine runs with a flat
 * battery.
 */
export const BULLET_IGNITION: CoilIgnition = {
  kind: 'coil',
  amps: 1.5,
  minVolts: bulletVolts(0.1),
  weak: { below: bulletVolts(0.25), spark: 0.4 },
};
export const BULLET_EMG: EmgSpec = { spark: 0.75 };

/** The right foot's lever (gearbox.ts): 1-N-2-3-4 along the pedal, the clutch lever on the left bar. */
export const BULLET_GEARBOX: GearboxSpec<BulletGear> = {
  ratios: BULLET.gears,
  order: BULLET_PEDAL,
  pattern: 'sequential',
  neutral: 'N',
};

/**
 * The Amal carburettor's mixture at a kick: the choke's or the plain jet's cold (a tickled float bowl richer still),
 * warm choked or not, and what a kick's own draw adds.
 */
export const BULLET_AMAL = {
  coldChoke: 0.6,
  cold: 0.1,
  warmChoke: 0.35,
  warm: 0.8,
  kick: 0.1,
} as const;

/**
 * The kick-start lever (kick.ts): a full kick spins it to `BULLET.engine.kick` rpm, caught it runs at 1.1 × idle; the
 * mixture's chance unprimed (a tickled float bowl gives its own: `bulletKick`), a choked warm kick does not flood it.
 */
export const BULLET_KICK: KickSpec = {
  rpm: BULLET.engine.kick,
  catchesAt: 1.1,
  coldBelow: 50,
  mixture: {
    coldChoke: Math.min(1, BULLET_AMAL.coldChoke + BULLET_AMAL.kick),
    cold: Math.min(1, BULLET_AMAL.cold + BULLET_AMAL.kick),
    warmChoke: Math.min(1, BULLET_AMAL.warmChoke + BULLET_AMAL.kick),
    warm: Math.min(1, BULLET_AMAL.warm + BULLET_AMAL.kick),
  },
  chokeFloods: 0,
  wearLoss: 0.4,
  floodedFrom: 0.6,
};

/**
 * Its compression and the kick's ritual (bullet-kick.ts), the crank's place in its four strokes 0–1 (0 just past top
 * dead centre on compression): compression rises from `from`; a slow push stops stiff at `stiff` on it, or turns it on
 * `nudge` of a cycle; eased past on the decompressor it comes to `past`. Kicked from on compression without the
 * decompressor, a spark too early kicks back by `kickback` (less worn: `kickbackWear`), leaving the crank at `thrown`.
 * Kicked from within `swingFrom` of top dead centre the kick has its whole swing, else `weakSwing` of it. With the
 * decompressor held through a kick it spins `decompressedSpin` × a kick's revs and turns on `decompressedTurn`.
 */
export const BULLET_COMPRESSION = {
  from: 0.75,
  stiff: 0.97,
  nudge: 0.25,
  past: 0.05,
  kickback: 0.4,
  kickbackWear: 0.6,
  thrown: 0.6,
  swingFrom: 0.2,
  weakSwing: 0.4,
  decompressedSpin: 1.3,
  decompressedTurn: 0.37,
} as const;

/** The decompressor add-on (framework design: `decompressor`): held, the engine turns against this share of its resistance. */
export const BULLET_DECOMPRESSOR = { eases: 0.3 } as const;

/**
 * The tickler add-on (framework design: `tickle`): each press primes the float bowl so much; past `floodsPast` it
 * floods the cylinder by `floods`; each full kick draws the bowl down by `kickDraws`.
 */
export const BULLET_TICKLER = {
  prime: 0.35,
  floodsPast: 1.2,
  floods: 0.25,
  kickDraws: 0.4,
} as const;

/** The primed float bowl and a flood drain away this share a second. */
export const BULLET_PRIME_DRAINS = 0.01;
export const BULLET_FLOOD_CLEARS = 0.03;

/** A fouled plug misfires (two-stroke.ts `fires`). */
export const BULLET_PLUG: MisfireSpec = {
  plug: { misfireFrom: 0.5, misfireLess: 0.3 },
};

/**
 * Its finned iron barrel in the road's wind (air-cooling.ts): short of oil (below `BULLET.oil.low`) it heats twice as
 * fast (`BULLET_LOW_OIL_HEAT`); short of half that and above `BULLET_SEIZES_ABOVE` °C it seizes.
 */
export const BULLET_COOLING: AirCoolingSpec = {
  heat: 0.004,
  cool: 0.02,
  perRpm: 0.00002,
  stoppedShare: 0.4,
  soak: 0.002,
};
export const BULLET_LOW_OIL_HEAT = 2;
export const BULLET_SEIZES_ABOVE = 170;

/** Its body for the vehicle kit's two-wheeler (kit/two-wheeler.ts): a side stand besides the centre one, and the chain. */
export const BULLET_BODY: TwoWheelerSpec = {
  wheelbase: BULLET.wheelbase,
  wheelRadius: BULLET.wheelRadius,
  wheelInertia: BULLET.wheelInertia,
  clutch: BULLET.clutch,
  driveline: BULLET.driveline,
  tyre: TYRE_SIZES.motorcycle,
  tyreSlip: 0.12,
  flat: { below: 50, grip: 0.55, drag: 0.025 },
  brakes: BULLET.brakes,
  drag: BULLET.drag,
  lock: BULLET.lock,
  balance: {
    from: BULLET.balanceFrom,
    footDown: BULLET.footDown,
    footLean: 0.06,
    wobble: 0.08,
    wobblePerMetre: 3.1,
    most: 0.8,
    follow: 5,
  },
  sides: BULLET.sides,
  tyreSection: BULLET.tyreSection,
  lyingLean: BULLET_LYING_LEAN,
  suspension: BULLET.suspension,
  rough: { tar: 0.003, laterite: 0.014, grass: 0.01, mud: 0.025 },
  sideStand: BULLET.sideStand,
  // Slacker than `jumps`, it jumps the sprocket once the clutch passes half its grip.
  chain: {
    perKm: BULLET.chain.perKm,
    jumps: BULLET.chain.jumps,
    pull: BULLET.clutch * 0.5,
  },
};

/**
 * Wading (wading.ts): its 3.25-19 and 3.50-19 tyres; the forks, the crash guards and the rider's legs meeting the water
 * ahead (narrow); the crankcase's underside about 0.25 m up, the footrests about 0.3 m (water over them wets the
 * rider's feet); the Amal's air intake behind the right side panel about 0.6 m up (its big wheels and high intake
 * ford deeper than the Chetak); the drums' backing plates take water from about 0.15 m. Rounded, unverified.
 */
export const BULLET_WADING: WadingSpec = {
  tyreWidth: TYRE_SIZES.motorcycle.width,
  wheelRadius: BULLET.wheelRadius,
  leading: 1,
  width: 0.4,
  floor: 0.25,
  sills: 0.3,
  intake: 0.6,
  drums: 0.15,
  tyreCd: 0.4,
  bodyCd: 0.35,
  rolling: 0.03,
};

/**
 * How the Bullet weathers (weathering.ts), an open motorcycle: its big wheels under deep valanced mudguards throw less
 * at its sides than the Chetak's, but the crankcase, the crash guards, the footrests and the exhaust low down take the
 * road's mud and dust first, and the rider's boots and legs with them; no roof, no glass. Rain falls on all of it, the
 * riders most. Rounded, set against the renders.
 */
export const BULLET_WEATHERING: WeatheringSpec = {
  mud: {
    front: 0.03,
    sides: 0.03,
    rear: 0.05,
    roof: 0,
    lower: 0.1,
    wheels: 0.3,
    riders: 0.03,
  },
  dust: {
    front: 0.004,
    sides: 0.005,
    rear: 0.01,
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

/** Its engine bolted solid into the frame (vibration.ts): a big single four-stroke, its thump felt through the bars and seat. */
export const BULLET_MOUNTS: MountSpec = {
  stiffness: 1500,
  transmit: 0.08,
  cylinders: 1,
  strokes: 4,
};

/**
 * The start and stop lurch (body-rock.ts), the crank across the frame, so the rock is a pitch (+ nose up): the big iron
 * engine (about 60 kg, some 4 kg·m²) bolted solid into the frame (some 100 kN·m/rad), the bike and rider pitching on
 * the forks and the twin shocks (about 250 kg, some 55 kg·m², some 25 kN·m/rad, damped about a third of critical).
 * Kicked, its heavy flywheel (0.03 kg·m²) thrown round lurches the whole bike; at idle each firing (every other turn,
 * about 7 Hz at 800 rpm) pushes the block back hard, about 90 N·m at its hardest, slow enough to see as the bike
 * rocks on its springs ("thump-thump"), smoothing out as it revs; its compression about 140 N·m (a long-stroke 350), the stop one or two
 * heavy kicks back over a third of a second. Rounded, unverified.
 */
export const BULLET_ROCK: BodyRockSpec = {
  body: { inertia: 55, stiffness: 25000, damping: 750 },
  engine: { inertia: 4, stiffness: 100000, damping: 200 },
  rotating: BULLET.engine.inertia,
  compression: 140,
  bottomed: 1,
  kicked: true,
  firing: { torque: 90, idle: BULLET.engine.idle / RPM },
  stop: { lasts: 0.35, grows: 0.05 },
};

/** The Bullet seen from above (its wheels and its bars' ends), measured from its model, no mirrors (contact/footprint.ts). */
export const BULLET_FOOTPRINT: Footprint = {
  outline: [
    [-1.04, -0.17],
    [0.17, -0.42],
    [1.01, -0.03],
    [1.01, 0.03],
    [0.17, 0.42],
    [-0.98, 0.2],
    [-1.08, 0.09],
  ],
  bands: { bumper: 0.5, body: 0.8, roof: 1.08 },
};
