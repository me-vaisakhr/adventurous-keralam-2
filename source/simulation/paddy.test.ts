import { describe, expect, it } from 'vitest';
import {
  bundSlipChance,
  DRY_PLOT,
  KEEP,
  paddyStageOn,
  plotLook,
  stepPlot,
  wadeDepth,
  wadeSpeed,
  weirFlow,
  type Plot,
  type PlotInputs,
} from './paddy.js';

const FIELD = { area: 70, edge: 10, inflow: 0, crop: true, keep: KEEP.growing };
const hours = (
  start: Plot,
  inputs: Partial<PlotInputs> & Pick<PlotInputs, 'rain' | 'notch'>,
  count: number,
) => {
  let plot = start;
  let spilt = 0;
  for (let hour = 0; hour < count; hour += 1) {
    const step = stepPlot(plot, { ...FIELD, ...inputs }, 1);
    plot = step.plot;
    spilt += (step.spill.notch + step.spill.over + step.spill.breach) * 3600;
  }
  return { plot, spilt };
};
const WET: Plot = { water: 0.05, soaked: 1, breach: 0 };

describe('paddy', () => {
  it('spills more over a weir the deeper the water over it', () => {
    expect(weirFlow(1, 0)).toBe(0);
    expect(weirFlow(1, 0.04)).toBeGreaterThan(weirFlow(1, 0.02) * 2);
  });
  it('keeps the water near the notch level in heavy rain, spilling the rest', () => {
    const { plot, spilt } = hours(WET, { rain: 30, notch: true }, 12);
    expect(plot.water).toBeGreaterThan(KEEP.growing);
    expect(plot.water).toBeLessThan(KEEP.growing + 0.05);
    expect(spilt).toBeGreaterThan(20);
    expect(plot.breach).toBe(0);
  });
  it('brims with the notch closed, overtops the bund and washes a breach that drains it', () => {
    const { plot } = hours(WET, { rain: 30, notch: false }, 16);
    expect(plot.breach).toBeGreaterThan(0.3);
    expect(plot.water).toBeLessThan(0.05);
  });
  it('dries in the sun from flooded to mud to cracked clay', () => {
    const looks = new Set<string>();
    let plot = WET;
    for (let day = 0; day < 25; day += 1) {
      plot = stepPlot(
        plot,
        { ...FIELD, rain: 0, notch: true, drying: 0.1 },
        24,
      ).plot;
      looks.add(plotLook(plot));
    }
    expect([...looks]).toEqual(expect.arrayContaining(['mud', 'cracked']));
  });
  it('fills a dry plot from the canal after first wetting the cracked clay', () => {
    const first = stepPlot(
      DRY_PLOT,
      {
        ...FIELD,
        rain: 0,
        inflow: 0.002,
        notch: true,
        keep: KEEP.flooded,
        crop: false,
      },
      0.25,
    ).plot;
    expect(first.soaked).toBeGreaterThan(DRY_PLOT.soaked);
    const later = hours(
      DRY_PLOT,
      { rain: 0, inflow: 0.002, notch: true, keep: KEEP.flooded, crop: false },
      8,
    ).plot;
    expect(later.water).toBeGreaterThan(KEEP.flooded);
  });
  it('slows a wader in mud and sinks the foot, but not on cracked clay', () => {
    expect(wadeSpeed(WET)).toBeLessThan(wadeSpeed(DRY_PLOT));
    expect(wadeDepth(WET)).toBeGreaterThan(0.15);
    expect(wadeDepth(DRY_PLOT)).toBeLessThan(0.01);
    expect(bundSlipChance(true, true, 1)).toBeGreaterThan(
      bundSlipChance(false, true, 1),
    );
    expect(bundSlipChance(true, false, 1)).toBe(0);
  });
  it('follows the three crops of the year', () => {
    expect(paddyStageOn(170).crop).toMatch(/Virippu/);
    expect(paddyStageOn(300).crop).toMatch(/Mundakan/);
    expect(paddyStageOn(60).crop).toMatch(/Puncha/);
  });
});
