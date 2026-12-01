import { describe, expect, it } from 'vitest';
import {
  fallEnergy,
  flowering,
  FRUIT,
  fruitFallChance,
  fruiting,
  greenness,
  hibiscusOpen,
  plantainStage,
  riceLodges,
  riceStage,
  fernFronds,
  mossGreen,
} from './growth.js';
import { MID_MONTH } from './sun.js';

const month = (index: number) => MID_MONTH[index] ?? 1;

describe('plant growth', () => {
  it('blossoms mango in January and ripens it in May, out of fruit in September', () => {
    expect(flowering('mango', month(0))).toBe(1);
    expect(fruiting('mango', month(4)).ripe).toBe(1);
    expect(fruiting('mango', month(2)).size).toBeLessThan(1);
    expect(fruiting('mango', month(8)).amount).toBe(0);
  });
  it('browns grass in the dry months and greens it in the monsoon; trees stay green', () => {
    expect(greenness('grass', month(2))).toBeLessThan(0.4);
    expect(greenness('grass', month(6))).toBe(1);
    expect(greenness('grass', month(2), true)).toBe(1);
    expect(greenness('mango', month(2))).toBe(1);
    expect(mossGreen(month(2), true)).toBeLessThan(mossGreen(month(7), true));
    expect(fernFronds(month(2))).toBeLessThan(0.3);
  });
  it('drops ripe mangoes in a gust, and a jackfruit lands far harder', () => {
    expect(fruitFallChance('mango', 10, 1)).toBeGreaterThan(
      fruitFallChance('mango', 2, 1) * 10,
    );
    expect(fruitFallChance('mango', 10, 0)).toBe(0);
    expect(
      fallEnergy(FRUIT.jackfruit.mass, FRUIT.jackfruit.from),
    ).toBeGreaterThan(fallEnergy(FRUIT.mango.mass, FRUIT.mango.from) * 20);
  });
  it('grows plantain and rice through their stages, and lays ripe rice flat in a storm', () => {
    expect(plantainStage(30)).toBe('sucker');
    expect(plantainStage(260)).toBe('bunch');
    expect(riceStage(110)).toBe('ripening');
    expect(riceLodges('ripening', 10, 30)).toBe(true);
    expect(riceLodges('tillering', 10, 30)).toBe(false);
  });
  it('opens hibiscus in the morning and wilts it by evening', () => {
    expect(hibiscusOpen(5)).toBe(0);
    expect(hibiscusOpen(11)).toBe(1);
    expect(hibiscusOpen(18)).toBeLessThan(0.5);
  });
});
