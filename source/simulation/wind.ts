import { GRAVITY } from './plants.js';

/**
 * What the wind does to loose things, from their weight against the air's
 * push: drag grows with the square of the wind's speed over a thing's face,
 * so a big, light thing (a dry leaf, a newspaper) moves in a breeze while a
 * small, heavy one (a tile, a laterite block) needs a storm or never moves.
 * Lying down, it slides once the drag beats its friction and lifts once
 * the air skimming over it, plus a gust's updraft, beats its weight; in the
 * air it falls at no more than its terminal speed and is carried along by
 * the wind. Pure, so it is unit-tested; coefficients are order-of-magnitude
 * (unverified) until checked against filmed tests.
 */

export const AIR = {
  /** kg/m³ at sea level, warm. */
  density: 1.2,
  /**
   * Gusty air near the ground rises and falls at up to about this share of
   * the mean wind (vertical turbulence over open country is often quoted
   * near 0.1–0.3; unverified).
   */
  updraft: 0.25,
} as const;

/** The Beaufort scale: lower bound of each force (m/s at 10 m) and its signs on land (WMO, paraphrased). */
export const BEAUFORT = [
  { force: 0, name: 'Calm', from: 0, sign: 'Smoke rises straight up.' },
  {
    force: 1,
    name: 'Light air',
    from: 0.5,
    sign: 'Smoke drifts; leaves hang still.',
  },
  {
    force: 2,
    name: 'Light breeze',
    from: 1.6,
    sign: 'Felt on the face; leaves rustle.',
  },
  {
    force: 3,
    name: 'Gentle breeze',
    from: 3.4,
    sign: 'Leaves and twigs always moving; a light flag stands out.',
  },
  {
    force: 4,
    name: 'Moderate breeze',
    from: 5.5,
    sign: 'Raises dust and loose paper; small branches move.',
  },
  {
    force: 5,
    name: 'Fresh breeze',
    from: 8,
    sign: 'Small trees sway; crested wavelets on ponds.',
  },
  {
    force: 6,
    name: 'Strong breeze',
    from: 10.8,
    sign: 'Large branches move; umbrellas are hard to hold.',
  },
  {
    force: 7,
    name: 'Near gale',
    from: 13.9,
    sign: 'Whole trees move; hard to walk against.',
  },
  {
    force: 8,
    name: 'Gale',
    from: 17.2,
    sign: 'Twigs break off; walking is difficult.',
  },
  {
    force: 9,
    name: 'Strong gale',
    from: 20.8,
    sign: 'Tiles and thatch blown off roofs.',
  },
  {
    force: 10,
    name: 'Storm',
    from: 24.5,
    sign: 'Trees uprooted; much damage.',
  },
] as const;

export type BeaufortForce = (typeof BEAUFORT)[number];

/** The Beaufort force for a wind speed (m/s). */
export function beaufortOf(speed: number): BeaufortForce {
  let found: BeaufortForce = BEAUFORT[0];
  for (const force of BEAUFORT) if (speed >= force.from) found = force;
  return found;
}

/** Something loose the wind can move. */
export interface Blown {
  /** kg */
  mass: number;
  /** Its broad face (m²). */
  face: number;
  /** Drag coefficient broadside on. */
  drag: number;
  /** The share of its face the wind meets while it lies on the ground (a curled leaf more than flat paper). */
  lying: number;
  /** Lift coefficient lying flat as the wind skims over it; 0 for compact things. */
  lift: number;
  /** Friction on the ground. */
  friction: number;
}

/**
 * Loose things of a 1980 village yard (sizes and masses unverified, from
 * common examples): a dry mango leaf about 20 × 5 cm, one newspaper sheet
 * at about 45 g/m², a dry coconut frond whose leaflets let much of the air
 * through, a Mangalore clay tile and a laterite block (chenkallu).
 */
export const BLOWN = {
  dryLeaf: {
    mass: 0.0008,
    face: 0.006,
    drag: 1.2,
    lying: 0.3,
    lift: 0.1,
    friction: 0.5,
  },
  newspaper: {
    mass: 0.0095,
    face: 0.21,
    drag: 1.2,
    lying: 0.1,
    lift: 0.05,
    friction: 0.4,
  },
  dryFrond: {
    mass: 4,
    face: 1,
    drag: 1.2,
    lying: 0.5,
    lift: 0.1,
    friction: 0.7,
  },
  clayTile: {
    mass: 2.5,
    face: 0.11,
    drag: 1.2,
    lying: 0.15,
    lift: 0.1,
    friction: 0.6,
  },
  lateriteBlock: {
    mass: 25,
    face: 0.08,
    drag: 1.1,
    lying: 1,
    lift: 0,
    friction: 0.7,
  },
} as const satisfies Record<string, Blown>;

/** Tumbling in the air, a flat thing shows on average this share of its face. */
const TUMBLING = 0.6;

/** The fastest it falls through still air (m/s). */
export function terminalSpeed(body: Blown): number {
  return Math.sqrt(
    (2 * body.mass * GRAVITY) /
      (AIR.density * body.drag * body.face * TUMBLING),
  );
}

/** The steady wind (m/s) that slides it along the ground. */
export function slideSpeed(body: Blown): number {
  return Math.sqrt(
    (2 * body.friction * body.mass * GRAVITY) /
      (AIR.density * body.drag * body.face * body.lying),
  );
}

