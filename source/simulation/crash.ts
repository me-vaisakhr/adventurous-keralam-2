/**
 * What a collision does, for any vehicle: how hard the hit was (the
 * vehicle's change of speed, the deceleration, how far its front or side
 * crushed), which of its parts break, what happens to each person aboard
 * (bruised to killed; thrown out of an open body), the body's lurch, and
 * whether the engine stalls. A vehicle describes itself once (`CrashBody`:
 * its mass, how stiff each end is, whether it is open, its breakable parts
 * and where they are) and calls `collide` at each impact or `overturn` when
 * it rolls; jeep.ts is the first. The figures are rounded and unverified:
 * the crush stiffnesses are of the order of published crash-test values,
 * the injury thresholds those of unbelted occupants in delta-v studies
 * (no seat belts in 1980s Kerala), the breakage speeds tuned to look right.
 */

import { GRAVITY } from './plants.js';

/** How badly a person is hurt, from nothing to killed. */
export type Severity =
  | 'none'
  | 'bruised'
  | 'hurt'
  | 'badly-hurt'
  | 'critical'
  | 'killed';
export const SEVERITIES: readonly Severity[] = [
  'none',
  'bruised',
  'hurt',
  'badly-hurt',
  'critical',
  'killed',
];

/** What the vehicle met: rigid (a wall, a tree's trunk), a person, another vehicle, the ground (rolling over). */
export type CrashWith = 'wall' | 'tree' | 'person' | 'vehicle' | 'ground';

/** A part that breaks in a hard enough blow near it: where it is in the vehicle's frame and how hard a blow it takes (m/s). */
export interface CrashPart {
  id: string;
  /** Forward of the middle, to the right, up from the ground (m). */
  along: number;
  across: number;
  height: number;
  /** Its own size (m): a blow this close counts in full. */
  reach: number;
  /** The local speed of the blow that breaks it (m/s). */
  breaks: number;
}

export interface CrashBody {
  /** Mass with all it carries (kg). */
  mass: number;
  /** How stiff its structure is to crush at each end and the sides (N/m): the front's frame and bumper, the rear, a side. */
  stiffness: { front: number; rear: number; side: number };
  /** Open (no doors, no hard roof): people can be thrown out. */
  open: boolean;
  /** Where its engine sits: a hard enough blow at that end stalls it; `none` has no engine to stall (a bicycle). */
  engine: 'front' | 'rear' | 'under' | 'none';
  /** Optional vehicle-specific gameplay calibration, m/s of impact delta-v. */
  stallSpeed?: { near: number; anywhere: number };
  parts: readonly CrashPart[];
}

/** A person aboard: where they sit, which way they face, whether they hold on (a grab rail, the handlebar). */
export interface CrashSeat {
  along: number;
  across: number;
  height: number;
  /** Forward (a seat), across (a side bench: facing the other side), astride (a saddle). */
  facing: 'forward' | 'across' | 'astride';
  holding: boolean;
  /**
   * The ways out of a closed body open to this seat now: its own door (open or gone) to its side, the windscreen (out)
   * ahead. Given, only these throw them out (a shut door holds them in, whatever else is open, unless the blow springs
   * its latch, `door`); left out, the whole body's `open` does. Out of the side only toward the side they are flung
   * to (opposite the push): one on the far side goes into the struck side, not out of their own door.
   */
  out?: {
    side: boolean;
    ahead: boolean;
    /** Its own door's latch, shut: a blow there past what it holds springs it and the door swings open (`doorBursts`). */
    door?: DoorLatch;
    /**
     * An intact toughened windscreen ahead: the forward speed felt (m/s, past what holding on takes) at which their
     * head carries them through it.
     */
    windscreen?: number;
  };
}

/**
 * A door's latch: where the door is in the vehicle's frame (m, its middle; `reach` its own size), and the blow there
 * (m/s, as `blowAt` measures it) that springs it, its frame bent round the striker.
 */
export interface DoorLatch {
  along: number;
  across: number;
  height: number;
  reach: number;
  holds: number;
}

/** Whether a blow springs a door's latch (no chance in it: the other outcomes keep their draws). */
export function doorBursts(
  latch: DoorLatch,
  collision: Collision,
  deltaV: number,
  crush: number,
): boolean {
  return blowAt(latch, collision, deltaV, crush) >= latch.holds;
}

