import {
  BRIDGE,
  JUNCTION,
  ROAD_KINDS,
  VERGE_BLEND,
  type Along,
  type CrossSection,
  type RoadFeature,
  type RoadKind,
} from './kinds.js';

/**
 * A road network laid out by configuration: nodes (ends, bends' joins, junctions) and the roads between them, each a
 * smooth centreline through its nodes and `via` points with a kind's cross-section and features along it. Built once
 * into flat typed arrays and a spatial index, so the ground under any point is found without allocating.
 *
 * Headings follow the vehicles' convention: the way ahead along a road is (dx, dz); its right hand is (−dz, dx), so
 * `across` is + to the right of the road's own direction (from its `from` node to its `to` node).
 */

export interface RoadNodeConfig {
  id: string;
  x: number;
  z: number;
  /** The node's height (m); a road's middle runs straight between its two nodes' heights. */
  height: number;
  /** A junction's name (the kavala), for readouts. */
  name?: string;
  /** At a junction, the through roads: the rest give way to them. None given: all equal (give way to the right). */
  major?: readonly string[];
}

export interface RoadConfig {
  id: string;
  name: string;
  kind: RoadKind;
  from: string;
  to: string;
  /** Points the centreline passes through between its nodes (a Catmull–Rom through all of them). */
  via?: readonly { x: number; z: number }[];
  /** The kind's cross-section changed for this road. */
  section?: Partial<CrossSection>;
  features?: readonly RoadFeature[];
}

export interface RoadNetworkConfig {
  nodes: readonly RoadNodeConfig[];
  roads: readonly RoadConfig[];
  /** The land away from the roads (m); flat at 0 if left out. */
  land?: (x: number, z: number) => number;
}

/** A feature with its places resolved to metres along its road. */
export type PlacedFeature =
  | { kind: 'breaker'; s: number }
  | {
      kind: 'pothole';
      s: number;
      across: number;
      radius: number;
      depth: number;
    }
  | {
      kind: 'broken-edge';
      from: number;
      to: number;
      side: 'left' | 'right';
      bite: number;
      drop: number;
    }
  | { kind: 'culvert'; s: number }
  | { kind: 'bridge'; from: number; to: number }
  | { kind: 'bus-stop'; s: number; side: 'left' | 'right' };

export interface BuiltRoad {
  id: string;
  name: string;
  kind: RoadKind;
  section: CrossSection;
  /** Its nodes (indices into the network's nodes). */
  from: number;
  to: number;
  /** The centreline every `SAMPLE` m: position, unit direction, distance along, the middle's height. */
  x: Float64Array;
  z: Float64Array;
  dx: Float64Array;
  dz: Float64Array;
  s: Float64Array;
  h: Float64Array;
  length: number;
  features: readonly PlacedFeature[];
  /** How far from its middle (m) the road reaches the land: carriageway, shoulder (or a bridge's parapet), verge. */
  reach: number;
}

export interface BuiltNode {
  id: string;
  name: string;
  x: number;
  z: number;
  height: number;
  /** The roads meeting here (indices). */
  roads: readonly number[];
  /** Three roads or more: a junction with a level paved patch of `radius` m. */
  junction: boolean;
  radius: number;
  /** The through roads (indices); empty: all equal. */
  major: readonly number[];
}

/** Where a point is on one road: how far along, to which side (+ right), how far off its middle, how far past an end. */
export interface RoadHit {
  road: number;
  s: number;
  across: number;
  /** Distance from the centreline (m), past an end counted round it. */
  distance: number;
  /** How far past the road's nearer end the point lies (m; 0 alongside it). */
  beyond: number;
}

export const newHit = (): RoadHit => ({
  road: -1,
  s: 0,
  across: 0,
  distance: Number.POSITIVE_INFINITY,
  beyond: 0,
});

