import { describe, expect, it } from 'vitest';
import {
  clusterCount,
  crownFullness,
  FRUIT_LIFE,
  fruitAge,
  fruitState,
  frondAt,
  frondFallChance,
  fruitAtAge,
  leafFallChance,
  leafFlush,
} from './fruit-life.js';
import { MID_MONTH } from './sun.js';

const month = (index: number) => MID_MONTH[index] ?? 1;
const places = Array.from({ length: 21 }, (_v, index) => index / 20);

describe('fruit life', () => {
  it('sets mango fruitlets in February, swells them in March, ripens them by May, none in September', () => {
    const feb = places.map((place) => fruitState('mango', month(1), place));
    expect(
      feb.every(
        (fruit) => fruit.phase === 'fruitlet' || fruit.phase === 'growing',
      ),
    ).toBe(true);
    expect(Math.min(...feb.map((fruit) => fruit.size))).toBeLessThan(0.3);
    expect(Math.max(...feb.map((fruit) => fruit.size))).toBeLessThan(0.85);
    const may = places.map((place) => fruitState('mango', month(4), place));
    expect(may.every((fruit) => fruit.ripe === 1)).toBe(true);
    expect(
      places.every(
        (place) => fruitState('mango', month(8), place).phase === 'none',
      ),
    ).toBe(true);
  });
  it('grows along an S-curve from pea-sized to full size', () => {
    const at = (age: number) => fruitState('mango', 5 + age, 0).size;
    expect(at(0)).toBeCloseTo(FRUIT_LIFE.mango.startSize, 2);
    expect(at(20) - at(0)).toBeLessThan(at(40) - at(20));
    expect(at(79)).toBeGreaterThan(0.97);
  });
  it('drops most fruitlets in the first weeks, keeping one or two a cluster', () => {
    expect(clusterCount('mango', 0, 0.5)).toBe(6);
    expect(clusterCount('mango', 60, 0)).toBe(1);
    expect(clusterCount('mango', 60, 0.9)).toBe(2);
  });
  it('hangs big and small jackfruit together in April, ripe ones among them', () => {
    const april = places.map((place) =>
      fruitState('jackfruit', month(3), place),
    );
    const sizes = april.map((fruit) => fruit.size);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeGreaterThan(0.2);
    expect(april.some((fruit) => fruit.ripe > 0.5)).toBe(true);
    expect(fruitAge('jackfruit', month(8), 0.5)).toBeUndefined();
  });
  it('ripens banyan figs twice a year', () => {
    expect(
      places.some((place) => fruitState('banyan', month(2), place).ripe > 0),
    ).toBe(true);
    expect(
      places.some((place) => fruitState('banyan', month(8), place).ripe > 0),
    ).toBe(true);
    expect(
      places.every(
        (place) => fruitState('banyan', month(5), place).phase === 'none',
      ),
    ).toBe(true);
  });
  it('keeps coconut bunches of every age on a palm all year', () => {
    for (const day of [month(0), month(6)]) {
      const states = places.map((place) => fruitState('coconut', day, place));
      expect(states.some((fruit) => fruit.phase === 'fruitlet')).toBe(true);
      expect(states.some((fruit) => fruit.ripe > 0.5)).toBe(true);
    }
  });
});

describe('leaf life', () => {
  it('sheds more in the dry months and far more in a storm', () => {
    const wet = leafFallChance('mango', month(7), 2);
    const dry = leafFallChance('mango', month(1), 2);
    expect(dry).toBeGreaterThan(wet * 2);
    expect(leafFallChance('mango', month(7), 15)).toBeGreaterThan(wet * 5);
  });
  it('thins a banyan in the dry season and fills it again with the flush', () => {
    expect(crownFullness('banyan', month(2))).toBeLessThan(0.8);
    expect(crownFullness('banyan', month(6))).toBe(1);
    expect(crownFullness('mango', month(2))).toBeGreaterThan(0.9);
    expect(leafFlush('mango', month(5))).toBeGreaterThan(0);
  });
});

describe('palm fronds', () => {
  it('rise as a spear, open and arch out, then droop, yellow, dry and hang down', () => {
    const stages = [10, 80, 400, 850, 970, 1050].map((age) => frondAt(age));
    expect(stages.map((frond) => frond.stage)).toEqual([
      'spear',
      'opening',
      'green',
      'drooping',
      'yellowing',
      'dead',
    ]);
    const rises = stages.map((frond) => frond.rise);
    expect(rises).toEqual([...rises].sort((a, b) => a - b));
    expect(stages[0]?.open).toBe(0);
    expect(stages[2]?.open).toBe(1);
    expect(stages[5]?.dry).toBeGreaterThan(0.4);
  });
  it('go in a fresh breeze when dead, a strong wind when dying, and only a gale when green', () => {
    expect(frondFallChance(1050, 3)).toBe(0);
    expect(frondFallChance(1050, 8)).toBeGreaterThan(0);
    expect(frondFallChance(970, 7)).toBe(0);
    expect(frondFallChance(970, 10)).toBeGreaterThan(0);
    expect(frondFallChance(400, 15)).toBe(0);
    expect(frondFallChance(400, 25)).toBeGreaterThan(0);
  });
  it('a coconut sets buttons, is tender at about six months and dry at a year', () => {
    expect(fruitAtAge('coconut', 20).phase).toBe('fruitlet');
    expect(fruitAtAge('coconut', 200).size).toBeGreaterThan(0.95);
    expect(fruitAtAge('coconut', 200).ripe).toBeLessThan(0.2);
    expect(fruitAtAge('coconut', 350).ripe).toBe(1);
    expect(fruitAtAge('coconut', 400).phase).toBe('none');
  });
});
