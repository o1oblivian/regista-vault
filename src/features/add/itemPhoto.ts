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

const LOCAL_PHOTO = /^(file|content|ph|assets-library):/i;

/**
 * A cropped file the person already chose. A catalog image or a cleared lookup does not replace it.
 * Returns the file when `current` is one, otherwise nothing.
 */
export function keptLocalPhoto(current: string): string | undefined {
  const kept = current.trim();
  return LOCAL_PHOTO.test(kept) ? kept : undefined;
}

/** The category stand-in is only for an empty photo. A real photo, including a cropped file, stays in the frame. */
export function standInFor(photoUri: string, standIn: string | undefined): string | undefined {
  if (photoUri.trim() !== '') return undefined;
  const next = standIn?.trim() ?? '';
  return next === '' ? undefined : next;
}

export function stagePendingFormPhoto(uri: string): void {
  pending = uri;
}

export function takePendingFormPhoto(): string | null {
  const uri = pending;
  pending = null;
  return uri;
}
