import { birdRandom } from '../bird/types.js';
import { FISH_SPECIES } from './species.js';
import type { FishGroup, FishSpec, FishWater, FishWaterKind } from './types.js';

/** A water body gets at least one group of a species once this much of it is deep enough (m²). */
const MIN_ROOM = 4;
/** Tries at finding a spot for a group before giving it up. */
const TRIES = 32;

/** Most depth samples in a body's room count: a big body (a river's stretch) is sampled on a coarser grid (m). */
const MOST_SAMPLES = 400;

/** The grid (m) a body's room is counted on: 1 m, coarser for a big body so the count stays cheap. */
export function sampleCell(bounds: FishWater['bounds']): number {
  const area = (bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ);
  return Math.max(1, Math.sqrt(area / MOST_SAMPLES));
}

/** Whether a species lives in a kind of water in a month (0–11). */
export function lives(
  spec: FishSpec,
  kind: FishWaterKind,
  month: number,
): boolean {
  if (!spec.waters.includes(kind)) return false;
  return spec.months?.[kind]?.includes(month) ?? true;
}

/** The fish groups of one water body, seeded: the same water, month and seed give the same fish. */
export function stockWater(
  water: FishWater,
  month: number,
  seed: number,
  species: readonly FishSpec[] = FISH_SPECIES,
): FishGroup[] {
  let state = seed | 0;
  const next = (): number => {
    const [value, after] = birdRandom(state);
    state = after;
    return value;
  };
  const { minX, maxX, minZ, maxZ } = water.bounds;
  const cell = sampleCell(water.bounds);
  const groups: FishGroup[] = [];
  for (const spec of species) {
    if (!lives(spec, water.kind, month)) continue;
    let room = 0;
    for (let x = minX + cell / 2; x < maxX; x += cell)
      for (let z = minZ + cell / 2; z < maxZ; z += cell)
        if (water.depth(x, z) >= spec.minDepth) room += cell * cell;
    if (room < MIN_ROOM) continue;
    const wanted = Math.max(
      1,
      Math.floor((room / 100) * spec.density + next()),
    );
    for (let i = 0; i < wanted; i++) {
      for (let attempt = 0; attempt < TRIES; attempt++) {
        const x = minX + (maxX - minX) * next();
        const z = minZ + (maxZ - minZ) * next();
        const depth = water.depth(x, z);
        if (depth < spec.minDepth) continue;
        const count =
          spec.members[0] +
          Math.floor(next() * (spec.members[1] - spec.members[0] + 1));
        groups.push({
          id: `${spec.kind}-${i}`,
          spec,
          x,
          y: water.surface - Math.min(spec.holds.day, depth * 0.5),
          z,
          heading: next() * Math.PI * 2,
          speed: 0,
          count,
          full: count,
          refillAt: Infinity,
          activity: 'cruise',
          until: 0,
          goal: { x, z },
          nextRise: spec.surface ? spec.surface.every[0] * next() : Infinity,
          riseEnd: 0,
          event: undefined,
          seed: (seed ^ Math.imul(groups.length + 1, 0x9e3779b1)) | 0,
        });
        break;
      }
    }
  }
  return groups;
}
