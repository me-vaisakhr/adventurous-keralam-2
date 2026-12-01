import { describe, expect, it } from 'vitest';
import type { LooseThing } from '../../obstacle/react.js';
import { crossings } from './nudge.js';
import type { BotPlan } from './plan.js';

const plan: BotPlan = {
  bot: 1,
  activity: 'wander',
  spot: 's',
  route: [0, 0, 10, 0, 10, 10],
  start: 100,
  speed: 2,
  end: { facing: 0, stay: 60 },
};
const thing = (id: string, kind: LooseThing['kind'], x: number, z: number) => ({
  id,
  kind,
  x,
  z,
  tipped: false,
});

describe('crossings', () => {
  it('pushes a kudam on the route along the walk, when the villager reaches it', () => {
    const [nudge, ...rest] = crossings(plan, [thing('k', 'kudam', 4, 0.1)]);
    expect(rest).toEqual([]);
    expect(nudge).toMatchObject({ thing: 'k', at: 102, tipped: true });
    expect(nudge?.x).toBeCloseTo(4.4);
  });
  it('finds things on later legs in walking order', () => {
    const found = crossings(plan, [
      thing('late', 'stool', 10, 6),
      thing('early', 'bucket', 2, 0),
    ]);
    expect(found.map((n) => n.thing)).toEqual(['early', 'late']);
    expect(found[1]?.at).toBeCloseTo(100 + 16 / 2);
    expect(found[1]?.z).toBeCloseTo(6.4);
  });
  it('leaves things a metre off the route, and urals, alone', () => {
    expect(
      crossings(plan, [thing('off', 'kudam', 4, 1), thing('u', 'ural', 5, 0)]),
    ).toEqual([]);
  });
});
