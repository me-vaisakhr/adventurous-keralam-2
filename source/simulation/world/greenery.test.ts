import { describe, expect, it } from 'vitest';
import { scatterGreenery, seeded, type Plant } from './greenery.js';
import type { GreeneryZone } from './types.js';

const zone = {
  id: 'grove',
  area: { minX: 0, maxX: 100, minZ: 0, maxZ: 100 },
  kinds: [
    { kind: 'coconut-palm' as const, share: 0.7 },
    { kind: 'mango' as const, share: 0.3 },
  ],
  spacing: 6,
  seed: 7,
};

describe('greenery scatter', () => {
  it('is the same for the same seed', () => {
    const a = scatterGreenery([zone], () => false);
    const b = scatterGreenery([zone], () => false);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(120);
  });

  it('keeps its spacing and leaves out excluded ground', () => {
    const plants = scatterGreenery([zone], (x) => x < 50);
    expect(plants.every((p) => p.x >= 50)).toBe(true);
    for (const p of plants)
      for (const q of plants)
        if (p !== q)
          expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThanOrEqual(6);
  });

  it('mixes kinds by share', () => {
    const plants = scatterGreenery([zone], () => false);
    const palms = plants.filter((p) => p.kind === 'coconut-palm').length;
    expect(palms / plants.length).toBeGreaterThan(0.55);
    expect(palms / plants.length).toBeLessThan(0.85);
  });

  it('keeps the plants a scan of every kept plant keeps', () => {
    // The plain O(n²) scatter the spatial filing replaced: same rolls, same order, every kept plant compared.
    const plain = (z: GreeneryZone, excluded: (x: number) => boolean) => {
      const random = seeded(z.seed);
      const kept: Plant[] = [];
      for (let x = z.area.minX; x < z.area.maxX; x += z.spacing)
        for (let y = z.area.minZ; y < z.area.maxZ; y += z.spacing) {
          const px = x + random() * z.spacing;
          const pz = y + random() * z.spacing;
          const roll = random();
          const turn = random() * Math.PI * 2;
          const scale = 0.8 + random() * 0.4;
          const kind = roll <= 0.7 ? 'coconut-palm' : 'mango';
          if (
            px > z.area.maxX ||
            pz > z.area.maxZ ||
            excluded(px) ||
            kept.some((p) => Math.hypot(p.x - px, p.z - pz) < z.spacing)
          )
            continue;
          kept.push({ zone: z.id, kind, x: px, z: pz, turn, scale });
        }
      return kept;
    };
    for (const [spacing, seed, minX] of [
      [6, 7, 0],
      [2.5, 11, -173.3],
      [13, 3, -1000],
    ] as const) {
      const z = {
        ...zone,
        spacing,
        seed,
        area: { minX, maxX: minX + 160, minZ: -60, maxZ: 90 },
      };
      const excluded = (x: number) => Math.sin(x / 9) > 0.6;
      expect(scatterGreenery([z], excluded)).toEqual(plain(z, excluded));
    }
  });
});
