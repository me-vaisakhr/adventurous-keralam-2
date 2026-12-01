import { describe, expect, it } from 'vitest';
import {
  ampsFor,
  DEVICES,
  fuseOf,
  houseVoltage,
  lineFaultChance,
  meterTurnsPerMinute,
  runAt,
  shockAmps,
  shockEffect,
  stepFuse,
  TUBE_STRIKES,
  villageDemand,
} from './electricity.js';

describe('village mains electricity', () => {
  it('sags in the evening when every house lights up', () => {
    expect(villageDemand(20)).toBe(1);
    expect(villageDemand(11)).toBeLessThan(0.3);
    const noon = houseVoltage(12, 1);
    const evening = houseVoltage(20, 1);
    expect(noon).toBeGreaterThan(220);
    expect(evening).toBeLessThan(200);
    expect(evening).toBeGreaterThan(180);
  });
  it('dims a bulb far more than it cuts its power when the voltage falls', () => {
    const full = runAt(DEVICES.bulb60, 230);
    const low = runAt(DEVICES.bulb60, 190);
    expect(full.watts).toBeCloseTo(60, 6);
    expect(low.lumens / full.lumens).toBeLessThan(0.55);
    expect(low.watts / full.watts).toBeGreaterThan(0.7);
  });
  it('will not strike a tube light at low voltage, and slows a fan', () => {
    expect(runAt(DEVICES.tube, TUBE_STRIKES - 5).flickering).toBe(true);
    expect(runAt(DEVICES.tube, 230).lumens).toBeGreaterThan(2000);
    expect(runAt(DEVICES.fan, 230, 4).speed).toBe(1);
    expect(runAt(DEVICES.fan, 190, 4).speed).toBeLessThan(0.8);
    expect(runAt(DEVICES.fan, 230, 0).watts).toBe(0);
    expect(runAt(DEVICES.fan, 230, 1).speed).toBeLessThan(
      runAt(DEVICES.fan, 230, 3).speed,
    );
    expect(runAt(DEVICES.pump, 160).stalled).toBe(true);
    expect(runAt(DEVICES.bulb60, 0).watts).toBe(0);
  });
  it('blows a 5 A fuse under an iron and a pump together, not under the lights and fan', () => {
    const lightsAndFan = ampsFor(60 + 50 + 70, 230);
    let fuse = fuseOf(5);
    for (let t = 0; t < 600; t += 1) fuse = stepFuse(fuse, lightsAndFan, 1);
    expect(fuse.blown).toBe(false);
    const overload = ampsFor(750, 230) + ampsFor(900, 230, 'motor');
    fuse = fuseOf(5);
    let seconds = 0;
    while (!fuse.blown && seconds < 300) {
      fuse = stepFuse(fuse, overload, 1);
      seconds += 1;
    }
    expect(fuse.blown).toBe(true);
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(60);
    // A short melts it at once.
    expect(stepFuse(fuseOf(5), 200, 0.5).blown).toBe(true);
  });
  it('turns the meter disc with the power used', () => {
    expect(meterTurnsPerMinute(1000)).toBeCloseTo(20, 6);
    expect(meterTurnsPerMinute(60)).toBeCloseTo(1.2, 6);
  });
  it('makes a mains shock through wet skin deadly, through dry skin a jolt', () => {
    expect(shockEffect(shockAmps(230, 'wet'))).toBe('stops the heart');
    expect(shockEffect(shockAmps(230, 'dry'))).toBe('a tingle');
    expect(shockEffect(0)).toBe('nothing');
  });
  it('faults overhead lines in a gale, hardly at all in a breeze', () => {
    expect(lineFaultChance(4, 0)).toBe(0);
    expect(lineFaultChance(20, 40)).toBeGreaterThan(0.1);
  });
});
