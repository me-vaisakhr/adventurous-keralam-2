export type Activity =
  | 'tea'
  | 'shop'
  | 'work'
  | 'worship'
  | 'aalthara'
  | 'school'
  | 'play'
  | 'home'
  | 'well'
  | 'toddy'
  | 'wander';

export interface BotPlan {
  bot: number;
  activity: Activity;
  /** The spot walked to (its id), and where on it they stop. */
  spot: string;
  /** The walk, as x, z pairs (m), from where they stood to the spot. */
  route: readonly number[];
  /** Bot clock seconds the walk starts (the room's own clock, not the game clock). */
  start: number;
  /** Walking speed (m/s). */
  speed: number;
  /** Facing (radians) once there, and how long they stay (bot clock s). */
  end: { facing: number; stay: number };
}

/** Where a villager is. Facing follows the players' convention: atan2(dz, dx), so +x is 0 and +z is π/2. */
export interface BotPose {
  x: number;
  z: number;
  facing: number;
  moving: boolean;
}

/** Cumulative distance (m) to each route point, computed once per route. */
const lengthsCache = new WeakMap<readonly number[], Float64Array>();

/** Reads a number; indices here are always in range, and 0 keeps the type exact without an assertion. */
const at = (values: ArrayLike<number>, index: number): number =>
  values[index] ?? 0;

function cumulativeLengths(route: readonly number[]): Float64Array {
  let lengths = lengthsCache.get(route);
  if (lengths) return lengths;
  const points = route.length >> 1;
  lengths = new Float64Array(points);
  for (let i = 1; i < points; i += 1) {
    const dx = at(route, i * 2) - at(route, i * 2 - 2);
    const dz = at(route, i * 2 + 1) - at(route, i * 2 - 1);
    lengths[i] = at(lengths, i - 1) + Math.hypot(dx, dz);
  }
  lengthsCache.set(route, lengths);
  return lengths;
}

/** Seconds the walk takes at the plan's speed. */
export function walkSeconds(plan: BotPlan): number {
  const lengths = cumulativeLengths(plan.route);
  const total = at(lengths, lengths.length - 1);
  return plan.speed > 0 ? total / plan.speed : 0;
}

/** Where the villager on this plan is at bot clock `t`. Before the walk they wait at the start; after it they stand at the spot. */
export function positionAt(plan: BotPlan, t: number): BotPose {
  const { route } = plan;
  const lengths = cumulativeLengths(route);
  const last = lengths.length - 1;
  const total = at(lengths, last);
  const walked = Math.max(0, t - plan.start) * plan.speed;
  if (last < 1 || total <= 0 || walked >= total) {
    return {
      x: at(route, last * 2),
      z: at(route, last * 2 + 1),
      facing: plan.end.facing,
      moving: false,
    };
  }

  // The segment holding `walked`: the first point at or beyond it, skipping zero-length segments.
  let i = 1;
  while (
    i < last &&
    (at(lengths, i) <= walked || at(lengths, i) === at(lengths, i - 1))
  )
    i += 1;
  const from = at(lengths, i - 1);
  const span = at(lengths, i) - from;
  const ax = at(route, i * 2 - 2);
  const az = at(route, i * 2 - 1);
  const dx = at(route, i * 2) - ax;
  const dz = at(route, i * 2 + 1) - az;
  const f = span > 0 ? (walked - from) / span : 0;
  return {
    x: ax + dx * f,
    z: az + dz * f,
    facing: Math.atan2(dz, dx),
    moving: t >= plan.start,
  };
}
