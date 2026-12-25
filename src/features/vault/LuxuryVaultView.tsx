import { useActiveCurrency, useAssetsView } from '@/db/hooks';
import { setAssetsView } from '@/db/repositories/preferences';
import { beginVaultEditing } from '@/db/vaultSession';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { FactStrip } from '@/components/FactStrip';
import { ListToolbar, type ViewMode } from '@/components/ListToolbar';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { LABEL_FONT, Spacing, useGilt, useTheme } from '@/core/theme';
import { AssetCard } from '@/features/assets/components/AssetCard';
import { AssetTile } from '@/features/assets/components/AssetTile';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

import { VaultLockOverlay } from './components/VaultLockOverlay';
import { certificateExpected, luxuryAssets, provenanceOf, summariseLuxury } from './luxury';
import { useVaultGate } from './useVaultGate';

const TILE_GAP = 12;

/** Opening an item from here is what allows it to be edited. The tabs end that when they are back on screen. */
function openAsset(asset: Asset) {
  beginVaultEditing(asset.id);
  router.push({ pathname: '/asset/[id]', params: { id: asset.id } });
}

/**
 * Luxury: high-value collectibles, horology and luxury goods, behind Face ID or the device passcode
 * once each time the app is opened. It is about provenance: is the serial recorded, is there a receipt, is there
 * a certificate. Each piece can produce an insurance dossier. The lock is always on here, whatever the Vault
 * tab's own setting says; only a device with no screen lock at all is left open.
 */
export function LuxuryVaultView({ assets, documents }: { assets: readonly Asset[]; documents: readonly VaultDocument[] }) {
  const db = useSQLiteContext();
  const currency = useActiveCurrency();
  const gate = useVaultGate('luxury');
  const { data: savedView } = useAssetsView();
  const [chosenView, setChosenView] = useState<ViewMode | null>(null);
  const viewMode = chosenView ?? savedView ?? 'list';
  const { width: windowWidth } = useWindowDimensions();

  if (gate.isLocked) {
    return (
      <VaultLockOverlay
        isAuthenticating={gate.isAuthenticating}
        isGranted={gate.isGranted}
        message={gate.message}
        onUnlock={() => void gate.unlock()}
        lockedTitle="Luxury is locked"
        unlockedTitle="Luxury unlocked"
        lockedHint="Use the device lock. Watches, jewellery and luxury goods stay closed until then."
        unlockedHint="Watches, jewellery and luxury goods are ready."
        unlockLabel="Unlock"
        crestLabel="LUXURY"
      />
    );
  }

  const isTiles = viewMode === 'tiles';
  const tileWidth = (windowWidth - Spacing.three * 2 - TILE_GAP) / 2;
  const items = luxuryAssets(assets);
  const summary = summariseLuxury(items, documents);

  const onChangeViewMode = (mode: ViewMode) => {
    setChosenView(mode);
    void setAssetsView(db, mode).catch((error: unknown) => {
      console.warn('[luxury] could not save the view', error);
    });
  };

  const header = (
    <View style={styles.header}>
      <FactStrip
        facts={[
          { label: 'Recorded value', value: formatMoney(summary.totalValue, currency), note: `${summary.count} ${summary.count === 1 ? 'piece' : 'pieces'}` },
          { label: 'Serials recorded', value: `${summary.serialsRecorded} of ${summary.count}` },
          { label: 'Receipts on file', value: `${summary.withReceipt} of ${summary.count}` },
        ]}
      />
      <ListToolbar
        filterLabel={`${items.length} ${items.length === 1 ? 'piece' : 'pieces'}`}
        viewMode={viewMode}
        onChangeViewMode={onChangeViewMode}
      />
    </View>
  );

  return (
    <FlatList
      // The column count cannot change on a live list, so each view mode gets its own.
      key={viewMode}
      numColumns={isTiles ? 2 : 1}
      columnWrapperStyle={isTiles ? styles.tileRow : undefined}
      data={items}
      keyExtractor={(asset) => asset.id}
      renderItem={({ item }) =>
        isTiles ? (
          <AssetTile asset={item} width={tileWidth} onPress={openAsset} />
        ) : (
          <LuxuryItem asset={item} documents={documents} />
        )
      }
      ListHeaderComponent={header}
      ListEmptyComponent={
        <StudioEmptyState
          title="Nothing here yet"
          hint="Watches, jewellery and luxury goods appear here, and anything you file as Collectible / Luxury."
        />
      }
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    />
  );
}

/** One proof of provenance: a gilt square that fills once it is on file, then its name. */
function ProvenanceMark({ label, isOnFile }: { label: string; isOnFile: boolean }) {
  const colors = useTheme();
  const gilt = useGilt();

  return (
    <View
      accessible
      accessibilityLabel={isOnFile ? `${label} on file` : `${label} missing`}
      style={styles.mark}>
      <View
        style={[
          styles.tick,
          isOnFile ? { backgroundColor: gilt, borderColor: gilt } : { borderColor: colors.textMuted },
        ]}
      />
      <Text style={[styles.markLabel, { color: isOnFile ? colors.textSecondary : colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function LuxuryItem({ asset, documents }: { asset: Asset; documents: readonly VaultDocument[] }) {
  const provenance = provenanceOf(asset, documents);

  return (
    <View style={styles.item}>
      <AssetCard asset={asset} onPress={openAsset} hideVerified />
      {/* The three proofs of ownership, filling in gold as each arrives. A certificate is listed where one is usual. */}
      <View style={styles.marks}>
        <ProvenanceMark label="Serial" isOnFile={provenance.serial} />
        <ProvenanceMark label="Receipt" isOnFile={provenance.receipt} />
        {certificateExpected(asset) ? <ProvenanceMark label="Certificate" isOnFile={provenance.certificate} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.three },
  tileRow: { paddingHorizontal: Spacing.three, gap: TILE_GAP, paddingBottom: Spacing.three },
  content: { paddingBottom: Spacing.six + Spacing.four },
  item: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  marks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, paddingHorizontal: 16, paddingBottom: Spacing.three },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tick: { width: 7, height: 7, borderWidth: 1 },
  markLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
});
