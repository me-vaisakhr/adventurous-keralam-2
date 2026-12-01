import type { Spot } from '../village.js';
import { touches } from '../world/solids.js';
import { LIMITS, MOVE_SECONDS, bodyMass, type Body } from './body.js';
import { LOOSE, crossing, type LooseKind, type Obstacle } from './shape.js';

/** What the rule asks of the world round a walker. */
export interface Ground {
  /** Height (m) of what a body stands on here: the land or a floor, step or ledge top. */
  standAt(x: number, z: number): number;
  /** Calls `visit` with each obstacle that may touch a circle of `radius` at (x, z) (some may come twice). */
  near(
    x: number,
    z: number,
    radius: number,
    visit: (o: Obstacle) => void,
  ): void;
  /** Water too deep to stand in. */
  wet(x: number, z: number): boolean;
}

/** A loose thing where it is now (the server's state). */
export interface LooseThing {
  id: string;
  kind: LooseKind;
  x: number;
  z: number;
  tipped: boolean;
}

export type MoveKind = 'vault' | 'climb' | 'drop';

export type Reaction =
  | { kind: 'walk' }
  | { kind: 'duck'; crouch: number }
  | {
      kind: 'push';
      thing: string;
      x: number;
      z: number;
      tipped: boolean;
      crouch: number;
    }
  | { kind: MoveKind; to: Spot; seconds: number }
  | { kind: 'blocked' };

const WALK: Reaction = { kind: 'walk' };
const BLOCKED: Reaction = { kind: 'blocked' };
/** Clearance past an edge where a move lands (m). */
const CLEAR = 0.05;

/** Whether a body standing at `spot` with its feet at `feet` meets nothing it cannot stand in. */
function standable(
  body: Body,
  spot: Spot,
  feet: number,
  ground: Ground,
): boolean {
  if (ground.wet(spot.x, spot.z)) return false;
  const h = body.height;
  let ok = true;
  ground.near(spot.x, spot.z, body.radius, (o) => {
    if (!ok || !touches(o.shape, spot.x, spot.z, body.radius)) return;
    const above = o.bottom - feet;
    if (above > LIMITS.step * h) {
      if (above < LIMITS.duck * h) ok = false;
    } else if (o.top - feet > LIMITS.step * h) ok = false;
  });
  return ok;
}

/** Where a pushed loose thing goes, or undefined when it cannot move there. */
function pushed(
  thing: LooseThing,
  ux: number,
  uz: number,
  by: number,
  ground: Ground,
  others: readonly LooseThing[],
): Spot | undefined {
  const size = LOOSE[thing.kind];
  const x = thing.x + ux * by;
  const z = thing.z + uz * by;
  if (ground.wet(x, z)) return undefined;
  const land = ground.standAt(thing.x, thing.z);
  let ok = Math.abs(ground.standAt(x, z) - land) <= size.height / 2;
  ground.near(x, z, size.radius, (o) => {
    if (
      ok &&
      touches(o.shape, x, z, size.radius) &&
      o.bottom - land < size.height &&
      o.top - land > size.height / 2
    )
      ok = false;
  });
  for (const other of others)
    if (
      other !== thing &&
      Math.hypot(other.x - x, other.z - z) <
        size.radius + LOOSE[other.kind].radius
    )
      ok = false;
  return ok ? { x, z } : undefined;
}

/** How far a body standing at `at` ducks (0–1) under what hangs over it: as it ducked walking in. */
export function crouchAt(body: Body, at: Spot, ground: Ground): number {
  const feet = ground.standAt(at.x, at.z);
  const h = body.height;
  let crouch = 0;
  ground.near(at.x, at.z, body.radius, (o) => {
    if (!touches(o.shape, at.x, at.z, body.radius)) return;
    const above = o.bottom - feet;
    if (above <= LIMITS.step * h || above >= h + LIMITS.headroom) return;
    crouch = Math.max(
      crouch,
      Math.min(
        1,
        (h + LIMITS.headroom - above) /
          ((1 - LIMITS.duck) * h + LIMITS.headroom),
      ),
    );
  });
  return crouch;
}

