import { ADULT, LIMITS } from '../obstacle/body.js';
import { LOOSE } from '../obstacle/shape.js';
import { isWorldSolidAt } from './solids.js';
import {
  checkBuilding,
  plotsOverlap,
  sound,
  turnDirection,
} from '../buildings/index.js';
import { CULVERT } from '../road/kinds.js';
import {
  newHit,
  pointOn,
  roadAt,
  RoadError,
  type BuiltRoad,
} from '../road/network.js';
import { buildRoute, indexAt, type Route } from '../road/route.js';
import { roadStructures } from '../road/structures.js';
import { village, type Area, type Spot } from '../village.js';
import type { CompiledWorld, Placed, PlacedPlot } from './compile.js';
import { doorwaysOf } from './doors.js';
import type { Plant } from './greenery.js';
import { groundSolids, KADAVU_REACH } from './parking.js';
import { checkCarts } from './carts/check.js';
import { checkPower, type PowerCheck } from './power/check.js';
import { checkPumps, type PumpCheck } from './pumps/check.js';
import { checkRoadside, type RoadsideCheck } from './roadside/check.js';
import { checkSolids } from './solids-check.js';
import { backLegs, BUS_BAY, leftOf, type PlacedBusStand } from './stands.js';
import type { Footpath, Parking, RoadKindLimit } from './types.js';
import { VEHICLE_FOOTPRINT } from './vehicles.js';
import type { WalkGrid } from './walk-grid.js';

/**
 * The layout checks (spec: docs/superpowers/specs/2026-11-07-big-map-design.md, section 2). Each issue names the
 * check, the place, the item and where it is, so a map author can find it and move it.
 */

export type CheckName =
  | 'plot-overlap'
  | 'plot-on-road'
  | 'plot-in-water'
  | 'plot-slope'
  | 'plot-in-legacy'
  | 'plot-faces-away'
  | 'door-unreachable'
  | 'building-unsound'
  | 'road-disconnected'
  | 'road-grade'
  | 'road-over-water'
  | 'bend-too-tight'
  | 'route-broken'
  | 'stop-unserved'
  | 'route-too-narrow'
  | 'jeep-only'
  | 'unreachable'
  | 'parking-on-road'
  | 'parking-blocked'
  | 'parking-overlap'
  | 'plant-misplaced'
  | 'kadavu-dry'
  | 'ferry-bank'
  | 'legacy-dead-end'
  | 'water-climbs'
  | 'water-over-bank'
  | 'parking-unanchored'
  | 'animal-home'
  | 'cart-route'
  | 'bus-stand'
  | 'solid-overlap'
  | 'loose-in-solid'
  | 'overhead-too-low'
  | PowerCheck
  | PumpCheck
  | RoadsideCheck;

