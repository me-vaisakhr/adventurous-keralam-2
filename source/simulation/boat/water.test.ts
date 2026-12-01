import { describe, expect, it } from 'vitest';
import { riverWater } from './water.js';

describe('riverWater', () => {
  const w = riverWater({
    width: 40,
    depth: 3,
    speed: 1,
    bank: 0.3,
    bankTop: 2,
  });
  const f = { x: 0, z: 0 };

  it('is deepest mid-stream and dry up the bank', () => {
    expect(w.bed(0, 0)).toBeCloseTo(-3);
    expect(w.bed(0, 19.9)).toBeGreaterThan(-0.2);
    expect(w.bed(0, -19.9)).toBeGreaterThan(-0.2);
    expect(w.bed(0, 40)).toBeCloseTo(2);
  });

  it('flows fastest mid-stream, along +x, and not on the bank', () => {
    w.flow(5, 0, f);
    expect(f.x).toBeCloseTo(1);
    expect(f.z).toBe(0);
    w.flow(5, 19, f);
    expect(f.x).toBeLessThan(0.4);
    w.flow(5, 30, f);
    expect(f.x).toBe(0);
  });
});
