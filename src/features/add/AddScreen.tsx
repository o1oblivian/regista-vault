import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssets, useLedger } from '@/db/hooks';
import { categoryAllowed } from '@/features/account/accountType';
import { modelDisplayName } from '@/data/modelCatalog';
import { AssetSearchBar } from '@/features/assets/components/AssetSearchBar';
import { findKnownWarranty } from '@/features/catalog/online/knownWarranties';
import { standInPhoto } from '@/features/catalog/online/onlineProductToSpec';
import { scanDeps } from '@/features/catalog/online/scanDeps';
import { FETCHING_PRODUCT_DETAILS } from '@/features/catalog/online/scanResolution';
import type { ScanRouteKind } from '@/features/catalog/online/scannedCode';
import { routeScannedCode } from '@/features/intake/routeScan';
import { describeOnlineFailure, type OnlineProduct } from '@/features/catalog/online/upcItemDb';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { describeType, searchTypes } from '@/features/registry/registry';
import { haptics } from '@/lib/haptics';

import { ActionRow } from './components/ActionRow';
import { ResultRow } from './components/ResultRow';
import { draftFromProduct, draftFromSpec, draftFromTypedName } from './draft';
import { productMatches } from './productMatches';
import { MIN_SEARCH_LENGTH, useProductSearch } from './useProductSearch';

const MAX_TYPES = 4;
const SCAN_SIZE = 48;

/** A name the person typed, with category, warranty and servicing worked out from the words. */
function openGuidedByName(text: string, serialNumber?: string) {
  const { draft, warrantyNote } = draftFromTypedName(text);
  router.push({ pathname: '/add-product', params: { ...draft, warrantyNote, ...(serialNumber ? { serialNumber } : {}) } });
}

/** A looked-up product goes through product, receipt and warranty card before the form that saves it. */
function openGuided(product: OnlineProduct, serialNumber?: string) {
  router.push({
    pathname: '/add-product',
    params: {
      ...draftFromProduct(product),
      barcode: /^\d{8,14}$/.test(product.id) ? product.id : '',
      warrantyNote: findKnownWarranty(product)?.note ?? '',
      ...(serialNumber ? { serialNumber } : {}),
    },
  });
}

type Row = { id: string; title: string; subtitle?: string; imageUrl?: string; standInUrl?: string; open: () => void };
const NO_PRODUCTS: OnlineProduct[] = [];

/**
 * The one place everything is added from. Type a name or model and real products appear as you type, or scan a
 * barcode or QR code from the icon. The scan reads the label, looks the product up, and when that has no photo
 * opens the product page so one can be taken from it. Under the search: enter the details yourself, or add a
 * receipt or document. Choosing a product opens the item form with the details already in it.
 */
