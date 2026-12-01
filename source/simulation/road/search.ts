import type { RoadNetwork } from './network.js';
import type { Leg } from './route.js';

/**
 * The shortest way between two nodes over a network's roads (Dijkstra; a road's cost is its length, either way along
 * it: the kit has no one-way roads). Ties within a millimetre go to the node settled first (the lower index), so the
 * same network always gives the same legs.
 */

export interface SearchOptions {
  /** Roads (indices) it must keep off: a jeep-only trail, say. */
  avoid?: (road: number) => boolean;
}

const TIE = 1e-3;

/** The legs from `from` to `to` (node indices): none when they are the same node, `undefined` when unreachable. */
export function findLegs(
  network: RoadNetwork,
  from: number,
  to: number,
  options: SearchOptions = {},
): Leg[] | undefined {
  const n = network.nodes.length;
  if (!network.nodes[from] || !network.nodes[to]) return undefined;
  if (from === to) return [];
  const dist = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const done = new Uint8Array(n);
  /** The road (index) each node was reached by. */
  const via = new Int32Array(n).fill(-1);
  dist[from] = 0;
  for (;;) {
    let k = -1;
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < n; i += 1) {
      const d = dist[i] ?? Number.POSITIVE_INFINITY;
      if (!done[i] && d < best - TIE) {
        best = d;
        k = i;
      }
    }
    if (k < 0) return undefined;
    if (k === to) break;
    done[k] = 1;
    for (const r of network.nodes[k]?.roads ?? []) {
      const road = network.roads[r];
      if (!road || road.from === road.to || options.avoid?.(r)) continue;
      const other = road.from === k ? road.to : road.from;
      const d = best + road.length;
      if (!done[other] && d < (dist[other] ?? 0) - TIE) {
        dist[other] = d;
        via[other] = r;
      }
    }
  }
  const legs: Leg[] = [];
  for (let k = to; k !== from; ) {
    const road = network.roads[via[k] ?? -1];
    if (!road) return undefined;
    const dir = road.to === k ? 1 : -1;
    legs.push({ road: road.id, dir });
    k = dir === 1 ? road.from : road.to;
  }
  return legs.reverse();
}

/** The node (index) nearest (x, z), among those `allow` lets through; −1 when there is none. */
export function nearestNode(
  network: RoadNetwork,
  x: number,
  z: number,
  allow?: (node: number) => boolean,
): number {
  let best = -1;
  let gap = Number.POSITIVE_INFINITY;
  network.nodes.forEach((node, k) => {
    if (allow && !allow(k)) return;
    const d = Math.hypot(node.x - x, node.z - z);
    if (d < gap) {
      gap = d;
      best = k;
    }
  });
  return best;
}
