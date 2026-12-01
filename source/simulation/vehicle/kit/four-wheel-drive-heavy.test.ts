import { describe, expect, it } from 'vitest';
import { GRAVITY } from '../../plants.js';
import { newJeep } from '../../jeep.js';
import { lorryPayload, newLorry } from '../lorry/lorry.js';
import { JEEP_BODY } from '../specs/jeep.js';
import { LORRY_BODY, ratedPayload } from '../specs/lorry-1210se.js';
import {
  axleFigures,
  axleTyreSag,
  settleAxles,
  tyresOn,
  type FourWheelDriveSpec,
} from './four-wheel-drive.js';

const TWIN: FourWheelDriveSpec = { ...JEEP_BODY, twinRear: true };
const load = { mass: 1600, along: -0.3, across: 0, height: 0.8 };

describe('twin rear tyres', () => {
  it('count two on each rear wheel, one on each front; none without twinRear', () => {
    expect(tyresOn(TWIN, 'RL')).toBe(2);
    expect(tyresOn(TWIN, 'RR')).toBe(2);
    expect(tyresOn(TWIN, 'FL')).toBe(1);
    expect(tyresOn(JEEP_BODY, 'RL')).toBe(1);
  });

  it('are twice as stiff at the rear: the rear rides higher on them, the front as before', () => {
    const single = { ...newJeep() };
    const twin = { ...newJeep() };
    settleAxles(axleFigures(JEEP_BODY), single, load, () => 0);
    settleAxles(axleFigures(TWIN), twin, load, () => 0);
    expect(axleFigures(TWIN).tyreRate.RL).toBeCloseTo(
      2 * axleFigures(TWIN).tyreRate.FL,
    );
    expect(twin.wheels.RL.compression).toBeLessThan(
      single.wheels.RL.compression,
    );
    const near = (a: number, b: number) =>
      expect(Math.abs(a / b - 1)).toBeLessThan(0.01);
    near(twin.wheels.FL.load, single.wheels.FL.load);
    near(twin.wheels.FL.compression, single.wheels.FL.compression);
    expect(
      twin.wheels.FL.load +
        twin.wheels.FR.load +
        twin.wheels.RL.load +
        twin.wheels.RR.load,
    ).toBeCloseTo(
      single.wheels.FL.load +
        single.wheels.FR.load +
        single.wheels.RL.load +
        single.wheels.RR.load,
      -1,
    );
  });

  it('soft, a loaded lorry’s twin rear wheel sits down less than it would on one tyre', () => {
    const full = lorryPayload({
      ...newLorry(),
      loads: [{ kind: 'sand', kg: ratedPayload('drop-side') }],
    });
    const settled = (spec: FourWheelDriveSpec) => {
      const lorry = { ...newLorry(), wheels: { ...newLorry().wheels } };
      settleAxles(axleFigures(spec), lorry, full, () => 0);
      return lorry.wheels.RL.load;
    };
    const one: FourWheelDriveSpec = { ...LORRY_BODY, twinRear: false };
    const twin = axleTyreSag(
      axleFigures(LORRY_BODY),
      100,
      settled(LORRY_BODY),
      2,
    );
    const single = axleTyreSag(axleFigures(one), 100, settled(one), 1);
    // Each of the two tyres carries half the wheel's load (one tyre alone may squash to its most, so no fixed ratio).
    const half = axleTyreSag(
      axleFigures(LORRY_BODY),
      100,
      settled(LORRY_BODY) / 2,
      1,
    );
    expect(twin).toBeGreaterThan(0);
    expect(twin).toBeCloseTo(half, 6);
    expect(twin).toBeLessThan(single);
  });
});

describe('the springs carry the whole weight', () => {
  // The unsprung masses sit at the axles, evenly front and rear, so their moment about the wheelbase's middle
  // cancels: the front pair carries the whole weight's share by the lever, mass × g × (0.5 + along / wheelbase).
  const frontPair = (
    spec: FourWheelDriveSpec,
    state: Parameters<typeof settleAxles>[1],
    mass: number,
    along: number,
  ) => {
    const settled = { ...state, wheels: { ...state.wheels } };
    settleAxles(
      axleFigures(spec),
      settled,
      { mass, along, across: 0, height: 1 },
      () => 0,
    );
    return {
      measured: settled.wheels.FL.load + settled.wheels.FR.load,
      hand: mass * GRAVITY * (0.5 + along / spec.wheelbase),
    };
  };
  const sand = (share: number) =>
    lorryPayload({
      ...newLorry(),
      loads:
        share > 0
          ? [{ kind: 'sand', kg: ratedPayload('drop-side') * share }]
          : [],
    });

  it.each([
    ['the lorry empty', 0],
    ['the lorry full', 1],
    ['the lorry at 150%', 1.5],
  ])('%s: the front pair carries the whole weight by the lever', (_, share) => {
    const { mass, along } = sand(share);
    const { measured, hand } = frontPair(LORRY_BODY, newLorry(), mass, along);
    expect(Math.abs(measured / hand - 1)).toBeLessThan(0.01);
  });

  it('the jeep with a load well ahead and well behind', () => {
    for (const along of [0.5, -0.5]) {
      const { measured, hand } = frontPair(JEEP_BODY, newJeep(), 1600, along);
      expect(Math.abs(measured / hand - 1)).toBeLessThan(0.01);
    }
  });
});

describe('springs inboard and a roll centre (opt-in)', () => {
  const load = { mass: 6000, along: -0.2, across: 0, height: 1.3 };
  const turning = (spec: FourWheelDriveSpec) => {
    const body = {
      ...newLorry(),
      lateral: 2.5,
      wheels: { ...newLorry().wheels },
    };
    settleAxles(axleFigures({ ...spec, kerb: load.mass }), body, load, () => 0);
    return body;
  };
  const inboard: FourWheelDriveSpec = {
    ...LORRY_BODY,
    springTrack: 1.0,
    rollCentre: 0.7,
  };

  it('leaves the springs at the wheels without them: the same figures', () => {
    const lever = axleFigures(LORRY_BODY).lever;
    for (const w of ['FL', 'FR', 'RL', 'RR'] as const)
      expect(lever[w]).toBe(LORRY_BODY.wheelAt[w].across);
  });

  it('leans the body further on springs under its rails, its wheels parting the whole turn across the track', () => {
    const plain = turning(LORRY_BODY);
    const leant = turning(inboard);
    // Turning left (lateral +) it leans right (roll −), further on the narrower springs.
    expect(plain.roll).toBeLessThan(0);
    expect(leant.roll).toBeLessThan(plain.roll * 1.5);
    const sum = (b: typeof leant) =>
      b.wheels.FL.load + b.wheels.FR.load + b.wheels.RL.load + b.wheels.RR.load;
    expect(sum(leant)).toBeCloseTo(sum(plain), -1);
    // The wheels' loads part by the turn's whole moment over the ground and the weight leant out with the body.
    const sprung = load.mass - 4 * LORRY_BODY.unsprung;
    const moment =
      sprung * 2.5 * load.height -
      sprung * GRAVITY * (load.height - 0.7) * leant.roll;
    const parted =
      ((leant.wheels.FR.load +
        leant.wheels.RR.load -
        leant.wheels.FL.load -
        leant.wheels.RL.load) *
        LORRY_BODY.track) /
      2;
    expect(Math.abs(parted / moment - 1)).toBeLessThan(0.01);
  });
});
