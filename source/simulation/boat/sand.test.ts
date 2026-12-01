import { describe, expect, it } from 'vitest';
import { heapShape, newSandWork, SAND, stepSand } from './sand.js';

describe('sand work', () => {
  it('dives until the boat is low, then carries it all to the heap', () => {
    const s = newSandWork(['d1', 'd2', 'd3'], ['c1', 'c2'], 7);
    let freeboard = 0.6;
    stepSand(s, 1, { atBed: true, alongside: false }, freeboard, 12);
    expect(s.phase).toBe('diving');
    for (let t = 0; t < 4 * 3600 && s.phase === 'diving'; t += 1) {
      freeboard = 0.6 - s.sand * 0.2; // a stand-in hull: 0.2 m lower for each m³
      stepSand(s, 1, { atBed: true, alongside: false }, freeboard, 12);
    }
    expect(s.phase).toBe('to-shore');
    expect(freeboard).toBeLessThanOrEqual(SAND.target + 0.02);
    expect(s.divers.every((d) => d.phase === 'aboard')).toBe(true);
    const loaded = s.sand;
    expect(loaded).toBeGreaterThan(2);
    stepSand(s, 60, { atBed: false, alongside: false }, freeboard, 12);
    expect(s.sand).toBe(loaded); // nothing unloads before the shore
    for (let t = 0; t < 8 * 3600 && s.phase !== 'to-bed'; t += 1)
      stepSand(s, 1, { atBed: false, alongside: true }, 0.5, 12);
    expect(s.phase).toBe('to-bed');
    expect(s.sand).toBe(0);
    expect(s.heap).toBeCloseTo(loaded, 6);
    expect(s.trips).toBeGreaterThan(loaded / SAND.basket - 1);
  });

  it('dives for 30–55 s each time', () => {
    const s = newSandWork(['d1'], [], 3);
    stepSand(s, 1, { atBed: true, alongside: false }, 0.6, 0);
    const downs: number[] = [];
    let down = 0;
    for (let t = 0; t < 600; t += 0.5) {
      stepSand(s, 0.5, { atBed: true, alongside: false }, 0.6, 0);
      const d = s.divers[0];
      if (d?.phase === 'down') down += 0.5;
      else if (down > 0) {
        downs.push(down);
        down = 0;
      }
    }
    expect(downs.length).toBeGreaterThan(4);
    for (const d of downs) {
      expect(d).toBeGreaterThanOrEqual(SAND.diveMin - 0.5);
      expect(d).toBeLessThanOrEqual(SAND.diveMax + 0.5);
    }
    expect(new Set(downs).size).toBeGreaterThan(1);
  });

  it('heaps as a cone at the angle of repose', () => {
    const { radius, height } = heapShape(3);
    expect(height / radius).toBeCloseTo(Math.tan(SAND.repose), 6);
    expect((Math.PI * radius * radius * height) / 3).toBeCloseTo(3, 6);
    expect(heapShape(0)).toEqual({ radius: 0, height: 0 });
  });
});
