import { birdRandom } from '../bird/types.js';
import { sampleCell } from '../fish/habitat.js';
import { WATER_PLANT_SPECIES } from './species.js';
import type { PlantWater, WaterPlant, WaterPlantSpec } from './types.js';

/** A body gets at least one colony of a plant once this much of it suits it (m²). */
const MIN_ROOM = 4;
const GOLDEN = 2.399963;

const suits = (spec: WaterPlantSpec, depth: number) =>
  depth >= spec.depth[0] && depth <= spec.depth[1];

/** Whether a plant grows in a kind of water. */
export const growsIn = (spec: WaterPlantSpec, water: PlantWater): boolean =>
  spec.waters.includes(water.kind);

/** The plants of one water body, in colonies, seeded: the same water and seed give the same plants. */
export function placePlants(
  water: PlantWater,
  seed: number,
  species: readonly WaterPlantSpec[] = WATER_PLANT_SPECIES,
): WaterPlant[] {
  let state = seed | 0;
  const next = (): number => {
    const [value, after] = birdRandom(state);
    state = after;
    return value;
  };
  const { minX, maxX, minZ, maxZ } = water.bounds;
  const cell = sampleCell(water.bounds);
  const plants: WaterPlant[] = [];
  for (const spec of species) {
    if (!growsIn(spec, water)) continue;
    let room = 0;
    for (let x = minX + cell / 2; x < maxX; x += cell)
      for (let z = minZ + cell / 2; z < maxZ; z += cell)
        if (suits(spec, water.depth(x, z))) room += cell * cell;
    if (room < MIN_ROOM) continue;
    const mean = (spec.colony[0] + spec.colony[1]) / 2;
    const colonies = Math.max(
      1,
      Math.floor((room * spec.density) / mean + next()),
    );
    for (let c = 0; c < colonies; c++) {
      let centre: { x: number; z: number } | undefined;
      for (let attempt = 0; attempt < 32 && !centre; attempt++) {
        const x = minX + (maxX - minX) * next();
        const z = minZ + (maxZ - minZ) * next();
        if (suits(spec, water.depth(x, z))) centre = { x, z };
      }
      if (!centre) continue;
      const members =
        spec.colony[0] +
        Math.floor(next() * (spec.colony[1] - spec.colony[0] + 1));
      const variant: 0 | 1 = next() < 0.5 ? 0 : 1;
      for (let k = 0; k < members; k++) {
        const r =
          spec.spread * Math.sqrt((k + 0.5) / members) * (0.7 + 0.6 * next());
        const a = k * GOLDEN + next() * 0.6;
        const x = centre.x + Math.cos(a) * r;
        const z = centre.z + Math.sin(a) * r;
        const depth = water.depth(x, z);
        if (!suits(spec, depth)) continue;
        plants.push({
          id: `${spec.kind}-${c}-${k}`,
          spec,
          x,
          z,
          size: spec.size[0] + (spec.size[1] - spec.size[0]) * next(),
          heading: next() * Math.PI * 2,
          variant,
          flower: next() < spec.flowering,
          raised: spec.raised
            ? spec.raised[0] + (spec.raised[1] - spec.raised[0]) * next()
            : 0,
          stem: spec.drifts ? 0 : depth,
          rank: next(),
        });
      }
    }
  }
  return plants;
}
