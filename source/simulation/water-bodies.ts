import { AUTHORED_WELLS } from './house-placement.js';
import { landHeightAt } from './land.js';
import { village, WORLD_BOUNDS, type Area, type Spot } from './village.js';

/**
 * The village's water (M8 B1): the canal, the temple pond, each well and
 * each paddy field, with where its surface lies and which way it moves, and
 * the kadavu (laterite bathing steps) down to the canal and the pond. The
 * same on server and client; nothing here reads `village` at load (village.ts
 * imports this file). Spec: docs/superpowers/specs/2026-10-11-paddy-and-water-design.md.
 */
export const WATER = {
  /** The canal's surface lies this far under its rim; its bed this far under that; it flows this fast (m, m/s). */
  canal: { below: 0.55, depth: 0.9, flow: 0.25 },
  pond: { below: 0.55, depth: 1.5 },
  /** A well's water lies this far down its shaft, inside this radius (m). */
  well: { below: 2.4, depth: 4, radius: 0.8 },
  /**
   * Kadavu: steps no taller than `rise`, `tread` deep, ending in a wide
   * bottom step `bottom` deep, standing `wade` under the surface: the
   * last step is ankle-deep, where people stand to wash (m).
   */
  kadavu: { rise: 0.18, tread: 0.3, bottom: 0.6, wade: 0.08 },
} as const;

export type WaterKind = 'canal' | 'pond' | 'well' | 'paddy';

export interface WaterBody {
  id: string;
  kind: WaterKind;
  area: Area;
}

type Side = 'north' | 'south' | 'east' | 'west';

export interface Kadavu {
  id: string;
  /** The body it leads down to. */
  body: string;
  /** The body's edge it stands on, and where along that edge its middle is (x or z). */
  side: Side;
  along: number;
  width: number;
}

/** Three kadavu: two on the canal's south bank (by the bridge, and west), one on the pond's east side. */
export const KADAVU: readonly Kadavu[] = [
  { id: 'canal-bridge', body: 'canal', side: 'south', along: -7, width: 2 },
  { id: 'canal-west', body: 'canal', side: 'south', along: -33, width: 2 },
  { id: 'pond-east', body: 'pond-0', side: 'east', along: -114, width: 2 },
];

const within = (spot: Spot, area: Area) =>
  spot.x >= area.minX &&
  spot.x <= area.maxX &&
  spot.z >= area.minZ &&
  spot.z <= area.maxZ;
const middleOf = (area: Area): Spot => ({
  x: (area.minX + area.maxX) / 2,
  z: (area.minZ + area.maxZ) / 2,
});

let bodies: WaterBody[] | undefined;

/** Every body of water: the canal's walkable stretch, the ponds, the wells, the paddy fields. */
export function waterBodies(): readonly WaterBody[] {
  if (bodies) return bodies;
  const { canal } = village;
  const shaft = WATER.well.radius;
  bodies = [
    {
      id: 'canal',
      kind: 'canal',
      area: {
        ...canal.area,
        minX: Math.max(canal.area.minX, WORLD_BOUNDS.minX),
        maxX: Math.min(canal.area.maxX, WORLD_BOUNDS.maxX),
      },
    },
    ...village.ponds.map((area, index) => ({
      id: `pond-${index}`,
      kind: 'pond' as const,
      area,
    })),
    ...AUTHORED_WELLS.map((well, index) => ({
      id: `well-${index}`,
      kind: 'well' as const,
      area: {
        minX: well.x - shaft,
        maxX: well.x + shaft,
        minZ: well.z - shaft,
        maxZ: well.z + shaft,
      },
    })),
    ...village.paddy.fields.map((area, index) => ({
      id: `paddy-${index}`,
      kind: 'paddy' as const,
      area,
    })),
  ];
  return bodies;
}

/**
 * The height of a body's still surface here (m): the canal follows its
 * graded rim along its length; the others are level.
 */
export function waterlineAt(body: WaterBody, spot: Spot): number {
  const middle = middleOf(body.area);
  switch (body.kind) {
    case 'canal':
      return landHeightAt({ x: spot.x, z: middle.z }) - WATER.canal.below;
    case 'pond':
      return landHeightAt(middle) - WATER.pond.below;
    case 'well':
      return landHeightAt(middle) - WATER.well.below;
    case 'paddy':
      return landHeightAt(middle) - village.paddy.depth;
  }
}

/** The still surface of whatever water lies at this spot (m), if any. */
export function waterlineUnder(spot: Spot): number | undefined {
  const body = waterBodies().find((each) => within(spot, each.area));
  return body && waterlineAt(body, spot);
}

/** Hands reaching into water go this far under its surface (m). */
export const HAND_DIP = 0.03;

/** The canal's flow (m/s): along its length, towards the lower end of its rim. */
export function canalFlow(): Spot {
  const canal = waterBodies().find((body) => body.kind === 'canal');
  if (!canal) return { x: 0, z: 0 };
  const west = waterlineAt(canal, { x: canal.area.minX, z: 0 });
  const east = waterlineAt(canal, { x: canal.area.maxX, z: 0 });
  return { x: west > east ? WATER.canal.flow : -WATER.canal.flow, z: 0 };
}