export interface WorldIssue {
  check: CheckName;
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

/** The steepest grade each road kind may climb (rise over run). */
export const GRADE_LIMIT: Readonly<Record<RoadKindLimit, number>> = {
  main: 0.08,
  village: 0.1,
  laterite: 0.12,
  mud: 0.15,
  jeep: 0.25,
};
/** A plot's natural ground may vary this much (m) before levelling it would need a cut. */
const PLOT_RELIEF = 2.5;
/** Plots are kept this far (m) inside their setback. */
const SETBACK = 1;
/** The tightest centreline radius a bus or lorry takes (m). */
const BUS_RADIUS = 9;
const BEND_SPAN = 4;
const JUNCTION_CLEAR = 6;
const ROUTE_WIDTH = 3.5;
const DOOR_STEP = 1;
const DOOR_CLEAR = 1.5;
const ITEM_CLEAR = 2.5;
const PATH_CLEAR = 1;
const LANDING = 1.5;
const KADAVU_PROBE = 2;
const STOP_MATCH = 2;
const SHED_FRONT = 0.8;
/** Water may rise this much (m) along its line before it counts as climbing (sampling and rounding)… */
const CLIMB = 0.05;
/** …and stand this far over its bank. */
const OVER_BANK = 0.01;
/** A parked land vehicle stands within this (m) of what it is anchored to. */
const ANCHOR_REACH = 1.5;
/** Within this of a wall (m), the walk grid's blocking is the wall's (its walker margin on 1 m cells). */
const WALL_MARGIN = 1.5;
/** Someone reaches a parked vehicle from open ground this near its middle (m): beside a cycle leaning on a wall. */
const PARKING_REACH = 1.5;
/** Hens, dogs and cats live within this of a home's door (m); cows and goats this near a field, or up on the hill. */
const HOME_REACH = 20;
const GRAZE_REACH = 50;
const HILL_RISE = 5;
/** A lane of today's village counts as reaching the legacy edge within this (m)… */
const EDGE_TOUCH = 0.5;
/** …and as carried on when a world road or footpath passes within this of its end there (m). */
const LANE_JOIN = 3;

/** A road or lane of today's village, as village.ts gives it. */
interface Lane {
  id: string;
  area: Area;
}
const LEGACY_LANES: readonly Lane[] = [...village.roads, ...village.paths];

/** Where each lane meets the legacy area's edge: the middle of each of its sides lying on the edge. */
function legacyEnds(
  legacy: Area,
  lanes: readonly Lane[],
): (Spot & { id: string })[] {
  return lanes.flatMap(({ id, area }) => {
    const x = (area.minX + area.maxX) / 2;
    const z = (area.minZ + area.maxZ) / 2;
    const on = (a: number, b: number) => Math.abs(a - b) <= EDGE_TOUCH;
    return [
      ...(on(area.minZ, legacy.minZ) ? [{ id, x, z: legacy.minZ }] : []),
      ...(on(area.maxZ, legacy.maxZ) ? [{ id, x, z: legacy.maxZ }] : []),
      ...(on(area.minX, legacy.minX) ? [{ id, x: legacy.minX, z }] : []),
      ...(on(area.maxX, legacy.maxX) ? [{ id, x: legacy.maxX, z }] : []),
    ];
  });
}

/** Within reach of the main region: the walk grid is 1 m, so a point counts when a cell centre within `reach` m is. */
function reachable(grid: WalkGrid, p: Spot, reach = 1): boolean {
  const r = Math.ceil(reach);
  for (let dx = -r; dx <= r; dx += 1)
    for (let dz = -r; dz <= r; dz += 1) {
      const x = Math.floor(p.x + dx) + 0.5;
      const z = Math.floor(p.z + dz) + 0.5;
      if (
        Math.hypot(x - p.x, z - p.z) <= reach &&
        grid.regionAt(x, z) === grid.mainRegion
      )
        return true;
    }
  return false;
}

type Issue = (
  check: CheckName,
  place: string,
  item: string,
  at: Spot,
  message: string,
) => void;

const footprintOf = (plot: PlacedPlot): Area => ({
  minX: plot.placed.plot.minX + SETBACK,
  maxX: plot.placed.plot.maxX - SETBACK,
  minZ: plot.placed.plot.minZ + SETBACK,
  maxZ: plot.placed.plot.maxZ - SETBACK,
});

function* samples(area: Area, step: number): Generator<Spot> {
  for (let x = area.minX; x <= area.maxX + 1e-9; x += step)
    for (let z = area.minZ; z <= area.maxZ + 1e-9; z += step) yield { x, z };
}

const inside = (a: Area, p: Spot) =>
  p.x >= a.minX && p.x <= a.maxX && p.z >= a.minZ && p.z <= a.maxZ;

/** The nearest point of a polyline to `p`. */
function nearestOnLine(points: readonly Spot[], p: Spot): Spot & { d: number } {
  let best = { x: p.x, z: p.z, d: Number.POSITIVE_INFINITY };
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((p.x - a.x) * vx + (p.z - a.z) * vz) / (vx * vx + vz * vz || 1),
      ),
    );
    const x = a.x + vx * t;
    const z = a.z + vz * t;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best.d) best = { x, z, d };
  }
  return best;
}

const roadLine = (road: BuiltRoad): Spot[] =>
  Array.from(road.x, (x, i) => ({ x, z: road.z[i] ?? 0 }));

const distanceToPath = (path: Footpath, p: Spot) =>
  nearestOnLine(path.points, p).d;

/** Evenly from −half to half, at most 0.5 m apart, both ends included. */
const spread = (half: number): number[] => {
  const n = Math.max(1, Math.ceil((2 * half) / 0.5));
  return Array.from({ length: n + 1 }, (_, i) => -half + (2 * half * i) / n);
};

/**
 * A parked vehicle's body: sample points over it at most 0.5 m apart, edges included (`inset` m in from them), and
 * whether it holds a point.
 */
function bodyOf(
  parking: Pick<Parking, 'vehicle' | 'x' | 'z' | 'heading'>,
  inset = 0,
) {
  const size = VEHICLE_FOOTPRINT[parking.vehicle];
  const fx = Math.sin(parking.heading);
  const fz = Math.cos(parking.heading);
  const points: Spot[] = [];
  for (const a of spread(Math.max(0, size.length / 2 - inset)))
    for (const b of spread(Math.max(0, size.width / 2 - inset)))
      points.push({
        x: parking.x + fx * a + fz * b,
        z: parking.z + fz * a - fx * b,
      });
  const holds = (p: Spot) => {
    const dx = p.x - parking.x;
    const dz = p.z - parking.z;
    return (
      Math.abs(dx * fx + dz * fz) <= size.length / 2 &&
      Math.abs(dx * fz - dz * fx) <= size.width / 2
    );
  };
  return { size, points, holds };
}

/** Whether (x, z) is on a road's carriageway (`shoulder` adds the shoulders). */
function onCarriageway(
  world: CompiledWorld,
  p: Spot,
  shoulder: boolean,
  hit = newHit(),
): boolean {
  if (!roadAt(world.network, p.x, p.z, hit)) return false;
  const road = world.network.roads[hit.road];
  if (!road) return false;
  const reach =
    road.section.width / 2 + (shoulder ? road.section.shoulder.width : 0);
  return hit.beyond === 0 && Math.abs(hit.across) < reach;
}

