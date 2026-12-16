export interface KeptLine {
  index: string;
  label: string;
  body: string;
}

/**
 * The two things worth saying once, on the screen after the first save. The record pack is on the item. Backup is
 * in Settings, and it includes the photos and papers. A signed-out phone is pointed at sign-in first, because
 * nothing leaves the phone without an account.
 */
export function keptWithItem(signedIn: boolean): { kicker: string; title: string; lines: readonly KeptLine[] } {
  return {
    kicker: 'With this item',
    title: 'Two ways it leaves this phone.',
    lines: [
      {
        index: '01',
        label: 'Record pack',
        body: 'On the item. One PDF for an insurer, or for a buyer.',
      },
      {
        index: '02',
        label: 'Backup',
        body: signedIn
          ? 'Back up now, in Settings. Photos, receipts and warranties are included.'
          : 'Sign in, then Back up now in Settings. Photos, receipts and warranties are included.',
      },
    ],
  };
}
