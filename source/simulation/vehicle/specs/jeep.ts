import type { Footprint } from '../../contact/footprint.js';
import type { CrashPart } from '../../crash.js';
import { TYRE_SIZES } from '../../tyre.js';
import type { BodyRockSpec } from '../body-rock.js';
import type { DieselSpec } from '../diesel.js';
import type { EngineFigures } from '../engine.js';
import type { AxleWheel, FourWheelDriveSpec } from '../kit/four-wheel-drive.js';
import type { SingleTrackFigures } from '../kit/single-track.js';
import type { MountSpec } from '../vibration.js';
import type { WadingSpec } from '../wading.js';
import type { WeatheringSpec } from '../weathering.js';

/**
 * The 1980s Mahindra CJ 500 D, the short Kerala hill jeep: the Willys CJ-3B's flat-fender body (the user's oldjeep.glb,
 * by csmgj7, CC-BY-4.0) on a ladder frame, solid axles on leaf springs, the Peugeot XDP 4.90 diesel (46 kW, 121 N·m)
 * through a four-speed box and a part-time transfer case (2H, 4H, N, 4L) to open differentials front and rear, the
 * front hubs free-wheeling until turned to LOCK by hand. Glow plugs warm it to start; the stop knob cuts its fuel. It
 * carries people on its two front seats and the short side benches, cargo in its small tub, luggage on a roof rack and
 * a trailer on its hitch. Figures rounded and unverified: check against a Mahindra CJ 500 D owner's manual.
 *
 * `CJ500D` is its figures as they always were (jeep.ts re-exports it); the rest are the same figures in the shapes the
 * vehicle kit's shared parts take (vehicle kit design §7, phase 5).
 */
export const CJ500D = {
  /** Kerb (kg), a person (kg); length, width, height with the top, wheelbase, track (m). */
  mass: 1250,
  person: 60,
  length: 3.9,
  width: 1.62,
  height: 1.94,
  wheelbase: 2.3114,
  /** Wider than a real CJ-3B's 1.23 m: set out flush with the user's model's tub (art/records/m11-oldjeep-study.md). */
  track: 1.3,
  wheelRadius: TYRE_SIZES.jeep.diameter / 2,
  /** Its own weight's centre: ahead of the middle of the wheelbase (m, the engine's weight), its height (m). */
  centre: { along: 0.16, height: 0.75 },
  engine: {
    /** The XDP 4.90's figures (62 hp, 121 N·m; Automoli's 540 DP listing; the rpm the period's usual) (engine-curve.ts). */
    spec: {
      idle: 800,
      redline: 4500,
      torque: { nm: 121, rpm: 2500 },
      power: { kw: 46, rpm: 4500 },
    },
    idle: 800,
    stall: 420,
    /** Flywheel and crank (kg·m²); the governor's idle fuel; the starter's cranking speed (rpm). */
    inertia: 0.22,
    idleFuel: 0.05,
    crank: 220,
    /** Turned over slowly against its compression, stopped (N·m): what holds it parked in gear. */
    compression: 90,
  },
  /** The gearbox (reverse negative), the transfer case's high and low, the axles' (front and rear alike). */
  gears: { R: -3.8, N: 0, '1': 3.6, '2': 2.2, '3': 1.45, '4': 1.0 },
  transfer: { high: 1.0, low: 2.46 },
  axle: 5.38,
  driveline: 0.85,
  /** The clutch's most torque (N·m); each wheel with its drum, hub and half-shaft (kg·m²). */
  clutch: 260,
  wheelInertia: 1.4,
  /** Each wheel's unsprung share (kg): the wheel, its drum and half its axle; it presses the ground under the wheel whatever the spring does. */
  unsprung: 60,
  /** Drums on the pedal: most retarding force as a share of the weight, the front's share; the transmission handbrake's. */
  brakes: { most: 0.75, front: 0.6, hand: 0.3 },
  /** Air drag, coefficient × frontal area (m²), by how it is set up: the top up, curtains rolled, frame only, open. */
  drag: { full: 2.3, 'curtains-up': 2.45, frame: 2.0, off: 1.9, folded: -0.25 },
  /** How deep it wades (m): water over its air cleaner's mouth under the bonnet stops the engine. */
  wading: 0.55,
  /** The front wheels' most turn (rad): about a 5.3 m turning circle. */
  lock: 0.4,
  /** Each wheel's leaf spring (N/m), its travel up from rest and its droop (m); its shock absorber (N per m/s). */
  springs: { front: 52000, rear: 42000, bump: 0.09, droop: 0.09, damper: 2800 },
  /** The body's pitch and roll inertia as its mass times these radii squared (m). */
  gyration: { pitch: 0.85, roll: 0.55 },
  /** Fuel: the tank (L), diesel (kg/L), per kWh of work (kg), at idle (L/h). */
  tank: 45,
  diesel: 0.84,
  perKwh: 0.26,
  idleBurn: 0.6,
  /** The battery (A·h): the starter's draw (A·h/s), the alternator's charge (A·h/s). */
  battery: { capacity: 55, starter: 0.04, charge: 0.006 },
  /** The glow plugs: seconds to heat fully held at heat, and to cool. */
  glow: { heat: 8, cool: 30 },
  /** Most it carries: people on its seats, cargo in the tub (kg), on the roof rack (kg). */
  seats: 6,
  tub: 400,
  roof: 75,
  /** The trailer: empty (kg), most load (kg), hitch behind the rear axle (m), hitch to its axle (m). */
  trailer: { mass: 220, most: 500, hitch: 0.95, length: 2.2 },
} as const;

