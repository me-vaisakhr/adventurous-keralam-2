import type { Box, BuildingLayout } from './layout.js';
import { inGable, inRoof, type RoofSurface } from './roof.js';

/**
 * The no-gap, no-overlap rules (brief section 3), as checks over a layout. Each returns what fails it, empty when
 * the building is sound. `checkBuilding` runs them all.
 */

const OVERLAP = 0.001;
const SEAM_STEP = 0.05;
const MAX_FIT_PLAY = 0.005;

export interface BuildingReport {
  /** Pairs of solids sharing volume, and solids poking into a roof or gable. */
  overlaps: string[];
  /** Rays from inside a room that reach outside other than through an opening. */
  leaks: string[];
  /** Points on the enclosure's outer faces with no wall, gable or opening behind them. */
  seams: string[];
  /** Openings their shut leaves do not fill. */
  fits: string[];
  /** Doorways, steps and leaves outside their limits. */
  clearances: string[];
}

export function checkBuilding(layout: BuildingLayout): BuildingReport {
  return {
    overlaps: overlaps(layout),
    leaks: leaks(layout),
    seams: seams(layout),
    fits: fits(layout),
    clearances: clearances(layout),
  };
}

/** Whether a report has no failures. */
export const sound = (report: BuildingReport): boolean =>
  Object.values(report).every((list: string[]) => list.length === 0);

const shared = (a0: number, a1: number, b0: number, b1: number) =>
  Math.min(a1, b1) - Math.max(a0, b0);

export function overlaps(layout: BuildingLayout): string[] {
  const out: string[] = [];
  const { boxes } = layout;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (!a) continue;
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (!b) continue;
      if (
        shared(a.minX, a.maxX, b.minX, b.maxX) > OVERLAP &&
        shared(a.minY, a.maxY, b.minY, b.maxY) > OVERLAP &&
        shared(a.minZ, a.maxZ, b.minZ, b.maxZ) > OVERLAP
      )
        out.push(`${a.name} × ${b.name}`);
    }
  }
  // Solids into a roof slab or a gable: sample each box's top face and upper corners.
  for (const box of boxes)
    for (const p of topSamples(box)) {
      for (const roof of layout.roofs)
        if (inRoof(roof, p.x, p.y, p.z, OVERLAP)) {
          out.push(`${box.name} × ${roof.id}`);
          break;
        }
      for (const gable of layout.gables) {
        const roof = roofOf(layout, gable.roof);
        if (roof && inGable(gable, roof, p.x, p.y, p.z, OVERLAP)) {
          out.push(`${box.name} × ${gable.id}`);
          break;
        }
      }
    }
  // Plank stacks stand clear of every solid.
  for (const plank of layout.planks)
    for (const b of boxes)
      if (
        shared(plank.stack.minX, plank.stack.maxX, b.minX, b.maxX) > OVERLAP &&
        shared(plank.stack.minY, plank.stack.maxY, b.minY, b.maxY) > OVERLAP &&
        shared(plank.stack.minZ, plank.stack.maxZ, b.minZ, b.maxZ) > OVERLAP
      )
        out.push(`${plank.stack.name} × ${b.name}`);
  // A lean-to under the main roof: its top surface stays below the roof's underside.
  for (const roof of layout.roofs)
    for (const other of layout.roofs) {
      if (roof === other) continue;
      for (let i = 0; i <= 10; i++)
        for (let j = 0; j <= 10; j++) {
          const x = roof.minX + ((roof.maxX - roof.minX) * i) / 10;
          const z = roof.minZ + ((roof.maxZ - roof.minZ) * j) / 10;
          const p = surfaceTop(roof, x, z);
          if (p !== undefined && inRoof(other, x, p - OVERLAP, z, OVERLAP))
            out.push(`${roof.id} × ${other.id}`);
        }
    }
  return [...new Set(out)];
}

function surfaceTop(roof: RoofSurface, x: number, z: number) {
  const inset = 1e-4;
  const cx = Math.min(Math.max(x, roof.minX + inset), roof.maxX - inset);
  const cz = Math.min(Math.max(z, roof.minZ + inset), roof.maxZ - inset);
  for (let y = 0; y < 30; y += 0.005)
    if (inRoof(roof, cx, y, cz)) return y + roof.thickness;
  return undefined;
}

function topSamples(box: Box) {
  const out: { x: number; y: number; z: number }[] = [];
  const nx = Math.max(1, Math.ceil((box.maxX - box.minX) / 0.1));
  const nz = Math.max(1, Math.ceil((box.maxZ - box.minZ) / 0.1));
  const y = box.maxY - OVERLAP * 2;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++)
      out.push({
        x: box.minX + ((box.maxX - box.minX) * i) / nx,
        y,
        z: box.minZ + ((box.maxZ - box.minZ) * j) / nz,
      });
  return out;
}

