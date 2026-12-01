import { describe, expect, it } from 'vitest';
import { HOUSE_CROW } from './house-crow.js';

// Ranges from art/records/m7-birds.md "Figures: house crow". Update them with the record.
describe('the house crow’s figures', () => {
  it('match the sourced ranges; it scavenges and is bold about people', () => {
    expect(HOUSE_CROW.body.mass).toBeGreaterThanOrEqual(0.245);
    expect(HOUSE_CROW.body.mass).toBeLessThanOrEqual(0.37);
    expect(HOUSE_CROW.body.length).toBeGreaterThanOrEqual(0.4);
    expect(HOUSE_CROW.body.length).toBeLessThanOrEqual(0.44);
    expect(HOUSE_CROW.addon.id).toBe('scavenge');
    expect(HOUSE_CROW.senses.flush.person).toBeLessThan(6);
  });
});
