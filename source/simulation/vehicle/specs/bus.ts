import type { Footprint } from '../../contact/footprint.js';
import type { TyreSize } from '../../tyre.js';
import type { MountSpec } from '../vibration.js';
import type { DieselSpec } from '../diesel.js';
import type { EngineFigures } from '../engine.js';
import type { WeatheringSpec } from '../weathering.js';

/**
 * The 1980s Kerala stage-carriage bus (docs/superpowers/specs/2026-11-06-kerala-bus-design.md): one coach body of a
 * local body builder's kind on either chassis, the KSRTC's Leyland Comet or a private operator's Tata 1210. Body
 * figures estimated from photos and the research (art/records/m11-bus.md): about 10.5 m long, 2.5 m wide (the widest the research allows: a 3+2 ordinary is tight), the floor
 * about 1.0 m up, one open doorway on the left at the rear (both models, the user's choice: everyone in and out there,
 * two steps, a half-height door leaf), the driver's own door on the right,
 * benches 3+2 with the three-seater on the right, the ladies' seats front left, a roof carrier over the rear two-thirds
 * with its ladder at the back. Laid out as a front-engined bus on a truck chassis: the driver and the engine box over
 * the front axle, the doorway just behind the rear twins in the long rear overhang. One coach body to one bus
 * wheelbase (about 5 m) on either chassis. Along is from the wheelbase's middle (+ ahead), across + right, heights over
 * the ground.
 */

export type BusModel = 'ksrtc' | 'private';
export type BusGear = 'R' | 'N' | '1' | '2' | '3' | '4' | '5';
export const BUS_GEARS: readonly BusGear[] = [
  'R',
  'N',
  '1',
  '2',
  '3',
  '4',
  '5',
];
export type BusCrewRole = 'driver' | 'conductor' | 'kili';
/**
 * What opens on the bus (the kit's `openings` stage): the half-height leaf at the rear doorway (hinged at its front edge,
 * swinging out toward the front), the driver's door on the right, the bonnet over the engine box.
 */
export type BusOpening = 'rear-door' | 'driver-door' | 'bonnet';
export const BUS_OPENINGS: readonly BusOpening[] = [
  'rear-door',
  'driver-door',
  'bonnet',
];

/**
 * What a chassis gives the bus: its engine and diesel, its gears, axle, clutch, brakes, springs, tyres and tanks. Not
 * its wheelbase or track: those are the bus variant's (`BUS_VARIANTS`).
 */
export interface BusChassis {
  id: string;
  name: string;
  engine: EngineFigures;
  diesel: DieselSpec;
  /** The published curve's idle, redline, torque and power (engine-curve.ts) for the shell's gears. */
  curve: EngineFigures['published'];
  gears: Readonly<Record<BusGear, number>>;
  axle: number;
  driveline: number;
  clutch: number;
  tyre: TyreSize;
  /** Each rear wheel two tyres side by side (twice the stiffness and inertia), as heavy vehicles have. */
  twinRear: boolean;
  /** Kerb of the bare chassis with cab (kg); its centre (m). */
  kerb: number;
  /** Along is ahead of the wheelbase's middle (the engine and cab forward); height over the ground. */
  centre: { along: number; height: number };
  /** Its engine on its mounts (vibration.ts). */
  mounts: MountSpec;
  unsprung: number;
  wheelInertia: number;
  springs: {
    front: number;
    rear: number;
    bump: number;
    droop: number;
    damper: number;
  };
  /**
   * How the body rolls on its leaves (kit/four-wheel-drive.ts): the springs' spacing across under the frame's rails
   * (m), narrower than the track, and the roll centre's height over the ground at their seats on the axles (m).
   */
  roll: { springTrack: number; centre: number };
  brakes: { most: number; front: number; hand: number };
  /** Its rated gross weight (kg): the brakes are sized for it (a full bus stops longer). */
  ratedGross: number;
  /** The front wheels' most turn (rad). */
  lock: number;
  /** Diesel tank (L); battery (A·h, its starter draw and charge, A·h/s); system volts. */
  tank: number;
  battery: { capacity: number; starter: number; charge: number };
  volts: 12 | 24;
}

/**
 * Both chassis' leaves under their frame's rails, about 1.0 m apart across (the 1.9 m track's wheels outboard of
 * them), seated on the axles about 0.7 m over the ground (a 9.00-20's 0.5 m hub and the axle beam under the leaves):
 * the roll centre of a live axle on semi-elliptic leaves is near its spring seats. Estimated (art/records/m11-bus.md).
 */
