import {
  AUTHORED_WELLS,
  HOUSE_COLLISION,
  HOUSE_PLACEMENTS,
} from './house-placement.js';
import { reachStance } from './reach.js';
import {
  villageGroundHeightAt,
  villagePlanting,
  type Spot,
} from './village.js';
import { HAND_DIP, kadavuFlights, waterlineUnder } from './water-bodies.js';

/**
 * Water from the well: a household bucket is taken from beside its house's
 * back door, filled at the well's rope, carried (heavier the fuller it is)
 * and used: washing clothes on the alakku kallu, bathing at the well, or
 * watering the plantains. It can be set down on the ground anywhere, water
 * and all, and picked up again there.
 */

/** An aluminium household bucket: what it holds, and what it weighs empty. */
export const BUCKET = { capacityLitres: 10, emptyKg: 1.2 } as const;
/**
 * What a person carries in one hand before it slows and bends them (kg).
 * A full bucket (11 kg) is most of it: they lean and walk slower.
 */
export const CARRY_STRENGTH_KG = 14;
/** At full strength a load slows the walk by this share. */
const LOADED_SLOWDOWN = 0.35;

/** How long each use of the water takes (seconds), and what it uses (litres). */
export const WATER_TASKS = {
  // Swung over, let down, pulled up hand over hand, landed and poured out.
  draw: { seconds: 10, litres: 0 },
  wash: { seconds: 8, litres: 4 },
  bathe: { seconds: 6, litres: 6 },
  plant: { seconds: 3, litres: 2 },
  // At a kadavu: the bucket dipped in and lifted out brimming, or hands and
  // feet rinsed in the canal or the pond.
  dip: { seconds: 3, litres: 0 },
  rinse: { seconds: 6, litres: 0 },
} as const;
export type WaterTask = keyof typeof WATER_TASKS;

/** How far (ground distance) a hand reaches each place (m). */
const REACH = { stand: 0.8, draw: 0.9, wash: 0.9, plant: 1.0 } as const;
/** From a kadavu's bottom step, the water is reached this far ahead (m). */
const KADAVU_WATER_AHEAD = 0.5;
/** A bucket is set down within this of where its carrier stands (m). */
export const SET_DOWN_REACH = 0.6;

/** A household bucket set down on the ground, and the water in it. */
export interface GroundBucket {
  id: string;
  x: number;
  z: number;
  litres: number;
}

export interface BucketStand {
  /** `house:stand`. */
  id: string;
  house: string;
  x: number;
  z: number;
}

/** The well's rope, its washing stone, and which well. */
export interface WellSpots {
  well: number;
  draw: Spot;
  wash: Spot;
  /** The middle of the well, for facing it. */
  centre: Spot;
}

export const BUCKET_STANDS: readonly BucketStand[] = HOUSE_PLACEMENTS.flatMap(
  (placement) =>
    HOUSE_COLLISION[placement.asset].spots
      .filter((spot) => spot.kind === 'bucket-stand')
      .map((spot) => ({
        id: `${placement.id}:${spot.name.replace(/_stand$/, '')}`,
        house: placement.id,
        // Houses face north: their plan is turned half a circle.
        x: placement.x - spot.x,
        z: placement.z - spot.z,
      })),
);

const wellSpot = (kind: 'draw-water' | 'wash-stone') => {
  const spot = HOUSE_COLLISION['kerala-well'].spots.find(
    (each) => each.kind === kind,
  );
  return spot ? { x: spot.x, z: spot.z } : { x: 0, z: 0 };
};

/** How far from a well's middle its drawer stands, at the rope (m). */
export const WELL_DRAW_DISTANCE = Math.hypot(
  wellSpot('draw-water').x,
  wellSpot('draw-water').z,
);

export const WELL_SPOTS: readonly WellSpots[] = AUTHORED_WELLS.map(
  (well, index) => {
    const draw = wellSpot('draw-water');
    const wash = wellSpot('wash-stone');
    return {
      well: index,
      draw: { x: well.x + draw.x, z: well.z + draw.z },
      wash: { x: well.x + wash.x, z: well.z + wash.z },
      centre: { x: well.x, z: well.z },
    };
  },
);

