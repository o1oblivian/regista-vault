interface KindDocument {
  id: string;
  kind: string;
}

/**
 * The papers a sideways swipe can reach from the one on screen: the same kind, in the order they were given.
 * A receipt moves through receipts. A warranty moves through warranties.
 * When the open paper is not in the list, the lane is just that paper.
 */
export function swipeLane<T extends KindDocument>(documents: readonly T[], current: T): T[] {
  const lane = documents.filter((document) => document.kind === current.kind);
  if (!lane.some((document) => document.id === current.id)) return [current];
  return lane;
}
