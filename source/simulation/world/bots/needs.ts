import type { SpotKind } from '../types.js';

/** What a villager wants, each 0 (met) to 1 (pressing). */
export interface Needs {
  tea: number;
  shopping: number;
  work: number;
  company: number;
  play: number;
  rest: number;
  worship: number;
}

export type AgeGroup = 'adult' | 'child';

/** The spot kinds a villager goes to in 2a (the cinema waits for its shows). */
export type ActivityKind = Exclude<SpotKind, 'cinema'>;

/** How much each need rises per game hour. */
export const NEEDS: Readonly<Needs> = {
  tea: 0.25,
  shopping: 0.05,
  work: 0.12,
  company: 0.1,
  play: 0.2,
  rest: 0.06,
  worship: 0.03,
};

/** The need each kind of spot meets. */
export const NEED_OF: Readonly<Record<ActivityKind, keyof Needs>> = {
  tea: 'tea',
  toddy: 'tea',
  shop: 'shopping',
  well: 'shopping',
  work: 'work',
  school: 'work',
  aalthara: 'company',
  wander: 'company',
  play: 'play',
  home: 'rest',
  worship: 'worship',
};

const between = (hour: number, from: number, to: number): boolean =>
  hour >= from && hour < to;

/** How fitting each kind of spot is at this hour (0–1), for this age. */
export function hourWeight(
  kind: SpotKind,
  hour: number,
  age: AgeGroup,
): number {
  const adult = age === 'adult';
  switch (kind) {
    case 'school':
      return !adult && between(hour, 8, 16) ? 1 : 0;
    case 'work':
      return adult && between(hour, 7, 17) ? 1 : 0;
    case 'toddy':
      return adult && between(hour, 17, 22) ? 1 : 0;
    case 'tea':
      if (!adult) return 0;
      if (between(hour, 7, 9) || between(hour, 15, 18)) return 1;
      return between(hour, 5, 20) ? 0.3 : 0;
    case 'worship':
      if (between(hour, 5, 7) || between(hour, 18, 19)) return 1;
      return between(hour, 7, 18) ? 0.2 : 0;
    case 'home':
      if (hour >= 22 || hour < 5) return 1;
      if (between(hour, 20, 22)) return 0.1 + 0.45 * (hour - 20);
      if (between(hour, 5, 6)) return 1 - 0.9 * (hour - 5);
      return 0.1;
    case 'shop':
      return between(hour, 8, 20) ? 1 : 0;
    case 'aalthara':
      return between(hour, 6, 21) ? 1 : 0;
    case 'play':
      // Children's: in school hours only a break's worth.
      if (adult || !between(hour, 6, 19)) return 0;
      return between(hour, 8, 16) ? 0.15 : 1;
    case 'well':
      return between(hour, 6, 19) ? 1 : 0;
    case 'wander':
      return between(hour, 6, 20) ? 0.5 : 0;
    case 'cinema':
      return 0;
  }
}

/** A seeded random in [0, 1) (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A spot a villager could go to: how many places are free there and how far it is (m). */
export interface SpotChoice {
  id: string;
  kind: SpotKind;
  free: number;
  distance: number;
}

export interface ActivityQuery {
  needs: Needs;
  age: AgeGroup;
  /** Game hour, 0–24. */
  hour: number;
  spots: readonly SpotChoice[];
  seed: number;
}

/** Picks where to go next by a seeded draw weighted by need, hour and distance; undefined if nowhere fits. */
export function chooseActivity(
  query: ActivityQuery,
): { spot: string; activity: ActivityKind } | undefined {
  const { needs, age, hour, spots, seed } = query;
  const scored: { spot: string; activity: ActivityKind; score: number }[] = [];
  let total = 0;
  for (const s of spots) {
    if (s.free <= 0 || s.kind === 'cinema') continue;
    const score =
      (hourWeight(s.kind, hour, age) * (0.2 + needs[NEED_OF[s.kind]])) /
      (1 + s.distance / 400);
    if (score <= 0) continue;
    scored.push({ spot: s.id, activity: s.kind, score });
    total += score;
  }
  let draw = mulberry32(seed)() * total;
  for (const { spot, activity, score } of scored) {
    draw -= score;
    if (draw < 0) return { spot, activity };
  }
  const last = scored.at(-1);
  return last && { spot: last.spot, activity: last.activity };
}

/** Needs after `gameSeconds` of game time, each capped at 1. */
export function riseNeeds(needs: Needs, gameSeconds: number): Needs {
  const hours = gameSeconds / 3600;
  const risen = { ...needs };
  for (const key of Object.keys(NEEDS) as (keyof Needs)[])
    risen[key] = Math.min(1, needs[key] + NEEDS[key] * hours);
  return risen;
}
