import { describe, expect, it } from 'vitest';
import {
  batteryVolts,
  chargingAmps,
  lampGlow,
  loadAmps,
  sparks,
  sparkStrength,
  stepCharge,
  systemVolts,
  REGULATED_VOLTS,
  type ElectricsSpec,
} from './electrics.js';
import { crankingSpeed } from './starter.js';
import { RPM } from './units.js';

const DYNAMO_CAR: ElectricsSpec = {
  battery: { ah: 35 },
  charger: { kind: 'dynamo', amps: 16, cutIn: 900, full: 1600 },
  ignition: { kind: 'coil', amps: 3, minVolts: 8 },
  starter: { crankRpm: 240, amps: 160, minVolts: 10.2 },
  loads: {
    headlamps: 9,
    sidelamps: 2,
    brakeLamps: 3,
    indicators: 3,
    horn: 5,
    wipers: 3,
    dashLamps: 1,
    interiorLamp: 1,
  },
};

describe('electrics', () => {
  it('sags under the starter, far more when flat', () => {
    expect(batteryVolts(35, 31.5, 0)).toBeCloseTo(12.6);
    expect(batteryVolts(35, 31.5, 160)).toBeCloseTo(11.48);
    expect(batteryVolts(35, 3.5, 160)).toBeCloseTo(9.72);
    expect(batteryVolts(0, 0, 0)).toBe(0);
  });

  it('charges from the dynamo above its cut-in', () => {
    expect(chargingAmps(DYNAMO_CAR, 750)).toBe(0);
    expect(chargingAmps(DYNAMO_CAR, 1250)).toBeCloseTo(8);
    expect(chargingAmps(DYNAMO_CAR, 2000)).toBe(16);
  });

  it('gives all or nothing from a charger whose full speed is at or under its cut-in', () => {
    const step: ElectricsSpec = {
      ...DYNAMO_CAR,
      charger: { kind: 'dynamo', amps: 16, cutIn: 900, full: 900 },
    };
    expect(chargingAmps(step, 899)).toBe(0);
    expect(chargingAmps(step, 900)).toBe(16);
    expect(chargingAmps(step, 3000)).toBe(16);
    const inverted: ElectricsSpec = {
      ...DYNAMO_CAR,
      charger: { kind: 'dynamo', amps: 16, cutIn: 900, full: 500 },
    };
    expect(chargingAmps(inverted, 700)).toBe(0);
    expect(chargingAmps(inverted, 1000)).toBe(16);
  });

  it('adds up what is switched on', () => {
    expect(loadAmps(DYNAMO_CAR, { headlamps: true, horn: true })).toBe(14);
    expect(loadAmps(DYNAMO_CAR, {})).toBe(0);
  });

  it('sparks: a coil on enough volts, a magneto on enough turning', () => {
    expect(sparks(DYNAMO_CAR, 12, 0)).toBe(true);
    expect(sparks(DYNAMO_CAR, 0, 3000)).toBe(false);
    const magneto: ElectricsSpec = {
      ...DYNAMO_CAR,
      ignition: { kind: 'magneto', minRpm: 300 },
    };
    expect(sparks(magneto, 0, 400)).toBe(true);
    expect(sparks(magneto, 12, 100)).toBe(false);
  });

  it('keeps the charge within the battery', () => {
    expect(stepCharge(35, 34.99, 16, 3600)).toBe(35);
    expect(stepCharge(35, 1, -160, 3600)).toBe(0);
    expect(stepCharge(35, 10, 36, 100)).toBeCloseTo(11);
  });

  it('glows by voltage: brightest on the charging volts, dimmer on the battery alone', () => {
    expect(lampGlow(REGULATED_VOLTS)).toBeCloseTo(1);
    expect(lampGlow(12.6)).toBeGreaterThan(0.6);
    expect(lampGlow(12.6)).toBeLessThan(0.85);
    expect(lampGlow(9)).toBe(0);
    expect(lampGlow(0)).toBe(0);
    expect(lampGlow(11)).toBeLessThan(lampGlow(12));
  });

  it('runs the system on the battery, raised towards 14 V as the dynamo charges', () => {
    const { charger } = DYNAMO_CAR;
    expect(REGULATED_VOLTS).toBeCloseTo(14);
    // Not charging: the battery's own volts, sagging under the loads.
    expect(systemVolts(35, 31.5, 0, 0, charger)).toBeCloseTo(
      batteryVolts(35, 31.5, 0),
    );
    expect(systemVolts(35, 31.5, 12, 0, charger)).toBeCloseTo(
      batteryVolts(35, 31.5, 12),
    );
    // Charging fully, the regulated 14 V; half, halfway there.
    expect(systemVolts(35, 31.5, 0, 16, charger)).toBeCloseTo(14);
    const rest = batteryVolts(35, 31.5, 0);
    expect(systemVolts(35, 31.5, 0, 8, charger)).toBeCloseTo(
      rest + (14 - rest) / 2,
    );
    // A flat battery is lifted too, and never past 14 V.
    expect(systemVolts(35, 3, 0, 16, charger)).toBeCloseTo(14);
    expect(systemVolts(35, 3, 0, 30, charger)).toBeCloseTo(14);
    // No battery, no volts, however the dynamo turns.
    expect(systemVolts(0, 0, 0, 16, charger)).toBe(0);
  });

  it('cranks slower on a weaker battery', () => {
    expect(crankingSpeed(DYNAMO_CAR.starter, 12) * RPM).toBeCloseTo(240);
    expect(crankingSpeed(DYNAMO_CAR.starter, 10.7)).toBeLessThan(
      crankingSpeed(DYNAMO_CAR.starter, 12),
    );
    expect(crankingSpeed(DYNAMO_CAR.starter, 9)).toBe(0);
  });

  it('sparks weakly off a low battery and not at all off a flat one; on EMG the alternator sparks it whatever the battery', () => {
    const coil = {
      kind: 'coil' as const,
      amps: 1.5,
      minVolts: 5.76,
      weak: { below: 5.85, spark: 0.4 },
    };
    const emg = { spark: 0.75 };
    expect(sparkStrength(coil, emg, 'on', 6.2, 0)).toBe(1);
    expect(sparkStrength(coil, emg, 'on', 5.8, 0)).toBe(0.4);
    expect(sparkStrength(coil, emg, 'on', 5.72, 0)).toBe(0);
    expect(sparkStrength(coil, emg, 'emg', 0, 0)).toBe(0.75);
    expect(sparkStrength(coil, emg, 'off', 6.2, 0)).toBe(0);
    // Without the EMG add-on its key's third position is just on; a magneto sparks on its revs.
    expect(sparkStrength(coil, undefined, 'emg', 5.72, 0)).toBe(0);
    const magneto = { kind: 'magneto' as const, minRpm: 300 };
    expect(sparkStrength(magneto, undefined, 'on', 0, 400)).toBe(1);
    expect(sparkStrength(magneto, undefined, 'on', 0, 200)).toBe(0);
  });
});
