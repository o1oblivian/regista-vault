import { useState } from 'react';

/**
 * True when `uri` is a photo taken or picked since this screen opened. A photo that was already there (editing an
 * item) does not sweep; a new one does, once.
 */
export function useCaptureSweep(uri: string | undefined): boolean {
  const [opened] = useState(uri);
  return Boolean(uri) && uri !== opened;
}
