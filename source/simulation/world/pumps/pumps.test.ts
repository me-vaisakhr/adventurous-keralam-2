import { describe, expect, it } from 'vitest';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { WORLD } from '../world.js';
import { checkPumps } from './check.js';
import type { PlacedPump } from './compile.js';
import { PUMP_SPECS } from './rules.js';
import {
  botPumpCommand,
  motorSupply,
  newDieselPump,
  newElectricPump,
  nextMode,
  pumpSetFlow,
  pumpSupply,
  stepDieselPump,
  stepElectricPump,
  stepFieldWater,
  type MotorSupply,
} from './state.js';

const world = compileWorld(WORLD);
const pump = (id: string): PlacedPump => {
  const p = world.pumps.find((q) => q.id === id);
  if (!p) throw new Error(`no pump ${id}`);
  return p;
};
const names = (w: CompiledWorld) =>
  [...new Set(checkPumps(w).map((i) => `${i.check} ${i.item}`))].sort();
const withPump = (id: string, change: Partial<PlacedPump>): CompiledWorld => ({
  ...world,
  pumps: world.pumps.map((p) => (p.id === id ? { ...p, ...change } : p)),
});

const LIVE: MotorSupply = { live: true, startVolts: 215, runVolts: 222 };
const CUT: MotorSupply = { live: false, startVolts: 0, runVolts: 0 };
const SAG: MotorSupply = { live: true, startVolts: 176, runVolts: 186 };
const DAY = 86_400;

describe('placing the pump sets', () => {
  it('stands two electric sets and the diesel cart in Vayalkara by their anchors', () => {
    expect(world.pumps.map((p) => [p.id, p.kind, p.place])).toEqual([
      ['pump-loop', 'electric', 'paddy'],
      ['pump-south-canal', 'electric', 'paddy'],
      ['pump-diesel', 'diesel', 'paddy'],
    ]);
    // The loop's pump house between its well and its field, its door wall toward the field (west).
    const loop = pump('pump-loop');
    expect(loop.fx).toBeCloseTo(-1, 6);
    expect(loop.source).toMatchObject({ kind: 'well', id: 'pd-well-pump' });
    expect(loop.outlet.at(-1)?.x).toBeCloseTo(-715, 6);
    // The diesel cart's hose ends a metre inside its field.
    expect(pump('pump-diesel').delivery).toBe('hose');
    expect(pump('pump-diesel').outlet.at(-1)?.z).toBeCloseTo(-361, 1);
  });

  it('passes its own checks, and each fails against a hand-made fault', () => {
    expect(names(world)).toEqual([]);
    expect(names(withPump('pump-loop', { lift: 8 }))).toEqual([
      'pump-dry pump-loop',
    ]);
    expect(names(withPump('pump-diesel', { suction: 9 }))).toEqual([
      'pump-dry pump-diesel',
    ]);
    expect(names(withPump('pump-diesel', { reach: 45 }))).toEqual([
      'pump-outlet pump-diesel',
    ]);
    // Moved onto the paddy loop's carriageway, far from any LT pole: overlap; out in the fields: unpowered.
    expect(names(withPump('pump-loop', { x: -701.8 }))).toContain(
      'pump-overlap pump-loop',
    );
    expect(names(withPump('pump-south-canal', { x: -1200, z: 244 }))).toContain(
      'pump-unpowered pump-south-canal',
    );
  });

  it('reports a set whose source or field names nothing', () => {
    const broken = compileWorld({
      ...WORLD,
      places: WORLD.places.map((p) =>
        p.id === 'paddy'
          ? {
              ...p,
              pumps: [
                {
                  id: 'x',
                  kind: 'electric',
                  source: { well: 'none' },
                  field: 'field-a-0-0',
                },
                {
                  id: 'y',
                  kind: 'diesel',
                  source: { water: 'west-canal', near: { x: -1500, z: 0 } },
                  field: 'none',
                },
              ],
            }
          : p,
      ),
    });
    expect(broken.unpumped.map((u) => [u.id, u.check])).toEqual([
      ['x', 'pump-dry'],
      ['y', 'pump-outlet'],
    ]);
  });
});

