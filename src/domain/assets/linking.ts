export const SELF_LINK_ERROR = 'An item cannot be linked to itself.';
export const CHILD_LINK_ERROR = 'An item cannot be linked to one of its own accessories.';
export const MISSING_PARENT_ERROR = 'That main item is not in your library.';

/** The one field parent checks need: an item's id and the main item it belongs to. */
export interface LinkableItem {
  id: string;
  parentAssetId?: string | null;
}

/** Looks up the parent of each id in a list of items. An id outside the list has no parent. */
export function parentLookup(items: readonly LinkableItem[]): (id: string) => string | null {
  const parents = new Map(items.map((item) => [item.id, item.parentAssetId ?? null]));
  return (id) => parents.get(id) ?? null;
}

/**
 * What would be wrong with making `parentId` the main item of `itemId`, if anything. Walks the would-be parent's
 * own chain: reaching `itemId` means the item is being linked under one of its own accessories. An existing loop
 * elsewhere in the chain is ignored, since it does not pass through this item.
 */
export function parentLinkProblem(
  itemId: string,
  parentId: string | null | undefined,
  parentOf: (id: string) => string | null | undefined
): string | null {
  if (!parentId) return null;
  if (parentId === itemId) return SELF_LINK_ERROR;
  const seen = new Set<string>([itemId]);
  let cursor: string | null | undefined = parentId;
  while (cursor) {
    if (cursor === itemId) return CHILD_LINK_ERROR;
    if (seen.has(cursor)) return null;
    seen.add(cursor);
    cursor = parentOf(cursor);
  }
  return null;
}

/** Main items an item may be linked to: everything except itself and its own accessories (children, in any depth). */
export function linkableParents<T extends LinkableItem>(items: readonly T[], itemId: string | undefined): T[] {
  if (!itemId) return [...items];
  const parentOf = parentLookup(items);
  return items.filter((item) => parentLinkProblem(itemId, item.id, parentOf) === null);
}

/** Existing items that may become an accessory of `parentId`: no loop, not itself, and not already linked to it. */
export function linkableAccessories<T extends LinkableItem>(items: readonly T[], parentId: string): T[] {
  const parentOf = parentLookup(items);
  return items.filter(
    (item) => item.id !== parentId && item.parentAssetId !== parentId && parentLinkProblem(item.id, parentId, parentOf) === null
  );
}
