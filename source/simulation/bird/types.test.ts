import { describe, expect, it } from 'vitest';
import { birdRandom } from './types.js';

describe('birdRandom', () => {
  it('is repeatable from a seed and stays in 0–1', () => {
    const [a, next] = birdRandom(7);
    const [b] = birdRandom(7);
    expect(a).toBe(b);
    expect(next).not.toBe(7);
    let seed = 1;
    for (let i = 0; i < 1000; i++) {
      const [value, after] = birdRandom(seed);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      seed = after;
    }
  });
});
