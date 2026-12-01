// packages/simulation/src/bus/run-service.ts
import { stepBus, type Bus, type BusWorld } from '../bus.js';
import { BUS_PLACES } from '../vehicle/bus-crash.js';
import { driveRoute, type BusDriver, type BusRoute } from './bus-driver.js';
import { roofKg } from './cargo.js';
import { alongOf } from './route.js';
import {
  rearDoorWanted,
  stepService,
  stopWanted,
  type BusService,
} from './service.js';

/** The bus in service: the bus, its driver and the service, stepped together. */
export interface ServiceRun {
  bus: Bus;
  driver: BusDriver;
  service: BusService;
}

/**
 * A frame of the service with the bus: where the bus is along the road and how fast, the service stepped on that; the
 * driver drives to the stop the service wants (or on; on an open road to its end); the bus carries everyone the service
 * has aboard, each in their place, and the loads tied on its roof; the rear door open while they pass.
 */
export function runService(
  run: ServiceRun,
  route: BusRoute,
  seconds: number,
  world: BusWorld,
): ServiceRun {
  const { map } = run.service;
  const along = alongOf(map, run.bus.x, run.bus.z, run.driver.leg).along;
  const service = stepService(run.service, {
    along,
    speed: Math.abs(run.bus.speed),
    seconds,
  });
  const stop = stopWanted(service);
  const driven = driveRoute(run.driver, run.bus, route, seconds, {
    map,
    along: stop?.along,
  });
  // Everyone in the place the service gives them (the crew among them): drawn and weighed there. The rear door open
  // while someone passes through the doorway. The roof weighs what is tied on it.
  const places = BUS_PLACES.map(() => false);
  for (const a of service.aboard) places[a.place] = true;
  const bus = stepBus(
    {
      ...run.bus,
      people: service.aboard.length,
      places,
      roof: roofKg(service.roof),
    },
    { ...driven.controls, open: { 'rear-door': rearDoorWanted(service) } },
    seconds,
    world,
  );
  return { bus, driver: driven.driver, service };
}
