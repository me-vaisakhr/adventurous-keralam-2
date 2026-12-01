import { describe, expect, it } from 'vitest';
import { burntAway, onFire } from '../vehicle-fire.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
} from './ambassador.js';
import {
  MK4_FIRE,
  MK4_PLACES,
  freshMk4Fire,
  tailpipeHeat,
  spillAtFiller,
  stepMk4Fire,
  type Mk4Fire,
  type Mk4FireSituation,
} from './ambassador-fire.js';
import { wholeMk4Glass } from './ambassador-glass.js';
import { newAmbassadorParts, setFluid, setPart } from './ambassador-parts.js';
import { withPart, type Parts } from './parts.js';
import {
  AMBASSADOR_MK4_CRASH_PARTS,
  type AmbassadorPart,
} from './specs/ambassador-mk4.js';

/** A warm engine idling in the yard, everything sound, 30 L in the tank, nothing switched on. */
const idling = (over: Partial<Mk4FireSituation> = {}): Mk4FireSituation => ({
  seconds: 0.1,
  air: 30,
  wind: 1,
  rain: 0,
  speed: 0,
  turning: true,
  running: true,
  rpm: 750,
  load: 0,
  parts: newAmbassadorParts(),
  oil: 1,
  petrol: 30,
  charge: 31,
  live: { lamps: false, horn: false, wipers: false },
  ...over,
});

/** The fire stepped for `seconds`, its parts, glass, petrol, oil and battery carried from step to step. */
function run(
  seconds: number,
  start: Mk4Fire,
  over: Partial<Mk4FireSituation> = {},
) {
  let fire = start;
  let parts: Parts<AmbassadorPart> = over.parts ?? newAmbassadorParts();
  let petrol = over.petrol ?? 30;
  let oil = over.oil ?? 1;
  let charge = over.charge ?? 31;
  let glass = over.glass ?? wholeMk4Glass();
  let taken = 0;
  let oilLost = 0;
  let tyresBurnt = false;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const step = stepMk4Fire(
      fire,
      idling({ ...over, parts, petrol, oil, charge, glass }),
    );
    fire = step.fire;
    parts = step.parts;
    glass = step.glass;
    petrol = Math.max(0, petrol - step.taken);
    taken += step.taken;
    oil = Math.max(0, oil - step.oilLost / MK4_FIRE.oil.sump);
    oilLost += step.oilLost;
    charge = Math.max(0, charge - step.drawn);
    tyresBurnt ||= step.tyresBurnt;
    events.push(...step.events);
  }
  return {
    fire,
    parts,
    glass,
    petrol,
    oil,
    charge,
    taken,
    oilLost,
    tyresBurnt,
    events,
  };
}

const lit = (events: readonly string[]) =>
  events.find((event) => event.startsWith('fire:'));
const worn = (id: AmbassadorPart, condition: number) =>
  withPart<AmbassadorPart>(newAmbassadorParts(), id, { condition });
const removed = (id: AmbassadorPart) =>
  withPart<AmbassadorPart>(newAmbassadorParts(), id, { fitted: false });
/** After a hard climb: the manifold near red heat, the silencer hot. */
const hard = (fire: Mk4Fire): Mk4Fire => ({
  ...fire,
  manifold: 650,
  silencer: 300,
});

describe('the Mark 4’s exhaust heat', () => {
  it('the manifold heats with the engine’s load and cools once stopped', () => {
    const idle = run(300, freshMk4Fire(30));
    expect(idle.fire.manifold).toBeGreaterThan(220);
    expect(idle.fire.manifold).toBeLessThan(320);
    const flatOut = run(300, idle.fire, { load: 1, rpm: 4200 });
    expect(flatOut.fire.manifold).toBeGreaterThan(600);
    expect(flatOut.fire.silencer).toBeGreaterThan(idle.fire.silencer);
    // The silencer, far down the pipe, never gets as hot as the manifold.
    expect(flatOut.fire.silencer).toBeLessThan(400);
    const stopped = run(900, flatOut.fire, {
      turning: false,
      running: false,
      rpm: 0,
    });
    expect(stopped.fire.manifold).toBeLessThan(150);
  });
});

