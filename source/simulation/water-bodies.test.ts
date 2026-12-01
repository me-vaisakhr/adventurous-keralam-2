import { describe, expect, it } from 'vitest';
import { AUTHORED_WELLS } from './house-placement.js';
import { landHeightAt } from './land.js';
import { applyMovement, groundHeightAt, isWorldSolid } from './movement.js';
import {
  canalFlow,
  KADAVU,
  kadavuFlight,
  kadavuHeightAt,
  overWater,
  WATER,
  waterBodies,
  waterlineAt,
} from './water-bodies.js';
import { village } from './village.js';

const canalMiddle = (village.canal.area.minZ + village.canal.area.maxZ) / 2;

describe('water bodies', () => {
  it('has the canal, the pond, every well and every paddy field', () => {
    const kinds = waterBodies().map((body) => body.kind);
    expect(kinds.filter((kind) => kind === 'canal')).toHaveLength(1);
    expect(kinds.filter((kind) => kind === 'pond')).toHaveLength(
      village.ponds.length,
    );
    expect(kinds.filter((kind) => kind === 'well')).toHaveLength(
      AUTHORED_WELLS.length,
    );
    expect(kinds.filter((kind) => kind === 'paddy')).toHaveLength(
      village.paddy.fields.length,
    );
  });

  it('lays each waterline below its rim', () => {
    for (const body of waterBodies()) {
      const middle = {
        x: (body.area.minX + body.area.maxX) / 2,
        z: (body.area.minZ + body.area.maxZ) / 2,
      };
      const rim =
        body.kind === 'canal'
          ? landHeightAt({ x: middle.x, z: canalMiddle })
          : landHeightAt(middle);
      const below = {
        canal: WATER.canal.below,
        pond: WATER.pond.below,
        well: WATER.well.below,
        paddy: village.paddy.depth,
      }[body.kind];
      expect(waterlineAt(body, middle)).toBeCloseTo(rim - below, 6);
    }
  });

  it('flows the canal downhill along its rim', () => {
    const flow = canalFlow();
    expect(Math.abs(flow.x)).toBeCloseTo(WATER.canal.flow);
    expect(flow.z).toBe(0);
    const west = landHeightAt({ x: village.bounds.minX, z: canalMiddle });
    const east = landHeightAt({ x: village.bounds.maxX, z: canalMiddle });
    expect(Math.sign(flow.x)).toBe(west > east ? 1 : -1);
  });

  it('knows open water from the bank', () => {
    expect(overWater({ x: -20, z: canalMiddle })).toBe(true);
    expect(overWater({ x: -20, z: village.canal.area.maxZ + 0.5 })).toBe(false);
  });
});

describe('kadavu steps', () => {
  it('leads from the rim down into the water, its last step ankle-deep', () => {
    for (const kadavu of KADAVU) {
      const flight = kadavuFlight(kadavu);
      expect(flight.count * WATER.kadavu.rise).toBeGreaterThanOrEqual(
        flight.drop - 1e-9,
      );
      expect(flight.drop / flight.count).toBeLessThanOrEqual(
        WATER.kadavu.rise + 1e-9,
      );
      // The top at the rim, the bottom step just above the waterline.
      expect(kadavuHeightAt(flight.top)).toBeCloseTo(0, 6);
      expect(kadavuHeightAt(flight.bottom)).toBeCloseTo(-flight.drop, 6);
    }
  });

  it('can be walked down to its bottom step but not off its end into the water', () => {
    for (const kadavu of KADAVU) {
      const flight = kadavuFlight(kadavu);
      expect(isWorldSolid(flight.top)).toBe(false);
      expect(isWorldSolid(flight.bottom)).toBe(false);
      expect(isWorldSolid(flight.beyond)).toBe(true);
      expect(overWater(flight.bottom)).toBe(false);
      const body = waterBodies().find((each) => each.id === kadavu.body);
      if (!body) throw new Error(`No body ${kadavu.body}`);
      expect(
        groundHeightAt(flight.bottom) - waterlineAt(body, flight.bottom),
      ).toBeCloseTo(-WATER.kadavu.wade, 6);
    }
  });

  it('can be walked to from the land round it, and down', () => {
    for (const kadavu of KADAVU) {
      const flight = kadavuFlight(kadavu);
      // Start six metres back on the land from its top, walk straight down
      // it: nothing on the way is too steep (the pond is a tank dug into
      // level ground, not a hollow).
      let at = {
        x: flight.top.x - flight.down.x * 6,
        z: flight.top.z - flight.down.z * 6,
      };
      for (let tick = 0; tick < 400; tick += 1)
        at = applyMovement(
          at,
          { sequence: tick, x: flight.down.x, z: flight.down.z },
          1 / 30,
        );
      expect(kadavuHeightAt(at)).toBeCloseTo(-flight.drop, 6);
    }
  });
});
