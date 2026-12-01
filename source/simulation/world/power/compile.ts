import type { QuarterTurn } from '../../buildings/index.js';
import type { Along } from '../../road/kinds.js';
import { pointOn, type BuiltRoad } from '../../road/network.js';
import type { Spot } from '../../village.js';
import type { CompiledWorld } from '../compile.js';
import type { WorldNode, WorldPart } from '../types.js';
import {
  clearanceOf,
  isDeck,
  onCarriageway,
  type ClearanceSite,
  type Problem,
} from './clearance.js';
import type {
  LampConfig,
  LineKind,
  LineSide,
  PowerLineConfig,
  SubstationConfig,
  TransformerConfig,
} from './config.js';
import type {
  Feeder,
  Insulator,
  Lamp,
  LineSource,
  Point3,
  Pole,
  PowerFault,
  PowerLine,
  PowerNetwork,
  ServiceDrop,
  Span,
  Stay,
  Substation,
  Transformer,
  Wire,
} from './network.js';
import { wireAt } from './catenary.js';
import { controlRoomId } from './control-room.js';
import {
  aboveGround,
  ACROSS,
  ALONG,
  CATENARY,
  DECK_RUN,
  DP,
  DP_HT_GAP,
  HT_ARM,
  HT_PHASES,
  LAMP_ARM,
  LAMP_HEIGHT,
  LAMP_REACH,
  LT_PHASES,
  LT_STACK,
  MAX_SPAN,
  MIN_SPAN,
  OUTLET_PHASE,
  POLE_GAP,
  POLE_LENGTH,
  POLE_OUT,
  POLE_RADIUS,
  SERVICE_REACH,
  SLIDE,
  SPAN,
  STAY,
  STRUT,
  TURN_LIMIT,
  WIRED_FIXTURES,
  YARD,
  type Phase,
} from './rules.js';

/** What the grid is compiled against: the world's roads, plots and items, its ground, and its config. */
export type PowerSite = ClearanceSite &
  Pick<CompiledWorld, 'config' | 'heightAt'>;

type Tagged<T> = T & { place: string };

/** Compile keeps spans this far over rule 77, so the conductors' exact attachments still clear it (m). */
const LOW_MARGIN = 0.1;
/** A stay's anchor tried at these turns off straight away from the pull (radians), then a strut the same. */
const STAY_TURNS = [0, 0.5, -0.5, 1, -1];
/** A DP's LT leads start this far under its top, clear of the HT bushings (m, EST). */
const DP_LT_DROP = 0.3;
/** Line samples are this far apart (m). */
const STEP = 1;
/** A span is tested for crossing a road or a deck this often (m). */
const SPAN_STEP = 0.5;

const COS = [1, 0, -1, 0] as const;
const SIN = [0, 1, 0, -1] as const;
/** A point in a quarter-turned item's own frame (local +z its front), in the world. */
function turned(at: Spot, turns: QuarterTurn, lx: number, lz: number): Spot {
  const c = COS[turns];
  const s = SIN[turns];
  return { x: at.x + lx * c + lz * s, z: at.z - lx * s + lz * c };
}

/** A string's small stable hash: a pole's fixed look. */
function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

const unit = (x: number, z: number): Spot => {
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
};

/** Metres along a road: a number as is, or the point of the road nearest a spot. */
export function alongOf(road: BuiltRoad, s: Along): number {
  if (typeof s === 'number') return Math.max(0, Math.min(road.length, s));
  let best = 0;
  let gap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < road.x.length; i += 1) {
    const d = Math.hypot((road.x[i] ?? 0) - s.x, (road.z[i] ?? 0) - s.z);
    if (d < gap) {
      gap = d;
      best = road.s[i] ?? 0;
    }
  }
  return best;
}

/** How far a road's pole line stands from its middle (m). */
export const poleOffset = (road: BuiltRoad) =>
  road.section.width / 2 + road.section.shoulder.width + POLE_OUT;

/** Every part's power config, each item tagged with its place. */
function gather(site: PowerSite) {
  const parts: { place: string; part: WorldPart }[] = [
    ...site.config.places.map((p) => ({ place: p.id, part: p })),
    { place: 'links', part: site.config.links },
  ];
  const take = <T>(pick: (part: WorldPart) => readonly T[] | undefined) =>
    parts.flatMap(({ place, part }) =>
      (pick(part) ?? []).map((item) => ({ ...item, place })),
    );
  return {
    substations: take<SubstationConfig>((p) => p.power?.substations),
    feeders: take((p) => p.power?.feeders),
    transformers: take<TransformerConfig>((p) => p.power?.transformers),
    lines: take<PowerLineConfig>((p) => p.power?.lines),
    lamps: take<LampConfig>((p) => p.power?.lamps),
    nodes: take<WorldNode>((p) => p.nodes),
  };
}

