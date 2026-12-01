import type { InsectKind, InsectPoint } from '@ak/contracts';
import { overWater, waterAreas } from './water-bodies.js';
import { landHeightAt } from './land.js';
import { AUTHORED_WELLS } from './house-placement.js';
import {
  GREENERY,
  onBund,
  village,
  villageGrass,
  villageGroundHeightAt,
  villagePlanting,
  WORLD_BOUNDS,
  type Area,
  type ShrubKind,
  type Spot,
} from './village.js';
import { seedShare } from './insect-flight.js';
import {
  indexWithinKind,
  PLANT_SIZE_SPREAD,
  plantPose,
  pointOnPlant,
} from './plant-pose.js';

/**
 * Somewhere an insect can settle: a flower a butterfly feeds at, or a perch
 * a dragonfly waits on (a grass or rice tip, a well's coping, a bund). Never
 * a water surface.
 */
export interface InsectSpot extends InsectPoint {
  kind: InsectKind;
}

type ModelPoint = readonly [number, number, number];

/**
 * The flower heads on each flowering shrub's model, and on a flowering
 * patch of ground cover (model metres, y up): the tops of the petal
 * clusters, read from the GLBs' vertex colours (art record M7). A
 * butterfly lands on a real flower, turned and sized with its plant.
 */
const SHRUB_FLOWERS: Partial<Record<ShrubKind, readonly ModelPoint[]>> = {
  chembarathi: [
    [0.78, 0.55, 0.24],
    [0.35, 1.17, 0.38],
    [0.04, 1.44, 0.09],
    [0.21, 1.46, 0.51],
    [0.23, 1.75, -0.46],
    [0.48, 0.81, -0.33],
    [0.18, 0.89, -0.29],
    [-0.13, 1.13, 0.05],
    [0.47, 1.29, -0.28],
    [-0.37, 1.26, 0.42],
  ],
  thechi: [
    [-0.26, 0.7, 0.43],
    [0.22, 0.9, -0.08],
    [-0.22, 0.71, -0.32],
    [-0.29, 0.88, -0.01],
    [0.03, 0.65, 0.52],
  ],
  konginipoo: [
    [-0.18, 0.59, -0.64],
    [0.16, 0.7, 0.18],
    [-0.56, 0.42, -0.26],
    [0.83, 0.71, 0.27],
    [0.51, 0.48, 0.15],
    [-0.19, 0.68, 0.04],
    [0.1, 0.51, 0.34],
    [0.46, 0.62, -0.16],
    [0.1, 0.68, -0.31],
    [-0.32, 0.49, 0.57],
    [-0.15, 0.69, -0.2],
  ],
};
const GROUND_FLOWERS: readonly ModelPoint[] = [
  [0.11, 0.25, -0.18],
  [0.25, 0.29, -0.2],
  [-0.32, 0.2, 0.12],
  [0.06, 0.17, 0.34],
];
/** One flowering patch of ground cover in this many offers one of its flowers. */
const GRASS_FLOWER_EVERY = 3;
/** Tall grass on a bank, and rice in a flooded field, top out this high (m). */
const BANK_GRASS_TOP = 0.7;
const RICE_TOP = 0.75;
/**
 * Dragonflies perch on the tall-grass tufts by the water: those within the
 * grass's bank reach, but at least this far back from the edge (m), so a
 * perch stands over the bank, never out over the water below it; every so
 * many of them.
 */
const BANK_CLEAR = 0.6;
const BANK_TUFT_EVERY = 2;
/** Rice-tip perches stand on this grid inside each field (m). */
const RICE_EVERY = 3.5;
/** A ground skimmer sits just on the bund (m), on every so many bund points. */
const ON_GROUND = 0.02;
const BUND_EVERY = 5;
/** The authored well's coping: its top and the middle of its ring (m). */
const COPING_TOP = 0.93;
const COPING_RING = 0.95;
const COPING_PERCHES = 4;
/** Spots are bucketed in squares this wide for nearby lookups (m). */
const BUCKET = 10;
const SALT = { grass: 13 } as const;

const within = (spot: Spot, area: Area) =>
  spot.x >= area.minX &&
  spot.x <= area.maxX &&
  spot.z >= area.minZ &&
  spot.z <= area.maxZ;

function shrubFlowers(): InsectSpot[] {
  const { shrubs } = villagePlanting;
  const order = indexWithinKind(shrubs);
  return shrubs.flatMap((shrub, index) => {
    const pose = plantPose(order[index] ?? 0, PLANT_SIZE_SPREAD.shrubs);
    // Shrubs stand on the land.
    const base = { x: shrub.x, y: landHeightAt(shrub), z: shrub.z };
    return (
      (SHRUB_FLOWERS[shrub.kind] ?? [])
        .map((flower) => ({
          kind: 'butterfly' as const,
          ...pointOnPlant(base, pose, flower),
        }))
        // On a slope, a low flower on the uphill side can sit in the ground.
        .filter(
          (spot) => !overWater(spot) && spot.y > villageGroundHeightAt(spot),
        )
    );
  });
}