export interface Collision {
  /** How fast the vehicle went into it (m/s): its speed along the line of the blow. */
  speed: number;
  /** Where on the vehicle it struck (its frame, m). */
  along: number;
  across: number;
  height: number;
  /** The blow's direction into the vehicle, in its frame (a unit vector): (-1, 0) a head-on hit, (0, 1) struck from the right. */
  into: { along: number; across: number };
  with: CrashWith;
  /** The other's mass (kg) when it gives (a person, a vehicle). */
  otherMass?: number;
  /**
   * How wide the thing it met is across the blow (m), and whether it stands
   * as tall as the vehicle (a wall, a trunk): a wall strikes a whole end at
   * once, a post one narrow column. A point by default.
   */
  width?: number;
  tall?: boolean;
}

export interface Occupant {
  severity: Severity;
  thrown: boolean;
  /** What they struck or how they were hurt, in a few words. */
  how: string;
}

export interface CrashOutcome {
  /** The vehicle's change of speed (m/s), its peak deceleration (g), how far it crushed (m). */
  deltaV: number;
  peakG: number;
  crush: number;
  /** The parts broken by this blow (ids from `CrashBody.parts`). */
  broken: string[];
  occupants: Occupant[];
  /** The body's jolt (rad, m): nose up +, leaning left +, up. */
  lurch: { pitch: number; roll: number; heave: number };
  stalls: boolean;
}

export const CRASH = {
  /** How much of the speed comes back as a bounce. */
  restitution: 0.1,
  /** A person's and a tree's give: a body is soft, a trunk takes the blow on a narrow column (the frame folds round it). */
  personMass: 70,
  treeFocus: 0.65,
  /**
   * The unbelted occupant's injury thresholds by delta-v (m/s), hit from
   * ahead: bruised, hurt, badly hurt, critical, killed. Struck from the
   * side (or a bench-sitter in a head-on hit) the body takes it worse.
   */
  injury: [2.5, 5, 8, 11, 15],
  sideways: 0.7,
  /** Holding on (a grab rail): it takes this much more (m/s) before each step. */
  holding: 1.2,
  /** Thrown out of an open body: past this delta-v sideways or this far ahead (m/s), or in a roll; the fall makes it a step worse. */
  throwsSideways: 4.5,
  throwsAhead: 9,
  /** A blow this hard at the engine's end (m/s) stalls it; this hard anywhere. */
  stallsNear: 4,
  stallsAnywhere: 8,
  /** Random spread on each person's tolerance (±share). */
  spread: 0.2,
} as const;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** One step worse (thrown out, or a second blow). */
export function worse(severity: Severity, steps = 1): Severity {
  const at = SEVERITIES.indexOf(severity);
  return SEVERITIES[Math.min(SEVERITIES.length - 1, at + steps)] ?? severity;
}

/** The worse of two. */
export function worst(a: Severity, b: Severity): Severity {
  return SEVERITIES.indexOf(a) >= SEVERITIES.indexOf(b) ? a : b;
}

function severityFor(deltaV: number, tolerance: number): Severity {
  let level = 0;
  for (const limit of CRASH.injury) if (deltaV >= limit * tolerance) level += 1;
  return SEVERITIES[level] ?? 'none';
}

/**
 * One impact. The vehicle and what it met are two masses on a crush spring
 * (the vehicle's structure at that end): the vehicle's delta-v is the
 * closing speed shared by their masses (all of it against a wall), the crush
 * and the peak deceleration follow from the spring. Parts break where the
 * blow lands, as hard as it is there; each person is flung at about the
 * vehicle's delta-v into what is ahead of them (no belts), the more so
 * struck from their side, and an open body throws them out of it.
 */
