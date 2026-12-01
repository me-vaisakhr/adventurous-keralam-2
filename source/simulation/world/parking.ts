import {
  toVillage,
  turnDirection,
  type Box,
  type PlacedBuilding,
} from '../buildings/index.js';
import type { Along } from '../road/kinds.js';
import { pointOn, type BuiltRoad, type RoadNetwork } from '../road/network.js';
import type { Spot } from '../village.js';
import type { Land } from './land.js';
import type {
  Kadavu,
  ParkedPose,
  Parking,
  ParkingConfig,
  VehicleKind,
  WallSide,
} from './types.js';
import { VEHICLE_FOOTPRINT } from './vehicles.js';

/**
 * Parking by anchors: each parked vehicle is placed by what it stands by (a wall, a drive, a yard, a road's edge, a
 * kadavu), the way people really leave them: cycles leaning on a shop's wall, scooters and Bullets on their stands
 * tail to a veranda, autos queued at a stand facing the traffic, cars in the drive, lorries in the yard, vanji tied
 * beside a kadavu's steps.
 */

/** A leaning bicycle's middle stands this far out from the wall (m): its bars touch the wall. */
export const LEAN_OUT = 0.35;
/** How far a leaning bicycle tilts toward the wall (radians, about 12°). */
export const LEAN = (12 * Math.PI) / 180;
/** A two-wheeler on its stand keeps its tail this far from the wall (m). */
const STAND_OUT = 0.4;
/** A Bullet on its side stand leans this far to its left (radians, about 9°); a scooter's centre stand keeps it upright. */
const SIDE_STAND = (9 * Math.PI) / 180;
/** A car keeps this far from the house's side wall in the drive (m). */
const PORCH_OUT = 0.8;
/** A lorry or other vehicle parked along a yard wall keeps this far from it (m). */
const YARD_OUT = 1;
/** Vehicles at a road stand: this far apart, nose to nose (m; a longer vehicle keeps STAND_CLEAR behind the one in front), and this far off the carriageway's edge. */
export const STAND_GAP = 3;
const STAND_CLEAR = 0.4;
const KERB_OUT = 0.2;
/** A kadavu's flight is this wide (the ferry kadavu's 3 m); a vanji tied beside it lies clear of it. */
const FLIGHT_HALF = 1.5;
/** How far down the flight's line (m) the water is looked for, and the depth a moored vanji needs. */
export const KADAVU_REACH = 10;
const MOOR_DEPTH = 0.4;
/** A ground-level solid: what a person or a parked vehicle meets, below this over the plinth (m). */
const HEAD = 1.7;

const TWO_WHEELERS: ReadonlySet<VehicleKind> = new Set([
  'bicycle',
  'scooter',
  'motorcycle',
]);

