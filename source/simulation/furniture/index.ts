/**
 * Furniture and fittings, one definition each, shared by everything that places them: the building kit
 * (buildings/layout.ts), the reference stage, and later the village and vehicles. Each piece is made from a few
 * settings into solid parts, seats and use points in its own frame, so a bench is the same bench everywhere.
 *
 * Frame: metres; `u` across its front (−length/2 … +length/2), `v` from its back (0) to its front (depth), `y` up
 * from the floor it stands on. A sitter or user faces +v. Parts are axis-aligned boxes that only touch, never
 * overlap (furniture.test.ts).
 *
 * New pieces are added when a building or scene first needs them.
 */

export type FurnitureKind =
  | 'bench'
  | 'chair'
  | 'stool'
  | 'table'
  | 'desk'
  | 'counter'
  | 'shelf'
  | 'barber-chair'
  | 'mirror'
  | 'switchboard'
  | 'lamp'
  | 'fan'
  | 'flagpole'
  | 'chair-row'
  | 'screen'
  | 'kiln'
  | 'chimney'
  | 'drying-rack'
  | 'huller'
  | 'engine'
  | 'scale'
  | 'low-table'
  | 'roaster'
  | 'ratt'
  | 'school-desk'
  | 'blackboard'
  | 'school-bell'
  | 'partition'
  | 'cot'
  | 'exam-table'
  | 'sack-stack'
  | 'pew'
  | 'altar-rail'
  | 'lamp-pillar'
  | 'kodimaram'
  | 'ablution-tank'
  | 'kurishu'
  | 'bell-tower'
  | 'minaret'
  /** A masonry wall inside a building, between shops or rooms (to just under the wall plate). */
  | 'inner-wall';

export interface FurnitureOptions {
  /** Across its front (m). */
  length?: number;
  /** A bench's backrest. */
  back?: boolean;
  /** A chair's armrests. */
  arms?: boolean;
}

export interface FurniturePart {
  name: string;
  material:
    | 'wood'
    | 'iron'
    | 'glass'
    | 'concrete'
    | 'brick'
    | 'cloth'
    | 'whitewash'
    | 'stone'
    | 'brass'
    | 'jute'
    | 'blackboard';
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  y0: number;
  y1: number;
}

/** A place to sit: its middle across and back to front, its height and depth. A sitter faces +v. */
export interface FurnitureSeat {
  u: number;
  v: number;
  height: number;
  depth: number;
}

/** Where a person uses it: standing at `v` (in front of it, + toward the user) and the height of the use. */
export interface FurnitureUse {
  kind:
    | 'counter'
    | 'surface'
    | 'shelf'
    | 'switch'
    | 'mirror'
    | 'lamp'
    | 'fan'
    | 'flag'
    | 'machine'
    | 'bell'
    | 'blackboard';
  u: number;
  v: number;
  y: number;
  /** A machine's turning wheel: its radius and the axis it turns on, in the piece's frame. */
  wheel?: { radius: number; axis: 'u' | 'v' };
}

export interface Furniture {
  kind: FurnitureKind;
  length: number;
  depth: number;
  height: number;
  /** Fixed to the wall behind it (its back, v = 0, against the wall's face). */
  mounted: boolean;
  /** Hangs from the ceiling this far (lamp, fan): its use point is that far below the ceiling. */
  hangs?: number;
  /** Stands on the ground outside, not on a floor (a flagpole). */
  outdoors?: boolean;
  parts: FurniturePart[];
  seats: FurnitureSeat[];
  uses: FurnitureUse[];
}

export interface FurnitureInfo {
  name: string;
  malayalam: string;
  /** Default length and depth (m). */
  length: number;
  depth: number;
  /** Which settings it takes. */
  takes: readonly (keyof FurnitureOptions)[];
}

