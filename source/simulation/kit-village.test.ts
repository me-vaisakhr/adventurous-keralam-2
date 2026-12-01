import { describe, expect, it } from 'vitest';
import { buildings } from './movement.js';
import { HOUSE_PLACEMENTS } from './house-placement.js';
import { landHeightAt } from './land.js';
import {
  KIT_BUILDINGS,
  KIT_DOOR_LEAVES,
  KIT_PLOTS,
  KIT_REPLACED,
  KIT_SHOPFRONTS,
  KIT_SITES,
  isKitSolid,
  kitGroundHeightAt,
  planksBlockStep,
} from './kit-village.js';
import {
  CHAYAKADA_GROUNDS,
  WORLD_BOUNDS,
  village,
  type Area,
} from './village.js';

const overlap = (a: Area, b: Area) =>
  a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

describe('kit buildings in the village', () => {
  it('replace greyboxes that exist', () => {
    for (const site of KIT_SITES.filter((each) => each.replaces !== false))
      expect(
        village.buildings.some((b) => b.id === site.id),
        site.id,
      ).toBe(true);
    // New sites stand off the village's lanes, yards, playground and fields.
    KIT_SITES.forEach((site, i) => {
      if (site.replaces !== false) return;
      const plot = KIT_PLOTS[i];
      if (!plot) return;
      for (const path of village.paths)
        expect(overlap(plot, path.area), `${site.id} × ${path.id}`).toBe(false);
      expect(overlap(plot, village.playground), `${site.id} × playground`).toBe(
        false,
      );
      for (const field of village.paddy.fields)
        expect(overlap(plot, field), `${site.id} × paddy`).toBe(false);
    });
  });

  it('stand on level ground: their plots vary by under 2 cm', () => {
    for (const b of KIT_BUILDINGS) {
      const heights: number[] = [];
      const { plot } = b;
      for (let i = 0; i <= 10; i++)
        for (let j = 0; j <= 10; j++)
          heights.push(
            landHeightAt({
              x: plot.minX + 1 + ((plot.maxX - plot.minX - 2) * i) / 10,
              z: plot.minZ + 1 + ((plot.maxZ - plot.minZ - 2) * j) / 10,
            }),
          );
      expect(
        Math.max(...heights) - Math.min(...heights),
        b.placement.id,
      ).toBeLessThan(0.02);
    }
  });

  it('keep their plots clear of each other, the other buildings, roads, water, walls and wells', () => {
    KIT_PLOTS.forEach((plot, i) => {
      const id = KIT_SITES[i]?.id ?? '?';
      KIT_PLOTS.forEach((other, j) => {
        if (i !== j)
          expect(overlap(plot, other), `${id} × kit ${j}`).toBe(false);
      });
      for (const b of village.buildings)
        if (!KIT_REPLACED.has(b.id))
          expect(overlap(plot, b.area), `${id} × ${b.id}`).toBe(false);
      for (const h of HOUSE_PLACEMENTS)
        expect(overlap(plot, h.footprint), `${id} × ${h.id}`).toBe(false);
      for (const road of village.roads)
        expect(overlap(plot, road.area), `${id} × road`).toBe(false);
      for (const water of [village.canal.area, ...village.ponds])
        expect(overlap(plot, water), `${id} × water`).toBe(false);
      for (const wall of village.compoundWalls)
        expect(overlap(plot, wall), `${id} × compound wall`).toBe(false);
      for (const well of village.wells)
        expect(
          overlap(plot, {
            minX: well.x - well.radius,
            maxX: well.x + well.radius,
            minZ: well.z - well.radius,
            maxZ: well.z + well.radius,
          }),
          `${id} × well`,
        ).toBe(false);
      expect(overlap(plot, CHAYAKADA_GROUNDS), `${id} × chayakada`).toBe(false);
      expect(plot.minX).toBeGreaterThanOrEqual(WORLD_BOUNDS.minX + 3);
      expect(plot.maxX).toBeLessThanOrEqual(WORLD_BOUNDS.maxX - 3);
      expect(plot.minZ).toBeGreaterThanOrEqual(WORLD_BOUNDS.minZ + 3);
      expect(plot.maxZ).toBeLessThanOrEqual(WORLD_BOUNDS.maxZ - 3);
    });
  });

  it('stays sound where it stands (the layout checks hold after placing)', () => {
    for (const b of KIT_BUILDINGS)
      expect(
        buildings.sound(buildings.checkBuilding(b.layout)),
        b.placement.id,
      ).toBe(true);
  }, 60_000);

  it('lets a person walk in at the front door and stand on the floor, but not through a wall', () => {
    const house = KIT_BUILDINGS.find((b) => b.placement.id === 'house-north');
    if (!house) throw new Error('no hut');
    const p = house.placement;
    // In the doorway's middle (the hut's door is 0.8 m left of middle on the front wall).
    const doorway = buildings.toVillage(p, {
      x: -0.8,
      z: house.layout.half.z - 0.15,
    });
    expect(isKitSolid(doorway, 0.25)).toBe(false);
    const wall = buildings.toVillage(p, {
      x: 0.5,
      z: house.layout.half.z - 0.12,
    });
    expect(isKitSolid({ x: wall.x + 0.5, z: wall.z }, 0.25)).toBe(true);
    const inside = buildings.toVillage(p, { x: 0, z: 0 });
    expect(kitGroundHeightAt(inside)).toBeCloseTo(
      house.layout.config.plinth,
      6,
    );
    expect(kitGroundHeightAt({ x: p.x + 30, z: p.z })).toBeUndefined();
  });

  it('hangs every ground-floor door leaf, with its doorway round it', () => {
    expect(KIT_DOOR_LEAVES.length).toBeGreaterThanOrEqual(8);
    for (const leaf of KIT_DOOR_LEAVES) {
      expect(Math.hypot(leaf.shut.x, leaf.shut.z)).toBeCloseTo(1, 9);
      expect(leaf.hinge.x).toBeGreaterThanOrEqual(leaf.bounds.minX - 1e-9);
      expect(leaf.hinge.x).toBeLessThanOrEqual(leaf.bounds.maxX + 1e-9);
      expect(leaf.hinge.z).toBeGreaterThanOrEqual(leaf.bounds.minZ - 1e-9);
      expect(leaf.hinge.z).toBeLessThanOrEqual(leaf.bounds.maxZ + 1e-9);
    }
  });

  it('blocks the shopfront with its planks in, and opens it as they come out', () => {
    const shop = KIT_SHOPFRONTS[0];
    if (!shop) throw new Error('no shopfront');
    const slot = shop.slots[0];
    if (!slot) throw new Error('no slot');
    const at = {
      x: (slot.minX + slot.maxX) / 2,
      z: (slot.minZ + slot.maxZ) / 2,
    };
    expect(planksBlockStep(at, 0.25, undefined)).toBe(true);
    expect(planksBlockStep(at, 0.25, { [shop.id]: shop.slots.length })).toBe(
      false,
    );
    const stack = shop.stacks[0];
    if (!stack) throw new Error('no stack');
    expect(
      planksBlockStep(
        { x: (stack.minX + stack.maxX) / 2, z: (stack.minZ + stack.maxZ) / 2 },
        0.1,
        { [shop.id]: 1 },
      ),
    ).toBe(true);
  });

  it('seats people on the kit buildings: the party office benches, the house thinna', async () => {
    const { HOUSE_SEATS, houseFixtureAt } = await import('./house-fixtures.js');
    const office = HOUSE_SEATS.filter((seat) => seat.house === 'party-office');
    expect(office.length).toBe(4);
    for (const seat of office) {
      expect(seat.kind).toBe('bench');
      expect(seat.floor).toBeCloseTo(landHeightAt(seat) + 0.3, 6);
      // At a place, E offers that seat (a door nearby is farther off).
      const offered = houseFixtureAt(seat);
      expect(offered?.kind).toBe('seat');
    }
    const thinna = HOUSE_SEATS.filter(
      (seat) => seat.house === 'house-west' && seat.kind === 'thinna',
    );
    expect(thinna.length).toBeGreaterThanOrEqual(10);
  });

  it('hangs the school bell in front of the school, and E beside it strikes it', async () => {
    const { KIT_BELLS } = await import('./kit-village.js');
    const { houseFixtureAt } = await import('./house-fixtures.js');
    expect(KIT_BELLS).toHaveLength(1);
    const bell = KIT_BELLS[0];
    if (!bell) throw new Error('no bell');
    expect(bell.id.startsWith('school:')).toBe(true);
    expect(houseFixtureAt({ x: bell.x, z: bell.z })?.kind).toBe('bell');
  });
  it('lets someone stand within reach of every ground-floor kit seat', async () => {
    const { HOUSE_SEATS, houseFixtureAt } = await import('./house-fixtures.js');
    const { isStandingSpot } = await import('./movement.js');
    const kit = new Set(KIT_SITES.map((site) => site.id));
    const unreachable = HOUSE_SEATS.filter(
      (seat) => kit.has(seat.house) && seat.level === 0,
    ).filter((seat) => {
      for (let r = 0.3; r <= seat.depth / 2 + 0.55; r += 0.05)
        for (let k = 0; k < 32; k++) {
          const at = {
            x: seat.x + Math.cos((k / 16) * Math.PI) * r,
            z: seat.z + Math.sin((k / 16) * Math.PI) * r,
          };
          if (isStandingSpot(at) && houseFixtureAt(at)?.kind === 'seat')
            return false;
        }
      return true;
    });
    expect(unreachable.map((seat) => seat.id)).toEqual([]);
  });
});
