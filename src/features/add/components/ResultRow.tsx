import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface ResultRowProps {
  title: string;
  subtitle?: string;
  imageUrl?: string;
  onPress: () => void;
}

/** One answer to the search: a photo, the name and a line of detail. Tapping it opens the form filled in. */
export function ResultRow({ title, subtitle, imageUrl, onPress }: ResultRowProps) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <AssetPhoto uri={imageUrl} style={styles.photo} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  photo: { width: 56, height: 56 },
  text: { flex: 1, gap: 3 },
  title: { fontFamily: SERIF_FONT, fontSize: 17, lineHeight: 22 },
  subtitle: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase' },
});
