import { AMBASSADOR_MK4 } from './vehicle/specs/ambassador-mk4.js';
import { GRAVITY } from './plants.js';
import {
  CAR_TYRE,
  TYRE_SIZES,
  type TyreGround,
  type TyreKind,
  type TyreSize,
} from './tyre.js';

/**
 * The Ambassador's road wheel as a working part, beyond its tyre: the four
 * wheel nuts on their studs (tightened to a torque a person must find on
 * the spanner, working loose if left slack until the wheel comes off), the
 * screw jack that lifts the corner (and sinks on soft ground), the taper
 * roller bearings in the hub (wearing with distance, load and rough roads
 * into play, a rumble and at last a seized hub), the rim (bent true out of
 * round by a pothole hit hard), the balance (an unbalanced wheel shakes
 * the steering most near the wheel's own bouncing speed, about 75 km/h, and
 * worse on worn shock absorbers), and the front wheels' link to the
 * steering: the box's ratio, and Ackermann's geometry, the inner wheel
 * turning more than the outer so both roll round the same centre. A kerb
 * hit bends the track rod and knocks the wheels out of line. Pure, so it
 * is unit-tested; the values are rounded and unverified.
 *
 * The other vehicles' wheels (WHEEL_KINDS) differ in how they are built and
 * held: a cycle's spoked wheel by two axle nuts, a scooter's and an
 * autorickshaw's split rims by five small nuts, a motorcycle's spoked wheel
 * on a spindle, a bus's ten-stud disc by nuts no arm can shift without a
 * pipe on the spanner.
 */

export const WHEEL = {
  /** Four studs; the nuts' tightening torque (N·m, about 60 lb·ft). */
  nuts: 4,
  torque: 81,
  /** A rusted nut needs this many times its torque to break free. */
  rusted: 1.9,
  /** The wheel brace's reach (m), a villager's pull on it (N), their weight (kg) to stand on it. */
  brace: 0.35,
  pull: 300,
  body: 55,
  /** A nut left under this share of its torque works loose with driving. */
  slack: 0.6,
  /** How fast a slack nut backs off (N·m per km), and the torque all four must fall under before the wheel comes off. */
  backsOff: 25,
  off: 2,
  /** The screw jack: lift per turn of its handle (m), the lift needed beyond the tyre's squash for the suspension to droop (m), its foot (m²). */
  jackPerTurn: 0.003,
  droop: 0.06,
  jackFoot: 0.012,
  /** Taper roller bearings: their life (km) greased on good roads; worn this far they rumble, and here they seize. */
  bearingLife: 100_000,
  rumbles: 0.5,
  seizes: 0.98,
  /** The wheel's unsprung mass (kg) and the tyre's vertical stiffness (N/m), for its bouncing speed. */
  unsprung: 40,
  tyreStiffness: 150_000,
  /** The shock absorber's damping as a share of critical: good and worn. */
  damping: { good: 0.25, worn: 0.08 },
  /** Balance weights sit on the rim (m from the axle). */
  rimRadius: CAR_TYRE.rim,
  /** Steering: the box's ratio, the most the road wheels turn (rad), the track (m). */
  steeringRatio: 16,
  lock: 0.6,
  track: 1.37,
} as const;

export type WheelBuild = 'spoked' | 'split' | 'disc' | 'ten-stud';

/** A vehicle's wheel: how it is built and held on, the tool for it, how it is lifted, and its hub. */
export interface WheelKind {
  id: TyreKind;
  name: string;
  build: WheelBuild;
  /** How it is held on, in words; how many nuts and their torque (N·m). */
  holds: string;
  nuts: number;
  torque: number;
  /** The tool, its reach (m), and the reach with a pipe slipped over it (m; 0 for none carried). */
  tool: string;
  reach: number;
  pipe: number;
  /** How the wheel is got off the ground. */
  lift: string;
  /** The wheel and tyre (kg), and the unsprung mass bouncing on that tyre (kg). */
  mass: number;
  unsprung: number;
  /** Its bearings, in words, and their life (km) greased on good roads. */
  bearings: string;
  bearingLife: number;
  tyre: TyreSize;
}