describe('what does not start a fire', () => {
  it('a hot manifold with nothing spilt on it lights nothing', () => {
    const { fire, events } = run(300, hard(freshMk4Fire(30)), {
      load: 1,
      rpm: 4200,
    });
    expect(lit(events)).toBeUndefined();
    expect(onFire(fire.burning)).toBe(false);
  });

  it('a car boiling over and seizing never catches fire: its coolant is water, and it only steams', () => {
    // No water in it, the radiator holed, revved hard until it boils and seizes.
    let car: Ambassador = setPart(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      'radiator',
      { condition: 0 },
    );
    car = {
      ...car,
      power: { ...car.power, coolant: 90, water: 0.5 },
      fire: hard(car.fire),
    };
    const world: AmbassadorWorld = {
      groundAt: () => 'tar',
      wetness: 0,
      rain: 0,
      air: 30,
      obstacles: [],
    };
    const seen: string[] = [];
    const go = (input: Partial<AmbassadorInput>, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        car = stepAmbassador(car, { ...IDLE_INPUT, ...input }, 1 / 30, world);
        seen.push(...car.events);
      }
    };
    go({ key: 'start' }, 1.5);
    go({ key: 'on', throttle: 0.8 }, 240);
    expect(seen).toContain('boiling');
    expect(seen).toContain('seized');
    expect(lit(seen)).toBeUndefined();
    expect(onFire(car.fire.burning)).toBe(false);
  });

  it('a leaking carburettor does not leak with the engine stopped: its mechanical pump only pumps while the engine turns', () => {
    const { fire, taken } = run(120, hard(freshMk4Fire(30)), {
      parts: worn('carburettor', 0.1),
      turning: false,
      running: false,
      rpm: 0,
    });
    expect(taken).toBe(0);
    expect(fire.manifoldPetrol).toBe(0);
  });

  it('petrol overfilled down the wing is far from the exhaust under the floor on the right: it soaks away unlit, even after a hard run', () => {
    const spilt = spillAtFiller(hard(freshMk4Fire(30)), 3);
    expect(spilt.burning.parts.petrol.mass).toBeGreaterThan(2);
    const { fire, events } = run(600, spilt, { load: 1, rpm: 4200 });
    expect(lit(events)).toBeUndefined();
    expect(fire.burning.parts.petrol.mass).toBeLessThan(
      spilt.burning.parts.petrol.mass,
    );
  });

  it('the overfill lands at the foot of the right rear wing, on the exhaust’s side: within reach of the tailpipe’s vapour, but the pipes are too cool to light it', () => {
    const ground = MK4_PLACES.fillerGround;
    const filler = AMBASSADOR_MK4_CRASH_PARTS.find(
      (part) => part.id === 'fuel-filler',
    );
    expect(filler?.across).toBeGreaterThan(0);
    expect(ground.across).toBeGreaterThan(0.8);
    expect(ground.along).toBeCloseTo(filler?.along ?? 0);
    expect(ground.height).toBeLessThan(0.05);
    // A 5 L pool (about 0.9 m across its radius) reaches the tailpipe's vapour 0.75 m away.
    const toTailpipe = Math.hypot(
      ground.along - MK4_PLACES.tailpipe.along,
      ground.across - MK4_PLACES.tailpipe.across,
    );
    expect(toTailpipe).toBeLessThan(0.9 + MK4_FIRE.vapourReach);
    // Driven flat out for ten minutes, then stopped beside its spill: the pipes stay below petrol's hot-surface
    // ignition, so it soaks away unlit.
    const hot = run(600, freshMk4Fire(30), { load: 1, rpm: 4200 });
    expect(hot.fire.silencer).toBeLessThan(MK4_FIRE.petrolSurface.from);
    expect(tailpipeHeat(hot.fire, 30)).toBeLessThan(
      MK4_FIRE.petrolSurface.from,
    );
    const spilt = run(300, spillAtFiller(hot.fire, 5), {
      turning: false,
      running: false,
      rpm: 0,
    });
    expect(lit(spilt.events)).toBeUndefined();
  });

  it('oil thrown from the open filler only smokes on a manifold at idle heat', () => {
    const { fire, events } = run(240, freshMk4Fire(30), {
      parts: removed('oil-filler-cap'),
    });
    expect(events).toContain('oil-smoking');
    expect(lit(events)).toBeUndefined();
    expect(fire.burning.parts.oil.mass).toBeGreaterThan(0);
  });

  it('a short on a fused circuit blows its fuse and burns nothing', () => {
    const { parts, events, fire } = run(
      30,
      { ...freshMk4Fire(30), short: 'lamps' },
      {
        parts: worn('wiring', 0.1),
        live: { lamps: true, horn: false, wipers: false },
      },
    );
    expect(events).toContain('fuse-blown:lamps');
    expect(parts['fuse-lamps'].fitted).toBe(false);
    expect(lit(events)).toBeUndefined();
    expect(fire.shortHeat).toBe(0);
  });

  it('chafed wiring with the battery out has no current to short', () => {
    const { events } = run(600, freshMk4Fire(30), {
      parts: withPart<AmbassadorPart>(worn('wiring', 0.05), 'battery', {
        fitted: false,
      }),
    });
    expect(events).not.toContain('short');
    expect(lit(events)).toBeUndefined();
  });
});

