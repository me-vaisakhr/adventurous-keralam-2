import { describe, expect, it } from 'vitest';
import {
  baseHeightAt,
  compoundSteps,
  compoundTerraces,
  distanceToArea,
  isOnSteps,
  LAND,
  LAND_EXTENT,
  landHeightAt,
  terraceFaces,
} from './land.js';
import { CHAYAKADA_GROUNDS, village } from './village.js';

describe('land base', () => {
  it('sits the kavala centre at exactly 0', () => {
    expect(baseHeightAt(LAND.kavalaCentre)).toBeCloseTo(0, 6);
  });

  it('lies lowest along the canal and rises away from it', () => {
    const canalZ = (village.canal.area.minZ + village.canal.area.maxZ) / 2;
    // South of the canal, clear of the paddy: (-20, -3) is 26 m from any lowland.
    const atCanal = baseHeightAt({ x: -20, z: canalZ });
    const away = baseHeightAt({ x: -20, z: -3 });
    expect(away - atCanal).toBeGreaterThan(LAND.valley.rise / 2);
  });

  it('raises every mound above the ground round it, with a cut face', () => {
    for (const mound of LAND.mounds) {
      const top = baseHeightAt(mound);
      const outside = baseHeightAt({
        x: mound.x - mound.cut.towards.x * mound.radius * 1.5,
        z: mound.z - mound.cut.towards.z * mound.radius * 1.5,
      });
      expect(top - outside).toBeGreaterThan(mound.height / 2);
      // Just beyond the cut, the mound is gone.
      const past = (mound.cut.at + 0.1) * mound.radius;
      const cut = baseHeightAt({
        x: mound.x + mound.cut.towards.x * past,
        z: mound.z + mound.cut.towards.z * past,
      });
      expect(top - cut).toBeGreaterThan(mound.height / 2);
    }
  });

  it('is defined across the whole drawn ground', () => {
    for (const x of [LAND_EXTENT.minX, LAND_EXTENT.maxX])
      for (const z of [LAND_EXTENT.minZ, LAND_EXTENT.maxZ])
        expect(Number.isFinite(baseHeightAt({ x, z }))).toBe(true);
  });
});

describe('land', () => {
  it('keeps the tarred road level across its width where clearings and lanes meet it', () => {
    const road = village.roads[0];
    expect(road).toBeDefined();
    if (!road) return;
    for (const z of [-15, -9, 0, 10, 16, 20, 30, -40]) {
      const heights = [0, 1, 2, 3, 4].map((offset) =>
        landHeightAt({ x: road.area.minX + offset, z }),
      );
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.03);
    }
    // The road meets the tea-shop clearing without a raised lip or trench.
    expect(landHeightAt({ x: road.area.maxX, z: -9 })).toBeCloseTo(0, 2);
  });

  it('keeps the kavala and the chayakada level at 0', () => {
    for (const spot of [
      LAND.kavalaCentre,
      { x: CHAYAKADA_GROUNDS.minX + 0.5, z: CHAYAKADA_GROUNDS.minZ + 0.5 },
      { x: CHAYAKADA_GROUNDS.maxX - 0.5, z: CHAYAKADA_GROUNDS.maxZ - 0.5 },
    ])
      expect(landHeightAt(spot)).toBeCloseTo(0, 6);
  });

  it('stands every compound level, its authored rise above its lane', () => {
    for (const terrace of compoundTerraces()) {
      const { area, level, lane } = terrace;
      for (const [x, z] of [
        [area.minX + 0.3, area.minZ + 0.3],
        [area.maxX - 0.3, area.maxZ - 0.3],
        [(area.minX + area.maxX) / 2, (area.minZ + area.maxZ) / 2],
      ] as const)
        if (!isOnSteps({ x, z })) expect(landHeightAt({ x, z })).toBe(level);
      expect(level - lane).toBeCloseTo(LAND.compoundRise[terrace.id], 1);
      expect(level - lane).toBeGreaterThanOrEqual(0.5 - LAND.levelStep);
      expect(level - lane).toBeLessThanOrEqual(1.2 + LAND.levelStep);
    }
  });

  it('faces every compound edge, up or down, except at its gate', () => {
    for (const terrace of compoundTerraces()) {
      const faces = terraceFaces().filter(
        (face) => face.compound === terrace.id,
      );
      expect(faces.length).toBeGreaterThan(0);
      for (const face of faces)
        expect([face.top, face.bottom]).toContain(terrace.level);
    }
  });

  it('walls both sides of every gate’s stair cut, lane to terrace', () => {
    for (const flight of compoundSteps()) {
      const sides = terraceFaces().filter(
        (face) =>
          face.compound === flight.compound &&
          face.bottom === flight.bottom &&
          face.top === flight.top &&
          distanceToArea(face.from, flight.area) < 1e-9 &&
          distanceToArea(face.to, flight.area) < 1e-9,
      );
      expect(sides).toHaveLength(2);
    }
  });

  it('climbs each compound by steps no taller than 18 cm', () => {
    for (const flight of compoundSteps()) {
      expect(flight.rise / flight.count).toBeLessThanOrEqual(
        LAND.steps.rise + 1e-9,
      );
      expect(flight.bottom).toBeLessThan(flight.top);
    }
  });

  it('keeps every building outside a compound on level ground', () => {
    for (const building of village.buildings) {
      const { area } = building;
      const corners = [
        landHeightAt({ x: area.minX, z: area.minZ }),
        landHeightAt({ x: area.maxX, z: area.maxZ }),
        landHeightAt({ x: area.minX, z: area.maxZ }),
        landHeightAt({ x: area.maxX, z: area.minZ }),
      ];
      expect(Math.max(...corners) - Math.min(...corners)).toBeLessThan(1e-9);
    }
  });

  it('keeps each paddy field level at its bund top', () => {
    for (const field of village.paddy.fields) {
      const a = landHeightAt({ x: field.minX + 1, z: field.minZ + 1 });
      const b = landHeightAt({ x: field.maxX - 1, z: field.maxZ - 1 });
      expect(a).toBe(b);
    }
  });

  it('keeps each mound clear of compounds, buildings, ways and water', () => {
    const solid = [
      ...village.compounds.map((each) => each.area),
      ...village.buildings.map((each) => each.area),
      ...village.roads.map((each) => each.area),
      ...village.paths.map((each) => each.area),
      village.canal.area,
      ...village.ponds,
      ...village.paddy.fields,
    ];
    for (const mound of LAND.mounds)
      for (const area of solid)
        expect(distanceToArea(mound, area)).toBeGreaterThan(mound.radius);
  });
});
