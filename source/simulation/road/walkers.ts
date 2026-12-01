import type { Mover } from './bot.js';

/**
 * People and a cow on the road, as basic as the bots: walkers keep to the shoulder along their path and cross a road
 * only when nothing will reach the crossing within five seconds; the cow grazes on one verge, wanders onto the road,
 * stands there a while and wanders off to the other verge.
 */

export interface WalkerPath {
  points: readonly { x: number; z: number }[];
  /** The legs (by their first point's index) that cross a road. */
  crossings: readonly number[];
}

export interface Walker {
  id: string;
  path: WalkerPath;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** The point walked to next. */
  next: number;
  /** Out on a crossing (never turns back mid-road). */
  crossing: boolean;
  waiting: boolean;
}

/** A walker's pace (m/s); a crossing is clear when nothing reaches it within `clear` s, looked for within `look` m. */
export const WALK = { pace: 1.2, clear: 5, look: 60, reach: 0.3 } as const;

const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx);

export function newWalker(id: string, path: WalkerPath): Walker {
  const a = path.points[0] ?? { x: 0, z: 0 };
  const b = path.points[1] ?? a;
  return {
    id,
    path,
    x: a.x,
    z: a.z,
    heading: headingOf(b.x - a.x, b.z - a.z),
    speed: 0,
    next: 1 % Math.max(1, path.points.length),
    crossing: false,
    waiting: false,
  };
}

/** Whether a vehicle among `movers` will reach (x, z) within `seconds`, coming toward it. */
export function vehicleComing(
  movers: readonly Mover[],
  x: number,
  z: number,
  seconds: number,
): boolean {
  for (const mover of movers) {
    if (mover.what !== 'vehicle') continue;
    const dx = x - mover.x;
    const dz = z - mover.z;
    const d = Math.hypot(dx, dz);
    if (d > WALK.look) continue;
    if (d < mover.length / 2 + 2) return true;
    const toward =
      (dx * Math.cos(mover.heading) - dz * Math.sin(mover.heading)) / (d || 1);
    if (toward > 0.3 && mover.speed > 0.2 && d / mover.speed < seconds)
      return true;
  }
  return false;
}

export function stepWalker(
  walker: Walker,
  movers: readonly Mover[],
  seconds: number,
): void {
  const { points, crossings } = walker.path;
  const target = points[walker.next];
  if (!target) return;
  const from = (walker.next - 1 + points.length) % points.length;
  if (Math.hypot(target.x - walker.x, target.z - walker.z) < WALK.reach) {
    walker.next = (walker.next + 1) % points.length;
    walker.crossing = false;
    return;
  }
  if (crossings.includes(from) && !walker.crossing) {
    const start = points[from] ?? target;
    const middle = { x: (start.x + target.x) / 2, z: (start.z + target.z) / 2 };
    walker.waiting = vehicleComing(movers, middle.x, middle.z, WALK.clear);
    if (walker.waiting) {
      walker.speed = 0;
      return;
    }
    walker.crossing = true;
  }
  walker.waiting = false;
  const dx = target.x - walker.x;
  const dz = target.z - walker.z;
  const d = Math.hypot(dx, dz);
  walker.heading = headingOf(dx, dz);
  walker.speed = WALK.pace;
  const step = Math.min(d, WALK.pace * seconds);
  walker.x += (dx / d) * step;
  walker.z += (dz / d) * step;
}

export interface Cow {
  id: string;
  /** Its two verges and its place on the road between them. */
  verges: readonly [{ x: number; z: number }, { x: number; z: number }];
  road: { x: number; z: number };
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** 0 grazing at the first verge, 1 to the road, 2 standing, 3 to the second verge, 4 grazing, 5 to the road, 6 standing, 7 back. */
  phase: number;
  timer: number;
  seed: number;
}

/** The cow's walk (m/s), how long it grazes or stands (s, between), and its length and width (m). */
export const COW = {
  pace: 0.5,
  from: 20,
  to: 40,
  length: 2.2,
  width: 0.8,
} as const;

/** A seeded draw 0–1 (mulberry32), the seed moved on. */
function draw(cow: Cow): number {
  cow.seed = (cow.seed + 0x6d2b79f5) | 0;
  let t = cow.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function newCow(
  id: string,
  verges: readonly [{ x: number; z: number }, { x: number; z: number }],
  road: { x: number; z: number },
  seed: number,
  firstGraze = 8,
): Cow {
  return {
    id,
    verges,
    road,
    x: verges[0].x,
    z: verges[0].z,
    heading: headingOf(road.x - verges[0].x, road.z - verges[0].z),
    speed: 0,
    phase: 0,
    timer: firstGraze,
    seed,
  };
}

/** Whether the cow is out of its grazing: walking onto the road, standing on it, or walking off. */
export const cowOnRoad = (cow: Cow): boolean =>
  cow.phase !== 0 && cow.phase !== 4;

export function stepCow(cow: Cow, seconds: number): void {
  const goal =
    cow.phase === 1 || cow.phase === 5
      ? cow.road
      : cow.phase === 3
        ? cow.verges[1]
        : cow.phase === 7
          ? cow.verges[0]
          : undefined;
  if (!goal) {
    cow.speed = 0;
    cow.timer -= seconds;
    if (cow.timer <= 0) {
      cow.phase = (cow.phase + 1) % 8;
      cow.timer = 0;
    }
    return;
  }
  const dx = goal.x - cow.x;
  const dz = goal.z - cow.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.2) {
    cow.phase = (cow.phase + 1) % 8;
    cow.timer = COW.from + (COW.to - COW.from) * draw(cow);
    cow.speed = 0;
    return;
  }
  cow.heading = headingOf(dx, dz);
  cow.speed = COW.pace;
  const step = Math.min(d, COW.pace * seconds);
  cow.x += (dx / d) * step;
  cow.z += (dz / d) * step;
}
