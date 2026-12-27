import { SymbolView } from 'expo-symbols';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { cachedFaviconFor, storeBadge } from '@/domain/stores/badge';
import type { Retailer } from '@/features/assets/logic/retailers';

interface RetailerBadgeProps {
  /** Known shop, when the form has matched one. */
  retailer?: Retailer;
  /** Any shop name, known or custom, in any script. Used for the deterministic monogram fallback. */
  store?: string;
  /** The item's source link, only for an already-cached favicon; the monogram is always the offline fallback. */
  source?: string;
  size?: number;
}

/** A small local monogram badge for any shop, with an optional cached favicon when one is already on the device. */
export function RetailerBadge({ retailer, store, source, size = 24 }: RetailerBadgeProps) {
  const colors = useTheme();
  const name = retailer?.name ?? store ?? '';
  if (name.trim() === '') return null;
  const cached = cachedFaviconFor(source);
  const round = Math.max(4, Math.round(size * 0.28));
  if (cached) {
    return (
      <Image
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        source={{ uri: cached }}
        style={[styles.badge, { width: size, height: size, borderRadius: round }]}
      />
    );
  }
  const badge = storeBadge(name);
  if (!badge.known) {
    return (
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.badge, { width: size, height: size }]}>
        <SymbolView
          name={{ ios: 'storefront', android: 'storefront' }}
          tintColor={colors.textMuted}
          size={Math.max(12, Math.round(size * 0.8))}
        />
      </View>
    );
  }
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.badge, { width: size, height: size, borderRadius: round, backgroundColor: badge.color }]}>
      <Text
        allowFontScaling={false}
        style={[styles.monogram, { color: badge.ink, fontSize: Math.max(8, Math.round(size * 0.42)) }]}>
        {badge.monogram}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
  monogram: { fontWeight: '700', letterSpacing: -0.2 },
});
