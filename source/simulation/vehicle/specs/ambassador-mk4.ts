import type { Footprint } from '../../contact/footprint.js';
import type { CrashPart, CrashSeat, DoorLatch } from '../../crash.js';
import { CAR_TYRE } from '../../tyre.js';
import type { BrakeSpec } from '../brakes.js';
import type { FourWheelSpec } from '../kit/four-wheel.js';
import type { SingleTrackFigures } from '../kit/single-track.js';
import type { PowertrainRoll } from '../body-rock.js';
import type { PowertrainSpec } from '../powertrain.js';
import type { SuspensionSpec } from '../suspension.js';
import type { MountSpec } from '../vibration.js';

/**
 * The Hindustan Ambassador Mark 4 (1979 on) by its published figures: the 1489 cc B-series petrol (55 bhp at about
 * 4200, about 108 N·m at 2500, torque unconfirmed), a four-speed column change, a 4.3 rear axle, drums all round,
 * a 55 L tank, dynamo, coil ignition. Rounded and unverified; checked against a Mark 4 owner's manual and brochures
 * (art/records/m11-ambassador.md). The crash parts and seats are today's model's, re-measured on the new model.
 */
export type AmbassadorGear = 'R' | 'N' | '1' | '2' | '3' | '4';

/** The powertrain's figures, typed to its spec directly so its gears and parts stay the spec's own types. */
export const AMBASSADOR_MK4_POWER: PowertrainSpec<AmbassadorGear> = {
  engine: {
    published: {
      idle: 750,
      redline: 5000,
      torque: { nm: 108, rpm: 2500 },
      power: { kw: 41, rpm: 4200 },
    },
    idle: 750,
    stall: 350,
    launch: 1600,
    floorRpm: 150,
    inertia: 0.14,
    // With the pumping below: about 750 rpm idling warm, a fast idle about 1400 on the choke, and the revs fall from
    // 5000 to under 1200 in about 1.5 s with the throttle shut, as a B-series does.
    idleThrottle: 0.231,
    chokeOpening: 1.41,
    friction: { base: 4, perRpm: 0.0025 },
    pumping: 0.03,
    fillSlope: 0.51,
    wearLoss: 0.35,
    cylinders: 4,
    strokes: 4,
    fuel: 'petrol',
    // Per kWh of indicated (gross) work, which is what the engine model burns fuel by (made torque × spin, friction
    // and pumping included): lower than a brake figure (about 0.34 kg/kWh for a B-series) because the friction and
    // pumping that the brake figure nets off are counted in this work. Gives about 11.8 km/L at a steady 50 km/h.
    perKwh: 0.22,
    density: 0.74,
    idleBurn: 0.9,
    // Catching, its revs flare to about 1200–1300 rpm and settle back towards idle over a second or two.
    catchFlare: { opening: 0.8, seconds: 0.75 },
    // Cold without the choke it cranks and won't catch: only a long, battery-draining crank (15 s) fires it.
    catchAfter: {
      coldChoke: 0.9,
      cold: 15,
      warmChoke: 1.6,
      warm: 0.5,
      coldBelow: 45,
    },
  },
  electrics: {
    battery: { ah: 35 },
    charger: { kind: 'dynamo', amps: 16, cutIn: 900, full: 1600 },
    ignition: { kind: 'coil', amps: 3, minVolts: 8 },
    starter: { crankRpm: 240, amps: 160, minVolts: 10.2 },
    loads: {
      headlamps: 9,
      sidelamps: 2,
      brakeLamps: 3,
      indicators: 3,
      horn: 5,
      wipers: 3,
      dashLamps: 1,
      interiorLamp: 1,
    },
  },
  gearbox: {
    ratios: { R: -3.6, N: 0, '1': 3.6, '2': 2.2, '3': 1.4, '4': 1.0 },
    order: ['R', 'N', '1', '2', '3', '4'],
    pattern: 'gated',
    neutral: 'N',
    reverse: 'R',
  },
  finalDrive: 4.3,
  efficiency: 0.9,
  clutch: { grip: 170 },
  wheelInertia: 2.4,
  tank: {
    /** About 55 L, carbaze's Mark 4 listing (later Ambassadors 54 L); to check. */
    capacity: 55,
    reserve: 0,
    bowl: 0.0075,
    feedRate: 0.02,
    tap: false,
  },
  cooling: {
    thermostat: 85,
    boils: 108,
    seizes: 128,
    heatShare: 0.35,
    still: 90,
    perSpeed: 28,
    fan: 150,
    litres: 9,
    capacity: 4186,
    iron: 15000,
    fuelEnergy: 0.74 * 44e6,
  },
  bumpStart: 500,
  runOn: { above: 95, seconds: 0.6 },
};