export interface RoadNetwork {
  nodes: readonly BuiltNode[];
  roads: readonly BuiltRoad[];
  land: (x: number, z: number) => number;
  /** The spatial index: square cells of `cell` m over the network's box. */
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  cell: number;
  columns: number;
  rows: number;
  /**
   * Each cell's runs: for every road whose reach comes into the cell, each stretch of its segments that does (their
   * first and last segment). `runStart` gives each cell's runs (one more than the cells: the last is the end).
   */
  runStart: Int32Array;
  runRoad: Int32Array;
  runFrom: Int32Array;
  runTo: Int32Array;
  /** Each cell's junctions: the nodes whose patch (and its ease into the land) comes into the cell. */
  junctionStart: Int32Array;
  junctionIn: Int32Array;
  /** The roads the last `nearestOnRoads` found near (the first `nearCount` entries). */
  nearRoads: Int32Array;
  nearCount: number;
  /** Per-road scratch of the last `nearestOnRoads` lookup. */
  near: RoadHit[];
}

export class RoadError extends Error {
  override name = 'RoadError';
}

/** The centreline's spacing (m). */
export const SAMPLE = 0.5;
const CELL = 8;
const SHORTEST = 5;
/** A feature placed by a point must lie this close to its road (m). */
const PLACE_REACH = 10;

const sectionOf = (config: RoadConfig): CrossSection => ({
  ...ROAD_KINDS[config.kind],
  ...config.section,
});

/** A smooth line through `points` (uniform Catmull–Rom, ends doubled), finely as a polyline. */
function smoothLine(
  points: readonly { x: number; z: number }[],
): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  const n = points.length;
  const at = (i: number) =>
    points[Math.max(0, Math.min(n - 1, i))] ?? { x: 0, z: 0 };
  for (let i = 0; i + 1 < n; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const span = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const steps = Math.max(8, Math.ceil(span / 0.1));
    for (let k = 0; k < steps; k += 1) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b +
          (-a + c) * t +
          (2 * a - 5 * b + 4 * c - d) * t2 +
          (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  out.push(at(n - 1));
  return out;
}

/** The fine polyline resampled every `SAMPLE` m by length (its last sample on its end). */
function resample(fine: readonly { x: number; z: number }[]) {
  const xs: number[] = [];
  const zs: number[] = [];
  const ss: number[] = [];
  let run = 0;
  let next = 0;
  for (let i = 0; i + 1 < fine.length; i += 1) {
    const a = fine[i];
    const b = fine[i + 1];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    while (next <= run + len && len > 0) {
      const t = (next - run) / len;
      xs.push(a.x + (b.x - a.x) * t);
      zs.push(a.z + (b.z - a.z) * t);
      ss.push(next);
      next += SAMPLE;
    }
    run += len;
  }
  const last = fine[fine.length - 1];
  if (last && run - (ss[ss.length - 1] ?? 0) > 1e-6) {
    xs.push(last.x);
    zs.push(last.z);
    ss.push(run);
  }
  return { xs, zs, ss, length: run };
}

/** Metres along `road` of a place: checked against its length, or the nearest sample to a point near it. */
function placeOn(
  road: Omit<BuiltRoad, 'features' | 'reach'>,
  along: Along,
  what: string,
): number {
  if (typeof along === 'number') {
    if (!(along >= 0 && along <= road.length))
      throw new RoadError(
        `${road.id}: ${what} at ${along} m is off the road (0–${road.length.toFixed(1)} m)`,
      );
    return along;
  }
  let best = 0;
  let gap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < road.x.length; i += 1) {
    const d = Math.hypot(
      (road.x[i] ?? 0) - along.x,
      (road.z[i] ?? 0) - along.z,
    );
    if (d < gap) {
      gap = d;
      best = road.s[i] ?? 0;
    }
  }
  if (gap > PLACE_REACH)
    throw new RoadError(
      `${road.id}: ${what} at (${along.x}, ${along.z}) is ${gap.toFixed(1)} m from the road`,
    );
  return best;
}