/**
 * What a body does stepping from `from` to `to` (a short step: one tick's walk) among fixed obstacles and loose
 * things (spec section 1). Pure: the caller applies the reaction.
 */
export function react(
  body: Body,
  from: Spot,
  to: Spot,
  ground: Ground,
  loose: readonly LooseThing[] = [],
): Reaction {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length === 0) return WALK;
  const ux = dx / length;
  const uz = dz / length;
  const h = body.height;
  const feet = ground.standAt(from.x, from.z);

  let blocked = false;
  let crouch = 0;
  let rise: Obstacle | undefined;
  ground.near(to.x, to.z, body.radius, (o) => {
    if (blocked || !touches(o.shape, to.x, to.z, body.radius)) return;
    const above = o.bottom - feet;
    if (above > LIMITS.step * h) {
      // Open space under it: over the head, duck under, or too low.
      if (above >= h + LIMITS.headroom) return;
      if (above < LIMITS.duck * h) blocked = true;
      else
        crouch = Math.max(
          crouch,
          (h + LIMITS.headroom - above) /
            ((1 - LIMITS.duck) * h + LIMITS.headroom),
        );
      return;
    }
    const up = o.top - feet;
    if (up <= LIMITS.step * h) return;
    if (up > LIMITS.climb * h) blocked = true;
    else if (!rise || o.top > rise.top) rise = o;
  });
  if (blocked) return BLOCKED;

  if (rise) {
    const span = crossing(rise.shape, to.x, to.z, ux, uz);
    if (!span) return BLOCKED;
    const depth = span.exit - Math.max(0, span.enter);
    if (depth <= LIMITS.thin) {
      const reach = span.exit + body.radius + CLEAR;
      const landing = { x: to.x + ux * reach, z: to.z + uz * reach };
      const landFeet = ground.standAt(landing.x, landing.z);
      return landFeet <= rise.top + 1e-6 &&
        standable(body, landing, landFeet, ground)
        ? { kind: 'vault', to: landing, seconds: MOVE_SECONDS.vault }
        : BLOCKED;
    }
    const reach = Math.max(0, span.enter) + body.radius + CLEAR;
    const onTop = { x: to.x + ux * reach, z: to.z + uz * reach };
    return standable(body, onTop, rise.top, ground)
      ? { kind: 'climb', to: onTop, seconds: MOVE_SECONDS.climb }
      : BLOCKED;
  }

  const drop = feet - ground.standAt(to.x, to.z);
  if (drop > LIMITS.step * h) {
    if (drop > LIMITS.climb * h) return BLOCKED;
    const out = body.radius + CLEAR;
    const down = { x: to.x + ux * out, z: to.z + uz * out };
    return standable(body, down, ground.standAt(down.x, down.z), ground)
      ? { kind: 'drop', to: down, seconds: MOVE_SECONDS.drop }
      : BLOCKED;
  }

  for (const thing of loose) {
    const size = LOOSE[thing.kind];
    const overlap =
      body.radius + size.radius - Math.hypot(thing.x - to.x, thing.z - to.z);
    if (overlap <= 0) continue;
    // Only what is ahead is pushed; something beside or behind is not walked into.
    if ((thing.x - from.x) * ux + (thing.z - from.z) * uz <= 0) continue;
    if (size.mass > LIMITS.push * bodyMass(body)) return BLOCKED;
    const moved = pushed(thing, ux, uz, overlap + 0.01, ground, loose);
    if (!moved) return BLOCKED;
    return {
      kind: 'push',
      thing: thing.id,
      ...moved,
      tipped: thing.tipped || size.tips,
      crouch,
    };
  }
  return crouch > 0 ? { kind: 'duck', crouch: Math.min(1, crouch) } : WALK;
}
