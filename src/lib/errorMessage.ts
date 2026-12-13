/** What to show for a caught value: an `Error`'s own message, or the value written out as text. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
