import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';

import { ToneBadge } from '@/components/ToneBadge';
import type { ToneName } from '@/core/theme';
import type { AssetStatus } from '@/types/asset';

interface ProofPresentation {
  label: string;
  tone: ToneName;
  symbol: ComponentProps<typeof SymbolView>['name'];
}

const PROOF_PRESENTATION: Record<AssetStatus, ProofPresentation> = {
  verified: {
    label: 'Verified',
    tone: 'success',
    symbol: { ios: 'checkmark', android: 'check' },
  },
  partial: {
    label: 'Partial proof',
    tone: 'warning',
    symbol: { ios: 'exclamationmark', android: 'priority_high' },
  },
  unverified: {
    label: 'Unverified',
    tone: 'danger',
    symbol: { ios: 'xmark', android: 'close' },
  },
};

/** Proof-of-ownership pill: Verified, Partial proof or Unverified, with a small status glyph. */
export function ProofBadge({ status }: { status: AssetStatus }) {
  const { label, tone, symbol } = PROOF_PRESENTATION[status];

  return (
    <ToneBadge
      label={label}
      tone={tone}
      variant="status"
      renderIcon={(color) => <SymbolView name={symbol} tintColor={color} size={12} />}
    />
  );
}
