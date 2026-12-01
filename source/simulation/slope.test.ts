import { describe, expect, it } from 'vitest';
import { compoundSteps, compoundTerraces, LAND, landHeightAt } from './land.js';
import { applyMovement, MOVEMENT_SPEEDS } from './movement.js';
import { isTooSteep, SLOPE, slopeSpeedFactor } from './slope.js';

const STEP = 1 / 30;

describe('slope rules', () => {
  it('slows uphill to half at the steepest walkable grade, and quickens downhill a little', () => {
    expect(slopeSpeedFactor(0)).toBe(1);
    expect(slopeSpeedFactor(LAND.steepest)).toBeCloseTo(1 - SLOPE.uphill);
    expect(slopeSpeedFactor(-LAND.steepest)).toBeCloseTo(1 + SLOPE.downhill);
    expect(slopeSpeedFactor(LAND.steepest / 2)).toBeLessThan(1);
  });

  it('calls a grade over the configured packed-earth limit too steep either way', () => {
    expect(isTooSteep(LAND.steepest * 1.01)).toBe(true);
    expect(isTooSteep(-LAND.steepest * 1.01)).toBe(true);
    expect(isTooSteep(LAND.steepest * 0.99)).toBe(false);
  });

  it('stops a walker at a mound’s cut face, which has no wall', () => {
    for (const mound of LAND.mounds) {
      const { towards, at } = mound.cut;
      // Below the cut, walking straight at it.
      const line = at * mound.radius;
      const below = {
        x: mound.x + towards.x * (line + 1),
        z: mound.z + towards.z * (line + 1),
      };
      let walker = below;
      for (let tick = 0; tick < 90; tick += 1)
        walker = applyMovement(
          walker,
          { sequence: tick, x: -towards.x, z: -towards.z },
          STEP,
        );
      const along =
        (walker.x - mound.x) * towards.x + (walker.z - mound.z) * towards.z;
      expect(along).toBeGreaterThan(line - LAND.grid);
    }
  });

  it('stops a walker at a compound face, but lets them up the gate steps', () => {
    const terrace = compoundTerraces().find((each) => each.id === 'house-west');
    const flight = compoundSteps().find(
      (each) => each.compound === 'house-west',
    );
    if (!terrace || !flight) throw new Error('No house-west terrace');
    // From just outside the north edge, walking south into the face.
    const outside = { x: terrace.area.minX + 3, z: terrace.area.minZ - 0.2 };
    let at = outside;
    for (let tick = 0; tick < 60; tick += 1)
      at = applyMovement(at, { sequence: tick, x: 0, z: 1 }, STEP);
    expect(at.z).toBeLessThan(terrace.area.minZ);
    // Up the steps from the lane: house-west's gate opens east, so its
    // flight climbs west from the compound's east edge.
    expect(flight.up).toEqual({ x: -1, z: 0 });
    let climber = {
      x: flight.area.maxX + 0.5,
      z: (flight.area.minZ + flight.area.maxZ) / 2,
    };
    for (let tick = 0; tick < 150; tick += 1)
      climber = applyMovement(climber, { sequence: tick, x: -1, z: 0 }, STEP);
    expect(landHeightAt(climber)).toBeCloseTo(terrace.level, 6);
  });

  it('covers less ground uphill than on the flat', () => {
    const mound = LAND.mounds[0];
    if (!mound) throw new Error('No mound');
    // Walk towards the mound's top from its uncut side.
    const start = {
      x: mound.x - mound.cut.towards.x * mound.radius * 0.9,
      z: mound.z - mound.cut.towards.z * mound.radius * 0.9,
    };
    const up = applyMovement(
      start,
      { sequence: 1, x: mound.cut.towards.x, z: mound.cut.towards.z },
      1,
      MOVEMENT_SPEEDS.walk,
    );
    const travelled = Math.hypot(up.x - start.x, up.z - start.z);
    expect(travelled).toBeLessThan(MOVEMENT_SPEEDS.walk);
  });

  it('lets a walker descend from the chayakada roadside into the east paddy and climb back', () => {
    const z = -8.68;
    let walker = { x: 4.2, z };
    for (let tick = 0; tick < 150; tick += 1)
      walker = applyMovement(walker, { sequence: tick, x: 1, z: 0 }, STEP);
    expect(walker.x).toBeGreaterThan(8.2);
    for (let tick = 150; tick < 450; tick += 1)
      walker = applyMovement(walker, { sequence: tick, x: -1, z: 0 }, STEP);
    expect(walker.x).toBeLessThan(4.5);
    expect(
      Math.abs(
        landHeightAt({ x: 8 - 0.001, z }) - landHeightAt({ x: 8 + 0.001, z }),
      ),
    ).toBeLessThan(0.01);
  });
});
