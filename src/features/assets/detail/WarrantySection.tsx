import { Alert } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { useAssetDocuments } from '@/db/hooks';
import { formatShortDate } from '@/lib/dates';
import { draftWarrantyClaimEmail } from '@/services/claimEmailService';
import type { Asset } from '@/types/asset';

import { Section } from './Section';

/** Who covers it and for how long. How many days are left is said once, under the photo. */
export function WarrantySection({ asset }: { asset: Asset }) {
  const { data: documents } = useAssetDocuments(asset.id);

  const draftClaim = async () => {
    try {
      await draftWarrantyClaimEmail(asset, documents ?? []);
    } catch (error) {
      Alert.alert('Could not start the claim email', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Section title="Warranty" action={{ label: 'Draft a claim', onPress: () => void draftClaim() }}>
      <InfoRow label="Provider" value={asset.warrantyProvider ?? 'Not recorded'} />
      <InfoRow label="Covered" value={`${formatShortDate(asset.purchaseDate)} to ${formatShortDate(asset.warrantyEndDate)}`} />
    </Section>
  );
}