describe('what does start one', () => {
  it('petrol weeping from the carburettor onto a manifold hot from a hard climb catches; the fire burns the hose and the loom, and the engine dies', () => {
    const { events, parts, fire } = run(240, hard(freshMk4Fire(30)), {
      parts: worn('carburettor', 0.1),
      load: 1,
      rpm: 4200,
    });
    expect(lit(events)).toBe('fire:petrol-leak');
    expect(fire.cause).toBe('petrol-leak');
    expect(fire.litBy).toBe('hot manifold');
    expect(events).toContain('fire-loom');
    expect(
      events.includes('wiring-burnt') || events.includes('fuel-line-burnt'),
    ).toBe(true);
    expect(parts.wiring.condition === 0 || !parts['fuel-line'].fitted).toBe(
      true,
    );
  });

  it('the same weep on an idling manifold only smells of petrol', () => {
    const { events } = run(240, freshMk4Fire(30), {
      parts: worn('carburettor', 0.1),
    });
    expect(events).toContain('petrol-smell');
    expect(lit(events)).toBeUndefined();
  });

  it('a perished fuel line sprays the engine; an arcing plug lead lights it even on a warm manifold', () => {
    const parts = withPart<AmbassadorPart>(
      worn('fuel-line', 0.1),
      'ht-lead-2',
      {
        fitted: false,
      },
    );
    const { events, fire } = run(240, freshMk4Fire(30), { parts });
    expect(lit(events)).toBe('fire:petrol-leak');
    expect(fire.litBy).toBe('HT spark');
  });

  it('oil from an open filler or an overfilled sump lights on a manifold hot under load', () => {
    const cap = run(240, freshMk4Fire(30), {
      parts: removed('oil-filler-cap'),
      load: 0.7,
      rpm: 3200,
    });
    expect(lit(cap.events)).toBe('fire:oil-leak');
    expect(cap.oilLost).toBeGreaterThan(0);
    const overfilled = run(300, freshMk4Fire(30), {
      oil: MK4_FIRE.oil.overfull,
      load: 0.8,
      rpm: 3800,
    });
    expect(lit(overfilled.events)).toBe('fire:oil-leak');
  });

  it('oil alight on an idling engine stays a small flame; worked hard, its flames burn the fuel line over it through', () => {
    const start = { ...freshMk4Fire(30), manifold: 520, silencer: 240 };
    const parts = removed('oil-filler-cap');
    const idle = run(240, start, { parts });
    expect(lit(idle.events)).toBe('fire:oil-leak');
    expect(idle.events).not.toContain('fuel-line-burnt');
    const worked = run(300, start, { parts, load: 1, rpm: 4200 });
    expect(lit(worked.events)).toBe('fire:oil-leak');
    expect(worked.events).toContain('fuel-line-burnt');
  });

  it('the same at the stage’s frame rate: a frame’s drip is tiny, but it adds up', () => {
    let fire = { ...freshMk4Fire(30), manifold: 520, silencer: 240 };
    const parts = withPart<AmbassadorPart>(
      newAmbassadorParts(),
      'oil-filler-cap',
      { fitted: false },
    );
    const events: string[] = [];
    for (let t = 0; t < 120; t += 1 / 60) {
      const step = stepMk4Fire(fire, idling({ seconds: 1 / 60, parts }));
      fire = step.fire;
      events.push(...step.events);
    }
    expect(lit(events)).toBe('fire:oil-leak');
    let wet = freshMk4Fire(30);
    for (let t = 0; t < 2; t += 1 / 60)
      wet = stepMk4Fire(
        wet,
        idling({ seconds: 1 / 60, parts: worn('carburettor', 0.5) }),
      ).fire;
    expect(wet.manifoldPetrol).toBeGreaterThan(0);
  });

  it('chafed wiring on the unfused battery feed shorts, heats the loom and lights it', () => {
    const { events, fire, charge } = run(300, freshMk4Fire(30), {
      parts: worn('wiring', 0.05),
    });
    expect(events).toContain('short');
    expect(lit(events)).toBe('fire:electrical');
    expect(fire.litBy).toBe('short');
    expect(charge).toBeLessThan(31);
  });

  it('a wire in place of the lamps fuse lets a short in the lamps’ wiring burn', () => {
    const start: Mk4Fire = {
      ...freshMk4Fire(30),
      short: 'lamps',
      bridged: { lamps: true, horn: false, wipers: false },
    };
    const { events } = run(120, start, {
      parts: worn('wiring', 0.1),
      live: { lamps: true, horn: false, wipers: false },
    });
    expect(events).not.toContain('fuse-blown:lamps');
    expect(lit(events)).toBe('fire:electrical');
  });

  it('a crash that splits the fuel line and crushes the battery: its sparks light the spilt petrol', () => {
    const { events, fire } = run(20, freshMk4Fire(30), {
      parts: withPart<AmbassadorPart>(removed('fuel-line'), 'battery', {
        condition: 0,
      }),
      broke: { fuelLine: true, tank: false, battery: true },
      turning: false,
      running: false,
      rpm: 0,
    });
    expect(lit(events)).toBe('fire:crash');
    expect(fire.litBy).toBe('sparks');
  });

  it('a crash that splits the tank pours petrol under the boot; the impact’s sparks light it', () => {
    const { events, taken } = run(10, freshMk4Fire(30), {
      parts: worn('fuel-tank', 0),
      broke: { fuelLine: false, tank: true, battery: false },
      turning: false,
      running: false,
      rpm: 0,
    });
    expect(taken).toBeGreaterThan(0);
    expect(lit(events)).toBe('fire:crash');
  });

  it('a match dropped in the overfilled petrol lights it', () => {
    const spilt = spillAtFiller(freshMk4Fire(30), 2);
    const step = stepMk4Fire(spilt, idling({ action: 'match' }));
    expect(lit(step.events)).toBe('fire:petrol-spill');
    expect(step.fire.litBy).toBe('match');
  });
});

