/**
 * Room for every bird: never inside a wall, a trunk, a rock, a cow, a dog or a person (each has a footprint and a
 * height; a bird above it is clear of it), never deeper in water than its legs, and never on top of another bird —
 * flockmates closer than a body length on the ground, or 0.6 m in the air, are eased apart.
 */

import type { Bird, BirdSpec, BirdWorld } from './types.js';

export const SPACE = {
  /** A bird's footprint radius, as a share of its length. */
  body: 0.25,
  /** How close two birds come in the air (m). */
  air: 0.6,
  /** Ground birds keep this share of the larger one's length apart. */
  ground: 1,
} as const;

export const bodyRadius = (spec: BirdSpec) => spec.body.length * SPACE.body;

export function insideSomething(x: number, y: number, z: number, r: number, world: BirdWorld): boolean {
  for (const object of world.objects) {
    if (y < object.bottom || y >= object.top) continue;
    if ('radius' in object.shape) {
      if (Math.hypot(x - object.x, z - object.z) < object.shape.radius + r) return true;
    } else if (Math.abs(x - object.x) < object.shape.halfX + r && Math.abs(z - object.z) < object.shape.halfZ + r) return true;
  }
  for (const body of [...world.grazers, ...world.threats])
    if (y < body.height && Math.hypot(x - body.x, z - body.z) < body.radius + r) return true;
  return false;
}

/** Where this bird may walk: the world's ground, shallow enough water, and nothing it would be inside. */
export function groundOpen(spec: BirdSpec, world: BirdWorld): (x: number, z: number) => boolean {
  const r = bodyRadius(spec);
  return (x, z) =>
    world.open(x, z) && world.water(x, z) <= spec.ground.wades && !insideSomething(x, 0.05, z, r, world);
}

export function separate(birds: readonly Bird[], specs: ReadonlyMap<string, BirdSpec>, world: BirdWorld): void {
  for (let i = 0; i < birds.length; i++) {
    const a = birds[i];
    const sa = a && specs.get(a.species);
    if (!a || !sa || a.mode === 'perched') continue;
    for (let j = i + 1; j < birds.length; j++) {
      const b = birds[j];
      const sb = b && specs.get(b.species);
      if (!b || !sb || b.mode === 'perched' || (a.mode === 'air') !== (b.mode === 'air')) continue;
      const air = a.mode === 'air';
      const keep = air ? SPACE.air : Math.max(sa.body.length, sb.body.length) * SPACE.ground;
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      const dy = air ? b.y - a.y : 0;
      const d = Math.hypot(dx, dy, dz);
      if (d >= keep) continue;
      if (Math.hypot(dx, dz) < 1e-6) {
        // On one spot: apart along a line from their seeds, so it is the same every run.
        const angle = ((a.seed ^ b.seed) >>> 0) / 4294967296 * Math.PI * 2;
        dx = Math.cos(angle);
        dz = Math.sin(angle);
      }
      const flat = Math.hypot(dx, dz);
      const push = (keep - d) / 2;
      const ux = dx / flat;
      const uz = dz / flat;
      moveIfClear(a, -ux * push, -uz * push, sa, world);
      moveIfClear(b, ux * push, uz * push, sb, world);
    }
  }
}

function moveIfClear(bird: Bird, dx: number, dz: number, spec: BirdSpec, world: BirdWorld): void {
  const x = bird.x + dx;
  const z = bird.z + dz;
  const y = bird.mode === 'air' ? bird.y : 0.05;
  if (!world.open(x, z) || insideSomething(x, y, z, bodyRadius(spec), world)) return;
  bird.x = x;
  bird.z = z;
}
