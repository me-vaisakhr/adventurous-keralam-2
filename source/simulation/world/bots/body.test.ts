import { describe, expect, it } from 'vitest';
import { LOOK_HEIGHT, villagerBody } from './body.js';

describe('villagerBody', () => {
  it('is the same for the same id, and children are boys and girls', () => {
    for (let bot = 0; bot < 200; bot += 1) {
      const a = villagerBody(bot);
      const b = villagerBody(bot);
      expect([a.look, a.skin, a.height]).toEqual([b.look, b.skin, b.height]);
      expect(a.class).toBe(
        a.look === 'boy' || a.look === 'girl' ? 'child' : 'adult',
      );
      expect(a.height / LOOK_HEIGHT[a.look]).toBeGreaterThanOrEqual(0.96);
      expect(a.height / LOOK_HEIGHT[a.look]).toBeLessThanOrEqual(1.04);
    }
  });
  it('gives a mix of looks', () => {
    const looks = new Set(
      Array.from({ length: 200 }, (_, bot) => villagerBody(bot).look),
    );
    expect(looks.size).toBe(6);
  });
});
