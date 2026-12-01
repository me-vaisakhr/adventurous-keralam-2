import { beforeAll, describe, expect, it } from 'vitest';
import { newSample, sampleGround } from '../../road/ground.js';
import { buildRoute } from '../../road/route.js';
import { mulberry32 } from '../bots/needs.js';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { WORLD } from '../world.js';
import {
  createFleet,
  nextTrip,
  type Fleet,
  type FleetVehicle,
  type Trip,
} from './fleet.js';

/** A day of one vehicle's trips from its home: each trip taken at once, the clock moved on by an hour a pick. */
function day(fleet: Fleet, vehicle: FleetVehicle, seed: number): Trip[] {
  const random = mulberry32(seed);
  const trips: Trip[] = [];
  let at = vehicle.home;
  for (let hour = 0; hour < 24; hour += 0.5) {
    const trip = nextTrip(fleet, vehicle, at, hour, random);
    trips.push(trip);
    if (trip.kind === 'drive' && !trip.loop) at = trip.to;
  }
  return trips;
}

describe('the big map fleet', () => {
  let world: CompiledWorld;
  let fleet: Fleet;
  beforeAll(() => {
    world = compileWorld(WORLD);
    fleet = createFleet(world, 7);
  });

  it('has the spec counts of each kind and model', () => {
    const count: Record<string, number> = {};
    for (const v of fleet.vehicles)
      count[`${v.kind}/${v.model}`] = (count[`${v.kind}/${v.model}`] ?? 0) + 1;
    const buses = world.routes
      .filter((r) => r.vehicle === 'bus')
      .reduce((n, r) => n + r.count, 0);
    const lorries = world.routes
      .filter((r) => r.vehicle === 'lorry')
      .reduce((n, r) => n + r.count, 0);
    expect(count).toEqual({
      'car/ambassador': 1,
      'car/taxi': 2,
      'auto/auto': 5,
      'motorbike/bullet': 3,
      'motorbike/chetak': 4,
      'bicycle/bicycle': 9,
      'jeep/jeep': 1,
      'bus/bus': buses,
      'lorry/lorry': lorries,
    });
    expect(buses).toBe(7);
    expect(lorries).toBe(2);
  });

  it('homes none on a carriageway or in a junction: parked there, it blocks the road for good', () => {
    // 2026-11-14, the whole-day soak: the paddy auto stand named the road west of Vayalkara junction for a spot east of
    // it, so the auto stood in the junction's middle and 14 vehicles queued behind it all night.
    const sample = newSample();
    const onRoad = fleet.vehicles.flatMap((v) => {
      const spot = world.parking.find((p) => p.id === v.parking);
      if (!spot) return [];
      sampleGround(world.network, spot.x, spot.z, sample);
      return sample.zone === 3 ? [`${v.id} at ${spot.x},${spot.z}`] : [];
    });
    expect(onRoad).toEqual([]);
  });

  it('homes each car, auto, bike and cycle at a parking spot of its own kind in its own place', () => {
    const vehicleOf = {
      ambassador: 'ambassador',
      taxi: 'ambassador',
      auto: 'autorickshaw',
      bullet: 'motorcycle',
      chetak: 'scooter',
      bicycle: 'bicycle',
      jeep: 'jeep',
    } as const;
    for (const v of fleet.vehicles) {
      if (v.kind === 'bus' || v.kind === 'lorry') {
        expect(v.parking).toBeUndefined();
        continue;
      }
      const spot = world.parking.find((p) => p.id === v.parking);
      expect(spot?.place).toBe(v.place);
      expect(spot?.vehicle).toBe(vehicleOf[v.model as keyof typeof vehicleOf]);
      if (v.model === 'taxi') expect(spot?.at).toHaveProperty('stand');
    }
    expect(new Set(fleet.vehicles.map((v) => v.id)).size).toBe(
      fleet.vehicles.length,
    );
  });

  it('is the same fleet for the same seed', () => {
    expect(createFleet(world, 7).vehicles).toEqual(fleet.vehicles);
  });

  it('gives every vehicle somewhere to go', () => {
    for (const v of fleet.vehicles)
      if (!v.route) expect(v.targets.length).toBeGreaterThan(0);
  });

  it('drives every trip on legs the roads kit accepts, the trail only for the jeep', () => {
    const trail = new Set(
      world.roads.filter((r) => r.jeepOnly).map((r) => r.id),
    );
    // Buses keep their timetable instead (the traffic service, plan B4).
    for (const v of fleet.vehicles.filter((v) => v.route?.vehicle !== 'bus'))
      for (const trip of day(fleet, v, 11)) {
        if (trip.kind !== 'drive') continue;
        expect(() =>
          buildRoute(world.network, trip.legs, trip.loop),
        ).not.toThrow();
        const onTrail = trip.legs.some((leg) => trail.has(leg.road));
        if (v.kind !== 'jeep') expect(onTrail).toBe(false);
      }
    const jeep = fleet.vehicles.find((v) => v.kind === 'jeep');
    if (!jeep) throw new Error('no jeep');
    const trips = day(fleet, jeep, 11).filter((t) => t.kind === 'drive');
    expect(trips.length).toBeGreaterThan(0);
    for (const trip of trips)
      expect(trip.legs.some((leg) => trail.has(leg.road))).toBe(true);
  });

  it('runs lorries round their routes (buses keep their timetable instead: the traffic service)', () => {
    for (const v of fleet.vehicles.filter(
      (v) => v.route?.vehicle === 'lorry',
    )) {
      const trip = nextTrip(fleet, v, v.home, 3, mulberry32(1));
      expect(trip).toMatchObject({ kind: 'drive', loop: true });
      if (trip.kind === 'drive') expect(trip.legs).toEqual(v.route?.legs);
    }
  });

  it('gives the same day for the same seed', () => {
    for (const v of fleet.vehicles)
      expect(day(fleet, v, 3)).toEqual(day(fleet, v, 3));
  });

  it('is busy at 08–10 and 16–19 and nearly still at night', () => {
    const drives = (hour: number) => {
      const random = mulberry32(5);
      let n = 0;
      for (let k = 0; k < 40; k += 1)
        for (const v of fleet.vehicles)
          if (
            !v.route &&
            nextTrip(fleet, v, v.home, hour, random).kind === 'drive'
          )
            n += 1;
      return n;
    };
    const morning = drives(9);
    const evening = drives(17.5);
    const noon = drives(13);
    const night = drives(2);
    expect(morning).toBeGreaterThan(noon * 1.5);
    expect(evening).toBeGreaterThan(noon * 1.5);
    expect(noon).toBeGreaterThan(night * 4);
  });

  it('takes a car home at night when it is out', () => {
    const v = fleet.vehicles.find((v) => v.model === 'ambassador');
    if (!v) throw new Error('no car');
    const away = v.targets.find((t) => t !== v.home);
    if (away === undefined) throw new Error('nowhere');
    const random = mulberry32(9);
    for (let k = 0; k < 20; k += 1) {
      const trip = nextTrip(fleet, v, away, 23, random);
      if (trip.kind === 'drive') expect(trip.to).toBe(v.home);
    }
  });
});
