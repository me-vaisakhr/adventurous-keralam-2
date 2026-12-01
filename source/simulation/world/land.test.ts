import { describe, expect, it } from 'vitest';
import { landHeightAt, LAND_EXTENT } from '../land.js';
import { village } from '../village.js';
import { BUND_RIDGE, KEEP, PADDY } from '../paddy.js';
import { WATER } from '../water-bodies.js';
import { bundCentre } from './bunds.js';
import { buildLand, LEGACY_FADE } from './land.js';

const LAND = { plain: 0.5, rise: { from: 250, to: 950, height: 70 }, roll: 0 };

describe('the world land', () => {
  it('lies at the plain in the west and rises to the hill in the east', () => {
    const land = buildLand({ land: LAND });
    expect(land.heightAt(-800, 0)).toBeCloseTo(0.5, 3);
    expect(land.heightAt(950, 0)).toBeCloseTo(70.5, 3);
    expect(land.heightAt(600, 0)).toBeGreaterThan(20);
  });

  it('drops the land in front of a cliff lip, and nowhere else', () => {
    const facing = { x: -Math.SQRT1_2, z: Math.SQRT1_2 };
    const lip = { x: 900, z: -500 };
    const land = buildLand({
      land: LAND,
      cliffs: [{ ...lip, facing, width: 12, depth: 7, drop: 6 }],
    });
    const plain = buildLand({ land: LAND });
    const at = (along: number, across = 0) => ({
      x: lip.x + facing.x * along + facing.z * across,
      z: lip.z + facing.z * along - facing.x * across,
    });
    const drop = (along: number, across = 0) => {
      const p = at(along, across);
      return plain.heightAt(p.x, p.z) - land.heightAt(p.x, p.z);
    };
    // A sheer face at the lip: the full drop within half a metre out, none just behind it.
    expect(drop(-0.5)).toBeCloseTo(0, 6);
    expect(drop(0.5)).toBeCloseTo(6, 6);
    expect(drop(3)).toBeCloseTo(6, 6);
    // Its floor meets the land at its far end and its sides.
    expect(drop(7.5)).toBeCloseTo(0, 6);
    expect(drop(3, 6.5)).toBeCloseTo(0, 6);
    expect(drop(3, -6.5)).toBeCloseTo(0, 6);
  });

  it('adds a hill as a smooth bump', () => {
    const land = buildLand({
      land: LAND,
      hills: [{ x: -600, z: 0, radius: 40, height: 6 }],
    });
    expect(land.heightAt(-600, 0)).toBeCloseTo(6.5, 3);
    expect(land.heightAt(-600, 50)).toBeCloseTo(0.5, 3);
  });

  it('levels a plot and sinks a paddy field', () => {
    const land = buildLand({
      land: { ...LAND, roll: 0.3 },
      flats: [{ minX: -610, maxX: -590, minZ: -10, maxZ: 10 }],
      paddy: [
        {
          id: 'f',
          area: { minX: -700, maxX: -650, minZ: 0, maxZ: 40 },
          sink: 0.3,
        },
      ],
    });
    const a = land.heightAt(-605, -5);
    expect(land.heightAt(-592, 8)).toBeCloseTo(a, 6);
    expect(land.rawAt(-592, 8)).not.toBeCloseTo(a, 3);
    const floor = land.heightAt(-675, 20);
    expect(land.heightAt(-660, 30)).toBeCloseTo(floor, 6);
  });

  it('rings paddy fields with the reference bunds: narrow ridges, a notch, gentle banks', () => {
    // Two fields 0.8 m apart on a slope: the east one lies lower.
    const slope = { ...LAND, rise: { from: -800, to: 800, height: -16 } };
    const west = { minX: -700, maxX: -660, minZ: 0, maxZ: 30 };
    const east = { minX: -659.2, maxX: -619.2, minZ: 0, maxZ: 30 };
    const land = buildLand({
      land: slope,
      paddy: [
        { id: 'w', area: west, sink: PADDY.bund.height },
        { id: 'e', area: east, sink: PADDY.bund.height },
      ],
    });
    const high = land.heightAt(-680, 15);
    const low = land.heightAt(-640, 15);
    expect(high - low).toBeGreaterThan(0.1);
    expect(land.bunds).toHaveLength(7);
    // The shared bund stands a bund's height over the higher floor, and is no wider than its foot.
    const shared = land.bunds.find((b) => !b.alongX && b.at === -659.6);
    if (!shared) throw new Error('no shared bund');
    expect(shared.crest).toBeCloseTo(high + PADDY.bund.height, 6);
    const z = 5;
    const centre = bundCentre(shared, z);
    expect(land.heightAt(centre, z) - high).toBeGreaterThan(0.25);
    expect(land.bundAt(centre, z)).toBeGreaterThan(0.25);
    expect(land.heightAt(centre - BUND_RIDGE.foot - 0.01, z)).toBeCloseTo(
      high,
      6,
    );
    expect(land.bundAt(-680, 15)).toBe(0);
    // Its notch spills the upper field's water to the lower one.
    expect(land.heightAt(bundCentre(shared, 15), 15)).toBeCloseTo(
      high + KEEP.growing - 0.01,
      2,
    );
    // Past the block's outer bund the ground climbs back to the land no steeper than 1 in 3: no box walls.
    let steepest = 0;
    for (let x = -700 - 1; x > -712; x -= 0.1)
      steepest = Math.max(
        steepest,
        Math.abs(land.heightAt(x - 0.1, 15) - land.heightAt(x, 15)) / 0.1,
      );
    expect(steepest).toBeLessThan(1 / 3);
  });

  it('carves a river and reports its water', () => {
    const land = buildLand({
      land: LAND,
      water: [
        {
          id: 'river',
          kind: 'river',
          points: [
            { x: -420, z: -600 },
            { x: -420, z: 600 },
          ],
          width: 36,
          depth: 2.4,
        },
      ],
    });
    // Left to itself its surface starts a freeboard under its bank and falls gently: 600 m down, 0.3 m lower.
    const surface = 0.5 - 0.4 - 0.0005 * 600;
    expect(land.heightAt(-420, 0) + land.waterAt(-420, 0)).toBeCloseTo(
      surface,
      2,
    );
    expect(land.waterAt(-420, 0)).toBeCloseTo(2.4, 2);
    // Its earth banks rise 1:1 from the water's edge to the land.
    expect(land.heightAt(-401.5, 0)).toBeCloseTo(surface + 0.5, 2);
    expect(land.waterAt(-401.5, 0)).toBe(0);
    expect(land.heightAt(-380, 0)).toBeCloseTo(0.5, 3);
  });

  const RIVER = {
    id: 'river',
    kind: 'river' as const,
    points: [
      { x: -420, z: -600 },
      { x: -420, z: 600 },
    ],
    width: 36,
    depth: 2,
  };

  it('takes a given surface as given, straight by length between its levels', () => {
    const land = buildLand({
      land: LAND,
      water: [
        {
          ...RIVER,
          surface: [
            { at: 0, level: -1 },
            { at: 1, level: -2 },
          ],
        },
      ],
    });
    const [river] = land.lines;
    expect(river?.surface[0]).toBeCloseTo(-1, 9);
    expect(river?.surface[river.surface.length - 1]).toBeCloseTo(-2, 9);
    expect(land.heightAt(-420, 0) + land.waterAt(-420, 0)).toBeCloseTo(-1.5, 6);
  });

  it('runs a canal down to the surface of the river it flows into', () => {
    const land = buildLand({
      land: { ...LAND, roll: 0.3 },
      water: [
        {
          id: 'canal',
          kind: 'canal',
          points: [
            { x: -800, z: 0 },
            { x: -420, z: 0 },
          ],
          width: 3,
          depth: 0.6,
        },
        {
          ...RIVER,
          surface: [
            { at: 0, level: -2.5 },
            { at: 1, level: -3.5 },
          ],
        },
      ],
    });
    const [canal] = land.lines;
    if (!canal) throw new Error('no canal');
    const n = canal.surface.length;
    expect(canal.surface[n - 1]).toBeCloseTo(-3, 6);
    for (let i = 1; i < n; i += 1) {
      expect(canal.surface[i] ?? 0).toBeLessThanOrEqual(
        canal.surface[i - 1] ?? 0,
      );
      expect(canal.surface[i] ?? 0).toBeLessThanOrEqual(
        (canal.bank[i] ?? 0) - 0.4 + 1e-9,
      );
    }
    // A freeboard under its bank at its head, its bed its depth under that.
    expect(canal.surface[0]).toBeCloseTo((canal.bank[0] ?? 0) - 0.4, 9);
    expect(land.waterAt(-800, 0)).toBeCloseTo(0.6, 2);
  });

  it('runs a hill stream down the land, steeply, never over its banks', () => {
    const land = buildLand({
      land: LAND,
      water: [
        {
          id: 'stream',
          kind: 'stream',
          points: [
            { x: 900, z: 0 },
            { x: 300, z: 0 },
          ],
          width: 2.5,
          depth: 0.1,
        },
      ],
    });
    const [stream] = land.lines;
    if (!stream) throw new Error('no stream');
    const n = stream.surface.length;
    expect(stream.surface[0]).toBeGreaterThan(60);
    expect(stream.surface[n - 1]).toBeLessThan(5);
    for (let i = 1; i < n; i += 1)
      expect(stream.surface[i] ?? 0).toBeLessThanOrEqual(
        stream.surface[i - 1] ?? 0,
      );
    expect(land.waterAt(600, 0)).toBeCloseTo(0.1, 2);
  });

  it("keeps today's village whole, out to its edge", () => {
    const land = buildLand({ land: LAND, legacy: LAND_EXTENT });
    for (const [x, z] of [
      [-13, 10],
      [20, -40],
      [-50, -120],
      // Just inside the edge, where the old blend band used to start.
      [-89.5, 10],
      [60, 89.5],
    ] as const) {
      expect(land.heightAt(x, z)).toBeCloseTo(landHeightAt({ x, z }), 9);
      expect(land.waterAt(x, z)).toBe(0);
    }
    expect(land.heightAt(-300, 10)).toBeCloseTo(0.5, 3);
  });

  it("meets today's ground on the seam and blends to the new land beyond it", () => {
    const land = buildLand({ land: LAND, legacy: LAND_EXTENT });
    const { minX, maxX, minZ, maxZ } = LAND_EXTENT;
    const seam: [number, number, number, number][] = [];
    // Every metre round the edge, clear of the canal mouths, with the way out.
    for (let z = minZ; z <= maxZ; z += 1) {
      seam.push([minX, z, -1, 0], [maxX, z, 1, 0]);
    }
    for (let x = minX; x <= maxX; x += 1) {
      seam.push([x, minZ, 0, -1], [x, maxZ, 0, 1]);
    }
    const { area } = village.canal;
    for (const [x, z, dx, dz] of seam) {
      if (z >= area.minZ && z <= area.maxZ) continue;
      const today = landHeightAt({ x, z });
      expect(Math.abs(land.heightAt(x, z) - today)).toBeLessThan(1e-9);
      // No step leaving it: a centimetre out is within a millimetre.
      expect(
        Math.abs(land.heightAt(x + dx * 0.01, z + dz * 0.01) - today),
      ).toBeLessThan(1e-3);
      // And the new land in full by LEGACY_FADE out.
      const fx = x + dx * LEGACY_FADE;
      const fz = z + dz * LEGACY_FADE;
      expect(land.heightAt(fx, fz)).toBeCloseTo(land.rawAt(fx, fz), 9);
    }
  });

  it("carries today's canal across the seam at its bed and water level", () => {
    const { area, waterDepth } = village.canal;
    const middle = (area.minZ + area.maxZ) / 2;
    // Today's thodu carried on out of each side, as the world's links do (west to a far outfall, east from upstream).
    const thodu = (id: string, from: number, to: number) => ({
      id,
      kind: 'canal' as const,
      points: [
        { x: from, z: middle },
        { x: to, z: middle },
      ],
      width: 4,
      depth: WATER.canal.depth - WATER.canal.below,
    });
    const land = buildLand({
      land: LAND,
      legacy: LAND_EXTENT,
      water: [
        thodu('west', LAND_EXTENT.minX, -300),
        thodu('east', 300, LAND_EXTENT.maxX),
      ],
    });
    for (const x of [LAND_EXTENT.minX, LAND_EXTENT.maxX]) {
      const rim = landHeightAt({ x, z: middle });
      // The greybox's bed in the middle and its banks' tops at the canal's sides.
      expect(land.heightAt(x, middle)).toBeCloseTo(rim - waterDepth, 6);
      expect(land.heightAt(x, area.minZ)).toBeCloseTo(rim, 6);
      expect(land.heightAt(x, middle) + land.waterAt(x, middle)).toBeCloseTo(
        rim - WATER.canal.below,
        6,
      );
      // It runs on out past the seam: downhill from it to the west, down into it from the east.
      const out = Math.sign(x);
      const beyond = x + out * LEGACY_FADE;
      expect(land.waterAt(beyond, middle)).toBeGreaterThan(0);
      const level =
        land.heightAt(beyond, middle) + land.waterAt(beyond, middle);
      const today = rim - WATER.canal.below;
      if (out < 0) expect(level).toBeLessThan(today);
      else expect(level).toBeGreaterThan(today);
    }
    // Each line starts (west) or ends (east) at today's level on the seam.
    const [west, east] = land.lines;
    expect(west?.surface[0]).toBeCloseTo(
      landHeightAt({ x: LAND_EXTENT.minX, z: middle }) - WATER.canal.below,
      6,
    );
    expect(east?.surface[east.surface.length - 1]).toBeCloseTo(
      landHeightAt({ x: LAND_EXTENT.maxX, z: middle }) - WATER.canal.below,
      6,
    );
  });
});
