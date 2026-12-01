/**
 * The white-throated kingfisher's way of feeding (perch-and-pounce): it sits up on a wire, a post or a dead branch it
 * can see, bobbing its tail now and then and watching the ground below; when it sees something move it drops onto it,
 * grabs it, and flies back up with it (to the same perch, mostly), beats it against the perch and swallows it head
 * first; after a few watches it moves on to another perch. With no perch about it watches from the ground.
 */

import type { BirdAddon, BirdPerch, BirdPerchKind, ForageContext } from '../types.js';

export interface PerchPounceOptions {
  /** How long it watches from the perch at a time (s). */
  watch: readonly [number, number];
  /** The chance, each watch, that it sees prey and drops; the chance a drop takes something. */
  dropChance: number;
  catchChance: number;
  /** How far from below the perch it drops (m). */
  reach: readonly [number, number];
  /** Watches from one perch before it moves on. */
  watchesPerPerch: readonly [number, number];
}

export const PERCH_POUNCE = {
  /** How far it looks for a perch (m). */
  sight: 30,
  /** The grab on the ground, and the beating on the perch (s). */
  grab: 0.4,
  beat: 2.5,
} as const;

export function perchPounce(options: PerchPounceOptions): BirdAddon {
  const between = (range: readonly [number, number], r: number) => range[0] + (range[1] - range[0]) * r;
  return {
    id: 'perch-pounce',
    forage(context: ForageContext) {
      const { bird, spec, world } = context;
      const hunt = (bird.hunt ??= { left: 0 });
      const perch = world.perches.find((p) => p.id === bird.perch);
      // A perch to watch from: the nearest of its kinds it can see (not its roost), when it has none or is done here.
      if (!perch || hunt.left <= 0) {
        const kinds: readonly BirdPerchKind[] = spec.perch.on.filter((kind) => kind !== 'roost' && kind !== 'cattleBack');
        let best: BirdPerch | undefined;
        let bestD: number = PERCH_POUNCE.sight;
        for (const p of world.perches) {
          if (!kinds.includes(p.kind) || p.id === bird.perch) continue;
          const d = Math.hypot(p.x - bird.x, p.z - bird.z);
          if (d < bestD && context.seesAround({ x: p.x, y: p.y, z: p.z })) {
            bestD = d;
            best = p;
          }
        }
        // None in sight and none to stay on: it watches from the ground where it is, snapping at what comes near.
        if (!best && !perch) {
          bird.speed = 0;
          if (world.clock >= bird.until) {
            bird.pose = bird.pose === 'snap' ? 'stand' : context.random() < options.dropChance ? 'snap' : 'stand';
            if (bird.pose === 'snap' && context.random() < options.catchChance) bird.eaten += 1;
            bird.until = world.clock + (bird.pose === 'snap' ? PERCH_POUNCE.grab : between(options.watch, context.random()));
          }
          return;
        }
        if (best) bird.perch = best.id;
        hunt.left = Math.round(between(options.watchesPerPerch, context.random()));
        hunt.spot = undefined;
        bird.pose = 'takeoff';
        return;
      }
      // Going to the perch (from the ground, or after a catch).
      if (bird.mode !== 'perched' && !hunt.spot) {
        if (!context.flyTo(perch, perch)) return;
        // Landed: with a catch it beats it against the perch first.
        bird.pose = hunt.carrying ? 'beat' : 'stand';
        bird.until = world.clock + (hunt.carrying ? PERCH_POUNCE.beat : between(options.watch, context.random()));
        hunt.carrying = false;
        return;
      }
      // Dropping on prey, and the grab.
      if (hunt.spot) {
        if (bird.mode === 'air') {
          if (context.flyTo(hunt.spot)) {
            bird.pose = 'snap';
            bird.until = world.clock + PERCH_POUNCE.grab;
          }
          return;
        }
        if (world.clock < bird.until) return;
        const caught = context.random() < options.catchChance;
        if (caught) bird.eaten += 1;
        hunt.spot = undefined;
        // Back up to the perch; with a catch, it beats it there.
        hunt.carrying = caught;
        context.flyTo(perch, perch);
        return;
      }
      // On the perch: beating a catch, or watching.
      bird.speed = 0;
      if (world.clock < bird.until) return;
      if (bird.pose === 'beat') {
        bird.pose = 'stand';
        bird.until = world.clock + between(options.watch, context.random());
        return;
      }
      if (context.random() < options.dropChance) {
        // Something moves below: a spot on open ground in reach of the perch, that it can see.
        for (let i = 0; i < 12; i++) {
          const a = context.random() * Math.PI * 2;
          const d = between(options.reach, context.random());
          const x = perch.x + Math.cos(a) * d;
          const z = perch.z + Math.sin(a) * d;
          if (!world.open(x, z) || world.water(x, z) > 0 || !context.sees({ x, y: world.ground?.(x, z) ?? 0, z })) continue;
          hunt.spot = { x, z };
          bird.pose = 'takeoff';
          context.flyTo(hunt.spot);
          return;
        }
      }
      hunt.left -= 1;
      bird.until = world.clock + between(options.watch, context.random());
    },
  };
}
