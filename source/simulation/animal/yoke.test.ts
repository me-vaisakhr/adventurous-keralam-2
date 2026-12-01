import { describe, expect, it } from 'vitest';
import {
  RUMINANT,
  newRuminant,
  ruminantLook,
  stepRuminant,
  type Ruminant,
} from './ruminant.js';
import {
  TEAM,
  command,
  newTeam,
  oxUnderYoke,
  setPath,
  stepTeam,
  type Implement,
  type Team,
} from './yoke.js';
import { yard } from './ox.test.js';

function pair(implement: Implement = 'plough', seed = 3) {
  const near = newRuminant(
    'near',
    11,
    ruminantLook('cow', 11, { breed: 'kasaragod', role: 'ox', size: 1.2 }),
    { x: 0, z: 0 },
  );
  const off = newRuminant(
    'off',
    12,
    ruminantLook('cow', 12, { breed: 'kasaragod', role: 'ox', size: 1.2 }),
    { x: 0, z: 0 },
  );
  const team = newTeam(
    't',
    near,
    off,
    { x: 0, z: 0, heading: 0 },
    implement,
    seed,
  );
  return { near, off, team, oxen: { near, off } };
}

function run(
  p: { team: Team; oxen: { near: Ruminant; off: Ruminant } },
  from: number,
  seconds: number,
  each?: (clock: number) => void,
) {
  let clock = from;
  for (let t = 0; t < seconds; t += 0.05) {
    clock += 0.05;
    stepTeam(p.team, p.oxen, clock, 0.05);
    each?.(clock);
  }
  return clock;
}

/** Where an ox's neck is: in front of its middle along its heading. */
const neckOf = (ox: Ruminant) => ({
  x: ox.x + Math.cos(ox.heading) * RUMINANT.cow.half * ox.look.size * 0.8,
  z: ox.z - Math.sin(ox.heading) * RUMINANT.cow.half * ox.look.size * 0.8,
});

/** How far each neck is from its end of the yoke (m). */
function offYoke(team: Team, near: Ruminant, off: Ruminant) {
  const l = { x: -Math.sin(team.heading), z: -Math.cos(team.heading) };
  const g = (TEAM.gap * team.size) / 1.2 / 2;
  const ends = {
    near: { x: team.x + l.x * g, z: team.z + l.z * g },
    off: { x: team.x - l.x * g, z: team.z - l.z * g },
  };
  return Math.max(
    Math.hypot(neckOf(near).x - ends.near.x, neckOf(near).z - ends.near.z),
    Math.hypot(neckOf(off).x - ends.off.x, neckOf(off).z - ends.off.z),
  );
}

