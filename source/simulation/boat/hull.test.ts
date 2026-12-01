import { describe, expect, it } from 'vitest';
import {
  clipSection,
  HULLS,
  hullSlices,
  hullVolumes,
  levelDraught,
  levelFreeboard,
} from './hull.js';

const out = { area: 0, y: 0, z: 0 };

describe('hull', () => {
  it('cuts the hull into slices that are widest and lowest-sided midships', () => {
    const slices = hullSlices(HULLS.ferry);
    expect(slices).toHaveLength(12);
    const mid = slices[6];
    const end = slices[0];
    if (!mid || !end) throw new Error('no slices');
    expect(mid.halfBeam).toBeGreaterThan(end.halfBeam);
    expect(end.gunwale).toBeGreaterThan(mid.gunwale);
    expect(slices.reduce((sum, s) => sum + s.dx, 0)).toBeCloseTo(9, 6);
  });

  it('clips a section level and heeled, the centroid moving to the low side', () => {
    const slice = hullSlices(HULLS.ferry)[6];
    if (!slice) throw new Error('no slice');
    clipSection(slice, 1, 0, 0.2, out); // under y = 0.2: level
    expect(out.area).toBeGreaterThan(0);
    expect(out.z).toBeCloseTo(0, 6);
    const level = out.area;
    // The water higher on the right (+z): y < 0.2 + z·tan 0.1.
    clipSection(slice, 1, -Math.tan(0.1), 0.2, out);
    expect(out.z).toBeGreaterThan(0.02);
    expect(out.area).toBeGreaterThan(0.9 * level);
  });

  it('floats by Archimedes: the sunk volume weighs what the boat does', () => {
    const spec = HULLS.ferry;
    const slices = hullSlices(spec);
    const empty = levelDraught(spec, slices, spec.mass);
    const loaded = levelDraught(spec, slices, spec.mass + 12 * 55);
    expect(empty).toBeGreaterThan(0.05);
    expect(loaded).toBeGreaterThan(empty);
    let volume = 0;
    for (const s of slices) {
      clipSection(s, 1, 0, loaded, out);
      volume += out.area * s.dx;
    }
    expect(volume * 1000).toBeCloseTo(spec.mass + 660, 0);
  });

  it('a sand vanji with 3 m³ of wet sand sits low but floats; its wood floats it swamped', () => {
    const spec = HULLS.sand;
    const slices = hullSlices(spec);
    const loaded = levelFreeboard(spec, slices, spec.mass + 4 * 55 + 3 * 1900);
    expect(loaded).toBeLessThan(0.25);
    expect(loaded).toBeGreaterThan(0);
    expect(levelFreeboard(spec, slices, spec.mass)).toBeGreaterThan(0.5);
    const v = hullVolumes(spec, slices);
    expect(v.wood * 1000).toBeGreaterThan(spec.mass);
    expect(v.inside).toBeGreaterThan(3);
  });

  it('sinks only past what its whole shell can hold up', () => {
    const spec = HULLS.vallam;
    const slices = hullSlices(spec);
    expect(levelDraught(spec, slices, 1e6)).toBeNaN();
  });
});
