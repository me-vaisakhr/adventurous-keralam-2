import { frightOf } from './senses.js';
import {
  between,
  fishRandom,
  type FishGroup,
  type FishLure,
  type FishWater,
  type FishWorld,
} from './types.js';

/** How fish move: turning (rad/s; three times as fast fleeing), arriving (m), wander legs (s), depth change (m/s). */
export const FISH_STEP = {
  /** A group a bird has taken from gets one fish back this often (s): others move in, fry grow. */
  refill: 120,
  turn: 2.5,
  arrive: 0.3,
  leg: [6, 20] as const,
  wander: 3,
  climb: 0.3,
  /** How long a rise keeps it at the surface (s), and how far under it then (m). */
  rise: 1.5,
  risen: 0.03,
  /** Rises come this many times as often at dawn and dusk, and in heavy rain. */
  twilightRises: 2,
  rainRises: 2,
  /** How far under the surface a lured fish holds (m). */
  lured: 0.15,
  /** A fish drawn to a person stops this much outside the distance it fears a still person at (m). */
  standoff: 0.5,
  /** Never closer than this to the surface or the bed (m), except when risen. */
  margin: 0.02,
} as const;

/** Dawn and dusk (hours). */
export const isTwilight = (hour: number): boolean =>
  (hour >= 5.5 && hour < 8) || (hour >= 17 && hour < 19.5);

/** Steps every group by `dt` seconds. */
export function stepFish(
  groups: FishGroup[],
  world: FishWorld,
  dt: number,
): void {
  for (const group of groups) stepGroup(group, world, dt);
}

function stepGroup(g: FishGroup, world: FishWorld, dt: number): void {
  const { spec } = g;
  const { water, clock } = world;
  g.event = undefined;
  if (clock >= g.refillAt) {
    g.count = Math.min(g.full, g.count + 1);
    g.refillAt = g.count < g.full ? clock + FISH_STEP.refill : Infinity;
  }

  const fright = frightOf(g, world.threats);
  if (fright) {
    if (g.activity !== 'flee') g.event = 'scatter';
    g.activity = 'flee';
    g.until = clock + spec.regroup;
    g.riseEnd = 0;
    g.goal = spotAway(
      g,
      water,
      Math.atan2(g.z - fright.z, g.x - fright.x),
      spec.flee.run,
    );
  } else if (g.activity === 'flee' && clock >= g.until) {
    g.activity = 'cruise';
    g.until = clock;
  }

  if (g.activity !== 'flee') {
    const lure = spec.lure
      ? nearest(g, world.lures, spec.lure.reach)
      : undefined;
    if (lure) {
      g.activity = 'lured';
      g.goal = lure.person ? shortOf(g, lure) : { x: lure.x, z: lure.z };
    } else if (g.activity === 'lured') {
      g.activity = 'cruise';
      g.until = clock;
    }
  }

  if (g.activity === 'cruise' && clock >= g.until) {
    g.goal = wanderSpot(g, water);
    g.until = clock + between(FISH_STEP.leg, fishRandom(g));
  }

  if (spec.surface && g.activity !== 'flee' && clock >= g.nextRise) {
    g.event = spec.surface.kind === 'gulp' ? 'plop' : 'ring';
    g.riseEnd = clock + FISH_STEP.rise;
    const often =
      (isTwilight(world.hour) ? FISH_STEP.twilightRises : 1) *
      (1 + world.rain * (FISH_STEP.rainRises - 1));
    g.nextRise = clock + between(spec.surface.every, fishRandom(g)) / often;
  }

  swim(g, water, dt);
  dive(g, world, dt);
}

