import { describe, expect, it } from 'vitest';
import { DENTS, intactBody, strikeBody, type Impact } from './dents.js';

const knock = (impact: Partial<Impact>): Impact => ({
  speed: 5,
  along: 1.2,
  across: 0,
  height: 0.55,
  end: 'front',
  what: 'wall',
  ...impact,
});

describe('dents and glass', () => {
  it('dents deeper and wider the harder it hits, and not at a touch', () => {
    expect(strikeBody(intactBody(), knock({ speed: 0.5 })).dents).toHaveLength(
      0,
    );
    const soft = strikeBody(intactBody(), knock({ speed: 2 })).dents[0];
    const hard = strikeBody(intactBody(), knock({ speed: 9 })).dents[0];
    expect(hard?.depth ?? 0).toBeGreaterThan((soft?.depth ?? 0) * 3);
    expect(hard?.radius ?? 0).toBeGreaterThan(soft?.radius ?? 0);
    expect(strikeBody(intactBody(), knock({ speed: 40 })).dents[0]?.depth).toBe(
      DENTS.deepest,
    );
    // A person gives: shallower than a wall at the same speed.
    const person = strikeBody(intactBody(), knock({ what: 'person' })).dents[0];
    const wall = strikeBody(intactBody(), knock({})).dents[0];
    expect(person?.depth ?? 1).toBeLessThan(wall?.depth ?? 0);
  });

  it('deepens an old dent knocked again, keeps the newest few', () => {
    const once = strikeBody(intactBody(), knock({}));
    const twice = strikeBody(once, knock({ across: 0.03 }));
    expect(twice.dents).toHaveLength(1);
    expect(twice.dents[0]?.depth ?? 0).toBeGreaterThan(
      once.dents[0]?.depth ?? 0,
    );
    let body = intactBody();
    for (let i = 0; i < 12; i += 1)
      body = strikeBody(
        body,
        knock({ along: -1.2, across: -0.6 + i * 0.4, end: 'rear' }),
      );
    expect(body.dents).toHaveLength(DENTS.most);
  });

  it('cracks the windscreen in a head-on knock, breaks it harder; a person thrown on it high', () => {
    expect(strikeBody(intactBody(), knock({ speed: 3 })).glass.windscreen).toBe(
      'whole',
    );
    const cracked = strikeBody(intactBody(), knock({ speed: 5, across: 0.2 }));
    expect(cracked.glass.windscreen).toBe('cracked');
    expect(cracked.crack.across).toBeCloseTo(0.2);
    expect(strikeBody(intactBody(), knock({ speed: 9 })).glass.windscreen).toBe(
      'broken',
    );
    const person = strikeBody(
      intactBody(),
      knock({ speed: 6, what: 'person' }),
    );
    expect(person.glass.windscreen).toBe('cracked');
    expect(person.crack.up).toBeGreaterThan(cracked.crack.up);
    // Broken stays broken; a softer knock does not mend it.
    const broken = strikeBody(intactBody(), knock({ speed: 9 }));
    expect(strikeBody(broken, knock({ speed: 5 })).glass.windscreen).toBe(
      'broken',
    );
    // A rear knock leaves the windscreen and takes the back window.
    const rear = strikeBody(
      intactBody(),
      knock({ speed: 6, end: 'rear', along: -1.3 }),
    );
    expect(rear.glass.windscreen).toBe('whole');
    expect(rear.glass['rear-window']).toBe('cracked');
  });

  it('breaks the mirror on the side knocked or fallen on', () => {
    const left = strikeBody(
      intactBody(),
      knock({ end: 'sides', across: -0.6, speed: 3 }),
    );
    expect(left.glass['mirror-left']).toBe('broken');
    expect(left.glass['mirror-right']).toBe('whole');
    const fell = strikeBody(intactBody(), {
      speed: 8,
      along: 0,
      across: 0.65,
      height: 1.1,
      end: 'sides',
      what: 'ground',
    });
    expect(fell.glass['mirror-right']).toBe('broken');
    expect(fell.glass.windscreen).toBe('cracked');
    expect(fell.dents[0]?.height).toBeCloseTo(1.1);
  });
});
