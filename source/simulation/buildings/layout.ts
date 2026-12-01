import {
  FRAME,
  OPENING_SIZES,
  PIER,
  PLAY,
  ROOF_THICKNESS,
  snap,
  type BuildingConfig,
  type Face,
  type OpeningKind,
  type RoofKind,
} from './config.js';
import { makeFurniture, type FurnitureUse } from '../furniture/index.js';
import { undersideAt, type Gable, type RoofSurface } from './roof.js';

/**
 * A building's layout: everything solid as axis-aligned boxes in the building's frame (config.ts), the roofs and
 * gables as surfaces (roof.ts), and what people use: openings with their leaves, seats and stair flights. The server
 * collides with these, the tests check them and the client draws them, so the three cannot drift apart.
 *
 * How joints close (the brief's section 3):
 * - The front and back walls run the full width and own the corners; the side walls stop at their inner faces.
 * - An opening is a hole cut from its wall: the wall is split into piers, a sill piece and a lintel piece round it.
 *   Its frame fills the hole's rim, its leaves the frame's clear opening less their play.
 * - A roof's underside meets every wall's outer face at the wall plate (its eave is set so); gables fill the ends.
 */

export type PartKind =
  | 'plinth'
  | 'wall'
  | 'frame'
  | 'bars'
  | 'pillar'
  | 'beam'
  | 'step'
  | 'thinna'
  | 'slab'
  | 'parapet'
  | 'stair'
  | 'fixture'
  | 'sign';

