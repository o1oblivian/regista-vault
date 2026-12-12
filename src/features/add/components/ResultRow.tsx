import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { useRipple } from '@/components/useRipple';
import { LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface ResultRowProps {
  title: string;
  subtitle?: string;
  /** A photo of this product. When it cannot be loaded, the stand-in is shown instead. */
  imageUrl?: string;
  /** A picture of the kind of product, shown with a small tag when there is no photo of this one. */
  standInUrl?: string;
  onPress: () => void;
}

/** One answer to the search: a photo, the name and a line of detail. Tapping it opens the form filled in. */
export function ResultRow({ title, subtitle, imageUrl, standInUrl, onPress }: ResultRowProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);

  const hasPhoto = Boolean(imageUrl) && brokenPhoto !== imageUrl;
  const isStandIn = !hasPhoto && Boolean(standInUrl);
  const description = [title, subtitle, isStandIn ? 'stand-in image' : ''].filter(Boolean).join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={description}
      android_ripple={ripple}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.photo}>
        <AssetPhoto
          uri={hasPhoto ? imageUrl : standInUrl}
          style={styles.photo}
          onError={() => {
            if (hasPhoto && imageUrl) setBrokenPhoto(imageUrl);
          }}
        />
        {isStandIn ? (
          <View pointerEvents="none" style={styles.tag}>
            <Text style={styles.tagText} numberOfLines={1}>
              Stand-in
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={2}>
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
  // Over a picture, so it keeps its own dark backing in either theme.
  tag: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingVertical: 2, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center' },
  tagText: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 0.6, color: 'rgba(255,255,255,0.9)', textTransform: 'uppercase' },
  text: { flex: 1, gap: 3 },
  title: { fontFamily: SERIF_FONT, fontSize: 17, lineHeight: 22 },
  subtitle: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
});
