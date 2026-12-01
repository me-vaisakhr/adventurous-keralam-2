import { describe, expect, it } from 'vitest';
import { supplyOnAt } from '../../power.js';
import { TUBE_STRIKES } from '../../electricity.js';
import { checkWorld } from '../check.js';
import { compileWorld, type CompiledWorld } from '../compile.js';
import { doorwaysOf } from '../doors.js';
import { buildWalkGrid } from '../walk-grid.js';
import { sagOf, wireAt, wirePoints } from './catenary.js';
import { checkPower } from './check.js';
import { withPower } from './fixture.test-support.js';
import type { PowerNetwork, Span, Wire } from './network.js';
import { MAX_SPAN, SERVICE_REACH } from './rules.js';
import {
  feederAt,
  feederOnAt,
  lampAt,
  lineVoltage,
  plotFeeder,
  plotLiveAt,
} from './supply.js';

const world = compileWorld(withPower());
const { power } = world;
const names = (w: CompiledWorld) =>
  [...new Set(checkPower(w).map((i) => i.check))].sort();
/** The same world with its compiled grid changed: the checks proved against hand-made faults. */
const withGrid = (change: Partial<PowerNetwork>): CompiledWorld => ({
  ...world,
  power: { ...power, ...change },
});

describe('catenary', () => {
  const level: Wire = {
    phase: 'R',
    a: { x: 0, y: 10, z: 0 },
    b: { x: 60, y: 10, z: 0 },
    c: 900,
  };

  it('passes through both ends', () => {
    const steep = { ...level, b: { x: 60, y: 16, z: 0 } };
    expect(wireAt(steep, 0).y).toBeCloseTo(10, 9);
    expect(wireAt(steep, 1).y).toBeCloseTo(16, 9);
  });

  it('sags its middle by c (cosh(L / 2c) − 1) on a level span', () => {
    expect(10 - wireAt(level, 0.5).y).toBeCloseTo(sagOf(60, 900), 9);
    expect(sagOf(60, 900)).toBeCloseTo(0.5, 1);
  });

  it('hangs lowest nearer the lower end of a sloping span', () => {
    const sloping = { ...level, b: { x: 60, y: 11, z: 0 } };
    const points = wirePoints(sloping, 60);
    const lowest = points.reduce((best, p) => (p.y < best.y ? p : best));
    expect(lowest.x).toBeLessThan(30);
    expect(lowest.y).toBeLessThan(10);
  });
});

