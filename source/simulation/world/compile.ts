import {
  layoutBuilding,
  LayoutError,
  placeBuilding,
  type BuildingConfig,
  type BuildingLayout,
  type PlacedBuilding,
  type Placement,
} from '../buildings/index.js';
import {
  buildNetwork,
  newHit,
  roadAt,
  type RoadNetwork,
} from '../road/network.js';
import { heightAt as roadHeightAt } from '../road/ground.js';
import type { Area, Spot } from '../village.js';
import { scatterGreenery, type Plant } from './greenery.js';
import { doorwaysOf } from './doors.js';
import { buildCellIndex, near } from './index-grid.js';
import { buildLand, type Land } from './land.js';
import { KADAVU_REACH, placeParking } from './parking.js';
import { compilePower } from './power/compile.js';
import { controlRoomPlot } from './power/control-room.js';
import type { PowerNetwork } from './power/network.js';
import { CROWN, PLANT_SCALE, TREE_CLEAR } from './power/rules.js';
import { compileCarts, type CompiledCarts } from './carts/compile.js';
import {
  placePumps,
  type PlacedPump,
  type UnplacedPump,
} from './pumps/compile.js';
import { furnitureClearance } from './roadside/clearance.js';
import { compileRoadside, type Roadside } from './roadside/compile.js';
import { compileLoose, type LooseWorld } from './loose.js';
import { placeBusStand, type PlacedBusStand } from './stands.js';
import type { GreeneryKind } from './types.js';
import type {
  AnimalHome,
  BotSpot,
  Ferry,
  Footpath,
  Kadavu,
  Parking,
  PlaceConfig,
  Plot,
  Prop,
  VehicleRoute,
  WaterLine,
  WorldConfig,
  WorldPart,
  WorldRoad,
} from './types.js';

export type Placed<T> = T & { place: string };

export interface PlacedPlot {
  place: string;
  plot: Plot;
  placed: PlacedBuilding;
}

/** A kadavu, and the water's surface its steps go down to (m): the first water down its line, or its top if none. */
export type PlacedKadavu = Placed<Kadavu> & { water: number };

export interface CompiledWorld {
  config: WorldConfig;
  bounds: Area;
  legacy: Area | undefined;
  land: Land;
  network: RoadNetwork;
  roads: readonly Placed<WorldRoad>[];
  plots: readonly PlacedPlot[];
  /** Plots whose building the kit could not lay out, with its reason. */
  unbuilt: readonly Placed<{
    id: string;
    x: number;
    z: number;
    message: string;
  }>[];
  footpaths: readonly Placed<Footpath>[];
  water: readonly Placed<WaterLine>[];
  kadavus: readonly PlacedKadavu[];
  ferries: readonly Ferry[];
  spots: readonly Placed<BotSpot>[];
  parking: readonly Placed<Parking>[];
  /** Parking whose anchor names nothing there is, or no water, with the reason. */
  unparked: readonly Placed<{ id: string; message: string }>[];
  animals: readonly Placed<AnimalHome>[];
  props: readonly Placed<Prop>[];
  plants: readonly Plant[];
  /** The grid (power/): compiled on first read, like the plants. */
  power: PowerNetwork;
  routes: readonly VehicleRoute[];
  /** The bus stands beside their roads (stands.ts), and those naming no road there is. */
  busStands: readonly PlacedBusStand[];
  unstood: readonly Placed<{ id: string; message: string }>[];
  /** The farm pump sets where their anchors stand them, and those that named nothing there is. */
  pumps: readonly PlacedPump[];
  unpumped: readonly UnplacedPump[];
  /** The roadside furniture (roadside/): compiled on first read, sliding clear of the grid's poles and the plants. */
  roadside: Roadside;
  /** The bullock carts' stands and runs on the roads kit. */
  carts: CompiledCarts;
  /** Loose things by the homes and what hangs low over the ways (loose.ts): compiled on first read. */
  loose: LooseWorld;
  /** The ground anyone stands or drives on (m): road surfaces over the land. */
  heightAt(x: number, z: number): number;
}

const SETBACK = 1;
/** A home's spot stands this far out of its front door (m). */
const HOME_STEP = 1.5;

const at = (plot: Plot, y: number): Placement => ({
  id: plot.id,
  x: plot.x,
  z: plot.z,
  y,
  turns: plot.turns,
  setback: SETBACK,
});
const PATH_CLEAR = 1;
const ITEM_CLEAR = 2.5;
/** Plants keep this far (m) from the step out of each door. */
const DOOR_CLEAR = 2;

/** The list items of a part: everything but its grid, roadside and carts, each gathered by its own compile. */
type ListKey = Exclude<keyof WorldPart, 'power' | 'roadside' | 'carts'>;

