import { isVillageSolid } from '../village.js';
import { newHit, roadAt } from '../road/network.js';
import type { CompiledWorld } from './compile.js';
import { doorwaysOf } from './doors.js';
import { LEGACY_FADE } from './land.js';
import { LIMITS, bodyMass } from '../obstacle/body.js';
import { LOOSE } from '../obstacle/shape.js';
import { obstacleField } from '../obstacle/field.js';
import { boundsOf, touches, type SolidShape } from './solids.js';

export interface WalkGrid {
  minX: number;
  minZ: number;
  columns: number;
  rows: number;
  /** 1 where a walker cannot stand. */
  blocked: Uint8Array;
  /**
   * What is stood on over the land, in 5 cm units (0 the land): plinths, steps, ledges (obstacle brain). A move between
   * cells whose tops differ is a step, a climb or too high, by the walker's height.
   */
  top: Uint8Array;
  /** Per cell, `MARK.loose` where a loose thing (a kudam, a stool…) is kept (walked round if there is room) and
   * `MARK.stepped` where a building's front steps or stair treads are (a rise into or out of it is walked, not climbed). */
  marks: Uint8Array;
  /** The room under something overhead, over the land, in 5 cm units (0 nothing): a clothesline, a low bough or beam. */
  head: Uint8Array;
  /** The cell at a point (−1 outside). */
  cellAt(x: number, z: number): number;
  /** Each open cell's connected region (−1 blocked); ferries join regions. */
  region: Int32Array;
  mainRegion: number;
  blockedAt(x: number, z: number): boolean;
  /** The region at a point (−1 blocked or outside). */
  regionAt(x: number, z: number): number;
}

const CELL = 1;
const RADIUS = 0.3;
const STEEP = 0.35;
const SLOPE_CELL = 2;
const WET = 0.15;
const LANDING = 1.5;
/** How far either side of a doorway's hole the way through is kept open (m). */
const DOOR_REACH = 1.2;
/** How far past a water line's edge its earth banks may reach, which a footpath's planks span (m). */
const BANK_SPAN = 6;
/** The grid's walls and limits are for the shortest adult (the grandmother look, 1.52 m × 0.96). */
export const GRID_ADULT = 1.46;
/** Heights in the grid's `top` and `head` are in these units (m). */
export const HEIGHT_UNIT = 0.05;
/** The bits of `WalkGrid.marks`. */
export const MARK = { loose: 1, stepped: 2 } as const;
/** The tallest villager (the man look, 1.7 m × 1.04): headroom over this is not kept. */
const TALLEST = 1.77;
/** A wall: a rectangle narrower than a cell across, at least a cell long (posts and poles are not). */
const thin = (o: { shape: SolidShape }) =>
  !o.shape.round &&
  2 * Math.min(o.shape.hu, o.shape.hv) < CELL &&
  2 * Math.max(o.shape.hu, o.shape.hv) >= CELL;
const units = (m: number) =>
  Math.max(1, Math.min(255, Math.round(m / HEIGHT_UNIT)));

