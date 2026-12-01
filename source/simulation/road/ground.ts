import type { TyreGround } from '../tyre.js';
import {
  BREAKER,
  BRIDGE,
  BUS_STOP,
  JUNCTION,
  SHOULDER_FALL,
  VERGE,
  VERGE_BLEND,
} from './kinds.js';
import {
  cellAt,
  middleAt,
  nearestOnRoads,
  type BuiltRoad,
  type RoadNetwork,
} from './network.js';
import { culvertRise } from './structures.js';

/**
 * The ground a network makes: the height, tyre ground and wetness under any point, as every vehicle reads them
 * (`heightAt`, `groundAt`, `wetAt`). Where roads overlap (near a junction) the carriageway wins over a shoulder, a
 * shoulder over a verge, then the nearer road; a junction's patch is level and paved. Nothing here allocates.
 */

/** What lies under a point: 3 carriageway (or a bridge deck), 2 shoulder (or a kerb), 1 verge, 0 the land. */
export type Zone = 0 | 1 | 2 | 3;

export interface GroundSample {
  zone: Zone;
  height: number;
  ground: TyreGround;
  wet: number;
  /** The road (index; −1 none), its `s` and `across`, the junction node (−1 none), the feature named there. */
  road: number;
  s: number;
  across: number;
  node: number;
  feature: string;
}

export const newSample = (): GroundSample => ({
  zone: 0,
  height: 0,
  ground: VERGE,
  wet: 0,
  road: -1,
  s: 0,
  across: 0,
  node: -1,
  feature: '',
});

