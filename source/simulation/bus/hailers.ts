// packages/simulation/src/bus/hailers.ts
import { birdRandom } from '../bird/types.js';
import { marketDayLoad, type RoofLoadKind } from './cargo.js';
import type { Hailer, Stop } from './service.js';

/**
 * People turn up at a stop one by one, this long apart on average (s); stand within `spread` m of its sign (so two at a
 * stop are within the doorway's reach of one stopping place, `REACH`).
 */
const ARRIVAL = { gap: 90, spread: 2 } as const;
/** The share of them who are women. */
const WOMEN = 0.4;

/**
 * Who brings a load for the roof: nobody (`empty`); a market day's share (`market`, `marketDayLoad`); or one chosen
 * load (`custom`): the first to turn up at `stop` brings `load` (nobody, if nobody turns up there).
 */
export type RoofLoadOption =
  | { kind: 'empty' }
  | { kind: 'market' }
  | { kind: 'custom'; stop: string; load: RoofLoadKind };

/** A stream of 0–1 values from a seed (`birdRandom`). */
function stream(seed: number): () => number {
  let state = seed;
  return () => {
    const [value, next] = birdRandom(state);
    state = next;
    return value;
  };
}

/** The roof loads' own stream, apart from the people's, so the same seed brings the same people whatever the option. */
const LOAD_SEED = 0x6c6f6164;

/**
 * Who turns up at the stops over `seconds`, the same for the same seed: at each stop a Poisson stream (mean gap
 * `ARRIVAL.gap` s), each standing on the kerb near its sign, going to any other stop alike on a `loop`; on an open
 * road only to a stop ahead (nobody waits at the last). In order of arrival; the client adds each with `addHailer` at
 * its `time`. Their loads for the roof by `roof` (none unless asked).
 */
export function scheduleHailers(
  stops: readonly Stop[],
  seed: number,
  seconds: number,
  loop: boolean,
  roof: RoofLoadOption = { kind: 'empty' },
): (Omit<Hailer, 'raised'> & { time: number })[] {
  const draw = stream(seed);
  // The wait for the next to turn up: exponential, for a Poisson stream.
  const gap = (): number => -ARRIVAL.gap * Math.log(1 - draw());
  const due: (Omit<Hailer, 'raised'> & { time: number })[] = [];
  /** Each one's stop, by id. */
  const stopOf = new Map<string, string>();
  for (const [k, stop] of stops.entries()) {
    const others = loop
      ? stops.filter((_, j) => j !== k)
      : stops.filter((other) => other.at > stop.at);
    if (others.length === 0) continue;
    for (let time = gap(); time <= seconds; time += gap()) {
      const to = others[Math.floor(draw() * others.length)];
      const where = stop.at + (draw() * 2 - 1) * ARRIVAL.spread;
      const sex = draw() < WOMEN ? 'woman' : 'man';
      if (!to) continue;
      const id = `${stop.id}-${due.length}`;
      due.push({ id, sex, at: where, to: to.id, time });
      stopOf.set(id, stop.id);
    }
  }
  due.sort((a, b) => a.time - b.time);
  if (roof.kind === 'market') {
    const loads = stream(seed ^ LOAD_SEED);
    return due.map((hailer) => {
      const load = marketDayLoad(loads);
      return load ? { ...hailer, load } : hailer;
    });
  }
  if (roof.kind === 'custom') {
    const first = due.find((hailer) => stopOf.get(hailer.id) === roof.stop);
    return due.map((hailer) =>
      hailer === first ? { ...hailer, load: roof.load } : hailer,
    );
  }
  return due;
}
