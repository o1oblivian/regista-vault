/**
 * "6 items" above the list: the owner's own items. Sample items are on the list, tagged and explained by the banner
 * above it, but they are not counted here, so the number agrees with the cost basis over it.
 */
export function itemCountLabel(own: number): string {
  return `${own} ${own === 1 ? 'item' : 'items'}`;
}