const roofOf = (layout: BuildingLayout, id: string) =>
  layout.roofs.find((roof) => roof.id === id);

/** The distance along a ray to where it enters a box, or Infinity. */
function enter(
  o: { x: number; y: number; z: number },
  d: { x: number; y: number; z: number },
  b: Box,
): number {
  let t0 = 0;
  let t1 = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const min = axis === 'x' ? b.minX : axis === 'y' ? b.minY : b.minZ;
    const max = axis === 'x' ? b.maxX : axis === 'y' ? b.maxY : b.maxZ;
    const od = o[axis];
    const dd = d[axis];
    if (Math.abs(dd) < 1e-12) {
      if (od <= min || od >= max) return Infinity;
      continue;
    }
    let a = (min - od) / dd;
    let c = (max - od) / dd;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

/** Ray directions: the 26 grid neighbours and 40 more spread over the sphere. */
function directions() {
  const out: { x: number; y: number; z: number }[] = [];
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1])
        if (x || y || z) {
          const l = Math.hypot(x, y, z);
          out.push({ x: x / l, y: y / l, z: z / l });
        }
  const n = 40;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    out.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r });
  }
  return out;
}
const RAYS = directions();

export function leaks(layout: BuildingLayout): string[] {
  const out: string[] = [];
  const holes = layout.openings.map((o) => o.hole);
  const reach = 40;
  for (const room of layout.rooms)
    for (const fx of [0.2, 0.5, 0.8])
      for (const fz of [0.2, 0.5, 0.8])
        for (const fy of [0.3, 0.9]) {
          const o = {
            x: room.minX + (room.maxX - room.minX) * fx,
            y: room.minY + (room.maxY - room.minY) * fy,
            z: room.minZ + (room.maxZ - room.minZ) * fz,
          };
          for (const d of RAYS) {
            let solid = Infinity;
            for (const b of layout.boxes)
              solid = Math.min(solid, enter(o, d, b));
            let opening = Infinity;
            for (const h of holes) opening = Math.min(opening, enter(o, d, h));
            // Roofs and gables: march (they are sloped).
            let sloped = Infinity;
            for (let s = 0; s < Math.min(reach, solid, opening); s += 0.01) {
              const x = o.x + d.x * s;
              const y = o.y + d.y * s;
              const z = o.z + d.z * s;
              if (
                layout.roofs.some((r) => inRoof(r, x, y, z)) ||
                layout.gables.some((g) => {
                  const r = roofOf(layout, g.roof);
                  return r !== undefined && inGable(g, r, x, y, z);
                })
              ) {
                sloped = s;
                break;
              }
            }
            if (Math.min(solid, opening, sloped) === Infinity)
              out.push(
                `${room.id} at (${o.x.toFixed(2)}, ${o.y.toFixed(2)}, ${o.z.toFixed(2)}) toward (${d.x.toFixed(2)}, ${d.y.toFixed(2)}, ${d.z.toFixed(2)})`,
              );
          }
        }
  return out;
}

export function seams(layout: BuildingLayout): string[] {
  const out: string[] = [];
  const { x: X, z: Z } = layout.half;
  const holes = layout.openings.map((o) => o.hole);
  const walls = layout.boxes.filter((b) => b.part === 'wall');
  if (!walls.length) return out;
  const top = Math.max(...walls.map((b) => b.maxY));
  const bottom = Math.min(...walls.map((b) => b.minY));
  const inset = 0.002;
  const faces = [
    {
      name: 'front',
      at: (a: number, y: number) => ({ x: a, y, z: Z - inset }),
      from: -X,
      to: X,
    },
    {
      name: 'back',
      at: (a: number, y: number) => ({ x: a, y, z: -Z + inset }),
      from: -X,
      to: X,
    },
    {
      name: 'left',
      at: (a: number, y: number) => ({ x: -X + inset, y, z: a }),
      from: -Z,
      to: Z,
    },
    {
      name: 'right',
      at: (a: number, y: number) => ({ x: X - inset, y, z: a }),
      from: -Z,
      to: Z,
    },
  ];
  const inside = (b: Box, p: { x: number; y: number; z: number }) =>
    p.x > b.minX &&
    p.x < b.maxX &&
    p.y > b.minY &&
    p.y < b.maxY &&
    p.z > b.minZ &&
    p.z < b.maxZ;
  const open = new Set(layout.config.open ?? []);
  for (const face of faces) {
    if (open.has(face.name as 'front')) continue;
    const near = layout.boxes.filter((b) =>
      face.name === 'front'
        ? b.maxZ >= Z - 0.01 && b.minZ <= Z
        : face.name === 'back'
          ? b.minZ <= -Z + 0.01 && b.maxZ >= -Z
          : face.name === 'left'
            ? b.minX <= -X + 0.01 && b.maxX >= -X
            : b.maxX >= X - 0.01 && b.minX <= X,
    );
    for (let a = face.from + SEAM_STEP / 2; a < face.to; a += SEAM_STEP)
      for (let y = bottom + SEAM_STEP / 2; y < top; y += SEAM_STEP) {
        const p = face.at(a, y);
        if (near.some((b) => inside(b, p)) || holes.some((h) => inside(h, p)))
          continue;
        out.push(`${face.name} at ${a.toFixed(2)} m, ${y.toFixed(2)} m up`);
      }
  }
  return out;
}

