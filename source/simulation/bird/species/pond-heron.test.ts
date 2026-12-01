import { describe, expect, it } from 'vitest';
import { POND_HERON } from './pond-heron.js';

// Ranges from art/records/m7-birds.md "Figures: Indian pond heron". Update them with the record.
describe('the pond heron’s figures', () => {
  it('match the sourced ranges, and it hunts by waiting', () => {
    expect(POND_HERON.body.mass).toBeGreaterThanOrEqual(0.23);
    expect(POND_HERON.body.mass).toBeLessThanOrEqual(0.276);
    expect(POND_HERON.body.length).toBeGreaterThanOrEqual(0.42);
    expect(POND_HERON.body.length).toBeLessThanOrEqual(0.46);
    expect(POND_HERON.body.span).toBeGreaterThanOrEqual(0.75);
    expect(POND_HERON.body.span).toBeLessThanOrEqual(0.9);
    expect(POND_HERON.addon.id).toBe('still-hunt');
    // It lets people nearer than the egret does (it trusts its camouflage).
    expect(POND_HERON.senses.flush.person).toBeLessThan(6);
  });
});
