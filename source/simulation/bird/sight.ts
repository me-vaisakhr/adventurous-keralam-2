/**
 * What a bird can see: its eyes at its head, its field of view (an egret's eyes on the sides of its head see nearly
 * all round, with a blind spot behind), and the line from its eyes to a thing through what is between: a wall or a
 * trunk hides what is behind it below its top, leaves let part of it through.
 */

import type { Bird, BirdObject, BirdSpec } from './types.js';

export interface Eye {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export const SIGHT = {
  /** Eye height above the hip, as a share of the bird's length. */
  head: 0.35,
  /** Nearer than this it is felt or glimpsed whatever way it faces (m). */
  near: 0.5,
} as const;

export function eyeOf(bird: Bird, spec: BirdSpec): Eye {
  const y = bird.mode === 'air' ? bird.y : bird.y + spec.body.legLength + SIGHT.head * spec.body.length;
  return { x: bird.x, y, z: bird.z, heading: bird.heading };
}

export function inView(eye: Eye, fov: number, x: number, z: number): boolean {
  const dx = x - eye.x;
  const dz = z - eye.z;
  if (Math.hypot(dx, dz) < SIGHT.near) return true;
  const bearing = Math.atan2(-dz, dx);
  const off = Math.atan2(Math.sin(bearing - eye.heading), Math.cos(bearing - eye.heading));
  return Math.abs(off) <= fov / 2;
}

type Point = { x: number; y: number; z: number };

/** How much of `to` is seen from `from` (0–1) through `objects`, skipping the one named `ignore`. */
export function visibility(from: Point, to: Point, objects: readonly BirdObject[], ignore?: string): number {
  let through = 1;
  for (const object of objects) {
    if (object.id === ignore || object.opacity <= 0) continue;
    const t = crossing(from, to, object);
    if (t === undefined) continue;
    const y = from.y + (to.y - from.y) * t;
    if (y < object.bottom || y > object.top) continue;
    through *= 1 - object.opacity;
    if (through <= 0) return 0;
  }
  return through;
}

/**
 * Where (0–1 along it) the line from `from` to `to` is inside the object's footprint (the middle of its stretch
 * inside), or undefined if it misses. Points inside the footprint at either end count as missing it (a bird in a bush
 * sees out).
 */
export function crossing(from: Point, to: Point, object: BirdObject): number | undefined {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  let t0 = 0;
  let t1 = 1;
  if ('radius' in object.shape) {
    const fx = from.x - object.x;
    const fz = from.z - object.z;
    const a = dx * dx + dz * dz;
    const b = 2 * (fx * dx + fz * dz);
    const c = fx * fx + fz * fz - object.shape.radius ** 2;
    const disc = b * b - 4 * a * c;
    if (a === 0 || disc <= 0) return undefined;
    const root = Math.sqrt(disc);
    t0 = Math.max(0, (-b - root) / (2 * a));
    t1 = Math.min(1, (-b + root) / (2 * a));
  } else {
    // Liang–Barsky against the box.
    const { halfX, halfZ } = object.shape;
    const edges: [number, number][] = [
      [-dx, from.x - (object.x - halfX)],
      [dx, object.x + halfX - from.x],
      [-dz, from.z - (object.z - halfZ)],
      [dz, object.z + halfZ - from.z],
    ];
    for (const [p, q] of edges) {
      if (p === 0) {
        if (q < 0) return undefined;
        continue;
      }
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
    }
  }
  if (t0 >= t1 || t0 <= 0 || t1 >= 1) return undefined;
  return (t0 + t1) / 2;
}
