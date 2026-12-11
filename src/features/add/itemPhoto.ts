import { createId } from '@/lib/ids';

/**
 * A cropped photo has to survive the trip back to Add item. The file lives here, under a short id, because a
 * `file://` address in the route is easy to mangle and a fresh mount of the form would then show the empty mark.
 */
const remembered = new Map<string, string>();
/** Set when Find it online returns to the form that is already open, instead of building a new one. */
let pending: string | null = null;

export function rememberItemPhoto(uri: string): string {
  const id = createId('ph');
  remembered.set(id, uri);
  return id;
}

export function rememberedItemPhoto(id: string | undefined): string | undefined {
  if (!id) return undefined;
  return remembered.get(id);
}

export function stagePendingFormPhoto(uri: string): void {
  pending = uri;
}

export function takePendingFormPhoto(): string | null {
  const uri = pending;
  pending = null;
  return uri;
}
