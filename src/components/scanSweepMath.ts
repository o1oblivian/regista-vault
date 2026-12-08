/** The glowing band is this share of the frame's height, so it suits a small thumbnail and a full camera frame alike. */
export const BAND_FRACTION = 0.38;

/** One top-to-bottom pass. */
export const SWEEP_MS = 1500;

/** Passes forever, for a live camera. */
export const CONTINUOUS = -1;

/** How far the band's top edge moves between the top and the bottom of a frame `frameHeight` tall. */
export function sweepTravel(frameHeight: number, bandFraction: number = BAND_FRACTION): number {
  'worklet';
  return Math.max(frameHeight, 0) * (1 - bandFraction);
}

/** How long a run of `passes` one-way sweeps lasts, or null when it never ends. */
export function sweepRunMs(passes: number): number | null {
  return passes === CONTINUOUS ? null : Math.max(passes, 0) * SWEEP_MS;
}
