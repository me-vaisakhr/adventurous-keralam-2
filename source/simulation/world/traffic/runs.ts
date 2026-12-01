import { birdRandom } from '../../bird/types.js';
import type { RouteMap } from '../../bus/route.js';
import {
  ackService,
  addHailer,
  newService,
  payFare,
  stepService,
  type BusService,
  type Hailer,
  type ServiceAck,
  type ServiceEvent,
} from '../../bus/service.js';
import type { Route } from '../../road/route.js';
import type { BusModel } from '../../vehicle/specs/bus.js';

/**
 * A big-map bus run served by the stage's bus service (spec §6 B2, plan B3): the run's road kit route as the service's
 * road (metres along it are the bot's `along`), its stops (the kit's bus-stop features, named from the roadside config;
 * the run's stands too), the service stepped by the bus's place and speed. The server has no one to animate the
 * doorway, so each one asked on or off is through `THROUGH.person` s later (a load up or down `THROUGH.load` s), and
 * each fare asked is paid at once (exact, or a coin or note over it, by the run's seed; the change by `settle`). Fares
 * are the service's, in paise, by stages.
 */

/** How long (s) one person takes through the doorway, and a load up the ladder or down (estimated). */
export const THROUGH = { person: 3, load: 8 } as const;

/** A stop (or stand) on a run: where along the route (m) and its name. */
export interface RunStop {
  at: number;
  name: string;
}

export interface BusRun {
  service: BusService;
  /** The run's random state (what each passenger hands over), from its seed. */
  random: number;
  /** Who is on the way through the doorway or up or down the ladder: the word to give, and when (the service's clock). */
  through: { ack: ServiceAck; due: number }[];
}

/** What the bus must do this step: stop with its middle at `stopAt` (m along) or go on; and what happened. */
export interface RunStep {
  stopAt?: number;
  go: boolean;
  events: readonly ServiceEvent[];
}

/** The road kit route as the service's road map: its own samples and metres along. */
function mapOf(route: Route): RouteMap {
  const points = Array.from(route.x, (x, k) => ({ x, z: route.z[k] ?? 0 }));
  return {
    route: { points, loop: route.loop, cruise: 40 },
    starts: Array.from(route.along),
    length: route.length,
  };
}

export function busRunService(
  route: Route,
  stops: readonly RunStop[],
  seed: number,
  options: { stands?: readonly RunStop[]; model?: BusModel } = {},
): BusRun {
  const all = [...stops, ...(options.stands ?? [])].sort((a, b) => a.at - b.at);
  return {
    service: newService({
      model: options.model ?? 'ksrtc',
      map: mapOf(route),
      stops: all.map((stop, k) => ({
        id: `s${k}`,
        name: stop.name,
        at: stop.at,
      })),
    }),
    random: seed,
    through: [],
  };
}

/** What a passenger hands over for `fare` (paise): the fare exact, or the rupee or two over it. */
function handed(run: BusRun, fare: number): number {
  const [value, next] = birdRandom(run.random);
  run.random = next;
  const rupees = Math.ceil(fare / 100) * 100;
  const choices = [fare, rupees, rupees + 100];
  return choices[Math.floor(value * choices.length)] ?? fare;
}

/** The word the server gives (after `THROUGH`) for what a client would animate: through the doorway, a load up or down. */
function ackFor(e: ServiceEvent): ServiceAck | undefined {
  switch (e.kind) {
    case 'board':
      return { kind: 'boarded', id: e.id };
    case 'alight':
      return { kind: 'alighted', id: e.id };
    case 'load-up':
      return { kind: 'loaded', id: e.load.id };
    case 'load-down':
      return { kind: 'unloaded', id: e.load.id };
    default:
      return undefined;
  }
}

/**
 * The run stepped `seconds` with the bus `along` the route at `speed` (m/s); `hailersNow` those who have just come to
 * wait (any already waiting or aboard are skipped). The bus stops only for a raised hand it can take or a passenger's
 * ring; full, it passes hailers by.
 */
export function stepRun(
  run: BusRun,
  bus: { along: number; speed: number },
  seconds: number,
  hailersNow: readonly Omit<Hailer, 'raised'>[] = [],
): RunStep {
  let service = run.service;
  for (const hailer of hailersNow) {
    const known =
      service.hailers.some((h) => h.id === hailer.id) ||
      service.aboard.some((a) => a.id === hailer.id);
    if (!known) service = addHailer(service, hailer);
  }
  service = stepService(service, {
    along: bus.along,
    speed: Math.abs(bus.speed),
    seconds,
  });
  const { events } = service;
  for (const e of events) {
    const ack = ackFor(e);
    const takes =
      ack?.kind === 'loaded' || ack?.kind === 'unloaded'
        ? THROUGH.load
        : THROUGH.person;
    if (ack) run.through.push({ ack, due: service.time + takes });
    if (e.kind === 'collect')
      service = payFare(service, e.id, handed(run, e.fare));
  }
  for (const { ack, due } of run.through)
    if (due <= service.time) service = ackService(service, ack);
  run.through = run.through.filter(({ due }) => due > service.time);
  run.service = service;
  const go = service.phase !== 'stopped';
  const at = service.stop?.along;
  return at === undefined ? { go, events } : { stopAt: at, go, events };
}
