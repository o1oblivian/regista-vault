/**
 * The line on the last step of Add item that says where the item will live once it is saved. Every item is saved on
 * the phone first. A signed-in account is backed up from that save. Live sync across devices is a separate choice.
 */
export function saveLocationNote(input: {
  signedIn: boolean;
  /** Whether sign-in exists in this build at all. Without it there is nothing to point the owner to. */
  accountsAvailable: boolean;
}): string {
  if (!input.signedIn) {
    return input.accountsAvailable
      ? 'Saved on this phone only. Sign in from Settings to back it up.'
      : 'Saved on this phone only.';
  }
  return 'Saved on this phone. It is backed up to your account.';
}
