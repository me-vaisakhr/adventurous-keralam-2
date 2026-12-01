import {
  CLOSED_SHOP,
  STANDING_RADIUS,
  steerThroughDoorway,
  type ShopState,
} from './first-locality.js';
import { isOnSteps } from './land.js';
import { isTooSteep, slopeSpeedFactor } from './slope.js';
import {
  clampToWalk,
  inLegacy,
  isDeepWater,
  isWalkSolid,
  walkLandAt,
  walkWorld,
} from './walk-world.js';
import { SLOW, type Body } from './obstacle/body.js';
import { groundOf } from './obstacle/field.js';
import { react, type LooseThing, type Reaction } from './obstacle/react.js';
import { stepThroughHouse } from './house-placement.js';
import { isInOpenCupboardSweep } from './house-fixtures.js';
import { isInDoorLeaf, leafBlocksStep } from './doors.js';
export type { HousePorch } from './house-placement.js';
export {
  canReachHouseBoard,
  canReachHouseCupboard,
  canReachHouseWindow,
  freeSeatNear,
  HOUSE_BOARDS,
  HOUSE_CUPBOARDS,
  HOUSE_FANS,
  HOUSE_SEATS,
  HOUSE_WINDOWS,
  houseWindow,
  houseBoard,
  houseCupboard,
  houseFixtureAt,
  houseSeat,
  isInOpenCupboardSweep,
  seatsOfFixture,
  tharaCrossLeggedSpot,
} from './house-fixtures.js';
export {
  canReachDoor,
  DOOR_LEAVES,
  DOOR_SWING_SECONDS,
  DOOR_WORK,
  DOORS,
  distanceToLeaf,
  doorById,
  doorNormal,
  doorReach,
  HOUSE_DOOR_LEAVES,
  HOUSE_DOORS,
  STOREROOM_DOOR,
  STOREROOM_DOOR_LEAF,
  isInDoorLeaf,
  isInLeafSweep,
  leafBlocksStep,
  leafDirection,
  leafHandle,
  leafShare,
  leafSwingLimit,
  leavesOfDoor,
  standAsideFromDoor,
} from './doors.js';
export type { Door, DoorLeaf, DoorLeafShares } from './doors.js';
export type {
  HouseBoard,
  HouseCupboard,
  HouseFan,
  HouseFixture,
  HouseSeat,
  HouseSeatKind,
  HouseWindow,
  SeatHands,
} from './house-fixtures.js';
export {
  AUTHORED_WELLS,
  authoredHouseGroundHeightAt,
  HOUSE_PLACEMENTS,
  HOUSE_COLLISION,
  HOUSE_SOLIDS_BY_ID,
  HOUSE_UPPER_SOLIDS_BY_ID,
  houseLevelHeightAt,
  houseLocal,
  housePorch,
  stepThroughHouse,
  isAuthoredHouseSolid,
  occupiedHouseAt,
} from './house-placement.js';
import { MOVEMENT_SPEEDS, type Gait } from './stamina.js';
import { planksBlockStep, stepThroughKit } from './kit-village.js';
export {
  BUCKET,
  BUCKET_STANDS,
  CARRY_STRENGTH_KG,
  carriedKg,
  carryEffort,
  carrySpeedFactor,
  SET_DOWN_REACH,
  WATER_TASKS,
  waterAfter,
  waterSpotAt,
  WELL_DRAW_DISTANCE,
  WELL_SPOTS,
} from './water.js';
export type {
  BucketStand,
  GroundBucket,
  WaterSpot,
  WaterTask,
  WellSpots,
} from './water.js';
export { CHORE_SPOTS, CHORES, choreSpotAt, choreWorkPlace } from './chores.js';
export type { Chore, ChoreSpot } from './chores.js';

export {
  advanceStamina,
  effectiveGait,
  FRESH_STAMINA,
  MOVEMENT_SPEEDS,
  movementSpeed,
  spendJump,
  STAMINA,
} from './stamina.js';
export type { Gait, Stamina } from './stamina.js';

