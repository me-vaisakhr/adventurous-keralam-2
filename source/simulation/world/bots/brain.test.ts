import os from 'node:os';
import { beforeAll, describe, expect, it } from 'vitest';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { buildWalkGrid, type WalkGrid } from '../walk-grid.js';
import { WORLD } from '../world.js';
import { PATH_BUDGET, createVillagers, placeAt, spreadOf } from './brain.js';
import type { BotPlan } from './plan.js';

/** The room's game rate (game seconds per real second, `GAME_SECONDS_PER_REAL_SECOND` in the server's tea service). */
const GAME_RATE = 4.8;
const THINK = 0.5;
const TICK = 1 / 30;

interface Day {
  plans: BotPlan[];
  /** Share of villagers at or walking home at 23:00. */
  homeAt23: number;
  departures: Record<number, number>;
  unreachable: string[];
  cacheSize: number;
  thinkMs: number[];
  searchMs: number[];
  /** Search calls that expanded cells. */
  busySearchMs: number[];
  overBudget: number;
  overCapacity: string[];
}

/** One game day from 05:00: think every 0.5 s of bot clock, search every 1/30 s. */
function simulateDay(world: CompiledWorld, grid: WalkGrid, seed: number): Day {
  const bots = createVillagers(world, grid, seed, { gameRate: GAME_RATE });
  const capacity = new Map(world.spots.map((s) => [s.id, s.capacity]));
  const startHour = 5;
  const daySeconds = (24 * 3600) / GAME_RATE;
  const day: Day = {
    plans: [],
    homeAt23: 0,
    departures: {},
    unreachable: [],
    cacheSize: 0,
    thinkMs: [],
    searchMs: [],
    busySearchMs: [],
    overBudget: 0,
    overCapacity: [],
  };
  let checked23 = false;
  const ticksPerThink = Math.round(THINK / TICK);
  for (let now = 0; now <= daySeconds; now += THINK) {
    const hour = (startHour + (now * GAME_RATE) / 3600) % 24;
    let t = performance.now();
    const made = bots.think(now, hour);
    day.thinkMs.push(performance.now() - t);
    for (const plan of made) {
      day.plans.push(plan);
      if (plan.route.length > 2) {
        const h = Math.floor(hour);
        day.departures[h] = (day.departures[h] ?? 0) + 1;
      }
    }
    // Occupancy, from the brain and from the plans themselves.
    for (const [spot, count] of bots.occupancy())
      if (count > (capacity.get(spot) ?? 0))
        day.overCapacity.push(`${spot} ${count} at ${hour.toFixed(2)}`);
    const onPlans = new Map<string, number>();
    for (const plan of bots.plans())
      onPlans.set(plan.spot, (onPlans.get(plan.spot) ?? 0) + 1);
    for (const [spot, count] of onPlans)
      if (count > (capacity.get(spot) ?? 0))
        day.overCapacity.push(`${spot} ${count} (plans) at ${hour.toFixed(2)}`);
    if (!checked23 && hour >= 23) {
      checked23 = true;
      const home = new Map(bots.villagers.map((v) => [v.id, v.home]));
      const homeward = bots
        .plans()
        .filter((plan) => plan.spot === home.get(plan.bot)).length;
      day.homeAt23 = homeward / bots.villagers.length;
    }
    for (let k = 0; k < ticksPerThink; k += 1) {
      const before = bots.expandedTotal;
      t = performance.now();
      bots.search(PATH_BUDGET);
      const ms = performance.now() - t;
      day.searchMs.push(ms);
      if (bots.expandedTotal > before) day.busySearchMs.push(ms);
      if (bots.expandedTotal - before > PATH_BUDGET) day.overBudget += 1;
    }
  }
  day.unreachable = bots.unreachable();
  day.cacheSize = bots.cacheSize;
  return day;
}

const stats = (ms: number[]) => {
  const sorted = [...ms].sort((a, b) => a - b);
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const p99 = sorted[Math.floor(sorted.length * 0.99)] ?? 0;
  const max = sorted.at(-1) ?? 0;
  return `mean ${mean.toFixed(3)} ms, p99 ${p99.toFixed(2)} ms, max ${max.toFixed(2)} ms (${sorted.length} calls)`;
};

