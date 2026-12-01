/**
 * The common kingfisher's way of feeding (the plunge-dive): it sits low on a twig, a branch or a post over open water,
 * watching; when it sees a fish it drops head first, sometimes after hovering over the spot a moment, plunges in with
 * its wings swept back, is under for a fraction of a second, and comes up with the fish (or without), flies back to
 * the perch, beats the fish on it and swallows it head first. After a few watches it moves to another perch over the
 * water. With no perch over water it hunts from the bank's edge.
 */

import type { BirdAddon, BirdPerch, BirdSpot, ForageContext } from '../types.js';

export interface PlungeDiveOptions {
  /** How long it watches from the perch at a time (s). */
  watch: readonly [number, number];
  /** The chance, each watch, that it sees a fish and dives; the chance it hovers first; the chance it takes the fish. */
  diveChance: number;
  hoverChance: number;
  catchChance: number;
  /** How far out from the perch it dives (m); the water's least depth it dives into (m). */
  reach: readonly [number, number];
  depth: number;
  /** Watches from one perch before it moves on. */
  watchesPerPerch: readonly [number, number];
}

export const PLUNGE_DIVE = {
  /** How far it looks for a perch over water (m), and how near open water must be to the perch (m). */
  sight: 30,
  overWater: 3,
  /** The plunge's speed (m/s), how far under the surface it goes (m), and how long it is under (s). */
  speed: 7,
  under: 0.15,
  underSeconds: 0.5,
  /** Its hover: how high over the water (m) and for how long (s). */
  hoverHeight: 1.2,
  hoverSeconds: [1, 2.5] as const,
  /** Beating the fish on the perch (s). */
  beat: 3,
  /** A fish within this of where it went in can be taken (m). */
  takes: 0.4,
} as const;

/** Whether there is open water deep enough to dive within `within` m of (x, z). */
function waterNear(context: ForageContext, x: number, z: number, within: number, depth: number): boolean {
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    for (const d of [within * 0.4, within]) if (context.world.water(x + Math.cos(a) * d, z + Math.sin(a) * d) >= depth) return true;
  }
  return context.world.water(x, z) >= depth;
}

