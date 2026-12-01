import { describe, expect, it } from 'vitest';
import { HOUSE_PLACEMENTS } from './house-placement.js';
import { isWorldSolid } from './movement.js';
import {
  CHAYAKADA_GROUNDS,
  onBund,
  shoulderedRoad,
  TREE_TRUNK_RADIUS,
  village,
  villageGrass,
  villagePaddy,
  villagePlanting,
  WORLD_BOUNDS,
  type Area,
  type Spot,
} from './village.js';
import { KIT_SITES } from './kit-village.js';

const inArea = (spot: Spot, area: Area, margin = 0) =>
  spot.x > area.minX - margin &&
  spot.x < area.maxX + margin &&
  spot.z > area.minZ - margin &&
  spot.z < area.maxZ + margin;

/** Ground nothing grows on: roads, lanes, buildings, enclosures, water, fields, the playground and the chayakada. */
const BARE: readonly Area[] = [
  ...village.roads.map((road) => road.area),
  ...village.paths.map((path) => path.area),
  ...village.buildings.map((building) => building.area),
  ...village.compoundWalls,
  ...village.paddy.fields,
  ...village.ponds,
  village.canal.area,
  village.playground,
  CHAYAKADA_GROUNDS,
];
// A kit house fills its small compound: the crown clearance from its roof leaves no room for a fruit tree there.
const gardens = village.compounds.filter(
  (compound) =>
    compound.enclosure !== 'wall' &&
    !KIT_SITES.some((site) => site.id === compound.id),
);
const { trees, shrubs } = villagePlanting;
/** A fruit tree's crown spreads about this far: it must not reach a roof. */
const CROWN_REACH = 4;

describe('village trees (M2-A4)', () => {
  it('stands every tree on open ground, its trunk clear of lanes, buildings and water', () => {
    expect(trees.length).toBeGreaterThan(30);
    for (const tree of trees)
      for (const area of BARE)
        expect(
          inArea(tree, area, TREE_TRUNK_RADIUS[tree.kind]),
          `${tree.kind} at ${tree.x}, ${tree.z}`,
        ).toBe(false);
  });

  it('keeps mango and jackfruit crowns off every roof', () => {
    for (const tree of trees) {
      if (tree.kind === 'arecanut') continue;
      for (const house of HOUSE_PLACEMENTS)
        expect(inArea(tree, house.footprint, CROWN_REACH), house.id).toBe(
          false,
        );
      for (const building of village.buildings)
        expect(inArea(tree, building.area, CROWN_REACH), building.id).toBe(
          false,
        );
    }
  });

  it('gives house compounds fruit trees and rows of arecanut', () => {
    const fruit = trees.filter((tree) => tree.kind !== 'arecanut');
    expect(fruit.some((tree) => tree.kind === 'mango')).toBe(true);
    expect(fruit.some((tree) => tree.kind === 'jackfruit')).toBe(true);
    const inGardens = gardens.filter((compound) =>
      fruit.some((tree) => inArea(tree, compound.area)),
    );
    expect(inGardens.length).toBeGreaterThanOrEqual(gardens.length / 2);
    // Arecanut stand in lines along a fence: some share a row.
    const areca = trees.filter((tree) => tree.kind === 'arecanut');
    expect(areca.length).toBeGreaterThan(5);
    expect(
      areca.some((one) =>
        areca.some(
          (other) =>
            other !== one &&
            (Math.abs(one.x - other.x) < 1e-6 ||
              Math.abs(one.z - other.z) < 1e-6),
        ),
      ),
    ).toBe(true);
  });

  it('blocks a passer-by at each trunk, and only there', () => {
    for (const tree of trees) {
      expect(isWorldSolid(tree), `${tree.kind} at ${tree.x}, ${tree.z}`).toBe(
        true,
      );
    }
    const mango = trees.find(
      (tree) => tree.kind === 'mango' && inArea(tree, WORLD_BOUNDS),
    );
    if (!mango) throw new Error('No mango tree');
    const radius = TREE_TRUNK_RADIUS.mango;
    // Under the crown, a pace from the trunk, the ground is open.
    const clear = [1, 0, -1].some(
      (dx) =>
        !isWorldSolid({
          x: mango.x + dx * (radius + 1),
          z: mango.z + (dx === 0 ? radius + 1 : 0),
        }),
    );
    expect(clear).toBe(true);
  });
});