export {
  consumersFor,
  DEFAULT_BOARD,
  outageInHour,
  OUTAGES,
  supplyOnAt,
} from './power.js';
export type { BoardSettings, Consumers } from './power.js';
export {
  ENCLOSURES,
  CHAYAKADA_GROUNDS,
  CHENKALLU_SHOP_WALLS,
  GREENERY,
  isVillageSolid,
  village,
  villageGroundHeightAt,
  villageGrass,
  villagePaddy,
  AALTHARA_STEPS,
  AALTHARA_TRUNK_RADIUS,
  aaltharaAt,
  aaltharaSteps,
  ROAD_SHOULDER,
  shoulderedRoad,
  villagePlanting,
  TREE_TRUNK_RADIUS,
  WORLD_BOUNDS,
  type Area,
  type Building,
  type BuildingKind,
  type Compound,
  type Enclosure,
  type GrassKind,
  type Planted,
  type ShrubKind,
  type Spot,
  type TreeKind,
} from './village.js';
export {
  INSECT_SPECIES,
  pickSpecies,
  RARITY,
  speciesOfKind,
  type FlightStyle,
  type InsectSpecies,
} from './insect-species.js';
export {
  DIP,
  flightDip,
  flightHeading,
  flightPoint,
  flightSeconds,
  seedShare,
  type FlightSegment,
} from './insect-flight.js';
export {
  insectHabitat,
  type InsectHabitat,
  type InsectSpot,
} from './insect-habitat.js';
export {
  indexWithinKind,
  PLANT_SIZE_SPREAD,
  plantPose,
  pointOnPlant,
  type PlantPose,
} from './plant-pose.js';
export {
  compoundSteps,
  compoundTerraces,
  distanceToArea,
  isOnSteps,
  LAND,
  LAND_EXTENT,
  landForMeshAt,
  landHeightAt,
  moundCuts,
  terraceFaces,
  type Face,
  type Steps,
  type Terrace,
} from './land.js';
export { isTooSteep, SLOPE, slopeSpeedFactor, uphillShare } from './slope.js';
export {
  cutFaceLimit,
  degreesOf,
  DRY_SLOPE,
  gradeOf,
  HILL,
  ROLLERS,
  rollingAcceleration,
  safetyFactor,
  slopeWalk,
  slopeWetness,
  startsRolling,
  stepSlope,
  washedDepth,
  washRate,
  waterTable,
  type Roller,
  type SlopeStep,
  type SlopeWater,
} from './hillslope.js';
export {
  BUND_RIDGE,
  bundSlipChance,
  DRY_PLOT,
  KEEP,
  PADDY,
  paddyStageOn,
  plotLook,
  stepPlot,
  wadeDepth,
  wadeSpeed,
  weirFlow,
  type FieldLook,
  type PaddyStage,
  type Plot,
  type PlotInputs,
  type PlotStep,
} from './paddy.js';
export {
  baseflow,
  BREEDING_DAYS,
  CANAL,
  canalDepth,
  canalWeed,
  RIVER,
  riverDepth,
  capacity,
  catchmentFlow,
  depthFor,
  floodHazard,
  manningFlow,
  ROUGHNESS,
  RUNOFF_SHARE,
  stepBlockage,
  stepStorm,
  STREAM,
  surfaceSpeed,
  type Channel,
  type Hazard,
} from './channels.js';
export {
  fillMinutes,
  SPRING,
  springFlow,
  springMuddy,
  springState,
  type SpringState,
  type SpringYear,
} from './springs.js';
export {
  curtainWidth,
  fallLook,
  fallSeconds,
  impactSpeed,
  sprayReach,
  throwDistance,
  type FallLook,
} from './falls.js';
export {
  algae,
  POND,
  pondLevel,
  stepsShowing,
  waterTableBelow,
} from './ponds.js';
export {
  fallEnergy,
  fernFronds,
  flowering,
  FRUIT,
  fruitFallChance,
  fruiting,
  greenness,
  hibiscusOpen,
  inMonths,
  mossGreen,
  PHENOLOGY,
  plantainStage,
  riceLodges,
  riceStage,
  shadeCooling,
  topsoil,
  WIND_LIMITS,
  type PlantainStage,
  type RiceStage,
  type Species,
} from './growth.js';
export {
  clusterCount,
  crownFullness,
  FRUIT_LIFE,
  fruitAge,
  fruitAtAge,
  fruitState,
  FROND_DAYS,
  frondAt,
  frondFallChance,
  type FrondStage,
  type FrondState,
  LEAF_LIFE,
  leafFallChance,
  leafFlush,
  leafYellowing,
  type FruitCalendar,
  type FruitKind,
  type FruitPhase,
  type FruitState,
  type LeafCalendar,
  type LeafKind,
} from './fruit-life.js';
export {
  crotonColour,
  FOOTSTEP_WEAR,
  grassGrowth,
  grassHeads,
  grassHeight,
  leafShreds,
  mimosaOpen,
  pathRecovered,
  plantainAt,
  plantainFails,
  plantainLeaves,
  PLANTAIN_LEAF,
  leafWindDose,
  seasonWind,
  type PlantainLeafStage,
  type PlantainLeafState,
  plantainLoad,
  PLANTAIN_HOLD,
  plantainTopples,
  SHOOT,
  type PlantainFailure,
  riceAt,
  shredDose,
  STEMS,
  stemLean,
  stemPeriod,
  stemPush,
  stepStem,
  type Plantain,
  type Stem,
  type StemState,
  type Rice,
} from './plant-life.js';
export {
  dailyRain,
  monthOf,
  MONTH_RAIN,
  rainBefore,
  rainyDayRate,
} from './seasons.js';
export { STUMBLE, stumbleChance } from './stumble.js';
export {
  canalFlow,
  KADAVU,
  kadavuAt,
  kadavuFlight,
  kadavuFlights,
  kadavuHeightAt,
  overWater,
  standsOnKadavu,
  WATER,
  waterAreas,
  waterBodies,
  waterlineAt,
  waterlineUnder,
  HAND_DIP,
  type Kadavu,
  type KadavuFlight,
  type WaterBody,
  type WaterKind,
} from './water-bodies.js';
export { WaveField, WAVES, type WaveFieldOptions } from './wave-field.js';
export {
  capVolume,
  draught,
  FLOAT,
  segmentArea,
  stepFloat,
  waterline,
  type Ball,
  type Basin,
  type Currents,
  type FloatState,
  type FloatStep,
} from './floating.js';
export {
  darkening,
  DRY_SOIL,
  dustiness,
  evaporationRate,
  footprintDepth,
  gripOf,
  groundState,
  rainRate,
  rutDepth,
  SOILS,
  stepGround,
  surfaceWetness,
  wetness,
  type GroundState,
  type GroundWater,
  type Soil,
} from './soil.js';
export {
  dewPoint,
  groundChill,
  hazeOf,
  humidityAt,
  mistAt,
  steamFog,
  visibility,
  type Haze,
  type Mist,
  type MistConditions,
} from './mist.js';
export * from './weather.js';
export {
  attractiveRadius,
  flashRate,
  kilometresFromDelay,
  SOUND_SPEED,
  stepEffect,
  stepVoltage,
  stormLikelihood,
  strikePoint,
  strikingDistance,
  strokeCurrent,
  thunderDelay,
  thunderSound,
  type Rod,
} from './lightning.js';
export {
  PUMP,
  pumpFlow,
  SPIN,
  spinToward,
  stepTank,
  stepWell,
  type Tank,
  type WellWater,
} from './pumping.js';
export {
  ampsFor,
  BODY,
  DEVICES,
  FAN_STEPS,
  fuseOf,
  houseVoltage,
  lineFaultChance,
  MAINS,
  METER_TURNS_PER_UNIT,
  meterTurnsPerMinute,
  runAt,
  shockAmps,
  shockEffect,
  stepFuse,
  TUBE_STRIKES,
  villageDemand,
  type Device,
  type DeviceKind,
  type Fuse,
  type Running,
  type ShockEffect,
} from './electricity.js';
export {
  darkAdapted,
  fireLumens,
  lampLight,
  LAMPS,
  moonLight,
  moonLit,
  moonPosition,
  seenBrightness,
  SIGHT_WORDS,
  sightAt,
  skyLight,
  STARLIGHT,
  twilightMinutes,
  type Lamp,
  type Sight,
} from './light.js';
export {
  buoyancyFlux,
  finalRise,
  riseAfter,
  saturation,
  smokeFeel,
  SMOKES,
  smokeThickness,
  SPREAD,
  stabilityOf,
  steamSeconds,
  type Stability,
} from './smoke.js';
export {
  canLight,
  douse,
  emberReach,
  FIRE,
  flameHeight,
  flamesReach,
  flameTilt,
  FUELS,
  heatRelease,
  light,
  MATCH,
  matchSurvives,
  radiantFlux,
  smokeRate,
  stepFire,
  unlit,
  type FireAir,
  type FirePhase,
  type FireState,
  type Fuel,
} from './fire.js';
export {
  airMass,
  daylightHours,
  declination,
  equationOfTime,
  KERALA,
  MID_MONTH,
  shadowLength,
  solarTime,
  sunlightOnGround,
  sunPosition,
  type Place,
  type SunPosition,
} from './sun.js';
export {
  airTemperature,
  CLIMATE,
  convection,
  SURFACES,
  surfaceDay,
  surfaceTemperature,
  touchFeel,
  type Conditions,
  type Surface,
} from './heat.js';
export {
  AIR,
  BEAUFORT,
  beaufortOf,
  BLOWN,
  blowOut,
  DUST,
  dustRate,
  liftSpeed,
  shelterBehind,
  slideSpeed,
  stepBlown,
  terminalSpeed,
  updraftAt,
  type AirMotion,
  type BeaufortForce,
  type Blown,
  type BlownPhase,
  type BlownState,
} from './wind.js';
export {
  COIR_ROPE,
  ROPE_AGE,
  ropeMargin,
  ropeMass,
  ropeStrength,
  sagUnder,
  tieTension,
  type RopeAge,
} from './rope.js';
export {
  breakChance,
  coolTea,
  frothAfter,
  GLASS_BREAKS,
  pullTea,
  TEA,
  teaFeel,
  type GlassGround,
} from './tea.js';
export {
  bottleBall,
  bottleBody,
  floatAngle,
  GLASS,
  inflow,
  MOUTHS,
  mouthBelow,
  SHAPES,
  type BottleBody,
} from './bottle.js';
export {
  bobDent,
  dentOf,
  IMPACT,
  waterImpact,
  type Dent,
  type Hit,
  type WaterImpact,
} from './water-impact.js';
export { REACH, reachStance, type ReachStance } from './reach.js';
export {
  ALARM,
  senseWariness,
  type SensedPerson,
  type SensingInsect,
} from './insect-sense.js';
export {
  BRAIN,
  CATCH,
  decide,
  flee,
  socketPoint,
  startle,
  type BrainContext,
  type BrainPerson,
  type InsectBody,
  type Posture,
} from './insect-brain.js';
export {
  BOTTLE_REACH,
  BOTTLES,
  bottleSpots,
  JAR_LIFE,
  jarredCondition,
  type BottleSpot,
} from './insect-jar.js';
export {
  BACKGROUND,
  backgroundInsects,
  type BackgroundInsect,
} from './background-insects.js';
export {
  COCONUT,
  fallFrom,
  GRAVITY,
  PLANTAIN,
  snapsPlantain,
  type Fall,
} from './plants.js';

