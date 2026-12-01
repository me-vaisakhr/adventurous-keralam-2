import { describe, expect, it } from 'vitest';
import type { VehicleDefinition, VehicleTypes } from './definition.js';
import { createVehicleStep } from './pipeline.js';

/** A toy vehicle that records what ran, in order: enough to pin the pipeline's contract. */
interface Toy {
  events: string[];
  ran: string[];
  parts: string;
}
interface ToyTypes extends VehicleTypes {
  vehicle: Toy;
  input: { seats: readonly boolean[]; driver: boolean };
  world: Record<string, never>;
  setup: { driver: boolean; steps: number };
  body: { substeps: number };
}

const IDLE = { seats: [true], driver: false };

function toy(
  overrides: Partial<VehicleDefinition<ToyTypes>> = {},
): VehicleDefinition<ToyTypes> {
  const mark =
    (name: string) =>
    ({ next }: { next: Toy }) => {
      next.ran.push(name);
    };
  return {
    id: 'toy',
    fastSteps: 100,
    maxFrame: 0.1,
    begin: (car) => ({ ...car, events: [], ran: [] }),
    mass: () => 10,
    setup: (_car, input) => ({ driver: input.driver, steps: 0 }),
    body: {
      kind: 'four-wheel',
      run: ({ next, steps }) => {
        next.ran.push('body');
        return { substeps: steps };
      },
    },
    before: { wade: mark('wade'), power: mark('power') },
    after: {
      shake: mark('shake'),
      crash: ({ next }) => {
        next.ran.push('crash');
        next.parts = 'broken';
      },
      fire: ({ next, beforeCrash }) => {
        next.ran.push(`fire saw ${beforeCrash?.parts ?? 'nothing'}`);
      },
      brakes: mark('brakes'),
    },
    hooks: [
      { id: 'late', at: 'end', run: mark('end hook') },
      { id: 'early', at: 'setup', run: mark('setup hook') },
      { id: 'landing', at: 'body', run: mark('body hook') },
    ],
    describe: {
      seats: 1,
      wheels: [],
      tyre: 'car',
      parts: [],
      openings: [],
      panes: [],
    },
    ...overrides,
  };
}

const fresh = (): Toy => ({ events: ['old'], ran: [], parts: 'whole' });

describe('the vehicle pipeline', () => {
  it('runs the hooks and the listed stages in the fixed order, whatever order they are listed in', () => {
    const next = createVehicleStep(toy())(fresh(), IDLE, 1 / 60, {});
    expect(next.ran).toEqual([
      'setup hook',
      'power',
      'wade',
      'body',
      'body hook',
      'brakes',
      'crash',
      'fire saw whole',
      'shake',
      'end hook',
    ]);
    expect(next.events).toEqual([]);
  });

  it('runs no stage the definition does not list', () => {
    const next = createVehicleStep(toy({ before: {}, after: {}, hooks: [] }))(
      fresh(),
      IDLE,
      1 / 60,
      {},
    );
    expect(next.ran).toEqual(['body']);
  });

  it('gives a fire nothing from before the crash when there is no crash stage', () => {
    const definition = toy();
    const after = { ...definition.after };
    delete after.crash;
    const next = createVehicleStep({ ...definition, after, hooks: [] })(
      fresh(),
      IDLE,
      1 / 60,
      {},
    );
    expect(next.ran).toContain('fire saw nothing');
  });

  it('takes the driver from seat 0, not from the input', () => {
    const seen: boolean[] = [];
    const step = createVehicleStep(
      toy({
        setup: (_car, input) => {
          seen.push(input.driver);
          return { driver: input.driver, steps: 0 };
        },
      }),
    );
    step(fresh(), { seats: [true], driver: false }, 1 / 60, {});
    step(fresh(), { seats: [false, true], driver: true }, 1 / 60, {});
    expect(seen).toEqual([true, false]);
  });

  it('clamps a long frame and cuts it into whole substeps', () => {
    const counts: number[] = [];
    const step = createVehicleStep(
      toy({
        hooks: [],
        body: {
          kind: 'four-wheel',
          run: ({ steps, total, dt }) => {
            counts.push(steps);
            expect(dt * steps).toBeCloseTo(total, 12);
            return { substeps: steps };
          },
        },
      }),
    );
    step(fresh(), IDLE, 1 / 60, {});
    step(fresh(), IDLE, 5, {});
    step(fresh(), IDLE, 0, {});
    expect(counts).toEqual([2, 10, 1]);
  });
});
