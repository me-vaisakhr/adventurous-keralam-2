import { clamp } from './units.js';

/** A box on the ground plane (m). */
export interface GroundBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Obstacle {
  obstacleId?: string;
  /** Namespaced, stable contact key supplied by the live scenery adapter. */
  contactKey?: string;
  owner?: string;
  minY?: number;
  maxY?: number;
  /** What it is; `vehicle` another vehicle met in the contact world (contact/world.ts), where it stood. */
  kind: 'wall' | 'tree' | 'person' | 'post' | 'ditch' | 'edge' | 'vehicle';
  /** A circle (x, z, radius) or a box (minX..maxZ). */
  x?: number;
  z?: number;
  radius?: number;
  box?: GroundBox;
}

/** Whether a circle of a vehicle overlaps an obstacle: the way out of it and how deep it is in. */
export function touching(
  circle: { x: number; z: number; r: number },
  obstacle: Obstacle,
): { nx: number; nz: number; depth: number } | undefined {
  if (obstacle.box) {
    const { minX, maxX, minZ, maxZ } = obstacle.box;
    const px = clamp(circle.x, minX, maxX);
    const pz = clamp(circle.z, minZ, maxZ);
    const d = Math.hypot(circle.x - px, circle.z - pz);
    if (d >= circle.r) return undefined;
    if (d < 1e-9) {
      const faces=[{distance:circle.x-minX,nx:-1,nz:0},{distance:maxX-circle.x,nx:1,nz:0},{distance:circle.z-minZ,nx:0,nz:-1},{distance:maxZ-circle.z,nx:0,nz:1}];
      const face=faces.reduce((a,b)=>a.distance<=b.distance?a:b);
      return {nx:face.nx,nz:face.nz,depth:circle.r+Math.max(0,face.distance)};
    }
    return {
      nx: (circle.x - px) / d,
      nz: (circle.z - pz) / d,
      depth: circle.r - d,
    };
  }
  if (obstacle.x === undefined || obstacle.z === undefined) return undefined;
  const d = Math.hypot(circle.x - obstacle.x, circle.z - obstacle.z);
  const reach = circle.r + (obstacle.radius ?? 0.2);
  if (d >= reach) return undefined;
  if (d < 1e-9) return {nx:1,nz:0,depth:reach};
  return {
    nx: (circle.x - obstacle.x) / d,
    nz: (circle.z - obstacle.z) / d,
    depth: reach - d,
  };
}
