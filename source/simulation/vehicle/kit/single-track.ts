import { GRAVITY } from '../../plants.js';

/**
 * The single-track (bicycle) model of a four- or three-wheeler turning, shared by the four-wheel, four-wheel-drive and
 * three-wheel bodies. Each axle is one tyre at the middle of its track. A tyre rolling at an angle to the way it goes
 * (its slip angle) pushes sideways by its cornering stiffness, up to what its load and grip hold; the body carries a
 * sideways speed and a yaw rate of its own, and its yaw inertia, so in a turn the tyres run a few degrees of slip, the
 * nose points a little into the turn, and past the front tyres' grip it runs wide. A locked tyre slides, pushing only
 * against the way it slides: locked rear wheels at speed let the tail step out.
 *
 * Slowly (below `SLOW` m/s, blended up to `FAST`) the slip angles are the ratio of two small speeds, so it turns as a
 * plain bicycle would instead: the rear axle rolling where it points, the yaw rate the speed times the steering's tan
 * over the wheelbase, held to the front tyres' grip. Parking, reversing and setting off steer as they always did.
 *
 * Signs as the bodies keep them: heading from +x toward −z, the yaw rate and the steer + to the left, the sideways speed
 * and pull + to the left.
 */

/** A vehicle's figures for the single track. */
export interface SingleTrackFigures {
  /**
   * Each axle's cornering stiffness per newton of its load (N per rad per N, so 1/rad): how hard its tyres push sideways
   * for each radian of slip while they are well within their grip. The front's softer than the rear's is the
   * understeer (`understeerOf`).
   */
  cornering: { front: number; rear: number };
  /**
   * Each axle's most sideways grip as a share of its tyres' (the rear's past 1: the front carries more of the roll's
   * weight transfer, so its tyres let go first and it runs wide rather than spinning).
   */
  grip: { front: number; rear: number };
  /** The body's yaw inertia as its mass times this radius squared (m). */
  yawGyration: number;
}

/** One axle's tyres this substep. */
export interface AxleGrip {
  /** The load on the axle's tyres (N), and their grip: the load-weighted share of it they can push with (μ). */
  load: number;
  grip: number;
  /**
   * The share of the axle's push that slides (0–1): its locked wheels' share of its load. A sliding tyre pushes at
   * its grip against the way its contact slides, whatever way it points.
   */
  sliding: number;
}

/** A substep's turn: what the body gives the single track, and what it gives back. Made once, filled each substep. */
export interface SingleTrackTurn {
  /** Speed along the heading (m/s), the front wheels' turn (rad, + left), the mass (kg). */
  speed: number;
  steer: number;
  mass: number;
  /** How far the centre of mass sits behind the front axle and ahead of the rear axle (m). */
  ahead: number;
  behind: number;
  front: AxleGrip;
  rear: AxleGrip;
  /** Out: the body's sideways acceleration (m/s², + to the left), what the springs and the tipping feel. */
  lateral: number;
  /** Out: the turn's own change to the speed along the heading (m/s²): the front tyres' push dragging back, and the sideways speed swung round. */
  along: number;
  /** Out: the front tyres are past their grip, the car running wide of where they point (understeer). */
  wide: boolean;
}

/** The body's own turning, kept in the vehicle's state: its sideways speed at the centre of mass (m/s) and yaw rate (rad/s). */
export interface SingleTrackBody {
  sideSpeed: number;
  yawRate: number;
}

/** Below this speed (m/s) it turns as a plain bicycle; above `FAST` as the single track; between, a blend of the two. */
const SLOW = 1;
const FAST = 2.5;
/** The front tyres run wide past this many times the slip that their stiffness alone would take to reach their grip. */
const WIDE = 1.5;
/** `value` moved toward `target` by at most `step`. */
const toward = (value: number, target: number, step: number) =>
  value + Math.max(-step, Math.min(step, target - value));
/** A steady turn's tyres are not asked past this share of their grip (`steadySteer`): beyond, more steer gives no more turn. */
const STEADY_MOST = 0.9;

