/**
 * Small decisions the camera scanner makes, kept out of the component so they can be tested.
 *
 * A phone cannot focus on a code held closer than about 10 cm, and a small, dense code (a shoe-box label, a
 * serial plate) needs to fill a good part of the frame to be read. Zoom is how a person gets both: stand back
 * far enough for the lens to focus, and let the reader see the code large.
 */

/**
 * Zoom presets. `value` is what the camera takes: a share (0 to 1) of the phone's own maximum zoom, which the
 * camera library does not expose. The labels are therefore approximate: 2x is roughly 2x on a phone that zooms to
 * 8x, and a little under that on one that zooms less.
 */
export const ZOOM_STEPS: readonly { label: string; value: number }[] = [
  { label: '1×', value: 0 },
  { label: '2×', value: 0.25 },
  { label: '3×', value: 0.4 },
];

/** The preset after `index`, wrapping back to no zoom. */
export function nextZoomStep(index: number): number {
  return Number.isInteger(index) && index >= 0 && index + 1 < ZOOM_STEPS.length ? index + 1 : 0;
}

/** How long the scanner may see nothing before it offers help. */
export const STALL_MS = 8000;

/**
 * What to tell someone whose code has not been read for a while. Plain advice, not an error. When the scan also
 * reads the printed label, the label is worth keeping in view too, since it can fill the item on its own.
 */
export function stallHint(readsLabel: boolean): string {
  return readsLabel
    ? 'Hold the label flat and steady, about 20 cm away, in good light. Zoom in if the code looks small.'
    : 'Hold the code flat, about 20 cm away, and zoom in if it looks small.';
}
