import { clamp } from './units.js';

/**
 * A vehicle's opening glass, as any vehicle has it (the framework's Body row: "windows wind down and up;
 * quarter-lights swing"): each pane winds down into its door on a manual winder (a handful of turns of the crank from
 * shut to down, with the key off as well as on: nothing electric), or swings open about its own pivot (a front
 * quarter-light, a hinged rear pane, a side curtain's flap), pushed by hand. A pane stays wherever it was left: the
 * winder holds it. A rear door's pane may stop short of fully down where the wheel arch takes the door's room
 * (`travel`). Each pane's state is its open share, 0 shut – its `travel`; an open pane (or one broken out, or gone with
 * its glass part) is an opening of `area` × its share (m²) that lets rain and air into the cabin (cabin.ts).
 *
 * The vehicle gives its own panes (the Mark 4: `AMBASSADOR_MK4_WINDOWS` in specs/ambassador-mk4.ts). Pure.
 */

/** One opening pane of a vehicle. */
export interface PaneSpec<Glass extends string = string> {
  /**
   * `winding`: down into the door on its winder; `swinging`: about its own pivot by hand (a quarter-light), its share
   * the swing's share of the most it opens.
   */
  kind: 'winding' | 'swinging';
  /** How far it goes: the largest open share (1 fully down or fully swung; a rear pane stopped by the arch less). */
  travel: number;
  /** Turns of the winder from shut to `travel` (winding panes; none for swinging ones). */
  turns: number;
  /** The opening when fully open (share 1), m²: what lets rain and air through. */
  area: number;
  /** The vehicle's glass part this pane is part of: with it gone (removed, broken out) the pane's opening stands open. */
  glass?: Glass;
}

export interface WindowsSpec<
  Pane extends string,
  Glass extends string = string,
> {
  panes: Readonly<Record<Pane, PaneSpec<Glass>>>;
  /** How fast a hand turns a winder (turns a second: a relaxed turn of the crank takes about a second). */
  turnsPerSecond: number;
  /** How fast a hand swings a swinging pane (share a second). */
  swingPerSecond: number;
}

/** Each pane's open share (0 shut – its `travel`). Replaced, never mutated. */
export type Panes<Pane extends string> = Readonly<Record<Pane, number>>;

/** Every pane shut. */
export function shutPanes<Pane extends string>(
  spec: WindowsSpec<Pane>,
): Panes<Pane> {
  const shut = {} as Record<Pane, number>;
  for (const id of paneIds(spec)) shut[id] = 0;
  return shut;
}

/** A spec's panes' ids. */
export function paneIds<Pane extends string>(
  spec: WindowsSpec<Pane>,
): readonly Pane[] {
  // Every own key of `panes` is a Pane; `Object.keys` can only type them as strings.
  return Object.keys(spec.panes) as Pane[];
}

/** How fast (share a second) a pane moves while worked by hand: its winder's turns over its travel, or the swing. */
export function paneRate<Pane extends string>(
  spec: WindowsSpec<Pane>,
  pane: Pane,
): number {
  const each = spec.panes[pane];
  if (each.kind === 'swinging') return spec.swingPerSecond;
  return each.turns > 0
    ? (spec.turnsPerSecond * each.travel) / each.turns
    : Number.POSITIVE_INFINITY;
}

/**
 * The panes after `seconds` of being worked toward the shares wanted (each held within its travel); those not asked
 * for stay where they are, and so do those `jammed` (broken glass that would drop its cubes or split if wound).
 * Unchanged panes give back the same record.
 */
export function workPanes<Pane extends string>(
  spec: WindowsSpec<Pane>,
  now: Panes<Pane>,
  wanted: Partial<Record<Pane, number>> | undefined,
  seconds: number,
  jammed?: (pane: Pane) => boolean,
): Panes<Pane> {
  if (!wanted) return now;
  let next: Record<Pane, number> | undefined;
  for (const pane of paneIds(spec)) {
    const want = wanted[pane];
    if (want === undefined || jammed?.(pane) === true) continue;
    const target = clamp(want, 0, spec.panes[pane].travel);
    const at = now[pane];
    if (at === target) continue;
    const step = paneRate(spec, pane) * Math.max(0, seconds);
    next ??= { ...now };
    next[pane] = at + clamp(target - at, -step, step);
  }
  return next ?? now;
}

/** How far a pane's winder has turned from shut (turns): its share of the travel times the turns. */
export function winderTurns<Pane extends string>(
  spec: WindowsSpec<Pane>,
  pane: Pane,
  share: number,
): number {
  const each = spec.panes[pane];
  return each.travel > 0 ? (each.turns * share) / each.travel : 0;
}

/**
 * A pane's opening's share now (0 shut – 1 fully open): its open share as a share of fully open, or all of it with its
 * glass gone (`missing` says which glass parts are not there).
 */
export function paneOpening<Pane extends string, Glass extends string>(
  spec: WindowsSpec<Pane, Glass>,
  panes: Panes<Pane>,
  pane: Pane,
  missing: (glass: Glass) => boolean,
): number {
  const each = spec.panes[pane];
  if (each.glass !== undefined && missing(each.glass)) return 1;
  return clamp(panes[pane], 0, 1);
}

/** All the panes' openings together (m²). */
export function panesOpenArea<Pane extends string, Glass extends string>(
  spec: WindowsSpec<Pane, Glass>,
  panes: Panes<Pane>,
  missing: (glass: Glass) => boolean,
): number {
  let area = 0;
  for (const pane of paneIds(spec))
    area += spec.panes[pane].area * paneOpening(spec, panes, pane, missing);
  return area;
}
