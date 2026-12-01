import { isDeepWater } from '../walk-world.js';
import type { CompiledWorld } from '../world/compile.js';
import { buildCellIndex, near, type CellIndex } from '../world/index-grid.js';
import { boundsOf, touches, worldSolids } from '../world/solids.js';
import type { Ground } from './react.js';
import type { Obstacle } from './shape.js';

/**
 * The big map's obstacles in 3D for the obstacle rule (docs/superpowers/specs/2026-11-12-obstacle-brain-design.md,
 * section 2): the building kit's own boxes at their real heights, the other world solids at theirs, and what hangs
 * low over the ways.
 */

/** Anything with no stated height stands this tall: a wall (m). */
const WALL = 10;
/** A building box resting this near its floor counts as solid down to the land (m). */
const RESTS = 0.3;
/** Building boxes this far over the floor are upstairs, out of reach (m). */
const UPSTAIRS = 2;
/** A top this high over the land or less can be stood on (m). */
export const STAND_MAX = 1.2;
const CELL = 8;

export interface ObstacleField {
  obstacles: readonly Obstacle[];
  /** Obstacles that drive off (parked vehicles, resting carts): the walk grid leaves them to the live query. */
  moving: ReadonlySet<Obstacle>;
  index: CellIndex;
}

function buildingObstacles(world: CompiledWorld): Obstacle[] {
  return world.plots.flatMap(({ plot, placed }) => {
    const ground = placed.placement.y;
    const floor = ground + placed.layout.config.plinth;
    return placed.solids
      .filter((b) => b.part !== 'sign' && b.minY <= floor + UPSTAIRS)
      .map((b) => ({
        id: plot.id,
        shape: {
          round: false as const,
          x: (b.minX + b.maxX) / 2,
          z: (b.minZ + b.maxZ) / 2,
          ux: 1,
          uz: 0,
          hu: (b.maxX - b.minX) / 2,
          hv: (b.maxZ - b.minZ) / 2,
        },
        bottom: b.minY <= floor + RESTS ? ground : b.minY,
        top: b.maxY,
        ...(b.part === 'step' || b.part === 'stair'
          ? { steps: true as const }
          : {}),
      }));
  });
}

const built = new WeakMap<CompiledWorld, ObstacleField>();

/** The world's obstacles in 3D, gathered and filed by cell on first ask. */
export function obstacleField(world: CompiledWorld): ObstacleField {
  let field = built.get(world);
  if (field) return field;
  const moving = new Set<Obstacle>();
  const others = worldSolids(world).solids.flatMap((solid): Obstacle[] => {
    // Walkers open gates; buildings come from their own boxes.
    if (solid.kind === 'building' || solid.gate) return [];
    const land = world.heightAt(solid.shape.x, solid.shape.z);
    const o: Obstacle = {
      id: solid.id,
      shape: solid.shape,
      bottom: land,
      top: land + (solid.height ?? WALL),
    };
    if (solid.kind === 'parked' || solid.kind === 'bullock-cart') moving.add(o);
    return [o];
  });
  const overheads = world.loose.overheads.map(
    (o): Obstacle => ({
      id: o.id,
      shape: o.shape,
      bottom: o.bottom,
      top: o.top,
    }),
  );
  const obstacles = [...buildingObstacles(world), ...others, ...overheads];
  field = {
    obstacles,
    moving,
    index: buildCellIndex(
      obstacles.map((o) => boundsOf(o.shape)),
      CELL,
    ),
  };
  built.set(world, field);
  return field;
}

/** Calls `visit` with each obstacle filed in a cell the circle at (x, z) reaches (one may come more than once). */
export function forEachObstacle(
  field: ObstacleField,
  x: number,
  z: number,
  radius: number,
  visit: (o: Obstacle) => void,
): void {
  const size = field.index.size;
  for (
    let c = Math.floor((x - radius) / size);
    c <= Math.floor((x + radius) / size);
    c += 1
  )
    for (
      let r = Math.floor((z - radius) / size);
      r <= Math.floor((z + radius) / size);
      r += 1
    )
      for (const i of near(field.index, (c + 0.5) * size, (r + 0.5) * size)) {
        const o = field.obstacles[i];
        if (o) visit(o);
      }
}

/** Height (m) of what a body stands on at (x, z): the land, or the top of a floor, step or ledge there. */
export function standHeightAt(
  world: CompiledWorld,
  x: number,
  z: number,
): number {
  const land = world.heightAt(x, z);
  let best = land;
  forEachObstacle(obstacleField(world), x, z, 0, (o) => {
    if (
      o.bottom <= land + 0.05 &&
      o.top > best &&
      o.top - land <= STAND_MAX &&
      touches(o.shape, x, z, 1e-6)
    )
      best = o.top;
  });
  return best;
}

const grounds = new WeakMap<CompiledWorld, Ground>();

/** The `Ground` the rule reads over a compiled world (deep water as the walk world has it). */
export function groundOf(world: CompiledWorld): Ground {
  let ground = grounds.get(world);
  if (!ground) {
    const field = obstacleField(world);
    ground = {
      standAt: (x, z) => standHeightAt(world, x, z),
      near: (x, z, radius, visit) =>
        forEachObstacle(field, x, z, radius, visit),
      wet: (x, z) => isDeepWater({ x, z }),
    };
    grounds.set(world, ground);
  }
  return ground;
}
