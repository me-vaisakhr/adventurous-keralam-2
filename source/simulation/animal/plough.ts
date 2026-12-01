/**
 * Ploughing one paddy plot with a pair (art/records/m13-ox.md): back and forth along the plot's length in lanes a
 * furrow apart, turning on the headland; the next pass across the last; three passes in all; then, flooded, puddled
 * twice (churned to mud in 5–10 cm of water); last, levelled with the maram plank, the ploughman standing on it.
 * A grid over the plot remembers what was done to each patch of ground: the drawing shows furrows, churned mud or a
 * smooth level from it, and the world can save it. Plain data. Pure.
 */
import type { PloughStep } from './draught-day.js';

export interface PloughPlot {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const PLOUGH = {
  /** Lanes a furrow apart (m); the slice of soil the share turns over, as wide as a lane (m); the plank's width (m). */
  lane: 0.35,
  share: 0.35,
  plank: 1.6,
  /** The grid's cells (m). */
  cell: 0.25,
  /** The headland kept clear for the turns, from the bunds (m). */
  inset: 0.6,
  /** The order of passes: ploughed along, across, along; puddled twice; levelled. */
  order: ['plough', 'cross', 'plough', 'puddle', 'puddle', 'level'] as const,
  /** Levelled over this share of the plot, it is ready for transplanting. */
  ready: 0.75,
} as const;

export interface PloughJob {
  plot: PloughPlot;
  columns: number;
  rows: number;
  /** Per cell: times ploughed, times puddled, levelled (0/1), and the pass that last touched it. */
  ploughed: number[];
  puddled: number[];
  levelled: number[];
  touched: number[];
  /** The pass under way (an index into `PLOUGH.order`), or the order's length when done. */
  pass: number;
}

export function newPloughJob(plot: PloughPlot): PloughJob {
  const columns = Math.max(1, Math.ceil((plot.maxX - plot.minX) / PLOUGH.cell));
  const rows = Math.max(1, Math.ceil((plot.maxZ - plot.minZ) / PLOUGH.cell));
  const zeros = () => Array.from({ length: columns * rows }, () => 0);
  return {
    plot,
    columns,
    rows,
    ploughed: zeros(),
    puddled: zeros(),
    levelled: zeros(),
    touched: zeros().map(() => -1),
    pass: 0,
  };
}

/** The step under way, or done. */
export function jobStep(job: PloughJob): PloughStep | 'done' {
  return PLOUGH.order[job.pass] ?? 'done';
}

/** On to the next pass (the team has finished its lanes). */
export function nextPass(job: PloughJob): void {
  job.pass = Math.min(PLOUGH.order.length, job.pass + 1);
}

/**
 * The lanes for a step as a path of waypoints for the share: back and forth along the plot's length (z) to plough,
 * puddle and level, across it (x) for the cross pass; inset from the bunds for the headland turns.
 */
export function ploughLanes(
  plot: PloughPlot,
  step: PloughStep,
): { x: number; z: number }[] {
  const across = step === 'cross';
  const spacing = step === 'level' ? PLOUGH.plank : PLOUGH.lane;
  const lo = (across ? plot.minZ : plot.minX) + PLOUGH.inset;
  const hi = (across ? plot.maxZ : plot.maxX) - PLOUGH.inset;
  const from = (across ? plot.minX : plot.minZ) + PLOUGH.inset;
  const to = (across ? plot.maxX : plot.maxZ) - PLOUGH.inset;
  const points: { x: number; z: number }[] = [];
  const lanes = Math.max(1, Math.floor((hi - lo) / spacing) + 1);
  for (let i = 0; i < lanes; i += 1) {
    const at = lo + i * spacing;
    const [a, b] = i % 2 === 0 ? [from, to] : [to, from];
    for (const along of [a, b])
      points.push(across ? { x: along, z: at } : { x: at, z: along });
  }
  return points;
}

/** Mark the ground the share (or the plank) passes over at (x, z), going `heading`, in the pass under way. */
export function markShare(
  job: PloughJob,
  x: number,
  z: number,
  heading: number,
): void {
  const step = jobStep(job);
  if (step === 'done') return;
  const half = (step === 'level' ? PLOUGH.plank : PLOUGH.share) / 2;
  // Across the way it goes: its left (heading + 90°) and right.
  const lx = -Math.sin(heading);
  const lz = -Math.cos(heading);
  const n = Math.max(1, Math.ceil((half * 2) / (PLOUGH.cell * 0.5)));
  for (let k = 0; k <= n; k += 1) {
    const s = -half + (k / n) * half * 2;
    const cx = Math.floor((x + lx * s - job.plot.minX) / PLOUGH.cell);
    const cz = Math.floor((z + lz * s - job.plot.minZ) / PLOUGH.cell);
    if (cx < 0 || cz < 0 || cx >= job.columns || cz >= job.rows) continue;
    const i = cz * job.columns + cx;
    if (job.touched[i] === job.pass) continue;
    job.touched[i] = job.pass;
    if (step === 'level') job.levelled[i] = 1;
    else if (step === 'puddle') job.puddled[i] = (job.puddled[i] ?? 0) + 1;
    else job.ploughed[i] = (job.ploughed[i] ?? 0) + 1;
  }
}

/** The share of the plot's cells with something done: ploughed, puddled or levelled. */
export function coverage(
  job: PloughJob,
  of: 'ploughed' | 'puddled' | 'levelled',
): number {
  const cells = job[of];
  return cells.filter((v) => v > 0).length / cells.length;
}

/** Levelled enough to transplant into. */
export function plotReady(job: PloughJob): boolean {
  return coverage(job, 'levelled') >= PLOUGH.ready;
}
