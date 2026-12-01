import {
  botMover,
  locate,
  newBot,
  planBot,
  type Bot,
  type BotKind,
} from '../../../road/bot.js';
import { buildNetwork, type RoadNetwork } from '../../../road/network.js';
import { buildRoute, routePoint } from '../../../road/route.js';

/**
 * A test course for the drivers: a village road east 150 m, then 150 m on bending 45° to the left (north-east), on
 * flat land. Not shipped (test support only).
 */
export function course(): { network: RoadNetwork; bot(kind: BotKind): Bot } {
  const network = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'b', x: 150, z: 0, height: 0 },
      { id: 'c', x: 256, z: -106, height: 0 },
    ],
    roads: [
      { id: 'east', name: 'East', kind: 'main', from: 'a', to: 'b' },
      { id: 'bend', name: 'Bend', kind: 'main', from: 'b', to: 'c' },
    ],
  });
  const route = buildRoute(
    network,
    [
      { road: 'east', dir: 1 },
      { road: 'bend', dir: 1 },
    ],
    false,
  );
  return { network, bot: (kind) => newBot('driver', kind, route, 10) };
}

/** The bot set where the vehicle is (its plan read from there), and its plan for the next 0.1 s. */
export function planFrom(
  network: RoadNetwork,
  bot: Bot,
  pose: { x: number; z: number; heading: number; speed: number },
): ReturnType<typeof planBot> {
  bot.x = pose.x;
  bot.z = pose.z;
  bot.heading = pose.heading;
  bot.speed = Math.max(0, pose.speed);
  locate(bot);
  return planBot(network, bot, [botMover(bot)], 0.1);
}

/**
 * How far (m) `pose` is from the bot's own line (the keep-left line it was asked to follow), measured where the pose
 * is now: the bot is found again there first (its `along` from the last plan is a step behind the vehicle).
 */
export function offLine(bot: Bot, pose: { x: number; z: number }): number {
  bot.x = pose.x;
  bot.z = pose.z;
  locate(bot);
  const p = routePoint(bot.route, bot.along, bot.lateral);
  return Math.hypot(p.x - pose.x, p.z - pose.z);
}
