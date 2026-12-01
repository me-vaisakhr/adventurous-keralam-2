/**
 * An air-cooled engine's cylinder head (the Chetak's and the autorickshaw's fan-cooled two-strokes, the Bullet's
 * finned single): working hard heats it, the air blown over its fins cools it by how much hotter than the air it is,
 * more with the revs (the flywheel's fan, or the road's wind); stopped, it cools slowly by itself. One temperature, in
 * °C, kept on the vehicle. Rounded, unverified.
 */
export interface AirCoolingSpec {
  /** Heat into the head per watt of work (°C/s per W). */
  heat: number;
  /** Cooling per degree over the air (1/s), and how much more each rpm adds. */
  cool: number;
  perRpm: number;
  /** Stopped, the heat flows on at this share (the fan stopped, the fins soaking). */
  stoppedShare: number;
  /** Stopped, it also loses this share of its heat over the air a second. */
  soak: number;
}

/**
 * The head's temperature (°C) after `dt` seconds: `watts` of work at `rpm` in `air` (°C), running or not. `heatShare`
 * scales the work's heat (an engine short of oil runs hotter). Pure.
 */
export function stepHead(
  spec: AirCoolingSpec,
  head: number,
  watts: number,
  rpm: number,
  air: number,
  running: boolean,
  dt: number,
  heatShare = 1,
): number {
  const cooling = (head - air) * (spec.cool + spec.perRpm * rpm);
  let next =
    head +
    (watts * spec.heat * heatShare - cooling) *
      dt *
      (running ? 1 : spec.stoppedShare);
  if (!running) next -= (next - air) * spec.soak * dt;
  return next;
}