function tagged<K extends ListKey>(
  parts: readonly { place: string; part: WorldPart }[],
  key: K,
): Placed<NonNullable<WorldPart[K]>[number]>[] {
  return parts.flatMap(({ place, part }) =>
    (part[key] ?? []).map((item) => ({ ...item, place })),
  );
}

const union = (areas: readonly Area[]): Area => ({
  minX: Math.min(...areas.map((a) => a.minX)),
  maxX: Math.max(...areas.map((a) => a.maxX)),
  minZ: Math.min(...areas.map((a) => a.minZ)),
  maxZ: Math.max(...areas.map((a) => a.maxZ)),
});
const inside = (a: Area, x: number, z: number) =>
  x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ;

/** The distance from (x, z) to a footpath's segment from `a` to `b`. */
function distanceToSegment(a: Spot, b: Spot, x: number, z: number): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const t = Math.max(
    0,
    Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1)),
  );
  return Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
}

/** Cells of the greenery's exclusion indexes (m): a few items, door steps or path segments in each. */
const CLEAR_CELL = 16;

/** Something a plant keeps clear of: within `clear` m of a point, or of a segment from it to `to`. */
interface Keep {
  x: number;
  z: number;
  to?: Spot;
  clear: number;
}

const keepBox = (k: Keep): Area => ({
  minX: Math.min(k.x, k.to?.x ?? k.x) - k.clear,
  maxX: Math.max(k.x, k.to?.x ?? k.x) + k.clear,
  minZ: Math.min(k.z, k.to?.z ?? k.z) - k.clear,
  maxZ: Math.max(k.z, k.to?.z ?? k.z) + k.clear,
});

/**
 * Where no plant grows: today's village, roads, plots, footpaths, water, and round items and door steps. Plots, paths,
 * items and door steps are filed in cell indexes, so each point tests only its few near ones; the costliest test (the
 * water) runs last.
 */
function plantBlocker(
  world: Pick<
    CompiledWorld,
    'legacy' | 'network' | 'plots' | 'footpaths' | 'land'
  >,
  items: readonly Spot[],
  power: PowerNetwork,
): (x: number, z: number, kind: GreeneryKind) => boolean {
  const { legacy, network, land } = world;
  const plots = world.plots.map((p) => p.placed.plot);
  const plotIndex = buildCellIndex(plots, CLEAR_CELL);
  const keeps: Keep[] = [
    ...items.map((i) => ({ x: i.x, z: i.z, clear: ITEM_CLEAR })),
    ...world.plots.flatMap(({ placed }) =>
      doorwaysOf(placed).map((d) => ({
        x: d.x + d.nx,
        z: d.z + d.nz,
        clear: DOOR_CLEAR,
      })),
    ),
    ...world.footpaths.flatMap((f) =>
      f.points.slice(1).flatMap((b, i) => {
        const a = f.points[i];
        return a
          ? [{ x: a.x, z: a.z, to: b, clear: f.width / 2 + PATH_CLEAR }]
          : [];
      }),
    ),
  ];
  const keepIndex = buildCellIndex(keeps.map(keepBox), CLEAR_CELL);
  // The grid: its poles, DP feet and yards kept clear like items; each tree's crown kept off the wires.
  const gridKeeps: Keep[] = [
    ...power.poles.map((p) => ({ x: p.x, z: p.z, clear: ITEM_CLEAR })),
    ...power.stays.map((s) => ({
      x: s.foot.x,
      z: s.foot.z,
      clear: ITEM_CLEAR,
    })),
    ...power.transformers.flatMap((t) =>
      t.poles.map((p) => ({ x: p.x, z: p.z, clear: ITEM_CLEAR + 1 })),
    ),
    ...power.substations.flatMap((s) =>
      s.corners.map((c, i) => {
        const next = s.corners[(i + 1) % s.corners.length] ?? c;
        return { x: c.x, z: c.z, to: next, clear: ITEM_CLEAR };
      }),
    ),
  ];
  const yards = power.substations.map((s) => ({
    minX: Math.min(...s.corners.map((c) => c.x)),
    maxX: Math.max(...s.corners.map((c) => c.x)),
    minZ: Math.min(...s.corners.map((c) => c.z)),
    maxZ: Math.max(...s.corners.map((c) => c.z)),
  }));
  const gridIndex = buildCellIndex(gridKeeps.map(keepBox), CLEAR_CELL);
  const wires = power.spans.flatMap((span) => {
    const w = span.wires[0];
    return w ? [{ a: { x: w.a.x, z: w.a.z }, b: { x: w.b.x, z: w.b.z } }] : [];
  });
  const widest = Math.max(...Object.values(CROWN)) * PLANT_SCALE + TREE_CLEAR;
  const wireIndex = buildCellIndex(
    wires.map((w) => keepBox({ x: w.a.x, z: w.a.z, to: w.b, clear: widest })),
    CLEAR_CELL,
  );
  const hit = newHit();
  return (x, z, kind) =>
    yards.some((y) => inside(y, x, z)) ||
    near(gridIndex, x, z).some((i) => {
      const k = gridKeeps[i];
      if (!k) return false;
      const d = k.to
        ? distanceToSegment(k, k.to, x, z)
        : Math.hypot(k.x - x, k.z - z);
      return d < k.clear;
    }) ||
    (CROWN[kind] > 0 &&
      near(wireIndex, x, z).some((i) => {
        const w = wires[i];
        return (
          w !== undefined &&
          distanceToSegment(w.a, w.b, x, z) <
            CROWN[kind] * PLANT_SCALE + TREE_CLEAR
        );
      })) ||
    (legacy !== undefined && inside(legacy, x, z)) ||
    near(plotIndex, x, z).some((i) => {
      const plot = plots[i];
      return plot !== undefined && inside(plot, x, z);
    }) ||
    near(keepIndex, x, z).some((i) => {
      const k = keeps[i];
      if (!k) return false;
      const d = k.to
        ? distanceToSegment(k, k.to, x, z)
        : Math.hypot(k.x - x, k.z - z);
      return d < k.clear;
    }) ||
    roadAt(network, x, z, hit) ||
    land.waterAt(x, z) > 0;
}

