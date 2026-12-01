import type { InsectKind, InsectSpeciesId } from '@ak/contracts';

/** How often a species turns up: weights for the random spawn. */
export const RARITY = { common: 6, uncommon: 3, rare: 1 } as const;

export interface InsectSpecies {
  kind: InsectKind;
  /** Display names: English, and Malayalam (to verify against field guides). */
  name: string;
  /** Tip to tip with the wings spread (m). */
  wingspan: number;
  rarity: number;
  /** How jumpy it is: scales how fast wariness rises. */
  nervousness: number;
  /** People nearer than this can disturb it (m). */
  alarmRadius: number;
  /** Cruising and fleeing speed (m/s). */
  speed: number;
  fleeSpeed: number;
  /** Seconds it rests at a flower or on a perch before moving on. */
  rest: { min: number; max: number };
  /** Share of an escape roll that a calm one still dodges a grab with. */
  dodge: number;
  /**
   * How it flies: a butterfly flutters, weaving from flower to flower; a
   * dragonfly darts in straight runs, hovering where it turns.
   */
  flight: FlightStyle;
  /**
   * Side-to-side wander (a flutter) or how far aside a dart may turn, and
   * the up-and-down bob in flight or at the hover, at most (m).
   */
  wobble: number;
  bob: number;
}

export type FlightStyle = 'flutter' | 'dart';

const BUTTERFLY = {
  kind: 'butterfly',
  alarmRadius: 2.5,
  speed: 1.6,
  fleeSpeed: 3.2,
  rest: { min: 4, max: 10 },
  dodge: 0.08,
  flight: 'flutter',
  wobble: 0.35,
  bob: 0.18,
} as const;

const DRAGONFLY = {
  kind: 'dragonfly',
  alarmRadius: 3.5,
  speed: 3.5,
  fleeSpeed: 7,
  rest: { min: 4, max: 14 },
  dodge: 0.2,
  flight: 'dart',
  wobble: 0.8,
  bob: 0.02,
} as const;

/**
 * The first release's species. Sizes are field-guide approximations; names
 * and the local _onathumbi_ species still need checking (asset record).
 */
export const INSECT_SPECIES: Readonly<Record<InsectSpeciesId, InsectSpecies>> =
  {
    'common-mormon': {
      ...BUTTERFLY,
      name: 'Common Mormon',
      wingspan: 0.095,
      rarity: RARITY.common,
      nervousness: 1,
    },
    'crimson-rose': {
      ...BUTTERFLY,
      name: 'Crimson Rose',
      wingspan: 0.1,
      rarity: RARITY.uncommon,
      nervousness: 0.9,
    },
    'grass-yellow': {
      ...BUTTERFLY,
      name: 'Common Grass Yellow',
      wingspan: 0.045,
      rarity: RARITY.common,
      nervousness: 0.6,
      speed: 1.2,
    },
    'plain-tiger': {
      ...BUTTERFLY,
      name: 'Plain Tiger',
      wingspan: 0.075,
      rarity: RARITY.common,
      nervousness: 0.8,
    },
    'blue-tiger': {
      ...BUTTERFLY,
      name: 'Blue Tiger',
      wingspan: 0.095,
      rarity: RARITY.rare,
      nervousness: 1.1,
      wobble: 0.2,
    },
    'pied-paddy-skimmer': {
      ...DRAGONFLY,
      name: 'Pied Paddy Skimmer',
      wingspan: 0.06,
      rarity: RARITY.common,
      nervousness: 1,
    },
    'wandering-glider': {
      ...DRAGONFLY,
      name: 'Wandering Glider',
      wingspan: 0.078,
      rarity: RARITY.uncommon,
      nervousness: 1.5,
      rest: { min: 2, max: 6 },
    },
    'ground-skimmer': {
      ...DRAGONFLY,
      name: 'Ground Skimmer',
      wingspan: 0.05,
      rarity: RARITY.common,
      nervousness: 0.85,
    },
  };

/** Every species of a kind, for spawning at that kind's spots. */
export function speciesOfKind(kind: InsectKind): InsectSpeciesId[] {
  return (Object.keys(INSECT_SPECIES) as InsectSpeciesId[]).filter(
    (id) => INSECT_SPECIES[id].kind === kind,
  );
}

/** A species of `kind`, picked at random by rarity with `random` in [0, 1). */
export function pickSpecies(kind: InsectKind, random: number): InsectSpeciesId {
  const candidates = speciesOfKind(kind);
  const total = candidates.reduce(
    (sum, id) => sum + INSECT_SPECIES[id].rarity,
    0,
  );
  let left = random * total;
  for (const id of candidates) {
    left -= INSECT_SPECIES[id].rarity;
    if (left < 0) return id;
  }
  const last = candidates.at(-1);
  if (!last) throw new Error(`No ${kind} species`);
  return last;
}