/** Each vehicle's wheel (rounded, unverified). */
export const WHEEL_KINDS: Readonly<Record<TyreKind, WheelKind>> = {
  bicycle: {
    id: 'bicycle',
    name: 'Roadster bicycle wheel',
    build: 'spoked',
    holds: 'Two axle nuts on the frame’s dropouts (the rear also by its chain)',
    nuts: 2,
    torque: 30,
    tool: 'A 15 mm spanner',
    reach: 0.15,
    pipe: 0,
    lift: 'Turned upside down on its saddle and handlebar',
    mass: 2.5,
    unsprung: 2.5,
    bearings: 'Cup-and-cone loose balls',
    bearingLife: 20_000,
    tyre: TYRE_SIZES.bicycle,
  },
  scooter: {
    id: 'scooter',
    name: 'Scooter split rim',
    build: 'split',
    holds: 'Five nuts on the brake drum; the rim halves bolted together',
    nuts: 5,
    torque: 25,
    tool: 'The kit’s box spanner',
    reach: 0.2,
    pipe: 0,
    lift: 'On its centre stand, tipped onto the other wheel',
    mass: 7,
    unsprung: 9,
    bearings: 'Ball and roller bearings in the drum',
    bearingLife: 50_000,
    tyre: TYRE_SIZES.scooter,
  },
  motorcycle: {
    id: 'motorcycle',
    name: 'Motorcycle spoked wheel',
    build: 'spoked',
    holds: 'A spindle through the forks, its nut and the chain adjusters',
    nuts: 1,
    torque: 60,
    tool: 'The kit’s ring spanner',
    reach: 0.25,
    pipe: 0,
    lift: 'On its centre stand',
    mass: 9,
    unsprung: 14,
    bearings: 'Two ball bearings in the hub',
    bearingLife: 50_000,
    tyre: TYRE_SIZES.motorcycle,
  },
  autorickshaw: {
    id: 'autorickshaw',
    name: 'Autorickshaw split rim',
    build: 'split',
    holds: 'Five nuts on the hub, as the scooter it grew from',
    nuts: 5,
    torque: 30,
    tool: 'A box spanner',
    reach: 0.2,
    pipe: 0,
    lift: 'A small jack under the body, or tipped by the passengers',
    mass: 8,
    unsprung: 12,
    bearings: 'Ball bearings in the hub',
    bearingLife: 40_000,
    tyre: TYRE_SIZES.autorickshaw,
  },
  car: {
    id: 'car',
    name: 'Ambassador disc wheel',
    build: 'disc',
    holds: 'Four nuts on studs',
    nuts: 4,
    torque: 81,
    tool: 'The wheel brace',
    reach: 0.35,
    pipe: 0,
    lift: 'The screw jack under the sill',
    mass: 20,
    unsprung: 40,
    bearings: 'Taper roller bearings',
    bearingLife: 100_000,
    tyre: CAR_TYRE,
  },
  jeep: {
    id: 'jeep',
    name: 'Jeep 16-inch steel disc wheel',
    build: 'disc',
    holds: 'Five nuts on studs',
    nuts: 5,
    torque: 110,
    tool: 'The wheel brace',
    reach: 0.4,
    pipe: 0,
    lift: 'The bottle jack under the axle',
    mass: 16,
    unsprung: 70,
    bearings: 'Taper roller bearings, the front in the free-wheeling hubs',
    bearingLife: 80_000,
    tyre: TYRE_SIZES.jeep,
  },
  bus: {
    id: 'bus',
    name: 'Bus ten-stud disc wheel',
    build: 'ten-stud',
    holds: 'Ten nuts on studs; a lock ring holds the tyre on the rim',
    nuts: 10,
    torque: 550,
    tool: 'The wheel spanner, with a pipe over its handle',
    reach: 0.6,
    pipe: 1.2,
    lift: 'A hydraulic bottle jack under the axle',
    mass: 90,
    unsprung: 250,
    bearings: 'Taper roller bearings',
    bearingLife: 200_000,
    tyre: TYRE_SIZES.bus,
  },
};

/** The tyre's vertical stiffness (N/m) pumped to its working pressure. */
export const tyreStiffness = (size: TyreSize = CAR_TYRE): number =>
  size.springiness * (size.working + size.carcass);

/**
 * Whether a villager can break one of this wheel's nuts free: pulling on
 * the tool, standing on it, or standing on a pipe slipped over it. Returns
 * the torque needed and the most each way gives (N·m).
 */
