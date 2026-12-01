import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { InfoRow } from '@/components/InfoRow';
import { PrimaryButton } from '@/components/primary-button';
import { Spacing, useTheme } from '@/core/theme';
import { CATEGORY_LABELS } from '@/features/assets/categories';
import { findKnownWarranty } from '@/features/catalog/online/knownWarranties';
import { onlineProductToSpec } from '@/features/catalog/online/onlineProductToSpec';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';

interface ProductFoundModalProps {
  product: OnlineProduct | null;
  /** True when the details came from this device rather than the internet. */
  fromCache: boolean;
  onAdd: (product: OnlineProduct) => void;
  onClose: () => void;
}

/** "Product identified": what a scanned barcode turned out to be, with the stock photo, before anything is saved. */
export function ProductFoundModal({ product, fromCache, onAdd, onClose }: ProductFoundModalProps) {
  const colors = useTheme();
  const spec = product ? onlineProductToSpec(product) : null;
  const known = product ? findKnownWarranty(product) : null;

  return (
    <BottomSheet visible={product !== null} title="Product identified" onClose={onClose}>
      {product && spec ? (
        <>
          {spec.imageUrl ? (
            <Image
              source={{ uri: spec.imageUrl }}
              style={[styles.photo, { backgroundColor: colors.backgroundElement }]}
              contentFit="contain"
              accessibilityLabel={`Photo of ${product.title}`}
            />
          ) : null}
          <Text style={[styles.title, { color: colors.text }]}>{product.title}</Text>
          <View>
            {spec.brand ? <InfoRow label="Brand" value={spec.brand} /> : null}
            {spec.defaultRefNumber !== 'Not specified' ? <InfoRow label="Model" value={spec.defaultRefNumber} /> : null}
            <InfoRow label="Category" value={CATEGORY_LABELS[spec.category]} />
            <InfoRow label={known ? 'Manufacturer warranty' : 'Usual warranty'} value={`${spec.warrantyMonths} months`} />
            <InfoRow label="Barcode" value={product.id} />
          </View>
          <Text style={[styles.note, { color: colors.textMuted }]}>
            {`${fromCache ? 'Found on this device.' : 'Found online.'} ${known ? `${known.note} ` : ''}Next you will add the receipt and the warranty card, then it joins your portfolio.`}
          </Text>
          <PrimaryButton label="Yes, add this product" onPress={() => onAdd(product)} />
          <PrimaryButton label="Not this one" variant="secondary" onPress={onClose} />
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 200 },
  title: { fontSize: 20, fontWeight: '600', lineHeight: 26 },
  note: { fontSize: 12, lineHeight: 17, marginBottom: Spacing.one },
});
