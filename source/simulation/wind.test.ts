import { describe, expect, it } from 'vitest';
import {
  BEAUFORT,
  beaufortOf,
  BLOWN,
  blowOut,
  dustRate,
  DUST,
  liftSpeed,
  shelterBehind,
  slideSpeed,
  stepBlown,
  terminalSpeed,
  updraftAt,
  type AirMotion,
  type Blown,
  type BlownState,
} from './wind.js';

const at = (x = 0): BlownState => ({
  x,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  phase: 'resting',
});
const steady = (speed: number, up = 0): AirMotion => ({ x: speed, z: 0, up });
function blow(body: Blown, air: AirMotion, seconds: number) {
  let state = at();
  for (let t = 0; t < seconds; t += 1 / 60)
    state = stepBlown(state, body, air, 0, 1 / 60);
  return state;
}
const force = (name: string) => {
  const found = BEAUFORT.find((item) => item.name === name);
  if (!found) throw new Error(name);
  return found.from;
};

describe('wind on loose things', () => {
  it('names wind speeds on the Beaufort scale', () => {
    expect(beaufortOf(0).name).toBe('Calm');
    expect(beaufortOf(4).name).toBe('Gentle breeze');
    expect(beaufortOf(18).force).toBe(8);
    expect(beaufortOf(60).name).toBe('Storm');
  });
  it('moves light, broad things in a breeze and heavy, small ones only in a storm', () => {
    // Leaves skitter in a light breeze and fly in a moderate one.
    expect(slideSpeed(BLOWN.dryLeaf)).toBeLessThan(force('Gentle breeze'));
    expect(liftSpeed(BLOWN.dryLeaf)).toBeLessThan(force('Moderate breeze'));
    // "Raises dust and loose paper": by a moderate breeze.
    expect(liftSpeed(BLOWN.newspaper)).toBeLessThan(force('Moderate breeze'));
    // A dry frond is dragged in a fresh breeze, lifted only in a storm.
    expect(slideSpeed(BLOWN.dryFrond)).toBeGreaterThan(
      force('Moderate breeze'),
    );
    expect(slideSpeed(BLOWN.dryFrond)).toBeLessThan(force('Strong breeze'));
    expect(liftSpeed(BLOWN.dryFrond)).toBeGreaterThan(force('Gale'));
    // A tile lying on the ground holds through a gale; a laterite block never lifts.
    expect(slideSpeed(BLOWN.clayTile)).toBeGreaterThan(force('Strong gale'));
    expect(liftSpeed(BLOWN.lateriteBlock)).toBe(Infinity);
    expect(slideSpeed(BLOWN.lateriteBlock)).toBeGreaterThan(40);
  });
  it('lets a leaf fall slowly and a tile fast', () => {
    expect(terminalSpeed(BLOWN.dryLeaf)).toBeLessThan(2.5);
    expect(terminalSpeed(BLOWN.clayTile)).toBeGreaterThan(15);
  });
  it('keeps a leaf still below its slide speed, and slides it above', () => {
    const slide = slideSpeed(BLOWN.dryLeaf);
    expect(blow(BLOWN.dryLeaf, steady(slide * 0.9), 2).x).toBe(0);
    const moved = blow(BLOWN.dryLeaf, steady(slide * 1.3), 2);
    expect(moved.x).toBeGreaterThan(0.1);
    expect(moved.y).toBe(0);
  });
  it('lifts a leaf in a gust’s updraft and carries it downwind near the wind’s speed', () => {
    const wind = 6;
    let state = at();
    let highest = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      state = stepBlown(state, BLOWN.dryLeaf, steady(wind, 4), 0, 1 / 60);
      highest = Math.max(highest, state.y);
    }
    // It climbs at the updraft less its own fall speed.
    expect(highest).toBeGreaterThan(
      (4 - terminalSpeed(BLOWN.dryLeaf)) * 3 * 0.8,
    );
    expect(state.vx).toBeGreaterThan(wind * 0.9);
    // When the updraft stops it falls back at about its terminal speed.
    for (let t = 0; t < 1; t += 1 / 60)
      state = stepBlown(state, BLOWN.dryLeaf, steady(wind), 0, 1 / 60);
    expect(-state.vy).toBeCloseTo(terminalSpeed(BLOWN.dryLeaf), 1);
  });
  it('never moves a laterite block, even in a storm with gusts', () => {
    const state = blow(BLOWN.lateriteBlock, steady(30, 7), 3);
    expect(state.x).toBe(0);
    expect(state.phase).toBe('resting');
  });
  it('blows a hanging cloth further out the harder the wind', () => {
    const mundu: Blown = {
      mass: 0.25,
      face: 1.1,
      drag: 1.2,
      lying: 1,
      lift: 0,
      friction: 0,
    };
    expect(blowOut(mundu, 0)).toBe(0);
    expect(blowOut(mundu, 2)).toBeLessThan(blowOut(mundu, 5));
    expect(blowOut(mundu, 5)).toBeGreaterThan(Math.PI / 3);
  });
  it('shelters the lee of a wall, recovering over about ten heights', () => {
    expect(shelterBehind(-1, 1.4)).toBe(1);
    expect(shelterBehind(0.5, 1.4)).toBeLessThan(0.45);
    expect(shelterBehind(14, 1.4)).toBeGreaterThan(0.9);
  });
  it('raises dust only above its threshold, and sharply more after', () => {
    expect(dustRate(DUST.threshold)).toBe(0);
    expect(dustRate(DUST.threshold * 2)).toBeGreaterThan(
      4 * dustRate(DUST.threshold * 1.25),
    );
  });
  it('gives each gust updraft its own smooth swing between −1 and 1', () => {
    const values = Array.from({ length: 200 }, (_, i) => updraftAt(i / 10, 3));
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(-1);
    expect(updraftAt(1, 3)).not.toBe(updraftAt(1, 4));
  });
  it('limits a long frame and ignores a zero one', () => {
    const start = { ...at(), y: 5, phase: 'flying' as const };
    expect(stepBlown(start, BLOWN.clayTile, steady(0), 0, 0)).toEqual(start);
    const state = stepBlown(start, BLOWN.clayTile, steady(0), 0, 5);
    expect(state.y).toBeGreaterThan(4.9);
  });
});