/** Turns toward the goal and swims on, never into water too shallow for it (it picks another spot instead). */
function swim(g: FishGroup, water: FishWater, dt: number): void {
  const { spec } = g;
  const dx = g.goal.x - g.x;
  const dz = g.goal.z - g.z;
  const fleeing = g.activity === 'flee';
  g.speed =
    Math.hypot(dx, dz) < FISH_STEP.arrive
      ? 0
      : fleeing
        ? spec.dart
        : spec.cruise;
  if (g.speed === 0) return;
  g.heading = turnToward(
    g.heading,
    Math.atan2(dz, dx),
    FISH_STEP.turn * (fleeing ? 3 : 1) * dt,
  );
  const x = g.x + Math.cos(g.heading) * g.speed * dt;
  const z = g.z + Math.sin(g.heading) * g.speed * dt;
  if (water.depth(x, z) >= spec.minDepth) {
    g.x = x;
    g.z = z;
  } else {
    g.goal = wanderSpot(g, water);
  }
}

/** Moves toward its holding depth (shallower at dawn and dusk; at the surface while risen), between surface and bed. */
function dive(g: FishGroup, world: FishWorld, dt: number): void {
  const { water, clock } = world;
  const depth = water.depth(g.x, g.z);
  const usual = isTwilight(world.hour)
    ? g.spec.holds.twilight
    : g.spec.holds.day;
  // Drawn to food or to someone at the edge, it comes up near the surface.
  const holds =
    clock < g.riseEnd
      ? FISH_STEP.risen
      : g.activity === 'lured'
        ? Math.min(usual, FISH_STEP.lured)
        : usual;
  const top = water.surface - FISH_STEP.margin;
  const bed = water.surface - depth + Math.min(FISH_STEP.margin, depth / 2);
  const target = Math.min(top, Math.max(bed, water.surface - holds));
  const step = FISH_STEP.climb * dt * (clock < g.riseEnd ? 4 : 1);
  g.y += Math.max(-step, Math.min(step, target - g.y));
  g.y = Math.min(
    water.surface - Math.min(FISH_STEP.margin, depth / 2),
    Math.max(bed, g.y),
  );
}

function turnToward(from: number, to: number, most: number): number {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return from + Math.max(-most, Math.min(most, delta));
}

/** A spot within `FISH_STEP.wander` m deep enough for it, preferring its depth band; where it is, if none. */
function wanderSpot(g: FishGroup, water: FishWater): { x: number; z: number } {
  const { minDepth, maxDepth = Infinity } = g.spec;
  let fallback: { x: number; z: number } | undefined;
  for (let i = 0; i < 12; i++) {
    const a = fishRandom(g) * Math.PI * 2;
    const r = FISH_STEP.wander * fishRandom(g);
    const x = g.x + Math.cos(a) * r;
    const z = g.z + Math.sin(a) * r;
    const depth = water.depth(x, z);
    if (depth < minDepth) continue;
    if (depth <= maxDepth) return { x, z };
    fallback ??= { x, z };
  }
  return fallback ?? { x: g.x, z: g.z };
}

/** A spot about `distance` m away in the direction `angle`, or the nearest direction to it with water deep enough. */
function spotAway(
  g: FishGroup,
  water: FishWater,
  angle: number,
  distance: number,
): { x: number; z: number } {
  for (const share of [1, 0.66, 0.33]) {
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const x = g.x + Math.cos(angle + turn) * distance * share;
      const z = g.z + Math.sin(angle + turn) * distance * share;
      if (water.depth(x, z) >= g.spec.minDepth) return { x, z };
    }
  }
  return wanderSpot(g, water);
}

/** Where a fish drawn to a person stops: on the line toward them, just outside the distance it fears them at. */
function shortOf(g: FishGroup, lure: FishLure): { x: number; z: number } {
  const keep = g.spec.flee.walk * g.spec.flee.still + FISH_STEP.standoff;
  const dx = g.x - lure.x;
  const dz = g.z - lure.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: lure.x + (dx / d) * keep, z: lure.z + (dz / d) * keep };
}

function nearest(
  g: FishGroup,
  lures: readonly FishLure[],
  reach: number,
): FishLure | undefined {
  let best: FishLure | undefined;
  let bestDistance = reach;
  for (const lure of lures) {
    const d = Math.hypot(lure.x - g.x, lure.z - g.z);
    if (d < bestDistance) {
      best = lure;
      bestDistance = d;
    }
  }
  return best;
}