export const BUS_ROLL = { springTrack: 1.0, centre: 0.7 } as const;

/**
 * Both chassis' leaves as a bus (N/m a wheel, front and rear) and their shock absorbers (N per m/s): stiff enough that
 * the empty bus leans about 5° a g on `BUS_ROLL` (a leaf-sprung heavy vehicle with no anti-roll bar, 4–7°/g), the
 * dampers holding its sway to one swing back. Estimated, set against the bus test (art/records/m11-bus.md).
 */
export const BUS_LEAVES = {
  front: 400000,
  rear: 640000,
  damper: 20000,
} as const;

/** A seat's place (m) and whether it is a ladies' seat; row 0 is the front. */
export interface BusSeatPlace {
  row: number;
  place: number;
  along: number;
  across: number;
  height: number;
  ladies: boolean;
}

export const BUS_BODY = {
  length: 10.5,
  /** The nose and the tail, along (m): a 1.6 m front overhang, a 3.9 m rear one (the length between them). */
  nose: 4.1,
  tail: -6.4,
  width: 2.5,
  /** The side walls' thickness (m): the inside is the width less two of these. */
  wall: 0.05,
  /** A seat's share of a bench across (m). */
  seatWidth: 0.4,
  /** Over the roof carrier's deck (without loads); the roof's crown over the ground; inside from floor to ceiling (m). */
  height: 3.03,
  crown: 2.93,
  headroom: 1.9,
  floor: 1.0,
  /** The cab's back (the bulkhead behind the driver and the engine box, just behind the front wheel), along (m). */
  cabBack: 1.9,
  /** A wheel arch's half length along, from its axle (m): the 9.00-20's radius and its clearance. */
  arch: 0.6,
  /** Its body's own weight (kg) and centre (m: along from the wheelbase's middle, height). */
  mass: 2400,
  /** Its body's weight acts midway from nose to tail (the bus test checks it). */
  centre: { along: -1.15, height: 1.7 },
  person: 60,
  /**
   * The one doorway, at the rear (both models; no front doorway): its middle along and across (m), clear width, the
   * steps' heights over the ground.
   */
  doorways: {
    rear: { along: -3.6, across: -1.25, width: 0.75, steps: [0.42, 0.72] },
  },
  /**
   * The driver's door on the right of the cab: its hinge along (m, its front edge: behind the 0.3 m rounded front
   * corner, its rear edge just clear of the front arch), width, step height.
   */
  driverDoor: { along: 3.74, across: 1.25, width: 0.62, step: 0.5 },
  /** The roof deck: from and to along (m), its height, how much it carries (kg). */
  /** Its deck stands on bearers 0.1 m over the roof's crown. */
  roof: { from: -6.2, to: 1.2, height: 3.03, most: 600 },
  /** The ladder up the back, on the left of the rear window. */
  ladder: { across: -0.7, rungs: 9 },
  /** Air drag, Cd × frontal area (m²): a flat-fronted box, its open windows. */
  drag: 5.6,
  wading: 0.75,
} as const;

/** Rows behind the cab, front to back: on the left a two-seater, on the right a three-seater. */
const ROWS = 11;
const PITCH = 0.72;
/** A seat's depth ahead of and behind its hips point (m), for keeping the left seats out of the doorways. */
const SEAT_REACH = 0.3;
/** Each seat's middle across (m): the benches against the walls, 0.4 m a seat, leaving a 0.3 m aisle left of the middle. */
const LEFT: readonly number[] = [-0.95, -0.55];
const RIGHT: readonly number[] = [0.15, 0.55, 0.95];
const SEAT_HEIGHT = BUS_BODY.floor + 0.45;
/** The first rows with left seats are the ladies': rows 0 to 2, front left. */
const LADIES_ROWS = 3;

/** Whether a row's left seats would stand in a doorway's well. */
const inDoorway = (along: number): boolean =>
  Object.values(BUS_BODY.doorways).some(
    (door) => Math.abs(along - door.along) < door.width / 2 + SEAT_REACH,
  );