export {
  canInspectTeaShop,
  canOrderTea,
  canRequestTeaService,
  canSitAtTeaShopBench,
  canSitOnFloorAt,
  canUseStoreroomDoor,
  CLOSED_SHOP,
  isInsideStoreroom,
  isInStoreroomDoorway,
  STOREROOM_STEPS,
  canUseSwitchboard,
  teaShopFixtureAt,
  STORE_BUNCH,
  isBananaBunch,
  type TeaShopFixture,
  groundHeightAt,
  isTeaShopSolid,
  isInsideTeaShop,
  isWithinTeaShopPremises,
  teaShop,
  teaShopBenchPosition,
  teaShopBenchStandPosition,
  teaServingPosition,
  teaShopInteractionAt,
  trayItemOffset,
  bananaBunchAt,
  BANANAS_PER_BUNCH,
  STANDING_RADIUS,
  traySurfaceAt,
} from './first-locality.js';
export type {
  BananaBunchId,
  ShopState,
  TraySurface,
  TeaShopBench,
  TeaShopInteraction,
  TeaShopSeat,
} from './first-locality.js';

export interface Position {
  x: number;
  z: number;
  /** Storey: absent or 0 on the ground floor, 1 on a house's upper floor. */
  level?: number;
}
export interface MovementIntent {
  sequence: number;
  x: number;
  z: number;
  /** Requested gait; the server decides what stamina allows. */
  gait?: Gait;
}

