// packages/simulation/src/bus/cargo.test.ts
import { describe, expect, it } from 'vitest';
import { birdRandom } from '../bird/types.js';
import {
  MARKET_DAY_WEIGHTS,
  ROOF_LOADS,
  ROOF_LOAD_KINDS,
  ROOF_SPOTS,
  marketDayLoad,
  placeLoad,
  roofKg,
  type RoofLoad,
  type RoofLoadKind,
} from './cargo.js';

/** Loads `kind` one after another wherever `placeLoad` puts them, until it refuses. */
function fill(kind: RoofLoadKind, start: readonly RoofLoad[] = []): RoofLoad[] {
  const loads = [...start];
  for (;;) {
    const spots = placeLoad(loads, kind);
    if (!spots) return loads;
    loads.push({ id: `l${loads.length}`, kind, owner: 'h', spots });
  }
}

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    const [value, next] = birdRandom(state);
    state = next;
    return value;
  };
}

describe('roof loads', () => {
  it('weigh and measure as the client table (CARGO_SIZES), the bicycle as the roadster', () => {
    const expected: Record<
      RoofLoadKind,
      [kg: number, along: number, up: number, across: number]
    > = {
      banana: [12, 0.97, 0.33, 0.32],
      bundle: [8, 0.6, 0.37, 0.44],
      bag: [6, 0.44, 0.45, 0.27],
      basket: [20, 0.6, 0.44, 0.6],
      coconuts: [30, 1.02, 0.45, 0.56],
      rice: [50, 0.93, 0.35, 0.6],
      trunk: [25, 0.83, 0.38, 0.49],
      // The client table says 18 kg; the simulation's roadster weighs 20.
      bicycle: [20, 1.86, 1.02, 0.61],
    };
    for (const kind of ROOF_LOAD_KINDS) {
      const { kg, size } = ROOF_LOADS[kind];
      expect([kg, size.along, size.up, size.across]).toEqual(expected[kind]);
    }
    const heavy = ROOF_LOAD_KINDS.filter((kind) => ROOF_LOADS[kind].heavy);
    expect(heavy).toEqual(['rice', 'trunk', 'bicycle']);
    for (const kind of ROOF_LOAD_KINDS)
      expect(ROOF_LOADS[kind].carry).toBe(
        ROOF_LOADS[kind].heavy ? 'both' : 'shoulder',
      );
  });
});

