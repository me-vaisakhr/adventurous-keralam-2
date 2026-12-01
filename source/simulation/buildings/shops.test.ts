import { describe, expect, it } from 'vitest';
import { checkBuilding } from './checks.js';
import { layoutBuilding } from './layout.js';
import {
  BARBER_SHOP,
  CHAYAKADA,
  PALACHARAKKU_KADA,
  RATION_SHOP,
} from './presets.js';

const overlap = (
  a: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  },
  b: typeof a,
) =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.001 &&
  Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 0.001 &&
  Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) > 0.001;

describe('shop planks', () => {
  it('numbers the palacharakku kada planks 1–12 left to right, each in its own slot and its own stack place', () => {
    const layout = layoutBuilding(PALACHARAKKU_KADA);
    const planks = layout.planks;
    expect(planks.map((p) => p.number)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
    for (let i = 1; i < planks.length; i++) {
      const prev = planks[i - 1];
      const here = planks[i];
      if (!prev || !here) throw new Error('missing plank');
      expect(here.slot.minX).toBeGreaterThan(prev.slot.maxX);
      expect(overlap(here.stack, prev.stack)).toBe(false);
    }
    // Stacked against the right wall's inside face, one behind another into the room.
    expect(planks[0]?.stack.maxX).toBeCloseTo(layout.half.x - 0.3, 6);
    for (const p of planks) {
      expect(p.stack.minX).toBeGreaterThan(layout.half.x - 0.3 - 0.5);
      expect(p.stack.minY).toBeCloseTo(0.45, 6);
    }
  });

  it('refuses planks stacked against their own wall', () =>
    expect(() =>
      layoutBuilding({
        ...CHAYAKADA,
        openings: [
          {
            face: 'front',
            kind: 'shopfront',
            at: -0.9,
            width: 3.2,
            stack: { face: 'front', at: 0 },
          },
        ],
      }),
    ).toThrow(/own wall/));

  it('finds a plank stack put where the counter stands', () => {
    const layout = layoutBuilding(CHAYAKADA);
    const counter = layout.boxes.find((b) => b.name === 'counter0-body');
    const plank = layout.planks[0];
    if (!counter || !plank) throw new Error('missing parts');
    Object.assign(plank.stack, {
      minX: counter.minX,
      maxX: counter.minX + 0.035,
      minZ: counter.minZ,
      maxZ: counter.minZ + 0.29,
    });
    expect(
      checkBuilding(layout).overlaps.some((o) =>
        o.startsWith(plank.stack.name),
      ),
    ).toBe(true);
  });
});

describe('shop fixtures and signs', () => {
  it('gives the chayakada its counter, shelf, table, switch, lamp and fan use points and eight seats', () => {
    const layout = layoutBuilding(CHAYAKADA);
    expect(layout.sockets.map((s) => s.kind).sort()).toEqual([
      'counter',
      'fan',
      'lamp',
      'shelf',
      'surface',
      'switch',
    ]);
    expect(layout.seats).toHaveLength(8);
    const fan = layout.sockets.find((s) => s.kind === 'fan');
    expect((fan?.y ?? 0) - 0.3).toBeGreaterThan(2.3);
  });

  it('serves the ration queue through the counter window, its grille open at the sill', () => {
    const layout = layoutBuilding(RATION_SHOP);
    const serve = layout.sockets.find((s) => s.kind === 'serve');
    expect(serve?.z).toBeGreaterThan(layout.half.z);
    const hatch = layout.openings.find((o) => o.kind === 'hatch');
    const bars = layout.boxes.filter(
      (b) =>
        b.part === 'bars' &&
        b.name.endsWith(hatch?.id ?? '?') &&
        b.name.startsWith('bar'),
    );
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars)
      expect(bar.minY - (hatch?.clear.minY ?? 0)).toBeCloseTo(0.1, 6);
  });

  it('finds a bench pushed against the table edge: no knee room', () => {
    const layout = layoutBuilding({
      ...BARBER_SHOP,
      fixtures: [
        { kind: 'bench', x: -1.0, z: 0.2, facing: 'right', length: 1.4 },
        { kind: 'counter', x: -0.5, z: 0.2, facing: 'left', length: 1.4 },
      ],
    });
    expect(checkBuilding(layout).clearances.some((c) => /knee/.test(c))).toBe(
      true,
    );
  });

  it('stands a veranda shop signboard on the lean-to front edge, in sight of the street', () => {
    const layout = layoutBuilding(CHAYAKADA);
    const board = layout.boxes.find((b) => b.part === 'sign');
    const lean = layout.roofs.find((r) => r.id === 'veranda-roof');
    expect(board?.minZ).toBeCloseTo(lean?.maxZ ?? 0, 6);
    expect(board?.minY).toBeCloseTo(lean?.eave ?? 0, 6);
  });

  it('refuses a signboard with no room above the openings', () =>
    expect(() =>
      layoutBuilding({ ...PALACHARAKKU_KADA, floorHeight: 2.6 }),
    ).toThrow(/signboard/));

  it('refuses a fan that would hang too low, and a fixture off the plinth', () => {
    const { sign: _sign, ...unsigned } = BARBER_SHOP;
    void _sign;
    expect(() =>
      layoutBuilding({
        ...unsigned,
        floorHeight: 2.5,
        fixtures: [{ kind: 'fan', x: 0, z: 1.2, facing: 'front' }],
      }),
    ).toThrow(/lower than/);
    expect(() =>
      layoutBuilding({
        ...BARBER_SHOP,
        fixtures: [{ kind: 'bench', x: 0, z: 3, facing: 'front' }],
      }),
    ).toThrow(/off the plinth/);
  });
});