export const AMBASSADOR_MK4 = {
  /** Kerb weight without people (kg); each person aboard (kg). */
  mass: 1130,
  person: 70,
  length: 4.31,
  /**
   * How far the bumpers' faces reach ahead of and behind the middle of the wheelbase (m): the short nose and the long
   * tail (0.76 m and 1.07 m from the axles), as the model is drawn (art/records/m11-ambassador-design-study.md).
   */
  reach: { front: 2.0, rear: 2.31 },
  width: 1.66,
  wheelbase: 2.47,
  wheelRadius: CAR_TYRE.diameter / 2,
  drag: 0.58 * 2.2,
  brakes: { most: 0.8, front: 0.6, hand: 0.3 } satisfies BrakeSpec,
  /** Steering lock at the front wheels (rad). */
  lock: 0.6,
  power: AMBASSADOR_MK4_POWER,
} as const;

export type AmbassadorWheel =
  | 'front-left'
  | 'front-right'
  | 'rear-left'
  | 'rear-right';

/**
 * The Mark 4's springs (independent torsion-bar front, leaf-spring live rear axle; to check): soft, as these cars ride,
 * about 1.2 Hz; dampers about a third of critical. Corners from the centre of mass, which sits 0.099 m ahead of the
 * car's middle (54% of the weight on the front wheels); track about 1.35 m. The roll axis about 0.25 m up (to check)
 * gives about 6.6° of roll a g. The sprung 1000 kg and 4 × 32.5 kg unsprung make the 1130 kg kerb weight. Rounded,
 * unverified.
 */
export const AMBASSADOR_MK4_SUSPENSION: SuspensionSpec<AmbassadorWheel> = {
  order: ['front-left', 'front-right', 'rear-left', 'rear-right'],
  sprung: 1000,
  unsprung: 32.5,
  pitchInertia: 1500,
  rollInertia: 400,
  centreHeight: 0.58,
  rollCentre: 0.25,
  corners: {
    'front-left': {
      along: 1.136,
      across: -0.675,
      spring: 15000,
      damper: 1200,
      bump: 0.08,
    },
    'front-right': {
      along: 1.136,
      across: 0.675,
      spring: 15000,
      damper: 1200,
      bump: 0.08,
    },
    'rear-left': {
      along: -1.334,
      across: -0.675,
      spring: 16000,
      damper: 1300,
      bump: 0.08,
    },
    'rear-right': {
      along: -1.334,
      across: 0.675,
      spring: 16000,
      damper: 1300,
      bump: 0.08,
    },
  },
  restShare: {
    'front-left': 0.27,
    'front-right': 0.27,
    'rear-left': 0.23,
    'rear-right': 0.23,
  },
  // The bumpers' lower corners (along from the centre of mass, 0.099 m ahead of the middle; `reach`): about 30 cm up
  // at the front and 33 cm at the back (roughly 21° to approach a slope and 17° to leave one; to check).
  underbody: [
    { along: 1.85, across: -0.6, clearance: 0.3 },
    { along: 1.85, across: 0.6, clearance: 0.3 },
    { along: -2.36, across: -0.6, clearance: 0.33 },
    { along: -2.36, across: 0.6, clearance: 0.33 },
  ],
};

