import { describe, expect, it } from 'vitest';
import { touching } from './obstacles.js';
import { clamp, pushOnce, RPM } from './units.js';

describe('vehicle units', () => {
  it('converts rad/s to rpm and clamps', () => {
    expect(100 * RPM).toBeCloseTo(954.93, 1);
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
  });

  it('pushes an event once a frame', () => {
    const events: string[] = [];
    pushOnce(events, 'click');
    pushOnce(events, 'click');
    expect(events).toEqual(['click']);
  });

  it('finds a circle touching a box and the way out', () => {
    const hit = touching(
      { x: 0, z: 0, r: 1 },
      { kind: 'wall', box: { minX: 0.5, maxX: 2, minZ: -1, maxZ: 1 } },
    );
    expect(hit?.nx).toBeCloseTo(-1);
    expect(hit?.depth).toBeCloseTo(0.5);
    expect(
      touching({ x: 0, z: 0, r: 1 }, { kind: 'tree', x: 5, z: 0, radius: 0.3 }),
    ).toBeUndefined();
  });
});