const OUT: Readonly<Record<WallSide, Spot>> = {
  front: { x: 0, z: 1 },
  back: { x: 0, z: -1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

/** What the anchors can name. */
export interface Anchors {
  /** A plot's building by plot id. */
  building(id: string): PlacedBuilding | undefined;
  network: RoadNetwork;
  kadavus: readonly Kadavu[];
  land: Pick<Land, 'waterAt'>;
}

/** A building's ground-level solids: what a parked vehicle stands against or clear of. */
export function groundSolids(placed: PlacedBuilding): Box[] {
  const top = placed.placement.y + placed.layout.config.plinth + HEAD;
  return placed.solids.filter((box) => box.part !== 'sign' && box.minY < top);
}

/** A wall seen from outside, in the building's frame: its outward normal, its rightward direction, how far out its outermost ground solid stands from the middle, and half its length. */
function faceOf(placed: PlacedBuilding, side: WallSide) {
  const out = OUT[side];
  const right = { x: out.z, z: -out.x };
  const half = placed.layout.half;
  const line = Math.max(
    ...placed.layout.boxes
      .filter(
        (b) =>
          b.part !== 'sign' &&
          b.part !== 'step' &&
          b.minY < placed.layout.config.plinth + HEAD,
      )
      .map(
        (b) =>
          Math.max(b.minX * out.x, b.maxX * out.x) +
          Math.max(b.minZ * out.z, b.maxZ * out.z),
      ),
  );
  return {
    out,
    right,
    line,
    half: out.x === 0 ? half.x : half.z,
  };
}

const headingOf = (d: Spot) => Math.atan2(d.x, d.z);

/** A vehicle's right in the plan, facing `heading`. */
const rightOf = (heading: number): Spot => ({
  x: -Math.cos(heading),
  z: Math.sin(heading),
});

interface Placed {
  x: number;
  z: number;
  heading: number;
  pose: ParkedPose;
  roll: number;
}

/** A point `out` m out from a wall and `along` m along it (building frame), and directions, in the world. */
export function onWall(
  placed: PlacedBuilding,
  side: WallSide,
  out: number,
  along: number,
) {
  const face = faceOf(placed, side);
  const at = toVillage(placed.placement, {
    x: face.out.x * (face.line + out) + face.right.x * along,
    z: face.out.z * (face.line + out) + face.right.z * along,
  });
  return {
    at,
    out: turnDirection(placed.placement, face.out),
    right: turnDirection(placed.placement, face.right),
    face,
  };
}

function againstWall(
  placed: PlacedBuilding,
  config: ParkingConfig,
  side: WallSide,
  along: number | undefined,
  lean: boolean,
): Placed {
  const size = VEHICLE_FOOTPRINT[config.vehicle];
  const face = faceOf(placed, side);
  // The front's door is in its middle: by default a vehicle stands at its right-hand end.
  const a = along ?? (side === 'front' ? face.half - size.length / 2 - 0.3 : 0);
  if (lean) {
    const w = onWall(placed, side, LEAN_OUT, a);
    const heading = headingOf(w.right);
    // Toward the wall is −out: the lean goes to whichever side of the bicycle that is.
    const r = rightOf(heading);
    const towardWall = -(r.x * w.out.x + r.z * w.out.z);
    return {
      ...w.at,
      heading,
      pose: 'lean',
      roll: Math.sign(towardWall) * LEAN,
    };
  }
  if (TWO_WHEELERS.has(config.vehicle)) {
    const w = onWall(placed, side, STAND_OUT + size.length / 2, a);
    return {
      ...w.at,
      heading: headingOf(w.out),
      pose: 'stand',
      roll: config.vehicle === 'motorcycle' ? -SIDE_STAND : 0,
    };
  }
  const w = onWall(placed, side, YARD_OUT + size.width / 2, a);
  return { ...w.at, heading: headingOf(w.right), pose: 'wheels', roll: 0 };
}

/** In the drive beside the house's `side` wall, its nose level with the house's front. */
function inPorch(
  placed: PlacedBuilding,
  config: ParkingConfig,
  side: 'left' | 'right',
): Placed {
  const size = VEHICLE_FOOTPRINT[config.vehicle];
  const face = faceOf(placed, side);
  const z = placed.layout.half.z - size.length / 2;
  const at = toVillage(placed.placement, {
    x: face.out.x * (face.line + PORCH_OUT + size.width / 2),
    z,
  });
  return {
    ...at,
    heading: headingOf(turnDirection(placed.placement, OUT.front)),
    pose: 'wheels',
    roll: 0,
  };
}

/** Metres along a road: a number as is, or the point of the road nearest a spot. */
function alongRoad(road: BuiltRoad, s: Along): number {
  if (typeof s === 'number') return s;
  let best = 0;
  let gap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < road.x.length; i += 1) {
    const d = Math.hypot((road.x[i] ?? 0) - s.x, (road.z[i] ?? 0) - s.z);
    if (d < gap) {
      gap = d;
      best = road.s[i] ?? 0;
    }
  }
  return best;
}

function atStand(
  road: BuiltRoad,
  config: ParkingConfig,
  s: Along,
  slot: number,
  side: 'left' | 'right',
): Placed {
  const size = VEHICLE_FOOTPRINT[config.vehicle];
  // Keep left: on the left a vehicle faces the road's own direction, and the queue runs back from slot 0.
  const way = side === 'left' ? 1 : -1;
  const across = -way * (road.section.width / 2 + KERB_OUT + size.width / 2);
  const gap = Math.max(STAND_GAP, size.length + STAND_CLEAR);
  const p = pointOn(road, alongRoad(road, s) - way * slot * gap, across);
  return {
    x: p.x,
    z: p.z,
    heading: headingOf({ x: way * p.dx, z: way * p.dz }),
    pose: 'wheels',
    roll: 0,
  };
}

/**
 * Afloat beside a kadavu: at the foot of its flight (or `side` of it, looking down the steps, clear of it), parallel
 * to the bank, out where the water is deep enough. Undefined when no water lies down the flight's line.
 */
function atKadavu(
  k: Kadavu,
  config: ParkingConfig,
  side: 'left' | 'right' | undefined,
  land: Pick<Land, 'waterAt'>,
): Placed | undefined {
  const size = VEHICLE_FOOTPRINT[config.vehicle];
  const right = { x: -k.facing.z, z: k.facing.x };
  const lateral =
    side === undefined
      ? 0
      : (side === 'right' ? 1 : -1) * (FLIGHT_HALF + size.length);
  const bx = k.x + right.x * lateral;
  const bz = k.z + right.z * lateral;
  let edge: number | undefined;
  for (let d = 0; d <= KADAVU_REACH; d += 0.25) {
    const x = bx + k.facing.x * d;
    const z = bz + k.facing.z * d;
    if (edge === undefined) {
      if (land.waterAt(x, z) > 0) edge = d;
      continue;
    }
    if (d - edge >= size.width / 2 + 0.3 && land.waterAt(x, z) >= MOOR_DEPTH)
      return {
        x,
        z,
        heading: headingOf(right),
        pose: 'afloat',
        roll: 0,
      };
  }
  return undefined;
}

/** Each parking entry placed by its anchor, or the reason it could not be. */
export function placeParking(
  config: ParkingConfig,
  anchors: Anchors,
): Parking | string {
  const at = config.at;
  let placed: Placed | undefined;
  if ('kadavu' in at) {
    const k = anchors.kadavus.find((each) => each.id === at.kadavu);
    if (!k) return `no kadavu ${at.kadavu}`;
    placed = atKadavu(k, config, at.side, anchors.land);
    if (!placed) return `no water down the steps of ${at.kadavu}`;
  } else if ('stand' in at) {
    const road = anchors.network.roads.find((r) => r.id === at.stand);
    if (!road) return `no road ${at.stand}`;
    placed = atStand(road, config, at.s, at.slot, at.side ?? 'left');
  } else {
    const building = anchors.building(at.plot);
    if (!building) return `no plot ${at.plot}`;
    placed =
      'porch' in at
        ? inPorch(building, config, at.side ?? 'right')
        : 'yard' in at
          ? againstWall(building, config, at.yard, at.along, false)
          : againstWall(building, config, at.side, at.along, at.lean ?? false);
  }
  return { id: config.id, vehicle: config.vehicle, at, ...placed };
}
