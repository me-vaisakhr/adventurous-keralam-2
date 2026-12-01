import { describe, expect, it } from 'vitest';
import { payload, type PayloadBase } from './payload.js';

const BASE: PayloadBase = {
  kerb: 4000,
  centre: { along: 0.5, height: 1.0 },
  wheelbase: 4,
  ratedGross: 12000,
};

describe('payload', () => {
  it('with nothing aboard is the kerb, its centre and its axle shares', () => {
    const p = payload(BASE, []);
    expect(p.mass).toBe(4000);
    expect(p.along).toBeCloseTo(0.5);
    expect(p.height).toBeCloseTo(1.0);
    expect(p.across).toBe(0);
    // 0.5 m ahead of the middle of a 4 m wheelbase: 5/8 on the front axle.
    expect(p.front).toBeCloseTo(2500);
    expect(p.rear).toBeCloseTo(1500);
    expect(p.rated).toBeCloseTo(4000 / 12000);
  });

  it('a piece over the rear axle goes all on the rear; high up, it raises the centre', () => {
    const p = payload(BASE, [{ kg: 2000, along: -2, across: 0, height: 4 }]);
    expect(p.mass).toBe(6000);
    expect(p.front).toBeCloseTo(2500);
    expect(p.rear).toBeCloseTo(3500);
    expect(p.height).toBeCloseTo((4000 * 1 + 2000 * 4) / 6000);
  });

  it('a piece to one side moves the centre across; nothing and less than nothing weigh nothing', () => {
    const p = payload(BASE, [
      { kg: 1000, along: 0.5, across: 1, height: 1 },
      { kg: 0, along: 9, across: 9, height: 9 },
      { kg: -50, along: 9, across: 9, height: 9 },
    ]);
    expect(p.mass).toBe(5000);
    expect(p.across).toBeCloseTo(0.2);
    expect(p.along).toBeCloseTo(0.5);
  });

  it('says how far over its rating it is', () => {
    expect(
      payload(BASE, [{ kg: 12000, along: 0, across: 0, height: 1 }]).rated,
    ).toBeCloseTo(16000 / 12000);
  });
});
