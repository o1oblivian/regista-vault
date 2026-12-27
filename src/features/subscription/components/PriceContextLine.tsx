import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/core/theme';

/** Muted line naming the currency on the prices below it. The code itself is a step brighter. */
export function PriceContextLine({ currency, viaStore }: { currency: string; viaStore: boolean }) {
  const { t } = useTranslation();
  const colors = useTheme();
  const code = viaStore ? currency.toUpperCase() : 'USD';
  const line = t(viaStore ? 'subscription.priceContextViaStore' : 'subscription.priceContextFallback', {
    currency: code,
  });
  const at = line.indexOf(code);
  const before = at >= 0 ? line.slice(0, at) : line;
  const after = at >= 0 ? line.slice(at + code.length) : '';

  return (
    <Text style={[styles.line, { color: colors.textMuted }]}>
      {before}
      {at >= 0 ? <Text style={[styles.code, { color: colors.textSecondary }]}>{code}</Text> : null}
      {after}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  code: { fontWeight: '700', letterSpacing: 0.4 },
});
