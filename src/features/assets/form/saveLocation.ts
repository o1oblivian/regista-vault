/**
 * The line on the last step of Add item that says where the item will live once it is saved. Every item is saved on
 * the phone first. Whether it also reaches the account depends on being signed in and on the Auto sync switch, so the
 * line says exactly that and never promises a cloud copy that will not happen.
 */
export function saveLocationNote(input: {
  signedIn: boolean;
  /** Whether sign-in exists in this build at all. Without it there is nothing to point the owner to. */
  accountsAvailable: boolean;
  /** The Auto sync switch in Settings. undefined while it is still being read, which counts as on (the default). */
  autoSync: boolean | undefined;
}): string {
  if (!input.signedIn) {
    return input.accountsAvailable
      ? 'Saved on this phone only. Sign in from Settings to back it up.'
      : 'Saved on this phone only.';
  }
  if (input.autoSync === false) {
    return 'Saved on this phone. Auto sync is off, so it is not backed up until you turn it on in Settings.';
  }
  return 'Saved on this phone. Auto sync then copies it to your account.';
}
