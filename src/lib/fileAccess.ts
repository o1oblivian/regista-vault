/** The new file API's message, plus the cause line it appends (`→ Caused by: Missing 'READ' permission`). */
function describedError(error: unknown, depth = 0): string {
  if (depth > 5 || error == null) return '';
  if (typeof error === 'string') return error;
  if (typeof error !== 'object') return String(error);
  const record = error as { message?: unknown; cause?: unknown };
  const message = typeof record.message === 'string' ? record.message : '';
  return `${message}\n${describedError(record.cause, depth + 1)}`;
}

/**
 * The new file API refused to open this address. A `content://` grant and a file outside the app's
 * own folder both fail this way, while the older reader can still open the grant.
 */
export function fileAccessRefused(error: unknown): boolean {
  return /Missing 'READ' permission|isn't readable|FileSystemFile\.(bytes|base64|text)/i.test(describedError(error));
}
