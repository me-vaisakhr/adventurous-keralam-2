import { describe, expect, it } from 'vitest';
import { landHeightAt } from './land.js';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { applyMovement, groundHeightAt, isWorldSolid } from './movement.js';
import { HOUSE_COLLISION } from './house-collision.generated.js';
import { HOUSE_PLACEMENTS, houseWorldArea } from './house-placement.js';
import {
  CHAYAKADA_GROUNDS,
  isVillageSolid,
  PALM_TRUNK_RADIUS,
  PLANTAIN_CLUMP_RADIUS,
  village,
  villagePlanting,
  WORLD_BOUNDS,
  type Area,
} from './village.js';
import { KIT_REPLACED, KIT_SITES } from './kit-village.js';

const centre = (area: Area) => ({
  x: (area.minX + area.maxX) / 2,
  z: (area.minZ + area.maxZ) / 2,
});
const overlaps = (a: Area, b: Area) =>
  a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
/** Yards hold their buildings; every other path must stay open. */
const YARDS = new Set(['bus-stand-yard', 'godown-yard', 'factory-yard']);
const WALK = { tick: 1 / 30, speed: 1.4, ticks: 200 } as const;

function walk(from: { x: number; z: number }, x: number, z: number) {
  let at = from;
  for (let tick = 0; tick < WALK.ticks; tick++)
    at = applyMovement(at, { sequence: 1, x, z }, WALK.tick, WALK.speed);
  return at;
}