export function fits(layout: BuildingLayout): string[] {
  const out: string[] = [];
  for (const opening of layout.openings) {
    const own = layout.leaves.filter((l) => l.opening === opening.id);
    const c = opening.clear;
    const width = Math.max(c.maxX - c.minX, c.maxZ - c.minZ);
    const height = c.maxY - c.minY;
    const slots = layout.planks
      .filter((p) => p.opening === opening.id)
      .map((p) => p.slot);
    if (opening.kind === 'shopfront') {
      const across = slots.reduce(
        (sum, b) => sum + Math.max(b.maxX - b.minX, b.maxZ - b.minZ),
        0,
      );
      if (width - across > MAX_FIT_PLAY * (slots.length + 1))
        out.push(
          `${opening.id}: planks leave ${((width - across) * 1000).toFixed(0)} mm open`,
        );
      for (const b of slots)
        if (height - (b.maxY - b.minY) > MAX_FIT_PLAY * 2)
          out.push(`${b.name}: short`);
      continue;
    }
    const covered = own.reduce((sum, l) => sum + l.width, 0);
    // Each gap (either side, and between a pair of leaves) at most MAX_FIT_PLAY.
    if (width - covered > MAX_FIT_PLAY * (own.length + 1))
      out.push(
        `${opening.id}: ${((width - covered) * 1000).toFixed(0)} mm uncovered across`,
      );
    for (const leaf of own)
      if (height - leaf.height > MAX_FIT_PLAY * 2)
        out.push(
          `${leaf.id}: ${((height - leaf.height) * 1000).toFixed(0)} mm short`,
        );
  }
  return out;
}

export function clearances(layout: BuildingLayout): string[] {
  const out: string[] = [];
  for (const opening of layout.openings) {
    if (opening.kind === 'window' || opening.kind === 'hatch') continue;
    const c = opening.clear;
    const width = Math.max(c.maxX - c.minX, c.maxZ - c.minZ);
    if (width < 0.8 - 1e-9)
      out.push(`${opening.id}: ${width.toFixed(2)} m wide`);
    if (c.maxY - c.minY < 1.9 - 1e-9)
      out.push(`${opening.id}: ${(c.maxY - c.minY).toFixed(2)} m high`);
  }
  for (const flight of layout.flights) {
    if (flight.run === 0) continue;
    if (flight.rise < 0.15 - 1e-9 || flight.rise > 0.2 + 1e-9)
      out.push(`${flight.id}: ${(flight.rise * 100).toFixed(1)} cm risers`);
    if (flight.tread < 0.25) out.push(`${flight.id}: ${flight.tread} m treads`);
  }
  // Knee room: 35 cm clear in front of every seat, 40 cm wide, from the floor to the seat.
  const solids = [...layout.boxes, ...layout.planks.map((p) => p.stack)];
  for (const seat of layout.seats) {
    const reach = seat.depth / 2 + 0.35;
    const cx = seat.x + (seat.facing.x * (seat.depth / 2 + reach)) / 2;
    const cz = seat.z + (seat.facing.z * (seat.depth / 2 + reach)) / 2;
    const along = (reach - seat.depth / 2) / 2;
    const knee = {
      minX: cx - (seat.facing.x ? along : 0.2),
      maxX: cx + (seat.facing.x ? along : 0.2),
      minY: seat.y - seat.height + 0.05,
      maxY: seat.y - 0.03,
      minZ: cz - (seat.facing.z ? along : 0.2),
      maxZ: cz + (seat.facing.z ? along : 0.2),
    };
    const hit = solids.find(
      (b) =>
        shared(knee.minX, knee.maxX, b.minX, b.maxX) > OVERLAP &&
        shared(knee.minY, knee.maxY, b.minY, b.maxY) > OVERLAP &&
        shared(knee.minZ, knee.maxZ, b.minZ, b.maxZ) > OVERLAP,
    );
    if (hit) out.push(`${seat.id}: no knee room (${hit.name})`);
  }
  for (const leaf of layout.leaves) {
    const degrees = (Math.abs(leaf.turn) * leaf.rest * 180) / Math.PI;
    if (degrees < 80) out.push(`${leaf.id}: opens only ${degrees.toFixed(0)}°`);
  }
  return out;
}
