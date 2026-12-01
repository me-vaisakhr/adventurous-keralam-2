import { describe, expect, it } from 'vitest';
import { bestWay, canCarry, CARRY, loadEffort, needsHelpUp } from './carry.js';

describe('carrying', () => {
  it('carries up to a fifth of body weight on the head for free', () => {
    expect(loadEffort(CARRY.body * 0.2, 'head')).toBe(1);
    expect(loadEffort(CARRY.body * 0.7, 'head')).toBeCloseTo(1.5);
    expect(loadEffort(10, 'hand')).toBeGreaterThan(loadEffort(10, 'head'));
  });

  it('heads a basket, shoulders a heavy sack, drags what is too heavy', () => {
    expect(bestWay(8, 'basket')?.way).toBe('head');
    expect(bestWay(45, 'sack')?.way).toBe('shoulder');
    expect(bestWay(60, 'sack')?.way).toBe('drag');
    expect(bestWay(40, 'basket')).toBeUndefined();
  });

  it('a headload worker carries what a villager cannot, and both need a hand up', () => {
    expect(canCarry(60, 'shoulder')).toBe(false);
    expect(canCarry(60, 'shoulder', CARRY.body, true)).toBe(true);
    expect(needsHelpUp(50)).toBe(true);
    expect(needsHelpUp(20)).toBe(false);
  });
});