function grassFlowers(): InsectSpot[] {
  const tufts = villageGrass();
  const order = indexWithinKind(tufts);
  return tufts.flatMap((tuft, index) => {
    const nth = order[index] ?? 0;
    if (tuft.kind !== 'flowers' || nth % GRASS_FLOWER_EVERY !== 0) return [];
    const flower =
      GROUND_FLOWERS[
        Math.floor(seedShare(nth, SALT.grass) * GROUND_FLOWERS.length)
      ];
    if (!flower) return [];
    const base = { x: tuft.x, y: villageGroundHeightAt(tuft), z: tuft.z };
    const pose = plantPose(nth, PLANT_SIZE_SPREAD.ground);
    // A leaning head can reach over higher ground (a bank, a bund): keep only those above it, as for shrubs.
    const spot = {
      kind: 'butterfly' as const,
      ...pointOnPlant(base, pose, flower),
    };
    return spot.y > villageGroundHeightAt(spot) ? [spot] : [];
  });
}

/** How far a spot lies outside an area, on the ground (0 inside it). */
const outside = (spot: Spot, area: Area) =>
  Math.hypot(
    Math.max(area.minX - spot.x, 0, spot.x - area.maxX),
    Math.max(area.minZ - spot.z, 0, spot.z - area.maxZ),
  );

/** The tips of the tall grass round the canal and the ponds. */
function bankPerches(): InsectSpot[] {
  const waters = waterAreas();
  const { deck } = village.bridge;
  const tufts = villageGrass();
  const order = indexWithinKind(tufts);
  return tufts
    .map((tuft, index) => ({ tuft, nth: order[index] ?? 0 }))
    .filter(({ tuft }) => {
      if (tuft.kind !== 'tall') return false;
      // The canal runs on past the village's edges: only its walkable stretch.
      if (!within(tuft, WORLD_BOUNDS) || within(tuft, deck)) return false;
      const fromWater = Math.min(...waters.map((area) => outside(tuft, area)));
      return fromWater >= BANK_CLEAR && fromWater <= GREENERY.grass.bankReach;
    })
    .filter((_, index) => index % BANK_TUFT_EVERY === 0)
    .map(({ tuft, nth }) => ({
      kind: 'dragonfly' as const,
      x: tuft.x,
      y:
        villageGroundHeightAt(tuft) +
        BANK_GRASS_TOP * plantPose(nth, PLANT_SIZE_SPREAD.ground).size,
      z: tuft.z,
    }));
}

/** Rice tips in the flooded fields, and the bunds between them. */
function paddyPerches(): InsectSpot[] {
  return village.paddy.fields.flatMap((field) => {
    const spots: InsectSpot[] = [];
    let count = 0;
    for (let x = field.minX + RICE_EVERY / 2; x < field.maxX; x += RICE_EVERY)
      for (
        let z = field.minZ + RICE_EVERY / 2;
        z < field.maxZ;
        z += RICE_EVERY
      ) {
        count += 1;
        const bund = onBund({ x, z }, field);
        if (bund && count % BUND_EVERY !== 0) continue;
        spots.push({
          kind: 'dragonfly',
          x,
          y: bund
            ? landHeightAt({ x, z }) + ON_GROUND
            : villageGroundHeightAt({ x, z }) + RICE_TOP,
          z,
        });
      }
    return spots;
  });
}

function wellPerches(): InsectSpot[] {
  return AUTHORED_WELLS.flatMap((well) =>
    Array.from({ length: COPING_PERCHES }, (_, index) => {
      const angle = (2 * Math.PI * (index + 0.5)) / COPING_PERCHES;
      return {
        kind: 'dragonfly' as const,
        x: well.x + Math.cos(angle) * COPING_RING,
        y: landHeightAt(well) + COPING_TOP,
        z: well.z + Math.sin(angle) * COPING_RING,
      };
    }),
  );
}

export interface InsectHabitat {
  readonly spots: readonly InsectSpot[];
  /** Spots of a kind within `radius` of a place on the ground. */
  near(at: Spot, radius: number, kind: InsectKind): InsectSpot[];
}

const bucketKey = (x: number, z: number) =>
  `${Math.floor(x / BUCKET)}:${Math.floor(z / BUCKET)}`;

let habitat: InsectHabitat | undefined;

/** Where insects settle across the village (built once, the same everywhere). */
export function insectHabitat(): InsectHabitat {
  if (habitat) return habitat;
  const spots = [
    ...shrubFlowers(),
    ...grassFlowers(),
    ...bankPerches(),
    ...paddyPerches(),
    ...wellPerches(),
  ];
  const buckets = new Map<string, InsectSpot[]>();
  for (const spot of spots) {
    const key = bucketKey(spot.x, spot.z);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(spot);
    else buckets.set(key, [spot]);
  }
  habitat = {
    spots,
    near(at, radius, kind) {
      const found: InsectSpot[] = [];
      const reach = Math.ceil(radius / BUCKET);
      const column = Math.floor(at.x / BUCKET);
      const row = Math.floor(at.z / BUCKET);
      for (let dx = -reach; dx <= reach; dx += 1)
        for (let dz = -reach; dz <= reach; dz += 1)
          for (const spot of buckets.get(`${column + dx}:${row + dz}`) ?? [])
            if (
              spot.kind === kind &&
              Math.hypot(spot.x - at.x, spot.z - at.z) <= radius
            )
              found.push(spot);
      return found;
    },
  };
  return habitat;
}
