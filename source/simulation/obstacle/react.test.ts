import { describe, expect, it } from 'vitest';
import { ADULT, type Body } from './body.js';
import type { Obstacle } from './shape.js';
import { crossing } from './shape.js';
import { crouchAt, react, type Ground, type LooseThing } from './react.js';

const CHILD: Body = { height: 1.2, radius: ADULT.radius };
const rect = (x: number, z: number, hu: number, hv: number) =>
  ({ round: false, x, z, ux: 1, uz: 0, hu, hv }) as const;

/** Flat land at 0; an axis-aligned obstacle is stood on where its top is within 1.2 m of the land. */
function ground(
  obstacles: Obstacle[],
  wet: (x: number, z: number) => boolean = () => false,
): Ground {
  const inside = (o: Obstacle, x: number, z: number) =>
    !o.shape.round &&
    Math.abs(x - o.shape.x) <= o.shape.hu &&
    Math.abs(z - o.shape.z) <= o.shape.hv;
  return {
    standAt: (x, z) =>
      Math.max(
        0,
        ...obstacles
          .filter((o) => o.bottom <= 0.05 && o.top <= 1.2 && inside(o, x, z))
          .map((o) => o.top),
      ),
    near: (_x, _z, _r, visit) => obstacles.forEach(visit),
    wet,
  };
}
/** A wall `depth` m deep (along x) across the way, its near face at x = 1. */
const wallAt = (top: number, depth = 0.4): Obstacle => ({
  id: 'w',
  shape: rect(1 + depth / 2, 0, depth / 2, 3),
  bottom: 0,
  top,
});
const from = { x: 0.7, z: 0 };
const to = { x: 0.85, z: 0 };

describe('crossing', () => {
  it('finds where a ray enters and leaves a turned rectangle and a circle', () => {
    const turned = {
      round: false,
      x: 0,
      z: 0,
      ux: 0,
      uz: 1,
      hu: 2,
      hv: 0.5,
    } as const;
    const span = crossing(turned, -3, 0, 1, 0);
    expect(span?.enter).toBeCloseTo(2.5);
    expect(span?.exit).toBeCloseTo(3.5);
    const circle = crossing({ round: true, x: 0, z: 0, r: 1 }, 0, -2, 0, 1);
    expect(circle?.enter).toBeCloseTo(1);
    expect(circle?.exit).toBeCloseTo(3);
    expect(crossing(turned, -3, 5, 1, 0)).toBeUndefined();
  });
});

describe('react', () => {
  it('walks on open ground', () => {
    expect(react(ADULT, from, to, ground([]))).toEqual({ kind: 'walk' });
  });
  it('steps over a kerb (rise ≤ 0.2 h)', () => {
    expect(react(ADULT, from, to, ground([wallAt(0.15)])).kind).toBe('walk');
  });
  it('vaults a thin low wall and lands beyond it', () => {
    const r = react(ADULT, from, to, ground([wallAt(0.7)]));
    expect(r.kind).toBe('vault');
    if (r.kind === 'vault') expect(r.to.x).toBeGreaterThan(1.4 + ADULT.radius);
  });
  it('climbs onto a deep rise (a veranda without steps)', () => {
    const r = react(ADULT, from, to, ground([wallAt(0.5, 3)]));
    expect(r.kind).toBe('climb');
    if (r.kind === 'climb') expect(r.to.x).toBeGreaterThan(1);
  });
  it('is blocked by a wall over 0.6 h', () => {
    expect(react(ADULT, from, to, ground([wallAt(1.1)])).kind).toBe('blocked');
  });
  it('lets an adult vault what blocks a child', () => {
    expect(react(ADULT, from, to, ground([wallAt(0.8)])).kind).toBe('vault');
    expect(react(CHILD, from, to, ground([wallAt(0.8)])).kind).toBe('blocked');
  });
  it('refuses a vault into deep water', () => {
    const wet = (x: number) => x > 1.4;
    expect(react(ADULT, from, to, ground([wallAt(0.7)], wet)).kind).toBe(
      'blocked',
    );
  });
  it('drops off a raised floor (0.2 h < drop ≤ 0.6 h)', () => {
    const floor: Obstacle = {
      id: 'f',
      shape: rect(-1, 0, 1.75, 3),
      bottom: 0,
      top: 0.5,
    };
    const r = react(ADULT, { x: 0.7, z: 0 }, { x: 0.8, z: 0 }, ground([floor]));
    expect(r.kind).toBe('drop');
  });
  it('ducks under a clothesline, walks under a high one, is blocked by a very low one', () => {
    const line = (bottom: number): Obstacle => ({
      id: 'l',
      shape: rect(0.85, 0, 0.15, 3),
      bottom,
      top: bottom + 0.4,
    });
    const r = react(ADULT, from, to, ground([line(1.2)]));
    expect(r.kind).toBe('duck');
    if (r.kind === 'duck') expect(r.crouch).toBeGreaterThan(0);
    expect(react(ADULT, from, to, ground([line(1.8)])).kind).toBe('walk');
    expect(react(ADULT, from, to, ground([line(0.6)])).kind).toBe('blocked');
  });
  it('pushes a kudam (it tips) and a stool (it slides); an ural blocks', () => {
    const thing = (kind: LooseThing['kind']): LooseThing => ({
      id: kind,
      kind,
      x: 1.15,
      z: 0,
      tipped: false,
    });
    const kudam = react(ADULT, from, to, ground([]), [thing('kudam')]);
    expect(kudam).toMatchObject({ kind: 'push', thing: 'kudam', tipped: true });
    if (kudam.kind === 'push') expect(kudam.x).toBeGreaterThan(1.15);
    expect(react(ADULT, from, to, ground([]), [thing('stool')])).toMatchObject({
      kind: 'push',
      tipped: false,
    });
    expect(react(ADULT, from, to, ground([]), [thing('ural')]).kind).toBe(
      'blocked',
    );
  });
  it('does not push what is behind the walker', () => {
    const behind: LooseThing = {
      id: 'b',
      kind: 'stool',
      x: 0.5,
      z: 0,
      tipped: false,
    };
    expect(react(ADULT, from, to, ground([]), [behind]).kind).toBe('walk');
  });
  it('blocks a push into a wall', () => {
    const thing: LooseThing = {
      id: 's',
      kind: 'stool',
      x: 1.15,
      z: 0,
      tipped: false,
    };
    const wall: Obstacle = {
      id: 'w',
      shape: rect(1.45, 0, 0.1, 3),
      bottom: 0,
      top: 2,
    };
    expect(react(ADULT, from, to, ground([wall]), [thing]).kind).toBe(
      'blocked',
    );
  });
});

describe('crouchAt', () => {
  it('keeps a body ducked standing still under a clothesline, upright beside it', () => {
    const line: Obstacle = {
      id: 'l',
      shape: rect(1, 0, 0.15, 3),
      bottom: 1.2,
      top: 1.6,
    };
    expect(crouchAt(ADULT, { x: 1, z: 0 }, ground([line]))).toBeGreaterThan(0);
    expect(crouchAt(ADULT, { x: 2, z: 0 }, ground([line]))).toBe(0);
  });
});
