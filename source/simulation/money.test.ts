import { describe, expect, it } from 'vitest';
import {
  COINS,
  coinBounce,
  coinRing,
  coinsFor,
  noteBlowsAt,
  noteFall,
  noteMass,
  spinDownTime,
  spinTilt,
  wobbleRate,
} from './money.js';

describe('money', () => {
  it('weighs a rupee note half a gram; a light breeze slides it, a coin on it holds it', () => {
    expect(noteMass('rupee-1') * 1000).toBeCloseTo(0.52, 1);
    const bare = noteBlowsAt('rupee-1');
    expect(bare).toBeGreaterThan(0.8);
    expect(bare).toBeLessThan(2.5);
    expect(noteBlowsAt('rupee-1', COINS['rupee-1'].mass)).toBeGreaterThan(
      bare * 3,
    );
    // A glass on it: no village wind moves it.
    expect(noteBlowsAt('rupee-1', 0.2)).toBeGreaterThan(20);
    // Wet, it sticks flat.
    expect(noteBlowsAt('rupee-1', 0, 1)).toBeGreaterThan(bare * 2.5);
  });

  it('falls fluttering at about a metre a second', () => {
    expect(noteFall('rupee-1')).toBeGreaterThan(0.6);
    expect(noteFall('rupee-1')).toBeLessThan(1.4);
  });

  it('bounces off stone, dies on mud', () => {
    expect(coinBounce(1, 'stone')).toBeGreaterThan(coinBounce(1, 'wood'));
    expect(coinBounce(1, 'mud')).toBeLessThan(0.3);
  });

  it('spins down faster and faster for a few seconds, then lies flat', () => {
    const total = spinDownTime('rupee-1', 0.35);
    expect(total).toBeGreaterThan(1.5);
    expect(total).toBeLessThan(6);
    const early = spinTilt('rupee-1', 0.35, total * 0.2);
    const late = spinTilt('rupee-1', 0.35, total * 0.95);
    expect(late).toBeLessThan(early);
    expect(wobbleRate('rupee-1', late)).toBeGreaterThan(
      wobbleRate('rupee-1', early) * 1.5,
    );
    expect(spinTilt('rupee-1', 0.35, total + 0.1)).toBe(0);
  });

  it('a rupee rings, an aluminium ten paise clinks; change comes in the fewest coins', () => {
    expect(coinRing('rupee-1').rings).toBe(true);
    expect(coinRing('paise-10').rings).toBe(false);
    expect(coinRing('rupee-1').hertz).toBeGreaterThan(3000);
    expect(coinsFor(30)).toEqual(['paise-25', 'paise-5']);
    expect(coinsFor(70)).toEqual(['paise-50', 'paise-20']);
  });
});
