import { beforeAll, describe, expect, it } from 'vitest';
import { villagerBody } from '../bots/body.js';
import { populate, type Villager } from '../bots/population.js';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { WORLD } from '../world.js';
import { createFleet, type Fleet } from './fleet.js';
import {
  assignJobs,
  busTimetable,
  SHIFTS,
  type Job,
  type Role,
} from './jobs.js';

const lookOf = (id: number) => villagerBody(id).look;

/** The roles each vehicle's jobs hold, sorted. */
function rolesByVehicle(jobs: readonly Job[]): Map<string, Role[]> {
  const out = new Map<string, Role[]>();
  for (const job of jobs)
    out.set(job.vehicle, [...(out.get(job.vehicle) ?? []), job.role].sort());
  return out;
}

describe('jobs on the big map', () => {
  let world: CompiledWorld;
  let fleet: Fleet;
  let villagers: Villager[];
  let jobs: Job[];
  beforeAll(() => {
    world = compileWorld(WORLD);
    fleet = createFleet(world, 7);
    villagers = populate(world, 7);
    jobs = assignJobs(world, fleet, villagers, 7);
  }, 240_000);

  it('crews every vehicle: bus driver + conductor, lorry driver + loader, one auto/taxi driver, an owner', () => {
    const roles = rolesByVehicle(jobs);
    const want: Record<string, Role[]> = {
      bus: ['bus-driver', 'conductor'],
      lorry: ['loader', 'lorry-driver'],
      auto: ['auto-driver'],
      taxi: ['taxi-driver'],
    };
    for (const v of fleet.vehicles)
      expect([v.id, roles.get(v.id)]).toEqual([
        v.id,
        want[v.model] ?? ['owner'],
      ]);
    expect(roles.size).toBe(fleet.vehicles.length);
  });

  it('gives nobody two jobs and no child a job', () => {
    const held = jobs.map((j) => j.villager);
    expect(new Set(held).size).toBe(held.length);
    const byId = new Map(villagers.map((v) => [v.id, v]));
    for (const job of jobs) expect(byId.get(job.villager)?.age).toBe('adult');
  });

  it('puts men on the buses and lorries, men or women on autos and taxis', () => {
    for (const job of jobs) {
      const look = lookOf(job.villager);
      if (
        ['bus-driver', 'conductor', 'lorry-driver', 'loader'].includes(job.role)
      )
        expect([job.role, look]).toEqual([job.role, 'man']);
      else if (job.role !== 'owner') expect(['man', 'woman']).toContain(look);
    }
  });

  it("gives a private vehicle to its house's villager when one is free", () => {
    const homeOf = new Map(villagers.map((v) => [v.id, v.home]));
    const holders = new Set(jobs.map((j) => j.villager));
    for (const job of jobs.filter((j) => j.role === 'owner')) {
      const spot = world.parking.find((p) => p.id === job.vehicle);
      const plot = spot && 'plot' in spot.at ? spot.at.plot : undefined;
      if (plot === undefined) continue;
      const house = `home-${plot}`;
      if (homeOf.get(job.villager) === house) continue;
      // Not from the house: then every adult of the house already holds a job.
      const free = villagers.filter(
        (v) => v.home === house && v.age === 'adult' && !holders.has(v.id),
      );
      expect([job.vehicle, free]).toEqual([job.vehicle, []]);
    }
  });

  it('gives each role its shift (spec §3 Day plan); owners none', () => {
    expect(SHIFTS).toEqual({
      'bus-driver': { from: 6, to: 21 },
      conductor: { from: 6, to: 21 },
      'auto-driver': { from: 7, to: 20 },
      'taxi-driver': { from: 8, to: 19 },
      'lorry-driver': { from: 7, to: 18 },
      loader: { from: 7, to: 18 },
    });
    for (const job of jobs)
      expect(job.shift).toEqual(
        job.role === 'owner' ? undefined : SHIFTS[job.role],
      );
  });

  it('is the same for the same seed and differs for another', () => {
    expect(assignJobs(world, fleet, villagers, 7)).toEqual(jobs);
    expect(assignJobs(world, fleet, villagers, 8)).not.toEqual(jobs);
  });

  it('takes a crew from the nearest place when its own has no men', () => {
    // Vayalkara's women only: the paddy buses' men must come from elsewhere. Just the seven buses to crew (14 men),
    // as the market's and the hill's 19 men could not crew the lorries too.
    const few = villagers.filter(
      (v) => v.place !== 'paddy' || lookOf(v.id) === 'woman',
    );
    const buses = {
      ...fleet,
      vehicles: fleet.vehicles.filter((v) => v.model === 'bus'),
    };
    const crews = assignJobs(world, buses, few, 7).filter(
      (j) => j.role === 'bus-driver' || j.role === 'conductor',
    );
    const placeOf = new Map(few.map((v) => [v.id, v.place]));
    expect(crews.length).toBe(14);
    for (const job of crews)
      expect(placeOf.get(job.villager)).not.toBe('paddy');
  });

  it("gives a private vehicle the nearest home's villager in its place when its house has none", () => {
    const job = jobs.find((j) => {
      if (j.role !== 'owner') return false;
      const spot = world.parking.find((p) => p.id === j.vehicle);
      return spot !== undefined && 'plot' in spot.at;
    });
    if (!job) throw new Error('no private vehicle parked at a house');
    const house = villagers.find((v) => v.id === job.villager)?.home;
    const rest = villagers.filter((v) => v.home !== house);
    const owner = assignJobs(world, fleet, rest, 7).find(
      (j) => j.vehicle === job.vehicle,
    );
    const spot = world.parking.find((p) => p.id === job.vehicle);
    const ownerOf = rest.find((v) => v.id === owner?.villager);
    expect(ownerOf?.place).toBe(spot?.place);
    expect(ownerOf?.home).not.toBe(house);
  });

  it('fails loudly when there are not enough adults to crew the fleet', () => {
    expect(() => assignJobs(world, fleet, villagers.slice(0, 10), 7)).toThrow(
      /not enough/,
    );
  });
});

