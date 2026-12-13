import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { useAssets } from '@/db/hooks';
import { AssetCard } from '@/features/assets/components/AssetCard';
import { REASON_LABELS, findAssets, singleConfidentMatch } from '@/features/find/findAssets';
import { SerialScanModal } from '@/features/scan/components/SerialScanModal';
import { paramsForNewItem } from '@/features/scan/scanForm';
import { LOCAL_SCAN_DEPS, resolveScan } from '@/features/scan/scanResolution';
import { verifyLinkFromScan } from '@/features/scan/scanVerdict';
import type { Asset } from '@/types/asset';

const NO_ASSETS: Asset[] = [];

/**
 * Find an item by scanning its serial barcode or QR label, or by typing part of the serial, model or name. One clear
 * scan match opens the item at once; no match offers to add it with the scanned code already filled in.
 */
export default function FindScreen() {
  const colors = useTheme();
  const { data } = useAssets();
  const assets = data ?? NO_ASSETS;
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<string | null>(null);

  const results = useMemo(() => findAssets(assets, query), [assets, query]);

  const open = (asset: Asset) => router.push({ pathname: '/asset/[id]', params: { id: asset.id } });

  const onScan = (code: string) => {
    setScanning(false);
    // The QR on a Regista dossier is not something to search for. It opens the check that the dossier is genuine.
    const dossier = verifyLinkFromScan(code);
    if (dossier) {
      router.push({ pathname: '/verify', params: { d: dossier.id, h: dossier.hash } });
      return;
    }
    setQuery(code);
    setScanned(code);
    const exact = singleConfidentMatch(findAssets(assets, code));
    if (exact) router.replace({ pathname: '/asset/[id]', params: { id: exact.id } });
  };

  const showAddNew = scanned !== null && query === scanned && results.length === 0;

  return (
    <ThemedView style={styles.screen}>
      <View style={styles.bar}>
        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setScanned(null);
          }}
          placeholder="Serial, model or name"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search by serial, model or name"
          style={[styles.input, { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.border }]}
        />
        <PrimaryButton label="Scan serial or QR" variant="secondary" onPress={() => setScanning(true)} />
      </View>

      <FlatList
        data={results}
        keyExtractor={(result) => result.asset.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={[styles.reason, { color: colors.textMuted }]}>{REASON_LABELS[item.reason].toUpperCase()}</Text>
            <AssetCard asset={item.asset} onPress={open} />
          </View>
        )}
        ListEmptyComponent={
          query.trim() === '' ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Scan the barcode or QR label on a tool, device or case, and Regista opens its record. Everything is matched on this phone, so it works offline.
            </Text>
          ) : (
            <View style={styles.none}>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>No item matches “{query.trim()}”.</Text>
              {showAddNew ? (
                <PrimaryButton
                  label="Add it as a new item"
                  variant="secondary"
                  onPress={() => {
                    void resolveScan(scanned, LOCAL_SCAN_DEPS).then((resolved) => {
                      router.replace({ pathname: '/asset/new', params: paramsForNewItem(resolved, scanned) });
                    });
                  }}
                />
              ) : null}
            </View>
          )
        }
      />

      <SerialScanModal
        visible={scanning}
        onScan={onScan}
        onClose={() => setScanning(false)}
        onManual={(name) => {
          setScanning(false);
          router.push({ pathname: '/asset/new', params: name ? { name } : {} });
        }}
        hint="Point at the serial barcode or QR label"
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { padding: Spacing.three, gap: Spacing.two + 2 },
  input: { height: 48, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, fontSize: 16 },
  list: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.six },
  row: { gap: 4 },
  reason: { fontSize: 11, letterSpacing: 1.2, paddingTop: Spacing.two },
  hint: { fontSize: 14, lineHeight: 20, paddingTop: Spacing.three },
  none: { gap: Spacing.three },
});
