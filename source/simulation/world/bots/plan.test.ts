import { describe, expect, it } from 'vitest';
import { positionAt, walkSeconds, type BotPlan } from './plan.js';

// An L-shaped walk: 3 m east, then 4 m north (+z), at 1 m/s from t = 10.
const plan: BotPlan = {
  bot: 1,
  activity: 'tea',
  spot: 'tea-1',
  route: [0, 0, 3, 0, 3, 4],
  start: 10,
  speed: 1,
  end: { facing: 1.25, stay: 60 },
};

describe('walkSeconds', () => {
  it('is the route length over the speed', () => {
    expect(walkSeconds(plan)).toBeCloseTo(7);
    expect(walkSeconds({ ...plan, speed: 2 })).toBeCloseTo(3.5);
  });

  it('is 0 for a route of one point', () => {
    expect(walkSeconds({ ...plan, route: [5, 6] })).toBe(0);
  });
});

describe('positionAt', () => {
  it('waits at the first point, facing the first segment, before start', () => {
    expect(positionAt(plan, 0)).toEqual({
      x: 0,
      z: 0,
      facing: 0,
      moving: false,
    });
  });

  it('walks at speed, facing along each segment', () => {
    const a = positionAt(plan, 11.5);
    expect(a.x).toBeCloseTo(1.5);
    expect(a.z).toBeCloseTo(0);
    expect(a.facing).toBeCloseTo(0);
    expect(a.moving).toBe(true);

    const b = positionAt(plan, 15);
    expect(b.x).toBeCloseTo(3);
    expect(b.z).toBeCloseTo(2);
    expect(b.facing).toBeCloseTo(Math.PI / 2);
    expect(b.moving).toBe(true);
  });

  it('stands at the last point facing end.facing once there', () => {
    expect(positionAt(plan, 17)).toEqual({
      x: 3,
      z: 4,
      facing: 1.25,
      moving: false,
    });
    expect(positionAt(plan, 40)).toEqual({
      x: 3,
      z: 4,
      facing: 1.25,
      moving: false,
    });
  });

  it('still stands there after the stay ends', () => {
    expect(positionAt(plan, 10 + 7 + 60 + 100)).toEqual({
      x: 3,
      z: 4,
      facing: 1.25,
      moving: false,
    });
  });

  it('skips zero-length segments', () => {
    const p = { ...plan, route: [0, 0, 0, 0, 0, 2] };
    const at = positionAt(p, 11);
    expect(at.z).toBeCloseTo(1);
    expect(at.facing).toBeCloseTo(Math.PI / 2);
  });

  it('stands at a one-point route', () => {
    expect(positionAt({ ...plan, route: [5, 6] }, 12)).toEqual({
      x: 5,
      z: 6,
      facing: 1.25,
      moving: false,
    });
  });
});