export interface Box {
  name: string;
  part: PartKind;
  material: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface Plan {
  x: number;
  z: number;
}

export interface Opening {
  id: string;
  face: Face;
  kind: OpeningKind;
  storey: number;
  /** The hole cut from the wall, the wall's full depth. */
  hole: Box;
  /** The clear opening inside the frame. */
  clear: Box;
}

/** A hinged leaf: a door leaf or a window shutter. Shut, it lies from `hinge` along `shut` across its opening. */
export interface Leaf {
  id: string;
  opening: string;
  kind: 'door' | 'shutter';
  hinge: Plan;
  /** Unit plan direction from the hinge across the opening, shut. */
  shut: Plan;
  width: number;
  bottom: number;
  height: number;
  thickness: number;
  /** Turn about +y from shut to fully open (radians, signed). */
  turn: number;
  /** How far it opens before a wall, pillar or seat stops it (share of `turn`). */
  rest: number;
}

export interface Seat {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Unit plan direction a sitter faces. */
  facing: Plan;
  height: number;
  depth: number;
}

/** A straight flight of steps: its foot's middle, the way up, its run, and its heights. */
export interface Flight {
  id: string;
  start: Plan;
  direction: Plan;
  run: number;
  width: number;
  bottom: number;
  top: number;
  rise: number;
  tread: number;
}

/** A room's air, for the leak test: the inside of a storey's walls. */
export interface Room {
  id: string;
  storey: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * One numbered plank of a shopfront: where it stands shut (`slot`, in the channel) and where it stands stacked
 * inside (`stack`). It fits only its own slot. Planks are moved, not solid in the layout's boxes.
 */
export interface Plank {
  id: string;
  opening: string;
  /** Painted on it, 1 from the left seen from outside. */
  number: number;
  slot: Box;
  stack: Box;
}

/** A place a person uses something from: a counter, a switch, a lamp or fan's hanging point, a counter window. */
export interface Socket {
  /** A machine's turning wheel: its radius and the plan axis it turns on. */
  wheel?: { radius: number; axis: Plan };
  id: string;
  kind: FurnitureUse['kind'] | 'serve';
  x: number;
  y: number;
  z: number;
  facing: Plan;
}

/** A painted signboard: its board is in `boxes` (part `sign`); this is what is painted on its outer face. */
export interface Sign {
  id: string;
  box: string;
  malayalam: string;
  english: string;
  ground: number;
  ink: number;
  /** The way its painted face looks. */
  facing: Plan;
}

export interface BuildingLayout {
  config: BuildingConfig;
  /** The enclosure's outer half-width and half-depth, on the grid (m). */
  half: { x: number; z: number };
  boxes: Box[];
  roofs: RoofSurface[];
  gables: Gable[];
  openings: Opening[];
  leaves: Leaf[];
  seats: Seat[];
  flights: Flight[];
  rooms: Room[];
  planks: Plank[];
  sockets: Socket[];
  signs: Sign[];
}

/** A config the kit cannot build, and why. */
export class LayoutError extends Error {
  override name = 'LayoutError';
}

/** Floor slab between storeys, and a terrace or veranda slab (m). */
const SLAB = 0.15;
/** Concrete above every opening's hole before the wall plate (m). */
const LINTEL = 0.15;
const LEAF = 0.04;
const BAR = 0.016;
const BAR_GAP = 0.12;
/** A counter window's grille stops this far above its sill, for passing goods and cards (m). */
const PASS_SLOT = 0.1;
/** Plank shutter: widest plank, its thickness, and the gap between stacked planks (m). */
const PLANK = { widest: 0.3, thickness: 0.035, stackGap: 0.005 };
const PILLAR = 0.25;
const BEAM = 0.2;
const PARAPET = 0.15;
const PARAPET_HEIGHT = 0.9;
const RAIL_HEIGHT = 0.9;
const MAX_RISE = 0.18;
const MIN_RISE = 0.15;
const STEEPEST_RISE = 0.2;
const TREAD = 0.3;
const STAIR_TREAD = 0.27;
const STAIR_WIDTH = 1.0;
const LANDING = 1.0;
const THINNA = { height: 0.45, depth: 0.6, seat: 0.6 };
const LEAN_TO = { pitch: 15, overhang: 0.5 };
/** Clear gap a lean-to keeps under the main roof's eave (m). */
const UNDER_EAVE = 0.02;
/** Least head height under a veranda beam (m). */
const HEADROOM = 1.9;

interface FaceFrame {
  /** Outward normal and the along direction (right, seen from outside). */
  normal: Plan;
  along: Plan;
  /** The run's ends along `along` (from the face's middle). */
  from: number;
  to: number;
  /** The wall slab's outer and inner plane positions along the normal axis. */
  outer: number;
  inner: number;
}

function faceFrame(face: Face, X: number, Z: number, t: number): FaceFrame {
  switch (face) {
    case 'front':
      return {
        normal: { x: 0, z: 1 },
        along: { x: 1, z: 0 },
        from: -X,
        to: X,
        outer: Z,
        inner: Z - t,
      };
    case 'back':
      return {
        normal: { x: 0, z: -1 },
        along: { x: -1, z: 0 },
        from: -X,
        to: X,
        outer: -Z,
        inner: -Z + t,
      };
    case 'right':
      return {
        normal: { x: 1, z: 0 },
        along: { x: 0, z: -1 },
        from: -Z + t,
        to: Z - t,
        outer: X,
        inner: X - t,
      };
    case 'left':
      return {
        normal: { x: -1, z: 0 },
        along: { x: 0, z: 1 },
        from: -Z + t,
        to: Z - t,
        outer: -X,
        inner: -X + t,
      };
  }
}

/** A point on a face: `a` along it, `d` along its normal axis (absolute plane position). */
function facePoint(frame: FaceFrame, a: number, d: number): Plan {
  if (frame.normal.x === 0) return { x: a * frame.along.x, z: d };
  return { x: d, z: a * frame.along.z };
}

/** A box on a face between along `a0..a1`, heights `y0..y1`, and normal-axis planes `d0..d1`. */
function faceBox(
  frame: FaceFrame,
  name: string,
  part: PartKind,
  material: string,
  a0: number,
  a1: number,
  y0: number,
  y1: number,
  d0: number,
  d1: number,
): Box {
  const p = facePoint(frame, a0, d0);
  const q = facePoint(frame, a1, d1);
  return {
    name,
    part,
    material,
    minX: Math.min(p.x, q.x),
    maxX: Math.max(p.x, q.x),
    minY: y0,
    maxY: y1,
    minZ: Math.min(p.z, q.z),
    maxZ: Math.max(p.z, q.z),
  };
}

interface Cut {
  id: string;
  kind: OpeningKind;
  at: number;
  clearWidth: number;
  clearHeight: number;
  sill: number;
  /** Hole along and heights. */
  a0: number;
  a1: number;
  y0: number;
  y1: number;
  stack?: { face: Face; at: number };
}

const tiled = (kind: RoofKind): boolean =>
  kind === 'tile-hip' || kind === 'tile-gable';

/** Turn a config into its layout, or throw a LayoutError naming what does not fit. */
export function layoutBuilding(config: BuildingConfig): BuildingLayout {
  const X = snap(config.width / 2);
  const Z = snap(config.depth / 2);
  const t = snap(config.wall.thickness);
  const plinth = snap(config.plinth);
  const fh = snap(config.floorHeight);
  const wallMaterial = config.wall.material;
  const boxes: Box[] = [];
  const openings: Opening[] = [];
  const leaves: Leaf[] = [];
  const seats: Seat[] = [];
  const flights: Flight[] = [];
  const rooms: Room[] = [];
  const roofs: RoofSurface[] = [];
  const gables: Gable[] = [];
  const planks: Plank[] = [];
  const sockets: Socket[] = [];
  const signs: Sign[] = [];
  if (X < 1 || Z < 1) throw new LayoutError('Too small: under 2 m a side');

  const veranda = config.veranda;
  const vd = veranda ? snap(veranda.depth) : 0;
  const front = Z + vd;

  // Plinth under the enclosure and the veranda.
  boxes.push({
    name: 'plinth',
    part: 'plinth',
    material: 'plinth',
    minX: -X,
    maxX: X,
    minY: 0,
    maxY: plinth,
    minZ: -Z,
    maxZ: front,
  });

  // Storeys: walls with their cuts, floor slabs between.
  const storeyBottom: number[] = [];
  const storeyTop: number[] = [];
  let base = plinth;
  for (let s = 0; s < config.storeys; s++) {
    storeyBottom.push(base);
    storeyTop.push(base + fh);
    base += fh + SLAB;
  }
  const top = storeyTop[config.storeys - 1] ?? plinth + fh;
  const openFaces = new Set(config.open ?? []);
  for (let s = 0; s < config.storeys; s++) {
    const y0 = storeyBottom[s] ?? plinth;
    const y1 = storeyTop[s] ?? top;
    // An open-sided building has no room to keep closed.
    if (!openFaces.size)
      rooms.push({
        id: `storey${s}`,
        storey: s,
        minX: -X + t,
        maxX: X - t,
        minY: y0,
        maxY: y1,
        minZ: -Z + t,
        maxZ: Z - t,
      });
    if (s < config.storeys - 1)
      boxes.push({
        name: `floor${s + 1}`,
        part: 'slab',
        material: 'concrete',
        minX: -X,
        maxX: X,
        minY: y1,
        maxY: y1 + SLAB,
        minZ: -Z,
        maxZ: Z,
      });
  }

  // Stair (laid out first: the walls under it may not have openings).
  const stair = config.stair;
  let stairSpan: { face: Face; z0: number; z1: number } | undefined;
  if (stair) {
    if (config.storeys < 2)
      throw new LayoutError('An outside stair needs an upper storey');
    const upper = storeyBottom[1] ?? top;
    const risers = Math.ceil(upper / MAX_RISE - 1e-9);
    const rise = upper / risers;
    const side = stair.face === 'left' ? -1 : 1;
    const xIn = side * X;
    const xOut = side * (X + STAIR_WIDTH);
    const xRail = side * (X + STAIR_WIDTH - PARAPET);
    const footZ = Z - 0.2;
    const landingZ = footZ - (risers - 1) * STAIR_TREAD;
    if (landingZ - LANDING < -Z)
      throw new LayoutError('The outside stair is longer than the side wall');
    for (let k = 1; k < risers; k++) {
      const z1 = footZ - (k - 1) * STAIR_TREAD;
      const z0 = z1 - STAIR_TREAD;
      boxes.push({
        name: `stair-step${k}`,
        part: 'stair',
        material: 'plinth',
        minX: Math.min(xIn, xRail),
        maxX: Math.max(xIn, xRail),
        minY: 0,
        maxY: k * rise,
        minZ: z0,
        maxZ: z1,
      });
      boxes.push({
        name: `stair-rail${k}`,
        part: 'parapet',
        material: wallMaterial,
        minX: Math.min(xRail, xOut),
        maxX: Math.max(xRail, xOut),
        minY: 0,
        maxY: k * rise + RAIL_HEIGHT,
        minZ: z0,
        maxZ: z1,
      });
    }
    boxes.push({
      name: 'stair-landing',
      part: 'stair',
      material: 'plinth',
      minX: Math.min(xIn, xRail),
      maxX: Math.max(xIn, xRail),
      minY: 0,
      maxY: upper,
      minZ: landingZ - LANDING,
      maxZ: landingZ,
    });
    boxes.push({
      name: 'stair-landing-rail',
      part: 'parapet',
      material: wallMaterial,
      minX: Math.min(xRail, xOut),
      maxX: Math.max(xRail, xOut),
      minY: 0,
      maxY: upper + RAIL_HEIGHT,
      minZ: landingZ - LANDING - PARAPET,
      maxZ: landingZ,
    });
    boxes.push({
      name: 'stair-landing-end',
      part: 'parapet',
      material: wallMaterial,
      minX: Math.min(xIn, xRail),
      maxX: Math.max(xIn, xRail),
      minY: 0,
      maxY: upper + RAIL_HEIGHT,
      minZ: landingZ - LANDING - PARAPET,
      maxZ: landingZ - LANDING,
    });
    flights.push({
      id: 'stair',
      start: { x: side * (X + (STAIR_WIDTH - PARAPET) / 2), z: footZ },
      direction: { x: 0, z: -1 },
      run: (risers - 1) * STAIR_TREAD,
      width: STAIR_WIDTH - PARAPET,
      bottom: 0,
      top: upper,
      rise,
      tread: STAIR_TREAD,
    });
    stairSpan = {
      face: stair.face,
      z0: landingZ - LANDING - PARAPET,
      z1: footZ,
    };
  }

  // Lean-to over a one-storey veranda: its high edge as high as fits under the main roof.
  const roofKind = config.roof.kind;
  const overhang = snap(config.roof.overhang);
  const slope = Math.tan((config.roof.pitch * Math.PI) / 180);
  const vertical = (kind: RoofKind, s: number) =>
    ROOF_THICKNESS[kind] * Math.sqrt(1 + s * s);
  let main: RoofSurface | undefined;
  if (roofKind !== 'terrace') {
    const shape =
      roofKind === 'tile-gable' || roofKind === 'ac-sheet' ? 'gable' : 'hip';
    const ridge: 'x' | 'z' = X >= Z ? 'x' : 'z';
    main = {
      id: 'roof',
      shape,
      material: roofKind,
      minX: -X - overhang,
      maxX: X + overhang,
      minZ: -Z - overhang,
      maxZ: Z + overhang,
      eave: top - overhang * slope,
      slope,
      thickness: vertical(roofKind, slope),
      ...(shape === 'gable' ? { ridge } : {}),
    };
    roofs.push(main);
    if (shape === 'gable') {
      const ends: Face[] =
        ridge === 'x' ? ['left', 'right'] : ['front', 'back'];
      for (const face of ends) {
        const f = faceFrame(face, X, Z, t);
        // The gable owns the full end above the plate, corners included.
        const span = ridge === 'x' ? Z : X;
        const box = faceBox(
          f,
          '',
          'wall',
          wallMaterial,
          -span,
          span,
          0,
          0,
          f.inner,
          f.outer,
        );
        gables.push({
          id: `gable-${face}`,
          roof: main.id,
          minX: box.minX,
          maxX: box.maxX,
          minZ: box.minZ,
          maxZ: box.maxZ,
          bottom: top,
        });
      }
    }
  }

  let frontWallLimit = top;
  if (veranda) {
    let beamTop: number;
    if (config.storeys === 1 && main) {
      const leanKind: RoofKind = tiled(roofKind) ? 'tile-hip' : roofKind;
      const ls = Math.tan((LEAN_TO.pitch * Math.PI) / 180);
      const lt = vertical(leanKind, ls);
      const maxZ = front + LEAN_TO.overhang;
      // Highest top at the wall that stays under the main roof wherever they overlap in plan.
      let high = top - UNDER_EAVE;
      for (let i = 0; i <= 20; i++)
        for (let j = 0; j <= 20; j++) {
          const x = -X + (2 * X * i) / 20;
          const z = Z + ((maxZ - Z) * j) / 20;
          const under = undersideAt(main, x, z);
          if (under !== undefined)
            high = Math.min(high, under + ls * (z - Z) - UNDER_EAVE);
        }
      high = Math.floor(high / 0.05) * 0.05;
      const lean: RoofSurface = {
        id: 'veranda-roof',
        shape: 'lean-to',
        material: leanKind === 'tile-hip' ? roofKind : leanKind,
        minX: -X,
        maxX: X,
        minZ: Z,
        maxZ,
        eave: high - lt - ls * (maxZ - Z),
        slope: ls,
        thickness: lt,
      };
      roofs.push(lean);
      frontWallLimit = high - lt;
      beamTop = lean.eave + ls * (maxZ - front);
    } else {
      // A slab over the veranda at the ground storey's top: a balcony upstairs, or a flat porch roof.
      const y = storeyTop[0] ?? top;
      const slabFront = front + 0.3;
      const wide = config.storeys === 1 ? overhang : 0;
      boxes.push({
        name: 'veranda-slab',
        part: 'slab',
        material: 'concrete',
        minX: -X - wide,
        maxX: X + wide,
        minY: y,
        maxY: y + SLAB,
        minZ: Z,
        maxZ: slabFront,
      });
      if (config.storeys === 2) {
        boxes.push({
          name: 'balcony-parapet-front',
          part: 'parapet',
          material: wallMaterial,
          minX: -X,
          maxX: X,
          minY: y + SLAB,
          maxY: y + SLAB + PARAPET_HEIGHT,
          minZ: slabFront - PARAPET,
          maxZ: slabFront,
        });
        for (const side of [-1, 1])
          boxes.push({
            name: `balcony-parapet-${side < 0 ? 'left' : 'right'}`,
            part: 'parapet',
            material: wallMaterial,
            minX: side < 0 ? -X : X - PARAPET,
            maxX: side < 0 ? -X + PARAPET : X,
            minY: y + SLAB,
            maxY: y + SLAB + PARAPET_HEIGHT,
            minZ: Z,
            maxZ: slabFront - PARAPET,
          });
      }
      if (config.storeys === 1) frontWallLimit = y;
      beamTop = y;
    }
    beamTop = Math.floor(beamTop / 0.05 + 1e-9) * 0.05;
    const beamBottom = beamTop - BEAM;
    if (beamBottom - plinth < HEADROOM)
      throw new LayoutError(
        `The veranda beam leaves ${(beamBottom - plinth).toFixed(2)} m of headroom; it needs ${HEADROOM} m`,
      );
    boxes.push({
      name: 'veranda-beam',
      part: 'beam',
      material: 'wood',
      minX: -X,
      maxX: X,
      minY: beamBottom,
      maxY: beamTop,
      minZ: front - PILLAR,
      maxZ: front,
    });
    const count = Math.max(2, veranda.pillars);
    for (let i = 0; i < count; i++) {
      const x0 = -X + (i * (2 * X - PILLAR)) / (count - 1);
      boxes.push({
        name: `pillar${i}`,
        part: 'pillar',
        material: wallMaterial,
        minX: x0,
        maxX: x0 + PILLAR,
        minY: plinth,
        maxY: beamBottom,
        minZ: front - PILLAR,
        maxZ: front,
      });
    }
  }

  // Openings, per face and storey; then the walls round them.
  const byWall = new Map<string, Cut[]>();
  config.openings.forEach((opening, index) => {
    const storey = opening.storey ?? 0;
    if (storey >= config.storeys)
      throw new LayoutError(
        `Opening ${index} is on a storey the building lacks`,
      );
    const fixed = OPENING_SIZES[opening.kind];
    const size =
      opening.kind === 'shopfront' && opening.width !== undefined
        ? { ...fixed, width: snap(opening.width) }
        : fixed;
    if (opening.kind === 'shopfront' && storey !== 0)
      throw new LayoutError('A shopfront is on the ground storey');
    const at = snap(opening.at);
    const y0 = (storeyBottom[storey] ?? plinth) + size.sill;
    const cut: Cut = {
      id: `${opening.face}${storey}-${opening.kind}${index}`,
      kind: opening.kind,
      at,
      clearWidth: size.width,
      clearHeight: size.height,
      sill: size.sill,
      a0: at - size.width / 2 - FRAME,
      a1: at + size.width / 2 + FRAME,
      y0: size.sill > 0 ? y0 - FRAME : y0,
      y1: y0 + size.height + FRAME,
      ...(opening.stack ? { stack: opening.stack } : {}),
    };
    const key = `${opening.face}:${storey}`;
    byWall.set(key, [...(byWall.get(key) ?? []), cut]);
  });

  const faces: Face[] = ['front', 'back', 'left', 'right'];
  for (const face of faces) {
    const f = faceFrame(face, X, Z, t);
    // The corner walls' inner faces bound openings on the full-width faces.
    const lo = face === 'front' || face === 'back' ? f.from + t : f.from;
    const hi = face === 'front' || face === 'back' ? f.to - t : f.to;
    for (let s = 0; s < config.storeys; s++) {
      const y0 = storeyBottom[s] ?? plinth;
      const y1 = storeyTop[s] ?? top;
      if (openFaces.has(face)) {
        if (byWall.get(`${face}:${s}`)?.length)
          throw new LayoutError(
            `The ${face} side is open: it has no wall for openings`,
          );
        if (y1 - BEAM - y0 < HEADROOM)
          throw new LayoutError(
            `The open ${face} side's beam leaves too little headroom`,
          );
        // A beam at the plate across the open side, between the corners.
        const span = face === 'front' || face === 'back' ? X - t : Z - t;
        boxes.push(
          faceBox(
            f,
            `beam-${face}${s}`,
            'beam',
            'concrete',
            -span,
            span,
            y1 - BEAM,
            y1,
            f.inner,
            f.outer,
          ),
        );
        // Pillars under the beam, no more than 5 m apart between the corners.
        const bays = Math.ceil((2 * span) / 5 - 1e-9);
        for (let k = 1; k < bays; k++) {
          const a = -span + (k * 2 * span) / bays;
          boxes.push(
            faceBox(
              f,
              `pillar-${face}${s}-${k}`,
              'pillar',
              wallMaterial,
              a - t / 2,
              a + t / 2,
              y0,
              y1 - BEAM,
              f.inner,
              f.outer,
            ),
          );
        }
        // An open front or back leaves its corners to pillars, which the side walls or beams meet.
        if (face === 'front' || face === 'back')
          for (const end of [-1, 1])
            boxes.push(
              faceBox(
                f,
                `corner-${face}${s}-${end < 0 ? 'a' : 'b'}`,
                'pillar',
                wallMaterial,
                end < 0 ? -X : X - t,
                end < 0 ? -X + t : X,
                y0,
                y1,
                f.inner,
                f.outer,
              ),
            );
        continue;
      }
      const cuts = [...(byWall.get(`${face}:${s}`) ?? [])].sort(
        (p, q) => p.a0 - q.a0,
      );
      const limit =
        face === 'front' && s === 0 && config.storeys === 1
          ? frontWallLimit
          : y1;
      let edge = lo;
      for (const cut of cuts) {
        if (cut.a0 < edge + PIER - 1e-9)
          throw new LayoutError(
            `${cut.id} is closer than ${PIER} m to a corner or another opening`,
          );
        if (cut.y1 + LINTEL > limit + 1e-9)
          throw new LayoutError(`${cut.id} is too tall for its wall`);
        edge = cut.a1;
        if (stairSpan && stairSpan.face === face && s === 0) {
          const p = facePoint(f, cut.a0, f.outer).z;
          const q = facePoint(f, cut.a1, f.outer).z;
          if (Math.max(p, q) > stairSpan.z0 && Math.min(p, q) < stairSpan.z1)
            throw new LayoutError(`${cut.id} is behind the outside stair`);
        }
      }
      if (edge > hi - PIER + 1e-9 && cuts.length)
        throw new LayoutError(
          `An opening on the ${face} wall is closer than ${PIER} m to a corner`,
        );
      // Wall pieces: piers between cuts, and a sill and lintel piece over each.
      let from = f.from;
      let k = 0;
      const wall = (a0: number, a1: number, b0: number, b1: number) => {
        if (a1 - a0 < 1e-6 || b1 - b0 < 1e-6) return;
        boxes.push(
          faceBox(
            f,
            `wall-${face}${s}-${k++}`,
            'wall',
            wallMaterial,
            a0,
            a1,
            b0,
            b1,
            f.inner,
            f.outer,
          ),
        );
      };
      for (const cut of cuts) {
        wall(from, cut.a0, y0, y1);
        wall(cut.a0, cut.a1, y0, cut.y0);
        wall(cut.a0, cut.a1, cut.y1, y1);
        from = cut.a1;
        addOpening(f, face, s, cut);
      }
      wall(from, f.to, y0, y1);
    }
  }

  function addOpening(
    f: FaceFrame,
    face: Face,
    storey: number,
    cut: Cut,
  ): void {
    const c0 = cut.a0 + FRAME;
    const c1 = cut.a1 - FRAME;
    const b0 = cut.sill > 0 ? cut.y0 + FRAME : cut.y0;
    const b1 = cut.y1 - FRAME;
    const hole = faceBox(
      f,
      `hole-${cut.id}`,
      'wall',
      'air',
      cut.a0,
      cut.a1,
      cut.y0,
      cut.y1,
      f.inner,
      f.outer,
    );
    const clear = faceBox(
      f,
      `clear-${cut.id}`,
      'wall',
      'air',
      c0,
      c1,
      b0,
      b1,
      f.inner,
      f.outer,
    );
    openings.push({ id: cut.id, face, kind: cut.kind, storey, hole, clear });
    const frame = (
      name: string,
      a0: number,
      a1: number,
      y0: number,
      y1: number,
    ) =>
      boxes.push(
        faceBox(
          f,
          `${name}-${cut.id}`,
          'frame',
          'wood',
          a0,
          a1,
          y0,
          y1,
          f.inner,
          f.outer,
        ),
      );
    frame('jamb-a', cut.a0, c0, cut.y0, cut.y1);
    frame('jamb-b', c1, cut.a1, cut.y0, cut.y1);
    frame('head', c0, c1, b1, cut.y1);
    if (cut.sill > 0) frame('sill', c0, c1, cut.y0, b0);

    if (cut.kind === 'shopfront') {
      addPlanks(f, face, cut, c0, c1, b0, b1);
      return;
    }
    const window = cut.kind === 'window';
    const hatch = cut.kind === 'hatch';
    // Doors hang near the inside face and swing in; shutters near the outside and swing out.
    const sign = f.outer > f.inner ? 1 : -1;
    const plane = window
      ? f.outer - sign * (0.03 + LEAF / 2)
      : f.inner + sign * (0.03 + LEAF / 2);
    const swingTo: Plan = window
      ? f.normal
      : { x: -f.normal.x, z: -f.normal.z };
    const count = cut.kind === 'door' || hatch ? 1 : 2;
    const width = (c1 - c0 - (count + 1) * PLAY) / count;
    const height = b1 - b0 - 2 * PLAY;
    for (let i = 0; i < count; i++) {
      const fromA = i === 0;
      const hingeA = fromA ? c0 + PLAY : c1 - PLAY;
      const shut: Plan = fromA ? f.along : { x: -f.along.x, z: -f.along.z };
      // Rotating `shut` by +θ about +y moves it along (shut.z, −shut.x) at first.
      const sense = Math.sign(shut.z * swingTo.x - shut.x * swingTo.z) || 1;
      leaves.push({
        id: `${cut.id}-leaf${i}`,
        opening: cut.id,
        kind: window || hatch ? 'shutter' : 'door',
        hinge: facePoint(f, hingeA, plane),
        shut,
        width,
        bottom: b0 + PLAY,
        height,
        thickness: LEAF,
        turn: sense * (window ? Math.PI * 0.95 : Math.PI / 2),
        rest: 1,
      });
    }
    if (hatch) {
      const p = facePoint(f, (c0 + c1) / 2, f.outer + sign * 0.35);
      sockets.push({
        id: `serve-${cut.id}`,
        kind: 'serve',
        x: p.x,
        y: b0,
        z: p.z,
        facing: { x: -f.normal.x, z: -f.normal.z },
      });
    }
    if (window || hatch) {
      const bars = Math.max(1, Math.round((c1 - c0) / BAR_GAP) - 1);
      const barFoot = hatch ? b0 + PASS_SLOT : b0;
      for (let i = 1; i <= bars; i++) {
        const a = c0 + ((c1 - c0) * i) / (bars + 1);
        const mid = (f.inner + f.outer) / 2;
        boxes.push(
          faceBox(
            f,
            `bar${i}-${cut.id}`,
            'bars',
            'iron',
            a - BAR / 2,
            a + BAR / 2,
            barFoot,
            b1,
            mid - BAR / 2,
            mid + BAR / 2,
          ),
        );
      }
      if (hatch) {
        const mid = (f.inner + f.outer) / 2;
        boxes.push(
          faceBox(
            f,
            `rail-${cut.id}`,
            'bars',
            'iron',
            c0,
            c1,
            barFoot - BAR,
            barFoot,
            mid - BAR / 2,
            mid + BAR / 2,
          ),
        );
      }
    }
  }

  /** A shopfront's numbered planks: slots across the clear opening near the outside face, a stack inside. */
  function addPlanks(
    f: FaceFrame,
    face: Face,
    cut: Cut,
    c0: number,
    c1: number,
    b0: number,
    b1: number,
  ): void {
    const count = Math.ceil((c1 - c0) / PLANK.widest - 1e-9);
    const width = (c1 - c0 - (count + 1) * PLAY) / count;
    const height = b1 - b0 - 2 * PLAY;
    const sign = f.outer > f.inner ? 1 : -1;
    const d1 = f.outer - sign * 0.03;
    const d0 = d1 - sign * PLANK.thickness;
    const stack = cut.stack ?? { face: 'left' as Face, at: 0 };
    if (stack.face === face)
      throw new LayoutError(
        `${cut.id} cannot stack its planks against its own wall`,
      );
    const w = faceFrame(stack.face, X, Z, t);
    const ws = w.outer > w.inner ? -1 : 1;
    const at = snap(stack.at);
    for (let i = 0; i < count; i++) {
      const a0 = c0 + PLAY + i * (width + PLAY);
      const slot = faceBox(
        f,
        `plank${i + 1}-${cut.id}`,
        'frame',
        'wood',
        a0,
        a0 + width,
        b0 + PLAY,
        b0 + PLAY + height,
        Math.min(d0, d1),
        Math.max(d0, d1),
      );
      // Stacked face to the wall, one behind another into the room.
      const n0 = w.inner + ws * i * (PLANK.thickness + PLANK.stackGap);
      const n1 = n0 + ws * PLANK.thickness;
      const stacked = faceBox(
        w,
        `stack${i + 1}-${cut.id}`,
        'frame',
        'wood',
        at - width / 2,
        at + width / 2,
        plinth,
        plinth + height,
        Math.min(n0, n1),
        Math.max(n0, n1),
      );
      planks.push({
        id: `${cut.id}-plank${i + 1}`,
        opening: cut.id,
        number: i + 1,
        slot,
        stack: stacked,
      });
    }
  }

  // Terrace: a slab on the top walls, overhanging as a sunshade, and a parapet round it.
  if (roofKind === 'terrace') {
    const o = overhang;
    const coveredFront = veranda && config.storeys === 1;
    boxes.push({
      name: 'terrace',
      part: 'slab',
      material: 'concrete',
      minX: -X - o,
      maxX: X + o,
      minY: top,
      maxY: top + SLAB,
      minZ: -Z - o,
      maxZ: coveredFront ? Z : Z + o,
    });
    const y0 = top + SLAB;
    const y1 = y0 + PARAPET_HEIGHT;
    const p = PARAPET;
    const parapet = (
      name: string,
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
    ) =>
      boxes.push({
        name,
        part: 'parapet',
        material: wallMaterial,
        minX,
        maxX,
        minY: y0,
        maxY: y1,
        minZ,
        maxZ,
      });
    if (config.roof.parapet !== false) {
      parapet('parapet-front', -X, X, Z - p, Z);
      parapet('parapet-back', -X, X, -Z, -Z + p);
      parapet('parapet-left', -X, -X + p, -Z + p, Z - p);
      parapet('parapet-right', X - p, X, -Z + p, Z - p);
    }
  }

  // Steps up to the plinth, in the middle of the front (the veranda's or the wall's).
  // Comfortable 15–18 cm risers, else up to 20 cm; a plinth neither fits (0.21–0.29 m) is refused.
  let risers = Math.max(1, Math.ceil(plinth / MAX_RISE - 1e-9));
  if (risers > 1 && plinth / risers < MIN_RISE - 1e-9)
    risers = Math.ceil(plinth / STEEPEST_RISE - 1e-9);
  if (risers > 1 && plinth / risers < MIN_RISE - 1e-9)
    throw new LayoutError(
      `A ${plinth.toFixed(2)} m plinth cannot be stepped in 15–20 cm risers`,
    );
  const rise = plinth / risers;
  const stepHalf = Math.min(0.75, X - 0.3);
  for (let i = 1; i < risers; i++) {
    const z0 = front + (risers - 1 - i) * TREAD;
    boxes.push({
      name: `step${i}`,
      part: 'step',
      material: 'plinth',
      minX: -stepHalf,
      maxX: stepHalf,
      minY: 0,
      maxY: i * rise,
      minZ: z0,
      maxZ: z0 + TREAD,
    });
  }
  flights.push({
    id: 'steps',
    start: { x: 0, z: front + (risers - 1) * TREAD },
    direction: { x: 0, z: -1 },
    run: (risers - 1) * TREAD,
    width: 2 * stepHalf,
    bottom: 0,
    top: plinth,
    rise,
    tread: TREAD,
  });

  // Ummarathinna either side of the front door, against the front wall.
  if (veranda?.thinna) {
    const door = openings.find(
      (o) => o.face === 'front' && o.storey === 0 && o.kind !== 'window',
    );
    const spans: [number, number][] = door
      ? [
          [-X, door.hole.minX - 0.1],
          [door.hole.maxX + 0.1, X],
        ]
      : [[-X, X]];
    spans.forEach(([x0, x1], i) => {
      if (x1 - x0 < THINNA.seat) return;
      boxes.push({
        name: `thinna${i}`,
        part: 'thinna',
        material: 'thinna',
        minX: x0,
        maxX: x1,
        minY: plinth,
        maxY: plinth + THINNA.height,
        minZ: Z,
        maxZ: Z + THINNA.depth,
      });
      const places = Math.floor((x1 - x0) / THINNA.seat);
      for (let k = 0; k < places; k++)
        seats.push({
          id: `thinna${i}-${k}`,
          x: x0 + (k + 0.5) * ((x1 - x0) / places),
          y: plinth + THINNA.height,
          z: Z + THINNA.depth / 2,
          facing: { x: 0, z: 1 },
          height: THINNA.height,
          depth: THINNA.depth,
        });
    });
  }

  // The projection booth: a room on a slab over the entrance, reached by a stair up a side wall.
  if (config.booth) {
    const b = config.booth;
    if (config.storeys !== 1)
      throw new LayoutError('A projection booth is for a one-storey hall');
    const xi = X - t;
    const zIn = Z - t;
    const depth = snap(b.depth);
    const fl = plinth + snap(b.floor);
    const deck = fl + SLAB;
    const ceil0 = deck + 2.4;
    if (ceil0 + SLAB > top + 1e-9)
      throw new LayoutError(
        'The projection booth does not fit under the wall plate',
      );
    if (
      openings.some(
        (o) => o.face === 'front' && o.storey === 0 && o.hole.maxY > fl - 0.1,
      )
    )
      throw new LayoutError(
        'The projection booth floor is lower than the front openings',
      );
    const zw = zIn - depth - 0.2;
    const side = b.stair === 'left' ? -1 : 1;
    const sx0 = side < 0 ? -xi : xi - 0.9;
    const sx1 = sx0 + 0.9;
    const risers = Math.ceil((deck - plinth) / MAX_RISE - 1e-9);
    const rise = (deck - plinth) / risers;
    const landing0 = zw - 0.9;
    const zEnd = landing0 - (risers - 1) * STAIR_TREAD;
    if (zEnd < -Z + t + 1)
      throw new LayoutError(
        'The hall is too short for the projection booth stair',
      );
    for (const o of openings)
      if (
        o.face === b.stair &&
        o.storey === 0 &&
        o.hole.maxZ > zEnd &&
        o.hole.minZ < zIn
      )
        throw new LayoutError(`${o.id} is behind the projection booth stair`);
    const slab = (name: string, y0: number, y1: number) =>
      boxes.push({
        name,
        part: 'slab',
        material: 'concrete',
        minX: -xi,
        maxX: xi,
        minY: y0,
        maxY: y1,
        minZ: zw,
        maxZ: zIn,
      });
    slab('booth-floor', fl, deck);
    slab('booth-ceiling', ceil0, ceil0 + SLAB);
    // Its front wall, with the door over the stair's landing and two ports for the projectors.
    const cuts = [
      { x0: sx0, x1: sx1, y0: deck, y1: deck + 2 },
      ...[-1, 1].map((x) => ({
        x0: x - 0.15,
        x1: x + 0.15,
        y0: deck + 1.2,
        y1: deck + 1.45,
      })),
    ].sort((p, q) => p.x0 - q.x0);
    let from = -xi;
    let k = 0;
    const wall = (x0: number, x1: number, y0: number, y1: number) => {
      if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) return;
      boxes.push({
        name: `booth-wall-${k++}`,
        part: 'wall',
        material: wallMaterial,
        minX: x0,
        maxX: x1,
        minY: y0,
        maxY: y1,
        minZ: zw,
        maxZ: zw + 0.2,
      });
    };
    for (const c of cuts) {
      wall(from, c.x0, deck, ceil0);
      wall(c.x0, c.x1, deck, c.y0);
      wall(c.x0, c.x1, c.y1, ceil0);
      from = c.x1;
    }
    wall(from, xi, deck, ceil0);
    // The booth door swings in, away from the stair.
    leaves.push({
      id: 'booth-door-leaf',
      opening: 'booth-door',
      kind: 'door',
      hinge: { x: sx0 + PLAY, z: zw + 0.2 - 0.03 - LEAF / 2 },
      shut: { x: 1, z: 0 },
      width: 0.9 - 2 * PLAY,
      bottom: deck + PLAY,
      height: 2 - 2 * PLAY,
      thickness: LEAF,
      turn: -Math.PI / 2,
      rest: 1,
    });
    // Pillars under the booth's hall edge, clear of the stair.
    for (const x of [-xi / 2, 0, xi / 2])
      if (x + 0.125 < sx0 - 0.1 || x - 0.125 > sx1 + 0.1)
        boxes.push({
          name: `booth-pillar${x.toFixed(2)}`,
          part: 'pillar',
          material: wallMaterial,
          minX: x - 0.125,
          maxX: x + 0.125,
          minY: plinth,
          maxY: fl,
          minZ: zw,
          maxZ: zw + 0.25,
        });
    // The stair: a landing at the door, steps down toward the screen, a solid side on the hall's side.
    const railX0 = side < 0 ? sx1 : sx0 - 0.1;
    const railX1 = railX0 + 0.1;
    boxes.push({
      name: 'booth-landing',
      part: 'stair',
      material: 'plinth',
      minX: sx0,
      maxX: sx1,
      minY: plinth,
      maxY: deck,
      minZ: landing0,
      maxZ: zw,
    });
    boxes.push({
      name: 'booth-landing-rail',
      part: 'parapet',
      material: wallMaterial,
      minX: railX0,
      maxX: railX1,
      minY: plinth,
      maxY: deck + RAIL_HEIGHT,
      minZ: landing0,
      maxZ: zw,
    });
    for (let i = 1; i < risers; i++) {
      const z1 = landing0 - (i - 1) * STAIR_TREAD;
      const z0 = z1 - STAIR_TREAD;
      const y = plinth + (risers - i) * rise;
      boxes.push({
        name: `booth-step${i}`,
        part: 'stair',
        material: 'plinth',
        minX: sx0,
        maxX: sx1,
        minY: plinth,
        maxY: y,
        minZ: z0,
        maxZ: z1,
      });
      boxes.push({
        name: `booth-rail${i}`,
        part: 'parapet',
        material: wallMaterial,
        minX: railX0,
        maxX: railX1,
        minY: plinth,
        maxY: y + RAIL_HEIGHT,
        minZ: z0,
        maxZ: z1,
      });
    }
    flights.push({
      id: 'booth-stair',
      start: { x: (sx0 + sx1) / 2, z: zEnd },
      direction: { x: 0, z: 1 },
      run: (risers - 1) * STAIR_TREAD,
      width: 0.9,
      bottom: plinth,
      top: deck,
      rise,
      tread: STAIR_TREAD,
    });
  }

