import { useActiveCurrency } from '@/db/hooks';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FactStrip } from '@/components/FactStrip';
import { ListToolbar, type ViewMode } from '@/components/ListToolbar';
import { RedRule } from '@/components/RedRule';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { DISPLAY_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { AssetCard } from '@/features/assets/components/AssetCard';
import { AssetTile } from '@/features/assets/components/AssetTile';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

import { VaultLockOverlay } from './components/VaultLockOverlay';
import { luxuryAssets, provenanceOf, summariseLuxury } from './luxury';
import { useVaultGate } from './useVaultGate';

const TILE_GAP = 12;

function openAsset(asset: Asset) {
  router.push({ pathname: '/asset/[id]', params: { id: asset.id } });
}

/**
 * Luxury & Vault: high-value collectibles, horology and luxury goods, behind Face ID or the device passcode
 * once each time the app is opened. It is about provenance: is the serial recorded, is there a receipt, is there
 * a certificate. Each piece can produce an insurance dossier. The lock is always on here, whatever the Vault
 * tab's own setting says; only a device with no screen lock at all is left open.
 */
export function LuxuryVaultView({ assets, documents }: { assets: readonly Asset[]; documents: readonly VaultDocument[] }) {
  const colors = useTheme();
  const currency = useActiveCurrency();
  const gate = useVaultGate(true);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const { width: windowWidth } = useWindowDimensions();

  if (gate.isLocked) {
    return (
      <VaultLockOverlay
        isAuthenticating={gate.isAuthenticating}
        isGranted={gate.isGranted}
        message={gate.message}
        onUnlock={() => void gate.unlock()}
      />
    );
  }

  const isTiles = viewMode === 'tiles';
  const tileWidth = (windowWidth - Spacing.three * 2 - TILE_GAP) / 2;
  const items = luxuryAssets(assets);
  const summary = summariseLuxury(items, documents);

  const header = (
    <View style={styles.header}>
      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          Luxury & Vault
        </Text>
        <RedRule />
      </View>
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
        onChangeViewMode={setViewMode}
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
          title="Nothing in the vault yet"
          hint="Watches, jewellery and luxury goods appear here, as does anything you file as Collectible / Luxury."
        />
      }
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    />
  );
}

function LuxuryItem({ asset, documents }: { asset: Asset; documents: readonly VaultDocument[] }) {
  const colors = useTheme();
  const provenance = provenanceOf(asset, documents);
  const marks: { label: string; isOn: boolean }[] = [
    { label: provenance.serial ? 'Serial recorded' : 'No serial', isOn: provenance.serial },
    { label: provenance.receipt ? 'Receipt on file' : 'No receipt', isOn: provenance.receipt },
    { label: provenance.certificate ? 'Certificate on file' : 'No certificate', isOn: provenance.certificate },
  ];

  return (
    <View style={styles.item}>
      <AssetCard asset={asset} onPress={openAsset} />
      <View style={styles.marks}>
        {marks.map((mark) => (
          <Text key={mark.label} style={[styles.mark, { color: mark.isOn ? colors.text : colors.textMuted }]}>
            {mark.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.three },
  titleBlock: { gap: Spacing.two },
  title: { fontFamily: DISPLAY_FONT, fontSize: 18, letterSpacing: 2, textTransform: 'uppercase' },
  tileRow: { paddingHorizontal: Spacing.three, gap: TILE_GAP, paddingBottom: Spacing.three },
  content: { paddingBottom: Spacing.six + Spacing.four },
  item: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  marks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, paddingHorizontal: 16, paddingBottom: Spacing.three },
  mark: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase' },
});
