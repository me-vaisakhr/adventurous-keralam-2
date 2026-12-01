import type { BuildingConfig } from '../buildings/index.js';
import { KIT_BUILDINGS } from '../kit-village.js';
import type { CompiledWorld } from './compile.js';
import type {
  AnimalKind,
  GreeneryKind,
  PropKind,
  VehicleKind,
} from './types.js';

/**
 * Which reference sheet (packages/reference) draws each kind of world item, and the sheets drawn by the world's
 * systems rather than by a config item of their own (spec: docs/superpowers/specs/2026-11-07-big-map-design.md,
 * section 6). A coverage test in the client checks every sheet and stage adapter against these.
 */

export const VEHICLE_SHEET: Readonly<Record<VehicleKind, string>> = {
  ambassador: 'vehicle.ambassador-car',
  autorickshaw: 'vehicle.autorickshaw',
  motorcycle: 'vehicle.motorcycle',
  scooter: 'vehicle.scooter',
  bicycle: 'vehicle.bicycle',
  jeep: 'vehicle.jeep',
  bus: 'vehicle.bus',
  lorry: 'vehicle.lorry',
  vanji: 'vehicle.vanji',
};

export const ANIMAL_SHEET: Readonly<Record<AnimalKind, string>> = {
  hen: 'animal.hen',
  rooster: 'animal.rooster',
  dog: 'animal.dog',
  cat: 'animal.cat',
  cow: 'animal.cow',
  goat: 'animal.goat',
};

export const GREENERY_SHEET: Readonly<Record<GreeneryKind, string>> = {
  'coconut-palm': 'tree.coconut-palm',
  arecanut: 'tree.arecanut',
  mango: 'tree.mango',
  jackfruit: 'tree.jackfruit',
  banyan: 'tree.banyan',
  plantain: 'plant.plantain',
  croton: 'plant.croton',
  chembarathi: 'plant.chembarathi',
  thechi: 'plant.thechi',
  fern: 'plant.fern',
};

export const PROP_SHEET: Readonly<Record<PropKind, string>> = {
  well: 'prop.well',
  waterfall: 'terrain.waterfall',
  spring: 'terrain.spring',
};

/** A building fixture's sheet: `prop.<kind>`, except where the stage named it otherwise. */
const FIXTURE_SHEET: Readonly<Record<string, string>> = {
  lamp: 'prop.bulb',
  fan: 'prop.ceiling-fan',
  screen: 'prop.cinema-screen',
  engine: 'prop.diesel-engine',
  scale: 'prop.platform-scale',
};
export const fixtureSheet = (kind: string): string =>
  FIXTURE_SHEET[kind] ?? `prop.${kind}`;

/** The sheet the grid draws from (its stage's tower, 11 kV DP, LT poles and service wire). */
export const POWER_SHEET = 'element.electricity';
/** The M12 assets' sheets, by their records' ids (art/records/m12-*.md), for when their sheets are written. */
export const PUMP_SHEET = 'prop.pump-set';
export const ROADSIDE_SHEET = 'infra.roadside';
export const CART_SHEET = 'vehicle.bullock-cart';