  // Furniture and fittings.
  const floor = plinth;
  const inside = (x: number, z: number) => Math.abs(x) < X && Math.abs(z) < Z;
  const ceilingAt = (x: number, z: number): number => {
    if (inside(x, z))
      return config.storeys > 1 || !main
        ? (storeyTop[0] ?? top)
        : (undersideAt(main, x, z) ?? top);
    const lean = roofs.find((r) => r.id === 'veranda-roof');
    return lean ? (undersideAt(lean, x, z) ?? top) : (storeyTop[0] ?? top);
  };
  (config.fixtures ?? []).forEach((fixture, index) => {
    const id = `${fixture.kind}${index}`;
    // The piece itself, from the shared furniture definitions.
    const piece = makeFurniture(fixture.kind, {
      ...(fixture.length !== undefined ? { length: snap(fixture.length) } : {}),
      ...(fixture.back !== undefined ? { back: fixture.back } : {}),
      ...(fixture.arms !== undefined ? { arms: fixture.arms } : {}),
    });
    const D = piece.depth;
    const facing = faceFrame(fixture.facing, X, Z, t).normal;
    const towards = { x: -facing.x, z: -facing.z };
    const cx = snap(fixture.x);
    const cz = snap(fixture.z);
    const base = piece.outdoors ? 0 : floor;
    if (
      piece.outdoors &&
      (Math.abs(cx) > X + 8 || cz < -Z - 8 || cz > front + 8)
    )
      throw new LayoutError(`${id} stands outside, within 8 m of the building`);
    // Where its back is: the wall behind for a wall fitting, else half its depth behind its middle.
    let back: number;
    if (piece.mounted) {
      const behind: Face =
        fixture.facing === 'front'
          ? 'back'
          : fixture.facing === 'back'
            ? 'front'
            : fixture.facing === 'right'
              ? 'left'
              : 'right';
      back = faceFrame(behind, X, Z, t).inner;
    } else back = (facing.x !== 0 ? cx : cz) - (facing.x + facing.z) * (D / 2);
    const at = (u: number, v: number): Plan =>
      facing.x === 0
        ? { x: cx + u, z: back + facing.z * v }
        : { x: back + facing.x * v, z: cz + u };
    for (const p of piece.parts) {
      const a = at(p.u0, p.v0);
      const b = at(p.u1, p.v1);
      const box: Box = {
        name: `${id}-${p.name}`,
        part: 'fixture',
        material: p.material,
        minX: Math.min(a.x, b.x),
        maxX: Math.max(a.x, b.x),
        minY: base + p.y0,
        maxY: base + p.y1,
        minZ: Math.min(a.z, b.z),
        maxZ: Math.max(a.z, b.z),
      };
      if (
        !piece.outdoors &&
        (box.minX < -X - 1e-9 ||
          box.maxX > X + 1e-9 ||
          box.minZ < -Z - 1e-9 ||
          box.maxZ > front + 1e-9)
      )
        throw new LayoutError(`${id} is off the plinth`);
      // Outdoors: on the ground, clear of the plinth and of every roof above.
      if (piece.outdoors) {
        const plans = [
          { minX: -X, maxX: X, minZ: -Z, maxZ: front },
          ...roofs.map((r) => ({
            minX: r.minX,
            maxX: r.maxX,
            minZ: r.minZ,
            maxZ: r.maxZ,
          })),
          ...boxes.filter((b) => b.part === 'slab'),
        ];
        if (
          plans.some(
            (q) =>
              box.maxX > q.minX + 1e-9 &&
              box.minX < q.maxX - 1e-9 &&
              box.maxZ > q.minZ + 1e-9 &&
              box.minZ < q.maxZ - 1e-9,
          )
        )
          throw new LayoutError(
            `${id} stands outside, clear of the building and its roof`,
          );
      }
      boxes.push(box);
    }
    piece.seats.forEach((seat, k) => {
      const p = at(seat.u, seat.v);
      seats.push({
        id: `${id}-${k}`,
        x: p.x,
        y: base + seat.height,
        z: p.z,
        facing,
        height: seat.height,
        depth: seat.depth,
      });
    });
    for (const use of piece.uses) {
      if (piece.hangs !== undefined) {
        const ceiling = ceilingAt(cx, cz) - floor;
        if (ceiling - piece.hangs < 2.3)
          throw new LayoutError(`${id} would hang lower than 2.3 m`);
        sockets.push({
          id,
          kind: use.kind,
          x: cx,
          y: floor + ceiling - piece.hangs,
          z: cz,
          facing,
        });
        continue;
      }
      const p = at(use.u, use.v);
      const origin = at(0, 0);
      const axisEnd = use.wheel?.axis === 'v' ? at(0, 1) : at(1, 0);
      sockets.push({
        id,
        kind: use.kind,
        x: p.x,
        y: base + use.y,
        z: p.z,
        facing: use.kind === 'flag' ? facing : towards,
        ...(use.wheel
          ? {
              wheel: {
                radius: use.wheel.radius,
                axis: { x: axisEnd.x - origin.x, z: axisEnd.z - origin.z },
              },
            }
          : {}),
      });
    }
  });

