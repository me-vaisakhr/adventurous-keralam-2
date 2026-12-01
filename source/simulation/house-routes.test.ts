import { describe, expect, it } from 'vitest';
import { HOUSE_COLLISION } from './house-collision.generated.js';

/**
 * The houses must be walkable as a person walks them, not just squeezable at
 * the movement radius: a 0.9 m route from the front door through the hall to
 * the back door, and every room reachable with 0.3 m of body clearance.
 * Points are in each model's own ground plan (glTF x and z, front toward +z).
 */
const MAIN_ROUTE_CLEARANCE = 0.45;
const ROOM_CLEARANCE = 0.3;
const GRID = 0.05;

const HOUSES = {
  'kerala-house-middle': {
    entry: { x: 0, z: 4.8 },
    route: [
      { x: 0, z: 1.5 },
      { x: 0, z: -4.8 },
      { x: 0, z: -5.65 },
    ],
    rooms: [
      { x: -1.9, z: -1.2 },
      { x: 1.9, z: -1.2 },
      { x: -2.6, z: 0.6 },
    ],
  },
  'kerala-house-upper': {
    entry: { x: 0, z: 6.8 },
    route: [
      { x: 0, z: 2.9 },
      { x: 0, z: -0.5 },
      { x: 0, z: -2.75 },
      { x: 0, z: -5.5 },
    ],
    rooms: [
      { x: -3.0, z: 1.6 },
      { x: 3.5, z: 0.6 },
      { x: -2.7, z: -3.0 },
      { x: 3.0, z: -3.1 },
      { x: -4.75, z: -0.18 },
    ],
  },
} as const;

type Point = { x: number; z: number };

/** Every spot reachable from `start` without coming within `clearance` of a solid. */
function reachable(
  asset: keyof typeof HOUSES,
  clearance: number,
  start: Point,
) {
  const { floors, porches } = HOUSE_COLLISION[asset];
  // Either porch a house may be built with must leave the ways clear.
  const solids = [
    ...HOUSE_COLLISION[asset].solids,
    ...porches.bench,
    ...porches.thinna,
  ];
  const minX = Math.min(...floors.map((f) => f.minX)) - 1;
  const maxX = Math.max(...floors.map((f) => f.maxX)) + 1;
  const minZ = Math.min(...floors.map((f) => f.minZ)) - 2;
  const maxZ = Math.max(...floors.map((f) => f.maxZ)) + 2;
  const width = Math.ceil((maxX - minX) / GRID);
  const height = Math.ceil((maxZ - minZ) / GRID);
  const free = (column: number, row: number) => {
    const x = minX + column * GRID;
    const z = minZ + row * GRID;
    return solids.every((s) => {
      const nx = Math.max(s.minX, Math.min(s.maxX, x));
      const nz = Math.max(s.minZ, Math.min(s.maxZ, z));
      return Math.hypot(x - nx, z - nz) >= clearance;
    });
  };
  const cellOf = (at: Point) => ({
    column: Math.round((at.x - minX) / GRID),
    row: Math.round((at.z - minZ) / GRID),
  });
  const seen = new Uint8Array(width * height);
  const first = cellOf(start);
  const queue = [first];
  seen[first.row * width + first.column] = 1;
  while (queue.length > 0) {
    const cell = queue.pop();
    if (!cell) break;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const column = cell.column + dc;
      const row = cell.row + dr;
      if (column < 0 || row < 0 || column >= width || row >= height) continue;
      const index = row * width + column;
      if (seen[index] || !free(column, row)) continue;
      seen[index] = 1;
      queue.push({ column, row });
    }
  }
  return (at: Point) => {
    const cell = cellOf(at);
    return seen[cell.row * width + cell.column] === 1;
  };
}

describe('house routes', () => {
  for (const [asset, plan] of Object.entries(HOUSES)) {
    const name = asset as keyof typeof HOUSES;
    it(`${asset}: a 0.9 m route runs from the front door to the back`, () => {
      const canReach = reachable(name, MAIN_ROUTE_CLEARANCE, plan.entry);
      for (const point of plan.route)
        expect(canReach(point), `${point.x}, ${point.z}`).toBe(true);
    });
    it(`${asset}: every room is reachable with room to spare`, () => {
      const canReach = reachable(name, ROOM_CLEARANCE, plan.entry);
      for (const point of plan.rooms)
        expect(canReach(point), `${point.x}, ${point.z}`).toBe(true);
    });
  }
});
