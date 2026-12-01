import type { Circuit } from '@ak/contracts';

/**
 * The chayakada's electricity (M4-S2): the grid supply feeds the board through
 * a kit-kat fuse; each switch closes one circuit; the fan's regulator sets its
 * speed. A device runs only when everything upstream of it allows it, so a
 * switch turned on during a power cut stays on but powers nothing until the
 * supply returns.
 */

/** What the people in the shop have set on the board. */
export interface BoardSettings {
  switches: Record<Circuit, boolean>;
  regulatorStep: number;
  fuseFitted: boolean;
}

/** What is actually running. */
export interface Consumers {
  lampLit: boolean;
  /** 0 when stopped, otherwise the regulator step it runs at. */
  fanStep: number;
}

export const DEFAULT_BOARD: BoardSettings = {
  switches: { light: false, fan: false },
  regulatorStep: 2,
  fuseFitted: true,
};

/** The supply→fuse→switch→device chain. */
export function consumersFor(
  board: BoardSettings,
  supplyOn: boolean,
): Consumers {
  const live = supplyOn && board.fuseFitted;
  return {
    lampLit: live && board.switches.light,
    fanStep: live && board.switches.fan ? board.regulatorStep : 0,
  };
}

/**
 * Power cuts were part of village life in 1980 Kerala. Each game hour may have
 * one outage, decided by a deterministic hash of the hour and a seed, so every
 * client and server restart agree on when the supply is off.
 */
export const OUTAGES = {
  /** Chance that a given game hour contains an outage. */
  chancePerHour: 0.12,
  /** Outage length in game minutes. */
  minutes: { min: 10, max: 45 },
} as const;

const GAME_SECONDS_PER_HOUR = 3600;

/** A small integer hash mapped to [0, 1): deterministic per input. */
function unitHash(value: number, seed: number): number {
  let h = Math.imul(value ^ seed, 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 0x1_0000_0000;
}

/** The outage starting in a game hour, if any, as [start, end) game seconds. */
export function outageInHour(
  hour: number,
  seed: number,
): { start: number; end: number } | undefined {
  if (unitHash(hour * 3 + 1, seed) >= OUTAGES.chancePerHour) return undefined;
  const start =
    hour * GAME_SECONDS_PER_HOUR +
    Math.floor(unitHash(hour * 3 + 2, seed) * GAME_SECONDS_PER_HOUR);
  const { min, max } = OUTAGES.minutes;
  const minutes = min + Math.floor(unitHash(hour * 3 + 3, seed) * (max - min));
  return { start, end: start + minutes * 60 };
}

/** Whether the grid supplies the shop at this game time. */
export function supplyOnAt(gameSeconds: number, seed: number): boolean {
  if (!Number.isFinite(gameSeconds) || gameSeconds < 0) return true;
  const hour = Math.floor(gameSeconds / GAME_SECONDS_PER_HOUR);
  // An outage can start late in the previous hour and run into this one.
  for (const candidate of [hour - 1, hour]) {
    if (candidate < 0) continue;
    const outage = outageInHour(candidate, seed);
    if (outage && gameSeconds >= outage.start && gameSeconds < outage.end)
      return false;
  }
  return true;
}
