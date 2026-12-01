import type { Point3, Wire } from './network.js';

/**
 * A conductor hangs as a catenary y = c·cosh((x − x0)/c) between its two ends, `c` its tension over its weight per
 * metre. With the ends at different heights the lowest point x0 moves toward the lower end (or off the span).
 */

/** Where the lowest point of the curve lies, in metres of plan from the first end. */
function vertex(length: number, rise: number, c: number): number {
  return (
    length / 2 - c * Math.asinh(rise / (2 * c * Math.sinh(length / (2 * c))))
  );
}

/** The point a share `u` (0–1) of the way along a wire in plan, at the catenary's height there. */
export function wireAt(wire: Wire, u: number): Point3 {
  const { a, b, c } = wire;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const x = a.x + (b.x - a.x) * u;
  const z = a.z + (b.z - a.z) * u;
  if (length < 1e-6) return { x, y: a.y + (b.y - a.y) * u, z };
  const x0 = vertex(length, b.y - a.y, c);
  const y = a.y + c * (Math.cosh((u * length - x0) / c) - Math.cosh(x0 / c));
  return { x, y, z };
}

/** How far a level span of `length` m sags at its middle (m). */
export const sagOf = (length: number, c: number) =>
  c * (Math.cosh(length / (2 * c)) - 1);

/** A wire as `segments` + 1 points from end to end: what a renderer draws as a tube. */
export function wirePoints(wire: Wire, segments: number): Point3[] {
  const n = Math.max(1, Math.round(segments));
  return Array.from({ length: n + 1 }, (_, i) => wireAt(wire, i / n));
}
