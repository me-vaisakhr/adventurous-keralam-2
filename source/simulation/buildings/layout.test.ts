import { describe, expect, it } from 'vitest';
import {
  FRAME,
  OPENING_SIZES,
  PIER,
  snap,
  type BuildingConfig,
  type Face,
  type OpeningConfig,
  type OpeningKind,
  type RoofKind,
} from './config.js';
import { checkBuilding } from './checks.js';
import { LayoutError, layoutBuilding } from './layout.js';
import { HOUSE_MIDDLE, HOUSE_UPPER, PRESETS } from './presets.js';
import { undersideAt } from './roof.js';

describe('building kit presets', () => {
  for (const preset of PRESETS)
    it(`${preset.id} passes every check`, () => {
      const report = checkBuilding(layoutBuilding(preset));
      expect(report).toEqual({
        overlaps: [],
        leaks: [],
        seams: [],
        fits: [],
        clearances: [],
      });
    });

  it('meets every wall at its plate: the roof underside at each outer face is the wall top', () => {
    const layout = layoutBuilding(HOUSE_MIDDLE);
    const roof = layout.roofs.find((r) => r.id === 'roof');
    if (!roof) throw new Error('no roof');
    const top = Math.max(
      ...layout.boxes.filter((b) => b.part === 'wall').map((b) => b.maxY),
    );
    for (const [x, z] of [
      [0, 3.5],
      [0, -3.5],
      [4.5, 0],
      [-4.5, 0],
      [4.5, 3.5],
    ] as const)
      expect(undersideAt(roof, x, z)).toBeCloseTo(top, 6);
  });

  it('gives every door, shutter and seat its socket', () => {
    const middle = layoutBuilding(HOUSE_MIDDLE);
    expect(middle.leaves.filter((l) => l.kind === 'door')).toHaveLength(2);
    expect(middle.leaves.filter((l) => l.kind === 'shutter')).toHaveLength(10);
    expect(middle.seats.length).toBeGreaterThanOrEqual(10);
    const upper = layoutBuilding(HOUSE_UPPER);
    const stair = upper.flights.find((f) => f.id === 'stair');
    expect(stair?.top).toBeCloseTo(upper.rooms[1]?.minY ?? 0, 6);
  });
});

describe('building kit checks catch faults', () => {
  it('a missing wall piece leaks and leaves a seam', () => {
    const layout = layoutBuilding(HOUSE_MIDDLE);
    const index = layout.boxes.findIndex((b) => b.name === 'wall-left0-0');
    expect(index).toBeGreaterThanOrEqual(0);
    layout.boxes.splice(index, 1);
    const report = checkBuilding(layout);
    expect(report.leaks.length).toBeGreaterThan(0);
    expect(report.seams.length).toBeGreaterThan(0);
  });

  it('a 2 cm gap at a corner shows as a seam', () => {
    const layout = layoutBuilding(HOUSE_MIDDLE);
    const wall = layout.boxes.find((b) => b.name === 'wall-front0-0');
    if (!wall) throw new Error('no wall');
    wall.minX += 0.02;
    expect(checkBuilding(layout).seams.length).toBeGreaterThan(0);
  });

  it('a pillar pushed into the beam, and a wall raised into the roof, overlap', () => {
    const layout = layoutBuilding(HOUSE_MIDDLE);
    const pillar = layout.boxes.find((b) => b.name === 'pillar0');
    const wall = layout.boxes.find((b) => b.name === 'wall-back0-0');
    if (!pillar || !wall) throw new Error('missing parts');
    pillar.maxY += 0.05;
    wall.maxY += 0.05;
    const { overlaps } = checkBuilding(layout);
    expect(overlaps).toContain('veranda-beam × pillar0');
    expect(overlaps).toContain('wall-back0-0 × roof');
  });
});

