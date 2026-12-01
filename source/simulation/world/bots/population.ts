import type { CompiledWorld, Placed } from '../compile.js';
import type { BotSpot, SpotKind } from '../types.js';
import { villagerBody } from './body.js';
import { mulberry32, type AgeGroup } from './needs.js';

/** How many villagers live in each place (spec section 4): Vayalkara, Puthenkavala, Malayoram. */
export const POPULATION: Readonly<Record<string, number>> = {
  paddy: 40,
  market: 50,
  hill: 30,
};

export interface Villager {
  id: number;
  place: string;
  /** Home spot id. */
  home: string;
  /** Work spot id; children and adults of a place with no work spots have none. */
  work?: string;
  age: AgeGroup;
  /** Seed for `villagerLookFor`. */
  look: number;
}

/** Spot ids handed out round-robin, each up to its capacity; the list then wraps. */
function slots(
  spots: readonly Placed<BotSpot>[],
  place: string,
  kind: SpotKind,
): string[] {
  const own = spots.filter((s) => s.place === place && s.kind === kind);
  const most = Math.max(0, ...own.map((s) => s.capacity));
  const out: string[] = [];
  for (let round = 0; round < most; round++)
    for (const s of own) if (s.capacity > round) out.push(s.id);
  return out;
}

/** The villagers of the world, the same for the same seed. Places with no home spot get none. */
export function populate(world: CompiledWorld, seed: number): Villager[] {
  const random = mulberry32(seed);
  const villagers: Villager[] = [];
  for (const [place, count] of Object.entries(POPULATION)) {
    const homes = slots(world.spots, place, 'home');
    const jobs = slots(world.spots, place, 'work');
    let adults = 0;
    for (let i = 0; i < count && homes.length > 0; i++) {
      // A child exactly when drawn as one (body.ts: a school's children were drawn as men and women).
      const age: AgeGroup = villagerBody(villagers.length).class;
      const work =
        age === 'adult' && jobs.length > 0
          ? jobs[adults++ % jobs.length]
          : undefined;
      villagers.push({
        id: villagers.length,
        place,
        home: homes[i % homes.length] ?? '',
        ...(work === undefined ? {} : { work }),
        age,
        look: Math.floor(random() * 0x100000000),
      });
    }
  }
  return villagers;
}
