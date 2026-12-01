import type { Leg } from '../road/route.js';
import type { Along, RoadKind } from '../road/kinds.js';
import type { RoadConfig, RoadNodeConfig } from '../road/network.js';
import type { BuildingConfig, QuarterTurn } from '../buildings/index.js';
import type { Area, Spot } from '../village.js';
import type { PowerConfig } from './power/config.js';
import type { PumpSetConfig } from './pumps/config.js';
import type { RoadsideConfig } from './roadside/config.js';
import type { CartsConfig } from './carts/config.js';

/**
 * The big map as configuration (spec: docs/superpowers/specs/2026-11-07-big-map-design.md). Place files hold data
 * only; compile.ts builds them and check.ts proves them. Coordinates: metres, +x east, −z north.
 */

export interface Hill extends Spot {
  /** Its foot is this far from its middle; it stands this high (m), a smooth bump. */
  radius: number;
  height: number;
}

/**
 * A cliff: the land in front of its lip dropped `drop` m, `width` m across and `depth` m out (a waterfall's plunge).
 * The lip is (x, z); `facing` is the unit plan direction out over the drop.
 */
export interface Cliff extends Spot {
  facing: Spot;
  width: number;
  depth: number;
  drop: number;
}

export interface LandConfig {
  /** The plains' height (m). */
  plain: number;
  /** The land rises eastward by `height` m between x `from` and x `to` (smoothstep). */
  rise: { from: number; to: number; height: number };
  /** Gentle roll over open ground: this high at most (m). */
  roll: number;
}

export type WaterKind = 'river' | 'canal' | 'stream';

/** The water's surface (m) at one of a water line's points: `at` indexes `points`. */
export interface WaterLevel {
  at: number;
  level: number;
}

export interface WaterLine {
  id: string;
  kind: WaterKind;
  /** The middle of the channel, upstream first. */
  points: readonly Spot[];
  width: number;
  /** The water's depth at the middle of the channel (m): the bed lies this far under the surface. */
  depth: number;
  /**
   * The surface at chosen points, falling straight by length between them; each end not given takes its default
   * (below). Left out altogether, the water follows the land: it starts at its bank less a freeboard (or at today's
   * thodu where it leaves today's village), falls gently, never rises, keeps under its banks, and drops at its end to
   * the water it runs into (or to today's thodu). checkWorld proves a given surface: `water-climbs`, `water-over-bank`.
   */
  surface?: readonly WaterLevel[];
}

export interface Pond {
  id: string;
  area: Area;
  depth: number;
}

export interface PaddyField {
  id: string;
  area: Area;
  /** How far the field lies below its bunds (m). */
  sink: number;
}

/** A road in the world: the roads kit's config, and whether only the jeep may use it (the hill trail). */
export interface WorldRoad extends RoadConfig {
  jeepOnly?: boolean;
}

/** What sets a road's grade limit: its kind, or the jeep trail. */
export type RoadKindLimit = RoadKind | 'jeep';

/** A road node; its height comes from the land when left out. */
export type WorldNode = Omit<RoadNodeConfig, 'height'> & { height?: number };

export interface Plot {
  id: string;
  building: BuildingConfig;
  x: number;
  z: number;
  turns: QuarterTurn;
  /** The road (or footpath) its front faces. */
  frontage: string;
  /** People who live here: compile makes a `home` spot at its front door for them. */
  residents?: number;
}

export interface Footpath {
  id: string;
  points: readonly Spot[];
  width: number;
}

export interface Kadavu {
  id: string;
  x: number;
  z: number;
  /** Unit plan direction from the land down the steps into the water. */
  facing: Spot;
}

export interface Ferry {
  id: string;
  /** Kadavu ids on the two banks. */
  from: string;
  to: string;
}

export type SpotKind =
  | 'tea'
  | 'shop'
  | 'work'
  | 'worship'
  | 'aalthara'
  | 'play'
  | 'school'
  | 'home'
  | 'well'
  | 'toddy'
  | 'cinema'
  | 'wander';

export interface BotSpot {
  id: string;
  kind: SpotKind;
  x: number;
  z: number;
  /** How many bots can use it at once. */
  capacity: number;
}

export type VehicleKind =
  | 'ambassador'
  | 'autorickshaw'
  | 'motorcycle'
  | 'scooter'
  | 'bicycle'
  | 'jeep'
  | 'bus'
  | 'lorry'
  | 'vanji';

/** A wall of a plot's building, as seen from outside it. */
export type WallSide = 'front' | 'back' | 'left' | 'right';

/**
 * What a parked vehicle stands by; compile works out where it stands and which way it faces (spec revision: parking by
 * anchors). `along` is metres from the wall's middle toward its right as seen from outside (default: the front's
 * right-hand end, clear of the door; the middle of any other wall).
 */