describe('building kit rejects what does not fit', () => {
  const bad = (change: Partial<BuildingConfig>, message: RegExp) =>
    expect(() => layoutBuilding({ ...HOUSE_MIDDLE, ...change })).toThrow(
      message,
    );

  it('an opening too near a corner', () =>
    bad({ openings: [{ face: 'front', kind: 'window', at: -4 }] }, /corner/));
  it('two openings overlapping', () =>
    bad(
      {
        openings: [
          { face: 'front', kind: 'window', at: 0 },
          { face: 'front', kind: 'door', at: 0.6 },
        ],
      },
      /another opening/,
    ));
  it('a door taller than its wall', () =>
    bad({ floorHeight: 2.1 }, /too tall|headroom/));
  it('a window behind the outside stair', () =>
    expect(() =>
      layoutBuilding({
        ...HOUSE_UPPER,
        openings: [
          ...HOUSE_UPPER.openings,
          { face: 'left', kind: 'window', at: 0 },
        ],
      }),
    ).toThrow(/stair/));
});

/** A small seeded random (mulberry32). */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomConfig(seed: number): BuildingConfig {
  const r = random(seed);
  const between = (a: number, b: number) => snap(a + (b - a) * r());
  const pick = <T>(list: readonly T[]): T =>
    list[Math.floor(r() * list.length)] as T;
  const width = between(4, 12);
  const depth = between(4, 10);
  const thickness = pick([0.25, 0.3]);
  const storeys = r() < 0.3 ? 2 : 1;
  const roofs: RoofKind[] = [
    'tile-hip',
    'tile-gable',
    'thatch',
    'ac-sheet',
    'terrace',
  ];
  const kind = pick(roofs);
  const openings: OpeningConfig[] = [];
  const faces: Face[] = ['front', 'back', 'left', 'right'];
  for (let storey = 0; storey < storeys; storey++)
    for (const face of faces) {
      const run =
        face === 'front' || face === 'back' ? width : depth - 2 * thickness;
      const inner =
        face === 'front' || face === 'back' ? run / 2 - thickness : run / 2;
      let edge = -inner;
      for (let n = 0; n < 3; n++) {
        const opening: OpeningKind = pick([
          'door',
          'window',
          'window',
          'double-door',
        ]);
        const half = OPENING_SIZES[opening].width / 2 + FRAME;
        const room = inner - PIER - half;
        const lo = edge + PIER + half;
        if (lo > room) break;
        const at = snap(lo + (room - lo) * r() * 0.5);
        if (at - half < edge + PIER || at + half > inner - PIER) break;
        openings.push({ face, kind: opening, at, storey });
        edge = at + half;
      }
    }
  return {
    id: `random-${seed}`,
    name: 'random',
    width,
    depth,
    storeys,
    floorHeight: between(2.6, 3.4),
    plinth: between(0.15, 0.75),
    wall: {
      material: pick(['laterite', 'whitewash', 'mud', 'colourwash']),
      thickness,
    },
    roof: {
      kind,
      pitch: kind === 'thatch' ? 40 : kind === 'ac-sheet' ? 12 : 30,
      overhang: between(0.4, 0.8),
    },
    ...(r() < 0.5
      ? {
          veranda: {
            depth: between(1.4, 2.4),
            pillars: 2 + Math.floor(r() * 4),
            thinna: r() < 0.5,
          },
        }
      : {}),
    openings,
    age: 0,
  };
}

describe('building kit with random configs', () => {
  it('either refuses a config with its reason, or builds it sound', () => {
    let built = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const config = randomConfig(seed);
      let layout;
      try {
        layout = layoutBuilding(config);
      } catch (error) {
        expect(error).toBeInstanceOf(LayoutError);
        continue;
      }
      built++;
      const report = checkBuilding(layout);
      expect({ seed, ...report }).toEqual({
        seed,
        overlaps: [],
        leaks: [],
        seams: [],
        fits: [],
        clearances: [],
      });
    }
    expect(built).toBeGreaterThanOrEqual(30);
  }, 60_000);
});