/** Sheets drawn by world systems or by what the map holds as a whole, not by a config item of their own. */
export const WORLD_SYSTEM_SHEETS: Readonly<Record<string, string>> = {
  'element.sun': 'the day cycle: light, and the bots’ schedules',
  'element.water': 'river, canals, ponds, paddy water, wells',
  'element.rain': 'monsoon weather over the map',
  'element.wind': 'plant sway, cloth, smoke',
  'element.soil': 'the land: laterite on the hill, clay in Vayalkara',
  'element.fire': 'hearths, chayakada boilers, the kiln, the cashew roaster',
  'element.smoke': 'chimneys and kitchens',
  'element.light': 'bulbs and lamps in wired buildings and bazaars',
  'element.lightning': 'monsoon storms',
  'element.mist': 'Malayoram mornings, the river at dawn',
  'terrain.village-road': "today's north–south road (legacy)",
  'terrain.slope': "Malayoram's hillsides (the land's rise and hills)",
  'terrain.paddy-field': 'paddy fields',
  'terrain.drain': 'roadside drains in the bazaars',
  'terrain.stream': 'the hill stream (water lines)',
  'terrain.jeep-trail': 'the jeep-only road to the waterfall',
  'terrain.road': 'the road network',
  'terrain.pond': 'ponds',
  'terrain.kadavu': 'kadavus',
  'terrain.canal': 'canals (water lines)',
  'terrain.river': 'the river (water lines)',
  'building.chenkallu-wall': 'compound walls',
  'building.house': "today's houses (legacy)",
  'building.chayakada': "today's chayakada and its service (legacy)",
  'building.kit': 'every plot',
  'human.lowpoly-villager': 'every bot and player',
  'garment.mundu': 'the wardrobe',
  'garment.saree': 'the wardrobe',
  'prop.bucket': 'wells and kadavus',
  'prop.rope': 'wells, bus and lorry loads, tethers',
  'prop.tea-glass': 'chayakadas',
  'prop.bottle': 'toddy shops and stores',
  'prop.basket': 'workers and stalls',
  'prop.sack': 'the mill, stores, loads',
  'prop.money': 'shops',
  'plant.grass': 'ground cover near the camera',
  'plant.ground-cover': 'ground cover near the camera',
  'plant.paddy-rice': 'paddy fields',
  'plant.algae': 'still water',
  'plant.moss': 'walls, wells, kadavu steps',
  'animal.cattle-egret': 'paddy birds beside the cows',
  'animal.pond-heron': 'paddy and pond birds',
  'animal.white-throated-kingfisher': 'paddy and wire birds',
  'animal.common-kingfisher': 'river and canal birds',
  'animal.paddy-birds': 'paddy birds',
  'animal.house-crow': 'market and house birds',
};

/** Not placed, and why. */
export const NOT_PLACED: Readonly<Record<string, string>> = {
  'vehicle.tyre': 'a part of every vehicle',
  'vehicle.wheel': 'a part of every vehicle',
  'vehicle.glass': 'a part of every vehicle',
  'human.villager': 'the KL80 lab body; players drive the low-poly villager',
  'garment.salwar-kameez': "Codex's cloth area; rare in a 1980s village",
  'animal.ox':
    "the ox session's; ox pairs at house sheds and plough teams come with its hand-over (carts draw their own bullocks)",
};

/** Every sheet the world places: its items, its buildings' fixtures (new plots and today's kit buildings) and its systems. */
export function placedSheets(world: CompiledWorld): Set<string> {
  const buildings: BuildingConfig[] = [
    ...world.plots.map((p) => p.plot.building),
    ...KIT_BUILDINGS.map((b) => b.layout.config),
  ];
  return new Set<string>([
    ...world.parking.map((p) => VEHICLE_SHEET[p.vehicle]),
    ...world.routes.map((r) => VEHICLE_SHEET[r.vehicle]),
    ...world.animals.map((a) => ANIMAL_SHEET[a.animal]),
    ...world.plants.map((p) => GREENERY_SHEET[p.kind]),
    ...world.props.map((p) => PROP_SHEET[p.kind]),
    ...buildings.flatMap((b) =>
      (b.fixtures ?? []).map((f) => fixtureSheet(f.kind)),
    ),
    // The grid's poles, lines, transformers and substation (power/), with each feeder's scheduled cuts.
    ...(world.power.poles.length > 0 ? [POWER_SHEET] : []),
    ...(world.pumps.length > 0 ? [PUMP_SHEET] : []),
    ...(world.carts.runs.length > 0 ? [CART_SHEET] : []),
    // The roadside's stones, boards and boxes are config; its culverts and stop boards follow the roads.
    ...(world.config.links.roadside ? [ROADSIDE_SHEET] : []),
    ...Object.keys(WORLD_SYSTEM_SHEETS),
  ]);
}