export type ParkingAnchor =
  /** Against a wall or veranda pillar: a bicycle leaning on it (`lean`), or a scooter or Bullet on its stand, tail to the wall. */
  | { plot: string; side: WallSide; along?: number; lean?: true }
  /** In the compound's drive beside the house (default its right side), nose to the front. */
  | { plot: string; porch: true; side?: 'left' | 'right' }
  /** In the yard beside a mill's, quarry's or godown's wall, parallel to it. */
  | { plot: string; yard: WallSide; along?: number }
  /**
   * A stand on a road's edge (autos, taxis, the jeep): slot 0 at `s` along `stand` (a road id), each next slot
   * STAND_GAP behind it, facing the way traffic runs on that side (keep left: `left` faces the road's direction).
   */
  | { stand: string; s: Along; slot: number; side?: 'left' | 'right' }
  /** Tied at a kadavu, afloat beside the foot of its steps (`side` of the flight, or at its foot). */
  | { kadavu: string; side?: 'left' | 'right' };

export interface ParkingConfig {
  id: string;
  vehicle: VehicleKind;
  at: ParkingAnchor;
}

/** How a parked vehicle rests: on its wheels, on its stand, leaning on a wall, or afloat. */
export type ParkedPose = 'wheels' | 'stand' | 'lean' | 'afloat';

/** A parked vehicle where compile placed it. */
export interface Parking {
  id: string;
  vehicle: VehicleKind;
  at: ParkingAnchor;
  x: number;
  z: number;
  /** Radians about +y; 0 faces +z. */
  heading: number;
  pose: ParkedPose;
  /** Its tilt about its own length (radians; + lowers its right side): a lean on a wall, a Bullet on its side stand. */
  roll: number;
}

export type AnimalKind = 'hen' | 'rooster' | 'dog' | 'cat' | 'cow' | 'goat';

export interface AnimalHome {
  id: string;
  animal: AnimalKind;
  x: number;
  z: number;
  count: number;
  /** How far they range from home (m). */
  range: number;
}

export type GreeneryKind =
  | 'coconut-palm'
  | 'arecanut'
  | 'mango'
  | 'jackfruit'
  | 'banyan'
  | 'plantain'
  | 'croton'
  | 'chembarathi'
  | 'thechi'
  | 'fern';

export interface GreeneryZone {
  id: string;
  area: Area;
  kinds: readonly { kind: GreeneryKind; share: number }[];
  /** The least distance between two plants (m). */
  spacing: number;
  seed: number;
}

export type PropKind = 'well' | 'waterfall' | 'spring';

export interface Prop {
  id: string;
  kind: PropKind;
  x: number;
  z: number;
}

/** What a place and the links share. */
export interface WorldPart {
  hills?: readonly Hill[];
  cliffs?: readonly Cliff[];
  nodes?: readonly WorldNode[];
  roads?: readonly WorldRoad[];
  water?: readonly WaterLine[];
  ponds?: readonly Pond[];
  paddy?: readonly PaddyField[];
  footpaths?: readonly Footpath[];
  kadavus?: readonly Kadavu[];
  plots?: readonly Plot[];
  props?: readonly Prop[];
  spots?: readonly BotSpot[];
  parking?: readonly ParkingConfig[];
  animals?: readonly AnimalHome[];
  greenery?: readonly GreeneryZone[];
  /** The grid: substations, feeders, transformers, lines and extra lamps (power/config.ts). */
  power?: PowerConfig;
  /** Farm pump sets, placed by their source and field (pumps/config.ts). */
  pumps?: readonly PumpSetConfig[];
  /** Stones, boards, letter boxes, kerbs and stop names along the roads (roadside/config.ts). */
  roadside?: RoadsideConfig;
  /** Bullock-cart stands and their daily runs (carts/config.ts). */
  carts?: CartsConfig;
  /** Where buses wait between runs (stands.ts). */
  busStands?: readonly BusStand[];
}

export interface PlaceConfig extends WorldPart {
  id: string;
  name: string;
  bounds: Area;
  /** Where a new player in this place starts. */
  spawn: Spot;
  /** Today's village: inside this area its own land, solids and buildings are used, and no new plot may stand. */
  legacy?: Area;
}

export interface LinksConfig extends WorldPart {
  ferries?: readonly Ferry[];
}

/**
 * A bus stand (spec docs/superpowers/specs/2026-11-14-vehicles-with-purpose-design.md §3 "Route end"): `bays` buses
 * wait nose to tail on `side` of `road`, off the carriageway, the first bay's middle at `s`, the rest queued back from
 * it (keep left: on the left a bus faces the road's way). A bus waits facing the way it leaves.
 */
export interface BusStand {
  id: string;
  road: string;
  s: Along;
  side: 'left' | 'right';
  bays: number;
}

export interface VehicleRoute {
  id: string;
  vehicle: 'bus' | 'lorry';
  /** A loop's way round; an out-and-back run's out run, from its home stand to its far stand (back is the reverse). */
  legs: readonly Leg[];
  loop: boolean;
  count: number;
  /**
   * A bus route's stands (BusStand ids): an out-and-back run's home stand on its first leg and far stand on its last;
   * a loop's one stand, where it waits between rounds. Lorries have none.
   */
  stands?: readonly [home: string, far: string] | readonly [stand: string];
}

export interface WorldConfig {
  land: LandConfig;
  places: readonly PlaceConfig[];
  links: LinksConfig;
  routes: readonly VehicleRoute[];
}