function checkPlots(world: CompiledWorld, grid: WalkGrid, issue: Issue): void {
  const { plots, legacy, land } = world;
  const hit = newHit();
  plots.forEach((a, i) => {
    const id = a.plot.id;
    const at = { x: a.plot.x, z: a.plot.z };
    for (const b of plots.slice(i + 1))
      if (plotsOverlap(a.placed.plot, b.placed.plot))
        issue(
          'plot-overlap',
          a.place,
          id,
          at,
          `shares ground with ${b.plot.id}`,
        );
    const footprint = footprintOf(a);
    for (const p of samples(footprint, 1))
      if (onCarriageway(world, p, true, hit)) {
        issue(
          'plot-on-road',
          a.place,
          id,
          p,
          'stands on a carriageway or shoulder',
        );
        break;
      }
    for (const p of samples(footprint, 1))
      if (land.waterAt(p.x, p.z) > 0) {
        issue('plot-in-water', a.place, id, p, 'stands in water');
        break;
      }
    let low = Number.POSITIVE_INFINITY;
    let high = Number.NEGATIVE_INFINITY;
    for (const p of samples(a.placed.plot, 2)) {
      const h = land.rawAt(p.x, p.z);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
    if (high - low > PLOT_RELIEF)
      issue(
        'plot-slope',
        a.place,
        id,
        at,
        `ground varies ${(high - low).toFixed(1)} m`,
      );
    if (legacy && plotsOverlap(a.placed.plot, legacy))
      issue('plot-in-legacy', a.place, id, at, "stands in today's village");
    checkFrontage(world, a, issue);
    for (const door of doorwaysOf(a.placed)) {
      const step = {
        x: door.x + door.nx * DOOR_STEP,
        z: door.z + door.nz * DOOR_STEP,
      };
      if (!reachable(grid, step))
        issue(
          'door-unreachable',
          a.place,
          door.id,
          step,
          'nobody can walk to this door',
        );
    }
    const report = checkBuilding(a.placed.layout);
    if (!sound(report))
      issue(
        'building-unsound',
        a.place,
        id,
        at,
        Object.entries(report)
          .filter(([, list]) => list.length > 0)
          .map(([name, list]) => `${name}: ${list.join('; ')}`)
          .join(' | '),
      );
  });
}

/** Plots whose building the kit could not lay out at all. */
function checkUnbuilt(world: CompiledWorld, issue: Issue): void {
  for (const u of world.unbuilt)
    issue('building-unsound', u.place, u.id, u, u.message);
}

function checkFrontage(
  world: CompiledWorld,
  a: PlacedPlot,
  issue: Issue,
): void {
  const centre = { x: a.plot.x, z: a.plot.z };
  const road = world.network.roads.find((r) => r.id === a.plot.frontage);
  const path = world.footpaths.find((f) => f.id === a.plot.frontage);
  const line = road ? roadLine(road) : path?.points;
  if (!line) {
    issue(
      'plot-faces-away',
      a.place,
      a.plot.id,
      centre,
      `no road or path ${a.plot.frontage}`,
    );
    return;
  }
  const near = nearestOnLine(line, centre);
  const front = turnDirection(a.placed.placement, { x: 0, z: 1 });
  const dot =
    ((near.x - centre.x) * front.x + (near.z - centre.z) * front.z) /
    (near.d || 1);
  if (dot < 0.5)
    issue(
      'plot-faces-away',
      a.place,
      a.plot.id,
      centre,
      `its front does not face ${a.plot.frontage}`,
    );
}

/** The built routes, an out-and-back run's back run too (`<id>/back`), or an issue for each that cannot be built. */
function builtRoutes(
  world: CompiledWorld,
  issue: Issue,
): { id: string; route: Route }[] {
  const out: { id: string; route: Route }[] = [];
  const runs = world.routes.flatMap((config) => [
    { id: config.id, legs: config.legs, loop: config.loop },
    ...(config.stands?.length === 2
      ? [{ id: `${config.id}/back`, legs: backLegs(config.legs), loop: false }]
      : []),
  ]);
  for (const run of runs) {
    try {
      out.push({
        id: run.id,
        route: buildRoute(world.network, run.legs, run.loop),
      });
    } catch (error) {
      if (!(error instanceof RoadError)) throw error;
      issue('route-broken', 'links', run.id, { x: 0, z: 0 }, error.message);
    }
  }
  return out;
}

function checkRoads(world: CompiledWorld, issue: Issue): void {
  const { network, land } = world;
  const configs = new Map(world.roads.map((r) => [r.id, r]));
  // Connected for vehicles: every node reached from the first along the network's own roads.
  const reached = new Set<number>([0]);
  const queue = [0];
  const reach = (m: number) => {
    if (reached.has(m)) return;
    reached.add(m);
    queue.push(m);
  };
  while (queue.length > 0) {
    const n = queue.pop() ?? 0;
    for (const r of network.nodes[n]?.roads ?? []) {
      const road = network.roads[r];
      if (!road) continue;
      reach(road.from);
      reach(road.to);
    }
  }
  network.nodes.forEach((node, i) => {
    if (!reached.has(i))
      issue(
        'road-disconnected',
        'links',
        node.id,
        node,
        'no road leads here from the rest',
      );
  });

  for (const road of network.roads) {
    const config = configs.get(road.id);
    const place = config?.place ?? 'links';
    const a = network.nodes[road.from];
    const b = network.nodes[road.to];
    if (!a || !b) continue;
    const kind: RoadKindLimit = config?.jeepOnly ? 'jeep' : road.kind;
    const grade = Math.abs(b.height - a.height) / road.length;
    if (grade > GRADE_LIMIT[kind])
      issue(
        'road-grade',
        place,
        road.id,
        a,
        `climbs ${(grade * 100).toFixed(1)} % (limit ${GRADE_LIMIT[kind] * 100} %)`,
      );
    if (config?.jeepOnly && road.kind !== 'mud' && road.kind !== 'laterite')
      issue(
        'jeep-only',
        place,
        road.id,
        a,
        'a jeep trail must be mud or laterite',
      );
    for (let s = 0; s <= road.length; s += 2) {
      const p = pointOn(road, s);
      if (land.waterAt(p.x, p.z) <= 0) continue;
      const covered = road.features.some(
        (f) =>
          (f.kind === 'bridge' && s >= f.from - 1 && s <= f.to + 1) ||
          (f.kind === 'culvert' && Math.abs(s - f.s) <= CULVERT.length / 2),
      );
      if (!covered) {
        issue(
          'road-over-water',
          place,
          road.id,
          p,
          'crosses water without a bridge or culvert',
        );
        break;
      }
    }
  }

  const routes = builtRoutes(world, issue);
  const routeRoads = new Set(
    world.routes.flatMap((r) => r.legs.map((l) => l.road)),
  );
  for (const road of network.roads) {
    if (!routeRoads.has(road.id)) continue;
    for (let s = 0; s + BEND_SPAN <= road.length; s += 1) {
      const p = pointOn(road, s);
      const q = pointOn(road, s + BEND_SPAN);
      const turn = Math.abs(
        Math.atan2(p.dx * q.dz - p.dz * q.dx, p.dx * q.dx + p.dz * q.dz),
      );
      if (turn === 0 || BEND_SPAN / turn >= BUS_RADIUS) continue;
      const nearJunction = network.nodes.some(
        (n) =>
          n.junction &&
          Math.hypot(n.x - p.x, n.z - p.z) < n.radius + JUNCTION_CLEAR,
      );
      if (nearJunction) continue;
      issue(
        'bend-too-tight',
        configs.get(road.id)?.place ?? 'links',
        road.id,
        p,
        `radius ${(BEND_SPAN / turn).toFixed(1)} m, a bus needs ${BUS_RADIUS}`,
      );
      break;
    }
  }
  for (const config of world.routes)
    for (const leg of config.legs) {
      const road = network.roads.find((r) => r.id === leg.road);
      if (
        road &&
        (road.section.width < ROUTE_WIDTH || configs.get(road.id)?.jeepOnly)
      )
        issue(
          'route-too-narrow',
          'links',
          `${config.id}/${leg.road}`,
          pointOn(road, 0),
          `${road.section.width} m is too narrow for a ${config.vehicle}`,
        );
    }

  const served: Spot[] = routes.flatMap(({ route }) =>
    route.stops.map((along) => {
      const i = indexAt(route, along);
      return { x: route.x[i] ?? 0, z: route.z[i] ?? 0 };
    }),
  );
  for (const road of network.roads)
    for (const f of road.features) {
      if (f.kind !== 'bus-stop') continue;
      const p = pointOn(road, f.s);
      if (!served.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < STOP_MATCH))
        issue(
          'stop-unserved',
          configs.get(road.id)?.place ?? 'links',
          road.id,
          p,
          'no route stops here on its left',
        );
    }
}

