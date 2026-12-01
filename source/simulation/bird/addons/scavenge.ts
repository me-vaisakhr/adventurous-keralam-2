/**
 * The house crow's way of feeding (scavenging): it watches for food it can see — scraps at the tea shop's back, rice
 * thrown down, a crust — goes to it (walking near, flying far), and pecks it down a bite at a time, or grabs a piece
 * and flies off with it to a perch to eat it there; a hard piece it soaks in water first. With nothing about it walks
 * the yard, tilting its head at the ground, cawing now and then. A cat or a dog it sees near it mobs: it comes to a
 * few metres, no nearer, cawing in alarm, and goes back to its business once the thing has gone.
 */

import type { BirdAddon, BirdFood, BirdPerch, BirdSpot, BirdThreat, ForageContext } from '../types.js';

export interface ScavengeOptions {
  /** How far it looks for food (m), and the chance, as it reaches a piece, that it grabs it and flies off with it. */
  sight: number;
  grabChance: number;
  /** A bite's time (s); the chance a minute it caws with nothing better to do. */
  bite: number;
  cawsPerMinute: number;
  /** Mobbing: how far off it notices a cat or dog (m), and how near it comes (m). */
  mobSight: number;
  mobNear: readonly [number, number];
}

export const SCAVENGE = {
  /** Flies to food further than this (m); walks to nearer food at this pace (m/s); wanders at this one. */
  hop: 5,
  pace: 0.8,
  wander: 0.35,
  /** Soaking a hard piece at the water (s); how far it looks for water to soak it in (m). */
  soak: 3,
  water: 15,
  /** A head-tilt at the ground while it wanders (s). */
  tilt: 1.2,
  /** Near enough to the food to peck it (m). */
  reach: 0.5,
  /** Mobbing (Unverified): only a cat or dog on the move (faster than this, m/s; one lying or sitting is left be), a
   * bout at most this long (s), then this long (s) before it mobs again. */
  prowl: 0.15,
  mobFor: 20,
  mobRest: 60,
} as const;

