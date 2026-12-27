import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { useRipple } from '@/components/useRipple';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAsset, useVaultEditingId } from '@/db/hooks';
import { BIN_RETENTION_DAYS, moveToBin } from '@/db/repositories/bin';
import { canEditItem } from '@/domain/vault/vaultPrivacy';
import { AssetHero } from '@/features/assets/detail/AssetHero';
import { DetailsSection } from '@/features/assets/detail/DetailsSection';
import { DocumentsSection } from '@/features/assets/detail/DocumentsSection';
import { LinkedAccessoriesSection, LinkedToSection } from '@/features/assets/detail/LinkedSection';
import { RecordPack } from '@/features/assets/detail/RecordPack';
import { ProofSection } from '@/features/assets/detail/ProofSection';
import { ReminderSheet } from '@/features/assets/detail/ReminderSheet';
import { ResaleSection } from '@/features/assets/detail/ResaleSection';
import { ServiceSection } from '@/features/assets/detail/ServiceSection';
import { WarrantySection } from '@/features/assets/detail/WarrantySection';
import { keepLast } from '@/features/assets/keepLast';
import { RecallAlertBanner } from '@/features/recalls/RecallAlertBanner';
import { useRecallWatch } from '@/features/recalls/useRecallWatch';
import { VaultItemGate } from '@/features/vault/components/VaultItemGate';
import { errorMessage } from '@/lib/errorMessage';

/** One item: photo and the three facts first, then proof, warranty, service, documents and details. */
function AssetDetailScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const iconRipple = useRipple(true);
  const insets = useSafeAreaInsets();
  const [bottomInset, setBottomInset] = useState(insets.bottom);
  if (insets.bottom > bottomInset) setBottomInset(insets.bottom);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading } = useAsset(id);
  const asset = keepLast('asset', id, data);
  const editingId = useVaultEditingId();
  const canEdit = asset ? canEditItem(asset, editingId) : false;
  const [remindersOpen, setRemindersOpen] = useState(false);
  const thisAsset = useMemo(() => (asset ? [asset] : []), [asset]);
  const recalls = useRecallWatch(thisAsset, false);

  const confirmMoveToBin = () => {
    Alert.alert(
      'Move to bin?',
      `Its documents and service history go with it. You can restore it from the bin within ${BIN_RETENTION_DAYS} days.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Move to bin',
          style: 'destructive',
          onPress: () => {
            moveToBin(db, id).then(
              () => router.back(),
              (error: unknown) =>
                Alert.alert('Could not move to bin', errorMessage(error))
            );
          },
        },
      ]
    );
  };

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          // The name is the headline under the photo, so the bar does not say it a second time.
          title: '',
          headerRight: asset && canEdit
            ? () => (
                <View style={styles.headerActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Set reminder"
                    android_ripple={iconRipple}
                    hitSlop={10}
                    onPress={() => setRemindersOpen(true)}
                    style={styles.headerIcon}>
                    <SymbolView name={{ ios: 'bell', android: 'notifications' }} tintColor={colors.text} size={20} />
                  </Pressable>
                  <HeaderTextButton
                    label="Edit"
                    compact
                    onPress={() => router.push({ pathname: '/asset/edit/[id]', params: { id } })}
                  />
                </View>
              )
            : undefined,
        }}
      />
      {asset ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: Spacing.six + bottomInset }}
          showsVerticalScrollIndicator={false}>
          <RecallAlertBanner alerts={recalls.alerts} scope="item" onAcknowledge={() => void recalls.acknowledge(recalls.alerts)} />
          <AssetHero asset={asset} />
          <View style={styles.body}>
            <LinkedToSection asset={asset} />
            <ProofSection asset={asset} />
            <DocumentsSection asset={asset} />
            <WarrantySection asset={asset} />
            <DetailsSection asset={asset} />
            <LinkedAccessoriesSection asset={asset} />
            <ServiceSection asset={asset} />
            <ResaleSection asset={asset} />
            <RecordPack asset={asset} />
            {canEdit ? (
              <Pressable accessibilityRole="button" onPress={confirmMoveToBin} hitSlop={LINK_HIT_SLOP} style={styles.bin}>
                <Text style={[styles.binLabel, { color: colors.danger }]}>Move to bin</Text>
              </Pressable>
            ) : (
              <ThemedText themeColor="textSecondary" style={styles.message}>
                View only here. To change this item, open it from the Luxury tab.
              </ThemedText>
            )}
          </View>
          <ReminderSheet asset={asset} visible={remindersOpen && canEdit} onClose={() => setRemindersOpen(false)} />
        </ScrollView>
      ) : isLoading ? (
        <ActivityIndicator style={styles.screen} />
      ) : (
        <ThemedText themeColor="textSecondary" style={styles.message}>
          This item no longer exists.
        </ThemedText>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { padding: Spacing.two },
  body: { paddingHorizontal: Spacing.three },
  message: { padding: Spacing.four, textAlign: 'center' },
  bin: { alignSelf: 'center', paddingVertical: Spacing.four },
  binLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
});

/** A Vault item asks for the unlock before any of the screen is built. */
export default function GatedAssetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VaultItemGate subject="asset" id={id}>
      <AssetDetailScreen />
    </VaultItemGate>
  );
}