export type JeepGear = keyof typeof CJ500D.gears;
export const JEEP_GEARS: readonly JeepGear[] = ['R', 'N', '1', '2', '3', '4'];

/** Where each wheel is (m): along from the wheelbase's middle (+ ahead), across (+ right). */
export const WHEEL_AT: Readonly<
  Record<AxleWheel, { along: number; across: number }>
> = {
  FL: { along: CJ500D.wheelbase / 2, across: -CJ500D.track / 2 },
  FR: { along: CJ500D.wheelbase / 2, across: CJ500D.track / 2 },
  RL: { along: -CJ500D.wheelbase / 2, across: -CJ500D.track / 2 },
  RR: { along: -CJ500D.wheelbase / 2, across: CJ500D.track / 2 },
};

/**
 * Its diesel's figures as the shared engine parts take them (engine.ts): the published curve, its friction (6 N·m and
 * 0.0032 per rpm; no pumping: a diesel has no throttle plate), its fuel and burn. The governor's idle fuel stands in for
 * a carburettor's idle opening; it has no choke and no throttle fill (the diesel's torque is its rack's, diesel.ts).
 */
export const JEEP_ENGINE: EngineFigures = {
  published: CJ500D.engine.spec,
  idle: CJ500D.engine.idle,
  stall: CJ500D.engine.stall,
  floorRpm: 100,
  inertia: CJ500D.engine.inertia,
  idleThrottle: CJ500D.engine.idleFuel,
  chokeOpening: 1,
  friction: { base: 6, perRpm: 0.0032 },
  pumping: 0,
  fillSlope: 0,
  wearLoss: 0.3,
  cylinders: 4,
  strokes: 4,
  fuel: 'diesel',
  perKwh: CJ500D.perKwh,
  density: CJ500D.diesel,
  idleBurn: CJ500D.idleBurn,
};

/**
 * Its diesel's own (diesel.ts): the glow plugs (8 s to heat at the key's heat position, 30 s to cool; it fires once
 * they are past 0.7 or the coolant past 55 °C, cranked past 0.8 of its cranking speed), the governor (idle fuel, its
 * gain, the cut-off over the redline), its compression holding it stopped, and the starter and battery.
 */
export const JEEP_DIESEL: DieselSpec = {
  glow: { heat: CJ500D.glow.heat, cool: CJ500D.glow.cool, hot: 0.7 },
  warm: 55,
  crank: CJ500D.engine.crank,
  catchShare: 0.8,
  governor: {
    idle: CJ500D.engine.idle,
    idleFuel: CJ500D.engine.idleFuel,
    gain: 0.0004,
    redline: CJ500D.engine.spec.redline,
    cutoff: 150,
  },
  compression: CJ500D.engine.compression,
  compressionWear: 0.5,
  starter: { torque: 150, overrun: 1.3, draw: CJ500D.battery.starter },
  battery: { full: 5, least: 0.3 },
};

/**
 * How it turns (kit/single-track.ts): its crossply tyres' cornering stiffness per newton of each axle's load, the
 * front's softer (the stiff front leaves taking more of the roll's weight transfer), about 4.3° of understeer a g while
 * within their grip; the rear holding 15% more grip sideways, so the front lets go first; its yaw inertia about its mass
 * times 1.0 m squared (the centre of mass to each axle multiplied, 0.86 × 1.18). Rounded, unverified.
 */
export const JEEP_HANDLING: SingleTrackFigures = {
  cornering: { front: 5, rear: 8 },
  grip: { front: 1, rear: 1.15 },
  yawGyration: 1,
};

