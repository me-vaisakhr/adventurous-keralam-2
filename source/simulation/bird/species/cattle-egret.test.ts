import { describe, expect, it } from 'vitest';
import { CATTLE_EGRET } from './cattle-egret.js';

// Ranges from art/records/m7-birds.md "Figures: cattle egret". Update them with the record.
describe('the cattle egret’s figures', () => {
  it('match the sourced ranges', () => {
    expect(CATTLE_EGRET.body.mass).toBeGreaterThanOrEqual(0.27);
    expect(CATTLE_EGRET.body.mass).toBeLessThanOrEqual(0.512);
    expect(CATTLE_EGRET.body.length).toBeGreaterThanOrEqual(0.46);
    expect(CATTLE_EGRET.body.length).toBeLessThanOrEqual(0.56);
    expect(CATTLE_EGRET.body.span).toBeGreaterThanOrEqual(0.88);
    expect(CATTLE_EGRET.body.span).toBeLessThanOrEqual(0.96);
    expect(CATTLE_EGRET.senses.flush.cattle).toBe(0);
    expect(CATTLE_EGRET.senses.flush.person).toBeGreaterThanOrEqual(2);
    expect(CATTLE_EGRET.senses.flush.person).toBeLessThanOrEqual(12);
    // ~28 steps a minute beside a cow.
    expect(CATTLE_EGRET.ground.strideHz * 60).toBeCloseTo(28, 0);
    expect(CATTLE_EGRET.addon.id).toBe('follow-grazer');
  });
});