describe('the village', () => {
  it('uses low chenkallu boundaries at the selected houses and leaves their gates open', () => {
    for (const [id, gate] of [
      ['house-south-west', { x: -21, z: 22 }],
      ['house-east', { x: 45, z: 16.5 }],
    ] as const) {
      const compound = village.compounds.find(
        (candidate) => candidate.id === id,
      );
      expect(compound?.enclosure).toBe('chenkallu');
      expect(compound?.segments).toHaveLength(5);
      expect(isVillageSolid(gate, 0.16), `${id} gate`).toBe(false);
      expect(isVillageSolid({ x: gate.x - 2, z: gate.z }, 0.16)).toBe(true);
    }
  });

  it('blocks the tea-shop side and rear wall while preserving its approach and rear gap', () => {
    expect(isVillageSolid({ x: -8.8, z: -5 }, 0.16)).toBe(true);
    expect(isVillageSolid({ x: -7, z: -9.2 }, 0.16)).toBe(true);
    expect(isVillageSolid({ x: -4.2, z: -9.2 }, 0.16)).toBe(false);
    expect(isVillageSolid({ x: -5, z: 1.2 }, 0.16)).toBe(false);
  });

  it('blocks buildings, enclosures, wells, the aaltharas, the canal, the pond and the bridge parapets', () => {
    for (const building of village.buildings) {
      if (
        KIT_REPLACED.has(building.id) ||
        HOUSE_PLACEMENTS.some(
          (house) =>
            building.id === house.id || building.id === `${house.id}-veranda`,
        )
      )
        continue;
      expect(isWorldSolid(centre(building.area)), building.id).toBe(true);
    }
    for (const wall of village.compoundWalls)
      expect(isWorldSolid(centre(wall))).toBe(true);
    for (const well of village.wells) expect(isWorldSolid(well)).toBe(true);
    for (const { centre: middle } of village.aaltharas)
      expect(isWorldSolid(middle)).toBe(true);
    expect(isWorldSolid({ x: -10, z: -31 })).toBe(true);
    for (const pond of village.ponds)
      expect(isWorldSolid(centre(pond))).toBe(true);
    for (const parapet of village.bridge.parapets)
      expect(isWorldSolid(centre(parapet))).toBe(true);
  });

  it('walks through the authored doors while the walls and furniture remain solid', () => {
    for (const house of HOUSE_PLACEMENTS) {
      const from = { x: house.x, z: house.z - house.stepEnd - 0.3 };
      const inside = walk(from, 0, 1);
      expect(inside.z, `${house.id} doorway`).toBeGreaterThan(house.z - 2.8);
      expect(groundHeightAt(inside), `${house.id} raised floor`).toBeCloseTo(
        landHeightAt(house) + house.floor,
      );
      const frontWall = houseWorldArea(house, {
        minX: 2,
        maxX: 2.1,
        minZ: house.asset === 'kerala-house-middle' ? 2.95 : 3.45,
        maxZ: house.asset === 'kerala-house-middle' ? 3.05 : 3.55,
      });
      expect(isWorldSolid(centre(frontWall)), `${house.id} wall`).toBe(true);
      expect(
        isWorldSolid({ x: house.x, z: house.z - 1.5 }),
        `${house.id} hall`,
      ).toBe(false);
    }
  });

  it('keeps the simulation proxies tied to the exact exported house and well files', async () => {
    for (const [asset, metadata] of Object.entries(HOUSE_COLLISION)) {
      const bytes = await readFile(
        new URL(
          `../../../apps/client/public/assets/world/houses/${asset}.glb`,
          import.meta.url,
        ),
      );
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(
        metadata.sha256,
      );
      expect(metadata.solids.length).toBeGreaterThan(0);
    }
  });

  it('follows the actual slabs, recessed courtyard and open yard beside the annex and porch', () => {
    const [middle, upper] = HOUSE_PLACEMENTS;
    if (!middle || !upper) throw new Error('Expected both authored houses');
    // Beside the middle house's kitchen annex, and beside the upper house's porch.
    // Each house stands on its compound's level terrace.
    const middleLand = landHeightAt(middle);
    const upperLand = landHeightAt(upper);
    expect(groundHeightAt({ x: middle.x - 3, z: middle.z + 3.5 })).toBe(
      middleLand,
    );
    expect(groundHeightAt({ x: upper.x - 3, z: upper.z - 6 })).toBe(upperLand);
    // The upper house's courtyard is recessed below its floors.
    expect(groundHeightAt({ x: upper.x, z: upper.z + 2.75 })).toBeCloseTo(
      upperLand + 0.39,
    );
    expect(groundHeightAt({ x: middle.x, z: middle.z + 3.5 })).toBeCloseTo(
      middleLand + middle.floor,
    );
  });

  it('keeps the road clear from end to end and every lane open', () => {
    for (let z = WORLD_BOUNDS.minZ; z <= WORLD_BOUNDS.maxZ; z += 0.5)
      expect(isWorldSolid({ x: 2, z }), `main road at z ${z}`).toBe(false);
    for (const path of village.paths) {
      if (YARDS.has(path.id)) continue;
      for (const building of village.buildings)
        expect(
          overlaps(path.area, building.area),
          `${path.id} ${building.id}`,
        ).toBe(false);
      for (const wall of village.compoundWalls)
        expect(overlaps(path.area, wall), path.id).toBe(false);
    }
  });

  it('opens every compound gate onto a lane or the road', () => {
    const ways = [
      ...village.paths.map((path) => path.area),
      ...village.roads.map((road) => road.area),
    ];
    for (const { id, area, gate } of village.compounds) {
      const middle = centre(area);
      const along =
        gate.side === 'north' || gate.side === 'south'
          ? (gate.at ?? middle.x)
          : (gate.at ?? middle.z);
      const inside = { north: 0.4, south: -0.4, west: 0.4, east: -0.4 }[
        gate.side
      ];
      const edge = {
        north: area.minZ,
        south: area.maxZ,
        west: area.minX,
        east: area.maxX,
      }[gate.side];
      const [through, outside] =
        gate.side === 'north' || gate.side === 'south'
          ? [
              { x: along, z: edge + inside },
              { x: along, z: edge - 2 * inside },
            ]
          : [
              { x: edge + inside, z: along },
              { x: edge - 2 * inside, z: along },
            ];
      expect(isVillageSolid(through, 0.16), `${id} gate`).toBe(false);
      expect(
        ways.some((way) =>
          overlaps(way, {
            minX: outside.x - 0.1,
            maxX: outside.x + 0.1,
            minZ: outside.z - 0.1,
            maxZ: outside.z + 0.1,
          }),
        ),
        `${id} gate meets a lane`,
      ).toBe(true);
    }
  });

  it('walks across the bridge but not into the canal or the pond', () => {
    expect(walk({ x: 2, z: -27 }, 0, -1).z).toBeLessThan(-33);
    expect(walk({ x: -10, z: -27 }, 0, -1).z).toBeGreaterThan(-29);
    const pond = village.ponds[0];
    expect(pond).toBeDefined();
    if (pond)
      expect(
        walk({ x: pond.maxX + 2, z: centre(pond).z }, -1, 0).x,
      ).toBeGreaterThan(pond.maxX);
  });

  it('puts every paddy field below its bunds and the road', () => {
    for (const field of village.paddy.fields) {
      const { bundSpacing } = village.paddy;
      // A field is level: its bunds stand at its land, its bays lower.
      const bund = landHeightAt({ x: field.minX + 1, z: field.minZ + 1 });
      expect(
        groundHeightAt({
          x: field.minX + bundSpacing / 2,
          z: field.minZ + bundSpacing / 2,
        }),
      ).toBeCloseTo(bund - village.paddy.depth);
      expect(
        groundHeightAt({ x: field.minX + bundSpacing, z: field.minZ + 2 }),
      ).toBe(bund);
    }
    // The road beside the canal-side field stands above the field's bays.
    const canalSide = village.paddy.fields[0];
    if (!canalSide) throw new Error('No paddy');
    expect(groundHeightAt({ x: 2, z: -15 })).toBeGreaterThan(
      landHeightAt({ x: canalSide.minX + 1, z: canalSide.minZ + 1 }) -
        village.paddy.depth,
    );
  });

  it('places no plant on a road, lane, building, enclosure, water, field or the chayakada', () => {
    const plants = [
      ...villagePlanting.palms.map((spot) => ({
        ...spot,
        r: PALM_TRUNK_RADIUS,
        shopkeepers: false,
      })),
      // The first three plantains are the shopkeeper's, behind the chayakada.
      ...villagePlanting.plantains.map((spot, index) => ({
        ...spot,
        r: PLANTAIN_CLUMP_RADIUS,
        shopkeepers: index < 3,
      })),
    ];
    const blocked: Area[] = [
      ...village.roads.map((road) => road.area),
      ...village.paths.map((path) => path.area),
      ...village.buildings.map((building) => building.area),
      ...village.compoundWalls,
      ...village.paddy.fields,
      ...village.ponds,
      village.canal.area,
      village.playground,
    ];
    for (const plant of plants) {
      const footprint = {
        minX: plant.x - plant.r,
        maxX: plant.x + plant.r,
        minZ: plant.z - plant.r,
        maxZ: plant.z + plant.r,
      };
      for (const area of blocked)
        expect(
          overlaps(footprint, area),
          `plant at ${plant.x}, ${plant.z}`,
        ).toBe(false);
      if (!plant.shopkeepers)
        expect(overlaps(footprint, CHAYAKADA_GROUNDS)).toBe(false);
    }
  });

  it('grows a grove of palms and plantains in every house compound', () => {
    expect(villagePlanting.palms.length).toBeGreaterThan(150);
    for (const { id, area, enclosure } of village.compounds) {
      if (enclosure === 'wall') continue;
      const inside = villagePlanting.plantains.filter(
        (spot) =>
          spot.x > area.minX &&
          spot.x < area.maxX &&
          spot.z > area.minZ &&
          spot.z < area.maxZ,
      );
      // A built house (authored or from the kit) takes its compound's ground.
      if (
        !HOUSE_PLACEMENTS.some((house) => house.id === id) &&
        !KIT_SITES.some((site) => site.id === id)
      )
        expect(inside.length, id).toBeGreaterThan(0);
    }
  });

  it('keeps buildings off the road and away from the chayakada', () => {
    for (const building of village.buildings) {
      expect(overlaps(building.area, CHAYAKADA_GROUNDS), building.id).toBe(
        false,
      );
      for (const road of village.roads)
        expect(overlaps(building.area, road.area), building.id).toBe(false);
    }
  });

  it('leaves a clear walk inside the world edge', () => {
    for (const plant of villagePlanting.palms) {
      const insideWorld =
        plant.x >= WORLD_BOUNDS.minX &&
        plant.x <= WORLD_BOUNDS.maxX &&
        plant.z >= WORLD_BOUNDS.minZ &&
        plant.z <= WORLD_BOUNDS.maxZ;
      if (!insideWorld) continue;
      const fromEdge = Math.min(
        plant.x - WORLD_BOUNDS.minX,
        WORLD_BOUNDS.maxX - plant.x,
        plant.z - WORLD_BOUNDS.minZ,
        WORLD_BOUNDS.maxZ - plant.z,
      );
      expect(fromEdge).toBeGreaterThan(2);
    }
  });
});
