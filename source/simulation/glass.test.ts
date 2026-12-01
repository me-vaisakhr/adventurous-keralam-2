import { describe, expect, it } from 'vitest';
import { crashRandom, type Collision } from './crash.js';
import {
  GLASS,
  conditionsOf,
  crashRack,
  endCrush,
  glassEffects,
  glassWords,
  headEnergy,
  heatGlass,
  paneSpot,
  rackGlass,
  setGlass,
  strikeGlass,
  thresholdFor,
  wholePane,
  type GlassBlow,
  type GlassPaneSpec,
} from './glass.js';

/** Strength spread off: every pane exactly at its kind's figures. */
const even = () => 0.5;
const blunt = (energy: number): GlassBlow => ({
  energy,
  sharp: 0,
  at: { u: 0.4, v: 0.6 },
  from: 'outside',
});
const stone = (energy: number): GlassBlow => ({ ...blunt(energy), sharp: 1 });

describe('glass thresholds', () => {
  it('needs far less energy from a sharp point than a blunt body, geometrically between', () => {
    const t = GLASS.toughened.shatter;
    expect(thresholdFor(t, 0)).toBe(t.blunt);
    expect(thresholdFor(t, 1)).toBeCloseTo(t.sharp);
    const half = thresholdFor(t, 0.5);
    expect(half).toBeCloseTo(Math.sqrt(t.blunt * t.sharp));
  });

  it('a head at walking pace stars laminated, but a toughened pane takes a head at about 5 m/s', () => {
    expect(headEnergy(3)).toBeGreaterThanOrEqual(
      GLASS.laminated.crack.blunt - 3,
    );
    expect(headEnergy(5.3)).toBeGreaterThanOrEqual(
      GLASS.toughened.shatter.blunt,
    );
    expect(headEnergy(4.5)).toBeLessThan(GLASS.toughened.shatter.blunt);
  });
});

describe('laminated', () => {
  it('chips from a small stone, bullseyes from a head, webs from a heavy blow, and always stays in its frame', () => {
    const pane = wholePane('laminated');
    const chipped = strikeGlass(pane, stone(1), true, even);
    expect(chipped.condition).toBe('chipped');
    expect(chipped.pattern).toBe('chip');
    const head = strikeGlass(pane, blunt(headEnergy(4)), true, even);
    expect(head.condition).toBe('cracked');
    expect(head.pattern).toBe('bullseye');
    expect(head.at).toEqual({ u: 0.4, v: 0.6 });
    expect(head.severity).toBeGreaterThan(0.2);
    expect(head.severity).toBeLessThan(0.9);
    const web = strikeGlass(pane, blunt(400), true, even);
    expect(web.condition).toBe('cracked');
    expect(web.pattern).toBe('spider');
    // It never falls out, even webbed: see-through falls, a little air at the sagging edge.
    expect(glassEffects(web).seeThrough).toBeLessThan(0.5);
    expect(glassEffects(web).open).toBeLessThan(0.1);
    expect(glassEffects(head).open).toBe(0);
    expect(conditionsOf('laminated')).not.toContain('shattered');
  });

  it('cracks in from the edge when its frame twists a centimetre, and webs at several', () => {
    const pane = wholePane('laminated');
    expect(rackGlass(pane, 0.005, true, { u: 0.5, v: 0 }, even).condition).toBe(
      'intact',
    );
    const edge = rackGlass(pane, 0.012, true, { u: 0.5, v: 0 }, even);
    expect(edge.condition).toBe('cracked');
    expect(edge.pattern).toBe('edge');
    expect(rackGlass(pane, 0.08, true, { u: 0.5, v: 0 }, even).pattern).toBe(
      'spider',
    );
  });
});