export function crackNut(
  kind: WheelKind,
  rusted: boolean,
): {
  needed: number;
  pulled: number;
  stood: number;
  piped: number;
  way: 'pull' | 'stand' | 'pipe' | 'cannot';
} {
  const needed = nutBreakaway(kind.torque, rusted);
  const pulled = WHEEL.pull * kind.reach;
  const stood = WHEEL.body * GRAVITY * kind.reach;
  const piped = WHEEL.body * GRAVITY * kind.pipe;
  const way =
    pulled >= needed
      ? 'pull'
      : stood >= needed
        ? 'stand'
        : piped >= needed
          ? 'pipe'
          : 'cannot';
  return { needed, pulled, stood, piped, way };
}

/** How hard each ground bears a jack's foot before it sinks (kPa). */
export const BEARING: Readonly<Record<TyreGround, number>> = {
  tar: 1500,
  laterite: 600,
  grass: 180,
  mud: 60,
};

/** The torque (N·m) it takes to break a nut free. */
export function nutBreakaway(torque: number, rusted: boolean): number {
  return Math.max(0, torque) * (rusted ? WHEEL.rusted : 1) * 1.15;
}

/** The torque (N·m) a villager puts on the brace: pulling with their arms, or standing on it. */
export function braceTorque(standOn: boolean, body = WHEEL.body): number {
  return (standOn ? body * GRAVITY : WHEEL.pull) * WHEEL.brace;
}

/**
 * Whether the jack's foot sinks into the ground under the corner it lifts (by default a quarter of the Ambassador Mark 4
 * with its driver).
 */
export function jackSinks(
  ground: TyreGround,
  loadKg = (AMBASSADOR_MK4.mass + AMBASSADOR_MK4.person) / 4,
): boolean {
  return (loadKg * GRAVITY) / WHEEL.jackFoot / 1000 > BEARING[ground];
}

/** Handle turns to lift the corner until the tyre is just off the ground. */
export function jackTurns(squash: number): number {
  return Math.ceil((Math.max(0, squash) + WHEEL.droop) / WHEEL.jackPerTurn);
}

/** Nuts after `metres` of driving: those left slack back off; tight ones hold. */
export function loosenNuts(
  torques: readonly number[],
  metres: number,
): number[] {
  return torques.map((torque) =>
    torque >= WHEEL.torque * WHEEL.slack
      ? torque
      : Math.max(
          0,
          torque -
            WHEEL.backsOff *
              (Math.max(0, metres) / 1000) *
              (1 - torque / (WHEEL.torque * WHEEL.slack)),
        ),
  );
}

/** Whether the wheel has come off its studs: every nut backed right off. */
export function wheelOff(torques: readonly number[]): boolean {
  return torques.every((torque) => torque < WHEEL.off);
}

/**
 * The wheel's runout (m) from the order its nuts (0–3 round the hub) were
 * done up: across the hub (0, 2, 1, 3) it pulls down square; round the
 * circle it seats skew.
 */
export function seatingRunout(order: readonly number[]): number {
  // Across: each nut followed by the one opposite it (nuts 0–3 round the hub).
  const opposite = (a: number | undefined, b: number | undefined) =>
    a !== undefined && b !== undefined && Math.abs(a - b) === 2;
  const across =
    order.length === 4 &&
    opposite(order[0], order[1]) &&
    opposite(order[2], order[3]);
  return across ? 0.0003 : 0.0015;
}

/** Bearing wear (0–1) after `metres` more: faster loaded, on rough roads, and far faster run dry. */
export function bearingWear(
  wear: number,
  metres: number,
  loadKg: number,
  ground: TyreGround,
  greased: boolean,
  kind: WheelKind = WHEEL_KINDS.car,
): number {
  const rough =
    ground === 'laterite'
      ? 2.5
      : ground === 'mud'
        ? 3
        : ground === 'grass'
          ? 1.5
          : 1;
  const load = (loadKg / kind.tyre.load) ** 3;
  const rate = (rough * load * (greased ? 1 : 10)) / (kind.bearingLife * 1000);
  return Math.min(1, Math.max(0, wear) + rate * Math.max(0, metres));
}

/** The hub's play at the rim (m): a few hundredths new, a rocking wheel worn. */
export const bearingPlay = (wear: number): number =>
  0.0001 + 0.004 * Math.min(1, Math.max(0, wear)) ** 2;

