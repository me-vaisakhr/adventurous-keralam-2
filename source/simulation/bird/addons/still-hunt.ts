/**
 * The pond heron's way of feeding (the still-hunt): it walks slowly to the edge of shallow water (or a wet patch of
 * grass), crouches there motionless, neck drawn in, for a long wait, watching; when something moves within reach it
 * stretches its neck out slowly, strikes in a blink, and swallows with a toss of the head; after a few waits at one
 * spot it stalks on to another. Away from water it waits the same way in the grass for insects and frogs.
 */

import type { BirdAddon, BirdSpot, ForageContext } from '../types.js';

export interface StillHuntOptions {
  /** How long it waits motionless at a time (s). */
  wait: readonly [number, number];
  /** The chance, each wait, that prey comes within reach and it strikes; the chance a strike takes something. */
  strikeChance: number;
  catchChance: number;
  /** Waits at one spot before it moves on. */
  waitsPerSpot: readonly [number, number];
}

export const STILL_HUNT = {
  /** How far it looks for a new spot (m), how many places it tries, and the nearest it moves (m: a few steps along the
   * margin, not back to where it stood). */
  sight: 12,
  tries: 120,
  move: 1.2,
  /** Water it stands in to hunt, as a share of its wading depth (shallow margins, not its deepest). */
  shallow: [0.15, 0.8] as const,
  /** Its stalking pace (m/s), slow and deliberate; a spot further than `hop` (m) it flies to, low and short. */
  pace: 0.1,
  hop: 4,
  /** A fish within this of it (m) is in reach of its bill's strike. */
  takes: 0.5,
  /** Within this of its spot (m) it settles; getting no nearer for this long (s), it gives the spot up. */
  settle: 0.6,
  patience: 4,
  /** The slow neck stretch, the strike and the swallow (s). */
  reach: 1.2,
  strike: 0.15,
  swallow: 0.8,
} as const;

export function stillHunt(options: StillHuntOptions): BirdAddon {
  const between = (range: readonly [number, number], r: number) => range[0] + (range[1] - range[0]) * r;
  return {
    id: 'still-hunt',
    forage(context: ForageContext) {
      const { bird, spec, world } = context;
      // Its spot and the waits it has left there, kept on the bird (plain data, as all of its state).
      const hunt = (bird.hunt ??= { left: 0 });
      // A new spot: the nearest shallow margin it can see, or (with none) a spot in the grass near by.
      if (!hunt.spot || hunt.left <= 0) {
        let best: BirdSpot | undefined;
        let bestD = Infinity;
        for (let i = 0; i < STILL_HUNT.tries; i++) {
          const a = context.random() * Math.PI * 2;
          const d = STILL_HUNT.move + context.random() * (STILL_HUNT.sight - STILL_HUNT.move);
          const x = bird.x + Math.cos(a) * d;
          const z = bird.z + Math.sin(a) * d;
          const depth = world.water(x, z);
          // Shallow where it stands, and no deeper than its legs anywhere its body would reach (facing any way).
          const reach = spec.body.length / 2;
          const room = [0, 1, 2, 3, 4, 5, 6, 7].every((k) => {
            const b = (k / 8) * Math.PI * 2;
            return world.water(x + Math.cos(b) * reach, z + Math.sin(b) * reach) <= spec.ground.wades;
          });
          const shallow =
            room && depth >= spec.ground.wades * STILL_HUNT.shallow[0] && depth <= spec.ground.wades * STILL_HUNT.shallow[1];
          if (!shallow || !world.open(x, z) || !context.sees({ x, y: world.ground?.(x, z) ?? 0, z })) continue;
          if (d < bestD) {
            bestD = d;
            best = { x, z };
          }
        }
        hunt.spot = best ?? { x: bird.x + (context.random() - 0.5) * 4, z: bird.z + (context.random() - 0.5) * 4 };
        hunt.left = Math.round(between(options.waitsPerSpot, context.random()));
        hunt.nearest = undefined;
        bird.pose = 'walk';
      }
      // Flying (a short hop) or stalking to it.
      const far = Math.hypot(hunt.spot.x - bird.x, hunt.spot.z - bird.z) > STILL_HUNT.hop;
      if (bird.mode === 'air' || (far && (bird.pose === 'walk' || bird.pose === 'stand'))) {
        if (!context.flyTo(hunt.spot)) return;
        bird.pose = 'stand';
      }
      if (bird.pose === 'walk' || bird.pose === 'stand') {
        // Near enough is its spot: it settles where it is rather than shuffle the last few centimetres.
        const before = Math.hypot(hunt.spot.x - bird.x, hunt.spot.z - bird.z);
        const near = before < STILL_HUNT.settle;
        if (!near && !context.walkTo(hunt.spot, STILL_HUNT.pace)) {
          // Getting no nearer for a while (the way there runs through water too deep for it): it gives the spot up.
          if (hunt.nearest === undefined || before < hunt.nearest - 0.02) {
            hunt.nearest = before;
            hunt.since = world.clock;
          } else if (world.clock - (hunt.since ?? world.clock) > STILL_HUNT.patience) {
            hunt.left = 0;
            hunt.nearest = undefined;
          }
          return;
        }
        hunt.nearest = undefined;
        bird.speed = 0;
        bird.pose = 'wait';
        bird.until = world.clock + between(options.wait, context.random());
        return;
      }
      bird.speed = 0;
      if (world.clock < bird.until) return;
      // The end of a phase: wait → (prey near) reach → strike → swallow → wait again, or on to a new spot.
      if (bird.pose === 'wait') {
        if (context.random() < options.strikeChance) {
          bird.pose = 'reach';
          bird.until = world.clock + STILL_HUNT.reach;
          return;
        }
        hunt.left -= 1;
        if (hunt.left > 0) bird.until = world.clock + between(options.wait, context.random());
        return;
      }
      if (bird.pose === 'reach') {
        bird.pose = 'strike';
        bird.until = world.clock + STILL_HUNT.strike;
        return;
      }
      if (bird.pose === 'strike') {
        if (context.random() < options.catchChance) {
          // A fish at its bill, if the world has fish: otherwise a frog, a tadpole or an insect.
          world.fish?.take(bird.x, bird.z, STILL_HUNT.takes);
          bird.eaten += 1;
        }
        bird.pose = 'snap';
        bird.until = world.clock + STILL_HUNT.swallow;
        return;
      }
      // After the swallow (or anything else): back to waiting here, or on.
      hunt.left -= 1;
      if (hunt.left > 0) {
        bird.pose = 'wait';
        bird.until = world.clock + between(options.wait, context.random());
      } else bird.pose = 'walk';
    },
  };
}