describe('toughened', () => {
  it('takes a hard blunt knock whole, then shatters the whole pane at once; a door glass falls out, a windscreen crazes in its rubber', () => {
    const pane = wholePane('toughened');
    expect(strikeGlass(pane, blunt(50), false, even).condition).toBe('intact');
    const door = strikeGlass(pane, blunt(80), false, even);
    expect(door.condition).toBe('shattered');
    expect(glassEffects(door).spill).toBe('crumbs');
    expect(glassEffects(door).open).toBe(1);
    const screen = strikeGlass(pane, blunt(80), true, even);
    expect(screen.condition).toBe('crazed');
    expect(screen.pattern).toBe('craze');
    expect(glassEffects(screen).seeThrough).toBeLessThan(0.1);
    expect(glassEffects(screen).open).toBe(0);
    expect(glassEffects(screen).winds).toBe(false);
    // A crazed screen hanging in its rubber falls in at a small knock.
    expect(strikeGlass(screen, blunt(3), true, even).condition).toBe(
      'shattered',
    );
  });

  it('a sharp stone of a few joules shatters it where a blunt one would not even chip it', () => {
    const pane = wholePane('toughened');
    expect(strikeGlass(pane, blunt(5), false, even).condition).toBe('intact');
    expect(strikeGlass(pane, stone(5), false, even).condition).toBe(
      'shattered',
    );
    expect(strikeGlass(pane, stone(0.5), false, even).condition).toBe(
      'chipped',
    );
  });

  it('shatters out whole when its frame twists past about a centimetre', () => {
    const pane = wholePane('toughened');
    expect(rackGlass(pane, 0.008, false, { u: 0, v: 0 }, even).condition).toBe(
      'intact',
    );
    expect(rackGlass(pane, 0.015, false, { u: 0, v: 0 }, even).condition).toBe(
      'shattered',
    );
    expect(conditionsOf('toughened')).not.toContain('cracked');
  });

  it('breaks in a fire’s heat: shattered out of a door, crazed in a windscreen; water on hot glass shocks it sooner', () => {
    let door = wholePane('toughened');
    for (let t = 0; t < 120; t += 1) door = heatGlass(door, 30, 1, false);
    expect(door.condition).toBe('shattered');
    let screen = wholePane('toughened');
    for (let t = 0; t < 120; t += 1) screen = heatGlass(screen, 30, 1, true);
    expect(screen.condition).toBe('crazed');
    // Warm but well short of its limit, unbroken; a bucket of water on it then breaks it.
    let warm = wholePane('toughened');
    for (let t = 0; t < 120; t += 1) warm = heatGlass(warm, 15, 1, false);
    expect(warm.condition).toBe('intact');
    expect(heatGlass(warm, 15, 0.1, false, true).condition).toBe('shattered');
    // Out of the heat it cools.
    const cooled = heatGlass(warm, 0, 120, false);
    expect(cooled.heat).toBeLessThan(warm.heat * 0.1);
  });
});

describe('annealed, lenses and mirrors', () => {
  it('annealed cracks at a cricket ball’s knock and breaks into shards that cut', () => {
    const pane = wholePane('annealed');
    const cracked = strikeGlass(pane, blunt(5), false, even);
    expect(cracked.condition).toBe('cracked');
    const broken = strikeGlass(pane, blunt(20), false, even);
    expect(broken.condition).toBe('shattered');
    expect(glassEffects(broken).spill).toBe('shards');
    expect(glassEffects(broken).cuts).toBe(true);
    expect(glassEffects(wholePane('toughened')).cuts).toBe(false);
    // Heat cracks it at a far lower heat than toughened glass.
    let window = wholePane('annealed');
    for (let t = 0; t < 120; t += 1) window = heatGlass(window, 8, 1, false);
    expect(window.condition).toBe('cracked');
    expect(window.pattern).toBe('heat');
  });

  it('a lens cracks, then breaks into chunks; a mirror cracks and, broken, keeps its slivers on the backing (no opening)', () => {
    const lens = wholePane('pressed');
    expect(strikeGlass(lens, blunt(10), true, even).condition).toBe('cracked');
    const smashed = strikeGlass(lens, blunt(30), true, even);
    expect(glassEffects(smashed).spill).toBe('chunks');
    const mirror = wholePane('mirror');
    expect(strikeGlass(mirror, blunt(6), true, even).condition).toBe('cracked');
    const broken = strikeGlass(mirror, blunt(20), true, even);
    expect(broken.condition).toBe('shattered');
    expect(glassEffects(broken).open).toBe(0);
    expect(glassEffects(broken).spill).toBe('slivers');
  });
});