function placeFeature(
  road: Omit<BuiltRoad, 'features' | 'reach'>,
  feature: RoadFeature,
): PlacedFeature {
  const at = (along: Along) => placeOn(road, along, feature.kind);
  switch (feature.kind) {
    case 'breaker':
    case 'culvert':
      return { kind: feature.kind, s: at(feature.s) };
    case 'pothole':
      return { ...feature, s: at(feature.s) };
    case 'bus-stop':
      return { kind: 'bus-stop', s: at(feature.s), side: feature.side };
    case 'broken-edge':
    case 'bridge': {
      const from = at(feature.from);
      const to = at(feature.to);
      if (to - from < 4)
        throw new RoadError(
          `${road.id}: a ${feature.kind} must run 4 m or more from its start to its end`,
        );
      return feature.kind === 'bridge'
        ? { kind: 'bridge', from, to }
        : { ...feature, from, to };
    }
  }
}

function buildRoad(
  config: RoadConfig,
  from: RoadNodeConfig,
  to: RoadNodeConfig,
  fromIndex: number,
  toIndex: number,
): BuiltRoad {
  const fine = smoothLine([from, ...(config.via ?? []), to]);
  const { xs, zs, ss, length } = resample(fine);
  if (!(length >= SHORTEST))
    throw new RoadError(
      `${config.id} is ${length.toFixed(1)} m long: a road must be ${SHORTEST} m or more`,
    );
  const n = xs.length;
  const section = sectionOf(config);
  const bare = {
    id: config.id,
    name: config.name,
    kind: config.kind,
    section,
    from: fromIndex,
    to: toIndex,
    x: Float64Array.from(xs),
    z: Float64Array.from(zs),
    dx: new Float64Array(n),
    dz: new Float64Array(n),
    s: Float64Array.from(ss),
    h: new Float64Array(n),
    length,
  };
  for (let i = 0; i < n; i += 1) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const ddx = (bare.x[b] ?? 0) - (bare.x[a] ?? 0);
    const ddz = (bare.z[b] ?? 0) - (bare.z[a] ?? 0);
    const len = Math.hypot(ddx, ddz) || 1;
    bare.dx[i] = ddx / len;
    bare.dz[i] = ddz / len;
    bare.h[i] =
      from.height + ((to.height - from.height) * (bare.s[i] ?? 0)) / length;
  }
  const features = (config.features ?? []).map((feature) =>
    placeFeature(bare, feature),
  );
  const bridged = features.some((feature) => feature.kind === 'bridge');
  const side = Math.max(
    section.shoulder.width,
    bridged ? BRIDGE.kerb.width + BRIDGE.parapet.width : 0,
  );
  return { ...bare, features, reach: section.width / 2 + side + VERGE_BLEND };
}

