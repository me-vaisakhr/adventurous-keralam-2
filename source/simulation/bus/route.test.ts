// packages/simulation/src/bus/route.test.ts
import { describe, expect, it } from 'vitest';
import { aheadOf, alongOf, mapRoute, offsetOf, pointAt } from './route.js';

const square = mapRoute({
  points: [
    { x: 0, z: 0 },
    { x: 10, z: 0 },
    { x: 10, z: 10 },
    { x: 0, z: 10 },
  ],
  loop: true,
  cruise: 30,
});

describe('distances along the road', () => {
  it('measures the loop', () => {
    expect(square.length).toBeCloseTo(40, 9);
  });

  it('finds how far along a point lies, and the point at a distance', () => {
    expect(alongOf(square, 4, 0.3, 0).along).toBeCloseTo(4, 9);
    expect(alongOf(square, 10.2, 7, 0).along).toBeCloseTo(17, 9);
    const p = pointAt(square, 25);
    expect(p.x).toBeCloseTo(5, 9);
    expect(p.z).toBeCloseTo(10, 9);
    // Heading 0 along +x, + toward −z: on the third leg it runs toward −x.
    expect(Math.abs(Math.cos(p.heading) + 1)).toBeLessThan(1e-9);
  });

  it('measures ahead round the loop', () => {
    expect(aheadOf(square, 35, 5)).toBeCloseTo(10, 9);
    expect(aheadOf(square, 5, 35)).toBeCloseTo(30, 9);
  });

  it('measures the nearer way round a loop, signed; plainly on an open road', () => {
    expect(offsetOf(square, 38, 2)).toBeCloseTo(4, 9);
    expect(offsetOf(square, 2, 38)).toBeCloseTo(-4, 9);
    const open = mapRoute({ ...square.route, loop: false });
    expect(offsetOf(open, 25, 5)).toBeCloseTo(-20, 9);
  });

  it('refuses a road of fewer than two points, or of no length', () => {
    expect(() =>
      mapRoute({ points: [{ x: 0, z: 0 }], loop: false, cruise: 30 }),
    ).toThrow();
    expect(() =>
      mapRoute({
        points: [
          { x: 1, z: 1 },
          { x: 1, z: 1 },
        ],
        loop: true,
        cruise: 30,
      }),
    ).toThrow();
  });
});
