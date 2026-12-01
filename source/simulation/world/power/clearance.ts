import { BUS_STOP, JUNCTION } from '../../road/kinds.js';
import { nearestOnRoads, type RoadNetwork } from '../../road/network.js';
import { roadStructures } from '../../road/structures.js';
import type { Area, Spot } from '../../village.js';
import type { CompiledWorld } from '../compile.js';
import { doorwaysOf } from '../doors.js';
import { buildCellIndex, near } from '../index-grid.js';
import { VEHICLE_FOOTPRINT } from '../vehicles.js';

/**
 * Where a pole, a stay's anchor or a DP's foot may not stand (the record's pole rule): a carriageway or shoulder, a
 * junction's patch and its ease, a bus bay or shed, a bridge, a door's approach, parking, a plot, a spot, a well or a
 * kadavu, a footpath, water, and today's village (its own wiring stays as it is).
 */

export type ClearanceSite = Pick<
  CompiledWorld,
  | 'network'
  | 'plots'
  | 'parking'
  | 'spots'
  | 'props'
  | 'kadavus'
  | 'footpaths'
  | 'land'
  | 'legacy'
>;

export type ProblemKind =
  | 'road'
  | 'bridge'
  | 'bus-stop'
  | 'junction'
  | 'legacy'
  | 'plot'
  | 'door'
  | 'parking'
  | 'item'
  | 'footpath'
  | 'water';

export interface Problem {
  kind: ProblemKind;
  what: string;
}

/** A deck: what a line spans over rather than slides past. */
export const isDeck = (p: Problem | undefined) =>
  p !== undefined && (p.kind === 'water' || p.kind === 'bridge');

/** A door's approach runs this far out of it, and a pole keeps this far from that line (m). */
const DOOR_REACH = 3;
const DOOR_CLEAR = 1.5;
const PARKING_CLEAR = 0.5;
const ITEM_CLEAR = 1.5;
const WELL_RADIUS = 0.9;
const PATH_CLEAR = 0.5;
/** A bus bay's end keeps this far from a pole (m), and its shed this far. */
const BAY_CLEAR = 2;
const SHED_CLEAR = 0.5;
/** A bridge's ends: no pole this near them (m). */
const BRIDGE_CLEAR = 3;
const CELL = 16;

/** The distance from p to the segment a–b in plan. */
export function toSegment(a: Spot, b: Spot, p: Spot): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p.x - a.x) * vx + (p.z - a.z) * vz) / (vx * vx + vz * vz || 1),
    ),
  );
  return Math.hypot(p.x - (a.x + vx * t), p.z - (a.z + vz * t));
}

const grow = (a: Area, by: number): Area => ({
  minX: a.minX - by,
  maxX: a.maxX + by,
  minZ: a.minZ - by,
  maxZ: a.maxZ + by,
});
const inside = (a: Area, x: number, z: number) =>
  x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;

/** Whether (x, z) lies within `extra` m of a carriageway or shoulder. */
export function onRoad(network: RoadNetwork, x: number, z: number, extra = 0) {
  const count = nearestOnRoads(network, x, z);
  for (let q = 0; q < count; q += 1) {
    const hit = network.near[network.nearRoads[q] ?? -1];
    const road = hit ? network.roads[hit.road] : undefined;
    if (!hit || !road) continue;
    if (
      hit.distance <
      road.section.width / 2 + road.section.shoulder.width + extra
    )
      return true;
  }
  return false;
}

/** Whether (x, z) lies on a carriageway (no shoulder): where a span counts as across a street. */
export function onCarriageway(network: RoadNetwork, x: number, z: number) {
  const count = nearestOnRoads(network, x, z);
  for (let q = 0; q < count; q += 1) {
    const hit = network.near[network.nearRoads[q] ?? -1];
    const road = hit ? network.roads[hit.road] : undefined;
    if (
      hit &&
      road &&
      hit.beyond === 0 &&
      hit.distance < road.section.width / 2
    )
      return true;
  }
  return false;
}

