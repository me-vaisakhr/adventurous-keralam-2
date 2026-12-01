import { describe, expect, it } from 'vitest';
import {
  PLOUGH,
  coverage,
  jobStep,
  markShare,
  newPloughJob,
  nextPass,
  ploughLanes,
  plotReady,
  type PloughJob,
} from './plough.js';

const PLOT = { minX: -3.6, maxX: 3.6, minZ: -11.3, maxZ: -0.7 };

/** Run the share along a step's lanes, marking as it goes. */
function work(job: PloughJob) {
  const step = jobStep(job);
  if (step === 'done') return;
  const lanes = ploughLanes(job.plot, step);
  for (let i = 0; i + 1 < lanes.length; i += 2) {
    const a = lanes[i];
    const b = lanes[i + 1];
    if (!a || !b) continue;
    const heading = Math.atan2(-(b.z - a.z), b.x - a.x);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0; d <= length; d += 0.1)
      markShare(
        job,
        a.x + ((b.x - a.x) * d) / length,
        a.z + ((b.z - a.z) * d) / length,
        heading,
      );
  }
  nextPass(job);
}

describe('ploughing a plot', () => {
  it('lays the lanes back and forth along the plot, across it for the cross pass, a plank apart to level', () => {
    const along = ploughLanes(PLOT, 'plough');
    const first = along[0];
    const second = along[1];
    const third = along[2];
    if (!first || !second || !third) throw new Error('no lanes');
    expect(first.x).toBeCloseTo(second.x);
    expect(third.x - first.x).toBeCloseTo(PLOUGH.lane);
    expect(Math.sign(second.z - first.z)).not.toBe(
      Math.sign((along[3]?.z ?? 0) - third.z),
    );
    expect(first.x).toBeCloseTo(PLOT.minX + PLOUGH.inset);
    const across = ploughLanes(PLOT, 'cross');
    expect(across[0]?.z).toBeCloseTo(across[1]?.z ?? NaN);
    const level = ploughLanes(PLOT, 'level');
    expect((level[2]?.x ?? 0) - (level[0]?.x ?? 0)).toBeCloseTo(PLOUGH.plank);
  });

  it('marks each patch once a pass; three passes, two puddlings, then the plank; ready when levelled', () => {
    const job = newPloughJob(PLOT);
    expect(jobStep(job)).toBe('plough');
    work(job);
    expect(coverage(job, 'ploughed')).toBeGreaterThan(0.6);
    expect(Math.max(...job.ploughed)).toBe(1);
    expect(jobStep(job)).toBe('cross');
    work(job);
    work(job);
    expect(Math.max(...job.ploughed)).toBe(3);
    expect(jobStep(job)).toBe('puddle');
    work(job);
    work(job);
    expect(coverage(job, 'puddled')).toBeGreaterThan(0.6);
    expect(jobStep(job)).toBe('level');
    expect(plotReady(job)).toBe(false);
    work(job);
    expect(jobStep(job)).toBe('done');
    expect(plotReady(job)).toBe(true);
  });

  it('is plain data that saves and loads', () => {
    const job = newPloughJob(PLOT);
    work(job);
    const back = JSON.parse(JSON.stringify(job)) as PloughJob;
    expect(back).toEqual(job);
    expect(coverage(back, 'ploughed')).toBe(coverage(job, 'ploughed'));
  });
});