/** Builds a network from its configuration; throws `RoadError` naming what is wrong. */
export function buildNetwork(config: RoadNetworkConfig): RoadNetwork {
  const nodeIndex = new Map<string, number>();
  config.nodes.forEach((node, k) => {
    if (nodeIndex.has(node.id))
      throw new RoadError(`node ${node.id} is given twice`);
    nodeIndex.set(node.id, k);
  });
  const roadIds = new Set<string>();
  const roads = config.roads.map((road) => {
    if (roadIds.has(road.id))
      throw new RoadError(`road ${road.id} is given twice`);
    roadIds.add(road.id);
    const from = nodeIndex.get(road.from);
    const to = nodeIndex.get(road.to);
    const a = from === undefined ? undefined : config.nodes[from];
    const b = to === undefined ? undefined : config.nodes[to];
    if (from === undefined || to === undefined || !a || !b)
      throw new RoadError(
        `${road.id} joins an unknown node (${road.from} → ${road.to})`,
      );
    return buildRoad(road, a, b, from, to);
  });
  const nodes: BuiltNode[] = config.nodes.map((node, k) => {
    const meeting = roads.flatMap((road, r) =>
      road.from === k || road.to === k ? [r] : [],
    );
    const major = (node.major ?? []).map((id) => {
      const r = roads.findIndex((road) => road.id === id);
      if (r < 0 || !meeting.includes(r))
        throw new RoadError(
          `node ${node.id}: its major road ${id} does not meet it`,
        );
      return r;
    });
    const widest = Math.max(
      0,
      ...meeting.map((r) => {
        const section = roads[r]?.section;
        return section ? section.width / 2 + section.shoulder.width : 0;
      }),
    );
    return {
      id: node.id,
      name: node.name ?? node.id,
      x: node.x,
      z: node.z,
      height: node.height,
      roads: meeting,
      junction: meeting.length >= 3,
      radius: widest + JUNCTION.margin,
      major,
    };
  });

  let minX = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const road of roads)
    for (let i = 0; i < road.x.length; i += 1) {
      minX = Math.min(minX, (road.x[i] ?? 0) - road.reach);
      maxX = Math.max(maxX, (road.x[i] ?? 0) + road.reach);
      minZ = Math.min(minZ, (road.z[i] ?? 0) - road.reach);
      maxZ = Math.max(maxZ, (road.z[i] ?? 0) + road.reach);
    }
  if (roads.length === 0) {
    minX = 0;
    minZ = 0;
    maxX = CELL;
    maxZ = CELL;
  }
  const columns = Math.max(1, Math.ceil((maxX - minX) / CELL));
  const rows = Math.max(1, Math.ceil((maxZ - minZ) / CELL));
  // Each cell's runs of segments, by road: a segment extends its road's last run in the cell when it follows on.
  const runs: { road: number; from: number; to: number }[][] = Array.from(
    { length: columns * rows },
    () => [],
  );
  const cellsOf = (x0: number, x1: number, z0: number, z1: number) => {
    const c0 = Math.max(0, Math.floor((x0 - minX) / CELL));
    const c1 = Math.min(columns - 1, Math.floor((x1 - minX) / CELL));
    const r0 = Math.max(0, Math.floor((z0 - minZ) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((z1 - minZ) / CELL));
    return { c0, c1, r0, r1 };
  };
  roads.forEach((road, r) => {
    for (let i = 0; i + 1 < road.x.length; i += 1) {
      const { c0, c1, r0, r1 } = cellsOf(
        Math.min(road.x[i] ?? 0, road.x[i + 1] ?? 0) - road.reach,
        Math.max(road.x[i] ?? 0, road.x[i + 1] ?? 0) + road.reach,
        Math.min(road.z[i] ?? 0, road.z[i + 1] ?? 0) - road.reach,
        Math.max(road.z[i] ?? 0, road.z[i + 1] ?? 0) + road.reach,
      );
      for (let row = r0; row <= r1; row += 1)
        for (let column = c0; column <= c1; column += 1) {
          const list = runs[row * columns + column];
          if (!list) continue;
          const lastRun = list[list.length - 1];
          if (lastRun && lastRun.road === r && lastRun.to === i - 1)
            lastRun.to = i;
          else list.push({ road: r, from: i, to: i });
        }
    }
  });
  const runStart = new Int32Array(runs.length + 1);
  let total = 0;
  runs.forEach((list, k) => {
    runStart[k] = total;
    total += list.length;
  });
  runStart[runs.length] = total;
  const runRoad = new Int32Array(total);
  const runFrom = new Int32Array(total);
  const runTo = new Int32Array(total);
  let put = 0;
  for (const list of runs)
    for (const run of list) {
      runRoad[put] = run.road;
      runFrom[put] = run.from;
      runTo[put] = run.to;
      put += 1;
    }
  // Each cell's junctions.
  const junctions: number[][] = Array.from(
    { length: columns * rows },
    () => [],
  );
  nodes.forEach((node, k) => {
    if (!node.junction) return;
    const reach = node.radius + VERGE_BLEND;
    const { c0, c1, r0, r1 } = cellsOf(
      node.x - reach,
      node.x + reach,
      node.z - reach,
      node.z + reach,
    );
    for (let row = r0; row <= r1; row += 1)
      for (let column = c0; column <= c1; column += 1)
        junctions[row * columns + column]?.push(k);
  });
  const junctionStart = new Int32Array(junctions.length + 1);
  let count = 0;
  junctions.forEach((list, k) => {
    junctionStart[k] = count;
    count += list.length;
  });
  junctionStart[junctions.length] = count;
  const junctionIn = Int32Array.from(junctions.flat());

  return {
    nodes,
    roads,
    land: config.land ?? (() => 0),
    minX,
    minZ,
    maxX,
    maxZ,
    cell: CELL,
    columns,
    rows,
    runStart,
    runRoad,
    runFrom,
    runTo,
    junctionStart,
    junctionIn,
    nearRoads: new Int32Array(roads.length),
    nearCount: 0,
    near: roads.map(() => newHit()),
  };
}