/** A new turn's scratch, every figure 0. */
export function newSingleTrackTurn(): SingleTrackTurn {
  return {
    speed: 0,
    steer: 0,
    mass: 1,
    ahead: 1,
    behind: 1,
    front: { load: 0, grip: 0, sliding: 0 },
    rear: { load: 0, grip: 0, sliding: 0 },
    lateral: 0,
    along: 0,
    wide: false,
  };
}

/**
 * An axle's sideways push (N, in its wheels' own frame) for a slip angle `slip` (rad): its stiffness's push while well
 * within its grip, easing over to the grip itself (a tanh, so it never falls off past the peak).
 */
function axlePush(
  axle: AxleGrip,
  share: number,
  stiffness: number,
  slip: number,
): number {
  const most = axle.grip * share;
  if (most <= 0 || axle.load <= 0) return 0;
  return (
    (1 - axle.sliding) * axle.load * most * Math.tanh((stiffness * slip) / most)
  );
}

/** A sliding axle's sideways push (N): its grip against the way its contact goes sideways (`across`, m/s). */
function axleSlide(
  axle: AxleGrip,
  share: number,
  across: number,
  forward: number,
): number {
  if (axle.sliding <= 0) return 0;
  const way = Math.hypot(across, forward);
  if (way < 1e-6) return 0;
  return (-axle.sliding * axle.load * axle.grip * share * across) / way;
}

/**
 * Steps the body's sideways speed and yaw rate (`body`) through one substep of `dt` s of the turn `turn` asks, and
 * writes its sideways pull, its drag on the speed and whether it runs wide into `turn`. Allocates nothing.
 */
export function stepSingleTrack(
  figures: SingleTrackFigures,
  body: SingleTrackBody,
  turn: SingleTrackTurn,
  dt: number,
): void {
  const { speed: vx, steer, mass, ahead: a, behind: b, front, rear } = turn;
  const wheelbase = a + b;
  // The plain bicycle's turn: the rear axle rolling where it points, held to the front tyres' grip; locked front
  // tyres steer it only their rolling share.
  let kinematic = (vx * Math.tan(steer)) / wheelbase;
  const sideways = Math.abs(kinematic * vx);
  const most = front.grip * figures.grip.front * GRAVITY;
  const kinematicWide = sideways > most && sideways > 0;
  if (kinematicWide) kinematic *= most / sideways;
  kinematic *= 1 - front.sliding;
  // The plain bicycle's turn is what the tyres bring it to, but a spin or a shove beyond it (a blow, kit/crash.ts) they
  // scrub off sliding at their grip, not at once: about μg of the sideways speed a second, and of the yaw as that
  // drag at the axles turns the body's yaw inertia.
  const slide =
    ((front.grip * figures.grip.front + rear.grip * figures.grip.rear) / 2) *
    GRAVITY *
    dt;
  const yawSlide =
    (slide * wheelbase) / (2 * figures.yawGyration * figures.yawGyration);
  const plainYaw = toward(body.yawRate, kinematic, yawSlide);
  const plainSide = toward(body.sideSpeed, b * kinematic, slide);
  const blend = Math.min(1, Math.max(0, (Math.abs(vx) - SLOW) / (FAST - SLOW)));
  if (blend <= 0) {
    body.yawRate = plainYaw;
    body.sideSpeed = plainSide;
    turn.lateral = vx * kinematic;
    turn.along = 0;
    turn.wide = kinematicWide && Math.abs(vx) > 0.5;
    return;
  }
  const { sideSpeed: vy, yawRate: r } = body;
  // Each axle's contact: the front's in its wheels' own frame (turned by the steer), the rear's in the body's.
  const frontAcross = vy + a * r;
  const rearAcross = vy - b * r;
  const c = Math.cos(steer);
  const s = Math.sin(steer);
  const wheelForward = vx * c + frontAcross * s;
  const wheelAcross = -vx * s + frontAcross * c;
  const frontSlip = -Math.atan2(wheelAcross, Math.abs(wheelForward));
  const rearSlip = -Math.atan2(rearAcross, Math.abs(vx));
  const frontPush = axlePush(
    front,
    figures.grip.front,
    figures.cornering.front,
    frontSlip,
  );
  const frontSide =
    frontPush * c + axleSlide(front, figures.grip.front, frontAcross, vx);
  const rearSide =
    axlePush(rear, figures.grip.rear, figures.cornering.rear, rearSlip) +
    axleSlide(rear, figures.grip.rear, rearAcross, vx);
  const pull = (frontSide + rearSide) / mass;
  const inertia = mass * figures.yawGyration * figures.yawGyration;
  const turning = r + ((a * frontSide - b * rearSide) / inertia) * dt;
  const drifting = vy + (pull - vx * r) * dt;
  // Blended toward the plain bicycle slowly: at a crawl it is the bicycle exactly, and nothing divides by a speed near 0.
  body.yawRate = blend * turning + (1 - blend) * plainYaw;
  body.sideSpeed = blend * drifting + (1 - blend) * plainSide;
  turn.lateral = blend * pull + (1 - blend) * vx * kinematic;
  // The turned front tyres' push has a share back along the car, and the sideways speed swings round into the speed.
  turn.along = blend * ((-frontPush * s) / mass + vy * r);
  const frontMost = front.grip * figures.grip.front;
  turn.wide =
    blend >= 0.5
      ? front.sliding < 0.5 &&
        frontMost > 0 &&
        Math.abs((figures.cornering.front * frontSlip) / frontMost) > WIDE
      : kinematicWide && Math.abs(vx) > 0.5;
}