/** The B-series on its rubber mounts (stiffness about 3000 N·m/rad; the body feels 2 cm per radian). Unverified. */
export const AMBASSADOR_MK4_MOUNTS: MountSpec = {
  stiffness: 3000,
  transmit: 0.02,
  cylinders: 4,
  strokes: 4,
};

/**
 * The B-series and its gearbox rolling on the mounts (body-rock.ts): about 170 kg rolling about the crank (about 6
 * kg·m²), the rubber damped about a sixth of critical; a cylinder's compression against the crank at cranking speed
 * at its hardest, about 50 N·m (some 9 bar on a 73 mm bore at a 28 mm lever); worn out, the mounts sit on their stops,
 * about three times stiffer. Unverified.
 */
export const AMBASSADOR_MK4_ROCK: PowertrainRoll = {
  inertia: 6,
  damping: 40,
  compression: 50,
  bottomed: 3,
};

/** How far the centre of mass sits ahead of the car's middle (m): seats and crash parts are measured from the middle. */
export const AMBASSADOR_MK4_CENTRE_AHEAD = 0.099;

export const AMBASSADOR_MK4_CRASH_PARTS: readonly CrashPart[] = [
  {
    id: 'headlamp-left',
    along: 1.93,
    across: -0.6,
    height: 0.75,
    reach: 0.12,
    breaks: 2.5,
  },
  {
    id: 'headlamp-right',
    along: 1.93,
    across: 0.6,
    height: 0.75,
    reach: 0.12,
    breaks: 2.5,
  },
  {
    id: 'radiator',
    along: 1.73,
    across: 0,
    height: 0.75,
    reach: 0.35,
    breaks: 4.5,
  },
  {
    id: 'steering',
    along: 1.5,
    across: 0,
    height: 0.4,
    reach: 0.6,
    breaks: 6.5,
  },
  {
    id: 'wheel-front-left',
    along: 1.235,
    across: -0.68,
    height: 0.33,
    reach: 0.3,
    breaks: 4,
  },
  {
    id: 'wheel-front-right',
    along: 1.235,
    across: 0.68,
    height: 0.33,
    reach: 0.3,
    breaks: 4,
  },
  {
    id: 'wheel-rear-left',
    along: -1.235,
    across: -0.68,
    height: 0.33,
    reach: 0.3,
    breaks: 4.5,
  },
  {
    id: 'wheel-rear-right',
    along: -1.235,
    across: 0.68,
    height: 0.33,
    reach: 0.3,
    breaks: 4.5,
  },
  {
    id: 'tail-lamp-left',
    along: -2.23,
    across: -0.64,
    height: 0.72,
    reach: 0.1,
    breaks: 2.5,
  },
  {
    id: 'tail-lamp-right',
    along: -2.23,
    across: 0.64,
    height: 0.72,
    reach: 0.1,
    breaks: 2.5,
  },
  // The filler on the right rear wing's top (the user's confirmation, 2026-10-29): the one place that says which side
  // it is on (ambassador-fire.ts takes the overfill's ground spot from it).
  {
    id: 'fuel-filler',
    along: -1.64,
    across: 0.7,
    height: 0.99,
    reach: 0.15,
    breaks: 6,
  },
  // The fuel line and carburettor over the exhaust manifold (the B-series has both manifolds on its left), the battery
  // on the right of the engine bay, the tank under the boot floor (unverified places).
  {
    id: 'fuel-line',
    along: 1.25,
    across: -0.28,
    height: 0.62,
    reach: 0.3,
    breaks: 7,
  },
  {
    id: 'battery',
    along: 1.45,
    across: 0.5,
    height: 0.7,
    reach: 0.2,
    breaks: 8,
  },
  {
    id: 'fuel-tank',
    along: -1.75,
    across: -0.3,
    height: 0.45,
    reach: 0.35,
    breaks: 7,
  },
];

