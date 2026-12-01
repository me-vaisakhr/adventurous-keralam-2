/** The shared vehicle framework (spec: docs/superpowers/specs/2026-10-28-vehicle-framework-design.md). */
export * from './units.js';
export * from './obstacles.js';
export * from './engine.js';
export * from './electrics.js';
export * from './starter.js';
export * from './fuel.js';
export * from './clutch.js';
export * from './gearbox.js';
export * from './auto-clutch.js';
export * from './auto-shift.js';
export * from './brakes.js';
export * from './resistance.js';
export * from './wading.js';
export * from './cooling.js';
export * from './suspension.js';
export * from './vibration.js';
export * from './body-rock.js';
export * from './exhaust.js';
export * from './gauges.js';
export * from './powertrain.js';
export * from './air-cooling.js';
export * from './two-stroke.js';
export * from './kick.js';
export * from './diesel.js';
export * as kit from './kit/index.js';
export * from '../contact/index.js';
export * from './windows.js';
export * from './cabin.js';
export * from './specs/ambassador-mk4-glass.js';
export * from './specs/ambassador-mk4.js';
export * from './specs/ambassador-mk4-weathering.js';
export * from './specs/chetak.js';
export * from './specs/bullet.js';
export * from './specs/autorickshaw.js';
export * from './specs/jeep.js';
export * from './specs/roadster.js';
export { AMBASSADOR_MK4_DEFINITION } from './ambassador-definition.js';
export {
  AUTO_DEFINITION,
  SHEET_SIDES,
  rainIn,
  type AutoInput,
  type RainSheet,
  type SheetSide,
} from './autorickshaw-definition.js';
export {
  JEEP_DEFINITION,
  JEEP_MAX_FRAME,
  JEEP_STEPS,
  type JeepInput,
  type JeepTypes,
} from './jeep-definition.js';
export {
  BULLET_DEFINITION,
  BULLET_OPENINGS,
  type BulletInput,
  type BulletOpening,
} from './bullet-definition.js';
export {
  CHETAK_DEFINITION,
  CHETAK_OPENINGS,
  type ChetakInput,
  type ChetakOpening,
} from './chetak-definition.js';
export {
  ROADSTER_DEFINITION,
  ROADSTER_MAX_FRAME,
  type RoadsterInput,
  type RoadsterTypes,
  type RoadsterWorld,
} from './bicycle-definition.js';
export * from './weathering.js';
export * from './parts.js';
export * from './tyres.js';
export * from './ambassador.js';
export * from './ambassador-tyres.js';
export {
  BENT,
  FULL_FLUIDS,
  NO_DAMAGE,
  NUTS,
  OIL_OVERFULL,
  bodyHealth,
  breakFromCrash,
  damageRecord,
  newAmbassadorParts,
  powertrainHealth,
  setFluid,
  setPart,
  wearWithUse,
  withGlass,
  type AmbassadorDamage,
  type AmbassadorUse,
  type BodyHealth,
  type CrushEnd,
} from './ambassador-parts.js';
export * from './ambassador-glass.js';
export { ambassadorEffects } from './ambassador-effects.js';
export {
  AMBASSADOR_MK4_WADING,
  peopleAboard,
  placeOnGround,
  waterUnder,
} from './ambassador-ground.js';
export { ambassadorCrashBody, ambassadorCircles } from './ambassador-crash.js';
export {
  MK4_FIRE,
  MK4_FIRE_LAYOUT,
  MK4_PLACES,
  afterCrash,
  freshMk4Fire,
  mk4FireHeat,
  spillAtFiller,
  stepMk4Fire,
  type Circuit,
  type CrashBreaks,
  type Mk4Fire,
  type Mk4FireCause,
  type Mk4FireSituation,
  type Mk4FireSource,
  type Mk4FireStep,
} from './ambassador-fire.js';
export {
  mk4CabinAir,
  mk4CabinOpen,
  mk4PaneOpening,
} from './ambassador-windows.js';