describe('compiling the grid', () => {
  it("stands the substation's control room in its yard, its double door toward the gate", () => {
    const s = power.substations[0];
    const room = world.plots.find((p) => p.plot.id === s?.controlRoom);
    if (!s || !room) throw new Error('no control room');
    const xs = s.corners.map((c) => c.x);
    const zs = s.corners.map((c) => c.z);
    const box = room.placed.plot;
    expect(box.minX).toBeGreaterThan(Math.min(...xs));
    expect(box.maxX).toBeLessThan(Math.max(...xs));
    expect(box.minZ).toBeGreaterThan(Math.min(...zs));
    expect(box.maxZ).toBeLessThan(Math.max(...zs));
    const { config } = room.placed.layout;
    expect(config.roof).toMatchObject({ kind: 'terrace', parapet: true });
    expect(config.sign?.english).toBe('KSEB');
    const door = doorwaysOf(room.placed)[0];
    if (!door) throw new Error('no door');
    // Out of the door is toward the gate's side of the yard.
    const toGate =
      (s.gate.x - door.x) * door.nx + (s.gate.z - door.z) * door.nz;
    expect(toGate).toBeGreaterThan(0);
  });

  it('drops poles along each line within the span limit', () => {
    expect(power.lines.map((l) => [l.id, l.poles.length > 1])).toEqual([
      ['ht', true],
      ['lt', true],
    ]);
    for (const span of power.spans)
      expect(span.length).toBeLessThanOrEqual(MAX_SPAN);
  });

  it('makes rail poles with stays at the ends and RCC poles between', () => {
    const line = power.lines.find((l) => l.id === 'lt');
    const ends = [line?.poles[0], line?.poles[line.poles.length - 1]];
    for (const i of ends) {
      const pole = i === undefined ? undefined : power.poles[i];
      expect(pole?.kind).toBe('rail');
      expect(power.stays.some((s) => s.pole === i)).toBe(true);
    }
    expect(power.poles.some((p) => p.kind === 'rcc' && p.role === 'line')).toBe(
      true,
    );
  });

  it('stands poles 8 m (LT) and 9 m (HT), a sixth buried', () => {
    for (const p of power.poles) {
      const kind = power.lines.find((l) => l.id === p.line)?.kind;
      if (kind === 'ht') expect(p.length).toBe(9);
      expect(p.top - p.ground).toBeCloseTo((p.length * 5) / 6, 9);
    }
    expect(
      power.poles.some(
        (p) =>
          power.lines.find((l) => l.id === p.line)?.kind === 'lt' &&
          p.length === 8,
      ),
    ).toBe(true);
  });

  it('hangs five LT conductors one above another and three HT on the arm, with an insulator at each', () => {
    const lt = power.spans.find((s) => s.kind === 'lt' && !s.tap);
    const ht = power.spans.find((s) => s.kind === 'ht' && !s.tap);
    expect(lt?.wires.map((w) => w.phase)).toEqual(['R', 'Y', 'B', 'N', 'SL']);
    const heights = lt?.wires.map((w) => w.a.y) ?? [];
    expect([...heights].sort((a, b) => b - a)).toEqual(heights);
    expect(ht?.wires.map((w) => w.phase)).toEqual(['R', 'Y', 'B']);
    expect(power.insulators.length).toBe(
      power.poles.reduce(
        (n, p) =>
          n + (power.lines.find((l) => l.id === p.line)?.kind === 'lt' ? 5 : 3),
        0,
      ),
    );
  });

  it('traces every line, the DP and the lamp to the feeder', () => {
    expect(power.lines.map((l) => l.feeder)).toEqual(['fd', 'fd']);
    expect(power.transformers[0]?.feed).toBeDefined();
    expect(power.lamps.map((l) => [l.id, l.feeder, l.fitting])).toEqual([
      ['lamp-w', 'fd', 'bulb'],
    ]);
    expect(power.faults).toEqual([]);
  });

  it('runs a service drop to the wired house from its nearest LT pole, clear of the road', () => {
    expect(power.drops.map((d) => d.plot)).toEqual(['w-house']);
    const drop = power.drops[0];
    expect(drop?.length).toBeLessThanOrEqual(SERVICE_REACH);
    expect(
      power.lines.find((l) => l.id === power.poles[drop?.pole ?? -1]?.line)
        ?.kind,
    ).toBe('lt');
  });

  it('is the same every time', () => {
    expect(compileWorld(withPower()).power).toEqual(power);
  });

  it('passes every layout check', () => {
    expect(checkWorld(world, buildWalkGrid(world))).toEqual([]);
  });
});

describe('the grid checks', () => {
  const firstSpan = power.spans.find((s) => s.kind === 'lt' && !s.tap);
  if (!firstSpan) throw new Error('no LT span');
  const moved = (span: Span, dy: number, dx = 0, dz = 0): Span => ({
    ...span,
    wires: span.wires.map((w) => ({
      ...w,
      a: { x: w.a.x + dx, y: w.a.y + dy, z: w.a.z + dz },
      b: { x: w.b.x + dx, y: w.b.y + dy, z: w.b.z + dz },
    })),
  });

  it('finds a DP standing on the road', () => {
    const t = power.transformers[0];
    if (!t) throw new Error('no DP');
    expect(
      names(
        withGrid({
          transformers: [{ ...t, poles: [{ x: -180, z: 0 }, t.poles[1]] }],
        }),
      ),
    ).toContain('pole-clearance');
  });

  it('finds a pole no legal spot could take', () => {
    expect(
      names(
        compileWorld(
          withPower({
            lines: [
              {
                id: 'lt',
                kind: 'lt',
                from: 'tr',
                side: 'right',
                legs: [
                  {
                    points: [
                      { x: -280, z: -100 },
                      { x: -280, z: 100 },
                    ],
                  },
                ],
              },
            ],
          }),
        ),
      ),
    ).toContain('pole-clearance');
  });

  it('finds a span longer than 65 m', () => {
    expect(
      names(
        withGrid({ spans: [...power.spans, { ...firstSpan, length: 80 }] }),
      ),
    ).toContain('line-span');
  });

  it('finds a wire hanging too low over the street', () => {
    expect(names(withGrid({ spans: [moved(firstSpan, -2)] }))).toContain(
      'line-low',
    );
  });

  it('finds a wire over a roof', () => {
    // Moved over the wired house's roof (the house stands at x −200, z −16).
    const span = moved(firstSpan, -1.5, 0, -13);
    expect(names(withGrid({ spans: [span] }))).toContain('line-over-building');
  });

  it('finds a tree crown in the wires', () => {
    const w = firstSpan.wires[0];
    if (!w) throw new Error('no wire');
    const tree = {
      zone: 'w-grove',
      kind: 'coconut-palm' as const,
      x: (w.a.x + w.b.x) / 2,
      z: (w.a.z + w.b.z) / 2 - 3,
      turn: 0,
      scale: 1,
    };
    expect(names({ ...withGrid({}), plants: [tree] })).toContain(
      'line-in-tree',
    );
  });

  it('finds an LT line its transformer cannot feed', () => {
    const lines = withPower().places[0]?.power?.lines ?? [];
    expect(
      names(
        compileWorld(
          withPower({
            lines: lines.map((l) =>
              l.id === 'lt' ? { ...l, from: 'tr-missing' } : l,
            ),
          }),
        ),
      ),
    ).toContain('line-unfed');
    expect(
      names(
        compileWorld(
          withPower({
            feeders: [
              { id: 'fd', name: 'x', substation: 'ss-missing', seed: 1 },
            ],
          }),
        ),
      ),
    ).toContain('line-unfed');
  });

  it('finds a wired house with no LT pole near it', () => {
    const lines = withPower().places[0]?.power?.lines ?? [];
    expect(
      names(
        compileWorld(
          withPower({ lines: lines.filter((l) => l.id !== 'lt'), lamps: [] }),
        ),
      ),
    ).toEqual(['plot-unwired']);
  });
});