describe('a crash on a pane', () => {
  const door: GlassPaneSpec = {
    kind: 'toughened',
    along: 0.1,
    across: 0.67,
    height: 1.24,
    width: 0.7,
    tall: 0.42,
    facing: { along: 0, across: 1, up: 0 },
    holds: false,
    frames: [{ end: 'front', from: 0.4, share: 0.15 }],
    local: 0.25,
  };
  const sideHit: Collision = {
    speed: 8,
    along: 0.1,
    across: 0.8,
    height: 0.6,
    into: { along: 0, across: -1 },
    with: 'vehicle',
    width: 1.5,
    tall: true,
  };

  it('puts the crush on the end or side struck', () => {
    expect(endCrush({ into: { along: -1, across: 0 } }, 0.3).front).toBeCloseTo(
      0.3,
    );
    expect(endCrush({ into: { along: 0, across: -1 } }, 0.3).right).toBeCloseTo(
      0.3,
    );
    expect(endCrush({ into: { along: 0, across: -1 } }, 0.3).left).toBe(0);
  });

  it('a side hit racks that side’s door glass past breaking, and not the other side’s', () => {
    const rack = crashRack(door, sideHit, 4.4, 0.35);
    expect(rack).toBeGreaterThan(GLASS.toughened.rack);
    const far = crashRack({ ...door, across: -0.67 }, sideHit, 4.4, 0.35);
    expect(far).toBeLessThan(GLASS.toughened.rack);
  });

  it('a low bump twists nothing', () => {
    const bump: Collision = {
      ...sideHit,
      along: 2.2,
      across: 0,
      into: { along: -1, across: 0 },
      with: 'wall',
      width: 3,
    };
    expect(crashRack(door, bump, 1.5, 0.05)).toBe(0);
  });

  it('places a point of the vehicle on the pane, as seen from outside', () => {
    const screen: GlassPaneSpec = {
      ...door,
      along: 0.67,
      across: 0,
      height: 1.26,
      width: 1.29,
      tall: 0.47,
      facing: { along: 0.83, across: 0, up: 0.55 },
    };
    // The driver sits on the right: seen from in front, that is the pane's left.
    expect(
      paneSpot(screen, { along: 0.67, across: 0.35, height: 1.26 }).u,
    ).toBeLessThan(0.5);
    expect(
      paneSpot(screen, { along: 0.67, across: 0, height: 1.4 }).v,
    ).toBeGreaterThan(0.5);
  });
});

describe('the Workshop', () => {
  it('sets a pane to a state its kind can be in, taking others to the nearest, and replaces it whole', () => {
    const toughened = wholePane('toughened', 3);
    expect(setGlass(toughened, 'cracked').condition).toBe('crazed');
    expect(setGlass(wholePane('laminated'), 'crazed').condition).toBe(
      'cracked',
    );
    expect(setGlass(wholePane('laminated'), 'shattered').condition).toBe(
      'cracked',
    );
    const out = setGlass(toughened, 'shattered');
    expect(glassWords(out)).toBe('out');
    const back = setGlass(out, 'intact');
    expect(back).toEqual({ ...wholePane('toughened', 3) });
    expect(glassWords(setGlass(wholePane('laminated'), 'cracked'))).toBe(
      'cracked (bullseye)',
    );
    expect(glassWords(setGlass(toughened, 'missing'))).toBe('removed');
  });

  it('never makes a pane better by a blow', () => {
    const random = crashRandom(7);
    let pane = strikeGlass(wholePane('laminated'), blunt(400), true, random);
    pane = strikeGlass(pane, stone(1), true, random);
    expect(pane.pattern).toBe('spider');
  });
});