export function AddScreen() {
  const db = useSQLiteContext();
  const ledger = useLedger();
  const { data: owned } = useAssets();
  const ownedItems = owned ?? [];
  const colors = useTheme();
  const [query, setQuery] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [resolving, setResolving] = useState(false);
  const scanGeneration = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  const search = useProductSearch(query);
  const needle = query.trim();

  /** Looks the code up. A finished scan opens Add item. Anything missing a name or a photo opens Find it online. */
  const lookUp = (scanned: string, label?: string, labelProblem?: string, symbol?: ScanRouteKind, companionUrl?: string) => {
    const text = scanned.trim();
    // An empty frame is not a result. Leave the camera up until a real code, or a readable label, arrives.
    if (text === '' && !label?.trim()) return;
    const generation = scanGeneration.current + 1;
    scanGeneration.current = generation;
    setNotice(FETCHING_PRODUCT_DETAILS);
    setIsScanning(false);
    setResolving(true);
    void routeScannedCode(text, ownedItems, () => scanGeneration.current === generation, label, labelProblem, scanDeps(db), symbol, companionUrl).finally(() => {
      if (scanGeneration.current !== generation) return;
      setResolving(false);
      setNotice((current) => (current === FETCHING_PRODUCT_DETAILS ? null : current));
    });
  };

  const closeScanner = () => {
    scanGeneration.current += 1;
    setIsScanning(false);
  };

  const typeRows: Row[] = searchTypes(needle)
    .filter((type) => categoryAllowed(ledger, type.category, ''))
    .slice(0, MAX_TYPES)
    .map((type) => ({
      id: `type-${type.id}`,
      title: type.label,
      subtitle: describeType(type),
      // push, not replace: Cancel and the back button return here instead of dropping to Home.
      open: () => router.push({ pathname: '/asset/new', params: { type: type.id } }),
    }));

  const byName: Row = {
    id: 'by-name',
    title: `Add “${needle}”`,
    subtitle: 'Not listed? Regista works out the category and warranty, then asks for the receipt',
    open: () => openGuidedByName(needle),
  };
  const found = search.status === 'done' ? search.products : NO_PRODUCTS;
  // Worked out once per answer, not per keystroke: a result with no photo of its own shows its kind of product.
  const standIns = useMemo(() => new Map(found.map((product) => [product.id, standInPhoto(product)])), [found]);
  const rows: Row[] = productMatches(needle, found).map((match) => {
    if ('local' in match) {
      const model = match.local;
      return {
        id: model.id, title: modelDisplayName(model), subtitle: 'Built-in suggestion', imageUrl: model.imageUrl,
        open: () => router.push({ pathname: '/add-product', params: { ...draftFromSpec(model) } }),
      };
    }
    const product = match.live;
    return {
      id: product.id,
      title: product.title,
      subtitle: [product.brand, product.model].filter(Boolean).join(' · '),
      imageUrl: product.imageUrl,
      standInUrl: standIns.get(product.id),
      open: () => openGuided(product),
    };
  });
  let status: string | null = null;
  if (search.status === 'done' || search.status === 'failed') {
    if (!rows.length) {
      status = search.status === 'failed' ? describeOnlineFailure(search.reason)
        : `No product matched “${needle}”. Add it by name and Regista will work out the category and warranty.`;
      rows.push(byName, ...typeRows);
    } else rows.push(byName);
  }

  const isBusy = resolving || (search.status === 'loading' && !rows.length);
  const hint =
    !rows.length && needle.length < MIN_SEARCH_LENGTH ? 'Type a product name or model, or scan a barcode or QR code.' : null;

  return (
    <ThemedView style={styles.screen}>
      <View style={styles.searchRow}>
        <View style={styles.field}>
          <AssetSearchBar
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              setNotice(null);
            }}
            placeholder="Search a product, e.g. Breville espresso"
            accessibilityLabel="Search for a product to add"
            autoFocus
          />
        </View>
        <View style={styles.scanSlot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Scan a barcode or QR code"
            onPress={() => {
              haptics.tap();
              setIsScanning(true);
            }}
            style={({ pressed }) => [styles.scan, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
            <SymbolView name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner' }} tintColor={colors.text} size={24} />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => (
          <ResultRow title={item.title} subtitle={item.subtitle} imageUrl={item.imageUrl} standInUrl={item.standInUrl} onPress={item.open} />
        )}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.status}>
            {isBusy ? <ActivityIndicator color={colors.accent} /> : null}
            {notice ?? status ?? hint ? (
              <Text style={[styles.statusText, { color: colors.textSecondary }]}>{notice ?? status ?? hint}</Text>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={styles.actions}>
            <ActionRow
              icon={{ ios: 'square.and.pencil', android: 'edit' }}
              title={needle === '' ? 'Enter the details yourself' : `Add “${needle}” yourself`}
              hint="Name, category, serial and purchase details"
              onPress={() =>
                router.push({
                  pathname: '/asset/new',
                  params: needle === '' ? {} : { name: needle },
                })
              }
            />
            <ActionRow
              icon={{ ios: 'doc.text.viewfinder', android: 'document_scanner' }}
              title="Add a receipt or document"
              hint="Scan, photos or files, then save it to the Vault"
              onPress={() => router.push({ pathname: '/document/new', params: { from: 'add', kind: 'receipt' } })}
            />
          </View>
        }
      />

      <SerialScanModal
        visible={isScanning}
        onScan={lookUp}
        readLabel
        onClose={closeScanner}
        onManual={(name) => {
          closeScanner();
          router.push({ pathname: '/asset/new', params: name ? { name } : {} });
        }}
        hint="Point at the barcode or QR code"
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingRight: Spacing.three,
    zIndex: 2,
  },
  field: { flex: 1 },
  scanSlot: { width: SCAN_SIZE, marginBottom: 4, zIndex: 2, elevation: 4 },
  scan: { width: SCAN_SIZE, height: SCAN_SIZE, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  list: { paddingBottom: Spacing.six },
  status: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.three, gap: Spacing.two, minHeight: 56 },
  statusText: { fontFamily: SERIF_FONT, fontSize: 16, lineHeight: 23 },
  actions: { paddingTop: Spacing.four, gap: Spacing.two },
});