/**
 * Each building config laid out once per realm: configs are data, never changed once made, so the same preset object
 * (or a world compiled again) reuses its layout. A config the kit cannot build keeps its error.
 */
const layouts = new WeakMap<BuildingConfig, BuildingLayout | LayoutError>();
function layoutOnce(config: BuildingConfig): BuildingLayout {
  let made = layouts.get(config);
  if (!made) {
    try {
      made = layoutBuilding(config);
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error;
      made = error;
    }
    layouts.set(config, made);
  }
  if (made instanceof LayoutError) throw made;
  return made;
}

export function compileWorld(config: WorldConfig): CompiledWorld {
  const parts = [
    ...config.places.map((p: PlaceConfig) => ({
      place: p.id,
      part: p,
    })),
    { place: 'links', part: config.links },
  ];
  const legacy = config.places.find((p) => p.legacy)?.legacy;

  // Each plot laid out once; a config the kit cannot build is kept aside for checkWorld to report.
  const unbuilt: Placed<{
    id: string;
    x: number;
    z: number;
    message: string;
  }>[] = [];
  // Each substation's control room stands in its yard as a plot of its own (power/control-room.ts).
  const rooms = parts.flatMap(({ place, part }) =>
    (part.power?.substations ?? []).map((s) => ({
      ...controlRoomPlot(s),
      place,
    })),
  );
  const unplaced = [...tagged(parts, 'plots'), ...rooms].flatMap((plot) => {
    try {
      const layout = layoutOnce(plot.building);
      return [
        { place: plot.place, plot, placed: placeBuilding(layout, at(plot, 0)) },
      ];
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error;
      unbuilt.push({
        place: plot.place,
        id: plot.id,
        x: plot.x,
        z: plot.z,
        message: error.message,
      });
      return [];
    }
  });

  const land = buildLand({
    land: config.land,
    hills: tagged(parts, 'hills'),
    cliffs: tagged(parts, 'cliffs'),
    flats: unplaced.map((p) => p.placed.plot),
    paddy: tagged(parts, 'paddy'),
    water: tagged(parts, 'water'),
    ponds: tagged(parts, 'ponds'),
    ...(legacy ? { legacy } : {}),
  });

  const plots: PlacedPlot[] = unplaced.map(({ place, plot, placed }) => ({
    place,
    plot,
    placed: placeBuilding(
      placed.layout,
      at(plot, land.heightAt(plot.x, plot.z)),
    ),
  }));

  const roads = tagged(parts, 'roads');
  const network = buildNetwork({
    nodes: tagged(parts, 'nodes').map((n) => ({
      ...n,
      height: n.height ?? land.heightAt(n.x, n.z),
    })),
    roads,
    land: land.heightAt,
  });
  // Inside today's village its own ground holds, its road included: a new road ending on the seam (today's road
  // carried on) does not lay its end cap over today's road.
  const heightAt = (x: number, z: number) =>
    legacy &&
    x > legacy.minX &&
    x < legacy.maxX &&
    z > legacy.minZ &&
    z < legacy.maxZ
      ? land.heightAt(x, z)
      : roadHeightAt(network, x, z);

  const footpaths = tagged(parts, 'footpaths');
  const kadavus: PlacedKadavu[] = tagged(parts, 'kadavus').map((k) => {
    let water = heightAt(k.x, k.z);
    for (let d = 0; d <= KADAVU_REACH; d += 0.25) {
      const x = k.x + k.facing.x * d;
      const z = k.z + k.facing.z * d;
      const depth = land.waterAt(x, z);
      if (depth > 0) {
        water = land.heightAt(x, z) + depth;
        break;
      }
    }
    return { ...k, water };
  });
  const homes: Placed<BotSpot>[] = plots.flatMap(({ place, plot, placed }) => {
    const door = doorwaysOf(placed)[0];
    if (!plot.residents || !door) return [];
    return [
      {
        place,
        id: `home-${plot.id}`,
        kind: 'home' as const,
        x: door.x + door.nx * HOME_STEP,
        z: door.z + door.nz * HOME_STEP,
        capacity: plot.residents,
      },
    ];
  });
  const spots = [...tagged(parts, 'spots'), ...homes];
  const byPlot = new Map(plots.map((p) => [p.plot.id, p.placed]));
  const anchors = {
    building: (id: string) => byPlot.get(id),
    network,
    kadavus,
    land,
  };
  const parking: Placed<Parking>[] = [];
  const unparked: Placed<{ id: string; message: string }>[] = [];
  for (const entry of tagged(parts, 'parking')) {
    const placed = placeParking(entry, anchors);
    if (typeof placed === 'string')
      unparked.push({ place: entry.place, id: entry.id, message: placed });
    else parking.push({ ...placed, place: entry.place });
  }
  const busStands: PlacedBusStand[] = [];
  const unstood: Placed<{ id: string; message: string }>[] = [];
  for (const stand of tagged(parts, 'busStands')) {
    const placed = placeBusStand(stand, network);
    if (typeof placed === 'string')
      unstood.push({ place: stand.place, id: stand.id, message: placed });
    else busStands.push(placed);
  }
  const props = tagged(parts, 'props');
  const { pumps, unplaced: unpumped } = placePumps(tagged(parts, 'pumps'), {
    land,
    plain: config.land.plain,
    props,
    water: tagged(parts, 'water'),
    paddy: tagged(parts, 'paddy'),
  });
  const carts = compileCarts(
    parts.flatMap(({ place, part }) =>
      part.carts ? [{ place, carts: part.carts }] : [],
    ),
    network,
  );
  // The grid is compiled on first read: the plants keep off its wires, so reading them compiles it too.
  let grid: PowerNetwork | undefined;
  const site = {
    config,
    network,
    plots,
    parking,
    spots,
    props,
    kadavus,
    footpaths,
    land,
    legacy,
    heightAt,
  };
  const power = () => {
    grid ??= compilePower(site);
    return grid;
  };
  // The plants are the costliest part and only some callers draw them: scattered on first read.
  let plants: readonly Plant[] | undefined;
  const scatter = () =>
    scatterGreenery(
      tagged(parts, 'greenery'),
      plantBlocker(
        { legacy, network, plots, footpaths, land },
        [...kadavus, ...spots, ...parking, ...props, ...pumps, ...carts.slots],
        power(),
      ),
    );
  let roadside: Roadside | undefined;
  const furnish = () =>
    compileRoadside(
      parts.flatMap(({ place, part }) =>
        part.roadside ? [{ place, roadside: part.roadside }] : [],
      ),
      {
        network,
        building: (id) => byPlot.get(id),
        clear: furnitureClearance(
          { network, plots, parking, land, legacy },
          power(),
          // Plants are scattered on first read below; furniture slides clear of their trunks.
          getPlants(),
        ),
      },
    );
  const getPlants = () => {
    plants ??= scatter();
    return plants;
  };

  let loose: LooseWorld | undefined;
  const compiled: CompiledWorld = {
    config,
    bounds: union(config.places.map((p) => p.bounds)),
    legacy,
    land,
    network,
    roads,
    plots,
    unbuilt,
    footpaths,
    water: tagged(parts, 'water'),
    kadavus,
    ferries: config.links.ferries ?? [],
    spots,
    parking,
    unparked,
    animals: tagged(parts, 'animals'),
    props,
    get plants() {
      return getPlants();
    },
    get roadside() {
      roadside ??= furnish();
      return roadside;
    },
    get loose() {
      loose ??= compileLoose(compiled);
      return loose;
    },
    pumps,
    unpumped,
    carts,
    get power() {
      return power();
    },
    routes: config.routes,
    busStands,
    unstood,
    heightAt,
  };
  return compiled;
}