/** A kadavu laid out: where it starts, which way it goes down, and its points of note. */
export interface KadavuFlight {
  kadavu: Kadavu;
  /** Its whole footprint: the steps and the bottom step. */
  area: Area;
  /** Down the steps, towards the water (unit, on the ground). */
  down: Spot;
  /** The middle of its top edge, at the rim. */
  top: Spot;
  /** The middle of the bottom step. */
  bottom: Spot;
  /** Just past the bottom step, over the water. */
  beyond: Spot;
  /** How far the bottom step is below the rim (m), and in how many steps. */
  drop: number;
  count: number;
  /** The length of the stepped part, before the bottom step (m). */
  run: number;
}

const OUTWARD: Record<Side, Spot> = {
  north: { x: 0, z: -1 },
  south: { x: 0, z: 1 },
  west: { x: -1, z: 0 },
  east: { x: 1, z: 0 },
};

/** Where a kadavu's steps lie, worked out from its body. */
export function kadavuFlight(kadavu: Kadavu): KadavuFlight {
  const body = waterBodies().find((each) => each.id === kadavu.body);
  if (!body) throw new Error(`No water body ${kadavu.body}`);
  const { area } = body;
  const out = OUTWARD[kadavu.side];
  const down = { x: -out.x, z: -out.z };
  const edge: Spot = {
    north: { x: kadavu.along, z: area.minZ },
    south: { x: kadavu.along, z: area.maxZ },
    west: { x: area.minX, z: kadavu.along },
    east: { x: area.maxX, z: kadavu.along },
  }[kadavu.side];
  const below = body.kind === 'pond' ? WATER.pond.below : WATER.canal.below;
  const { rise, tread, bottom, wade } = WATER.kadavu;
  const drop = below + wade;
  const count = Math.ceil(drop / rise);
  const run = count * tread;
  const length = run + bottom;
  const end = { x: edge.x + down.x * length, z: edge.z + down.z * length };
  const half = kadavu.width / 2;
  const across = down.x === 0;
  return {
    kadavu,
    area: {
      minX: Math.min(edge.x, end.x) - (across ? half : 0),
      maxX: Math.max(edge.x, end.x) + (across ? half : 0),
      minZ: Math.min(edge.z, end.z) - (across ? 0 : half),
      maxZ: Math.max(edge.z, end.z) + (across ? 0 : half),
    },
    down,
    top: edge,
    bottom: {
      x: edge.x + down.x * (run + bottom / 2),
      z: edge.z + down.z * (run + bottom / 2),
    },
    beyond: {
      x: end.x + down.x * WATER.kadavu.tread,
      z: end.z + down.z * WATER.kadavu.tread,
    },
    drop,
    count,
    run,
  };
}

let flights: KadavuFlight[] | undefined;

/** Every kadavu, laid out. */
export function kadavuFlights(): readonly KadavuFlight[] {
  flights ??= KADAVU.map(kadavuFlight);
  return flights;
}

/** The kadavu a spot stands on, if any. */
export function kadavuAt(spot: Spot): KadavuFlight | undefined {
  return kadavuFlights().find((flight) => within(spot, flight.area));
}

/**
 * The kadavu's own height here, below the rim (a local height, ≤ 0): a
 * smooth ramp down the steps (they climb smoothly, like house stairs), then
 * the bottom step.
 */
export function kadavuHeightAt(spot: Spot): number | undefined {
  const flight = kadavuAt(spot);
  if (!flight) return undefined;
  const along =
    (spot.x - flight.top.x) * flight.down.x +
    (spot.z - flight.top.z) * flight.down.z;
  return -flight.drop * Math.min(1, Math.max(0, along / flight.run));
}

/**
 * Whether a person `radius` across stands well on a kadavu: clear of its
 * sides and of its far end, so no part of them hangs over the water.
 */
export function standsOnKadavu(spot: Spot, radius: number): boolean {
  return kadavuFlights().some(({ area, down }) => {
    // Its sides and its far end are kept clear by `radius`; its top, at the
    // rim, reaches out by `radius`, so someone stepping on from the bank is on.
    const sideways = down.x === 0;
    const near = (low: number, high: number, towards: number) =>
      towards > 0
        ? { low: low - radius, high: high - radius }
        : towards < 0
          ? { low: low + radius, high: high + radius }
          : { low: low + radius, high: high - radius };
    const x = near(area.minX, area.maxX, sideways ? 0 : down.x);
    const z = near(area.minZ, area.maxZ, sideways ? down.z : 0);
    return (
      spot.x >= x.low && spot.x <= x.high && spot.z >= z.low && spot.z <= z.high
    );
  });
}

/** Every open-water area: the canal and the ponds. */
export function waterAreas(): readonly Area[] {
  return [village.canal.area, ...village.ponds];
}

/** Whether a spot lies over open water (canal, pond, or down a well), not on a kadavu. */
export function overWater(spot: Spot): boolean {
  if (kadavuAt(spot)) return false;
  return (
    waterAreas().some((area) => within(spot, area)) ||
    AUTHORED_WELLS.some(
      (well) =>
        Math.hypot(spot.x - well.x, spot.z - well.z) < WATER.well.radius,
    )
  );
}