/** The four-wheel-drive body's figures (kit/four-wheel-drive.ts). */
export const JEEP_BODY: FourWheelDriveSpec = {
  kerb: CJ500D.mass,
  centre: CJ500D.centre,
  wheelbase: CJ500D.wheelbase,
  track: CJ500D.track,
  wheelRadius: CJ500D.wheelRadius,
  wheelAt: WHEEL_AT,
  tyre: TYRE_SIZES.jeep,
  tyreSlip: 0.12,
  unsprung: CJ500D.unsprung,
  springs: CJ500D.springs,
  gyration: CJ500D.gyration,
  handling: JEEP_HANDLING,
  clutch: CJ500D.clutch,
  driveline: CJ500D.driveline,
  wheelInertia: CJ500D.wheelInertia,
  brakes: CJ500D.brakes,
  flat: { below: 60, grip: 0.55, rolling: 0.03 },
  ruinedGrip: 0.7,
  bentRolling: 0.02,
  towed: { moving: 0.9, rolling: 0.02 },
  scrape: 0.6,
};

/**
 * How deep it wades (wading.ts): its 7.00-16 tyres; below about 0.18 m only they meet the water, above it the axles'
 * differentials, the springs and the ladder frame across its whole width (its old ford drag, about 290 N per (m/s)² in
 * 35 cm, kept: about 255 here with the tyres'); the tub's floor about 0.5 m; the air cleaner's mouth under the bonnet
 * 0.55 m (the old `wading` figure); the drums 0.2 m. A ford of 35 cm is crossed slowly with its bow wave short of the
 * intake; 70 cm drowns it.
 */
export const JEEP_WADING: WadingSpec = {
  tyreWidth: TYRE_SIZES.jeep.width,
  wheelRadius: CJ500D.wheelRadius,
  leading: 2,
  width: CJ500D.width,
  floor: 0.18,
  sills: 0.5,
  intake: CJ500D.wading,
  drums: 0.2,
  tyreCd: 0.9,
  bodyCd: 1.2,
  rolling: 0.03,
};

/**
 * How the jeep weathers (weathering.ts): big tyres under short flat fenders throw the trail's mud up its sides and its
 * tail, the lower body most; an open jeep's people take the rain and some of the mud; the windscreen dust (its two
 * wipers sweep it). Rounded, set against the renders.
 */
export const JEEP_WEATHERING: WeatheringSpec = {
  mud: {
    front: 0.03,
    sides: 0.05,
    rear: 0.06,
    roof: 0,
    lower: 0.12,
    wheels: 0.3,
    riders: 0.015,
  },
  dust: {
    front: 0.004,
    sides: 0.007,
    rear: 0.012,
    roof: 0.004,
    lower: 0.012,
    wheels: 0.02,
    riders: 0.003,
  },
  rain: {
    front: 0.9,
    sides: 0.8,
    rear: 0.7,
    roof: 1,
    lower: 0.35,
    wheels: 0.4,
    riders: 0.6,
  },
  panes: { screen: true, rear: false, sides: false },
  screenDust: 0.004,
  wipers: true,
};

/** Its four-cylinder diesel on rubber mounts (vibration.ts): a diesel's knock felt through the open body. */
export const JEEP_MOUNTS: MountSpec = {
  stiffness: 1500,
  transmit: 0.06,
  cylinders: 4,
  strokes: 4,
};

/**
 * The start and stop lurch (body-rock.ts), the crank lying along the frame (as the Mark 4's), so the rock is a roll
 * (+ right side up): the diesel and its gearbox (about 250 kg, some 8 kg·m² about the crank) on its rubber mounts
 * (JEEP_MOUNTS), the body rolling on its leaf springs (about 1400 kg laden, some 450 kg·m², some 40 kN·m/rad, damped
 * about a fifth of critical). Its heavy flywheel (0.22 kg·m²) spun up by the starter and the catch rolls it over; at
 * cranking speed each cylinder's compression (about 120 N·m at its hardest on a diesel's 21:1) shudders it; the stop
 * knob cuts the fuel and its last compressions shudder it over 0.6 s. Its idle firing (about 27 Hz) is the shake's.
 * Rounded, unverified.
 */
export const JEEP_ROCK: BodyRockSpec = {
  body: { inertia: 450, stiffness: 40000, damping: 1700 },
  engine: { inertia: 8, stiffness: 5000, damping: 60 },
  rotating: CJ500D.engine.inertia,
  compression: 120,
  bottomed: 3,
  stop: { lasts: 0.6, grows: 0.08 },
};