/** The body's sideslip (rad, + its way to the left of its heading): its sideways speed against its speed along. */
export const sideslipOf = (body: {
  speed: number;
  sideSpeed: number;
}): number =>
  Math.abs(body.speed) < 1e-3
    ? 0
    : Math.atan2(body.sideSpeed, Math.abs(body.speed));

/**
 * The understeer gradient while the tyres are well within their grip (rad of front wheel turn per m/s² of sideways
 * pull): the front's slip less the rear's, a load-proportional stiffness making it the same however the weight sits.
 */
export const understeerOf = (figures: SingleTrackFigures): number =>
  (1 / figures.cornering.front - 1 / figures.cornering.rear) / GRAVITY;

/** The slip angle (rad) an axle runs at for a steady pull of `pull` m/s² (within its grip) on tyres gripping `grip` (share of g). */
function steadySlip(
  stiffness: number,
  share: number,
  grip: number,
  pull: number,
): number {
  const most = grip * share;
  return (Math.atanh(pull / (most * GRAVITY)) * most) / stiffness;
}

/**
 * The front wheels' turn (rad, never past `lock`) for a steady turn at `speed` (m/s) pulling `pull` m/s² on tyres
 * gripping `grip` (share of g): the bicycle's angle (wheelbase over the turn's radius) and the front tyres' slip less
 * the rear's. A cap a driver's hand puts on the steering at speed, so a held key turns as hard as that and no harder;
 * a pull past `STEADY_MOST` of what the tyres grip is held to that (on a slippery road the cap is the steer just short
 * of where more gives no more turn). Slowly it is the full lock.
 */
export function steadySteer(
  figures: SingleTrackFigures,
  wheelbase: number,
  speed: number,
  pull: number,
  lock: number,
  grip: number,
): number {
  const held = Math.min(
    pull,
    STEADY_MOST *
      grip *
      Math.min(figures.grip.front, figures.grip.rear) *
      GRAVITY,
  );
  const v2 = speed * speed;
  if (held <= 0 || v2 * Math.tan(lock) <= held * wheelbase) return lock;
  const turn =
    Math.atan((held * wheelbase) / v2) +
    steadySlip(figures.cornering.front, figures.grip.front, grip, held) -
    steadySlip(figures.cornering.rear, figures.grip.rear, grip, held);
  return Math.min(lock, turn);
}
