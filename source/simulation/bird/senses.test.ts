import { describe, expect, it } from 'vitest';
import { senseThreat } from './senses.js';
import type { BirdObject, BirdThreat } from './types.js';

const senses = { flush: { person: 8, dog: 12, cat: 6, vehicle: 15, cattle: 0 }, fov: 5.2 };
const eye = { x: 0, y: 0.34, z: 0, heading: 0 };
const at = (kind: BirdThreat['kind'], x: number, vx = 0, z = 0, noise = 0): BirdThreat => ({
  id: kind, kind, x, z, vx, vz: 0, radius: 0.3, height: kind === 'person' ? 1.6 : 0.6, noise,
});
const wall: BirdObject = { id: 'wall', kind: 'wall', x: 3, z: 0, shape: { halfX: 0.15, halfZ: 6 }, bottom: 0, top: 2.2, opacity: 1 };
const hedge: BirdObject = { ...wall, id: 'hedge', kind: 'foliage', top: 1.8, opacity: 0.5 };

describe('senseThreat', () => {
  it('ignores what is far, is alert at twice the flush distance, flushes inside it', () => {
    expect(senseThreat(eye, senses, [at('person', 20, -1)], []).state).toBe('calm');
    expect(senseThreat(eye, senses, [at('person', 12, -1)], []).state).toBe('alert');
    expect(senseThreat(eye, senses, [at('person', 7, -1)], []).state).toBe('flush');
  });
  it('lets a slow walker closer, and flushes early from a running dog', () => {
    expect(senseThreat(eye, senses, [at('person', 6, -0.5)], []).state).toBe('alert');
    expect(senseThreat(eye, senses, [at('person', 4.5, -0.5)], []).state).toBe('flush');
    expect(senseThreat(eye, senses, [at('dog', 16, -5)], []).state).toBe('flush');
  });
  it('ignores a kind whose flush distance is 0 (an egret among cattle)', () => {
    expect(senseThreat(eye, senses, [at('cattle', 0.5)], []).state).toBe('calm');
  });
  it('keeps feeding near a person standing still a few metres off; watches one coming', () => {
    expect(senseThreat(eye, senses, [at('person', 7, 0)], []).state).toBe('calm');
    expect(senseThreat(eye, senses, [at('person', 7, -0.5)], []).state).toBe('alert');
    expect(senseThreat(eye, senses, [at('person', 5.5, 0)], []).state).toBe('alert');
  });
  it('names the most pressing threat', () => {
    expect(senseThreat(eye, senses, [at('person', 12, -1), at('dog', 9, -1)], []).threat?.id).toBe('dog');
  });
  it('does not see a person behind a wall; notices one only very close', () => {
    expect(senseThreat(eye, senses, [at('person', 5, -1)], [wall]).state).toBe('calm');
    expect(senseThreat(eye, senses, [at('person', 1.2, -1)], [wall]).state).toBe('flush');
  });
  it('sees a person behind a hedge late: half seen, half the reach', () => {
    expect(senseThreat(eye, senses, [at('person', 5, -1)], [hedge]).state).toBe('alert');
    expect(senseThreat(eye, senses, [at('person', 3.5, -1)], [hedge]).state).toBe('flush');
  });
  it('hears a barking dog it cannot see: alert, head toward it, not gone', () => {
    const sensed = senseThreat(eye, senses, [at('dog', 6, 0, 0, 30)], [wall]);
    expect(sensed.state).toBe('alert');
    expect(sensed.seen).toBe(false);
  });
  it('misses a quiet one in its blind spot behind it', () => {
    expect(senseThreat(eye, senses, [at('person', -7, 1)], []).state).toBe('calm');
    expect(senseThreat(eye, senses, [at('person', -7, 1, 0, 20)], []).state).toBe('alert');
  });
});
