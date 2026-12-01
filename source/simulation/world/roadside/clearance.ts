import { BUS_STOP } from '../../road/kinds.js';
import { nearestOnRoads } from '../../road/network.js';
import { roadStructures } from '../../road/structures.js';
import type { Area, Spot } from '../../village.js';
import type { CompiledWorld } from '../compile.js';
import { doorwaysOf } from '../doors.js';
import type { Plant } from '../greenery.js';
import { buildCellIndex, near } from '../index-grid.js';
import type { PowerNetwork } from '../power/network.js';
import { CROWN, POLE_RADIUS } from '../power/rules.js';
import { VEHICLE_FOOTPRINT } from '../vehicles.js';

/**
 * Where roadside furniture may not stand (the record's `furniture-clearance`): a carriageway (and its shoulder, but
 * for a kerb, which edges it), a junction's patch, a bus bay or shed, a door's approach, parking; nor in a plot (but
 * for a wall box, on its own wall), water, today's village, against a pole or a tree's trunk.
 */

/** Furniture keeps this far (m) clear of a pole besides its own size, so a pole never hides a box's slot or a stone's face. */
const POLE_FACE = 1;

export type FurnitureSite = Pick<
  CompiledWorld,
  'network' | 'plots' | 'parking' | 'land' | 'legacy'
>;

/** A door's approach runs this far out of it; furniture keeps this far from that line (m). */
const DOOR_REACH = 3;
const DOOR_CLEAR = 1;
const PARKING_CLEAR = 0.3;
const TRUNK = 0.4;
const CELL = 16;

const grow = (a: Area, by: number): Area => ({
  minX: a.minX - by,
  maxX: a.maxX + by,
  minZ: a.minZ - by,
  maxZ: a.maxZ + by,
});
const inside = (a: Area, x: number, z: number) =>
  x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;

function toSegment(a: Spot, b: Spot, p: Spot): number {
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

export interface FurnitureAsk {
  /** A kerb edges the carriageway: only the carriageway itself is barred. */
  kerb?: boolean;
  /** A wall box hangs on this plot's wall: its own plot is not barred. */
  plot?: string;
}

/** What a piece `radius` m across its middle at (x, z) would stand on, if anything. */
export type FurnitureClear = (
  x: number,
  z: number,
  radius: number,
  ask?: FurnitureAsk,
) => string | undefined;

export function furnitureClearance(
  site: FurnitureSite,
  power: PowerNetwork,
  plants: readonly Plant[],
): FurnitureClear {
  const { network, land, legacy } = site;
  const plots = site.plots.map((p) => ({ id: p.plot.id, box: p.placed.plot }));
  const doors = site.plots.flatMap(({ placed }) =>
    doorwaysOf(placed).map((d) => ({
      id: d.id,
      a: { x: d.x, z: d.z },
      b: { x: d.x + d.nx * DOOR_REACH, z: d.z + d.nz * DOOR_REACH },
    })),
  );
  const parking = site.parking.map((p) => {
    const size = VEHICLE_FOOTPRINT[p.vehicle];
    return {
      id: p.id,
      x: p.x,
      z: p.z,
      clear: Math.hypot(size.length, size.width) / 2 + PARKING_CLEAR,
    };
  });
  const trunks = plants.filter((p) => CROWN[p.kind] > 0);
  const trunkIndex = buildCellIndex(
    trunks.map((t) =>
      grow({ minX: t.x, maxX: t.x, minZ: t.z, maxZ: t.z }, TRUNK + 1),
    ),
    CELL,
  );
  const junctions = network.nodes.filter((n) => n.junction);
  const sheds = roadStructures(network).sheds;

  return (x, z, radius, ask = {}) => {
    const count = nearestOnRoads(network, x, z);
    for (let q = 0; q < count; q += 1) {
      const hit = network.near[network.nearRoads[q] ?? -1];
      const road = hit ? network.roads[hit.road] : undefined;
      if (!hit || !road) continue;
      const half = road.section.width / 2;
      const shoulder = road.section.shoulder.width;
      if (
        ask.kerb
          ? hit.beyond === 0 && hit.distance < half + radius
          : hit.distance < half + shoulder + radius
      )
        return `the carriageway of ${road.id}`;
      for (const f of road.features) {
        if (f.kind === 'bridge' && hit.s >= f.from - 1 && hit.s <= f.to + 1)
          return `the bridge on ${road.id}`;
        if (
          f.kind === 'bus-stop' &&
          (f.side === 'left') === hit.across < 0 &&
          Math.abs(hit.s - f.s) < BUS_STOP.bay / 2 + radius &&
          hit.distance < half + shoulder + BUS_STOP.shed.setBack + radius
        )
          return `the bus bay on ${road.id}`;
      }
    }
    for (const shed of sheds) {
      const dx = x - shed.x;
      const dz = z - shed.z;
      if (
        Math.abs(dx * shed.fx + dz * shed.fz) < shed.depth / 2 + radius &&
        Math.abs(dx * shed.fz - dz * shed.fx) < shed.length / 2 + radius
      )
        return 'a bus shed';
    }
    for (const n of junctions)
      if (Math.hypot(n.x - x, n.z - z) < n.radius + radius)
        return `the junction ${n.id}`;
    if (legacy && inside(grow(legacy, radius), x, z)) return "today's village";
    for (const p of plots)
      if (p.id !== ask.plot && inside(grow(p.box, radius), x, z))
        return `plot ${p.id}`;
    for (const d of doors)
      if (toSegment(d.a, d.b, { x, z }) < DOOR_CLEAR + radius)
        return `the approach to ${d.id}`;
    for (const p of parking)
      if (Math.hypot(p.x - x, p.z - z) < p.clear + radius) return p.id;
    for (const pole of power.poles)
      if (Math.hypot(pole.x - x, pole.z - z) < POLE_RADIUS + radius + POLE_FACE)
        return pole.id;
    for (const i of near(trunkIndex, x, z)) {
      const t = trunks[i];
      if (t && Math.hypot(t.x - x, t.z - z) < TRUNK + radius)
        return `a ${t.kind} trunk`;
    }
    if (land.waterAt(x, z) > 0) return 'water';
    return undefined;
  };
}