const MAX_AXIS = 1;
/** Two people's centres keep at least this far apart: shoulder to shoulder (m). */
export const PERSON_GAP = 0.44;

/** A building kit stair or upper floor decides a step first; else an authored house's; else the ground's rules. */
function stepThrough(
  from: Position,
  to: { x: number; z: number },
): { level: number; decided: boolean } | 'blocked' {
  const kit = stepThroughKit(from, to, STANDING_RADIUS);
  if (kit === 'blocked' || kit.decided) return kit;
  // Off the foot of a kit stair the kit hands back the ground floor: the house rules must see that level, not the
  // flight's (else someone "upstairs" outside an authored house is blocked, stuck on the last tread).
  return stepThroughHouse({ ...from, level: kit.level }, to, STANDING_RADIUS);
}

/**
 * Whether a standing person here overlaps the chayakada, anything else in the
 * village or, out on the big map, its solids and deep water (stepping here
 * `from` somewhere; see `isWalkSolid`).
 */
export function isWorldSolid(position: Position, from?: Position): boolean {
  return isWalkSolid(position, from);
}

/**
 * Whether a person can stand here: on the ground clear of solids, on a stair
 * flight, or upstairs on a house's upper floor. Used to accept a saved spot.
 */
export function isStandingSpot(
  position: Position,
  shop: ShopState = CLOSED_SHOP,
): boolean {
  const step = stepThrough(position, position);
  if (step === 'blocked') return false;
  if (isInDoorLeaf(position, shop.doorLeaves, STANDING_RADIUS)) return false;
  return step.decided || !isWorldSolid(position);
}

export function normalizeIntent(intent: MovementIntent): MovementIntent {
  if (
    !Number.isSafeInteger(intent.sequence) ||
    intent.sequence < 0 ||
    !Number.isFinite(intent.x) ||
    !Number.isFinite(intent.z) ||
    Math.abs(intent.x) > MAX_AXIS ||
    Math.abs(intent.z) > MAX_AXIS
  )
    throw new Error('Invalid movement intent');
  const length = Math.hypot(intent.x, intent.z);
  return length > 1
    ? { ...intent, x: intent.x / length, z: intent.z / length }
    : intent;
}

/** Rise over run on the land between two spots (0 for no move). */
export function landGrade(from: Position, to: Position): number {
  const run = Math.hypot(to.x - from.x, to.z - from.z);
  return run > 0 ? (walkLandAt(to) - walkLandAt(from)) / run : 0;
}

/**
 * The land's grade a step meets, measured over at least `SLOPE_RUN` m along it. A tick's step is a few centimetres:
 * over that run a road's edge or a slab's 4 cm lip read as a cliff and stopped the walker (2026-11-14); over half a
 * metre a lip is a lip and a cut face is still a face.
 */
