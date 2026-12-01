import { describe, expect, it } from 'vitest';
import { AUTO_FIRE_LAYOUT } from './autorickshaw.js';
import { light } from './fire.js';
import {
  downwindFor,
  freshFire,
  partHeat,
  spill,
  stepVehicleFire,
  VEHICLE_FUELS,
  type BurningPart,
  type VehicleFire,
  type VehicleFireWorld,
  type VehicleLayout,
} from './vehicle-fire.js';
import { MK4_FIRE_LAYOUT } from './vehicle/ambassador-fire.js';
import { rainInArea } from './vehicle/cabin.js';

/** The stage's heaviest rain (rain 1 as the fire counts it, mm/h), its strongest wind (m/s). */
const MONSOON = 30;
const GALE = 8;

const world = (over: Partial<VehicleFireWorld> = {}): VehicleFireWorld => ({
  seconds: 0.1,
  air: { wind: 0, rain: 0 },
  tankLitres: 0,
  tapOpen: false,
  exhaust: 30,
  onSide: false,
  scraping: false,
  spark: false,
  water: 0,
  sand: false,
  ...over,
});

/** The fire stepped for `seconds`, and every event it gave. */
function run(
  layout: VehicleLayout,
  start: VehicleFire,
  seconds: number,
  over: Partial<VehicleFireWorld> = {},
  until?: (fire: VehicleFire) => boolean,
) {
  let fire = start;
  const events: string[] = [];
  let t = 0;
  for (; t < seconds; t += 0.1) {
    fire = stepVehicleFire(fire, layout, world(over)).fire;
    events.push(...fire.events);
    if (until?.(fire)) break;
  }
  return { fire, events, t };
}

/** A layout's fire with one part lit. */
function lit(layout: VehicleLayout, part: BurningPart): VehicleFire {
  const fire = freshFire(layout);
  return {
    ...fire,
    parts: {
      ...fire.parts,
      [part]: light(fire.parts[part], VEHICLE_FUELS[part]),
    },
  };
}

/** Only `part` burns: every other part with nothing in it to burn. */
function alone(layout: VehicleLayout, part: BurningPart): VehicleFire {
  const fire = lit(layout, part);
  const parts = { ...fire.parts };
  for (const other of Object.keys(parts) as BurningPart[])
    if (other !== part) parts[other] = { ...parts[other], mass: 0, start: 0 };
  return { ...fire, parts };
}

const burning = (fire: VehicleFire, part: BurningPart) =>
  fire.parts[part].phase === 'growing' || fire.parts[part].phase === 'flaming';

