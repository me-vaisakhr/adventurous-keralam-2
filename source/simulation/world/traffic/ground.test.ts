import { describe, expect, it } from 'vitest';
import { buildNetwork } from '../../road/network.js';
import { heightAt } from '../../road/ground.js';
import { bigMapGround } from './ground.js';

/** A straight village road east from (0, 0) to (200, 0) on land rising 1 m in 20 m to the east. */
const network = buildNetwork({
  nodes: [
    { id: 'a', x: 0, z: 0, height: 0 },
    { id: 'b', x: 200, z: 0, height: 10 },
  ],
  roads: [{ id: 'r', name: 'Road', kind: 'village', from: 'a', to: 'b' }],
  land: (x) => x / 20,
});

describe('bigMapGround', () => {
  it('reads the road kit ground', () => {
    const g = bigMapGround(network);
    expect(g.heightAt(100, 0)).toBeCloseTo(heightAt(network, 100, 0), 6);
    expect(g.ground(100, 0)).toBeDefined();
    expect(g.wetAt(100, 0)).toBeGreaterThanOrEqual(0);
  });

  it('gives the grade ahead along a heading (+x toward −z; + uphill)', () => {
    const g = bigMapGround(network);
    expect(g.gradeAhead(100, 0, 0)).toBeCloseTo(0.05, 2);
    expect(g.gradeAhead(100, 0, Math.PI)).toBeCloseTo(-0.05, 2);
    // And on the land beside it.
    expect(g.gradeAhead(100, 60, 0)).toBeCloseTo(0.05, 2);
  });
});
