import { describe, expect, it } from 'vitest';
import { FISH_SPECIES, KARIMEEN, PARAL, TILAPIA, VARAL } from './species.js';

describe('the fish species', () => {
  it('are the four village fish, each a sane definition', () => {
    expect(FISH_SPECIES.map((s) => s.kind)).toEqual([
      'karimeen',
      'paral',
      'varal',
      'tilapia',
    ]);
    for (const spec of FISH_SPECIES) {
      expect(spec.members[0]).toBeGreaterThanOrEqual(1);
      expect(spec.members[1]).toBeGreaterThanOrEqual(spec.members[0]);
      expect(spec.dart).toBeGreaterThan(spec.cruise);
      expect(spec.flee.run).toBeGreaterThan(spec.flee.walk);
      expect(spec.flee.still).toBeLessThan(1);
      expect(spec.waters).not.toContain('well');
    }
  });

  it('keeps the real habits: karimeen in pairs, varal alone and gulping, tilapia sipping, paral only in streams', () => {
    expect(KARIMEEN.members).toEqual([2, 2]);
    expect(VARAL.members).toEqual([1, 1]);
    expect(VARAL.surface?.kind).toBe('gulp');
    expect(TILAPIA.surface?.kind).toBe('sip');
    expect(FISH_SPECIES.filter((s) => s.waters.includes('stream'))).toEqual([
      PARAL,
    ]);
  });
});
