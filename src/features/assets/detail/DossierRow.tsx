import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetDocuments, useAssetMaintenance, useAssetPhotos } from '@/db/hooks';
import { recordIssuedDossier } from '@/db/repositories/dossiers';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { shareAssetDossier } from '@/services/dossier/dossierService';
import type { Asset } from '@/types/asset';

/**
 * Builds the PDF for this item (details, service history and documents) and opens the share and print sheet.
 * A single quiet row at the foot of the page, not a card.
 */
export function DossierRow({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const ripple = useRipple();
  const { data: maintenance } = useAssetMaintenance(asset.id);
  const { data: documents } = useAssetDocuments(asset.id);
  const { data: photos } = useAssetPhotos(asset.id);
  const [isBuilding, setIsBuilding] = useState(false);
  const isReady = maintenance !== undefined && documents !== undefined && photos !== undefined;

  const exportDossier = async () => {
    if (!maintenance || !documents || !photos || isBuilding) return;
    setIsBuilding(true);
    try {
      await shareAssetDossier(
        asset,
        maintenance,
        documents,
        (result) =>
          recordIssuedDossier(db, {
            id: result.dossierId,
            assetId: asset.id,
            assetName: asset.name,
            verificationHash: result.verificationHash,
            issuedAt: result.issuedAt,
          }),
        photos.map((photo) => photo.uri)
      );
      haptics.success();
    } catch (error) {
      Alert.alert('Could not create the dossier', errorMessage(error));
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Export dossier"
      accessibilityState={{ disabled: !isReady, busy: isBuilding }}
      android_ripple={ripple}
      disabled={!isReady || isBuilding}
      onPress={() => void exportDossier()}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: colors.border, opacity: !isReady ? 0.5 : pressed ? 0.6 : 1 },
      ]}>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>Export dossier</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>A PDF for your insurer or a buyer</Text>
      </View>
      {isBuilding ? (
        <ActivityIndicator color={colors.textSecondary} />
      ) : (
        <SymbolView name={{ ios: 'square.and.arrow.up', android: 'ios_share' }} tintColor={colors.text} size={18} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase' },
  subtitle: { fontSize: 13 },
});