function checkReach(world: CompiledWorld, grid: WalkGrid, issue: Issue): void {
  const reach = (
    place: string,
    item: string,
    p: Spot,
    what: string,
    within = 1,
  ) => {
    if (!reachable(grid, p, within))
      issue('unreachable', place, item, p, `nobody can walk to this ${what}`);
  };
  for (const spot of world.spots)
    reach(spot.place, spot.id, spot, `${spot.kind} spot`);
  for (const place of world.config.places)
    reach(place.id, `${place.id}-spawn`, place.spawn, 'spawn');
  for (const k of world.kadavus)
    reach(
      k.place,
      k.id,
      { x: k.x - k.facing.x * LANDING, z: k.z - k.facing.z * LANDING },
      'kadavu',
    );
  for (const p of world.parking)
    if (p.vehicle !== 'vanji')
      reach(p.place, p.id, p, 'parking', PARKING_REACH);
  // A pump house's door, or a cart's handles, from the field side.
  for (const p of world.pumps)
    reach(
      p.place,
      p.id,
      {
        x: p.x + p.fx * (p.depth / 2 + DOOR_STEP),
        z: p.z + p.fz * (p.depth / 2 + DOOR_STEP),
      },
      'pump set',
    );
  for (const shed of roadStructures(world.network).sheds) {
    const front = {
      x: shed.x + shed.fx * (shed.depth / 2 + SHED_FRONT),
      z: shed.z + shed.fz * (shed.depth / 2 + SHED_FRONT),
    };
    reach(
      'links',
      `shed@${world.network.roads[shed.road]?.id ?? '?'}`,
      front,
      'bus shed',
    );
  }
}

