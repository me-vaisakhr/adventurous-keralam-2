import { describe, expect, it } from 'vitest';
import {
  BRAIN,
  decide,
  flee,
  socketPoint,
  type BrainContext,
  type BrainPerson,
  type InsectBody,
} from './insect-brain.js';
import { insectHabitat } from './insect-habitat.js';
import { overWater } from './water-bodies.js';

/** A repeatable random source. */
function sequence(seed: number): () => number {
  // Spread small seeds apart, or their first draws are nearly equal.
  let state = Math.imul(seed, 2654435761) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const habitat = insectHabitat();
const firstOf = (kind: 'butterfly' | 'dragonfly') => {
  const spot = habitat.spots.find(
    (each) => each.kind === kind && habitat.near(each, 12, kind).length > 3,
  );
  if (!spot) throw new Error(`No ${kind} spot with neighbours`);
  return { x: spot.x, y: spot.y, z: spot.z };
};

function resting(
  species: InsectBody['species'],
  at: InsectBody['to'],
): InsectBody {
  return {
    id: 'i1',
    species,
    seed: 1,
    state: 'resting',
    from: at,
    to: at,
    start: 0,
    end: 5,
    home: at,
    heading: 0,
    wary: 0,
    scaredUntil: 0,
  };
}

const context = (
  people: BrainPerson[] = [],
  seed = 7,
  clock = 5,
): BrainContext => ({ clock, random: sequence(seed), habitat, people });

describe('insect brain', () => {
  it('sends a butterfly on from one flower to another', () => {
    const at = firstOf('butterfly');
    const next = decide(resting('plain-tiger', at), context());
    expect(next.state).toBe('flying');
    expect(next.from).toEqual(at);
    expect(next.to).not.toEqual(at);
    expect(next.end).toBeGreaterThan(next.start);
    // Arriving, it settles there.
    const settled = decide(next, context([], 3, next.end));
    expect(settled.state).toBe('resting');
    expect(settled.to).toEqual(next.to);
  });

  it('darts a dragonfly out and back to its perch, or moves it on', () => {
    const at = firstOf('dragonfly');
    let darted = false;
    for (let seed = 1; seed < 40 && !darted; seed += 1) {
      const next = decide(resting('ground-skimmer', at), context([], seed));
      if (!next.returning) continue;
      darted = true;
      const back = decide(next, context([], seed, next.end));
      expect(back.state).toBe('flying');
      expect(back.to).toEqual(at);
    }
    expect(darted).toBe(true);
  });

  it('flees 5–15 m, away from the threat, and stays wary', () => {
    const at = firstOf('butterfly');
    const threat = { x: at.x + 1, z: at.z };
    const fled = flee(resting('common-mormon', at), context(), threat);
    expect(fled.state).toBe('fleeing');
    const distance = Math.hypot(fled.to.x - at.x, fled.to.z - at.z);
    expect(distance).toBeGreaterThanOrEqual(BRAIN.flee.min - 1e-9);
    expect(distance).toBeLessThanOrEqual(BRAIN.flee.max + 1e-9);
    expect(fled.scaredUntil).toBeGreaterThan(5);
    expect(fled.wary).toBe(BRAIN.afterFlee);
  });

  it('lands on someone who has stood still long enough', () => {
    const at = firstOf('butterfly');
    const still: BrainPerson = {
      id: 'p1',
      x: at.x + 2,
      z: at.z,
      y: 0,
      facing: 0,
      stillFor: 6,
      posture: 'standing',
      hosting: 0,
    };
    let landed: InsectBody | undefined;
    for (let seed = 1; seed < 200 && !landed; seed += 1) {
      const next = decide(resting('grass-yellow', at), context([still], seed));
      if (next.person === 'p1') landed = next;
    }
    if (!landed) throw new Error('It never chose to land');
    const arrived = decide(landed, context([still], 2, landed.end));
    expect(arrived.state).toBe('on-person');
    expect(arrived.to.y).toBeGreaterThan(1);
  });

  it('never lands on someone who keeps moving', () => {
    const at = firstOf('butterfly');
    const moving: BrainPerson = {
      id: 'p1',
      x: at.x + 2,
      z: at.z,
      y: 0,
      facing: 0,
      stillFor: 0.5,
      posture: 'standing',
      hosting: 0,
    };
    for (let seed = 1; seed < 60; seed += 1)
      expect(
        decide(resting('grass-yellow', at), context([moving], seed)).person,
      ).toBeUndefined();
  });

  it('lands on nobody already hosting two', () => {
    const at = firstOf('butterfly');
    const busy: BrainPerson = {
      id: 'p1',
      x: at.x + 2,
      z: at.z,
      y: 0,
      facing: 0,
      stillFor: 30,
      posture: 'standing',
      hosting: BRAIN.perPerson,
    };
    for (let seed = 1; seed < 200; seed += 1)
      expect(
        decide(resting('grass-yellow', at), context([busy], seed)).person,
      ).toBeUndefined();
  });

  it('veers off if its person moves before it lands', () => {
    const at = firstOf('butterfly');
    const person: BrainPerson = {
      id: 'p1',
      x: at.x + 2,
      z: at.z,
      y: 0,
      facing: 0,
      stillFor: 0,
      posture: 'standing',
      hosting: 0,
    };
    const coming: InsectBody = {
      ...resting('grass-yellow', at),
      state: 'flying',
      person: 'p1',
      socket: 'head',
      to: socketPoint({ ...person, stillFor: 6 }, 'head'),
    };
    expect(decide(coming, context([person])).state).not.toBe('on-person');
  });

  it('never settles over water', () => {
    for (const kind of ['butterfly', 'dragonfly'] as const) {
      let insect = resting(
        kind === 'butterfly' ? 'plain-tiger' : 'pied-paddy-skimmer',
        firstOf(kind),
      );
      for (let step = 0; step < 200; step += 1) {
        insect = decide(insect, context([], step + 1, insect.end));
        if (insect.state === 'resting')
          expect(overWater(insect.to)).toBe(false);
      }
    }
  });

  it('puts the shoulders either side of the head', () => {
    const person: BrainPerson = {
      id: 'p',
      x: 0,
      z: 0,
      y: 0,
      facing: 0,
      stillFor: 5,
      posture: 'standing',
      hosting: 0,
    };
    const left = socketPoint(person, 'shoulder-left');
    const right = socketPoint(person, 'shoulder-right');
    // Facing +x, the left shoulder is towards -z.
    expect(left.z).toBeLessThan(0);
    expect(right.z).toBeGreaterThan(0);
    expect(socketPoint(person, 'head').y).toBeGreaterThan(left.y);
    expect(
      socketPoint({ ...person, posture: 'seated' }, 'head').y,
    ).toBeLessThan(socketPoint(person, 'head').y);
  });
});
