import {
  ridgeUnderside,
  toBuilding,
  toVillage,
  type Box,
  type PlacedBuilding,
} from '../buildings/index.js';
import type { CompiledWorld } from './compile.js';
import { buildCellIndex, near, type CellIndex } from './index-grid.js';

/**
 * The big map's buildings as rooms for the indoor camera: the twin of kit-village.ts `kitRoomAt` for the plots the
 * world compiles. Someone within a building's walls gets its floor height and the solids that bound the camera there.
 */

export interface WorldRoom {
  id: string;
  /** The ground floor's height (m): the plot's land plus its plinth. */
  floor: number;
  /** What bounds the camera on the ground storey: walls, pillars and anything taller than a look over it. */
  solids: readonly Box[];
}

/** Furniture lower than this above the floor (m) does not bound the indoor camera (as `kitRoomAt`). */
const CAMERA_OVER = 1.5;
/** Ground-storey boxes start below this above the floor (m): higher ones are upstairs or roof. */
const STOREY = 1.7;
const CELL = 16;

/** An axis-aligned box in world heights (m), for sight lines. */
export interface SightBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface Rooms {
  buildings: readonly {
    id: string;
    placed: PlacedBuilding;
    room: WorldRoom;
    /** Its solids and each roof's bounding box, for the outdoor camera's sight line. */
    sight: readonly SightBox[];
  }[];
  index: CellIndex;
}

/** A building's solids and each roof's bounding box, in world heights (as village-kit-buildings.ts does for today's kit). */
function sightBoxes(placed: PlacedBuilding): SightBox[] {
  const p = placed.placement;
  const boxes: SightBox[] = placed.solids.filter((b) => b.part !== 'sign');
  for (const roof of placed.layout.roofs) {
    const a = toVillage(p, { x: roof.minX, z: roof.minZ });
    const c = toVillage(p, { x: roof.maxX, z: roof.maxZ });
    boxes.push({
      minX: Math.min(a.x, c.x),
      maxX: Math.max(a.x, c.x),
      minZ: Math.min(a.z, c.z),
      maxZ: Math.max(a.z, c.z),
      minY: p.y + roof.eave,
      maxY: p.y + ridgeUnderside(roof) + roof.thickness,
    });
  }
  return boxes;
}

const built = new WeakMap<CompiledWorld, Rooms>();

function roomsOf(world: CompiledWorld): Rooms {
  let rooms = built.get(world);
  if (!rooms) {
    const buildings = world.plots.map(({ plot, placed }) => {
      const floor = placed.placement.y + placed.layout.config.plinth;
      return {
        id: plot.id,
        placed,
        sight: sightBoxes(placed),
        room: {
          id: plot.id,
          floor,
          solids: placed.solids.filter(
            (b) =>
              b.part !== 'plinth' &&
              b.part !== 'step' &&
              b.part !== 'sign' &&
              b.minY < floor + STOREY &&
              b.maxY > floor + CAMERA_OVER,
          ),
        },
      };
    });
    rooms = {
      buildings,
      index: buildCellIndex(
        buildings.map((b) => b.placed.plot),
        CELL,
      ),
    };
    built.set(world, rooms);
  }
  return rooms;
}

/** The big-map building whose walls someone here stands within, if any. */
export function worldRoomAt(
  world: CompiledWorld,
  spot: { x: number; z: number },
): WorldRoom | undefined {
  const { buildings, index } = roomsOf(world);
  for (const i of near(index, spot.x, spot.z)) {
    const building = buildings[i];
    if (!building) continue;
    const local = toBuilding(building.placed.placement, spot);
    const { x, z } = building.placed.layout.half;
    if (Math.abs(local.x) < x && Math.abs(local.z) < z) return building.room;
  }
  return undefined;
}

/** Whether a body `radius` m round here meets one of the room's camera-bounding solids. */
export function isWorldRoomSolid(
  room: WorldRoom,
  spot: { x: number; z: number },
  radius: number,
): boolean {
  return room.solids.some(
    (b) =>
      spot.x > b.minX - radius &&
      spot.x < b.maxX + radius &&
      spot.z > b.minZ - radius &&
      spot.z < b.maxZ + radius,
  );
}

/** The distance along a ray to where it enters a box (0 if it starts inside), or Infinity. */
function rayEnters(
  o: { x: number; y: number; z: number },
  d: { x: number; y: number; z: number },
  b: SightBox,
): number {
  let t0 = 0;
  let t1 = Infinity;
  for (const [od, dd, min, max] of [
    [o.x, d.x, b.minX, b.maxX],
    [o.y, d.y, b.minY, b.maxY],
    [o.z, d.z, b.minZ, b.maxZ],
  ] as const) {
    if (Math.abs(dd) < 1e-12) {
      if (od < min || od > max) return Infinity;
      continue;
    }
    const a = (min - od) / dd;
    const c = (max - od) / dd;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
    if (t0 > t1) return Infinity;
  }
  return t0;
}

/**
 * How far a ray from `from` along the unit `direction` goes before it meets a big-map building (walls, pillars, roofs),
 * up to `far`: the outdoor camera's arm stops short of it.
 */
export function worldSightLine(
  world: CompiledWorld,
  from: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number },
  far: number,
): number {
  const { buildings, index } = roomsOf(world);
  const toX = from.x + direction.x * far;
  const toZ = from.z + direction.z * far;
  const seen = new Set<number>();
  let nearest = far;
  for (
    let c = Math.floor(Math.min(from.x, toX) / index.size);
    c <= Math.floor(Math.max(from.x, toX) / index.size);
    c += 1
  )
    for (
      let r = Math.floor(Math.min(from.z, toZ) / index.size);
      r <= Math.floor(Math.max(from.z, toZ) / index.size);
      r += 1
    )
      for (const i of near(
        index,
        (c + 0.5) * index.size,
        (r + 0.5) * index.size,
      )) {
        if (seen.has(i)) continue;
        seen.add(i);
        for (const box of buildings[i]?.sight ?? []) {
          const hit = rayEnters(from, direction, box);
          if (hit < nearest) nearest = hit;
        }
      }
  return nearest;
}