export function plungeDive(options: PlungeDiveOptions): BirdAddon {
  const between = (range: readonly [number, number], r: number) => range[0] + (range[1] - range[0]) * r;
  return {
    id: 'plunge-dive',
    forage(context: ForageContext) {
      const { bird, spec, world, dt } = context;
      const hunt = (bird.hunt ??= { left: 0 });
      const perch = world.perches.find((p) => p.id === bird.perch);

      // Under way to a fish: hovering over it, plunging, under the water, then up.
      if (hunt.spot) {
        // The water's surface (its depth over the ground there).
        const surface = (world.ground?.(hunt.spot.x, hunt.spot.z) ?? 0) + world.water(hunt.spot.x, hunt.spot.z);
        if (bird.pose === 'hover') {
          // Held over the spot on fast wings, then the plunge.
          bird.x = hunt.spot.x;
          bird.z = hunt.spot.z;
          bird.y = surface + PLUNGE_DIVE.hoverHeight;
          bird.speed = 0;
          bird.phase = (bird.phase + spec.flight.wingbeatHz * 1.6 * dt) % 1;
          if (world.clock >= bird.until) bird.pose = 'dive';
          return;
        }
        if (bird.pose === 'dive' && world.clock < bird.until) return;
        if (bird.pose === 'dive' || bird.pose === 'takeoff' || bird.mode !== 'air' || bird.y > surface - PLUNGE_DIVE.under + 1e-3) {
          // The plunge: straight at the spot, head first, to just under the surface.
          const floor = world.ground?.(hunt.spot.x, hunt.spot.z) ?? 0;
          const to = { x: hunt.spot.x, y: Math.max(floor, surface - PLUNGE_DIVE.under), z: hunt.spot.z };
          const dx = to.x - bird.x;
          const dy = to.y - bird.y;
          const dz = to.z - bird.z;
          const left = Math.hypot(dx, dy, dz);
          bird.mode = 'air';
          bird.pose = 'dive';
          bird.heading = Math.hypot(dx, dz) > 0.05 ? Math.atan2(-dz, dx) : bird.heading;
          const step = Math.min(left, PLUNGE_DIVE.speed * dt);
          if (left > 1e-3) {
            bird.x += (dx / left) * step;
            bird.y += (dy / left) * step;
            bird.z += (dz / left) * step;
            bird.speed = PLUNGE_DIVE.speed;
          }
          if (left - step > 1e-3) return;
          // Under: a moment, and the fish taken or not.
          bird.speed = 0;
          bird.until = world.clock + PLUNGE_DIVE.underSeconds;
          // Real fish (when the world has them): only one still there can be taken.
          hunt.carrying =
            context.random() < options.catchChance && (world.fish?.take(hunt.spot.x, hunt.spot.z, PLUNGE_DIVE.takes) ?? true);
          if (hunt.carrying) bird.eaten += 1;
          hunt.spot = { x: hunt.spot.x, z: hunt.spot.z };
          bird.pose = 'dive';
          // Mark it under: below the surface, the next steps wait out `until`, then it comes up.
          hunt.left -= 1;
          hunt.spot = undefined;
          bird.pose = 'takeoff';
          return;
        }
        return;
      }

      // A perch over the water, when it has none or is done with this one.
      if (!perch || hunt.left <= 0) {
        let best: BirdPerch | undefined;
        let bestD: number = PLUNGE_DIVE.sight;
        for (const p of world.perches) {
          if (p.kind === 'roost' || p.kind === 'cattleBack' || !spec.perch.on.includes(p.kind) || p.id === bird.perch) continue;
          const d = Math.hypot(p.x - bird.x, p.z - bird.z);
          if (d >= bestD || !waterNear(context, p.x, p.z, PLUNGE_DIVE.overWater, options.depth)) continue;
          if (!context.seesAround({ x: p.x, y: p.y, z: p.z })) continue;
          bestD = d;
          best = p;
        }
        if (best) bird.perch = best.id;
        hunt.left = Math.round(between(options.watchesPerPerch, context.random()));
        if (!best && !perch) {
          // None over water: it waits where it is.
          bird.speed = 0;
          bird.pose = 'stand';
          return;
        }
      }
      const at = world.perches.find((p) => p.id === bird.perch);
      if (!at) return;
      // Up out of the water, or across from elsewhere, to the perch; with a fish it beats it there.
      if (bird.mode !== 'perched') {
        if (world.clock < bird.until) return;
        if (!context.flyTo(at, at)) return;
        bird.pose = hunt.carrying ? 'beat' : 'stand';
        bird.until = world.clock + (hunt.carrying ? PLUNGE_DIVE.beat : between(options.watch, context.random()));
        hunt.carrying = false;
        return;
      }
      // On the perch: beating a fish, or watching the water.
      bird.speed = 0;
      if (world.clock < bird.until) return;
      if (bird.pose === 'beat') {
        bird.pose = 'stand';
        bird.until = world.clock + between(options.watch, context.random());
        return;
      }
      if (context.random() < options.diveChance) {
        const spot = fishAt(context, at, options);
        if (spot) {
          hunt.spot = spot;
          if (context.random() < options.hoverChance) {
            bird.pose = 'hover';
            bird.mode = 'air';
            bird.until = world.clock + between(PLUNGE_DIVE.hoverSeconds, context.random());
          } else bird.pose = 'dive';
          return;
        }
      }
      hunt.left -= 1;
      bird.until = world.clock + between(options.watch, context.random());
    },
  };
}

/** A spot of deep enough open water within reach of the perch, that it can see. */
function fishAt(context: ForageContext, perch: BirdPerch, options: PlungeDiveOptions): BirdSpot | undefined {
  const fish = context.world.fish;
  if (fish) {
    // A real fish near the surface, within its reach and in sight.
    const seen = fish.near(perch.x, perch.z, options.reach[1], PLUNGE_DIVE.under * 2);
    if (!seen || Math.hypot(seen.x - perch.x, seen.z - perch.z) < options.reach[0]) return undefined;
    const y = (context.world.ground?.(seen.x, seen.z) ?? 0) + context.world.water(seen.x, seen.z);
    return context.sees({ x: seen.x, y, z: seen.z }) ? seen : undefined;
  }
  for (let i = 0; i < 16; i++) {
    const a = context.random() * Math.PI * 2;
    const d = options.reach[0] + (options.reach[1] - options.reach[0]) * context.random();
    const x = perch.x + Math.cos(a) * d;
    const z = perch.z + Math.sin(a) * d;
    if (context.world.water(x, z) < options.depth || !context.sees({ x, y: context.world.ground?.(x, z) ?? 0, z })) continue;
    return { x, z };
  }
  return undefined;
}