const smoothstep = (low: number, high: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** The camber eased out near a junction at either end. */
function camberShare(network: RoadNetwork, road: BuiltRoad, s: number): number {
  let share = 1;
  const a = network.nodes[road.from];
  const b = network.nodes[road.to];
  if (a?.junction)
    share = Math.min(share, smoothstep(a.radius, a.radius + JUNCTION.fade, s));
  if (b?.junction)
    share = Math.min(
      share,
      smoothstep(b.radius, b.radius + JUNCTION.fade, road.length - s),
    );
  return share;
}

/** A hump `length` m long and `height` m high centred at `at`, at `s`. */
const hump = (at: number, length: number, height: number, s: number) => {
  const u = (s - at) / length;
  if (Math.abs(u) >= 0.5) return 0;
  const c = Math.cos(Math.PI * u);
  return height * c * c;
};

/**
 * One road's ground at (s, across, beyond) into `out` (its zone 0 when the point is past its reach). `scratch` for
 * features' names. Pure on its inputs.
 */
function sampleRoad(
  network: RoadNetwork,
  r: number,
  s: number,
  across: number,
  beyond: number,
  x: number,
  z: number,
  out: GroundSample,
): void {
  const road = network.roads[r];
  out.zone = 0;
  if (!road) return;
  const { section } = road;
  const lateral = beyond > 0 ? Math.hypot(across, beyond) : Math.abs(across);
  const right = across >= 0;
  let half = section.width / 2;
  let drop = section.shoulder.drop;
  let shoulderGround = section.shoulder.surface;
  let feature = '';
  let lift = 0;
  let onBridge = false;
  let bay = false;
  let pothole = 0;
  let breaker = 0;
  for (const f of road.features) {
    switch (f.kind) {
      case 'broken-edge':
        if (s >= f.from && s <= f.to && right === (f.side === 'right')) {
          const ease = Math.min(1, (s - f.from) / 2, (f.to - s) / 2);
          half -= f.bite * ease;
          drop = Math.max(drop, f.drop * ease);
          if (lateral < section.width / 2 + section.shoulder.width)
            feature = 'broken edge';
        }
        break;
      case 'bridge':
        if (s >= f.from && s <= f.to) {
          onBridge = true;
          feature = 'bridge';
        }
        break;
      case 'culvert': {
        const rise = culvertRise(f.s, s);
        if (rise > 0) {
          lift += rise;
          feature = 'culvert';
        }
        break;
      }
      case 'breaker': {
        const h = hump(f.s, BREAKER.length, BREAKER.height, s);
        if (h > 0) breaker += h;
        if (Math.abs(s - f.s) < 5) feature = 'speed breaker';
        break;
      }
      case 'pothole': {
        const d = Math.hypot(s - f.s, across - f.across);
        if (d < f.radius) {
          pothole = Math.max(
            pothole,
            f.depth * Math.min(1, (f.radius - d) / (0.2 * f.radius)),
          );
          feature = 'pothole';
        }
        break;
      }
      case 'bus-stop':
        if (Math.abs(s - f.s) <= BUS_STOP.bay / 2) {
          if (right === (f.side === 'right')) bay = true;
          feature = 'bus stop';
        }
        break;
    }
  }
  if (bay) {
    drop = 0;
    shoulderGround = 'tar';
  }
  const base = middleAt(network, road, s) + lift;
  out.road = r;
  out.s = s;
  out.across = across;
  out.feature = feature;
  out.wet = 0;

  if (onBridge) {
    // The deck, its kerbs and parapets; beyond them the land (the channel under it).
    if (lateral <= half) {
      out.zone = 3;
      out.height = base;
      out.ground = 'tar';
    } else if (lateral <= half + BRIDGE.kerb.width + BRIDGE.parapet.width) {
      out.zone = 2;
      out.height = base + BRIDGE.kerb.height;
      out.ground = 'tar';
    }
    return;
  }

  const camber = section.camber * camberShare(network, road, s);
  if (lateral <= half) {
    let h = base + camber * (section.width / 2 - lateral) + breaker - pothole;
    const ruts = section.ruts;
    if (ruts.depth > 0) {
      const off = Math.abs(lateral - ruts.offset);
      if (off < ruts.width / 2) {
        const c = Math.cos((Math.PI * off) / ruts.width);
        h -= ruts.depth * c * c;
        out.wet = 0.6 * c * c;
      }
    }
    out.zone = 3;
    out.height = h;
    out.ground =
      pothole > 0 && section.surface === 'tar' ? 'laterite' : section.surface;
    return;
  }
  // The carriageway's edge, then the shoulder falling away outward.
  const edge = base + camber * (section.width / 2 - half);
  const outer = half + section.shoulder.width;
  if (lateral <= outer) {
    out.zone = 2;
    out.height = edge - drop - (lateral - half) * SHOULDER_FALL + breaker;
    out.ground = shoulderGround;
    return;
  }
  if (lateral <= outer + VERGE_BLEND) {
    const rim = edge - drop - section.shoulder.width * SHOULDER_FALL;
    const t = smoothstep(outer, outer + VERGE_BLEND, lateral);
    out.zone = 1;
    out.height = rim + (network.land(x, z) - rim) * t;
    out.ground = VERGE;
    out.feature = '';
  }
}

const scratch = newSample();

/** The ground under (x, z), written into `out` (and returned). */
export function sampleGround(
  network: RoadNetwork,
  x: number,
  z: number,
  out: GroundSample = newSample(),
): GroundSample {
  out.zone = 0;
  out.height = network.land(x, z);
  out.ground = VERGE;
  out.wet = 0;
  out.road = -1;
  out.s = 0;
  out.across = 0;
  out.node = -1;
  out.feature = '';
  // A junction's patch: level, paved as its first major road (or its first road); eased into the land beyond.
  const cell = cellAt(network, x, z);
  const jEnd = cell < 0 ? 0 : (network.junctionStart[cell + 1] ?? 0);
  for (
    let j = cell < 0 ? 0 : (network.junctionStart[cell] ?? 0);
    j < jEnd;
    j += 1
  ) {
    const k = network.junctionIn[j] ?? -1;
    const node = network.nodes[k];
    if (!node?.junction) continue;
    const d = Math.hypot(x - node.x, z - node.z);
    if (d > node.radius + VERGE_BLEND) continue;
    const paving =
      network.roads[node.major[0] ?? node.roads[0] ?? -1]?.section.surface ??
      'tar';
    if (d <= node.radius) {
      out.zone = 3;
      out.height = node.height;
      out.ground = paving;
      out.node = k;
      return out;
    }
    const t = smoothstep(node.radius, node.radius + VERGE_BLEND, d);
    out.zone = 1;
    out.height = node.height + (network.land(x, z) - node.height) * t;
    out.node = k;
  }
  const count = nearestOnRoads(network, x, z);
  if (count === 0) return out;
  let best: Zone = out.zone;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let q = 0; q < count; q += 1) {
    const r = network.nearRoads[q] ?? -1;
    const hit = network.near[r];
    if (!hit || !Number.isFinite(hit.distance)) continue;
    sampleRoad(network, r, hit.s, hit.across, hit.beyond, x, z, scratch);
    if (scratch.zone === 0) continue;
    if (
      scratch.zone > best ||
      (scratch.zone === best && hit.distance < bestDistance)
    ) {
      best = scratch.zone;
      bestDistance = hit.distance;
      out.zone = scratch.zone;
      out.height = scratch.height;
      out.ground = scratch.ground;
      out.wet = scratch.wet;
      out.road = scratch.road;
      out.s = scratch.s;
      out.across = scratch.across;
      out.feature = scratch.feature;
      out.node = -1;
    }
  }
  return out;
}

const shared = newSample();

/** The ground's height under (x, z) (m). */
export const heightAt = (network: RoadNetwork, x: number, z: number): number =>
  sampleGround(network, x, z, shared).height;

/** The tyre ground under (x, z). */
export const groundAt = (
  network: RoadNetwork,
  x: number,
  z: number,
): TyreGround => sampleGround(network, x, z, shared).ground;

/** Wet whatever the weather (water held in the mud lane's ruts) 0–1. */
export const wetAt = (network: RoadNetwork, x: number, z: number): number =>
  sampleGround(network, x, z, shared).wet;

/** Words for the place under (x, z), for readouts: the junction, or the road and what is there. */
export function placeAt(network: RoadNetwork, x: number, z: number): string {
  const sample = sampleGround(network, x, z, shared);
  if (sample.node >= 0 && sample.zone === 3)
    return network.nodes[sample.node]?.name ?? 'junction';
  const road = network.roads[sample.road];
  if (!road || sample.zone < 2) return 'off the road';
  const where = sample.zone === 2 ? `${road.name}, shoulder` : road.name;
  return sample.feature ? `${where}: ${sample.feature}` : where;
}
