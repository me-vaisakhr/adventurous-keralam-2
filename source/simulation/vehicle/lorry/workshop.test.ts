import { describe, expect, it } from 'vitest';
import { TATA_1210 } from '../specs/tata-1210.js';
import {
  LORRY_IDLE,
  newLorry,
  stepLorry,
  type Lorry,
  type LorryControls,
  type LorryWorld,
} from './lorry.js';
import { bleedLorry, overhaulLorry } from './workshop.js';

const FLAT: LorryWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const run = (
  start: Lorry,
  controls: Partial<LorryControls>,
  seconds: number,
) => {
  let lorry = start;
  for (let t = 0; t < seconds; t += 1 / 60)
    lorry = stepLorry(lorry, { ...LORRY_IDLE, ...controls }, 1 / 60, FLAT);
  return lorry;
};
const crank = (lorry: Lorry) => run(lorry, { key: 'start' }, 2.5);
/** Started, then its last drop of diesel burnt: it dies and draws air into the injection pump. */
const runDry = () => run({ ...crank(newLorry()), fuel: 0 }, { key: 'on' }, 0.1);

describe('the lorry’s Workshop jobs on its diesel', () => {
  it('run dry it is airlocked: refilled, it only cranks', () => {
    const dry = runDry();
    expect(dry.engine).toBe('stopped');
    expect(dry.airlocked).toBe(true);
    const refilled = crank({ ...dry, fuel: TATA_1210.tank });
    expect(refilled.engine).not.toBe('running');
  });

  it('refilled then bled, a dry engine starts again', () => {
    const bled = bleedLorry({ ...runDry(), fuel: TATA_1210.tank });
    expect(bled.ok).toBe(true);
    expect(bled.lorry.airlocked).toBe(false);
    expect(crank(bled.lorry).engine).toBe('running');
  });

  it('will not bleed it with the tank empty, nor with the engine running', () => {
    expect(bleedLorry(runDry())).toMatchObject({ ok: false });
    expect(bleedLorry(crank(newLorry()))).toMatchObject({ ok: false });
  });

  it('an overhaul frees a seized engine, its wear gone, and it starts', () => {
    const seized: Lorry = { ...newLorry(), engine: 'seized', wear: 0.8 };
    expect(crank(seized).engine).toBe('seized');
    const done = overhaulLorry(seized);
    expect(done.ok).toBe(true);
    expect(done.lorry.engine).toBe('stopped');
    expect(done.lorry.wear).toBe(0);
    expect(crank(done.lorry).engine).toBe('running');
  });

  it('will not overhaul it running', () => {
    expect(overhaulLorry(crank(newLorry()))).toMatchObject({ ok: false });
  });
});
