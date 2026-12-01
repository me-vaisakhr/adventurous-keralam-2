/**
 * Flies and the small movements they cause, for every cow, calf, goat, kid and ox: the tail swished at a flank, an
 * ear flicked, the skin twitched over a flank (the panniculus), the head tossed back at a flank, a hind foot stamped;
 * and the fidgets flies don't drive: the tongue into a nostril, a flank licked, a head shake. Head tosses above ten a
 * minute mean heavy flies; tail flicks follow the flies most closely; ear flicks hardly change with them
 * (art/records/m13-ox.md, Sources). The rates at no flies and at heavy flies are estimates (EST) from those. Pure.
 */
import { monthOf } from '../seasons.js';

export type FidgetKind =
  | 'swish'
  | 'earFlick'
  | 'twitch'
  | 'headToss'
  | 'stamp'
  | 'noseLick'
  | 'flankLick'
  | 'headShake';

export const FIDGET_KINDS: readonly FidgetKind[] = [
  'swish',
  'earFlick',
  'twitch',
  'headToss',
  'stamp',
  'noseLick',
  'flankLick',
  'headShake',
];

export interface Fidget {
  kind: FidgetKind;
  /** The flank, ear or foot it is at: 1 right, −1 left. */
  side: 1 | -1;
  start: number;
  until: number;
}

export interface FidgetState {
  active: Fidget[];
  /** When each kind is next due (clock). */
  next: Record<FidgetKind, number>;
}

export interface FlyWorld {
  hour: number;
  /** Day of the year (1–365). */
  day: number;
  rain: number;
  /** Wind (m/s). */
  wind: number;
  nearWater: boolean;
  nearDung: boolean;
}

/** Each kind: its rate a minute at no flies and at heavy flies, and how long one lasts (s). EST. */
export const FIDGET: Record<
  FidgetKind,
  { calm: number; flies: number; lasts: { min: number; max: number } }
> = {
  swish: { calm: 1, flies: 14, lasts: { min: 0.8, max: 2.4 } },
  earFlick: { calm: 2.5, flies: 4.5, lasts: { min: 0.25, max: 0.4 } },
  twitch: { calm: 0.4, flies: 8, lasts: { min: 0.3, max: 0.6 } },
  headToss: { calm: 0.2, flies: 11, lasts: { min: 0.6, max: 1 } },
  stamp: { calm: 0.1, flies: 3, lasts: { min: 0.5, max: 0.8 } },
  noseLick: { calm: 0.5, flies: 0.5, lasts: { min: 1.2, max: 2.2 } },
  flankLick: { calm: 0.15, flies: 0.4, lasts: { min: 3, max: 6 } },
  headShake: { calm: 0.2, flies: 1, lasts: { min: 0.5, max: 0.9 } },
};

/** June to November (the two monsoons), the months (0 January) flies are worst. */
const WET_MONTHS: ReadonlySet<number> = new Set([5, 6, 7, 8, 9, 10]);

/** How bad the flies are (0–1): by day, worst at midday and towards dusk, in the wet months, by water and dung; few
 * at night, in heavy rain and in a strong wind. */
export function flyLoad(w: FlyWorld): number {
  const h = w.hour;
  const day =
    h < 6 || h > 20
      ? 0.03
      : 0.35 +
        0.45 * Math.exp(-(((h - 12.5) / 2.5) ** 2)) +
        0.3 * Math.exp(-(((h - 18) / 1) ** 2));
  const season = WET_MONTHS.has(monthOf(w.day)) ? 1.15 : 0.75;
  const rain = w.rain > 0.5 ? 0.3 : 1 - w.rain * 0.6;
  const wind = w.wind > 4 ? 0.55 : 1;
  const place = (w.nearWater ? 0.2 : 0) + (w.nearDung ? 0.2 : 0);
  return Math.max(0, Math.min(1, (day + place) * season * rain * wind));
}

/** A fresh set, each kind first due at its own time in the next 20 s (so a herd doesn't fidget in step). */
export function newFidgets(seed: number): FidgetState {
  const next: Record<FidgetKind, number> = {
    swish: 0,
    earFlick: 0,
    twitch: 0,
    headToss: 0,
    stamp: 0,
    noseLick: 0,
    flankLick: 0,
    headShake: 0,
  };
  FIDGET_KINDS.forEach((kind, i) => {
    next[kind] = (((Math.abs(seed) * 0.61803 + i * 0.37) % 1) + 0.01) * 20;
  });
  return { active: [], next };
}

/** The fidget of that kind going on now, if any. */
export function fidgetOn(
  f: FidgetState,
  kind: FidgetKind,
  clock: number,
): Fidget | undefined {
  return f.active.find((x) => x.kind === kind && clock < x.until);
}

/** Start one now (a fidget forced by something else: a pat a nervous ox doesn't like, a shake after a bath). */
export function startFidget(
  f: FidgetState,
  kind: FidgetKind,
  clock: number,
  side: 1 | -1,
): void {
  if (fidgetOn(f, kind, clock)) return;
  const { lasts } = FIDGET[kind];
  f.active.push({ kind, side, start: clock, until: clock + lasts.max });
}

/** Advance to `clock`: end the finished ones and start those due (each kind a Poisson process at the flies' rate).
 * Lying, it doesn't stamp; walking, it doesn't lick. */
export function stepFidgets(
  f: FidgetState,
  load: number,
  clock: number,
  rand: () => number,
  busy: { lying: boolean; moving: boolean },
): void {
  f.active = f.active.filter((x) => clock < x.until);
  for (const kind of FIDGET_KINDS) {
    if (clock < f.next[kind]) continue;
    const spec = FIDGET[kind];
    const perMinute = spec.calm + (spec.flies - spec.calm) * load;
    f.next[kind] = clock + (-Math.log(1 - rand() * 0.999) * 60) / perMinute;
    const blocked =
      (kind === 'stamp' && busy.lying) ||
      ((kind === 'flankLick' || kind === 'noseLick') && busy.moving);
    if (blocked || fidgetOn(f, kind, clock)) continue;
    const lasts = spec.lasts.min + rand() * (spec.lasts.max - spec.lasts.min);
    f.active.push({
      kind,
      side: rand() < 0.5 ? 1 : -1,
      start: clock,
      until: clock + lasts,
    });
  }
}