function checkParking(
  world: CompiledWorld,
  grid: WalkGrid,
  issue: Issue,
): void {
  const hit = newHit();
  const solids = world.plots.flatMap((p) => groundSolids(p.placed));
  /**
   * A vehicle's body may not stand in a wall or water, nor on ground the walk grid finds steep. The walk grid also
   * grows walls by a walker's radius (and to whole metres), so near a wall only the wall itself counts: a vehicle
   * stands against it.
   */
  const blockedFor = (p: Spot) => {
    if (world.land.waterAt(p.x, p.z) > 0) return true;
    let nearWall = false;
    for (const box of solids) {
      const d = toBox(p, box);
      if (d === 0) return true;
      if (d < WALL_MARGIN) nearWall = true;
    }
    return !nearWall && grid.blockedAt(p.x, p.z);
  };
  const bodies = world.parking.map((p) => ({ parking: p, ...bodyOf(p) }));
  bodies.forEach((a, i) => {
    const { parking } = a;
    if (parking.vehicle === 'vanji') {
      if (world.land.waterAt(parking.x, parking.z) < 0.3)
        issue(
          'parking-blocked',
          parking.place,
          parking.id,
          parking,
          'a vanji must lie in water',
        );
    } else {
      if (a.points.some((p) => onCarriageway(world, p, false, hit)))
        issue(
          'parking-on-road',
          parking.place,
          parking.id,
          parking,
          'stands on a carriageway',
        );
      if (a.points.some((p) => blockedFor(p)))
        issue(
          'parking-blocked',
          parking.place,
          parking.id,
          parking,
          'its body meets a wall, water or a steep bank',
        );
    }
    for (const b of bodies.slice(i + 1)) {
      const reach =
        Math.hypot(a.size.length, a.size.width) / 2 +
        Math.hypot(b.size.length, b.size.width) / 2;
      if (
        Math.hypot(a.parking.x - b.parking.x, a.parking.z - b.parking.z) > reach
      )
        continue;
      if (a.points.some(b.holds) || b.points.some(a.holds))
        issue(
          'parking-overlap',
          parking.place,
          parking.id,
          parking,
          `overlaps ${b.parking.id}`,
        );
    }
  });
}

/** The least plan distance from a point to a box (0 inside). */
const toBox = (p: Spot, b: Area) =>
  Math.hypot(
    Math.max(b.minX - p.x, 0, p.x - b.maxX),
    Math.max(b.minZ - p.z, 0, p.z - b.maxZ),
  );

/** Each parked vehicle against its anchor: a land vehicle within ANCHOR_REACH of its wall, drive, yard or kerb; a vanji at a kadavu. */
function checkAnchors(world: CompiledWorld, issue: Issue): void {
  for (const u of world.unparked)
    issue('parking-unanchored', u.place, u.id, { x: 0, z: 0 }, u.message);
  const plots = new Map(world.plots.map((p) => [p.plot.id, p.placed]));
  for (const parking of world.parking) {
    const { at } = parking;
    const unanchored = (message: string) =>
      issue('parking-unanchored', parking.place, parking.id, parking, message);
    if ('kadavu' in at !== (parking.vehicle === 'vanji')) {
      unanchored('only a vanji ties at a kadavu, and a vanji only there');
      continue;
    }
    if ('kadavu' in at) continue;
    const { points } = bodyOf(parking);
    if ('stand' in at) {
      const road = world.network.roads.find((r) => r.id === at.stand);
      const line = road ? roadLine(road) : [];
      const gap =
        Math.min(...points.map((p) => nearestOnLine(line, p).d)) -
        (road?.section.width ?? 0) / 2;
      if (gap > ANCHOR_REACH)
        unanchored(`stands ${gap.toFixed(1)} m off the edge of ${at.stand}`);
      continue;
    }
    const building = plots.get(at.plot);
    const solids = building ? groundSolids(building) : [];
    const gap = Math.min(
      ...points.flatMap((p) => solids.map((b) => toBox(p, b))),
    );
    if (gap > ANCHOR_REACH)
      unanchored(`stands ${gap.toFixed(1)} m from ${at.plot}`);
  }
}

