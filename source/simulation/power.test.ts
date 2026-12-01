import { expect, it } from 'vitest';
import {
  consumersFor,
  DEFAULT_BOARD,
  outageInHour,
  supplyOnAt,
  type BoardSettings,
} from './power.js';
import { canUseSwitchboard, teaShop } from './first-locality.js';

const board = (overrides: Partial<BoardSettings> = {}): BoardSettings => ({
  ...DEFAULT_BOARD,
  switches: { light: true, fan: true },
  regulatorStep: 3,
  ...overrides,
});

it('runs a device only when supply, fuse and its own switch all allow it', () => {
  expect(consumersFor(board(), true)).toEqual({ lampLit: true, fanStep: 3 });
  // A switch turned on during a power cut powers nothing.
  expect(consumersFor(board(), false)).toEqual({ lampLit: false, fanStep: 0 });
  expect(consumersFor(board({ fuseFitted: false }), true)).toEqual({
    lampLit: false,
    fanStep: 0,
  });
  expect(
    consumersFor(board({ switches: { light: false, fan: true } }), true),
  ).toEqual({ lampLit: false, fanStep: 3 });
  // The regulator at zero stops the fan even with its switch on.
  expect(consumersFor(board({ regulatorStep: 0 }), true).fanStep).toBe(0);
  expect(consumersFor(DEFAULT_BOARD, true)).toEqual({
    lampLit: false,
    fanStep: 0,
  });
});

it('schedules occasional outages that every observer agrees on', () => {
  const seed = 1980;
  const outages = Array.from({ length: 400 }, (_, hour) =>
    outageInHour(hour, seed),
  ).filter((outage) => outage !== undefined);
  // Roughly 12% of hours, each 10–45 game minutes long.
  expect(outages.length).toBeGreaterThan(25);
  expect(outages.length).toBeLessThan(75);
  for (const outage of outages) {
    expect(outage.end - outage.start).toBeGreaterThanOrEqual(600);
    expect(outage.end - outage.start).toBeLessThan(45 * 60);
  }
  const first = outages[0];
  if (!first) throw new Error('No outage scheduled');
  expect(supplyOnAt(first.start, seed)).toBe(false);
  expect(supplyOnAt(first.end - 1, seed)).toBe(false);
  // Supply is back once the outage ends, unless another begins at once.
  const next = outageInHour(Math.floor(first.end / 3600), seed);
  if (!next || next.start > first.end)
    expect(supplyOnAt(first.end, seed)).toBe(true);
  expect(outageInHour(7, seed)).toEqual(outageInHour(7, seed));
  expect(supplyOnAt(Number.NaN, seed)).toBe(true);
});

it('reaches the switchboard only from inside the shop, in front of it', () => {
  const stand = teaShop.fixtures.switchboardStand;
  expect(canUseSwitchboard(stand)).toBe(true);
  expect(canUseSwitchboard({ x: stand.x, z: stand.z + 1 })).toBe(false);
  // Behind the rear wall, in the storeroom lane, the wall is in the way.
  expect(canUseSwitchboard({ x: stand.x, z: -3.7 })).toBe(false);
});