describe('a pair under the yoke', () => {
  it('stands the near ox on the left and the off ox on the right, necks at the yoke’s ends', () => {
    const p = pair();
    run(p, 0, 0.1);
    // Facing +x, left is −z.
    expect(p.near.z).toBeLessThan(p.team.z);
    expect(p.off.z).toBeGreaterThan(p.team.z);
    expect(offYoke(p.team, p.near, p.off)).toBeLessThan(0.05);
    expect(oxUnderYoke(p.team, 'near', p.near).heading).toBe(p.team.heading);
  });

  it('answers a call after a beat, walks at its load’s pace, and stops when told', () => {
    const p = pair();
    command(p.team, 'walk', 0);
    let started = Infinity;
    const clock = run(p, 0, 8, (c) => {
      if (p.team.speed > 0.02 && started === Infinity) started = c;
    });
    expect(started).toBeGreaterThanOrEqual(TEAM.answer.min);
    expect(started).toBeLessThan(TEAM.answer.max + 0.2);
    expect(p.team.speed).toBeGreaterThan(0.8);
    expect(p.team.speed).toBeLessThan(1.1);
    command(p.team, 'stop', clock);
    run(p, clock, 2.6);
    expect(p.team.speed).toBe(0);
  });

  it('keeps to its path, and at the furrow’s end the inner ox pivots while the outer walks round', () => {
    const p = pair();
    setPath(p.team, [
      { x: 6, z: 0 },
      { x: 6, z: -0.95 },
      { x: 0, z: -0.95 },
    ]);
    command(p.team, 'walk', 0);
    let worst = 0;
    const clock = run(p, 0, 7, () => {
      worst = Math.max(worst, Math.abs(p.team.z));
    });
    expect(worst).toBeLessThan(0.3);
    // Into the turn: measure how far each ox's middle moves during the pivot.
    let turned = false;
    const start = {
      near: { x: p.near.x, z: p.near.z },
      off: { x: p.off.x, z: p.off.z },
    };
    let nearMoved = 0;
    let offMoved = 0;
    let last = { near: { ...start.near }, off: { ...start.off } };
    let yokeOff = 0;
    run(p, clock, 12, () => {
      if (p.team.pivot) {
        turned = true;
        nearMoved += Math.hypot(p.near.x - last.near.x, p.near.z - last.near.z);
        offMoved += Math.hypot(p.off.x - last.off.x, p.off.z - last.off.z);
        yokeOff = Math.max(yokeOff, offYoke(p.team, p.near, p.off));
      }
      last = {
        near: { x: p.near.x, z: p.near.z },
        off: { x: p.off.x, z: p.off.z },
      };
    });
    expect(turned).toBe(true);
    const inner = Math.min(nearMoved, offMoved);
    const outerMoved = Math.max(nearMoved, offMoved);
    expect(inner).toBeLessThan(0.6);
    expect(outerMoved).toBeGreaterThan(2);
    expect(yokeOff).toBeLessThan(0.05);
  });

  it('walks at one stride rate, their steps loosely in time', () => {
    const p = pair();
    p.team.stride.off = 0.73;
    command(p.team, 'walk', 0);
    run(p, 0, 12);
    let diff = Math.abs(p.team.stride.near - p.team.stride.off);
    diff = Math.min(diff, 1 - diff);
    expect(p.team.stride.rate).toBeGreaterThan(0.5);
    expect(diff).toBeLessThanOrEqual(TEAM.drift);
  });

  it('leans into a heavy load more than a light one, most as it digs in to start', () => {
    const lean = (implement: Implement) => {
      const p = pair(implement);
      command(p.team, 'walk', 0);
      let most = 0;
      run(p, 0, 10, () => (most = Math.max(most, p.team.lean)));
      return { most, settled: p.team.lean };
    };
    const plank = lean('plank');
    const plough = lean('plough');
    const cart = lean('cart');
    expect(plank.settled).toBeGreaterThan(plough.settled);
    expect(plough.settled).toBeGreaterThan(cart.settled);
    expect(plough.most).toBeGreaterThan(plough.settled);
  });

  it('a lazy ox lags until it gets the goad or a twist of its tail, then pulls again', () => {
    const p = pair();
    p.team.lazy = 'off';
    command(p.team, 'walk', 0);
    const calls: string[] = [];
    let lowest = 1;
    run(p, 0, 30, () => {
      calls.push(...p.team.calls);
      lowest = Math.min(lowest, p.team.share.off);
    });
    expect(lowest).toBeLessThan(0.45);
    expect(calls.some((c) => c === 'goad' || c === 'tail')).toBe(true);
    expect(p.team.share.off).toBeGreaterThan(0.4);
  });

  it('yoked, an ox still swishes at flies and chews at rest, but the team moves it, not its own mind', () => {
    const p = pair();
    run(p, 0, 0.1);
    const at = { x: p.near.x, z: p.near.z };
    const w = yard({ hour: 12.5, day: 200 });
    let swished = false;
    let chewed = false;
    for (let t = 0; t < 120; t += 0.05) {
      w.clock += 0.05;
      stepRuminant(p.near, w, 0.05);
      if (p.near.mood.swish) swished = true;
      if (p.near.mood.chew) chewed = true;
    }
    expect(swished).toBe(true);
    expect(chewed).toBe(true);
    expect(Math.hypot(p.near.x - at.x, p.near.z - at.z)).toBeLessThan(1e-9);
  });
});