/** Each water line's surface along it: never rising downstream, never over its banks. */
function checkWaterLines(world: CompiledWorld, issue: Issue): void {
  const places = new Map(world.water.map((w) => [w.id, w.place]));
  for (const line of world.land.lines) {
    const place = places.get(line.id) ?? 'links';
    const at = (i: number) => ({ x: line.x[i] ?? 0, z: line.z[i] ?? 0 });
    let low = Number.POSITIVE_INFINITY;
    for (let i = 0; i < line.surface.length; i += 1) {
      const level = line.surface[i] ?? 0;
      if (level > low + CLIMB) {
        issue(
          'water-climbs',
          place,
          line.id,
          at(i),
          `rises ${(level - low).toFixed(2)} m by ${(line.s[i] ?? 0).toFixed(0)} m along`,
        );
        break;
      }
      low = Math.min(low, level);
    }
    for (let i = 0; i < line.surface.length; i += 1) {
      const over = (line.surface[i] ?? 0) - (line.bank[i] ?? 0);
      if (over > OVER_BANK) {
        issue(
          'water-over-bank',
          place,
          line.id,
          at(i),
          `stands ${over.toFixed(2)} m over its bank ${(line.s[i] ?? 0).toFixed(0)} m along`,
        );
        break;
      }
    }
  }
}

/** Each animal home on open ground anyone can reach: hens, dogs and cats by a home, cows and goats by paddy, a grove or on the hill. */
/** Loose things stand clear of solids, and what hangs over a way is high enough to duck under (obstacle brain). */
function checkLoose(world: CompiledWorld, issue: Issue): void {
  for (const t of world.loose.things)
    if (isWorldSolidAt(world, t.x, t.z, LOOSE[t.kind].radius, 'walker'))
      issue('loose-in-solid', t.place, t.id, t, 'stands in a wall or a solid');
  for (const o of world.loose.overheads) {
    const land = world.heightAt(o.shape.x, o.shape.z);
    if (o.bottom - land < LIMITS.duck * ADULT.height)
      issue(
        'overhead-too-low',
        o.place,
        o.id,
        o.shape,
        `hangs ${(o.bottom - land).toFixed(2)} m over the land: too low to duck under`,
      );
  }
}

function checkAnimals(
  world: CompiledWorld,
  grid: WalkGrid,
  issue: Issue,
): void {
  const homes = world.spots.filter((s) => s.kind === 'home');
  const parts = [...world.config.places, world.config.links];
  const fields: Area[] = [
    ...parts.flatMap((p) => (p.paddy ?? []).map((f) => f.area)),
    ...parts.flatMap((p) => (p.greenery ?? []).map((g) => g.area)),
    // Today's village's own fields, when it is part of this world.
    ...(world.legacy ? village.paddy.fields : []),
  ];
  for (const a of world.animals) {
    const wrong = (message: string) =>
      issue('animal-home', a.place, a.id, a, message);
    if (grid.blockedAt(a.x, a.z) || world.land.waterAt(a.x, a.z) > 0)
      wrong('stands in water, a wall or on a steep bank');
    else if (!reachable(grid, a)) wrong('nobody can walk to it');
    else if (a.animal === 'cow' || a.animal === 'goat') {
      const grazing =
        fields.some((f) => toBox(a, f) <= GRAZE_REACH) ||
        world.land.rawAt(a.x, a.z) >= world.config.land.plain + HILL_RISE;
      if (!grazing) wrong('no field or hillside to graze near it');
    } else {
      const home = Math.min(
        ...homes.map((h) => Math.hypot(h.x - a.x, h.z - a.z)),
      );
      if (home > HOME_REACH)
        wrong(`its nearest home is ${home.toFixed(0)} m away`);
    }
  }
}

/** Plants against what they must keep clear of (also used on hand-made plants in tests). */
export function checkPlants(
  world: CompiledWorld,
  plants: readonly Plant[],
): WorldIssue[] {
  const found: WorldIssue[] = [];
  const footprints = world.plots.map(footprintOf);
  const doors = world.plots.flatMap((p) => doorwaysOf(p.placed));
  const items: (Spot & { id: string })[] = [...world.spots, ...world.parking];
  const hit = newHit();
  for (const plant of plants) {
    const why = footprints.some((f) => inside(f, plant))
      ? 'inside a building'
      : onCarriageway(world, plant, true, hit)
        ? 'on a carriageway or shoulder'
        : world.footpaths.some(
              (f) => distanceToPath(f, plant) < f.width / 2 + PATH_CLEAR,
            )
          ? 'on a footpath'
          : doors.some(
                (d) =>
                  Math.hypot(
                    d.x + d.nx * DOOR_STEP - plant.x,
                    d.z + d.nz * DOOR_STEP - plant.z,
                  ) < DOOR_CLEAR,
              )
            ? 'in front of a door'
            : items.some(
                  (i) => Math.hypot(i.x - plant.x, i.z - plant.z) < ITEM_CLEAR,
                )
              ? `on ${items.find((i) => Math.hypot(i.x - plant.x, i.z - plant.z) < ITEM_CLEAR)?.id ?? 'an item'}`
              : '';
    if (why)
      found.push({
        check: 'plant-misplaced',
        place: plant.zone,
        item: `${plant.kind}@${plant.zone}`,
        x: plant.x,
        z: plant.z,
        message: why,
      });
  }
  return found;
}