/** Seats: the driver front right (seat 0), front left, rear left, rear right (the riders' `seat_0..3`). */
export const AMBASSADOR_MK4_SEATS: readonly CrashSeat[] = [
  { along: -0.1, across: 0.35, height: 0.9, facing: 'forward', holding: true },
  {
    along: -0.1,
    across: -0.35,
    height: 0.9,
    facing: 'forward',
    holding: false,
  },
  {
    along: -0.95,
    across: -0.4,
    height: 0.9,
    facing: 'forward',
    holding: false,
  },
  { along: -0.95, across: 0.4, height: 0.9, facing: 'forward', holding: false },
];

/** The Mark 4's doors, each by its id (its parts' and its openings'). */
export type Mk4Door =
  | 'door-front-left'
  | 'door-front-right'
  | 'door-rear-left'
  | 'door-rear-right';

/**
 * Its doors' latches (crash.ts `doorBursts`): each door's middle on its side of the body (the half width), at its
 * waist, a blow anywhere on the door counting in full. An old latch on a striker with no anti-burst lip (as before the
 * door-retention rules of the late 1960s) springs when the door's frame is pushed in about a hand's width
 * round it: a local blow of about 7 m/s (25 km/h), so a side blow at 50 km/h bursts the struck side's doors open and
 * one at 20 km/h does not, and a head-on blow, its crush stopping short of the doors, bursts none. Rounded, unverified.
 */
export const MK4_DOOR_LATCHES: Readonly<Record<Mk4Door, DoorLatch>> = {
  'door-front-left': {
    along: -0.05,
    across: -0.83,
    height: 0.8,
    reach: 0.45,
    holds: 7,
  },
  'door-front-right': {
    along: -0.05,
    across: 0.83,
    height: 0.8,
    reach: 0.45,
    holds: 7,
  },
  'door-rear-left': {
    along: -0.95,
    across: -0.83,
    height: 0.8,
    reach: 0.4,
    holds: 7,
  },
  'door-rear-right': {
    along: -0.95,
    across: 0.83,
    height: 0.8,
    reach: 0.4,
    holds: 7,
  },
};

/**
 * The forward speed felt (m/s, past what holding on takes) at which an unbelted front occupant's head carries them
 * through an intact toughened windscreen: about 14 m/s, a 50 km/h stop. Toughened glass breaks to small cubes and
 * leaves the frame open, so a head that breaks it goes on through (the unbelted ejections of the 1960s–70s crash
 * studies, before laminated screens and belts); the driver, holding the wheel, needs that much more. A laminated
 * screen cracks and holds them in.
 */
export const MK4_WINDSCREEN_THROUGH = 14;

/** Every part of the Mark 4 the simulation knows and the Workshop can remove or wear (art/records/m11-ambassador.md). */
export const AMBASSADOR_MK4_PARTS = [
  'battery',
  'fan-belt',
  'radiator',
  'radiator-cap',
  'ht-lead-1',
  'ht-lead-2',
  'ht-lead-3',
  'ht-lead-4',
  'spark-plugs',
  'distributor-cap',
  'coil',
  'air-filter',
  'engine-mounts',
  'fuse-lamps',
  'fuse-horn',
  'fuse-wipers',
  'brake-shoes-front',
  'brake-shoes-rear',
  'clutch-cable',
  'clutch-plate',
  'prop-shaft',
  'half-shaft-left',
  'half-shaft-right',
  'wheel-front-left',
  'wheel-front-right',
  'wheel-rear-left',
  'wheel-rear-right',
  'wheel-nuts-front-left',
  'wheel-nuts-front-right',
  'wheel-nuts-rear-left',
  'wheel-nuts-rear-right',
  'spring-front-left',
  'spring-front-right',
  'spring-rear-left',
  'spring-rear-right',
  'damper-front-left',
  'damper-front-right',
  'damper-rear-left',
  'damper-rear-right',
  'steering-linkage',
  'silencer',
  'fuel-cap',
  'headlamp-left',
  'headlamp-right',
  'tail-lamp-left',
  'tail-lamp-right',
  'fuel-tank',
  'fuel-line',
  'carburettor',
  'oil-filler-cap',
  'wiring',
  'door-front-left',
  'door-front-right',
  'door-rear-left',
  'door-rear-right',
  'bonnet',
  'boot-lid',
  'glass-front',
  'glass-rear',
  'glass-left',
  'glass-right',
] as const;
export type AmbassadorPart = (typeof AMBASSADOR_MK4_PARTS)[number];