describe('the villagers brain', () => {
  let world: CompiledWorld;
  let grid: WalkGrid;
  let day: Day;
  beforeAll(() => {
    world = compileWorld(WORLD);
    grid = buildWalkGrid(world);
    day = simulateDay(world, grid, 1);
    console.log(
      [
        `plans made: ${day.plans.length}`,
        `departures by hour: ${JSON.stringify(day.departures)}`,
        `home at 23:00: ${(day.homeAt23 * 100).toFixed(0)} %`,
        `unreachable pairs (${day.unreachable.length}): ${day.unreachable.join(', ')}`,
        `route cache: ${day.cacheSize}`,
        `think: ${stats(day.thinkMs)}`,
        `search(${PATH_BUDGET}): ${stats(day.searchMs)}`,
        `search(${PATH_BUDGET}) calls that expanded: ${stats(day.busySearchMs)}`,
      ].join('\n'),
    );
  }, 300_000);

  it('starts every villager at home, staying', () => {
    const bots = createVillagers(world, grid, 1, { gameRate: GAME_RATE });
    const made = bots.think(0, 6);
    expect(made).toHaveLength(bots.villagers.length);
    for (const plan of made) {
      const villager = bots.villagers[plan.bot];
      expect(plan.spot).toBe(villager?.home);
      expect(plan.activity).toBe('home');
    }
    expect(bots.plans()).toHaveLength(bots.villagers.length);
    expect(bots.think(0.5, 6)).toEqual([]);
  });

  it('stands two villagers at one spot apart, each at their own place round it', () => {
    const bots = createVillagers(world, grid, 1, { gameRate: GAME_RATE });
    const made = bots.think(0, 6);
    const byHome = new Map<string, number[][]>();
    for (const plan of made)
      byHome.set(plan.spot, [
        ...(byHome.get(plan.spot) ?? []),
        plan.route.slice(-2),
      ]);
    const shared = [...byHome.values()].find((at) => at.length > 1);
    if (!shared) throw new Error('No home with two villagers');
    const [a, b] = shared;
    expect(
      Math.hypot((a?.[0] ?? 0) - (b?.[0] ?? 0), (a?.[1] ?? 0) - (b?.[1] ?? 0)),
    ).toBeGreaterThan(0.3);
  });

  it('spreads a full spot over its area, each place apart, within its spread', () => {
    const open = { ...grid, blockedAt: () => false };
    const spot = { id: 'school-test', x: 10, z: -5, capacity: 30 };
    const places = Array.from({ length: 30 }, (_, slot) =>
      placeAt(open, spot, slot),
    );
    for (const [x, z] of places)
      expect(Math.hypot(x - 10, z + 5)).toBeLessThanOrEqual(spreadOf(30));
    let closest = Infinity;
    for (let i = 0; i < places.length; i += 1)
      for (let j = i + 1; j < places.length; j += 1) {
        const a = places[i] ?? [0, 0];
        const b = places[j] ?? [0, 0];
        closest = Math.min(closest, Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
    expect(closest).toBeGreaterThan(0.5);
  });

  it('walks to its spot: every route ends within its spread of the spot (at their own place on it)', () => {
    const spot = new Map(world.spots.map((s) => [s.id, s]));
    expect(day.plans.length).toBeGreaterThan(120);
    for (const plan of day.plans) {
      const s = spot.get(plan.spot);
      const x = plan.route.at(-2) ?? Infinity;
      const z = plan.route.at(-1) ?? Infinity;
      expect(Math.hypot(x - (s?.x ?? 0), z - (s?.z ?? 0))).toBeLessThanOrEqual(
        spreadOf(s?.capacity ?? 1) + 1e-9,
      );
    }
  });

  it('never fills a spot past its capacity', () => {
    expect(day.overCapacity).toEqual([]);
  });

  it('has most villagers at or walking home at 23:00', () => {
    expect(day.homeAt23).toBeGreaterThanOrEqual(0.8);
  });

  it('never expands more cells in one search call than its budget', () => {
    expect(day.overBudget).toBe(0);
  });

  it.skipIf((os.loadavg()[0] ?? 0) >= 10)(
    'keeps every search call under the tick budget through the busy morning (05:00–08:00)',
    () => {
      const bots = createVillagers(world, grid, 2, { gameRate: GAME_RATE });
      /** Search calls that expanded cells (most calls find the queue empty and take microseconds). */
      const ms: number[] = [];
      let departures = 0;
      for (let now = 0; now <= (3 * 3600) / GAME_RATE; now += THINK) {
        for (const plan of bots.think(now, 5 + (now * GAME_RATE) / 3600))
          if (plan.route.length > 2) departures += 1;
        for (let k = 0; k < THINK / TICK; k += 1) {
          const before = bots.expandedTotal;
          const t = performance.now();
          bots.search(PATH_BUDGET);
          const took = performance.now() - t;
          if (bots.expandedTotal > before) ms.push(took);
        }
      }
      ms.sort((a, b) => a - b);
      const p999 = ms[Math.floor(ms.length * 0.999)] ?? 0;
      console.log(
        `05:00–08:00: ${departures} departures, ${ms.length} busy search calls, p99.9 ${p999.toFixed(2)} ms, max ${(ms.at(-1) ?? 0).toFixed(2)} ms`,
      );
      expect(departures).toBeGreaterThan(120);
      expect(p999).toBeLessThan(2);
    },
    300_000,
  );

  it('is the same for the same seed', () => {
    const again = simulateDay(world, grid, 1);
    expect(again.plans).toEqual(day.plans);
  }, 300_000);
});