describe('once it burns', () => {
  /** A carburettor fire that has taken hold: the hose burnt through, the pump's flare, the loom alight. */
  const burning = () =>
    run(150, hard(freshMk4Fire(30)), {
      parts: worn('carburettor', 0.1),
      load: 1,
      rpm: 4200,
    });

  it('grows from the engine bay into the cabin, takes the tyres and cracks the windscreen, then burns itself out', () => {
    const start = burning();
    expect(onFire(start.fire.burning)).toBe(true);
    expect(start.events).toContain('fire-loom');
    const later = run(900, start.fire, {
      parts: start.parts,
      glass: start.glass,
      turning: false,
      running: false,
      rpm: 0,
    });
    expect(later.events).toContain('fire-cabin');
    // The cabin's heat breaks the side windows out by the heat on each (glass.ts): the front doors' toughened glass,
    // over the burning front bench, shatters out; the windscreen crazes (toughened, held in its rubber).
    expect([...start.events, ...later.events]).toContain('fire-windows-out');
    expect(later.glass['window-front-left'].condition).toBe('shattered');
    expect(later.glass['window-front-right'].condition).toBe('shattered');
    expect(later.glass.windscreen.condition).toBe('crazed');
    expect(later.tyresBurnt).toBe(true);
    expect([...start.events, ...later.events]).toContain('fire-glass-cracked');
    expect(burntAway(later.fire.burning, 'seats')).toBeGreaterThan(0.5);
    const out = run(3600, later.fire, {
      parts: later.parts,
      turning: false,
      running: false,
      rpm: 0,
    });
    expect(out.events).toContain('fire-out');
    expect(onFire(out.fire.burning)).toBe(false);
  });

  it('water puts out the loom and the seats but scatters burning petrol', () => {
    const start = burning();
    const watered = stepMk4Fire(
      start.fire,
      idling({ parts: start.parts, action: 'water' }),
    );
    expect(watered.events).toContain('fire-petrol-spreads');
  });

  it('a fire on the car carries on through the full step: the event is reported, and the engine dies', () => {
    let car: Ambassador = setPart(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      'carburettor',
      { condition: 0.1 },
    );
    car = setFluid(car, 'engine-oil', 1);
    car = {
      ...car,
      power: { ...car.power, coolant: 85 },
      fire: { ...car.fire, manifold: 680, silencer: 300 },
    };
    const world: AmbassadorWorld = {
      groundAt: () => 'tar',
      wetness: 0,
      rain: 0,
      air: 30,
      obstacles: [],
    };
    const seen: string[] = [];
    const go = (input: Partial<AmbassadorInput>, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        car = stepAmbassador(car, { ...IDLE_INPUT, ...input }, 1 / 30, world);
        seen.push(...car.events);
      }
    };
    go({ key: 'start' }, 1.5);
    go({ key: 'on', throttle: 0.6 }, 240);
    expect(lit(seen)).toBe('fire:petrol-leak');
    expect(car.power.phase).not.toBe('running');
  });
});
