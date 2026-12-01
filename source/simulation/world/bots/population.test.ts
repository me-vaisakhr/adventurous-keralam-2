import { beforeAll, describe, expect, it } from 'vitest';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { WORLD } from '../world.js';
import { villagerBody } from './body.js';
import { POPULATION, populate, type Villager } from './population.js';

describe('populate', () => {
  let world: CompiledWorld;
  let villagers: readonly Villager[];
  beforeAll(() => {
    world = compileWorld(WORLD);
    villagers = populate(world, 1);
  });

  it('gives 120 villagers: Vayalkara 40, Puthenkavala 50, Malayoram 30', () => {
    expect(POPULATION).toEqual({ paddy: 40, market: 50, hill: 30 });
    expect(villagers).toHaveLength(120);
    const count = (place: string) =>
      villagers.filter((v) => v.place === place).length;
    expect(count('paddy')).toBe(40);
    expect(count('market')).toBe(50);
    expect(count('hill')).toBe(30);
    expect(new Set(villagers.map((v) => v.id)).size).toBe(120);
  });

  it('homes each in a home spot of their own place, within capacity where the place has room', () => {
    const spot = new Map(world.spots.map((s) => [s.id, s]));
    for (const v of villagers) {
      const home = spot.get(v.home);
      expect(home?.kind).toBe('home');
      expect(home?.place).toBe(v.place);
    }
    for (const place of Object.keys(POPULATION)) {
      const homes = world.spots.filter(
        (s) => s.place === place && s.kind === 'home',
      );
      const room = homes.reduce((sum, s) => sum + s.capacity, 0);
      const people = villagers.filter((v) => v.place === place).length;
      if (room < people) {
        console.info(`${place}: ${people} villagers, ${room} home places`);
        continue;
      }
      for (const home of homes)
        expect(
          villagers.filter((v) => v.home === home.id).length,
        ).toBeLessThanOrEqual(home.capacity);
    }
  });

  it('makes about 3 in 10 children, each drawn as a boy or a girl; every adult works in their place, children never', () => {
    const children = villagers.filter((v) => v.age === 'child').length;
    expect(children).toBeGreaterThanOrEqual(26);
    expect(children).toBeLessThanOrEqual(48);
    // A school's children were drawn as men and women when the age was rolled apart from the look.
    for (const v of villagers) expect(v.age).toBe(villagerBody(v.id).class);
    const spot = new Map(world.spots.map((s) => [s.id, s]));
    for (const v of villagers) {
      if (v.age === 'child') {
        expect(v.work).toBeUndefined();
        continue;
      }
      const hasWork = world.spots.some(
        (s) => s.place === v.place && s.kind === 'work',
      );
      if (!hasWork) {
        expect(v.work).toBeUndefined();
        continue;
      }
      const work = v.work === undefined ? undefined : spot.get(v.work);
      expect(work?.kind).toBe('work');
      expect(work?.place).toBe(v.place);
    }
  });

  it('is the same for the same seed, and the seed matters', () => {
    expect(populate(world, 1)).toEqual(villagers);
    expect(populate(world, 2)).not.toEqual(villagers);
  });
});