/** Its fluids: engine oil, gearbox oil and brake fluid (the coolant is the powertrain's `water`, the fuel its tank). */
export const AMBASSADOR_MK4_FLUIDS = [
  'engine-oil',
  'gearbox-oil',
  'brake-fluid',
] as const;
export type AmbassadorFluid = (typeof AMBASSADOR_MK4_FLUIDS)[number];

/** Which part each of crash.ts's breakable parts is (the indicators go with the headlamps). */
export const CRASH_TO_PART: Readonly<Record<string, AmbassadorPart>> = {
  'headlamp-left': 'headlamp-left',
  'headlamp-right': 'headlamp-right',
  radiator: 'radiator',
  steering: 'steering-linkage',
  'wheel-front-left': 'wheel-front-left',
  'wheel-front-right': 'wheel-front-right',
  'wheel-rear-left': 'wheel-rear-left',
  'wheel-rear-right': 'wheel-rear-right',
  'tail-lamp-left': 'tail-lamp-left',
  'tail-lamp-right': 'tail-lamp-right',
  'fuel-filler': 'fuel-cap',
  'fuel-line': 'fuel-line',
  battery: 'battery',
  'fuel-tank': 'fuel-tank',
};

/** A wheel off: its drum sits this much lower (m) and scrapes the road at this share of the corner's load. */
export const AMBASSADOR_MK4_WHEEL_OFF = { drop: 0.2, scrape: 0.6 } as const;
/** Loose nuts wobble the steering by `amount × sin(odometer × perMetre)` (rad). */
export const AMBASSADOR_MK4_WOBBLE = { amount: 0.01, perMetre: 2 } as const;

/**
 * How the Mark 4 turns (kit/single-track.ts): its crossply tyres' cornering stiffness per newton of each axle's load,
 * the front's softer (the torsion-bar front taking more of the roll's weight transfer), about 4.3° of understeer a g
 * while within their grip; the rear holding 15% more grip sideways, so the front lets go first; its yaw inertia about
 * its mass times 1.23 m squared (the centre of mass to each axle multiplied, 1.136 × 1.334). Rounded, unverified.
 */
export const AMBASSADOR_MK4_HANDLING: SingleTrackFigures = {
  cornering: { front: 5, rear: 8 },
  grip: { front: 1, rear: 1.15 },
  yawGyration: 1.23,
};

/** The Mark 4 as the kit's four-wheel body sees it (kit/four-wheel.ts): its layout, tyres, drag and powertrain. */
export const AMBASSADOR_MK4_BODY: FourWheelSpec<AmbassadorGear> = {
  suspension: AMBASSADOR_MK4_SUSPENSION,
  centreAhead: AMBASSADOR_MK4_CENTRE_AHEAD,
  wheelbase: AMBASSADOR_MK4.wheelbase,
  wheelRadius: AMBASSADOR_MK4.wheelRadius,
  tyre: CAR_TYRE,
  wheelOff: AMBASSADOR_MK4_WHEEL_OFF,
  wobble: AMBASSADOR_MK4_WOBBLE,
  handling: AMBASSADOR_MK4_HANDLING,
  drag: AMBASSADOR_MK4.drag,
  power: AMBASSADOR_MK4_POWER,
};

/** The Mark 4's body seen from above (its bumpers' faces, the wings' bulge), measured from its model (contact/footprint.ts). */
export const AMBASSADOR_MK4_FOOTPRINT: Footprint = {
  outline: [
    [-2.29, -0.57],
    [-2.24, -0.79],
    [-2.12, -0.86],
    [1.8, -0.85],
    [2.01, -0.69],
    [2.01, 0.69],
    [1.8, 0.85],
    [-2.12, 0.86],
    [-2.24, 0.79],
    [-2.29, 0.57],
  ],
  bands: { bumper: 0.6, body: 0.95, roof: 1.6 },
};
