/**
 * The cattle egret's way of feeding: it walks at a grazing animal's head and front feet, where the grass it crops
 * and its hooves put up grasshoppers and flies, and snaps them up; a tail swish or a stamp moves it off a step; now
 * and then it rides the animal's back. With no animal near, it walks the field slowly and snaps less.
 */

import type { BirdAddon, BirdGrazer, ForageContext } from '../types.js';

export interface FollowGrazerOptions {
  /** How near the grazer it keeps (m). */
  near: readonly [number, number];
  /** Snaps a minute beside a grazing animal. */
  snapsPerMinute: number;
  /** The chance a minute it flies up onto the animal's back. */
  ridePerMinute: number;
}

export const FOLLOW_GRAZER = {
  /** How far it looks for a grazer (m). */
  sight: 30,
  /** A snap's length (s) and the chance it catches something. */
  snapSeconds: 0.3,
  catchChance: 0.7,
  /** A swish or stamp this near moves it (m: its tail and legs reach the bird at its keeping distance), and how far it hops. */
  swishReach: 3,
  hop: 1.5,
  /** Its walking pace beside a grazer and alone (m/s). */
  pace: 0.5,
  wander: 0.25,
  /** How long it rides (s). */
  ride: [20, 60] as const,
} as const;

export function followGrazer(options: FollowGrazerOptions): BirdAddon {
  return {
    id: 'follow-grazer',
    forage(context: ForageContext) {
      const { bird, world, dt } = context;
      // Mid-snap: still.
      if (bird.pose === 'snap' && world.clock < bird.until) {
        bird.speed = 0;
        return;
      }
      // The nearest grazer it can see, or the one it is already with (it remembers it a moment out of sight).
      const grazer = nearest(
        world.grazers.filter((g) => g.id === bird.following || context.sees({ x: g.x, y: g.height, z: g.z })),
        bird.x,
        bird.z,
      );
      if (!grazer) {
        // Alone: a slow walk about, snapping now and then.
        // Somewhere it can stand (not out in the pond), a few steps off.
        let spot = bird.target;
        for (let i = 0; !spot && i < 12; i++) {
          const x = bird.x + (context.random() - 0.5) * 6;
          const z = bird.z + (context.random() - 0.5) * 6;
          if (world.open(x, z) && world.water(x, z) <= context.spec.ground.wades) spot = { x, y: world.ground?.(x, z) ?? 0, z };
        }
        if (!spot) {
          bird.speed = 0;
          return;
        }
        bird.target = spot;
        // There, or (blocked short of it) given up for another.
        const before = Math.hypot(spot.x - bird.x, spot.z - bird.z);
        if (context.walkTo(spot, FOLLOW_GRAZER.wander) || Math.hypot(spot.x - bird.x, spot.z - bird.z) >= before) bird.target = undefined;
        maybeSnap(context, options.snapsPerMinute / 4);
        return;
      }
      bird.following = grazer.id;
      // On its back: carried along, off when the ride is over or the animal swishes.
      if (bird.riding !== undefined) {
        if (world.clock > bird.riding || grazer.swish) {
          bird.riding = undefined;
          bird.mode = 'ground';
          bird.y = 0;
          bird.x += Math.cos(grazer.heading + Math.PI / 2) * 1.2;
          bird.z -= Math.sin(grazer.heading + Math.PI / 2) * 1.2;
          return;
        }
        bird.x = grazer.x;
        bird.z = grazer.z;
        // On top of its back, never inside it.
        bird.y = grazer.height;
        bird.heading = grazer.heading;
        bird.mode = 'perched';
        bird.pose = 'stand';
        bird.speed = grazer.speed;
        return;
      }
      if (options.ridePerMinute > 0 && context.random() < (options.ridePerMinute * dt) / 60) {
        // A short flap up onto its back.
        bird.riding = world.clock + FOLLOW_GRAZER.ride[0] + context.random() * (FOLLOW_GRAZER.ride[1] - FOLLOW_GRAZER.ride[0]);
        bird.pose = 'takeoff';
        return;
      }
      const gap = Math.hypot(bird.x - grazer.x, bird.z - grazer.z);
      // A swish or a stamp beside it: a hop away.
      if (grazer.swish && gap < FOLLOW_GRAZER.swishReach) {
        const away = Math.atan2(-(bird.z - grazer.z), bird.x - grazer.x);
        bird.target = { x: bird.x + Math.cos(away) * FOLLOW_GRAZER.hop, y: 0, z: bird.z - Math.sin(away) * FOLLOW_GRAZER.hop };
        context.walkTo(bird.target, FOLLOW_GRAZER.hop / 0.4);
        return;
      }
      // Its spot: beside the grazer's head, to the side it is on, at the middle of its distance.
      const side = Math.sign(Math.sin(grazer.heading - Math.atan2(-(bird.z - grazer.z), bird.x - grazer.x))) || 1;
      const keep = (options.near[0] + options.near[1]) / 2;
      const head = { x: grazer.x + Math.cos(grazer.heading) * 0.8, z: grazer.z - Math.sin(grazer.heading) * 0.8 };
      const across = grazer.heading - side * (Math.PI / 2);
      const spot = { x: head.x + Math.cos(across) * keep, z: head.z - Math.sin(across) * keep };
      const off = Math.hypot(spot.x - bird.x, spot.z - bird.z);
      if (gap < options.near[0] || gap > options.near[1] || off > 0.8) {
        context.walkTo(spot, gap > 6 ? FOLLOW_GRAZER.pace * 2.5 : FOLLOW_GRAZER.pace);
        return;
      }
      bird.speed = 0;
      bird.pose = 'stand';
      if (grazer.grazing) maybeSnap(context, options.snapsPerMinute);
    },
  };
}

function nearest(grazers: readonly BirdGrazer[], x: number, z: number): BirdGrazer | undefined {
  let best: BirdGrazer | undefined;
  let bestD: number = FOLLOW_GRAZER.sight;
  for (const grazer of grazers) {
    const d = Math.hypot(grazer.x - x, grazer.z - z);
    if (d < bestD) {
      bestD = d;
      best = grazer;
    }
  }
  return best;
}

function maybeSnap(context: ForageContext, perMinute: number): void {
  const { bird, world, dt } = context;
  if (context.random() >= (perMinute * dt) / 60) return;
  bird.pose = 'snap';
  bird.speed = 0;
  bird.until = world.clock + FOLLOW_GRAZER.snapSeconds;
  if (context.random() < FOLLOW_GRAZER.catchChance) bird.eaten += 1;
}