/** Cargo for the tub: each one's mass (kg) and how much tub floor it takes (m²). */
export const JEEP_CARGO = {
  'rice-sack': { name: 'A sack of rice', kg: 50, floor: 0.3 },
  'tea-sack': { name: 'A sack of tea leaf', kg: 30, floor: 0.35 },
  'cardamom-sack': { name: 'A sack of cardamom', kg: 25, floor: 0.3 },
  'rubber-sheets': { name: 'A bundle of rubber sheets', kg: 40, floor: 0.4 },
  'gas-cylinder': { name: 'A gas cylinder', kg: 30, floor: 0.08 },
  'tool-box': { name: 'A tool box', kg: 15, floor: 0.12 },
} as const;
export type JeepCargo = keyof typeof JEEP_CARGO;
/** The tub's floor (m²) behind the front seats, between the benches. */
export const TUB_FLOOR = 1.0;

/** Where the people sit, in the order they get in (m: along, across, height of their weight). */
export const JEEP_SEAT_PLACES = [
  { along: -0.5, across: 0.45, height: 1.1 },
  { along: -0.5, across: -0.45, height: 1.1 },
  { along: -1.05, across: -0.6, height: 1.23 },
  { along: -1.05, across: 0.6, height: 1.23 },
  { along: -1.45, across: -0.6, height: 1.23 },
  { along: -1.45, across: 0.6, height: 1.23 },
] as const;

/**
 * The jeep for crash.ts: a ladder frame and bumper stiff at the front, a softer tail, the tub's thin sides; open (no
 * doors, a soft top at most); the engine in front; the parts that break where they are.
 */
export const JEEP_CRASH_PARTS: readonly CrashPart[] = [
  {
    id: 'headlamp-left',
    along: 1.7192,
    across: -0.475,
    height: 1.093,
    reach: 0.13,
    breaks: 2.5,
  },
  {
    id: 'headlamp-right',
    along: 1.7192,
    across: 0.475,
    height: 1.093,
    reach: 0.13,
    breaks: 2.5,
  },
  {
    id: 'indicator-front-left',
    along: 1.8077,
    across: -0.751,
    height: 0.869,
    reach: 0.06,
    breaks: 3,
  },
  {
    id: 'indicator-front-right',
    along: 1.8077,
    across: 0.751,
    height: 0.869,
    reach: 0.06,
    breaks: 3,
  },
  {
    id: 'radiator',
    along: 1.4847,
    across: 0,
    height: 0.96,
    reach: 0.4,
    breaks: 4.5,
  },
  {
    id: 'steering',
    along: 1.2,
    across: 0,
    height: 0.35,
    reach: 0.6,
    breaks: 6.5,
  },
  {
    id: 'wheel-FL',
    along: 1.1557,
    across: -0.65,
    height: 0.367,
    reach: 0.3,
    breaks: 4,
  },
  {
    id: 'wheel-FR',
    along: 1.1557,
    across: 0.65,
    height: 0.367,
    reach: 0.3,
    breaks: 4,
  },
  {
    id: 'wheel-RL',
    along: -1.1557,
    across: -0.65,
    height: 0.367,
    reach: 0.3,
    breaks: 4.5,
  },
  {
    id: 'wheel-RR',
    along: -1.1557,
    across: 0.65,
    height: 0.367,
    reach: 0.3,
    breaks: 4.5,
  },
  {
    id: 'tail-lamp-left',
    along: -1.7887,
    across: -0.635,
    height: 0.84,
    reach: 0.1,
    breaks: 2.5,
  },
  {
    id: 'tail-lamp-right',
    along: -1.7887,
    across: 0.635,
    height: 0.84,
    reach: 0.1,
    breaks: 2.5,
  },
  {
    id: 'indicator-rear-left',
    along: -1.72,
    across: -0.71,
    height: 0.72,
    reach: 0.06,
    breaks: 2.5,
  },
  {
    id: 'indicator-rear-right',
    along: -1.72,
    across: 0.71,
    height: 0.72,
    reach: 0.06,
    breaks: 2.5,
  },
  {
    id: 'fuel-filler',
    along: -1.5,
    across: -0.87,
    height: 0.88,
    reach: 0.2,
    breaks: 6,
  },
  {
    id: 'spare',
    along: -1.92,
    across: 0,
    height: 0.92,
    reach: 0.37,
    breaks: 7,
  },
  {
    id: 'tailgate',
    along: -1.72,
    across: 0,
    height: 0.85,
    reach: 0.5,
    breaks: 6,
  },
];

/** The jeep seen from above (the spare on its tail, the tub, the bumper), measured from its model, no canvas (contact/footprint.ts). */
export const JEEP_FOOTPRINT: Footprint = {
  outline: [
    [-2.01, -0.29],
    [-1.84, -0.82],
    [-1.54, -0.89],
    [1.58, -0.86],
    [1.72, -0.78],
    [1.72, 0.75],
    [1.58, 0.83],
    [-1.62, 0.84],
    [-1.84, 0.79],
    [-2.01, 0.29],
  ],
  bands: { bumper: 0.7, body: 1.0, roof: 1.77 },
};