export function collide(
  body: CrashBody,
  collision: Collision,
  seats: readonly CrashSeat[],
  random: () => number,
): CrashOutcome {
  const speed = Math.max(0, collision.speed);
  const other =
    collision.with === 'person'
      ? (collision.otherMass ?? CRASH.personMass)
      : collision.with === 'vehicle'
        ? (collision.otherMass ?? body.mass)
        : Number.POSITIVE_INFINITY;
  const share = Number.isFinite(other) ? other / (body.mass + other) : 1;
  const deltaV = speed * share * (1 + CRASH.restitution);
  // The struck end's stiffness: the blow mostly along (an end) or across (a side).
  const end = Math.abs(collision.into.along) >= Math.abs(collision.into.across);
  const stiffness =
    (end
      ? collision.into.along < 0
        ? body.stiffness.front
        : body.stiffness.rear
      : body.stiffness.side) *
    (collision.with === 'tree' ? CRASH.treeFocus : 1);
  const reduced = Number.isFinite(other)
    ? (body.mass * other) / (body.mass + other)
    : body.mass;
  const omega = Math.sqrt(stiffness / reduced);
  const crush = speed / omega;
  const peakG = (speed * omega * share) / GRAVITY;

  // The parts in the crushed zone, each broken by the blow there.
  const broken = body.parts
    .filter((part) => blowAt(part, collision, deltaV, crush) >= part.breaks)
    .map((part) => part.id);

  // Each person: flung at the delta-v into what is ahead of them, their side taking it worse.
  const occupants = seats.map((seat): Occupant => {
    const tolerance =
      (1 + (random() * 2 - 1) * CRASH.spread) *
      (sidewaysTo(seat, collision) ? CRASH.sideways : 1);
    const felt = Math.max(0, deltaV - (seat.holding ? CRASH.holding : 0));
    let severity = severityFor(felt, tolerance);
    const sideways = Math.abs(collision.into.across) * deltaV;
    const ahead = Math.abs(collision.into.along) * deltaV;
    const out = seat.out;
    // Their door open, gone or sprung by the blow, and they flung toward it (opposite the push).
    const doorOpen =
      out !== undefined &&
      (out.side ||
        (out.door !== undefined &&
          doorBursts(out.door, collision, deltaV, crush)));
    const outSide =
      doorOpen &&
      Math.sign(seat.across) === Math.sign(-collision.into.across) &&
      sideways > CRASH.throwsSideways;
    // Through the windscreen out, or through an intact toughened one their head breaks.
    const aheadFelt = Math.max(0, ahead - (seat.holding ? CRASH.holding : 0));
    const windscreen =
      out !== undefined &&
      !outSide &&
      (out.ahead ||
        (out.windscreen !== undefined && aheadFelt >= out.windscreen)) &&
      collision.into.along < 0 &&
      ahead > CRASH.throwsAhead;
    const thrown = seat.out
      ? outSide || windscreen
      : body.open &&
        (seat.facing === 'astride'
          ? deltaV > CRASH.throwsSideways * 0.7
          : sideways > CRASH.throwsSideways ||
            ahead > CRASH.throwsAhead ||
            (seat.facing === 'across' && ahead > CRASH.throwsSideways));
    if (thrown) severity = worse(severity === 'none' ? 'bruised' : severity);
    return {
      severity,
      thrown,
      how: howHurt(
        seat,
        collision,
        thrown,
        windscreen,
        // Out of a door the blow sprang, not one already open or gone.
        outSide && out !== undefined && !out.side,
      ),
    };
  });

  // The jolt: a head-on hit pitches the nose down, a blow from the right rolls it left.
  const lurch = {
    pitch: clamp(collision.into.along * deltaV * 0.012, -0.25, 0.25),
    roll: clamp(collision.into.across * deltaV * 0.015, -0.3, 0.3),
    heave: clamp(deltaV * 0.004, 0, 0.06),
  };
  const atEngine =
    body.engine === 'under' ||
    (body.engine === 'front'
      ? collision.into.along < -0.5
      : collision.into.along > 0.5);
  const stalls =
    body.engine !== 'none' &&
    (deltaV >= (body.stallSpeed?.anywhere ?? CRASH.stallsAnywhere) ||
      (atEngine && deltaV >= (body.stallSpeed?.near ?? CRASH.stallsNear)));
  return { deltaV, peakG, crush, broken, occupants, lurch, stalls };
}

/**
 * The blow's local speed (m/s) at a point of the vehicle (its frame; `reach` its own size, m) in an impact of this
 * delta-v and crush: full on the struck face, fading over its reach and the crush behind it; measured along the blow,
 * across it beyond the thing's width, and up unless the thing stands as tall. What breaks a part (`collide`), and what
 * the glass in the crushed zone takes (glass.ts).
 */
export function blowAt(
  point: { along: number; across: number; height: number; reach: number },
  collision: Collision,
  deltaV: number,
  crush: number,
): number {
  const { along: na, across: nc } = collision.into;
  const da = point.along - collision.along;
  const dc = point.across - collision.across;
  const behind = Math.abs(da * na + dc * nc);
  const aside = Math.max(
    0,
    Math.abs(da * nc - dc * na) - (collision.width ?? 0) / 2,
  );
  const up = collision.tall ? 0 : point.height - collision.height;
  const away = Math.hypot(behind, aside, up);
  return deltaV * clamp(1 - (away - point.reach) / (crush + 0.25), 0, 1);
}

/** Struck across the way they face: a forward-facing seat from the side, a bench-sitter (facing across) head-on. */
function sidewaysTo(seat: CrashSeat, collision: Collision): boolean {
  const fromSide =
    Math.abs(collision.into.across) > Math.abs(collision.into.along);
  return seat.facing === 'across' ? !fromSide : fromSide;
}