  // The signboard: on the front edge of a veranda's lean-to, standing up from its eave where the street sees it;
  // else on the front wall above the ground-storey openings.
  if (config.sign) {
    const openFront = openFaces.has('front');
    const holes = openFront
      ? [{ minX: -2.5, maxX: 2.5, minY: 0, maxY: 0, minZ: Z, maxZ: Z }]
      : openings
          .filter((o) => o.face === 'front' && o.storey === 0)
          .map((o) => o.hole);
    if (!holes.length)
      throw new LayoutError('A signboard needs a front opening under it');
    const lean = roofs.find((r) => r.id === 'veranda-roof');
    let y0: number;
    let y1: number;
    let z0: number;
    if (openFront) {
      // Hung below the open front's beam.
      y1 = (storeyTop[0] ?? top) - BEAM;
      y0 = y1 - 0.6;
      z0 = Z;
      if (y0 - plinth < 2.1)
        throw new LayoutError(
          'The open front is too low to hang a signboard under its beam',
        );
    } else if (lean) {
      y0 = lean.eave;
      y1 = y0 + 0.6;
      z0 = lean.maxZ;
    } else {
      y0 = Math.max(...holes.map((h) => h.maxY)) + 0.05;
      const limit =
        config.storeys === 1 ? frontWallLimit : (storeyTop[0] ?? top);
      // Below the eave's edge too, or the eave hides its top from the street.
      const eave = main ? main.eave : Infinity;
      y1 = Math.min(limit - 0.05, eave, y0 + 0.8);
      z0 = Z;
      if (y1 - y0 < 0.35)
        throw new LayoutError(
          `Only ${(y1 - y0).toFixed(2)} m above the front openings for the signboard; it needs 0.35 m`,
        );
    }
    const lo = Math.min(...holes.map((h) => h.minX));
    const hi = Math.max(...holes.map((h) => h.maxX));
    const mid = (lo + hi) / 2;
    const half = Math.min(X - 0.1, Math.max(1, (hi - lo) / 2));
    boxes.push({
      name: 'signboard',
      part: 'sign',
      material: 'sign',
      minX: Math.max(-X + 0.1, mid - half),
      maxX: Math.min(X - 0.1, mid + half),
      minY: y0,
      maxY: y1,
      minZ: z0,
      maxZ: z0 + 0.03,
    });
    signs.push({
      id: 'sign',
      box: 'signboard',
      ...config.sign,
      facing: { x: 0, z: 1 },
    });
  }

