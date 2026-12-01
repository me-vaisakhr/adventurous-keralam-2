import { describe, expect, it } from 'vitest';
import {
  AUTO_IDLE,
  IDLE_BICYCLE,
  newBicycle,
  stepBicycle,
  BULLET_IDLE,
  JEEP_IDLE,
  newJeep,
  stepJeep,
  newAutorickshaw,
  pullStart,
  stepAutorickshaw,
  SCOOTER_IDLE,
  kickBullet,
  kickStart,
  newBullet,
  newScooter,
  setBulletStand,
  setStand,
  stepBullet,
  stepScooter,
  vehicle,
} from '../movement.js';

/**
 * The simulation's cost per frame for one driven Ambassador, one ridden Chetak, one ridden Bullet, one driven autorickshaw, one driven jeep and one ridden bicycle (desktop, Node, this machine). The design's budget is
 * 0.5 ms a frame on desktop; this test fails only at 4 ms (a regression), and prints the figure for the record.
 */
describe('vehicle cost', () => {
  it('steps a driven Ambassador well inside a frame', () => {
    const { IDLE_INPUT, newAmbassador, stepAmbassador } = vehicle;
    let car = { ...newAmbassador({ x: 0, z: 0, heading: 0 }) };
    car = { ...car, power: { ...car.power, coolant: 80 } };
    const flat = {
      groundAt: () => 'tar' as const,
      wetness: 0,
      rain: 0,
      air: 28,
      obstacles: [],
    };
    for (let t = 0; t < 2; t += 1 / 60)
      car = stepAmbassador(car, { ...IDLE_INPUT, key: 'start' }, 1 / 60, flat);
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1)
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false, throttle: 0.5 },
        1 / 60,
        flat,
      );
    const perFrame = (performance.now() - start) / frames;
    console.info(
      `vehicle: ${perFrame.toFixed(3)} ms a frame for one driven Ambassador`,
    );
    expect(perFrame).toBeLessThan(4);
  });

  it('steps a ridden Chetak well inside a frame', () => {
    const flat = {
      groundAt: () => 'tar' as const,
      wetness: 0,
      grade: 0,
      air: 28,
      obstacles: [],
    };
    let scooter = setStand({ ...newScooter(), rider: true, head: 80 }, false);
    scooter = kickStart(scooter, SCOOTER_IDLE, () => 0);
    const riding = { ...SCOOTER_IDLE, manualClutch: false, gear: '1' as const };
    for (let t = 0; t < 2; t += 1 / 60)
      scooter = stepScooter(scooter, riding, 1 / 60, flat, () => 0);
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1)
      scooter = stepScooter(
        scooter,
        { ...riding, throttle: 0.5, steer: 0.02 },
        1 / 60,
        flat,
        () => 0,
      );
    const perFrame = (performance.now() - start) / frames;
    console.info(
      `vehicle: ${perFrame.toFixed(3)} ms a frame for one ridden Chetak`,
    );
    expect(perFrame).toBeLessThan(4);
  });

  it('steps a ridden Bullet well inside a frame', () => {
    const flat = {
      groundAt: () => 'tar' as const,
      wetness: 0,
      grade: 0,
      air: 28,
      obstacles: [],
    };
    const on = { ...BULLET_IDLE, ignition: 'on' as const };
    let bullet = setBulletStand(
      { ...newBullet(), rider: true, head: 80, crank: 0.05 },
      'up',
    );
    bullet = kickBullet(bullet, on, () => 0);
    const riding = { ...on, manualClutch: false, gear: '1' as const };
    for (let t = 0; t < 2; t += 1 / 60)
      bullet = stepBullet(bullet, riding, 1 / 60, flat, () => 0);
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1)
      bullet = stepBullet(
        bullet,
        { ...riding, throttle: 0.5, steer: 0.02 },
        1 / 60,
        flat,
        () => 0,
      );
    const perFrame = (performance.now() - start) / frames;
    console.info(
      `vehicle: ${perFrame.toFixed(3)} ms a frame for one ridden Bullet`,
    );
    expect(perFrame).toBeLessThan(4);
  });

  it('steps a driven autorickshaw well inside a frame', () => {
    const flat = {
      groundAt: () => 'tar' as const,
      wetness: 0,
      grade: 0,
      air: 28,
      obstacles: [],
    };
    let auto = { ...newAutorickshaw({ x: 0, z: 0, heading: 0 }), head: 80 };
    auto = pullStart(auto, AUTO_IDLE, () => 0);
    const driving = {
      ...AUTO_IDLE,
      parked: false,
      manualClutch: false,
      gear: '1' as const,
    };
    for (let t = 0; t < 2; t += 1 / 60)
      auto = stepAutorickshaw(
        auto,
        { ...driving, throttle: 0.5 },
        1 / 60,
        flat,
        () => 0,
      );
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1)
      auto = stepAutorickshaw(
        auto,
        { ...driving, throttle: 0.5, steer: 0.02 },
        1 / 60,
        flat,
        () => 0,
      );
    const perFrame = (performance.now() - start) / frames;
    console.info(
      `vehicle: ${perFrame.toFixed(3)} ms a frame for one driven autorickshaw`,
    );
    expect(perFrame).toBeLessThan(4);
  });

  it('steps a driven jeep well inside a frame', () => {
    const flat = {
      groundAt: () => 'tar' as const,
      wetness: 0,
      grade: 0,
      air: 28,
      obstacles: [],
      heightAt: (x: number, z: number) => 0.04 * Math.sin(x) * Math.cos(z),
    };
    let jeep = { ...newJeep(), coolant: 80 };
    const driving = { ...JEEP_IDLE, key: 'on' as const, handbrake: false };
    for (let t = 0; t < 2; t += 1 / 60)
      jeep = stepJeep(
        jeep,
        { ...driving, key: t < 1 ? 'start' : 'on' },
        1 / 60,
        flat,
      );
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1)
      jeep = stepJeep(
        jeep,
        { ...driving, gear: '1', throttle: 0.5, steer: 0.02 },
        1 / 60,
        flat,
      );
    const perFrame = (performance.now() - start) / frames;
    console.info(
      `vehicle: ${perFrame.toFixed(3)} ms a frame for one driven jeep`,
    );
    expect(perFrame).toBeLessThan(4);
  });
  it('steps a ridden bicycle well inside a frame', () => {
    const flat = {
      ground: () => 'tar' as const,
      grade: 0,
      wetness: 0,
      obstacles: [],
    };
    const riding = {
      ...IDLE_BICYCLE,
      riding: 'ridden' as const,
      cadence: 60,
      steer: 0.02,
    };
    // The demo's own substeps: two steps of 1/120 s a frame.
    let bike = { ...newBicycle(), standDown: false };
    for (let t = 0; t < 2; t += 1 / 60)
      for (let k = 0; k < 2; k += 1)
        bike = stepBicycle(bike, riding, flat, 1 / 120, () => 0.5).bike;
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1)
      for (let k = 0; k < 2; k += 1)
        bike = stepBicycle(bike, riding, flat, 1 / 120, () => 0.5).bike;
    const perFrame = (performance.now() - start) / frames;
    console.info(
      `vehicle: ${perFrame.toFixed(3)} ms a frame for one ridden bicycle`,
    );
    expect(perFrame).toBeLessThan(4);
  });
});