describe('village shrubs (M2-A5)', () => {
  it('lets people walk through every shrub', () => {
    expect(shrubs.length).toBeGreaterThan(80);
    for (const shrub of shrubs)
      expect(
        isWorldSolid(shrub),
        `${shrub.kind} at ${shrub.x}, ${shrub.z}`,
      ).toBe(false);
  });

  it('keeps garden flowers inside the compounds, konginipoo on the waysides and thechi in both', () => {
    for (const shrub of shrubs) {
      const inGarden = gardens.some((compound) => inArea(shrub, compound.area));
      if (shrub.kind !== 'thechi')
        expect(inGarden, `${shrub.kind} at ${shrub.x}, ${shrub.z}`).toBe(
          shrub.kind !== 'konginipoo',
        );
      for (const area of BARE) expect(inArea(shrub, area)).toBe(false);
    }
    for (const kind of ['chembarathi', 'thechi', 'croton'] as const)
      expect(
        shrubs.some((shrub) => shrub.kind === kind),
        kind,
      ).toBe(true);
  });
});

describe('village ground cover (M2-A5)', () => {
  const grass = villageGrass();

  it('is the same on every client', () => {
    expect(villageGrass()).toEqual(grass);
    expect(grass.length).toBeGreaterThan(5000);
  });

  it('grows on open ground, its leaves clear of roads, shoulders, lanes, floors, water and fields', () => {
    /** A patch's leaves reach about this far from its centre (m). */
    const leafReach = 0.8;
    const edges: readonly Area[] = [
      ...village.roads.map((road) => shoulderedRoad(road.area)),
      ...village.buildings.map((building) => building.area),
      ...village.paddy.fields,
      ...village.ponds,
      village.canal.area,
      CHAYAKADA_GROUNDS,
    ];
    const misplaced = grass.filter((tuft) =>
      tuft.kind === 'pebbles'
        ? !village.paths.some((path) => inArea(tuft, path.area))
        : edges.some((area) => inArea(tuft, area, leafReach)) ||
          HOUSE_PLACEMENTS.some((house) => inArea(tuft, house.footprint, 2)) ||
          (inArea(tuft, village.playground) &&
            (() => {
              const area = village.playground;
              const inset = Math.min(
                tuft.x - area.minX,
                area.maxX - tuft.x,
                tuft.z - area.minZ,
                area.maxZ - tuft.z,
              );
              return (
                (tuft.kind !== 'dry' && tuft.kind !== 'green') ||
                inset < 0.45 ||
                inset > 1.8
              );
            })()) ||
          village.paths.some(({ area }) => {
            const wide =
              Math.min(area.maxX - area.minX, area.maxZ - area.minZ) >= 8;
            if (wide) {
              const inset = Math.min(
                tuft.x - area.minX,
                area.maxX - tuft.x,
                tuft.z - area.minZ,
                area.maxZ - tuft.z,
              );
              return (
                inArea(tuft, area) &&
                (inset < 0.45 ||
                  (inset <= 1.8 &&
                    tuft.kind !== 'dry' &&
                    tuft.kind !== 'green') ||
                  (inset > 1.8 && tuft.kind !== 'dry'))
              );
            }
            return inArea(tuft, area, 0.45);
          }),
    );
    expect(misplaced).toEqual([]);
  });

  it('fills the empty strips beside narrow lanes with dry verge grass', () => {
    const narrow = village.paths.filter(
      ({ area }) => Math.min(area.maxX - area.minX, area.maxZ - area.minZ) <= 4,
    );
    const verge = grass.filter(
      (tuft) =>
        tuft.kind === 'dry' &&
        narrow.some(({ area }) => {
          const dx = Math.max(area.minX - tuft.x, 0, tuft.x - area.maxX);
          const dz = Math.max(area.minZ - tuft.z, 0, tuft.z - area.maxZ);
          const distance = Math.hypot(dx, dz);
          return distance > 0.45 && distance < 0.9;
        }),
    );
    expect(verge.length).toBeGreaterThan(20);
  });

  it('keeps broad clearing centres mostly open and grows sparse low tufts', () => {
    const clearings = [
      ...village.paths
        .filter(
          ({ area }) =>
            Math.min(area.maxX - area.minX, area.maxZ - area.minZ) >= 8,
        )
        .map(({ area }) => area),
      village.playground,
    ];
    for (const area of clearings) {
      const tufts = grass.filter(
        (tuft) => tuft.kind !== 'pebbles' && inArea(tuft, area),
      );
      expect(tufts.length, JSON.stringify(area)).toBeGreaterThan(0);
      expect(tufts.length).toBeLessThan(
        ((area.maxX - area.minX) * (area.maxZ - area.minZ)) / 2,
      );
    }
  });

  it('breaks up the vacant kavala with a few interior dry tufts and green margins', () => {
    const kavala = village.paths.find(({ id }) => id === 'kavala')?.area;
    if (!kavala) throw new Error('Kavala missing');
    const depth = (tuft: Spot) =>
      Math.min(
        tuft.x - kavala.minX,
        kavala.maxX - tuft.x,
        tuft.z - kavala.minZ,
        kavala.maxZ - tuft.z,
      );
    const inside = grass.filter((tuft) => inArea(tuft, kavala));
    expect(
      inside.filter((tuft) => tuft.kind === 'dry' && depth(tuft) > 1.8).length,
    ).toBeGreaterThan(8);
    expect(
      inside.filter((tuft) => tuft.kind === 'green' && depth(tuft) <= 1.8)
        .length,
    ).toBeGreaterThan(4);
    expect(
      inside.filter((tuft) => tuft.kind !== 'pebbles').length,
    ).toBeLessThan(70);
  });

  it('grows tall by water and fences, dry by roads, green and flowering on the open ground', () => {
    const byWater = grass.filter(
      (tuft) => tuft.kind !== 'pebbles' && inArea(tuft, village.canal.area, 1),
    );
    expect(byWater.length).toBeGreaterThan(0);
    for (const tuft of byWater) expect(tuft.kind).toBe('tall');
    const kinds = new Set(grass.map((tuft) => tuft.kind));
    expect([...kinds].sort()).toEqual([
      'dry',
      'flowers',
      'green',
      'pebbles',
      'tall',
    ]);
    const green = grass.filter(
      (tuft) => tuft.kind === 'green' || tuft.kind === 'flowers',
    ).length;
    const open = grass.filter((tuft) => tuft.kind !== 'pebbles').length;
    expect(green / open).toBeGreaterThan(0.5);
  });
});

describe('village paddy (M2-A5)', () => {
  const rice = villagePaddy();

  it('fills every field with rice, in straight rows clear of the bunds', () => {
    expect(rice.length).toBeGreaterThan(2000);
    /** A patch's rice hills reach this far from its centre (m). */
    const hillReach = 0.35;
    for (const field of village.paddy.fields) {
      const inField = rice.filter((spot) => inArea(spot, field));
      expect(inField.length, JSON.stringify(field)).toBeGreaterThan(100);
      // Rows: many patches share each line across the field.
      const columns = new Set(inField.map((spot) => spot.x.toFixed(3)));
      expect(columns.size).toBeLessThan(inField.length / 5);
      for (const spot of inField) {
        const clear = {
          x: spot.x - hillReach,
          z: spot.z - hillReach,
        };
        expect(
          onBund(spot, field) || onBund(clear, field),
          `${spot.x}, ${spot.z}`,
        ).toBe(false);
      }
    }
    expect(
      rice.every((spot) =>
        village.paddy.fields.some((field) => inArea(spot, field)),
      ),
    ).toBe(true);
  });
});
