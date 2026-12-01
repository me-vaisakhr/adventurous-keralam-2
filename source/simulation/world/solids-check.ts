import { nearestOnRoads } from '../road/network.js';
import type { Area, Spot } from '../village.js';
import type { CompiledWorld } from './compile.js';
import { doorwaysOf } from './doors.js';
import { buildCellIndex, near } from './index-grid.js';
import { toSegment } from './power/clearance.js';
import {
  forEachNear,
  worldSolids,
  touches,
  type SolidKind,
  type SolidShape,
  type WorldSolid,
} from './solids.js';

export interface SolidIssue {
  check: 'solid-overlap';
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

/** The items the check proves: poles and their feet, roadside furniture, wells and pump sets. */
const ITEMS: ReadonlySet<SolidKind> = new Set<SolidKind>([
  'pole',
  'dp-pole',
  'stay-block',
  'strut-foot',
  'well',
  'pump-house',
  'diesel-cart',
  'milestone',
  'board-post',
  'letter-box',
]);
/** A plot's building footprint lies this far inside its plot (compile.ts SETBACK). */
const SETBACK = 1;
/** A door's approach: this far straight out of it, this wide either side of its line (m). */
const APPROACH = 2;
const APPROACH_HALF = 0.6;
const CELL = 16;

/** Circles covering a shape: itself, or a rectangle's long axis every half metre with its short half as radius. */
function probes(shape: SolidShape): { x: number; z: number; r: number }[] {
  if (shape.round) return [shape];
  const long = shape.hu >= shape.hv;
  const half = long ? shape.hu : shape.hv;
  const r = long ? shape.hv : shape.hu;
  const ax = long ? shape.ux : -shape.uz;
  const az = long ? shape.uz : shape.ux;
  const reach = Math.max(0, half - r);
  const n = Math.max(1, Math.ceil(reach / 0.5));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = -reach + (2 * reach * i) / n;
    return { x: shape.x + ax * t, z: shape.z + az * t, r };
  });
}

const inside = (a: Area, p: Spot) =>
  p.x >= a.minX && p.x <= a.maxX && p.z >= a.minZ && p.z <= a.maxZ;

/**
 * `solid-overlap`: a pole, a stay's anchor, a well, a pump set or a piece of roadside furniture standing in a
 * building (its walls and furniture, or inside its footprint), on a carriageway, or across a door's approach. A wall
 * letter box hangs on its own plot's wall, so that plot does not count against it.
 */
export function checkSolids(world: CompiledWorld): SolidIssue[] {
  const found: SolidIssue[] = [];
  const { solids } = worldSolids(world);
  const footprints = world.plots.map(({ plot, placed }) => ({
    id: plot.id,
    box: {
      minX: placed.plot.minX + SETBACK,
      maxX: placed.plot.maxX - SETBACK,
      minZ: placed.plot.minZ + SETBACK,
      maxZ: placed.plot.maxZ - SETBACK,
    },
  }));
  const plotIndex = buildCellIndex(
    footprints.map((f) => f.box),
    CELL,
  );
  const doors = world.plots.flatMap(({ plot, placed }) =>
    doorwaysOf(placed).map((d) => ({
      plot: plot.id,
      id: d.id,
      a: { x: d.x, z: d.z },
      b: { x: d.x + d.nx * APPROACH, z: d.z + d.nz * APPROACH },
    })),
  );
  const doorIndex = buildCellIndex(
    doors.map((d) => ({
      minX: Math.min(d.a.x, d.b.x) - APPROACH_HALF - 1,
      maxX: Math.max(d.a.x, d.b.x) + APPROACH_HALF + 1,
      minZ: Math.min(d.a.z, d.b.z) - APPROACH_HALF - 1,
      maxZ: Math.max(d.a.z, d.b.z) + APPROACH_HALF + 1,
    })),
    CELL,
  );
  const wallBox = new Map(
    world.roadside.letterBoxes.flatMap((l) =>
      l.plot ? [[l.id, l.plot] as const] : [],
    ),
  );
  const { network } = world;

  const problemOf = (solid: WorldSolid): string | undefined => {
    const own = solid.kind === 'letter-box' ? wallBox.get(solid.id) : undefined;
    for (const p of probes(solid.shape)) {
      let building: string | undefined;
      forEachNear(world, p.x, p.z, p.r, (other) => {
        if (
          other.kind === 'building' &&
          other.id !== own &&
          touches(other.shape, p.x, p.z, p.r)
        )
          building = other.id;
        return building !== undefined;
      });
      if (building) return `meets the building on plot ${building}`;
      for (const i of near(doorIndex, p.x, p.z)) {
        const d = doors[i];
        if (d && toSegment(d.a, d.b, p) < APPROACH_HALF + p.r)
          return `blocks the approach to ${d.id}`;
      }
      for (const i of near(plotIndex, p.x, p.z)) {
        const f = footprints[i];
        if (f && f.id !== own && inside(f.box, p))
          return `stands inside the building on plot ${f.id}`;
      }
      const count = nearestOnRoads(network, p.x, p.z);
      for (let q = 0; q < count; q += 1) {
        const hit = network.near[network.nearRoads[q] ?? -1];
        const road = hit ? network.roads[hit.road] : undefined;
        if (
          hit &&
          road &&
          hit.beyond === 0 &&
          hit.distance < road.section.width / 2 + p.r
        )
          return `stands on the carriageway of ${road.id}`;
      }
    }
    return undefined;
  };

  const reported = new Set<string>();
  for (const solid of solids) {
    if (!ITEMS.has(solid.kind)) continue;
    const problem = problemOf(solid);
    const key = `${solid.kind}/${solid.id}`;
    if (!problem || reported.has(key)) continue;
    reported.add(key);
    found.push({
      check: 'solid-overlap',
      place: solid.place,
      item: `${solid.kind} ${solid.id}`,
      x: solid.shape.x,
      z: solid.shape.z,
      message: problem,
    });
  }
  return found;
}