  // Lettering painted straight on walls, clear of every opening.
  (config.paintings ?? []).forEach((painting, i) => {
    if (openFaces.has(painting.face))
      throw new LayoutError(
        `Painting ${i} is on the open ${painting.face} side`,
      );
    const f = faceFrame(painting.face, X, Z, t);
    const a0 = snap(painting.at) - painting.width / 2;
    const a1 = snap(painting.at) + painting.width / 2;
    const ends = painting.face === 'front' || painting.face === 'back' ? X : Z;
    if (a0 < -ends + 0.1 || a1 > ends - 0.1)
      throw new LayoutError(`Painting ${i} runs off the ${painting.face} wall`);
    const y0 = plinth + 1.2;
    const y1 = Math.min(y0 + 1.1, top - 0.15);
    for (const o of openings) {
      if (o.face !== painting.face) continue;
      const h = o.hole;
      const along0 = Math.min(
        ...[facePoint(f, a0, f.outer), facePoint(f, a1, f.outer)].map((p) =>
          f.normal.x === 0 ? p.x : p.z,
        ),
      );
      const along1 = Math.max(
        ...[facePoint(f, a0, f.outer), facePoint(f, a1, f.outer)].map((p) =>
          f.normal.x === 0 ? p.x : p.z,
        ),
      );
      const h0 = f.normal.x === 0 ? h.minX : h.minZ;
      const h1 = f.normal.x === 0 ? h.maxX : h.maxZ;
      if (
        Math.min(along1, h1) > Math.max(along0, h0) &&
        Math.min(y1, h.maxY) > Math.max(y0, h.minY)
      )
        throw new LayoutError(`Painting ${i} would cover ${o.id}`);
    }
    const out = f.outer > f.inner ? 1 : -1;
    const box = faceBox(
      f,
      `painting${i}`,
      'sign',
      'sign',
      a0,
      a1,
      y0,
      y1,
      f.outer,
      f.outer + out * 0.005,
    );
    boxes.push(box);
    signs.push({
      id: `painting${i}`,
      box: box.name,
      malayalam: painting.malayalam,
      english: painting.english,
      ground: painting.ground,
      ink: painting.ink,
      facing: f.normal,
    });
  });