export function buildWalkGrid(world: CompiledWorld): WalkGrid {
  const { bounds, land, network, legacy } = world;
  const minX = Math.floor(bounds.minX);
  const minZ = Math.floor(bounds.minZ);
  const columns = Math.ceil(bounds.maxX - minX) + 1;
  const rows = Math.ceil(bounds.maxZ - minZ) + 1;
  const blocked = new Uint8Array(columns * rows);
  const cellOf = (x: number, z: number) => {
    const c = Math.floor((x - minX) / CELL);
    const r = Math.floor((z - minZ) / CELL);
    return c < 0 || r < 0 || c >= columns || r >= rows ? -1 : r * columns + c;
  };

  // Cells of a box grown by `grow` m, with their middles.
  const forCells = (
    shape: SolidShape,
    grow: number,
    visit: (i: number, x: number, z: number) => void,
  ) => {
    const b = boundsOf(shape);
    for (
      let c = Math.max(0, Math.floor(b.minX - grow - minX));
      c <= Math.min(columns - 1, Math.floor(b.maxX + grow - minX));
      c += 1
    )
      for (
        let r = Math.max(0, Math.floor(b.minZ - grow - minZ));
        r <= Math.min(rows - 1, Math.floor(b.maxZ + grow - minZ));
        r += 1
      ) {
        const x = minX + c + 0.5;
        const z = minZ + r + 0.5;
        if (touches(shape, x, z, Math.max(grow, 1e-6)))
          visit(r * columns + c, x, z);
      }
  };
  // The obstacle field (obstacle/field.ts), for the shortest adult standing on the land: walls block (grown by the
  // walker's radius), what is stood on sets the cells' tops, what hangs low sets their headroom. Parked vehicles and
  // resting carts drive off: the grid (which the parking checks ask) leaves them to the live query.
  const field = obstacleField(world);
  // Buildings' walls keep the walker's radius: the doorway pass opens their doors, and things stand against them.
  const plotIds = new Set(world.plots.map((p) => p.plot.id));
  const standTop = new Uint8Array(columns * rows);
  const marks = new Uint8Array(columns * rows);
  const head = new Uint8Array(columns * rows);
  for (const o of field.obstacles) {
    if (field.moving.has(o)) continue;
    const land = world.heightAt(o.shape.x, o.shape.z);
    const above = o.bottom - land;
    if (above > LIMITS.step * GRID_ADULT) {
      if (above >= TALLEST + LIMITS.headroom) continue;
      const low = above < LIMITS.duck * GRID_ADULT;
      forCells(o.shape, RADIUS, (i) => {
        if (low) blocked[i] = 1;
        else head[i] = Math.min(head[i] || 255, units(above));
      });
    } else if (o.top - land > LIMITS.climb * GRID_ADULT)
      // A wall thinner than a cell can stand between two cell middles with neither within a walker's radius of it:
      // grown by half a cell it blocks one of them, so no path crosses it (a substation's wall, 2026-11-14).
      forCells(
        o.shape,
        thin(o) && !plotIds.has(o.id) ? Math.max(RADIUS, CELL / 2) : RADIUS,
        (i) => {
          blocked[i] = 1;
        },
      );
    else if (o.top - land > 0.02) {
      forCells(o.shape, 0, (i) => {
        standTop[i] = Math.max(standTop[i] ?? 0, units(o.top - land));
      });
      // Steps are shallower than a cell: mark every cell they reach, so the rise they climb is walked.
      if (o.steps)
        forCells(o.shape, CELL / 2, (i) => {
          marks[i] = (marks[i] ?? 0) | MARK.stepped;
        });
    }
  }
  // Loose things: walked round if there is room; one too heavy for the grid's adult to push (an ural) blocks.
  const heavy = LIMITS.push * bodyMass({ height: GRID_ADULT, radius: RADIUS });
  for (const thing of world.loose.things) {
    const size = LOOSE[thing.kind];
    const at = cellOf(thing.x, thing.z);
    if (size.mass > heavy) {
      if (at >= 0) blocked[at] = 1;
      forCells(
        { round: true, x: thing.x, z: thing.z, r: size.radius },
        RADIUS,
        (i) => {
          blocked[i] = 1;
        },
      );
    } else if (at >= 0) marks[at] = (marks[at] ?? 0) | MARK.loose;
  }
  // Doorways: a way through each wall where a door stands, from outside to inside.
  for (const { placed } of world.plots)
    for (const door of doorwaysOf(placed))
      for (let d = -DOOR_REACH; d <= DOOR_REACH; d += 0.25) {
        const i = cellOf(door.x + door.nx * d, door.z + door.nz * d);
        if (i >= 0) blocked[i] = 0;
      }
  // Footpaths cross water on planks or stepping stones: their cells are never blocked by water.
  const plank = new Uint8Array(columns * rows);
  for (const path of world.footpaths)
    for (let k = 1; k < path.points.length; k += 1) {
      const a = path.points[k - 1];
      const b = path.points[k];
      if (!a || !b) continue;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const half = path.width / 2;
      for (let s = 0; s <= length; s += 0.5) {
        const x = a.x + ((b.x - a.x) * s) / length;
        const z = a.z + ((b.z - a.z) * s) / length;
        for (let dx = -half; dx <= half; dx += 0.5)
          for (let dz = -half; dz <= half; dz += 0.5) {
            const i = cellOf(x + dx, z + dz);
            if (i >= 0) plank[i] = 1;
          }
      }
    }

  // Where water can stand: within a water line's half-width or in a pond (the land's own rule for `waterAt`), so the
  // land is asked only there. A cell counts when any part of it may be wet. A channel's earth banks lie within
  // BANK_SPAN of its edge: a footpath's planks span them too.
  const wettable = new Uint8Array(columns * rows);
  const banked = new Uint8Array(columns * rows);
  const parts = [...world.config.places, world.config.links];
  for (const line of parts.flatMap((p) => p.water ?? []))
    for (let k = 1; k < line.points.length; k += 1) {
      const a = line.points[k - 1];
      const b = line.points[k];
      if (!a || !b) continue;
      const wetReach = line.width / 2 + CELL;
      const reach = line.width / 2 + BANK_SPAN;
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const span = vx * vx + vz * vz || 1;
      for (
        let c = Math.max(0, Math.floor(Math.min(a.x, b.x) - reach - minX));
        c <=
        Math.min(columns - 1, Math.ceil(Math.max(a.x, b.x) + reach - minX));
        c += 1
      )
        for (
          let r = Math.max(0, Math.floor(Math.min(a.z, b.z) - reach - minZ));
          r <= Math.min(rows - 1, Math.ceil(Math.max(a.z, b.z) + reach - minZ));
          r += 1
        ) {
          const x = minX + c + 0.5;
          const z = minZ + r + 0.5;
          const t = Math.max(
            0,
            Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / span),
          );
          const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
          if (d < reach) banked[r * columns + c] = 1;
          if (d < wetReach) wettable[r * columns + c] = 1;
        }
    }
  // Ponds, and round today's village, where the ground holds today's canal within LEGACY_FADE of its edge (land.ts).
  const wet = (x0: number, x1: number, z0: number, z1: number) => {
    for (
      let c = Math.max(0, Math.floor(x0 - CELL - minX));
      c <= Math.min(columns - 1, Math.ceil(x1 + CELL - minX));
      c += 1
    )
      for (
        let r = Math.max(0, Math.floor(z0 - CELL - minZ));
        r <= Math.min(rows - 1, Math.ceil(z1 + CELL - minZ));
        r += 1
      )
        wettable[r * columns + c] = 1;
  };
  if (legacy)
    wet(
      legacy.minX - LEGACY_FADE,
      legacy.maxX + LEGACY_FADE,
      legacy.minZ - LEGACY_FADE,
      legacy.maxZ + LEGACY_FADE,
    );
  for (const pond of parts.flatMap((p) => p.ponds ?? []))
    wet(pond.area.minX, pond.area.maxX, pond.area.minZ, pond.area.maxZ);

  // Slope: heights every 2 m, a cell blocked where either neighbour step is steeper than STEEP.
  const sc = Math.ceil(columns / SLOPE_CELL) + 1;
  const sr = Math.ceil(rows / SLOPE_CELL) + 1;
  const heights = new Float64Array(sc * sr);
  for (let r = 0; r < sr; r += 1)
    for (let c = 0; c < sc; c += 1)
      heights[r * sc + c] = world.heightAt(
        minX + c * SLOPE_CELL,
        minZ + r * SLOPE_CELL,
      );
  const hit = newHit();
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < columns; c += 1) {
      const i = r * columns + c;
      if (blocked[i]) continue;
      const x = minX + c + 0.5;
      const z = minZ + r + 0.5;
      const gc = Math.min(sc - 2, Math.floor(c / SLOPE_CELL));
      const gr = Math.min(sr - 2, Math.floor(r / SLOPE_CELL));
      const h = heights[gr * sc + gc] ?? 0;
      const step = Math.max(
        Math.abs((heights[gr * sc + gc + 1] ?? h) - h),
        Math.abs((heights[(gr + 1) * sc + gc] ?? h) - h),
      );
      const inLegacy =
        legacy !== undefined &&
        x >= legacy.minX &&
        x <= legacy.maxX &&
        z >= legacy.minZ &&
        z <= legacy.maxZ;
      // Today's village: its own solids decide, and its own movement rules take its slopes and steps.
      if (inLegacy) {
        if (isVillageSolid({ x, z }, RADIUS)) blocked[i] = 1;
        continue;
      }
      // Steep on the coarse grid: look again at this cell alone (a levelled plot's edge is steep only beside it).
      if (step / SLOPE_CELL > STEEP && !(plank[i] && banked[i])) {
        const fine = Math.max(
          Math.abs(world.heightAt(x + 0.5, z) - world.heightAt(x - 0.5, z)),
          Math.abs(world.heightAt(x, z + 0.5) - world.heightAt(x, z - 0.5)),
        );
        if (fine > STEEP) {
          blocked[i] = 1;
          continue;
        }
      }
      if (wettable[i] && !plank[i] && land.waterAt(x, z) > WET) {
        const onDeck =
          roadAt(network, x, z, hit) &&
          Math.abs(hit.across) <=
            (network.roads[hit.road]?.section.width ?? 0) / 2;
        if (!onDeck) blocked[i] = 1;
      }
    }

  // Regions by flood fill.
  const region = new Int32Array(columns * rows).fill(-1);
  const stack = new Int32Array(columns * rows);
  let label = 0;
  let top = 0;
  const visit = (n: number) => {
    if (!blocked[n] && (region[n] ?? 0) < 0) {
      region[n] = label;
      stack[top++] = n;
    }
  };
  for (let start = 0; start < blocked.length; start += 1) {
    if (blocked[start] || (region[start] ?? -1) >= 0) continue;
    top = 0;
    stack[top++] = start;
    region[start] = label;
    while (top > 0) {
      const i = stack[--top] ?? 0;
      const c = i % columns;
      if (c > 0) visit(i - 1);
      if (c < columns - 1) visit(i + 1);
      if (i >= columns) visit(i - columns);
      if (i + columns < blocked.length) visit(i + columns);
    }
    label += 1;
  }

  // Ferries: join the regions at their two landings.
  const parent = Array.from({ length: label }, (_, i) => i);
  const find = (a: number): number => {
    let r = a;
    while (parent[r] !== r) r = parent[r] ?? r;
    return r;
  };
  const landing = (id: string) => {
    const k = world.kadavus.find((each) => each.id === id);
    return k
      ? cellOf(k.x - k.facing.x * LANDING, k.z - k.facing.z * LANDING)
      : -1;
  };
  for (const ferry of world.ferries) {
    const a = region[landing(ferry.from)] ?? -1;
    const b = region[landing(ferry.to)] ?? -1;
    if (a >= 0 && b >= 0) parent[find(a)] = find(b);
  }
  for (let i = 0; i < region.length; i += 1) {
    const r = region[i] ?? -1;
    if (r >= 0) region[i] = find(r);
  }

  const regionAt = (x: number, z: number) => {
    const i = cellOf(x, z);
    return i < 0 ? -1 : (region[i] ?? -1);
  };
  const spawn = world.config.places[0]?.spawn ?? { x: 0, z: 0 };
  return {
    top: standTop,
    marks,
    head,
    cellAt: cellOf,
    minX,
    minZ,
    columns,
    rows,
    blocked,
    region,
    mainRegion: regionAt(spawn.x, spawn.z),
    blockedAt: (x, z) => {
      const i = cellOf(x, z);
      return i < 0 || blocked[i] === 1;
    },
    regionAt,
  };
}