function howHurt(
  seat: CrashSeat,
  collision: Collision,
  thrown: boolean,
  windscreen = false,
  burst = false,
): string {
  if (thrown)
    return seat.facing === 'astride'
      ? 'thrown over the front'
      : windscreen
        ? 'thrown out through the windscreen'
        : burst
          ? 'thrown out of the burst door'
          : 'thrown out of the open side';
  if (Math.abs(collision.into.across) > Math.abs(collision.into.along))
    return 'against the side';
  if (seat.facing === 'across') return 'thrown along the bench';
  return collision.into.along < 0
    ? 'into what is ahead'
    : 'back against the seat';
}

/**
 * Rolling over onto a side at `speed` (m/s): the body strikes the ground
 * along that side (its parts there break), and those aboard an open body
 * without a roll bar are thrown out or crushed.
 */
export function overturn(
  body: CrashBody,
  side: -1 | 1,
  speed: number,
  height: number,
  seats: readonly CrashSeat[],
  random: () => number,
  rollBar = false,
): CrashOutcome {
  const v = Math.max(3, speed * 0.6);
  const hit = collide(
    body,
    {
      speed: v,
      along: 0,
      across: side * 1,
      height,
      into: { along: 0, across: -side },
      with: 'ground',
      width: 4,
      tall: true,
    },
    seats,
    random,
  );
  const occupants = hit.occupants.map((occupant) => {
    if (!body.open) return occupant;
    // An open jeep's people go out as it goes over; with nothing over them, those who stay are crushed under it.
    const thrown = rollBar ? occupant.thrown : true;
    return {
      severity: worse(worst(occupant.severity, 'hurt'), rollBar ? 0 : 1),
      thrown,
      how: thrown ? 'thrown out as it went over' : 'pinned as it went over',
    };
  });
  // Struck along its whole side.
  const broken = body.parts
    .filter((part) => part.across * side > 0.3 && part.breaks < v * 1.5)
    .map((part) => part.id);
  return {
    ...hit,
    broken: [...new Set([...hit.broken, ...broken])],
    occupants,
  };
}

