import { describe, expect, it } from 'vitest';
import { kadavuBed, kadavuLayout, KADAVUS } from './kadavu.js';

describe('kadavu', () => {
  it('shows more steps at low water and keeps the slab ankle-deep or just dry', () => {
    const high = kadavuLayout(KADAVUS.ferry, 0.6);
    const low = kadavuLayout(KADAVUS.ferry, 2.2);
    expect(low.steps.length).toBeGreaterThan(high.steps.length);
    for (const l of [high, low]) {
      expect(l.slab.y).toBeLessThanOrEqual(0.1);
      expect(l.slab.y).toBeGreaterThan(-0.25);
      expect(l.dry).toBe(false);
    }
  });

  it('steps down a knee-high rise at a time, each tread lower and further out', () => {
    const l = kadavuLayout(KADAVUS.ferry, 1.5);
    let last = { x: -Infinity, y: Infinity };
    for (const step of l.steps) {
      expect(step.x).toBeGreaterThan(last.x);
      expect(step.y).toBeLessThan(last.y);
      last = step;
    }
    expect(l.slab.x).toBeGreaterThan(last.x);
  });

  it('runs out of steps above a very low river: the slab stands dry', () => {
    const l = kadavuLayout(KADAVUS.ferry, 4);
    expect(l.dry).toBe(true);
    expect(l.slab.y).toBeGreaterThan(0.1);
  });

  it('is solid on the flight and the slab, the river bed beyond', () => {
    const spec = KADAVUS.ferry;
    const l = kadavuLayout(spec, 1);
    expect(kadavuBed(l, spec, l.slab.x + 0.2, 0, -3)).toBeCloseTo(l.slab.y);
    expect(kadavuBed(l, spec, -1, 0, -3)).toBeCloseTo(1);
    expect(kadavuBed(l, spec, l.slab.x + l.slab.depth + 0.5, 0, -3)).toBe(-3);
    expect(kadavuBed(l, spec, 0.1, spec.width, -3)).toBe(-3);
  });

  it('gives the touch spot at the slab edge, a post beside it, a heap ground only at the sand kadavu', () => {
    const l = kadavuLayout(KADAVUS.ferry, 1);
    expect(l.touch.x).toBeCloseTo(l.slab.x + l.slab.depth);
    expect(l.post).toBeDefined();
    expect(l.heap).toBeUndefined();
    expect(kadavuLayout(KADAVUS.sand, 1).heap).toBeDefined();
  });
});