/** The steady wind (m/s) whose skimming lift alone raises it off the ground; Infinity for compact things. */
export function liftSpeed(body: Blown): number {
  if (body.lift <= 0) return Infinity;
  return Math.sqrt(
    (2 * body.mass * GRAVITY) / (AIR.density * body.lift * body.face),
  );
}

/**
 * How far a hanging cloth (or a flag) blows out from hanging straight down,
 * in radians: its drag against its weight.
 */
export function blowOut(body: Blown, speed: number): number {
  const push =
    0.5 * AIR.density * body.drag * body.face * body.lying * speed * speed;
  return Math.atan2(push, body.mass * GRAVITY);
}

/** A gust's up-and-down motion at a moment, −1 to 1, smooth and different for each `seed`. */
export function updraftAt(seconds: number, seed: number): number {
  const a = seed * 12.9898;
  const b = seed * 78.233;
  return (
    0.55 * Math.sin(seconds * 1.7 + a) +
    0.3 * Math.sin(seconds * 3.9 + b) +
    0.15 * Math.sin(seconds * 8.3 + a + b)
  );
}

/**
 * The share of the wind left at `downwind` metres behind a solid barrier
 * `height` tall: much of it is stopped close behind, recovering over about
 * ten heights (windbreak rule of thumb; unverified). Upwind or beside it, 1.
 */
export function shelterBehind(downwind: number, height: number): number {
  if (downwind <= 0 || height <= 0) return 1;
  return 1 - 0.7 * Math.exp(-downwind / (4 * height));
}

export const DUST = {
  /** Dry, bare, loose laterite or earth starts to smoke at about this wind (m/s; unverified). */
  threshold: 6,
  /** Fine dust settles through still air this fast (m/s). */
  settle: 0.15,
} as const;

/** How hard dry bare ground smokes with dust, 0 below the threshold, growing with the cube of the wind. */
export function dustRate(speed: number): number {
  if (speed <= DUST.threshold) return 0;
  return (
    ((speed - DUST.threshold) / DUST.threshold) * (speed / DUST.threshold) ** 2
  );
}

export type BlownPhase = 'resting' | 'sliding' | 'flying';

export interface BlownState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: BlownPhase;
}

/** The air where it is (m/s): the wind, and a gust's up or down motion. */
export interface AirMotion {
  x: number;
  z: number;
  up: number;
}

const STEP = 1 / 240;
const MAX_SECONDS = 0.1;

/** Pull velocity toward the air's by quadratic drag, exactly stable for any step. */
function dragged(
  v: number,
  air: number,
  k: number,
  relative: number,
  dt: number,
) {
  return air + (v - air) / (1 + k * relative * dt);
}

/** Advance a loose thing over flat ground at `ground` height by `seconds`. */
export function stepBlown(
  start: BlownState,
  body: Blown,
  air: AirMotion,
  ground: number,
  seconds: number,
): BlownState {
  const span = Math.min(MAX_SECONDS, Math.max(0, seconds));
  const steps = Math.ceil(span / STEP);
  const dt = steps > 0 ? span / steps : 0;
  const s = { ...start };
  const half = 0.5 * AIR.density * body.drag;
  for (let step = 0; step < steps; step += 1) {
    const rx = air.x - s.vx;
    const rz = air.z - s.vz;
    const along = Math.hypot(rx, rz);
    if (s.phase === 'flying') {
      // Free in the air: gravity, and drag toward the moving air.
      const k = (half * body.face * TUMBLING) / body.mass;
      const relative = Math.hypot(rx, air.up - s.vy, rz);
      s.vx = dragged(s.vx, air.x, k, relative, dt);
      s.vz = dragged(s.vz, air.z, k, relative, dt);
      s.vy = dragged(s.vy - GRAVITY * dt, air.up, k, relative, dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y <= ground) {
        s.y = ground;
        s.vy = 0;
        s.phase = 'sliding';
      }
      continue;
    }
    // On the ground: skimming lift and a gust's updraft against its weight.
    const weight = body.mass * GRAVITY;
    const lifting =
      0.5 * AIR.density * body.lift * body.face * along * along +
      (air.up > 0 ? half * body.face * air.up * air.up : 0);
    if (lifting > weight) {
      s.phase = 'flying';
      s.vy = Math.max(s.vy, 0.05);
      continue;
    }
    const normal = weight - lifting;
    const push = half * body.face * body.lying * along * along;
    const moving = Math.hypot(s.vx, s.vz);
    if (moving < 1e-3 && push <= body.friction * normal) {
      s.vx = 0;
      s.vz = 0;
      s.phase = 'resting';
      continue;
    }
    // Sliding: the push along the wind, friction against the motion.
    const fx = along > 0 ? (push * rx) / along : 0;
    const fz = along > 0 ? (push * rz) / along : 0;
    const rub = body.friction * normal;
    const vx = s.vx + (fx / body.mass) * dt;
    const vz = s.vz + (fz / body.mass) * dt;
    const speed = Math.hypot(vx, vz);
    const slowed = Math.max(0, speed - (rub / body.mass) * dt);
    s.vx = speed > 0 ? (vx * slowed) / speed : 0;
    s.vz = speed > 0 ? (vz * slowed) / speed : 0;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.vy = 0;
    s.y = ground;
    s.phase = slowed > 0 ? 'sliding' : 'resting';
  }
  return s;
}