/** A line's way as a polyline every STEP m, or why it cannot be laid. */
function layLine(
  site: PowerSite,
  line: PowerLineConfig,
): { xs: number[]; zs: number[] } | string {
  const xs: number[] = [];
  const zs: number[] = [];
  const push = (x: number, z: number) => {
    const n = xs.length;
    if (n > 0 && Math.hypot(x - (xs[n - 1] ?? 0), z - (zs[n - 1] ?? 0)) < 0.1)
      return;
    xs.push(x);
    zs.push(z);
  };
  for (const leg of line.legs) {
    if ('points' in leg) {
      for (let k = 1; k < leg.points.length; k += 1) {
        const a = leg.points[k - 1];
        const b = leg.points[k];
        if (!a || !b) continue;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const n = Math.max(1, Math.ceil(length / STEP));
        for (let i = 0; i <= n; i += 1)
          push(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n);
      }
      continue;
    }
    const road = site.network.roads.find((r) => r.id === leg.road);
    if (!road) return `no road ${leg.road}`;
    const dir = leg.dir ?? 1;
    const s0 =
      leg.start === undefined
        ? dir > 0
          ? 0
          : road.length
        : alongOf(road, leg.start);
    const s1 =
      leg.end === undefined
        ? dir > 0
          ? road.length
          : 0
        : alongOf(road, leg.end);
    const way = s1 >= s0 ? 1 : -1;
    // + across is the road's right; laid against the road, the line's left is the road's right.
    const across = (line.side === 'right' ? 1 : -1) * way * poleOffset(road);
    const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / STEP));
    for (let i = 0; i <= n; i += 1) {
      const p = pointOn(road, s0 + ((s1 - s0) * i) / n, across);
      push(p.x, p.z);
    }
  }
  return xs.length >= 2 ? { xs, zs } : 'its way is shorter than a span';
}

