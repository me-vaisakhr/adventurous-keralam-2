import { describe, expect, it } from 'vitest';
import { landHeightAt } from './land.js';
import { freeSeatNear, HOUSE_SEATS } from './house-fixtures.js';
import {
  AALTHARA_TRUNK_RADIUS,
  aaltharaAt,
  applyMovement,
  groundHeightAt,
  isWorldSolid,
  type Position,
} from './movement.js';
import { AALTHARA_STEPS, village, type Spot } from './village.js';

/** A movement tick (s). */
const TICK = 0.05;

describe('aalthara', () => {
  for (const aalthara of village.aaltharas) {
    const places = HOUSE_SEATS.filter(
      (seat) => seat.fixture === `${aalthara.id}:thara`,
    );
    const stepsAngle = Math.atan2(aalthara.steps.z, aalthara.steps.x);

    it(`${aalthara.id}: has places round its rim, facing out, none before its steps`, () => {
      expect(places.length).toBeGreaterThan(8);
      for (const place of places) {
        expect(place.kind).toBe('thara');
        expect(place.height).toBe(aalthara.platformHeight);
        const out = {
          x: place.x - aalthara.centre.x,
          z: place.z - aalthara.centre.z,
        };
        const away = Math.hypot(out.x, out.z);
        expect(away).toBeLessThan(aalthara.platformRadius);
        expect(away).toBeGreaterThan(aalthara.platformRadius - 0.4);
        // Facing out from the banyan.
        expect(
          Math.sin(place.heading) * out.x + Math.cos(place.heading) * out.z,
        ).toBeCloseTo(away);
        const angle = Math.atan2(out.z, out.x);
        expect(
          Math.abs(
            Math.atan2(
              Math.sin(angle - stepsAngle),
              Math.cos(angle - stepsAngle),
            ),
          ),
        ).toBeGreaterThan(0.4);
      }
    });

    it(`${aalthara.id}: is sat on from the ground beside the rim`, () => {
      const [place] = places;
      if (!place) throw new Error('No place');
      const out = {
        x: (place.x - aalthara.centre.x) / (aalthara.platformRadius - 0.18),
        z: (place.z - aalthara.centre.z) / (aalthara.platformRadius - 0.18),
      };
      const standing = {
        x: aalthara.centre.x + out.x * (aalthara.platformRadius + 0.3),
        z: aalthara.centre.z + out.z * (aalthara.platformRadius + 0.3),
      };
      expect(isWorldSolid(standing)).toBe(false);
      expect(freeSeatNear(place.fixture, standing, () => true)?.id).toBe(
        place.id,
      );
    });

    /** Walk `seconds` toward `way` from `from`, a step a tick. */
    const walk = (from: Position, way: Spot, seconds: number) => {
      let at = from;
      for (let tick = 0; tick < seconds / TICK; tick += 1)
        at = applyMovement(at, { sequence: tick, x: way.x, z: way.z }, TICK);
      return at;
    };
    const { centre, platformRadius, platformHeight, steps } = aalthara;
    const outward = (
      distance: number,
      angle = Math.atan2(steps.z, steps.x),
    ) => ({
      x: centre.x + Math.cos(angle) * distance,
      z: centre.z + Math.sin(angle) * distance,
    });

    it(`${aalthara.id}: is climbed by its steps onto its top`, () => {
      const foot = outward(platformRadius + AALTHARA_STEPS.reach + 0.4);
      // The aalthara stands on level land (the kavala, or its own clearing).
      const land = landHeightAt(centre);
      expect(groundHeightAt(foot)).toBeCloseTo(land, 6);
      // Halfway up the steps, then on top.
      expect(
        groundHeightAt(outward(platformRadius + AALTHARA_STEPS.reach / 2)),
      ).toBeCloseTo(land + platformHeight / 2);
      const up = walk(foot, { x: -steps.x, z: -steps.z }, 2);
      expect(Math.hypot(up.x - centre.x, up.z - centre.z)).toBeLessThan(
        platformRadius,
      );
      expect(groundHeightAt(up)).toBeCloseTo(land + platformHeight, 6);
      // On top, the banyan's trunk stands in the way.
      const toTrunk = walk(up, { x: -steps.x, z: -steps.z }, 3);
      expect(
        Math.hypot(toTrunk.x - centre.x, toTrunk.z - centre.z),
      ).toBeGreaterThan(AALTHARA_TRUNK_RADIUS);
    });

    it(`${aalthara.id}: keeps people off its top but by the steps, and on it`, () => {
      // Away from the steps, walking at the wall stops at it.
      const behind = Math.atan2(-steps.z, -steps.x);
      const outside = outward(platformRadius + 1, behind);
      const atWall = walk(
        outside,
        { x: Math.cos(behind + Math.PI), z: Math.sin(behind + Math.PI) },
        2,
      );
      expect(
        Math.hypot(atWall.x - centre.x, atWall.z - centre.z),
      ).toBeGreaterThan(platformRadius);
      // On top, walking off the edge stops at it.
      const onTop = outward(platformRadius - 0.6, behind);
      const atEdge = walk(
        onTop,
        { x: Math.cos(behind), z: Math.sin(behind) },
        2,
      );
      expect(Math.hypot(atEdge.x - centre.x, atEdge.z - centre.z)).toBeLessThan(
        platformRadius,
      );
      expect(aaltharaAt(atEdge)?.id).toBe(aalthara.id);
    });

    it(`${aalthara.id}: never holds someone standing up at its rim`, () => {
      // Up from sitting on the rim, a step inside it: they can walk away
      // inward and along the top, but still not off the edge.
      const behind = Math.atan2(-steps.z, -steps.x);
      const atRim = outward(platformRadius - 0.18, behind);
      const inward = walk(
        atRim,
        { x: -Math.cos(behind), z: -Math.sin(behind) },
        1,
      );
      expect(Math.hypot(inward.x - centre.x, inward.z - centre.z)).toBeLessThan(
        platformRadius - 0.5,
      );
      const slantIn = walk(
        atRim,
        {
          x: -Math.cos(behind) * Math.SQRT1_2 - Math.sin(behind) * Math.SQRT1_2,
          z: -Math.sin(behind) * Math.SQRT1_2 + Math.cos(behind) * Math.SQRT1_2,
        },
        1,
      );
      expect(
        Math.hypot(slantIn.x - atRim.x, slantIn.z - atRim.z),
      ).toBeGreaterThan(0.5);
      const off = walk(atRim, { x: Math.cos(behind), z: Math.sin(behind) }, 1);
      expect(Math.hypot(off.x - centre.x, off.z - centre.z)).toBeLessThan(
        platformRadius,
      );
    });
  }
});
