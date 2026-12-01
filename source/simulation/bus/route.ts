// packages/simulation/src/bus/route.ts
import type { BusRoute } from './bus-driver.js';

/**
 * The road as distances (the bus's service works in metres along it): each point's distance from the first, the
 * whole length (a loop's includes the leg back to the start).
 */
export interface RouteMap {
  route: BusRoute;
  starts: readonly number[];
  length: number;
}

/** On an open road the bus stops this far (m) short of its end. */
const END_SHORT = 2;

export function mapRoute(route: BusRoute): RouteMap {
  const n = route.points.length;
  if (n < 2) throw new Error(`a bus route needs two points or more, not ${n}`);
  const starts: number[] = [];
  let run = 0;
  for (let k = 0; k < n; k += 1) {
    starts.push(run);
    const a = route.points[k];
    const b = route.points[(k + 1) % n];
    if (a && b && (route.loop || k < n - 1))
      run += Math.hypot(b.x - a.x, b.z - a.z);
  }
  if (!(run > 0)) throw new Error('a bus route needs some length');
  return { route, starts, length: run };
}

/** The leg from point k to the next (none past the end of an open road). */
function leg(map: RouteMap, k: number) {
  const n = map.route.points.length;
  const a = map.route.points[k];
  const j = map.route.loop ? (k + 1) % n : k + 1;
  const b = map.route.points[j];
  return a && b ? { a, b, start: map.starts[k] ?? 0 } : undefined;
}

/**
 * How far along the road (m) the nearest point to (x, z) lies, searching the legs about `hint` (the last answer's
 * leg), and that leg.
 */
export function alongOf(
  map: RouteMap,
  x: number,
  z: number,
  hint: number,
): { along: number; leg: number } {
  const n = map.route.points.length;
  let best = { along: 0, leg: hint, gap: Infinity };
  for (let d = -20; d <= 40; d += 1) {
    const k = map.route.loop ? (((hint + d) % n) + n) % n : hint + d;
    const l = leg(map, k);
    if (!l) continue;
    const dx = l.b.x - l.a.x;
    const dz = l.b.z - l.a.z;
    const len2 = Math.max(dx * dx + dz * dz, 1e-12);
    const s = Math.min(
      1,
      Math.max(0, ((x - l.a.x) * dx + (z - l.a.z) * dz) / len2),
    );
    const gap = Math.hypot(l.a.x + dx * s - x, l.a.z + dz * s - z);
    if (gap < best.gap)
      best = { along: l.start + s * Math.sqrt(len2), leg: k, gap };
  }
  return { along: best.along, leg: best.leg };
}

/** The point `along` metres from the start (wrapped on a loop), and the road's heading there (0 along +x, + toward −z). */
export function pointAt(
  map: RouteMap,
  along: number,
): { x: number; z: number; heading: number } {
  const n = map.route.points.length;
  const s = map.route.loop
    ? ((along % map.length) + map.length) % map.length
    : Math.min(Math.max(along, 0), map.length);
  let k = 0;
  while (k < n - 1 && (map.starts[k + 1] ?? Infinity) <= s) k += 1;
  const l = leg(map, k) ?? leg(map, Math.max(0, k - 1));
  if (!l) return { x: 0, z: 0, heading: 0 };
  const len = Math.hypot(l.b.x - l.a.x, l.b.z - l.a.z) || 1;
  const t = Math.min(1, (s - l.start) / len);
  return {
    x: l.a.x + (l.b.x - l.a.x) * t,
    z: l.a.z + (l.b.z - l.a.z) * t,
    heading: Math.atan2(-(l.b.z - l.a.z), l.b.x - l.a.x),
  };
}

/** How far (m) `to` lies ahead of `from` along the road: round the loop on a loop, negative behind on an open road. */
export function aheadOf(map: RouteMap, from: number, to: number): number {
  const d = to - from;
  return map.route.loop ? ((d % map.length) + map.length) % map.length : d;
}

/**
 * How far (m) `to` lies ahead of `from`, signed: negative behind. On a loop the nearer way round (within half its
 * length either way); on an open road plainly.
 */
export function offsetOf(map: RouteMap, from: number, to: number): number {
  const d = to - from;
  if (!map.route.loop) return d;
  const half = map.length / 2;
  return ((((d + half) % map.length) + map.length) % map.length) - half;
}

/** Where (m along) the bus's middle stops at the end of an open road; a loop has none. */
export const roadEnd = (map: RouteMap): number | undefined =>
  map.route.loop ? undefined : map.length - END_SHORT;