export const FURNITURE: Readonly<Record<FurnitureKind, FurnitureInfo>> = {
  bench: {
    name: 'Wooden bench',
    malayalam: 'bench',
    length: 1.8,
    depth: 0.35,
    takes: ['length', 'back'],
  },
  chair: {
    name: 'Wooden chair',
    malayalam: 'kasera',
    length: 0.45,
    depth: 0.45,
    takes: ['arms'],
  },
  stool: {
    name: 'Wooden stool',
    malayalam: 'stool',
    length: 0.35,
    depth: 0.35,
    takes: [],
  },
  table: {
    name: 'Table',
    malayalam: 'meesha',
    length: 1.8,
    depth: 0.6,
    takes: ['length'],
  },
  desk: {
    name: 'Office desk',
    malayalam: 'meesha (office)',
    length: 1.2,
    depth: 0.7,
    takes: ['length'],
  },
  counter: {
    name: 'Shop counter',
    malayalam: 'counter',
    length: 1.8,
    depth: 0.6,
    takes: ['length'],
  },
  shelf: {
    name: 'Open shelf',
    malayalam: 'thattu',
    length: 2,
    depth: 0.35,
    takes: ['length'],
  },
  'barber-chair': {
    name: 'Barber chair',
    malayalam: 'barber kasera',
    length: 0.6,
    depth: 0.6,
    takes: [],
  },
  mirror: {
    name: 'Wall mirror',
    malayalam: 'kannadi',
    length: 0.6,
    depth: 0.02,
    takes: ['length'],
  },
  switchboard: {
    name: 'Switchboard',
    malayalam: 'switch board',
    length: 0.25,
    depth: 0.04,
    takes: [],
  },
  lamp: {
    name: 'Hanging bulb',
    malayalam: 'bulb',
    length: 0.1,
    depth: 0.1,
    takes: [],
  },
  fan: {
    name: 'Ceiling fan',
    malayalam: 'fan',
    length: 1.2,
    depth: 1.2,
    takes: [],
  },
  flagpole: {
    name: 'Flagpole',
    malayalam: 'kodimaram',
    length: 0.6,
    depth: 0.6,
    takes: [],
  },
  'chair-row': {
    name: 'Cinema chair row',
    malayalam: 'kasera nira',
    length: 4,
    depth: 0.5,
    takes: ['length'],
  },
  screen: {
    name: 'Cinema screen',
    malayalam: 'screen',
    length: 7,
    depth: 0.05,
    takes: ['length'],
  },
  kiln: {
    name: 'Tile kiln',
    malayalam: 'choola',
    length: 4,
    depth: 3,
    takes: [],
  },
  chimney: {
    name: 'Factory chimney',
    malayalam: 'pukakuzhal',
    length: 1.6,
    depth: 1.6,
    takes: [],
  },
  'drying-rack': {
    name: 'Drying rack',
    malayalam: 'unakku thattu',
    length: 3,
    depth: 0.6,
    takes: ['length'],
  },
  huller: {
    name: 'Rice huller',
    malayalam: 'ura yantram',
    length: 1.2,
    depth: 0.8,
    takes: [],
  },
  engine: {
    name: 'Diesel engine',
    malayalam: 'engine',
    length: 1,
    depth: 0.6,
    takes: [],
  },
  scale: {
    name: 'Platform scale',
    malayalam: 'thulasu',
    length: 0.6,
    depth: 0.8,
    takes: [],
  },
  'low-table': {
    name: 'Low work table',
    malayalam: 'thazhnna meesha',
    length: 2,
    depth: 0.6,
    takes: ['length'],
  },
  roaster: {
    name: 'Cashew roaster',
    malayalam: 'varattu drum',
    length: 1.5,
    depth: 1,
    takes: [],
  },
  ratt: {
    name: 'Ratt (coir spinning wheel)',
    malayalam: 'ratt',
    length: 1.2,
    depth: 0.5,
    takes: [],
  },
  'school-desk': {
    name: 'School desk',
    malayalam: 'desk',
    length: 2.4,
    depth: 0.45,
    takes: ['length'],
  },
  blackboard: {
    name: 'Blackboard',
    malayalam: 'blackboard',
    length: 2.4,
    depth: 0.03,
    takes: ['length'],
  },
  'school-bell': {
    name: 'School bell',
    malayalam: 'mani',
    length: 0.8,
    depth: 0.6,
    takes: [],
  },
  partition: {
    name: 'Wooden partition screen',
    malayalam: 'thattika',
    length: 4,
    depth: 0.04,
    takes: ['length'],
  },
  cot: { name: 'Cot', malayalam: 'kattil', length: 1.9, depth: 0.9, takes: [] },
  'exam-table': {
    name: 'Examination table',
    malayalam: 'parishodhana meesha',
    length: 1.8,
    depth: 0.6,
    takes: [],
  },
  'sack-stack': {
    name: 'Stack of sacks',
    malayalam: 'chaakku koottam',
    length: 1.6,
    depth: 1,
    takes: ['length'],
  },
  pew: {
    name: 'Church pew',
    malayalam: 'pew',
    length: 3,
    depth: 0.45,
    takes: ['length'],
  },
  'altar-rail': {
    name: 'Altar rail',
    malayalam: 'altar rail',
    length: 4,
    depth: 0.3,
    takes: ['length'],
  },
  'lamp-pillar': {
    name: 'Deepasthambham (lamp pillar)',
    malayalam: 'deepasthambham',
    length: 1,
    depth: 1,
    takes: [],
  },
  kodimaram: {
    name: 'Kodimaram (temple flag mast)',
    malayalam: 'kodimaram',
    length: 0.8,
    depth: 0.8,
    takes: [],
  },
  'ablution-tank': {
    name: 'Ablution tank',
    malayalam: 'haud',
    length: 3,
    depth: 2,
    takes: [],
  },
  kurishu: {
    name: 'Kurishady (wayside cross)',
    malayalam: 'kurishady',
    length: 1.2,
    depth: 1,
    takes: [],
  },
  'bell-tower': {
    name: 'Church bell tower',
    malayalam: 'mani maalika',
    length: 2.5,
    depth: 2.5,
    takes: [],
  },
  minaret: {
    name: 'Minaret',
    malayalam: 'minaram',
    length: 1.6,
    depth: 1.6,
    takes: [],
  },
  'inner-wall': {
    name: 'Inside wall',
    malayalam: 'chumar',
    length: 4,
    depth: 0.2,
    takes: ['length'],
  },
};