/** The distance (m) from (x, z) to the segment from sample i to i+1 of `road`. */
function segmentGap(road: BuiltRoad, i: number, x: number, z: number): number {
  const ax = road.x[i] ?? 0;
  const az = road.z[i] ?? 0;
  const sx = (road.x[i + 1] ?? 0) - ax;
  const sz = (road.z[i + 1] ?? 0) - az;
  const len2 = sx * sx + sz * sz || 1e-12;
  const dx = x - ax;
  const dz = z - az;
  const t = Math.min(1, Math.max(0, (dx * sx + dz * sz) / len2));
  const px = dx - sx * t;
  const pz = dz - sz * t;
  return Math.sqrt(px * px + pz * pz);
}

/** Writes the point's place on segment i of road r into `hit`. */
function onSegment(
  road: BuiltRoad,
  r: number,
  i: number,
  x: number,
  z: number,
  hit: RoadHit,
): void {
  const n = road.x.length;
  const ax = road.x[i] ?? 0;
  const az = road.z[i] ?? 0;
  const sx = (road.x[i + 1] ?? 0) - ax;
  const sz = (road.z[i + 1] ?? 0) - az;
  const len = Math.sqrt(sx * sx + sz * sz) || 1e-9;
  const ux = sx / len;
  const uz = sz / len;
  const dx = x - ax;
  const dz = z - az;
  const along = dx * ux + dz * uz;
  const t = along < 0 ? 0 : along > len ? len : along;
  const across = dx * -uz + dz * ux;
  const off = along - t;
  hit.road = r;
  hit.s = (road.s[i] ?? 0) + t;
  hit.across = across;
  // Off the segment's ends: round them (past the road's own ends that is `beyond`).
  hit.distance =
    off === 0 ? Math.abs(across) : Math.sqrt(across * across + off * off);
  hit.beyond =
    i === 0 && along < 0
      ? -along
      : i === n - 2 && along > len
        ? along - len
        : 0;
}

/** The index of the cell holding (x, z); −1 outside the network's box. */
export function cellAt(network: RoadNetwork, x: number, z: number): number {
  const column = Math.floor((x - network.minX) / network.cell);
  const row = Math.floor((z - network.minZ) / network.cell);
  if (column < 0 || row < 0 || column >= network.columns || row >= network.rows)
    return -1;
  return row * network.columns + column;
}

/** Runs are searched every this many segments first, then segment by segment about the best. */
const STRIDE = 4;

/**
 * Each road's nearest point to (x, z) within its reach, into `network.near[road]`; the roads found are the first
 * `nearCount` of `network.nearRoads` (other roads' slots are stale: read only those). Returns how many. Looks only at
 * the runs of segments filed in the point's cell, so a lookup costs the same on a village or a whole map. Does not
 * allocate.
 */