describe('placing loads on the roof', () => {
  it('fills from the back left, across, then forward', () => {
    const order = fill('bag').map((load) => load.spots);
    expect(order).toHaveLength(ROOF_SPOTS);
    expect(order.slice(0, 7)).toEqual([
      [15],
      [16],
      [17],
      [12],
      [13],
      [14],
      [9],
    ]);
    expect(order.at(-1)).toEqual([2]);
  });

  it('lays a two-spot load along, one spot behind the other in a column', () => {
    expect(placeLoad([], 'trunk')).toEqual([12, 15]);
    const one: RoofLoad = { id: 'a', kind: 'bag', owner: 'h', spots: [15] };
    expect(placeLoad([one], 'trunk')).toEqual([13, 16]);
    // With the back row's middle and right taken by singles and the left by a pair, the next pair goes ahead of it.
    const loads = fill('trunk');
    expect(loads.map((load) => load.spots)).toEqual([
      [12, 15],
      [13, 16],
      [14, 17],
      [6, 9],
      [7, 10],
      [8, 11],
      [0, 3],
      [1, 4],
      [2, 5],
    ]);
  });

  it('lays the bicycle on its side over a block of four, two across and two along', () => {
    expect(ROOF_LOADS.bicycle.spots).toBe(4);
    expect(placeLoad([], 'bicycle')).toEqual([12, 13, 15, 16]);
    // The back left taken: the block beside it; the back row's left two taken: the block ahead of them.
    const one: RoofLoad = { id: 'a', kind: 'bag', owner: 'h', spots: [15] };
    expect(placeLoad([one], 'bicycle')).toEqual([13, 14, 16, 17]);
    const two: RoofLoad = { id: 'b', kind: 'bag', owner: 'h', spots: [17] };
    expect(placeLoad([one, two], 'bicycle')).toEqual([9, 10, 12, 13]);
    const loads = fill('bicycle');
    expect(loads.map((load) => load.spots)).toEqual([
      [12, 13, 15, 16],
      [6, 7, 9, 10],
      [0, 1, 3, 4],
    ]);
  });

  it('takes a lone free spot for a single but not for a pair or a block', () => {
    const loads = fill('bag').filter((load) => load.spots[0] !== 15);
    expect(placeLoad(loads, 'trunk')).toBeUndefined();
    expect(placeLoad(loads, 'bicycle')).toBeUndefined();
    expect(placeLoad(loads, 'bag')).toEqual([15]);
  });

  it('refuses when the grid is full', () => {
    const loads = fill('bag');
    expect(loads).toHaveLength(ROOF_SPOTS);
    expect(placeLoad(loads, 'bag')).toBeUndefined();
  });

  it('refuses a load that would put the roof over 600 kg', () => {
    // Twelve rice sacks are 600 kg: the roof takes them, and not a bag more, with spots still free.
    const loads = fill('rice');
    expect(loads).toHaveLength(12);
    expect(roofKg(loads)).toBe(600);
    expect(placeLoad(loads, 'bag')).toBeUndefined();
    // 588 kg up: a 6 kg bag fits; then, at 594 kg, an 8 kg bundle does not.
    const lighter = loads.slice(0, 11);
    lighter.push({ id: 'b', kind: 'coconuts', owner: 'h', spots: [0] });
    lighter.push({ id: 'c', kind: 'bundle', owner: 'h', spots: [1] });
    expect(roofKg(lighter)).toBe(588);
    expect(placeLoad(lighter, 'bag')).toEqual([8]);
    lighter.push({ id: 'd', kind: 'bag', owner: 'h', spots: [8] });
    expect(placeLoad(lighter, 'bundle')).toBeUndefined();
  });

  it('weighs the roof', () => {
    expect(roofKg([])).toBe(0);
    const loads: RoofLoad[] = [
      { id: 'a', kind: 'banana', owner: 'h', spots: [15] },
      { id: 'b', kind: 'bicycle', owner: 'h', spots: [13, 14, 16, 17] },
      { id: 'c', kind: 'rice', owner: 'h', spots: [17] },
    ];
    expect(roofKg(loads)).toBe(82);
  });
});

describe('a market day', () => {
  it('gives about one in four hailers a load, the same for the same seed', () => {
    const draws = (seed: number) => {
      const draw = seeded(seed);
      return Array.from({ length: 1000 }, () => marketDayLoad(draw));
    };
    const loads = draws(11);
    expect(draws(11)).toEqual(loads);
    const share = loads.filter((kind) => kind !== undefined).length / 1000;
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.35);
  });

  it('is weighted to bananas, bags, bundles and rice', () => {
    const draw = seeded(3);
    const counts = new Map<RoofLoadKind, number>();
    for (let k = 0; k < 8000; k++) {
      const kind = marketDayLoad(draw);
      if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    const count = (kind: RoofLoadKind) => counts.get(kind) ?? 0;
    for (const kind of ['banana', 'bag', 'bundle', 'rice'] as const)
      for (const rare of ['trunk', 'bicycle'] as const)
        expect(count(kind)).toBeGreaterThan(count(rare));
    expect(Object.keys(MARKET_DAY_WEIGHTS).sort()).toEqual(
      [...ROOF_LOAD_KINDS].sort(),
    );
  });

  it('always takes two draws, so what follows stays the same', () => {
    let taken = 0;
    const draw = () => {
      taken++;
      return 0.9;
    };
    expect(marketDayLoad(draw)).toBeUndefined();
    expect(taken).toBe(2);
  });
});