export const SLOPE_RUN = 0.5;
/**
 * A steep stretch no higher than this (m) over BANK_REACH ahead is a bank stepped up or down (a paddy bund's side, a
 * yard's edge), slowly, not a face: the walk grid the villagers path on lets them over it, so a player must be too
 * (stuck audit, 2026-11-14). Higher, it is a face nobody walks.
 */
export const BANK_HIGH = 0.75;
const BANK_REACH = 1.5;

/** Whether a step meets land too steep to walk: steep over SLOPE_RUN, and changing more than BANK_HIGH within reach. */
export function isFaceAhead(from: Position, to: Position): boolean {
  if (!isTooSteep(stepGrade(from, to))) return false;
  const run = Math.hypot(to.x - from.x, to.z - from.z);
  if (run === 0) return false;
  const ux = (to.x - from.x) / run;
  const uz = (to.z - from.z) / run;
  const here = walkLandAt(from);
  for (let s = 0.25; s <= BANK_REACH + 1e-9; s += 0.25)
    if (
      Math.abs(walkLandAt({ x: from.x + ux * s, z: from.z + uz * s }) - here) >
      BANK_HIGH
    )
      return true;
  return false;
}
export function stepGrade(from: Position, to: Position): number {
  const run = Math.hypot(to.x - from.x, to.z - from.z);
  if (run === 0) return 0;
  const share = Math.max(1, SLOPE_RUN / run);
  return landGrade(from, {
    x: from.x + (to.x - from.x) * share,
    z: from.z + (to.z - from.z) * share,
  });
}

export interface MoveOptions {
  /** The walker's body: with it, the obstacle rule decides steps out on the big map; without, the plain rules. */
  body?: Body;
  /** Loose things where they are now (the server's state). */
  loose?: readonly LooseThing[];
}

/**
 * A step of a walker, and how they met what is in the way (obstacle brain): out on the big map with a body, the rule
 * steps, ducks and pushes here; a vault, climb or drop comes back unmoved, for the caller to commit to.
 */
export function moveBody(
  position: Position,
  intent: MovementIntent,
  seconds: number,
  metresPerSecond: number = MOVEMENT_SPEEDS.walk,
  /** Doors that open or close a way through. */
  shop: ShopState = CLOSED_SHOP,
  /** Other people (on any storey): nobody walks through them. */
  people: readonly Position[] = [],
  { body, loose = [] }: MoveOptions = {},
): { position: Position; reaction: Reaction } {
  if (!Number.isFinite(seconds) || seconds <= 0)
    throw new Error('Invalid simulation duration');
  if (!Number.isFinite(metresPerSecond) || metresPerSecond < 0)
    throw new Error('Invalid movement speed');
  const normalized = steerThroughDoorway(
    position,
    normalizeIntent(intent),
    shop,
  );
  // Uphill the step is shorter, downhill a little longer (on the land alone).
  const reach = metresPerSecond * seconds;
  const ahead = clampToWalk({
    x: position.x + normalized.x * reach,
    z: position.z + normalized.z * reach,
  });
  const distance = reach * slopeSpeedFactor(stepGrade(position, ahead));
  const next = clampToWalk({
    x: position.x + normalized.x * distance,
    z: position.z + normalized.z * distance,
  });
  // A house's stairs and upper floor decide steps inside it; elsewhere the
  // ground's solids do. Sliding along a wall tries each axis in turn.
  const compiled = walkWorld();
  const ruled = body !== undefined && compiled !== undefined;
  // Set inside `attempt` (a closure, so held in an object for the checker to follow).
  const met: { reaction: Reaction } = { reaction: { kind: 'walk' } };
  const attempt = (to: { x: number; z: number }): Position | undefined => {
    // Sliding along a wall on an axis the walker is not moving on is no step at all.
    if (to.x === position.x && to.z === position.z) return undefined;
    const step = stepThrough(position, to);
    if (step === 'blocked') return undefined;
    if (!step.decided) {
      if (ruled && !inLegacy(to)) {
        if (isDeepWater(to)) return undefined;
        const r = react(body, position, to, groundOf(compiled), loose);
        met.reaction = r;
        if (r.kind === 'blocked') return undefined;
        // A vault, climb or drop: the caller commits to it from here.
        if (r.kind === 'vault' || r.kind === 'climb' || r.kind === 'drop')
          return position;
      } else if (isWorldSolid(to, position)) return undefined;
    }
    // A laterite face or a mound's cut: too steep to walk, up or down. The
    // gate steps and house stairs decide their own climbs.
    if (
      !step.decided &&
      !isOnSteps(to) &&
      !isOnSteps(position) &&
      isFaceAhead(position, to)
    )
      return undefined;
    const arrived: Position =
      step.level > 0 ? { ...to, level: step.level } : to;
    // Door leaves are boards: not through one, wherever it stands.
    if (leafBlocksStep(position, arrived, shop.doorLeaves, STANDING_RADIUS))
      return undefined;
    // A kit shop's planks: standing in their channel, or stacked inside.
    if (
      (arrived.level ?? 0) === 0 &&
      planksBlockStep(arrived, STANDING_RADIUS, shop.planksOut) &&
      !planksBlockStep(position, STANDING_RADIUS, shop.planksOut)
    )
      return undefined;
    // Not through another person: a step may not close in on anyone nearer
    // than two bodies (stepping away from someone is always allowed).
    if (
      people.some((other) => {
        if ((other.level ?? 0) !== (arrived.level ?? 0)) return false;
        const gap = Math.hypot(arrived.x - other.x, arrived.z - other.z);
        return (
          gap < PERSON_GAP &&
          gap < Math.hypot(position.x - other.x, position.z - other.z)
        );
      })
    )
      return undefined;
    // An open alamara's doors stand in the way, upstairs or down (anyone
    // already there may step out).
    if (
      isInOpenCupboardSweep(arrived, shop.openCupboards, STANDING_RADIUS) &&
      !isInOpenCupboardSweep(position, shop.openCupboards, STANDING_RADIUS)
    )
      return undefined;
    return arrived;
  };
  const moved =
    attempt(next) ??
    attempt({ x: next.x, z: position.z }) ??
    attempt({ x: position.x, z: next.z }) ??
    position;
  // No step taken and nothing to commit to: whatever was met last stopped it.
  const { reaction } = met;
  const committed =
    reaction.kind === 'vault' ||
    reaction.kind === 'climb' ||
    reaction.kind === 'drop';
  if (moved === position && !committed)
    return {
      position,
      reaction:
        ruled && (next.x !== position.x || next.z !== position.z)
          ? { kind: 'blocked' }
          : { kind: 'walk' },
    };
  // Ducking under or pushing something, the walk is slower: the same step, shortened.
  if (reaction.kind === 'duck' || reaction.kind === 'push') {
    const share = SLOW[reaction.kind];
    const slow = attempt({
      x: position.x + (moved.x - position.x) * share,
      z: position.z + (moved.z - position.z) * share,
    });
    // The shorter step met things anew (a push moves its thing less).
    return slow
      ? { position: slow, reaction: met.reaction }
      : { position, reaction: { kind: 'blocked' } };
  }
  return { position: moved, reaction };
}