/** A worn bearing's rumble: how loud (0–1) and its pitch (Hz), rising with speed. */
export function bearingRumble(
  wear: number,
  speed: number,
  kind: WheelKind = WHEEL_KINDS.car,
): { gain: number; hertz: number } {
  const worn = Math.max(0, (wear - WHEEL.rumbles) / (1 - WHEEL.rumbles));
  const turns = Math.max(0, speed) / (kind.tyre.diameter / 2) / (2 * Math.PI);
  return {
    gain: Math.min(1, worn * Math.min(1, speed / 15)),
    hertz: turns * 11,
  };
}

/** A rim hit hard enough to bottom the tyre is bent out of round by how far the hit went past the tyre's give: its runout (m). */
export function rimBend(overshoot: number): number {
  return Math.min(0.008, Math.max(0, overshoot) * 0.15);
}

/** The speed (m/s) at which the wheel turns at its own bouncing frequency: where it shakes most. */
export function wheelHopSpeed(kind: WheelKind = WHEEL_KINDS.car): number {
  const hertz =
    Math.sqrt(tyreStiffness(kind.tyre) / kind.unsprung) / (2 * Math.PI);
  return hertz * 2 * Math.PI * (kind.tyre.diameter / 2);
}

/**
 * How far the wheel shakes (m) at `speed`: an unbalanced mass (kg, at the
 * rim) or a bent rim (runout, m) drives it once a turn; it builds near the
 * bouncing speed, damped by the shock absorber.
 */
export function wheelShake(
  imbalance: number,
  runout: number,
  speed: number,
  worn = false,
  kind: WheelKind = WHEEL_KINDS.car,
): number {
  const stiffness = tyreStiffness(kind.tyre);
  const omega = Math.max(0, speed) / (kind.tyre.diameter / 2);
  const force =
    Math.max(0, imbalance) * kind.tyre.rim * omega * omega +
    stiffness * Math.max(0, runout) * Math.min(1, omega / 10);
  const natural = Math.sqrt(stiffness / kind.unsprung);
  const r = omega / natural;
  const zeta = worn ? WHEEL.damping.worn : WHEEL.damping.good;
  return force / stiffness / Math.sqrt((1 - r * r) ** 2 + (2 * zeta * r) ** 2);
}

/** The front wheels for the steering wheel turned `turn` rad (+ to the left): each road wheel's angle and the turn's radius (m). */
export function steerAngles(turn: number): {
  inner: number;
  outer: number;
  left: number;
  right: number;
  radius: number;
} {
  const mean = Math.max(
    -WHEEL.lock,
    Math.min(WHEEL.lock, turn / WHEEL.steeringRatio),
  );
  if (Math.abs(mean) < 1e-6)
    return {
      inner: 0,
      outer: 0,
      left: 0,
      right: 0,
      radius: Number.POSITIVE_INFINITY,
    };
  const radius = AMBASSADOR_MK4.wheelbase / Math.tan(Math.abs(mean));
  const inner = Math.atan(
    AMBASSADOR_MK4.wheelbase / (radius - WHEEL.track / 2),
  );
  const outer = Math.atan(
    AMBASSADOR_MK4.wheelbase / (radius + WHEEL.track / 2),
  );
  const sign = Math.sign(mean);
  // Turning left, the left wheel is the inner one.
  return {
    inner,
    outer,
    left: sign > 0 ? inner * sign : outer * sign,
    right: sign > 0 ? outer * sign : inner * sign,
    radius,
  };
}

/** The car's turning circle (m across, kerb to kerb) at full lock. */
export function turningCircle(): number {
  const { outer } = steerAngles(WHEEL.lock * WHEEL.steeringRatio);
  return 2 * (AMBASSADOR_MK4.wheelbase / Math.sin(outer) + 0.15);
}

/** A kerb hit at `speed` m/s side-on bends the track rod: the toe it knocks out (m at the rim). */
export function kerbKnock(speed: number): number {
  return speed < 2 ? 0 : Math.min(0.012, (speed - 2) * 0.0012);
}

/** Toe out of line wears one shoulder faster: the share added per mm of toe. */
export const toeWear = (toe: number): number => 1 + Math.abs(toe) * 1000 * 0.6;
