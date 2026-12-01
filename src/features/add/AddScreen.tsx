import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { modelDisplayName } from '@/data/modelCatalog';
import { AssetSearchBar } from '@/features/assets/components/AssetSearchBar';
import { searchCatalog } from '@/features/catalog/logic/fuzzySearch';
import { lookupWithCache } from '@/features/catalog/online/barcodeCache';
import { findKnownWarranty } from '@/features/catalog/online/knownWarranties';
import { productCodeFromScan } from '@/features/catalog/online/scannedCode';
import { lookupProduct } from '@/features/catalog/online/products';
import { describeOnlineFailure, OnlineSearchError, type OnlineProduct } from '@/features/catalog/online/upcItemDb';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { describeType, searchTypes } from '@/features/registry/registry';
import { haptics } from '@/lib/haptics';

import { captureReceipt } from './captureReceipt';
import { ActionRow } from './components/ActionRow';
import { ProductFoundModal } from './components/ProductFoundModal';
import { ResultRow } from './components/ResultRow';
import { draftFromProduct, draftFromSpec, draftFromTypedName } from './draft';
import { MIN_SEARCH_LENGTH, useProductSearch } from './useProductSearch';

const MAX_FALLBACK_MODELS = 6;
const MAX_TYPES = 4;

/** A name the person typed, with category, warranty and servicing worked out from the words. */
function openGuidedByName(text: string) {
  const { draft, warrantyNote } = draftFromTypedName(text);
  router.push({ pathname: '/add-product', params: { ...draft, warrantyNote } });
}

/** A looked-up product goes through product, receipt and warranty card before the form that saves it. */
function openGuided(product: OnlineProduct) {
  router.push({
    pathname: '/add-product',
    params: { ...draftFromProduct(product), barcode: /^\d{8,14}$/.test(product.id) ? product.id : '', warrantyNote: findKnownWarranty(product)?.note ?? '' },
  });
}

type Row = { id: string; title: string; subtitle?: string; imageUrl?: string; open: () => void };

/**
 * The one place everything is added from. Type a name or model and real products appear as you type; scan
 * a barcode to look one up; or skip all that and enter it yourself. A receipt or document goes straight to
 * the Vault. Choosing a product opens the one item form with the details already in it.
 */
export function AddScreen() {
  const colors = useTheme();
  const db = useSQLiteContext();
  const [found, setFound] = useState<{ product: OnlineProduct; fromCache: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const search = useProductSearch(query);
  const needle = query.trim();

  const lookUp = (scanned: string) => {
    setIsScanning(false);
    const barcode = productCodeFromScan(scanned);
    if (barcode === null) {
      haptics.error();
      setNotice('That code is not a product barcode. Scan the barcode on the box, or search by name below.');
      return;
    }
    setIsLookingUp(true);
    setNotice(null);
    // This device first (a product scanned before works offline), then the lookup service.
    lookupWithCache(db, barcode, lookupProduct).then(
      (result) => {
        setIsLookingUp(false);
        if (result) {
          haptics.success();
          setFound(result);
          return;
        }
        haptics.error();
        setNotice(`Nothing is listed for barcode ${barcode}. Search by name below, or add it yourself.`);
      },
      (error: unknown) => {
        setIsLookingUp(false);
        haptics.error();
        setNotice(error instanceof OnlineSearchError ? describeOnlineFailure(error.reason) : 'The barcode lookup failed.');
      }
    );
  };

  const typeRows: Row[] = searchTypes(needle)
    .slice(0, MAX_TYPES)
    .map((type) => ({
      id: `type-${type.id}`,
      title: type.label,
      subtitle: describeType(type),
      open: () => router.replace({ pathname: '/asset/new', params: { type: type.id } }),
    }));

  const byName: Row = {
    id: 'by-name',
    title: `Add “${needle}”`,
    subtitle: 'Not listed? Regista works out the category and warranty, then asks for the receipt',
    open: () => openGuidedByName(needle),
  };
  let rows: Row[] = [];
  let status: string | null = null;
  if (search.status === 'done') {
    rows = search.products.map((product) => ({
      id: product.id,
      title: product.title,
      subtitle: [product.brand, product.model].filter(Boolean).join(' · '),
      imageUrl: product.imageUrl,
      open: () => openGuided(product),
    }));
    if (rows.length === 0) {
      status = `No product matched “${needle}”. Add it by name and Regista will work out the category and warranty.`;
      rows = [byName, ...typeRows];
    } else {
      rows = [...rows, byName];
    }
  } else if (search.status === 'failed') {
    // The live lookup is unavailable, so offer the built-in list rather than an empty screen.
    status = describeOnlineFailure(search.reason);
    const models: Row[] = searchCatalog(needle, 'all')
      .slice(0, MAX_FALLBACK_MODELS)
      .map((model) => ({
        id: model.id,
        title: modelDisplayName(model),
        subtitle: 'Built-in suggestion',
        imageUrl: model.imageUrl,
        open: () => router.push({ pathname: '/add-product', params: draftFromSpec(model) }),
      }));
    rows = [byName, ...models, ...typeRows];
  }

  const isBusy = search.status === 'loading' || isLookingUp;
  const hint =
    needle.length < MIN_SEARCH_LENGTH ? 'Type a product name or model, or scan its barcode.' : null;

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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan a barcode"
          onPress={() => {
            haptics.tap();
            setIsScanning(true);
          }}
          style={({ pressed }) => [styles.scan, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
          <SymbolView name={{ ios: 'barcode.viewfinder', android: 'barcode_scanner' }} tintColor={colors.text} size={24} />
        </Pressable>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => (
          <ResultRow title={item.title} subtitle={item.subtitle} imageUrl={item.imageUrl} onPress={item.open} />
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
            <Text style={[styles.heading, { color: colors.textMuted }]}>Or</Text>
            <ActionRow
              icon={{ ios: 'square.and.pencil', android: 'edit' }}
              title={needle === '' ? 'Enter the details yourself' : `Add “${needle}” yourself`}
              hint="Name, category, serial and purchase details"
              onPress={() => router.replace({ pathname: '/asset/new', params: needle === '' ? {} : { name: needle } })}
            />
            <ActionRow
              icon={{ ios: 'doc.text.viewfinder', android: 'document_scanner' }}
              title="Add a receipt or document"
              hint="Photograph or pick one; it goes straight to the Vault"
              onPress={() => void captureReceipt()}
            />
          </View>
        }
      />

      <ProductFoundModal
        product={found?.product ?? null}
        fromCache={found?.fromCache ?? false}
        onClose={() => setFound(null)}
        onAdd={(product) => {
          setFound(null);
          openGuided(product);
        }}
      />
      <SerialScanModal visible={isScanning} onScan={lookUp} onClose={() => setIsScanning(false)} hint="Point at the product barcode" />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two, paddingTop: Spacing.three, paddingRight: Spacing.three },
  field: { flex: 1 },
  scan: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, marginBottom: 4 },
  list: { paddingBottom: Spacing.six },
  status: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.three, gap: Spacing.two, minHeight: 56 },
  statusText: { fontFamily: SERIF_FONT, fontSize: 16, lineHeight: 23 },
  actions: { paddingTop: Spacing.four, gap: Spacing.two },
  heading: { paddingHorizontal: Spacing.three, fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
});
