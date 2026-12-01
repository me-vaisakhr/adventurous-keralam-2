import { describe, expect, it } from 'vitest';
import { breeding, dayPhase } from './day.js';
import { CATTLE_EGRET_TEST_SPEC } from './test-support.js';

describe('the day', () => {
  it('is roosting before it leaves and after it goes back', () => {
    expect(dayPhase(CATTLE_EGRET_TEST_SPEC, 5)).toBe('roost');
    expect(dayPhase(CATTLE_EGRET_TEST_SPEC, 10)).toBe('active');
    expect(dayPhase(CATTLE_EGRET_TEST_SPEC, 18.5)).toBe('roost');
  });
  it('is in breeding plumage only in its months', () => {
    expect(breeding(CATTLE_EGRET_TEST_SPEC, 5)).toBe(true);
    expect(breeding(CATTLE_EGRET_TEST_SPEC, 0)).toBe(false);
  });
});
