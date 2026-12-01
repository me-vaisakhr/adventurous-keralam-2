import type { CompiledWorld } from '../compile.js';

/** Trees within this of a named main-road junction (m) and this of a main road's middle get a lime-white band. */
export const BAND_REACH = 200;
export const BAND_ROADSIDE = 15;
/** Trees with a trunk to band: not plantains or shrubs. */
const BANDED_KINDS: ReadonlySet<string> = new Set([
  'coconut-palm',
  'arecanut',
  'mango',
  'jackfruit',
  'banyan',
]);
/** The band: this tall, its foot this high on the trunk (m, EST). */
export const TREE_BAND = { height: 1, from: 0.3 } as const;

/**
 * The trees whose trunks are lime-washed: every tree (not a shrub) within BAND_REACH of a named junction a main road
 * passes through. Indices into `world.plants`, so the client bands those very trunks.
 */
export function bandedTrees(world: CompiledWorld): number[] {
  const named = new Set(
    [...world.config.places, world.config.links].flatMap((p) =>
      (p.nodes ?? []).filter((n) => n.name !== undefined).map((n) => n.id),
    ),
  );
  const junctions = world.network.nodes.filter(
    (n) =>
      n.junction &&
      named.has(n.id) &&
      n.roads.some((r) => world.network.roads[r]?.kind === 'main'),
  );
  const mains = world.network.roads.filter((r) => r.kind === 'main');
  const mainRoadNear = (x: number, z: number) =>
    mains.some((r) => {
      for (let i = 0; i < r.x.length; i += 4)
        if (Math.hypot((r.x[i] ?? 0) - x, (r.z[i] ?? 0) - z) <= BAND_ROADSIDE)
          return true;
      return false;
    });
  const out: number[] = [];
  world.plants.forEach((p, i) => {
    if (
      BANDED_KINDS.has(p.kind) &&
      junctions.some((n) => Math.hypot(n.x - p.x, n.z - p.z) <= BAND_REACH) &&
      mainRoadNear(p.x, p.z)
    )
      out.push(i);
  });
  return out;
}
