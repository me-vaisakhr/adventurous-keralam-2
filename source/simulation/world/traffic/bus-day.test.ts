import { beforeAll, describe, expect, it } from 'vitest';
import type { Leg } from '../../road/route.js';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { WORLD } from '../world.js';
import {
  bayOn,
  busRoute,
  busRuns,
  runSeconds,
  runStops,
  standDir,
} from './bus-day.js';

const route = (id: string) => {
  const r = WORLD.routes.find((each) => each.id === id);
  if (!r) throw new Error(`no route ${id}`);
  return r;
};
const roads = (legs: readonly Leg[]) => legs.map((l) => l.road);

/** No leg straight back along the road it came by: a turn on the spot. */
const turnsOnTheSpot = (legs: readonly Leg[]) =>
  legs.some((leg, i) => {
    const next = legs[i + 1];
    return next?.road === leg.road && next.dir !== leg.dir;
  });

describe("a bus's runs between its stands", () => {
  let world: CompiledWorld;
  beforeAll(() => {
    world = compileWorld(WORLD);
  }, 300_000);

  it('runs R1 and R2 out to the far stand and back, each ending the way its stand faces, never turning on the spot', () => {
    for (const id of ['R1', 'R2']) {
      const runs = busRuns(world, route(id));
      const { far, back } = runs;
      if (!far || !back) throw new Error(`${id} is no out-and-back run`);
      for (const [legs, from, to] of [
        [runs.out, runs.home, far],
        [back, far, runs.home],
      ] as const) {
        expect(legs[0]).toEqual({
          road: from.config.road,
          dir: standDir(from),
        });
        expect(legs.at(-1)).toEqual({
          road: to.config.road,
          dir: standDir(to),
        });
        expect(turnsOnTheSpot(legs)).toBe(false);
        expect(() => busRoute(world.network, legs)).not.toThrow();
      }
    }
    // Round the turning circles by the quarry and the estate; home by the market loop from Puthenkavala junction.
    const r1 = busRuns(world, route('R1'));
    const r2 = busRuns(world, route('R2'));
    expect(roads(r1.out)).toContain('quarry-loop-a');
    expect(roads(r1.out)).toContain('quarry-loop-b');
    expect(roads(r2.out)).toContain('estate-turn-a');
    expect(roads(r2.out)).toContain('estate-turn-b');
    for (const { back } of [r1, r2])
      expect(roads(back ?? []).slice(-2)).toEqual([
        'market-loop',
        'main-west-b',
      ]);
  });

  it('takes R3 round its loop from its one stand back to it', () => {
    const runs = busRuns(world, route('R3'));
    expect(runs.far).toBeUndefined();
    const stand = { road: runs.home.config.road, dir: standDir(runs.home) };
    expect(runs.out[0]).toEqual(stand);
    expect(runs.out.at(-1)).toEqual(stand);
    expect(turnsOnTheSpot(runs.out)).toBe(false);
  });

  it('puts a bay where the run in ends and the run out starts in one pose, and names the stops on the way', () => {
    const runs = busRuns(world, route('R1'));
    const out = busRoute(world.network, runs.out);
    const back = busRoute(world.network, runs.back ?? []);
    runs.home.bays.forEach((_, k) => {
      const leaving = bayOn(world.network, out, runs.home, k, 'start');
      const coming = bayOn(world.network, back, runs.home, k, 'end');
      expect(
        Math.hypot(leaving.x - coming.x, leaving.z - coming.z),
      ).toBeLessThan(0.05);
      expect(Math.cos(leaving.heading - coming.heading)).toBeGreaterThan(0.999);
    });
    const stops = runStops(world, out);
    expect(stops.length).toBeGreaterThan(2);
    expect(stops.every((s) => s.name !== 'Stop')).toBe(true);
    // The far stand's front bay, a few km on: some minutes at the roads' pace.
    const far = runs.far;
    if (!far) throw new Error('no far stand');
    const seconds = runSeconds(
      out,
      bayOn(world.network, out, far, 0, 'end').along,
    );
    expect(seconds).toBeGreaterThan(200);
    expect(seconds).toBeLessThan(600);
  });
});