export function scavenge(options: ScavengeOptions): BirdAddon {
  return {
    id: 'scavenge',
    forage(context: ForageContext) {
      const { bird, spec, world, dt } = context;
      const hunt = (bird.hunt ??= { left: 0 });
      bird.calling = undefined;
      const groundAt = (x: number, z: number) => world.ground?.(x, z) ?? 0;

      // A cat or a dog on the move near: mobbed, from a few metres, in alarm, for a bout; then left be a while.
      const near = (t: BirdThreat) =>
        (t.kind === 'cat' || t.kind === 'dog') &&
        Math.hypot(t.x - bird.x, t.z - bird.z) < options.mobSight &&
        context.seesAround({ x: t.x, y: t.height, z: t.z });
      const mob = hunt.mob;
      let pest = mob && world.clock - mob.since < SCAVENGE.mobFor ? world.threats.find((t) => t.id === mob.id && near(t)) : undefined;
      if (mob && !pest) {
        hunt.mob = undefined;
        hunt.rest = world.clock + SCAVENGE.mobRest;
      }
      if (!pest && !(hunt.rest !== undefined && world.clock < hunt.rest)) {
        pest = world.threats.find((t) => near(t) && Math.hypot(t.vx, t.vz) > SCAVENGE.prowl);
        if (pest) hunt.mob = { id: pest.id, since: world.clock };
      }
      if (pest) {
        const gap = Math.hypot(pest.x - bird.x, pest.z - bird.z);
        bird.calling = 'alarm';
        bird.heading = Math.atan2(-(pest.z - bird.z), pest.x - bird.x);
        if (gap > options.mobNear[1]) {
          // In closer, to the far edge of its mobbing distance.
          const keep = options.mobNear[1] * 0.9;
          const spot = { x: pest.x + ((bird.x - pest.x) / gap) * keep, z: pest.z + ((bird.z - pest.z) / gap) * keep };
          if (gap > SCAVENGE.hop) context.flyTo(spot);
          else context.walkTo(spot, SCAVENGE.pace);
          return;
        }
        if (gap < options.mobNear[0]) {
          // Too near: a step back.
          const away = { x: bird.x + ((bird.x - pest.x) / gap) * 0.6, z: bird.z + ((bird.z - pest.z) / gap) * 0.6 };
          context.walkTo(away, SCAVENGE.pace * 1.5);
          return;
        }
        bird.speed = 0;
        bird.pose = 'alert';
        return;
      }

      // Carrying a piece: to a perch to eat it there, or (a hard piece) to the water to soak it first.
      if (hunt.carrying) {
        if (hunt.soaking) {
          // To the water's edge, then the piece held in the water a while, then eaten.
          if (hunt.spot) {
            if (!context.flyTo(hunt.spot)) return;
            bird.pose = 'snap';
            bird.until = world.clock + SCAVENGE.soak;
            hunt.spot = undefined;
            return;
          }
          if (world.clock < bird.until) return;
          hunt.soaking = false;
          bird.eaten += 1;
          hunt.carrying = false;
          return;
        }
        const perch = world.perches.find((p) => p.id === bird.perch);
        if (perch && bird.mode !== 'perched') {
          if (!context.flyTo(perch, perch)) return;
          bird.pose = 'beat';
          bird.until = world.clock + options.bite * 3;
          return;
        }
        if (world.clock < bird.until) return;
        bird.eaten += 1;
        hunt.carrying = false;
        bird.pose = 'stand';
        return;
      }

      // Food it can see: the nearest.
      const food = nearestFood(context, options.sight);
      if (food) {
        hunt.food = food.id;
        const gap = Math.hypot(food.x - bird.x, food.z - bird.z);
        if (gap > SCAVENGE.hop && bird.mode !== 'air') {
          context.flyTo({ x: food.x + 0.4, z: food.z });
          return;
        }
        if (bird.mode === 'air') {
          context.flyTo({ x: food.x + 0.4, z: food.z });
          return;
        }
        if (gap > SCAVENGE.reach) {
          // Up to it, on the side it comes from (its bill over the food).
          const stand = SCAVENGE.reach * 0.6;
          context.walkTo({ x: food.x + ((bird.x - food.x) / gap) * stand, z: food.z + ((bird.z - food.z) / gap) * stand }, SCAVENGE.pace);
          return;
        }
        // At it: a bite (head down), or grab a piece and go.
        bird.speed = 0;
        bird.heading = Math.atan2(-(food.z - bird.z), food.x - bird.x);
        if (world.clock < bird.until) return;
        food.bites -= 1;
        if (context.random() < options.grabChance) {
          hunt.carrying = true;
          if (food.hard) {
            const water = waterNear(context, SCAVENGE.water);
            if (water) {
              hunt.soaking = true;
              hunt.spot = water;
              context.flyTo(water);
              return;
            }
          }
          const perch = perchFor(context);
          if (perch) {
            bird.perch = perch.id;
            context.flyTo(perch, perch);
            return;
          }
          hunt.carrying = false;
        }
        bird.eaten += 1;
        bird.pose = 'snap';
        bird.until = world.clock + options.bite;
        return;
      }

      // Nothing about: walk the yard, tilting the head at the ground, cawing now and then.
      hunt.food = undefined;
      if (bird.mode === 'perched') {
        bird.speed = 0;
        if (context.random() < (options.cawsPerMinute * dt) / 60) bird.calling = 'caw';
        return;
      }
      if (bird.pose === 'alert' && world.clock < bird.until) return;
      if (context.random() < (6 * dt) / 60) {
        bird.pose = 'alert';
        bird.speed = 0;
        bird.until = world.clock + SCAVENGE.tilt;
        return;
      }
      let spot: (BirdSpot & { y: number }) | undefined = bird.target;
      for (let i = 0; !spot && i < 12; i++) {
        const x = bird.x + (context.random() - 0.5) * 8;
        const z = bird.z + (context.random() - 0.5) * 8;
        if (world.open(x, z) && world.water(x, z) <= spec.ground.wades) spot = { x, y: groundAt(x, z), z };
      }
      if (!spot) return;
      bird.target = spot;
      if (context.walkTo(spot, SCAVENGE.wander)) bird.target = undefined;
      if (context.random() < (options.cawsPerMinute * dt) / 60) bird.calling = 'caw';
    },
  };
}

/** The nearest food with bites left that it can see (looking round for it), or that it is called to. */
function nearestFood(context: ForageContext, sight: number): BirdFood | undefined {
  const { bird, world } = context;
  let best: BirdFood | undefined;
  let bestD = sight;
  for (const food of world.food ?? []) {
    if (food.bites <= 0) continue;
    const d = Math.hypot(food.x - bird.x, food.z - bird.z);
    if (d >= bestD) continue;
    if (!food.called && !context.seesAround({ x: food.x, y: (world.ground?.(food.x, food.z) ?? 0) + 0.02, z: food.z })) continue;
    bestD = d;
    best = food;
  }
  return best;
}

/** The nearest perch it may eat on (not a roost), that it can see. */
function perchFor(context: ForageContext): BirdPerch | undefined {
  const { bird, spec, world } = context;
  let best: BirdPerch | undefined;
  let bestD = 25;
  for (const p of world.perches) {
    if (p.kind === 'roost' || p.kind === 'cattleBack' || !spec.perch.on.includes(p.kind)) continue;
    const d = Math.hypot(p.x - bird.x, p.z - bird.z);
    if (d < bestD && context.seesAround({ x: p.x, y: p.y, z: p.z })) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** The nearest water's edge (shallow water it can stand at) within `within` m. */
function waterNear(context: ForageContext, within: number): BirdSpot | undefined {
  const { bird, world } = context;
  for (let d = 1; d <= within; d += 1)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const x = bird.x + Math.cos(a) * d;
      const z = bird.z + Math.sin(a) * d;
      const depth = world.water(x, z);
      if (depth > 0 && depth <= Math.max(0.03, context.spec.ground.wades) && world.open(x, z)) return { x, z };
    }
  return undefined;
}