describe('supply', () => {
  const feeder = power.feeders[0];
  if (!feeder) throw new Error('no feeder');
  const lamp = power.lamps[0];
  if (!lamp) throw new Error('no lamp');
  const day = (hour: number) => hour * 3600;

  it("keeps the seed's own schedule: a seed-1980 feeder is today's chayakada supply", () => {
    for (let s = 0; s < 3 * 86_400; s += 300)
      expect(feederOnAt(feeder, s)).toBe(supplyOnAt(s, 1980));
  });

  it('feeds the wired house and points near the line, and nothing far off', () => {
    expect(plotFeeder(power, 'w-house')?.id).toBe('fd');
    expect(feederAt(power, -200, -6)?.id).toBe('fd');
    expect(feederAt(power, 250, 120)).toBeUndefined();
    const cut = Array.from({ length: 2000 }, (_, i) => i * 60).find(
      (s) => !feederOnAt(feeder, s),
    );
    if (cut === undefined) throw new Error('no cut in the first hours');
    expect(plotLiveAt(power, 'w-house', cut)).toBe(false);
    expect(plotLiveAt(power, 'e-house', 0)).toBe(false);
  });

  it('lights the lamp at dusk while its feeder is live, never by day or in a cut', () => {
    const live = (s: number) => feederOnAt(feeder, s);
    const noon =
      Array.from({ length: 30 }, (_, d) => day(24 * d + 12)).find(live) ?? 0;
    const night =
      Array.from({ length: 30 }, (_, d) => day(24 * d + 20)).find(live) ?? 0;
    expect(lampAt(power, lamp, noon).lit).toBe(false);
    expect(lampAt(power, lamp, night).lit).toBe(true);
    const darkCut = Array.from({ length: 30 * 24 * 60 }, (_, i) => i * 60).find(
      (s) => !live(s) && (s / 3600) % 24 >= 19,
    );
    if (darkCut === undefined) throw new Error('no evening cut in a month');
    expect(lampAt(power, lamp, darkCut)).toEqual({
      lit: false,
      flickering: false,
      volts: 0,
      lumens: 0,
    });
  });

  it('flickers a tube far down the line at the evening peak, strikes it near the DP', () => {
    expect(lineVoltage(400, 19)).toBeLessThan(TUBE_STRIKES);
    expect(lineVoltage(50, 19)).toBeGreaterThan(TUBE_STRIKES);
    expect(lineVoltage(400, 12)).toBeGreaterThan(TUBE_STRIKES);
    const far = { ...lamp, fitting: 'tube' as const, fromSource: 400 };
    const night =
      Array.from({ length: 30 }, (_, d) => day(24 * d + 19)).find((s) =>
        feederOnAt(feeder, s),
      ) ?? 0;
    expect(lampAt(power, far, night)).toMatchObject({
      lit: false,
      flickering: true,
    });
    expect(lampAt(power, { ...far, fromSource: 50 }, night)).toMatchObject({
      lit: true,
      flickering: false,
    });
  });
});
