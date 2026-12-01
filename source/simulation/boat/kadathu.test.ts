import { describe, expect, it } from 'vitest';
import {
  arrive,
  call,
  fareOf,
  KADATHU,
  newKadathu,
  stepKadathu,
  stepped,
} from './kadathu.js';
import { CARGO } from './cargo.js';

const roomy = () => 0.4;
const t = (id: string, to: 0 | 1 = 1) => ({ id, mass: 55, to });

describe('kadathu', () => {
  it('boards one at a time, in queue order, waiting for each', () => {
    const s = newKadathu(0);
    arrive(s, 0, t('a'));
    arrive(s, 0, t('b'));
    stepKadathu(s, 0.1, 0, roomy);
    expect(s.stepping).toBe('a');
    stepKadathu(s, 5, 0, roomy);
    expect(s.stepping).toBe('a');
    stepped(s, 'a');
    stepKadathu(s, 0.1, 0, roomy);
    expect(s.stepping).toBe('b');
    expect(s.aboard.map((p) => p.id)).toEqual(['a']);
  });

  it('crosses after the wait, lands them one by one, and they pay', () => {
    const s = newKadathu(0);
    arrive(s, 0, t('a'));
    arrive(s, 0, { id: 'c', mass: 55, to: 1, cargo: CARGO.goat });
    stepKadathu(s, 0.1, 0, roomy);
    stepped(s, 'a');
    stepKadathu(s, 0.1, 0, roomy);
    stepped(s, 'c');
    stepKadathu(s, KADATHU.maxWait + 1, 0, roomy);
    expect(s.phase).toBe('crossing');
    expect(s.side).toBe(1);
    stepKadathu(s, 30, undefined, roomy);
    expect(s.phase).toBe('crossing');
    stepKadathu(s, 0.1, 1, roomy);
    expect(s.stepping).toBe('a');
    stepped(s, 'a');
    stepKadathu(s, 0.1, 1, roomy);
    stepped(s, 'c');
    expect(s.takings).toBe(2 * KADATHU.fare + CARGO.goat.fare);
    expect(s.aboard).toHaveLength(0);
  });

  it('leaves at once when full', () => {
    const s = newKadathu(0);
    for (let i = 0; i <= KADATHU.seats; i += 1) arrive(s, 0, t(`p${i}`));
    for (let i = 0; i < KADATHU.seats; i += 1) {
      stepKadathu(s, 0.1, 0, roomy);
      stepped(s, `p${i}`);
    }
    stepKadathu(s, 0.1, 0, roomy);
    expect(s.phase).toBe('crossing');
    expect(s.queues[0].map((p) => p.id)).toEqual([`p${KADATHU.seats}`]);
  });

  it('comes over empty when called from the far kadavu, and stays put with nobody anywhere', () => {
    const idle = newKadathu(0);
    stepKadathu(idle, 600, 0, roomy);
    expect(idle.phase).not.toBe('crossing');
    const s = newKadathu(0);
    call(s, 1);
    stepKadathu(s, 0.1, 0, roomy);
    expect(s.phase).toBe('crossing');
    expect(s.side).toBe(1);
    stepKadathu(s, 0.1, 1, roomy);
    expect(s.calls[1]).toBe(false);
  });

  it('refuses one who would bring the boat too low', () => {
    const s = newKadathu(0);
    const sacks = { ...CARGO.riceSack, mass: 2000 };
    arrive(s, 0, { id: 'heavy', mass: 55, to: 1, cargo: sacks });
    arrive(s, 0, t('light'));
    stepKadathu(s, 0.1, 0, (extra) => (extra > 1000 ? 0.05 : 0.4));
    expect(s.refused).toEqual(['heavy']);
    expect(s.stepping).toBe('light');
    expect(fareOf(t('x'))).toBe(KADATHU.fare);
  });
});
