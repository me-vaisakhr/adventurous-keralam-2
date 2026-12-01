import { describe, expect, it } from 'vitest';
import { AMBASSADOR_MK4_WEATHERING as SPEC } from './specs/ambassador-mk4-weathering.js';
import {
  groundDirt,
  newWeathering,
  stepWeathering,
  washWeathering,
  weatheringSummary,
  type VehicleWeathering,
  type WeatherConditions,
} from './weathering.js';

const parked: WeatherConditions = {
  surface: 'tar',
  wetness: 0,
  water: 0,
  speed: 0,
  rain: 0,
  humidity: 0.75,
  wipers: false,
};

/** Runs `seconds` of the same conditions at 60 steps a second. */
function run(
  state: VehicleWeathering,
  at: Partial<WeatherConditions>,
  seconds: number,
): VehicleWeathering {
  const conditions = { ...parked, ...at };
  for (let t = 0; t < seconds; t += 1 / 60)
    stepWeathering(state, conditions, 1 / 60, SPEC);
  return state;
}

describe('weathering', () => {
  it('stays clean on a dry tar road', () => {
    const state = run(newWeathering(), { speed: 15 }, 60);
    expect(weatheringSummary(state).mud).toBe(0);
    expect(weatheringSummary(state).dust).toBeLessThan(0.05);
  });

  it('throws mud through wet mud onto the lower body and wheels first, the rear more than the front, none on the roof', () => {
    const state = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      10,
    );
    const { lower, wheels, rear, front, roof, sides } = state.zones;
    expect(lower.mud).toBeGreaterThan(0.5);
    expect(lower.mud).toBeLessThan(0.7);
    expect(wheels.mud).toBeGreaterThan(lower.mud);
    expect(rear.mud).toBeGreaterThan(sides.mud);
    expect(sides.mud).toBeGreaterThan(front.mud);
    expect(roof.mud).toBe(0);
    expect(state.zones.riders.mud).toBe(0);
    expect(lower.wet).toBeGreaterThan(0.95);
    expect(state.thrown.mud).toBeGreaterThan(0.9);
  });

  it('throws more mud the faster it goes, and a spinning wheel throws it while stuck', () => {
    const slow = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 3 },
      5,
    );
    const fast = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 12 },
      5,
    );
    expect(fast.zones.lower.mud).toBeGreaterThan(slow.zones.lower.mud * 2);
    const stuck = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 0, slip: 6 },
      5,
    );
    expect(stuck.zones.lower.mud).toBeGreaterThan(0.2);
    const still = run(newWeathering(), { surface: 'mud', wetness: 1 }, 5);
    expect(still.zones.lower.mud).toBe(0);
  });

  it('raises red dust on dry laterite, heaviest at the rear and the lower body, a film on the windscreen', () => {
    const state = run(newWeathering(), { surface: 'laterite', speed: 10 }, 60);
    const { rear, lower, front, sides, roof } = state.zones;
    expect(rear.dust).toBeGreaterThan(0.4);
    expect(rear.dust).toBeLessThan(0.6);
    expect(lower.dust).toBeCloseTo(rear.dust, 5);
    expect(sides.dust).toBeLessThan(rear.dust / 2);
    expect(front.dust).toBeLessThan(sides.dust);
    expect(roof.dust).toBeGreaterThan(0);
    expect(state.screenDust).toBeGreaterThan(0.1);
    expect(state.zones.lower.mud).toBe(0);
    expect(state.thrown.dust).toBeGreaterThan(0.5);
  });

  it('wet laterite splashes red mud instead of dust', () => {
    const state = run(
      newWeathering(),
      { surface: 'laterite', wetness: 1, speed: 8 },
      10,
    );
    expect(state.zones.lower.mud).toBeGreaterThan(0.3);
    expect(state.zones.rear.dust).toBe(0);
  });

  it('dries mud over about ten minutes, slower in saturated air', () => {
    const damp = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      5,
    );
    const soaked = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      5,
    );
    run(damp, { humidity: 0.75 }, 600);
    run(soaked, { humidity: 1 }, 600);
    expect(damp.zones.lower.wet).toBeGreaterThan(0.3);
    expect(damp.zones.lower.wet).toBeLessThan(0.6);
    expect(soaked.zones.lower.wet).toBeGreaterThan(damp.zones.lower.wet);
    // Drying does not take the mud off.
    expect(damp.zones.lower.mud).toBeGreaterThan(0.3);
  });

  it('rain turns dust to streaks and washes it, then washes the mud (the roof faster than the sills, heavy rain faster)', () => {
    const dusty = run(newWeathering(), { surface: 'laterite', speed: 10 }, 120);
    const dustBefore = dusty.zones.roof.dust;
    run(dusty, { rain: 1 }, 30);
    expect(dusty.zones.roof.dust).toBeLessThan(dustBefore * 0.7);
    expect(dusty.zones.roof.mud).toBeGreaterThan(0);
    run(dusty, { rain: 1 }, 180);
    expect(dusty.zones.roof.dust).toBeLessThan(0.02);

    const light = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      10,
    );
    const heavy = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      10,
    );
    run(light, { rain: 0.2 }, 300);
    run(heavy, { rain: 1 }, 300);
    expect(heavy.zones.rear.mud).toBeLessThan(light.zones.rear.mud);
    // The sills, tucked under, keep theirs longer than the rear panel.
    expect(heavy.zones.lower.mud / 0.6).toBeGreaterThan(
      heavy.zones.rear.mud / 0.38,
    );
  });

  it('a ford rinses the fresh mud off the lower body and the wheels in seconds, dried mud slower; a shallow puddle splashes', () => {
    const state = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      10,
    );
    const roofless = state.zones.rear.mud;
    run(state, { surface: 'mud', wetness: 1, water: 0.25, speed: 3 }, 10);
    expect(state.zones.lower.mud).toBeLessThan(0.1);
    expect(state.zones.wheels.mud).toBeLessThan(0.1);
    expect(state.zones.rear.mud).toBeCloseTo(roofless, 1);
    expect(state.thrown.water).toBeGreaterThan(0.5);
    const dried = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      10,
    );
    run(dried, { humidity: 0.5 }, 3600);
    run(dried, { surface: 'mud', wetness: 1, water: 0.25, speed: 3 }, 2);
    const fresh = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      10,
    );
    run(fresh, { surface: 'mud', wetness: 1, water: 0.25, speed: 3 }, 2);
    expect(dried.zones.lower.mud).toBeGreaterThan(fresh.zones.lower.mud);
    const puddle = run(
      newWeathering(),
      { surface: 'tar', water: 0.02, speed: 8 },
      5,
    );
    expect(puddle.zones.lower.mud).toBeGreaterThan(0.1);
  });

  it('drops cover the glass in rain (heavy in seconds), more on the windscreen at speed, and dry in about a minute', () => {
    const heavy = run(newWeathering(), { rain: 1 }, 5);
    expect(heavy.drops.screen).toBeGreaterThan(0.9);
    const light = run(newWeathering(), { rain: 0.2 }, 5);
    expect(light.drops.screen).toBeLessThan(heavy.drops.screen);
    const moving = run(newWeathering(), { rain: 0.1, speed: 6 }, 3);
    const stopped = run(newWeathering(), { rain: 0.1 }, 3);
    expect(moving.drops.screen).toBeGreaterThan(stopped.drops.screen);
    expect(moving.drops.rear).toBeLessThan(stopped.drops.rear);
    run(heavy, {}, 60);
    expect(heavy.drops.screen).toBeLessThan(0.1);
    expect(heavy.drops.screen).toBeGreaterThan(0);
  });

  it('wipers clear their arcs of dust only on wet glass', () => {
    const dry = run(newWeathering(), { surface: 'laterite', speed: 10 }, 90);
    const before = dry.wipedDust;
    run(dry, { wipers: true }, 10);
    expect(dry.wipedDust).toBeGreaterThan(before * 0.85);
    run(dry, { wipers: true, rain: 0.3 }, 10);
    expect(dry.wipedDust).toBeLessThan(0.02);
    expect(dry.screenDust).toBeGreaterThan(dry.wipedDust * 5);
  });

  it('a wash leaves it clean and the glass wet; a pane the vehicle lacks takes no drops', () => {
    const state = run(
      newWeathering(),
      { surface: 'mud', wetness: 1, speed: 8 },
      10,
    );
    washWeathering(state, SPEC);
    expect(weatheringSummary(state).mud).toBe(0);
    expect(state.drops.screen).toBeGreaterThanOrEqual(0.6);
    const open = {
      ...SPEC,
      panes: { screen: true, rear: false, sides: false },
    };
    const jeep = newWeathering();
    for (let k = 0; k < 120; k += 1)
      stepWeathering(jeep, { ...parked, rain: 1 }, 1 / 60, open);
    expect(jeep.drops.rear).toBe(0);
    expect(jeep.drops.sides).toBe(0);
  });

  it('knows each ground: wet mud sticky, dry laterite dusty, tar nearly clean, a gravel road dusty', () => {
    expect(groundDirt('mud', 1).muddy).toBe(1);
    expect(groundDirt('laterite', 0).dusty).toBe(1);
    expect(groundDirt('laterite', 0).muddy).toBe(0);
    expect(groundDirt('tar', 0).dusty).toBeLessThan(0.05);
    expect(groundDirt('gravel', 0).dusty).toBeGreaterThan(0.5);
  });
});
