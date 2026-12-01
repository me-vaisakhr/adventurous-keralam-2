import { describe, expect, it } from 'vitest';
import {
  senseWariness,
  type SensedPerson,
  type SensingInsect,
} from './insect-sense.js';

const butterfly: SensingInsect = {
  species: 'common-mormon',
  at: { x: 0, y: 1, z: 0 },
  // Facing +x.
  heading: 0,
  wary: 0.2,
  scaredUntil: 0,
};
const dragonfly: SensingInsect = { ...butterfly, species: 'ground-skimmer' };
const person = (overrides: Partial<SensedPerson>): SensedPerson => ({
  id: 'a',
  x: 1.5,
  z: 0,
  moving: true,
  gait: 'walk',
  reaching: false,
  ...overrides,
});
const after = (insect: SensingInsect, people: SensedPerson[], clock = 10) =>
  senseWariness(insect, people, 0.2, clock);

describe('insect wariness', () => {
  it('rises most for running, less walking and least creeping', () => {
    const run = after(butterfly, [person({ gait: 'run' })]);
    const walk = after(butterfly, [person({ gait: 'walk' })]);
    const creep = after(butterfly, [person({ gait: 'crouch' })]);
    expect(run).toBeGreaterThan(walk);
    expect(walk).toBeGreaterThan(creep);
    expect(creep).toBeGreaterThan(butterfly.wary);
  });

  it('falls while everyone near stays still', () => {
    expect(after(butterfly, [person({ moving: false })])).toBeLessThan(
      butterfly.wary,
    );
    expect(after(butterfly, [])).toBeLessThan(butterfly.wary);
  });

  it('ignores people outside its alarm radius', () => {
    expect(after(butterfly, [person({ x: 20 })])).toBeLessThan(butterfly.wary);
  });

  it('lets a butterfly be crept up on from behind more than in front', () => {
    const front = after(butterfly, [person({ x: 1.5 })]);
    const behind = after(butterfly, [person({ x: -1.5 })]);
    expect(behind).toBeLessThan(front);
  });

  it('gives a dragonfly no blind side', () => {
    expect(after(dragonfly, [person({ x: -1.5 })])).toBeCloseTo(
      after(dragonfly, [person({ x: 1.5 })]),
    );
  });

  it('adds people up', () => {
    const one = after(butterfly, [person({})]);
    const two = after(butterfly, [person({}), person({ id: 'b', z: 0.4 })]);
    expect(two).toBeGreaterThan(one);
  });

  it('rises faster soon after a scare', () => {
    const calm = after(butterfly, [person({})]);
    const scared = after({ ...butterfly, scaredUntil: 20 }, [person({})]);
    expect(scared).toBeGreaterThan(calm);
  });

  it('notices hands reaching out', () => {
    expect(
      after(butterfly, [person({ moving: false, reaching: true, x: 0.6 })]),
    ).toBeGreaterThan(butterfly.wary);
  });
});
