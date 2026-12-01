import { describe, expect, it } from 'vitest';
import { newScooter } from '../../scooter.js';
import { newBullet } from '../../motorcycle.js';
import { BULLET } from '../specs/bullet.js';
import { CHETAK_BODY } from '../specs/chetak.js';
import {
  pickUpTwoWheeler,
  setTwoWheelerStand,
  setTwoWheelerStands,
  twoWheelerStandOf,
  tipTwoWheeler,
  twoWheelerGroundLift,
  twoWheelerLeanFor,
  twoWheelerWater,
} from './two-wheeler.js';
import { riderClutch } from './rider.js';

/** The two-wheeler body's own helpers (its motion is pinned through the Chetak: scooter.test.ts and the trace). */
describe('the two-wheeler body', () => {
  it('goes onto its stand only stopped, and is tipped and picked up only standing still', () => {
    const rolling = { ...newScooter(), standDown: false, speed: 2 };
    expect(setTwoWheelerStand(rolling, true)).toBe(rolling);
    const parked = setTwoWheelerStand({ ...rolling, speed: 0.1 }, true);
    expect(parked.standDown).toBe(true);
    expect(parked.speed).toBe(0);
    expect(tipTwoWheeler(rolling, true)).toBe(rolling);
    const tipped = tipTwoWheeler({ ...rolling, speed: 0 }, true);
    expect(tipped.tipped).toBe(true);
    expect(tipped.lean).toBeGreaterThan(0.5);
    const down = { ...rolling, fallen: true, fallenTo: -1, lean: 0.8 };
    expect(tipTwoWheeler(down, true)).toBe(down);
    const up = pickUpTwoWheeler(down);
    expect(up).toMatchObject({ fallen: false, lean: 0, speed: 0 });
  });

  it('leans into a turn by speed and bars, and stands off the ground as it lies over', () => {
    expect(twoWheelerLeanFor(CHETAK_BODY, 0, 0.3)).toBe(0);
    expect(twoWheelerLeanFor(CHETAK_BODY, 10, 0.05)).toBeGreaterThan(0.3);
    expect(twoWheelerLeanFor(CHETAK_BODY, 10, -0.05)).toBeLessThan(-0.3);
    expect(twoWheelerGroundLift(CHETAK_BODY, 0)).toBe(0);
    expect(
      twoWheelerGroundLift(CHETAK_BODY, CHETAK_BODY.lyingLean),
    ).toBeLessThan(0.02);
    expect(twoWheelerGroundLift(CHETAK_BODY, 1.2)).toBeGreaterThan(0.15);
  });

  it('finds the water under each wheel, the front leading', () => {
    const water = twoWheelerWater(CHETAK_BODY);
    const out = { front: -1, rear: -1 };
    // Heading along +x: the front wheel is half a wheelbase ahead, in the water past x = 0.
    water.under(
      { x: 0, z: 0, heading: 0 },
      { waterAt: (x: number) => (x > 0 ? 0.2 : 0) },
      out,
    );
    expect(out).toEqual({ front: 0.2, rear: 0 });
    water.under({ x: 0, z: 0, heading: 0 }, {}, out);
    expect(out).toEqual({ front: 0, rear: 0 });
    expect(water.order).toEqual(['front', 'rear']);
  });

  it('goes onto its side stand leaning, onto its centre stand only stopped, and up off both', () => {
    const parked = newBullet();
    expect(twoWheelerStandOf(parked)).toBe('centre');
    const side = setTwoWheelerStands(parked, BULLET.sideStand, 'side');
    expect(twoWheelerStandOf(side)).toBe('side');
    expect(side.lean).toBe(BULLET.sideStand.lean);
    const up = setTwoWheelerStands(side, BULLET.sideStand, 'up');
    expect([up.standDown, up.sideStand, up.lean]).toEqual([false, false, 0]);
    const rolling = { ...up, speed: 2 };
    expect(setTwoWheelerStands(rolling, BULLET.sideStand, 'centre')).toBe(
      rolling,
    );
    expect(setTwoWheelerStands(up, BULLET.sideStand, 'up')).toBe(up);
  });

  it('gives the rider’s own clutch lever, or slips the automatic one to pull away and says so once', () => {
    const clutch = riderClutch(800, 1600);
    const bike = { ...newBullet(), engine: 'running' as const };
    const hands = {
      seats: [true],
      driver: true,
      gear: '1' as const,
      manualClutch: true,
      clutch: 0.6,
      throttle: 0.5,
    };
    expect(clutch(bike, hands, 1200, 15.5, 1 / 1200)).toBe(0.6);
    // Nobody on it: nobody pulls it.
    expect(
      clutch(
        bike,
        { ...hands, driver: false, manualClutch: false },
        1200,
        15.5,
        1 / 1200,
      ),
    ).toBe(0);
    const auto = { ...hands, manualClutch: false };
    const slipping = clutch(bike, auto, 1900, 15.5, 1 / 1200);
    expect(slipping).toBeGreaterThan(0);
    expect(slipping).toBeLessThan(1);
    expect(bike.events).toEqual(['auto-clutch:pull-away']);
    clutch(bike, auto, 1900, 15.5, 1 / 1200);
    expect(bike.events).toEqual(['auto-clutch:pull-away']);
  });
});
