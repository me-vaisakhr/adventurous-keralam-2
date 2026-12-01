import type { CrossSection } from './kinds.js';

/**
 * The basic rules of the road the bots keep, as India drove in the 1980s: keep left, overtake on the right with the
 * horn, at an unregulated junction give way to the main road and otherwise to traffic from the right (Rules of the Road
 * Regulations 1989, rules 2, 4 and 8, restating the driving regulations of the 1939 Act). Each a small pure function.
 * Speeds in m/s, distances in m, lateral offsets in the direction of travel (+ right, − left).
 */

/** The way of travel's frame: where a driver keeps (m from the road's middle, − to the left). */
export function keepLeftOffset(
  section: CrossSection,
  vehicleWidth: number,
  oncoming: boolean,
): number {
  const half = section.width / 2;
  // A lane's middle: the left lane's on a two-lane road, a quarter of the width left on a one-lane road.
  const lane = -half / 2;
  if (!oncoming || section.lanes === 2) return lane;
  // Meeting another on one lane: over until the outer wheels run on the shoulder's middle (the carriageway's edge with none).
  const edge = -(half + section.shoulder.width / 2 - vehicleWidth / 2);
  return Math.min(lane, edge);
}

/**
 * Whether two vehicles of these widths (m) can meet and pass on this road: each over to its meeting line
 * (`keepLeftOffset` with one oncoming), with the clearance `inPath` asks between them.
 */
export function canMeet(
  section: CrossSection,
  myWidth: number,
  itsWidth: number,
): boolean {
  const mine = -keepLeftOffset(section, myWidth, true);
  const its = -keepLeftOffset(section, itsWidth, true);
  return !inPath(-mine, myWidth, its, itsWidth);
}

/** A slow vehicle (a bullock cart) keeps its outer wheels 10 cm in from the carriageway's left edge. */
export const edgeOffset = (
  section: CrossSection,
  vehicleWidth: number,
): number => -(section.width / 2 - vehicleWidth / 2 - 0.1);

/** A bicycle keeps to the left edge whatever comes. */
export const cycleOffset = (section: CrossSection): number =>
  -(section.width / 2 - 0.5);

/** The speed (m/s) at which one can still be braking at `brake` m/s² to `cap` m/s by `distance` m ahead. */
export const reachable = (
  cap: number,
  distance: number,
  brake: number,
): number => Math.sqrt(cap * cap + 2 * brake * Math.max(0, distance));

/** The gap (m) a driver leaves behind what is ahead at `speed`: two seconds and four metres. */
export const followGap = (speed: number): number => 2 * Math.max(0, speed) + 4;

/** Stopped, a driver stays this far (m) behind what is ahead. */
export const STOP_GAP = 3;

/**
 * The pace (m/s) behind something `free` m ahead (to the point a stop behind it would end at), going along at
 * `leader` m/s (0 or less: stopped, crossing or coming at us): close up to `followGap` behind a mover; behind a
 * standing thing, no faster than braking at `brake` stops short.
 */
export function followSpeed(
  free: number,
  leader: number,
  brake: number,
): number {
  const stopping = Math.sqrt(2 * brake * Math.max(0, free));
  if (leader <= 0.5) return stopping;
  // A mover ahead needs its own braking distance to stop too: that much more room.
  const room = Math.sqrt(2 * brake * Math.max(0, free) + leader * leader);
  const settle = leader + 0.5 * (free + STOP_GAP - followGap(leader));
  return Math.max(0, Math.min(room, settle));
}

/** Two things side by side in the road: the second in the first's way (their sides within 0.3 m). */
export const inPath = (
  myLateral: number,
  myWidth: number,
  itsLateral: number,
  itsWidth: number,
): boolean => Math.abs(itsLateral - myLateral) < (myWidth + itsWidth) / 2 + 0.3;

/** How one comes into a junction: on a major road or not, travelling at `heading` (rad), and which way it goes on. */
export interface Approach {
  major: boolean;
  heading: number;
  turn: 'left' | 'straight' | 'right';
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Whether `me` gives way to `other` at an unregulated junction: the minor road to the major; between equals, to traffic
 * from the right; turning right across one coming the other way (unless it too turns right: the two pass).
 */
export function mustGiveWay(me: Approach, other: Approach): boolean {
  if (me.major !== other.major) return !me.major;
  // Headings turn + to the left: one coming in from my right travels to my left, a quarter turn left of my heading.
  const d = wrap(other.heading - me.heading);
  if (d > Math.PI / 4 && d < (3 * Math.PI) / 4) return true;
  if (Math.abs(d) >= (3 * Math.PI) / 4)
    return me.turn === 'right' && other.turn !== 'right';
  return false;
}

/** The turn from one heading into another: under 30° either way is straight on. */
export function turnOf(
  inHeading: number,
  outHeading: number,
): Approach['turn'] {
  const d = wrap(outHeading - inHeading);
  if (Math.abs(d) < Math.PI / 6) return 'straight';
  return d > 0 ? 'left' : 'right';
}

/** One coming the other way at a one-lane bridge: on its deck, or how soon (s) it reaches its far end. */
export interface BridgeUser {
  onDeck: boolean;
  eta: number;
  id: string;
}

/**
 * A one-lane bridge is mine to cross when nobody coming the other way is on it, and nobody will reach its far end
 * before I reach mine (`eta` s; the same moment: the lower id goes first).
 */
export function bridgeClear(
  myEta: number,
  myId: string,
  oncoming: readonly BridgeUser[],
): boolean {
  return bridgeHeldBy(myEta, myId, oncoming) === undefined;
}

/** The first one coming that a one-lane bridge (or narrow stretch) is waited for (`bridgeClear`'s rule); none: clear. */
export function bridgeHeldBy(
  myEta: number,
  myId: string,
  oncoming: readonly BridgeUser[],
): BridgeUser | undefined {
  return oncoming.find(
    (other) =>
      other.onDeck ||
      other.eta < myEta ||
      (other.eta === myEta && other.id < myId),
  );
}

/** A pass: what is to be passed, and what comes the other way in the lane the pass would use. */
export interface PassCheck {
  /** My pace for the pass and my length. */
  speed: number;
  length: number;
  /** The slow one: its speed, its length, how far ahead its back is (m). */
  slowSpeed: number;
  slowLength: number;
  gap: number;
  /** The nearest coming the other way in that lane (m; Infinity for none) and its speed. */
  oncoming: number;
  oncomingSpeed: number;
}

/**
 * Whether passing is safe: only past one slower by a margin, and only with the other lane clear for as far as I travel
 * in the pass, plus as far as the one coming travels meanwhile, plus 10 m.
 */
export function safeToPass(check: PassCheck): boolean {
  const gain = check.speed - check.slowSpeed;
  if (gain < 1.5) return false;
  const pass = check.gap + check.slowLength + check.length + 10;
  const time = pass / gain;
  const needed = (check.speed + Math.max(0, check.oncomingSpeed)) * time + 10;
  return check.oncoming > needed;
}
