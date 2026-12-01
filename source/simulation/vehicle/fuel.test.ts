import { describe, expect, it } from 'vitest';
import {
  container,
  feeds,
  fuelQuality,
  litresOf,
  pickupUncovered,
  pour,
  stepFuelLine,
  weatherTank,
  type FuelLoad,
  type Tank,
  type TankSpec,
} from './fuel.js';

const CAR_TANK: TankSpec = {
  capacity: 34,
  reserve: 0,
  bowl: 0.0075,
  feedRate: 0.02,
  tap: false,
};
const BIKE_TANK: TankSpec = {
  capacity: 13,
  reserve: 1.5,
  bowl: 0.004,
  feedRate: 0.01,
  tap: true,
};
const petrol = (litres: number): FuelLoad => ({
  petrol: litres,
  oil: 0,
  diesel: 0,
  water: 0,
});
const tankOf = (load: FuelLoad, capOpen = false, bowl = 0.0075): Tank => ({
  load,
  bowl,
  capOpen,
});

describe('fuel', () => {
  it('pours only through an open cap, adding nothing by opening it', () => {
    const can = container('can10', petrol(10), true);
    const shut = pour(CAR_TANK, tankOf(petrol(20)), can, 5);
    expect(shut).toEqual({ ok: false, why: 'cap-shut' });
    const open = tankOf(petrol(20), true);
    expect(litresOf(open.load)).toBe(20);
    expect(pour(CAR_TANK, open, { ...can, open: false }, 5)).toEqual({
      ok: false,
      why: 'container-shut',
    });
  });

  it('moves exactly what leaves the can, spilling what will not fit', () => {
    const can = container('can10', petrol(10), true);
    const result = pour(CAR_TANK, tankOf(petrol(30), true), can, 10);
    if (!result.ok) throw new Error(result.why);
    expect(result.into).toBeCloseTo(4);
    expect(result.spilled).toBeCloseTo(6);
    expect(litresOf(result.tank.load)).toBeCloseTo(34);
    expect(litresOf(result.container.load)).toBeCloseTo(0);
    expect(
      result.into + result.spilled + litresOf(result.container.load),
    ).toBeCloseTo(10);
  });

  it('keeps a premix what it was mixed as', () => {
    const mix = container(
      'can5',
      { petrol: 4.9, oil: 0.1, diesel: 0, water: 0 },
      true,
    );
    const result = pour(BIKE_TANK, tankOf(petrol(0), true), mix, 2.5);
    if (!result.ok) throw new Error(result.why);
    expect(result.tank.load.oil / litresOf(result.tank.load)).toBeCloseTo(0.02);
  });

  it('refuses an empty can', () => {
    expect(
      pour(
        CAR_TANK,
        tankOf(petrol(5), true),
        container('can10', petrol(0), true),
        5,
      ),
    ).toEqual({
      ok: false,
      why: 'container-empty',
    });
  });

  it('feeds through the tap: off nothing, on above the reserve, reserve to the last drop', () => {
    expect(feeds(CAR_TANK, tankOf(petrol(1)), 'off')).toBe(true);
    expect(feeds(BIKE_TANK, tankOf(petrol(5)), 'off')).toBe(false);
    expect(feeds(BIKE_TANK, tankOf(petrol(5)), 'on')).toBe(true);
    expect(feeds(BIKE_TANK, tankOf(petrol(1)), 'on')).toBe(false);
    expect(feeds(BIKE_TANK, tankOf(petrol(1)), 'reserve')).toBe(true);
    expect(feeds(CAR_TANK, tankOf(petrol(0)), 'on')).toBe(false);
  });

  it('runs 10–40 s on the float bowl once the feed stops, the bike about 16 s at idle', () => {
    const idleBurn = 0.9 / 3600;
    // The bike's 4 mL bowl at 0.9 L/h: about 16 s; the car's 7.5 mL bowl lasts about 30 s.
    let tank = tankOf(petrol(5), false, BIKE_TANK.bowl);
    let seconds = 0;
    for (; seconds < 120; seconds += 1 / 60) {
      const line = stepFuelLine(BIKE_TANK, tank, 'off', idleBurn / 60, 1 / 60);
      tank = line.tank;
      if (line.starved) break;
    }
    expect(seconds).toBeGreaterThan(10);
    expect(seconds).toBeLessThan(40);
    expect(seconds).toBeCloseTo(16, 0);
    expect(litresOf(tank.load)).toBeCloseTo(5);
  });

  it('refills the bowl from the tank while it feeds', () => {
    const line = stepFuelLine(
      CAR_TANK,
      tankOf(petrol(10), false, 0),
      'on',
      0,
      1,
    );
    expect(line.tank.bowl).toBeCloseTo(0.0075);
    expect(litresOf(line.tank.load)).toBeCloseTo(10 - 0.0075);
    expect(line.starved).toBe(false);
  });

  it('stops the feed while the pickup is uncovered, starving an empty bowl', () => {
    const line = stepFuelLine(
      BIKE_TANK,
      tankOf(petrol(5), false, 0),
      'on',
      0,
      1,
      true,
    );
    expect(line.starved).toBe(true);
    expect(line.tank.bowl).toBe(0);
    expect(litresOf(line.tank.load)).toBeCloseTo(5);
  });

  it('never draws the tank below its reserve on the main pickup', () => {
    let tank = tankOf(petrol(1.6));
    for (let i = 0; i < 6000; i += 1)
      tank = stepFuelLine(BIKE_TANK, tank, 'on', 0.0003, 1 / 60).tank;
    expect(litresOf(tank.load)).toBeGreaterThanOrEqual(BIKE_TANK.reserve);
  });

  it('lets rain in and petrol out only with the cap off', () => {
    const shut = weatherTank(tankOf(petrol(10)), 1, 3600);
    expect(shut.load).toEqual(petrol(10));
    const open = weatherTank(tankOf(petrol(10), true), 1, 3600);
    expect(open.load.petrol).toBeLessThan(10);
    expect(open.load.water).toBeGreaterThan(0);
  });

  it('misfires on water and will not run on the wrong fuel', () => {
    expect(fuelQuality('petrol', petrol(10)).runs).toBe(true);
    expect(fuelQuality('petrol', petrol(10)).misfire).toBe(0);
    const wet = fuelQuality('petrol', {
      petrol: 9.5,
      oil: 0,
      diesel: 0,
      water: 0.5,
    });
    expect(wet.runs).toBe(true);
    expect(wet.misfire).toBeCloseTo(0.5);
    expect(
      fuelQuality('petrol', { petrol: 8.5, oil: 0, diesel: 0, water: 1.5 })
        .runs,
    ).toBe(false);
    expect(
      fuelQuality('petrol', { petrol: 7, oil: 0, diesel: 3, water: 0 }).runs,
    ).toBe(false);
    expect(
      fuelQuality('diesel', { petrol: 0, oil: 0, diesel: 10, water: 0 }).runs,
    ).toBe(true);
    expect(
      fuelQuality('premix', { petrol: 9.8, oil: 0.2, diesel: 0, water: 0 })
        .oilShare,
    ).toBeCloseTo(0.02);
    expect(fuelQuality('petrol', petrol(0)).runs).toBe(false);
  });

  it('uncovers the pickup only near empty and thrown hard', () => {
    expect(pickupUncovered(petrol(0.5), 0.4)).toBe(true);
    expect(pickupUncovered(petrol(0.5), 0.1)).toBe(false);
    expect(pickupUncovered(petrol(10), 1)).toBe(false);
    expect(pickupUncovered(petrol(0.5), -0.4)).toBe(true);
  });
});