/** A predicate built once over the site: what (x, z), with a foot of `radius` m, would stand on, if anything. */
export function clearanceOf(
  site: ClearanceSite,
): (x: number, z: number, radius: number) => Problem | undefined {
  const { network, land, legacy } = site;
  const plots = site.plots.map((p) => ({ id: p.plot.id, box: p.placed.plot }));
  const plotIndex = buildCellIndex(
    plots.map((p) => grow(p.box, 1)),
    CELL,
  );
  const doors = site.plots.flatMap(({ placed }) =>
    doorwaysOf(placed).map((d) => ({
      id: d.id,
      a: { x: d.x, z: d.z },
      b: { x: d.x + d.nx * DOOR_REACH, z: d.z + d.nz * DOOR_REACH },
    })),
  );
  const doorIndex = buildCellIndex(
    doors.map((d) =>
      grow(
        {
          minX: Math.min(d.a.x, d.b.x),
          maxX: Math.max(d.a.x, d.b.x),
          minZ: Math.min(d.a.z, d.b.z),
          maxZ: Math.max(d.a.z, d.b.z),
        },
        DOOR_CLEAR + 1,
      ),
    ),
    CELL,
  );
  const items = [
    ...site.parking.map((p) => {
      const size = VEHICLE_FOOTPRINT[p.vehicle];
      return {
        id: p.id,
        kind: 'parking' as const,
        x: p.x,
        z: p.z,
        clear: Math.hypot(size.length, size.width) / 2 + PARKING_CLEAR,
      };
    }),
    ...[...site.spots, ...site.kadavus].map((s) => ({
      id: s.id,
      kind: 'item' as const,
      x: s.x,
      z: s.z,
      clear: ITEM_CLEAR,
    })),
    ...site.props.map((s) => ({
      id: s.id,
      kind: 'item' as const,
      x: s.x,
      z: s.z,
      clear: ITEM_CLEAR + (s.kind === 'well' ? WELL_RADIUS : 0),
    })),
  ];
  const itemIndex = buildCellIndex(
    items.map((i) =>
      grow({ minX: i.x, maxX: i.x, minZ: i.z, maxZ: i.z }, i.clear + 1),
    ),
    CELL,
  );
  const paths = site.footpaths.flatMap((f) =>
    f.points.slice(1).flatMap((b, i) => {
      const a = f.points[i];
      return a ? [{ id: f.id, a, b, clear: f.width / 2 + PATH_CLEAR }] : [];
    }),
  );
  const pathIndex = buildCellIndex(
    paths.map((p) =>
      grow(
        {
          minX: Math.min(p.a.x, p.b.x),
          maxX: Math.max(p.a.x, p.b.x),
          minZ: Math.min(p.a.z, p.b.z),
          maxZ: Math.max(p.a.z, p.b.z),
        },
        p.clear + 1,
      ),
    ),
    CELL,
  );
  const junctions = network.nodes.filter((n) => n.junction);
  const sheds = roadStructures(network).sheds;

  return (x, z, radius) => {
    const count = nearestOnRoads(network, x, z);
    for (let q = 0; q < count; q += 1) {
      const hit = network.near[network.nearRoads[q] ?? -1];
      const road = hit ? network.roads[hit.road] : undefined;
      if (!hit || !road) continue;
      const half = road.section.width / 2 + road.section.shoulder.width;
      if (hit.distance < half + radius)
        return {
          kind: 'road',
          what: `the carriageway or shoulder of ${road.id}`,
        };
      for (const f of road.features) {
        if (
          f.kind === 'bridge' &&
          hit.s >= f.from - BRIDGE_CLEAR &&
          hit.s <= f.to + BRIDGE_CLEAR
        )
          return { kind: 'bridge', what: `the bridge on ${road.id}` };
        if (
          f.kind === 'bus-stop' &&
          Math.abs(hit.s - f.s) < BUS_STOP.bay / 2 + BAY_CLEAR &&
          (f.side === 'left') === hit.across < 0
        )
          return { kind: 'bus-stop', what: `the bus bay on ${road.id}` };
      }
    }
    for (const shed of sheds) {
      const dx = x - shed.x;
      const dz = z - shed.z;
      if (
        Math.abs(dx * shed.fx + dz * shed.fz) <
          shed.depth / 2 + SHED_CLEAR + radius &&
        Math.abs(dx * shed.fz - dz * shed.fx) <
          shed.length / 2 + SHED_CLEAR + radius
      )
        return { kind: 'bus-stop', what: 'a bus shed' };
    }
    for (const n of junctions)
      if (Math.hypot(n.x - x, n.z - z) < n.radius + JUNCTION.fade + radius)
        return { kind: 'junction', what: `the junction ${n.id}` };
    if (legacy && inside(grow(legacy, radius), x, z))
      return { kind: 'legacy', what: "today's village" };
    for (const i of near(plotIndex, x, z)) {
      const p = plots[i];
      if (p && inside(grow(p.box, radius), x, z))
        return { kind: 'plot', what: `plot ${p.id}` };
    }
    for (const i of near(doorIndex, x, z)) {
      const d = doors[i];
      if (d && toSegment(d.a, d.b, { x, z }) < DOOR_CLEAR + radius)
        return { kind: 'door', what: `the approach to ${d.id}` };
    }
    for (const i of near(itemIndex, x, z)) {
      const it = items[i];
      if (it && Math.hypot(it.x - x, it.z - z) < it.clear + radius)
        return { kind: it.kind, what: it.id };
    }
    for (const i of near(pathIndex, x, z)) {
      const p = paths[i];
      if (p && toSegment(p.a, p.b, { x, z }) < p.clear + radius)
        return { kind: 'footpath', what: `footpath ${p.id}` };
    }
    const r = radius + 0.5;
    if (
      land.waterAt(x, z) > 0 ||
      land.waterAt(x + r, z) > 0 ||
      land.waterAt(x - r, z) > 0 ||
      land.waterAt(x, z + r) > 0 ||
      land.waterAt(x, z - r) > 0
    )
      return { kind: 'water', what: 'water' };
    return undefined;
  };
}
