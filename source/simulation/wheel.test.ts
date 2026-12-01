import { describe, expect, it } from 'vitest';
import { CAR_TYRE, contactPatch } from './tyre.js';
import {
  bearingPlay,
  bearingRumble,
  bearingWear,
  braceTorque,
  crackNut,
  jackSinks,
  jackTurns,
  kerbKnock,
  loosenNuts,
  nutBreakaway,
  rimBend,
  seatingRunout,
  steerAngles,
  turningCircle,
  WHEEL,
  wheelHopSpeed,
  wheelOff,
  wheelShake,
  tyreStiffness,
  WHEEL_KINDS,
} from './wheel.js';

describe('road wheel', () => {
  it('a villager pulls a nut free; a rusted one needs standing on the brace', () => {
    expect(braceTorque(false)).toBeGreaterThan(
      nutBreakaway(WHEEL.torque, false),
    );
    expect(braceTorque(false)).toBeLessThan(nutBreakaway(WHEEL.torque, true));
    expect(braceTorque(true)).toBeGreaterThan(nutBreakaway(WHEEL.torque, true));
  });

  it('the jack holds on tar and laterite, sinks in mud; it takes about 25 turns to lift the tyre clear', () => {
    expect(jackSinks('tar')).toBe(false);
    expect(jackSinks('laterite')).toBe(false);
    expect(jackSinks('mud')).toBe(true);
    const turns = jackTurns(
      contactPatch(CAR_TYRE.quarter, CAR_TYRE.working).squash,
    );
    expect(turns).toBeGreaterThan(20);
    expect(turns).toBeLessThan(35);
  });

  it('nuts left slack work loose until the wheel comes off; tight ones hold', () => {
    const tight = loosenNuts([81, 81, 81, 81], 100_000);
    expect(wheelOff(tight)).toBe(false);
    let slack = [20, 15, 25, 18];
    let km = 0;
    while (!wheelOff(slack) && km < 50) {
      slack = loosenNuts(slack, 100);
      km += 0.1;
    }
    expect(km).toBeGreaterThan(0.5);
    expect(km).toBeLessThan(10);
  });

  it('done up across the hub it runs true; round the circle it wobbles', () => {
    expect(seatingRunout([0, 2, 1, 3])).toBeLessThan(
      seatingRunout([0, 1, 2, 3]),
    );
  });

  it('bearings last about 100,000 km greased on tar, far less dry on laterite; worn they rumble and rock', () => {
    const tar = bearingWear(0, 50_000_000, CAR_TYRE.quarter, 'tar', true);
    expect(tar).toBeCloseTo(0.5, 1);
    const abused = bearingWear(
      0,
      5_000_000,
      CAR_TYRE.quarter,
      'laterite',
      false,
    );
    expect(abused).toBe(1);
    expect(bearingRumble(0.3, 20).gain).toBe(0);
    expect(bearingRumble(0.9, 20).gain).toBeGreaterThan(0.5);
    expect(bearingRumble(0.9, 30).hertz).toBeGreaterThan(
      bearingRumble(0.9, 10).hertz,
    );
    expect(bearingPlay(1)).toBeGreaterThan(bearingPlay(0) * 20);
  });

  it('shakes most near its bouncing speed (about 75 km/h), worse with a bent rim or worn shock absorbers', () => {
    const hop = wheelHopSpeed() * 3.6;
    expect(hop).toBeGreaterThan(60);
    expect(hop).toBeLessThan(90);
    const at = (kmh: number) => wheelShake(0.03, 0, kmh / 3.6);
    expect(at(hop)).toBeGreaterThan(at(40) * 2);
    expect(at(hop)).toBeGreaterThan(at(120));
    expect(wheelShake(0.03, 0, hop / 3.6, true)).toBeGreaterThan(at(hop) * 2);
    expect(wheelShake(0, rimBend(0.03), 60 / 3.6)).toBeGreaterThan(
      wheelShake(0, 0, 60 / 3.6),
    );
  });

  it('the inner front wheel turns more than the outer; full lock turns it in about 10–11 m', () => {
    const left = steerAngles(Math.PI);
    expect(left.inner).toBeGreaterThan(left.outer);
    expect(left.left).toBeGreaterThan(left.right);
    expect(steerAngles(0).radius).toBe(Number.POSITIVE_INFINITY);
    expect(turningCircle()).toBeGreaterThan(9.5);
    expect(turningCircle()).toBeLessThan(12);
    expect(kerbKnock(8)).toBeGreaterThan(0);
    expect(kerbKnock(1)).toBe(0);
  });

  it('each vehicle’s wheel is held its own way: a bus nut needs a pipe on the spanner, a cycle nut a short pull', () => {
    expect(tyreStiffness(CAR_TYRE)).toBeCloseTo(150_000, -3);
    const nuts = Object.values(WHEEL_KINDS).map((kind) => kind.nuts);
    expect(nuts).toEqual([2, 5, 1, 5, 4, 5, 10]);
    expect(crackNut(WHEEL_KINDS.bicycle, false).way).toBe('pull');
    expect(crackNut(WHEEL_KINDS.car, false).way).toBe('pull');
    expect(crackNut(WHEEL_KINDS.car, true).way).toBe('stand');
    expect(crackNut(WHEEL_KINDS.bus, false).way).toBe('pipe');
    expect(crackNut(WHEEL_KINDS.bus, true).way).toBe('cannot');
  });

  it('each wheel shakes most at its own speed, a cycle’s beyond any it reaches; small hubs wear out sooner', () => {
    expect(wheelHopSpeed(WHEEL_KINDS.car) * 3.6).toBeGreaterThan(65);
    expect(wheelHopSpeed(WHEEL_KINDS.car) * 3.6).toBeLessThan(85);
    expect(wheelHopSpeed(WHEEL_KINDS.bicycle) * 3.6).toBeGreaterThan(150);
    expect(wheelHopSpeed(WHEEL_KINDS.bus) * 3.6).toBeGreaterThan(70);
    expect(wheelHopSpeed(WHEEL_KINDS.bus) * 3.6).toBeLessThan(110);
    const worn = (id: keyof typeof WHEEL_KINDS) =>
      bearingWear(
        0,
        10_000_000,
        WHEEL_KINDS[id].tyre.load,
        'tar',
        true,
        WHEEL_KINDS[id],
      );
    expect(worn('bicycle')).toBeGreaterThan(worn('car'));
    expect(worn('car')).toBeGreaterThan(worn('bus'));
  });
});
