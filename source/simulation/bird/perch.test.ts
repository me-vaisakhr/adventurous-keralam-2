import { describe, expect, it } from 'vitest';
import { choosePerch } from './perch.js';
import { CATTLE_EGRET_TEST_SPEC } from './test-support.js';
import type { BirdPerch } from './types.js';

const perches: BirdPerch[] = [
  { id: 'wire', kind: 'wire', x: 1, y: 5, z: 0 },
  { id: 'near-branch', kind: 'branch', x: 3, y: 4, z: 0 },
  { id: 'far-branch', kind: 'branch', x: 30, y: 4, z: 0 },
  { id: 'roost', kind: 'roost', x: 60, y: 9, z: 0 },
];

describe('choosePerch', () => {
  it('takes the nearest free perch of a kind its species uses', () => {
    expect(choosePerch({ x: 0, z: 0 }, CATTLE_EGRET_TEST_SPEC, perches, new Set(), ['branch'])?.id).toBe('near-branch');
  });
  it('skips taken perches and kinds it does not use', () => {
    expect(choosePerch({ x: 0, z: 0 }, CATTLE_EGRET_TEST_SPEC, perches, new Set(['near-branch']), ['branch'])?.id).toBe('far-branch');
    expect(choosePerch({ x: 0, z: 0 }, CATTLE_EGRET_TEST_SPEC, perches, new Set(), ['wire'])).toBeUndefined();
  });
});