/** Where a line's poles go, by the record's rule: aim for the span, slide up to SLIDE, poles on the banks of a deck. */
function placePoles(
  way: { xs: number[]; zs: number[] },
  line: PowerLineConfig,
  clear: (x: number, z: number) => Problem | undefined,
  taken: Spot[],
  fault: (at: Spot, message: string) => void,
  low: (a: Spot, b: Spot) => boolean,
): Spot[] {
  const { xs, zs } = way;
  const n = xs.length;
  const ts: number[] = [0];
  for (let i = 1; i < n; i += 1)
    ts.push(
      (ts[i - 1] ?? 0) +
        Math.hypot(
          (xs[i] ?? 0) - (xs[i - 1] ?? 0),
          (zs[i] ?? 0) - (zs[i - 1] ?? 0),
        ),
    );
  const length = ts[n - 1] ?? 0;
  const at = (i: number): Spot => ({ x: xs[i] ?? 0, z: zs[i] ?? 0 });
  const problems = new Map<number, Problem | undefined>();
  const problem = (i: number) => {
    if (!problems.has(i)) {
      const p = at(i);
      problems.set(i, clear(p.x, p.z));
    }
    return problems.get(i);
  };
  const chosen: number[] = [];
  const legal = (i: number) => {
    if (problem(i)) return false;
    const p = at(i);
    return !taken.some(
      (q) =>
        Math.abs(q.x - p.x) < POLE_GAP &&
        Math.abs(q.z - p.z) < POLE_GAP &&
        Math.hypot(q.x - p.x, q.z - p.z) < POLE_GAP,
    );
  };
  /** The first sample at or past t. */
  const indexAt = (t: number) => {
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((ts[mid] ?? 0) < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const closest = (from: number, to: number, target: number) => {
    let best: number | undefined;
    for (let i = indexAt(from); i < n && (ts[i] ?? 0) <= to; i += 1)
      if (
        legal(i) &&
        (best === undefined ||
          Math.abs((ts[i] ?? 0) - target) < Math.abs((ts[best] ?? 0) - target))
      )
        best = i;
    return best;
  };
  const add = (i: number) => {
    chosen.push(i);
    taken.push(at(i));
  };

  const span = line.span ?? SPAN[line.kind];
  const limit = line.crossing ?? MAX_SPAN;
  const first = closest(0, span, 0);
  if (first === undefined) {
    fault(at(0), 'no legal spot for its first pole within a span of its start');
    return [];
  }
  add(first);
  for (;;) {
    const prev = chosen[chosen.length - 1] ?? 0;
    const tp = ts[prev] ?? 0;
    if (length - tp < MIN_SPAN) break;
    if (length - tp <= span) {
      const end = closest(tp + MIN_SPAN, length, length);
      if (end !== undefined) add(end);
      break;
    }
    // A long deck ahead (a river under a bridge): a pole on the near bank, then the far bank.
    let deck: number | undefined;
    for (let i = prev + 1; i < n && (ts[i] ?? 0) <= tp + span + SLIDE; i += 1)
      if (isDeck(problem(i))) {
        deck = i;
        break;
      }
    if (deck !== undefined) {
      let end = deck;
      while (end < n - 1 && isDeck(problem(end))) end += 1;
      const run = (ts[end] ?? 0) - (ts[deck] ?? 0);
      if (run > DECK_RUN) {
        const bank = closest(tp + MIN_SPAN, ts[deck] ?? 0, ts[deck] ?? 0);
        if (bank !== undefined) {
          add(bank);
          continue;
        }
        const far = closest(ts[end] ?? 0, tp + limit, ts[end] ?? 0);
        if (far !== undefined) {
          add(far);
          continue;
        }
        fault(at(deck), `no legal spot on the far bank within ${limit} m`);
        const beyond = closest(ts[end] ?? 0, length, ts[end] ?? 0);
        if (beyond === undefined) break;
        add(beyond);
        continue;
      }
    }
    const target = tp + span;
    const reach = Math.min(tp + MAX_SPAN, length);
    const pick =
      closest(
        Math.max(tp + MIN_SPAN, target - SLIDE),
        Math.min(target + SLIDE, reach),
        target,
      ) ?? closest(tp + MIN_SPAN, reach, target);
    if (pick !== undefined) {
      add(pick);
      continue;
    }
    fault(
      at(indexAt(target)),
      `no legal pole spot within ${MAX_SPAN} m (${problem(indexAt(target))?.what ?? 'another pole'})`,
    );
    const beyond = closest(reach, length, reach);
    if (beyond === undefined) break;
    add(beyond);
  }
  // A span whose lowest conductor would break rule 77 (over a hump, across a road) gets a pole in its middle.
  for (let k = 1; k < chosen.length; k += 1) {
    const i = chosen[k - 1] ?? 0;
    const j = chosen[k] ?? 0;
    const ti = ts[i] ?? 0;
    const tj = ts[j] ?? 0;
    if (tj - ti < 2 * MIN_SPAN || !low(at(i), at(j))) continue;
    const mid = closest(ti + MIN_SPAN, tj - MIN_SPAN, (ti + tj) / 2);
    if (mid === undefined) continue;
    chosen.splice(k, 0, mid);
    taken.push(at(mid));
    k -= 1;
  }
  return chosen.map(at);
}

/** One end of a span before its wires are hung: a pole, or a terminal's fixed points by phase. */
type End = { pole: number } | { at: Spot; points: (phase: Phase) => Point3 };

interface PlanSpan {
  line: string;
  kind: LineKind;
  a: End;
  b: End;
  tap: boolean;
}

export function compilePower(site: PowerSite): PowerNetwork {
  const config = gather(site);
  const clear = clearanceOf(site);
  const faults: PowerFault[] = [];
  const fault = (
    check: PowerFault['check'],
    place: string,
    item: string,
    at: Spot,
    message: string,
  ) => faults.push({ check, place, item, x: at.x, z: at.z, message });

  const feeders: Feeder[] = config.feeders;
  const feederById = new Map(feeders.map((f) => [f.id, f]));

  const substations: Substation[] = config.substations.map((s) => {
    const own = feeders.filter((f) => f.substation === s.id);
    const ground = site.heightAt(s.x, s.z);
    const hw = YARD.width / 2;
    const hd = YARD.depth / 2;
    return {
      id: s.id,
      place: s.place,
      name: s.name,
      x: s.x,
      z: s.z,
      ground,
      turns: s.turns,
      corners: [
        turned(s, s.turns, -hw, hd),
        turned(s, s.turns, hw, hd),
        turned(s, s.turns, hw, -hd),
        turned(s, s.turns, -hw, -hd),
      ],
      gate: turned(s, s.turns, 0, hd),
      controlRoom: controlRoomId(s.id),
      outlets: own.map((f, i) => {
        const p = turned(
          s,
          s.turns,
          (i - (own.length - 1) / 2) * YARD.outlet,
          hd,
        );
        return {
          feeder: f.id,
          at: { x: p.x, y: ground + YARD.gantry, z: p.z },
        };
      }),
    };
  });
  const substationById = new Map(substations.map((s) => [s.id, s]));
  for (const f of feeders)
    if (!substationById.has(f.substation))
      fault(
        'line-unfed',
        f.place,
        f.id,
        { x: 0, z: 0 },
        `no substation ${f.substation}`,
      );

  const transformers: Transformer[] = config.transformers.map((t) => ({
    id: t.id,
    place: t.place,
    name: t.name,
    feeder: t.feeder,
    kva: t.kva,
    x: t.x,
    z: t.z,
    ground: site.heightAt(t.x, t.z),
    turns: t.turns,
    poles: [
      turned(t, t.turns, -DP.gap / 2, 0),
      turned(t, t.turns, DP.gap / 2, 0),
    ],
    platform: DP.platform,
  }));
  const transformerById = new Map(transformers.map((t) => [t.id, t]));
  const taken: Spot[] = transformers.flatMap((t) => [...t.poles]);

  // Each line's source, and the lines in an order where a parent comes before what it feeds.
  const lineConfigs = new Map(config.lines.map((l) => [l.id, l]));
  const sourceOf = (l: Tagged<PowerLineConfig>): LineSource | string => {
    if (lineConfigs.has(l.from)) {
      const parent = lineConfigs.get(l.from);
      return parent?.kind === l.kind
        ? { kind: 'line', id: l.from }
        : `${l.from} is not an ${l.kind.toUpperCase()} line`;
    }
    if (l.kind === 'ht' && feederById.has(l.from))
      return { kind: 'feeder', id: l.from };
    if (l.kind === 'lt' && transformerById.has(l.from))
      return { kind: 'transformer', id: l.from };
    return `no ${l.kind === 'ht' ? 'feeder or HT line' : 'transformer or LT line'} ${l.from}`;
  };
  const ordered: Tagged<PowerLineConfig>[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (l: Tagged<PowerLineConfig>) => {
    if (state.get(l.id) === 'done') return;
    if (state.get(l.id) === 'visiting') return;
    state.set(l.id, 'visiting');
    const parent = config.lines.find((p) => p.id === l.from);
    if (parent) visit(parent);
    state.set(l.id, 'done');
    ordered.push(l);
  };
  config.lines.forEach(visit);

  /** Whether a wire's lowest point anywhere along it hangs under `limit` over the ground (or water). */
  const hangsUnder = (wire: Wire, limit: number) => {
    const n = Math.max(
      2,
      Math.ceil(Math.hypot(wire.b.x - wire.a.x, wire.b.z - wire.a.z)),
    );
    for (let i = 1; i < n; i += 1) {
      const p = wireAt(wire, i / n);
      if (p.y - site.heightAt(p.x, p.z) - site.land.waterAt(p.x, p.z) < limit)
        return true;
    }
    return false;
  };
  /** Whether a plain span between two pole spots would hang under rule 77 (its lowest conductor, 8 m LT poles). */
  const lowSpan = (kind: LineKind) => (a: Spot, b: Spot) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(2, Math.ceil(length));
    let across = false;
    for (let i = 1; i < n && !across; i += 1)
      across = onCarriageway(
        site.network,
        a.x + ((b.x - a.x) * i) / n,
        a.z + ((b.z - a.z) * i) / n,
      );
    const pole = across ? POLE_LENGTH.ht : POLE_LENGTH[kind];
    const lowest = (s: Spot) =>
      site.heightAt(s.x, s.z) +
      aboveGround(pole) -
      (kind === 'lt'
        ? LT_STACK.top + (LT_PHASES.length - 1) * LT_STACK.spacing
        : HT_ARM.drop);
    const wire: Wire = {
      phase: 'R',
      a: { x: a.x, y: lowest(a), z: a.z },
      b: { x: b.x, y: lowest(b), z: b.z },
      c: CATENARY[kind],
    };
    const limit = (across ? ACROSS : ALONG)[kind] + LOW_MARGIN;
    // An HT cross-arm holds its outer conductors out over the verge, which may rise beside a cut.
    const u = unit(b.x - a.x, b.z - a.z);
    const reach = kind === 'ht' ? HT_ARM.half : 0;
    return [-reach, 0, reach].some((o) =>
      hangsUnder(
        {
          ...wire,
          a: { ...wire.a, x: a.x - u.z * o, z: a.z + u.x * o },
          b: { ...wire.b, x: b.x - u.z * o, z: b.z + u.x * o },
        },
        limit,
      ),
    );
  };

  const poles: Pole[] = [];
  const lines: PowerLine[] = [];
  const lineById = new Map<string, PowerLine>();
  const planSpans: PlanSpan[] = [];
  for (const l of ordered) {
    const found = sourceOf(l);
    const source: LineSource =
      typeof found === 'string' ? { kind: 'line', id: l.from } : found;
    if (typeof found === 'string')
      fault('line-unfed', l.place, l.id, { x: 0, z: 0 }, found);
    const way = layLine(site, l);
    const own: number[] = [];
    if (typeof way === 'string')
      fault('line-unfed', l.place, l.id, { x: 0, z: 0 }, way);
    else {
      const spots = placePoles(
        way,
        l,
        (x, z) => clear(x, z, POLE_RADIUS),
        taken,
        (at, message) => fault('pole-clearance', l.place, l.id, at, message),
        lowSpan(l.kind),
      );
      spots.forEach((p, k) => {
        own.push(poles.length);
        poles.push({
          id: `${l.id}/${k + 1}`,
          place: l.place,
          line: l.id,
          kind: 'rcc',
          role: 'line',
          length: POLE_LENGTH[l.kind],
          x: p.x,
          z: p.z,
          ground: site.heightAt(p.x, p.z),
          top: 0,
          dx: 1,
          dz: 0,
          rx: 0,
          rz: 1,
          turn: 0,
          fromSource: 0,
          seed: hashOf(`${l.id}/${k + 1}`),
        });
      });
    }
    for (let k = 1; k < own.length; k += 1)
      planSpans.push({
        line: l.id,
        kind: l.kind,
        a: { pole: own[k - 1] ?? 0 },
        b: { pole: own[k] ?? 0 },
        tap: false,
      });
    const line: PowerLine = {
      id: l.id,
      place: l.place,
      kind: l.kind,
      side: l.side,
      source,
      crossing: l.crossing ?? MAX_SPAN,
      poles: own,
    };
    lines.push(line);
    lineById.set(l.id, line);
  }

  // The config's feeder of each line (before anything physical), to find a transformer's HT poles.
  const configFeeder = (line: PowerLine, depth = 0): string | undefined => {
    if (depth > lines.length) return undefined;
    const { source } = line;
    if (source.kind === 'feeder') return source.id;
    if (source.kind === 'transformer')
      return transformerById.get(source.id)?.feeder;
    const parent = lineById.get(source.id);
    return parent ? configFeeder(parent, depth + 1) : undefined;
  };

  const plan = (end: End): Spot => {
    if ('pole' in end) {
      const p = poles[end.pole];
      return { x: p?.x ?? 0, z: p?.z ?? 0 };
    }
    return end.at;
  };
  const nearestPole = (ofLines: readonly PowerLine[], p: Spot) => {
    let best: number | undefined;
    let gap = Number.POSITIVE_INFINITY;
    for (const line of ofLines)
      for (const i of line.poles) {
        const q = poles[i];
        if (!q) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < gap) {
          gap = d;
          best = i;
        }
      }
    return best === undefined ? undefined : { pole: best, gap };
  };

  // Terminals: a feeder's gantry outlet, a transformer's HT bushings and its LT leads.
  const outletEnd = (feeder: string): End | undefined => {
    const f = feederById.get(feeder);
    const s = f ? substationById.get(f.substation) : undefined;
    const o = s?.outlets.find((each) => each.feeder === feeder);
    if (!s || !o) return undefined;
    const along = turned({ x: 0, z: 0 }, s.turns, 1, 0);
    return {
      at: { x: o.at.x, z: o.at.z },
      points: (phase) => {
        const k = HT_PHASES.indexOf(phase as (typeof HT_PHASES)[number]) - 1;
        return {
          x: o.at.x + along.x * k * OUTLET_PHASE,
          y: o.at.y,
          z: o.at.z + along.z * k * OUTLET_PHASE,
        };
      },
    };
  };
  const dpTop = (t: Transformer) => t.ground + aboveGround(DP.length);
  const transformerHt = (t: Transformer): End => {
    const along = turned({ x: 0, z: 0 }, t.turns, 1, 0);
    return {
      at: { x: t.x, z: t.z },
      points: (phase) => {
        const k = HT_PHASES.indexOf(phase as (typeof HT_PHASES)[number]) - 1;
        return {
          x: t.x + along.x * k * DP_HT_GAP,
          y: dpTop(t),
          z: t.z + along.z * k * DP_HT_GAP,
        };
      },
    };
  };
  const transformerLt = (t: Transformer, toward: Spot): End => {
    const [p, q] = t.poles;
    const foot =
      Math.hypot(p.x - toward.x, p.z - toward.z) <=
      Math.hypot(q.x - toward.x, q.z - toward.z)
        ? p
        : q;
    return {
      at: foot,
      points: (phase) => ({
        x: foot.x,
        y: dpTop(t) - DP_LT_DROP - LT_PHASES.indexOf(phase) * LT_STACK.spacing,
        z: foot.z,
      }),
    };
  };

  // Taps: each line's first pole to its source.
  const tapIndex = new Map<string, number>();
  for (const line of lines) {
    const firstIndex = line.poles[0];
    const first = firstIndex === undefined ? undefined : poles[firstIndex];
    if (firstIndex === undefined || !first) continue;
    const { source } = line;
    let from: End | undefined;
    if (source.kind === 'feeder') from = outletEnd(source.id);
    else if (source.kind === 'transformer') {
      const t = transformerById.get(source.id);
      if (t) from = transformerLt(t, first);
    } else {
      const parent = lineById.get(source.id);
      const hit = parent ? nearestPole([parent], first) : undefined;
      if (hit) from = { pole: hit.pole };
    }
    if (!from) continue;
    const gap = Math.hypot(plan(from).x - first.x, plan(from).z - first.z);
    if (gap > MAX_SPAN) {
      fault(
        'line-unfed',
        line.place,
        line.id,
        first,
        `starts ${gap.toFixed(0)} m from its source ${source.id}`,
      );
      continue;
    }
    tapIndex.set(line.id, planSpans.length);
    planSpans.push({
      line: line.id,
      kind: line.kind,
      a: from,
      b: { pole: firstIndex },
      tap: true,
    });
  }
  // Each transformer's feed from its feeder's nearest HT pole.
  const feedIndex = new Map<string, number>();
  for (const t of transformers) {
    const ofFeeder = lines.filter(
      (l) => l.kind === 'ht' && configFeeder(l) === t.feeder,
    );
    const hit = nearestPole(ofFeeder, t);
    if (!hit || hit.gap > MAX_SPAN) {
      fault(
        'line-unfed',
        t.place,
        t.id,
        t,
        hit
          ? `its nearest ${t.feeder} pole is ${hit.gap.toFixed(0)} m away`
          : `no HT line of ${t.feeder}`,
      );
      continue;
    }
    const pole = poles[hit.pole];
    feedIndex.set(t.id, planSpans.length);
    planSpans.push({
      line: pole?.line ?? '',
      kind: 'ht',
      a: { pole: hit.pole },
      b: transformerHt(t),
      tap: true,
    });
  }

  // Each span: across a carriageway, over a deck.
  const spanFlags = planSpans.map((s) => {
    const a = plan(s.a);
    const b = plan(s.b);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    let across = false;
    let crossing = false;
    const n = Math.max(1, Math.ceil(length / SPAN_STEP));
    for (let i = 1; i < n; i += 1) {
      const x = a.x + ((b.x - a.x) * i) / n;
      const z = a.z + ((b.z - a.z) * i) / n;
      if (!across && onCarriageway(site.network, x, z)) across = true;
      if (!crossing && isDeck(clear(x, z, 0))) crossing = true;
    }
    return { length, across, crossing };
  });
  // An LT pole beside a span across a road is a 9 m pole.
  planSpans.forEach((s, k) => {
    if (s.kind !== 'lt' || !spanFlags[k]?.across) return;
    for (const end of [s.a, s.b])
      if ('pole' in end) {
        const p = poles[end.pole];
        if (p) p.length = POLE_LENGTH.ht;
      }
  });

  // An LT span that would hang too low between 8 m poles (over a hump, a tap down a slope) gets 9 m poles.
  planSpans.forEach((s, k) => {
    if (s.kind !== 'lt') return;
    const lowest = (end: End): Point3 => {
      if (!('pole' in end)) return end.points('SL');
      const p = poles[end.pole];
      const y = p
        ? p.ground +
          aboveGround(p.length) -
          LT_STACK.top -
          (LT_PHASES.length - 1) * LT_STACK.spacing
        : 0;
      return { x: p?.x ?? 0, y, z: p?.z ?? 0 };
    };
    const wire: Wire = {
      phase: 'SL',
      a: lowest(s.a),
      b: lowest(s.b),
      c: CATENARY.lt,
    };
    const limit = (spanFlags[k]?.across ? ACROSS : ALONG).lt + LOW_MARGIN;
    if (!hangsUnder(wire, limit)) return;
    for (const end of [s.a, s.b])
      if ('pole' in end) {
        const p = poles[end.pole];
        if (p) p.length = POLE_LENGTH.ht;
      }
  });

  // Each pole's neighbours (the far ends of its spans), direction, turn and role.
  const neighbours = poles.map((): Spot[] => []);
  planSpans.forEach((s) => {
    if ('pole' in s.a) neighbours[s.a.pole]?.push(plan(s.b));
    if ('pole' in s.b) neighbours[s.b.pole]?.push(plan(s.a));
  });
  const resultants = poles.map((p, i) => {
    let x = 0;
    let z = 0;
    for (const q of neighbours[i] ?? []) {
      const u = unit(q.x - p.x, q.z - p.z);
      x += u.x;
      z += u.z;
    }
    return { x, z, count: neighbours[i]?.length ?? 0 };
  });
  const angleLimit = 2 * Math.sin(TURN_LIMIT / 2);
  for (const line of lines)
    line.poles.forEach((i, k) => {
      const p = poles[i];
      if (!p) return;
      const prev = poles[line.poles[k - 1] ?? -1];
      const next = poles[line.poles[k + 1] ?? -1];
      const d = unit(
        (next?.x ?? p.x) - (prev?.x ?? p.x),
        (next?.z ?? p.z) - (prev?.z ?? p.z),
      );
      p.dx = d.x;
      p.dz = d.z;
      // The road lies on the far side from the line's side: right of the way for a left-hand line.
      const sign = line.side === 'left' ? 1 : -1;
      p.rx = -d.z * sign;
      p.rz = d.x * sign;
      const r = resultants[i];
      const pull = r ? Math.hypot(r.x, r.z) : 0;
      p.turn = prev && next ? 2 * Math.asin(Math.min(1, pull / 2)) : 0;
      p.role =
        (r?.count ?? 0) <= 1 ? 'end' : pull > angleLimit ? 'angle' : 'line';
      p.kind = p.role === 'line' ? 'rcc' : 'rail';
      p.top = p.ground + aboveGround(p.length);
    });

  // Conductor attachments on poles.
  const kindOf = (pole: Pole) => lineById.get(pole.line)?.kind ?? 'lt';
  const attach = (i: number, phase: Phase): Point3 => {
    const p = poles[i];
    if (!p) return { x: 0, y: 0, z: 0 };
    if (kindOf(p) === 'lt')
      return {
        x: p.x + p.rx * LT_STACK.out,
        y: p.top - LT_STACK.top - LT_PHASES.indexOf(phase) * LT_STACK.spacing,
        z: p.z + p.rz * LT_STACK.out,
      };
    if (phase === 'Y') return { x: p.x, y: p.top + HT_ARM.top, z: p.z };
    const k = phase === 'R' ? -1 : 1;
    return {
      x: p.x - p.dz * k * HT_ARM.half,
      y: p.top - HT_ARM.drop,
      z: p.z + p.dx * k * HT_ARM.half,
    };
  };
  const endPoint = (end: End, phase: Phase) =>
    'pole' in end ? attach(end.pole, phase) : end.points(phase);

  const spans: Span[] = planSpans.map((s, k) => {
    const flags = spanFlags[k] ?? { length: 0, across: false, crossing: false };
    const phases = s.kind === 'lt' ? LT_PHASES : HT_PHASES;
    const wires: Wire[] = phases.map((phase) => ({
      phase,
      a: endPoint(s.a, phase),
      b: endPoint(s.b, phase),
      c: CATENARY[s.kind],
    }));
    return {
      line: s.line,
      kind: s.kind,
      ...('pole' in s.a ? { from: s.a.pole } : {}),
      ...('pole' in s.b ? { to: s.b.pole } : {}),
      length: flags.length,
      across: flags.across,
      crossing: flags.crossing,
      tap: s.tap,
      wires,
    };
  });
  for (const line of lines) {
    const tap = tapIndex.get(line.id);
    if (tap !== undefined) line.tap = tap;
  }
  for (const t of transformers) {
    const feed = feedIndex.get(t.id);
    if (feed !== undefined) t.feed = feed;
  }

  // The feeder of each line, traced through what is physically joined; and conductor length from the source.
  const traced = new Map<string, string | undefined>();
  const fedBy = (line: PowerLine, depth = 0): string | undefined => {
    if (traced.has(line.id)) return traced.get(line.id);
    if (depth > lines.length || line.tap === undefined) return undefined;
    const { source } = line;
    let feeder: string | undefined;
    if (source.kind === 'feeder') {
      const f = feederById.get(source.id);
      feeder = f && substationById.has(f.substation) ? f.id : undefined;
    } else if (source.kind === 'transformer') {
      const t = transformerById.get(source.id);
      const feed = t?.feed === undefined ? undefined : spans[t.feed];
      const htLine = feed ? lineById.get(feed.line) : undefined;
      feeder =
        t && htLine && fedBy(htLine, depth + 1) === t.feeder
          ? t.feeder
          : undefined;
    } else {
      const parent = lineById.get(source.id);
      feeder = parent ? fedBy(parent, depth + 1) : undefined;
    }
    traced.set(line.id, feeder);
    return feeder;
  };
  for (const line of lines) {
    const feeder = fedBy(line);
    if (feeder !== undefined) line.feeder = feeder;
    else
      fault(
        'line-unfed',
        line.place,
        line.id,
        poles[line.poles[0] ?? -1] ?? { x: 0, z: 0 },
        `does not trace to a live ${line.kind === 'ht' ? 'substation' : 'transformer'}`,
      );
    const tap = line.tap === undefined ? undefined : spans[line.tap];
    let run =
      (tap?.from === undefined ? 0 : (poles[tap.from]?.fromSource ?? 0)) +
      (tap?.length ?? 0);
    line.poles.forEach((i, k) => {
      const p = poles[i];
      if (!p) return;
      if (k > 0) {
        const q = poles[line.poles[k - 1] ?? -1];
        run += q ? Math.hypot(p.x - q.x, p.z - q.z) : 0;
      }
      p.fromSource = run;
    });
  }
  for (const t of transformers)
    if (t.feed === undefined) continue;
    else {
      const htLine = lineById.get(spans[t.feed]?.line ?? '');
      if (!htLine?.feeder || htLine.feeder !== t.feeder)
        fault(
          'line-unfed',
          t.place,
          t.id,
          t,
          `does not trace to the substation of ${t.feeder}`,
        );
    }

  // Insulators and stays.
  const insulators: Insulator[] = [];
  const stays: Stay[] = [];
  poles.forEach((p, i) => {
    const kind = kindOf(p);
    const phases = kind === 'lt' ? LT_PHASES : HT_PHASES;
    for (const phase of phases) {
      const at = attach(i, phase);
      insulators.push({
        pole: i,
        kind: kind === 'lt' ? 'shackle' : p.role === 'line' ? 'pin' : 'disc',
        phase,
        ...at,
      });
    }
    if (p.role === 'line') return;
    const r = resultants[i];
    if (!r) return;
    const away = unit(-r.x, -r.z);
    const topY = p.top - STAY.below;
    const swing = (turn: number, reach: number): Spot => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      return {
        x: p.x + (away.x * c - away.z * s) * reach,
        z: p.z + (away.x * s + away.z * c) * reach,
      };
    };
    const legalFoot = (f: Spot) => clear(f.x, f.z, STAY.block) === undefined;
    const anchor = STAY_TURNS.map((t) => swing(t, STAY.lead)).find(legalFoot);
    const strut = anchor
      ? undefined
      : STAY_TURNS.map((t) => swing(t, -STRUT)).find(legalFoot);
    const useStrut = strut !== undefined;
    // Neither fits: the straight stay stays, for checkWorld to report.
    const foot = anchor ?? strut ?? swing(0, STAY.lead);
    const footY = site.heightAt(foot.x, foot.z);
    const top = { x: p.x, y: topY, z: p.z };
    const share = STAY.egg / Math.max(STAY.egg, topY - footY);
    stays.push({
      pole: i,
      kind: useStrut ? 'strut' : 'stay',
      top,
      foot: { x: foot.x, y: footY, z: foot.z },
      ...(useStrut
        ? {}
        : {
            egg: {
              x: foot.x + (p.x - foot.x) * share,
              y: footY + STAY.egg,
              z: foot.z + (p.z - foot.z) * share,
            },
          }),
    });
  });

  // Service drops to wired plots.
  const ltPoles = poles.flatMap((p, i) => (kindOf(p) === 'lt' ? [i] : []));
  const drops: ServiceDrop[] = [];
  for (const { place, plot, placed } of site.plots) {
    if (!(plot.building.fixtures ?? []).some((f) => WIRED_FIXTURES.has(f.kind)))
      continue;
    const walls = placed.solids.filter((b) => b.part === 'wall');
    let best: ServiceDrop | undefined;
    for (const i of ltPoles) {
      const p = poles[i];
      if (!p) continue;
      if (
        Math.abs(p.x - plot.x) > SERVICE_REACH + 30 ||
        Math.abs(p.z - plot.z) > SERVICE_REACH + 30
      )
        continue;
      let wall: { x: number; y: number; z: number; d: number } | undefined;
      for (const b of walls) {
        const x = Math.max(b.minX, Math.min(b.maxX, p.x));
        const z = Math.max(b.minZ, Math.min(b.maxZ, p.z));
        const d = Math.hypot(x - p.x, z - p.z);
        if (!wall || d < wall.d) wall = { x, y: b.maxY - 0.2, z, d };
      }
      if (!wall || wall.d > SERVICE_REACH || (best && wall.d >= best.length))
        continue;
      const n = Math.ceil(wall.d / SPAN_STEP);
      let crosses = false;
      for (let k = 1; k < n && !crosses; k += 1)
        crosses = onCarriageway(
          site.network,
          p.x + ((wall.x - p.x) * k) / n,
          p.z + ((wall.z - p.z) * k) / n,
        );
      if (crosses) continue;
      const u = unit(wall.x - p.x, wall.z - p.z);
      best = {
        plot: plot.id,
        place,
        pole: i,
        from: {
          x: p.x + u.x * LT_STACK.out,
          y:
            p.top -
            LT_STACK.top -
            (LT_PHASES.length - 1) * LT_STACK.spacing -
            0.2,
          z: p.z + u.z * LT_STACK.out,
        },
        to: { x: wall.x, y: wall.y, z: wall.z },
        length: wall.d,
      };
    }
    if (best) drops.push(best);
    else
      fault(
        'plot-unwired',
        place,
        plot.id,
        plot,
        `no LT pole within ${SERVICE_REACH} m whose drop keeps off the road`,
      );
  }

  // Street lamps: every named junction, and the extras.
  const lamps: Lamp[] = [];
  const lampOn = (
    id: string,
    place: string,
    near: Spot,
    fitting: Lamp['fitting'],
  ) => {
    let best: number | undefined;
    let gap = LAMP_REACH;
    for (const i of ltPoles) {
      const p = poles[i];
      if (!p) continue;
      const d = Math.hypot(p.x - near.x, p.z - near.z);
      if (d <= gap) {
        gap = d;
        best = i;
      }
    }
    const p = best === undefined ? undefined : poles[best];
    if (best === undefined || !p) {
      fault(
        'line-unfed',
        place,
        id,
        near,
        `no LT pole within ${LAMP_REACH} m for its street lamp`,
      );
      return;
    }
    const feeder = lineById.get(p.line)?.feeder;
    lamps.push({
      id,
      place,
      pole: best,
      fitting,
      x: p.x + p.rx * LAMP_ARM,
      y: p.ground + LAMP_HEIGHT,
      z: p.z + p.rz * LAMP_ARM,
      ...(feeder === undefined ? {} : { feeder }),
      fromSource: p.fromSource,
    });
  };
  for (const node of config.nodes) {
    const built = site.network.nodes.find((n) => n.id === node.id);
    if (node.name !== undefined && built?.junction)
      lampOn(`lamp-${node.id}`, node.place, built, 'tube');
  }
  for (const l of config.lamps) {
    const road = site.network.roads.find((r) => r.id === l.road);
    if (!road) {
      fault('line-unfed', l.place, l.id, { x: 0, z: 0 }, `no road ${l.road}`);
      continue;
    }
    const side: LineSide = l.side;
    const p = pointOn(
      road,
      alongOf(road, l.at),
      (side === 'right' ? 1 : -1) * poleOffset(road),
    );
    lampOn(
      l.id,
      l.place,
      p,
      l.fitting ?? (road.kind === 'main' ? 'tube' : 'bulb'),
    );
  }

  return {
    feeders,
    substations,
    transformers,
    lines,
    poles,
    spans,
    insulators,
    stays,
    drops,
    lamps,
    faults,
  };
}
