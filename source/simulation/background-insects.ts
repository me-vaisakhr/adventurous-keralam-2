import type { InsectPoint, InsectSpeciesId } from '@ak/contracts';
import {
  flightDip,
  flightHeading,
  flightPoint,
  flightSeconds,
  seedShare,
} from './insect-flight.js';
import { insectHabitat, type InsectSpot } from './insect-habitat.js';
import { pickSpecies } from './insect-species.js';

/**
 * Background insects make the village lively without the server: each
 * belongs to a home patch and wanders between its spots on a timetable of
 * the shared insect clock alone, so every client sees the same ones in the
 * same places. They do not react to people (clients hide those near anyone)
 * and cannot be watched or caught.
 */
export const BACKGROUND = {
  insects: 64,
  /** Its wander stays within this of its home patch (m). */
  patch: 8,
  /** One rest-and-flight lasts this long (s); it rests at least this share of it. */
  period: { min: 7, max: 13 },
  resting: 0.55,
  /** One in this many is a dragonfly. */
  dragonflyEvery: 3,
  seed: 1980,
} as const;

export interface BackgroundInsect {
  id: string;
  species: InsectSpeciesId;
  at: InsectPoint;
  heading: number;
  flying: boolean;
  /** Where and when this leg's flight touches the water, if it dips. */
  dip?: { x: number; z: number; time: number };
}

interface Wanderer {
  species: InsectSpeciesId;
  spots: readonly InsectSpot[];
  period: number;
  offset: number;
  seed: number;
}

const SALT = {
  home: 21,
  species: 22,
  period: 23,
  offset: 24,
  leg: 25,
} as const;

let wanderers: Wanderer[] | undefined;

function allWanderers(): Wanderer[] {
  if (wanderers) return wanderers;
  const habitat = insectHabitat();
  const built: Wanderer[] = [];
  for (let index = 0; index < BACKGROUND.insects; index += 1) {
    const seed = BACKGROUND.seed + index;
    const kind =
      index % BACKGROUND.dragonflyEvery === 0 ? 'dragonfly' : 'butterfly';
    const ofKind = habitat.spots.filter((spot) => spot.kind === kind);
    const home = ofKind[Math.floor(seedShare(seed, SALT.home) * ofKind.length)];
    if (!home) continue;
    const spots = habitat.near(home, BACKGROUND.patch, kind);
    if (spots.length < 2) continue;
    const { min, max } = BACKGROUND.period;
    const period = min + (max - min) * seedShare(seed, SALT.period);
    built.push({
      species: pickSpecies(kind, seedShare(seed, SALT.species)),
      spots,
      period,
      offset: period * seedShare(seed, SALT.offset),
      seed,
    });
  }
  wanderers = built;
  return built;
}

/** The spot a wanderer starts leg `leg` of its timetable at. */
function legSpot(wanderer: Wanderer, leg: number): InsectSpot {
  const index = Math.floor(
    seedShare(wanderer.seed + leg * 7919, SALT.leg) * wanderer.spots.length,
  );
  const spot = wanderer.spots[index] ?? wanderer.spots[0];
  if (!spot) throw new Error('A wanderer has no spots');
  return spot;
}

/** Where a wanderer is at `clock` and whether it is flying. */
function wandererAt(
  wanderer: Wanderer,
  clock: number,
): Omit<BackgroundInsect, 'id' | 'species'> {
  const time = clock + wanderer.offset;
  const leg = Math.floor(time / wanderer.period);
  const legEnd = (leg + 1) * wanderer.period - wanderer.offset;
  const from = legSpot(wanderer, leg);
  const to = legSpot(wanderer, leg + 1);
  // It flies at its species' own pace, leaving late enough to land on time.
  const flightStart =
    legEnd -
    Math.min(
      flightSeconds(wanderer.species, from, to, false),
      wanderer.period * (1 - BACKGROUND.resting),
    );
  const segment = {
    species: wanderer.species,
    seed: wanderer.seed + leg,
    from,
    to,
    start: flightStart,
    end: legEnd,
  };
  const at = flightPoint(segment, clock);
  const dip = flightDip(segment);
  const flying = clock > flightStart;
  return {
    at: { x: at.x, y: at.y, z: at.z },
    heading: flying
      ? flightHeading(segment, clock)
      : Math.atan2(to.z - from.z, to.x - from.x),
    flying,
    ...(dip ? { dip } : {}),
  };
}

/** The background insects within `radius` of `centre` at `clock` (s). */
export function backgroundInsects(
  clock: number,
  centre: { x: number; z: number },
  radius: number,
): BackgroundInsect[] {
  const found: BackgroundInsect[] = [];
  allWanderers().forEach((wanderer, index) => {
    const place = wandererAt(wanderer, clock);
    if (Math.hypot(place.at.x - centre.x, place.at.z - centre.z) > radius)
      return;
    found.push({ id: `bg-${index}`, species: wanderer.species, ...place });
  });
  return found;
}