describe('the bus timetable', () => {
  const ROUND = 1.2; // game hours out and back, driving
  /** Enough buses on a route to keep 30–40 minutes on that run. */
  const BUSES = 3;

  it('runs from 06:00 every 30–40 min, the last back by 21:00', () => {
    for (const id of ['R1', 'R2', 'R3']) {
      const { departures, turnaround } = busTimetable(id, ROUND, BUSES);
      expect(departures[0]).toBe(6);
      for (let i = 1; i < departures.length; i++) {
        const gap = ((departures[i] ?? 0) - (departures[i - 1] ?? 0)) * 60;
        expect(gap).toBeGreaterThanOrEqual(30 - 1e-9);
        expect(gap).toBeLessThanOrEqual(40 + 1e-9);
      }
      expect(turnaround).toBeGreaterThanOrEqual(600);
      expect(turnaround).toBeLessThanOrEqual(900);
      const back = (departures.at(-1) ?? 0) + ROUND + turnaround / 3600;
      expect(back).toBeLessThanOrEqual(21 + 1e-9);
      // The last that fits: one more, at most 40 min on, would be back late.
      expect(back + 40 / 60).toBeGreaterThan(21);
    }
  });

  it('is seeded by the route id', () => {
    expect(busTimetable('R1', ROUND, BUSES)).toEqual(
      busTimetable('R1', ROUND, BUSES),
    );
    expect(busTimetable('R1', ROUND, BUSES)).not.toEqual(
      busTimetable('R2', ROUND, BUSES),
    );
  });

  it("spaces the departures wider where the route's buses could not keep 30–40 minutes (each takes every n-th)", () => {
    // Two buses on a run of 1 h 20 min and its wait: each is back in time for its next but one.
    const { departures, turnaround } = busTimetable('R1', 4 / 3, 2);
    const run = 4 / 3 + turnaround / 3600;
    for (let i = 2; i < departures.length; i++)
      expect(
        (departures[i] ?? 0) - (departures[i - 2] ?? 0),
      ).toBeGreaterThanOrEqual(run - 1e-9);
    expect(departures[0]).toBe(6);
  });
});
