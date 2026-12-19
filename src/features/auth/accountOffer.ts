/**
 * Whether to show the soft account sheet after a guest's first real item is on the phone.
 * Loading states stay false so the sheet never flashes before the answers are known.
 */
export function shouldOfferAccount(input: {
  authStatus: 'loading' | 'signedOut' | 'signedIn';
  ownItemCount: number | undefined;
  alreadyOffered: boolean | undefined;
}): boolean {
  if (input.authStatus !== 'signedOut') return false;
  if (input.alreadyOffered !== false) return false;
  if (input.ownItemCount === undefined || input.ownItemCount < 1) return false;
  return true;
}
