import { router } from 'expo-router';
import { Alert, Pressable } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { useAssetDocuments, useCanEditItem } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';
import { formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { draftWarrantyClaimEmail } from '@/services/claimEmailService';
import type { Asset } from '@/types/asset';

import { editItemParams } from '../form/editFocus';
import { Section } from './Section';

/** Who covers it and for how long. How many days are left is said once, under the photo. */
export function WarrantySection({ asset }: { asset: Asset }) {
  const { data: documents } = useAssetDocuments(asset.id);
  const { user } = useAuth();
  const canEdit = useCanEditItem(asset);

  const draftClaim = async () => {
    try {
      await draftWarrantyClaimEmail(asset, documents ?? [], user?.name);
    } catch (error) {
      Alert.alert('Could not start the claim email', errorMessage(error));
    }
  };

  return (
    <Section title="Warranty" action={{ label: 'Email provider', onPress: () => void draftClaim() }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={canEdit ? 'Warranty provider. Opens Edit.' : 'Warranty provider'}
        disabled={!canEdit}
        onPress={() => router.push({ pathname: '/asset/edit/[id]', params: editItemParams(asset.id, 'warrantyProvider') })}>
        <InfoRow label="Provider" value={asset.warrantyProvider ?? 'Not recorded'} />
      </Pressable>
      <InfoRow label="Covered" value={`${formatShortDate(asset.purchaseDate)} to ${formatShortDate(asset.warrantyEndDate)}`} />
    </Section>
  );
}