/** What a person carries in a bucket weighs (kg). */
export const carriedKg = (litres: number) => BUCKET.emptyKg + litres;

/** How hard the load is for them: 0 nothing, 1 all their strength. */
export const carryEffort = (litres: number) =>
  Math.min(1, carriedKg(litres) / CARRY_STRENGTH_KG);

/** Their walking speed with this load, as a share of their unloaded speed. */
export const carrySpeedFactor = (litres: number | undefined) =>
  litres === undefined ? 1 : 1 - LOADED_SLOWDOWN * carryEffort(litres);

/** What a hand can do with water here. */
export type WaterSpot =
  | { kind: 'take'; stand: BucketStand }
  | { kind: 'put'; stand: BucketStand }
  | { kind: 'lift'; bucket: GroundBucket }
  | { kind: WaterTask; at: Spot; well?: number };

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The nearest thing to do with water here: take a bucket (empty-handed, at a
 * stand that has one, or one set down on the ground), put it back (at an
 * empty stand), or with a bucket draw water (not full), bathe (full, at the
 * well), wash or water a plantain. Setting a bucket down on the ground is
 * the carrier's own choice of place, never offered here.
 */
export function waterSpotAt(
  at: Spot & { level?: number },
  carrying: { litres: number } | undefined,
  standsEmpty: ReadonlySet<string>,
  grounded: readonly GroundBucket[] = [],
): WaterSpot | undefined {
  if ((at.level ?? 0) > 0) return undefined;
  let best: { spot: WaterSpot; reach: number } | undefined;
  const offer = (spot: WaterSpot, from: Spot, within: number) => {
    const reach = distance(at, from);
    if (reach <= within && (!best || reach < best.reach))
      best = { spot, reach };
  };
  for (const stand of BUCKET_STANDS) {
    const empty = standsEmpty.has(stand.id);
    if (!carrying && !empty) offer({ kind: 'take', stand }, stand, REACH.stand);
    if (carrying && empty) offer({ kind: 'put', stand }, stand, REACH.stand);
  }
  // On a kadavu's bottom step, facing the water.
  for (const flight of kadavuFlights()) {
    const water = {
      x: flight.bottom.x + flight.down.x * KADAVU_WATER_AHEAD,
      z: flight.bottom.z + flight.down.z * KADAVU_WATER_AHEAD,
    };
    // Only where the hands can get down into the water from where one stands.
    const surface = waterlineUnder(water);
    if (
      surface === undefined ||
      !reachStance(surface - HAND_DIP - villageGroundHeightAt(at)).reachable
    )
      continue;
    if (carrying && carrying.litres < BUCKET.capacityLitres)
      offer({ kind: 'dip', at: water }, flight.bottom, REACH.wash);
    offer({ kind: 'rinse', at: water }, flight.bottom, REACH.wash);
  }
  if (!carrying) {
    for (const bucket of grounded)
      offer({ kind: 'lift', bucket }, bucket, REACH.stand);
    return best?.spot;
  }
  const { litres } = carrying;
  for (const well of WELL_SPOTS) {
    if (litres < BUCKET.capacityLitres)
      offer(
        { kind: 'draw', at: well.centre, well: well.well },
        well.draw,
        REACH.draw,
      );
    else
      offer(
        { kind: 'bathe', at: well.centre, well: well.well },
        well.draw,
        REACH.draw,
      );
    if (litres >= WATER_TASKS.wash.litres)
      offer(
        { kind: 'wash', at: well.wash, well: well.well },
        well.wash,
        REACH.wash,
      );
  }
  if (litres >= WATER_TASKS.plant.litres)
    for (const plantain of villagePlanting.plantains)
      offer({ kind: 'plant', at: plantain }, plantain, REACH.plant);
  return best?.spot;
}

/** The water left after a task (drawing fills the bucket). */
export function waterAfter(task: WaterTask, litres: number): number {
  if (task === 'draw' || task === 'dip') return BUCKET.capacityLitres;
  if (task === 'bathe') return 0;
  return Math.max(0, litres - WATER_TASKS[task].litres);
}