function seatPlaces(): BusSeatPlace[] {
  const places: BusSeatPlace[] = [];
  let leftRows = 0;
  for (let row = 0; row < ROWS; row += 1) {
    const along = BUS_BODY.cabBack - 0.45 - row * PITCH;
    const left = inDoorway(along) ? [] : LEFT;
    const ladies = left.length > 0 && leftRows < LADIES_ROWS;
    if (left.length > 0) leftRows += 1;
    left.forEach((across, k) =>
      places.push({
        row,
        place: k,
        along,
        across,
        height: SEAT_HEIGHT,
        ladies,
      }),
    );
    RIGHT.forEach((across, k) =>
      places.push({
        row,
        place: 2 + k,
        along,
        across,
        height: SEAT_HEIGHT,
        ladies: false,
      }),
    );
  }
  return places;
}

export const BUS_SEAT_PLACES: readonly BusSeatPlace[] = seatPlaces();
/** The driver sits ahead on the right; his weight's place (m). */
export const BUS_DRIVER_PLACE = {
  along: 3.3,
  across: 0.65,
  height: 1.55,
} as const;

const HALF_WIDTH = BUS_BODY.width / 2;
const ROUND = 0.15;

/**
 * The bus seen from above, nose to tail and its full width, the corners rounded a little (contact/footprint.ts); the
 * bands are the bumper's top, the waist and the roof's crown (estimated from the body's figures).
 */
export const BUS_FOOTPRINT: Footprint = {
  outline: [
    [BUS_BODY.tail, -(HALF_WIDTH - ROUND)],
    [BUS_BODY.tail + ROUND, -HALF_WIDTH],
    [BUS_BODY.nose - ROUND, -HALF_WIDTH],
    [BUS_BODY.nose, -(HALF_WIDTH - ROUND)],
    [BUS_BODY.nose, HALF_WIDTH - ROUND],
    [BUS_BODY.nose - ROUND, HALF_WIDTH],
    [BUS_BODY.tail + ROUND, HALF_WIDTH],
    [BUS_BODY.tail, HALF_WIDTH - ROUND],
  ],
  bands: { bumper: 0.6, body: 1.0, roof: BUS_BODY.crown },
};

export interface BusVariant {
  name: string;
  crew: readonly BusCrewRole[];
  /** The bus chassis' wheelbase and track (m): one coach body to one bus wheelbase, 5.0 m on both (estimated: the Comet
   * bus 4.8–5.0 m, the 1611 truck 4.45–4.8 m; the 1210 bus 5.0–5.3 m, the LPO 1212 bus 5.345 m). */
  wheelbase: number;
  track: number;
  /** Which face the model wears (front.ts). */
  front: 'comet' | 'tata';
}

/** Each model's body variant: its crew, its name, its wheelbase and its face. */
export const BUS_VARIANTS: Readonly<Record<BusModel, BusVariant>> = {
  ksrtc: {
    name: 'KSRTC ordinary (Leyland Comet)',
    crew: ['driver', 'conductor'],
    wheelbase: 5.0,
    track: 1.9,
    front: 'comet',
  },
  private: {
    name: 'Private bus (Tata 1210)',
    crew: ['driver', 'conductor', 'kili'],
    wheelbase: 5.0,
    track: 1.9,
    front: 'tata',
  },
};

/**
 * How the bus weathers (weathering.ts): its big tyres under shallow arches throw the road's mud up the lower panels and
 * its long rear overhang, the rear most; the dust it raises settles back on the tail; the rain reaches every side and
 * the roof, less the lower body under the skirt. Its glass is the windscreen alone (the sides have open windows with
 * shutters, the rear is the ladder's panel), swept by its wipers. Rounded from the jeep's for a tall slab-sided body;
 * set against the renders.
 */
export const BUS_WEATHERING: WeatheringSpec = {
  mud: {
    front: 0.02,
    sides: 0.04,
    rear: 0.07,
    roof: 0,
    lower: 0.12,
    wheels: 0.3,
    riders: 0,
  },
  dust: {
    front: 0.003,
    sides: 0.006,
    rear: 0.014,
    roof: 0.003,
    lower: 0.012,
    wheels: 0.02,
    riders: 0,
  },
  rain: {
    front: 0.9,
    sides: 0.8,
    rear: 0.7,
    roof: 1,
    lower: 0.35,
    wheels: 0.4,
    riders: 0,
  },
  panes: { screen: true, rear: false, sides: false },
  screenDust: 0.004,
  wipers: true,
};
