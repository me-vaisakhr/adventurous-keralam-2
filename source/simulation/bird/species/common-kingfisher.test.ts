import { describe, expect, it } from 'vitest';
import { COMMON_KINGFISHER } from './common-kingfisher.js';

// Ranges from art/records/m7-birds.md "Figures: common kingfisher". Update them with the record.
describe('the common kingfisher’s figures', () => {
  it('match the sourced ranges; it plunge-dives from low perches', () => {
    expect(COMMON_KINGFISHER.body.length).toBeGreaterThanOrEqual(0.15);
    expect(COMMON_KINGFISHER.body.length).toBeLessThanOrEqual(0.17);
    expect(COMMON_KINGFISHER.body.span).toBeGreaterThanOrEqual(0.24);
    expect(COMMON_KINGFISHER.body.span).toBeLessThanOrEqual(0.26);
    expect(COMMON_KINGFISHER.addon.id).toBe('plunge-dive');
    expect(COMMON_KINGFISHER.flight.hovers).toBe(true);
  });
});