function checkWater(world: CompiledWorld, grid: WalkGrid, issue: Issue): void {
  const { land } = world;
  for (const k of world.kadavus) {
    let wet = false;
    for (let d = 0; d <= KADAVU_REACH && !wet; d += 0.25)
      wet = land.waterAt(k.x + k.facing.x * d, k.z + k.facing.z * d) > 0;
    if (!wet)
      issue('kadavu-dry', k.place, k.id, k, 'its steps do not reach water');
    if (
      grid.blockedAt(
        k.x - k.facing.x * KADAVU_PROBE,
        k.z - k.facing.z * KADAVU_PROBE,
      )
    )
      issue('kadavu-dry', k.place, k.id, k, 'its top is not on open ground');
  }
  const byId = new Map<string, Placed<{ x: number; z: number }>>(
    world.kadavus.map((k) => [k.id, k]),
  );
  for (const ferry of world.ferries) {
    const a = byId.get(ferry.from);
    const b = byId.get(ferry.to);
    if (!a || !b) {
      issue(
        'ferry-bank',
        'links',
        ferry.id,
        a ?? b ?? { x: 0, z: 0 },
        'a kadavu it names does not exist',
      );
      continue;
    }
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    let wet = false;
    for (let t = 0; t <= length && !wet; t += 1)
      wet =
        land.waterAt(
          a.x + ((b.x - a.x) * t) / length,
          a.z + ((b.z - a.z) * t) / length,
        ) > 0;
    if (!wet)
      issue(
        'ferry-bank',
        'links',
        ferry.id,
        a,
        'its kadavus are on the same bank',
      );
  }
}

/**
 * Today's roads and lanes (village.ts, as areas) that run to the legacy area's edge, each against the new map: its
 * end on the edge must have a world road or footpath within LANE_JOIN to carry it on, or it dead-ends at the seam.
 */
export function checkLegacyEnds(
  world: CompiledWorld,
  lanes: readonly Lane[],
): WorldIssue[] {
  const { legacy } = world;
  if (!legacy) return [];
  const place = world.config.places.find((p) => p.legacy)?.id ?? 'links';
  const lines: Spot[][] = [
    ...world.network.roads.map(roadLine),
    ...world.footpaths.map((f) => [...f.points]),
  ];
  return legacyEnds(legacy, lanes)
    .filter(
      (end) => !lines.some((line) => nearestOnLine(line, end).d <= LANE_JOIN),
    )
    .map((end) => ({
      check: 'legacy-dead-end',
      place,
      item: end.id,
      x: end.x,
      z: end.z,
      message:
        "ends at the edge of today's village with no road or path to carry it on",
    }));
}

/** A stand's bays keep this far (m) from the edge of every junction's patch. */
const STAND_JUNCTION_CLEAR = 25;

/**
 * The bus stands (plan B2): every bus route names its stands (an out-and-back run's home on its first leg, on the left
 * going out, and far on its last, on the left coming back, so a bus waits facing the way it leaves; a loop's one stand
 * on the left of its way); each stand's bays hold every bus whose route names it, end to end, on its road, clear of
 * the junctions' patches and of parked vehicles.
 */
