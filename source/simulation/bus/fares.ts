// packages/simulation/src/bus/fares.ts
/**
 * A 1980s Kerala bus fare, in paise (estimated, art/records/m11-bus.md): the first stage 50 paise, each stage after 25
 * (a stage per stop passed). Coins of the day: 5, 10, 20, 25 and 50 paise and the rupee and two-rupee coins; the
 * conductor gives change in them (largest first). Money is never made or lost: paid = fare + change.
 */
export const FARE = { first: 50, perStage: 25 } as const;
export const COINS: readonly number[] = [200, 100, 50, 25, 20, 10, 5];

/** Stages from stop `from` to stop `to` on a loop of `stops` stops (at least one). */
export function fareFor(stops: number, from: number, to: number): number {
  const stages = Math.max(1, (((to - from) % stops) + stops) % stops);
  return FARE.first + FARE.perStage * (stages - 1);
}

export type Settled =
  | { kind: 'paid'; fare: number; given: number; change: number }
  | { kind: 'short'; fare: number; given: number; short: number }
  | { kind: 'invalid'; fare: number; given: number };

/** Money there can be: a whole number of 5 paise (the smallest coin); not NaN or Infinity. */
const isPaise = (paise: number): boolean => Number.isInteger(paise / 5);

/** What `given` paise pay for a fare: paid with change, short, or refused (not money there can be). */
export function settle(fare: number, given: number): Settled {
  if (!isPaise(given)) return { kind: 'invalid', fare, given };
  return given >= fare
    ? { kind: 'paid', fare, given, change: given - fare }
    : { kind: 'short', fare, given, short: fare - given };
}

/** The change as coins, largest first. Change is always whole multiples of 5 paise: anything else is a mistake. */
export function coinsFor(paise: number): number[] {
  if (!isPaise(paise))
    throw new Error(`no coins make ${paise} paise: not whole multiples of 5`);
  const out: number[] = [];
  let left = paise;
  for (const coin of COINS)
    while (left >= coin) {
      out.push(coin);
      left -= coin;
    }
  return out;
}
