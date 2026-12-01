import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { Radius, useTheme } from '@/core/theme';
import { acquireImage } from '@/features/media/acquireImage';

interface PhotoFieldProps {
  uri: string;
  onChange: (uri: string) => void;
  error?: string;
  /** A small square beside the name instead of the full-width hero. */
  compact?: boolean;
}

/** Hero photo of the item: tap to take a picture or choose one, with a 4:3 crop. */
export function PhotoField({ uri, onChange, error, compact = false }: PhotoFieldProps) {
  const colors = useTheme();

  const choosePhoto = async () => {
    const image = await acquireImage('Item photo', { allowsEditing: true, aspect: [4, 3], quality: 0.85 });
    if (image) onChange(image.uri);
  };

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={uri ? 'Change item photo' : 'Add item photo'}
        onPress={choosePhoto}
        style={[styles.frame, compact && styles.compactFrame, { borderColor: error ? colors.danger : colors.borderSubtle }]}>
        <AssetPhoto uri={uri || undefined} style={styles.photo} />
        <View style={[styles.pill, compact && styles.compactPill, { backgroundColor: colors.backgroundSheet, borderColor: colors.border }]}>
          <Text style={[styles.pillLabel, { color: colors.text }]}>{uri ? 'Change' : 'Photo'}</Text>
        </View>
      </Pressable>
      {error ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  frame: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: Radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  compactFrame: { width: 104, aspectRatio: 1 },
  compactPill: { bottom: 6, paddingHorizontal: 10, paddingVertical: 4 },
  photo: { ...StyleSheet.absoluteFill },
  pill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillLabel: { fontSize: 13, fontWeight: '600' },
  error: { fontSize: 12 },
});
