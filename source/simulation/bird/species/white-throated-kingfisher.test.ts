import { describe, expect, it } from 'vitest';
import { WHITE_THROATED_KINGFISHER } from './white-throated-kingfisher.js';

// Ranges from art/records/m7-birds.md "Figures: white-throated kingfisher". Update them with the record.
describe('the white-throated kingfisher’s figures', () => {
  it('match the sourced ranges; it hunts from perches and ignores a cat below', () => {
    expect(WHITE_THROATED_KINGFISHER.body.mass).toBeGreaterThanOrEqual(0.0655);
    expect(WHITE_THROATED_KINGFISHER.body.mass).toBeLessThanOrEqual(0.108);
    expect(WHITE_THROATED_KINGFISHER.body.length).toBeGreaterThanOrEqual(0.265);
    expect(WHITE_THROATED_KINGFISHER.body.length).toBeLessThanOrEqual(0.295);
    expect(WHITE_THROATED_KINGFISHER.addon.id).toBe('perch-pounce');
    expect(WHITE_THROATED_KINGFISHER.perch.tailBob).toBe(true);
    expect(WHITE_THROATED_KINGFISHER.senses.flush.cat).toBe(0);
  });
});