export const FURNITURE_KINDS = Object.keys(FURNITURE) as FurnitureKind[];

/** A piece made from its settings. */
export function makeFurniture(
  kind: FurnitureKind,
  options: FurnitureOptions = {},
): Furniture {
  const info = FURNITURE[kind];
  const L =
    info.takes.includes('length') && options.length !== undefined
      ? options.length
      : info.length;
  const D = info.depth;
  const h = L / 2;
  const parts: FurniturePart[] = [];
  const seats: FurnitureSeat[] = [];
  const uses: FurnitureUse[] = [];
  const part = (
    name: string,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    y0: number,
    y1: number,
    material: FurniturePart['material'] = 'wood',
  ) => parts.push({ name, material, u0, u1, v0, v1, y0, y1 });
  /** Four legs at the corners of the top, and the top. */
  const legsAndTop = (top: number, thick: number, leg = 0.05) => {
    for (const [u, v, n] of [
      [-h, 0, 'ar'],
      [h - leg, 0, 'br'],
      [-h, D - leg, 'af'],
      [h - leg, D - leg, 'bf'],
    ] as const)
      part(`leg${n}`, u, u + leg, v, v + leg, 0, top - thick);
    part('top', -h, h, 0, D, top - thick, top);
  };
  let mounted = false;
  let height = 0;
  let hangs: number | undefined;
  let outdoors = false;
  switch (kind) {
    case 'bench': {
      part('leg-a', -h, -h + 0.05, 0.03, D - 0.03, 0, 0.4);
      part('leg-b', h - 0.05, h, 0.03, D - 0.03, 0, 0.4);
      part('top', -h, h, 0, D, 0.4, 0.45);
      height = 0.45;
      if (options.back) {
        part('back', -h, h, 0, 0.03, 0.45, 0.85);
        height = 0.85;
      }
      const n = Math.max(1, Math.floor(L / 0.55));
      const front = options.back ? 0.03 : 0;
      for (let k = 0; k < n; k++)
        seats.push({
          u: -h + (k + 0.5) * (L / n),
          v: (front + D) / 2,
          height: 0.45,
          depth: D - front,
        });
      break;
    }
    case 'chair': {
      legsAndTop(0.45, 0.03, 0.04);
      part('back', -h, h, 0, 0.04, 0.45, 0.9);
      height = 0.9;
      if (options.arms) {
        for (const [side, u] of [
          ['a', -h],
          ['b', h - 0.04],
        ] as const) {
          part(`arm-post-${side}`, u, u + 0.04, D - 0.05, D, 0.45, 0.65);
          part(`arm-${side}`, u, u + 0.04, 0.04, D, 0.65, 0.68);
        }
      }
      seats.push({ u: 0, v: (0.04 + D) / 2, height: 0.45, depth: D - 0.04 });
      break;
    }
    case 'stool':
      legsAndTop(0.45, 0.04, 0.04);
      height = 0.45;
      seats.push({ u: 0, v: D / 2, height: 0.45, depth: D });
      break;
    case 'table':
      legsAndTop(0.75, 0.03);
      height = 0.75;
      uses.push({ kind: 'surface', u: 0, v: D + 0.35, y: 0.75 });
      break;
    case 'desk': {
      // A pedestal of drawers on the left, a leg pair on the right, a modesty panel at the back.
      const pedestal = 0.4;
      part('pedestal', -h, -h + pedestal, 0, D, 0, 0.72);
      part('leg-br', h - 0.05, h, 0, 0.05, 0, 0.72);
      part('leg-bf', h - 0.05, h, D - 0.05, D, 0, 0.72);
      part('panel', -h + pedestal, h - 0.05, 0, 0.02, 0.3, 0.72);
      part('top', -h, h, 0, D, 0.72, 0.75);
      height = 0.75;
      uses.push({
        kind: 'surface',
        u: (pedestal - 0.05) / 2,
        v: D + 0.35,
        y: 0.75,
      });
      break;
    }
    case 'counter':
      part('body', -h, h, 0, D, 0, 0.9);
      height = 0.9;
      uses.push({ kind: 'counter', u: 0, v: D + 0.35, y: 0 });
      break;
    case 'shelf': {
      const post = 0.03;
      part('upright-a', -h, -h + post, 0, D, 0, 2);
      part('upright-b', h - post, h, 0, D, 0, 2);
      part('back', -h + post, h - post, 0, 0.02, 0, 2);
      for (const y of [0, 0.45, 0.9, 1.35, 1.8, 1.97])
        part(`board${y}`, -h + post, h - post, 0.02, D, y, y + 0.03);
      height = 2;
      mounted = true;
      uses.push({ kind: 'shelf', u: 0, v: D + 0.4, y: 1.2 });
      break;
    }
    case 'barber-chair':
      part('back', -h, h, 0, 0.06, 0, 1.1);
      part('seat', -h + 0.05, h - 0.05, 0.06, D, 0, 0.5);
      height = 1.1;
      seats.push({ u: 0, v: D / 2 + 0.03, height: 0.5, depth: D - 0.06 });
      break;
    case 'mirror':
      part('glass', -h, h, 0, D, 1.1, 1.9, 'glass');
      height = 1.9;
      mounted = true;
      uses.push({ kind: 'mirror', u: 0, v: 0.6, y: 0 });
      break;
    case 'switchboard':
      part('board', -h, h, 0, D, 1.25, 1.45);
      height = 1.45;
      mounted = true;
      uses.push({ kind: 'switch', u: 0, v: 0.5, y: 1.35 });
      break;
    case 'lamp':
      hangs = 0.6;
      uses.push({ kind: 'lamp', u: 0, v: 0, y: 0 });
      break;
    case 'fan':
      hangs = 0.4;
      uses.push({ kind: 'fan', u: 0, v: 0, y: 0 });
      break;
    case 'flagpole':
      // Centred on its middle: the base 0.6 m square, the pole up its middle.
      part('base', -0.3, 0.3, 0, 0.6, 0, 0.4, 'concrete');
      part('pole', -0.03, 0.03, 0.27, 0.33, 0.4, 6.4, 'iron');
      height = 6.4;
      outdoors = true;
      uses.push({ kind: 'flag', u: 0, v: 0.3, y: 6.4 });
      break;
    case 'chair-row': {
      // Fixed wooden seats in a row on board legs, backs joined: the chair class.
      part('back', -h, h, 0, 0.05, 0.2, 0.95);
      part('seat', -h, h, 0.05, D, 0.42, 0.45);
      const legs = Math.max(2, Math.round(L / 1) + 1);
      for (let k = 0; k < legs; k++) {
        const u = -h + (k * (L - 0.04)) / (legs - 1);
        part(`leg${k}`, u, u + 0.04, 0.05, D - 0.05, 0, 0.42);
      }
      height = 0.95;
      const n = Math.max(1, Math.floor(L / 0.5));
      for (let k = 0; k < n; k++)
        seats.push({
          u: -h + (k + 0.5) * (L / n),
          v: (0.05 + D) / 2,
          height: 0.45,
          depth: D - 0.05,
        });
      break;
    }
    case 'screen':
      part('frame', -h, h, 0, D, 1, 1.08);
      part('cloth', -h, h, 0, D, 1.08, 1.08 + L * 0.42, 'cloth');
      height = 1.08 + L * 0.42;
      mounted = true;
      break;
    case 'kiln':
      // A brick firing chamber; its iron door on the front.
      part('chamber', -h, h, 0.05, D, 0, 2.5, 'brick');
      part('door', -0.5, 0.5, 0, 0.05, 0.2, 1.4, 'iron');
      height = 2.5;
      uses.push({ kind: 'machine', u: 0, v: D + 0.6, y: 0 });
      break;
    case 'chimney': {
      // Three brick sections, each narrower, 18 m in all.
      const sections: [number, number, number][] = [
        [0.8, 0, 6],
        [0.65, 6, 12],
        [0.5, 12, 18],
      ];
      for (const [r, y0, y1] of sections)
        part(`section${y0}`, -r, r, 0.8 - r, 0.8 + r, y0, y1, 'brick');
      height = 18;
      outdoors = true;
      break;
    }
    case 'drying-rack':
      part('post-a', -h, -h + 0.06, 0, D, 0, 1.8);
      part('post-b', h - 0.06, h, 0, D, 0, 1.8);
      for (const y of [0.3, 0.7, 1.1, 1.5])
        part(`slats${y}`, -h + 0.06, h - 0.06, 0, D, y, y + 0.03);
      height = 1.8;
      uses.push({ kind: 'shelf', u: 0, v: D + 0.4, y: 1 });
      break;
    case 'huller':
      part('body', -h, h, 0, D, 0, 1.1, 'iron');
      part('hopper', -0.3, 0.3, 0.2, 0.6, 1.1, 1.45, 'iron');
      height = 1.45;
      // Its pulley on the right side, turned by the engine's belt.
      uses.push({
        kind: 'machine',
        u: h + 0.06,
        v: D / 2,
        y: 0.7,
        wheel: { radius: 0.3, axis: 'u' },
      });
      break;
    case 'engine':
      part('base', -h, h, 0, D, 0, 0.2, 'concrete');
      part('block', -0.35, 0.25, 0.05, D - 0.05, 0.2, 0.9, 'iron');
      height = 0.9;
      // The flywheel beside the block.
      uses.push({
        kind: 'machine',
        u: 0.25 + 0.06,
        v: D / 2,
        y: 0.55,
        wheel: { radius: 0.35, axis: 'u' },
      });
      break;
    case 'scale':
      part('platform', -h, h, 0.2, D, 0, 0.1, 'iron');
      part('column', -0.06, 0.06, 0, 0.12, 0, 1.2, 'iron');
      part('beam', -0.25, 0.25, 0.02, 0.1, 1.2, 1.25, 'iron');
      height = 1.25;
      uses.push({ kind: 'surface', u: 0, v: D + 0.3, y: 0.1 });
      break;
    case 'low-table':
      legsAndTop(0.45, 0.03);
      height = 0.45;
      uses.push({ kind: 'surface', u: 0, v: D + 0.35, y: 0.45 });
      break;
    case 'roaster':
      part('stand', -h, h, 0, D, 0, 0.7, 'brick');
      part('drum', -0.6, 0.6, 0.1, 0.9, 0.7, 1.5, 'iron');
      height = 1.5;
      uses.push({
        kind: 'machine',
        u: h + 0.06,
        v: D / 2,
        y: 1.1,
        wheel: { radius: 0.25, axis: 'u' },
      });
      break;
    case 'ratt':
      part('base', -h, h, 0, D, 0, 0.08);
      part('post-a', -0.1, -0.04, 0.2, 0.3, 0.08, 1.2);
      part('post-b', 0.04, 0.1, 0.2, 0.3, 0.08, 1.2);
      height = 1.3;
      // The big wheel between its posts, turned by hand.
      uses.push({
        kind: 'machine',
        u: 0,
        v: 0.25,
        y: 0.7,
        wheel: { radius: 0.5, axis: 'u' },
      });
      break;
    case 'school-desk':
      // A long sloping-topped desk on end boards: knees go under it.
      part('end-a', -h, -h + 0.04, 0.03, D - 0.03, 0, 0.67);
      part('end-b', h - 0.04, h, 0.03, D - 0.03, 0, 0.67);
      part('top', -h, h, 0, D, 0.67, 0.7);
      height = 0.7;
      uses.push({ kind: 'surface', u: 0, v: D + 0.35, y: 0.7 });
      break;
    case 'blackboard':
      part('board', -h, h, 0, D, 0.9, 2.1, 'blackboard');
      height = 2.1;
      mounted = true;
      uses.push({ kind: 'blackboard', u: 0, v: 0.8, y: 1.5 });
      break;
    case 'school-bell':
      // An iron plate hung from a post's crossbar, struck with a rod.
      part('footing', -0.25, 0.25, 0.05, 0.55, 0, 0.1, 'concrete');
      part('post', -0.06, 0.06, 0.24, 0.36, 0.1, 2.4);
      part('bar', -0.4, 0.4, 0.24, 0.36, 2.4, 2.5);
      part('plate', 0.15, 0.35, 0.28, 0.32, 1.9, 2.3, 'iron');
      height = 2.5;
      outdoors = true;
      uses.push({ kind: 'bell', u: 0.25, v: 0.9, y: 0 });
      break;
    case 'partition':
      part('screen', -h, h, 0, D, 0, 2);
      height = 2;
      break;
    case 'cot':
      legsAndTop(0.45, 0.05);
      height = 0.45;
      break;
    case 'exam-table':
      legsAndTop(0.8, 0.05);
      height = 0.8;
      uses.push({ kind: 'surface', u: 0, v: D + 0.35, y: 0.8 });
      break;
    case 'sack-stack':
      part('sacks', -h, h, 0, D, 0, 1.2, 'jute');
      height = 1.2;
      break;
    case 'pew': {
      part('leg-a', -h, -h + 0.05, 0.03, D - 0.03, 0, 0.4);
      part('leg-b', h - 0.05, h, 0.03, D - 0.03, 0, 0.4);
      part('top', -h, h, 0, D, 0.4, 0.45);
      part('back', -h, h, 0, 0.03, 0.45, 0.95);
      height = 0.95;
      const n = Math.max(1, Math.floor(L / 0.55));
      for (let k = 0; k < n; k++)
        seats.push({
          u: -h + (k + 0.5) * (L / n),
          v: (0.03 + D) / 2,
          height: 0.45,
          depth: D - 0.03,
        });
      break;
    }
    case 'altar-rail':
      part('post-a', -h, -h + 0.08, 0, 0.1, 0, 0.75);
      part('post-b', h - 0.08, h, 0, 0.1, 0, 0.75);
      part('post-m', -0.04, 0.04, 0, 0.1, 0, 0.75);
      part('rail', -h, h, 0, 0.1, 0.75, 0.82);
      part('kneeler', -h, h, 0.1, D, 0, 0.15);
      height = 0.82;
      break;
    case 'lamp-pillar': {
      // A brass lamp pillar of tiers: a shaft and a lamp plate, narrower and narrower, on a stone base.
      part('base', -0.5, 0.5, 0, 1, 0, 0.4, 'stone');
      let y = 0.4;
      for (const [k, w] of [0.45, 0.38, 0.3, 0.22].entries()) {
        part(`shaft${k}`, -0.12, 0.12, 0.38, 0.62, y, y + 0.6, 'brass');
        part(`plate${k}`, -w, w, 0.5 - w, 0.5 + w, y + 0.6, y + 0.66, 'brass');
        y += 0.66;
      }
      part('cap', -0.12, 0.12, 0.38, 0.62, y, y + 0.25, 'brass');
      height = y + 0.25;
      outdoors = true;
      break;
    }
    case 'kodimaram':
      part('base', -h, h, 0, D, 0, 0.6, 'stone');
      part('mast', -0.12, 0.12, D / 2 - 0.12, D / 2 + 0.12, 0.6, 9, 'brass');
      height = 9;
      outdoors = true;
      break;
    case 'ablution-tank': {
      const w = 0.15;
      part('rim-back', -h, h, 0, w, 0, 0.6, 'stone');
      part('rim-front', -h, h, D - w, D, 0, 0.6, 'stone');
      part('rim-a', -h, -h + w, w, D - w, 0, 0.6, 'stone');
      part('rim-b', h - w, h, w, D - w, 0, 0.6, 'stone');
      part('floor', -h + w, h - w, w, D - w, 0, 0.1, 'stone');
      height = 0.6;
      outdoors = true;
      break;
    }
    case 'kurishu':
      part('pedestal', -0.5, 0.5, 0, 1, 0, 1, 'whitewash');
      part('post-low', -0.1, 0.1, 0.4, 0.6, 1, 3.2, 'whitewash');
      part('arms', -h, h, 0.4, 0.6, 3.2, 3.4, 'whitewash');
      part('post-high', -0.1, 0.1, 0.4, 0.6, 3.4, 4, 'whitewash');
      height = 4;
      outdoors = true;
      break;
    case 'bell-tower': {
      part('shaft', -h, h, 0, D, 0, 5, 'whitewash');
      const p = 0.4;
      for (const [n, u, v] of [
        ['a', -h, 0],
        ['b', h - p, 0],
        ['c', -h, D - p],
        ['d', h - p, D - p],
      ] as const)
        part(`pier-${n}`, u, u + p, v, v + p, 5, 6.6, 'whitewash');
      part('roof', -h, h, 0, D, 6.6, 6.8, 'concrete');
      part('bell', -0.3, 0.3, D / 2 - 0.3, D / 2 + 0.3, 5.7, 6.3, 'brass');
      height = 6.8;
      outdoors = true;
      break;
    }
    case 'minaret':
      part('base', -h, h, 0, D, 0, 2, 'whitewash');
      part('shaft', -0.5, 0.5, D / 2 - 0.5, D / 2 + 0.5, 2, 9, 'whitewash');
      part('balcony', -h, h, 0, D, 9, 9.15, 'whitewash');
      part('upper', -0.4, 0.4, D / 2 - 0.4, D / 2 + 0.4, 9.15, 11, 'whitewash');
      part('cap', -0.25, 0.25, D / 2 - 0.25, D / 2 + 0.25, 11, 12, 'brass');
      height = 12;
      outdoors = true;
      break;
    case 'inner-wall':
      part('wall', -h, h, 0, D, 0, 2.9, 'whitewash');
      height = 2.9;
      break;
  }
  return {
    kind,
    length: L,
    depth: D,
    height,
    mounted,
    ...(hangs !== undefined ? { hangs } : {}),
    ...(outdoors ? { outdoors } : {}),
    parts,
    seats,
    uses,
  };
}
