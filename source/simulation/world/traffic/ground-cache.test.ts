import { describe, expect, it } from 'vitest';
import { sampleGround } from '../../road/ground.js';
import { buildNetwork } from '../../road/network.js';
import { cachedBigMapGround } from './ground-cache.js';
import { bigMapGround } from './ground.js';

describe('the big map ground read from its grid', () => {
  it('gives the road kit’s ground within a centimetre on the carriageway (camber, a speed breaker), eased over its edges', () => {
    const network = buildNetwork({
      nodes: [
        { id: 'a', x: 0, z: 0, height: 0 },
        { id: 'b', x: 60, z: 25, height: 3 },
      ],
      roads: [
        {
          id: 'r',
          name: 'R',
          kind: 'main',
          from: 'a',
          to: 'b',
          features: [{ kind: 'breaker', s: 32 }],
        },
      ],
    });
    const exact = bigMapGround(network);
    const grid = cachedBigMapGround(network);
    let worst = 0;
    let edge = 0;
    let same = 0;
    let count = 0;
    // Twice over: sampled on the first pass, read back on the second.
    for (let pass = 0; pass < 2; pass += 1)
      for (let x = 5; x < 55; x += 0.37)
        for (let off = -8; off <= 8; off += 0.29) {
          const z = x * (25 / 60) + off;
          const gap = Math.abs(grid.heightAt(x, z) - exact.heightAt(x, z));
          // On the carriageway, or over its edges (the shoulder's kink, the embankment's fall to the land).
          if (Math.abs(sampleGround(network, x, z).across) < 2.5)
            worst = Math.max(worst, gap);
          else edge = Math.max(edge, gap);
          if (grid.ground(x, z) === exact.ground(x, z)) same += 1;
          count += 1;
        }
    expect(worst).toBeLessThan(0.01);
    expect(edge).toBeLessThan(0.1);
    expect(same / count).toBeGreaterThan(0.97);
    expect(grid.gradeAhead(30, 12.5, Math.atan2(-25, 60))).toBeCloseTo(
      exact.gradeAhead(30, 12.5, Math.atan2(-25, 60)),
      2,
    );
  });
});