describe('the electric set', () => {
  it('starts and stops on its starter; with no supply the button latches nothing', () => {
    expect(nextMode('off', LIVE, 'start')).toBe('running');
    expect(nextMode('running', LIVE, 'stop')).toBe('off');
    expect(nextMode('off', CUT, 'start')).toBe('off');
  });

  it('drops out on a power cut and stays off when the power returns, until started again', () => {
    const tripped = nextMode('running', CUT);
    expect(tripped).toBe('tripped');
    expect(nextMode(tripped, LIVE)).toBe('tripped');
    expect(nextMode(tripped, LIVE, 'start')).toBe('running');
  });

  it('stalls humming on the evening sag, and pulls up when the voltage recovers', () => {
    expect(nextMode('off', SAG, 'start')).toBe('stalled');
    expect(nextMode('stalled', SAG)).toBe('stalled');
    expect(nextMode('stalled', LIVE)).toBe('running');
    expect(nextMode('stalled', CUT)).toBe('tripped');
  });

  it('runs at 07:00 and stalls at 19:30 at the far end of the loop line', () => {
    const supply = pumpSupply(world.power, pump('pump-loop'));
    expect(supply?.feeder.id).toBe('fd-west');
    // A day on which the Vayalkara feeder has no cut at either hour.
    let day = 0;
    while (
      !motorSupply(supply, day * DAY + 7 * 3600).live ||
      !motorSupply(supply, day * DAY + 19.5 * 3600).live
    )
      day += 1;
    expect(
      nextMode('off', motorSupply(supply, day * DAY + 7 * 3600), 'start'),
    ).toBe('running');
    expect(
      nextMode('off', motorSupply(supply, day * DAY + 19.5 * 3600), 'start'),
    ).toBe('stalled');
  });

  it('delivers its rated flow within seconds of starting, and stops in a second or two', () => {
    const p = pump('pump-loop');
    let step = stepElectricPump(p, newElectricPump(p), LIVE, 0.1, 'start');
    for (let t = 0; t < 30; t += 1)
      step = stepElectricPump(p, step.state, LIVE, 0.1);
    expect(step.state.mode).toBe('running');
    expect(step.flow).toBeGreaterThan(4);
    for (let t = 0; t < 40; t += 1)
      step = stepElectricPump(p, step.state, CUT, 0.1);
    expect(step.state.mode).toBe('tripped');
    expect(step.flow).toBe(0);
  });

  it('loses its prime when its well is drawn past the suction limit', () => {
    const p = pump('pump-loop');
    const { well } = newElectricPump(p);
    if (!well) throw new Error('the loop pump draws from a well');
    const low = {
      mode: 'running' as const,
      speed: 1,
      primed: true,
      well: { ...well, depth: 7.5 },
    };
    const step = stepElectricPump(p, low, LIVE, 0.1);
    expect(step.state.primed).toBe(false);
    expect(step.flow).toBe(0);
  });
});

describe('the diesel set, the fields and the bot farmers', () => {
  it('burns its tank down and stops when dry', () => {
    const p = pump('pump-diesel');
    let step = stepDieselPump(p, newDieselPump(), 1, 'start');
    expect(step.state.running).toBe(true);
    for (let h = 0; h < 8; h += 1) step = stepDieselPump(p, step.state, 3600);
    expect(step.state.fuel).toBe(0);
    expect(step.state.running).toBe(false);
    expect(stepDieselPump(p, step.state, 1, 'start').state.running).toBe(false);
    expect(stepDieselPump(p, step.state, 1, { refuel: 5 }).state.fuel).toBe(5);
  });

  it('follows the pump curve: more flow at less head, none past shutoff', () => {
    const spec = PUMP_SPECS.electric;
    expect(pumpSetFlow(spec, 1, spec.ratedHead)).toBeCloseTo(spec.ratedFlow, 6);
    expect(pumpSetFlow(spec, 1, 2)).toBeGreaterThan(spec.ratedFlow);
    expect(pumpSetFlow(spec, 1, spec.shutoffHead)).toBe(0);
  });

  it('fills a field, caps it at its bunds and lets it seep away over a day', () => {
    const area = pump('pump-loop').fieldArea;
    const hour = stepFieldWater(0, 6, area, 3600);
    expect(hour).toBeCloseTo((6 * 3600) / 1000 / area - 0.05 / 24, 6);
    expect(stepFieldWater(0.09, 6, area, 36_000)).toBe(0.1);
    expect(stepFieldWater(0.05, 0, area, DAY)).toBe(0);
  });

  it('starts and stops each set only as its hours come round, never in the monsoon', () => {
    const at = (h: number) => 5 * DAY + h * 3600;
    expect(botPumpCommand('electric', at(6.4), at(6.6), false)).toBe('start');
    expect(botPumpCommand('electric', at(6.6), at(8), false)).toBeUndefined();
    expect(botPumpCommand('electric', at(8.9), at(9.1), false)).toBe('stop');
    expect(botPumpCommand('diesel', at(6.9), at(7.1), true)).toBeUndefined();
  });
});