function checkStands(world: CompiledWorld, issue: Issue): void {
  for (const u of world.unstood)
    issue('bus-stand', u.place, u.id, { x: 0, z: 0 }, u.message);
  const { network } = world;
  const stands = new Map(world.busStands.map((s) => [s.id, s]));
  const buses = new Map<string, number>();
  for (const route of world.routes) {
    if (route.vehicle !== 'bus') continue;
    const at = { x: 0, z: 0 };
    const ids = route.stands ?? [];
    if (ids.length === 0) {
      issue(
        'bus-stand',
        'links',
        route.id,
        at,
        'a bus route needs its stands: home and far out and back, or one on a loop',
      );
      continue;
    }
    if (route.loop && ids.length !== 1) {
      issue(
        'bus-stand',
        'links',
        route.id,
        at,
        'a loop has one stand, where it waits between rounds',
      );
      continue;
    }
    if (!route.loop && ids.length !== 2) {
      issue(
        'bus-stand',
        'links',
        route.id,
        at,
        'an out-and-back run has two stands, home and far',
      );
      continue;
    }
    const first = route.legs[0];
    const last = route.legs[route.legs.length - 1];
    ids.forEach((id, k) => {
      const stand = stands.get(id);
      const item = `${route.id}/${id}`;
      if (!stand) {
        issue('bus-stand', 'links', item, at, `no bus stand ${id}`);
        return;
      }
      buses.set(id, (buses.get(id) ?? 0) + route.count);
      const { road, side } = stand.config;
      if (route.loop) {
        if (!route.legs.some((l) => l.road === road && leftOf(l.dir) === side))
          issue(
            'bus-stand',
            stand.place,
            item,
            stand,
            `the stand must be on the left of a leg of the loop (${road} ${side})`,
          );
        return;
      }
      const leg = k === 0 ? first : last;
      const name = k === 0 ? 'home' : 'far';
      if (!leg || leg.road !== road) {
        const why = k === 0 ? 'first leg' : 'last leg';
        issue(
          'bus-stand',
          stand.place,
          item,
          stand,
          `the ${name} stand must be on the ${why} (${leg?.road ?? 'none'}), for the bus to wait facing ${k === 0 ? 'out' : 'back'}`,
        );
        return;
      }
      // Home: waits facing out along the first leg; far: facing back, the last leg the other way.
      const dir = k === 0 ? leg.dir : leg.dir === 1 ? -1 : 1;
      if (leftOf(dir) !== side)
        issue(
          'bus-stand',
          stand.place,
          item,
          stand,
          `the ${name} stand must be on the left of ${road} going ${k === 0 ? 'out' : 'back'}, for the bus to wait facing ${k === 0 ? 'out' : 'back'}`,
        );
    });
  }

  const parked = world.parking
    .filter((p) => p.vehicle !== 'vanji')
    .map((p) => ({ parking: p, ...bodyOf(p) }));
  for (const stand of world.busStands) {
    const need = buses.get(stand.id) ?? 0;
    const { bays } = stand.config;
    if (bays < need)
      issue(
        'bus-stand',
        stand.place,
        stand.id,
        stand,
        `${bays} bay${bays === 1 ? '' : 's'} for ${need} buses`,
      );
    const road = network.roads.find((r) => r.id === stand.config.road);
    if (!road) continue;
    if (stand.from < 0 || stand.to > road.length) {
      issue(
        'bus-stand',
        stand.place,
        stand.id,
        stand,
        `its bays run off the end of ${road.id}`,
      );
      continue;
    }
    const near = junctionNear(world, stand, road);
    if (near)
      issue(
        'bus-stand',
        stand.place,
        stand.id,
        near.at,
        `its bays come within ${STAND_JUNCTION_CLEAR} m of the junction at ${near.node} (${near.gap.toFixed(1)} m from its patch)`,
      );
    const met = new Set<string>();
    for (const s of stand.bays) {
      const p = pointOn(road, s, stand.across);
      const bus = bodyOf({
        vehicle: 'bus',
        x: p.x,
        z: p.z,
        heading: Math.atan2(p.dx, p.dz),
      });
      for (const other of parked) {
        if (met.has(other.parking.id)) continue;
        if (Math.hypot(other.parking.x - p.x, other.parking.z - p.z) > BUS_BAY)
          continue;
        if (bus.points.some(other.holds) || other.points.some(bus.holds)) {
          met.add(other.parking.id);
          issue(
            'bus-stand',
            stand.place,
            stand.id,
            p,
            `its bays meet ${other.parking.id} parked there`,
          );
        }
      }
    }
  }
}

/** The first junction whose patch comes within STAND_JUNCTION_CLEAR of a stand's bays (sampled each metre). */
function junctionNear(
  world: CompiledWorld,
  stand: PlacedBusStand,
  road: BuiltRoad,
): { node: string; at: Spot; gap: number } | undefined {
  for (let s = stand.from; s <= stand.to + 1e-9; s += 1) {
    const p = pointOn(road, Math.min(s, stand.to), stand.across);
    for (const n of world.network.nodes) {
      if (!n.junction) continue;
      const gap = Math.hypot(n.x - p.x, n.z - p.z) - n.radius;
      if (gap < STAND_JUNCTION_CLEAR) return { node: n.id, at: p, gap };
    }
  }
  return undefined;
}

/** Every layout issue in the world, sorted by check, place and item. */
export function checkWorld(world: CompiledWorld, grid: WalkGrid): WorldIssue[] {
  const found: WorldIssue[] = [];
  const issue: Issue = (check, place, item, at, message) =>
    found.push({ check, place, item, x: at.x, z: at.z, message });
  checkPlots(world, grid, issue);
  checkUnbuilt(world, issue);
  checkRoads(world, issue);
  checkStands(world, issue);
  checkReach(world, grid, issue);
  checkParking(world, grid, issue);
  checkAnchors(world, issue);
  checkWater(world, grid, issue);
  checkWaterLines(world, issue);
  checkAnimals(world, grid, issue);
  checkLoose(world, issue);
  found.push(...checkPlants(world, world.plants));
  found.push(...checkLegacyEnds(world, LEGACY_LANES));
  found.push(...checkPower(world));
  found.push(...checkPumps(world));
  found.push(...checkRoadside(world));
  found.push(...checkCarts(world));
  found.push(...checkSolids(world));
  return found.sort(
    (a, b) =>
      a.check.localeCompare(b.check) ||
      a.place.localeCompare(b.place) ||
      a.item.localeCompare(b.item),
  );
}
