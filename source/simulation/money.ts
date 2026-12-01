import { GRAVITY } from './plants.js';

/**
 * Coins and notes as things: the 1980 coins' metal, size and weight, how a
 * dropped coin bounces and spins down, whether it rings, and how little
 * breeze it takes to blow a note off a counter (and how a coin or a glass
 * set on it holds it). A dropped coin that lands tilted wobbles round
 * faster and faster as it settles (Euler's disk: its tilt runs out as a
 * cube root of the time left, Moffatt 2000, and the wobble's rate climbs as
 * the tilt falls). A note slides when the wind's push beats its friction
 * and falls fluttering, slower than its weight alone would suggest.
 * The game's ledger counts money in paise and does not know coins from
 * notes; this is for how they look and move. Pure, so it is unit-tested;
 * sizes and weights are rounded and unverified.
 */

export type Metal = 'aluminium' | 'aluminium-bronze' | 'cupronickel';
export type CoinShape = 'round' | 'square' | 'scalloped';

export interface Coin {
  paise: number;
  metal: Metal;
  shape: CoinShape;
  /** Across (m), thick (m), and its weight (kg). */
  diameter: number;
  thickness: number;
  mass: number;
}

/** Coins in a 1980 Kerala pocket. */
export const COINS = {
  'paise-5': {
    paise: 5,
    metal: 'aluminium',
    shape: 'square',
    diameter: 0.022,
    thickness: 0.0016,
    mass: 0.0015,
  },
  'paise-10': {
    paise: 10,
    metal: 'aluminium',
    shape: 'scalloped',
    diameter: 0.023,
    thickness: 0.0017,
    mass: 0.0023,
  },
  'paise-20': {
    paise: 20,
    metal: 'aluminium-bronze',
    shape: 'round',
    diameter: 0.022,
    thickness: 0.0015,
    mass: 0.0044,
  },
  'paise-25': {
    paise: 25,
    metal: 'cupronickel',
    shape: 'round',
    diameter: 0.019,
    thickness: 0.0013,
    mass: 0.0025,
  },
  'paise-50': {
    paise: 50,
    metal: 'cupronickel',
    shape: 'round',
    diameter: 0.024,
    thickness: 0.0016,
    mass: 0.005,
  },
  'rupee-1': {
    paise: 100,
    metal: 'cupronickel',
    shape: 'round',
    diameter: 0.028,
    thickness: 0.0018,
    mass: 0.008,
  },
} as const satisfies Record<string, Coin>;
export type CoinKind = keyof typeof COINS;
/** The coins, largest first. */
export const COIN_KINDS: readonly CoinKind[] = [
  'rupee-1',
  'paise-50',
  'paise-25',
  'paise-20',
  'paise-10',
  'paise-5',
];

/** Paper notes: their size (m). Their weight is the paper's. */
export const NOTES = {
  'rupee-1': { paise: 100, length: 0.097, width: 0.063 },
  'rupees-5': { paise: 500, length: 0.117, width: 0.063 },
  'rupees-10': { paise: 1000, length: 0.137, width: 0.063 },
} as const;
export type NoteKind = keyof typeof NOTES;

export const MONEY = {
  /** Banknote paper (kg/m²), and the water a soaked note takes up for each kg of it. */
  paper: 0.085,
  soaks: 1.5,
  air: 1.2,
  /** Friction of a note on planed wood and on earth. */
  counterGrip: 0.45,
  groundGrip: 0.6,
  /** The share of the wind's push on a note's face that drags it (it lies flat, an edge lifting). */
  push: 0.3,
  /** A wet note sticks flat: this many times the grip. */
  wetGrip: 4,
  /** Drag of a tumbling, fluttering note. */
  flutterDrag: 1.6,
  /** Bounce (the share of speed kept) off wood, stone and mud. */
  bounce: { wood: 0.45, stone: 0.6, mud: 0.05 },
  /** A coin's spin-down: how fast its tilt runs out (rad³/s) for a 14 mm radius; bigger coins wobble longer. */
  settle: 0.014,
} as const;
export type CoinGround = keyof typeof MONEY.bounce;

/** A note's weight (kg), `wetness` 0–1. */
export function noteMass(kind: NoteKind, wetness = 0): number {
  const { length, width } = NOTES[kind];
  const soaked = Math.min(1, Math.max(0, wetness));
  return length * width * MONEY.paper * (1 + MONEY.soaks * soaked);
}

/**
 * The wind (m/s) that slides a note lying on a counter (or the ground),
 * `weight` kg set on it (a coin, a glass), `wetness` 0–1.
 */
export function noteBlowsAt(
  kind: NoteKind,
  weight = 0,
  wetness = 0,
  grip: number = MONEY.counterGrip,
): number {
  const { length, width } = NOTES[kind];
  const soaked = Math.min(1, Math.max(0, wetness));
  const held = grip * (1 + (MONEY.wetGrip - 1) * soaked);
  const load = (noteMass(kind, wetness) + Math.max(0, weight)) * GRAVITY;
  return Math.sqrt(
    (2 * held * load) / (MONEY.air * length * width * MONEY.push),
  );
}

/** How fast a note falls fluttering (m/s). */
export function noteFall(kind: NoteKind, wetness = 0): number {
  const { length, width } = NOTES[kind];
  return Math.sqrt(
    (2 * noteMass(kind, wetness) * GRAVITY) /
      (MONEY.air * MONEY.flutterDrag * length * width),
  );
}

/** The speed (m/s) a coin dropped from `height` m comes back up at off the ground. */
export function coinBounce(height: number, ground: CoinGround): number {
  return MONEY.bounce[ground] * Math.sqrt(2 * GRAVITY * Math.max(0, height));
}

/** How long (s) a coin landing at `tilt` rad wobbles before it lies flat. */
export function spinDownTime(kind: CoinKind, tilt: number): number {
  const radius = COINS[kind].diameter / 2;
  return Math.max(0, tilt) ** 3 / (MONEY.settle * (0.014 / radius));
}

/** Its tilt (rad) `t` s after landing at `tilt`: running out as the cube root of the time left. */
export function spinTilt(kind: CoinKind, tilt: number, t: number): number {
  const total = spinDownTime(kind, tilt);
  if (total <= 0 || t >= total) return 0;
  return tilt * Math.cbrt(1 - t / total);
}

/** How fast its wobble goes round (rad/s) at `tilt`: faster as it flattens (capped as it lies down). */
export function wobbleRate(kind: CoinKind, tilt: number): number {
  const radius = COINS[kind].diameter / 2;
  return 2 * Math.sqrt(GRAVITY / (radius * Math.max(0.02, tilt)));
}

/** Whether a coin rings when dropped on stone (cupronickel rings; aluminium only clinks), and its pitch (Hz). */
export function coinRing(kind: CoinKind): { rings: boolean; hertz: number } {
  const coin = COINS[kind];
  // A free plate's lowest mode: thicker and smaller is higher.
  const stiff: Record<Metal, number> = {
    aluminium: 5100,
    'aluminium-bronze': 3900,
    cupronickel: 4100,
  };
  const radius = coin.diameter / 2;
  const hertz = 0.43 * (coin.thickness / radius ** 2) * stiff[coin.metal];
  return { rings: coin.metal !== 'aluminium', hertz };
}

/** The fewest coins making `paise`, largest first. */
export function coinsFor(paise: number): CoinKind[] {
  const picked: CoinKind[] = [];
  let left = Math.max(0, Math.round(paise));
  for (const kind of COIN_KINDS)
    while (left >= COINS[kind].paise) {
      picked.push(kind);
      left -= COINS[kind].paise;
    }
  return picked;
}