export function applyMovement(
  position: Position,
  intent: MovementIntent,
  seconds: number,
  metresPerSecond: number = MOVEMENT_SPEEDS.walk,
  /** Doors that open or close a way through. */
  shop: ShopState = CLOSED_SHOP,
  /** Other people (on any storey): nobody walks through them. */
  people: readonly Position[] = [],
): Position {
  return moveBody(position, intent, seconds, metresPerSecond, shop, people)
    .position;
}
export {
  BEVERLOO,
  GOODS,
  grainFlow,
  pileCone,
  SACK,
  SACK_VOLUME,
  sackMass,
  type BulkGoods,
  type Goods,
} from './grain.js';
export {
  bestWay,
  canCarry,
  CARRY,
  loadEffort,
  needsHelpUp,
  type CarryWay,
  type LoadShape,
} from './carry.js';
export {
  COIN_KINDS,
  coinBounce,
  coinRing,
  COINS,
  coinsFor,
  MONEY,
  noteBlowsAt,
  noteFall,
  noteMass,
  NOTES,
  spinDownTime,
  spinTilt,
  wobbleRate,
  type Coin,
  type CoinGround,
  type CoinKind,
  type CoinShape,
  type Metal,
  type NoteKind,
} from './money.js';
export {
  aquaplaneSpeed,
  CAR_TYRE,
  contactPatch,
  hoopStableSpeed,
  leakDown,
  LEAKS,
  pumpStroke,
  rollingResistance,
  stepHoop,
  stoppingDistance,
  TYRE_GROUND,
  tyreGrip,
  beadRollsOff,
  blowOutRate,
  edgeHit,
  flatSpotDepth,
  SECTION_HEIGHT,
  sectionHeight,
  TYRE_KINDS,
  TYRE_SIZES,
  type TyreKind,
  type TyreSize,
  treadSeparationRate,
  treadWear,
  TYRE_FAULTS,
  tyreHeat,
  valveTearRate,
  loadedRadius,
  rimFlange,
  tyreDrop,
  tyreRolling,
  RIM_ROLLING,
  type Hoop,
  type Leak,
  type TyreFault,
  type TyreGround,
} from './tyre.js';
export { type GroundBox, type Obstacle } from './vehicle/obstacles.js';
export * as vehicle from './vehicle/index.js';
export * as buildings from './buildings/index.js';
export * as world from './world/index.js';
export * as obstacle from './obstacle/index.js';
export * from './walk-world.js';
export * as furniture from './furniture/index.js';
export * as kitVillage from './kit-village.js';
export * as lorry from './vehicle/lorry/index.js';
export * as boat from './boat/index.js';
export * as road from './road/index.js';
export {
  fitsIn,
  isKeptThing,
  KEPT_THINGS,
  putIn,
  spaceLeft,
  storeMass,
  takeOut,
  volumeOf,
  type KeptThing,
  type KeptThingId,
  type Store,
} from './storage.js';
export { WALK_BACK, walkBackForce } from './walk-back.js';
export {
  BUS_BODY,
  BUS_DRIVER_PLACE,
  BUS_GEARS,
  BUS_SEAT_PLACES,
  BUS_VARIANTS,
  BUS_OPENINGS,
  BUS_WEATHERING,
  type BusChassis,
  type BusCrewRole,
  type BusGear,
  type BusModel,
  type BusSeatPlace,
  type BusVariant,
  type BusOpening,
} from './vehicle/specs/bus.js';
export { LEYLAND_COMET } from './vehicle/specs/leyland-comet.js';
export { busChassis } from './vehicle/specs/bus-models.js';
export {
  BUS_IDLE,
  busLoad,
  newBus,
  stepBus,
  type Bus,
  type BusControls,
  type BusWorld,
} from './bus.js';
export { BUS_PLACES, busAboard } from './vehicle/bus-crash.js';
export { busDefinition, type BusTypes } from './vehicle/bus-definition.js';
export {
  driveRoute,
  newBusDriver,
  type BusDriver,
  type BusRoute,
} from './bus/bus-driver.js';
export {
  aheadOf,
  alongOf,
  mapRoute,
  pointAt,
  type RouteMap,
} from './bus/route.js';
export {
  COINS as BUS_COINS,
  coinsFor as busCoinsFor,
  FARE,
  fareFor,
  settle,
  type Settled,
} from './bus/fares.js';
export {
  ackService,
  addHailer,
  DOUBLE,
  doorAhead,
  doorFor,
  isFull,
  newService,
  payFare,
  RING_AHEAD,
  ringBell,
  rearDoorWanted,
  SIGHT,
  stepService,
  stopWanted,
  type Aboard,
  type BusService,
  type Door as BusDoor,
  type Hailer,
  type Loading as BusLoading,
  type Phase,
  type Role,
  type ServiceAck,
  type ServiceEvent,
  type Sex,
  type Stop,
  type Ticket,
} from './bus/service.js';
export { runService, type ServiceRun } from './bus/run-service.js';
export { scheduleHailers, type RoofLoadOption } from './bus/hailers.js';
export {
  MARKET_DAY_SHARE,
  MARKET_DAY_WEIGHTS,
  marketDayLoad,
  placeLoad,
  ROOF_LOAD_KINDS,
  ROOF_LOADS,
  ROOF_SPOTS,
  roofKg,
  type RoofLoad,
  type RoofLoadKind,
  type RoofLoadSpec,
} from './bus/cargo.js';
export {
  bleedJeep,
  cargoFloor,
  cargoMass,
  drivenWheels,
  isCargo,
  JEEP_CARGO,
  JEEP_CRASH_PARTS,
  JEEP_CRASH_SEATS,
  JEEP_GEARS,
  JEEP_IDLE,
  JEEP_RPM,
  JEEP_WHEELS,
  jeepCircles,
  jeepCrashBody,
  jeepCrashSeats,
  jeepFriction,
  jeepLoad,
  jeepRatio,
  jeepTorque,
  CJ500D,
  newJeep,
  settleJeep,
  shiftTransfer,
  spinning,
  stepJeep,
  tippingLateral,
  TRANSFERS,
  TUB_FLOOR,
  turnHubs,
  tyreSag,
  WHEEL_AT,
  wheelContact,
  type Hubs,
  type Jeep,
  type JeepCargo,
  type JeepControls,
  type JeepCrash,
  type JeepGear,
  type JeepKey,
  type JeepTop,
  type JeepTrailer,
  type JeepWheel,
  type JeepWheelState,
  type JeepWorld,
  type Transfer,
} from './jeep.js';
export * from './glass.js';
export {
  aboard,
  blowAt,
  collide,
  CRASH,
  crashRandom,
  helped,
  impactOf,
  noCrash,
  overturn,
  recordCrash,
  SEVERITIES,
  spill,
  struckOnFoot,
  worse,
  worst,
  type Collision,
  type CrashBody,
  type CrashOutcome,
  type CrashPart,
  type CrashRecord,
  type CrashReport,
  type CrashSeat,
  type CrashSubject,
  type CrashWith,
  type Occupant,
  type Severity,
} from './crash.js';
export {
  BULLET_CRASH_PARTS,
  BULLET_CRASH_SEATS,
  bulletCrashBody,
  bulletCrashSeats,
  BULLET,
  BULLET_IDLE,
  BULLET_LYING_LEAN,
  BULLET_PEDAL,
  BULLET_RPM,
  BULLET_WHEELS,
  bulletCircles,
  bulletGearStep,
  bulletGroundLift,
  bulletLeanFor,
  bulletLight,
  bulletLoad,
  bulletSmoke,
  bulletSpark,
  bulletTorque,
  bulletWheelLoad,
  canShiftBullet,
  kickBullet,
  neutralFinder,
  newBullet,
  nudgeKick,
  pedalGear,
  pickUpBullet,
  setBulletStand,
  settleBullet,
  stepBullet,
  tickle,
  type Bullet,
  type BulletBars,
  type BulletControls,
  type BulletGear,
  type BulletIgnition,
  type BulletLamp,
  type BulletOpening,
  type BulletPillion,
  type BulletStand,
  type BulletWheel,
  type BulletWorld,
} from './motorcycle.js';
export {
  SCOOTER_CRASH_PARTS,
  SCOOTER_CRASH_SEATS,
  scooterCrashBody,
  scooterCrashSeats,
  canShiftScooter,
  CHETAK,
  kickStart,
  leanFor,
  newScooter,
  pickUpScooter,
  SCOOTER_GEARS,
  SCOOTER_IDLE,
  SCOOTER_LYING_LEAN,
  SCOOTER_RPM,
  SCOOTER_WHEELS,
  scooterCircles,
  scooterGroundLift,
  scooterLight,
  scooterLoad,
  scooterSmoke,
  scooterTorque,
  scooterWheelLoad,
  setStand,
  settleScooter,
  stepScooter,
  tipOver,
  type Pillion,
  type Scooter,
  type ScooterBars,
  type ScooterControls,
  type ScooterGear,
  type ScooterLamp,
  type ScooterWheel,
  type ScooterWorld,
} from './scooter.js';
export {
  BURNING_PARTS,
  burntAway,
  downwindFor,
  freshFire,
  heatOn,
  onFire,
  partHeat,
  partPlace,
  PETROL_KG_PER_L,
  stepVehicleFire,
  VEHICLE_FIRE,
  VEHICLE_FUELS,
  type BurningPart,
  type Place as VehiclePlace,
  type VehicleAir,
  type VehicleFire,
  type VehicleFireWeather,
  type VehicleFireWorld,
  type VehicleLayout,
} from './vehicle-fire.js';
export {
  DENTS,
  intactBody,
  PANES,
  strikeBody,
  type BodyDamage,
  type Dent as BodyDent,
  type GlassState,
  type Impact,
  type Pane,
} from './dents.js';
export {
  cleanGrime,
  GRIME,
  GRIME_ZONES,
  splashHeight,
  stepGrime,
  type Grime,
  type GrimeWorld,
  type GrimeZone,
  type ZoneGrime,
} from './grime.js';
export {
  AUTO_CRASH_PARTS,
  AUTO_CRASH_SEATS,
  autoCrashBody,
  autoCrashSeats,
  AUTO,
  AUTO_GEARS,
  AUTO_IDLE,
  AUTO_WHEELS,
  autoCircles,
  autoFare,
  autoFriction,
  autoLoad,
  autoTorque,
  bumpAt,
  canShiftAuto,
  AUTO_FIRE_LAYOUT,
  engineShake as autoEngineShake,
  exhaustSmoke,
  lampLight as autoLampLight,
  newAutorickshaw,
  pullStart,
  rightAuto,
  RPM as AUTO_RPM,
  settle as settleAuto,
  sheetFlap,
  stepAutorickshaw,
  tipThreshold,
  wheelLoad as autoWheelLoad,
  type AutoControls,
  type AutoEngine,
  type AutoGear,
  type Autorickshaw,
  type AutoTyre,
  type AutoWheel,
  type AutoWorld,
  type Corner,
  type FuelTap,
  type HeadLamp,
  type Spring,
} from './autorickshaw.js';
export {
  BICYCLE_CRASH_PARTS,
  BICYCLE_CRASH_SEATS,
  bicycleCrashBody,
  bicycleCrashSeats,
  bicycleMass,
  bicycleStopping,
  brakeDecel,
  braking,
  crashBicycle,
  DEVELOPMENT,
  dynamoDrag,
  FLAT,
  hireOwed,
  hitEdge,
  IDLE_BICYCLE,
  lampBrightness,
  newBicycle,
  pickUp,
  ROADSTER,
  rubs,
  steepestClimb,
  stepBicycle,
  wheelLoads,
  type Bicycle,
  type BicycleControls,
  type BicycleEvent,
  type BicycleTyre,
  type BicycleWheel,
  type BicycleWorld,
  type Passenger,
  type Riding,
} from './bicycle.js';
export {
  BEARING,
  bearingPlay,
  bearingRumble,
  bearingWear,
  braceTorque,
  crackNut,
  jackSinks,
  jackTurns,
  kerbKnock,
  loosenNuts,
  nutBreakaway,
  rimBend,
  seatingRunout,
  steerAngles,
  toeWear,
  turningCircle,
  tyreStiffness,
  WHEEL,
  WHEEL_KINDS,
  wheelHopSpeed,
  wheelOff,
  wheelShake,
  type WheelBuild,
  type WheelKind,
} from './wheel.js';
export * from './animal/hen.js';
export * from './animal/dog.js';
export * from './animal/cat.js';
export * from './animal/insect.js';
export * from './animal/ruminant.js';
export * from './bird/index.js';
export * from './fish/index.js';
export * from './water-plants/index.js';
