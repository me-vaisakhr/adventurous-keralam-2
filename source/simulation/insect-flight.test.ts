import { describe, expect, it } from 'vitest';
import {
  DIP,
  flightDip,
  flightHeading,
  flightPoint,
  flightSeconds,
  type FlightSegment,
} from './insect-flight.js';
import { INSECT_SPECIES } from './insect-species.js';
import { waterlineUnder } from './water-bodies.js';

const segment: FlightSegment = {
  species: 'common-mormon',
  seed: 1234,
  from: { x: 0, y: 1, z: 0 },
  to: { x: 6, y: 0.8, z: 2 },
  start: 10,
  end: 14,
};

describe('insect flight', () => {
  it('draws the same curve from the same segment', () => {
    for (const time of [10.5, 11.7, 13.2])
      expect(flightPoint(segment, time)).toEqual(flightPoint(segment, time));
  });

  it('starts and ends exactly at its spots', () => {
    expect(flightPoint(segment, 9)).toEqual(segment.from);
    expect(flightPoint(segment, 10)).toEqual(segment.from);
    expect(flightPoint(segment, 14)).toEqual(segment.to);
    expect(flightPoint(segment, 20)).toEqual(segment.to);
  });

  it('wanders no further sideways than its species wobbles', () => {
    const { wobble } = INSECT_SPECIES['common-mormon'];
    const length = Math.hypot(6, 2);
    for (let step = 0; step <= 100; step += 1) {
      const point = flightPoint(segment, 10 + (4 * step) / 100);
      // Distance from the straight line between the spots, on the ground.
      const across = Math.abs((point.x * 2 - point.z * 6) / length);
      expect(across).toBeLessThanOrEqual(wobble + 1e-9);
    }
  });

  it('a different seed flies a different path', () => {
    const other = flightPoint({ ...segment, seed: 99 }, 12);
    expect(other).not.toEqual(flightPoint(segment, 12));
  });

  it('never sinks under its spots near either end', () => {
    for (const time of [10.05, 10.1, 13.9, 13.95]) {
      const point = flightPoint(segment, time);
      expect(point.y).toBeGreaterThan(0.8 - 0.05);
    }
  });

  it('takes longer to cover a longer way, and less time fleeing', () => {
    const near = { x: 1, y: 1, z: 0 };
    const far = { x: 8, y: 1, z: 0 };
    const from = { x: 0, y: 1, z: 0 };
    expect(flightSeconds('ground-skimmer', from, far, false)).toBeGreaterThan(
      flightSeconds('ground-skimmer', from, near, false),
    );
    expect(flightSeconds('ground-skimmer', from, far, true)).toBeLessThan(
      flightSeconds('ground-skimmer', from, far, false),
    );
  });

  describe('a dragonfly darts', () => {
    const dart: FlightSegment = {
      species: 'pied-paddy-skimmer',
      seed: 77,
      from: { x: 0, y: 0.7, z: 0 },
      to: { x: 0.8, y: 0.7, z: 0.6 },
      start: 0,
      end: 0.5,
    };

    it('flies a short way in a straight line, facing along it', () => {
      for (const time of [0.1, 0.25, 0.4]) {
        const point = flightPoint(dart, time);
        expect(point.x * 0.6 - point.z * 0.8).toBeCloseTo(0);
        expect(point.y).toBeCloseTo(0.7);
        expect(flightHeading(dart, time)).toBeCloseTo(Math.atan2(0.6, 0.8));
      }
    });

    it('stops to hover at one turn on a longer way, then darts on', () => {
      const long = { ...dart, to: { x: 6, y: 0.7, z: 0 }, end: 2 };
      // The middle of the flight is the hover: it hardly moves.
      const a = flightPoint(long, 0.9);
      const b = flightPoint(long, 1.1);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-9);
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(
        2 * INSECT_SPECIES['pied-paddy-skimmer'].bob,
      );
      // Each run holds its own line.
      expect(flightHeading(long, 0.1)).toBeCloseTo(flightHeading(long, 0.6));
      expect(flightHeading(long, 1.5)).toBeCloseTo(flightHeading(long, 1.9));
    });
  });

  describe('a dragonfly dips over water', () => {
    // A flight across the canal, its turn over the water.
    const across = (seed: number): FlightSegment => ({
      species: 'pied-paddy-skimmer',
      seed,
      from: { x: -20, y: -1.9, z: -27.6 },
      to: { x: -20, y: -1.9, z: -34.4 },
      start: 0,
      end: 2,
    });

    it('touches the surface at the bottom of its hover, on some flights only', () => {
      const dipping = Array.from({ length: 40 }, (_, seed) =>
        across(seed),
      ).filter((segment) => flightDip(segment) !== undefined);
      expect(dipping.length).toBeGreaterThan(5);
      expect(dipping.length).toBeLessThan(35);
      const first = dipping[0];
      if (!first) throw new Error('No dip');
      const dip = flightDip(first);
      if (!dip) throw new Error('No dip');
      const surface = waterlineUnder(dip);
      if (surface === undefined) throw new Error('Not over water');
      expect(flightPoint(first, dip.time).y).toBeCloseTo(
        surface + DIP.above,
        3,
      );
    });

    it('never dips over dry ground, nor as a butterfly', () => {
      const dry: FlightSegment = {
        ...across(1),
        from: { x: 30, y: 1, z: 30 },
        to: { x: 34, y: 1, z: 30 },
      };
      expect(flightDip(dry)).toBeUndefined();
      expect(
        flightDip({ ...across(1), species: 'plain-tiger' }),
      ).toBeUndefined();
    });
  });
});