describe('a vehicle fire in the weather', () => {
  it('in no rain and still air burns as before, whatever is sheltered', () => {
    // Exposure, catch areas and where the wind would blow all fall away in dry, still air: the same trace step for step.
    const start = lit(MK4_FIRE_LAYOUT, 'wiring');
    const plain = run(MK4_FIRE_LAYOUT, start, 240);
    const sheltered = run(MK4_FIRE_LAYOUT, start, 240, {
      exposed: { tyres: 0, seats: 0, wiring: 0, oil: 0, tank: 0 },
      air: { wind: 0, rain: 0, downwind: { along: -1, across: 0 } },
    });
    expect(sheltered.fire).toEqual(plain.fire);
    expect(sheltered.events).toEqual(plain.events);
    expect(plain.fire.weather).toBeUndefined();
  });

  it('a monsoon puts out an established tyre fire out in the open within a few minutes; a drizzle barely slows it', () => {
    const tyres = run(MK4_FIRE_LAYOUT, alone(MK4_FIRE_LAYOUT, 'tyres'), 400);
    expect(tyres.fire.parts.tyres.phase).toBe('flaming');
    const downpour = run(
      MK4_FIRE_LAYOUT,
      tyres.fire,
      300,
      { air: { wind: 0, rain: MONSOON } },
      (fire) => !burning(fire, 'tyres'),
    );
    expect(downpour.events).toContain('tyres-rained-out');
    expect(downpour.t).toBeLessThan(180);
    // Left too wet to light again while it rains.
    expect(downpour.fire.parts.tyres.moisture).toBeGreaterThanOrEqual(
      VEHICLE_FUELS.tyres.ignitesBelow,
    );
    const drizzle = run(MK4_FIRE_LAYOUT, tyres.fire, 120, {
      air: { wind: 0, rain: 3 },
    });
    expect(burning(drizzle.fire, 'tyres')).toBe(true);
    // An established fire regrows faster than a drizzle beats it back: the drizzle is not damping it.
    expect(drizzle.fire.weather?.damping).not.toContain('tyres');
    const air = { wind: 0, rain: 0 };
    const dry = run(MK4_FIRE_LAYOUT, tyres.fire, 120);
    expect(partHeat(drizzle.fire, 'tyres', air)).toBeGreaterThan(
      partHeat(dry.fire, 'tyres', air) * 0.85,
    );
  });

  it('does not put out burning petrol: the pool burns on as in the dry, the rain only cooling the tank a little', () => {
    const fire = spill(freshFire(AUTO_FIRE_LAYOUT), 'petrol', 3);
    const pool = alone(AUTO_FIRE_LAYOUT, 'petrol');
    const start: VehicleFire = {
      ...pool,
      parts: {
        ...pool.parts,
        petrol: light(fire.parts.petrol, VEHICLE_FUELS.petrol),
      },
      tank: { ...pool.tank, temp: 90 },
    };
    const dry = run(AUTO_FIRE_LAYOUT, start, 60);
    const wet = run(AUTO_FIRE_LAYOUT, start, 60, {
      air: { wind: 0, rain: MONSOON },
    });
    expect(burning(wet.fire, 'petrol')).toBe(true);
    expect(wet.fire.parts.petrol).toEqual(dry.fire.parts.petrol);
    expect(wet.fire.weather?.liquidInRain).toBe(true);
    expect(wet.events).not.toContain('petrol-rained-out');
    expect(wet.fire.tank.temp).toBeLessThan(dry.fire.tank.temp);
    expect(wet.fire.tank.temp).toBeGreaterThan(dry.fire.tank.temp - 5);
  });

  it('a closed car’s cabin fire is untouched by the rain with its windows shut, slowed a little with them down in a wind', () => {
    const start = alone(MK4_FIRE_LAYOUT, 'seats');
    // The Mark 4's cabin: shut, or with its four windows down (about 0.5 m² open) in a wind driving the rain in.
    const cabin = (open: number) => ({
      cabinAir: Math.min(1, open / 0.5),
      exposed: {
        seats: Math.min(1, rainInArea(open, 4, 0) / 1.5),
      },
    });
    // How long it takes to grow to nearly its full burn.
    const toFlames = (open: number, rain: number) =>
      run(
        MK4_FIRE_LAYOUT,
        start,
        600,
        { ...cabin(open), air: { wind: 4, rain } },
        (fire) => fire.parts.seats.grown >= 0.9,
      ).t;
    expect(toFlames(0, MONSOON)).toBeCloseTo(toFlames(0, 0), 5);
    const open = toFlames(0.5, MONSOON) / toFlames(0.5, 0);
    expect(open).toBeGreaterThan(1.03);
    // Barely: a cabin well alight is no tyre in the open.
    expect(open).toBeLessThan(1.5);
  });

  it('the wind makes it burn faster and spread sooner, downwind', () => {
    const tyres = alone(MK4_FIRE_LAYOUT, 'tyres');
    const still = run(MK4_FIRE_LAYOUT, tyres, 300);
    const windy = run(MK4_FIRE_LAYOUT, tyres, 300, {
      air: { wind: GALE, rain: 0 },
    });
    expect(windy.fire.parts.tyres.mass).toBeLessThan(
      still.fire.parts.tyres.mass - 0.5,
    );
    expect(windy.fire.weather?.fanned).toBe(true);
    // The autorickshaw's spilt petrol at its tail: the wind blowing forward over it takes the fire to the benches and
    // the hood sooner than in still air.
    const pool = spill(freshFire(AUTO_FIRE_LAYOUT), 'petrol', 1.5);
    const start: VehicleFire = {
      ...pool,
      parts: {
        ...pool.parts,
        petrol: light(pool.parts.petrol, VEHICLE_FUELS.petrol),
      },
    };
    const spread = (wind: number) =>
      run(
        AUTO_FIRE_LAYOUT,
        start,
        300,
        {
          air: {
            wind,
            rain: 0,
            downwind: downwindFor(0, { x: 1, z: 0 }),
          },
        },
        (fire) => burning(fire, 'hood') && burning(fire, 'seats'),
      ).t;
    expect(spread(GALE)).toBeLessThan(spread(0) * 0.8);
  });

  it('a strong gust blows out a flame only just lit, not a breeze, nor an established fire', () => {
    const loom = lit(MK4_FIRE_LAYOUT, 'wiring');
    const gust = stepVehicleFire(
      loom,
      MK4_FIRE_LAYOUT,
      world({ air: { wind: GALE, rain: 0 } }),
    ).fire;
    expect(gust.parts.wiring.phase).toBe('unlit');
    expect(gust.events).toContain('wiring-blown-out');
    const breeze = stepVehicleFire(
      loom,
      MK4_FIRE_LAYOUT,
      world({ air: { wind: 3, rain: 0 } }),
    ).fire;
    expect(breeze.parts.wiring.phase).toBe('growing');
    // Lit by a big fire beside it, it is not blown out: the heat on it would light it again at once.
    const beside = run(
      MK4_FIRE_LAYOUT,
      alone(MK4_FIRE_LAYOUT, 'oil'),
      0.1,
    ).fire;
    const heated = stepVehicleFire(
      {
        ...beside,
        parts: {
          ...beside.parts,
          oil: {
            ...beside.parts.oil,
            mass: 2,
            start: 2,
            phase: 'flaming',
            grown: 1,
          },
          wiring: loom.parts.wiring,
        },
      },
      MK4_FIRE_LAYOUT,
      world({ air: { wind: GALE, rain: 0 } }),
    ).fire;
    expect(heated.parts.wiring.phase).toBe('growing');
    const established = run(
      MK4_FIRE_LAYOUT,
      alone(MK4_FIRE_LAYOUT, 'wiring'),
      60,
    ).fire;
    const later = stepVehicleFire(
      established,
      MK4_FIRE_LAYOUT,
      world({ air: { wind: GALE, rain: 0 } }),
    ).fire;
    expect(later.parts.wiring.phase).not.toBe('unlit');
  });
});