export function nearestOnRoads(
  network: RoadNetwork,
  x: number,
  z: number,
): number {
  const { near, nearRoads } = network;
  network.nearCount = 0;
  const k = cellAt(network, x, z);
  if (k < 0) return 0;
  const end = network.runStart[k + 1] ?? 0;
  for (let e = network.runStart[k] ?? 0; e < end; e += 1) {
    const r = network.runRoad[e] ?? 0;
    const road = network.roads[r];
    const hit = near[r];
    if (!road || !hit) continue;
    // First run of this road in the cell: its slot starts afresh.
    let seen = false;
    for (let q = 0; q < network.nearCount; q += 1)
      if (nearRoads[q] === r) seen = true;
    if (!seen) hit.distance = Number.POSITIVE_INFINITY;
    const from = network.runFrom[e] ?? 0;
    const to = network.runTo[e] ?? 0;
    let best = from;
    let gap = Number.POSITIVE_INFINITY;
    for (let i = from; i <= to; i += STRIDE) {
      const g = segmentGap(road, i, x, z);
      if (g < gap) {
        gap = g;
        best = i;
      }
    }
    const lo = Math.max(from, best - STRIDE + 1);
    const hi = Math.min(to, best + STRIDE - 1);
    for (let i = lo; i <= hi; i += 1) {
      const g = segmentGap(road, i, x, z);
      if (g < gap) {
        gap = g;
        best = i;
      }
    }
    if (gap > road.reach) continue;
    if (gap < hit.distance) onSegment(road, r, best, x, z, hit);
    if (!seen) nearRoads[network.nearCount++] = r;
  }
  return network.nearCount;
}

/** The nearest road to (x, z) within its reach, into `out`; false when none is near. */
export function roadAt(
  network: RoadNetwork,
  x: number,
  z: number,
  out: RoadHit,
): boolean {
  const count = nearestOnRoads(network, x, z);
  let found = false;
  out.distance = Number.POSITIVE_INFINITY;
  for (let q = 0; q < count; q += 1) {
    const hit = network.near[network.nearRoads[q] ?? -1];
    if (hit && hit.distance < out.distance) {
      out.road = hit.road;
      out.s = hit.s;
      out.across = hit.across;
      out.distance = hit.distance;
      out.beyond = hit.beyond;
      found = true;
    }
  }
  return found;
}

/** The point `across` m to the right of `road`'s middle at `s`, and the road's direction there. */
export function pointOn(
  road: BuiltRoad,
  s: number,
  across = 0,
): { x: number; z: number; dx: number; dz: number } {
  const clamped = Math.min(road.length, Math.max(0, s));
  const n = road.s.length;
  let i = Math.min(n - 2, Math.max(0, Math.floor(clamped / SAMPLE)));
  while (i > 0 && (road.s[i] ?? 0) > clamped) i -= 1;
  while (i < n - 2 && (road.s[i + 1] ?? 0) < clamped) i += 1;
  const s0 = road.s[i] ?? 0;
  const s1 = road.s[i + 1] ?? s0;
  const t = s1 > s0 ? (clamped - s0) / (s1 - s0) : 0;
  const x = (road.x[i] ?? 0) + ((road.x[i + 1] ?? 0) - (road.x[i] ?? 0)) * t;
  const z = (road.z[i] ?? 0) + ((road.z[i + 1] ?? 0) - (road.z[i] ?? 0)) * t;
  const ddx =
    (road.dx[i] ?? 1) + ((road.dx[i + 1] ?? 1) - (road.dx[i] ?? 1)) * t;
  const ddz =
    (road.dz[i] ?? 0) + ((road.dz[i + 1] ?? 0) - (road.dz[i] ?? 0)) * t;
  const len = Math.hypot(ddx, ddz) || 1;
  const dx = ddx / len;
  const dz = ddz / len;
  return { x: x - dz * across, z: z + dx * across, dx, dz };
}

/** The middle's height at `s` along `road` (straight between its nodes' heights). */
export function middleAt(
  network: RoadNetwork,
  road: BuiltRoad,
  s: number,
): number {
  const a = network.nodes[road.from]?.height ?? 0;
  const b = network.nodes[road.to]?.height ?? 0;
  return a + ((b - a) * Math.min(road.length, Math.max(0, s))) / road.length;
}

/** A road by its id; throws `RoadError` for an unknown one. */
export function roadNamed(network: RoadNetwork, id: string): number {
  const r = network.roads.findIndex((road) => road.id === id);
  if (r < 0) throw new RoadError(`no road ${id}`);
  return r;
}

/** A node by its id; throws `RoadError` for an unknown one. */
export function nodeNamed(network: RoadNetwork, id: string): number {
  const k = network.nodes.findIndex((node) => node.id === id);
  if (k < 0) throw new RoadError(`no node ${id}`);
  return k;
}
