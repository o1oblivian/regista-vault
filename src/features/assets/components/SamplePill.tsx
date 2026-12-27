import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';

/**
 * The one "SAMPLE" mark on a sample item: a small outlined pill. On a photograph (`overlay`) it sits on a dark
 * glass so it reads against any picture. Nothing else on the row says "sample", so the details line stays clean.
 */
export function SamplePill({ overlay = false }: { overlay?: boolean }) {
  const { t } = useTranslation();
  const colors = useTheme();
  return (
    <View
      style={[
        styles.pill,
        overlay
          ? { backgroundColor: 'rgba(0,0,0,0.62)', borderColor: 'rgba(255,255,255,0.4)' }
          : { borderColor: colors.border },
      ]}>
      <Text style={[styles.label, { color: overlay ? '#FFFFFF' : colors.textSecondary }]}>{t('assets.sample')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 6, paddingVertical: 2 },
  label: { fontFamily: LABEL_FONT, fontSize: 9, lineHeight: 11, letterSpacing: 1.3, textTransform: 'uppercase' },
});
