import { GRAVITY } from './plants.js';

/**
 * A glass of chaya: how it cools in its open glass, how the tea maker's
 * pulling (pouring it from a height between two vessels) cools and froths
 * it, how hot the glass is to hold, and whether a dropped glass breaks.
 * Cooling is Newton's: it loses heat in step with how much hotter it is
 * than the air, faster in a breeze and with less tea left to hold the
 * heat. Pure, so it is unit-tested; the rates and thresholds are rounded
 * and unverified until checked against a thermometer in a glass.
 */

export const TEA = {
  /** Off the boiler, before it is pulled (°C). */
  boiled: 88,
  /** A full serving (ml) and its cooling time constant in still air (s). */
  servedMl: 135,
  stillTimeConstant: 600,
  /** A breeze speeds the cooling by this share for each m/s. */
  windSpeedUp: 0.25,
  /** Each pull from a height cools it by this share of its heat over the air, plus `perMetre` for each metre of fall. */
  pullCooling: 0.06,
  perMetre: 0.12,
  /** Froth each pull raises (share of a full head), and how fast it falls away (share a second). */
  frothPerPull: 0.3,
  frothFalls: 0.01,
  /** Drinkable from here down (°C), lukewarm below `lukewarm`. */
  drinkable: 65,
  lukewarm: 40,
  /** The glass wall runs this much cooler than the tea (°C); above `holdable` it is held by the rim. */
  wallBelow: 6,
  holdable: 55,
} as const;

/** The tea's temperature after `seconds` in its glass: `ml` left in it, in air at `air` °C with wind `wind` m/s. */
export function coolTea(
  celsius: number,
  seconds: number,
  air: number,
  wind: number,
  ml: number = TEA.servedMl,
): number {
  if (!(seconds > 0)) return celsius;
  const left = Math.max(5, ml) / TEA.servedMl;
  const constant =
    (TEA.stillTimeConstant * left) / (1 + TEA.windSpeedUp * Math.max(0, wind));
  return air + (celsius - air) * Math.exp(-seconds / constant);
}

/** The tea after one pull from `height` m: cooler, and frothier (froth 0–1). */
export function pullTea(
  celsius: number,
  froth: number,
  height: number,
  air: number,
): { celsius: number; froth: number } {
  const share = Math.min(
    0.5,
    TEA.pullCooling + TEA.perMetre * Math.max(0, height),
  );
  return {
    celsius: celsius - (celsius - air) * share,
    froth: Math.min(1, froth + TEA.frothPerPull * Math.min(1, height / 0.6)),
  };
}

/** The froth after `seconds` standing. */
export function frothAfter(froth: number, seconds: number): number {
  return Math.max(0, froth * Math.exp(-TEA.frothFalls * Math.max(0, seconds)));
}

/** How the tea and the glass feel: to drink, and to hold. */
export function teaFeel(celsius: number): { drink: string; hold: string } {
  const drink =
    celsius > TEA.drinkable
      ? 'too hot to sip: blow on it'
      : celsius > 50
        ? 'hot and good'
        : celsius > TEA.lukewarm
          ? 'warm'
          : 'lukewarm: send it back';
  const wall = celsius - TEA.wallBelow;
  const hold =
    wall > TEA.holdable
      ? 'held by the rim (too hot to grip)'
      : 'held round the glass';
  return { drink, hold };
}

/** How hard each ground is on a falling glass: the impact speed (m/s) from which it breaks, and certainly breaks. */
export const GLASS_BREAKS = {
  stone: { from: 2.0, sure: 3.5 },
  'laterite-road': { from: 2.5, sure: 4.5 },
  floor: { from: 2.8, sure: 5 },
  mud: { from: 5, sure: 9 },
  grass: { from: 5.5, sure: 10 },
} as const;
export type GlassGround = keyof typeof GLASS_BREAKS;

/** The chance (0–1) a tea glass dropped from `height` m onto `ground` breaks. */
export function breakChance(height: number, ground: GlassGround): number {
  const speed = Math.sqrt(2 * GRAVITY * Math.max(0, height));
  const { from, sure } = GLASS_BREAKS[ground];
  if (speed <= from) return 0;
  if (speed >= sure) return 1;
  const t = (speed - from) / (sure - from);
  return t * t * (3 - 2 * t);
}
