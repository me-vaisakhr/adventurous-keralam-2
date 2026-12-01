import type { TyreGround } from './tyre.js';

/**
 * Mud and dust on a vehicle's body, by zone (its front, its sides, its
 * back). Driven through mud, its tyres fling it up as high as the speed
 * throws it (a drop leaving the tread at the wheel's speed climbs v²/2g;
 * the mudguards catch most, so the body sees about a third of that),
 * thickest low down and on the front mudguard and nose, the wheel arches
 * and the back behind the rear wheels; a slow crawl hardly splashes. On dry
 * laterite it raises dust that settles over it, most on the back (drawn
 * into the wake). Fresh mud is wet and dries in about ten minutes to a
 * pale crust; rain rinses the dust off in a minute and the mud off slowly,
 * faster on the move; a bucket and cloth clean it. Rounded, unverified
 * rates: tuned to look right, to be checked against photographs of a
 * monsoon road.
 */

export type GrimeZone = 'front' | 'sides' | 'rear';
export const GRIME_ZONES: readonly GrimeZone[] = ['front', 'sides', 'rear'];

export interface ZoneGrime {
  /** How much of it is caked with mud and filmed with dust, 0–1. */
  mud: number;
  dust: number;
  /** The highest the mud has been thrown (m above the ground). */
  line: number;
  /** How wet the mud is, 0 (a dry crust) to 1 (fresh). */
  wet: number;
}

export type Grime = Record<GrimeZone, ZoneGrime>;

export const GRIME = {
  /** Mud caked per metre driven through it at a splashing speed; the share each zone takes. */
  mudPerMetre: 0.02,
  mudShare: { front: 1, sides: 0.7, rear: 0.85 },
  /** Below this speed (m/s) the tyres only ooze through; full splash from `splashes`. */
  crawl: 0.5,
  splashes: 4,
  /** The lowest a splash marks (m), the most it is thrown, and the share of a drop's v²/2g climb that reaches the body (the mudguards catch most). */
  lowest: 0.2,
  highest: 0.9,
  reaching: 0.35,
  /** Dust filmed per metre on dry ground at full raise; the share each zone takes. */
  dustPerMetre: 0.006,
  dustShare: { front: 0.35, sides: 0.65, rear: 1 },
  /** Raising dust takes some speed (m/s). */
  raises: 5,
  /** Fresh mud dries in about this long (s) without rain. */
  dries: 600,
  /** Full rain rinses the dust in about this long (s), the mud in this long standing (s), faster per m/s driven. */
  rinseDust: 60,
  rinseMud: 900,
  rinseSpeed: 0.12,
} as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function cleanGrime(): Grime {
  const zone = (): ZoneGrime => ({ mud: 0, dust: 0, line: 0, wet: 0 });
  return { front: zone(), sides: zone(), rear: zone() };
}

/** How high (m) mud leaving a tyre at `speed` (m/s) is thrown, from the ground. */
export function splashHeight(speed: number): number {
  const v = Math.abs(speed);
  return Math.min(
    GRIME.highest,
    GRIME.lowest + (GRIME.reaching * v * v) / (2 * 9.81),
  );
}

export interface GrimeWorld {
  seconds: number;
  /** The ground under the wheels, how wet it is (0–1), the rain falling (0–1). */
  ground: TyreGround;
  wetness: number;
  rain: number;
  /** The vehicle's speed (m/s). */
  speed: number;
}

/** The mud and dust a moment later. */
export function stepGrime(grime: Grime, world: GrimeWorld): Grime {
  const { seconds, ground, rain } = world;
  if (seconds <= 0) return grime;
  const v = Math.abs(world.speed);
  const wet = clamp(world.wetness);
  const metres = v * seconds;
  // Mud to splash: the mud patch, or laterite gone to slurry in the rain.
  const muddy =
    ground === 'mud'
      ? 1
      : ground === 'laterite'
        ? clamp((wet - 0.5) * 2) * 0.6
        : 0;
  const splash = clamp((v - GRIME.crawl) / (GRIME.splashes - GRIME.crawl));
  // Dust off dry, loose ground: dry laterite most, a dried mud patch less; damp ground (past about 0.6) raises none.
  const dry = clamp(1 - wet / 0.6);
  const dusty = ground === 'laterite' ? dry : ground === 'mud' ? dry * 0.3 : 0;
  const raise = clamp(v / GRIME.raises);
  const thrown = splashHeight(v);
  const next = cleanGrime();
  for (const zone of GRIME_ZONES) {
    const now = grime[zone];
    const caked =
      muddy * splash * GRIME.mudPerMetre * GRIME.mudShare[zone] * metres;
    // Rain rinses: the dust soon, the mud slowly (faster in the airflow of driving).
    const rinsed = rain * seconds;
    const mud = clamp(
      now.mud +
        caked -
        (now.mud * rinsed * (1 + GRIME.rinseSpeed * v)) / GRIME.rinseMud,
    );
    const dust = clamp(
      now.dust +
        dusty * raise * GRIME.dustPerMetre * GRIME.dustShare[zone] * metres -
        rinsed / GRIME.rinseDust,
    );
    // Fresh mud is wet; it dries off in the sun and wind, rain keeps it wet.
    const share = mud > 0 ? caked / mud : 0;
    const wetted = now.wet + (1 - now.wet) * Math.min(1, share + rinsed);
    const dried = wetted - (rain < 0.05 ? seconds / GRIME.dries : 0);
    next[zone] = {
      mud,
      dust,
      line: mud < 0.01 ? 0 : caked > 0 ? Math.max(now.line, thrown) : now.line,
      wet: mud < 0.01 ? 0 : clamp(dried),
    };
  }
  return next;
}
