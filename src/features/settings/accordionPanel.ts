/** The panel left open after a tap. The same panel closes, and any other panel replaces it. */
export function nextSettingsPanel(current: string | null, pressed: string): string | null {
  return current === pressed ? null : pressed;
}
