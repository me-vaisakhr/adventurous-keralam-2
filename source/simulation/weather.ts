import { mistAt } from './mist.js';
import { MONTH_RAIN, monthOf, rainyDayRate } from './seasons.js';
import { seeded } from './world/greenery.js';

/**
 * The day's weather over a Kerala village, by season: the hot pre-monsoon
 * summer (March–May), the south-west monsoon (June–September), the
 * north-east monsoon (October–November) and the cool dry months
 * (December–February). A day's kind is drawn from the season's odds (rain
 * on the month's share of rainy days, from `MONTH_RAIN`); its hour's cloud,
 * rain and visibility follow, with dawn mist from the mist model. Kind
 * figures are rounded (unverified).
 */

export type Season = 'summer' | 'southwest' | 'northeast' | 'cool';
export const WEATHER_KINDS = [
  'clear',
  'fair',
  'overcast',
  'monsoon',
  'mist',
  'haze',
] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];
export const isWeatherKind = (value: string): value is WeatherKind =>
  (WEATHER_KINDS as readonly string[]).includes(value);

export function seasonOf(day: number): Season {
  const month = monthOf(day);
  if (month >= 2 && month <= 4) return 'summer';
  if (month >= 5 && month <= 8) return 'southwest';
  if (month >= 9 && month <= 10) return 'northeast';
  return 'cool';
}

/** Each kind's air: cloud cover and haze (0–1), wind (m/s), the humidity before dawn the mist model is given, and how far one sees in clear air (m). */
export const KIND: Record<
  WeatherKind,
  {
    cloud: number;
    haze: number;
    wind: number;
    dawnHumidity: number;
    visibility: number;
  }
> = {
  clear: {
    cloud: 0.05,
    haze: 0.1,
    wind: 2,
    dawnHumidity: 0.85,
    visibility: 20000,
  },
  fair: {
    cloud: 0.35,
    haze: 0.15,
    wind: 3,
    dawnHumidity: 0.88,
    visibility: 15000,
  },
  overcast: {
    cloud: 0.85,
    haze: 0.35,
    wind: 4,
    dawnHumidity: 0.92,
    visibility: 8000,
  },
  monsoon: {
    cloud: 1,
    haze: 0.5,
    wind: 7,
    dawnHumidity: 0.97,
    visibility: 6000,
  },
  mist: {
    cloud: 0.1,
    haze: 0.2,
    wind: 0.5,
    dawnHumidity: 0.97,
    visibility: 12000,
  },
  haze: {
    cloud: 0.15,
    haze: 0.8,
    wind: 2,
    dawnHumidity: 0.85,
    visibility: 4000,
  },
};

/** The dry days' odds by season (each sums to 1). */
const DRY_ODDS: Record<Season, readonly (readonly [WeatherKind, number])[]> = {
  cool: [
    ['clear', 0.45],
    ['mist', 0.3],
    ['fair', 0.25],
  ],
  summer: [
    ['haze', 0.4],
    ['fair', 0.35],
    ['overcast', 0.15],
    ['clear', 0.1],
  ],
  southwest: [
    ['overcast', 0.6],
    ['fair', 0.4],
  ],
  northeast: [
    ['fair', 0.45],
    ['overcast', 0.35],
    ['mist', 0.2],
  ],
};

/** A monsoon day's showers fall at about three times the month's rainy-day mean, never less than steady rain (mm/h; unverified). */
const SHOWER = { burst: 3, least: 8 } as const;

/**
 * In the cool months the low sun is weak and the night's mist hangs on: it
 * keeps its dawn thickness until about 9 and is gone by about 9:45 (the
 * mist model alone lifts it within an hour of sunrise).
 */
const WINTER_MIST = { dawn: 6.5, until: 9, gone: 9.75 } as const;

/** The weather on a day of the year: the same day and seed always give the same kind. */
export function weatherFor(day: number, seed = 0): WeatherKind {
  const roll = seeded(Math.imul(Math.floor(day), 2654435761) ^ seed)();
  const month = MONTH_RAIN[monthOf(day)] ?? MONTH_RAIN[0];
  const wet = month.days / 30.4;
  if (roll < wet) return 'monsoon';
  let left = (roll - wet) / (1 - wet);
  const odds = DRY_ODDS[seasonOf(day)];
  for (const [kind, share] of odds) {
    if (left < share) return kind;
    left -= share;
  }
  return odds[odds.length - 1]?.[0] ?? 'fair';
}

/** How far one sees through rain of `mmPerHour` (m), from rough published rain–visibility fits (unverified). */
export const rainVisibility = (mmPerHour: number) =>
  mmPerHour > 0 ? 11400 * mmPerHour ** -0.66 : Infinity;

export interface Weather {
  kind: WeatherKind;
  season: Season;
  /** 0–1. */
  cloud: number;
  /** mm/h. */
  rain: number;
  /** How far one sees (m). */
  visibility: number;
  /** 0–1: dust and moisture whitening the low sky. */
  haze: number;
  /** m/s. */
  wind: number;
}

export function weatherAt(
  kind: WeatherKind,
  day: number,
  hour: number,
): Weather {
  const air = KIND[kind];
  const rain =
    kind === 'monsoon'
      ? Math.max(SHOWER.least, rainyDayRate(day) * SHOWER.burst)
      : 0;
  const conditions = {
    day,
    dawnHumidity: air.dawnHumidity,
    wind: air.wind,
    cloud: air.cloud,
    lowAndWet: true,
  };
  const season = seasonOf(day);
  let mist = mistAt(hour, conditions).visibility;
  if (season === 'cool' && hour > WINTER_MIST.dawn && hour < WINTER_MIST.gone) {
    const dawn = mistAt(WINTER_MIST.dawn, conditions).visibility;
    const lifting = Math.min(
      1,
      Math.max(
        0,
        (hour - WINTER_MIST.until) / (WINTER_MIST.gone - WINTER_MIST.until),
      ),
    );
    // Thinned on a log scale, as visibility spans orders of magnitude.
    const lingering = Number.isFinite(dawn)
      ? Math.exp(
          lerp(
            Math.log(dawn),
            Math.log(Math.max(dawn, Math.min(mist, 1e6))),
            lifting,
          ),
        )
      : mist;
    mist = Math.min(mist, lingering);
  }
  return {
    kind,
    season,
    cloud: air.cloud,
    rain,
    visibility: Math.min(air.visibility, rainVisibility(rain), mist),
    haze: air.haze,
    wind: air.wind,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Part way from one weather to another (t 0–1); the kind changes half way. */
export function blendWeather(a: Weather, b: Weather, t: number): Weather {
  const k = Math.min(1, Math.max(0, t));
  if (k === 0) return a;
  if (k === 1) return b;
  const named = k < 0.5 ? a : b;
  return {
    kind: named.kind,
    season: named.season,
    cloud: lerp(a.cloud, b.cloud, k),
    rain: lerp(a.rain, b.rain, k),
    // Visibility spans orders of magnitude: blend it on a log scale.
    visibility: Math.exp(
      lerp(Math.log(a.visibility), Math.log(b.visibility), k),
    ),
    haze: lerp(a.haze, b.haze, k),
    wind: lerp(a.wind, b.wind, k),
  };
}