  const layout: BuildingLayout = {
    config,
    half: { x: X, z: Z },
    planks,
    sockets,
    signs,
    boxes,
    roofs,
    gables,
    openings,
    leaves,
    seats,
    flights,
    rooms,
  };
  for (const leaf of leaves) leaf.rest = leafRest(layout, leaf);
  return layout;
}

/** Where a leaf's free edge and its middle are, turned by `share` of its turn. */
export function leafAt(leaf: Leaf, share: number, along = 1): Plan {
  const angle = leaf.turn * share;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = leaf.shut.x * c + leaf.shut.z * s;
  const dz = -leaf.shut.x * s + leaf.shut.z * c;
  return {
    x: leaf.hinge.x + dx * leaf.width * along,
    z: leaf.hinge.z + dz * leaf.width * along,
  };
}

/** How far a leaf turns before any solid at its height is in its way (share of its turn). */
function leafRest(layout: BuildingLayout, leaf: Leaf): number {
  const y0 = leaf.bottom;
  const y1 = leaf.bottom + leaf.height;
  const solids = layout.boxes.filter((b) => b.maxY > y0 && b.minY < y1);
  const steps = 60;
  for (let k = 1; k <= steps; k++) {
    const share = k / steps;
    for (let j = 1; j <= 10; j++) {
      const p = leafAt(leaf, share, j / 10);
      // The leaf as its centre line: its hinge pins sit at its edge, as a real door's do.
      if (
        solids.some(
          (b) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ,
        )
      )
        return (k - 1) / steps;
    }
  }
  return 1;
}
