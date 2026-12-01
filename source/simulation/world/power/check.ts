import { toVillage } from '../../buildings/index.js';
import { ridgeUnderside } from '../../buildings/roof.js';
import type { Area, Spot } from '../../village.js';
import type { CompiledWorld } from '../compile.js';
import { buildCellIndex, near } from '../index-grid.js';
import { wireAt } from './catenary.js';
import { clearanceOf, toSegment } from './clearance.js';
import type { PowerNetwork } from './network.js';
import {
  ABOVE_ROOF,
  ACROSS,
  ALONG,
  BESIDE_WALL,
  CROWN,
  MAX_SPAN,
  POLE_RADIUS,
  SERVICE_REACH,
  STAY,
  TREE_CLEAR,
  WIRED_FIXTURES,
  YARD,
} from './rules.js';

export type PowerCheck =
  | 'pole-clearance'
  | 'line-span'
  | 'line-low'
  | 'line-over-building'
  | 'line-in-tree'
  | 'line-unfed'
  | 'plot-unwired';

export interface PowerIssue {
  check: PowerCheck;
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

/** Wires are tested this often along their plan (m). */
const SAMPLE = 1;
/** Poles of any lines (and a DP's feet) keep this far apart (m). */
const CROWDED = 1.5;
const CELL = 32;

const growBox = (a: Area, by: number): Area => ({
  minX: a.minX - by,
  maxX: a.maxX + by,
  minZ: a.minZ - by,
  maxZ: a.maxZ + by,
});
const segmentBox = (a: Spot, b: Spot, by: number): Area =>
  growBox(
    {
      minX: Math.min(a.x, b.x),
      maxX: Math.max(a.x, b.x),
      minZ: Math.min(a.z, b.z),
      maxZ: Math.max(a.z, b.z),
    },
    by,
  );

/** The grid's checks (record: art/records/m12-power-network.md, "New checkWorld checks"). */
export function checkPower(world: CompiledWorld): PowerIssue[] {
  const power: PowerNetwork = world.power;
  const found: PowerIssue[] = power.faults.map((f) => ({ ...f }));
  const issue = (
    check: PowerCheck,
    place: string,
    item: string,
    at: Spot,
    message: string,
  ) => found.push({ check, place, item, x: at.x, z: at.z, message });
  const clear = clearanceOf(world);
  const lineOf = new Map(power.lines.map((l) => [l.id, l]));

  // pole-clearance: every pole, DP foot, stay anchor or strut foot, and the substation yard.
  const feet: (Spot & { place: string; item: string; radius: number })[] = [
    ...power.poles.map((p) => ({ ...p, item: p.id, radius: POLE_RADIUS })),
    ...power.transformers.flatMap((t) =>
      t.poles.map((p) => ({
        ...p,
        place: t.place,
        item: t.id,
        radius: POLE_RADIUS,
      })),
    ),
    ...power.stays.map((s) => {
      const pole = power.poles[s.pole];
      return {
        x: s.foot.x,
        z: s.foot.z,
        place: pole?.place ?? 'links',
        item: `${pole?.id ?? '?'} ${s.kind}`,
        radius: STAY.block,
      };
    }),
  ];
  for (const f of feet) {
    const problem = clear(f.x, f.z, f.radius);
    if (problem)
      issue('pole-clearance', f.place, f.item, f, `stands on ${problem.what}`);
  }
  const poleFeet = [
    ...power.poles.map((p) => ({ x: p.x, z: p.z, place: p.place, item: p.id })),
    ...power.transformers.flatMap((t) =>
      t.poles.map((p) => ({ ...p, place: t.place, item: t.id })),
    ),
  ];
  const footIndex = buildCellIndex(
    poleFeet.map((p) =>
      growBox({ minX: p.x, maxX: p.x, minZ: p.z, maxZ: p.z }, CROWDED),
    ),
    CELL,
  );
  poleFeet.forEach((a, i) => {
    for (const j of near(footIndex, a.x, a.z)) {
      const b = poleFeet[j];
      if (
        j > i &&
        b &&
        b.item !== a.item &&
        Math.hypot(a.x - b.x, a.z - b.z) < CROWDED
      )
        issue(
          'pole-clearance',
          a.place,
          a.item,
          a,
          `stands within ${CROWDED} m of ${b.item}`,
        );
    }
  });
  for (const s of power.substations) {
    const [a, b, , d] = s.corners;
    if (!a || !b || !d) continue;
    const ux = (b.x - a.x) / YARD.width;
    const uz = (b.z - a.z) / YARD.width;
    const vx = (d.x - a.x) / YARD.depth;
    const vz = (d.z - a.z) / YARD.depth;
    let bad: string | undefined;
    for (let u = 0; u <= YARD.width && !bad; u += 2)
      for (let v = 0; v <= YARD.depth && !bad; v += 2) {
        const p = { x: a.x + ux * u + vx * v, z: a.z + uz * u + vz * v };
        const problem = clear(p.x, p.z, 0);
        // The yard's own control room, and the way to its door, stand in it by design.
        const own =
          problem?.what === `plot ${s.controlRoom}` ||
          problem?.what.startsWith(`the approach to ${s.controlRoom}/`) ===
            true;
        if (problem && !own) {
          bad = problem.what;
          issue(
            'pole-clearance',
            s.place,
            s.id,
            p,
            `its yard covers ${problem.what}`,
          );
        }
      }
  }

  // line-span.
  power.spans.forEach((span) => {
    const line = lineOf.get(span.line);
    const limit =
      span.crossing && line ? Math.max(MAX_SPAN, line.crossing) : MAX_SPAN;
    if (span.length > limit) {
      const w = span.wires[0];
      issue(
        'line-span',
        line?.place ?? 'links',
        span.line,
        w ? wireAt(w, 0.5) : { x: 0, z: 0 },
        `a span of ${span.length.toFixed(1)} m (limit ${limit} m)`,
      );
    }
  });

  // line-low and line-over-building, sampled along every wire.
  // Each building as its parts: each roof (its ridge over it, its low edge beside it), or its walls, slabs and
  // parapets where it has no pitched roof.
  const parts = world.plots.flatMap(({ plot, placed }) => {
    const { placement } = placed;
    if (placed.layout.roofs.length > 0)
      return placed.layout.roofs.map((r) => {
        const a = toVillage(placement, { x: r.minX, z: r.minZ });
        const b = toVillage(placement, { x: r.maxX, z: r.maxZ });
        return {
          id: plot.id,
          box: {
            minX: Math.min(a.x, b.x),
            maxX: Math.max(a.x, b.x),
            minZ: Math.min(a.z, b.z),
            maxZ: Math.max(a.z, b.z),
          },
          top: placement.y + ridgeUnderside(r) + r.thickness,
          edge: placement.y + r.eave + r.thickness,
        };
      });
    return placed.solids
      .filter(
        (b) => b.part === 'wall' || b.part === 'parapet' || b.part === 'slab',
      )
      .map((b) => ({
        id: plot.id,
        box: { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ },
        top: b.maxY,
        edge: b.maxY,
      }));
  });
  const partIndex = buildCellIndex(
    parts.map((b) => growBox(b.box, BESIDE_WALL + 1)),
    CELL,
  );
  power.spans.forEach((span) => {
    const line = lineOf.get(span.line);
    const place = line?.place ?? 'links';
    let low: { at: Spot; height: number } | undefined;
    let hit: { at: Spot; message: string } | undefined;
    const limit = span.across ? ACROSS[span.kind] : ALONG[span.kind];
    for (const wire of span.wires) {
      const n = Math.max(2, Math.ceil(span.length / SAMPLE));
      for (let i = 0; i <= n; i += 1) {
        const p = wireAt(wire, i / n);
        const ground = world.heightAt(p.x, p.z) + world.land.waterAt(p.x, p.z);
        const height = p.y - ground;
        if (height < limit && (!low || height < low.height))
          low = { at: p, height };
        if (hit) continue;
        for (const k of near(partIndex, p.x, p.z)) {
          const b = parts[k];
          if (!b) continue;
          const over =
            p.x >= b.box.minX &&
            p.x <= b.box.maxX &&
            p.z >= b.box.minZ &&
            p.z <= b.box.maxZ;
          const beside =
            !over &&
            p.x >= b.box.minX - BESIDE_WALL &&
            p.x <= b.box.maxX + BESIDE_WALL &&
            p.z >= b.box.minZ - BESIDE_WALL &&
            p.z <= b.box.maxZ + BESIDE_WALL;
          // Over it, a wire keeps the vertical clearance above its top; beside it, 1.2 m in plan unless it passes
          // that clearance above the building's edge (rule 79's two cases).
          if (
            (over && p.y < b.top + ABOVE_ROOF[span.kind]) ||
            (beside && p.y < b.edge + ABOVE_ROOF[span.kind])
          )
            hit = {
              at: p,
              message: over
                ? `passes ${(p.y - b.top).toFixed(1)} m over the roof of ${b.id} (needs ${ABOVE_ROOF[span.kind]} m)`
                : `passes within ${BESIDE_WALL} m beside ${b.id}`,
            };
        }
      }
    }
    if (low)
      issue(
        'line-low',
        place,
        span.line,
        low.at,
        `${low.height.toFixed(2)} m over the ground (needs ${limit} m ${span.across ? 'across' : 'along'} a street)`,
      );
    if (hit) issue('line-over-building', place, span.line, hit.at, hit.message);
  });

  // line-in-tree: a crown within TREE_CLEAR of a wire's plan.
  const segments = power.spans.flatMap((span) => {
    const w = span.wires[0];
    return w
      ? [
          {
            line: span.line,
            a: { x: w.a.x, z: w.a.z },
            b: { x: w.b.x, z: w.b.z },
          },
        ]
      : [];
  });
  const segmentIndex = buildCellIndex(
    segments.map((s) => segmentBox(s.a, s.b, 12 + TREE_CLEAR)),
    CELL,
  );
  for (const plant of world.plants) {
    const crown = CROWN[plant.kind] * plant.scale;
    if (crown <= 0) continue;
    for (const k of near(segmentIndex, plant.x, plant.z)) {
      const s = segments[k];
      if (s && toSegment(s.a, s.b, plant) < crown + TREE_CLEAR) {
        issue(
          'line-in-tree',
          plant.zone,
          `${plant.kind}@${plant.zone}`,
          plant,
          `its crown reaches within ${TREE_CLEAR} m of ${s.line}`,
        );
        break;
      }
    }
  }

  // line-unfed: each line's source joined by a tap, traced to a substation (compile's trace, proved again here).
  for (const line of power.lines) {
    const tap = line.tap === undefined ? undefined : power.spans[line.tap];
    if (!tap || !tap.tap || tap.line !== line.id) continue;
    if (line.feeder === undefined) continue;
    const feeder = power.feeders.find((f) => f.id === line.feeder);
    if (!feeder || !power.substations.some((s) => s.id === feeder.substation))
      issue(
        'line-unfed',
        line.place,
        line.id,
        { x: 0, z: 0 },
        `its feeder ${line.feeder} has no substation`,
      );
  }

  // plot-unwired: every wired plot has a drop within reach from an LT pole of a fed line.
  for (const { place, plot } of world.plots) {
    if (!(plot.building.fixtures ?? []).some((f) => WIRED_FIXTURES.has(f.kind)))
      continue;
    const drop = power.drops.find((d) => d.plot === plot.id);
    if (!drop) continue; // compile reported it
    const pole = power.poles[drop.pole];
    const line = pole ? lineOf.get(pole.line) : undefined;
    if (!line || line.kind !== 'lt' || drop.length > SERVICE_REACH)
      issue(
        'plot-unwired',
        place,
        plot.id,
        plot,
        'its service drop is not from an LT pole in reach',
      );
  }
  return found;
}