/** A small seeded generator in [0, 1) (mulberry32), so a crash plays out the same each time it is replayed. */
export function crashRandom(seed: number): () => number {
  let state = Math.floor(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A person on foot struck by a vehicle at `speed` (m/s): how badly hurt
 * (pedestrian studies: most survive under 30 km/h, most do not over 60).
 */
export function struckOnFoot(speed: number, random: () => number): Severity {
  const kmh =
    Math.max(0, speed) * 3.6 * (1 + (random() * 2 - 1) * CRASH.spread);
  return kmh < 5
    ? 'none'
    : kmh < 15
      ? 'bruised'
      : kmh < 25
        ? 'hurt'
        : kmh < 40
          ? 'badly-hurt'
          : kmh < 60
            ? 'critical'
            : 'killed';
}

/** What a vehicle met, as its world names it (an obstacle's kind), another vehicle, or the ground it rolled onto. */
export type CrashSubject =
  | 'wall'
  | 'tree'
  | 'person'
  | 'post'
  | 'ditch'
  | 'edge'
  | 'vehicle'
  | 'ground';

/** One crash, kept on the vehicle for the step it happened: the outcome, what it met, how fast, which way, who sat where. */
export interface CrashReport extends CrashOutcome {
  obstacleId?: string;
  owner?: string;
  contact?: { x:number; z:number; height:number };
  normal?: { x:number; z:number };
  with: CrashSubject;
  /** How fast it went in (km/h). */
  kmh: number;
  /** The blow's direction into the vehicle (its frame). */
  into: { along: number; across: number };
  /** A person on foot struck, how badly. */
  struck?: Severity;
  /** The seat each of `occupants` sat in. */
  seats: number[];
}

/** What every vehicle using crash.ts keeps (spread into its state). */
export interface CrashRecord {
  /** The parts broken (its `CrashBody` part ids). */
  broken: string[];
  /** Each seat's person: how hurt, and whether thrown out. */
  injuries: Severity[];
  thrown: boolean[];
  /** The crash on the step it happened (cleared at each step's start), and how many it has had. */
  crash: CrashReport | undefined;
  crashes: number;
}

export function noCrash(seats: number): CrashRecord {
  return {
    broken: [],
    injuries: Array.from({ length: seats }, (): Severity => 'none'),
    thrown: Array.from({ length: seats }, () => false),
    crash: undefined,
    crashes: 0,
  };
}

/** Those aboard now, in seat order, the thrown ones gone: their seats and the seats' numbers. */
export function aboard(
  record: Pick<CrashRecord, 'thrown'>,
  taken: readonly boolean[],
  places: readonly CrashSeat[],
): { seats: CrashSeat[]; index: number[] } {
  const seats: CrashSeat[] = [];
  const index: number[] = [];
  places.forEach((place, k) => {
    if (taken[k] && !record.thrown[k]) {
      seats.push(place);
      index.push(k);
    }
  });
  return { seats, index };
}

/**
 * The blow of a vehicle meeting an obstacle, for `collide`: where on the
 * vehicle (the point of its outline nearest the thing, in its frame), the
 * push's direction into it, and how wide and tall the thing is (a wall
 * takes a whole end at once; a trunk, a post or a person a narrow column).
 */
export function impactOf(
  vehicle: { x: number; z: number; heading: number },
  point: { x: number; z: number },
  push: { nx: number; nz: number },
  speed: number,
  kind: CrashSubject,
  height: number,
): Collision {
  const c = Math.cos(vehicle.heading);
  const s = Math.sin(vehicle.heading);
  const px = point.x - vehicle.x;
  const pz = point.z - vehicle.z;
  return {
    speed,
    along: px * c - pz * s,
    across: px * s + pz * c,
    height,
    into: {
      along: push.nx * c - push.nz * s,
      across: push.nx * s + push.nz * c,
    },
    with:
      kind === 'person' ||
      kind === 'tree' ||
      kind === 'vehicle' ||
      kind === 'ground'
        ? kind
        : 'wall',
    width:
      kind === 'tree'
        ? 0.35
        : kind === 'person'
          ? 0.45
          : kind === 'post'
            ? 0.15
            : 3,
    tall: kind !== 'person' && kind !== 'ditch' && kind !== 'edge',
  };
}

/** A crash kept on the vehicle (its record changed in place): the parts broken, the worst of each person's hurts, who was thrown. */
export function recordCrash(
  record: CrashRecord,
  outcome: CrashOutcome,
  report: Omit<CrashReport, keyof CrashOutcome>,
): void {
  record.crashes += 1;
  record.broken = [...new Set([...record.broken, ...outcome.broken])];
  record.injuries = [...record.injuries];
  record.thrown = [...record.thrown];
  outcome.occupants.forEach((occupant, k) => {
    const seat = report.seats[k];
    if (seat === undefined) return;
    record.injuries[seat] = worst(
      record.injuries[seat] ?? 'none',
      occupant.severity,
    );
    if (occupant.thrown) record.thrown[seat] = true;
  });
  record.crash = { ...outcome, ...report };
}

/** After help: nobody hurt, everyone back where they sat. */
export function helped(
  record: CrashRecord,
): Pick<CrashRecord, 'injuries' | 'thrown'> {
  return {
    injuries: record.injuries.map((): Severity => 'none'),
    thrown: record.thrown.map(() => false),
  };
}

/**
 * A two-wheeler down on its side at `speed` (m/s), sliding: everyone on it
 * comes off and meets the road at about that speed (no helmets in the
 * period), less hurt the slower; the parts on the side it falls on scrape or
 * break; the engine cuts out.
 */
export function spill(
  body: CrashBody,
  side: -1 | 1,
  speed: number,
  seats: readonly CrashSeat[],
  random: () => number,
): CrashOutcome {
  const v = Math.max(0, speed);
  const occupants = seats.map((): Occupant => {
    const kmh = v * 3.6 * (1 + (random() * 2 - 1) * CRASH.spread);
    // A slide spreads the stop along the road: grazes and fractures more than the blow of a wall.
    const severity: Severity =
      kmh < 4
        ? 'none'
        : kmh < 12
          ? 'bruised'
          : kmh < 35
            ? 'hurt'
            : kmh < 60
              ? 'badly-hurt'
              : kmh < 90
                ? 'critical'
                : 'killed';
    return {
      severity,
      thrown: true,
      how: kmh < 12 ? 'down with it' : 'sliding along the road',
    };
  });
  const broken = body.parts
    .filter((part) => part.across * side >= 0 && part.breaks <= 1 + v * 0.6)
    .map((part) => part.id);
  return {
    deltaV: v,
    peakG: v / GRAVITY / 0.3,
    crush: 0,
    broken,
    occupants,
    lurch: { pitch: 0, roll: side * 0.1, heave: 0 },
    stalls: body.engine !== 'none' && v > 1,
  };
}
