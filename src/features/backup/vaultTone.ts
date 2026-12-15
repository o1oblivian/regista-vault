import type { SymbolViewProps } from 'expo-symbols';

import type { VaultTone } from '@/services/backup/vaultStatus';

/** The glyph for each state: a cloud with a tick when safe, a phone when the records are only on this one. */
export const VAULT_ICONS: Readonly<Record<VaultTone, SymbolViewProps['name']>> = {
  safe: { ios: 'checkmark.icloud', android: 'cloud_done' },
  busy: { ios: 'arrow.triangle.2.circlepath.icloud', android: 'cloud_sync' },
  warn: { ios: 'exclamationmark.icloud', android: 'cloud_off' },
  local: { ios: 'iphone', android: 'smartphone' },
};

/** Which theme tone each state is drawn in. Only warnings carry a colour; a healthy vault stays quiet. */
export const VAULT_TONE_KEY = { safe: 'success', busy: 'accent', warn: 'warning', local: 'warning' } as const;
