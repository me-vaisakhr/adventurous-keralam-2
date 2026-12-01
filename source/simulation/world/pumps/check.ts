import type { Area, Spot } from '../../village.js';
import type { CompiledWorld } from '../compile.js';
import { clearanceOf, onCarriageway } from '../power/clearance.js';
import { POLE_RADIUS } from '../power/rules.js';
import { inPump, pumpCorners } from './compile.js';
import {
  PUMP_DELIVERY_REACH,
  PUMP_MAX_SUCTION,
  PUMP_SUCTION_REACH,
  PUMP_WELL_RADIUS,
  PUMP_WELL_REACH,
} from './rules.js';
import { pumpSupply } from './state.js';

export type PumpCheck =
  | 'pump-unpowered'
  | 'pump-dry'
  | 'pump-outlet'
  | 'pump-overlap';

export interface PumpIssue {
  check: PumpCheck;
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

const inside = (a: Area, p: Spot) =>
  p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ;

/** Points over a set's footprint at most 0.5 m apart, edges included. */
function footprintPoints(p: CompiledWorld['pumps'][number]): Spot[] {
  const points: Spot[] = [];
  const nw = Math.max(1, Math.ceil(p.width / 0.5));
  const nd = Math.max(1, Math.ceil(p.depth / 0.5));
  for (let i = 0; i <= nw; i += 1)
    for (let j = 0; j <= nd; j += 1) {
      const a = -p.width / 2 + (p.width * i) / nw;
      const b = -p.depth / 2 + (p.depth * j) / nd;
      points.push({
        x: p.x - p.fz * a + p.fx * b,
        z: p.z + p.fx * a + p.fz * b,
      });
    }
  return points;
}

/** The pump sets' checks (record: art/records/m12-pump-sets.md, "New checkWorld checks"). */
export function checkPumps(world: CompiledWorld): PumpIssue[] {
  const found: PumpIssue[] = world.unpumped.map((u) => ({
    check: u.check,
    place: u.place,
    item: u.id,
    x: 0,
    z: 0,
    message: u.message,
  }));
  const clear = clearanceOf(world);
  const fields = [...world.config.places, world.config.links].flatMap(
    (p) => p.paddy ?? [],
  );
  const { power } = world;
  world.pumps.forEach((pump, i) => {
    const issue = (check: PumpCheck, at: Spot, message: string) =>
      found.push({
        check,
        place: pump.place,
        item: pump.id,
        x: at.x,
        z: at.z,
        message,
      });

    if (pump.kind === 'electric' && !pumpSupply(power, pump))
      issue(
        'pump-unpowered',
        pump,
        'no fed LT pole within reach of its pump house',
      );

    const gap =
      pump.source.kind === 'well'
        ? pump.suction - PUMP_WELL_RADIUS
        : pump.suction;
    const reach =
      pump.source.kind === 'well' ? PUMP_WELL_REACH : PUMP_SUCTION_REACH;
    if (gap > reach)
      issue(
        'pump-dry',
        pump.source,
        `its source is ${gap.toFixed(1)} m off (reach ${reach} m)`,
      );
    if (pump.lift > PUMP_MAX_SUCTION)
      issue(
        'pump-dry',
        pump.source,
        `lifts ${pump.lift.toFixed(1)} m in the dry season (limit ${PUMP_MAX_SUCTION} m)`,
      );

    if (pump.reach > PUMP_DELIVERY_REACH[pump.kind])
      issue(
        'pump-outlet',
        pump,
        `its ${pump.delivery} runs ${pump.reach.toFixed(0)} m to ${pump.field} (limit ${PUMP_DELIVERY_REACH[pump.kind]} m)`,
      );
    const field = fields.find((f) => f.id === pump.field);
    for (let k = 1; k < pump.outlet.length; k += 1) {
      const a = pump.outlet[k - 1];
      const b = pump.outlet[k];
      if (!a || !b) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
      for (let t = 0; t <= n; t += 1) {
        const p = {
          x: a.x + ((b.x - a.x) * t) / n,
          z: a.z + ((b.z - a.z) * t) / n,
        };
        if (field && inside(field.area, p)) continue;
        const wet = world.land.waterAt(p.x, p.z) > 0;
        if (wet || onCarriageway(world.network, p.x, p.z)) {
          issue(
            'pump-outlet',
            p,
            `its ${pump.delivery} crosses ${wet ? 'water' : 'a road'}`,
          );
          k = pump.outlet.length;
          break;
        }
      }
    }

    // pump-overlap: the footprint on clear ground (as a pole's foot), off the fields, poles and other sets.
    for (const p of footprintPoints(pump)) {
      const problem = clear(p.x, p.z, 0);
      if (problem && problem.what !== pump.source.id) {
        issue('pump-overlap', p, `stands on ${problem.what}`);
        break;
      }
    }
    const corners = pumpCorners(pump);
    const inField = fields.find((f) => corners.some((c) => inside(f.area, c)));
    if (inField) issue('pump-overlap', pump, `stands in field ${inField.id}`);
    const pole = power.poles.find((p) => inPump(pump, p, POLE_RADIUS));
    if (pole) issue('pump-overlap', pole, `pole ${pole.id} stands in it`);
    for (const other of world.pumps.slice(i + 1))
      if (
        corners.some((c) => inPump(other, c)) ||
        pumpCorners(other).some((c) => inPump(pump, c))
      )
        issue('pump-overlap', pump, `overlaps ${other.id}`);
  });
  return found;
}
